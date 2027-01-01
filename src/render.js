import { catalogue } from './catalogue.js'
import { light, spark, gold, ice, white } from './light.js'
import { TAU, clamp, ease, mix, rng } from './motion.js'
const { cos, sin, PI, exp, log, sqrt, abs, min, max, hypot } = Math

export function galaxyRenderer(c, { collection, backend, seed = 0, deep: detailedSky = true }) {
  const { worlds } = collection
  const gl =
    backend !== 'canvas' &&
    c.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    })
  if (!gl) {
    if (backend === 'webgl2') throw Error('WebGL 2 unavailable')
    return cpuRenderer(c, detailedSky, seed, collection)
  }
  const release = []
  function program(vs, fs) {
    const p = gl.createProgram()
    for (const [type, body] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const sh = gl.createShader(type)
      gl.shaderSource(sh, '#version 300 es\nprecision highp float;\n' + body)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
      gl.attachShader(p, sh)
      gl.deleteShader(sh)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer()
    release.push(() => {
      gl.deleteBuffer(buffer)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(p)
    })
    const loc = (n) => gl.getUniformLocation(p, n)
    return {
      bind() {
        gl.useProgram(p)
        gl.bindVertexArray(vao)
        gl.uniform2f(loc('res'), c.width, c.height)
      },
      load(arr, stride, attrs, usage = gl.STATIC_DRAW) {
        this.bind()
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, arr, usage)
        for (const [l, count, off] of attrs) {
          gl.enableVertexAttribArray(l)
          gl.vertexAttribPointer(l, count, gl.FLOAT, false, stride * 4, off * 4)
        }
      },
      int(n, v) {
        gl.uniform1i(loc(n), v)
      },
      set(n, ...v) {
        gl['uniform' + v.length + 'f'](loc(n), ...v)
      },
    }
  }
  const nebula = program(
    `
 uniform vec2 res,centre;
 uniform float size;
 out vec2 local;
 void main(){
   local=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
   local*=1.53;
   gl_Position=vec4((centre+local*size)/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
 }`,
    `
 uniform float spin,theta,roll,id,arms,fade,deep,shade;
 uniform vec3 leftDisk,rightDisk;
 float opacity=0.;
 uniform vec3 lightA,lightB;
 uniform sampler2D clouds;
 in vec2 local;
 out vec4 color;
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 float cloud(vec2 p){
   float n=0.,scale=.53;
   for(int j=0;j<6;j++){
     n+=scale*(texture(clouds,p*.00390625).r-.5);
     p=mat2(1.67,-1.23,1.23,1.67)*p;
     scale*=.61;
   }
   return n;
 }
 vec3 spiral(vec2 p,float handed){
   float r=length(p);
   if(r>1.16)return vec3(0.);
   float a=atan(p.y,p.x);
   float n=cloud(p*10.4),l=cloud(p*39.);
   float phase=id==2.?3.6*log(max(.38,r)+.1):handed*log(r+.13)*(id==5.?1.6:2.86)+.093*sin(27.*r);
   float t=(a-phase+.39*n+.14*l)*arms;
   float m=.5+.5*cos(t);
   float dust=pow(.5+.5*cos(t-.65-.32*l),34.);
   float ridge=pow(m,9.);
   float spur=pow(.5+.5*cos(.94*t+.76+1.6*n),24.);
   float f=(.1+.21*pow(m,2.)+.54*ridge+.23*spur);
   if(id==1.){
     float lane=r-.66-.052*cos(3.*a+.1)-.016*sin(7.*a)-.085*n;
     f=.14+.46*exp(-48.*lane*lane)+.6*exp(-430.*lane*lane)+.15*exp(-680.*(lane+.11)*(lane+.11));
     dust=exp(-1740.*(lane-.05)*(lane-.05));
   }
   float b=clamp(.65+n*1.6+l*.8,.02,1.6);
   float fog=b*f*(1.-smoothstep(.54,1.13,r));
   float keep=1.-mix(.86,.43,deep)*dust*smoothstep(.04,.27,r);
   vec3 tint=mix(lightA,lightB,smoothstep(-.28,.26,l+.35*n));
   vec3 radiance=fog*tint*keep;
   float nucleus=exp(-12.*r)+.7*exp(-4.1*r);
   vec3 glow=mix(vec3(1.,.51,.19),vec3(1.,.95,.76),exp(-7.*r));
   radiance+=glow*nucleus*(.42+.45*n+.14*l)*keep;
   radiance+=vec3(.94,.21,.33)*smoothstep(.22,.62,n+l)*pow(f,2.)*(1.-smoothstep(.62,1.,r));
   if(deep>.5){
     // The foreground dust obscures both nebula and stars. Knotted thin lanes
     // share the spiral phase with the star catalogue at every magnification.
     float fine=cloud(p*133.);
     float stria=t-.54+.38*n+.52*l+.25*fine;
     float valley=pow(max(0.,.5+.5*cos(stria)),24.);
     float armlet=pow(max(0.,.5+.5*cos(stria+.97+.11*l)),42.);
     if(id==1.){
       float edge=r-.66-.052*cos(3.*a+.1)-.016*sin(7.*a)-.07*n-.023*l-.012*fine;
       valley=exp(-4300.*(edge+.045)*(edge+.045));
       armlet=exp(-3600.*(edge-.047)*(edge-.047));
     }
     float veil=smoothstep(.04,.21,r)*(1.-smoothstep(.59,.96,r));
     float gaps=clamp(.65+n*1.14+l*.84+fine*.47,.02,1.15);
     float islands=smoothstep(.03,.52,-n+.5*l+.34*fine);
     float occlude=valley*veil*(.12+.6*islands);
     opacity=max(opacity,occlude);
     vec3 filament=mix(tint,vec3(.83,.93,1.),.49);
     if(id==5.||id==2.)filament=mix(tint,vec3(1.,.72,.26),.56);
     radiance*=vec3(.84,.9,1.)*(1.-occlude*.46);
     radiance+=filament*(.084+.39*gaps)*armlet*veil*gaps;
     radiance+=vec3(1.,.72,.35)*exp(-9.8*r)*(.58+.92*gaps);
     radiance+=vec3(.51,.68,1.)*.057*exp(-2.2*r)*gaps*(1.-smoothstep(.85,1.16,r));
   }
   return radiance;
 }
 void main(){
   vec2 q=rot(-roll)*local;
   float c=cos(theta),s=sin(theta);
   float div=max(.075,abs(c));
   float y=q.y/max(.04,div+sign(c)*q.y*s*.24)*sign(c);
   vec2 p=rot(-spin)*vec2(q.x*(1.-y*s*.24),y);
   vec3 rad;
   if(id==3.)rad=spiral(rot(-leftDisk.z)*(p-vec2(-.32,.08)-leftDisk.xy)/.67,1.)
                  +spiral(rot(-rightDisk.z)*(p-vec2(.54,-.16)-rightDisk.xy)/.43,-1.);
   else rad=spiral(p,1.);
   float dustLane=exp(-abs(q.y-.01-.012*sin(q.x*24.))*66.)*exp(-q.x*q.x*4.);
   rad*=1.-.75*dustLane*(1.-smoothstep(.21,.5,div));
   rad*=smoothstep(.01,.17,div);
   rad*=1.-.73*shade*(1.-smoothstep(.44,.8,length(p)));
   if(deep>.5){
     float edgeOn=1.-smoothstep(.24,.54,div);
     float lane=q.y-.016-.013*sin(q.x*12.)-.012*cloud(q*42.);
     float soot=exp(-abs(lane)*83.)*exp(-q.x*q.x*3.1)*edgeOn*(.69+.38*cloud(q*33.));
     opacity=max(opacity*smoothstep(.08,.27,div),soot*.95);
     rad*=1.-.86*soot;
     color=vec4(rad*fade*.83,opacity*fade);
   }else color=vec4(rad*fade*.71,min(1.,max(max(rad.r,rad.g),rad.b)*fade*.71));
 }`,
  )
  const cloudMap = gl.createTexture(),
    rand = rng(1414)
  gl.bindTexture(gl.TEXTURE_2D, cloudMap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    256,
    256,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    Uint8Array.from({ length: 65536 }, () => rand() * 256),
  )
  const disk = program(
    `
 layout(location=0) in vec3 star;
 layout(location=1) in vec3 color;
 layout(location=2) in vec2 style;
 layout(location=3) in float member;
 uniform vec3 leftDisk,rightDisk;
 uniform vec2 res,centre;
 uniform float roll,theta,spin,size,px,fade,tm,deep,shade;
 out float flare;
 out vec3 luminous;
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
   vec3 v=star;
   if(member!=0.){
     vec3 move=member>0.?leftDisk:rightDisk;
     vec2 pivot=member>0.?vec2(-.32,.08):vec2(.54,-.16);
     v.xy=pivot+move.xy+rot(move.z)*(v.xy-pivot);
   }
   v.xy=rot(spin)*v.xy;
   v.yz=rot(theta)*v.yz;
   v.xy=rot(roll)*v.xy;
   float proj=1./(1.-v.z*.24);
   vec2 p=centre+v.xy*size*proj;
   gl_Position=vec4(p/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
   bool gas=style.x<1.;
   gl_PointSize=gas?clamp(size*style.x*proj,1.,115.):max(1.12,px*style.x*proj);
   float pulse=gas?1.:.87+.28*sin(tm*1.2+style.y);
   luminous=color*fade*pulse*(gas?.43:clamp(size/540.,.22,1.35));
   flare=0.;
   if(deep>.5){
     if(!gas)luminous*=mix(.96,.54,smoothstep(390.,940.,size));
     if(style.x>3.){
       gl_PointSize=clamp(style.x*.011*size*proj,2.,54.);
       luminous=color*fade*pulse;
       flare=1.;
     }
   }
   luminous*=1.-.69*shade*(1.-smoothstep(.44,.8,length(star.xy)));
 }`,
    `
 in float flare;
 in vec3 luminous;
 out vec4 outColor;
 void main(){
   vec2 p=gl_PointCoord*2.-1.;float d=dot(p,p);if(d>1.)discard;
   float flux=exp(-4.2*d)-.01499;
   if(flare>.5){
     float ray=exp(-min(abs(p.x),abs(p.y))*41.);
     flux=(1.-d)*(.36*ray+1.7*exp(-155.*d)+.35*exp(-8.*d));
   }
   outColor=vec4(luminous, max(max(luminous.r,luminous.g),luminous.b))*flux;
 }`,
  )
  // Travelling stars are projected through exactly the same camera as the
  // static catalogue, before the nearer dust lane is composited.
  const streamPass = program(
    `
 layout(location=0) in vec3 point;
 layout(location=1) in vec3 emission;
 layout(location=2) in vec2 sprite;
 uniform vec2 res,centre;
 uniform float spin,theta,roll,size,px;
 out vec3 tint;
 flat out float kind;
 mat2 rotate2(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
   vec3 p=point;
   p.xy=rotate2(spin)*p.xy;
   p.yz=rotate2(theta)*p.yz;
   p.xy=rotate2(roll)*p.xy;
   float proj=1./(1.-p.z*.24);
   vec2 xy=centre+size*p.xy*proj;
   gl_Position=vec4(xy/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
   kind=sprite.y;
   float scale=size*proj/340.;
   gl_PointSize=kind<.5?clamp(sprite.x*mix(px,scale,.27),1.,6.*px):clamp(sprite.x*scale,1.,164.);
   tint=emission*(kind<.5?clamp(scale/px,.37,1.3):1.);
 }`,
    `
 in vec3 tint;
 flat in float kind;
 out vec4 glow;
 void main(){
   vec2 q=gl_PointCoord*2.-1.;
   float r=dot(q,q);
   if(r>1.)discard;
   float f=exp(-3.3*r)*(1.-r);
   if(kind>.5)f=exp(-5.*r)*(1.-r);
   if(kind>1.5){
     float ray=exp(-min(abs(q.x),abs(q.y))*45.);
     f=(1.-r)*(1.55*exp(-168.*r)+.21*exp(-12.*r)+.40*ray);
   }
   glow=vec4(tint*f,0.);
 }`,
  )
  function stream(v) {
    const { count, data } = v.stream
    if (!count) return
    streamPass.load(
      data.subarray(0, count * 8),
      8,
      [
        [0, 3, 0],
        [1, 3, 3],
        [2, 2, 6],
      ],
      gl.DYNAMIC_DRAW,
    )
    streamPass.set('spin', v.spin)
    streamPass.set('roll', v.viewRoll)
    streamPass.set('theta', v.viewTilt)
    streamPass.set('px', v.dpr)
    streamPass.set('size', v.galaxyRadius * v.dpr)
    streamPass.set('centre', v.gx * v.dpr, v.gy * v.dpr)
    gl.drawArrays(gl.POINTS, 0, count)
  }
  let id = -1,
    count = 0,
    lastSky = null
  function draw(v) {
    const { index, viewTilt: tilt, viewRoll: roll, tm, dpr } = v
    gl.viewport(0, 0, c.width, c.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (v.resolve > 0) {
      gl.bindTexture(gl.TEXTURE_2D, cloudMap)
      if (id !== index || lastSky !== detailedSky) {
        lastSky = detailedSky
        id = index
        const data = catalogue(collection, index, false, detailedSky, seed),
          stride = index === 3 ? 9 : 8
        const attrs = [
          [0, 3, 0],
          [1, 3, 3],
          [2, 2, 6],
        ]
        if (index === 3) attrs.push([3, 1, 8])
        count = data.length / stride
        disk.load(data, stride, attrs)
        if (index !== 3) gl.disableVertexAttribArray(3)
      }
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      nebula.bind()
      nebula.set('id', index)
      nebula.set('arms', worlds[index][3])
      nebula.set('lightA', ...worlds[index][1])
      nebula.set('lightB', ...worlds[index][2])
      for (const shader of [nebula, disk]) {
        shader.bind()
        shader.set('shade', v.stream.shade)
        if (index === 3) {
          const { left, right } = v.stream
          shader.set('leftDisk', ...left)
          shader.set('rightDisk', ...right)
        }
        shader.set('deep', +detailedSky)
        shader.set('centre', v.gx * dpr, v.gy * dpr)
        shader.set('size', v.galaxyRadius * dpr)
        shader.set('fade', v.resolve)
        shader.set('theta', tilt)
        shader.set('spin', v.spin)
        shader.set('roll', roll)
        if (shader === nebula && !detailedSky) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      disk.set('px', Math.min(2, dpr * 1.12))
      disk.set('tm', tm)
      gl.drawArrays(gl.POINTS, 0, count)
      stream(v)
      if (detailedSky) {
        nebula.bind()
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
    }
  }
  return {
    backend: 'webgl2',
    draw,
    dispose() {
      for (const free of release) free()
      gl.deleteTexture(cloudMap)
    },
  }
}
function cpuRenderer(c, detailedSky, seed, collection) {
  const g = c.getContext('2d')
  if (!g) throw Error('Canvas 2D unavailable')
  let data,
    colors,
    id = -1,
    lastSky = null
  function draw(v) {
    const { index, viewTilt: tilt, viewRoll: roll, dpr } = v
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, v.w, v.h)
    if (index < 0 || !v.resolve) return
    const stride = index === 3 ? 9 : 8
    if (index !== id || lastSky !== detailedSky) {
      lastSky = detailedSky
      id = index
      data = catalogue(collection, id, true, detailedSky, seed)
      colors = []
      const palette = new Map()
      for (let j = 0; j < data.length; j += stride) {
        const r = data[j + 3],
          b = data[j + 5],
          green = data[j + 4],
          power = Math.max(r, b, green, 0.0001)
        const rgb = [r, green, b].map((c) => Math.round((c / power) * 255))
        const key = rgb.join(',') + ',' + Math.round(Math.min(1, power * 1.35 + 0.017) * 64) / 64
        if (!palette.has(key)) palette.set(key, 'rgba(' + key + ')')
        colors.push(palette.get(key))
      }
    }
    const a = v.spin,
      cs = cos(a),
      sn = sin(a),
      ct = cos(tilt),
      st = sin(tilt)
    g.save()
    g.translate(v.gx, v.gy)
    g.rotate(roll)
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha = v.resolve
    for (let j = 0; j < data.length; j += stride) {
      let u = data[j],
        b = data[j + 1]
      const h = data[j + 2],
        z = v.galaxyRadius
      if (index === 3 && data[j + 8]) {
        const left = data[j + 8] > 0,
          move = left ? v.stream.left : v.stream.right
        const x = left ? -0.32 : 0.54,
          y = left ? 0.08 : -0.16,
          c = cos(move[2]),
          s = sin(move[2])
        const dx = u - x,
          dy = b - y
        u = x + move[0] + c * dx - s * dy
        b = y + move[1] + s * dx + c * dy
      }
      const axis = u * sn + b * cs,
        k = z / (1 - 0.24 * (axis * st + h * ct))
      const X = (u * cs - b * sn) * k,
        Y = (axis * ct - h * st) * k
      if (v.stream.shade)
        g.globalAlpha = v.resolve * (1 - 0.69 * v.stream.shade * (1 - ease(0.44, 0.8, sqrt(u * u + b * b))))
      if (data[j + 6] < 1) light(g, X, Y, (data[j + 6] * z) / 2, gold, min(1, data[j + 3]))
      else {
        g.fillStyle = colors[j / stride]
        g.fillRect(X, Y, 1.5, 1.5)
      }
    }
    const { data: particles, count } = v.stream
    for (let j = 0; j < count * 8; j += 8) {
      const u = particles[j],
        b = particles[j + 1],
        h = particles[j + 2],
        axis = u * sn + b * cs
      const k = v.galaxyRadius / (1 - 0.24 * (axis * st + h * ct))
      const X = (u * cs - b * sn) * k,
        Y = (axis * ct - h * st) * k
      const r = particles[j + 3],
        green = particles[j + 4],
        blue = particles[j + 5]
      const intensity = Math.max(r, green, blue)
      if (intensity < 0.027) continue
      const color = r > blue * 1.35 ? gold : blue > r * 1.18 ? ice : white
      const w = (particles[j + 6] * k) / 680
      g.globalAlpha = min(1, intensity)
      if (particles[j + 7] === 2) spark(g, X, Y, w * 0.185, color, -roll)
      else if (particles[j + 7] === 1) light(g, X, Y, w, color, 1)
      else {
        g.fillStyle = color === gold ? '#ffc069' : color === ice ? '#9ae4ff' : '#fff4d8'
        g.fillRect(X, Y, 1.42, 1.42)
      }
    }
    g.restore()
  }
  return {
    backend: 'canvas',
    draw,
    dispose() {
      data = colors = null
    },
  }
}
