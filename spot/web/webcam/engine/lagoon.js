import*as a from"three";import{p as pe,o as fe,a as xe,n as he,w as de,c as ye,m as we,f as ge,r as y,b as m,s as Se,G as ze,L as Te,S as Ce,d as Re,l as be,e as Me}from"./ocean.js";const Fe=""+new URL("engine-far.png",import.meta.url).href,Le=(t,v)=>v>0?.85*Math.exp(-3*t/(50*v)):0,Ne=t=>.45*Math.exp(-t/400),ue=(t,v)=>Math.sqrt((1-Le(t,v))*(1-Ne(t))),M=(t,v)=>{const g=(v%360+360)%360/10,h=g|0,F=g-h;return t[h%36]*(1-F)+t[(h+1)%36]*F},se=(t,v,g)=>{const h=m((t-v)/(g-v),0,1);return h*h*(3-2*h)},ne=`precision highp float; precision highp int; precision highp sampler2D;
uniform float uNear, uClear; uniform vec3 uSea; uniform sampler2D uA, uB, uBack, uBack2, uFar, uNoise;
uniform vec3 uEye, uSun, uSunCol, uTint; uniform vec4 uTile; uniform vec2 uWind; uniform vec4 uPh; uniform float uTime, uGrey, uU, uGust, uMss, uHs, uHaze, uLight, uSat;
vec3 lin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
float n2(vec2 p){ return texture(uNoise, p).r; }
${ze}
${Te}
${Ce}
vec3 back(vec2 t, float lod){
vec2 u = vec2(0.5 + t.x * uPh.x, (uPh.y - t.y * uPh.z) / uPh.w);
u.x += 0.010 * sin(uTime * 0.003) * smoothstep(0.03, 0.2, t.y);
u.x = 1.0 - abs(1.0 - mod(u.x, 2.0)); u.y = clamp(u.y, 0.004, 0.996);
vec3 a = uGrey < 0.996 ? lin(textureLod(uBack, u, lod).rgb) : vec3(0.0), b = uGrey > 0.004 ? lin(textureLod(uBack2, u, lod).rgb) : vec3(0.0);
return mix(lowSky(a, t.y, atan(t.x) - atan(uSun.x, -uSun.z)), b, uGrey);
}
vec3 grade(vec3 c){ float y = dot(c, vec3(0.3, 0.59, 0.11)); return mix(vec3(y), c, uSat) * uTint; }
float gusts(vec2 p){ return 0.5 + n2((p - uWind * uU * uTime) * vec2(0.0031, 0.0043)) * 0.62 + 0.38 * n2((p - uWind * uU * uTime) * 0.013); }
mat2 R2 = mat2(0.848, 0.530, -0.530, 0.848);
uniform vec4 uSwell[2]; uniform vec2 uSwellNear;
vec3 swell(vec2 p, float r){
vec3 o = vec3(0.0);
for (int i = 0; i < 2; i++) {
vec4 s = uSwell[i]; if (s.z <= 0.0) continue;
float bend = n2(p * 0.0021 + 0.3 * float(i)), q = dot(s.xy, p) - s.w * uTime + 2.4 * (bend - 0.5);
float a = s.z * (0.55 + 0.9 * n2(p * 0.0037 - 0.21 * float(i))) * mix(uSwellNear[i], 1.0, clamp(r / 350.0, 0.0, 1.0)), e = exp(1.6 * (cos(q) - 1.0));
o += a * vec3(2.0 * e - 0.9, -3.2 * sin(q) * e * s.xy);
}
return o;
}
`,Pe=`uniform vec2 uFan; uniform vec2 uReach; out vec2 vP; out float vD; out float vH;
void main(){
float r = uReach.x * pow(uReach.y / uReach.x, position.x), a = mix(-uFan.x, uFan.x, position.y);
vec2 p = r * vec2(sin(a), cos(a)); float lod = log2(max(1.0, r * 0.012 / uTile.x * 512.0));
float gu = gusts(p), h = (textureLod(uA, p / uTile.x, lod).r * 1.15 + textureLod(uA, (R2 * p) / (uTile.x * 1.37) + 0.31, lod).r * 0.75) * mix(0.75, 1.2, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(r / 350.0, 0.0, 1.0));
vP = p; vD = r; vH = h; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, h + swell(p, r).x, -p.y, 1.0);
}
`,Ae=`in vec2 vP; in float vD; in float vH; out vec4 o;
void main(){
vec2 p = vP; vec3 V = normalize(vec3(-p.x, uEye.y, -p.y)), sun = uSun * vec3(1.0, 1.0, -1.0); float gu = gusts(p), am = mix(0.72, 1.22, clamp(gu - 0.5, 0.0, 1.0)) * mix(uNear, 1.0, clamp(vD / 350.0, 0.0, 1.0));
vec4 a = texture(uA, p / uTile.x), b = texture(uA, (R2 * p) / (uTile.x * 1.37) + 0.31);
vec2 q = p + (a.yz + transpose(R2) * b.yz) * 0.16;
vec4 c = texture(uB, q / uTile.y), d = texture(uB, (R2 * q) / (uTile.y * 1.29) + 0.17);
float rip = 0.40 + 1.0 * n2(p * 0.19 - uWind * uTime * 0.05) + 0.5 * clamp(vH / max(uHs, 0.05), -0.5, 0.8);
vec2 s = (a.yz * 1.25 + (transpose(R2) * b.yz) * 0.80 + (c.yz * 1.5 + (transpose(R2) * d.yz) * 1.2) * rip) * am;
float close = smoothstep(60.0, 10.0, vD);
mat2 R3 = mat2(0.52, 0.854, -0.854, 0.52); vec4 e = texture(uB, (R3 * q) / (uTile.y * 0.43) + 0.63);
s = mix(s, ((a.yz * 1.25 + (transpose(R2) * b.yz) * 0.80) + (c.yz * 0.75 + (transpose(R2) * d.yz) * 0.70 + (transpose(R3) * e.yz) * 1.05) * rip) * am, close);
s *= mix(1.0, 0.40, smoothstep(12.0, 110.0, vD));
float far = smoothstep(18.0, 150.0, vD), sig = sqrt(uMss) * am;
vec2 toEye = normalize(V.xz);
s -= toEye * sig * mix(0.10, 0.62, far);
vec2 sw = swell(p, vD).yz * mix(1.0, 0.3, smoothstep(250.0, 1500.0, vD)); s += sw * 2.0;
vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = dot(N, V);
float ruffled = clamp(sqrt(uMss) / 0.05, 0.0, 1.0), least = mix(0.002, 0.05, ruffled);
if (nv < 0.8 * least) { N = normalize(N + V * (least - nv)); nv = least; }
float sg = sig * mix(mix(0.95, 1.05, far), 1.25, close), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
vec3 R = reflect(-V, N); float up = max(R.y, 0.0) + 0.004, hz = max(length(R.xz), 0.15);
float fwd = max(R.z, 0.25); vec2 t = vec2(clamp(R.x / fwd, -1.3, 1.3), 0.05 * ruffled + 0.35 * sg + up / hz);
vec3 sky = back(vec2(t.x, min(t.y, 0.44)), mix(3.0, 5.0, far));
sky *= mix(vec3(1.0), mix(vec3(0.62, 0.72, 0.86), vec3(0.85), uGrey), smoothstep(0.30, 1.3, t.y));
sky *= mix(vec3(1.08, 1.13, 1.15), vec3(1.38, 1.40, 1.42), uGrey);
float lit = 0.5 + 0.5 * clamp(dot(N, normalize(sun + vec3(0.0, 0.5, 0.0))), 0.0, 1.0);
vec3 body = mix(mix(vec3(0.030, 0.042, 0.034), uSea * 0.4, uClear), mix(vec3(0.120, 0.124, 0.076), uSea, uClear), clamp(0.5 + vH / max(uHs, 0.05), 0.0, 1.0)) * uLight * lit;
float lean = dot(a.yz + 0.6 * (transpose(R2) * b.yz), toEye) * am * mix(1.0, 1.5, uClear);
vec3 col = mix(body, sky * 1.42, F) * exp(clamp(lean * 1.5, -0.45, mix(0.40, 0.18, close)) * (1.0 - mix(0.6, 0.35, uClear) * far) + clamp(dot(sw, toEye) * 9.0, -0.35, 0.35));
float az = dot(normalize(vec2(p.x, -p.y)), normalize(uSun.xz)), high = clamp(vH / max(uHs, 0.05), 0.0, 1.0);
col += vec3(0.105, 0.110, 0.050) * uSunCol * high * high * smoothstep(-0.10, 0.25, lean) * (0.35 + 0.65 * smoothstep(0.2, 1.0, az)) * (1.0 - F) * (1.0 - uGrey);
vec2 pw = vec2(dot(p, uWind), dot(p, vec2(-uWind.y, uWind.x))) - vec2(uTime * 0.12, 0.0);
float film = 0.6 * n2(pw * vec2(0.021, 0.075) + s * 0.03) + 0.4 * n2(pw * vec2(0.09, 0.23) + s * 0.05);
film = smoothstep(0.44, 0.68, film) * smoothstep(0.30, -0.15, lean) * smoothstep(3.5, 8.0, uU) * smoothstep(90.0, 14.0, vD);
col = mix(col, vec3(0.40, 0.40, 0.37) * uLight, 0.12 * film);
vec3 Hf = normalize(V + sun); float al = 0.010 + uMss * mix(0.25, 0.9, far), nh = max(dot(N, Hf), 0.0), t2 = (1.0 - nh * nh) / max(nh * nh, 0.01);
col += uSunCol * min(exp(-t2 / al) / (al * 12.6) * 0.045 / max(nv, 0.08), 1.6) * (1.0 - uGrey);
col += uSunCol * glints(N, V, sun, uMss, vec2(atan(p.x, p.y), uEye.y / vD)) * 1.1 * (1.0 - uGrey);
col += uSunCol * 0.10 * smoothstep(0.70, 1.0, az) * (0.35 + 1.3 * F) * (1.0 - uGrey) * mix(0.7, 1.0, far);
float dep = uEye.y / vD, real = 0.0;
for (int k = 0; k < 2; k++) {
float q = uTime / 1.7 + float(k) * 0.5, n = floor(q), f = q - n; vec2 P = p - uWind * (f - 0.5) * 2.2; float r = length(P);
vec2 u = vec2(P.x / max(P.y, 1.0) * 1500.0 / 1340.0 + fract(n * 0.754 + float(k) * 0.37), (uEye.y / r * 1500.0 - 2.0) / 64.0);
real += (1.0 - abs(2.0 * f - 1.0)) * (texture(uFar, u).r - 0.431) * smoothstep(1.0, 0.72, u.y);
}
col *= exp(real * 1.15 * clamp(uU / 7.5, 0.0, 1.5) * smoothstep(30.0, 90.0, vD));
col = mix(col, back(vec2(p.x / max(p.y, 1.0), 0.012), 4.0), 1.0 - exp(-vD * mix(0.00006, 0.0011, uHaze * uHaze)));
o = vec4(grade(col), 1.0);
}
`,ke=`in vec4 aCap; uniform float uFanA, uPix, uCapN; out vec2 vQ; out vec4 vL; out float vD;
float h1(float n){ return fract(sin(n * 91.345 + 47.853) * 47453.5453); }
void main(){
float life = 0.9 + 1.5 * aCap.z, t = uTime / life + aCap.w, n = floor(t), a = t - n;
float s1 = h1(aCap.x * 713.0 + n * 1.37), s2 = h1(aCap.y * 397.0 + n * 2.11), s3 = h1(aCap.z * 531.0 + n * 0.73), s4 = h1(aCap.w * 211.0 + n * 3.1);
float R0 = 14.0, R1 = 1300.0, r = R0 * pow(R1 / R0, s1), an = (s2 * 2.0 - 1.0) * uFanA;
vec2 p = r * vec2(sin(an), cos(an)) + uWind * a * life * 1.6;
float U = mix(uU, uGust, 0.6) * mix(0.82, 1.2, gusts(p) - 0.5);
float size = (0.16 + 0.5 * s3 * s3 * s3) * clamp(uHs / 0.16, 0.55, 3.0), each = size * size * 1.3 / (1.0 + 1.6 * smoothstep(13.0, 20.0, U));
float share = clamp(3.84e-6 * pow(max(U, 0.01), 3.41), 0.0, 0.09) * mix(0.14, 2.6, smoothstep(9.5, 19.0, U)) * mix(uNear * uNear, 1.0, clamp(r / 350.0, 0.0, 1.0));
float dens = uCapN / (2.0 * uFanA * r * r * log(R1 / R0));
float on = step(s4, share / each / dens) * step(3.0, U), grow = smoothstep(0.0, 0.2, a) * smoothstep(1.0, 0.4, a), px = r * uPix;
float hgt = size * 0.24 * grow, wide = size * (0.9 + 0.7 * a), show = min(1.0, hgt / (0.8 * px)) * min(1.0, wide / (0.7 * px));
hgt = max(hgt, 0.8 * px); wide = max(wide, 0.7 * px);
float y = textureLod(uA, p / uTile.x, 3.0).r * 0.74 + 0.02; vec2 side = vec2(cos(an), -sin(an));
vec3 W = vec3(p.x, y, -p.y) + vec3(side.x, 0.0, -side.y) * position.x * wide + vec3(0.0, (position.y - 0.3) * hgt, 0.0);
vQ = position.xy; vL = vec4(show * on * grow * smoothstep(-0.25, 0.15, (y - 0.02) / max(uHs, 0.05)), s3, a, s1); vD = r;
gl_Position = on * grow > 0.02 ? projectionMatrix * viewMatrix * vec4(W, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`,Ge=`in vec2 vQ; in vec4 vL; in float vD; out vec4 o;
void main(){
float m = n2(vec2(vQ.x * 0.21 + vL.w * 9.0, vQ.y * 0.10 + vL.y * 5.0 + uTime * 0.05)), n = n2(vec2(vQ.x * 0.16 + vL.y * 7.0, vL.w * 3.0));
float a = smoothstep(0.0, 0.35, (1.0 - vQ.x * vQ.x) * (0.05 + 1.5 * n) - vQ.y) * smoothstep(1.0, 0.3, abs(vQ.x) + 0.8 * (m - 0.5)) * smoothstep(0.42, 0.64, m + 0.06 - 0.22 * vL.z * vL.z + 0.10 * vQ.y);
vec3 c = mix(vec3(0.42, 0.43, 0.42), vec3(0.86, 0.82, 0.74), m) * mix(uLight, 1.45 * uLight, uGrey);
c = mix(c, back(vec2(0.0, 0.012), 5.0), 1.0 - exp(-vD * mix(0.00006, 0.0011, uHaze * uHaze)));
o = vec4(grade(c), a * vL.x * 0.75);
}
`,_="uniform vec4 uCrop; out vec2 vT; void main(){ vec2 q = position.xy * 0.5 + 0.5; vT = vec2(mix(uCrop.x, uCrop.y, q.x), mix(uCrop.z, uCrop.w, q.y)); gl_Position = vec4(position.xy, 0.0, 1.0); }",De="in vec2 vT; out vec4 o; void main(){ o = vec4(grade(withSun(back(vT, 0.0), vec3(vT, 1.0), uSun * vec3(1.0, 1.0, -1.0), uSunCol.r * (1.0 - uGrey))), 1.0); }",Ve=`in vec2 vT; out vec4 o; uniform float uShore; void main(){ if (vT.y < uShore) discard; o = vec4(grade(withSun(back(vT, 0.0), vec3(vT, 1.0), uSun * vec3(1.0, 1.0, -1.0), uSunCol.r * (1.0 - uGrey))), 1.0); }
`,He=`in vec2 vT; uniform sampler2D uFront; uniform vec2 uFr; out vec4 o;
void main(){
vec2 u = vec2(0.5 + vT.x * uPh.x, ((uPh.y - vT.y * uPh.z) - uFr.x) / uFr.y); if (u.y < 0.0) discard;
vec4 c = texture(uFront, u); vec3 l = lin(c.rgb);
o = vec4(grade(mix(l, noSun(uFront, u), max(uLow, uGrey))), c.a);
}
`;async function We(t,{canvas:v,onStopped:g,onReady:h,onFailed:F}){const c=t.photo,re=new a.TextureLoader,[A,k,G,L]=await Promise.all([t.back,t.dull,t.front,Fe].map(e=>re.loadAsync(e)));for(const e of[A,k,G,L])e.flipY=!1,e.needsUpdate=!0;L.wrapS=a.RepeatWrapping;const D=pe({canvas:v,onFailed:F}),{renderer:z}=D,T=fe(z),Q=xe(z),o=e=>({value:e}),u={uA:o(T.A),uB:o(T.B),uBack:o(A),uBack2:o(k),uFar:o(L),uNoise:o(he()),uEye:o(new a.Vector3(0,t.eye,0)),uSun:o(new a.Vector3(0,1,0)),uSunCol:o(new a.Color(1,1,1)),uTint:o(new a.Vector3(1,1,1)),uTile:o(new a.Vector4(24,5,0,0)),uWind:o(new a.Vector2(1,0)),uPh:o(new a.Vector4(c.focal/c.w,c.horizon,c.focal,c.back)),uTime:o(0),uGrey:o(0),uLow:o(0),uU:o(7),uGust:o(9),uMss:o(.02),uHs:o(.15),uHaze:o(.2),uLight:o(1),uSat:o(1),uFan:o(new a.Vector2(.75,0)),uReach:o(new a.Vector2(...t.reach)),uCrop:o(new a.Vector4),uNear:o(1),uClear:o(t.sea?1:0),uSea:o(new a.Vector3(...t.sea??[0,0,0])),uSwell:o([new a.Vector4,new a.Vector4]),uSwellNear:o(new a.Vector2),uFanA:o(.72),uPix:o(.001),uCapN:o(24e3),uFront:o(G),uFr:o(new a.Vector2(c.front,c.h-c.front)),uShore:o(-t.shore/c.focal)},C=(e,n,l={})=>new a.ShaderMaterial({glslVersion:a.GLSL3,vertexShader:ne+e,fragmentShader:ne+n,uniforms:u,...l}),I=new a.Scene,R=(e,n,l)=>{const s=new a.Mesh(e,n);s.frustumCulled=!1,s.renderOrder=l,I.add(s)},V=new a.PlaneGeometry(2,2),H={depthTest:!1,depthWrite:!1};R(V,C(_,De,H),0);{const l=[],s=[],r=new a.BufferGeometry;for(let i=0;i<=420;i++)for(let f=0;f<=300;f++)l.push(i/420,f/300,0);for(let i=0;i<420;i++)for(let f=0;f<300;f++){const x=i*301+f,b=x+300+1;s.push(x,x+1,b,x+1,b+1,b)}r.setAttribute("position",new a.Float32BufferAttribute(l,3)),r.setIndex(s),R(r,C(Pe,Ae,{side:a.DoubleSide}),1)}{const e=u.uCapN.value,n=new a.InstancedBufferGeometry,l=new Float32Array(e*4);let s=5;for(let r=0;r<l.length;r++)l[r]=(s=s*16807%2147483647)/2147483647;n.setAttribute("position",new a.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3)),n.setIndex([0,1,2,1,3,2]),n.setAttribute("aCap",new a.InstancedBufferAttribute(l,4)),n.instanceCount=e,R(n,C(ke,Ge,{side:a.DoubleSide,transparent:!0,depthWrite:!1}),2)}R(V,C(_,Ve,H),3),R(V,C(_,He,{...H,transparent:!0}),4);const S=new a.PerspectiveCamera,p=de(D,u.uNoise.value);let j=!1,N=40,O=!0;function ie(e){const n=v.clientWidth||640,l=v.clientHeight||360,s=Math.round(e*n/l);if(!p.size(s,e))return!1;const r=Re(t.frame,n/l),i=u.uCrop.value.set((r.x0-c.w/2)/c.focal,(r.x1-c.w/2)/c.focal,(c.horizon-r.y1)/c.focal,(c.horizon-r.y0)/c.focal);return S.projectionMatrix.makePerspective(i.x,i.y,i.w,i.z,1,6e3),S.projectionMatrixInverse.copy(S.projectionMatrix).invert(),u.uPix.value=(i.w-i.z)/e,!0}function le(e){j=!0;const n=M(t.fetch,e.from),l=M(t.near,e.from),s=M(t.tall,e.from),r=ue(n,s),i=we(e.wind,e.gust,.25)*r,f=Me(i,n),x=ge({h:f.h,t:f.t,to:y(e.from+180-t.yaw),depth:t.depth,wind:i});T.set(x),u.uNear.value=m(Math.sqrt(l/n)*ue(l,s)/r,.2,1);const b=Math.sqrt(9.81*t.depth);u.uSwell.value.forEach((X,Z)=>{const w=e.swells[Z],ee=w?se(M(t.fetch,w.from),3e3,8e3):0;if(!w||!ee)return X.set(0,0,0,0);const te=y(w.from+180-t.yaw),oe=2*Math.PI/w.t,ae=oe/b,me=w.h*ee*(20/t.depth)**.25;X.set(ae*Math.sin(te),ae*Math.cos(te),me/2,oe),u.uSwellNear.value.setComponent(Z,.25+.75*se(M(t.near,w.from),3e3,8e3))});const $=y(e.from+180-t.yaw);u.uWind.value.set(Math.sin($),Math.cos($)),u.uTile.value.set(x.A.length,x.B.length,0,0),u.uMss.value=x.mss,u.uHs.value=x.h,u.uU.value=e.wind*r,u.uGust.value=e.gust*r,u.uEye.value.y=t.eye-e.rise;const K=Se(e.time,t.lat,t.lon),d=K.el,W=y(K.az-t.yaw),Y=m((d+5)/14,0,1),q=m(1-d/9,0,1),B=m((e.cloud-.72)/.2,0,1),P=B*B*(3-2*B),J=be(d),E=J.bright*(1+.3*P);u.uSun.value.set(Math.sin(W)*Math.cos(y(d)),Math.sin(y(d)),-Math.cos(W)*Math.cos(y(d))),u.uSunCol.value.setRGB(1,.86,.64).multiplyScalar(m((d+.5)/4,0,1)*m(1.25-e.cloud,0,1)),u.uGrey.value=P,u.uLow.value=J.low,u.uTint.value.set((1+.04*q)*E,(1-.05*q)*E,(1-.14*q*(1-P))*E),u.uSat.value=1-.35*(1-Y)-.12*m((e.cloud-.35)*2,0,1),u.uLight.value=1-.3*P,u.uHaze.value=m(1-(e.vis-1e3)/23e3,.05,1)*.7+.3*m(e.rain/2.5,0,1),p.U.uRainy.value=m(e.rain/2.5,0,1),p.U.uNight.value=m(1-Y*3.2,0,1),ce(p.U.uGlare.value,W,d),p.U.uSalt.value=.55,p.cut(),U.draw()}function ce(e,n,l){const s=u.uCrop.value,r=Math.tan(m(Math.atan2(Math.sin(n),Math.cos(n)),-1.4,1.4)),i=Math.tan(y(m(l,0,60)));e.set((r-s.x)/(s.y-s.x),(i-s.z)/(s.w-s.z))}function ve(e){N+=e,u.uTime.value=N,p.U.uT.value=N,T.draw(N,Q),S.position.set(0,u.uEye.value.y,0),S.updateMatrixWorld(),z.setRenderTarget(p.pic),z.clear(),z.render(I,S),p.draw(Q)&&O&&(O=!1,h())}const U=ye({canvas:v,onStopped:g,ready:()=>j,size:ie,step:ve});return{set:le,rest:U.rest,stop(){U.stop(),T.dispose(),p.dispose();for(const e of[A,k,G,L])e.dispose();D.stop()}}}export{We as lagoon};
