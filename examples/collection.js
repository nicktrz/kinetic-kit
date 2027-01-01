// MIT adapter. The four imported designs have their own CC BY-NC 4.0 terms.
import * as engine from '../src/index.js'
import { choreography as animate } from '../src/orbits.js'
import crystal from '../artworks/snowflake.json' with { type: 'json' }
import stars from '../artworks/galaxies.json' with { type: 'json' }
import glass from '../artworks/glass.json' with { type: 'json' }
import bird from '../artworks/phoenix.json' with { type: 'json' }

export * from '../src/index.js'
const collection = { ...stars, crystal }
export const flight = bird.flight
export const createCrystal = (options) => engine.createCrystal({ ...crystal, ...options })
export const starField = (kind, options) => engine.starField(kind, { collection, ...options })
export const createGalaxy = (canvas, options) => engine.createGalaxy(canvas, { collection, ...options })
export const choreography = (i) => animate(i, collection)
export const createGlass = (canvas) => engine.createGlass(canvas, glass)
export const phoenixRig = (t, options) => engine.phoenixRig(t, { model: bird, ...options })
export const createPhoenix = (canvas) => engine.createPhoenix(canvas, bird)
