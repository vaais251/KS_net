// The search page: /find?q=lakes. Without a question it stays the list of every page.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const q = (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 80), root = document.documentElement;
if (q) try {
  document.querySelector('#find-q').value = q; const items = await (await fetch('/static/data/index.json')).json(), ws = (q.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []).filter(w => w.length > 1), edge = w => new RegExp(`(?<![\\p{L}\\p{N}_])${w}`, 'u'), box = document.querySelector('.sitemap');
  const hits = !ws.length ? [] : items.map(i => { const t = i.t.toLowerCase(), r = `${i.s} ${i.w} ${i.k}`.toLowerCase(), n = ws.map(w => edge(w).test(t) ? 6 : edge(w).test(r) ? 2 : 0); return [n.every(Boolean) ? n.reduce((a, b) => a + b) : 0, i] }).filter(h => h[0]).sort((a, b) => b[0] - a[0]).map(h => h[1]);
  if (!hits.length) box.insertAdjacentHTML('beforebegin', `<p class="lead">Nothing here matches “${esc(q)}”. Try a place or a month, or <a href="/contact?about=${encodeURIComponent(q)}">ask us</a>.</p>`);
  box.innerHTML = [...new Set(hits.map(i => i.k))].sort().map(k => `<section><h2>${esc(k)}</h2><ul>${hits.filter(i => i.k == k).map(i => `<li><a href="${esc(i.u)}">${esc(i.t)}</a><small>${esc(i.s)}</small></li>`).join('')}</ul></section>`).join('');
} catch { }
root.classList.remove('asks');
