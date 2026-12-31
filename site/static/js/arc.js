// The crescent from the logo, as a drawable path. Kept apart from the 3D code so ordinary pages stay light.
export const arcPoint = (t, k = 0) => { const a = Math.PI * (1 - t) * .8 + Math.PI * .1, w = Math.sin(t * Math.PI), r = 100 - k * 11 * (k < 0 ? 1 : w); return [100 + Math.cos(a) * r * 1.02, 104 - Math.sin(a) * r] };
export function arcPath() { const o = [], n = []; for (let i = 0; i <= 48; i++) { o.push(arcPoint(i / 48)); n.push(arcPoint(i / 48, 1)) } return 'M' + [...o, ...n.reverse()].map(p => p.map(v => v.toFixed(2)).join(' ')).join('L') + 'Z' }
