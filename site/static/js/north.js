// Home page: the text scrolls like any web page while a window beside it flies from K2 at sunrise to Concordia,
// over the real shape of the land. As the window leaves, it fills with cloud and melts into the page.
import { T, World, makeLight, makeRenderer, makeSky, skyArc, makeSnow, CloudVeil, Quality, clamp, mix, smooth, D2R, canWebGL } from './world.js';
import { Labels, reduced } from './view.js';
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
  const sky = makeSky(light), arc = skyArc(light), snow = makeSnow(light, small ? 260 : 520), pk = Object.fromEntries(world.meta.peaks.map(p => [p.name, p])), k2 = pk.K2, bp = pk['Broad Peak'], con = world.meta.stops.find(s => s.id == 'concordia'), trail = world.route('k2'), labels = new Labels($('.north-labels'), world);
  world.scene.add(sky, arc, snow); world.camp(con, 'tent'); snow.material.uniforms.uBox.value = .2; light.u.uMistY.value = 4.78; trail.line.material.uniforms.uProg.value = 1; labels.add(world.meta.peaks.filter(p => /^(K2|Broad|Gasherbrum IV|Mitre|Chogo|Masher)/.test(p.name)), 'peak', 60);

  /* the flight: position, look-at, field of view, hour, and the logo's arc in the sky */
  const K = [
    { p: [k2.x - .55, 6.15, k2.z + 15.6], l: [k2.x, 7.0, k2.z], f: 31, h: 5.42, a: 1 }, { p: [k2.x - .3, 5.55, k2.z + 7.4], l: [k2.x + .1, 7.5, k2.z], f: 46, h: 6.0, a: 0 }, { p: [k2.x - 2.6, 6.5, k2.z + 5.6], l: [bp.x, 6.9, bp.z], f: 48, h: 7.4, a: 0 },
    { p: [con.x - 5.4, 7.3, con.z + 3.4], l: [con.x + 1.6, 5.1, con.z - 1.6], f: 50, h: 9.5, a: 0 }, { p: [-1.75, 6.75, 15.3], l: [k2.x - .5, 6.5, k2.z], f: 40, h: 12, a: 0 }], cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const spline = u => { const n = K.length - 1; u = clamp(u, 0, 1) * n; const i = Math.min(n - 1, Math.floor(u)); let t = u - i; t = t * t * (3 - 2 * t) * .75 + t * .25; const k = [K[Math.max(0, i - 1)], K[i], K[i + 1], K[Math.min(n, i + 2)]], v = g => cat(g(k[0]), g(k[1]), g(k[2]), g(k[3]), t); return { p: [0, 1, 2].map(j => v(o => o.p[j])), l: [0, 1, 2].map(j => v(o => o.l[j])), f: v(o => o.f), h: mix(k[1].h, k[2].h, t), a: mix(k[1].a, k[2].a, clamp(t * 2.4)) } };
  const WAY = [[0, .15], [.15, .38], [.38, .60], [.60, 1]], tall = () => W < H * 1.15; let u = 0;
  function draw(p, gone, dt) {
    const w = WAY[cur], to = reduced ? (w[0] + w[1]) / 2 : mix(...w, p); u = reduced ? to : u + (to - u) * (1 - Math.exp(-dt * 3.4)); const o = spline(u), a = W / H, min = tall() ? mix(24, 40, smooth(0, .25, u)) : 0; o.p[1] = Math.max(o.p[1], world.heightAt(o.p[0], o.p[2]) + .12);
    cam.fov = Math.max(o.f, Math.min(78, 2 * Math.atan(Math.tan(min * D2R / 2) / a) / D2R)); cam.aspect = a; cam.updateProjectionMatrix(); cam.position.set(...o.p); cam.lookAt(look.set(...o.l)); light.set(o.h, 21); light.u.uSnow.value = 99;
    arc.visible = o.a > .01; arc.position.set(k2.x, 6.15, k2.z - 3); arc.scale.setScalar(4.25); const A = arc.material.uniforms; A.uOp.value = o.a; A.uDraw.value = 1.02; A.uHead.value = mix(.13, .9, clamp(u * 4)); snow.visible = !reduced; snow.material.uniforms.uAmt.value = mix(.6, .12, smooth(0, .3, u)); light.u.uMist.value = mix(.85, .25, smooth(.1, .8, u));
    world.frame(cam.position); r.setClearColor(0, 1); r.render(world.scene, cam); labels.top = tall() ? 60 : 110; labels.foot = 80; labels.update(cam, W, H, gone < .3); const open = 1 - smooth(.06, .62, gone); frame.classList.toggle('away', open < .6); if (open < 1) veil.draw(r, open, a);
  }
  const size = () => { W = frame.clientWidth; H = frame.clientHeight; r.setSize(W, H, false); sky.stars.material.uniforms.uPx.value = r.getPixelRatio() * 1.1 }; new ResizeObserver(size).observe(frame); size();
  let last = 0, n = 0, raf = 0, seen = false; const tick = now => { raf = 0; if (!seen) return; raf = requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (document.hidden) return; light.u.uTime.value = now / 1000; draw(...read(), dt); q.tick(ms); if (++n == 3) frame.classList.add('live') };
  new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; if (seen && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }).observe(frame); window.ksNorth = { world, light, r, q, get step() { return cur } };
}
