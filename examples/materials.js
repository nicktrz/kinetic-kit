import { flightPose } from './flight.js'
import { createPhoenix, createGlass, surface, light, gold, ice, TAU, spark } from '../src/index.js'

export function materials() {
  const layer = () => {
    const c = document.createElement('canvas')
    c.width = c.height = 900
    return c
  }
  const bird = layer(),
    sphere = layer(),
    inside = surface(900),
    back = surface(900)
  let fire, glass
  function flight(ctx, t, size) {
    fire ??= createPhoenix(bird)
    const { rig, project } = fire.draw(t, {
      x: 458,
      y: 493 + 16 * Math.sin(t * 2.7),
      scale: size,
      ...flightPose(t),
    })
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.filter = 'blur(14px)'
    ctx.globalAlpha = 0.54
    ctx.drawImage(bird, 0, 0)
    ctx.filter = 'none'
    ctx.globalAlpha = 1
    for (const side of [-1, 1])
      for (let i = 0; i < 16; i++) {
        const [x, y] = project(rig.wing(side, i, 0.94, 0))
        light(ctx, x, y, 43 * size, '255,91,9', 0.2)
      }
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(bird, 0, 0)
    ctx.restore()
  }
  return (g, scene, t) => {
    if (scene === 'phoenix') {
      flight(g, t, 1.05)
      return
    }
    glass ??= createGlass(sphere)
    const both = scene === 'flight'
    back.drawImage(g.canvas, 0, 0)
    inside.clearRect(0, 0, 900, 900)
    if (both) flight(inside, t, 0.7)
    else {
      inside.save()
      inside.translate(450, 450)
      inside.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 28; i++) {
        inside.rotate(0.11)
        const a = t * 0.55 + i * 0.094
        inside.beginPath()
        inside.ellipse(0, 0, 271 + 28 * Math.cos(a * 2), 100 + 77 * Math.sin(a), a, 0, TAU)
        inside.strokeStyle = i % 4 ? 'rgba(130,192,255,.35)' : 'rgba(255,199,112,.88)'
        inside.stroke()
        const r = 271 + 28 * Math.cos(a * 2)
        spark(inside, Math.cos(a) * r, Math.sin(a) * r, i % 4 ? 0.9 : 2.1, i % 4 ? ice : gold, t)
      }
      inside.restore()
    }
    glass.draw(t, {
      scene: inside.canvas,
      background: back.canvas,
      radius: 362,
      rotation: 0.7 * t,
      azimuth: 0.44 * Math.sin((t * TAU) / 6),
      swing: 0.19 * Math.sin(t * 2.7),
    })
    g.drawImage(sphere, 0, 0)
  }
}
