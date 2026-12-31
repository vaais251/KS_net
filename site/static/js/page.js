// Runs before the other scripts. It keeps the months up to date, and puts the choices in a page's address into its form.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const today = new Date(), Q = new URLSearchParams(location.search), whole = (n, lo, hi) => { const v = Q.get(n) || ''; return /^\d{1,4}$/.test(v) && +v >= lo && +v <= hi ? +v : 0 }, words = n => (Q.get(n) || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 120);

/* booking months: this month and the next seventeen */
const soon = Array.from({ length: 18 }, (_, i) => { const m = today.getMonth() + i; return `${MONTHS[m % 12]} ${today.getFullYear() + Math.floor(m / 12)}` });
$$('select[name=month]').forEach(s => { if (/ \d{4}$/.test(s.options[1]?.text || '') && s.options[1].text != soon[0]) s.replaceChildren(s.options[0], ...soon.map(m => new Option(m))) });
/* where the planner starts: the next month of the main season */
const m0 = today.getMonth() + 1, start = m0 >= 3 && m0 <= 8 ? m0 + 1 : 6, plan = $('[data-planner]'); $$('[data-month-arc] select').forEach(s => { if (+s.value != start) { s.value = start; if (plan) plan.dataset.changed = 1 } });
/* "Good to go in ..." on the home page. In the last days of a month it already shows the next one */
{ const box = $('#now'), d = new Date(today); d.setDate(d.getDate() + 10); const m = d.getMonth() + 1; if (box && !$(`a[href="/tours?month=${m}"]`, box)) try { const html = (await (await fetch('/static/data/now.json')).json())[m]; if (html) box.outerHTML = html; else box.remove() } catch { } }

const tick = (f, name, values) => $$(`[name="${name}"]`, f).forEach(e => { e.checked = values.includes(e.value) }), has = (f, name, v) => [...(f.elements[name].options || f.elements[name])].some(e => e.value == v);
if (Q.size) {
  const tours = $('[data-tours]'), book = $('[data-book]'), ask = $('#names');
  if (tours) { const f = tours.elements, m = whole('month', 1, 12); for (const n of ['kind', 'days', 'sort']) if (has(tours, n, Q.get(n) || '')) f[n].value = Q.get(n) || ''; f.month.value = m || '' }
  if (plan) {
    const month = whole('month', 1, 12), walk = whole('walk', 1, 4), days = Q.get('days') || ''; if (month) $('#sun-month').value = month; tick(plan, 'walk', [String(walk || 2)]); tick(plan, 'days', [has(plan, 'days', days) ? days : '']);
    tick(plan, 'kind', Q.getAll('kind')); tick(plan, 'likes', Q.getAll('likes')); plan.dataset.changed = 1;
  }
  if (book) {
    const f = book.elements, set = (e, v) => { e.value = v; e.dataset.given = '' }, trips = $('#trips'), t = JSON.parse(trips.textContent), slug = Q.get('tour') || '', to = words('to'), m = whole('month', 1, 12), month = soon.includes(Q.get('month')) ? Q.get('month') : m && soon.find(x => x.startsWith(MONTHS[m - 1])), people = whole('people', 1, 200);
    if (slug in t && slug) set(f.journey, slug); if (to) { f.journey.dataset.given = ''; set(f.message, `I would like to visit ${to}.`); t[''].line = `A private trip to ${to}.`; trips.textContent = JSON.stringify(t) }
    if (month) set(f.month, month); if (people) set(f.travellers, people); $$('[name=comfort]', book).forEach(e => { if (e.value == Q.get('comfort')) { e.checked = true; e.dataset.given = '' } });
  }
  if (ask) {
    const f = $('[data-enquiry]').elements, slug = Q.get('tour') || '', name = JSON.parse(ask.textContent)[slug], about = name || words('about');
    if (name) { f.journey.value = slug; f.topic.selectedIndex = 1 } if (about) { f.message.value = `About ${about}: `; f.message.dataset.given = '' }
  }
}
if (!$('[data-tours],[data-planner],[data-compare],.finder-form')) root.classList.remove('asks');
