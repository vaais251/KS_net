// The K2 flight: one canvas, one sun. Clouds part on K2, scrolling flies through the real Baltoro, follows the trail on the map, and ends under the stars.
import { T, World, makeLight, makeRenderer, makeSky, skyArc, Quality, makeSnow, ShootingStars, CloudVeil, clamp, mix, smooth, D2R, canWebGL } from './world.js';
import { ArcSlider, Labels, reduced } from './view.js';
import { RegionMap, Pins } from './map.js';
import { soundscape, forHour, AMBIENCE } from './sound.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement, canvas = $('#stage'), flat = () => root.classList.add('no3d', 'ready', 'opened');
if (canWebGL()) start().catch(e => { console.error(e); flat() }); else flat();

async function start() {
  const light = makeLight(), r = makeRenderer(canvas), cam = new T.PerspectiveCamera(32, 1, .02, 220), world = new World(light), small = innerWidth < 760, q = new Quality(r, small ? 1.5 : 1.35); world.detail = small ? .75 : 1.05;
  await world.load('baltoro', { hi: !small, aniso: 8, progress: p => root.style.setProperty('--load', p) });
  const sky = makeSky(light), arc = skyArc(light), snow = makeSnow(light, small ? 420 : 800), stars = new ShootingStars(light), veil = new CloudVeil(light), pk = Object.fromEntries(world.meta.peaks.map(p => [p.name, p])), k2 = pk.K2, con = world.meta.stops.find(s => s.id == 'concordia'), G = (x, z, e = 0) => world.heightAt(x, z) + e;
  world.scene.add(sky, arc, snow); world.camp(con, 'tent'); snow.material.uniforms.uBox.value = .2; light.u.uMistY.value = 4.78; const trail = world.route('k2'), labelBox = $('#home-labels'), labels = new Labels(labelBox, world); labels.add(world.meta.peaks.filter(p => /^(K2|Broad|Gasherbrum IV|Mitre|Chogo|Masher)/.test(p.name)), 'peak', 60);

  /* 1. the flight: position, look-at, field of view, hour, logo arc */
  const bp = pk['Broad Peak'], K = [
    { p: [k2.x - .55, 6.15, k2.z + 15.6], l: [k2.x, 7.0, k2.z], f: 31, h: 5.42, a: 1 }, { p: [k2.x - .3, 5.55, k2.z + 7.4], l: [k2.x + .1, 7.5, k2.z], f: 46, h: 6.0, a: 0 }, { p: [k2.x - 2.6, 6.5, k2.z + 5.6], l: [bp.x, 6.9, bp.z], f: 48, h: 7.4, a: 0 },
    { p: [con.x - 5.4, 7.3, con.z + 3.4], l: [con.x + 1.6, 5.1, con.z - 1.6], f: 50, h: 9.5, a: 0 }, { p: [-1.75, 6.75, 15.3], l: [k2.x - .5, 6.5, k2.z], f: 40, h: 12, a: 0 }], cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const spline = u => { const n = K.length - 1; u = clamp(u, 0, 1) * n; const i = Math.min(n - 1, Math.floor(u)); let t = u - i; t = t * t * (3 - 2 * t) * .75 + t * .25; const k = [K[Math.max(0, i - 1)], K[i], K[i + 1], K[Math.min(n, i + 2)]], v = g => cat(g(k[0]), g(k[1]), g(k[2]), g(k[3]), t); return { p: [0, 1, 2].map(j => v(o => o.p[j])), l: [0, 1, 2].map(j => v(o => o.l[j])), f: v(o => o.f), h: mix(k[1].h, k[2].h, t), a: mix(k[1].a, k[2].a, clamp(t * 2.4)) } };

  /* 2. the map, loaded once the opening is done */
  let map = null, pins = null, stops = null; const mapBox = $('#home-pins'), alt = $('#map-alt'), legs = $$('.leg');
  const loadMap = async () => { if (loadMap.on) return; loadMap.on = true; try { const m = await new RegionMap(light).load({ small }); pins = new Pins(mapBox, m, id => location.href = `/map?place=${id}`); const R = m.trails.k2, near = id => { const s = m.spot(id).v; let b = 0, e = 1e9; R.p.forEach((p, i) => { const d = Math.hypot(p[0] - s.x, p[2] - s.z); if (d < e) { e = d; b = R.D[i] / R.len } }); return b }; stops = [0, near('askole'), near('baltoro'), 1]; map = m } catch (e) { console.error(e) } };

  const soon = (el, f) => new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { f(); o.disconnect() } }, { rootMargin: '300% 0px' }).observe(el); soon($('#map'), loadMap); setTimeout(() => (window.requestIdleCallback || setTimeout)(loadMap), 4200);

  /* page parts */
  const secs = $$('[data-scene]').map(el => ({ el, sc: el.dataset.scene, pin: $('.pin', el) })), S = { yaw: 0, pitch: 0, vx: 0, drag: null, hour: 5.7 }, caps = $$('.caption'), hero = $('.hero-copy'), look = new T.Vector3(); let W = 1, H = 1;
  const yaw0 = Math.atan2(k2.x - con.x, -(k2.z - con.z)) + .1; new ArcSlider($('#home-arc'), { value: S.hour, onChange: v => S.hour = v });
  const pad = $('#look .drag'); pad.addEventListener('pointerdown', e => { if (e.target.closest('a,button,.arc')) return; S.drag = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId) }); pad.addEventListener('pointermove', e => { if (!S.drag) return; const k = .0028; S.vx = (e.clientX - S.drag[0]) * k; S.yaw -= S.vx; if (e.pointerType == 'mouse') S.pitch = clamp(S.pitch + (e.clientY - S.drag[1]) * k, -.4, .7); S.drag = [e.clientX, e.clientY] }); for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => S.drag = null);
  pad.addEventListener('keydown', e => { const d = { ArrowLeft: -.12, ArrowRight: .12 }[e.key]; if (d && e.target == pad) { S.yaw += d; e.preventDefault() } });
  function size() { W = canvas.clientWidth; H = canvas.clientHeight; r.setSize(W, H, false); sky.stars.material.uniforms.uPx.value = r.getPixelRatio() * 1.1 } addEventListener('resize', size); size(); r.setScissorTest(true);
  const lens = (c, f, minH) => { const a = W / H, v = 2 * Math.atan(Math.tan(minH * D2R / 2) / a) / D2R; f = Math.max(f, Math.min(v, 78)); if (Math.abs(c.fov - f) > .01 || c.aspect != a) { c.fov = f; c.aspect = a; c.updateProjectionMatrix() } }, shift = (c, x, y) => c.setViewOffset(W, H, -x * W, -y * H, W, H), follow = (a, b, dt, k) => reduced ? b : a + (b - a) * (1 - Math.exp(-dt * k)), clip = (el, t, b) => el.style.clipPath = `inset(${t}px 0 ${H - b}px 0)`;
  const port = () => W < H, fogC = new T.Color().setRGB(.80, .89, .95); let cu = 0, cm = 0, frames = 0, last = performance.now(), born = 0, open = reduced ? 1 : 0, lit = -1;

  const draw = {
    flight(p, dt) {
      cu = follow(cu, reduced ? Math.round(p * (K.length - 1)) / (K.length - 1) : p, dt, 4.2); const o = spline(cu), e = smooth(.30, .95, open); o.p[1] = Math.max(o.p[1], G(o.p[0], o.p[2], .12)); lens(cam, o.f + (1 - smooth(0, 1, open)) * 5, port() ? mix(25, 40, smooth(0, .25, cu)) : 0); shift(cam, 0, mix(port() ? -.17 : -.085, port() ? -.10 : 0, smooth(0, .2, cu)));
      cam.position.set(...o.p); cam.lookAt(look.set(...o.l)); light.set(o.h, 21); arc.visible = o.a > .01; arc.position.set(k2.x, 6.15, k2.z - 3); arc.scale.setScalar(4.25); const A = arc.material.uniforms; A.uOp.value = o.a * e; A.uDraw.value = e * 1.02; A.uHead.value = mix(.13, .9, clamp(cu * 4)); trail.line.visible = true; trail.line.material.uniforms.uProg.value = 1;
      snow.visible = !reduced; snow.material.uniforms.uAmt.value = mix(.62, .12, smooth(0, .3, cu)); light.u.uMist.value = mix(.85, .25, smooth(.1, .8, cu)); world.frame(cam.position); r.setClearColor(0, 1); r.render(world.scene, cam);
      const n = caps.length, at = cu * (K.length - 1); caps.forEach((c, i) => { const on = Math.abs(at - (i + 1)) < .36 || i == n - 1 && at > n - .36; if (on != c.on) { c.on = on; c.classList.toggle('on', on); c.inert = !on } }); hero.style.opacity = 1 - smooth(.03, .13, cu); if (hero.inert != cu > .13) hero.inert = cu > .13; return cu > .1;
    },
    map(p, dt) {
      if (!map) { r.setClearColor(fogC, 1); r.clear(); return } cm = follow(cm, p, dt, 4); const t = smooth(0, 1, clamp((cm - .16) / .66)), R = map.trails.k2, P = map.at('k2', t), wide = 1 - smooth(.08, .26, cm), end = smooth(.84, 1, cm), big = Math.max(wide, end * .55); map.show(wide > .85 ? null : 'k2', wide > .85 ? 1 : Math.max(.004, t));
      const a = map.at('k2', Math.max(0, t - .15)), b = map.at('k2', Math.min(1, t + .15)), y = clamp(Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) / D2R * .28, -34, 34); map.jump({ x: mix(P[0], port() ? 4 : 1.2, big), z: mix(P[2], .4, big), d: mix(port() ? 11 : 8.2, port() ? 42 : 33, big), yaw: mix(y, -4, big), pit: mix(35, 47, big) });
      light.set(cm < .5 ? mix(17.1, 18.7, smooth(.1, .5, cm)) : mix(18.7, 20.8, smooth(.5, .8, cm)), 21); light.u.uMist.value = 0; const c = map.cam; c.aspect = W / H; c.setViewOffset(W, H, port() ? 0 : -W * .13, port() ? H * .12 : 0, W, H); map.sky.stars.material.uniforms.uPx.value = r.getPixelRatio(); map.frame(dt, W, H, Infinity); r.setClearColor(0, 1); r.render(map.scene, c); pins.update(c, W, H, port() ? { maxY: H * .54 } : { minX: W * .36 });
      const leg = cm < .15 ? 0 : t < stops[1] * .55 ? 1 : t < stops[1] + (stops[2] - stops[1]) * .55 ? 2 : t < .985 ? 3 : 4; if (leg != map.leg) { map.leg = leg; legs.forEach((e, i) => { e.classList.toggle('on', i == leg); e.inert = i != leg }) } const m = cm < .15 ? '' : `${(Math.round(map.altitude('k2', t) / 10) * 10).toLocaleString('en-GB')} m`; if (m != map.say) alt.textContent = map.say = m; stars.tick(dt, 0, reduced);
    },
    look: (p, dt, now) => stand(false, dt, now), night: (p, dt, now) => stand(true, dt, now)
  };
  function stand(night, dt, now) {
    trail.line.visible = arc.visible = snow.visible = false; if (!S.drag) { S.yaw -= S.vx * Math.min(1, dt * 60); S.vx *= Math.exp(-dt * 5) } const y = yaw0 + (night ? reduced ? 0 : Math.sin(now / 26000) * .1 : S.yaw), t = night ? .27 : .13 + S.pitch, h = night ? 21.9 : S.hour; lens(cam, night ? 58 : 46, port() ? 40 : 0); shift(cam, 0, 0);
    cam.position.set(con.x, G(con.x, con.z, .03), con.z); cam.lookAt(look.set(con.x + Math.sin(y) * Math.cos(t), cam.position.y + Math.sin(t), con.z - Math.cos(y) * Math.cos(t))); light.set(h, 21); light.u.uMist.value = night ? .35 : .75 * smooth(9.5, 6, h) + .12; stars.tick(dt, y, reduced); world.frame(cam.position); r.setClearColor(0, 1); r.render(world.scene, cam); return !night;
  }
  const MOOD = { flight: AMBIENCE.baltoro, map: { wind: .45 }, night: { wind: .4, fire: .75 } };
  function tick(now) {
    requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (document.hidden) return; light.u.uTime.value = now / 1000; light.u.uSnow.value = 99; light.u.uAut.value = light.u.uSpr.value = 0;
    let best = 0, main = null, any = false, tag = false; for (const s of secs) { const b = s.el.getBoundingClientRect(), t = Math.max(0, b.top), e = Math.min(H, b.bottom); if (e - t < 1) continue; any = true; if (e - t > best) { best = e - t; main = s.sc } r.setScissor(0, H - e, W, e - t); const p = clamp(-b.top / Math.max(1, b.height - innerHeight)), show = draw[s.sc](p, dt, now, s.pin.getBoundingClientRect().top); if (s.sc == 'flight' || s.sc == 'look' || s.sc == 'night') { clip(labelBox, t, e); labels.update(cam, W, H, !!show); tag = true } if (s.sc == 'map') clip(mapBox, t, e) }
    if (labelBox.hidden == tag) labelBox.hidden = !tag; const onMap = secs.some(s => s.sc == 'map' && s.el.getBoundingClientRect().top < H && s.el.getBoundingClientRect().bottom > 0); if (mapBox.hidden == onMap) mapBox.hidden = !onMap; if (root.dataset.scene != main) { root.dataset.scene = main || '' } if (main && Math.floor(now / 500) != lit) { lit = Math.floor(now / 500); soundscape(main == 'look' ? forHour(AMBIENCE.baltoro, S.hour) : MOOD[main]) }
    if (open < 1 && frames > 3) { open = Math.min(1, open + dt / (seen || scrollY > 80 ? .8 : 2.9)); r.setScissor(0, 0, W, H); veil.draw(r, open < .5 ? 2 * open * open : 1 - (1 - open) ** 2 * 2, W / H); if (open > .1) root.classList.add('opened') } else if (frames <= 3) { r.setScissor(0, 0, W, H); veil.draw(r, 0, W / H) }
    if (any) q.tick(ms); if (++frames == 4) { root.classList.add('ready'); root.dataset.ready = 1; if (reduced) root.classList.add('opened') }
  }
  let seen = false; try { seen = !!sessionStorage.ksSeen; sessionStorage.ksSeen = 1 } catch { }      // the long opening plays once per visit
  requestAnimationFrame(tick); window.ksHome = { S, world, q, r, light, stars, get map() { return map }, get open() { return open }, set open(v) { open = v; root.classList.add('opened') } };
}
