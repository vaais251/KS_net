// The trip planner: every answer brings a fresh suggestion, and the address can be shared or kept.
import './sun.js';
import { show, suggest } from './suggest.js';
const $ = s => document.querySelector(s), form = $('[data-planner]'), box = $('[data-suggestion]'), bar = $('[data-plan-bar]'); let t;
const query = () => { const q = new URLSearchParams(new FormData(form)); if (!q.get('days')) q.delete('days'); return q };
const name = () => { const b = box.querySelector('[data-best]')?.dataset.best; $('[data-plan-bar] b').textContent = b || 'Nothing yet. See why' };
function paint() { const q = query(); box.innerHTML = show(suggest({ month: +q.get('month'), walk: +q.get('walk') || 2, want: q.getAll('kind'), days: q.get('days'), likes: q.getAll('likes') })); look() }
const run = () => { paint(); history.replaceState(null, '', `/plan?${query()}`) };
form.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160) }); form.addEventListener('submit', e => { e.preventDefault(); run() });
/* on a phone the answer waits below the questions, so its name stays in sight */
const eye = new IntersectionObserver(es => { const e = es.at(-1); bar.hidden = e.isIntersecting || e.boundingClientRect.top < 0 });
function look() { eye.disconnect(); eye.observe(box.querySelector('.match')); name() }
if (form.dataset.changed) paint(); else look();      // the page was opened with answers in its address, or in another month
document.documentElement.classList.remove('asks');
