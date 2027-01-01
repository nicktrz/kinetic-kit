# Engine inputs

Use the [engine](src/index.js) directly with original data. Its public entry point has no dependency on the example collection. The [engine-only test](test/engine.test.js) constructs new models in a temporary directory with no artwork files.

## Migrating from 0.2

The original designs used to be embedded in the code. Since 0.3.0, import [the example adapter](examples/collection.js) to reproduce them under the [artwork terms](LICENSING.md). For independent work, use the following engine calls. Angles are in radians, time in seconds.

- `createCrystal({seed, depth, tiers})` accepts rows of [offset from center, branch length, branch width]. One ray has nominal length 459. The engine includes a simple three-tier default.
- `createGlass(canvas, profile)` accepts optional `wall` and `surface` waves of [amplitude, kx, ky, kz, phase], `contour` terms of [coefficient, x power, y power, z power] and `lights` of [intensity, x, y, z, angular width]. Omit the profile for a smooth sphere. The environment and interior are supplied at draw time.
- `createPhoenix(canvas, model)` and `phoenixRig(time, {model})` share one anatomical profile. Supply sections [x, y, radius] in `body`, six crest lengths, `near` and `far` wing parameters [base, arch, phase, taper, rise, drop], four lengths in `fan`, three coefficients in `tail`, three `layerReach` factors and two deterministic seeds. The three `bill` rows define cubic control values for the bill edge and upper profile. The WebGL renderer also takes a `palette` of four RGB triples in [0,1].
- `createGalaxy(canvas, {collection})` and `starField(kind, {collection})` read profiles in the order exported by `galaxies`. Each `worlds` row contains [label, cold RGB, warm RGB, arm count, cosine of tilt, roll]. Use a positive integer arm count for every spiral. Provide an angular speed per row in `speeds` and integer `seeds` for stars, dust, motion, field and flower. Static fields only need the matching row and the first two seeds.

For a moving galaxy provide the applicable parameters below as well.

| Mode | Additional data |
| --- | --- |
| spiral | Nonempty `stops` list of [radius, angle] pairs |
| ring | `ring.period` and `ring.reach` pairs of [base, random range] |
| bar | `company` rows of [delay, radius offset, height, drift, brightness] |
| pair | `pair.rise` start/end times and `pair.origin`, `pair.travel` XYZ vectors |
| lattice | Optional `crystal` options for a new crystal model |
| bloom | `bloom` has three values each for reach, angles, start, duration and width |

The example adapter also drives its own flight timing. Pose controls remain independent of model geometry.
