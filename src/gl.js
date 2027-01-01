// One dedicated WebGL 2 canvas per renderer. A released instance can be replaced.
export function pipeline(canvas, vertex, fragment) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  })
  if (!gl) throw Error('This renderer needs WebGL 2 on a dedicated canvas')
  const program = gl.createProgram(),
    vao = gl.createVertexArray()
  const resources = [() => gl.deleteProgram(program), () => gl.deleteVertexArray(vao)]
  let closed = false
  function dispose() {
    if (closed) return
    closed = true
    gl.bindVertexArray(null)
    gl.useProgram(null)
    for (const free of resources.reverse()) free()
  }
  try {
    for (const [type, body] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, '#version 300 es\n' + body)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const msg = gl.getShaderInfoLog(shader)
        gl.deleteShader(shader)
        throw Error(msg)
      }
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  } catch (err) {
    dispose()
    throw err
  }
  const locs = new Map()
  function loc(key) {
    if (!locs.has(key)) locs.set(key, gl.getUniformLocation(program, key))
    return locs.get(key)
  }
  function begin() {
    if (closed) throw Error('Renderer has been disposed')
    gl.bindVertexArray(vao)
    gl.useProgram(program)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }
  begin()
  function buffer(target) {
    const b = gl.createBuffer()
    resources.push(() => gl.deleteBuffer(b))
    gl.bindBuffer(target, b)
    return b
  }
  function texture(slot, key, repeat = false) {
    const t = gl.createTexture()
    resources.push(() => gl.deleteTexture(t))
    gl.activeTexture(gl.TEXTURE0 + slot)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.uniform1i(loc(key), slot)
    return (image) => {
      gl.activeTexture(gl.TEXTURE0 + slot)
      if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    }
  }
  return { gl, begin, loc, buffer, texture, dispose }
}
