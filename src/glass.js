import { pipeline } from './gl.js'
import { glassFragment } from './optics.js'

const vertex = `
void main(){
 vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`

// One material unit equals 1/14 of the bowl radius. All input layers use
// top-left origins. The scene and background share the output framing.
export function createGlass(canvas, profile) {
  const { gl, begin, texture, loc, dispose } = pipeline(canvas, vertex, glassFragment(profile))
  const interior = texture(0, 'scene'),
    back = texture(1, 'background'),
    env = texture(2, 'panorama', true)
  function draw(
    time,
    {
      scene,
      background,
      environment,
      x = canvas.width / 2,
      y = canvas.height / 2,
      radius = Math.min(canvas.width, canvas.height) * 0.4,
      distance = 42,
      ior = 1.485,
      thickness = 0.23,
      relief = 1,
      rotation = 0.17 * time,
      azimuth = 0,
      swing = 0,
      plane = 0,
      normal = [0, 0, 1],
    } = {},
  ) {
    if (
      ![
        time,
        x,
        y,
        radius,
        distance,
        ior,
        thickness,
        relief,
        rotation,
        azimuth,
        swing,
        plane,
        ...normal,
      ].every(Number.isFinite) ||
      normal.length !== 3 ||
      normal[2] <= 0 ||
      radius <= 0 ||
      distance < 15 ||
      ior < 1.2 ||
      ior > 2.5 ||
      thickness < 0.1 ||
      thickness > 0.65 ||
      relief < 0 ||
      relief > 2 ||
      Math.abs(plane) > 13
    )
      throw new RangeError('Invalid glass material or camera')
    if ([scene, background, environment].includes(canvas))
      throw Error('Use separate input and output layers')
    begin()
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    interior(scene)
    back(background)
    env(environment)
    gl.uniform1i(loc('usePanorama'), environment ? 1 : 0)
    gl.uniform2f(loc('res'), canvas.width, canvas.height)
    gl.uniform2f(loc('center'), x, y)
    const length = Math.hypot(...normal)
    gl.uniform3f(loc('diskN'), normal[0] / length, normal[1] / length, normal[2] / length)
    const f = (radius * Math.sqrt(distance ** 2 - 14 ** 2)) / 14
    for (const [name, value] of Object.entries({
      d: distance,
      f,
      eta: ior,
      nominal: thickness,
      reliefScale: relief,
      rotation,
      azimuth,
      swing,
      diskPlane: plane,
    }))
      gl.uniform1f(loc(name), value)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return { draw, dispose }
}
