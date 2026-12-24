// All positions are in image space: uv (0,0) is the top-left of the frame.
export const DUST = { spread: 2.4, life: 2.2 };
export const CROWS = { spread: 1.6, life: 1.8 };
export const KAMUI = { length: 2.4 };
// Shadow clones, furthest first: sideways shift, size, and when they appear
export const CLONES = [[-0.4, 0.62, 1.0], [0.4, 0.62, 1.15], [-0.17, 0.68, 0.85], [0.18, 0.68, 0.95], [-0.29, 0.82, 0.55], [0.3, 0.82, 0.7]];
export const CLONES_END = 6.1;

const f = (n) => n.toFixed(3);
const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform vec2 uOrigin;
uniform float uReach; // distance from uOrigin to the furthest bit of the person
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), w=fract(p); w=w*w*(3.-2.*w);
  return mix(mix(hash(i),hash(i+vec2(1,0)),w.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),w.x), w.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.28+noise(p*4.3+3.)*.17; }
// When (0..1) each point of the body goes. Shared by the body and its particles so they stay in step.
float dustOrder(vec2 uv){ vec2 a=vec2(uAspect,1.); float d=length((uv-uOrigin)*a)/uReach;
  return clamp(d*.75+(smoothstep(.2,.8,fbm(uv*a*7.))-.5)*.4+.12,0.,1.); }
float crowOrder(vec2 uv){ vec2 a=vec2(uAspect,1.);
  return clamp(uv.y*.5+smoothstep(.2,.8,noise(uv*a*9.))*.5,0.,1.); }
`;

export const QUAD_VS = `#version 300 es
uniform float uFlip; out vec2 uv;
void main(){ uv=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vec2 p=uv*2.-1.; gl_Position=vec4(p.x,p.y*uFlip,0,1); }`;

// r = person mask, g = the same mask grown a little so no outline of the person is left behind
export const DILATE_FS = `#version 300 es
precision highp float; uniform sampler2D uMask; in vec2 uv; out vec4 o;
void main(){ vec2 px=1./vec2(textureSize(uMask,0)); float m=0.;
  for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++) if(x*x+y*y<11) m=max(m,texture(uMask,uv+vec2(x,y)*px).r);
  o=vec4(texture(uMask,uv).r,m,0,1); }`;

// Remembers what is behind you. Colour is premultiplied by alpha, and alpha is how sure we are.
export const LEARN_FS = `#version 300 es
precision highp float; uniform sampler2D uFrame,uMask,uPrev; in vec2 uv; out vec4 o;
void main(){ vec4 p=texture(uPrev,uv);
  // One clear glimpse isn't proof: the tracker can miss part of you for a moment. Unproven spots start over.
  if(texture(uMask,uv).g>.08){ o=p.a>.95?p:vec4(0); return; }
  vec3 live=texture(uFrame,uv).rgb;
  vec3 c=p.a<.02?live:mix(p.rgb/p.a,live,p.a<.9?.5:.2);
  float a=min(1.,p.a+.12); o=vec4(c*a,a); }`;

// How far the room's colours have drifted from the saved picture, wherever the room is visible.
export const DRIFT_FS = `#version 300 es
precision highp float; uniform sampler2D uFrame,uMask,uSaved; in vec2 uv; out vec4 o;
void main(){ float known=texture(uMask,uv).g>.08?0.:1.;
  vec3 d=abs(texture(uFrame,uv).rgb-texture(uSaved,uv).rgb);
  known*=1.-smoothstep(.22,.35,max(d.r,max(d.g,d.b))); // a big jump is a stray arm, not the light
  o=vec4((texture(uFrame,uv).rgb-texture(uSaved,uv).rgb)*known,known); }`;

// Needs uFrame, uSaved, uDrift, uPlate, uUseSaved and uv. Shared by everything that hides you.
const ROOM = `vec3 tint(){ vec4 d=vec4(0); float w=1.; for(int i=3;i<10;i++){ d+=textureLod(uDrift,uv,float(i))*w; w*=.25; }
  return d.rgb/max(d.a,1e-5); }
// Anything here that isn't in the empty room. Catches arms and hands the person mask misses.
float extra(){ vec3 t=tint(); vec2 px=3./vec2(textureSize(uFrame,0)); float m=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 p=uv+vec2(x,y)*px;
    vec3 d=abs(texture(uFrame,p).rgb-texture(uSaved,p).rgb-t); m=max(m,max(d.r,max(d.g,d.b))); }
  return smoothstep(.09,.17,m); }
vec3 plate(vec3 live){
  // the saved picture, tinted to match the live room around you
  if(uUseSaved==1) return clamp(texture(uSaved,uv).rgb+tint(),0.,1.);
  vec4 s=textureLod(uPlate,uv,0.); if(s.a>.95) return s.rgb/s.a;
  vec4 sum=vec4(0); float w=1.; for(int i=0;i<10;i++){ sum+=textureLod(uPlate,uv,float(i))*w; w*=.2; }
  return sum.a>1e-10?sum.rgb/sum.a:live; }
`;

export const COMPOSITE_FS = `${COMMON}
uniform sampler2D uFrame,uMask,uPlate,uSaved,uDrift; uniform int uFx,uUseSaved; uniform float uT,uGrade; in vec2 uv; out vec4 o;
${ROOM}void main(){ vec3 c=texture(uFrame,uv).rgb;
  if(uFx>0){ vec2 m=texture(uMask,uv).rg; float body=smoothstep(.15,.5,m.g), inner=smoothstep(.3,.7,m.r);
    if(uUseSaved==1) body=max(body,extra());
    float grain=hash(floor(gl_FragCoord.xy/2.)), age, pre;
    if(uFx==1){ age=uT-dustOrder(uv)*${f(DUST.spread)}-grain*.22; pre=smoothstep(-.45,0.,age)*inner;
      vec3 ash=vec3(dot(c,vec3(.3,.59,.11)))*vec3(.62,.54,.47); c=mix(c,ash,pre*.85); }
    else { age=uT-crowOrder(uv)*${f(CROWS.spread)}-grain*.05; pre=smoothstep(-.4,-.05,age)*inner;
      c=mix(c,vec3(.02,.02,.03),pre); }
    c=mix(c,plate(c),smoothstep(0.,.07,age)*body); }
  float l=dot(c,vec3(.3,.59,.11)); vec2 q=uv-.5;
  c=mix(c,vec3(l*.95,l*.16,l*.14)*(1.-dot(q,q)*1.4),uGrade);
  o=vec4(c,1); }`;

// Kamui: you are wound up into a point at your eye
export const KAMUI_FS = `${COMMON}
uniform sampler2D uFrame,uMask,uPlate,uSaved,uDrift; uniform int uUseSaved; uniform float uT; in vec2 uv; out vec4 o;
${ROOM}
void main(){ float k=clamp(uT/${f(KAMUI.length - 0.2)},0.,1.); k=k*k*(1.6-.6*k);
  vec3 live=texture(uFrame,uv).rgb; vec2 a=vec2(uAspect,1.), d=(uv-uOrigin)*a; float r=length(d), s=max(1.-k,.002);
  float body=smoothstep(.15,.5,texture(uMask,uv).g); if(uUseSaved==1) body=max(body,extra());
  vec3 c=mix(live,plate(live),body);
  float turn=k*9.*exp(-r*2.2/s*.5), cs=cos(turn), sn=sin(turn); vec2 q=mat2(cs,sn,-sn,cs)*d/s, src=uOrigin+q/a;
  if(src.x>0.&&src.x<1.&&src.y>0.&&src.y<1.) c=mix(c,texture(uFrame,src).rgb,smoothstep(.3,.7,texture(uMask,src).r));
  float pull=sin(k*3.14159); // the air around the eye bends dark
  c*=1.-pull*.6*exp(-r*5.)*(.55+.45*sin(atan(d.y,d.x)*3.+log(r+.02)*9.+uT*16.));
  o=vec4(mix(live,c,smoothstep(0.,.05,k)),1); }`;

export const CLONES_FS = `${COMMON}
uniform sampler2D uFrame,uMask; uniform float uT; in vec2 uv; out vec4 o;
void main(){ vec3 live=texture(uFrame,uv).rgb, c=live;
  vec3 k[${CLONES.length}]=vec3[](${CLONES.map((v) => `vec3(${v.map(f)})`)});
  for(int i=0;i<${CLONES.length};i++){ if(uT<k[i].z+.12||uT>${f(CLONES_END)}) continue;
    vec2 p=vec2((uv.x-.5-k[i].x)/k[i].y+.5,(uv.y-1.)/k[i].y+1.);
    if(p.x<0.||p.x>1.||p.y<0.) continue;
    c=mix(c,texture(uFrame,p).rgb*(.55+.5*k[i].y),smoothstep(.35,.7,texture(uMask,p).r)); }
  o=vec4(mix(c,live,smoothstep(.3,.65,texture(uMask,uv).r)),1); }`;

// Whole-picture treatment for the overlay memes
export const LOOK_FS = `${COMMON}
uniform sampler2D uFrame; uniform vec2 uFocus; uniform vec4 uTint; uniform float uZoom,uBw,uSepia,uLines,uShake,uT; in vec2 uv; out vec4 o;
void main(){ vec2 a=vec2(uAspect,1.), jolt=(vec2(hash(vec2(floor(uT*30.),1.)),hash(vec2(floor(uT*30.),2.)))-.5)*.035*uShake;
  vec2 half_=vec2(.5/uZoom), c=clamp(uFocus,half_,1.-half_); // never zoom past the edge of the picture
  vec3 col=texture(uFrame,clamp(c+(uv-.5)/uZoom+jolt,0.,1.)).rgb;
  float l=dot(col,vec3(.3,.59,.11)), grain=hash(floor(gl_FragCoord.xy/1.5)+floor(uT*24.)*17.)-.5;
  vec2 q=uv-.5;
  col=mix(col,vec3(smoothstep(.03,.92,l)+grain*.09)*(1.-dot(q,q)*.9),uBw);
  col=mix(col,(vec3(l)*vec3(1.12,.93,.6)+vec3(.05,.03,0))*(1.-dot(q,q)*1.1),uSepia*.9);
  col=mix(col,col*uTint.rgb,clamp(uTint.a*(.45+dot(q,q)*2.2),0.,1.));
  vec2 r=(uv-.5)*a; float ang=atan(r.y,r.x)*28.;
  float ray=hash(vec2(floor(ang),floor(uT*14.))), inner=.42+.3*hash(vec2(floor(ang),floor(uT*14.)+9.));
  float line=step(.45,ray)*smoothstep(inner,inner+.25,length(r))*(1.-abs(fract(ang)-.5)*1.6);
  col=mix(col,vec3(1),clamp(line,0.,1.)*uLines);
  o=vec4(col,1); }`;
export const OVERLAY_FS = `#version 300 es
precision highp float; uniform sampler2D uArt; uniform float uMirror; in vec2 uv; out vec4 o;
void main(){ o=texture(uArt,vec2(mix(uv.x,1.-uv.x,uMirror),uv.y)); }`;

export const DUST_VS = `${COMMON}
uniform sampler2D uFrame,uMask; uniform ivec2 uGrid; uniform float uT,uCell; out vec4 vC;
void main(){ ivec2 cell=ivec2(gl_VertexID%uGrid.x,gl_VertexID/uGrid.x); vec2 id=vec2(cell), a=vec2(uAspect,1.);
  float h=hash(id+3.), h2=hash(id+91.); vec2 uv=(id+.5)/vec2(uGrid);
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; vC=vec4(0);
  if(texture(uMask,uv).r<.5) return;
  float age=uT-dustOrder(uv)*${f(DUST.spread)}-h*.2, life=${f(DUST.life - 0.2)}*(.6+.4*h2);
  if(age<0.||age>life) return;
  float k=age/life; float side=uOrigin.x<.5?1.:-1.;
  vec2 d=vec2(side*.85,-.5)*(.03*age+.13*age*age);
  d+=(vec2(noise(uv*a*6.+age*.9),noise(uv*a*6.+20.-age*.9))-.5)*.32*age;
  d+=(vec2(h,h2)-.5)*.09*age;
  vec2 p=uv+d/a; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);
  gl_PointSize=max(1.,uCell*mix(1.5,.6,k)*(.7+.6*h));
  vec3 c=texture(uFrame,uv).rgb, ash=vec3(dot(c,vec3(.3,.59,.11)))*vec3(.62,.54,.47);
  float al=1.-smoothstep(.45,1.,k); vC=vec4(mix(c,ash,.6+.3*h)*al,al); }`;
export const FLAT_FS = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ o=vC; }`;

// aV: x forward, y sideways, z = 1 on wings. aO: birthplace uv + two random numbers.
export const CROW_VS = `${COMMON}
layout(location=0) in vec3 aV; layout(location=1) in vec4 aO;
uniform float uT,uDir; uniform vec2 uCenter; out vec4 vC;
vec2 path(float t){ vec2 a=vec2(uAspect,1.), o=aO.xy*a; float s=aO.z;
  vec2 r=vec2(hash(aO.zw*91.),hash(aO.wz*57.))-.5;
  vec2 d=normalize((o-uCenter*a)*1.6+r*1.1+vec2(0,-.22));
  return o+d*((.12+.35*s)*t+.42*t*t)+vec2(sin(t*3.+s*40.),cos(t*2.6+s*70.))*.05*t; }
void main(){ float s=aO.z, s2=aO.w, age=uT-crowOrder(aO.xy)*${f(CROWS.spread)}+.2;
  gl_Position=vec4(2,2,2,1); vC=vec4(0); if(age<=0.||age>${f(CROWS.life + 0.2)}) return;
  vec2 a=vec2(uAspect,1.), p=path(age), v=path(age+.03)-p;
  vec2 fw=normalize(v*uDir+vec2(1e-5,0)), up=vec2(-fw.y,fw.x); if(up.y>0.) up=-up;
  float size=(.032+.038*s2)*(s2>.94?1.8:1.)*smoothstep(0.,.3,age)*(1.+age*.5);
  float w=abs(aV.y), tilt=.65+.5*s, ph=age*(13.+7.*s)+s*40.;
  float lift=w*sin(ph-w*.9)*.85;
  vec2 q=aV.z>.5?vec2(aV.x,aV.y*cos(tilt)+lift*sin(tilt)):aV.xy;
  p+=(fw*q.x+up*q.y)*size; p/=a;
  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);
  vC=vec4(vec3(.012,.012,.02)+vec3(.05,.052,.075)*w*smoothstep(-.5,1.,sin(ph))*aV.z,1); }`;

function crowMesh() {
  const v = [];
  const tri = (w, ...p) => p.forEach(([x, y]) => v.push(x, y, w));
  const fan = (w, c, ring) => ring.slice(1).forEach((p, i) => tri(w, c, ring[i], p));
  const body = [[0.5, 0], [0.36, 0.1], [0.05, 0.14], [-0.3, 0.07], [-0.42, 0], [-0.3, -0.06], [0.05, -0.13], [0.36, -0.08], [0.5, 0]];
  fan(0, [0, 0], body);
  const head = Array.from({ length: 11 }, (_, i) => [0.52 + 0.11 * Math.cos(i * Math.PI / 5), 0.04 + 0.1 * Math.sin(i * Math.PI / 5)]);
  fan(0, [0.52, 0.04], head);
  tri(0, [0.6, 0.09], [0.82, 0.01], [0.6, -0.01]);
  fan(0, [-0.3, 0], [[-0.78, 0.13], [-0.85, 0.05], [-0.8, 0], [-0.84, -0.06], [-0.74, -0.12]]);
  for (const s of [1, -1]) {
    const m = (x, y) => [x, y * s];
    tri(1, m(0.32, 0.04), m(-0.24, 0.04), m(0.42, 0.55));
    tri(1, m(-0.24, 0.04), m(-0.3, 0.5), m(0.42, 0.55));
    // finger feathers
    const tips = [[0.26, 1.12], [0.1, 1.12], [-0.06, 1.03], [-0.2, 0.89], [-0.31, 0.72]];
    const root = [[0.42, 0.55], [0.26, 0.58], [0.1, 0.57], [-0.06, 0.55], [-0.2, 0.52], [-0.3, 0.5]];
    tips.forEach((t, i) => tri(1, m(...root[i]), m(...t), m(...root[i + 1])));
    tri(1, m(0.42, 0.55), m(0.16, 0.97), m(-0.3, 0.5));
  }
  return new Float32Array(v);
}
export const CROW_MESH = crowMesh();
