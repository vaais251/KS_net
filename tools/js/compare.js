// Saved tours side by side. The address says which: /tours/compare?t=one,two
import data from '../data/tours.js';
import { esc } from './suggest.js';
const by = new Map(data.tours.map(c => [c.slug, c])), picks = [...new Set((new URLSearchParams(location.search).get('t') || '').slice(0, 600).split(','))].filter(s => by.has(s)).slice(0, 6).map(s => by.get(s)), wrap = document.querySelector('[data-compare] .wrap');
if (picks.length) {
  const row = (name, f, attr = '') => `<tr${attr}><th scope="row">${name}</th>${picks.map(c => `<td>${f(c)}</td>`).join('')}</tr>`, h = wrap.querySelector('h1'); while (h.nextSibling) h.nextSibling.remove();
  h.insertAdjacentHTML('afterend', `<p class="lead">${picks.length > 1 ? 'Side by side, so the choice is easier.' : 'Save one more tour to compare the two.'} They are kept on this device only.</p>
<div class="versus" tabindex="0" role="region" aria-label="Comparison. Scroll sideways to see more."><table style="--n:${picks.length}"><thead><tr><td></td>${picks.map(c => `<th scope="col">${c.pic ? `<img src="${esc(c.pic.small)}" alt="" loading="lazy">` : ''}<a href="${esc(c.url)}">${esc(c.short)}</a></th>`).join('')}</tr></thead><tbody>
${row('Guide price', c => c.cost)}
${row('Length', c => esc(c.days || 'Your choice'))}
${row('Best months', c => esc(c.months))}
${row('Difficulty', c => `${esc(c.difficulty)} ${data.levels[c.level]}`)}
${row('Region', c => esc(c.region))}
${row('What you will see', c => `<ul>${c.see.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`)}
${row('<span class="hide">Next step</span>', c => `<a class="btn dark small" href="/book?tour=${c.slug}">Book this<span class="hide"> trip: ${esc(c.short)}</span></a><button type="button" class="link" data-save="${c.slug}" data-name="${esc(c.short)}" aria-pressed="true" hidden>Remove<span class="hide"> ${esc(c.short)}</span></button>`, ' class="acts"')}</tbody></table></div>
<p class="small-note">Guide prices per person. Yours is confirmed in writing before you book.</p><p class="row"><a class="btn line" href="/tours">Add another tour</a><a class="btn line" href="/plan">Help me choose</a></p>`);
}
document.documentElement.classList.remove('asks');
