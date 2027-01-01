import { TAU, phoenixRig } from '../src/index.js'

// Shared by the visual study and the offline cue detector.
export function flightPose(t) {
  return {
    wingPhase: TAU * t * 0.82,
    spread: 0.79 + 0.21 * Math.cos((t * TAU) / 6),
    thrust: 0.32 + 0.29 * Math.sin(t * 1.6),
    angle: -0.09 + 0.13 * Math.cos(t * 1.9),
  }
}
export function wingHeight(t) {
  return phoenixRig(t, flightPose(t)).wing(1, 0, 1, 0)[1]
}
