// Sends a booking or a question. Netlify receives the form and emails it to Karakoram Sky, so nothing is stored on this website.
const MAIL = 'karakoramsky@gmail.com', PHONE = '923488018973', MONTHS = 'January February March April May June July August September October November December'.split(' ');
const FORM = { booking: 'booking-request', question: 'question', operator: 'tour-operator' }, SUBJECT = { booking: 'Booking request', question: 'Question', operator: 'Tour operator' };
const HELLO = { booking: 'Hello Karakoram Sky, I sent a booking request on your website.', question: 'Hello Karakoram Sky, I sent you a question on your website.', operator: 'Hello Karakoram Sky, I am interested in ground support for my groups.' };
const day = v => { const [y, m, d] = v.split('-'); return `${+d} ${MONTHS[m - 1]} ${y}` }, wa = text => `https://wa.me/${PHONE}?text=${encodeURIComponent(text)}`, isWhole = v => /^\d+$/.test(v);

/* what does not look right, by the name of the field */
function check(b) {
  const bad = {}, n = b.travellers || '', c = b.children || ''; if (b.name.length < 2) bad.name = 'Tell us your name.';
  if (n && !(isWhole(n) && +n >= 1 && +n <= 200)) bad.travellers = 'Give a number from 1 to 200.'; if (c && !(isWhole(c) && +c <= 200)) bad.children = 'Give a number from 0 to 200.'; else if (+c > (+n || 0) && !bad.travellers) bad.children = 'This is more than the number of travellers.';
  if (b.start) { const d = new Date(b.start + 'T00:00'), far = (d - new Date().setHours(0, 0, 0, 0)) / 864e5; if (isNaN(d)) bad.start = 'Choose a day from the calendar.'; else if (far < -1 || far > 1100) bad.start = 'Choose a day in the next three years.' }
  if (b.kind == 'question' && b.message.length < 5) bad.message = 'Write your question here.'; if (b.whatsapp && !/^(\+|00)?\d{8,15}$/.test(b.whatsapp.replace(/[\s().\-]/g, ''))) bad.whatsapp = 'Use your full number with country code, for example +44 7700 900123.';
  if (b.email && !/^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(b.email)) bad.email = 'Check the email address, for example name@example.com.'; if (!b.email && !b.whatsapp) bad.email = 'Add a WhatsApp number or an email so we can reply.';
  return bad;
}
/* the same facts as a message, for WhatsApp or for the visitor's own email program */
function message(b, trip, ref, hello = HELLO[b.kind]) {
  const rows = [['Name', b.name], ['Country', b.country], ['Trip', trip], ['Length', b.version], ['Month', b.month], ['First day', b.start && day(b.start)], ['Travellers', b.travellers], ['Of these, under 12', +b.children || ''], ['Walking', b.fitness], ['Comfort', b.comfort], ['Also needed', b.needs], ['About', b.topic], ['Email', b.email], ['WhatsApp', ref ? '' : b.whatsapp]];
  return [hello, '', ...rows.filter(r => r[1]).map(r => r.join(': '))].join('\n') + (b.message ? `\n\n${b.message.slice(0, 1200)}` : '') + (ref ? `\n\nReference: ${ref}` : '');
}
const clean = body => { const b = { name: '', message: '' }; for (const k in body) b[k] = String(body[k]).trim(); if (b.whatsapp) b.whatsapp = b.whatsapp.replace(/[\s().\-]/g, ''); return b }, route = (b, trip) => b.kind == 'booking' && !b.journey ? 'My own route, please help me plan it' : trip;

export async function send(body, trip) {
  const b = clean(body), fields = check(b), ref = 'KS-' + [...crypto.getRandomValues(new Uint8Array(3))].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(), data = { ref, whatsapp_url: wa(message(b, trip = route(b, trip), ref)) };
  if (Object.keys(fields).length) return { ok: false, data: { fields } }; if (b.website) return { ok: true, data };      // only robots fill in the hidden field
  const mail = { 'form-name': FORM[b.kind], subject: `${SUBJECT[b.kind]} ${ref} from ${b.name}${trip ? `: ${trip}` : ''}`, reference: ref, name: b.name, email: b.email, whatsapp: b.whatsapp, country: b.country, trip, length: b.version, month: b.month, 'first-day': b.start && day(b.start), [b.kind == 'operator' ? 'group-size' : 'travellers']: b.travellers, 'children-under-12': +b.children || '', comfort: b.comfort, walking: b.fitness, 'also-needed': b.needs, about: b.topic, message: b.message };
  const r = await fetch('/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.entries(mail).filter(e => e[1])) }); if (!r.ok) throw new Error(`Not sent: ${r.status}`);
  return { ok: true, data };
}
/* when sending fails: two links that carry everything the visitor typed */
export function byHand(body, trip) {
  const b = clean(body), text = message(b, route(b, trip), '', 'Hello Karakoram Sky, this is from the form on your website.'), link = (t, href) => Object.assign(document.createElement('a'), { textContent: t, href, target: '_blank', rel: 'noopener' });
  return [link('by WhatsApp', wa(text)), ' or ', link('by email', `mailto:${MAIL}?subject=${encodeURIComponent(`${SUBJECT[b.kind]} from ${b.name}`)}&body=${encodeURIComponent(text)}`), '.'];
}
