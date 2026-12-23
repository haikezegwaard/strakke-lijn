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
const BODY = [
  [0, 0.001, -0.016, 0.014], [0.012, 0.009, -0.026, 0.026], [0.05, 0.016, -0.034, 0.032], [0.1, 0.03, -0.042, 0.034],
  [0.15, 0.04, -0.047, 0.04], [0.21, 0.053, -0.058, 0.047], [0.32, 0.064, -0.07, 0.052], [0.46, 0.068, -0.076, 0.054],
  [0.6, 0.065, -0.07, 0.05], [0.7, 0.056, -0.056, 0.042], [0.79, 0.039, -0.038, 0.028], [0.86, 0.027, -0.027, 0.018], [0.915, 0.025, -0.026, 0.01],
];
type P3 = number[]; type Fin = (base: (u: number) => P3, tip: (u: number) => P3, kind: number, n: P3) => void;
export const pike = () => fishBody(BODY, 0.012);
function fishBody(BODY: number[][], blunt: number, fins?: (fin: Fin) => void): Mesh {
  const v: number[] = [], ix: number[] = [], N = 64, M = 28;
  const pt = (t: number, a: number) => {
    const top = interp(BODY, t, 1), bot = interp(BODY, t, 2), w = interp(BODY, t, 3), c = (top + bot) / 2, h = (top - bot) / 2;
    const s = Math.sin(a), k = Math.cos(a), e = blunt < 0.02 && t < 0.12 ? 0.8 : 0.9;
    return [w * Math.sign(s) * Math.pow(Math.abs(s), e), c + h * Math.sign(k) * Math.pow(Math.abs(k), e), 0.5 - t];
  };
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const t = 0.915 * Math.pow(i / N, 1.12), a = (j / M) * 2 * Math.PI, p = pt(t, a), d = 0.004;
    const q = pt(Math.min(t + d, 0.915), a), q0 = pt(Math.max(t - d, 0), a), u = pt(t, a + 0.05), u0 = pt(t, a - 0.05);
    const A = [0, 1, 2].map(k => q[k] - q0[k]), B = [0, 1, 2].map(k => u[k] - u0[k]);
    let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; const l = Math.hypot(...n) || 1; n = n.map(k => k / l);
    if (n[0] * Math.sin(a) + n[1] * Math.cos(a) < 0) n = n.map(k => -k);
    v.push(...p, ...n, t, Math.cos(a), 0);
    if (i && j) { const s = i * (M + 1) + j; ix.push(s, s - 1, s - M - 2, s, s - M - 2, s - M - 1); }
  }
  // Vin: waaier van aanhechting naar buitenrand
  const fin = (base: (u: number) => number[], tip: (u: number) => number[], kind: number, n: number[]) => {
    const s = v.length / 9, U = 14, W = 6;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) {
      const a = base(i / U), b = tip(i / U), t = j / W;
      v.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, ...n, t, i / U, kind);
      if (i && j) { const k = s + i * (W + 1) + j; ix.push(k, k - 1, k - W - 2, k, k - W - 2, k - W - 1); }
    }
  };
  if (fins) { fins(fin); return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 3, 3] }; }
  const bulge = (u: number) => Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * u)), 0.55);
  fin(u => [0, interp(BODY, 0.69 + 0.135 * u, 1) - 0.006, 0.5 - 0.69 - 0.135 * u], u => [0, interp(BODY, 0.69 + 0.135 * u, 1) + 0.078 * bulge(u), 0.5 - 0.725 - 0.15 * u], 1, [1, 0, 0]);
  fin(u => [0, interp(BODY, 0.72 + 0.11 * u, 2) + 0.006, 0.5 - 0.72 - 0.11 * u], u => [0, interp(BODY, 0.72 + 0.11 * u, 2) - 0.066 * bulge(u), 0.5 - 0.76 - 0.12 * u], 2, [1, 0, 0]);
  fin(u => [0, 0.024 - 0.05 * u, 0.5 - 0.9], u => { const k = Math.abs(u - 0.5) * 2; return [0, (0.5 - u) * 0.21, 0.5 - 0.952 - 0.062 * Math.pow(k, 0.85)]; }, 3, [1, 0, 0]);
  for (const s of [-1, 1]) {
    fin(u => [s * 0.034, -0.034 - 0.012 * u, 0.5 - 0.225 - 0.012 * u], u => [s * (0.055 + 0.012 * u), -0.05 - 0.055 * u, 0.5 - 0.3 + 0.025 * u], 4, [0.8, 0.5 * s, 0]);
    fin(u => [s * 0.026, -0.066, 0.5 - 0.5 - 0.03 * u], u => [s * (0.05 - 0.01 * u), -0.112 + 0.025 * u, 0.5 - 0.555 - 0.03 * u], 5, [0.8, 0.5 * s, 0]);
  }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 3, 3] };
}

/** Witvis en baars: hoogte `H` en dikte `W` als deel van de lengte; vinnen per soort. */
export function whiteFish(id: 'blankvoorn' | 'rietvoorn' | 'baars' | 'brasem'): Mesh {
  const [H, W] = { blankvoorn: [0.27, 0.13], rietvoorn: [0.305, 0.125], baars: [0.275, 0.145], brasem: [0.43, 0.115] }[id];
  const rows = [[0, 0.0, -0.05, 0.1], [0.012, 0.07, -0.12, 0.3], [0.04, 0.16, -0.21, 0.52], [0.09, 0.27, -0.32, 0.74], [0.15, 0.37, -0.41, 0.88], [0.24, 0.47, -0.49, 0.98], [0.35, 0.52, -0.51, 1], [0.46, 0.5, -0.48, 0.95], [0.57, 0.41, -0.4, 0.8], [0.67, 0.29, -0.28, 0.6], [0.76, 0.185, -0.185, 0.4], [0.84, 0.13, -0.135, 0.24], [0.885, 0.125, -0.13, 0.14], [0.905, 0.085, -0.09, 0.07], [0.915, 0.02, -0.03, 0.02]];
  const body = rows.map(([t, a, b, w]) => [t, a * H, b * H, (w * W) / 2]), top = (t: number) => interp(body, t, 1), bot = (t: number) => interp(body, t, 2);
  return fishBody(body, 0.05, fin => {
    const up = (t0: number, t1: number, h: (u: number) => number, back: number) => fin(u => [0, top(t0 + (t1 - t0) * u) - 0.006, 0.5 - t0 - (t1 - t0) * u], u => [0, top(t0 + (t1 - t0) * u) + h(u), 0.5 - t0 - (t1 - t0) * u - back * (1 - 0.4 * u)], 1, [1, 0, 0]);
    const down = (t0: number, t1: number, h: (u: number) => number, back: number) => fin(u => [0, bot(t0 + (t1 - t0) * u) + 0.006, 0.5 - t0 - (t1 - t0) * u], u => [0, bot(t0 + (t1 - t0) * u) - h(u), 0.5 - t0 - (t1 - t0) * u - back * (1 - 0.4 * u)], 2, [1, 0, 0]);
    if (id === 'baars') { up(0.27, 0.5, u => 0.105 * Math.pow(Math.sin(Math.PI * (0.12 + 0.86 * Math.pow(u, 0.7))), 0.7), 0.035); up(0.53, 0.67, u => 0.085 * (1 - 0.65 * u), 0.03); down(0.6, 0.69, u => 0.075 * (1 - 0.5 * u), 0.04); }
    else { const t = id === 'rietvoorn' ? 0.51 : id === 'brasem' ? 0.45 : 0.44; up(t, t + 0.115, u => (id === 'brasem' ? 0.15 : 0.125) * (1 - 0.68 * Math.pow(u, 0.8)), 0.055); if (id === 'brasem') down(0.56, 0.79, u => 0.115 * Math.pow(1 - u, 1.4) + 0.025, 0.045); else down(0.63, 0.74, u => 0.085 * (1 - 0.6 * u), 0.045); }
    const T = id === 'brasem' ? 0.155 : 0.125; fin(u => [0, (0.5 - u) * H * 0.25, 0.5 - 0.876 - 0.022 * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2))], u => { const k = Math.abs(u - 0.5) * 2; return [0, Math.sign(0.5 - u) * T * Math.pow(k, 0.72), 0.5 - 0.948 - 0.055 * Math.pow(k, 1.6)]; }, 3, [1, 0, 0]);
    const p5 = id === 'baars' ? 0.3 : 0.43;
    for (const s of [-1, 1]) {
      const w = (t: number) => interp(body, t, 3);
      fin(u => [s * w(0.225) * 0.96, bot(0.225) * (0.42 + 0.2 * u), 0.5 - 0.225 - 0.008 * u], u => [s * (w(0.225) + 0.03), bot(0.225) * (0.55 + 0.45 * u) - 0.012, 0.5 - 0.335 + 0.03 * u], 4, [0.85, 0.4 * s, 0]);
      fin(u => [s * w(p5) * 0.45, bot(p5) * 0.95, 0.5 - p5 - 0.035 * u], u => [s * (w(p5) * 0.5 + 0.022), bot(p5) - 0.062 + 0.02 * u, 0.5 - p5 - 0.075 - 0.02 * u], 5, [0.8, 0.5 * s, 0]);
    }
  });
}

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
