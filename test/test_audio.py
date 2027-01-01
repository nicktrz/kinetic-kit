import json
import shutil
import tempfile
import unittest
from pathlib import Path

import numpy as np
import soundfile as sf

from audio.mixer import db, mix, render


class TestMixer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.sr = 48000
        click = np.zeros(self.sr)
        click[4800] = .5
        sf.write(self.root/"click.wav", click, self.sr, subtype="FLOAT")
        self.clip = {"file": "click.wav", "anchor": .1, "frame": 12}
        self.track = {"name": "cue", "clips": [self.clip]}
        self.spec = {"duration": 1, "fps": 24, "tracks": [self.track]}

    def test_exact_anchor(self):
        rate, master, _ = mix(self.spec, self.root)
        self.assertEqual(master.shape, (rate, 2))
        self.assertEqual(np.argmax(master[:, 0]), rate//2)
        np.testing.assert_array_equal(master[:, 0], master[:, 1])

    def test_resample_cut_and_reverse(self):
        self.spec["sample_rate"] = 24000
        self.clip.update({"in": .05, "out": .25, "reverse": True, "anchor": .15})
        rate, x, _ = mix(self.spec, self.root)
        self.assertLessEqual(abs(np.argmax(x[:, 0])-rate//2), 1)

    def test_temporal_duck(self):
        self.track["duck"] = [{"frame": 12, "db": -6}]
        _, x, _ = mix(self.spec, self.root)
        self.assertAlmostEqual(x[24000, 0], .5*db(-6))

    def test_room_band_automation_and_stem_sum(self):
        self.track.update({"gain_db": [[0, 9], [1, 15]], "send": .12, "highpass": 37,
                           "duck": [{"band": [745, 1740], "frame": 12}]})
        self.spec["tracks"].append({"name": "fx", "clips": [self.clip]})
        config = self.root/"mix.json"
        config.write_text(json.dumps(self.spec))
        render(config, self.root)
        master, rate = sf.read(self.root/"mix.wav")
        self.assertEqual(rate, self.sr)
        self.assertLessEqual(np.max(abs(master)), db(-1.95)+2e-7)
        self.assertGreater(np.max(abs(master[34000:])), 1e-6)
        summed = sum(sf.read(path)[0] for path in (self.root/"stems").glob("*.wav"))
        np.testing.assert_allclose(summed, master, atol=3e-7)

    def test_invalid_inputs(self):
        for bad in [{"frame": 88}, {"at": 0}, {"anchor": 2}, {"in": .5, "out": .3}]:
            self.track["clips"] = [{**self.clip, **bad}]
            with self.assertRaises(ValueError):
                mix(self.spec, self.root)

    @unittest.skipUnless(shutil.which("rubberband"), "Requires Rubber Band 3")
    def test_time_stretch(self):
        self.clip["stretch"] = 1.2
        _, master, _ = mix(self.spec, self.root)
        self.assertGreater(np.max(abs(master)), .01)
        self.assertLess(abs(np.argmax(abs(master[:, 0]))-24000), .03*self.sr)
