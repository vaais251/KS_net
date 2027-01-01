// Shared 3D interface pieces: the sky-arc time slider and labels pinned to real summits.
import { T, clamp, sunAt } from './world.js';
import { arcPath, arcPoint } from './arc.js';
const NS = 'http://www.w3.org/2000/svg', el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e };
export const clock = h => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` };
export function lightName(h, decl = 21) { const e = sunAt(h, 35.8, decl).el; return e < -12 ? (h < 12 ? 'Before dawn' : 'Starlight') : e < -1 ? (h < 12 ? 'First light' : 'Dusk') : e < 7 ? (h < 12 ? 'Sunrise' : 'Sunset') : h < 10.5 ? 'Morning' : h < 15 ? 'Midday' : e < 28 ? 'Golden light' : 'Afternoon' }
export const FROM = 4, TO = 22.5;

export { arcPath, arcPoint };

export class ArcSlider {
  constructor(root, { value = 9, onChange }) {
    this.root = root; this.onChange = onChange; root.classList.add('arc'); const s = el('svg', { viewBox: '0 0 200 78', 'aria-hidden': 'true' }); el('path', { d: arcPath(), class: 'arc-band' }, s);
    this.glow = el('circle', { r: 15, class: 'arc-glow' }, s); this.sun = el('circle', { r: 6.5, class: 'arc-sun' }, s);
    this.input = Object.assign(document.createElement('input'), { type: 'range', min: FROM, max: TO, step: .05, value }); this.input.setAttribute('aria-label', 'Time of day. Drag the sun along the arc.');
    this.out = document.createElement('output'); root.append(s, this.input, this.out); this.input.addEventListener('input', () => { this.draw(); this.onChange?.(+this.input.value, true) }); this.draw();
  }
  get value() { return +this.input.value } set value(v) { this.input.value = v; this.draw() }
  draw() { const v = +this.input.value, t = (v - FROM) / (TO - FROM), x = Math.acos(clamp((.5 - t) * 2 * .951, -1, 1)) / Math.PI, p = arcPoint(clamp((x - .1) / .8), .5); for (const c of [this.sun, this.glow]) { c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]) } const n = lightName(v, this.decl); this.root.classList.toggle('moonlit', /Star|Before/.test(n)); this.out.innerHTML = `<b>${clock(v)}</b> ${n}`; this.input.setAttribute('aria-valuetext', `${clock(v)}, ${n}`) }
}

export class Labels {
  constructor(root, world) { this.root = root; this.w = world; this.items = []; this.i = 0; this.most = 99; this.clear = []; this.mute = () => false; this.top = 100; this.foot = 40; this.v = new T.Vector3() }
  add(list, kind, range = 90) { for (const p of list) { const d = document.createElement('div'); d.className = `label ${kind}`; d.innerHTML = '<span></span>'; d.firstChild.textContent = p.name; if (p.h) d.firstChild.insertAdjacentHTML('beforeend', `<small>${p.h.toLocaleString('en-GB')} m</small>`); this.root.append(d); this.items.push({ d, kind, x: p.x, z: p.z, y: this.w.heightAt(p.x, p.z) + (kind == 'peak' ? .03 : .02), range, half: Math.max(20, p.name.length * 4.6 + 8), seen: false, on: null }) } }
  update(cam, w, h, show = true) {
    const n = this.items.length; for (let k = 0; k < Math.min(3, n); k++) { const o = this.items[this.i++ % n]; o.seen = this.w.sees(cam.position, o.x, o.y + .06, o.z) }
    const used = [], c = this.clear; for (const o of this.items) {      // two names never touch: the one nearer the top of the list stays. `clear` holds what they stay away from: x, y, half its width, half its height.
      const v = this.v.set(o.x, o.y, o.z), dist = v.distanceTo(cam.position); v.project(cam); const x = (v.x * .5 + .5) * w, y = (-v.y * .5 + .5) * h; let on = show && !this.mute(o.kind) && o.seen && v.z < 1 && dist < o.range && dist > .12 && x > o.half && x < w - o.half && y > this.top && y < h - this.foot;
      if (on && (used.length >= this.most || c.some(b => Math.abs(b[0] - x) < b[2] + o.half && Math.abs(b[1] + 30 - y) < b[3] + 34) || used.some(u => Math.abs(u[0] - x) < u[2] + o.half + 6 && Math.abs(u[1] - y) < 42))) on = false; if (on) used.push([x, y, o.half]);
      if (on !== o.on) { o.d.classList.toggle('on', on); o.on = on } if (on) o.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }
}
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
