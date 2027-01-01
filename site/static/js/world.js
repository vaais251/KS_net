// Karakoram Sky 3D engine: real terrain, live sun, sky, trails. Units are kilometres; x east, z south, y up; vertical scale is true.
import * as T from '../vendor/three.min.js';
const BASE = new URL('../terrain/', import.meta.url).href;
const { sin, cos, asin, acos, atan2, max, min, exp, hypot, floor, abs, PI, round } = Math;
export const D2R = PI / 180, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) };
export { T };

/* ---------- loading ---------- */
// the large files are stored packed, and opened here
const unpack = async r => { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength)); return h[0] == 31 && h[1] == 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b };
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, tries = 3) {   // on a weak connection: wait a moment and try again
  for (let n = 1; ; n++) { try { const r = await fetch(url); if (r.ok) return r; if (r.status < 500 || n >= tries) throw Object.assign(new Error(`Could not load ${url}`), { final: true }) } catch (e) { if (e.final || n >= tries) throw e } await wait(500 * n * n) }
}
export async function heights(url, n, lo, q) {
  const r = await get(url);
  const b = new Uint8Array(await unpack(r)), N = n * n, h = new Int32Array(N), out = new Float32Array(N);
  for (let i = 0, y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const z = b[i] | b[N + i] << 8, d = z & 1 ? -(z + 1 >> 1) : z >> 1;
    h[i] = d + (y ? (x ? h[i - 1] + h[i - n] - h[i - n - 1] : h[i - n]) : x ? h[i - 1] : 0); out[i] = (h[i] * q + lo) / 1000;
  }
  return out;
}
const image = async (url, tries = 3) => { for (let n = 1; ; n++) { const im = new Image(); im.src = url; try { await im.decode(); return im } catch (e) { if (n >= tries) throw e; await wait(500 * n * n) } } };
export async function colourMap(url, aniso = 8) {
  const t = new T.Texture(await image(url)); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
}
export const dataTexture = (a, n, m = n) => data(a, n, m);
const data = (a, n, m = n) => { const t = new T.DataTexture(a, n, m, T.RGBAFormat); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t };
export function normalMap(h, n, size, extra) {
  const a = new Uint8Array(n * n * 4), s = n / size / 2, k1 = n / size * 190, k4 = n / size * 42, W = n * 4; let c = 0;      // the fourth number: 0 on a sharp ridge, 255 deep in a gully
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const dx = (h[y * n + min(n - 1, x + 1)] - h[y * n + max(0, x - 1)]) * s, dz = (h[min(n - 1, y + 1) * n + x] - h[max(0, y - 1) * n + x]) * s, k = 127 / Math.sqrt(1 + dx * dx + dz * dz);
    a[i * 4] = 128 - dx * k; a[i * 4 + 1] = 128 - dz * k; a[i * 4 + 2] = extra ? extra[i] : 255;
    const q = h[i], e = x > 3 && x < n - 4 && y > 3 && y < n - 4; c = e ? ((h[i - 1] + h[i + 1] + h[i - n] + h[i + n]) / 4 - q) * k1 + ((h[i - 4] + h[i + 4] + h[i - W] + h[i + W]) / 4 - q) * k4 : 0; a[i * 4 + 3] = clamp(127 + c, 0, 255);
  }
  return data(a, n);
}
export async function horizonMaps(url) {   // atlas of 4 x 2 greyscale tiles: horizon angle toward 6 azimuths, then sky visibility
  const im = await image(url), n = im.width / 4, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const p = g.getImageData(0, 0, im.width, im.height).data, W = im.width, A = new Uint8Array(n * n * 4), B = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; for (let k = 0; k < 4; k++) { A[o + k] = p[(y * W + x + k * n) * 4]; B[o + k] = k == 3 ? 255 : p[((y + n) * W + x + k * n) * 4] } }
  return [data(A, n), data(B, n)];
}
const openSky = () => [data(new Uint8Array(4), 1), data(new Uint8Array([0, 0, 255, 255]), 1)];      // no shadow file: every place sees the whole sky
let detail;
export function detailMap() {   // tiling multi-scale noise for ground texture close to the camera
  if (detail) return detail; const n = 256, f = new Float32Array(n * n); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let c = 4, amp = 1; c <= 128; c *= 2, amp *= .62) { const g = Float32Array.from({ length: c * c }, rnd); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * c, v = y / n * c, i = floor(u), j = floor(v), a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), G = (p, q) => g[(q % c) * c + p % c]; f[y * n + x] += amp * (mix(mix(G(i, j), G(i + 1, j), a), mix(G(i, j + 1), G(i + 1, j + 1), a), b) - .5) } }
  const a = new Uint8Array(n * n * 4), W = v => (v + n) % n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, h = f[y * n + x]; a[o] = clamp(.5 + h * .42) * 255; a[o + 1] = clamp(.5 + (f[y * n + W(x + 1)] - f[y * n + W(x - 1)]) * 1.6) * 255; a[o + 2] = clamp(.5 + (f[W(y + 1) * n + x] - f[W(y - 1) * n + x]) * 1.6) * 255; a[o + 3] = 255 }
  detail = data(a, n); detail.wrapS = detail.wrapT = T.RepeatWrapping; return detail;
}

/* ---------- light: the sun's real path for the latitude and season ---------- */
const ramp = (keys, x) => { let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++; const [a, A] = keys[i], [b, B] = keys[i + 1], t = clamp((x - a) / (b - a)); return A.map((v, k) => mix(v, B[k], t)) };
const ZEN = [[-18, [.0018, .0055, .017]], [-9, [.010, .030, .085]], [-3, [.045, .115, .29]], [2, [.10, .24, .52]], [10, [.055, .20, .56]], [30, [.026, .145, .50]], [90, [.020, .125, .47]]];
const HOR = [[-18, [.006, .016, .040]], [-9, [.075, .085, .17]], [-3, [.62, .31, .27]], [2, [.95, .56, .36]], [10, [.56, .66, .80]], [30, [.30, .54, .86]], [90, [.27, .52, .86]]];
const SUN = [[-3, [0, 0, 0]], [-.5, [.75, .19, .09]], [1.5, [2.1, .62, .27]], [6, [2.7, 1.28, .62]], [13, [2.25, 1.6, 1.06]], [35, [1.62, 1.49, 1.26]], [90, [1.56, 1.48, 1.33]]];
export const DECL = { spring: 9, summer: 21, autumn: -9, winter: -21 };
export function sunAt(hour, lat = 35.8, decl = 21) {
  const H = (hour - 12) * 15 * D2R, L = lat * D2R, d = decl * D2R, el = asin(sin(L) * sin(d) + cos(L) * cos(d) * cos(H)), az = atan2(-cos(d) * sin(H), sin(d) * cos(L) - cos(d) * cos(H) * sin(L));
  return { el: el / D2R, az: (az / D2R + 360) % 360 };
}
export function makeLight() {
  const u = { uKey: { value: new T.Vector3() }, uKeyCol: { value: new T.Vector3() }, uKeyEl: { value: 40 }, uHa: { value: new T.Vector4() }, uHb: { value: new T.Vector2() }, uZen: { value: new T.Vector3() }, uHor: { value: new T.Vector3() }, uSunDir: { value: new T.Vector3() }, uSunGlow: { value: new T.Vector3() }, uNight: { value: 0 }, uTime: { value: 0 }, uFog: { value: .0075 }, uSnow: { value: 99 }, uAut: { value: 0 }, uSpr: { value: 0 }, uDet: { value: null }, uExp: { value: 1 }, uMist: { value: 0 }, uMistY: { value: 4.7 }, uStar: { value: new T.Vector4(0, 0, 0, -1) }, uStarB: { value: new T.Vector3() } };
  const dir = (v, az, el) => v.set(sin(az * D2R) * cos(el * D2R), sin(el * D2R), -cos(az * D2R) * cos(el * D2R)), AZ = [60, 105, 150, 210, 255, 300];
  return {
    u, set(hour, decl = 21) {
      const s = sunAt(hour, 35.8, decl), moon = s.el < -5, k = moon ? { az: 165, el: 42 } : s; dir(u.uSunDir.value, s.az, s.el); dir(u.uKey.value, k.az, max(k.el, .3)); u.uKeyEl.value = k.el;
      const c = moon ? [.05, .075, .125].map(v => v * smooth(-5, -13, s.el)) : ramp(SUN, s.el); u.uKeyCol.value.set(...c); u.uSunGlow.value.set(...ramp(SUN, s.el)); u.uZen.value.set(...ramp(ZEN, s.el)); u.uHor.value.set(...ramp(HOR, s.el)); u.uNight.value = smooth(-5, -14, s.el);
      u.uExp.value = 1 + u.uNight.value * 1.5 + smooth(6, -4, s.el) * .25;
      const a = clamp(k.az, 60, 300); let i = 0; while (i < 4 && a > AZ[i + 1]) i++; const w = [0, 0, 0, 0, 0, 0], t = (a - AZ[i]) / (AZ[i + 1] - AZ[i]); w[i] = 1 - t; w[i + 1] = t; u.uHa.value.set(...w); u.uHb.value.set(w[4], w[5]); return s;
    }
  };
}

/* ---------- shaders ---------- */
export const LIGHT = `
uniform vec3 uKey,uKeyCol,uZen,uHor,uSunDir,uSunGlow; uniform float uNight,uTime,uFog,uExp;
vec3 sky(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-h*3.6)); float s=max(dot(d,uSunDir),0.); c+=uSunGlow*(pow(s,6.)*.10+pow(s,40.)*.22)*(1.-uNight); c+=uSunGlow*.12*exp(-abs(d.y)*9.)*pow(s*.5+.5,3.); return c; }
vec3 finish(vec3 c){ c*=uExp; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 haze(vec3 c,vec3 w,float k){ vec3 v=w-cameraPosition; float d=length(v); vec3 r=v/d; float y=mix(cameraPosition.y,w.y,.5); float a=1.-exp(-d*uFog*k*exp(-max(y-2.,0.)*.22)); vec3 f=sky(normalize(vec3(r.x,max(r.y,.02)*.5+.02,r.z)))*.92; return mix(c,f,clamp(a,0.,.94)); }`;
const TV = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const SURF = `
uniform sampler2D uTex,uNor,uDet; uniform float uSize,uSnow,uAut,uSpr;
#ifdef EDGE
uniform sampler2D uFar; uniform vec2 uEdge; uniform vec3 uNext; uniform float uHole;
float rim(vec2 uv){ return max(abs(uv.x-.5),abs(uv.y-.5))*uSize-uSize*.5; }      // km from the edge of the sharp land, below zero inside
float soft(vec2 uv){ return smoothstep(-1.3,-.05,rim(uv))*(uNext.z>0.?smoothstep(uNext.z+.2,uNext.z+1.5,max(abs(vW.x-uNext.x),abs(vW.z-uNext.y))):1.); }      // detail fades into the wide land, but not where the next sharp land begins
#endif
vec3 surface(vec2 uv,vec2 p,float y,float dist,inout vec3 N,out float water){
  vec3 a=texture2D(uTex,uv).rgb, lo=texture2D(uTex,uv,2.6).rgb; float l0=dot(a,vec3(.3,.59,.11)), l1=dot(lo,vec3(.3,.59,.11));
#ifdef EDGE      // the satellite took the sharp land and the wide land on different days: near the edge the sharp land takes the colours of the wide land, and keeps its own detail
  float e=max(smoothstep(-uEdge.x,-.05,rim(uv)),uHole>0.?smoothstep(uEdge.x,.05,max(abs(vW.x),abs(vW.z))-uHole):0.); if(e>0.){ float k=1.-soft(uv); a=mix(a,max(texture2D(uFar,vW.xz/uEdge.y+.5).rgb+(a-lo)*(1.-smoothstep(4.,18.,dist))*k,.004),e); l0=mix(l1,l0,k); }
#endif
  a*=1.18*clamp(1.+(l0-l1)/max(l1,.03)*mix(.85,.3,smoothstep(4.,26.,dist)),.62,1.45);      // a little sharper, in brightness only, so no colours appear
  float l=dot(a,vec3(.3,.59,.11));
    water=smoothstep(.012,.035,min(a.b,a.g)-a.r)*(1.-smoothstep(.10,.2,l)); water=max(water,smoothstep(.045,.026,l))*smoothstep(.9985,.9998,N.y); float veg=smoothstep(.008,.034,a.g-.5*(a.r+a.b))*(1.-smoothstep(.12,.3,l))*(1.-water);
  a=max(mix(vec3(l),a,mix(1.,1.32,smoothstep(.02,.10,l))),0.); a=mix(a,max(a,vec3(.012,.055,.085)),water);
  vec3 dt=vec3(0.), d2=vec3(0.); float n1=1.-smoothstep(3.,14.,dist), n2=1.-smoothstep(.25,2.2,dist), nm=1.-smoothstep(1.5,5.5,dist); if(n1>0.) dt=texture2D(uDet,p*1.7).xyz-.5; if(nm>0.) dt+=(texture2D(uDet,vec2(p.x-p.y*.35,p.y+p.x*.35)*4.9).xyz-.5)*.75*nm; if(n2>0.){ d2=texture2D(uDet,p*11.).xyz-.5; float n3=1.-smoothstep(.05,.45,dist); d2+=(texture2D(uDet,p*63.).xyz-.5)*1.1*n3; } float rough=mix(1.,.5,smoothstep(.45,.85,l));
  float st=smoothstep(.93,.72,N.y)*(1.-smoothstep(9.,24.,dist)); if(st>0.){ vec2 fl=normalize(N.xz+1e-4); float wx=smoothstep(.35,.65,abs(fl.x)); vec3 r1=mix(texture2D(uDet,vec2(p.x*1.5,y*.42)).xyz,texture2D(uDet,vec2(p.y*1.5,y*.42)+.37).xyz,wx)-.5; vec3 r2=mix(texture2D(uDet,vec2(p.x,y*1.2)*3.3).xyz,texture2D(uDet,vec2(p.y,y*1.2)*3.3).xyz,wx)-.5; float k=st*mix(1.,.55,smoothstep(.45,.8,l)); N=normalize(N+vec3(-fl.y,0.,fl.x)*(r1.y*1.0+r2.y*.45)*k+vec3(0.,r2.z*.5*k,0.)); a*=1.+(r1.x*.5+r2.x*.35)*k; }
  a*=1.+(dt.x*.55*n1+d2.x*.7*n2)*rough*(1.-water); N=normalize(N+vec3(dt.y*.5*n1+d2.y*.55*n2,0.,dt.z*.5*n1+d2.z*.55*n2)*rough*(1.-water));
  a=mix(a,vec3(.50,.27,.05)*(.55+dt.x+l*3.),veg*uAut*.85); a=mix(a,mix(vec3(.60,.36,.42),a*1.5,.45+dt.x),veg*uSpr*.62*(1.-smoothstep(2.6,3.1,y)));
  float sn=smoothstep(uSnow-.25,uSnow+.35,y+dt.x*.8)*smoothstep(.45,.75,N.y); water*=1.-sn; a=min(a,vec3(.9)); return mix(a,vec3(.86,.9,.95),sn*.94);
}`;
const TF = `precision highp float; varying vec3 vW; uniform sampler2D uSA,uSB; uniform vec4 uHa; uniform vec2 uHb; uniform float uKeyEl,uReveal,uMist,uMistY; uniform vec2 uOff; uniform vec3 uHole2; ${LIGHT} ${SURF}
#ifndef EDGE
uniform float uHole;
#endif
void main(){
  if(uHole>0.&&max(abs(vW.x),abs(vW.z))<uHole) discard; if(uHole2.z>0.&&max(abs(vW.x-uHole2.x),abs(vW.z-uHole2.y))<uHole2.z) discard;
  vec2 uv=(vW.xz-uOff)/uSize+.5; float dist=distance(vW,cameraPosition);
#ifdef EDGE
  vec4 nc=texture2D(uNor,uv,3.*soft(uv));
#else
  vec4 nc=texture2D(uNor,uv);
#endif
  vec3 nt=nc.xyz*2.-1.; float cv=(nc.a-.498)*1.5; vec3 N=vec3(nt.x,0.,nt.y)*1.004; N.y=sqrt(max(1.-dot(N.xz,N.xz),.02));
  float water; vec3 a=surface(uv,vW.xz,vW.y,dist,N,water); a*=1.-clamp(cv,-.28,.42)*(1.-water);      // light catches on ridges, gullies stay darker
  vec4 A=texture2D(uSA,uv), B=texture2D(uSB,uv); float hz=(dot(A,uHa)+dot(B.xy,uHb))*60.; float vis=smoothstep(hz-1.3,hz+1.1,uKeyEl);
  float cl=texture2D(uDet,vW.xz*.021+uTime*.0011).x; vis*=mix(1.,.62,smoothstep(.52,.70,cl)*(1.-uNight));
  float nl=max(dot(N,uKey),0.); vec3 am=uZen*.95+uHor*.20; am=mix(vec3(dot(am,vec3(.3,.5,.2))),am,.62); vec3 amb=am*(.62+.38*N.y)*mix(.35,1.,B.z*B.z)*(1.-.5*clamp(cv,0.,.7))+uKeyCol*.035*B.z;
  vec3 c=a*(uKeyCol*nl*vis+amb); float ice=smoothstep(.62,.9,min(a.r,a.b)); if(ice>0.&&nl>0.){ vec3 V0=normalize(vW-cameraPosition); c+=uKeyCol*ice*vis*pow(max(dot(reflect(V0,N),uKey),0.),14.)*.2; }      // a soft shine on snow
  if(water>.01){ vec3 V=normalize(vW-cameraPosition); vec3 wn=normalize(vec3((texture2D(uDet,vW.xz*9.+uTime*.012).yz-.5)*.10,1.).xzy); vec3 R=reflect(V,wn); R.y=abs(R.y); float f=.05+.95*pow(1.-max(dot(-V,wn),0.),4.); vec3 w=mix(a*1.35*(uKeyCol*.45+amb),sky(R),f)+uKeyCol*pow(max(dot(R,uKey),0.),260.)*3.*vis; c=mix(c,w,water); }
  c=haze(c,vW,1.); if(uMist>0.){ float mn=texture2D(uDet,vW.xz*.034+uTime*vec2(.0016,.0006)).x*.65+texture2D(uDet,vW.xz*.13-uTime*vec2(.0012,.002)).x*.35; float mk=uMist*smoothstep(.36,.72,mn)*exp(-max(vW.y-uMistY,0.)*5.5)*smoothstep(.5,5.,dist); c=mix(c,(uHor*.50+uZen*.42+uKeyCol*.16*max(uKey.y,.15)),clamp(mk,0.,.88)); }
  gl_FragColor=vec4(finish(c),1.);
}`;

/* ---------- terrain mesh: chunks with distance-based detail ---------- */
function indexSets(c, steps) {   // c cells per chunk side; skirt vertices are appended after the grid
  const V = c + 1, S0 = V * V; return steps.map(s => {
    const o = []; for (let y = 0; y < c; y += s) for (let x = 0; x < c; x += s) { const a = y * V + x, b = a + s, d = a + s * V, e = d + s; o.push(a, d, b, b, d, e) }
    const side = (g, k) => { for (let i = 0; i < c; i += s) { const a = g(i), b = g(i + s), A = S0 + k * V + i, B = A + s; o.push(a, b, A, b, B, A, a, A, b, b, A, B) } }; side(i => i, 0); side(i => c * V + i, 1); side(i => i * V, 2); side(i => i * V + c, 3);
    return new T.BufferAttribute(new Uint16Array(o), 1);
  });
}
function chunks(h, n, size, count, mat, skirt, ox = 0, oz = 0) {
  const c = n / count, V = c + 1, steps = [1, 2, 4, 8].filter(s => c % s == 0), idx = indexSets(c, steps), g = new T.Group(), at = (x, y) => h[min(n - 1, y) * n + min(n - 1, x)], P = i => (min(i, n - 1) + .5) / n * size - size / 2;
  for (let cy = 0; cy < count; cy++) for (let cx = 0; cx < count; cx++) {
    const p = new Float32Array((V * V + 4 * V) * 3); let o = 0; const put = (x, y, d = 0) => { p[o++] = P(x) + ox; p[o++] = at(x, y) - d; p[o++] = P(y) + oz }, X = cx * c, Y = cy * c;
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) put(X + x, Y + y);
    for (let i = 0; i < V; i++) put(X + i, Y, skirt); for (let i = 0; i < V; i++) put(X + i, Y + c, skirt); for (let i = 0; i < V; i++) put(X, Y + i, skirt); for (let i = 0; i < V; i++) put(X + c, Y + i, skirt);
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(p, 3)); G.setIndex(idx[idx.length - 1]); G.computeBoundingSphere(); const m = new T.Mesh(G, mat); m.matrixAutoUpdate = false; m.userData = { idx, lod: -1, c: G.boundingSphere.center, r: size / count * .72 }; g.add(m);
  }
  return g;
}

/* ---------- a whole place ---------- */
export class World {
  constructor(light) { this.light = light; this.scene = new T.Scene(); this.group = new T.Group(); this.scene.add(this.group); this.routes = {}; this.props = []; this.n = 0; this.detail = 1; light.u.uDet.value = detailMap() }
  async load(slug, { hi = false, aniso = 8, progress = () => { } } = {}) {
    const B = BASE + slug + '/'; let done = 0; const tick = p => p.then(v => (progress(++done / 8), v)), m = this.meta = await tick(get(B + 'meta.json').then(r => r.json()));
    const [h, ho, tex, far, [sa, sb], [fa, fb]] = await Promise.all([heights(B + 'in.bin', m.n, m.lo, m.q), heights(B + 'out.bin', m.no, m.loOut, m.q), colourMap(B + (hi ? 'hi' : 'lo') + '.webp', aniso), colourMap(B + 'far.webp', 4), horizonMaps(B + 'sun.webp').catch(openSky), horizonMaps(B + 'sunfar.webp').catch(openSky)].map(tick));
    this.h = h; this.ho = ho; const mat = this.mat = (tex, nor, a, b, size, hole, ox = 0, oz = 0) => new T.ShaderMaterial({ vertexShader: TV, fragmentShader: TF, defines: tex == far ? {} : { EDGE: 1 }, uniforms: { uFar: { value: far }, uEdge: { value: new T.Vector2(Math.min(3.5, size * .12), m.outer) }, uNext: { value: new T.Vector3(0, 0, hole) }, ...this.light.u, uTex: { value: tex }, uNor: { value: nor }, uSA: { value: a }, uSB: { value: b }, uSize: { value: size }, uHole: { value: hole }, uOff: { value: new T.Vector2(ox, oz) }, uHole2: { value: new T.Vector3() } } });
    this.inner = chunks(h, m.n, m.size, 8, mat(tex, normalMap(h, m.n, m.size), sa, sb, m.size, 0), .12); this.outer = chunks(ho, m.no, m.outer, 8, mat(far, normalMap(ho, m.no, m.outer), fa, fb, m.outer, m.size / 2 - m.size / m.n), .5);
    this.group.add(this.inner, this.outer); this.progress = progress; progress(1); return this;
  }
  async join(slug, ox, oz, { hi = false, aniso = 8, keep = true } = {}) {   // the sharp land of the next valley, for trips that go there. Made in small steps, so the picture does not stop.
    const had = (this.near ||= {})[slug]; if (had) return this.show(had);
    const B = BASE + slug + '/', m = await (await get(B + 'meta.json')).json(), [h, tex, [sa, sb]] = await Promise.all([heights(B + 'in.bin', m.n, m.lo, m.q), colourMap(B + (hi ? 'hi' : 'lo') + '.webp', aniso), horizonMaps(B + 'sun.webp').catch(openSky)]); await wait(30);
    const nor = normalMap(h, m.n, m.size); await wait(30); const g = chunks(h, m.n, m.size, 8, this.mat(tex, nor, sa, sb, m.size, this.meta.size / 2 - this.meta.size / this.meta.n, ox, oz), .12, ox, oz); await wait(30);
    if (!keep) for (const k in this.near) { const o = this.near[k]; this.group.remove(o.g); o.g.children.forEach(c => c.geometry.dispose()); const u = o.g.children[0].material.uniforms; for (const t of ['uTex', 'uNor', 'uSA', 'uSB']) u[t].value.dispose(); o.g.children[0].material.dispose(); delete this.near[k] }      // a phone holds one neighbour at a time
    this.group.add(g); return this.show(this.near[slug] = { slug, m, h, g, x: ox, z: oz });
  }
  show(e) { this.extra = e; this.inner2 = e.g; for (const k in this.near) this.near[k].g.visible = this.near[k] == e; this.outer.children[0].material.uniforms.uHole2.value.set(e.x, e.z, e.m.size / 2 - e.m.size / e.m.n); this.inner.children[0].material.uniforms.uNext.value.set(e.x, e.z, e.m.size / 2); return e.m }
  sharp(x, z) { const d = (S, a, b) => S / 2 - max(abs(x - a), abs(z - b)), e = this.extra; return smooth(-1.6, .6, max(d(this.meta.size, 0, 0), e ? d(e.m.size, e.x, e.z) : -99)) }      // 1 on detailed land, 0 on the wide land around it
  heightAt(x, z) {
    const m = this.meta, inn = max(abs(x), abs(z)) < m.size / 2 - .03, e = this.extra; if (!inn && e && max(abs(x - e.x), abs(z - e.z)) < e.m.size / 2 - .03) return this.at(e.h, e.m.n, e.m.size, x - e.x, z - e.z); return inn ? this.at(this.h, m.n, m.size, x, z) : this.at(this.ho, m.no, m.outer, x, z);
  }
  at(h, n, S, x, z) {
    const u = clamp((x / S + .5) * n - .5, 0, n - 1.001), v = clamp((z / S + .5) * n - .5, 0, n - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, o = j * n + i;
    return mix(mix(h[o], h[o + 1], a), mix(h[o + n], h[o + n + 1], a), b);
  }
  lod(cam) {
    for (const [g, k] of [[this.inner, 3.2], [this.outer, 26], ...(this.inner2 ? [[this.inner2, 3.2]] : [])]) for (const c of g.children) { const d = max(0, cam.distanceTo(c.userData.c) - c.userData.r) / (k * this.detail), l = min(c.userData.idx.length - 1, d < 1 ? 0 : d < 2.4 ? 1 : d < 6 ? 2 : 3); c.renderOrder = (g == this.outer ? 200 : 0) + min(150, cam.distanceTo(c.userData.c)); if (l != c.userData.lod) { c.geometry.setIndex(c.userData.idx[l]); c.userData.lod = l } }
  }
  sees(cam, x, y, z) { const n = 40; for (let i = 2; i < n; i++) { const t = i / n; if (this.heightAt(mix(cam.x, x, t), mix(cam.z, z, t)) > mix(cam.y, y, t) + .03) return false } return true }
  route(id) {
    if (this.routes[id]) return this.routes[id]; let f = this.meta.routes[id]; if (!f) return null; for (let k = 0; k < 2; k++) { const o = [f[0], f[1]]; for (let i = 0; i < f.length - 2; i += 2) o.push(f[i] * .75 + f[i + 2] * .25, f[i + 1] * .75 + f[i + 3] * .25, f[i] * .25 + f[i + 2] * .75, f[i + 1] * .25 + f[i + 3] * .75); o.push(f[f.length - 2], f[f.length - 1]); f = o } const p = []; let L = 0; for (let i = 0; i < f.length; i += 2) { const x = f[i], z = f[i + 1]; if (i) L += hypot(x - f[i - 2], z - f[i - 1]); p.push({ x, z, y: this.heightAt(x, z), d: L }) }
    const line = trailLine(p.map(q => [q.x, q.y + .014, q.z]), this.light); this.group.add(line); return this.routes[id] = { points: p, length: L, line, runs: [{ from: 0, to: L, a: 0, b: p.length - 1 }], legs: [{ day: 0, from: 0, to: L, line }], camps: [] };
  }
  trip(f) {   // the close flight of one trip, made by tools/build_trips.py
    const P = [], legs = [], runs = []; let L = 0;
    for (const d of f.days) {
      const q = d.line, n = P.length, last = P[n - 1], cut = !last || hypot(q[0] - last.x, q[1] - last.z) > .7, pts = []; if (cut && runs.length) Object.assign(runs[runs.length - 1], { to: L, b: n - 1 }); const from = L;
      for (let i = 0; i < q.length; i += 2) { const x = q[i], z = q[i + 1], a = P[P.length - 1]; if (i || !cut) L += hypot(x - a.x, z - a.z); P.push({ x, z, d: L }); pts.push([x, 0, z]) } if (cut) runs.push({ from, to: L, a: n }); legs.push({ day: d.day, eye: d.eye, from, to: L, pts })
    }
    Object.assign(runs[runs.length - 1], { to: L, b: P.length - 1 }); const R = { points: P, legs, runs, length: L, camps: f.camps, trip: true }; this.lay(R); return R;
  }
  lay(R) {   // puts the trip on the land, and again when sharper land has arrived
    for (const p of R.points) p.y = this.heightAt(p.x, p.z); for (const l of R.legs) { if (l.line) { this.group.remove(l.line); l.line.geometry.dispose(); l.line.material.dispose() } l.line = trailLine(l.pts.map(([x, , z]) => [x, this.heightAt(x, z) + .014, z]), this.light); l.line.material.uniforms.uNear.value = 1.15; this.group.add(l.line) }
  }
  async trees() {
    const b = new Uint16Array(await unpack(await fetch(`${BASE}${this.meta.slug}/trees.bin`))), S = this.meta.size, pine = this.meta.slug == 'nanga', geo = treeGeometry(pine), M = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), P = new T.Vector3(), Y = new T.Vector3(0, 1, 0); this.woods = [];
    for (const st of this.meta.stops) {
      const at = []; for (let i = 0; i < b.length; i += 2) { const x = b[i] / 1000 - S / 2, z = b[i + 1] / 1000 - S / 2; if (hypot(x - st.x, z - st.z) < 1.5) at.push([x, z]) } if (!at.length) continue;
      const mat = propMaterial(this.light), m = new T.InstancedMesh(geo, mat, at.length); at.forEach(([x, z], i) => { const r = abs(sin(i * 12.9898) * 43758.5453 % 1), k = (pine ? .017 : .011) * (.6 + r * .8); q.setFromAxisAngle(Y, r * 6.3); m.setMatrixAt(i, M.compose(P.set(x, this.heightAt(x, z) - .001, z), q, s.set(k, k * (pine ? 1 : .8 + r), k))) });
      m.computeBoundingSphere(); m.userData = st; this.props.push(m); this.woods.push(m); this.group.add(m);
    }
  }
  camp(st, kind) {   // small tents or cottages for human scale. Illustrative.
    const g = new T.Group(), mat = propMaterial(this.light), geo = kind == 'hut' ? hutGeometry() : tentGeometry(), a0 = atan2(st.lx - st.x, -(st.lz - st.z)), n = kind == 'hut' ? 9 : 11, m = new T.InstancedMesh(geo, mat, n), M = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) { const r = abs(sin(i * 78.233 + 1) * 43758.54 % 1), a = a0 + (i / n - .5) * 1.5 + r * .1, d = .075 + r * .11 + (i % 3) * .03, x = st.x + sin(a) * d, z = st.z - cos(a) * d, k = kind == 'hut' ? .0055 : .0032; q.setFromAxisAngle(Y, r * 6); m.setMatrixAt(i, M.compose(new T.Vector3(x, this.heightAt(x, z), z), q, new T.Vector3(k, k, k))) }
    m.frustumCulled = false; m.userData = st; this.props.push(m); g.add(m); this.group.add(g); return g;
  }
  sunlit(x, y, z) { const d = this.light.u.uKey.value; let v = 1; for (let s = .12; s < 26; s *= 1.17) v = min(v, 1 - (this.heightAt(x + d.x * s, z + d.z * s) - y - d.y * s) / (s * .035)); return clamp(v) }
  frame(cam) { this.lod(cam); if (this.props.length && this.n++ % 6 == 0) for (const p of this.props) p.material.uniforms.uVis.value = this.sunlit(p.userData.x, this.heightAt(p.userData.x, p.userData.z) + .02, p.userData.z); if (this.woods) for (const w of this.woods) w.visible = hypot(cam.x - w.userData.x, cam.z - w.userData.z) < 4 }
  dispose() { this.scene.traverse(o => { o.geometry?.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value?.isTexture && u.value != detail) u.value.dispose(); o.material.dispose() } }) }
}

/* ---------- props ---------- */
function paint(g, f) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); g.deleteAttribute('uv'); return g }
function treeGeometry(pine) {
  if (pine) return T.mergeGeometries([[.34, .62, .42], [.25, .5, .72], [.14, .38, 1]].map(([r, h, y]) => paint(new T.ConeGeometry(r * .62, h, 6).translate(0, y - h / 2 + .12, 0), (x, Y) => { const k = .5 + Y * .7; return [.022 * k, .05 * k, .026 * k] })));
  { const g = new T.SphereGeometry(.5, 7, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, k = (.30 + .10 * sin(i * 7.3)) * (1.15 - y * .55); p.setXYZ(i, p.getX(i) * k, y * 1.05 + .08, p.getZ(i) * k) } return T.mergeGeometries([paint(new T.CylinderGeometry(.015, .025, .2, 5).translate(0, .1, 0), () => [.07, .055, .04]), paint(g, (x, y) => { const k = .42 + y * .75; return [.05 * k, .088 * k, .026 * k] })]) }
}
const tentGeometry = () => { const g = new T.CylinderGeometry(.62, .62, 1.7, 3, 1).rotateZ(PI / 2).rotateX(-PI / 2).translate(0, .28, 0); return paint(g, () => [.85, .33, .05]) };
const hutGeometry = () => T.mergeGeometries([paint(new T.BoxGeometry(1.3, .75, 1), () => [.085, .058, .04]).translate(0, .37, 0), paint(new T.CylinderGeometry(.78, .78, 1.5, 3, 1).rotateZ(PI / 2).rotateX(-PI / 2).scale(1, .62, 1).translate(0, .96, 0), () => [.075, .08, .085])]);
export const propMaterial = light => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...light.u, uVis: { value: 1 } }, vertexShader: `attribute vec3 color; varying vec3 vC,vN,vW; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vC=color*(.8+.5*fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*437.5)); vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `precision highp float; varying vec3 vC,vN,vW; uniform float uSnow,uAut,uVis; ${LIGHT} void main(){ vec3 n=normalize(vN); vec3 a=mix(vC,vec3(vC.g*4.2,vC.g*2.1,.02),uAut*.8*step(vC.r,.2)*step(.03,vC.r)); a=mix(a,vec3(.8,.85,.9),smoothstep(uSnow-.2,uSnow+.4,vW.y)*smoothstep(.0,.8,n.y)*.8); float d=max(dot(n,uKey)*.6+.4,0.); gl_FragColor=vec4(finish(haze(a*(uKeyCol*d*uVis+(uZen*.95+uHor*.22)*.8),vW,1.)),1.); }` });

/* ---------- trail: a glowing line in the logo's river blue ---------- */
export function trailLine(pts, light, width = 2.6) {
  const n = pts.length, pos = new Float32Array(n * 6), nxt = new Float32Array(n * 6), sd = new Float32Array(n * 4), ix = []; let L = 0; const D = pts.map((p, i) => L += i ? hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]) : 0);
  pts.forEach((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...t) || 1; for (let k = 0; k < 2; k++) { pos.set(p, (i * 2 + k) * 3); nxt.set(p.map((v, j) => v + t[j] / l * .05), (i * 2 + k) * 3); sd.set([k ? 1 : -1, D[i] / L], (i * 2 + k) * 2) } if (i < n - 1) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('nxt', new T.BufferAttribute(nxt, 3)); g.setAttribute('sd', new T.BufferAttribute(sd, 2)); g.setIndex(ix);
  const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: light.u.uTime, uProg: { value: 1 }, uRes: { value: new T.Vector2(1, 1) }, uW: { value: width }, uLen: { value: L }, uOp: { value: 1 }, uLift: { value: new T.Vector2(.012, .0045) }, uNear: { value: 0 } },
    vertexShader: `uniform vec2 uLift; attribute vec3 nxt; attribute vec2 sd; uniform vec2 uRes; uniform float uW; varying vec2 vS; varying float vD; void main(){ vS=sd; vec4 v=modelViewMatrix*vec4(position,1.), w=modelViewMatrix*vec4(nxt,1.); float D=length(v.xyz); vD=D; float k=1.-min(.3,uLift.x/max(D,.001)+uLift.y); v.xyz*=k; w.xyz*=k; vec4 a=projectionMatrix*v, b=projectionMatrix*w; vec2 d=b.xy/max(b.w,1e-4)-a.xy/max(a.w,1e-4); d.x*=uRes.x/uRes.y; d=normalize(d+1e-6); vec2 o=vec2(-d.y,d.x); o.x*=uRes.y/uRes.x; a.xy+=o*sd.x*uW/uRes.y*a.w*2.; gl_Position=a; }`,
    fragmentShader: `precision highp float; varying vec2 vS; varying float vD; uniform float uProg,uTime,uLen,uOp,uNear; void main(){ if(vS.y>uProg) discard; float e=1.-smoothstep(.35,1.,abs(vS.x)); float f=.5+.5*sin(vS.y*uLen*5.-uTime*3.2); vec3 c=mix(vec3(0.,.60,1.),vec3(.75,.94,1.),smoothstep(.82,1.,f)*.8+(1.-smoothstep(0.,.02,uProg-vS.y))*step(uProg,.999)); gl_FragColor=vec4(c,e*uOp*smoothstep(uNear*.45,uNear+1e-4,vD)); }` }));
  m.frustumCulled = false; m.renderOrder = 600; m.onBeforeRender = r => { r.getDrawingBufferSize(m.material.uniforms.uRes.value) }; return m;
}

/* ---------- sky ---------- */
export function makeSky(light) {
  const g = new T.Group(), dome = new T.Mesh(new T.SphereGeometry(1, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: light.u, vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*viewMatrix*vec4(cameraPosition+position*60.,1.)).xyww; }`,
    fragmentShader: `precision highp float; varying vec3 vD; uniform sampler2D uDet; uniform vec4 uStar; uniform vec3 uStarB; ${LIGHT} void main(){ vec3 d=normalize(vD); vec3 c=sky(d); float s=dot(d,uSunDir); c+=uSunGlow*smoothstep(.99988,.99996,s)*9.; c+=uSunGlow*pow(max(s,0.),900.)*.9;
      float cy=max(d.y,.03); vec2 q=d.xz/cy; float n=texture2D(uDet,q*.055+uTime*.0009).x*.65+texture2D(uDet,q*.17-uTime*.0006).x*.35; float cir=smoothstep(.56,.80,n)*smoothstep(.03,.22,d.y)*.42; c=mix(c,(uHor*.75+uSunGlow*.34)*1.0+uZen*.2,cir*(1.-uNight*.85));
      if(uNight>.01){ vec3 ax=normalize(vec3(.62,.28,.73)); float b=dot(d,ax); vec2 m=vec2(atan(dot(d,vec3(.76,0.,-.65)),dot(d,cross(ax,vec3(.76,0.,-.65)))),b); float k=exp(-b*b*17.); float n2=texture2D(uDet,m*vec2(.5,1.3)).x, n3=texture2D(uDet,m*vec2(1.7,3.1)+.3).x; float mw=k*smoothstep(.25,.85,n2*.6+n3*.5)*(1.-.75*exp(-b*b*240.)*smoothstep(.3,.6,n3)); c+=(vec3(.055,.065,.10)*mw+vec3(.05,.035,.03)*mw*mw)*uNight*1.15; }
      if(uStar.w>=0.&&uNight>.4){ vec3 A=uStar.xyz, B=uStarB, ab=B-A; float hd=uStar.w*1.35, q=clamp(dot(d-A,ab)/dot(ab,ab),0.,1.); float r=length(d-normalize(A+ab*q)); float tail=smoothstep(hd-.42,hd,q)*step(q,hd); c+=vec3(.75,.88,1.)*exp(-r*r*2.6e5)*tail*sin(3.14159*min(uStar.w,1.))*uNight*1.6; }
      gl_FragColor=vec4(finish(c),1.); }` })); dome.frustumCulled = false; dome.renderOrder = 400;
  const n = 2600, p = new Float32Array(n * 3), a = new Float32Array(n); let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const y = R() * 1.05 - .05, t = R() * 2 * PI, r = Math.sqrt(1 - min(1, y * y)); p.set([r * cos(t), y, r * sin(t)], i * 3); a[i] = R() ** 5 }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(p, 3)); G.setAttribute('mag', new T.BufferAttribute(a, 1));
  const stars = new T.Points(G, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...light.u, uPx: { value: 1 } }, vertexShader: `attribute float mag; uniform float uPx,uTime,uNight; varying float vA; void main(){ vA=(.25+.9*mag)*uNight*(.8+.2*sin(uTime*2.+position.x*900.))*smoothstep(-.02,.18,position.y); gl_Position=(projectionMatrix*viewMatrix*vec4(cameraPosition+position*60.,1.)).xyww; gl_PointSize=(1.1+2.4*mag)*uPx; }`, fragmentShader: `precision mediump float; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.86,.92,1.)*vA*smoothstep(.5,.1,d),1.); }` })); stars.frustumCulled = false; stars.renderOrder = 500; stars.onBeforeRender = () => { stars.visible = true };
  g.add(dome, stars); g.stars = stars; return g;
}
export function skyArc(light) {   // the crescent from the logo, hung in the real sky
  const s = new T.Shape(), R = 1, a = 35 * D2R; const N = 64, o = [], n = []; for (let i = 0; i <= N; i++) { const t = PI - a * .55 - (PI - a * 1.1) * i / N; o.push([cos(t) * R, sin(t) * R]); const k = sin(i / N * PI); n.push([cos(t) * R * (1 - .115 * k ** 1.15), sin(t) * R * (1 - .115 * k ** 1.15)]) }
  s.moveTo(...o[0]); o.slice(1).forEach(p => s.lineTo(...p)); n.reverse().forEach(p => s.lineTo(...p));
  const m = new T.Mesh(new T.ShapeGeometry(s), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uOp: { value: 0 }, uDraw: { value: 1 }, uHead: { value: -1 } }, vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; varying vec2 vP; uniform float uOp,uDraw,uHead; void main(){ float t=1.-atan(vP.y,vP.x)/3.14159; if(t>uDraw) discard; vec3 c=mix(vec3(0.,.52,.97),vec3(0.,.73,1.),t); c+=vec3(.55,.38,.12)*exp(-pow((t-uHead)*13.,2.)); gl_FragColor=vec4(c,uOp); }` })); m.renderOrder = 450; return m;
}

/* ---------- journey block: a piece of the Karakoram you can turn in your hand ---------- */
export async function loadBlock(id, light) {
  const B = `${BASE}blocks/${id}`, m = await (await get(B + '.json?3')).json() /* the number changes when the file does, because browsers keep it for a month */, L0 = m.land ? `${BASE}blocks/${m.land}` : B /* two tours can share one piece of land */, [h, tex] = await Promise.all([heights(L0 + '.bin?3', m.n, m.lo, m.q), colourMap(L0 + '.webp?3', 8)]), n = m.n, S = m.size, vis = new Uint8Array(n * n), cell = S / n, L = new T.Vector3(-.62, .55, .42).normalize(), tn = L.y / hypot(L.x, L.z), dx = L.x / hypot(L.x, L.z), dz = L.z / hypot(L.x, L.z);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 1; const h0 = h[y * n + x]; for (let k = 1.5; k < 70; k *= 1.22) { const X = round(x + dx * k), Y = round(y + dz * k); if (X < 0 || Y < 0 || X >= n || Y >= n) break; const e = h[Y * n + X] - h0 - tn * k * cell; if (e > 0) { s = min(s, 1 - e / (k * cell * .07 + .02)); if (s <= 0) break } } vis[y * n + x] = clamp(s) * 255 }
  const M = n / 2, base = h.reduce((a, b) => min(a, b)) - S * .05, P = [], U = [], K = [], ix = [], H = (i, j) => h[min(n - 1, j * 2) * n + min(n - 1, i * 2)], C = i => i / M * S - S / 2, V = M + 1;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { P.push(C(i), H(i, j), C(j)); K.push(0) } for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = j * V + i; ix.push(a, a + V, a + 1, a + 1, a + V, a + V + 1) }
  const wall = (f, flip) => { const o = P.length / 3; for (let i = 0; i < V; i++) { const [a, b] = f(i); P.push(C(a), H(a, b), C(b), C(a), base, C(b)); K.push(1, 1) } for (let i = 0; i < M; i++) { const a = o + i * 2; flip ? ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }; wall(i => [i, M], false); wall(i => [i, 0], true); wall(i => [0, i], false); wall(i => [M, i], true);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('wall', new T.BufferAttribute(new Float32Array(K), 1)); g.setIndex(ix); g.computeBoundingSphere();
  const mat = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, uniforms: { uTex: { value: tex }, uNor: { value: normalMap(h, n, S, vis) }, uDet: { value: detailMap() }, uSize: { value: S }, uSnow: { value: 99 }, uAut: { value: 0 }, uSpr: { value: 0 }, uL: { value: L }, uBase: { value: base }, uOp: { value: 1 }, uCut: { value: 1 } },
    vertexShader: `attribute float wall; varying vec3 vP; varying float vK; void main(){ vP=position; vK=wall; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; varying vec3 vP; varying float vK; uniform vec3 uL; uniform float uBase,uOp,uCut; ${SURF} void main(){ vec2 uv=vP.xz/uSize+.5; if(uv.x+uv.y>uCut*2.02) discard; vec3 c; if(vK>.5){ float y=(vP.y-uBase)/uSize; float s=.5+.5*sin(y*uSize*9.+texture2D(uDet,vec2(vP.x+vP.z,vP.y)*.05).x*9.); c=mix(vec3(0.,.045,.12),vec3(0.,.13,.29),smoothstep(0.,.3,y))*(.82+.3*s); c=mix(c,vec3(0.,.42,.92),1.-smoothstep(0.,.004,y)); } else { vec4 t=texture2D(uNor,uv); vec3 N=vec3(t.x*2.-1.,0.,t.y*2.-1.); N.y=sqrt(max(1.-dot(N.xz,N.xz),.02)); float w; vec3 a=surface(uv,vP.xz,vP.y,6.,N,w)*(1.-clamp((t.a-.498)*1.2,-.22,.34)*(1.-w)); c=a*(vec3(1.75,1.66,1.5)*max(dot(N,uL),0.)*t.z+vec3(.34,.46,.66)*(.55+.45*N.y)); c=mix(c,vec3(.02,.30,.52)+.1,w*.55); } c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),uOp); }` });
  const grp = new T.Group(), mesh = new T.Mesh(g, mat); grp.add(mesh); const mid = (base + h.reduce((a, b) => max(a, b))) / 2, hAt = (x, z) => h[clamp(round((z / S + .5) * n), 0, n - 1) * n + clamp(round((x / S + .5) * n), 0, n - 1)];
  let line = null; if (m.route.length > 6) { const p = []; for (let i = 0; i < m.route.length; i += 2) p.push([m.route[i], hAt(m.route[i], m.route[i + 1]) + .06, m.route[i + 1]]); line = trailLine(p, light, 4); grp.add(line) }
  grp.children.forEach(c => c.position.y = -mid); const s = 10 / S; grp.scale.setScalar(s); return { id, group: grp, mat, line, marks: [...m.peaks, ...(m.sites || [])].map(p => ({ ...p, y: hAt(p.x, p.z) - mid })), size: S,
    sees(p, eye, was) { const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z, d = hypot(dx, dz), up = S * (was ? .045 : .01); for (let k = S * .012; k < S * 1.5; k += S * .009) { const x = p.x + dx / d * k, z = p.z + dz / d * k; if (abs(x) > S / 2 || abs(z) > S / 2) return true; if (hAt(x, z) - mid > p.y + up + dy / d * k) return false } return true } };
}

/* ---------- renderer with automatic quality ---------- */
export function makeRenderer(canvas, { xr = false } = {}) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dispatchEvent(new Event('ks3d-lost')) });
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); r.outputColorSpace = T.LinearSRGBColorSpace; r.xr.enabled = xr; r.setClearColor(0x0b2a45, 1); return r;
}
export class Quality {   // holds a smooth frame rate by adjusting resolution, and remembers what was too much
  constructor(r, cap = 1.5) { this.r = r; this.max = min(devicePixelRatio || 1, cap); this.v = min(this.max, 1); this.top = this.max; this.t = []; this.skip = 90; this.good = 0; r.setPixelRatio(this.v) }
  tick(ms) {
    if (this.skip > 0) return void this.skip--; if (ms > 250) return; this.t.push(ms); if (this.t.length < 45) return; const m = this.t.sort((a, b) => a - b)[22]; this.t = []; let v = this.v;
    if (m > 25) { this.top = max(.6, v * .93); v = max(.6, v * .86); this.good = 0 } else if (m < 19 && ++this.good > 2) { v = min(this.top, v * 1.1); this.good = 0 }
    if (abs(v - this.v) > .015) { this.v = v; this.r.setPixelRatio(v); this.skip = 12 } return m
  }
}
// 3D can be turned off in the footer, and stays off for visitors who ask their browser to save data until they turn it on
export const off3d = () => { try { const v = localStorage.ks3d; return v == 'off' || !!navigator.connection?.saveData && v != 'on' } catch { return false } };
export function offer3d(p) { p.textContent = '3D is turned off on this device.'; const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Turn 3D on'; b.onclick = () => { try { localStorage.ks3d = 'on' } catch { } location.reload() }; p.after(b) }
export const tripData = async slug => (await get(`${BASE}trips/${slug}.json?2`)).json();
export const canWebGL = () => { if (off3d()) return false; try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } };

/* ---------- living weather: snowfall around the camera, and a rare shooting star ---------- */
export function makeSnow(light, n = 900) {
  const p = new Float32Array(n * 3), k = new Float32Array(n); let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { p.set([R(), R(), R()], i * 3); k[i] = R() }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('k', new T.BufferAttribute(k, 1));
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...light.u, uAmt: { value: 0 }, uPx: { value: 1 }, uBox: { value: .09 }, uFall: { value: 1 }, uStick: { value: .04 } }, vertexShader: `attribute float k; uniform float uTime,uAmt,uPx,uBox,uFall,uStick; varying float vA; void main(){ vec3 q=position*uBox; q.y-=uTime*uFall*uBox*(.045+.035*k); q.x+=uTime*uBox*.03+sin(uTime*(.5+k)+k*40.)*uBox*.02; q.z+=cos(uTime*(.4+k)+k*70.)*uBox*.02; q=mod(q-cameraPosition*uStick,uBox)-uBox*.5; vec4 v=viewMatrix*vec4(q+cameraPosition,1.); gl_Position=projectionMatrix*v; float d=-v.z/uBox; vA=step(k,uAmt)*smoothstep(.02,.10,d)*(1.-smoothstep(.34,.5,d)); gl_PointSize=clamp((1.1+k*1.5)*uPx*.62/max(d,.03),1.,14.*uPx); }`,
    fragmentShader: `precision mediump float; varying float vA; ${LIGHT} void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.12,d)*vA*.8; if(a<.01) discard; gl_FragColor=vec4(finish(uKeyCol*.30+uHor*.38+uZen*.45+.05),a); }` })); m.frustumCulled = false; m.renderOrder = 700; m.onBeforeRender = r => { m.material.uniforms.uPx.value = r.getPixelRatio() }; return m;
}
export class ShootingStars { constructor(light) { this.u = light.u; this.t = -1; this.wait = 4 } tick(dt, yaw = 0, still = false) { const S = this.u.uStar.value; if (still || this.u.uNight.value < .5) { S.w = -1; this.t = -1; return } if (this.t < 0) { S.w = -1; if ((this.wait -= dt) > 0) return; this.wait = 7 + Math.random() * 9; this.t = 0; const a = yaw + (Math.random() - .5) * 1.1, e = .34 + Math.random() * .34, b = a + (Math.random() < .5 ? -1 : 1) * (.22 + Math.random() * .16), f = e - .14 - Math.random() * .1; S.set(sin(a) * cos(e), sin(e), -cos(a) * cos(e), 0); this.u.uStarB.value.set(sin(b) * cos(f), sin(f), -cos(b) * cos(f)) } this.t += dt / .95; S.w = this.t; if (this.t >= 1) { this.t = -1; S.w = -1 } } }

/* ---------- the opening: cloud fills the screen, then parts ---------- */
export class CloudVeil {
  constructor(light) { this.open = 0; this.cam = new T.PerspectiveCamera(); this.scene = new T.Scene(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uDet: light.u.uDet, uTime: light.u.uTime, uOpen: { value: 0 }, uAsp: { value: 1 } }, vertexShader: `varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D uDet; uniform float uOpen,uTime,uAsp; float f(vec2 p){ return texture2D(uDet,p*.11).x*.52+texture2D(uDet,p*.27+.3).x*.28+texture2D(uDet,p*.71+.6).x*.14+texture2D(uDet,p*1.9).x*.06; }
    void main(){ vec2 p=v*vec2(uAsp,1.); float s=sign(p.x+.12*sin(p.y*2.)), o=uOpen; vec2 q=vec2(p.x-s*o*1.15,p.y-o*.18)*(1.-o*.22); vec2 w=vec2(f(q*1.3+uTime*.012),f(q*1.3+4.7-uTime*.010))-.5; float n=f(q*1.5+w*1.3), n2=f(q*1.5+w*1.3+vec2(.16,-.22)); float d=length(p*vec2(.62,.95)-vec2(0.,.06)); float a=smoothstep(o*2.9-.38,o*2.9+.10,d*.85+(n-.5)*1.5+.16); a=mix(1.,a,smoothstep(0.,.10,o))*(1.-smoothstep(.82,1.,o)); float sh=clamp(.5+(n-n2)*3.2,0.,1.); vec3 c=mix(vec3(.70,.84,.94),vec3(.965,.985,1.),clamp(sh*.55+n*.62,0.,1.)); c=mix(vec3(.949,.976,.996),c,smoothstep(0.,.16,o+.05)); gl_FragColor=vec4(c,a); }` })); this.m.frustumCulled = false; this.scene.add(this.m) }
  draw(r, open, asp) { if (open >= 1) return; this.m.material.uniforms.uOpen.value = open; this.m.material.uniforms.uAsp.value = asp; const a = r.autoClear; r.autoClear = false; r.render(this.scene, this.cam); r.autoClear = a }
}
