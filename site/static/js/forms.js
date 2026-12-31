// Booking, question and partner forms: remember what was typed, say what is missing, send it by email and confirm.
import { byHand, send } from './send.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const nice = v => { const [y, m, d] = v.split('-'); return `${+d} ${MONTHS[m - 1]} ${y}` };

function form_(form) {
  const kind = form.elements.kind.value, key = 'draft:' + kind, keep = n => n != 'kind' && n != 'website', area = form.closest('[data-form-area]'), btn = $('.send .btn', form), err = $('.form-error', form), label = btn.textContent;
  const read = () => { const out = {}; for (const [n, v] of new FormData(form)) if (keep(n)) (out[n] ??= []).push(v); return out };
  try {   // what was typed earlier comes back, but never over something this link asked for
    const d = JSON.parse(sessionStorage[key] || '{}'), given = new Set($$('[data-given]', form).map(e => e.name)); form.draft = d;
    for (const n in d) if (keep(n) && !given.has(n)) for (const e of $$(`[name="${n}"]`, form)) { if (e.type == 'radio' || e.type == 'checkbox') e.checked = d[n].includes(e.value); else if (e.type != 'hidden') { e.value = d[n][0]; if (e.tagName == 'SELECT' && e.selectedIndex < 0) e.selectedIndex = 0 } }
  } catch { }
  const save = () => { try { sessionStorage[key] = JSON.stringify(read()) } catch { } }; form.addEventListener('input', save); form.addEventListener('change', save);
  const flag = (n, text) => { const e = form.elements[n]; if (!e?.closest) return false; const box = e.closest('label,.count'); e.setAttribute('aria-invalid', 'true'); const s = document.createElement('span'); s.className = 'hint'; s.id = `hint-${n}`; s.textContent = text; box.append(s); e.setAttribute('aria-describedby', s.id); return true };
  const clear = (e) => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); e.closest('label,.count')?.querySelector('.hint')?.remove() }; form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid')) clear(e.target) });
  const fail = text => { err.textContent = text; err.hidden = false; btn.disabled = false; btn.textContent = label; ($('[aria-invalid]', form) || err).scrollIntoView({ block: 'center' }); $('[aria-invalid]', form)?.focus({ preventScroll: true }) };

  form.addEventListener('submit', async e => {
    e.preventDefault(); if (btn.disabled) return; $$('[aria-invalid]', form).forEach(clear); err.hidden = true;
    const v = read(), one = n => (v[n]?.[0] || '').trim();      // the plain gaps are found here, before anything is sent
    let bad = false; const need = (n, t) => { bad = flag(n, t) || bad }; if (one('name').length < 2) need('name', 'Tell us your name.'); if (!one('email') && !one('whatsapp')) need('email', 'Add an email or a phone number, so we can reply.'); if (kind == 'question' && one('message').length < 5) need('message', 'Write your question here.');
    if (bad) return fail('Please look at the marked fields.');
    btn.disabled = true; btn.textContent = 'Sending'; const body = Object.fromEntries(Object.entries(v).map(([n, x]) => [n, x.join(', ')]));
    try {
      const r = await send({ ...body, kind, website: form.elements.website.value }, trip()), d = r.data;
      if (r.ok) { try { delete sessionStorage[key] } catch { } return done(d, v) }
      let marked = false; for (const n in d.fields || {}) marked = flag(n, d.fields[n]) || marked;
      fail(marked ? 'Please look at the marked fields.' : Object.values(d.fields)[0]);
    } catch { fail('This was not sent. What you typed is still here. Please try again, or send it yourself: '); err.append(...byHand({ ...body, kind }, trip())) }
  });

  function trip() { const s = form.elements.journey, names = $('#names'); return !s?.value ? '' : s.tagName == 'SELECT' ? s.selectedOptions[0].textContent : names ? JSON.parse(names.textContent)[s.value] || '' : '' }
  function done(d, v) {
    const t = $('template[data-sent]', area).content.firstElementChild.cloneNode(true), said = $('[data-said]', t), pick = $('select[name=journey]', form), n = +(v.travellers?.[0] || 0), c = +(v.children?.[0] || 0), row = (a, b) => { if (!b) return; const x = document.createElement('div'); x.innerHTML = '<dt></dt><dd></dd>'; x.firstChild.textContent = a; x.lastChild.textContent = b; said.append(x) };
    if (pick) row('Trip', pick.value ? pick.selectedOptions[0].textContent : 'Your own route'); row('Length', v.version?.[0]); row('First day', v.start?.[0] && nice(v.start[0])); if (!v.start?.[0]) row('Month', v.month?.[0]); if (kind != 'question') row('Travellers', n ? `${n}${c ? `, ${c} of them under 12` : ''}` : ''); row('We reply to', [v.email?.[0], v.whatsapp?.[0]].filter(Boolean).join(' or '));
    $('[data-ref]', t).textContent = d.ref; $('[data-wa]', t).href = d.whatsapp_url; const p = $('[data-print-sent]', t); if (p) p.onclick = () => print(); area.replaceChildren(t); document.body.classList.add('is-sent'); t.focus({ preventScroll: true }); scrollTo({ top: Math.max(0, area.getBoundingClientRect().top + scrollY - 130), behavior: 'instant' });
  }
}

/* the booking page: the card beside the form follows every choice */
function book(form) {
  const trips = JSON.parse($('#trips').textContent), card = $('[data-ticket]'), at = n => $(`[data-t="${n}"]`, card), f = form.elements, version = f.version, ask = $('[data-ask]'); let shown;
  f.start.min = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const paint = () => {
    const slug = f.journey.value, t = trips[slug] || trips[''], own = !trips[slug] || !slug;
    if (shown !== slug) {
      const wish = shown === undefined ? form.draft?.version?.[0] : ''; shown = slug; at('name').textContent = t.name; at('line').textContent = t.line; at('days').textContent = t.days || 'You decide'; at('price').textContent = t.price ? `From ${t.price} per person` : 'On request'; at('url').href = t.url || '/tours'; at('url').textContent = t.url ? 'Read about this trip' : 'Look at all tours';
      at('img').hidden = !t.img; if (t.img) { at('img').src = t.img; at('img').alt = t.alt } at('by').textContent = t.by ? `Photo by ${t.by}` : ''; if (ask) ask.href = slug ? `/contact?tour=${slug}` : '/contact';
      version.replaceChildren(version.options[0], ...(t.rows || []).map(([a, b]) => new Option(b ? `${a}, ${b}` : a))); version.closest('[data-version]').hidden = own || !(t.rows?.length > 1); version.value = [...version.options].some(o => o.value == wish) ? wish : '';
    }
    const i = version.selectedIndex - 1, r = i >= 0 && t.rows?.[i]; at('days').textContent = r ? r[1] || r[0] : t.days || 'You decide'; at('price').textContent = r ? (r[2] ? `From ${r[2]} per person` : 'On request') : t.price ? `From ${t.price} per person` : 'On request';
    const m = f.start.value ? +f.start.value.split('-')[1] : MONTHS.indexOf(f.month.value.split(' ')[0]) + 1, n = Math.max(1, +f.travellers.value || 1), c = Math.min(n, +f.children.value || 0), note = at('note');
    at('month').textContent = f.start.value ? nice(f.start.value) : f.month.value || t.when || 'You decide'; at('people').textContent = c ? `${n}, ${c} under 12` : n;
    const say = !m || own || !t.good ? '' : t.good.includes(m) ? `${MONTHS[m - 1]} is in the best season for this trip.` : t.possible.includes(m) ? `${MONTHS[m - 1]} is possible, with conditions. We check it with you.` : `${MONTHS[m - 1]} is outside the usual season, which is ${t.when}. Send it anyway, and we suggest a better month or another route.`;
    note.hidden = !say; note.textContent = say; note.classList.toggle('care', !!say && !t.good.includes(m));
  };
  f.start.addEventListener('change', () => { if (!f.start.value) return; const [y, m] = f.start.value.split('-'), want = `${MONTHS[m - 1]} ${y}`; f.month.value = [...f.month.options].some(o => o.value == want) ? want : '' });
  f.month.addEventListener('change', () => { if (f.start.value && f.month.value != `${MONTHS[f.start.value.split('-')[1] - 1]} ${f.start.value.slice(0, 4)}`) f.start.value = '' });
  $$('.stepper', form).forEach(s => { const i = $('input', s), by = d => { i.value = Math.min(+i.max, Math.max(+i.min, (+i.value || 0) + d)); i.dispatchEvent(new Event('input', { bubbles: true })) }; $('[data-less]', s).onclick = () => by(-1); $('[data-more]', s).onclick = () => by(1) });
  form.addEventListener('input', paint); form.addEventListener('change', paint); addEventListener('pageshow', paint); paint();
}
$$('[data-enquiry]').forEach(form_); $$('[data-book]').forEach(book);
