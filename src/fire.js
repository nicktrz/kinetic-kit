export const fireFragment = `
precision highp float;
uniform float time;
uniform vec3 palette[4];
in vec4 plumage;
out vec4 color;
// Based on Hash without Sine, David Hoskins. See THIRD_PARTY.md.
float coalHash(vec2 q){
  vec3 b=fract(q.xyx*vec3(.1031,.103,.0973));
  b+=dot(b,b.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
float coal(vec2 p){
  vec2 q=floor(p),j=fract(p);
  j=j*j*(3.-2.*j);
  return mix(mix(coalHash(q),coalHash(q+vec2(1,0)),j.x),
    mix(coalHash(q+vec2(0,1)),coalHash(q+1.),j.x),j.y);
}
vec3 tempColor(float h){
  vec3 low=mix(palette[0],palette[1],smoothstep(.02,.46,h));
  vec3 mid=mix(low,palette[2],smoothstep(.35,.74,h));
  return mix(mid,palette[3],smoothstep(.66,1.,h));
}

vec4 fireVane(vec4 p){
  float u=p.x,v=p.y*2.-1.,m=p.z,a=p.w;
  float h=abs(v),t=time;
  if(m>13.5){
    float surge=coal(vec2(7.*u-t*4.8,11.*a));
    float glow=.5+.5*sin(u*13.-t*8.+a);
    float alpha=(1.-smoothstep(.0,1.,h))*sin(3.14159*u)*(.16+.78*surge*glow);
    if(alpha<.008)discard;
    return vec4(tempColor(.74+.22*surge+.11*glow)*alpha,alpha);
  }
  bool tail=m>5.5;
  float layer=tail?0.:m-3.;
  float pulse=t*(3.25+.64*cos(a*14.+m));
  float seed=a*31.7+6.85*m;
  float bend=coal(vec2(1.63*v+seed,6.*u-pulse));
  float q=v+.32*(bend-.5)+.095*sin(11.*u-6.*t+seed);
  float wave=coal(vec2(3.85*q+seed,6.3*u-1.42*pulse));
  // The secondary filaments leave the shaft at a shallow angle.
  float hook=u-.15*abs(q)-.053*q*q;
  float barb=coal(vec2(9.*q+wave,hook*25.-pulse*1.6+seed));
  float strand=coal(vec2(19.*q+2.6*wave+.64*barb,14.*u-1.8*pulse+seed));
  float lava=.47*wave+.29*barb+.24*strand;
  float shaft=1.-smoothstep(.015,.142+.29*fwidth(v),abs(v+.052*(wave-.5)));
  float rays=smoothstep(.4,.76,strand)*smoothstep(.22,.74,barb);
  float density=smoothstep(.27,.75,lava);
  float edge=1.-smoothstep(.61,1.12,h+.44*(.51-lava)+.19*(.51-wave));
  float lengthFade=1.-smoothstep(.88,1.17,u+.19*(.51-wave)+.07*h);
  float foot=smoothstep(0.,tail?.12:.18,u);
  float ridge=1.-smoothstep(.07,.87,h);
  float vane=smoothstep(.35,.91,u);
  float volume=.21+.59*density+.10*rays+.24*ridge*vane+.074*vane;
  volume=min(.94,volume);
  float alpha=mix(volume*edge*lengthFade,.94,shaft)*foot;
  float heat=.21+.34*u+.34*density+.12*rays+.15*strand+.086*sin(29.*a+m)
    -.21*h-.033*layer-.06*(tail?1.:0.);
  vec3 c=tempColor(heat);
  vec3 spine=tempColor(.67+.2*u+.13*barb+.07*wave);
  c=mix(c,spine,.91*shaft);
  if(alpha<.012)discard;
  return vec4(c*alpha,alpha);
}

vec4 burn(vec4 p){
  float u=p.x,v=p.y*2.-1.,z=p.w;
  float alpha;
  vec3 radiance;
  if(p.z>12.5){
    float curl=coal(vec2(u*5.-3.4*time,z*11.+v*.41));
    float glow=.5+.5*sin(u*8.-time*6.+z);
    alpha=(1.-smoothstep(.0,1.,abs(v)))*sin(3.141592*u)*(.15+.87*curl*glow);
    radiance=tempColor(.56+.36*curl+.27*glow);
  }else{
    float x=1.17*v;
    float radial=length(vec2(x,z));
    if(radial>1.17)discard;
    float heart=smoothstep(.35,.64,u)*(1.-smoothstep(.67,.89,u));
    float head=1.-smoothstep(.23,.36,u);
    float clock=time;
    float pulse=sin(6.9*clock-2.2*u);
    // Wide eddies drive thin streaks. Their phases drift between depths.
    float river=coal(vec2(x*2.35+z*.91,7.*u+clock*2.75));
    float twist=.23*sin(17.*u+5.4*clock+z*1.6)+.46*(river-.5);
    float q=x+twist+.21*z;
    float sheet=coal(vec2(5.5*q,11.*u+4.9*clock-1.6*z));
    float thread=coal(vec2(q*15.+sheet*1.35,15.*u+5.9*clock+3.*z));
    float fiber=coal(vec2(q*35.+2.7*sheet+thread,22.*u+6.6*clock));
    float flame=.60*sheet+.27*thread+.13*fiber;
    float trail=1.-smoothstep(.0,.11,abs(thread-.67));
    float gold=trail*sheet*smoothstep(-.4,.74,z);
    float density=smoothstep(.28,.76,flame);
    float edge=1.-smoothstep(.70,1.08,radial+.26*(.53-flame));
    float core=(1.-smoothstep(.08,.95,radial))*heart;
    float spine=1.-smoothstep(.09,.79,abs(x-.12*sin(12.*u+clock*3.)));
    float throat=smoothstep(.15,.43,u)*(1.-smoothstep(.42,.58,u));
    float heat=.11+.51*density+.13*river+.24*core+.12*heart
      +.047*pulse+.102*x-.105*z+.19*(fiber-.5)+.36*gold+.064*throat+.046*spine-.14*smoothstep(.72,.99,u);
    // Air at the nape, denser at the sternum and the join to the bill.
    float bridge=head*smoothstep(-.26,.55,x);
    float tau=(.026+.40*density*density+.115*core+.047*head+
      .042*spine+.26*gold+.22*bridge+.034*heart)*edge;
    alpha=(1.-exp(-tau))*(1.-smoothstep(.88,1.,u));
    if(alpha<.003)discard;
    radiance=tempColor(heat)+vec3(.20,.10,.045)*density;
  }
  return vec4(min(vec3(1.),radiance)*alpha,alpha);
}
vec4 faceLight(vec4 p){
  float u=p.x,v=p.y,m=p.z,alpha=1.;
  float t=time;
  vec3 c;
  if(m<16.5){
    bool lower=m>15.5;
    float qBill=lower?u*.716:u;
    float h=.5+.5*cos(6.283185*v);
    float eddy=coal(vec2(5.*h,6.*u-t*3.6));
    float flow=h+.17*(eddy-.5)+.042*sin(11.*u-4.*t+7.*h);
    float fiber=coal(vec2(15.*flow,7.*u-t*6.));
    float spark=coal(vec2(29.*flow+1.6*fiber,5.*u-t*5.));
    float heat=.35+.24*h+.32*eddy+.39*(fiber-.5)+.28*(spark-.5)-.39*u*u;
    float ridge=smoothstep(.89,1.,h);
    float line=exp(-1160.*pow(abs(h-.087-.018*eddy),2.));
    float curl=smoothstep(.60,.99,u);
    vec3 horn=tempColor(heat+.14*ridge+.22*curl);
    c=mix(vec3(.20,.036,.023),horn,.62+.24*eddy);
    c+=vec3(.98,.71,.30)*((.25+.32*fiber)*ridge+.44*smoothstep(.72,.94,spark)+line*(.71+.28*sin(9.*u-6.*t))+.19*curl);
    c*=.53+.47*smoothstep(.0,.062,h);
    if(lower)c*=vec3(.85,.67,.53);
    else{
      // The naris is recessed in the cere, tapered and half lit from below.
      vec2 q=vec2((u-.384)*17.,(h-.525+.53*(u-.384))*13.);
      float d=length(q);
      c*=1.-.72*(1.-smoothstep(.2,1.08,d));
      c+=vec3(.46,.20,.04)*exp(-17.*(d-1.13)*(d-1.13))*smoothstep(-.4,.4,q.y);
    }
    alpha=smoothstep(.02,.48,qBill+.25*(eddy-.46))*(.59+.44*fiber+.19*ridge+.22*line);
  }else if(m<17.5){
    float w=2.*v-1.;
    float fire=coal(vec2(5.*u-t*4.,1.4*w+p.w*17.));
    float trace=coal(vec2(5.*w+1.7*fire,6.*u-3.8*t+p.w));
    c=tempColor(.21+.41*fire+.27*trace+.14*abs(w));
    alpha=(1.-w*w)*(.48+.42*fire)*sin(3.141592*u);
  }else if(m<18.5){
    vec2 q=vec2((u-.57)*3.49,(v-.48)*1.48);
    q.y+=q.x*.11;
    float d=length(q),a=atan(q.y,q.x);
    float glint=coal(vec2(5.*cos(a),5.*sin(a)-2.4*t));
    float flame=.49+.35*q.y+.22*glint+.10*sin(a*22.+d*4.);
    vec3 iris=tempColor(flame)*(.79+.19*sin(4.*t+a));
    c=mix(vec3(.082,.009,.005),iris,smoothstep(.43,.58,d)*(1.-smoothstep(.82,1.,d)));
    c*=.39+.61*smoothstep(.11,.70,v);
    vec2 f=(q-vec2(.22+.092*sin(t*5.),-.23)) * vec2(.85,1.48);
    c+=vec3(1.,.86,.51)*exp(-36.*dot(f,f));
    c+=vec3(.37,.16,.07)*exp(-64.*(d-.74)*(d-.74))*smoothstep(.0,.7,q.y);
  }else{
    float l=coal(vec2(4.*u+3.*t,2.*v));
    c=tempColor(.19+.58*v+.18*l);
    if(m>19.5)c+=vec3(.25,.15,.02);
    alpha=(1.-smoothstep(.33,1.,v))*(.68+.3*l);
  }
  alpha=clamp(alpha,0.,1.);
  if(alpha<.006)discard;
  return vec4(min(vec3(1.),c)*alpha,alpha);
}

void main(){
 if(plumage.z>14.5)color=faceLight(plumage);
 else if(plumage.z>13.5)color=fireVane(plumage);
 else if(plumage.z>11.5)color=burn(plumage);
 else color=fireVane(plumage);
}`
