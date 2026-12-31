// Home page: each classic journey is a piece of the real land, cut out and set on the page. Scroll or use the tabs to change it, drag to turn it.
import { T, makeLight, makeRenderer, Quality, loadBlock, clamp, smooth, D2R, canWebGL } from './world.js';
import { reduced } from './view.js';
const box = document.querySelector('[data-lands]'), $ = s => box.querySelector(s), $$ = s => [...box.querySelectorAll(s)], pin = $('.pin'), canvas = $('canvas'), panels = $$('.jp'), tabs = $$('.jnav button'), nav = $('.jnav'), ids = panels.map(p => p.dataset.block), n = ids.length;
const still = $('.land-still'), ready = {}; let shown = ids[0];
const flat = () => box.classList.add('flat'); let cur = -1, pose = -.12;
const at = () => { const b = box.getBoundingClientRect(); return clamp(-b.top / Math.max(1, b.height - innerHeight)) * n - .5 };
const choose = u => { const i = clamp(Math.round(u), 0, n - 1); if (i == cur) return; cur = i; panels.forEach((e, k) => { e.classList.toggle('on', k == i); e.inert = k != i }); tabs.forEach((e, k) => e.setAttribute('aria-current', k == i)); if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: tabs[i].offsetLeft - 40, behavior: 'smooth' }); picture() };
/* the same view for the 3D and for the still pictures: where the land sits in the window, and how many pixels one unit takes */
const view = () => { const W = pin.clientWidth, H = pin.clientHeight, a = W / H, wide = W > 900 || W > 1.4 * H, min = wide ? 64 : H < 700 ? 66 : 61, fov = Math.max(35, Math.min(78, 2 * Math.atan(Math.tan(min * D2R / 2) / a) / D2R)); return { W, H, a, fov, x: wide ? .2 * W : 0, y: (wide ? -.03 : H < 700 ? -.262 : -.25) * H, px: H / 2 / Math.tan(fov * D2R / 2) } };
/* on a slow connection a still picture of the land stands in its place until the 3D has arrived. The first one is in the page itself, the others are only fetched when they are needed */
function picture() { const id = ids[Math.max(0, cur)], on = !ready[id]; if (on && near && shown != id) { shown = id; still.src = panels[Math.max(0, cur)].dataset.still } still.classList.toggle('on', on && shown == id); if (!on) return; const v = view(), k = v.px / STILL.px; still.style.cssText = `width:${STILL.w * k}px;left:${v.W / 2 + v.x - STILL.x * k}px;top:${v.H / 2 + v.y - STILL.y * k}px` }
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
  const size = () => { const v = view(); W = v.W; H = v.H; r.setSize(W, H, false); cam.fov = v.fov; cam.aspect = v.a; cam.setViewOffset(W, H, -v.x, -v.y, W, H); picture() }; new ResizeObserver(size).observe(pin); size();
  let last = 0, raf = 0, seen = false, was = 0;
  const tick = now => {
    raf = 0; if (!seen) return; raf = requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (document.hidden) return; light.u.uTime.value = now / 1000; const u = at(); choose(u); pose = reduced ? cur : pose + (u - pose) * (1 - Math.exp(-dt * 7));
    if (drag === null) { turn += push * Math.min(1, dt * 60); push *= Math.exp(-dt * 4) } if (was != cur) { was = cur; push = 0 } if (drag === null) turn *= Math.exp(-dt * .35); const spin = turn + (reduced ? 0 : Math.sin(now / 5200) * .1); let op = 0; for (const id in blocks) blocks[id].group.visible = false;
    for (let k = 0; k < n; k++) { const b = blocks[ids[k]]; if (!b) continue; const d = k == n - 1 && pose > k ? Math.min(.2, pose - k) : k == 0 && pose < 0 ? Math.max(-.12, pose) : pose - k, a = 1 - smooth(.39, .5, Math.abs(d)); if (a <= .01) continue; op = Math.max(op, a); b.group.visible = true; b.group.rotation.y = -.42 - d * 1.5 + spin; b.group.position.set(d * 3, d < 0 ? (a - 1) * 1.2 : (1 - a) * 1.6, 0); const v = b.mat.uniforms; v.uCut.value = d < 0 ? smooth(-.5, -.37, d) * 1.02 : 1.02; v.uOp.value = d > 0 ? a : Math.min(1, a * 1.6); if (b.line) { b.line.material.uniforms.uProg.value = smooth(-.38, .06, d); b.line.material.uniforms.uOp.value = a } }
    shadow.material.uniforms.uOp.value = op; r.setClearColor(snow, 1); r.render(table, cam); q.tick(ms);
  };
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }).observe(pin); window.ksLands = { blocks, r, get step() { return cur } };
  for (const id of ids) { const b = blocks[id] = await loadBlock(id, light); b.group.visible = false; holder.add(b.group); setTimeout(() => { ready[id] = true; picture() }, 260) }
}
