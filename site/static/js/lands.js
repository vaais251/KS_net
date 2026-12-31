// Home page: each classic journey is a piece of the real land, cut out and set on the page. Scroll or use the tabs to change it, drag to turn it.
import { T, makeLight, makeRenderer, Quality, loadBlock, clamp, smooth, D2R, canWebGL } from './world.js';
import { reduced } from './view.js';
const box = document.querySelector('[data-lands]'), $ = s => box.querySelector(s), $$ = s => [...box.querySelectorAll(s)], pin = $('.pin'), canvas = $('canvas'), panels = $$('.jp'), tabs = $$('.jnav button'), nav = $('.jnav'), ids = panels.map(p => p.dataset.block), n = ids.length;
const still = $('.land-still'), ready = {}; let shown = ids[0];
const flat = () => box.classList.add('flat'); let cur = -1, pose = -.12;
const at = () => { const b = box.getBoundingClientRect(); return clamp(-b.top / Math.max(1, b.height - innerHeight)) * n - .5 };
/* each land rests in the middle of its stretch and changes near the end of it, so there is time to read its flags */
const rest = u => { const k = clamp(Math.round(u), 0, n - 1), d = u - k; return k + Math.sign(d) * 2 * d * d };
const choose = u => { const i = clamp(Math.round(u), 0, n - 1); if (i == cur) return; cur = i; panels.forEach((e, k) => { e.classList.toggle('on', k == i); e.inert = k != i }); tabs.forEach((e, k) => e.setAttribute('aria-current', k == i)); if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: tabs[i].offsetLeft - 40, behavior: 'smooth' }); picture() };
/* the same view for the 3D and for the still pictures: where the land sits in the window, and how many pixels one unit takes */
const view = () => {
  const W = pin.clientWidth, H = pin.clientHeight, a = W / H, wide = W > 900 || W > 1.4 * H, min = wide ? 64 : H < 700 ? 66 : 61, big = Math.max(35, Math.min(78, 2 * Math.atan(Math.tan(min * D2R / 2) / a) / D2R)); let px = H / 2 / Math.tan(big * D2R / 2), y;
  /* .303 is how far the lowest corner of the land can reach, whichever way it is turned, so the land never runs under the journey names or the text. On a phone it gets a little smaller if a flag on the highest peak would not fit */
  if (wide) y = Math.min(-.03 * H, (nav.offsetTop || H) - 10 - .303 * px - H / 2); else { const text = Math.min(...panels.map(e => e.offsetTop)), names = nav.offsetTop + nav.offsetHeight; px = Math.max(.64 * px, Math.min(px, (text - names - 30) / .453)); y = Math.min(text - 3 - .303 * px, (names + text + 24 - .158 * px) / 2) - H / 2 }
  return { W, H, a, fov: 2 * Math.atan(H / 2 / px) / D2R, x: wide ? .2 * W : 0, y, px };
};
/* on a slow connection a still picture of the land stands in its place until the 3D has arrived. The first one is in the page itself, the others are only fetched when they are needed */
function picture() { const id = ids[Math.max(0, cur)], on = !ready[id]; if (on && near && shown != id) { shown = id; still.src = panels[Math.max(0, cur)].dataset.still } still.classList.toggle('on', on && shown == id); if (!on) return; const v = view(), k = v.px / STILL.px; still.style.cssText = `width:${STILL.w * k}px;left:${v.W / 2 + v.x - STILL.x * k}px;top:${v.H / 2 + v.y - STILL.y * k}px` }
/* a few small flags on each land, the most important first: dark ones for mountains, light ones for places. A phone shows only the first two, without heights. -1 lets a flag fly to the left */
const FLAGS = {
  k2: [['K2'], ['K2 Base Camp'], ['Broad Peak']], gondogoro: [['Gondogoro La', -1], ['Mitre Peak'], ['Ali Camp']], broadpeak: [['Broad Peak'], ['Concordia'], ['Broad Peak Base Camp']],
  fairy: [['Nanga Parbat', -1], ['Fairy Meadows']], hunza: [['Rakaposhi'], ['Baltit Fort, Karimabad'], ['Diran']], skardu: [['Skardu'], ['Shigar Fort'], ['Satpara Lake', -1]] };
const cloth = document.createElement('div'); cloth.className = 'flags'; cloth.setAttribute('aria-hidden', 'true'); canvas.after(cloth);
function plant(b) {
  b.flags = (FLAGS[b.id] || []).map(([name, side = 1], i) => { const m = b.marks.find(m => m.name == name); if (!m) return; const d = document.createElement('div'), s = document.createElement('span'); d.className = 'flag' + (m.h ? ' peak' : ''); d.style.setProperty('--i', i); s.textContent = name.split(',')[0]; if (m.h) { const h = document.createElement('small'); h.textContent = m.h.toLocaleString('en-GB') + ' m'; s.append(h) } d.append(s); cloth.append(d); return measure({ m, d, i, side, on: null, left: null, pole: 0, shut: NaN }) }).filter(Boolean);
}
function measure(f) { const s = f.d.firstChild, c = f.d.classList, was = c.contains('left'); c.remove('left'); f.right = s.offsetWidth; c.add('left'); f.wide = s.offsetWidth; f.h = s.offsetHeight; c.toggle('left', was); return f }
const STILL = { w: 900, px: 802.7, x: 450, y: 300 }; let near = false;
if (!canWebGL()) flat(); else {
  tabs.forEach((b, i) => b.addEventListener('click', () => scrollTo({ top: box.getBoundingClientRect().top + scrollY + (i + .5) / n * (box.offsetHeight - innerHeight), behavior: reduced ? 'auto' : 'smooth' })));
  addEventListener('scroll', () => requestAnimationFrame(() => choose(at())), { passive: true }); choose(at()); addEventListener('ks3d-lost', flat);
  new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); near = true; picture(); start().catch(e => { console.error(e); flat() }) } }, { rootMargin: '2200px 0px' }).observe(box);
}

async function start() {
  const light = makeLight(), r = makeRenderer(canvas), q = new Quality(r, 1.5), table = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 100), blocks = {}, holder = new T.Group(), snow = new T.Color().setRGB(.949, .976, .996); let W = 1, H = 1, turn = 0, push = 0, drag = null; table.add(holder); cam.position.set(0, 8.6, 17.5); cam.lookAt(0, -.15, 0);
  const shadow = new T.Mesh(new T.PlaneGeometry(21, 21).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uOp: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float; varying vec2 v; uniform float uOp; void main(){ vec2 q=abs(v)*21.; float d=length(max(q-vec2(4.),0.)); gl_FragColor=vec4(0.,.16,.32,(1.-smoothstep(0.,5.4,d))*.30*uOp); }' })); shadow.position.y = -2.6; holder.add(shadow);
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId) }); canvas.addEventListener('pointermove', e => { if (drag === null) return; push = (e.clientX - drag) * .006; turn += push; drag = e.clientX }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => drag = null);
  const size = () => { const v = view(); W = v.W; H = v.H; r.setSize(W, H, false); cam.fov = v.fov; cam.aspect = v.a; cam.setViewOffset(W, H, -v.x, -v.y, W, H); for (const id in blocks) for (const f of blocks[id].flags || []) measure(f); picture() }; new ResizeObserver(size).observe(pin); size();
  const p = new T.Vector3(), eye = new T.Vector3(), narrow = () => W <= 900;
  function wave() {   // keeps every flag on its place while the land turns. A flag folds away when its place is behind a mountain, too near another flag, or over the text
    const far = Math.abs(cur == n - 1 ? Math.min(.2, pose - cur) : cur == 0 ? Math.max(-.12, pose - cur) : pose - cur), small = W <= 620, calm = drag === null && Math.abs(turn) < .02, tall = small ? 23 : narrow() ? 27 : 36, used = [], text = panels[Math.max(0, cur)], from = narrow() ? 0 : text.offsetLeft + text.offsetWidth * .9, roof = narrow() ? nav.offsetTop + nav.offsetHeight : 70, floor = narrow() ? text.offsetTop : nav.offsetTop || H;
    for (const id in blocks) { const b = blocks[id], at = ids.indexOf(id) == cur && b.group.visible && far < (b.up ? .43 : .37); /* the flags stay up as long as the land does, and fold just before the next one comes */ b.up = at; if (at) b.group.worldToLocal(eye.copy(cam.position));
      for (const f of b.flags) { let on = at && !(small && f.i > 1); if (on) {
        b.group.localToWorld(p.copy(f.m)).project(cam); const x = (p.x * .5 + .5) * W, y = (.5 - p.y * .5) * H, g = f.on ? -2 : 7, room = f.left === null ? 10 : f.left ? 22 : 6, left = f.side < 0 ? x - f.wide > from + (f.left ? 0 : 14) : x + f.right > W - room, w = left ? f.wide : f.right, a = left ? x - w : x, up = Math.max(f.h + 3, Math.min(tall, y - roof - 5)), t = y - up; /* a flag that is already up needs less room than a new one, so none of them blinks */
        on = a > from && a + w < W - 4 && t > roof + (f.on ? -.5 : 3) && y < floor && b.sees(f.m, eye, f.on) && !used.some(u => (a < u.a + u.w + g && a + w + g > u.a && t < u.t + u.h + g && t + f.h + g > u.t) || (x > u.a - g && x < u.a + u.w + g && y > u.t - 5 && t < u.t + u.h) || (u.x > a - g && u.x < a + w + g && u.y > t - 5 && u.t < t + f.h));
        if (f.on && !on) f.shut = calm ? pose : NaN; else if (on && !f.on && calm && Math.abs(pose - f.shut) < .12) on = false; if (on) used.push({ a, t, x, y, w, h: f.h }); if (Math.abs(up - f.pole) > .4) f.d.style.setProperty('--up', (f.pole = up).toFixed(1) + 'px'); if (left !== f.left) f.d.classList.toggle('left', f.left = left); f.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` }
        if (!at) f.shut = NaN; if (on !== f.on) f.d.classList.toggle('on', f.on = on) } }
  }
  let last = 0, raf = 0, seen = false, was = 0;
  const tick = now => {
    raf = 0; if (!seen) return; raf = requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (document.hidden) return; light.u.uTime.value = now / 1000; const u = at(); choose(u); pose = reduced ? cur : pose + (rest(u) - pose) * (1 - Math.exp(-dt * 7));
    if (drag === null) { turn += push * Math.min(1, dt * 60); push *= Math.exp(-dt * 4) } if (was != cur) { was = cur; push = 0 } if (drag === null) turn *= Math.exp(-dt * .35); const spin = turn + (reduced ? 0 : Math.sin(now / 5200) * .1); let op = 0; for (const id in blocks) blocks[id].group.visible = false;
    for (let k = 0; k < n; k++) { const b = blocks[ids[k]]; if (!b) continue; const d = k == n - 1 && pose > k ? Math.min(.2, pose - k) : k == 0 && pose < 0 ? Math.max(-.12, pose) : pose - k, a = 1 - smooth(.39, .5, Math.abs(d)); if (a <= .01) continue; op = Math.max(op, a); b.group.visible = true; b.group.rotation.y = -.42 - d * 1.5 + spin; b.group.position.set(d * 3, d < 0 ? (a - 1) * 1.2 : (1 - a) * 1.6, 0); const v = b.mat.uniforms; v.uCut.value = d < 0 ? smooth(-.5, -.37, d) * 1.02 : 1.02; v.uOp.value = d > 0 ? a : Math.min(1, a * 1.6); if (b.line) { b.line.material.uniforms.uProg.value = smooth(-.4, -.03, d); b.line.material.uniforms.uOp.value = a } }
    shadow.material.uniforms.uOp.value = op; r.setClearColor(snow, 1); q.tick(ms); r.render(table, cam); wave();
  };
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }).observe(pin); window.ksLands = { blocks, r, get step() { return cur } };
  for (const id of ids) { const b = blocks[id] = await loadBlock(id, light); b.group.visible = false; plant(b); holder.add(b.group); setTimeout(() => { ready[id] = true; picture() }, 260) }
}
