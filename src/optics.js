// Signed height waves in local glass coordinates (world units).
// Each row is [amplitude, kx, ky, kz, phase]. The broad variations belong
// to the wall, finer striae follow the draw direction on both surfaces.
const blownGlass = {
  wall: [
    [0.0108, 0.146, 0.069, -0.183, 1.42],
    [0.0081, -0.078, 0.272, 0.096, -0.75],
    [0.0048, 0.305, 0.106, 0.227, 2.14],
    [0.0027, -0.394, 0.54, 0.138, -1.34],
    [0.0017, 0.418, 0.903, -0.207, 1.93],
    [0.00076, -0.312, 1.536, 0.502, 0.66],
  ],
  surface: [
    [0.0137, -0.282, 0.039, 0.127, 2.1],
    [0.0091, 0.09, 0.473, -0.18, 0.58],
    [0.0052, 0.568, 0.338, 0.314, -1.03],
    [0.00274, -0.285, 0.947, 0.308, -0.46],
    [0.00128, 0.262, 1.862, -0.342, 2.13],
    [0.00052, -0.58, 2.75, 0.671, 0.89],
  ],
}
// Pack the signed height and its analytic gradient into one sample.
// All radii are evaluated on a seam-free sphere in the moving body frame.
function glassModes(waves) {
  return waves
    .map(([a, x, y, z, b]) => '  w+=mode(p,vec3(' + [x, y, z].join(',') + '),' + a + ',' + b + ');')
    .join('\n')
}
const blownGLSL = `
const float R=14.;
uniform float nominal, eta, reliefScale, rotation;
#define innerR (R-nominal)
mat3 glassFrame(){
  // Rotate the material independently of the environment.
  float a=rotation-azimuth;
  float ca=cos(a),sa=sin(a),c=cos(swing),s=sin(swing);
  return transpose(mat3(c,-s,0.,s,c,0.,0.,0.,1.)*
                   mat3(ca,0.,sa,0.,1.,0.,-sa,0.,ca));
}
vec4 mode(vec3 p,vec3 k,float a,float phase){
  float v=dot(p,k)+phase;
  return a*vec4(k*cos(v),sin(v));
}
vec4 drawLines(vec3 p){
  vec4 w=vec4(0.);
${glassModes(blownGlass.surface)}
  return w*reliefScale;
}
vec4 gauge(vec3 p){
  vec4 w=vec4(0.);
${glassModes(blownGlass.wall)}
  return vec4(0.,0.,0.,nominal)+w*reliefScale;
}
vec3 glassNormal(vec3 unit,vec3 slope,mat3 local){
  vec3 gradient=transpose(local)*slope;
  return normalize(unit-gradient+unit*dot(gradient,unit));
}
`

// Low-order radial offsets in the moving glass frame. The first pair
// gently draws the bowl down, the mixed terms change its two shoulders.
// Coefficient in world units, then powers of the unit x,y,z coordinates.
const contourTerms = [
  [0.058, 0, 2, 0],
  [0.058, 0, 3, 0],
  [-0.054, 2, 0, 0],
  [0.024, 3, 0, 0],
  [0.081, 1, 1, 0],
  [0.068, 2, 1, 0],
  [-0.12, 2, 2, 0],
  [0.036, 1, 0, 1],
  [0.014, 0, 1, 1],
]
// Keep an optically quiet area facing the disk. Use exactly the same
// polynomials for the perspective outline in Canvas and intersections in GLSL.
const clearBegin = 0.41,
  clearEnd = 0.78
function contourPolynomial(derivative = -1) {
  return contourTerms
    .map(([a, ...p]) => {
      if (derivative >= 0) a *= p[derivative]--
      if (!a) return ''
      return (a < 0 ? '' : '+') + a + p.map((m, i) => ('*n.' + 'xyz'[i]).repeat(m)).join('')
    })
    .join('')
}
const contourGLSL = `
vec4 form(vec3 n){
  float t=clamp((abs(n.z)-${clearBegin})/${clearEnd - clearBegin},0.,1.);
  float q=1.-t*t*(3.-2.*t);
  float h=0.${contourPolynomial()};
  vec3 gradient=vec3(${[0, 1, 2].map((i) => '0.' + contourPolynomial(i)).join(',')});
  gradient.z=gradient.z*q-6.*sign(n.z)*t*(1.-t)*h/${clearEnd - clearBegin};
  return reliefScale*vec4(gradient.xy*q,gradient.z,q*h);
}
// The silhouette is a perspective tangent, not the equator. Stationarity
// of r sin(theta)/(d-r cos(theta)) gives cos(theta)=r/d-r' sin(theta)/r.
float projectedRim(mat3 local,vec2 axis){
  float v=R/d,r=R;
  for(int i=0;i<3;i++){
    float u=sqrt(max(0.,1.-v*v));
    vec4 shape=form(local*vec3(axis*u,v));
    r=R+shape.w;
    float slope=dot(shape.xyz,local*vec3(axis*v,-u));
    v=clamp(r/d-slope*u/r,-1.,1.);
  }
  return f*r*sqrt(max(0.,1.-v*v))/(d-r*v);
}
// Refine the ray hit with spheres tangent to the radial graph. Shifting
// each centre by the tangential gradient stays stable at grazing angles.
vec3 shellHit(mat3 local,vec3 eye,vec3 ray,float b,float impact2){
  float t=b-sqrt(max(0.,R*R-impact2));
  for(int i=0;i<3;i++){
    vec3 n=normalize(eye+ray*t);
    vec4 shape=form(local*n);
    vec3 g=transpose(local)*shape.xyz;
    vec3 shift=g-n*dot(n,g);
    float along=b+dot(shift,ray);
    float disc=sq(R+shape.w)+along*along-d*d+2.*d*shift.z;
    t=along-sqrt(max(0.,disc));
  }
  return eye+ray*t;
}
vec4 skin(vec3 p){
  vec4 shape=form(p/R);
  return drawLines(p)+vec4(shape.xyz/R,shape.w);
}
`
const studioGLSL = `
precision highp float;
uniform vec2 center,res;
uniform float d,f,azimuth,swing;
const vec3 amber=vec3(1.,.51,.157), skyBlue=vec3(.23,.58,1.);
const float PI=3.14159265;
float sq(float v){return v*v;}
float sat(float v){return clamp(v,0.,1.);}
float bell(float x){return exp(-x*x);}
float softBox(vec2 p,vec2 size,float blur){
  vec2 q=abs(p)-size;
  return 1.-smoothstep(-blur,blur,max(q.x,q.y));
}
vec3 world(vec3 v){
  float c=cos(azimuth),s=sin(azimuth);
  return vec3(c*v.x+s*v.z,v.y,c*v.z-s*v.x);
}
vec3 display(vec3 c){
  // Shoulder compression only on bright reflections, with hot, pale cores.
  vec3 b=max(c-.69,vec3(0));
  return sqrt(max(vec3(0),min(c,vec3(.69))+.31*b/(.31+b)));
}
float grain(vec2 xy){return fract(52.982*fract(dot(xy,vec2(.06711056,.00583715))));}
vec3 lamp(vec3 ray,vec3 aim,float radius,float blur){
  float a=length(ray-normalize(aim))/radius;
  return amber*(1.-smoothstep(.61-blur,1.06+blur,a)+.16*exp(-a*a*.22));
}
vec3 roomLight(vec3 o,vec3 ray,float blur){
  vec3 v=world(ray),p=world(o);
  vec3 c=vec3(.006,.009,.017)+vec3(.035,.018,.006)*sat(v.x+.4);
  // Skylight, snow bank and a narrow strip of reflected candle light.
  c+=mix(vec3(.48,.62,.9),vec3(1.16,.85,.58),.5+.5*v.x)*smoothstep(.45,.88,v.y)*.095;
  c+=skyBlue*.088*bell((v.y+.34)*5.)*sat(-v.x);

  // A cool, elongated reflection from above the window.
  float strip=v.z+.138-.055*(v.y+.68);
  c+=vec3(.39,.66,.97)*bell((v.y+.66)*7.4)*smoothstep(.25,.62,-v.x)*
     (.47*bell(strip/(.013+blur))+.13*bell(strip/.081));
  float a=atan(v.x,v.z);
  c+=vec3(.74,1.,1.35)*softBox(vec2(a+2.35,v.y+.23),vec2(.052,.37),.038+blur)*2.12;
  c+=vec3(.48,.92,1.5)*softBox(vec2(a+2.58,v.y+.14),vec2(.017,.33),.014+blur)*1.6;
  c+=vec3(1.65,1.03,.47)*softBox(vec2(a-2.27,v.y+.16),vec2(.031,.48),.035+blur)*1.85;
  c+=vec3(1.1,.46,.165)*softBox(vec2(a-1.42,v.y+.53),vec2(.14,.46),.08+blur)*.48;
  c+=vec3(.56,1.,1.25)*bell((v.z+.71)*27.)*bell((v.x+.18)*1.75)*smoothstep(.2,.8,v.y)*1.3;
  c+=vec3(.31,.91,1.7)*bell((v.z+.58)*62.)*bell((v.x+.55)*3.4)*smoothstep(.2,.72,v.y)*1.45;
  c+=vec3(.35,.91,1.)*bell((v.y-.28)*34.)*smoothstep(.18,.98,-v.z)*.84;
  // Reflected points of a string of lights at finite distances.
  c+=6.2*lamp(v,vec3(36.,-34.,-17.)-p,.033,blur);
  c+=5.8*lamp(v,vec3(48.,-28.,-16.)-p,.06,blur);
  c+=2.5*lamp(v,vec3(51.,-23.,-14.)-p,.029,blur);
  c+=3.8*lamp(v,vec3(49.,-18.,-10.)-p,.039,blur);
  c+=4.2*lamp(v,vec3(44.,16.,-23.)-p,.045,blur);
  c+=2.1*lamp(v,vec3(42.,21.,-26.)-p,.027,blur);
  c+=2.6*lamp(v,vec3(-45.,18.,-11.)-p,.041,blur);
  c+=3.4*lamp(v,vec3(-47.,12.,-18.)-p,.027,blur);
  return c;
}
`
export const glassFragment =
  studioGLSL +
  `
uniform sampler2D scene,background,panorama;
${blownGLSL}
${contourGLSL}
uniform bool usePanorama;
vec3 reflectLight(vec3 point,vec3 direction,float blur){
  if(!usePanorama)return roomLight(point,direction,blur);
  vec3 v=world(direction);
  vec2 tex=vec2(.5+atan(v.x,v.z)/(2.*PI),.5+asin(clamp(v.y,-1.,1.))/PI);
  vec3 col=texture(panorama,tex).rgb;
  return 3.*col*col;
}

uniform vec3 diskN;
uniform float diskPlane;
out vec4 color;

float fresnel(float a,float b){
  return .5*(sq((a-eta*b)/(a+eta*b))+sq((eta*a-b)/(eta*a+b)));
}
void main(){
  vec2 screen=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  vec2 offset=screen-center;
  vec3 ray=normalize(vec3(offset,-f)),eye=vec3(0.,0.,d);
  mat3 local=glassFrame();
  float radial=length(offset);
  vec2 axis=radial>.001?offset/radial:vec2(1.,0.);
  float edgeRadius=projectedRim(local,axis);
  if(radial>edgeRadius+.5)discard;
  float rim=radial/edgeRadius;
  float b=-d*ray.z;
  vec3 shell=shellHit(local,eye,ray,b,d*d-b*b);
  vec3 normal0=normalize(shell);
  float cos0=max(.0001,-dot(ray,normal0));
  vec4 relief=drawLines(local*(normal0*R));
  vec4 shape=form(local*normal0);
  vec3 outer=shell-ray*relief.w/max(.26,cos0);
  vec3 N=glassNormal(normalize(outer),(R*relief.xyz+shape.xyz)/(R+shape.w),local);

  float incidence=max(.0001,-dot(ray,N));
  vec3 glassRay=refract(ray,N,1./eta);
  float a=-dot(outer,glassRay);
  float root=dot(outer,outer);
  float seed=a-sqrt(max(0.,a*a-root+sq(innerR+shape.w)));
  vec3 atWall=local*(R*normalize(outer+seed*glassRay));
  vec4 front=gauge(atWall);
  vec4 lining=skin(atWall)-front;
  float innerRadius=R+lining.w;
  float wall=a-sqrt(max(0.,a*a-root+sq(innerRadius)));
  vec3 inside=outer+wall*glassRay;
  vec3 Ni=glassNormal(normalize(inside),lining.xyz*(R/innerRadius),local);
  vec3 through=refract(glassRay,Ni,eta);
  float T=dot(through,through);
  float F=fresnel(incidence,-dot(glassRay,N));
  float Fi=fresnel(max(.0001,-dot(through,Ni)),-dot(glassRay,Ni));
  float focus=smoothstep(0.,4.9,d-R);
  vec2 uv=screen/res;
  // Reproject the refracted ray into the supplied interior plane.
  vec2 warped=uv;
  if(T>.5){
    float t=clamp((diskPlane-dot(inside,diskN))/min(-.08,dot(through,diskN)),0.,-2.*dot(inside,through));
    vec3 hit=inside+t*through;
    warped=(center+f*hit.xy/(d-hit.z))/res;
  }
  vec2 delta=(warped-uv)*focus;
  vec3 base=texture(scene,uv+delta).rgb;
  if(incidence<.51){
    base.r=texture(scene,uv+delta*.979).r;
    base.b=texture(scene,uv+delta*1.029).b;
  }
  vec3 ref=reflect(ray,N);

  vec3 env=reflectLight(outer,ref,.004+.045*(1.-focus));
  // Secondary reflection on the back of the front glass wall.
  vec3 bounce=reflect(glassRay,Ni);
  float ob=dot(inside,bounce);
  float leave=sqrt(ob*ob+sq(R+shape.w)-sq(innerRadius))-ob;
  vec4 exitSkin=skin(local*(R*normalize(inside+bounce*leave)));
  leave=sqrt(ob*ob+sq(R+exitSkin.w)-sq(innerRadius))-ob;
  vec3 exitP=inside+bounce*leave;
  vec3 exitN=glassNormal(normalize(exitP),exitSkin.xyz,local);
  vec3 second=refract(bounce,-exitN,eta);
  float Fe=fresnel(max(.0001,dot(second,exitN)),dot(bounce,exitN));
  vec3 ghost=vec3(0.);
  if(dot(second,second)>.5){
    ghost=reflectLight(exitP,second,.022);
  }
  vec3 density=vec3(.23,.081,.02);
  vec3 absorb=exp(-density*wall);
  vec3 echoPass=exp(-density*(wall+leave))*Fi*(1.-F)*(1.-Fe);
  float thickness=1.-incidence;
  vec3 transmission=base*base*absorb*(1.-F)*(1.-Fi);
  // Cross the hollow interior and both interfaces of the rear wall.
  // Empty areas in the interior reveal the backdrop through the rear wall.
  if(T>.5){
    float chord=max(0.,-2.*dot(inside,through));
    vec3 backPoint=local*(R*normalize(inside+chord*through));
    vec4 back=skin(backPoint)-gauge(backPoint);
    // Correct the far intersection for the thickness on the opposite side.
    float discRear=.25*chord*chord+sq(R+back.w)-sq(innerRadius);
    chord=.5*chord+sqrt(max(0.,discRear));
    vec3 rear=inside+chord*through;
    vec3 rearN=glassNormal(normalize(rear),back.xyz*(R/(R+back.w)),local);
    vec3 inRear=refract(through,-rearN,1./eta);
    float h=dot(rear,inRear);
    float backWall=sqrt(h*h+sq(R+back.w+nominal)-dot(rear,rear))-h;
    vec4 backSkin=skin(local*(R*normalize(rear+inRear*backWall)));
    backWall=sqrt(h*h+sq(R+backSkin.w)-dot(rear,rear))-h;
    vec3 last=rear+inRear*backWall;
    vec3 lastN=glassNormal(normalize(last),backSkin.xyz,local);
    vec3 outDir=refract(inRear,-lastN,eta);
    vec3 sampleP=last+outDir*(last.z+26.)/max(.18,-outDir.z);
    vec2 backUV=(center+f*sampleP.xy/(d+26.))/res;
    vec2 border=min(backUV,1.-backUV);
    backUV=mix(uv,backUV,smoothstep(.0,.064,min(border.x,border.y)));
    vec3 room=texture(background,backUV).rgb;
    float clear=1.-texture(scene,uv+delta).a;
    float atEdge=smoothstep(.025,.25,-outDir.z);
    float Fr=fresnel(max(.0001,dot(through,rearN)),dot(inRear,rearN));
    float Fl=fresnel(max(.0001,dot(outDir,lastN)),dot(inRear,lastN));
    float gain=clear*atEdge*(1.-Fi)*(1.-F)*(1.-Fr)*(1.-Fl)*smoothstep(0.,.04,discRear);
    transmission+=room*room*absorb*exp(-density*backWall)*gain;
  }
  vec3 spec=env*F+ghost*echoPass;
  // Critical-angle band, multiple internal bounces in the very edge.

  vec3 halo=mix(vec3(.10,.51,.73),vec3(.84,.435,.155),sat(.51+N.x*.64));
  // Let the rim pick up the window, the cold key, and the snow below.
  // Leave the intervening arcs dark enough for the wall to disappear.
  vec2 rad=offset/max(1.,length(offset));
  float left=bell((rad.y+.18)*3.9)*smoothstep(.42,.93,-rad.x);
  float right=bell((rad.y+.58)*4.6)*smoothstep(.24,.73,rad.x);
  float lamp=bell((rad.y-.21)*6.)*smoothstep(.48,.92,rad.x);
  float snow=smoothstep(.66,.99,rad.y);
  float key=left+.95*right+.45*lamp;
  // Locate the critical line from the actual slope at the inner surface.
  // The local change in impact parameter also changes the band's width.
  float impact=eta*length(cross(glassRay,Ni));
  float critical=clamp(rim+(1.-impact)*innerRadius/R*sqrt((d*d-R*R)/(d*d-sq(innerRadius)))/
    max(.3,sq(ray.z)),.85,.998);
  float band=1.-critical;
  float zone=1.-1.74*band;
  float variation=smoothstep(-.022,.02,front.w-nominal);
  float light=dot(spec,vec3(.22,.63,.15));
  float crown=bell((rad.x+.27)*4.2)*smoothstep(.76,.97,-rad.y);
  float arc=.009+.80*key+.075*snow+.23*smoothstep(.02,.19,light)+.087*crown;
  float edge=smoothstep(.97,.995,rim);
  spec+=halo*(.023*pow(thickness,1.8)+arc*(.15*edge+(.17+.5*variation)*bell((rim-critical)*419.)));
  spec+=vec3(.8,.96,1.)*bell((1.-rim)*305.)*arc*.68;
  spec+=halo*((.43-.39*variation)*bell((rim-zone)*370.)+.15*bell((rim-1.+1.2*band)*126.))*arc;
  spec+=vec3(.19,.42,.71)*bell((rim-.92)*15.)*(.04+left*.34+.13*snow);
  vec3 result=display(transmission+spec);
  float coverage=sat(.5+(edgeRadius-radial));
  vec3 film=mix(base,result,focus);
    color=vec4(film*coverage,coverage);
}
`
