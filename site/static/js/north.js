// Home page: the text scrolls like any web page while a window beside it flies from K2 at sunrise to Concordia,
// over the real shape of the land. As the window leaves, it fills with cloud and melts into the page.
import { T, World, makeLight, makeRenderer, makeSky, skyArc, makeSnow, CloudVeil, Quality, clamp, mix, smooth, D2R, canWebGL } from './world.js';
import { Labels, reduced } from './view.js';
import { flightPath } from './path.js';
const box = document.querySelector('[data-north]'), $ = s => box.querySelector(s), $$ = s => [...box.querySelectorAll(s)];
const steps = $$('[data-step]'), stills = $$('[data-still]'), frame = $('.north-box'), canvas = $('canvas'), phone = matchMedia('(max-width:900px)'); let cur = -1;

/* which step is being read, how far through it we are, and how much of the window has scrolled away */
const read = () => {
  const f = frame.getBoundingClientRect(), top = phone.matches ? f.bottom : 0, line = top + (innerHeight - top) * (phone.matches ? .42 : .5); let i = 0, p = 0; steps.forEach((s, k) => { const b = s.getBoundingClientRect(); if (b.top <= line) { i = k; p = clamp((line - b.top) / b.height) } });
  if (i != cur) { cur = i; stills.forEach(s => s.classList.toggle('on', +s.dataset.still == Math.max(1, i))) } return [p, clamp(-f.top / Math.max(1, f.height))];
};
let busy = false; addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(() => { busy = false; read() }) } }, { passive: true }); read();
if (canWebGL()) new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); start().catch(e => console.error(e)) } }, { rootMargin: '1400px 0px' }).observe(box);

async function start() {
  const small = Math.min(screen.width, screen.height) < 700, light = makeLight(), r = makeRenderer(canvas), q = new Quality(r, small ? 1.4 : 1.35), veil = new CloudVeil(light), cam = new T.PerspectiveCamera(32, 1, .02, 220), world = new World(light), look = new T.Vector3(); let W = 1, H = 1;
  world.detail = small ? .75 : 1; await world.load('baltoro', { hi: !small, aniso: 8 });
  const sky = makeSky(light), arc = skyArc(light), snow = makeSnow(light, small ? 260 : 520), { at, n: legs, k2, con } = flightPath(world.meta), trail = world.route('k2'), labels = new Labels($('.north-labels'), world);
  world.scene.add(sky, arc, snow); world.camp(con, 'tent'); snow.material.uniforms.uBox.value = .2; light.u.uMistY.value = 4.78; trail.line.material.uniforms.uProg.value = 1; labels.add(world.meta.peaks.filter(p => /^(K2|Broad|Gasherbrum IV|Mitre|Chogo|Masher)/.test(p.name)), 'peak', 60);

  /* the part of the flight that belongs to each step of the text */
  const WAY = [[0, .6], [.6, 1.52], [1.52, 2.45], [2.45, 3.45], [3.45, 4.4], [4.4, 6]].map(w => w.map(x => x / legs)), tall = () => W < H * 1.15; let u = 0;
  function draw(p, gone, dt) {
    const w = WAY[cur], to = reduced ? (w[0] + w[1]) / 2 : mix(...w, p); u = reduced ? to : u + (to - u) * (1 - Math.exp(-dt * 3.4)); const o = at(u), g = o.begun, a = W / H, min = tall() ? mix(24, 40, smooth(0, .25, g)) : 0; o.p[1] = Math.max(o.p[1], world.heightAt(o.p[0], o.p[2]) + .12);
    cam.fov = Math.max(o.f, Math.min(78, 2 * Math.atan(Math.tan(min * D2R / 2) / a) / D2R)); cam.aspect = a; cam.updateProjectionMatrix(); cam.position.set(...o.p); cam.lookAt(look.set(...o.l)); light.set(o.h, 21); light.u.uSnow.value = 99;
    arc.visible = o.a > .01; arc.position.set(k2.x, 6.15, k2.z - 3); arc.scale.setScalar(4.25); const A = arc.material.uniforms; A.uOp.value = o.a; A.uDraw.value = 1.02; A.uHead.value = mix(.13, .9, clamp(g * 4)); snow.visible = !reduced; snow.material.uniforms.uAmt.value = mix(.6, .12, smooth(0, .3, g)); light.u.uMist.value = mix(.85, .25, smooth(.1, .8, g));
    world.frame(cam.position); r.setClearColor(0, 1); r.render(world.scene, cam); labels.top = tall() ? 60 : 110; labels.foot = 80; labels.update(cam, W, H, gone < .3); const open = 1 - smooth(.06, .62, gone); frame.classList.toggle('away', open < .6); if (open < 1) veil.draw(r, open, a);
  }
  const size = () => { W = frame.clientWidth; H = frame.clientHeight; r.setSize(W, H, false); sky.stars.material.uniforms.uPx.value = r.getPixelRatio() * 1.1 }; new ResizeObserver(size).observe(frame); size();
  let last = 0, n = 0, raf = 0, seen = false; const tick = now => { raf = 0; if (!seen) return; raf = requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (document.hidden) return; light.u.uTime.value = now / 1000; q.tick(ms); draw(...read(), dt); if (++n == 3) frame.classList.add('live') };
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }).observe(frame); window.ksNorth = { world, light, r, q, get step() { return cur } };
}
