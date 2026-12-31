// The full-screen 3D explorer: fly over, stand in place, follow the trail, or step in with a VR headset.
import { T, World, makeLight, makeRenderer, makeSky, makeSnow, ShootingStars, Quality, DECL, clamp, mix, smooth, D2R, canWebGL, off3d, offer3d } from './world.js';
import { ArcSlider, Labels, reduced } from './view.js';
import { setupVR } from './vr.js';
import { soundscape, forHour, AMBIENCE } from './sound.js';
const $ = s => document.querySelector(s), root = $('#explore'), canvas = $('#view'), slug = root.dataset.place, Q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches;
const fail = m => { root.classList.add('failed'); $('#load-text').textContent = m };
if (off3d()) { fail(''); offer3d($('#load-text')) } else if (!canWebGL()) fail('This browser cannot show 3D. Try a recent version of Chrome, Edge, Safari or Firefox.'); else start().catch(e => { console.error(e); fail('The 3D view did not load. Check your connection and reload the page.') });

async function start() {
  const light = makeLight(), r = makeRenderer(canvas, { xr: true }), cam = new T.PerspectiveCamera(50, 1, .008, 220), rig = new T.Group(), world = new World(light), q = new Quality(r, touch ? 1.6 : 1.5); rig.add(cam);
  const small = Math.min(screen.width, screen.height) < 700; world.detail = small ? .7 : 1;
  await world.load(slug, { hi: !small && Q.get('q') != 'lo', aniso: Math.min(8, r.capabilities.getMaxAnisotropy()), progress: p => root.style.setProperty('--load', p) });
  const sky = makeSky(light), m = world.meta; const flakes = makeSnow(light, small ? 500 : 1100), stars = new ShootingStars(light); flakes.material.uniforms.uStick.value = 1; flakes.material.uniforms.uBox.value = .06; light.u.uMistY.value = { baltoro: 4.78, nanga: 3.0, hunza: 2.3, passu: 2.55, skardu: 2.3, deosai: 4.2, phander: 3.0 }[slug]; let heard = 0; world.scene.add(sky, rig, flakes); await world.trees(); for (const s of m.stops) if (['concordia', 'k2bc', 'npbc'].includes(s.id)) world.camp(s, 'tent'); else if (s.id == 'meadow') world.camp(s, 'hut');
  const labels = new Labels($('#labels'), world); labels.add(m.peaks, 'peak'); labels.add(m.sites, 'site', 16);

  /* time and season */
  let hour = +Q.get('t') || 7.2, season = Q.get('s') || 'summer'; const arc = new ArcSlider($('#arc'), { value: hour, onChange: v => { hour = v; relight() } });
  const SNOW = { spring: 3.7, summer: 99, autumn: 4.6, winter: 2.35 }; let snow = SNOW[season];
  function relight() { arc.decl = DECL[season]; light.set(hour, DECL[season]) }
  function setSeason(s) { season = s; const u = light.u; u.uAut.value = s == 'autumn' ? 1 : s == 'winter' ? .35 : 0; u.uSpr.value = s == 'spring' ? 1 : 0; document.querySelectorAll('[data-season]').forEach(b => b.setAttribute('aria-pressed', b.dataset.season == s)); relight(); arc.draw() }
  document.querySelectorAll('[data-season]').forEach(b => b.onclick = () => setSeason(b.dataset.season)); setSeason(season);

  /* camera states */
  const V = (x, y, z) => new T.Vector3(x, y, z), S = { mode: 'fly', yaw: 0, pitch: 0, fov: 50, target: V(), az: 0, pol: 1, rad: 10, pos: V(), t: 0, play: false }; let trans = null, stop = null, walk = 0;
  const main = m.stops[0], key = m.peaks[0], ground = (x, z, e = 0) => world.heightAt(x, z) + e;
  const home = { baltoro: [[2.6, -5.5], 13, 196, 66], nanga: [[.4, 1.5], 17, 356, 66], hunza: [[1, -1], 24, 200, 60], passu: [[1.2, -2], 13, 196, 66], skardu: [[0, 1], 19, 190, 62], deosai: [[-3.4, .5], 10, 110, 70], phander: [[-.2, -.2], 9, 100, 66] }[slug];
  const dirOf = (y, p) => V(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  function pose() {
    if (S.mode == 'fly') { const p = V(S.target.x + Math.sin(S.az) * Math.sin(S.pol) * S.rad, S.target.y + Math.cos(S.pol) * S.rad, S.target.z + Math.cos(S.az) * Math.sin(S.pol) * S.rad); p.y = Math.max(p.y, ground(p.x, p.z, .15)); return { p, d: S.target.clone().sub(p).normalize(), f: 50 } }
    if (S.mode == 'stand') return { p: V(S.pos.x, ground(S.pos.x, S.pos.z, S.eye), S.pos.z), d: dirOf(S.yaw, S.pitch), f: S.fov };
    const R = S.route, at = d => { d = clamp(d, 0, R.length); let i = 1; while (i < R.points.length - 1 && R.points[i].d < d) i++; const a = R.points[i - 1], b = R.points[i], t = clamp((d - a.d) / (b.d - a.d || 1)); return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) } }, k = S.t * R.length, a = at(k), avg = (o, w) => { let x = 0, z = 0; for (let i = -3; i <= 3; i++) { const p = at(k + o + i * w); x += p.x / 7; z += p.z / 7 } return { x, z } }, back = avg(-1.5, .35), f = avg(1.8, .4); let y = 0; for (let i = -2; i <= 2; i++) y = Math.max(y, ground(back.x + i * .12, back.z, .42)); S.here = a; S.cy = S.cy ? mix(S.cy, Math.max(y, a.y + .45), .06) : y;
    const base = V(f.x - back.x, ground(f.x, f.z) + .28 - S.cy, f.z - back.z).normalize(), yaw = Math.atan2(base.x, -base.z) + S.yaw, pit = Math.asin(clamp(base.y, -1, 1)) + S.pitch; return { p: V(back.x, S.cy, back.z), d: dirOf(yaw, clamp(pit, -1.2, 1.2)), f: 55 };
  }
  const cur = { p: V(), d: V(0, 0, -1), f: 50 }, look = V();
  function go(change, secs = 2.8) { const from = { p: cur.p.clone(), d: cur.d.clone(), f: cur.f }; change(); trans = reduced ? null : { from, t: 0, secs }; update() }
  function overview() { go(() => { S.mode = 'fly'; stop = null; S.target.set(home[0][0], ground(home[0][0], home[0][1]) + (slug == 'baltoro' || slug == 'nanga' ? .9 : .2), home[0][1]); S.rad = home[1]; S.az = home[2] * D2R + Math.PI; S.pol = home[3] * D2R }) }
  function stand(s) { go(() => { S.mode = 'stand'; stop = s; S.pos.set(s.x, 0, s.z); S.eye = s.eye * .6; const y0 = ground(s.x, s.z, S.eye), d = Math.hypot(s.lx - s.x, s.lz - s.z); S.yaw = Math.atan2(s.lx - s.x, -(s.lz - s.z)); S.pitch = clamp(Math.atan(((s.ly ?? ground(s.lx, s.lz)) - y0) / d) * .62, -.35, .5); S.fov = innerWidth < innerHeight ? 72 : 58 }) }
  function trail(id) { const R = world.route(id); if (!R) return; go(() => { S.mode = 'trail'; stop = null; S.route = R; S.t = 0; S.cy = 0; S.yaw = S.pitch = 0; S.play = !reduced }); drawProfile(R) }
  function update() {
    root.dataset.mode = S.mode; document.querySelectorAll('[data-stop]').forEach(b => b.setAttribute('aria-pressed', b.dataset.stop == stop?.id)); document.querySelectorAll('[data-trail]').forEach(b => b.setAttribute('aria-pressed', S.mode == 'trail' && world.routes[b.dataset.trail] == S.route)); $('#overview').setAttribute('aria-pressed', S.mode == 'fly'); $('#caption').textContent = stop ? stop.text : S.mode == 'trail' ? 'Approximate line, for orientation only. Not for navigation.' : $('#caption').dataset.intro; for (const k in world.routes) world.routes[k].line.visible = S.mode == 'trail' ? world.routes[k] == S.route : S.mode == 'fly' && k != 'gondogoro'; $('#play').textContent = S.play ? 'Pause' : 'Play';
  }
  function drawProfile(R) { const lo = Math.min(...R.points.map(p => p.y)), hi = Math.max(...R.points.map(p => p.y)), X = d => (d / R.length * 300).toFixed(1), Y = y => (52 - (y - lo) / (hi - lo) * 44).toFixed(1); $('#profile path').setAttribute('d', 'M0 60L' + R.points.map(p => `${X(p.d)} ${Y(p.y)}`).join('L') + 'L300 60Z'); R.Y = Y }

  document.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => stand(m.stops.find(s => s.id == b.dataset.stop))); document.querySelectorAll('[data-trail]').forEach(b => b.onclick = () => trail(b.dataset.trail)); $('#overview').onclick = overview; $('#play').onclick = () => { S.play = !S.play; if (S.t >= 1) S.t = 0; update() };
  $('#scrub').oninput = e => { S.t = +e.target.value; S.play = false; S.cy = 0; update() };

  /* pointer, wheel, keys */
  const P = new Map(); let pinch = 0, vx = 0, vy = 0; const turn = (dx, dy) => { const k = S.mode == 'fly' ? .0042 : .0026 * (cur.f / 55); if (S.mode == 'fly') { S.az -= dx * k; S.pol = clamp(S.pol - dy * k, .12, 1.5) } else { S.yaw -= dx * k; S.pitch = clamp(S.pitch + dy * k, -1.2, 1.35) } }, zoom = k => { if (S.mode == 'fly') S.rad = clamp(S.rad * k, 1.2, 46); else if (S.mode == 'stand') S.fov = clamp(S.fov * k, 14, 82) };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); vx = vy = 0; pinch = 0; root.classList.add('touched') });
  canvas.addEventListener('pointermove', e => { const a = P.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size == 1) { turn(dx, dy); vx = dx; vy = dy } else { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) zoom(pinch / d); pinch = d } });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { P.delete(e.pointerId); pinch = 0 }); canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0011)) }, { passive: false });
  const keys = new Set(); addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !/^(Arrow|Key[WASD])/.test(e.code)) return; keys.add(e.code); if (e.target.tagName != 'BUTTON') e.preventDefault() }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const fw = $('#walk'); fw.addEventListener('pointerdown', () => walk = 1); for (const t of ['pointerup', 'pointerleave', 'pointercancel']) fw.addEventListener(t, () => walk = 0); fw.addEventListener('contextmenu', e => e.preventDefault());

  /* phone look-around */
  const gyro = { on: false, q: new T.Quaternion(), off: 0, first: true }, lookBtn = $('#phone-look'); if (touch && 'DeviceOrientationEvent' in window) lookBtn.hidden = false;
  const eul = new T.Euler(), q0 = new T.Quaternion(), q1 = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), zz = V(0, 0, 1);
  const onTilt = e => { if (e.alpha == null) return; gyro.live = true; eul.set(e.beta * D2R, e.alpha * D2R, -e.gamma * D2R, 'YXZ'); gyro.q.setFromEuler(eul).multiply(q1).multiply(q0.setFromAxisAngle(zz, -(screen.orientation?.angle || 0) * D2R)); if (gyro.first) { const d = V(0, 0, -1).applyQuaternion(gyro.q); gyro.off = S.yaw - Math.atan2(d.x, -d.z); gyro.first = false } };
  lookBtn.onclick = async () => { if (gyro.on) { gyro.on = false; removeEventListener('deviceorientation', onTilt); lookBtn.setAttribute('aria-pressed', 'false'); return } try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() != 'granted') throw 0; if (S.mode != 'stand') stand(main); gyro.first = true; gyro.live = false; gyro.on = true; addEventListener('deviceorientation', onTilt); lookBtn.setAttribute('aria-pressed', 'true'); $('#caption').textContent = 'Hold your phone up and turn around.'; setTimeout(() => { if (gyro.on && !gyro.live) $('#caption').textContent = 'No motion signal from this phone. Motion sensors need a secure (https) page and permission. You can still drag to look.' }, 1500) } catch { $('#caption').textContent = 'Motion access was not allowed. You can still drag to look around.' } };

  const vr = setupVR({ r, rig, cam, world, light, labels, stops: m.stops, start: () => stop || main, getHour: () => hour, setHour: v => { hour = v; arc.value = v; relight() }, onEnd: () => { size(); } });
  function size() { const w = innerWidth, h = innerHeight; labels.top = w > 820 ? 150 : 195; labels.foot = w > 820 ? 40 : document.querySelector('.ex-dock').offsetHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); sky.stars.material.uniforms.uPx.value = r.getPixelRatio() * (small ? 1 : 1.15) } addEventListener('resize', () => { if (!r.xr.isPresenting) size() }); size();
  $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.(); if (!root.requestFullscreen) $('#full').hidden = true; document.addEventListener('fullscreenchange', () => $('#full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen');
  /* about this place: its story, its summits, and what to read next */
  const drawer = $('#drawer'), about = $('#about'), side = v => { drawer.hidden = !v; about.setAttribute('aria-expanded', v); root.classList.toggle('reading', v); if (v) drawer.scrollTop = 0 }; about.onclick = () => side(drawer.hidden); $('#drawer-close').onclick = () => { side(false); about.focus() }; addEventListener('keydown', e => { if (e.key == 'Escape' && !drawer.hidden) { side(false); about.focus() } });
  function visit(name) { const p = m.peaks.find(p => p.name == name); if (!p) return; go(() => { S.mode = 'fly'; stop = null; const h = ground(p.x, p.z); S.target.set(p.x, h - .35, p.z); S.rad = 5.2; S.pol = 1.28; let best = -1; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, x = p.x + Math.sin(a) * 5, z = p.z + Math.cos(a) * 5, L = m.size / 2 - 1; if (Math.abs(x) > L || Math.abs(z) > L) continue; const v = h - ground(x, z) - .02 * Math.abs(i - 12); if (v > best) { best = v; S.az = a } } }, 3.4); $('#caption').textContent = `${p.name}, ${p.h.toLocaleString('en-GB')} m`; if (innerWidth <= 820) side(false) }
  document.querySelectorAll('[data-peak]').forEach(b => { if (!m.peaks.some(p => p.name == b.dataset.peak)) b.closest('li').hidden = true; b.onclick = () => visit(b.dataset.peak) });

  let last = performance.now(), up = V(0, 1, 0), idle = 0;
  function tick(now) {
    const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; light.u.uTime.value = now / 1000; snow = mix(snow, Math.min(SNOW[season], 9.5), 1 - Math.exp(-dt * 2.2)); light.u.uSnow.value = snow;
    light.u.uMist.value = .16 + .6 * smooth(10, 5.8, hour) * smooth(3.5, 5.2, hour) + .12 * light.u.uNight.value; flakes.visible = !reduced && S.mode != 'fly' && !r.xr.isPresenting && (season == 'winter' || season == 'spring'); flakes.material.uniforms.uAmt.value = season == 'winter' ? .85 : .16; stars.tick(dt, S.mode == 'fly' ? S.az + Math.PI : S.yaw, reduced); if (now - heard > 900) { heard = now; soundscape(forHour(AMBIENCE[slug], hour)) }
    if (r.xr.isPresenting) { vr.frame(dt); world.frame(vr.eye()); r.render(world.scene, cam); return }
    if (!P.size) { if (Math.abs(vx) + Math.abs(vy) > .1) { turn(vx, vy); const k = Math.exp(-dt * 4.5); vx *= k; vy *= k } else if (S.mode == 'fly' && !reduced && !root.classList.contains('touched')) S.az += dt * .018 }
    const K = c => keys.has(c), mv = (K('ArrowUp') || K('KeyW') ? 1 : 0) - (K('ArrowDown') || K('KeyS') ? 1 : 0) + walk, sd = (K('ArrowRight') || K('KeyD') ? 1 : 0) - (K('ArrowLeft') || K('KeyA') ? 1 : 0);
    if (S.mode == 'stand' && (mv || sd)) { const L = m.size / 2 - .6; S.pos.x = clamp(S.pos.x + (Math.sin(S.yaw) * mv + Math.cos(S.yaw) * sd) * dt * .42, -L, L); S.pos.z = clamp(S.pos.z + (-Math.cos(S.yaw) * mv + Math.sin(S.yaw) * sd) * dt * .42, -L, L) } else if (S.mode == 'fly') { if (sd) S.az += sd * dt * .8; if (mv) S.rad = clamp(S.rad * (1 - mv * dt * .7), 1.2, 46) }
    if (S.mode == 'trail') { if (S.play && !trans) { S.t = Math.min(1, S.t + dt * Math.max(.0085, .55 / S.route.length)); if (S.t >= 1) { S.play = false; update() } $('#scrub').value = S.t } }
    if (gyro.on && gyro.live && S.mode == 'stand') { const d = V(0, 0, -1).applyQuaternion(gyro.q); S.yaw = Math.atan2(d.x, -d.z) + gyro.off; S.pitch = Math.asin(clamp(d.y, -1, 1)) }
    const g = pose(); if (trans) { trans.t += dt / trans.secs; const t = trans.t >= 1 ? 1 : trans.t * trans.t * (3 - 2 * trans.t), f = trans.from, dist = f.p.distanceTo(g.p), p = f.p.clone().lerp(g.p, t); p.y += Math.sin(t * Math.PI) * Math.min(1.6, dist * .14); p.y = Math.max(p.y, ground(p.x, p.z, mix(.12, .02, t * t))); if (t == 1) trans = null; else g.p.copy(p); g.d = f.d.clone().lerp(g.d, smooth(0, .92, t)).normalize(); g.f = mix(f.f, g.f, t) }
    cur.p.copy(g.p); cur.d.copy(g.d); cur.f = g.f; cam.position.copy(g.p); if (Math.abs(cam.fov - g.f) > .01) { cam.fov = g.f; cam.updateProjectionMatrix() } cam.up.copy(up); cam.lookAt(look.copy(g.p).add(g.d)); if (gyro.on && gyro.live && S.mode == 'stand' && !trans) cam.quaternion.copy(gyro.q).premultiply(q0.setFromAxisAngle(up, -gyro.off));
    if (S.mode == 'trail' && S.here) { const n = Math.round(S.here.y * 1000 - 35), t = $('#alt'); if (n != S.n) { S.n = n; t.textContent = `About ${(Math.round(n / 10) * 10).toLocaleString('en-GB')} m above sea level`; const d = $('#profile circle'); d.setAttribute('cx', S.t * 300); d.setAttribute('cy', S.route.Y(S.here.y)) } }
    world.frame(cam.position); r.render(world.scene, cam); labels.update(cam, innerWidth, innerHeight, !trans); q.tick(ms); root.dataset.ms = Math.round(ms); if (++idle == 3) { root.classList.add('ready'); root.dataset.ready = '1' }
  }
  overview(); trans = null; for (const id in m.routes) if (id != 'broadpeak' && id != 'gondogoro') world.route(id); update(); r.setAnimationLoop(tick);
  const want = Q.get('stop'); if (want) { const s = m.stops.find(s => s.id == want); if (s) { stand(s); trans = null } } if (Q.get('trail')) { trail(Q.get('trail')); trans = null; if (Q.get('at')) { S.t = +Q.get('at'); S.play = false } }
  if (Q.get('ui') == '0') root.classList.add('bare'); window.ks = { S, world, light, cam, r, stand, trail, overview, visit, setSeason, vr, q, setHour: v => { hour = v; arc.value = v; relight() } };
}
