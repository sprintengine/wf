import*as u from"three";import{Q as ve,p as ke,n as Ge,o as Pe,a as Ie,r as G,w as Ee,c as Ve,b as x,h as we,L as Oe,S as _e,G as je,d as He,s as Qe,e as $e,f as Ke,l as Xe}from"./ocean.js";const Ye=""+new URL("donabate-back.jpg",import.meta.url).href,Se=""+new URL("donabate-bed-bay.png",import.meta.url).href,Ze=""+new URL("donabate-bed-near.png",import.meta.url).href,Je=""+new URL("donabate-chop.jpg",import.meta.url).href,e0=""+new URL("donabate-dull.jpg",import.meta.url).href,t0=""+new URL("donabate-foam.png",import.meta.url).href,a0=""+new URL("donabate-front.webp",import.meta.url).href;function o0(l){return()=>{l=l+1831565813|0;let c=Math.imul(l^l>>>15,1|l);return c=c+Math.imul(c^c>>>7,61|c)^c,((c^c>>>14)>>>0)/4294967296}}function u0(l,c){const i=new u.DataTexture(l,c,c,u.RGBAFormat);return i.wrapS=i.wrapT=u.RepeatWrapping,i.magFilter=u.LinearFilter,i.minFilter=u.LinearMipmapLinearFilter,i.generateMipmaps=!0,i.anisotropy=8,i.needsUpdate=!0,i}function r0(l=512){const c=o0(21),i=v=>{const z=Array.from({length:v*v},()=>[c(),c()]);return(A,T)=>{const y=A*v,F=T*v,w=Math.floor(y),U=Math.floor(F);let d=9,o=9;for(let R=-1;R<2;R++)for(let D=-1;D<2;D++){const b=z[(U+R+v)%v*v+(w+D+v)%v],M=Math.hypot(w+D+b[0]-y,U+R+b[1]-F);M<d?(o=d,d=M):M<o&&(o=M)}return[d,o]}},p=v=>{const z=Array.from({length:v*v},()=>c());return(A,T)=>{const y=A*v,F=T*v,w=Math.floor(y),U=Math.floor(F),d=b=>b*b*(3-2*b),o=d(y-w),R=d(F-U),D=(b,M)=>z[(U+M)%v*v+(w+b)%v];return(D(0,0)*(1-o)+D(1,0)*o)*(1-R)+(D(0,1)*(1-o)+D(1,1)*o)*R}},C=i(7),h=i(17),g=i(60),N=[4,8,16,32,64].map(p),q=v=>v-Math.floor(v),S=new Uint8Array(l*l*4);for(let v=0;v<l;v++)for(let z=0;z<l;z++){const A=z/l,T=v/l;let y=0;N.forEach((M,_)=>y+=M(A,T)*.5**(_+1));const F=q(A+.05*(N[1](A,T)-.5)+.02*(N[3](A,T)-.5)),w=q(T+.05*(N[2](A,T)-.5)+.02*(N[3](T,A)-.5)),[U,d]=C(F,w),[o,R]=h(F,w),D=Math.max(1-(d-U)*2.6,.72*(1-(R-o)*2.4)),b=(v*l+z)*4;S[b]=255*Math.max(0,Math.min(1,D)),S[b+1]=255*Math.min(1,y*1.03),S[b+2]=255*Math.max(0,1-g(A,T)[0]*1.2),S[b+3]=255}return u0(S,l)}const re=.04,l0=`uniform sampler2D uSurf, uSurfFoam;
uniform vec4 uSurfAt, uSurfSize;
vec2 surfUv(vec2 p){ p -= uSurfAt.xy; vec2 a = uSurfAt.zw; return vec2(dot(p, a), dot(p, vec2(-a.y, a.x))) / uSurfSize.xy; }
vec2 surfPlace(vec2 u){ u *= uSurfSize.xy; vec2 a = uSurfAt.zw; return uSurfAt.xy + a * u.x + vec2(-a.y, a.x) * u.y; }
float inSurf(vec2 u){
vec2 far = (1.0 - u) * uSurfSize.xy;
return step(0.0, u.x) * smoothstep(8.0, 60.0, far.x) * smoothstep(8.0, 90.0, far.y) * smoothstep(4.0, 30.0, u.y * uSurfSize.y);
}
`,n0=`uniform sampler2D uWas, uFloor; in vec2 vUv; out vec4 o;
const float G = 9.81, DT = ${re.toFixed(3)};
ivec2 size; ivec2 me;
ivec2 cl(ivec2 i){ return clamp(i, ivec2(0), size - 1); }
vec4 S(int x, int y){ return texelFetch(uWas, cl(me + ivec2(x, y)), 0); }
float D(int x, int y){ return uTide - texelFetch(uFloor, cl(me + ivec2(x, y)), 0).r; }
float through(float v, float e0, float d0, float e1, float d1){
return max((v > 1e-4 ? e0 : v < -1e-4 ? e1 : max(e0, e1)) + min(d0, d1), 0.0);
}
`,s0=`void main(){
vec2 p = surfPlace(vUv); float d = uTide - texture(uFloor, vUv).r;
float e = d > 0.0 ? clamp(swellAt(p), -0.3 * d, 0.3 * d) : -d;
o = vec4(e, d > 0.05 ? -e * sqrt(9.81 / max(d, 0.3)) : 0.0, 0.0, 0.0);
}
`,c0=`void main(){
size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
vec4 c = S(0, 0), l = S(-1, 0), ll = S(-2, 0), r = S(1, 0), b = S(0, -1), t = S(0, 1), bb = S(0, -2), lt = S(-1, 1), rb = S(1, -1);
float dc = D(0, 0), dl = D(-1, 0), dll = D(-2, 0), dr = D(1, 0), db = D(0, -1), dbb = D(0, -2), dt = D(0, 1);
float hc = max(c.x + dc, 0.0), hl = max(l.x + dl, 0.0), hb = max(b.x + db, 0.0);
vec2 cell = uSurfSize.zw * uSurfSize.xy;
float u = c.y, q0 = l.y * through(l.y, ll.x, dll, l.x, dl), q1 = u * through(u, l.x, dl, c.x, dc), q2 = r.y * through(r.y, c.x, dc, r.x, dr);
float ql = 0.5 * (q0 + q1), qr = 0.5 * (q1 + q2), ul = ql > 0.0 ? l.y : u, ur = qr > 0.0 ? u : r.y;
float deep = max(0.5 * (hc + hl), 0.04), across = 0.25 * (c.z + l.z + t.z + lt.z);
float a = ((qr * ur - ql * ul) - u * (qr - ql)) / cell.x / deep + across * (across > 0.0 ? u - b.y : t.y - u) / cell.y;
float du = -DT * (a + G * (c.x - l.x) / cell.x);
float v = c.z, p0 = b.z * through(b.z, bb.x, dbb, b.x, db), p1 = v * through(v, b.x, db, c.x, dc), p2 = t.z * through(t.z, c.x, dc, t.x, dt);
float pl = 0.5 * (p0 + p1), pr = 0.5 * (p1 + p2), vl = pl > 0.0 ? b.z : v, vr = pr > 0.0 ? v : t.z;
float deepB = max(0.5 * (hc + hb), 0.04), over = 0.25 * (c.y + r.y + b.y + rb.y);
float e = ((pr * vr - pl * vl) - v * (pr - pl)) / cell.y / deepB + over * (over > 0.0 ? v - l.z : r.z - v) / cell.x;
float dv = -DT * (e + G * (c.x - b.x) / cell.y);
float slack = pow(min(deep, 2.5), 2.0) / 3.0 / (cell.x * cell.x) * (1.0 - clamp(2.0 * max(c.w, l.w), 0.0, 1.0)) * smoothstep(0.12, 0.45, deep);
o = vec4(du, dv, slack, 0.0);
}
`,i0=`uniform sampler2D uPush;
void main(){
size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
vec4 c = S(0, 0), l = S(-1, 0), b = S(0, -1); float dc = D(0, 0), dl = D(-1, 0), db = D(0, -1);
vec3 push = texelFetch(uPush, me, 0).xyz;
float du = push.x;
if (push.z > 0.01) {
float r = 1.0 + 0.5 / push.z - sqrt(1.0 / push.z + 0.25 / (push.z * push.z)), g = (1.0 - r) / (1.0 + r), all = g;
du *= g;
for (int i = 1; i < 6; i++) { g *= r; du += g * (texelFetch(uPush, cl(me + ivec2(i, 0)), 0).x + texelFetch(uPush, cl(me - ivec2(i, 0)), 0).x); all += 2.0 * g; }
du *= mix(1.0, 1.0 / all, 0.5);
}
float hc = max(c.x + dc, 0.0), hl = max(l.x + dl, 0.0), hb = max(b.x + db, 0.0);
float u = c.y + du, v = c.z + push.y, fast = length(vec2(u, v));
u /= 1.0 + DT * 0.005 * fast / max(0.5 * (hc + hl), 0.03); v /= 1.0 + DT * 0.005 * fast / max(0.5 * (hc + hb), 0.03);
if (through(u, l.x, dl, c.x, dc) < 0.006) u = 0.0;
if (through(v, b.x, db, c.x, dc) < 0.006) v = 0.0;
if (me.x == size.x - 1) {
u = -sqrt(G / max(dc, 0.5)) * (2.0 * swellAt(surfPlace(vUv)) - c.x); v = 0.0;
}
if (me.x == 0) u = 0.0;
if (me.y == 0) v = min(v, 0.0);
o = vec4(c.x, clamp(u, -9.0, 9.0), clamp(v, -6.0, 6.0), c.w);
}
`,v0=`void main(){
size = textureSize(uWas, 0); me = ivec2(gl_FragCoord.xy);
vec4 c = S(0, 0), l = S(-1, 0), r = S(1, 0), b = S(0, -1), t = S(0, 1);
float dc = D(0, 0), dl = D(-1, 0), dr = D(1, 0), db = D(0, -1), dt = D(0, 1);
vec2 cell = uSurfSize.zw * uSurfSize.xy;
float q1 = c.y * through(c.y, l.x, dl, c.x, dc), q2 = r.y * through(r.y, c.x, dc, r.x, dr);
float p1 = c.z * through(c.z, b.x, db, c.x, dc), p2 = t.z * through(t.z, c.x, dc, t.x, dt);
if (me.x == size.x - 1) q2 = q1;
if (me.y == size.y - 1) p2 = p1;
float e = max(c.x - DT * ((q2 - q1) / cell.x + (p2 - p1) / cell.y), -dc), h = max(e + dc, 0.05), fast = sqrt(G * h);
vec2 way = vec2(0.5 * (c.y + r.y), 0.5 * (c.z + t.z)); way = way.x < -0.02 ? normalize(way) : vec2(-1.0, 0.0);
float was = texture(uWas, vUv - way * fast * DT / uSurfSize.xy).w * ${Math.exp(-re/.6).toFixed(4)};
vec2 pl = surfPlace(vUv); float uneven = clamp(0.5 + 1.5 * (0.45 * n2(pl * 0.0061 + uTime * vec2(0.0031, 0.0023)) + 0.55 * n2(pl.yx * 0.024 + uTime * vec2(-0.0027, 0.0041)) - 0.5), 0.0, 1.0);
float from = mix(uBreak * mix(0.70, 1.65, uneven), 0.42 * uBreak, smoothstep(0.1, 0.35, was));
float rise = (e - c.x) / DT / fast;
float now = max(smoothstep(from, from * 1.25, rise), smoothstep(0.03, 0.07, rise) * smoothstep(0.24, 0.36, e / max(dc, 0.10) * mix(1.15, 0.8, uneven)) * step(dc, 1.4)) * step(0.05, e + dc) * smoothstep(1.0, 0.94, vUv.x);
o = vec4(e, c.y, c.z, max(now, was) * step(0.02, e + dc));
if (!(abs(o.x) < 50.0 && abs(o.y) < 50.0 && abs(o.z) < 50.0)) o = vec4(max(0.0, -dc), 0.0, 0.0, 0.0);
}
`,p0=`uniform sampler2D uOld; uniform float uDt;
void main(){
vec4 s = texture(uWas, vUv); vec2 back = vUv - s.yz * uDt / uSurfSize.xy, was = texture(uOld, back).rg;
float h = s.x + uTide - texture(uFloor, vUv).r, fresh = max(s.w, was.r * exp(-uDt / 0.9));
o = vec4(fresh, max(fresh, was.g * exp(-uDt / mix(5.0, 11.0, smoothstep(0.2, 1.5, h)))) * smoothstep(0.0, 0.03, h), 0.0, 1.0);
}
`;function m0(l,c,i,p,C){const[h,g]=l.n,[N,q]=l.cell,S=l.facing*Math.PI/180,v=[Math.sin(S),-Math.cos(S)],z=new Uint16Array(h*g);for(let B=0;B<g;B++)for(let j=0;j<h;j++){const H=(j+.5)*N,te=(B+.5)*q;z[B*h+j]=u.DataUtils.toHalfFloat(C(l.x+v[0]*H-v[1]*te,l.y-v[1]*H-v[0]*te))}const A={value:new u.DataTexture(z,h,g,u.RedFormat,u.HalfFloatType)};A.value.minFilter=A.value.magFilter=u.LinearFilter,A.value.needsUpdate=!0;const T=B=>new u.WebGLRenderTarget(h,g,{type:B,depthBuffer:!1});let[y,F]=[0,1].map(()=>T(u.HalfFloatType)),[w,U]=[0,1].map(()=>T(u.UnsignedByteType));const d=T(u.HalfFloatType),o={value:y.texture},R={value:w.texture},D={value:.06},b={...p,uFloor:A,uWas:o,uOld:R,uDt:D,uPush:{value:d.texture}};p.uSurfAt.value.set(l.x,-295,v[0],v[1]),p.uSurfSize.value.set(h*N,g*q,1/h,1/g);const M=B=>new u.ShaderMaterial({glslVersion:u.GLSL3,vertexShader:ve,fragmentShader:i+n0+B,uniforms:b,depthTest:!1,depthWrite:!1}),_=M(s0),J=M(c0),E=M(i0),ee=M(v0),k=M(p0),P=()=>{[y,F]=[F,y],o.value=y.texture};let K=0;return{start(){c(_,F),P(),K=0},run(B,j){for(K=Math.min(K+B,1);K>=re;)K-=re,j(K),c(J,d),c(E,F),P(),c(ee,F),P();D.value=B,c(k,U),[w,U]=[U,w],R.value=w.texture,p.uSurf.value=y.texture,p.uSurfFoam.value=w.texture},stop(){for(const B of[y,F,w,U,d])B.dispose();A.value.dispose()}}}const f={lat:53.476222,lon:-6.118269,turn:2.32,near:{x:700,y:-200,half:1600,n:512},bay:{x:5200,y:-600,half:7168,n:512},facing:115,water:{x:520,y:-40},open:{x:5200,y:-600},surf:{x:68,y:295,facing:115,n:[512,480],cell:[1,2]},slope:.02,photo:{yaw:163.4,w:2e3,focal:990,horizon:771,frame:{x:1035,x0:330,x1:1740,y0:430,y1:1222}},camera:{x:106,high:8.4}};async function Ae(l){const c=await(await fetch(l)).blob(),i=await createImageBitmap(c,{colorSpaceConversion:"none",premultiplyAlpha:"none"}),p=document.createElement("canvas");p.width=i.width,p.height=i.height;const C=p.getContext("2d",{willReadFrequently:!0});return C.drawImage(i,0,0),C.getImageData(0,0,p.width,p.height).data}async function f0(l){const c=await Ae(l),i=new Float32Array(c.length/4);for(let p=0;p<i.length;p++)i[p]=(c[p*4]*256+c[p*4+1])/50-100;return i}async function x0(l){const c=await Ae(l);return Float32Array.from({length:c.length/4},(i,p)=>c[p*4+2]/5)}function be(l,c,i){const p=c/i,C=new Float32Array(p*p);for(let h=0;h<p;h++)for(let g=0;g<p;g++){let N=0;for(let q=0;q<i;q++)for(let S=0;S<i;S++)N+=l[(h*i+q)*c+g*i+S];C[h*p+g]=N/i/i}return C}const h0=75,d0=4e3,y0=u.DataUtils.toHalfFloat;function ue(l,c,i=!1){const p=new u.DataTexture(Uint16Array.from(l,y0),c,c,i?u.RGFormat:u.RedFormat,u.HalfFloatType);return p.minFilter=p.magFilter=u.LinearFilter,p.needsUpdate=!0,p}const ge=(l,c,i,p)=>{const C=2*l.half/l.n,h=x((i-l.x+l.half)/C-.5,0,l.n-1.01),g=x((l.y+l.half-p)/C-.5,0,l.n-1.01),N=h|0,q=g|0,S=h-N,v=g-q,z=q*l.n+N;return(c[z]*(1-S)+c[z+1]*S)*(1-v)+(c[z+l.n]*(1-S)+c[z+l.n+1]*S)*v},ie=`precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uBedN, uBedB, uSN0, uSN1, uAN0, uAN1, uSB0, uSB1, uAB0, uAB1, uSea, uNoise;
uniform vec4 uSwellW[2];
uniform float uRaised;
uniform vec4 uBoxN, uBoxB;
uniform sampler2D uTA, uTB; uniform vec2 uTile; uniform float uMss; uniform float uTide, uSwell, uTime, uChopScale, uWind, uWetTop;
uniform vec2 uWindDir;
uniform vec3 uSun, uSunCol, uAmb, uFog;
uniform float uCloud, uDay, uHaze, uRain, uGust;
uniform float uOpen, uShort;
uniform sampler2D uPlate, uDull; uniform float uGrey; uniform vec3 uShot;
uniform vec4 uGrade; uniform float uStand, uBreak;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
${Oe}
${_e}
${je}
${l0}
vec2 plateUv(vec3 v){
vec2 f = vec2(sin(uShot.x), -cos(uShot.x)), r = vec2(-f.y, f.x);
float z = max(dot(v.xz, f), 0.05);
return vec2(0.5 + uShot.y * dot(v.xz, r) / z, 0.29909 + 0.9 * v.y / z);
}
vec3 plate(vec2 u, float lod){
float up = smoothstep(0.36, 0.70, u.y);
u.x += uShot.z * up;
u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.992);
vec3 c = lowSky(lin(textureLod(uPlate, u, lod).rgb), (u.y - 0.29909) / 0.9, atan((u.x - 0.5) / uShot.y) + uShot.x - atan(uSun.x, -uSun.z));
return uGrey > 0.004 ? mix(c, lin(textureLod(uDull, u, lod).rgb), uGrey) : c;
}
vec3 graded(vec3 c){
float y = dot(c, vec3(0.30, 0.59, 0.11));
return mix(c, vec3(y) * vec3(0.985, 1.0, 1.015), uGrade.w) * uGrade.rgb;
}
vec2 boxUv(vec4 b, vec2 p){ return (p - b.xy) / (2.0 * b.z) + 0.5; }
bool inNear(vec2 p){ vec2 u = abs(p - uBoxN.xy); return max(u.x, u.y) < uBoxN.z - 14.0; }
float bedAt(vec2 p){
if (inNear(p)) return texture(uBedN, boxUv(uBoxN, p)).r;
return texture(uBedB, clamp(boxUv(uBoxB, p), 0.001, 0.999)).r;
}
vec4 grab(sampler2D t, vec2 u){
ivec2 s = textureSize(t, 0);
vec2 q = clamp(u * vec2(s) - 0.5, vec2(0.0), vec2(s) - 1.001);
ivec2 i = ivec2(q); vec2 f = q - vec2(i);
return mix(mix(texelFetch(t, i, 0), texelFetch(t, i + ivec2(1,0), 0), f.x),
mix(texelFetch(t, i + ivec2(0,1), 0), texelFetch(t, i + ivec2(1,1), 0), f.x), f.y);
}
float n2(vec2 p){ return texture(uNoise, p).r; }
struct Sea { vec3 d; float brk; float surf; float depth; float env; };
float swellAt(vec2 p){
vec2 u = boxUv(uBoxN, p);
float n1 = n2(p * 0.0031 + uTime * vec2(0.0011, 0.0007)), n3 = n2(p.yx * 0.0078 - uTime * vec2(0.0016, 0.0012));
float n4 = n2(p * 0.021 + uTime * vec2(0.0021, -0.0034));
return uSwell * mix(1.0, mix(0.30, 1.85, clamp(0.5 * n1 + 0.5 * n3, 0.0, 1.0)) * mix(0.10, 1.95, smoothstep(0.30, 0.70, n4)), uShort) * (dot(grab(uAN0, u), cos(grab(uSN0, u) - uSwellW[0])) + dot(grab(uAN1, u), cos(grab(uSN1, u) - uSwellW[1])));
}
float windy(vec2 p, float d, float brk){
float hs = min(texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale, 0.45 * max(d, 0.0)) * (1.0 - 0.45 * brk);
return hs / max(uRaised, 0.01) * (0.75 + 0.5 * n2((p - uWindDir * uWind * uTime) * 0.0013));
}
float grown(vec2 p){ return clamp(texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale / max(uOpen, 0.01), 0.0, 1.0); }
const mat2 R2 = mat2(0.970, 0.242, -0.242, 0.970);
float chopAt(vec2 p, float reach){
float lod = log2(max(reach / uTile.x * 512.0, 1.0));
return textureLod(uTA, p / uTile.x, lod).r * 0.9 + textureLod(uTA, (R2 * p) / (uTile.x * 1.37) + 0.31, lod).r * 0.6;
}
Sea seaAt(vec2 p, float reach){
Sea o;
float bed = bedAt(p);
float d = uTide - bed;
vec4 S0, S1, A0, A1;
vec2 u = boxUv(uBoxN, p);
if (inNear(p)) {
S0 = grab(uSN0, u); S1 = grab(uSN1, u); A0 = grab(uAN0, u); A1 = grab(uAN1, u);
} else {
u = clamp(boxUv(uBoxB, p), 0.0, 1.0);
S0 = grab(uSB0, u); S1 = grab(uSB1, u); A0 = grab(uAB0, u); A1 = grab(uAB1, u);
}
A0 *= uSwell; A1 *= uSwell;
vec4 p0 = S0 - uSwellW[0], p1 = S1 - uSwellW[1];
float re = dot(A0, cos(p0)) + dot(A1, cos(p1));
float im = dot(A0, sin(p0)) + dot(A1, sin(p1));
float n1 = n2(p * 0.0031 + uTime * vec2(0.0011, 0.0007)), n3 = n2(p.yx * 0.0078 - uTime * vec2(0.0016, 0.0012));
float env = length(vec2(re, im)) * mix(1.0, mix(0.35, 2.15, clamp(0.62 * n1 + 0.38 * n3, 0.0, 1.0)), uShort);
float psi = atan(im, re) + (4.6 * (n1 - 0.5) + 2.6 * (n3 - 0.5)) * uShort;
psi = mod(psi + 3.14159, 6.28318) - 3.14159;
float big = sqrt(dot(A0, A0) + dot(A1, A1));
float lim = 0.5 * uStand * max(d + 0.22 * min(big, 2.0), 0.0) + 0.02;
float over = env / lim;
float brk = smoothstep(0.66, 1.05, over);
float e = lim * (1.0 - exp(-over * (1.0 + 0.35 * over)));
float steep = clamp(e / max(d, 0.4) * 1.9, 0.0, 0.8);
float ps = psi + 0.95 * brk * (1.0 - cos(psi));
float c1 = cos(ps);
float shape = c1 + steep * 0.42 * (2.0 * c1 * c1 - 1.0) - steep * 0.12;
o.d = vec3(0.0, e * shape, 0.0);
vec2 su = surfUv(p); o.surf = inSurf(su);
if (o.surf > 0.0) {
vec4 w = texture(uSurf, su);
o.d.y = mix(o.d.y, w.x - 0.02 * smoothstep(0.04, 0.0, w.x + d), o.surf); brk = mix(brk, w.w, o.surf); e = mix(e, abs(w.x), o.surf); d = mix(d, max(d + w.x, 0.0), o.surf);
}
o.brk = brk; o.depth = d; o.env = e;
return o;
}
`,w0=`uniform vec3 uEye; uniform vec2 uFan; uniform float uR0, uRk;
out vec3 vW; out vec3 vN; out vec4 vI; out float vReach;
void main(){
float r = uR0 * exp(position.x * uRk);
float a = uFan.x + position.y * uFan.y;
vec2 p = uEye.xz + r * vec2(sin(a), -cos(a));
float reach = max(r * uRk / 440.0, 0.35);
Sea s = seaAt(p, reach);
float e = max(reach, 0.6);
Sea sx = seaAt(p + vec2(e, 0.0), reach), sz = seaAt(p + vec2(0.0, e), reach);
vec3 tx = vec3(e, 0.0, 0.0) + sx.d - s.d, tz = vec3(0.0, 0.0, e) + sz.d - s.d;
vN = normalize(cross(tz, tx));
vW = vec3(p.x, uTide, p.y) + s.d; vW.y += chopAt(p, reach) * windy(p, s.depth, s.brk);
vI = vec4(s.brk, s.surf, s.depth, s.env);
vReach = reach;
gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`,S0=`in vec3 vW; in vec3 vN; in vec4 vI; in float vReach;
uniform vec3 uEye; uniform sampler2D uFroth, uReal;
out vec4 o;
vec4 lumps(vec2 q){
float t = uTime * 0.055;
float a = n2(vec2(q.x * 0.11, q.y * 0.26 - t)), b = n2(vec2(q.x * 0.29 + 0.3, q.y * 0.62 - t * 2.6)), c = texture(uFroth, vec2(q.x / 3.1, q.y * 0.55 - t * 3.6)).r;
float a1 = n2(vec2(q.x * 0.11, q.y * 0.26 - t + 0.035)), b1 = n2(vec2(q.x * 0.29 + 0.3, q.y * 0.62 - t * 2.6 + 0.05));
return vec4(0.45 * a + 0.33 * b + 0.22 * c, 0.5 * (a + b - a1 - b1), 0.0, 0.0);
}
void main(){
vec3 V = uEye - vW; float dist = length(V); V /= dist;
vec2 p = vW.xz;
float bed = bedAt(p), depth = vW.y - bed;
if (depth < 0.0) discard;
float here = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).g;
float rough = clamp(uWind * here / 12.0, 0.06, 1.3);
vec2 w = uWindDir; mat2 wr = mat2(w.x, w.y, -w.y, w.x); vec2 pw = p * wr;
float near = exp(-dist / 160.0), mid = exp(-dist / 700.0);
float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;
float gusty = clamp(uGust / max(uWind, 1.0) - 1.0, 0.0, 0.8), gustP = 0.55 + 0.9 * smoothstep(0.5 - 0.5 / (1.0 + gusty), 0.5 + 0.5 / (1.0 + gusty), n2((p - w * uWind * uTime) * vec2(0.0019, 0.0027)));
vec4 ta = texture(uTA, p / uTile.x), tb = texture(uTA, (R2 * p) / (uTile.x * 1.37) + 0.31);
vec2 q0 = p + (ta.yz + transpose(R2) * tb.yz) * 0.16; vec4 tc = texture(uTB, q0 / uTile.y), td = texture(uTB, (R2 * q0) / (uTile.y * 1.29) + 0.17);
float lee = grown(p), am = mix(0.72 - 0.35 * gusty, 1.22 + 0.25 * gusty, clamp(gustP - 0.55, 0.0, 1.0)) * smoothstep(0.0, 0.35, depth) * (1.0 - 0.5 * vI.x) * mix(0.25, 1.0, smoothstep(0.35, 1.0, here)), tall = clamp(windy(p, vI.z, vI.x), 0.0, 1.5) * mix(0.26, 1.0, smoothstep(0.10, 0.80, lee));
vec2 g = (ta.yz * 1.25 + transpose(R2) * tb.yz * 0.80) * tall * mix(2.3, 1.6, smoothstep(100.0, 600.0, dist)) + (tc.yz * 1.5 + transpose(R2) * td.yz * 1.2) * (0.4 + n2(p * 0.19 - w * uTime * 0.05)) * am * mix(1.0, 0.4, smoothstep(20.0, 200.0, dist));
float steep = mix(2.0, 0.8, smoothstep(90.0, 450.0, dist)) * mix(1.8, 1.0, smoothstep(0.1, 0.8, lee));
vec3 N = normalize(vec3(vN.x * steep, vN.y, vN.z * steep) + vec3(-g.x, 0.0, -g.y));
vec3 toEye = normalize(vec3(V.x, 0.0, V.z));
float lean = dot(N, toEye);
N = normalize(N + toEye * (0.035 + 0.10 * rough * gustP) * mix(1.0, 0.75, near));
if (dot(N, V) < 0.03) N = normalize(N + V * (0.04 - dot(N, V)));
float nv = clamp(dot(N, V), 0.0, 1.0);
float sg = sqrt(uMss) * am * mix(0.40, 0.62, smoothstep(30.0, 250.0, dist)), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.05 + 0.9 * sg;
float lod = mix(5.2, 3.2, near);
vec3 sky = plate(plateUv(R), lod); sky *= mix(vec3(0.62, 0.88, 1.08), vec3(1.05), uGrey);
vec3 fw = vec3(sin(uShot.x), 0.0, -cos(uShot.x)); vec3 rt = vec3(-fw.z, 0.0, fw.x);
float az = dot(-V, rt) / max(dot(-V, fw), 0.1), lr = log(dist);
float real = 0.0;
for (int k = 0; k < 2; k++) {
float t = uTime / 2.4 + float(k) * 0.5, n = floor(t), f = t - n, ww = 1.0 - abs(2.0 * f - 1.0);
vec2 P = p - uEye.xz - w * (f - 0.5) * 2.2 * min(uWind * here * here / 6.0, 1.3); float rr = length(P), vv = (3.2 / rr * 1500.0 - 2.0) / 432.0;
real += ww * (min(texture(uReal, vec2(dot(P, rt.xz) / max(dot(P, fw.xz), 1.0) * 1.12 + fract(n * 0.754 + float(k) * 0.37), 1.0 - vv)).r, 0.50) - 0.425) * smoothstep(1.0, 0.75, vv);
}
real *= mix(0.30, 1.0, smoothstep(0.35, 1.0, here)) * 1.35 * clamp(0.35 + 0.8 * rough, 0.3, 1.15) * mix(0.55, 1.0, smoothstep(0.02, 0.22, young + 0.35 * vI.w));
float light = dot(uAmb, vec3(0.3333)) * mix(1.0, 0.82, uGrey);
vec3 deep = mix(vec3(0.022, 0.050, 0.082), mix(vec3(0.034, 0.076, 0.080), vec3(0.100, 0.112, 0.094), smoothstep(0.1, 0.8, lee)), smoothstep(9.0, 0.8, vI.z));
float crest = clamp((vW.y - uTide) / max(vI.w, 0.25), 0.0, 1.0);
deep += vec3(0.050, 0.060, 0.030) * crest * crest * smoothstep(0.10, 0.5, vI.w);
deep = mix(deep, vec3(0.20, 0.185, 0.16), exp(-depth * 3.0) * 0.75);
vec3 c = mix(deep * light, sky, clamp(fr, 0.0, 0.88));
c *= mix(1.0, 0.87, clamp((gustP - 0.8) * rough * 1.6, 0.0, 1.0));
c *= exp(real * smoothstep(0.5, 3.5, uWind) * mix(2.2, 1.4, near) * smoothstep(0.007, 0.030, (uEye.y - uTide) / dist) - 0.03);
c *= exp(clamp(-lean * 2.3, -0.42, 0.55) * vec3(0.85, 0.92, 1.12) * smoothstep(420.0, 100.0, dist));
float toSun = smoothstep(0.1, 1.0, dot(-toEye.xz, normalize(uSun.xz))), clear = (1.0 - uGrey) * (1.0 - 0.7 * uCloud) * uGrade.r;
c += vec3(0.085, 0.105, 0.055) * crest * crest * smoothstep(0.05, 0.35, lean) * smoothstep(0.10, 0.5, vI.w) * (0.3 + 0.7 * toSun) * clear;
vec3 Hs = normalize(V + uSun); float al = 0.012 + uMss * mix(0.5, 1.0, smoothstep(50.0, 500.0, dist)), nh = max(dot(N, Hs), 0.05), t2 = (1.0 - nh * nh) / (nh * nh);
c += mix(vec3(1.0, 0.90, 0.72), vec3(1.0, 0.62, 0.34), uLow) * uSunCol.r * (1.0 - uGrey) * min(exp(-t2 / al) / (al * 12.6) * 0.045 / max(nv, 0.08), 1.3);
c += vec3(1.0, 0.90, 0.72) * glints(N, V, uSun, uMss, vec2(az, (uEye.y - uTide) / dist)) * 0.9 * clear * smoothstep(0.0, 0.03, uSun.y);
vec2 su = surfUv(p); vec4 sw = texture(uSurf, su); vec2 fm = texture(uSurfFoam, su).rg * vI.y;
float along = az * dist;
float high = vW.y - uTide, up = high + (uEye.y - uTide) * lr, oct = lr * 2.0, o0 = floor(oct), mixO = smoothstep(0.25, 0.75, oct - o0);
vec4 l0 = lumps(vec2(az * exp(o0 * 0.5), up)), l1 = lumps(vec2(az * exp((o0 + 1.0) * 0.5), up)), lm = mix(l0, l1, mixO);
float beads = mix(texture(uFroth, vec2(az * exp(o0 * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, texture(uFroth, vec2(az * exp((o0 + 1.0) * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, mixO);
float rough3 = mix(lm.x, beads, 0.40);
float roll = max(smoothstep(0.05, 0.75, sw.w * vI.y), 0.8 * smoothstep(mix(0.45, 0.72, smoothstep(0.8, 2.5, vI.z)), 1.0, fm.r));
float f = smoothstep(0.38, 0.70, roll * 0.55 + (rough3 - 0.5) * 1.9 + mix(0.02, 0.10, smoothstep(0.15, 0.5, vI.w))) * smoothstep(0.02, 0.25, roll);
float old = fm.g;
float lace = texture(uFroth, p / 11.0 + n2(p * 0.031) * 0.06).r * 0.5 + texture(uFroth, p / 4.3 + 0.2).r * 0.5;
float net = smoothstep(1.02 - 0.55 * old, 1.20 - 0.50 * old, 0.28 + lace) * smoothstep(0.05, 0.45, old);
f = max(f, net * mix(0.48, 0.22, smoothstep(0.8, 2.5, vI.z)) * mix(0.45, 1.0, smoothstep(0.15, 0.5, vI.w)));
float wob = n2(vec2(along * 0.021, uTime * 0.02)) - 0.5, fine = n2(vec2(along * 0.33, uTime * 0.09)) * 0.6 + n2(vec2(along * 0.95, uTime * 0.13)) * 0.4;
float lip = smoothstep(0.050 + 0.05 * wob, 0.012, depth - 0.02 * fine) * smoothstep(0.30, 0.60, fine + 0.55 * wob);
float trail = smoothstep(0.24, 0.05, depth) * smoothstep(0.46, 0.78, lace + 0.5 * wob);
f = max(f, max(lip * 0.85, trail * 0.5) * smoothstep(0.02, 0.12, vI.w + 0.03));
float rise = texture(uSurf, su + uSurfSize.zw * vec2(1.5, 0.0)).x - texture(uSurf, su - uSurfSize.zw * vec2(1.5, 0.0)).x;
float shade = clamp(0.60 - 0.55 * smoothstep(0.05, 0.6, rise) * smoothstep(0.7, 0.1, crest) + 0.30 * crest * roll + 2.3 * (rough3 - 0.5) + 2.2 * lm.y - 0.35 * (1.0 - roll), 0.0, 2.0);
shade = 1.0 - exp(-1.25 * shade * shade * mix(0.75, 1.25, n2(p * 0.021 + 0.4)));
vec3 white = mix(vec3(0.20, 0.19, 0.17), vec3(0.95, 0.94, 0.91) * mix(1.0, 1.08, uGrey), shade) * light;
c *= 1.0 - 0.42 * smoothstep(0.06, 0.6, rise) * vI.y;
c = mix(c, white, clamp(f, 0.0, 0.96));
vec3 air = plate(vec2(plateUv(-V).x, 0.306), 4.0);
c = mix(c, air, 1.0 - exp(-dist * mix(0.000018, 0.0005, uHaze * uHaze)));
o = vec4(graded(c), clamp(max(smoothstep(0.0, 0.06, depth) * 0.92 + 0.08 * smoothstep(0.06, 0.4, depth), f * 0.9), 0.0, 1.0));
}
`,b0=`in vec4 aCap; uniform vec3 uEye; uniform vec2 uFan; uniform vec2 uPix; uniform float uCapN;
out vec2 vQ; out vec4 vL; out float vD;
float h(float n){ return fract(sin(n * 91.345 + 47.853) * 47453.5453); }
void main(){
float life = 2.2 + 2.6 * aCap.z, t = uTime / life + aCap.w, n = floor(t), a = t - n;
float s1 = h(aCap.x * 713.0 + n * 1.37), s2 = h(aCap.y * 397.0 + n * 2.11), s3 = h(aCap.z * 531.0 + n * 0.73), s4 = h(aCap.w * 211.0 + n * 3.1);
float R0 = 40.0, R1 = 3200.0, r = sqrt(mix(R0 * R0, R1 * R1, pow(s1, 1.75)));
float ang = uFan.x + (s2 - 0.5) * uFan.y;
vec2 p = uEye.xz + r * vec2(sin(ang), -cos(ang)) + uWindDir * a * life * (1.2 + 0.12 * uWind);
float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;
float depth = uTide - bedAt(p);
float gust = 0.55 + 0.9 * n2((p - uWindDir * uWind * uTime) * vec2(0.0019, 0.0027));
float U = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).g * mix(uWind, uGust, 0.6) * mix(0.85, 1.15, gust - 0.5);
float size = (0.35 + 1.15 * s3 * s3 * s3) * clamp(uWind / 9.0, 0.5, 1.7) * mix(0.45, 1.0, smoothstep(0.08, 0.5, young)) ;
float each = max(size * 2.2 * size * 0.9, 0.05);
float share = clamp(3.84e-6 * pow(U, 3.41), 0.0, 0.12) * smoothstep(0.05, 0.18, young) * smoothstep(0.35, 0.90, grown(p));
float q = pow(s1, 1.75), dens = uCapN / (0.5 * uFan.y * (R1 * R1 - R0 * R0)) * (1.0 / (1.75 * pow(max(s1, 1e-4), 0.75)));
float want = share / each / dens;
float on = step(s4, want) * step(0.7, depth) * step(3.0, U);
float grow = smoothstep(0.0, 0.18, a) * smoothstep(1.0, 0.45, a);
Sea s = seaAt(p, max(r * 0.02, 1.0));
vec3 view = normalize(vec3(p.x - uEye.x, 0.0, p.y - uEye.z)), side = vec3(-view.z, 0.0, view.x);
float px = r * uPix.y;
float hgt = size * 0.36 * grow, wide = size * (1.0 + 0.8 * a) * (0.75 + 0.5 * abs(dot(side.xz, vec2(-uWindDir.y, uWindDir.x))));
float show = min(1.0, hgt / (0.9 * px)) * min(1.0, 2.0 * wide / (1.2 * px));
hgt = max(hgt, 0.9 * px); wide = max(wide, 0.6 * px);
vec3 W = vec3(p.x, uTide + s.d.y + 0.02, p.y) + side * position.x * wide + vec3(0.0, (position.y - 0.25) * hgt, 0.0);
vQ = vec2(position.x, position.y); vL = vec4(show * on * smoothstep(0.0, 0.12, a) * mix(1.0, 0.25, smoothstep(300.0, 1500.0, r)), s3, a, s1); vD = r;
gl_Position = on * grow > 0.01 ? projectionMatrix * viewMatrix * vec4(W, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`,g0=`in vec2 vQ; in vec4 vL; in float vD; uniform sampler2D uLine; out vec4 o;
void main(){
vec2 q = vec2(vQ.x * 0.028 + vL.w * 5.0 + vL.y * 3.0, 1.0 - mix(0.40, 0.86, vQ.y));
float n = n2(vec2(vQ.x * 0.13 + vL.w * 7.0, vL.y * 3.0 + vL.z * 0.12)), l = texture(uLine, q).r, m = n2(vec2(vQ.x * 0.40 + vL.y * 5.0, vQ.y * 0.2 + vL.w * 9.0));
float top = pow(1.0 - vQ.x * vQ.x, 0.6) * smoothstep(0.18, 0.80, n + 0.12) + 0.08;
float a = smoothstep(0.0, 0.30, top - vQ.y) * smoothstep(1.0, 0.40, abs(vQ.x) + 0.6 * (m - 0.5)) * smoothstep(0.40, 0.62, l * 0.75 + 0.35 * m - 0.12 * vL.z);
vec3 c = vec3(0.70, 0.725, 0.75) * dot(uAmb, vec3(0.3333)) * mix(0.58, 0.96, smoothstep(0.40, 0.85, l));
c = mix(c, plate(vec2(0.5, 0.306), 6.0), 1.0 - exp(-vD * mix(0.000018, 0.0005, uHaze * uHaze)));
o = vec4(graded(c), a * vL.x * mix(0.55, 0.95, vL.y));
}
`,z0=`in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; out vec4 o;
void main(){
vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 v = normalize(q.xyz / q.w - uEye);
vec2 u = plateUv(v); vec3 c = plate(u, 0.0);
if (v.y > -0.003) c = withSun(c, v, uSun, uSunCol.r * (1.0 - uGrey));
if (v.y < -0.003) {
vec2 p = uEye.xz; float h = uTide;
for (int k = 0; k < 4; k++) { p = uEye.xz + v.xz * (uEye.y - h) / -v.y; h = mix(h, clamp(bedAt(p), uTide - 0.5, uTide + 4.0), 0.8); }
float seen = smoothstep(0.0, 0.10, (u.x - 0.50) * 0.42 + (0.215 - u.y));
float wet = exp(-max(h - uTide, 0.0) * 5.0);
vec3 sand = mix(plate(u, 0.0), plate(u, 4.0), 0.55) * 0.97;
sand = mix(sand, plate(vec2(u.x, 0.36), 4.5) * vec3(0.62, 0.70, 0.78), mix(0.60, 0.34, uGrey) * wet);
c = mix(sand, c, seen);
}
o = vec4(graded(c), 1.0);
}
`,A0=`in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; uniform sampler2D uFront; out vec4 o;
void main(){
vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec2 u = plateUv(normalize(q.xyz / q.w - uEye)); float row = (1.0 - u.y) * 1100.0;
if (row < 700.0) discard;
vec2 f = vec2(u.x, 1.0 - (row - 700.0) / 800.0); vec4 c = texture(uFront, f); vec3 l = lin(c.rgb);
o = vec4(graded(mix(l, noSun(uFront, f), max(uLow, uGrey))), c.a);
}
`,$=(l,c)=>{const i=new u.DataTexture(l,c,c,u.RGBAFormat,u.FloatType);return i.needsUpdate=!0,i},ze=l=>new u.Vector4(l.x,-l.y,l.half,l.n);async function F0({canvas:l,onStopped:c,onReady:i,onFailed:p}){const C=new u.TextureLoader,[[h,g],N,[q,S,v,z,A]]=await Promise.all([Promise.all([Ze,Se].map(f0)),x0(Se),Promise.all([Ye,e0,t0,Je,a0].map(e=>C.loadAsync(e)))]);q.anisotropy=S.anisotropy=4,v.wrapS=u.RepeatWrapping,z.wrapS=u.RepeatWrapping;const T=ke({canvas:l,onFailed:p}),{renderer:y}=T,F=Ge(),w=Pe(y),U=Ie(y),d=()=>$(new Float32Array(16),2),o={uBedN:{value:ue(h,512)},uBedB:{value:ue(g,512)},uNoise:{value:F},uSN0:{value:d()},uSN1:{value:d()},uAN0:{value:d()},uAN1:{value:d()},uSB0:{value:d()},uSB1:{value:d()},uAB0:{value:d()},uAB1:{value:d()},uSea:{value:ue(new Float32Array(8),2,!0)},uSwellW:{value:[new u.Vector4,new u.Vector4]},uRaised:{value:1},uBoxN:{value:ze(f.near)},uBoxB:{value:ze(f.bay)},uTide:{value:2.8},uSwell:{value:1},uTime:{value:0},uChopScale:{value:1},uWind:{value:5},uGust:{value:6},uOpen:{value:.3},uShort:{value:1},uWetTop:{value:4},uWindDir:{value:new u.Vector2(1,0)},uSun:{value:new u.Vector3(0,1,0)},uSunCol:{value:new u.Color(1,1,1)},uAmb:{value:new u.Color(1,1,1)},uFog:{value:new u.Color(.7,.75,.8)},uCloud:{value:.5},uDay:{value:1},uHaze:{value:.3},uRain:{value:0},uEye:{value:new u.Vector3},uFan:{value:new u.Vector2},uR0:{value:1.5},uRk:{value:9},uFroth:{value:r0()},uSurf:{value:null},uSurfFoam:{value:null},uSurfAt:{value:new u.Vector4},uSurfSize:{value:new u.Vector4},uPlate:{value:q},uDull:{value:S},uGrey:{value:0},uLow:{value:0},uLine:{value:v},uReal:{value:z},uShot:{value:new u.Vector3(G(f.photo.yaw),f.photo.focal/f.photo.w,0)},uTA:{value:w.A},uTB:{value:w.B},uTile:{value:new u.Vector2(24,5)},uMss:{value:.03},uFront:{value:A},uGrade:{value:new u.Vector4(1,1,1,0)},uStand:{value:.8},uBreak:{value:.2},uPix:{value:new u.Vector2(.001,.001)},uInv:{value:new u.Matrix4},uCapN:{value:16e3}},R=(e,t,a={},r={})=>new u.ShaderMaterial({glslVersion:u.GLSL3,vertexShader:ie+e,fragmentShader:ie+t,uniforms:{...o,...a},...r}),D=new u.Scene,b=(e,t)=>(e.frustumCulled=!1,e.renderOrder=t,D.add(e),e);b(new u.Mesh(new u.PlaneGeometry(2,2),R(ve,z0,{},{depthTest:!1,depthWrite:!1})),0);const M=440,_=340,J=new u.BufferGeometry;{const e=[],t=[];for(let a=0;a<=M;a++)for(let r=0;r<=_;r++)e.push(a/M,r/_-.5,0);for(let a=0;a<M;a++)for(let r=0;r<_;r++){const n=a*(_+1)+r,s=n+_+1;t.push(n,n+1,s,n+1,s+1,s)}J.setAttribute("position",new u.Float32BufferAttribute(e,3)),J.setIndex(t)}b(new u.Mesh(J,R(w0,S0,{},{side:u.DoubleSide,transparent:!0})),3);{const e=o.uCapN.value,t=new u.InstancedBufferGeometry,a=new Float32Array(e*4);let r=5;for(let n=0;n<a.length;n++)a[n]=(r=r*16807%2147483647)/2147483647;t.setAttribute("position",new u.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3)),t.setIndex([0,1,2,1,3,2]),t.setAttribute("aCap",new u.InstancedBufferAttribute(a,4)),t.instanceCount=e,b(new u.Mesh(t,R(b0,g0,{},{side:u.DoubleSide,transparent:!0,depthWrite:!1})),4)}b(new u.Mesh(new u.PlaneGeometry(2,2),R(ve,A0,{},{depthTest:!1,depthWrite:!1,transparent:!0})),6);const E=new u.PerspectiveCamera,ee=m0(f.surf,U,ie,o,(e,t)=>ge(f.near,h,e,t)),k=Ee(T,F);let P={l:-1,r:1,up:1};function K(e){const t=l.clientWidth||640,a=l.clientHeight||360,r=Math.round(e*t/a);if(!k.size(r,e))return!1;const n=f.photo,s=He(n.frame,t/a),m=.4,W=(s.x0-n.w/2)/n.focal,Q=(s.x1-n.w/2)/n.focal,L=(n.horizon-s.y0)/n.focal,I=(n.horizon-s.y1)/n.focal;return E.projectionMatrix.makePerspective(W*m,Q*m,L*m,I*m,m,45e3),E.projectionMatrixInverse.copy(E.projectionMatrix).invert(),P={l:W,r:Q,up:L-I},!0}const B=new Worker(new URL(""+new URL("solver.js",import.meta.url).href,import.meta.url),{type:"module"}),j=(e,t,a)=>{const r=e.n/a,n=2*e.half/r;return{n:r,step:n,x0:e.x-e.half+n/2,y0:e.y+e.half-n/2,bed:be(t,e.n,a)}},H={near:j(f.near,h,2),bay:{...j(f.bay,g,2),trees:be(N,f.bay.n,2)}};B.postMessage({grids:H});let te=0,pe=[],V=null,le=null,ae=null,me=new Float32Array(1),X=null;const fe=e=>x((e-11)/4,0,1);function Te(e){const t=e.swells.filter(r=>r.h>=.04).sort((r,n)=>n.h-r.h).slice(0,3);t.length||t.push({h:.04,t:6,from:f.facing});const a=[[8],[5,3],[4,2,2]][t.length-1];return t.flatMap((r,n)=>{const s=a[n],m=x((11-r.t)/6,0,1),W=Array.from({length:s},(L,I)=>{const O=(I+.5)/s*2-1,oe=G(r.from+180+(we(I*7+n*31+5)-.5)*(24+56*m-16*fe(r.t)));return{w:2*Math.PI/(r.t*(1-(.12+.16*m)*O)),dir:[Math.sin(oe),Math.cos(oe)],a:Math.exp(-1.2*O*O),ph:we(I*3+s+n*17)*6.283}}),Q=W.reduce((L,I)=>L+I.a*I.a/2,0);return W.map(L=>({...L,a:L.a*r.h/4/Math.sqrt(Q)}))})}function Fe(e){const t=$e(e.wind,e.fetch);return Ke({h:Math.max(o.uChopScale.value*ne(f.water),.03),t:x(Math.min(e.chop?.t??t.t,t.t),.8,5),to:G(-(e.chop?.from??e.from)),depth:4,wind:e.wind*.75+e.gust*.25})}B.onmessage=({data:e})=>{if(e.id!==te||!ae)return;const t=(m,W)=>{m.value.dispose(),m.value=W},{near:a,bay:r}=e.out,n=H.near.n,s=H.bay.n;t(o.uSN0,$(a.S[0],n)),t(o.uSN1,$(a.S[1],n)),t(o.uAN0,$(a.A[0],n)),t(o.uAN1,$(a.A[1],n)),t(o.uSB0,$(r.S[0],s)),t(o.uSB1,$(r.S[1],s)),t(o.uAB0,$(r.A[0],s)),t(o.uAB1,$(r.A[1],s)),t(o.uSea,ue(e.sea,s,!0)),me=e.sea,pe=ae.trains,le=e.out,V=ae.c,Re(V),X=Fe(V),w.set(X),o.uTile.value.set(X.A.length,X.B.length),o.uMss.value=X.mss,o.uRaised.value=X.h,De(V),Ne()};function Me(e){const t=H.bay,a=G(e.from);let{x:r,y:n}=f.water,s=0;for(;s<1e5;s+=60){r+=Math.sin(a)*60,n+=Math.cos(a)*60;const m=(r-t.x0)/t.step,W=(t.y0-n)/t.step;if(m<0||W<0||m>=t.n||W>=t.n)return 1e5;if(t.bed[(W|0)*t.n+(m|0)]>e.tide+1)break}return Math.max(s,150)}function Be(e){const t=Math.hypot(...e.swells.map(s=>s.h)),a=e.chop?.h??ne(f.open),r=Math.hypot(t,a)||1,n=e.beach??r;return{swell:n*t/r,chop:n*a/r}}function Re(e){const t=ne(f.open),a=Be(e),r=e.swells.reduce((s,m)=>s+m.h**2*fe(m.t),0),n=e.swells.reduce((s,m)=>s+m.h**2,0);o.uSwell.value=x(1.3*a.swell/Math.max(We(),.01),0,14),o.uChopScale.value=x(a.chop/Math.max(t,.02),0,4),o.uOpen.value=t*o.uChopScale.value,o.uShort.value=1-.8*r/Math.max(n,1e-6)}function De(e){const t=Qe(e.time,f.lat,f.lon),a=t.el,r=x((a+5)/13.5,0,1),n=x(1-a/8.5,0,1),s=e.cloud;o.uSun.value.set(Math.sin(G(t.az-f.turn))*Math.cos(G(a)),Math.sin(G(a)),-Math.cos(G(t.az-f.turn))*Math.cos(G(a))),o.uSunCol.value.setScalar(x((a+.5)/4,0,1)*x(1.25-s,0,1)),o.uDay.value=.012+.99*r**1.5,o.uCloud.value=s,o.uAmb.value.setRGB(1-.22*s*s,1-.22*s*s,1-.22*s*s);const m=x((s-.7)/.18,0,1),W=n*(1-m)*r,Q=Xe(a),L=Q.bright*(1+.3*m);o.uGrey.value=m*m*(3-2*m),o.uLow.value=Q.low,o.uGrade.value.set((1+.05*W)*L,(1-.06*W)*L,(1-.2*W)*L,x((s-.4)*.5,0,.2)+.15*(1-r)),o.uRain.value=x(e.rain/2.5,0,1),o.uHaze.value=x(1-(e.vis-1e3)/23e3,.12,1)*.7+.3*o.uRain.value,o.uWind.value=e.wind,o.uGust.value=e.gust,o.uTide.value=e.tide+.12;const I=Math.cos(G(e.from+180-f.facing)),O=Math.max(.1,e.beach??e.hs*.5),oe=x(I*e.wind/Math.sqrt(2*9.81*O),-1,1),de=Math.max(2.5,e.tp),qe=43.75*(1-Math.exp(-19*f.slope)),Le=1.56/(1+Math.exp(-19.5*f.slope));o.uStand.value=x(Le-qe*O/(9.81*de*de),.7,1.4)*(1+.15*oe),o.uBreak.value=.2*(1+.2*oe);const ye=G(e.from+180);o.uWindDir.value.set(Math.sin(ye),-Math.cos(ye)),k.U.uNight.value=x(1-r*3.2,0,1),k.U.uRainy.value=o.uRain.value,k.U.uSalt.value=.6;const Ce=G(x((t.az-f.turn-f.photo.yaw+540)%360-180,-80,80));k.U.uGlare.value.set((Math.tan(Ce)-P.l)/(P.r-P.l),1+(Math.tan(G(x(a,0,60)))-P.up*.35)/P.up),k.cut()}function ne({x:e,y:t}){const a=H.bay,r=x(Math.round((e-a.x0)/a.step),0,a.n-1),n=x(Math.round((a.y0-t)/a.step),0,a.n-1);return me[(n*a.n+r)*2]??0}function We(){if(!le||!V)return 1;const e=H.near,t=(n,s)=>{const m=x(Math.round((n-e.x0)/e.step),0,e.n-1),W=x(Math.round((e.y0-s)/e.step),0,e.n-1),Q=(W*e.n+m)*4;let L=0;for(const I of[0,1])for(let O=0;O<4;O++)L+=le.near.A[I][Q+O]**2/2;return 4*Math.sqrt(L)};let a=0,r=0;for(let n=0;n<6;n++){const s=f.water.x+n*25,m=f.water.y-60+n*25;a+=Math.min(t(s,m),.6*Math.max(0,V.tide-ge(f.near,h,s,m))),r++}return a/r}let Y=100,xe=!0,Z=0;function se(e){o.uTime.value=k.U.uT.value=e,pe.forEach((t,a)=>o.uSwellW.value[a>>2].setComponent(a&3,(t.w*e+t.ph)%(2*Math.PI)))}function he(e){Y+=e,ee.run(e,t=>se(Y-t)),se(Y)}function Ne(){cancelAnimationFrame(Z),se(Y),ee.start();let e=h0;const t=performance.now(),a=()=>{for(let r=0;r<3&&e>0;r++,e--)he(.2);performance.now()-t>d0&&(e=0),Z=e>0?requestAnimationFrame(a):0,Z||ce.draw()};Z=requestAnimationFrame(a)}function Ue(e){if(!V||!X||!k.pic)return;const t=f.camera,a=Math.max(t.high,V.tide+1.2),r=G(f.photo.yaw),n=Math.atan(P.l),s=Math.atan(P.r);E.position.set(t.x,a,-211),E.rotation.set(0,-r,0,"YXZ"),E.updateMatrixWorld(),o.uEye.value.copy(E.position),o.uFan.value.set(r+(n+s)/2,s-n+.12);const m=a-V.tide;o.uR0.value=Math.max(1.2,m*1.6),o.uRk.value=Math.log(26e3/o.uR0.value),o.uInv.value.copy(E.matrixWorld).multiply(E.projectionMatrixInverse),o.uPix.value.setScalar(P.up/k.pic.height),he(e),o.uShot.value.z=.012*Math.sin(Y*.004),w.draw(Y,U),y.setRenderTarget(k.pic),y.clear(),y.render(D,E),k.draw(U)&&xe&&(xe=!1,i())}const ce=Ve({canvas:l,onStopped:c,ready:()=>V!==null&&!Z,size:K,step:Ue});return{set(e){const t={...e,from:e.from-f.turn,swells:e.swells.map(r=>({...r,from:r.from-f.turn})),chop:e.chop&&{...e.chop,from:e.chop.from-f.turn}},a={...t,fetch:Me(t)};ae={c:a,trains:Te(a)},B.postMessage({id:++te,tide:a.tide,trains:ae.trains,wind:a.wind,from:a.from})},rest:ce.rest,stop(){ce.stop(),cancelAnimationFrame(Z),B.terminate(),w.dispose(),ee.stop(),k.dispose();for(const e of Object.values(o))e.value instanceof u.Texture&&e.value.dispose();T.stop()}}}export{F0 as beach};
