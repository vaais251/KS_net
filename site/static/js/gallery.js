// Gallery: a wheel of photographs along the sky arc of the logo, and a wall that shows one subject at a time.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wheel = $('[data-wheel]'), items = $$('a', wheel), say = $('[data-wheel-say]'), n = items.length; let at = 0, to = 0, v = 0, drag = null, now = -1, raf = 0;
wheel.classList.add('on');

function draw() {
  const W = wheel.clientWidth, w = items[0].offsetWidth, R = Math.max(W * .92, 620), step = (w * 1.12) / R;      // each photograph hangs from one great circle
  items.forEach((a, i) => { let d = i - at; d -= Math.round(d / n) * n; const t = d * step, far = Math.abs(d); a.style.transform = `translate(-50%,0) translate(${(Math.sin(t) * R).toFixed(1)}px,${((1 - Math.cos(t)) * R).toFixed(1)}px) rotate(${(t * 57.3).toFixed(2)}deg) scale(${Math.max(.8, 1 - far * .055).toFixed(3)})`; a.style.zIndex = 50 - Math.round(far); a.style.visibility = Math.abs(Math.sin(t) * R) > W * .5 + w || Math.abs(t) > 1.35 ? 'hidden' : ''; a.classList.toggle('mid', far < .5); a.tabIndex = -1; if (far < 1.6 && Math.abs(to - at) < .4 && !a.sharp) { a.sharp = true; const p = $('img', a); if (p.srcset) p.sizes = Math.round(w * 1.95) + 'px' } });      // small copies hang on the arc, a sharper one comes for those in front
  const m = ((Math.round(at) % n) + n) % n; if (m != now) { now = m; say.innerHTML = ''; const b = document.createElement('b'), d = $(`[data-ref="${items[m].dataset.open}"]`).dataset; b.textContent = d.caption; say.append(b, d.source ? ` Photo by ${d.by}` : ' Our own photograph') }
}
function tick() { raf = 0; if (!drag) { if (Math.abs(v) > .002) { at += v; v *= .93; to = Math.round(at) } else { v = 0; at += (to - at) * (calm ? 1 : .14) } } draw(); if (drag || v || Math.abs(to - at) > .001) go() } const go = () => raf ||= requestAnimationFrame(tick);
const turn = k => { v = 0; to = Math.round(to) + k; go() };
let moved = 0; wheel.addEventListener('pointerdown', e => { drag = { x: e.clientX, id: e.pointerId }; moved = 0; v = 0 });
addEventListener('pointermove', e => { if (!drag || e.pointerId != drag.id) return; const dx = e.clientX - drag.x; drag.x = e.clientX; moved += Math.abs(dx); v = -dx / (items[0].offsetWidth * 1.12); at += v; go() });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (!drag) return; drag = null; if (Math.abs(v) < .01) to = Math.round(at); go() });
wheel.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); if (moved > 8) return; const i = items.indexOf(a); if (i != now) { let d = i - Math.round(at); d -= Math.round(d / n) * n; turn(d); return } show(''); $(`[data-ref="${a.dataset.open}"]`).click() });
wheel.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); turn(d) } else if (e.key == 'Enter' && e.target == wheel) { show(''); $(`[data-ref="${items[now].dataset.open}"]`).click() } });
addEventListener('resize', draw); draw(); if (!calm) { at = -2.2; go() }      // it swings into place once

/* the wall */
const figs = $$('.wall figure'), show = k => { figs.forEach(f => f.hidden = !!k && f.dataset.activity != k); $$('[data-subject]').forEach(i => i.checked = i.value == k) };
$$('[data-subject]').forEach(i => i.onchange = () => { show(i.value); history.replaceState(null, '', i.value ? `#${i.value}` : location.pathname) }); if (location.hash) { const k = location.hash.slice(1); if ($$('[data-subject]').some(i => i.value == k)) show(k) }
