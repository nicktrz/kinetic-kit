"""Frame-aligned stereo mixing for local recordings. All processing is offline."""
import argparse
import json
import math
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import maximum_filter1d, uniform_filter1d


def db(value):
    return 10 ** (value / 20)


def curve(clock, points):
    if np.isscalar(points):
        return float(points)
    pairs = np.asarray(points, dtype=float)
    if pairs.ndim != 2 or pairs.shape[1] != 2 or not np.all(np.diff(pairs[:, 0]) > 0):
        raise ValueError("Expected increasing [seconds, value] pairs")
    return np.interp(clock, *pairs.T)


def filter_audio(samples, sr, cutoff, mode):
    sections = signal.butter(2, cutoff, mode, fs=sr, output="sos")
    return signal.sosfiltfilt(sections, samples, axis=0, padlen=min(15, len(samples)-1))


def room(samples, sr, seed):
    # Decorrelated late reflections, with a 37 ms delay before the first return.
    rng = np.random.default_rng(seed)
    t = np.arange(round(3.55 * sr))[:, None] / sr
    ir = rng.standard_normal((len(t), 2)) * np.minimum(t / .056, 1) * np.exp(-2.01*t)
    ir /= np.sqrt((ir*ir).sum(axis=0))
    late = signal.fftconvolve(.62*samples + .38*samples.mean(axis=1, keepdims=True), ir, axes=0)
    delayed = np.pad(late, ((round(.037*sr), 0), (0, 0)))[:len(samples)]
    return filter_audio(delayed, sr, 5500, "lowpass")


def stretch(samples, ratio, sr):
    if ratio == 1:
        return samples
    if not math.isfinite(ratio) or ratio <= 0:
        raise ValueError("Stretch must be a positive duration multiplier")
    with TemporaryDirectory() as tmp:
        a, b = Path(tmp)/"source.wav", Path(tmp)/"held.wav"
        sf.write(a, samples, sr, subtype="FLOAT")
        subprocess.run(["rubberband", "-q", "-3", "--centre-focus", "-t",
                        str(ratio), str(a), str(b)], check=True)
        return sf.read(b, always_2d=True)[0]


def when(event, fps):
    if "frame" in event and "at" in event:
        raise ValueError("Specify frame or at, never both")
    if "frame" in event:
        if type(event["frame"]) is not int:
            raise ValueError("Expected an integer frame")
        return event["frame"]/fps
    return event.get("at", 0)


def place(bus, clip, root, sr, fps):
    path = root / clip["file"]
    with sf.SoundFile(path) as src:
        rate = src.samplerate
        start = round(clip.get("in", 0)*rate)
        end = round(clip["out"]*rate) if "out" in clip else len(src)
        if not 0 <= start < end <= len(src) or src.channels not in (1, 2):
            raise ValueError(f"Invalid source range or channel count in {path}")
        src.seek(start)
        x = src.read(end-start, always_2d=True)
    if not np.isfinite(x).all():
        raise ValueError(f"Non-finite samples in {path}")
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    if rate != sr:
        common = math.gcd(rate, sr)
        x = signal.resample_poly(x, sr//common, rate//common, axis=0)
    if clip.get("reverse"):
        x = x[::-1].copy()
    ratio = clip.get("stretch", 1)
    anchor = clip.get("anchor", 0)
    if not 0 <= anchor < (end-start)/rate:
        raise ValueError("Anchor outside selected clip")
    x = stretch(x, ratio, sr)
    for side, seconds in zip((x, x[::-1]), (clip.get("fade_in", 0), clip.get("fade_out", 0))):
        if seconds < 0:
            raise ValueError("Negative fade duration")
        n = min(len(x), round(seconds*sr))
        side[:n] *= np.sin(np.linspace(0, np.pi/2, n))[:, None]**2
    offset = round(when(clip, fps)*sr) - round(anchor*ratio*sr)
    lo, hi = max(0, offset), min(len(bus), offset+len(x))
    if hi <= lo:
        raise ValueError(f"Clip outside the timeline: {path}")
    bus[lo:hi] += x[lo-offset:hi-offset] * db(clip.get("gain_db", 0))


def duck(samples, clock, event, sr, fps):
    # A smooth dip centred on the cue. Leave frequencies outside the band alone.
    before, after = event.get("before", .2), event.get("after", .25)
    if min(before, after) <= 0:
        raise ValueError("Duck times must be positive")
    dt = clock - when(event, fps)
    pulse = .5 + .5*np.cos(np.pi*np.clip(dt/np.where(dt < 0, before, after), -1, 1))
    level = db(event.get("db", -1.75)*pulse)
    affected = filter_audio(samples, sr, event["band"], "bandpass") if "band" in event else samples
    samples += affected*(level-1)


def mix(spec, root=Path(".")):
    sr, fps = spec.get("sample_rate", 48000), spec.get("fps", 30)
    if type(sr) is not int or sr < 16000 or not math.isfinite(fps) or fps <= 0:
        raise ValueError("Invalid sample rate or frame rate")
    n = round(spec["duration"]*sr)
    if n < 2 or not spec["tracks"]:
        raise ValueError("A positive duration and at least one track are required")
    clock = np.arange(n)[:, None]/sr
    stems = {}
    for track in spec["tracks"]:
        name = track["name"]
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", name) or name in stems or not track["clips"]:
            raise ValueError("Expected a unique track name and at least one clip")
        x = np.zeros((n, 2))
        for clip in track["clips"]:
            place(x, clip, Path(root), sr, fps)
        if "highpass" in track:
            x = filter_audio(x, sr, track["highpass"], "highpass")
        width = curve(clock, track.get("width", 1))
        x = width*x + (1-width)*x.mean(axis=1, keepdims=True)
        x *= db(curve(clock, track.get("gain_db", 0)))
        for event in track.get("duck", []):
            duck(x, clock, event, sr, fps)
        if "send" in track:
            x += room(x*curve(clock, track["send"]), sr, spec.get("seed", 461227))
        if not np.isfinite(x).all():
            raise ValueError(f"Invalid signal on track {name}")
        stems[name] = x
    # Apply the same gain to every stem to preserve the sum after limiting.
    ceiling = spec.get("ceiling_db", -1.95)
    if ceiling > 0 or not math.isfinite(ceiling):
        raise ValueError("Expected a non-positive sample peak ceiling in dB")
    peak = np.max(np.abs(sum(stems.values())), axis=1)
    lookahead = maximum_filter1d(peak, size=round(.064*sr))
    gain = uniform_filter1d(np.minimum(1, db(ceiling)/np.maximum(lookahead, 1e-12)),
                            size=round(.040*sr))
    for track in stems.values():
        track *= gain[:, None]
    return sr, sum(stems.values()), stems


def render(config, output):
    path, output = Path(config), Path(output)
    spec = json.loads(path.read_text(encoding="utf-8"))
    destinations = [output/"mix.wav", *(output/"stems"/(t["name"]+".wav") for t in spec["tracks"])]
    sources = {(path.parent/c["file"]).resolve() for t in spec["tracks"] for c in t["clips"]}
    if any(p.resolve() in sources for p in destinations):
        raise ValueError("Output would overwrite an input recording")
    sr, master, stems = mix(spec, path.parent)
    (output/"stems").mkdir(parents=True, exist_ok=True)
    for name, samples in stems.items():
        sf.write(output/"stems"/(name+".wav"), samples, sr, subtype="FLOAT")
    sf.write(output/"mix.wav", master, sr, subtype="PCM_24")
    print(f"{output/'mix.wav'}  {len(master)} stereo frames at {sr} Hz")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("config", type=Path)
    cli.add_argument("--out", type=Path, default=Path("out/audio"))
    args = cli.parse_args()
    render(args.config, args.out)
