// The full-screen map page: choose a place or a journey, follow its trail, move the sun, change the season.
import { makeLight, makeRenderer, Quality, DECL, clamp, mix, canWebGL, off3d, offer3d, D2R } from './world.js';
import { RegionMap, Pins } from './map.js';
import { ArcSlider, reduced } from './view.js';
import { soundscape, forHour, AMBIENCE } from './sound.js';
let dockH = 200; new ResizeObserver(e => { dockH = e[0].target.offsetHeight }).observe(document.querySelector('.ex-dock'));      // how much of a phone screen the controls cover
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = $('#explore'), canvas = $('#view'), DATA = JSON.parse($('#map-data').textContent), Q = new URLSearchParams(location.search), HOUR = +Q.get('t') || 17.6;
const fail = m => { root.classList.add('failed'); $('#load-text').textContent = m };
if (off3d()) { fail(''); offer3d($('#load-text')) } else if (!canWebGL()) fail('This browser cannot show 3D. The journeys and places are listed on our other pages.'); else start().catch(e => { console.error(e); fail('The map did not load. Check your connection and reload the page.') });

async function start() {
  const light = makeLight(), r = makeRenderer(canvas), small = Math.min(screen.width, screen.height) < 700, q = new Quality(r, 1.5), map = await new RegionMap(light).load({ small, progress: p => root.style.setProperty('--load', p) });
  let W = 1, H = 1, hour = HOUR, season = 'summer', snow = 9.5, run = null, picked = null, idle = true, kf = 2.2; const card = $('#card'), alt = $('#card-alt'), arc = new ArcSlider($('#arc'), { value: hour, onChange: v => { hour = v; relight() } });
  const relight = () => { arc.decl = DECL[season]; light.set(hour, DECL[season]) }, SNOW = { spring: 3.9, summer: 9.5, autumn: 4.8, winter: 2.5 };
  const setSeason = s => { season = s; const u = light.u; u.uAut.value = s == 'autumn' ? 1 : 0; u.uSpr.value = s == 'spring' ? 1 : 0; $$('[data-season]').forEach(b => b.setAttribute('aria-pressed', b.dataset.season == s)); relight(); arc.draw() }; $$('[data-season]').forEach(b => b.onclick = () => setSeason(b.dataset.season)); setSeason(DECL[Q.get('s')] ? Q.get('s') : 'summer');
  const phone = () => innerWidth <= 820 && innerHeight > 500, home = () => W < H ? { x: 7.5, z: -1.2, d: 42, yaw: -60, pit: 54 } : { x: 1.2, z: .6, d: 34, yaw: 0, pit: 47 };
  function size() { W = innerWidth; H = innerHeight; r.setSize(W, H, false); map.cam.aspect = W / H; map.cam.setViewOffset(W, H, W > 900 && picked ? -W * .10 : 0, W > 900 ? H * .04 : phone() && picked ? clamp((card.offsetHeight - 110) / 2, 0, H * .22) : H * (picked ? .21 : .1), W, H); map.sky.stars.material.uniforms.uPx.value = r.getPixelRatio() } addEventListener('resize', size);
  const pins = new Pins($('#pins'), map, id => choose('place', id));

  function choose(kind, id, push = true) {
    picked = kind && [kind, id]; run = null; idle = false; $$('[data-pick]').forEach(b => b.setAttribute('aria-pressed', !!picked && b.dataset.pick == `${kind}:${id}`)); if (picked) { $('.ex-tabs').dispatchEvent(new CustomEvent('show', { detail: ['journey', 'tour', 'place'].indexOf(kind) })) } root.classList.toggle('picked', !!picked); if (push) history.replaceState(null, '', picked ? `?${kind}=${id}` : location.pathname); card.hidden = !picked; size(); if (picked) $(`[data-pick="${kind}:${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (!picked) { map.show(null); map.aim(home()); kf = 1.6; $('#caption').textContent = $('#caption').dataset.intro; return }
    const d = DATA[kind][id]; $('#card h2').textContent = d.name; $('#card-text').textContent = d.text; $('#card-when').textContent = d.when || ''; $('#card-facts').textContent = (d.facts || []).filter(Boolean).map(f => f + '.').join(' '); $('#card-more').hidden = !d.more; if (d.more) $('#card-more').href = d.more; const shot = $('#card-shot'), im = $('#card-shot img'); shot.hidden = !d.img; if (d.img) { im.src = d.img; im.alt = d.alt; $('#card-shot figcaption').textContent = d.by == 'Karakoram Sky' ? 'Our own photograph' : `Photo by ${d.by}` } const [a, b] = $$('#card a'); a.textContent = d.go; a.href = d.href; b.href = d.book; b.textContent = d.plan; alt.textContent = '';
    if (kind != 'place') {
      const me = picked, set = id => { if (picked != me) return; run = { id, t: 0, d, n: -1 }; map.show(id, 0); kf = 2.6 }; $('#replay').hidden = false; alt.textContent = 'Drawing the way';
      if (d.trip) map.trip(d.trip).then(set).catch(e => { console.error(e); if (map.trails[d.route]) set(d.route); else if (picked == me) alt.textContent = 'The line did not load. Check your connection and choose it again.' }); else set(d.route)
    } else { const s = map.spot(id); map.show(d.route || null, 1); map.aim({ x: s.v.x, z: s.v.z, d: W < H ? 9.5 : 7.2, yaw: d.yaw, pit: 34 }); kf = 1.7; $('#replay').hidden = true }
  }
  $$('[data-pick]').forEach(b => b.onclick = () => choose(...b.dataset.pick.split(':'))); $('#whole').onclick = $('#card-close').onclick = () => choose(null); $('#replay').onclick = () => picked && choose(...picked);
  function follow(dt) {   // the camera travels with the head of the trail, then draws back to show all of it
    const R = map.trails[run.id]; run.t = reduced ? 1 : Math.min(1.12, run.t + dt / clamp(R.len * .75, 9, R.quiet ? 26 : 17)); const t = Math.min(1, run.t), p = map.at(run.id, t), a = map.at(run.id, Math.max(0, t - .12)), b = map.at(run.id, Math.min(1, t + .12)); map.trails[run.id].prog = t;
    const say = v => `about ${(Math.round(v / 50) * 50).toLocaleString('en-GB')} m`, l = R.quiet ? map.leg(run.id, t) : null, part = l && run.d.stages[l.day] ? `Part ${l.day + 1} of ${run.d.stages.length}: ${run.d.stages[l.day]}` : ''; if (l && run.leg != l) { run.leg = l; alt.replaceChildren(Object.assign(document.createElement('b'), { textContent: part }), document.createElement('span')) } else if (!l && !alt.lastElementChild) alt.replaceChildren(document.createElement('span'));
    alt.lastElementChild.textContent = run.t >= 1.1 || reduced ? `The highest point on this line is ${say((R.top - .018) / map.Y * 1000)}` : say(map.altitude(run.id, t)).replace('a', 'A') + ' above sea level'; if (run.t >= 1.1 && l) alt.firstElementChild.textContent = '';
    if (run.t < 1.1 && !reduced) { let y = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) / D2R * .30; map.aim({ x: p[0], z: p[2], d: W < H ? 11 : 8.4, yaw: clamp(y, -38, 38), pit: 37 }) } else { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of R.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]) } map.aim({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, d: Math.max(7, Math.max((x1 - x0) * (W < H ? 2.6 : 1.45), (z1 - z0) * 1.9) + 2.5), yaw: 0, pit: 46 }); run = null; kf = 1.3 }
  }

  /* move: drag to pan, right-drag or twist to turn, wheel or pinch to zoom */
  const P = new Map(); let g0 = null; const lim = () => { const t = map.to; t.x = clamp(t.x, -20, 20); t.z = clamp(t.z, -11, 11); t.d = clamp(t.d, 3.2, 44); t.pit = clamp(t.pit, 16, 80); kf = 9; if (run) { map.trails[run.id].prog = 1; run = null } idle = false };
  const pan = (dx, dy) => { const k = map.now.d * .0011 * (900 / H), a = map.now.yaw * D2R, t = map.to; t.x -= (Math.cos(a) * dx + Math.sin(a) * dy * 1.3) * k; t.z -= (-Math.sin(a) * dx + Math.cos(a) * dy * 1.3) * k; lim() }, turn = (dx, dy) => { map.to.yaw -= dx * .22; map.to.pit += dy * .16; lim() }, zoom = k => { map.to.d *= k; lim() };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY, e.button == 2 || e.shiftKey]); g0 = null }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointermove', e => { const a = P.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; a[0] = e.clientX; a[1] = e.clientY; if (P.size == 1) return a[2] ? turn(dx, dy) : pan(dx, dy); const [p, s] = [...P.values()], d = Math.hypot(p[0] - s[0], p[1] - s[1]), w = Math.atan2(p[1] - s[1], p[0] - s[0]) / D2R; if (g0) { zoom(g0[0] / d); let t = w - g0[1]; if (t > 180) t -= 360; if (t < -180) t += 360; map.to.yaw += t } g0 = [d, w] });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { P.delete(e.pointerId); g0 = null }); canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0010)) }, { passive: false });
  addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (k) { pan(...k); e.preventDefault() } else if (e.key == '+' || e.key == '=') zoom(.85); else if (e.key == '-') zoom(1.18); else if (e.key == 'Escape') choose(null) });

  let last = performance.now(), n = 0, heard = 0; size(); map.jump(home());
  function tick(now) {
    requestAnimationFrame(tick); const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; light.u.uTime.value = now / 1000; snow = mix(snow, SNOW[season], 1 - Math.exp(-dt * 2)); light.u.uSnow.value = snow; if (run) follow(dt); if (idle && !reduced) map.to.yaw = home().yaw + Math.sin(now / 15000) * 7;
    map.frame(dt, W, H, kf); r.render(map.scene, map.cam); pins.update(map.cam, W, H, { minY: W > 820 ? 150 : 175, maxY: W > 820 ? H - 10 : phone() && picked ? H - card.offsetHeight - 30 : H - dockH - (picked ? 150 : -20), current: picked?.[0] == 'place' ? picked[1] : null }); q.tick(ms); root.dataset.ms = Math.round(ms); if (now - heard > 900) { heard = now; soundscape(forHour(picked?.[0] == 'place' ? AMBIENCE[picked[1]] : { wind: .45, river: .12, birds: 0, fire: 0 }, hour)) } if (++n == 3) { root.classList.add('ready'); root.dataset.ready = 1 }
  }
  requestAnimationFrame(tick); for (const k of ['journey', 'tour', 'place']) if (DATA[k][Q.get(k)]) choose(k, Q.get(k), false); if (Q.get('ui') == '0') root.classList.add('bare');
  window.ks = { map, light, r, q, choose, get run() { return run }, setHour: v => { hour = v; arc.value = v; relight() }, setSeason };
}
