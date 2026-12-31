import*as r from"three";function xe({canvas:e,onFailed:t}){const c=new r.WebGLRenderer({canvas:e,antialias:!1,powerPreference:"low-power"}),a=c.getContext();c.autoClear=!1,c.outputColorSpace=r.LinearSRGBColorSpace;let s=!1;const o=(f,w="")=>{if(s)return;s=!0;const h=a.getExtension("WEBGL_debug_renderer_info"),n=h&&a.getParameter(h.UNMASKED_RENDERER_WEBGL);console.warn(`Webcam not drawn: ${f}. ${n??""} ${w}`),t(f)};c.debug.onShaderError=(f,w,h,n)=>o("shader",[a.getProgramInfoLog(w),a.getShaderInfoLog(h),a.getShaderInfoLog(n)].join(" "));const i=()=>o("lost");return e.addEventListener("webglcontextlost",i),{renderer:c,fail:o,stop(){e.removeEventListener("webglcontextlost",i),c.dispose()}}}const N=e=>e*Math.PI/180,E=(e,t,c)=>Math.min(c,Math.max(t,e)),me=(e,t,c)=>e+(t-e)*c,de=e=>{const t=Math.sin(e*127.1+3.7)*43758.5453;return t-Math.floor(t)};function ge(e,t){const a=Math.max(e,.5),s=Math.min(9.81*t/(a*a),22e3);return{h:.0016*Math.sqrt(s)*a*a/9.81,t:.286*Math.cbrt(s)*a/9.81,x:s}}const O="out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",ye=`float hash1(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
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
`,we=`uniform float uLow;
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
`,Me=`vec3 withSun(vec3 c, vec3 way, vec3 sun, float clear){
float r = length(normalize(way) - sun), sky = smoothstep(0.05, 0.15, dot(c, vec3(0.3, 0.59, 0.11)));
if (r > 0.9 || sun.y < -0.012 || clear < 0.01) return c;
vec3 warm = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.62, 0.30), uLow);
float near = 5.0 * exp(-r * r / 0.00009) + 0.75 * exp(-r / 0.017), wide = 0.34 * exp(-r / 0.055) + 0.16 * exp(-r / 0.20);
return c + clear * (mix(warm, vec3(1.0), 0.6 * smoothstep(0.022, 0.006, r)) * near * sky + warm * wide * mix(0.30, 1.0, sky));
}
`,be=e=>{const t=E((7.5-e)/6,0,1),c=E(e/9,0,1),a=E((e+7)/7,0,1);return{low:t*t*(3-2*t),bright:(.72+.28*c)*(.01+.99*a**2)}};function Se(e){const t=new r.Scene,c=new r.Camera,a=new r.Mesh(new r.PlaneGeometry(2,2));return a.frustumCulled=!1,t.add(a),(s,o)=>{a.material=s,e.setRenderTarget(o),e.render(t,c)}}function J(e){const t=e.getContext("webgl2"),c=t?.getExtension("WEBGL_debug_renderer_info");return!!c&&/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(t.getParameter(c.UNMASKED_RENDERER_WEBGL)))}const z=62,$=[{lines:720,every:z},{lines:540,every:z},{lines:400,every:z},{lines:400,every:100},{lines:400,every:160}];function Fe({canvas:e,onStopped:t,ready:c,size:a,step:s}){let o=0,i=0,f=0,w=0,h=0,n=0,u=!0,m=!1,x=!0;J(e)&&(m=!0,t(),o=$.length-1);const F=new IntersectionObserver(l=>{u=l[l.length-1].isIntersecting});F.observe(e);const M=()=>{m=!0,i=f=w=0,t()},g=l=>{if(n=requestAnimationFrame(g),!c()||!u||document.hidden){h=l;return}const{lines:d,every:P}=$[o];if(m){h=l,(a(d)||x)&&(x=!1,s(.04));return}const k=l-h;k<P-4||(w=k>400&&h?w+1:0,(w===3||w&&k>1500)&&M(),k<500&&(i++,k>Math.max(95,P*1.6)&&f++,i===30&&(f>14&&(o<$.length-1?o++:M()),i=f=0)),h=l,x=!1,a(d),s(E(k/1e3,.001,.25)))};return n=requestAnimationFrame(g),{draw(){x=!0},rest(l){m=l},stop(){cancelAnimationFrame(n),F.disconnect()}}}function ke({off:e=.62,...t},c){const a=Math.min(t.y1-t.y0,(t.x1-t.x0)/c),s=t.y0+(t.y1-t.y0-a)*e,o=a*c/2,i=E(t.x,t.x0+o,t.x1-o);return{x0:i-o,x1:i+o,y0:s,y1:s+a}}function Le(){const t=new Float32Array(65536);let c=7;const a=()=>(c=c*16807%2147483647)/2147483647;let s=1,o=0;for(let f=8;f<=128;f*=2){const w=Array.from({length:f*f},a),h=u=>u*u*(3-2*u),n=(u,m)=>w[m%f*f+u%f];for(let u=0;u<256;u++)for(let m=0;m<256;m++){const x=m/256*f,F=u/256*f,M=x|0,g=F|0,l=h(x-M),d=h(F-g);t[u*256+m]+=s*((n(M,g)*(1-l)+n(M+1,g)*l)*(1-d)+(n(M,g+1)*(1-l)+n(M+1,g+1)*l)*d)}o+=s,s*=.5}const i=new r.DataTexture(Uint8Array.from(t,f=>E(((f/o-.5)*1.75+.5)*255,0,255)),256,256,r.RedFormat);return i.wrapS=i.wrapT=r.RepeatWrapping,i.minFilter=r.LinearMipmapLinearFilter,i.magFilter=r.LinearFilter,i.generateMipmaps=!0,i.unpackAlignment=1,i.needsUpdate=!0,i}function Pe(e,t,c){const a=e/864e5+24405875e-1-2451545,s=N(357.529+.98560028*a),o=280.459+.98564736*a,i=N(o+1.915*Math.sin(s)+.02*Math.sin(2*s)),f=N(23.439),w=Math.atan2(Math.cos(f)*Math.sin(i),Math.cos(i)),h=Math.asin(Math.sin(f)*Math.sin(i)),n=N((18.697374558+24.06570982441908*a)*15+c)-w,u=N(t),m=Math.asin(Math.sin(u)*Math.sin(h)+Math.cos(u)*Math.cos(h)*Math.cos(n)),x=Math.atan2(-Math.sin(n),Math.tan(h)*Math.cos(u)-Math.sin(u)*Math.cos(n));return{el:m*180/Math.PI,az:(x*180/Math.PI+360)%360}}const b=16,X=8,Z=4,A=8,ee=`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform vec2 uPx;
`,te=`uniform sampler2D uRaw;
float ok(float v){ return v >= 0.0 && v <= 100.0 ? v : v > 100.0 ? 100.0 : 0.0; }
void main(){ vec3 c = texelFetch(uRaw, ivec2(gl_FragCoord.xy), 0).rgb; o = vec4(ok(c.r), ok(c.g), ok(c.b), 1.0); }
`,ae=`uniform sampler2D uPic, uSent;
void main(){
vec3 c = textureLod(uPic, vUv, 0.0).rgb; float s = texture(uSent, vUv).r, light = max(c.r, max(c.g, c.b));
o = vec4(light > 2e-6 ? 1.0 : 0.0, s > -10.0 && s < 10.0 && !(light > 0.05 && s < 0.02) ? 1.0 : 0.0, 0.0, 1.0);
}
`,oe=`uniform sampler2D uPic, uNoise; uniform float uT, uNight, uRainy, uSalt; uniform vec2 uGlare;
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
float basis(int k, int f){ return cos((float(k) + 0.5) * float(f) * PI / ${b}.0) * (f == 0 ? ${Math.sqrt(1/b).toFixed(6)} : ${Math.sqrt(2/b).toFixed(6)}); }
`,ne=`uniform sampler2D uShot, uSent; uniform float uKeep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uShot, 0) - 1; int f = p.x & ${b-1}, x = p.x - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${b}; k++) { ivec2 q = min(ivec2(x + k, p.y), s); a += (texelFetch(uShot, q, 0).rgb - (uKeep > 0.5 ? texelFetch(uSent, q, 0).rgb : vec3(0.0))) * basis(k, f); }
o = vec4(a, 1.0);
}
`,re=`uniform sampler2D uRows; uniform float uKeep, uStep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${b-1}, y = p.y - f, h = textureSize(uRows, 0).y - 1; vec3 a = vec3(0.0);
for (int k = 0; k < ${b}; k++) a += texelFetch(uRows, ivec2(p.x, min(y + k, h)), 0).rgb * basis(k, f);
float high = float((p.x & ${b-1}) + f) / ${b*2-2}.0;
vec3 q = uStep * vec3(1.0 + 1.6 * high, vec2(0.9 + 7.0 * high));
a = sign(a) * floor(abs(a) / q + mix(0.36, 0.24, uKeep)) * q;
o = vec4(a, 1.0);
}
`,ce=`uniform sampler2D uRows;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.y & ${b-1}, y = p.y - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${b}; k++) a += texelFetch(uRows, ivec2(p.x, y + k), 0).rgb * basis(f, k);
o = vec4(a, 1.0);
}
`,ie=`uniform sampler2D uRows, uSent; uniform float uKeep;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy); int f = p.x & ${b-1}, x = p.x - f; vec3 a = vec3(0.0);
for (int k = 0; k < ${b}; k++) a += texelFetch(uRows, ivec2(x + k, p.y), 0).rgb * basis(f, k);
o = vec4(a + (uKeep > 0.5 ? texelFetch(uSent, p, 0).rgb : vec3(0.0)), 1.0);
}
`,se=`uniform sampler2D uSent;
void main(){
ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uSent, 0) - 1, m = p & ${b-1}; vec3 a = texelFetch(uSent, p, 0).rgb;
ivec2 to = ivec2(m.x == 0 ? -1 : m.x == ${b-1} ? 1 : 0, m.y == 0 ? -1 : m.y == ${b-1} ? 1 : 0);
for (int i = 0; i < 2; i++) { vec3 b = texelFetch(uSent, clamp(p + (i == 0 ? ivec2(to.x, 0) : ivec2(0, to.y)), ivec2(0), s), 0).rgb; a = mix(a, b, 0.33 * smoothstep(0.05, 0.02, abs(a.x - b.x))); }
o = vec4(a.x + 1.402 * a.z, a.x - 0.344 * a.y - 0.714 * a.z, a.x + 1.772 * a.y, 1.0);
}
`;function ue(e){const t=e.getContext(),c=t.getInternalformatParameter(t.RENDERBUFFER,t.RGBA16F,t.SAMPLES);return Math.min(4,c?.[0]??0)}function Re({renderer:e,fail:t},c){const a=v=>({value:v}),s=a(null),o={uRaw:{...s},uPic:{...s},uShot:{...s},uSent:{...s},uRows:{...s},uNoise:a(c),uPx:a(new r.Vector2(1,1)),uGlare:a(new r.Vector2(.5,1.2)),uT:a(0),uNight:a(0),uRainy:a(0),uSalt:a(.5),uKeep:a(0),uStep:a(.085)},i=v=>new r.ShaderMaterial({glslVersion:r.GLSL3,vertexShader:O,fragmentShader:ee+v,uniforms:o,depthTest:!1,depthWrite:!1}),f=i(te),w=i(ae),h=i(oe),n=i(C+ne),u=i(C+re),m=i(C+ce),x=i(C+ie),F=i(se);let M=null,g=null,l=[],d=-1,P=-1/0,k=ue(e);const R=()=>{for(const v of[M,g,...l])v?.dispose();M=g=null,l=[]},q=new r.WebGLRenderTarget(A,A,{depthBuffer:!1}),T=new Uint8Array(A*A*4);function D(v){v(w,q),e.readRenderTargetPixels(q,0,0,A,A,T);let y=0,L=0;for(let S=0;S<T.length;S+=4)T[S]>127&&y++,T[S+1]>127&&L++;return y>A*A/4&&L>A*A/2}return{U:o,get pic(){return M},size(v,y){if(M?.width===v&&M.height===y)return!1;R(),M=new r.WebGLRenderTarget(v,y,{type:r.HalfFloatType,samples:k}),g=new r.WebGLRenderTarget(v,y,{type:r.HalfFloatType,depthBuffer:!1,generateMipmaps:!0,minFilter:r.LinearMipmapLinearFilter});const L=S=>Math.ceil(S/b)*b;return l=[0,1,2,3,4].map(S=>new r.WebGLRenderTarget(S?L(v):v,S?L(y):y,{type:r.HalfFloatType,depthBuffer:!1,minFilter:r.NearestFilter,magFilter:r.NearestFilter})),e.setSize(v,y,!1),o.uRaw.value=M.texture,o.uPic.value=g.texture,o.uPx.value.set(1/v,1/y),d=-1,P=-1/0,!0},cut(){d=-1},draw(v){const[y,L,S]=l,_=Math.floor(o.uT.value/X);return o.uKeep.value=_===d?1:0,d=_,v(f,g),v(h,y),o.uShot.value=y.texture,o.uSent.value=l[3].texture,v(n,L),o.uRows.value=L.texture,v(u,S),o.uRows.value=S.texture,v(m,L),o.uRows.value=L.texture,v(x,l[4]),l=[y,L,S,l[4],l[3]],o.uSent.value=l[3].texture,v(F,null),o.uT.value-P<Z?!0:(P=o.uT.value,e.getContext().isContextLost()?!1:D(v)?!0:(k?(k=0,R()):t("blank"),!1))},dispose(){R(),q.dispose()}}}const p=256,K=9.81,H=(e,t)=>Math.sqrt(K*e*Math.tanh(e*t)+74e-6*e**3),le=e=>1/Math.cosh(E(e,-20,20))**2;function ve(e){return e<.95?2.61*Math.max(e,.56)**1.3:e<1.6?2.28*e**-1.3:10**(-.4+.8393*Math.exp(-.567*Math.log(e*e)))}function qe(e){const t=2*Math.PI/Math.max(e.t,.45),c=2*Math.PI*K/(t*t),a=2*Math.PI*7/c;let s=9173;const o=()=>(s=s*16807%2147483647)/2147483647,i=d=>d**-4*t**-1*Math.exp(-1.25*(t/d)**4)*3.3**Math.exp(-((d-t)**2)/(2*((d<t?.07:.09)*t)**2)),f=(d,P,k)=>{const R=2*Math.PI/d,q=new Float32Array(p*p*2);let T=0,D=0;for(let v=0;v<p;v++)for(let y=0;y<p;y++){const L=(y<p/2?y:y-p)*R,S=(v<p/2?v:v-p)*R,_=Math.hypot(L,S),V=Math.sqrt(-Math.log(1-o()*.9999)),I=2*Math.PI*o();if(!_||_<P||_>=k||y===p/2||v===p/2)continue;const G=H(_,e.depth),Y=(H(_*1.01,e.depth)-G)/(_*.01),B=ve(G/t),j=Math.atan2(Math.sin(Math.atan2(L,S)-e.to),Math.cos(Math.atan2(L,S)-e.to)),Q=i(G)*Y/_*(B/2)*le(B*j)*R*R,U=Math.sqrt(2*Q)*V,W=(v*p+y)*2;q[W]=U*Math.cos(I),q[W+1]=U*Math.sin(I),T+=U*U/2,D+=(U*_)**2/2}return{length:d,own:q,energy:T,slope:D}},w=E(12*c,6,150),h=w/5.3,n=f(w,0,a),u=f(h,a,1/0),m=E(e.wind/1.5,0,1),x=e.h*m/4/Math.sqrt(n.energy+u.energy),F=(.003+.00512*e.wind)*1*m*m,M=Math.max(F-n.slope*x*x,F*.5),g=x*E(Math.sqrt(M/Math.max(u.slope*x*x,1e-9)),.3,4),l=(d,P)=>{const k=new Float32Array(p*p*4);for(let R=0;R<p;R++)for(let q=0;q<p;q++){const T=(R*p+q)*2,D=((p-R)%p*p+(p-q)%p)*2;k.set([d.own[T]*P,d.own[T+1]*P,d.own[D]*P,d.own[D+1]*P],T*2)}return{length:d.length,waves:k}};return{A:l(n,x),B:l(u,g),h:4*Math.sqrt(n.energy*x*x+u.energy*g*g),mss:n.slope*x*x+u.slope*g*g,depth:e.depth}}const fe=`precision highp float; precision highp sampler2D; uniform sampler2D uStart; uniform float uL, uT, uDeep;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
vec2 by(vec2 a, vec2 b){ return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 im(vec2 a){ return vec2(-a.y, a.x); }
void main(){
ivec2 c = ivec2(gl_FragCoord.xy); vec2 n = vec2(c); n -= step(${(p/2).toFixed(1)}, n) * ${p.toFixed(1)};
vec2 k = n * 6.2831853 / uL; float l = max(length(k), 1e-4), w = sqrt(9.81 * l * tanh(min(l * uDeep, 10.0)) + 7.4e-5 * l * l * l);
vec4 s = texelFetch(uStart, c, 0); float q = mod(w * uT, 6.2831853); vec2 e = vec2(cos(q), -sin(q));
vec2 H = 0.5 * (by(s.xy, e) + vec2(1.0, -1.0) * by(s.zw, e));
vec2 dx = im(H) * k.x / l, dy = im(H) * k.y / l, sx = im(H) * k.x, sy = im(H) * k.y;
o0 = vec4(H + im(dx), dy + im(sx));
o1 = vec4(sy - im(H) * k.x * k.x / l, -H * k.y * k.y / l - im(H) * k.x * k.y / l);
}
`,pe=`precision highp float; precision highp sampler2D; uniform sampler2D uP0, uP1; uniform float uSpan; uniform bool uAcross;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
void main(){
ivec2 c = ivec2(gl_FragCoord.xy); int n = uAcross ? c.x : c.y, span = int(uSpan), half_ = span / 2, e = (n / span) * half_ + n % half_, d = e + ${p/2};
ivec2 a = uAcross ? ivec2(e, c.y) : ivec2(c.x, e), b = uAcross ? ivec2(d, c.y) : ivec2(c.x, d);
float q = 6.2831853 * float(n % span) / uSpan; vec2 w = vec2(cos(q), sin(q));
vec4 r = texelFetch(uP0, b, 0), s = texelFetch(uP1, b, 0);
o0 = texelFetch(uP0, a, 0) + vec4(w.x * r.x - w.y * r.y, w.x * r.y + w.y * r.x, w.x * r.z - w.y * r.w, w.x * r.w + w.y * r.z);
o1 = texelFetch(uP1, a, 0) + vec4(w.x * s.x - w.y * s.y, w.x * s.y + w.y * s.x, w.x * s.z - w.y * s.w, w.x * s.w + w.y * s.z);
}
`,he=`precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D uP0, uP1; uniform float uL; out vec4 o;
void main(){
vec2 q = vUv; for (int i = 0; i < 7; i++) q = mix(q, vUv - texture(uP0, q).yz * 1.25 / uL, 0.7);
vec4 a = texture(uP0, q), b = texture(uP1, q);
float xx = 1.0 + 1.25 * b.y, yy = 1.0 + 1.25 * b.z, xy = 1.25 * b.w, fold = xx * yy - xy * xy, d = max(fold, 0.30);
o = vec4(a.x, (yy * a.w - xy * b.x) / d, (xx * b.x - xy * a.w) / d, 1.0 - fold);
}
`;function Te(e){const t=()=>{const n=new r.WebGLRenderTarget(512,512,{type:r.HalfFloatType,depthBuffer:!1,wrapS:r.RepeatWrapping,wrapT:r.RepeatWrapping,minFilter:r.LinearMipmapLinearFilter,generateMipmaps:!0});return n.texture.anisotropy=Math.min(16,e.capabilities.getMaxAnisotropy()),n},c=()=>{const n=new r.DataTexture(new Float32Array(p*p*4),p,p,r.RGBAFormat,r.FloatType);return n.needsUpdate=!0,n},a=[0,1].map(()=>({target:t(),start:c()})),s=[0,1].map(()=>new r.WebGLRenderTarget(p,p,{count:2,type:r.HalfFloatType,depthBuffer:!1,wrapS:r.RepeatWrapping,wrapT:r.RepeatWrapping})),o={uStart:{value:null},uP0:{value:null},uP1:{value:null},uL:{value:1},uT:{value:0},uDeep:{value:1},uSpan:{value:2},uAcross:{value:!0}},[i,f,w]=[fe,pe,he].map(n=>new r.ShaderMaterial({glslVersion:r.GLSL3,vertexShader:O,fragmentShader:n,uniforms:o,depthTest:!1,depthWrite:!1}));let h=null;return{A:a[0].target.texture,B:a[1].target.texture,set(n){h=n,[n.A,n.B].forEach((u,m)=>{a[m].start.image.data.set(u.waves),a[m].start.needsUpdate=!0})},draw(n,u){h&&(o.uT.value=n,o.uDeep.value=h.depth,[h.A,h.B].forEach((m,x)=>{let F=0;const M=()=>{[o.uP0.value,o.uP1.value]=s[F].textures};o.uL.value=m.length,o.uStart.value=a[x].start,[o.uP0.value,o.uP1.value]=[null,null],u(i,s[F]);for(const g of[!0,!1])for(let l=2;l<=p;l*=2)M(),o.uAcross.value=g,o.uSpan.value=l,F^=1,u(f,s[F]);M(),u(w,a[x].target)}))},dispose(){for(const n of a)n.target.dispose(),n.start.dispose();for(const n of[...s,i,f,w])n.dispose()}}}export{ye as G,we as L,O as Q,Me as S,Se as a,E as b,Fe as c,ke as d,ge as e,qe as f,de as h,be as l,me as m,Le as n,Te as o,xe as p,N as r,Pe as s,Re as w};
