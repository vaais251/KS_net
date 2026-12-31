// Runs on Netlify before each publish: it writes the website's real address into the pages (for search engines and shared links)
// and makes the sitemap. Without an address, for example on your own computer, it changes nothing.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
const site = join(import.meta.dirname, '..', process.env.SITE_FOLDER || 'site'), base = (process.env.URL || '').replace(/\/+$/, '');
if (!/^https?:\/\/[^/]+$/.test(base)) { console.log('No website address given, so the pages stay as they are.'); process.exit() }
const files = (await readdir(site, { recursive: true, withFileTypes: true })).filter(f => f.isFile() && f.name.endsWith('.html')).map(f => join(f.parentPath, f.name)), urls = [];
await Promise.all(files.map(async f => {
  const old = await readFile(f, 'utf8'), text = old
    .replace(/(<link rel="canonical" href="|<meta property="og:(?:url|image)" content=")\//g, `$1${base}/`)
    .replace(/<script type="application\/ld\+json">.*?<\/script>/gs, s => s.replace(/("(?:url|item|logo|image)": ?")\//g, `$1${base}/`));
  if (text != old) await writeFile(f, text);
  const at = text.match(/<link rel="canonical" href="([^"]+)"/); if (at) urls.push(at[1]);
}));
await writeFile(join(site, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.sort().map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`);
await writeFile(join(site, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
console.log(`${base}: ${files.length} pages checked, ${urls.length} in the sitemap (${relative(process.cwd(), site) || site}).`);
