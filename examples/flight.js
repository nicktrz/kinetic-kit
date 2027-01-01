import { TAU, phoenixRig, flight } from './collection.js'

// Shared by the visual study and the offline cue detector.
export function flightPose(t) {
  const { rate, spread, thrust, angle } = flight
  return {
    wingPhase: TAU * t * rate,
    spread: spread[0] + spread[1] * Math.cos((t * TAU) / spread[2]),
    thrust: thrust[0] + thrust[1] * Math.sin(t * thrust[2]),
    angle: angle[0] + angle[1] * Math.cos(t * angle[2]),
  }
}
export function wingHeight(t) {
  return phoenixRig(t, flightPose(t)).wing(1, 0, 1, 0)[1]
}
