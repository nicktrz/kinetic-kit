import { pipeline } from './gl.js'
import { phoenixMesh, phoenixRig } from './plumage.js'
import { fireFragment } from './fire.js'

const vertex = `
layout(location=0) in vec3 position;
layout(location=1) in vec4 data;
uniform vec2 center,res;
uniform float distanceToEye,scale;
out vec4 plumage;
void main(){
 float w=1.-position.z/distanceToEye;
 vec2 pixel=(center-res*.5)*w+scale*position.xy;
 gl_Position=vec4(pixel*vec2(2.,-2.)/res,0.,w);
 plumage=data;
}`

export function createPhoenix(canvas, model) {
  if (model?.palette?.flat().length !== 12)
    throw new TypeError('Supply a bird model with four RGB palette entries')
  const palette = new Float32Array(model.palette.flat())
  const { gl, begin, buffer, loc, dispose } = pipeline(canvas, vertex, fireFragment)
  const vbo = buffer(gl.ARRAY_BUFFER)
  buffer(gl.ELEMENT_ARRAY_BUFFER)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  let mesh
  function draw(
    time,
    {
      x = canvas.width / 2,
      y = canvas.height / 2,
      scale = Math.min(canvas.width, canvas.height) / 900,
      distance = 1600,
      flameTime = time,
      ...pose
    } = {},
  ) {
    if (![x, y, scale, distance, flameTime].every(Number.isFinite) || scale <= 0 || distance < 600)
      throw new RangeError('Expected positive scale and distance >= 600')
    begin()
    const rig = phoenixRig(time, { ...pose, model })
    const first = !mesh
    mesh = phoenixMesh(rig, mesh)
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    if (first) {
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.vertices)
    gl.uniform2f(loc('center'), x, y)
    gl.uniform2f(loc('res'), canvas.width, canvas.height)
    gl.uniform1f(loc('scale'), scale)
    gl.uniform1f(loc('distanceToEye'), distance)
    gl.uniform1f(loc('time'), flameTime)
    gl.uniform3fv(loc('palette[0]'), palette)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0)
    function project([X, Y, Z]) {
      const k = scale / (1 - Z / distance)
      return [x + k * X, y + k * Y]
    }
    return { rig, project }
  }
  return {
    draw,
    dispose() {
      mesh = null
      dispose()
    },
  }
}
