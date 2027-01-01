import*as r from"three";import{Q as fe,p as He,n as je,o as Qe,a as $e,r as k,w as Pe,c as Ye,b as f,h as ze,L as Ke,S as Xe,G as Ze,d as Je,s as Oe,e as e0,f as t0,g as a0,i as o0,l as u0}from"./ocean.js";const Ae=""+new URL("donabate-bed-bay.png",import.meta.url).href,r0=""+new URL("donabate-chop.jpg",import.meta.url).href,l0=""+new URL("donabate-foam.png",import.meta.url).href;function n0(t){return()=>{t=t+1831565813|0;let c=Math.imul(t^t>>>15,1|t);return c=c+Math.imul(c^c>>>7,61|c)^c,((c^c>>>14)>>>0)/4294967296}}function s0(t,c){const i=new r.DataTexture(t,c,c,r.RGBAFormat);return i.wrapS=i.wrapT=r.RepeatWrapping,i.magFilter=r.LinearFilter,i.minFilter=r.LinearMipmapLinearFilter,i.generateMipmaps=!0,i.anisotropy=8,i.needsUpdate=!0,i}function c0(t=512){const c=n0(21),i=v=>{const A=Array.from({length:v*v},()=>[c(),c()]);return(b,W)=>{const T=b*v,F=W*v,d=Math.floor(T),U=Math.floor(F);let M=9,R=9;for(let y=-1;y<2;y++)for(let l=-1;l<2;l++){const z=A[(U+y+v)%v*v+(d+l+v)%v],N=Math.hypot(d+l+z[0]-T,U+y+z[1]-F);N<M?(R=M,M=N):N<R&&(R=N)}return[M,R]}},m=v=>{const A=Array.from({length:v*v},()=>c());return(b,W)=>{const T=b*v,F=W*v,d=Math.floor(T),U=Math.floor(F),M=z=>z*z*(3-2*z),R=M(T-d),y=M(F-U),l=(z,N)=>A[(U+N)%v*v+(d+z)%v];return(l(0,0)*(1-R)+l(1,0)*R)*(1-y)+(l(0,1)*(1-R)+l(1,1)*R)*y}},C=i(7),g=i(17),x=i(60),D=[4,8,16,32,64].map(m),G=v=>v-Math.floor(v),S=new Uint8Array(t*t*4);for(let v=0;v<t;v++)for(let A=0;A<t;A++){const b=A/t,W=v/t;let T=0;D.forEach((N,j)=>T+=N(b,W)*.5**(j+1));const F=G(b+.05*(D[1](b,W)-.5)+.02*(D[3](b,W)-.5)),d=G(W+.05*(D[2](b,W)-.5)+.02*(D[3](W,b)-.5)),[U,M]=C(F,d),[R,y]=g(F,d),l=Math.max(1-(M-U)*2.6,.72*(1-(y-R)*2.4)),z=(v*t+A)*4;S[z]=255*Math.max(0,Math.min(1,l)),S[z+1]=255*Math.min(1,T*1.03),S[z+2]=255*Math.max(0,1-x(b,W)[0]*1.2),S[z+3]=255}return s0(S,t)}const le=.04,i0=`uniform sampler2D uSurf, uSurfFoam;
uniform vec4 uSurfAt, uSurfSize;
vec2 surfUv(vec2 p){ p -= uSurfAt.xy; vec2 a = uSurfAt.zw; return vec2(dot(p, a), dot(p, vec2(-a.y, a.x))) / uSurfSize.xy; }
vec2 surfPlace(vec2 u){ u *= uSurfSize.xy; vec2 a = uSurfAt.zw; return uSurfAt.xy + a * u.x + vec2(-a.y, a.x) * u.y; }
float inSurf(vec2 u){
vec2 far = (1.0 - u) * uSurfSize.xy;
return step(0.0, u.x) * smoothstep(8.0, 60.0, far.x) * smoothstep(8.0, 90.0, far.y) * smoothstep(4.0, 30.0, u.y * uSurfSize.y);
}
`,v0=`uniform sampler2D uWas, uFloor; in vec2 vUv; out vec4 o;
const float G = 9.81, DT = ${le.toFixed(3)};
ivec2 size; ivec2 me;
ivec2 cl(ivec2 i){ return clamp(i, ivec2(0), size - 1); }
vec4 S(int x, int y){ return texelFetch(uWas, cl(me + ivec2(x, y)), 0); }
float D(int x, int y){ return uTide - texelFetch(uFloor, cl(me + ivec2(x, y)), 0).r; }
float through(float v, float e0, float d0, float e1, float d1){
return max((v > 1e-4 ? e0 : v < -1e-4 ? e1 : max(e0, e1)) + min(d0, d1), 0.0);
}
`,p0=`void main(){
vec2 p = surfPlace(vUv); float d = uTide - texture(uFloor, vUv).r;
float e = d > 0.0 ? clamp(swellAt(p), -0.3 * d, 0.3 * d) : -d;
o = vec4(e, d > 0.05 ? -e * sqrt(9.81 / max(d, 0.3)) : 0.0, 0.0, 0.0);
}
`,m0=`void main(){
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
`,f0=`uniform sampler2D uPush;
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
`,h0=`void main(){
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
float was = texture(uWas, vUv - way * fast * DT / uSurfSize.xy).w * ${Math.exp(-le/.6).toFixed(4)};
vec2 pl = surfPlace(vUv); float uneven = clamp(0.5 + 1.5 * (0.45 * n2(pl * 0.0061 + uTime * vec2(0.0031, 0.0023)) + 0.55 * n2(pl.yx * 0.024 + uTime * vec2(-0.0027, 0.0041)) - 0.5), 0.0, 1.0);
float from = mix(uBreak * mix(0.70, 1.65, uneven), 0.42 * uBreak, smoothstep(0.1, 0.35, was));
float rise = (e - c.x) / DT / fast;
float now = max(smoothstep(from, from * 1.25, rise), smoothstep(0.03, 0.07, rise) * smoothstep(0.24, 0.36, e / max(dc, 0.10) * mix(1.15, 0.8, uneven)) * step(dc, 1.4)) * step(0.05, e + dc) * smoothstep(1.0, 0.94, vUv.x);
o = vec4(e, c.y, c.z, max(now, was) * step(0.02, e + dc));
if (!(abs(o.x) < 50.0 && abs(o.y) < 50.0 && abs(o.z) < 50.0)) o = vec4(max(0.0, -dc), 0.0, 0.0, 0.0);
}
`,x0=`uniform sampler2D uOld; uniform float uDt;
void main(){
vec4 s = texture(uWas, vUv); vec2 back = vUv - s.yz * uDt / uSurfSize.xy, was = texture(uOld, back).rg;
float h = s.x + uTide - texture(uFloor, vUv).r, fresh = max(s.w, was.r * exp(-uDt / 0.9));
o = vec4(fresh, max(fresh, was.g * exp(-uDt / mix(5.0, 11.0, smoothstep(0.2, 1.5, h)))) * smoothstep(0.0, 0.03, h), 0.0, 1.0);
}
`;function d0(t,c,i,m,C){const[g,x]=t.n,[D,G]=t.cell,S=t.facing*Math.PI/180,v=[Math.sin(S),-Math.cos(S)],A=new Uint16Array(g*x);for(let h=0;h<x;h++)for(let Q=0;Q<g;Q++){const Y=(Q+.5)*D,te=(h+.5)*G;A[h*g+Q]=r.DataUtils.toHalfFloat(C(t.x+v[0]*Y-v[1]*te,t.y-v[1]*Y-v[0]*te))}const b={value:new r.DataTexture(A,g,x,r.RedFormat,r.HalfFloatType)};b.value.minFilter=b.value.magFilter=r.LinearFilter,b.value.needsUpdate=!0;const W=h=>new r.WebGLRenderTarget(g,x,{type:h,depthBuffer:!1});let[T,F]=[0,1].map(()=>W(r.HalfFloatType)),[d,U]=[0,1].map(()=>W(r.UnsignedByteType));const M=W(r.HalfFloatType),R={value:T.texture},y={value:d.texture},l={value:.06},z={...m,uFloor:b,uWas:R,uOld:y,uDt:l,uPush:{value:M.texture}};m.uSurfAt.value.set(t.x,-t.y,v[0],v[1]),m.uSurfSize.value.set(g*D,x*G,1/g,1/x);const N=h=>new r.ShaderMaterial({glslVersion:r.GLSL3,vertexShader:fe,fragmentShader:i+v0+h,uniforms:z,depthTest:!1,depthWrite:!1}),j=N(p0),O=N(m0),$=N(f0),ee=N(h0),I=N(x0),P=()=>{[T,F]=[F,T],R.value=T.texture};let B=0;return{start(){c(j,F),P(),B=0},run(h,Q){for(B=Math.min(B+h,1);B>=le;)B-=le,Q(B),c(O,M),c($,F),P(),c(ee,F),P();l.value=h,c(I,U),[d,U]=[U,d],y.value=d.texture,m.uSurf.value=T.texture,m.uSurfFoam.value=d.texture},stop(){for(const h of[T,F,d,U,M])h.dispose();b.value.dispose()}}}const ve={x:5200,y:-600,half:7168,n:512},Fe={x:5200,y:-600},Me=.02,pe={w:2e3,horizon:771,back:1100,front:700};async function We(t){const c=await(await fetch(t)).blob(),i=await createImageBitmap(c,{colorSpaceConversion:"none",premultiplyAlpha:"none"}),m=document.createElement("canvas");m.width=i.width,m.height=i.height;const C=m.getContext("2d",{willReadFrequently:!0});return C.drawImage(i,0,0),C.getImageData(0,0,m.width,m.height).data}async function y0(t){const c=await We(t),i=new Float32Array(c.length/4);for(let m=0;m<i.length;m++)i[m]=(c[m*4]*256+c[m*4+1])/50-100;return i}async function w0(t){const c=await We(t);return Float32Array.from({length:c.length/4},(i,m)=>c[m*4+2]/5)}function Be(t,c,i){const m=c/i,C=new Float32Array(m*m);for(let g=0;g<m;g++)for(let x=0;x<m;x++){let D=0;for(let G=0;G<i;G++)for(let S=0;S<i;S++)D+=t[(g*i+G)*c+x*i+S];C[g*m+x]=D/i/i}return C}const g0=75,S0=4e3,b0=r.DataUtils.toHalfFloat;function re(t,c,i=!1){const m=new r.DataTexture(Uint16Array.from(t,b0),c,c,i?r.RGFormat:r.RedFormat,r.HalfFloatType);return m.minFilter=m.magFilter=r.LinearFilter,m.needsUpdate=!0,m}const Re=(t,c,i,m)=>{const C=2*t.half/t.n,g=f((i-t.x+t.half)/C-.5,0,t.n-1.01),x=f((t.y+t.half-m)/C-.5,0,t.n-1.01),D=g|0,G=x|0,S=g-D,v=x-G,A=G*t.n+D;return(c[A]*(1-S)+c[A+1]*S)*(1-v)+(c[A+t.n]*(1-S)+c[A+t.n+1]*S)*v},me=`precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uBedN, uBedB, uSN0, uSN1, uAN0, uAN1, uSB0, uSB1, uAB0, uAB1, uSea, uNoise;
uniform vec4 uSwellW[2];
uniform float uRaised;
uniform vec4 uBoxN, uBoxB;
uniform sampler2D uTA, uTB; uniform vec2 uTile; uniform float uMss; uniform float uTide, uSwell, uTime, uChopScale, uWind, uWetTop;
uniform vec2 uWindDir;
uniform vec3 uSun, uSunCol, uAmb, uFog;
uniform float uCloud, uDay, uHaze, uRain, uGust;
uniform float uOpen, uShort;
uniform sampler2D uPlate, uDull; uniform float uGrey; uniform vec4 uShot;
uniform vec4 uGrade, uOwn; uniform float uStand, uBreak;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
${Ke}
${Xe}
${Ze}
${i0}
vec2 plateUv(vec3 v){
vec2 f = vec2(sin(uShot.x), -cos(uShot.x)), r = vec2(-f.y, f.x);
float z = max(dot(v.xz, f), 0.05);
return vec2(0.5 + uShot.y * dot(v.xz, r) / z, 0.29909 + uShot.w * v.y / z);
}
vec3 plate(vec2 u, float lod){
float up = smoothstep(0.36, 0.70, u.y);
u.x += uShot.z * up;
u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.992);
vec3 c = lowSky(lin(textureLod(uPlate, u, lod).rgb), (u.y - 0.29909) / uShot.w, atan((u.x - 0.5) / uShot.y) + uShot.x - atan(uSun.x, -uSun.z));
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
vec4 octave(vec2 p){
float high = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale / max(uRaised, 0.01);
float l = clamp(1.3333 * log2(max(high, 0.01)), -3.0, 1.0), o = min(floor(l), 0.0), f = smoothstep(0.0, 1.0, l - o);
return vec4(exp2(o), exp2(o + 1.0), vec2(1.0 - f, f) / length(vec2(1.0 - f, f)));
}
float chopAt(vec2 p, float reach){
vec4 k = octave(p); float h = 0.0;
for (int i = 0; i < 2; i++) {
float L = uTile.x * k[i], lod = log2(max(reach / L * 512.0, 1.0));
h += k[i + 2] * (textureLod(uTA, p / L, lod).r * 0.9 + textureLod(uTA, (R2 * p) / (L * 1.37) + 0.31, lod).r * 0.6);
}
return h;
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
`,z0=`uniform vec3 uEye; uniform vec2 uFan; uniform float uR0, uRk;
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
`,A0=`in vec3 vW; in vec3 vN; in vec4 vI; in float vReach;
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
float film = smoothstep(0.0, 0.08, uTide - bed);
if (depth < 0.0 && (film <= 0.0 || depth < -0.05)) discard;
depth = max(depth, 0.0);
float here = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).g;
float rough = clamp(uWind * here / 12.0, 0.06, 1.3);
vec2 w = uWindDir; mat2 wr = mat2(w.x, w.y, -w.y, w.x); vec2 pw = p * wr;
float near = exp(-dist / 160.0), mid = exp(-dist / 700.0);
float young = texture(uSea, clamp(boxUv(uBoxB, p), 0.0, 1.0)).r * uChopScale;
float gusty = clamp(uGust / max(uWind, 1.0) - 1.0, 0.0, 0.8), gustP = 0.55 + 0.9 * smoothstep(0.5 - 0.5 / (1.0 + gusty), 0.5 + 0.5 / (1.0 + gusty), n2((p - w * uWind * uTime) * vec2(0.0019, 0.0027)));
vec4 ta = vec4(0.0), tb = vec4(0.0), k8 = octave(p); vec2 px = dFdx(p), py = dFdy(p);
for (int i = 0; i < 2; i++) {
float L = uTile.x * k8[i];
ta += textureGrad(uTA, p / L, px / L, py / L) * k8[i + 2] / k8[i];
tb += textureGrad(uTA, (R2 * p) / (L * 1.37) + 0.31, R2 * px / (L * 1.37), R2 * py / (L * 1.37)) * k8[i + 2] / k8[i];
}
vec2 q0 = p + (ta.yz + transpose(R2) * tb.yz) * 0.16; vec4 tc = texture(uTB, q0 / uTile.y), td = texture(uTB, (R2 * q0) / (uTile.y * 1.29) + 0.17);
float lee = grown(p), am = mix(0.72 - 0.35 * gusty, 1.22 + 0.25 * gusty, clamp(gustP - 0.55, 0.0, 1.0)) * smoothstep(0.0, 0.35, depth) * (1.0 - 0.5 * vI.x) * mix(0.70, 1.0, smoothstep(0.35, 1.0, here)), tall = clamp(windy(p, vI.z, vI.x), 0.0, 1.5);
float seen = dist * sqrt(3.2 / max(uEye.y - uTide, 1.0));
vec2 g = (ta.yz * 1.25 + transpose(R2) * tb.yz * 0.80) * tall * 2.2 + (tc.yz * 1.5 + transpose(R2) * td.yz * 1.2) * (0.4 + n2(p * 0.19 - w * uTime * 0.05)) * am * mix(1.0, 0.75, smoothstep(20.0, 200.0, seen));
float steep = mix(1.2, 0.8, smoothstep(90.0, 450.0, dist));
vec3 N = normalize(vec3(vN.x * steep, vN.y, vN.z * steep) + vec3(-g.x, 0.0, -g.y));
vec3 toEye = normalize(vec3(V.x, 0.0, V.z));
float lean = dot(N, toEye);
N = normalize(N + toEye * (0.035 + 0.10 * rough * gustP) * mix(1.0, 0.75, near) * smoothstep(0.0, 0.35, depth));
if (dot(N, V) < 0.03) N = normalize(N + V * (0.04 - dot(N, V)));
float nv = clamp(dot(N, V), 0.0, 1.0);
float sg = sqrt(uMss) * am * mix(0.40, 0.62, smoothstep(30.0, 250.0, dist)), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.05 + 0.9 * sg;
float lod = mix(5.2, 3.2, near);
vec3 sky = plate(plateUv(R), lod); sky *= mix(mix(vec3(0.44, 0.74, 1.00), vec3(0.66, 0.82, 0.92), uOwn.a), vec3(1.05), uGrey);
vec3 fw = vec3(sin(uShot.x), 0.0, -cos(uShot.x)); vec3 rt = vec3(-fw.z, 0.0, fw.x);
float az = dot(-V, rt) / max(dot(-V, fw), 0.1), lr = log(dist);
float real = 0.0;
for (int k = 0; k < 2; k++) {
float t = uTime / 2.4 + float(k) * 0.5, n = floor(t), f = t - n, ww = 1.0 - abs(2.0 * f - 1.0);
vec2 P = p - uEye.xz - w * (f - 0.5) * 2.2 * min(uWind * here * here / 6.0, 1.3); float rr = length(P) * 3.2 / max(uEye.y - uTide, 1.0), vv = (3.2 / rr * 1500.0 - 2.0) / 432.0;
real += ww * (min(texture(uReal, vec2(dot(P, rt.xz) / max(dot(P, fw.xz), 1.0) * 1.12 + fract(n * 0.754 + float(k) * 0.37), 1.0 - vv)).r, 0.50) - 0.425) * smoothstep(1.0, 0.75, vv);
}
real *= mix(0.30, 1.0, smoothstep(0.35, 1.0, here)) * 1.35 * clamp(0.35 + 0.8 * rough, 0.3, 1.15) * mix(0.55, 1.0, smoothstep(0.02, 0.22, young + 0.35 * vI.w));
float light = dot(uAmb, vec3(0.3333)) * mix(1.0, 0.82, uGrey);
vec3 deep = mix(vec3(0.022, 0.050, 0.082), mix(vec3(0.034, 0.076, 0.080), vec3(0.100, 0.112, 0.094), smoothstep(0.1, 0.8, lee)), smoothstep(9.0, 0.8, vI.z)); deep = mix(deep, uOwn.rgb, uOwn.a);
float crest = clamp((vW.y - uTide) / max(vI.w, 0.25), 0.0, 1.0);
deep += vec3(0.050, 0.060, 0.030) * crest * crest * smoothstep(0.10, 0.5, vI.w);
float shine = clamp(fr, 0.0, 0.88), clearTo = exp(-depth * 6.0), body = 1.0 - (1.0 - shine) * clearTo;
vec3 c = mix(deep * light, sky, shine / max(body, 0.01));
c *= mix(1.0, 0.87, clamp((gustP - 0.8) * rough * 1.6, 0.0, 1.0));
c *= exp(real * smoothstep(0.5, 3.5, uWind) * mix(2.2, 1.4, near) * smoothstep(0.007, 0.030, (uEye.y - uTide) / dist) - 0.03);
c *= exp(clamp(-lean * 2.3, -0.42, 0.55) * vec3(0.85, 0.92, 1.12) * smoothstep(420.0, 100.0, dist));
float toSun = smoothstep(0.1, 1.0, dot(-toEye.xz, normalize(uSun.xz))), clear = (1.0 - uGrey) * (1.0 - 0.7 * uCloud) * uGrade.r;
c += vec3(0.085, 0.105, 0.055) * crest * crest * smoothstep(0.05, 0.35, lean) * smoothstep(0.10, 0.5, vI.w) * (0.3 + 0.7 * toSun) * clear;
vec3 Hs = normalize(V + uSun); float al = mix(0.004, 0.012, smoothstep(0.5, 3.5, uWind)) + uMss * mix(0.5, 1.0, smoothstep(50.0, 500.0, dist)), nh = max(dot(N, Hs), 0.05), t2 = (1.0 - nh * nh) / (nh * nh);
float path = exp(-t2 / al) / (al * 12.6) * 0.045 / max(nv, 0.08), most = mix(0.30, 1.3, smoothstep(0.5, 4.0, uWind)); path = most * (1.0 - exp(-path / most));
c += mix(vec3(1.0, 0.90, 0.72), vec3(1.0, 0.62, 0.34), uLow) * uSunCol.r * (1.0 - uGrey) * path;
c += vec3(1.0, 0.90, 0.72) * glints(N, V, uSun, uMss, vec2(az, (uEye.y - uTide) / dist)) * 0.9 * clear * smoothstep(0.0, 0.03, uSun.y);
vec2 su = surfUv(p); vec4 sw = texture(uSurf, su); vec2 fm = texture(uSurfFoam, su).rg * vI.y;
float along = az * dist;
float high = vW.y - uTide, up = high + (uEye.y - uTide) * lr, oct = lr * 2.0, o0 = floor(oct), mixO = smoothstep(0.25, 0.75, oct - o0);
vec4 l0 = lumps(vec2(az * exp(o0 * 0.5), up)), l1 = lumps(vec2(az * exp((o0 + 1.0) * 0.5), up)), lm = mix(l0, l1, mixO);
float beads = mix(texture(uFroth, vec2(az * exp(o0 * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, texture(uFroth, vec2(az * exp((o0 + 1.0) * 0.5) * 0.42, up * 0.9 - uTime * 0.21)).b, mixO);
float rough3 = mix(lm.x, beads, 0.40);
float roll = max(smoothstep(0.05, 0.75, sw.w * vI.y), 0.8 * smoothstep(mix(0.45, 0.72, smoothstep(0.8, 2.5, vI.z)), 1.0, fm.r));
float f = smoothstep(0.38, 0.70, roll * 0.55 + (rough3 - 0.5) * 1.9 + mix(0.02, 0.10, smoothstep(0.15, 0.5, vI.w)) - 0.15 * (1.0 - smoothstep(0.08, 0.45, max(vI.w, vW.y - uTide)))) * smoothstep(0.02, 0.25, roll);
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
c *= 1.0 - 0.45 * smoothstep(0.03, 0.30, rise) * vI.y;
c = mix(c, white, clamp(f, 0.0, 0.96));
vec3 air = plate(vec2(plateUv(-V).x, 0.306), 4.0);
c = mix(c, air, 1.0 - exp(-dist * mix(0.000018, 0.0005, uHaze * uHaze)));
o = vec4(graded(c), clamp(max(smoothstep(0.0, 0.03, max(depth, 0.4 * film)) * body, f * 0.9), 0.0, 1.0));
}
`,F0=`in vec4 aCap; uniform vec3 uEye; uniform vec2 uFan; uniform vec2 uPix; uniform float uCapN;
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
`,M0=`in vec2 vQ; in vec4 vL; in float vD; uniform sampler2D uLine; out vec4 o;
void main(){
vec2 q = vec2(vQ.x * 0.028 + vL.w * 5.0 + vL.y * 3.0, 1.0 - mix(0.40, 0.86, vQ.y));
float n = n2(vec2(vQ.x * 0.13 + vL.w * 7.0, vL.y * 3.0 + vL.z * 0.12)), l = texture(uLine, q).r, m = n2(vec2(vQ.x * 0.40 + vL.y * 5.0, vQ.y * 0.2 + vL.w * 9.0));
float top = pow(1.0 - vQ.x * vQ.x, 0.6) * smoothstep(0.18, 0.80, n + 0.12) + 0.08;
float a = smoothstep(0.0, 0.30, top - vQ.y) * smoothstep(1.0, 0.40, abs(vQ.x) + 0.6 * (m - 0.5)) * smoothstep(0.40, 0.62, l * 0.75 + 0.35 * m - 0.12 * vL.z);
vec3 c = vec3(0.70, 0.725, 0.75) * dot(uAmb, vec3(0.3333)) * mix(0.58, 0.96, smoothstep(0.40, 0.85, l));
c = mix(c, plate(vec2(0.5, 0.306), 6.0), 1.0 - exp(-vD * mix(0.000018, 0.0005, uHaze * uHaze)));
o = vec4(graded(c), a * vL.x * mix(0.55, 0.95, vL.y));
}
`,B0=`in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; uniform vec4 uSand; out vec4 o;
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
if (uSand.a > 0.5) {
float far = length(p - uEye.xz), fine = smoothstep(90.0, 15.0, far), mid = smoothstep(500.0, 80.0, far);
float patchy = n2(p * 0.012), small = n2(p * vec2(0.09, 0.06) + 0.3), grain = n2(p * 0.9);
vec3 dry = uSand.rgb * (1.0 + 0.5 * (patchy - 0.5) + 0.7 * (small - 0.5) * mid + 0.5 * (grain - 0.5) * fine);
dry = mix(dry, vec3(dot(dry, vec3(0.3, 0.59, 0.11))) * vec3(0.60, 0.63, 0.66), 0.75 * max(uGrey, uLow));
float low = smoothstep(0.52, 0.72, n2(p * vec2(0.021, 0.034) + 0.7) * 0.7 + small * 0.3);
float shine = pow(1.0 - clamp(-v.y, 0.0, 1.0), 5.0);
vec3 over = plate(vec2(u.x, 0.33), 4.5) * vec3(0.72, 0.84, 0.95);
c = mix(dry * mix(0.85, 0.55, wet), over, clamp(shine * max(mix(0.25, 0.85, wet), low * 0.9), 0.0, 0.9));
}
}
o = vec4(graded(c), 1.0);
}
`,R0=`in vec2 vUv; uniform mat4 uInv; uniform vec3 uEye; uniform sampler2D uFront; uniform float uTall; uniform sampler2D uFlood; uniform vec2 uDry; out vec4 o;
void main(){
vec4 q = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec2 u = plateUv(normalize(q.xyz / q.w - uEye)); float row = (1.0 - u.y) * 1100.0;
if (row < 700.0) discard;
vec2 f = vec2(u.x, 1.0 - (row - 700.0) / uTall); vec4 c = texture(uFront, f); vec3 l = lin(c.rgb);
if (uDry.x > 0.5 && uTide > uDry.y) {
float h = texture(uFlood, f).r * 5.1, over = uTide - h;
c.a *= h > 5.05 ? 1.0 : smoothstep(0.03, -0.02, over);
l *= mix(1.0, 0.55, smoothstep(-0.35, -0.02, over) * step(h, 5.05));
}
o = vec4(graded(mix(l, noSun(uFront, f), max(uLow, uGrey))), c.a);
}
`,H=(t,c)=>{const i=new r.DataTexture(t,c,c,r.RGBAFormat,r.FloatType);return i.needsUpdate=!0,i},De=t=>new r.Vector4(t.x,-t.y,t.half,t.n);async function W0(t,{canvas:c,onStopped:i,onReady:m,onFailed:C}){const g=new r.TextureLoader,[[x,D],G,[S,v,A,b,W]]=await Promise.all([Promise.all([t.near.bed,Ae].map(y0)),w0(Ae),Promise.all([t.back,t.dull,l0,r0,t.front].map(e=>g.loadAsync(e)))]),T=t.shown?await g.loadAsync(t.shown.flood):null;S.anisotropy=v.anisotropy=4,A.wrapS=r.RepeatWrapping,b.wrapS=r.RepeatWrapping;const F=He({canvas:c,onFailed:C}),{renderer:d}=F,U=je(),M=Qe(d),R=$e(d),y=()=>H(new Float32Array(16),2),l={uBedN:{value:re(x,512)},uBedB:{value:re(D,512)},uNoise:{value:U},uSN0:{value:y()},uSN1:{value:y()},uAN0:{value:y()},uAN1:{value:y()},uSB0:{value:y()},uSB1:{value:y()},uAB0:{value:y()},uAB1:{value:y()},uSea:{value:re(new Float32Array(8),2,!0)},uSwellW:{value:[new r.Vector4,new r.Vector4]},uRaised:{value:1},uBoxN:{value:De(t.near)},uBoxB:{value:De(ve)},uTide:{value:2.8},uSwell:{value:1},uTime:{value:0},uChopScale:{value:1},uWind:{value:5},uGust:{value:6},uOpen:{value:.3},uShort:{value:1},uWetTop:{value:4},uWindDir:{value:new r.Vector2(1,0)},uSun:{value:new r.Vector3(0,1,0)},uSunCol:{value:new r.Color(1,1,1)},uAmb:{value:new r.Color(1,1,1)},uFog:{value:new r.Color(.7,.75,.8)},uCloud:{value:.5},uDay:{value:1},uHaze:{value:.3},uRain:{value:0},uEye:{value:new r.Vector3},uFan:{value:new r.Vector2},uR0:{value:1.5},uRk:{value:9},uFroth:{value:c0()},uSurf:{value:null},uSurfFoam:{value:null},uSurfAt:{value:new r.Vector4},uSurfSize:{value:new r.Vector4},uPlate:{value:S},uDull:{value:v},uGrey:{value:0},uLow:{value:0},uLine:{value:A},uReal:{value:b},uShot:{value:new r.Vector4(k(t.photo.yaw),t.photo.focal/pe.w,0,t.photo.focal/pe.back)},uOwn:{value:new r.Vector4(...t.sea??[0,0,0],t.sea?1:0)},uTA:{value:M.A},uTB:{value:M.B},uTile:{value:new r.Vector2(24,5)},uMss:{value:.03},uFront:{value:W},uSand:{value:new r.Vector4(...t.shown?.sand??[0,0,0],t.shown?1:0)},uFlood:{value:T},uDry:{value:new r.Vector2(t.shown?1:0,(t.shown?.tide??9)+.17)},uTall:{value:t.photo.front},uGrade:{value:new r.Vector4(1,1,1,0)},uStand:{value:.8},uBreak:{value:.2},uPix:{value:new r.Vector2(.001,.001)},uInv:{value:new r.Matrix4},uCapN:{value:16e3}},z=(e,o,a={},u={})=>new r.ShaderMaterial({glslVersion:r.GLSL3,vertexShader:me+e,fragmentShader:me+o,uniforms:{...l,...a},...u}),N=new r.Scene,j=(e,o)=>(e.frustumCulled=!1,e.renderOrder=o,N.add(e),e);j(new r.Mesh(new r.PlaneGeometry(2,2),z(fe,B0,{},{depthTest:!1,depthWrite:!1})),0);const O=440,$=340,ee=new r.BufferGeometry;{const e=[],o=[];for(let a=0;a<=O;a++)for(let u=0;u<=$;u++)e.push(a/O,u/$-.5,0);for(let a=0;a<O;a++)for(let u=0;u<$;u++){const n=a*($+1)+u,s=n+$+1;o.push(n,n+1,s,n+1,s+1,s)}ee.setAttribute("position",new r.Float32BufferAttribute(e,3)),ee.setIndex(o)}j(new r.Mesh(ee,z(z0,A0,{},{side:r.DoubleSide,transparent:!0})),3);{const e=l.uCapN.value,o=new r.InstancedBufferGeometry,a=new Float32Array(e*4);let u=5;for(let n=0;n<a.length;n++)a[n]=(u=u*16807%2147483647)/2147483647;o.setAttribute("position",new r.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3)),o.setIndex([0,1,2,1,3,2]),o.setAttribute("aCap",new r.InstancedBufferAttribute(a,4)),o.instanceCount=e,j(new r.Mesh(o,z(F0,M0,{},{side:r.DoubleSide,transparent:!0,depthWrite:!1})),4)}j(new r.Mesh(new r.PlaneGeometry(2,2),z(fe,R0,{},{depthTest:!1,depthWrite:!1,transparent:!0})),6);const I=new r.PerspectiveCamera,P=d0({...t.surf,facing:t.facing,n:[512,480],cell:[1,2]},R,me,l,(e,o)=>Re(t.near,x,e,o)),B=Pe(F,U);let h={l:-1,r:1,up:1};function Q(e){const o=c.clientWidth||640,a=c.clientHeight||360,u=Math.round(e*o/a);if(!B.size(u,e))return!1;const n={...pe,...t.photo},s=Je(n.frame,o/a),p=.4,w=(s.x0-n.w/2)/n.focal,q=(s.x1-n.w/2)/n.focal,L=(n.horizon-s.y0)/n.focal,E=(n.horizon-s.y1)/n.focal;return I.projectionMatrix.makePerspective(w*p,q*p,L*p,E*p,p,45e3),I.projectionMatrixInverse.copy(I.projectionMatrix).invert(),h={l:w,r:q,up:L-E},!0}const Y=new Worker(new URL(""+new URL("solver.js",import.meta.url).href,import.meta.url),{type:"module"}),te=(e,o,a)=>{const u=e.n/a,n=2*e.half/u;return{n:u,step:n,x0:e.x-e.half+n/2,y0:e.y+e.half-n/2,bed:Be(o,e.n,a)}},K={near:te(t.near,x,2),bay:{...te(ve,D,2),trees:Be(G,ve.n,2)}};Y.postMessage({grids:K});let he=0,xe=[],V=null,ne=null,ae=null,de=new Float32Array(1),X=null;const ye=e=>f((e-11)/4,0,1);function Te(e){const o=e.swells.filter(u=>u.h>=.04).sort((u,n)=>n.h-u.h).slice(0,3);o.length||o.push({h:.04,t:6,from:t.facing});const a=[[8],[5,3],[4,2,2]][o.length-1];return o.flatMap((u,n)=>{const s=a[n],p=f((11-u.t)/6,0,1),w=Array.from({length:s},(L,E)=>{const _=(E+.5)/s*2-1,oe=k(u.from+180+(ze(E*7+n*31+5)-.5)*(24+56*p-16*ye(u.t)));return{w:2*Math.PI/(u.t*(1-(.12+.16*p)*_)),dir:[Math.sin(oe),Math.cos(oe)],a:Math.exp(-1.2*_*_),ph:ze(E*3+s+n*17)*6.283}}),q=w.reduce((L,E)=>L+E.a*E.a/2,0);return w.map(L=>({...L,a:L.a*u.h/4/Math.sqrt(q)}))})}function Ne(e){const o=e.fetch<1e5,a=o?e.from:e.chop?.from??e.from,u=o?e0(e.wind,a,s=>ue(e,s),s=>t0(ue(e,s),qe(e,s))):null,n=u??a0(e.wind,e.fetch);return o0({h:Math.max(l.uChopScale.value*se(t.water),.03),t:f(Math.min(e.chop?.t??n.t,n.t),.8,5),to:k(-a),by:u?s=>u.by(-s):void 0,depth:4,wind:e.wind*.75+e.gust*.25})}Y.onmessage=({data:e})=>{if(e.id!==he||!ae)return;const o=(p,w)=>{p.value.dispose(),p.value=w},{near:a,bay:u}=e.out,n=K.near.n,s=K.bay.n;o(l.uSN0,H(a.S[0],n)),o(l.uSN1,H(a.S[1],n)),o(l.uAN0,H(a.A[0],n)),o(l.uAN1,H(a.A[1],n)),o(l.uSB0,H(u.S[0],s)),o(l.uSB1,H(u.S[1],s)),o(l.uAB0,H(u.A[0],s)),o(l.uAB1,H(u.A[1],s)),o(l.uSea,re(e.sea,s,!0)),de=e.sea,xe=ae.trains,ne=e.out,V=ae.c,Le(V),X=Ne(V),M.set(X),l.uTile.value.set(X.A.length,X.B.length),l.uMss.value=X.mss,l.uRaised.value=X.h,ke(V),Ge()};function ue(e,o=e.from){const a=K.bay,u=k(o);let{x:n,y:s}=t.water,p=0;for(;p<1e5;p+=60){n+=Math.sin(u)*60,s+=Math.cos(u)*60;const w=(n-a.x0)/a.step,q=(a.y0-s)/a.step;if(w<0||q<0||w>=a.n||q>=a.n)return 1e5;if(a.bed[(q|0)*a.n+(w|0)]>e.tide+1)break}return Math.max(p,150)}function qe(e,o){const a=K.bay,u=k(o),n=ue(e,o);let s=0;for(let p=n;p<n+400;p+=40){const w=Math.floor((t.water.x+Math.sin(u)*p-a.x0)/a.step),q=Math.floor((a.y0-t.water.y-Math.cos(u)*p)/a.step);if(w<0||q<0||w>=a.n||q>=a.n)break;s=Math.max(s,a.bed[q*a.n+w]-e.tide)}return s}function Ue(e){const o=Math.hypot(...e.swells.map(s=>s.h)),a=e.chop?.h??se(Fe),u=Math.hypot(o,a)||1,n=e.beach??u;return{swell:n*o/u,chop:n*a/u}}function Le(e){const o=se(Fe),a=Ue(e),u=e.swells.reduce((s,p)=>s+p.h**2*ye(p.t),0),n=e.swells.reduce((s,p)=>s+p.h**2,0);l.uSwell.value=f(a.swell/Math.max(Ce(),.01),0,14),l.uChopScale.value=f(a.chop/Math.max(o,.02),0,4),l.uOpen.value=o*l.uChopScale.value,l.uShort.value=1-.8*u/Math.max(n,1e-6)}function ke(e){const o=Oe(e.time,t.lat,t.lon),a=o.el,u=f((a+5)/13.5,0,1),n=f(1-a/8.5,0,1),s=e.cloud;l.uSun.value.set(Math.sin(k(o.az-t.turn))*Math.cos(k(a)),Math.sin(k(a)),-Math.cos(k(o.az-t.turn))*Math.cos(k(a))),l.uSunCol.value.setScalar(f((a+.5)/4,0,1)*f(1.25-s,0,1)),l.uDay.value=.012+.99*u**1.5,l.uCloud.value=s,l.uAmb.value.setRGB(1-.22*s*s,1-.22*s*s,1-.22*s*s);const p=f((s-.7)/.18,0,1),w=n*(1-p)*u,q=u0(a),L=q.bright*(1+.3*p);l.uGrey.value=p*p*(3-2*p),l.uLow.value=q.low,l.uGrade.value.set((1+.05*w)*L,(1-.06*w)*L,(1-.2*w)*L,f((s-.4)*.5,0,.2)+.15*(1-u)),l.uRain.value=f(e.rain/2.5,0,1),l.uHaze.value=f(1-(e.vis-1e3)/23e3,.12,1)*.7+.3*l.uRain.value,l.uWind.value=e.wind,l.uGust.value=e.gust,l.uTide.value=e.tide+.12;const E=Math.cos(k(e.from+180-t.facing)),_=Math.max(.1,e.beach??e.hs*.5),oe=f(E*e.wind/Math.sqrt(2*9.81*_),-1,1),Se=Math.max(2.5,e.tp),Ie=43.75*(1-Math.exp(-19*Me)),Ve=1.56/(1+Math.exp(-19.5*Me));l.uStand.value=f(Ve-Ie*_/(9.81*Se*Se),.7,1.4)*(1+.15*oe),l.uBreak.value=.2*(1+.2*oe);const be=k(e.from+180);l.uWindDir.value.set(Math.sin(be),-Math.cos(be)),B.U.uNight.value=f(1-u*3.2,0,1),B.U.uRainy.value=l.uRain.value,B.U.uSalt.value=.6;const _e=k(f((o.az-t.turn-t.photo.yaw+540)%360-180,-80,80));B.U.uGlare.value.set((Math.tan(_e)-h.l)/(h.r-h.l),1+(Math.tan(k(f(a,0,60)))-h.up*.35)/h.up),B.cut()}function se({x:e,y:o}){const a=K.bay,u=f(Math.round((e-a.x0)/a.step),0,a.n-1),n=f(Math.round((a.y0-o)/a.step),0,a.n-1);return de[(n*a.n+u)*2]??0}function Ce(){if(!ne||!V)return 1;const e=K.near,o=(n,s)=>{const p=f(Math.round((n-e.x0)/e.step),0,e.n-1),w=f(Math.round((e.y0-s)/e.step),0,e.n-1),q=(w*e.n+p)*4;let L=0;for(const E of[0,1])for(let _=0;_<4;_++)L+=ne.near.A[E][q+_]**2/2;return 4*Math.sqrt(L)};let a=0,u=0;for(let n=0;n<6;n++){const s=t.water.x+n*25,p=t.water.y-60+n*25;a+=Math.min(o(s,p),.6*Math.max(0,V.tide-Re(t.near,x,s,p))),u++}return a/u}let Z=100,we=!0,J=0;function ce(e){l.uTime.value=B.U.uT.value=e,xe.forEach((o,a)=>l.uSwellW.value[a>>2].setComponent(a&3,(o.w*e+o.ph)%(2*Math.PI)))}function ge(e){Z+=e,P.run(e,o=>ce(Z-o)),ce(Z)}function Ge(){cancelAnimationFrame(J),ce(Z),P.start();let e=g0;const o=performance.now(),a=()=>{for(let u=0;u<3&&e>0;u++,e--)ge(.2);performance.now()-o>S0&&(e=0),J=e>0?requestAnimationFrame(a):0,J||ie.draw()};J=requestAnimationFrame(a)}function Ee(e){if(!V||!X||!B.pic)return;const o=t.camera,a=Math.max(o.high,V.tide+1.2),u=k(t.photo.yaw),n=Math.atan(h.l),s=Math.atan(h.r);I.position.set(o.x,a,-o.y),I.rotation.set(0,-u,0,"YXZ"),I.updateMatrixWorld(),l.uEye.value.copy(I.position),l.uFan.value.set(u+(n+s)/2,s-n+.12);const p=a-V.tide;l.uR0.value=Math.max(1.2,p*1.6),l.uRk.value=Math.log(26e3/l.uR0.value),l.uInv.value.copy(I.matrixWorld).multiply(I.projectionMatrixInverse),l.uPix.value.setScalar(h.up/B.pic.height),ge(e),l.uShot.value.z=.012*Math.sin(Z*.004),M.draw(Z,R),d.setRenderTarget(B.pic),d.clear(),d.render(N,I),B.draw(R)&&we&&(we=!1,m())}const ie=Ye({canvas:c,onStopped:i,ready:()=>V!==null&&!J,size:Q,step:Ee});return{set(e){const o={...e,from:e.from-t.turn,swells:e.swells.map(u=>({...u,from:u.from-t.turn})),chop:e.chop&&{...e.chop,from:e.chop.from-t.turn}},a={...o,fetch:ue(o)};ae={c:a,trains:Te(a)},Y.postMessage({id:++he,tide:a.tide,trains:ae.trains,wind:a.wind,from:a.from})},rest:ie.rest,stop(){ie.stop(),cancelAnimationFrame(J),Y.terminate(),M.dispose(),P.stop(),B.dispose();for(const e of Object.values(l))e.value instanceof r.Texture&&e.value.dispose();F.stop()}}}export{W0 as beach};
