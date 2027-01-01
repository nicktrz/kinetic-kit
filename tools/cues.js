import { pathToFileURL } from 'node:url'

// Positive velocity maxima. Use -height for an axis that points up.
export function motionCues(sample, { frames, fps = 30, minSpeed = 0, minGap = 0 }) {
  if (
    !Number.isInteger(frames) ||
    frames < 3 ||
    ![fps, minSpeed, minGap].every(Number.isFinite) ||
    fps <= 0 ||
    minSpeed < 0 ||
    minGap < 0
  )
    throw new RangeError('Invalid cue detector settings')
  const peaks = []
  let prev = sample(0),
    last = -Infinity,
    before = -Infinity
  for (let i = 1; i < frames; i++) {
    const position = sample(i / fps)
    if (!Number.isFinite(position) || !Number.isFinite(prev)) throw new Error('Invalid position')
    const speed = (position - prev) * fps
    if (i >= 3 && last > minSpeed && last > before && last >= speed)
      peaks.push({ frame: i - 1, speed: last })
    before = last
    last = speed
    prev = position
  }
  const kept = []
  for (const event of peaks.sort((a, b) => b.speed - a.speed)) {
    if (kept.every((p) => Math.abs(p.frame - event.frame) >= minGap * fps)) kept.push(event)
  }
  return kept.map((p) => p.frame).sort((a, b) => a - b)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { wingHeight } = await import('../examples/flight.js')
  console.log(JSON.stringify(motionCues(wingHeight, { frames: 360, fps: 30, minSpeed: 120, minGap: 0.6 })))
}
