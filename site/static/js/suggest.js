// The trip planner's thinking. It weighs every tour by the facts we publish about it, so it never invents a price, a date or a promise.
import data from '../data/tours.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), usd = n => 'US$' + n.toLocaleString('en-US');
export const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const LIKES = { cultural: 'Villages and culture', scenic: 'Lakes and big views', photography: 'Photography', quiet: 'Quiet valleys', family: 'Family comfort' }, LENGTHS = { few: [1, 4], week: [5, 9], two: [10, 16], long: [17, 99] };
const seasonOf = m => m > 2 && m < 6 ? 'spring' : m > 5 && m < 9 ? 'summer' : m == 9 || m == 10 ? 'autumn' : 'winter';

/* [6, 7, 8, 10] becomes "June to August and October" */
function span(months) {
  const have = new Set(months), runs = []; if (!have.size) return 'On request'; if (have.size == 12) return 'All year';
  for (let m = 1; m < 13; m++) if (have.has(m) && !have.has((m + 10) % 12 + 1)) { let e = m; while (have.has(e % 12 + 1)) e = e % 12 + 1; runs.push(e == m ? MONTHS[m - 1] : `${MONTHS[m - 1]} ${e == m % 12 + 1 ? 'and' : 'to'} ${MONTHS[e - 1]}`) }
  return runs.length == 1 ? runs[0] : runs.slice(0, -1).join(', ') + (runs.some(r => r.includes(' and ')) ? ', and ' : ' and ') + runs.at(-1);
}

export function suggest({ month, walk, want, days, likes }) {
  const name = MONTHS[month - 1], time = LENGTHS[days], pool = data.tours.filter(c => !want.length || want.includes(c.kind)), out = []; likes = Object.keys(LIKES).filter(k => likes.includes(k));
  for (const c of pool) {
    const season = c.good.includes(month) ? 'good' : c.possible.includes(month) ? 'possible' : 'closed', gap = c.level - walk, why = []; let score = 0, far = false, fit = true;
    if (season == 'good') { score += 3; why.push(`${name} is in the best season.`) } else if (season == 'possible') { score += 1; why.push(`${name} is at the edge of the season and depends on conditions.`) }
    if (gap <= 0) { score += 2 + Math.max(gap, -3) * .5; why.push('It suits the walking you are used to.') } else if (gap == 1) { score -= 1.5; why.push('It is a step up from the walking you are used to, so allow time to train.') }
    if (time && c.spans.length) {
      const lo = Math.min(...c.spans.map(s => s[0])); fit = c.spans.some(([a, b]) => a <= time[1] && b >= time[0]);
      if (fit) { score += 1.5; why.push('It fits the time you have.') } else if (lo > time[1]) { far = lo > time[1] * 1.5; score -= 2; why.push(`It usually takes ${c.days}, so we would have to shorten it.`) } else { score -= 1; why.push(`It takes ${c.days}, so you could join it to another trip.`) }
    }
    const hit = likes.filter(k => c.tags.includes(k)); score += hit.length + (likes.includes('family') ? (c.level == 1 ? .5 : 1 - c.level) : 0) + (c.sig ? .5 : 0); if (hit.length) why.push(`It matches what you like: ${hit.map(k => LIKES[k].toLowerCase()).join(', ')}.`);
    const verdict = season == 'closed' || gap > 1 || far ? 'no' : season == 'good' && gap <= 0 && fit ? 'good' : 'maybe'; if (verdict != 'no') out.push({ ...c, verdict, reasons: why, score });
  }
  out.sort((a, b) => (a.verdict != 'good') - (b.verdict != 'good') || b.score - a.score);
  return { name, month, best: out[0], others: out.slice(1, 5), when: span(pool.filter(c => c.level - walk <= 1).flatMap(c => c.good)), any: pool.some(c => c.level - walk <= 1 && c.good.length), season: data.seasons[seasonOf(month)] };
}

const photo = p => `<img src="${esc(p.src)}"${p.own ? '' : ` srcset="${esc(p.set)}" sizes="(max-width:900px) 78vw, 40vw" width="${p.w}" height="${p.h}"`} alt="${esc(p.alt)}" fetchpriority="high">`;
export function show(r) {
  const b = r.best, p = b?.pic, say = { good: `A good match for ${r.name}`, maybe: `Possible in ${r.name}, with conditions` }, li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  const main = b ? `<article class="match" id="match" data-best="${esc(b.short)}"><div class="match-pic">${p ? photo(p) + (p.own ? '' : `<small>Photo by ${esc(p.by)}</small>`) : data.sketch}</div>
  <div class="match-in"><p class="verdict ${b.verdict}">${say[b.verdict]}</p><h2>${esc(b.title)}</h2><p>${esc(b.line)}</p>
    <dl class="mini"><div><dt>Length</dt><dd>${esc(b.days)}</dd></div><div><dt>Best months</dt><dd>${esc(b.months)}</dd></div><div><dt>Difficulty</dt><dd>${esc(b.difficulty)} ${data.levels[b.level]}</dd></div></dl>
    <h3>Why we suggest it</h3><ul class="ticks">${li(b.reasons)}</ul>
    ${b.outline.length ? `<details><summary>How it could go</summary><ol>${li(b.outline)}</ol></details>` : ''}
    ${b.cost}<p class="row"><a class="btn dark" href="/book?tour=${b.slug}&amp;month=${r.month}">Book this trip</a><a class="btn line" href="${esc(b.url)}">Read about it</a>${b.sig ? `<a href="/map?journey=${b.slug}">See it on the map</a>` : ''}</p></div></article>`
    : `<article class="match none" id="match"><div class="match-in"><h2>${r.name} does not suit that</h2>${r.any ? `<p class="lead">The best months for what you chose are ${r.when}. Move the sun, or change the kind of trip or the length.</p>` : '<p class="lead">These trips need more walking experience. Choose another kind of trip, or tell us about yourself and we will plan something that fits.</p>'}<p class="row"><a class="btn dark" href="/book?month=${r.month}">Plan my own route</a><a class="btn line" href="/contact">Ask us</a></p></div></article>`;
  const more = r.others.map(o => `<li><a href="${esc(o.url)}">${o.pic ? `<img src="${esc(o.pic.thumb)}" alt="" width="100" height="80">` : `<i>${data.sketch}</i>`}<span><b>${esc(o.short)}</b>${esc(o.days)}${o.verdict == 'maybe' ? ', with conditions' : ''}</span>${o.usd ? `<em>From ${usd(o.usd)}</em>` : ''}</a></li>`).join('');
  return `${main}<div class="beside">${more ? `<h2 class="also">Also worth a look</h2><ul class="also-list">${more}</ul>` : ''}
<p class="season"><b>${esc(r.season[0])}.</b> ${esc(r.season[1])}</p><p class="small-note">Guide prices per person. Your route, what is included and your price are confirmed in writing.</p></div>`;
}
