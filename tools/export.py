"""Makes the site folder again from the first website (the one with the Python server).

It only reads the first website: everything runs on a temporary copy, so nothing there can change.
Use it after you change prices, tours or texts in the first website. How to start it is in README.md.
"""
import base64, gzip, hashlib, json, os, re, shutil, sqlite3, sys, tempfile
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent; SITE = HERE.parent / "site"
FIRST = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent.parent / "KarakoramSky Claude").resolve()
MARK = "https://address.invalid"      # stands for the website's address while the pages are made; tools/address.mjs fills in the real one
NOT_NEEDED = {"js/admin.js", "js/pano.js", "css/admin.css", "css/offer.css"}      # only for the admin area, the offers and 360 photos
EMAIL_FIELDS = {"booking-request": ["reference", "name", "email", "whatsapp", "country", "trip", "length", "month", "first-day", "travellers", "children-under-12", "comfort", "walking", "also-needed", "message"],
                "question": ["reference", "name", "email", "whatsapp", "about", "trip", "message"],
                "tour-operator": ["reference", "name", "email", "whatsapp", "country", "month", "group-size", "message"]}

def swap(text: str, old: str, new: str, where: str) -> str:
    """Replaces one exact piece. It stops when the first website has changed there, so a change is never lost in silence."""
    if text.count(old) != 1: sys.exit(f"{where}: expected this once, found it {text.count(old)} times:\n  {old[:140]}")
    return text.replace(old, new)

def copy_of_first(tmp: Path) -> None:
    """The program, the pictures and the saved texts. Never the secret key, the mail settings or a booking."""
    shutil.copytree(FIRST / "app", tmp / "app", ignore=shutil.ignore_patterns("__pycache__", "*.br"))
    (tmp / "data").mkdir(); shutil.copytree(FIRST / "data/uploads", tmp / "data/uploads")
    a = sqlite3.connect(f"{(FIRST / 'data/karakoramsky.db').as_uri()}?mode=ro", uri=True); b = sqlite3.connect(tmp / "data/karakoramsky.db"); a.backup(b); a.close(); b.close()

def main() -> None:
    if not (FIRST / "app/main.py").is_file(): sys.exit(f"The first website is not in {FIRST}")
    sys.dont_write_bytecode = True
    tmp = Path(tempfile.mkdtemp(prefix="ks-export-"))
    try:
        copy_of_first(tmp)
        os.environ.update(KS_DATA_DIR=str(tmp / "data"), KS_SITE_URL=MARK, KS_SECRET_KEY="only-for-this-export", KS_ENV="development"); os.environ.pop("DATABASE_URL", None)
        sys.path.insert(0, str(tmp)); build(tmp)
    finally:
        try:
            from app.db import engine; engine.dispose()
        except Exception: pass
        shutil.rmtree(tmp, ignore_errors=True)

def build(tmp: Path) -> None:
    from fastapi.testclient import TestClient
    from app import catalogue as C, main as M, planning as P, web as W
    from app.content.journeys import SEASONS
    if SITE.exists(): shutil.rmtree(SITE)
    out = SITE / "static"; W_BASE = W.BASE
    def tidy(t: str) -> str: return re.sub(r' nonce="[^"]*"', "", t.replace(W_BASE, "/static").replace(MARK + "/", "/").replace(f'"{MARK}"', '"/"'))
    def save(path: str, text: str) -> None: p = SITE / path; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, "utf-8", newline="\n")

    # the pages
    with TestClient(M.app, base_url="http://127.0.0.1") as web:
        paths = re.findall(rf"<loc>{re.escape(MARK)}(.*?)</loc>", web.get("/sitemap.xml").text) + ["/tours/compare"]; pages = {}
        for p in paths:
            r = web.get(p); r.raise_for_status(); pages[p] = tidy(r.text)
        pages["/404"] = tidy(web.get("/this-page-is-not-there").text)
        now = {}; whole = M.good_now
        for m in range(1, 13):      # "Good to go in ..." on the home page, once for every month
            M.good_now = lambda cards, m=m: C.good_now(cards, date(2027, m, 1)); hit = re.search(r'<div class="now" id="now">.*?</ul></div>', tidy(web.get("/").text), re.S); now[m] = hit[0] if hit else ""
        M.good_now = whole
        cards = C.catalogue(); ui = W.templates.env.get_template("_parts.html").module
        see = {t["slug"]: t.get("see", []) for t in C.tours()} | {j["slug"]: j.get("highlights", []) for j in W.all_journeys()}
        keep = ("slug", "kind", "short", "title", "line", "url", "sig", "days", "months", "difficulty", "level", "region", "good", "possible", "spans", "tags", "usd")
        shot = lambda p: {k: p.get(k) for k in ("src", "small", "thumb", "set", "w", "h", "alt", "by", "own")} if p else None
        tours = [dict({k: c[k] for k in keep}, pic=shot(W.pic(c["hero"] or "")), cost=str(ui.cost(c)), see=see.get(c["slug"], [])[:4], outline=P.outline(c)) for c in cards]
        data = dict(tours=tours, levels=["", *(str(ui.level(n)) for n in range(1, 5))], sketch=str(ui.sketch()), seasons={s["key"]: [s["title"], s["text"]] for s in SEASONS})
        index = W.site_index(); names = {c["slug"]: c["title"] for c in cards}

    # small differences: what the server did is done in the browser, and enquiries travel by email
    guard = "if(location.search)document.documentElement.classList.add('asks')"
    head = lambda *js, wait=False: (f"<script>{guard}</script>\n" if wait else "") + "".join(f'<script type="module" src="/static/js/{j}.js"></script>\n' for j in js) + "</head>"
    own = {"/": head("page"), "/journeys": head("page"), "/tours": head("page", wait=True), "/plan": head("page", wait=True), "/book": head("page", wait=True), "/contact": head("page", wait=True), "/find": head("page", "find", wait=True), "/tours/compare": head("compare", wait=True)}
    for p, t in pages.items():
        if p in own or "<option>" in t and 'name="month"' in t: t = swap(t, "</head>", own.get(p) or head("page"), p)
        if p == "/contact": t = swap(t, "</main>", f'<script type="application/json" id="names">{json.dumps(names, ensure_ascii=False).replace("<", chr(92) + "u003c")}</script></main>', p)
        if p == "/privacy":
            t = swap(t, "When you send an enquiry we store what you type into the form: your name, country, contact details, travel wishes and message. A copy may come to us by email, so that we do not miss it.", "When you send an enquiry we receive what you type into the form by email: your name, country, contact details, travel wishes and message. Netlify, the company that hosts this website, delivers the form to us and keeps a copy in our account there.", p)
            t = swap(t, " A single essential cookie is used when our own staff sign in. We count how many people open each page, without cookies: only daily totals are saved, nothing about you.", " Tours you save, and what you have typed into a form but not sent, stay on your own device.", p)
        pages[p] = t
    for p, t in pages.items(): save("index.html" if p == "/" else p.lstrip("/") + ".html", t)

    # the files the pages use. The large 3D files stay packed, and world.js opens them
    for f in sorted((tmp / "app/static").rglob("*")):
        rel = f.relative_to(tmp / "app/static").as_posix()
        if not f.is_file() or f.suffix == ".gz" or rel in NOT_NEEDED: continue
        to = out / rel; to.parent.mkdir(parents=True, exist_ok=True); packed = Path(f"{f}.gz")
        if f.suffix == ".bin" and packed.is_file():
            if gzip.decompress(packed.read_bytes()) != f.read_bytes(): sys.exit(f"{rel}: its packed copy is out of date")
            shutil.copyfile(packed, to)
        else: shutil.copyfile(f, to)
    for name in sorted({m for t in pages.values() for m in re.findall(r"/media/([\w.-]+)", t)}): (SITE / "media").mkdir(exist_ok=True); shutil.copyfile(tmp / "data/uploads" / name, SITE / "media" / name)
    shutil.copyfile(out / "img/icon-192.png", SITE / "favicon.ico")
    for f in (HERE / "js").glob("*.js"): shutil.copyfile(f, out / "js" / f.name)
    small = lambda v: tidy(json.dumps(v, ensure_ascii=False, separators=(",", ":")))
    save("static/data/tours.js", "export default " + small(data) + "\n"); save("static/data/index.json", small(index)); save("static/data/now.json", small(now))

    def edit(rel: str, *pairs) -> None:
        p = out / rel; t = p.read_text("utf-8")
        for old, new in pairs: t = swap(t, old, new, rel)
        p.write_text(t, "utf-8", newline="\n")
    edit("js/site.js", ("fetch('/api/index')", "fetch('/static/data/index.json')"),
         ("short: c => parseInt(c.dataset.spans) || 1e9, long: c => -parseInt(c.dataset.spans) || 1e9", "short: c => low(c) || 1e9, long: c => -low(c) || 1e9"), ("found = $('[data-found]', f), clear = $('[data-clear]', f);", "found = $('[data-found]', f), clear = $('[data-clear]', f), low = c => Math.min(...c.dataset.spans.trim().split(' ').map(x => parseInt(x)));      // the shortest version of a tour"),
         ("f.elements.sort.value = ''; run() };", "f.elements.sort.value = ''; run() }; if (location.search) run(); root.classList.remove('asks');      // page.js has put the choices from the address into the form"))
    edit("js/world.js", ("/* ---------- loading ---------- */", "/* ---------- loading ---------- */\n// the large files are stored packed, and opened here\nconst unpack = async r => { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength)); return h[0] == 31 && h[1] == 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b };"),
         ("new Uint8Array(await r.arrayBuffer())", "new Uint8Array(await unpack(r))"), ("new Uint16Array(await (await fetch(`${BASE}${this.meta.slug}/trees.bin`)).arrayBuffer())", "new Uint16Array(await unpack(await fetch(`${BASE}${this.meta.slug}/trees.bin`)))"))
    edit("js/forms.js", ("// Booking, question and partner forms: remember what was typed, say what is missing, send it and confirm.\n", "// Booking, question and partner forms: remember what was typed, say what is missing, send it by email and confirm.\nimport { byHand, send } from './send.js';\n"),
         ("const r = await fetch('/api/enquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, kind, website: form.elements.website.value, page: location.pathname }) }), d = await r.json().catch(() => ({}));", "const r = await send({ ...body, kind, website: form.elements.website.value }, trip()), d = r.data;"),
         ("fail(r.status == 429 ? 'You have sent several messages in a short time. Please wait a few minutes and try again.' : marked ? 'Please look at the marked fields.' : Object.values(d.fields || {})[0] || 'This was not sent. Please try again in a moment.');", "fail(marked ? 'Please look at the marked fields.' : Object.values(d.fields)[0]);"),
         ("} catch { fail('This was not sent, because the connection dropped. What you typed is still here. Please try again.') }", "} catch { fail('This was not sent. What you typed is still here. Please try again, or send it yourself: '); err.append(...byHand({ ...body, kind }, trip())) }"),
         ("  function done(d, v) {", "  function trip() { const s = form.elements.journey, names = $('#names'); return !s?.value ? '' : s.tagName == 'SELECT' ? s.selectedOptions[0].textContent : names ? JSON.parse(names.textContent)[s.value] || '' : '' }\n  function done(d, v) {"))
    css = out / "css/site.css"; css.write_text(css.read_text("utf-8").rstrip() + "\n/* a page opened with choices in its address waits a moment, so it never shows the wrong list first */\n.asks :is(.shelf-of,[data-none],[data-found],[data-ticket],[data-suggestion],.sitemap,[data-compare]){visibility:hidden;animation:asked 0s 4s forwards}@keyframes asked{to{visibility:visible}}\n", "utf-8", newline="\n")

    # what the host needs: the forms it should listen for, safety headers, and an open door for search engines
    forms = "\n".join(f'<form name="{n}" method="post" data-netlify="true" netlify-honeypot="website" hidden><input type="hidden" name="subject" data-remove-prefix value="Karakoram Sky: {n} %{{submissionId}}">{"".join(f"<label>{f}<input name={chr(34)}{f}{chr(34)}></label>" if f != "message" else "<label>message<textarea name=\"message\"></textarea></label>" for f in fs)}<input name="website"></form>' for n, fs in EMAIL_FIELDS.items())
    save("email-forms.html", f'<!doctype html>\n<html lang="en-GB"><head><meta charset="utf-8"><title>Forms</title><meta name="robots" content="noindex"></head><body>\n<!-- Netlify reads this page when it publishes the website, and then accepts these forms. Visitors never see it. -->\n{forms}\n</body></html>\n')
    digest = base64.b64encode(hashlib.sha256(guard.encode()).digest()).decode()
    save("_headers", f"""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Strict-Transport-Security: max-age=31536000
  Permissions-Policy: camera=(), microphone=(), geolocation=(), xr-spatial-tracking=(self), gyroscope=(self), accelerometer=(self), magnetometer=(self), fullscreen=(self)
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-{digest}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'
""" + "".join(f"/static/{d}/*\n  Cache-Control: public, max-age={s}\n" for d, s in (("fonts", 31536000), ("photos", 2592000), ("img", 2592000), ("terrain", 2592000), ("vendor", 2592000))))
    save("robots.txt", "User-agent: *\nAllow: /\n")
    left = [p for p, t in pages.items() if MARK in t or W_BASE in t or "/admin" in t or "127.0.0.1" in t]
    if left: sys.exit(f"These pages still hold something from the server: {left}")
    print(f"{len(pages)} pages, {sum(1 for f in SITE.rglob('*') if f.is_file())} files, {sum(f.stat().st_size for f in SITE.rglob('*') if f.is_file()) / 1e6:.0f} MB")

if __name__ == "__main__": main()
