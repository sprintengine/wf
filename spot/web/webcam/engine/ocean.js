import*as s from"three";const X=(e,t)=>t>0?.85*Math.exp(-3*e/(50*t)):0,Z=e=>.45*Math.exp(-e/400),we=(e,t)=>Math.sqrt((1-X(e,t))*(1-Z(e))),ee=1e4;function Me({canvas:e,onFailed:t}){const c=new s.WebGLRenderer({canvas:e,antialias:!1,powerPreference:"low-power"}),o=c.getContext();c.autoClear=!1,c.outputColorSpace=s.LinearSRGBColorSpace;let i=!1;const a=(u,p="")=>{if(i)return;i=!0;const l=o.getExtension("WEBGL_debug_renderer_info"),n=l&&o.getParameter(l.UNMASKED_RENDERER_WEBGL);console.warn(`Webcam not drawn: ${u}. ${n??""} ${p}`),t(u)};c.debug.onShaderError=(u,p,l,n)=>a("shader",[o.getProgramInfoLog(p),o.getShaderInfoLog(l),o.getShaderInfoLog(n)].join(" "));const r=()=>a("lost");return e.addEventListener("webglcontextlost",r),{renderer:c,fail:a,stop(){e.removeEventListener("webglcontextlost",r),c.dispose()}}}const U=e=>e*Math.PI/180,_=(e,t,c)=>Math.min(c,Math.max(t,e)),O=(e,t,c)=>e+(t-e)*c,be=e=>{const t=Math.sin(e*127.1+3.7)*43758.5453;return t-Math.floor(t)};function te(e,t){const o=Math.max(e,.5),i=Math.min(9.81*t/(o*o),22e3);return{h:.0016*Math.sqrt(i)*o*o/9.81,t:.286*Math.cbrt(i)*o/9.81,x:i}}function Se(e,t,c,o=()=>1){const i=Math.max(ee,c(t)),a=Array.from({length:37},(u,p)=>{const l=(p-18)*5,n=te(e*o(t+l),Math.min(c(t+l),i));return{...n,e:n.h*n.h*Math.cos(U(l))**2}}),r=a.reduce((u,p)=>u+p.e,0);return{h:Math.sqrt(r*2*U(5)/Math.PI),t:a.reduce((u,p)=>u+p.t*p.e,0)/r,by(u){const p=_(u*180/Math.PI/5+18,0,36),l=Math.min(Math.floor(p),35),n=a[l],v=a[l+1];return{h:O(n.h,v.h,p-l),t:O(n.t,v.t,p-l)}}}}const K="out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",Fe=`float hash1(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float glints(vec3 N, vec3 V, vec3 sun, float mss, vec2 at){
vec3 H = normalize(V + sun); vec2 off = H.xz / max(H.y, 0.05) - N.xz / max(N.y, 0.05);
float like = 0.30 * exp(-dot(off, off) / (mss * 2.6 + 0.0004)), sum = 0.0; if (like < 0.002) return 0.0;
for (int k = 0; k < 2; k++) {
vec2 g = at * vec2(300.0, 560.0) * (k == 0 ? 1.0 : 0.61) + float(k) * 17.3, id = floor(g);
float h = hash1(id), t = uTime * (3.0 + 3.0 * h) + h * 40.0, n = floor(t);
vec2 c = 0.3 + 0.4 * vec2(hash1(id + n * 1.7), hash1(id + n * 2.9 + 5.0));
sum += step(hash1(id + n * 0.37 + 9.0), like) * sin(3.14159 * (t - n)) * smoothstep(0.36, 0.05, length((g - id - c) * vec2(0.8, 1.0))) * (0.35 + h);
}
return sum;
}
`,ke=`uniform float uLow;
vec3 lowSky(vec3 c, float up, float fromSun){
if (uLow < 0.004) return c;
float y = dot(c, vec3(0.3, 0.59, 0.11)), w = exp(-pow(abs(atan(sin(fromSun), cos(fromSun))), 2.0) * 1.1), h = exp(-max(up, 0.0) * 5.0) * (up < 0.0 ? 0.45 : 1.0);
vec3 glow = mix(c, vec3(y), 0.75) * mix(vec3(1.02, 0.86, 0.84), vec3(1.55, 0.98, 0.56), w);
return mix(c, mix(c * vec3(0.62, 0.68, 0.84), glow, h), uLow);
}
vec3 noSun(sampler2D t, vec2 u){
vec3 k = vec3(0.3, 0.59, 0.11), l = lin(texture(t, u).rgb);
vec4 a = textureLod(t, u, 2.6), b = textureLod(t, u, 5.0);
float y = dot(l, k), fine = dot(lin(a.rgb / max(a.a, 0.3)), k), wide = dot(lin(b.rgb / max(b.a, 0.3)), k);
float even = pow(0.075 / (fine + 0.008), 0.62) * pow(0.075 / (wide + 0.012), 0.30);
return mix(vec3(y), l, 0.40) * clamp(even, 0.12, 2.2) * vec3(0.90, 0.97, 1.08);
}
`,Le=`vec3 withSun(vec3 c, vec3 way, vec3 sun, float clear){
float r = length(normalize(way) - sun), sky = smoothstep(0.05, 0.15, dot(c, vec3(0.3, 0.59, 0.11)));
if (r > 0.9 || sun.y < -0.012 || clear < 0.01) return c;
vec3 warm = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.62, 0.30), uLow);
float near = 5.0 * exp(-r * r / 0.00009) + 0.75 * exp(-r / 0.017), wide = 0.34 * exp(-r / 0.055) + 0.16 * exp(-r / 0.20);
return c + clear * (mix(warm, vec3(1.0), 0.6 * smoothstep(0.022, 0.006, r)) * near * sky + warm * wide * mix(0.30, 1.0, sky));
}
`,Pe=e=>{const t=_((7.5-e)/6,0,1),c=_(e/9,0,1),o=_((e+7)/7,0,1);return{low:t*t*(3-2*t),bright:(.72+.28*c)*(.01+.99*o**2)}};function Re(e){const t=new s.Scene,c=new s.Camera,o=new s.Mesh(new s.PlaneGeometry(2,2));return o.frustumCulled=!1,t.add(o),(i,a)=>{o.material=i,e.setRenderTarget(a),e.render(t,c)}}function ae(e){const t=e.getContext("webgl2"),c=t?.getExtension("WEBGL_debug_renderer_info");return!!c&&/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(t.getParameter(c.UNMASKED_RENDERER_WEBGL)))}const G=62,z=[{lines:720,every:G},{lines:540,every:G},{lines:400,every:G},{lines:400,every:100},{lines:400,every:160}];function qe({canvas:e,onStopped:t,ready:c,size:o,step:i}){let a=0,r=0,u=0,p=0,l=0,n=0,v=!0,d=!1,S=!0;ae(e)&&(d=!0,t(),a=z.length-1);const y=new IntersectionObserver(f=>{v=f[f.length-1].isIntersecting});y.observe(e);const w=()=>{d=!0,r=u=p=0,t()},F=f=>{if(n=requestAnimationFrame(F),!c()||!v||document.hidden){l=f;return}const{lines:q,every:g}=z[a];if(d){l=f,(o(q)||S)&&(S=!1,i(.04));return}const m=f-l;m<g-4||(p=m>400&&l?p+1:0,(p===3||p&&m>1500)&&w(),m<500&&(r++,m>Math.max(95,g*1.6)&&u++,r===30&&(u>14&&(a<z.length-1?a++:w()),r=u=0)),l=f,S=!1,o(q),i(_(m/1e3,.001,.25)))};return n=requestAnimationFrame(F),{draw(){S=!0},rest(f){d=f},stop(){cancelAnimationFrame(n),y.disconnect()}}}function Te({off:e=.62,...t},c){const o=Math.min(t.y1-t.y0,(t.x1-t.x0)/c),i=t.y0+(t.y1-t.y0-o)*e,a=o*c/2,r=_(t.x,t.x0+a,t.x1-a);return{x0:r-a,x1:r+a,y0:i,y1:i+o}}function _e(){const t=new Float32Array(65536);let c=7;const o=()=>(c=c*16807%2147483647)/2147483647;let i=1,a=0;for(let u=8;u<=128;u*=2){const p=Array.from({length:u*u},o),l=v=>v*v*(3-2*v),n=(v,d)=>p[d%u*u+v%u];for(let v=0;v<256;v++)for(let d=0;d<256;d++){const S=d/256*u,y=v/256*u,w=S|0,F=y|0,f=l(S-w),q=l(y-F);t[v*256+d]+=i*((n(w,F)*(1-f)+n(w+1,F)*f)*(1-q)+(n(w,F+1)*(1-f)+n(w+1,F+1)*f)*q)}a+=i,i*=.5}const r=new s.DataTexture(Uint8Array.from(t,u=>_(((u/a-.5)*1.75+.5)*255,0,255)),256,256,s.RedFormat);return r.wrapS=r.wrapT=s.RepeatWrapping,r.minFilter=s.LinearMipmapLinearFilter,r.magFilter=s.LinearFilter,r.generateMipmaps=!0,r.unpackAlignment=1,r.needsUpdate=!0,r}function Ae(e,t,c){const o=e/864e5+24405875e-1-2451545,i=U(357.529+.98560028*o),a=280.459+.98564736*o,r=U(a+1.915*Math.sin(i)+.02*Math.sin(2*i)),u=U(23.439),p=Math.atan2(Math.cos(u)*Math.sin(r),Math.cos(r)),l=Math.asin(Math.sin(u)*Math.sin(r)),n=U((18.697374558+24.06570982441908*o)*15+c)-p,v=U(t),d=Math.asin(Math.sin(v)*Math.sin(l)+Math.cos(v)*Math.cos(l)*Math.cos(n)),S=Math.atan2(-Math.sin(n),Math.tan(l)*Math.cos(v)-Math.sin(v)*Math.cos(n));return{el:d*180/Math.PI,az:(S*180/Math.PI+360)%360}}const k=16,oe=8,ne=4,A=8,re=`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform vec2 uPx;
`,ce=`uniform sampler2D uRaw;
float ok(float v){ return v >= 0.0 && v <= 100.0 ? v : v > 100.0 ? 100.0 : 0.0; }
void main(){ vec3 c = texelFetch(uRaw, ivec2(gl_FragCoord.xy), 0).rgb; o = vec4(ok(c.r), ok(c.g), ok(c.b), 1.0); }
`,se=`uniform sampler2D uPic, uSent;
void main(){
vec3 c = textureLod(uPic, vUv, 0.0).rgb; float s = texture(uSent, vUv).r, light = max(c.r, max(c.g, c.b));
o = vec4(light > 2e-6 ? 1.0 : 0.0, s > -10.0 && s < 10.0 && !(light > 0.05 && s < 0.02) ? 1.0 : 0.0, 0.0, 1.0);
}
`,ie=`uniform sampler2D uPic, uNoise; uniform float uT, uNight, uRainy, uSalt; uniform vec2 uGlare;
float h1(vec2 p){ vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 tone(vec3 c){ return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
vec3 pic(vec2 u){ return tone(textureLod(uPic, u, 0.0).rgb); }
float n2(vec2 p){ return texture(uNoise, p).r; }
void main(){
vec2 u = vUv, wide = vec2(uPx.y / uPx.x, 1.0);
float wet = 0.0;
for (int i = 0; i < 9; i++) {
float fi = float(i), r = 0.006 + 0.012 * h1(vec2(fi, 1.3)); if (fi > uRainy * 5.4 - 0.5) break;
vec2 dv = (vUv - vec2(h1(vec2(fi, 3.1)), h1(vec2(fi, 7.7)))) * wide; float l = length(dv) / r;
if (l < 1.0) { u -= dv / wide * (1.0 - l * l) * 1.3; wet = max(wet, smoothstep(1.0, 0.5, l)); }
}
vec2 px = uPx; vec3 a = pic(u);
vec3 s = (pic(u + vec2(px.x, 0)) + pic(u - vec2(px.x, 0)) + pic(u + vec2(0, px.y)) + pic(u - vec2(0, px.y))) * 0.25;
vec3 s2 = (pic(u + px * vec2(2.0, 1.0)) + pic(u - px * vec2(2.0, 1.0)) + pic(u + px * vec2(-1.0, 2.0)) + pic(u - px * vec2(-1.0, 2.0))) * 0.25;
vec3 c = mix(a, s, 0.35); const vec3 Y = vec3(0.299, 0.587, 0.114);
vec2 q = vUv * wide, d = mat2(0.94, 0.34, -0.34, 0.94) * q;
float smear = smoothstep(0.42, 0.80, 0.62 * n2(d * vec2(0.055, 0.15) + 0.13) + 0.38 * n2(d * vec2(0.10, 0.62) + 0.47));
float spots = smoothstep(0.70, 0.86, n2(q * 0.83 + 0.21)) * smoothstep(0.35, 0.7, n2(q * 0.11 + 0.6));
float low = smoothstep(0.9, 0.0, length((vUv - vec2(0.22, 0.12)) * vec2(1.0, 1.2)));
float salt = uSalt * (0.12 + 0.70 * smear + 0.22 * spots + 0.22 * low * smear), sun = exp(-3.0 * length((vUv - uGlare) * wide));
vec3 glow = tone(mix(textureLod(uPic, u, 6.0).rgb, textureLod(uPic, vec2(0.5, 0.6), 9.0).rgb, 0.55));
c = mix(c, s2, clamp(salt * 1.3 + wet, 0.0, 1.0));
c += (dot(a, Y) * 0.5 + dot(s, Y) * 0.5 - dot(s2, Y)) * 0.85 * (1.0 - clamp(salt * 1.6 + wet, 0.0, 1.0));
c = mix(c, c * c * (3.0 - 2.0 * c), 0.22 * (1.0 - uNight));
c += (glow * 1.05 - c * 0.55) * salt * (0.34 + 0.75 * sun);
vec2 g = gl_FragCoord.xy; float f = floor(uT * 15.0), y = dot(c, Y);
float n = (h1(g + f * 17.7) + h1(floor(g * 0.5) + f * 31.1 + 91.0) + h1(floor(g * vec2(0.34, 0.5)) + f * 11.3 + 47.0) - 1.5) * mix(0.055, 0.024, sqrt(clamp(y, 0.0, 1.0)));
vec2 nc = vec2(h1(floor(g / 3.0) + f * 7.1), h1(floor(g / 3.0) + f * 5.3 + 77.0)) - 0.5;
if (uRainy > 0.02) { vec2 r = vUv * vec2(640.0, 9.0) + vec2(vUv.y * 9.0, uT * 23.0); c += step(1.0 - 0.035 * uRainy, h1(floor(r) + 3.0)) * 0.035 * (1.0 - abs(fract(r.x) - 0.5) * 2.0); }
vec2 e = vUv - 0.5; c *= 1.0 - 0.18 * pow(length(e) * 1.25, 3.0); y = dot(c, Y);
vec2 k = vec2(c.b - y, c.r - y) * vec2(0.564, 0.713) * mix(1.0, 0.35, uNight);
o = vec4(y + n * mix(1.0, 0.55, uNight), k + nc * mix(0.030, 0.014, uNight), 1.0);
}
`,C=`const float PI = 3.14159265;
float basis(int k, int f){ return cos((float(k) + 0.5) * float(f) * PI / ${k}.0) * (f == 0 ? ${Math.sqrt(1/k).toFixed(6)} : ${Math.sqrt(2/k).toFixed(6)}); }
`,ue=`uniform sampler2D uShot, uSent; uniform float uKeep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uShot, 0) - 1; int f = p.x & ${k-1}, x = p.x - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${k}; k++) { ivec2 q = min(ivec2(x + k, p.y), s); a += (texelFetch(uShot, q, 0).rgb - (uKeep > 0.5 ? texelFetch(uSent, q, 0).rgb : vec3(0.0))) * basis(k, f); }
o = vec4(a, 1.0);
}
`,le=`uniform sampler2D uRows; uniform float uKeep, uStep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${k-1}, y = p.y - f, h = textureSize(uRows, 0).y - 1; vec3 a = vec3(0.0);
for (int k = 0; k < ${k}; k++) a += texelFetch(uRows, ivec2(p.x, min(y + k, h)), 0).rgb * basis(k, f);
float high = float((p.x & ${k-1}) + f) / ${k*2-2}.0;
vec3 q = uStep * vec3(1.0 + 1.6 * high, vec2(0.9 + 7.0 * high));
a = sign(a) * floor(abs(a) / q + mix(0.36, 0.24, uKeep)) * q;
o = vec4(a, 1.0);
}
`,ve=`uniform sampler2D uRows;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${k-1}, y = p.y - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${k}; k++) a += texelFetch(uRows, ivec2(p.x, y + k), 0).rgb * basis(f, k);
o = vec4(a, 1.0);
}
`,fe=`uniform sampler2D uRows, uSent; uniform float uKeep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.x & ${k-1}, x = p.x - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${k}; k++) a += texelFetch(uRows, ivec2(x + k, p.y), 0).rgb * basis(f, k);
o = vec4(a + (uKeep > 0.5 ? texelFetch(uSent, p, 0).rgb : vec3(0.0)), 1.0);
}
`,pe=`uniform sampler2D uSent;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uSent, 0) - 1, m = p & ${k-1}; vec3 a = texelFetch(uSent, p, 0).rgb;
ivec2 to = ivec2(m.x == 0 ? -1 : m.x == ${k-1} ? 1 : 0, m.y == 0 ? -1 : m.y == ${k-1} ? 1 : 0);
for (int i = 0; i < 2; i++) { vec3 b = texelFetch(uSent, clamp(p + (i == 0 ? ivec2(to.x, 0) : ivec2(0, to.y)), ivec2(0), s), 0).rgb; a = mix(a, b, 0.33 * smoothstep(0.05, 0.02, abs(a.x - b.x))); }
o = vec4(a.x + 1.402 * a.z, a.x - 0.344 * a.y - 0.714 * a.z, a.x + 1.772 * a.y, 1.0);
}
`;function he(e){const t=e.getContext(),c=t.getInternalformatParameter(t.RENDERBUFFER,t.RGBA16F,t.SAMPLES);return Math.min(4,c?.[0]??0)}function Ee({renderer:e,fail:t},c){const o=x=>({value:x}),i=o(null),a={uRaw:{...i},uPic:{...i},uShot:{...i},uSent:{...i},uRows:{...i},uNoise:o(c),uPx:o(new s.Vector2(1,1)),uGlare:o(new s.Vector2(.5,1.2)),uT:o(0),uNight:o(0),uRainy:o(0),uSalt:o(.5),uKeep:o(0),uStep:o(.085)},r=x=>new s.ShaderMaterial({glslVersion:s.GLSL3,vertexShader:K,fragmentShader:re+x,uniforms:a,depthTest:!1,depthWrite:!1}),u=r(ce),p=r(se),l=r(ie),n=r(C+ue),v=r(C+le),d=r(C+ve),S=r(C+fe),y=r(pe);let w=null,F=null,f=[],q=-1,g=-1/0,m=he(e);const T=()=>{for(const x of[w,F,...f])x?.dispose();w=F=null,f=[]},P=new s.WebGLRenderTarget(A,A,{depthBuffer:!1}),R=new Uint8Array(A*A*4);function E(x){x(p,P),e.readRenderTargetPixels(P,0,0,A,A,R);let M=0,b=0;for(let L=0;L<R.length;L+=4)R[L]>127&&M++,R[L+1]>127&&b++;return M>A*A/4&&b>A*A/2}return{U:a,get pic(){return w},size(x,M){if(w?.width===x&&w.height===M)return!1;T(),w=new s.WebGLRenderTarget(x,M,{type:s.HalfFloatType,samples:m}),F=new s.WebGLRenderTarget(x,M,{type:s.HalfFloatType,depthBuffer:!1,generateMipmaps:!0,minFilter:s.LinearMipmapLinearFilter});const b=L=>Math.ceil(L/k)*k;return f=[0,1,2,3,4].map(L=>new s.WebGLRenderTarget(L?b(x):x,L?b(M):M,{type:s.HalfFloatType,depthBuffer:!1,minFilter:s.NearestFilter,magFilter:s.NearestFilter})),e.setSize(x,M,!1),a.uRaw.value=w.texture,a.uPic.value=F.texture,a.uPx.value.set(1/x,1/M),q=-1,g=-1/0,!0},cut(){q=-1},draw(x){const[M,b,L]=f,N=Math.floor(a.uT.value/oe);return a.uKeep.value=N===q?1:0,q=N,x(u,F),x(l,M),a.uShot.value=M.texture,a.uSent.value=f[3].texture,x(n,b),a.uRows.value=b.texture,x(v,L),a.uRows.value=L.texture,x(d,b),a.uRows.value=b.texture,x(S,f[4]),f=[M,b,L,f[4],f[3]],a.uSent.value=f[3].texture,x(y,null),a.uT.value-g<ne?!0:(g=a.uT.value,e.getContext().isContextLost()?!1:E(x)?!0:(m?(m=0,T()):t("blank"),!1))},dispose(){T(),P.dispose()}}}const h=256,V=9.81,H=(e,t)=>Math.sqrt(V*e*Math.tanh(e*t)+74e-6*e**3),xe=e=>1/Math.cosh(_(e,-20,20))**2;function me(e){return e<.95?2.61*Math.max(e,.56)**1.3:e<1.6?2.28*e**-1.3:10**(-.4+.8393*Math.exp(-.567*Math.log(e*e)))}function De(e){const t=2*Math.PI/Math.max(e.t,.45),c=2*Math.PI*V/(t*t),o=2*Math.PI*7/c;let i=9173;const a=()=>(i=i*16807%2147483647)/2147483647,r=(g,m)=>g**-4*m**-1*Math.exp(-1.25*(m/g)**4)*3.3**Math.exp(-((g-m)**2)/(2*((g<m?.07:.09)*m)**2)),u=(g,m)=>{if(e.by){if(Math.abs(m)>=Math.PI/2)return 0;const P=e.by(m),R=2*Math.PI/Math.max(P.t,.45);return r(g,R)*R**4*P.h**2*(2/Math.PI)*Math.cos(m)**2}const T=me(g/t);return r(g,t)*(T/2)*xe(T*m)},p=(g,m,T)=>{const P=2*Math.PI/g,R=new Float32Array(h*h*2);let E=0,x=0;for(let M=0;M<h;M++)for(let b=0;b<h;b++){const L=(b<h/2?b:b-h)*P,N=(M<h/2?M:M-h)*P,D=Math.hypot(L,N),Y=Math.sqrt(-Math.log(1-a()*.9999)),$=2*Math.PI*a();if(!D||D<m||D>=T||b===h/2||M===h/2)continue;const W=H(D,e.depth),j=(H(D*1.01,e.depth)-W)/(D*.01),Q=Math.atan2(Math.sin(Math.atan2(L,N)-e.to),Math.cos(Math.atan2(L,N)-e.to)),J=u(W,Q)*j/D*P*P,I=Math.sqrt(2*J)*Y,B=(M*h+b)*2;R[B]=I*Math.cos($),R[B+1]=I*Math.sin($),E+=I*I/2,x+=(I*D)**2/2}return{length:g,own:R,energy:E,slope:x}},l=_(12*c,6,150),n=l/5.3,v=p(l,0,o),d=p(n,o,1/0),S=_(e.wind/1.5,0,1),y=e.h*S/4/Math.sqrt(v.energy+d.energy),w=(.003+.00512*e.wind)*1*S*S,F=Math.max(w-v.slope*y*y,w*.5),f=y*_(Math.sqrt(F/Math.max(d.slope*y*y,1e-9)),.3,4),q=(g,m)=>{const T=new Float32Array(h*h*4);for(let P=0;P<h;P++)for(let R=0;R<h;R++){const E=(P*h+R)*2,x=((h-P)%h*h+(h-R)%h)*2;T.set([g.own[E]*m,g.own[E+1]*m,g.own[x]*m,g.own[x+1]*m],E*2)}return{length:g.length,waves:T}};return{A:q(v,y),B:q(d,f),h:4*Math.sqrt(v.energy*y*y+d.energy*f*f),mss:v.slope*y*y+d.slope*f*f,depth:e.depth}}const de=`precision highp float; precision highp sampler2D; uniform sampler2D uStart; uniform float uL, uT, uDeep;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
vec2 by(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 im(vec2 a){ return vec2(-a.y, a.x); }
void main(){
ivec2 c = ivec2(gl_FragCoord.xy); vec2 n = vec2(c); n -= step(${(h/2).toFixed(1)}, n) * ${h.toFixed(1)};
vec2 k = n * 6.2831853 / uL; float l = max(length(k), 1e-4), w = sqrt(9.81 * l * tanh(min(l * uDeep, 10.0)) + 7.4e-5 * l * l * l);
vec4 s = texelFetch(uStart, c, 0); float q = mod(w * uT, 6.2831853); vec2 e = vec2(cos(q), -sin(q));
vec2 H = 0.5 * (by(s.xy, e) + vec2(1.0, -1.0) * by(s.zw, e));
vec2 dx = im(H) * k.x / l, dy = im(H) * k.y / l, sx = im(H) * k.x, sy = im(H) * k.y;
o0 = vec4(H + im(dx), dy + im(sx));
o1 = vec4(sy - im(H) * k.x * k.x / l, -H * k.y * k.y / l - im(H) * k.x * k.y / l);
}
`,ge=`precision highp float; precision highp sampler2D; uniform sampler2D uP0, uP1; uniform float uSpan; uniform bool uAcross;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main(){
ivec2 c = ivec2(gl_FragCoord.xy); int n = uAcross ? c.x : c.y, span = int(uSpan), half_ = span / 2, e = (n / span) * half_ + n % half_, d = e + ${h/2};
ivec2 a = uAcross ? ivec2(e, c.y) : ivec2(c.x, e), b = uAcross ? ivec2(d, c.y) : ivec2(c.x, d);
float q = 6.2831853 * float(n % span) / uSpan; vec2 w = vec2(cos(q), sin(q));
vec4 r = texelFetch(uP0, b, 0), s = texelFetch(uP1, b, 0);
o0 = texelFetch(uP0, a, 0) + vec4(w.x * r.x - w.y * r.y, w.x * r.y + w.y * r.x, w.x * r.z - w.y * r.w, w.x * r.w + w.y * r.z);
o1 = texelFetch(uP1, a, 0) + vec4(w.x * s.x - w.y * s.y, w.x * s.y + w.y * s.x, w.x * s.z - w.y * s.w, w.x * s.w + w.y * s.z);
}
`,ye=`precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D uP0, uP1; uniform float uL; out vec4 o;
void main(){
vec2 q = vUv; for (int i = 0; i < 7; i++) q = mix(q, vUv - texture(uP0, q).yz * 1.25 / uL, 0.7);
vec4 a = texture(uP0, q), b = texture(uP1, q);
float xx = 1.0 + 1.25 * b.y, yy = 1.0 + 1.25 * b.z, xy = 1.25 * b.w, fold = xx * yy - xy * xy, d = max(fold, 0.30);
o = vec4(a.x, (yy * a.w - xy * b.x) / d, (xx * b.x - xy * a.w) / d, 1.0 - fold);
}
`;function Ue(e){const t=()=>{const n=new s.WebGLRenderTarget(512,512,{type:s.HalfFloatType,depthBuffer:!1,wrapS:s.RepeatWrapping,wrapT:s.RepeatWrapping,minFilter:s.LinearMipmapLinearFilter,generateMipmaps:!0});return n.texture.anisotropy=Math.min(16,e.capabilities.getMaxAnisotropy()),n},c=()=>{const n=new s.DataTexture(new Float32Array(h*h*4),h,h,s.RGBAFormat,s.FloatType);return n.needsUpdate=!0,n},o=[0,1].map(()=>({target:t(),start:c()})),i=[0,1].map(()=>new s.WebGLRenderTarget(h,h,{count:2,type:s.HalfFloatType,depthBuffer:!1,wrapS:s.RepeatWrapping,wrapT:s.RepeatWrapping})),a={uStart:{value:null},uP0:{value:null},uP1:{value:null},uL:{value:1},uT:{value:0},uDeep:{value:1},uSpan:{value:2},uAcross:{value:!0}},[r,u,p]=[de,ge,ye].map(n=>new s.ShaderMaterial({glslVersion:s.GLSL3,vertexShader:K,fragmentShader:n,uniforms:a,depthTest:!1,depthWrite:!1}));let l=null;return{A:o[0].target.texture,B:o[1].target.texture,set(n){l=n,[n.A,n.B].forEach((v,d)=>{o[d].start.image.data.set(v.waves),o[d].start.needsUpdate=!0})},draw(n,v){l&&(a.uT.value=n,a.uDeep.value=l.depth,[l.A,l.B].forEach((d,S)=>{let y=0;const w=()=>{[a.uP0.value,a.uP1.value]=i[y].textures};a.uL.value=d.length,a.uStart.value=o[S].start,[a.uP0.value,a.uP1.value]=[null,null],v(r,i[y]);for(const F of[!0,!1])for(let f=2;f<=h;f*=2)w(),a.uAcross.value=F,a.uSpan.value=f,y^=1,v(u,i[y]);w(),v(p,o[S].target)}))},dispose(){for(const n of o)n.target.dispose(),n.start.dispose();for(const n of[...i,r,u,p])n.dispose()}}}export{Fe as G,ke as L,K as Q,Le as S,Re as a,_ as b,qe as c,Te as d,Se as e,we as f,te as g,be as h,De as i,Pe as l,O as m,_e as n,Ue as o,Me as p,U as r,Ae as s,Ee as w};
