import { Rng } from '../sim/rng.ts';

export interface Mesh { data: Float32Array; index: Uint32Array; stride: number[] }

/** Riet: naast de visser, of als pol van 2,4 meter breed voor de rietkraag rondom (`clump`). */
export function reeds(seed = 5, clump = false): Mesh {
  const r = new Rng(seed), v: number[] = [], ix: number[] = [];
  const strip = (pts: number[][], width: (t: number) => number, dir: number[], kind: number, id: number) => {
    const s = v.length / 7;
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1), w = width(t);
      for (const e of [-1, 1]) v.push(p[0] + dir[0] * w * e, p[1] + dir[1] * w * e, p[2] + dir[2] * w * e, kind, e, kind === 1 ? t : 0, id);
      if (i) ix.push(s + 2 * i - 2, s + 2 * i - 1, s + 2 * i, s + 2 * i - 1, s + 2 * i + 1, s + 2 * i);
    });
  };
  for (let n = 0; n < (clump ? 78 : 190); n++) {
    const left = n % 5 < 3, z = r.range(1.7, 4.6), edge = 0.36 * z + 0.02;
    const x = clump ? r.range(-1.2, 1.2) : (left ? -1 : 1) * (edge + Math.pow(r.next(), 1.4) * 1.5), H = r.range(clump ? 1.5 : 1.15, clump ? 2.5 : 2.35) * (left || clump ? 1 : 0.82), id = r.next();
    const lx = r.range(-0.16, 0.16), lz = r.range(-0.1, 0.1);
    const at = (t: number) => [x + lx * t * t * H, -0.15 + t * (H + 0.15), z + lz * t * t * H];
    strip(Array.from({ length: 7 }, (_, i) => at(i / 6)), t => (clump ? 0.0085 : 0.0046) * (1 - 0.55 * t), [1, 0, 0], 0, id);
    const leaves = 5 + Math.floor(r.next() * 4);
    for (let l = 0; l < leaves; l++) {
      const b = at(0.22 + (0.7 * l) / leaves + r.range(0, 0.05)), a = r.range(0, 6.28), len = r.range(0.28, 0.6), up = r.range(0.5, 1.15), droop = r.range(0.5, 1.5);
      const pts = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [b[0] + Math.cos(a) * len * t * 0.85, b[1] + len * (up * t - droop * t * t), b[2] + Math.sin(a) * len * t * 0.6]; });
      strip(pts, t => (clump ? 0.016 : 0.0125) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.7) + 0.0006, [-Math.sin(a) * 0.75, 0.55, Math.cos(a) * 0.5], 1, r.next());
    }
    if (r.next() < 0.62) {
      const top = at(1);
      for (let l = 0; l < 26; l++) {
        const h = l / 26, a = r.range(0, 6.28), len = r.range(0.05, 0.13) * (1.15 - h), y = top[1] - 0.03 + 0.24 * h, sw = 0.09 * h * h * (lx > 0 ? 1 : -1);
        strip([0, 1, 2, 3].map(i => { const t = i / 3; return [top[0] + sw + Math.cos(a) * len * t * 0.55 + 0.03 * t * (lx > 0 ? 1 : -1), y + len * (0.75 * t - 0.75 * t * t), top[2] + Math.sin(a) * len * t * 0.5]; }), t => 0.0042 * (1 - 0.6 * t), [0.7, 0.7, 0], 2, r.next());
      }
    }
  }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 4] };
}

const interp = (tab: number[][], t: number, c: number) => {
  let i = 0; while (i < tab.length - 2 && t > tab[i + 1][0]) i++;
  const a = tab[i], b = tab[i + 1]; let u = (t - a[0]) / (b[0] - a[0]); u = Math.max(0, Math.min(1, u)); u = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
  return a[c] + (b[c] - a[c]) * u;
};

/** Snoek met lengte 1: [plek vanaf snuit, rug, buik, halve breedte]. */
/** Gras en hoge halmen op de oever rond de visplek (0, 0 = waar je staat, water naar +z). */
export function grass(): Mesh {
  const r = new Rng(8), v: number[] = [], ix: number[] = [];
  const blade = (x: number, z: number, h: number, w: number, a: number, lean: number, id: number) => {
    const s = v.length / 7, dx = Math.cos(a), dz = Math.sin(a);
    for (let i = 0; i <= 3; i++) { const t = i / 3, b = lean * t * t * h; for (const e of [-1, 1]) v.push(x + dx * b - dz * w * e * (1 - 0.85 * t), h * t * (1 - 0.25 * lean * t) - 0.01, z + dz * b + dx * w * e * (1 - 0.85 * t), 3, e, t, id); if (i) { const k = s + 2 * i; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  };
  for (let n = 0; n < 1900; n++) {
    // Dichter bij je voeten meer pollen; vlak voor je blijft het pad naar het water vrij
    const d = 0.7 + 12 * Math.pow(r.next(), 1.5), a = r.range(-0.1, Math.PI + 0.1), x = Math.cos(a) * d, z = 0.75 - Math.sin(a) * d; if (Math.abs(x) < 0.55 && z > -0.5) continue;
    const tall = r.next() < 0.06 ? 1.9 : 1, m = 7 + Math.floor(r.next() * 6);
    for (let i = 0; i < m; i++) blade(x + r.range(-0.09, 0.09), z + r.range(-0.09, 0.09), r.range(0.1, 0.3) * tall * (1 + d * 0.02), 0.0032 + 0.0005 * d, r.range(0, 6.28), r.range(0.2, 1), r.next());
  }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 4] };
}
