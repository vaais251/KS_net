// The flight over the Baltoro, for the home page and the full-screen page: K2, Broad Peak, Gasherbrum IV, Mitre Peak, Concordia, and out over Gondogoro La.
import { clamp, mix } from './world.js';
const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
export function flightPath(meta) {
  const pk = Object.fromEntries(meta.peaks.map(p => [p.name, p])), k2 = pk.K2, bp = pk['Broad Peak'], g4 = pk['Gasherbrum IV'], mitre = pk['Mitre Peak'], con = meta.stops.find(s => s.id == 'concordia');
  /* one stop a line: position, look-at, field of view, hour, and the logo's arc in the sky */
  const K = [
    { p: [k2.x - .55, 6.15, k2.z + 15.6], l: [k2.x, 7.0, k2.z], f: 31, h: 5.42, a: 1 },
    { p: [k2.x - .3, 5.55, k2.z + 7.4], l: [k2.x + .1, 7.5, k2.z], f: 46, h: 6.0, a: 0 },
    { p: [k2.x - 2.6, 6.5, k2.z + 5.6], l: [bp.x, 6.9, bp.z], f: 48, h: 7.4, a: 0 },
    { p: [con.x + .9, 6.3, con.z - 2.2], l: [g4.x, 6.9, g4.z], f: 44, h: 8.6, a: 0 },
    { p: [con.x + .1, 6.0, con.z - 3.7], l: [mitre.x + .1, 5.5, mitre.z], f: 37, h: 9.1, a: 0 },
    { p: [con.x - 5.4, 7.3, con.z + 3.4], l: [con.x + 1.6, 5.1, con.z - 1.6], f: 50, h: 9.5, a: 0 },
    { p: [-1.75, 6.75, 15.3], l: [k2.x - .5, 6.5, k2.z], f: 40, h: 12, a: 0 }], n = K.length - 1;
  /* where the camera is at u, from 0 to 1. "begun" goes from 0 to 1 over the first four stops, for the sunrise, the mist and the snow */
  const at = u => { u = clamp(u, 0, 1) * n; const i = Math.min(n - 1, Math.floor(u)); let t = u - i; t = t * t * (3 - 2 * t) * .75 + t * .25; const k = [K[Math.max(0, i - 1)], K[i], K[i + 1], K[Math.min(n, i + 2)]], v = g => cat(g(k[0]), g(k[1]), g(k[2]), g(k[3]), t); return { p: [0, 1, 2].map(j => v(o => o.p[j])), l: [0, 1, 2].map(j => v(o => o.l[j])), f: v(o => o.f), h: mix(k[1].h, k[2].h, t), a: mix(k[1].a, k[2].a, clamp(t * 2.4)), begun: clamp(u / 4) } };
  return { at, n, k2, con };
}
