// Choose a month by dragging the sun along the logo's arc. Without JavaScript the plain list of months stays.
import { arcPath, arcPoint } from './arc.js';
const $ = (s, r = document) => r.querySelector(s), MONTHS = 'January February March April May June July August September October November December'.split(' '), SEASON = m => m > 2 && m < 6 ? 'Spring' : m > 5 && m < 9 ? 'Summer' : m > 8 && m < 11 ? 'Autumn' : 'Winter';
document.querySelectorAll('[data-month-arc]').forEach(host => {
  const now = $('select', host).value; host.innerHTML = `<svg viewBox="0 0 200 84" aria-hidden="true"><path class="arc-band" d="${arcPath()}"/>${MONTHS.map((m, i) => { const p = arcPoint((i + .5) / 12, -1.15); return `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}">${m[0]}</text>` }).join('')}<circle class="arc-glow" r="13"/><circle class="arc-sun" r="6"/></svg><input type="range" name="month" min="1" max="12" step="1" value="${now}" aria-label="Month of travel. Drag the sun through the year."><output></output>`;
  const inp = $('input', host), out = $('output', host), name = $('[data-month-name]', host.closest('form')), paint = () => { const p = arcPoint((inp.value - .5) / 12, .5); host.querySelectorAll('circle').forEach(c => { c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]) }); out.innerHTML = `<b>${MONTHS[inp.value - 1]}</b> ${SEASON(+inp.value)}`; inp.setAttribute('aria-valuetext', MONTHS[inp.value - 1]); if (name) name.textContent = MONTHS[inp.value - 1] };
  inp.addEventListener('input', paint); addEventListener('pageshow', paint); paint();
});
