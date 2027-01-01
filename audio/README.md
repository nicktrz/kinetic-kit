# Sound and motion

Mix local recordings against a timeline measured in seconds and video frames. The mixer uses the same approach as the original production, with the project-specific music, levels and cue times supplied by the caller. It works offline and does not compose music.

## Run the example

From the repository root, use Python 3.11 or later with NumPy, SciPy and SoundFile. Rubber Band CLI 3 is only needed when stretching a clip. The video step requires FFmpeg and the browser tools described in the main README.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r audio/requirements.txt
.venv/bin/python -m unittest discover -s test -p 'test_*.py'
mkdir -p out/study
cp audio/example.json out/study/mix.json
```

Place your recordings next to the copied JSON. The example uses a score of at least 12 seconds named `score.wav`, at least 7 seconds of ambience named `air.wav` and a short `effect.wav` whose accent occurs 0.1 seconds after its start. Alternatively, change the clip paths and trim points.

```sh
node tools/cues.js
.venv/bin/python audio/mixer.py out/study/mix.json --out out/audio
npm run render -- flight 75 147 --video --audio out/audio/mix.wav
```

The example renders 72 frames starting at 2.5 seconds. The renderer takes the corresponding audio interval from the full mix. It pads a shorter soundtrack with silence. For a full 12-second study, use frames 0 through 359 by passing `flight 0 360`.

## Timeline

- `duration` is the project length in seconds. Defaults are 48,000 Hz for `sample_rate`, 30 for `fps`, and −1.95 dBFS for `ceiling_db`. The limiter constrains sample peaks. Measure intersample peaks separately for delivery.
- Each track has a unique `name` and a list of `clips`. Mono and stereo recordings are resampled to the project rate. Paths are relative to the JSON file. Clips can overlap.
- Clip `in` and `out` are source times in seconds. `out` is exclusive. Use `reverse` to reverse the selected section. Set `stretch` to a duration multiplier, for example 1.12 for a 12% longer phrase at the same pitch.
- Set one of `frame` (zero-based integer) or `at` (seconds) for the destination cue. `anchor` is the offset from the beginning of the trimmed, optionally reversed clip before stretching. For example, `{"file":"effect.wav","frame":90,"anchor":0.1}` places a transient at 3.0 seconds at 30 fps. Rubber Band can move local transients slightly. Inspect the result after large changes.
- Clip `gain_db` is a scalar. Clip `fade_in` and `fade_out` are seconds in the processed audio. Use two overlapping clips to crossfade.
- Track `gain_db`, `width` and `send` each take a number or a list of increasing [seconds, value] pairs. Width 0 sums to mono and 1 preserves stereo. The room send is linear. The project `seed` selects a repeatable stereo impulse response. Track `highpass` is a cutoff in Hz.
- A track's `duck` events reduce gain around a cue with cosine ramps of length `before` and `after`. The optional `band` specifies two frequencies in Hz. Omit it for a broadband dip. The sample configuration lowers only the midrange of the score during two wingbeats.
- The master is 24-bit PCM. The synchronized stems are floating-point WAV files with shared limiter gain so their sum follows the master. A run replaces previous files of the same name. The mixer holds the full tracks in memory and is intended for short films.

## Derive cues from another object

Import `motionCues` from [tools/cues.js](../tools/cues.js) and supply a position function of time. The detector returns the frames of positive velocity peaks above `minSpeed` in units per second. It keeps the strongest peak within `minGap` seconds. The [flight example](../examples/flight.js) samples the near wingtip in local space, so camera motion cannot trigger a false accent. Recompute the cue list when you change the pose, frame rate or duration.
