// Shows the website on your own computer: node tools/preview.mjs, then open http://localhost:8020
// It behaves like Netlify, but it sends no email: a test booking is only written in this window.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
const site = join(import.meta.dirname, '..', process.env.SITE_FOLDER || 'site'), port = +process.env.PORT || 8020;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const rules = []; for (const line of (await readFile(join(site, '_headers'), 'utf8')).split('\n')) if (/^\//.test(line)) rules.push([line.trim(), []]); else if (line.trim()) rules.at(-1)[1].push(line.trim().split(/: (.*)/s).slice(0, 2));
const forms = {}; for (const f of await readdir(site)) if (f.endsWith('.html')) for (const [, name, inside] of (await readFile(join(site, f), 'utf8')).matchAll(/<form name="([^"]+)"[^>]*data-netlify="true"[^>]*>(.*?)<\/form>/gs)) forms[name] = new Set([...inside.matchAll(/name="([^"]+)"/g)].map(m => m[1]));
export const received = [];
const file = async p => { for (const f of p.endsWith('/') ? [p + 'index.html', p.slice(0, -1) + '.html'] : extname(p) ? [p] : [p + '.html', p + '/index.html']) try { return [f, await readFile(join(site, normalize(f)))] } catch { } };
createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (q.method == 'POST') {
    let body = ''; for await (const c of q) body += c; const d = Object.fromEntries(new URLSearchParams(body)), known = forms[d['form-name']];
    if (path == '/__received') { r.end(JSON.stringify(received)); return } if (!known || process.env.FORMS == 'off') { r.writeHead(404).end('Not found'); return }
    const kept = Object.fromEntries(Object.entries(d).filter(([k]) => known.has(k))), lost = Object.keys(d).filter(k => k != 'form-name' && !known.has(k)); received.push({ form: d['form-name'], kept, lost }); console.log(`\n${d['form-name']}`, kept, lost.length ? `NOT LISTED IN email-forms.html: ${lost}` : ''); r.writeHead(200, { 'content-type': 'text/html' }).end('ok'); return;
  }
  const hit = path.startsWith('/_') ? null : await file(path), [name, data] = hit || ['404.html', await readFile(join(site, '404.html'))], type = TYPES[extname(name)] || 'application/octet-stream', head = { 'content-type': type, 'cache-control': 'public, max-age=0, must-revalidate' };
  for (const [at, list] of rules) if (at == '/*' || path.startsWith(at.slice(0, -1))) for (const [k, v] of list) if (k != 'Strict-Transport-Security') head[k.toLowerCase()] = v;
  const small = /text|json|javascript|xml/.test(type) && /gzip/.test(q.headers['accept-encoding'] || ''); if (small) head['content-encoding'] = 'gzip'; r.writeHead(hit ? 200 : 404, head).end(small ? gzipSync(data) : data);
}).listen(port, () => console.log(`Open http://localhost:${port}   (Ctrl + C stops it)`));
