/** Kunstaas en molen, in echte maten (meter). Lokale assen: z naar het lijnoog of langs de hengel, y omhoog. */
import type { Mesh } from './mesh.ts';
type V3 = [number, number, number];
/** Materiaal: 0 lak, 1 metaal, 2 rubber, 3 baksteen, 4 raam (brandt 's avonds), 5 dakpan, 6 natuursteen, 7 lamp. Deel: 0 vast, 1 draait om z, 2 kwispelt, 3 slinger, 4 spoel. */
export interface Mat { c: V3; m?: number; part?: number }
const TAU = Math.PI * 2;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Builder {
  v: number[] = []; ix: number[] = [];
  /** Raster van punten; normalen uit de buren. `out` wijst naar buiten. */
  grid(U: number, V: number, f: (u: number, v: number) => V3, mat: (u: number, v: number, p: V3) => Mat, flip = false) {
    const s = this.v.length / 11, e = 1e-3;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
      const u = i / U, w = j / V, p = f(u, w), k = mat(u, w, p);
      const a = sub(f(Math.min(u + e, 1), w), f(Math.max(u - e, 0), w)), b = sub(f(u, w + e), f(u, w - e));
      let n = unit(cross(b, a)); if (flip) n = [-n[0], -n[1], -n[2]];
      this.v.push(...p, ...n, ...k.c, k.m ?? 0, k.part ?? 0);
      if (i && j) { const q = s + i * (V + 1) + j; this.ix.push(q, q - 1, q - V - 2, q, q - V - 2, q - V - 1); }
    }
  }
  tube(path: V3[], r: number | ((t: number) => number), k: Mat, seg = 8) {
    const N = path.length - 1, rad = typeof r === 'number' ? () => r : r;
    const fr = path.map((_, i) => { const d = unit(sub(path[Math.min(i + 1, N)], path[Math.max(i - 1, 0)])); const s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); return { s, u: cross(d, s) }; });
    const s0 = this.v.length / 11;
    path.forEach((p, i) => { for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, n = [0, 1, 2].map(c => fr[i].s[c] * Math.cos(a) + fr[i].u[c] * Math.sin(a)); this.v.push(...p.map((c, q) => c + n[q] * rad(i / N)), ...n, ...k.c, k.m ?? 0, k.part ?? 0); if (i && j) { const q = s0 + i * (seg + 1) + j; this.ix.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1); } } });
  }
  /** Omwenteling om de z-as door (cx, cy): profiel [z, straal]. */
  lathe(prof: [number, number][], k: Mat | ((t: number, a: number) => Mat), cx = 0, cy = 0, seg = 28) {
    const N = prof.length - 1;
    const at = (u: number) => { const x = u * N, i = Math.min(Math.floor(x), N - 1), t = x - i; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t]; };
    this.grid(N * 3, seg, (u, v) => { const [z, r] = at(u), a = v * TAU; return [cx + r * Math.cos(a), cy + r * Math.sin(a), z]; }, (u, v) => typeof k === 'function' ? k(u, v * TAU) : k, prof[N][0] < prof[0][0]);
  }
  ball(c: V3, r: V3, k: Mat | ((p: V3) => Mat), n = 14) {
    this.grid(n, n * 2, (u, v) => { const a = u * Math.PI, b = v * TAU; return [c[0] + r[0] * Math.sin(a) * Math.cos(b), c[1] + r[1] * Math.sin(a) * Math.sin(b), c[2] + r[2] * Math.cos(a)]; }, (_u, _v, p) => typeof k === 'function' ? k(p) : k, true);
  }
  hook(z: number, y: number, size: number, dirs: number[]) {
    const k: Mat = { c: [0.32, 0.32, 0.34], m: 1 };
    for (const a of dirs) {
      const pts: V3[] = [[0, y, z]];
      for (let i = 0; i <= 12; i++) { const t = i / 12, g = Math.PI * 1.08 * t, r = size * 0.27; const o = r - r * Math.cos(g), zz = z - size - r * Math.sin(g); pts.push([Math.cos(a) * o, y + Math.sin(a) * o, zz]); }
      const l = pts[pts.length - 1]; pts.push([l[0] + Math.cos(a) * 0.0004, l[1] + Math.sin(a) * 0.0004, l[2] + size * 0.42]);
      this.tube(pts, t => 0.00075 * (t > 0.92 ? 1 - (t - 0.92) * 11 : 1), k, 6);
    }
  }
  ring(c: V3, r: number, w: number, k: Mat, flat = false) { this.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return flat ? [c[0], c[1] + r * Math.sin(a), c[2] + r * Math.cos(a)] : [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2]]; }), w, k, 6); }
  done(): Mesh { return { data: new Float32Array(this.v), index: new Uint32Array(this.ix), stride: [3, 3, 3, 2] }; }
}
const TREBLE = [Math.PI / 2, Math.PI / 2 + TAU / 3, Math.PI / 2 + (2 * TAU) / 3];
const GOLD: V3 = [0.95, 0.66, 0.26], SILVER: V3 = [0.86, 0.87, 0.88], BRASS: V3 = [0.75, 0.5, 0.2], STEEL: V3 = [0.5, 0.5, 0.52];
const mix = (a: V3, b: V3, t: number): V3 => { t = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

export function spinner(): Mesh {
  const b = new Builder();
  b.tube([[0, 0, 0.032], [0, 0, -0.018]], 0.0006, { c: STEEL, m: 1 }); b.ring([0, 0, 0.035], 0.0028, 0.0006, { c: STEEL, m: 1 }, true);
  b.lathe([[0.004, 0], [0.003, 0.003], [-0.001, 0.0042], [-0.006, 0.0036], [-0.012, 0.0044], [-0.017, 0.0028], [-0.019, 0]], t => ({ c: t > 0.38 && t < 0.52 ? [0.55, 0.03, 0.02] : BRASS, m: t > 0.38 && t < 0.52 ? 0 : 1 }));
  b.ball([0, 0, 0.0075], [0.0032, 0.0032, 0.0032], { c: [0.7, 0.03, 0.02] });
  // Blad: hol ovaal dat om de as draait
  for (const f of [false, true]) b.grid(18, 18, (u, v) => { const t = u, x = (v - 0.5) * 2, w = 0.0105 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + 0.95 * Math.pow(t, 0.82))), 0.62); return [w * x, 0.0045 + 0.0125 * Math.pow(t, 0.75) - 0.0038 * x * x * Math.sin(Math.PI * t) + 0.002 * Math.sin(Math.PI * t) + (f ? -0.0004 : 0), 0.016 - 0.034 * t]; }, (u, v) => ({ c: !f && Math.hypot((v - 0.5) * 1.6, u - 0.62) < 0.13 ? [0.75, 0.05, 0.03] : GOLD, m: !f && Math.hypot((v - 0.5) * 1.6, u - 0.62) < 0.13 ? 0 : 1, part: 1 }), f);
  b.tube([[0, 0.0005, 0.013], [0, 0.0045, 0.016]], 0.0011, { c: BRASS, m: 1, part: 1 });
  b.hook(-0.019, 0, 0.012, TREBLE);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.002 + 0.005 * ((i * 7) % 10) / 10; b.tube([[0, 0, -0.02], [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, -0.029], [Math.cos(a) * r, Math.sin(a) * r, -0.041]], t => 0.0005 * (1 - 0.7 * t), { c: i % 3 ? [0.62, 0.05, 0.03] : [0.75, 0.7, 0.6] }, 4); }
  return b.done();
}
export function spoon(): Mesh {
  const b = new Builder();
  for (const f of [false, true]) b.grid(30, 18, (u, v) => { const x = (v - 0.5) * 2, w = 0.0128 * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * Math.pow(u, 1.25))), 0.6) * (0.75 + 0.35 * u); return [w * x, 0.0055 * Math.sin(u * TAU * 0.92) + 0.0045 * x * x * Math.sin(Math.PI * u) - (f ? 0.0008 : 0), 0.036 - 0.074 * u]; }, (u, v) => { const red = Math.abs((v - 0.5) * 2 + 0.9 * Math.sin(u * 5)) < 0.36 && u > 0.08 && u < 0.92 && !f; return { c: red ? [0.62, 0.03, 0.02] : SILVER, m: red ? 0 : 1 }; }, f);
  b.ring([0, 0.0016, 0.0385], 0.0035, 0.0006, { c: STEEL, m: 1 }, true); b.ring([0, -0.001, -0.0405], 0.0036, 0.0006, { c: STEEL, m: 1 }, true);
  b.hook(-0.043, -0.001, 0.013, TREBLE); return b.done();
}
export function plug(): Mesh {
  const b = new Builder(), L = 0.1;
  const h = (t: number) => 0.0118 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.045 + 0.94 * Math.pow(t, 0.72))), 0.72);
  b.grid(48, 32, (u, v) => { const a = v * TAU, r = h(u); return [r * 0.66 * Math.cos(a), r * 1.08 * Math.sin(a) + 0.0012 * Math.sin(u * Math.PI), L / 2 - L * u]; }, (u, v, p) => {
    const y = (p[1] - 0.001) / 0.0125, bar = Math.sin(u * 46 + y * 1.4) > 0.42 && y > -0.35 && u > 0.2 && u < 0.92;
    let c = mix([0.78, 0.36, 0.05], [0.55, 0.52, 0.07], (y + 0.75) * 1.6); c = mix(c, [0.05, 0.12, 0.03], (y - 0.25) * 2.4); if (bar) c = mix(c, [0.02, 0.05, 0.015], 0.85); if (u < 0.17 && y < 0.1) c = mix(c, [0.7, 0.12, 0.03], 0.7);
    return { c };
  }, true);
  for (const s of [-1, 1]) { b.ball([s * 0.0052, 0.0032, 0.039], [0.0014, 0.0032, 0.0032], { c: [0.85, 0.7, 0.2] }); b.ball([s * 0.0061, 0.0032, 0.0392], [0.0011, 0.0016, 0.0016], { c: [0.01, 0.01, 0.01] }); }
  for (const f of [false, true]) b.grid(8, 8, (u, v) => { const x = (v - 0.5) * 2; return [0.0085 * x * Math.sqrt(1 - 0.55 * u * u), -0.0035 - 0.011 * u + (f ? -0.0009 : 0), 0.044 + 0.0165 * u * Math.sqrt(1 - 0.5 * x * x)]; }, () => ({ c: [0.5, 0.52, 0.5], m: 0.5 }), f);
  b.ring([0, -0.001, 0.0525], 0.0028, 0.0006, { c: STEEL, m: 1 }, true); b.hook(0.013, -0.0125, 0.011, TREBLE); b.hook(-0.052, 0, 0.011, TREBLE); return b.done();
}
/** Zachte kikker: drijft, met de haken strak tegen de rug en rubberen pootjes. */
export function frog(): Mesh {
  const b = new Builder(), L = 0.056;
  b.grid(40, 32, (u, v) => { const a = v * TAU, r = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * Math.pow(u, 0.86))), 0.62) * (1.12 - 0.42 * u); return [0.0135 * r * Math.cos(a), 0.0098 * r * Math.sin(a) * (Math.sin(a) < 0 ? 0.8 : 1), 0.03 - L * u]; }, (u, v, p) => {
    const y = p[1] / 0.0098, spot = Math.sin(p[0] * 620 + Math.sin(p[2] * 260) * 1.6) * Math.sin(p[2] * 330 + 1) > 0.36 && y > 0.1;
    return { c: mix(mix([0.62, 0.6, 0.36], [0.17, 0.3, 0.045], (y + 0.35) * 2.2), [0.03, 0.05, 0.015], spot ? 0.85 : 0), m: 2 };
  }, true);
  for (const s of [-1, 1]) {
    b.ball([s * 0.0072, 0.0078, 0.0165], [0.0032, 0.0032, 0.0034], { c: [0.2, 0.3, 0.05], m: 2 }); b.ball([s * 0.0094, 0.0087, 0.0172], [0.0016, 0.0021, 0.0021], { c: [0.85, 0.6, 0.08] }); b.ball([s * 0.0105, 0.0088, 0.0174], [0.0008, 0.0011, 0.0013], { c: [0.01, 0.01, 0.01] });
    for (let k = 0; k < 11; k++) { const q = (k - 5) / 5, x = s * (0.0075 + 0.011 * Math.abs(Math.sin(k * 1.7 + 0.4))); b.tube([[s * 0.0055, -0.001, -0.021], [s * 0.012 + 0.002 * q, -0.0005 + 0.002 * q, -0.034], [x * 1.25, 0.003 * q - 0.001, -0.052 - 0.006 * Math.abs(q)], [x * 1.35, 0.004 * q - 0.003, -0.066 - 0.006 * Math.cos(k * 2.3)]], t => 0.00085 * (1 - 0.45 * t), { c: k % 3 === 0 ? [0.55, 0.5, 0.09] : [0.13, 0.24, 0.035], m: 2, part: 2 }, 5); }
    b.tube([[s * 0.0045, 0.0012, -0.024], [s * 0.0085, 0.0085, -0.029], [s * 0.0098, 0.0125, -0.022], [s * 0.0096, 0.0122, -0.012], [s * 0.0094, 0.0112, -0.007]], t => 0.0009 * (t > 0.85 ? 1 - (t - 0.85) * 6 : 1), { c: [0.35, 0.35, 0.37], m: 1 }, 7);
  }
  b.ring([0, 0, 0.0325], 0.0026, 0.0007, { c: STEEL, m: 1 }, true); return b.done();
}
/** Zware houten jerkbait in baarskleur. */
export function jerk(): Mesh {
  const b = new Builder(), L = 0.15, h = (t: number) => 0.0205 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + 0.93 * Math.pow(t, 0.8))), 0.55);
  b.grid(60, 36, (u, v) => { const a = v * TAU, r = h(u); return [r * 0.52 * Math.cos(a), r * Math.sin(a), L / 2 - L * u]; }, (u, _v, p) => {
    const y = p[1] / 0.0205, bar = Math.sin(u * 34 + 1.2 + 0.5 * Math.sin(y * 3)) > 0.5 && y > -0.3 && u > 0.2 && u < 0.9, gill = Math.abs(u - 0.2 - 0.03 * (1 - y * y)) < 0.006 && Math.abs(y) < 0.6;
    let c = mix([0.72, 0.66, 0.5], [0.5, 0.47, 0.09], (y + 0.55) * 1.8); c = mix(c, [0.05, 0.1, 0.03], (y - 0.2) * 2); if (bar) c = mix(c, [0.02, 0.045, 0.015], 0.82); if (y < -0.4 && u < 0.35) c = mix(c, [0.7, 0.13, 0.03], 0.7); if (gill) c = [0.35, 0.03, 0.02];
    return { c: Math.sin(u * 260) * Math.sin(_v * 150) > 0.75 ? mix(c, [0.8, 0.78, 0.6], 0.25) : c };
  }, true);
  for (const s of [-1, 1]) { b.ball([s * 0.0078, 0.0052, 0.055], [0.0018, 0.0046, 0.0046], { c: [0.8, 0.6, 0.12], m: 0.6 }); b.ball([s * 0.0091, 0.0052, 0.0553], [0.0013, 0.0023, 0.0023], { c: [0.01, 0.01, 0.01] }); }
  b.ring([0, 0, 0.0775], 0.0034, 0.0008, { c: STEEL, m: 1 }, true); b.ring([0, -0.0225, 0.022], 0.003, 0.0007, { c: STEEL, m: 1 }, true); b.ring([0, 0, -0.0755], 0.003, 0.0007, { c: STEEL, m: 1 }, true);
  b.hook(0.019, -0.0245, 0.015, TREBLE); b.hook(-0.078, 0, 0.015, TREBLE); return b.done();
}
export function shad(): Mesh {
  const b = new Builder(), z0 = 0.036, L = 0.088;
  b.ball([0, -0.001, 0.045], [0.0086, 0.0114, 0.0135], p => ({ c: mix([0.42, 0.38, 0.28], [0.07, 0.11, 0.05], (p[1] + 0.002) * 200) }));
  for (const s of [-1, 1]) { b.ball([s * 0.007, 0.002, 0.048], [0.002, 0.0032, 0.0032], { c: [0.9, 0.35, 0.05] }); b.ball([s * 0.0085, 0.002, 0.0482], [0.001, 0.0016, 0.0016], { c: [0.01, 0.01, 0.01] }); }
  b.grid(48, 28, (u, v) => { const a = v * TAU, k = 1 - 0.72 * Math.pow(u, 1.25), r = 0.0098 * k * (1 + 0.035 * Math.sin(u * 70) * (u > 0.45 ? 1 : 0)); return [r * 0.72 * Math.cos(a), r * 1.12 * Math.sin(a), z0 - L * u]; }, (u, _v, p) => ({ c: mix(mix([0.46, 0.41, 0.3], [0.3, 0.29, 0.17], p[1] * 120), [0.06, 0.1, 0.045], p[1] * 230 + 0.25 * u), m: 2, part: 2 }), true);
  // Schoepstaart
  b.ball([0, -0.0055, z0 - L - 0.004], [0.0068, 0.0092, 0.0024], { c: [0.44, 0.33, 0.18], m: 2, part: 2 }, 10);
  b.tube([[0, 0.006, 0.047], [0, 0.0125, 0.049]], 0.0009, { c: STEEL, m: 1 }); b.ring([0, 0.0145, 0.0495], 0.0022, 0.0007, { c: STEEL, m: 1 }, true);
  b.tube([[0, 0.006, 0.006], [0, 0.017, 0.0005], [0, 0.0225, 0.006], [0, 0.0225, 0.013], [0, 0.0215, 0.019]], t => 0.0009 * (t > 0.8 ? 1 - (t - 0.8) * 4.6 : 1), { c: [0.35, 0.35, 0.37], m: 1 }, 7); return b.done();
}

/** Werpmolen onder de hengel. Spoelas op y = AXIS, slinger draait om de x-as door z = CRANK. */
export const AXIS = -0.088, CRANK = -0.03;
export function reel(fine = true, strong = false): Mesh {
  // De beginnersmolen is mat grijs kunststof; de soepele is zwart met goud
  const b = new Builder(), dark: V3 = fine ? [0.022, 0.024, 0.028] : [0.13, 0.145, 0.15], grey: V3 = fine ? [0.16, 0.165, 0.175] : [0.24, 0.25, 0.25], alu: V3 = fine ? [0.62, 0.63, 0.65] : [0.42, 0.43, 0.44], GOLD: V3 = fine ? [0.95, 0.66, 0.26] : [0.5, 0.51, 0.52];
  // Voet en steel
  b.grid(14, 14, (u, v) => { const a = v * TAU, z = 0.044 - 0.088 * u, r = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * u)), 0.4); return [0.0085 * r * Math.cos(a), -0.0135 + 0.0035 * r * Math.sin(a), z]; }, () => ({ c: dark }), true);
  b.grid(14, 16, (u, v) => { const a = v * TAU, t = u; return [0.0048 * (1 + 0.6 * Math.pow(2 * t - 1, 2)) * Math.cos(a), -0.014 - 0.05 * t, -0.004 - 0.022 * t + 0.0125 * (1 + 0.7 * Math.pow(2 * t - 1, 2)) * Math.sin(a)]; }, () => ({ c: dark }), true);
  // Huis
  b.ball([0, AXIS, CRANK - 0.002], [0.0165, 0.029, 0.031], p => ({ c: Math.abs(p[0]) > 0.0135 ? grey : dark, m: Math.abs(p[0]) > 0.0135 ? 1 : 0 }), 20);
  b.lathe([[-0.052, 0.019], [-0.012, 0.021], [0.004, 0.0225]], { c: dark }, 0, AXIS);
  // Rotor met twee armen
  b.lathe([[0.0, 0], [0.001, 0.0245], [0.006, 0.0268], [0.019, 0.0262], [0.02, 0.0238]], t => ({ c: t > 0.55 && t < 0.7 ? alu : dark, m: t > 0.55 && t < 0.7 ? 1 : 0, part: 1 }), 0, AXIS, 40);
  for (const s of [-1, 1]) b.grid(10, 12, (u, v) => { const a = v * TAU; return [s * (0.0265 + 0.0035 * Math.sin(u * Math.PI)) + 0.0032 * Math.cos(a), AXIS + 0.0095 * (1 - 0.35 * u) * Math.sin(a), 0.008 + 0.047 * u]; }, u => ({ c: u > 0.82 ? alu : dark, m: u > 0.82 ? 1 : 0, part: 1 }), s < 0);
  b.tube(Array.from({ length: 21 }, (_, i) => { const t = i / 20, a = Math.PI * t; return [0.0305 * Math.cos(a), AXIS + 0.036 * Math.sin(a), 0.055 + 0.017 * Math.sin(a)] as V3; }), 0.0011, { c: alu, m: 1, part: 1 }, 8);
  b.ball([0.0305, AXIS, 0.055], [0.005, 0.0055, 0.0055], { c: GOLD, m: 1, part: 1 }, 10);
  // Spoel met lijn, en de slipknop voorop
  const Z = 0.022;
  b.lathe([[Z, 0.0228], [Z + 0.006, 0.0232], [Z + 0.007, 0.0205]], { c: alu, m: 1, part: 4 }, 0, AXIS, 40);
  b.lathe([[Z + 0.007, 0.0207], [Z + 0.026, 0.0212]], t => ({ c: strong ? (Math.sin(t * 160) > 0 ? [0.62, 0.66, 0.06] : [0.44, 0.48, 0.03]) : Math.sin(t * 160) > 0 ? [0.36, 0.38, 0.33] : [0.25, 0.27, 0.23], m: 2, part: 4 }), 0, AXIS, 40);
  b.lathe([[Z + 0.026, 0.0205], [Z + 0.0275, 0.0238], [Z + 0.031, 0.0232], [Z + 0.034, 0.0165]], t => ({ c: t < 0.75 ? GOLD : dark, m: t < 0.75 ? 1 : 0, part: 4 }), 0, AXIS, 40);
  b.grid(8, 60, (u, v) => { const a = v * TAU, r = u < 0.6 ? 0.0135 + 0.0011 * Math.sign(Math.sin(a * 9)) : 0.0135 * (1 - (u - 0.6) * 2.5); return [r * Math.cos(a), AXIS + r * Math.sin(a), Z + 0.033 + 0.009 * Math.min(u / 0.6, 1)]; }, (u, v) => ({ c: u > 0.7 || Math.floor(v * 18) % 9 === 0 ? alu : grey, m: 1, part: 4 }));
  // Slinger links, met kurken knop
  b.tube([[-0.012, AXIS, CRANK], [-0.03, AXIS, CRANK]], 0.0048, { c: alu, m: 1, part: 3 }, 14);
  b.tube([[-0.029, AXIS, CRANK], [-0.036, AXIS - 0.02, CRANK], [-0.04, AXIS - 0.052, CRANK]], t => 0.0042 - 0.0008 * t, { c: grey, m: 1, part: 3 }, 12);
  b.tube([[-0.038, AXIS - 0.052, CRANK], [-0.05, AXIS - 0.052, CRANK]], 0.0021, { c: alu, m: 1, part: 3 });
  b.ball([-0.06, AXIS - 0.052, CRANK], [0.0125, 0.0105, 0.0105], { c: [0.44, 0.29, 0.16], m: 2, part: 3 });
  return b.done();
}

/** Romp op halve breedte en hoogte per plek langs de lengte (z van spiegel naar boeg). */
const Z0 = -1.75, Z1 = 1.95;
const beam = (z: number) => { const u = (z - Z0) / (Z1 - Z0); return u < 0.42 ? 0.72 - 0.17 * Math.pow((0.42 - u) / 0.42, 2) : 0.72 * Math.pow(Math.max(0, 1 - Math.pow((u - 0.42) / 0.58, 2.5)), 0.62); };
const rail = (z: number) => { const u = (z - Z0) / (Z1 - Z0); return 0.40 + 0.2 * Math.pow(Math.max(0, u - 0.3), 1.7) + 0.03 * Math.pow(Math.max(0, 0.3 - u), 1.5); };
const keel = (z: number) => { const u = (z - Z0) / (Z1 - Z0); return -0.14 + 0.44 * Math.pow(Math.max(0, (u - 0.72) / 0.28), 2.4); };
/** Polyester roeiboot van 3,7 meter; y = 0 is de waterlijn. */
export function rowboat(): Mesh {
  const b = new Builder(), white: V3 = [0.62, 0.6, 0.54], inner: V3 = [0.4, 0.42, 0.4], wood: V3 = [0.3, 0.155, 0.06], dark: V3 = [0.035, 0.07, 0.06];
  const at = (z: number, v: number, inset: number): V3 => { const p = (v - 0.5) * Math.PI, w = Math.max(0, beam(z) - inset), top = rail(z), k = keel(z) + inset; return [w * Math.sign(Math.sin(p)) * Math.pow(Math.abs(Math.sin(p)), 0.85), top - (top - k) * Math.pow(Math.max(0, Math.cos(p)), 0.5), z]; };
  const strakes = (y: number) => 1 - 0.18 * Math.pow(Math.abs(Math.sin(y * 30)), 14);
  b.grid(44, 36, (u, v) => at(Z0 + (Z1 - Z0) * u, v, 0), (_u, _v, p) => { const k = strakes(p[1]), green = p[1] < 0.1; const c = green ? dark : white; return { c: [c[0] * k, c[1] * k, c[2] * k] }; });
  b.grid(44, 36, (u, v) => { const p = at(Z0 + 0.03 + (Z1 - Z0 - 0.09) * u, v, 0.035); return [p[0], Math.max(p[1], 0.045), p[2]]; }, (_u, _v, p) => { const g = p[1] < 0.05 ? 0.6 : 0.75 + 0.6 * p[1]; const st = 0.96 + 0.04 * Math.sin(p[2] * 2.3 + p[0] * 2); return { c: [inner[0] * g * st, inner[1] * g * st, inner[2] * g * st] }; }, true);
  for (const f of [0, 0.045]) b.grid(2, 24, (u, v) => { const p = at(Z0 + f, v, f ? 0.035 : 0); const c = (rail(Z0) + keel(Z0)) / 2 + 0.1; return [p[0] * u, c + (Math.max(p[1], f ? 0.045 : -1) - c) * u, Z0 + f]; }, () => ({ c: f ? inner : white }), !!f);
  for (const s of [-1, 1]) b.tube(Array.from({ length: 41 }, (_, i) => { const z = Z0 + ((Z1 - Z0) * i) / 40; return [s * (beam(z) + 0.004), rail(z) + 0.008, z] as V3; }), 0.027, { c: wood }, 10);
  b.tube([[-beam(Z0), rail(Z0) + 0.008, Z0], [beam(Z0), rail(Z0) + 0.008, Z0]], 0.027, { c: wood }, 10);
  const box = (c: V3, h: V3, k: (p: V3) => Mat) => { for (const [n, i, j] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [-1, 1]) b.grid(10, 10, (u, v) => { const p: V3 = [0, 0, 0]; p[n] = c[n] + s * h[n]; p[i] = c[i] + (u * 2 - 1) * h[i]; p[j] = c[j] + (v * 2 - 1) * h[j]; return p; }, (_u, _v, p) => k(p), s > 0); };
  for (const [z, d] of [[-1.35, 0.2], [-0.35, 0.13], [0.72, 0.12]]) box([0, 0.27, z], [beam(z) - 0.03, 0.014, d], p => { const g = 0.75 + 0.35 * Math.abs(Math.sin(p[2] * 95 + Math.sin(p[0] * 5) * 1.5)) * (Math.abs(((p[2] - z + d) * 9) % 1) < 0.06 ? 0.4 : 1); return { c: [wood[0] * 1.25 * g, wood[1] * 1.25 * g, wood[2] * 1.2 * g] }; });
  b.tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [0, rail(Z1) + 0.03 - 0.36 * t, Z1 + 0.006 - 0.10 * t * t] as V3; }), 0.026, { c: wood }, 10);
  b.ball([0, rail(Z1) + 0.012, Z1 - 0.03], [0.05, 0.02, 0.075], { c: wood });
  // Viskoffer en opgeschoten ankerlijn
  box([-0.2, 0.135, 0.28], [0.17, 0.085, 0.1], () => ({ c: [0.03, 0.075, 0.045] })); box([-0.2, 0.24, 0.28], [0.178, 0.022, 0.108], () => ({ c: [0.2, 0.21, 0.2] })); b.tube([[-0.28, 0.265, 0.28], [-0.27, 0.3, 0.28], [-0.13, 0.3, 0.28], [-0.12, 0.265, 0.28]], 0.008, { c: [0.02, 0.02, 0.02] });
  b.tube(Array.from({ length: 90 }, (_, i) => { const a = i * 0.36, r = 0.13 - 0.012 * Math.floor(i / 18); return [0.05 + r * Math.cos(a), 0.06 + 0.012 * Math.floor(i / 18) + 0.004 * Math.sin(i), 1.15 + r * Math.sin(a)] as V3; }), 0.0085, { c: [0.36, 0.29, 0.18], m: 2 }, 6);
  for (const s of [-1, 1]) { b.tube([[s * 0.735, 0.42, 0.06], [s * 0.735, 0.5, 0.06]], 0.012, { c: STEEL, m: 1 }); b.tube(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 + i / 12); return [s * 0.735, 0.54 + 0.042 * Math.sin(a), 0.06 + 0.042 * Math.cos(a)] as V3; }), 0.008, { c: STEEL, m: 1 }); }
  return b.done();
}
/** Riem: z wijst van de dol naar buiten; handvat naar binnen. */
export function oar(): Mesh {
  const b = new Builder(), wood: V3 = [0.42, 0.25, 0.1];
  b.tube([[0, 0, -0.62], [0, 0, -0.5], [0, 0, -0.48], [0, 0, 0.4], [0, 0, 1.25]], t => (t < 0.3 ? 0.017 : 0.022 - 0.004 * t), { c: wood }, 12);
  b.ball([0, 0, -0.62], [0.0172, 0.0172, 0.012], { c: wood }, 10);
  b.tube([[0, 0, -0.06], [0, 0, 0.06]], 0.027, { c: [0.02, 0.02, 0.02], m: 2 }, 12);
  b.grid(16, 14, (u, v) => { const a = v * TAU, w = 0.02 + 0.055 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.8)), 0.6); return [0.008 * Math.sin(a), w * Math.cos(a), 1.12 + 0.62 * u]; }, u => ({ c: u > 0.8 ? [0.55, 0.06, 0.03] : wood }), true);
  return b.done();
}

/** Spoeltje gevlochten lijn, zoals het in het rek hangt. */
export function lineSpool(): Mesh {
  const b = new Builder(), c: V3 = [0.03, 0.03, 0.035];
  for (const s of [-1, 1]) b.lathe([[s * 0.012, 0], [s * 0.0125, 0.012], [s * 0.0125, 0.033], [s * 0.0145, 0.035], [s * 0.0165, 0.033], [s * 0.017, 0.011], [s * 0.0155, 0]], (t, a) => ({ c: t > 0.55 && t < 0.86 ? (Math.floor((a / TAU) * 12) % 2 ? [0.62, 0.66, 0.06] : c) : c }), 0, 0, 60);
  b.lathe([[-0.0125, 0.0285], [0.0125, 0.0285]], t => ({ c: Math.sin(t * 190) > 0 ? [0.62, 0.66, 0.06] : [0.42, 0.46, 0.03], m: 2 }), 0, 0, 60);
  b.tube(Array.from({ length: 30 }, (_, i) => { const t = i / 29; return [0.0288 + 0.03 * t, 0.012 * Math.sin(t * 5) - 0.012 * t, 0.006 + 0.004 * t] as V3; }), 0.0006, { c: [0.62, 0.66, 0.06] }, 6);
  return b.done();
}
/** Stalen onderlijn: opgerold draad met wartel en speld. */
export function leader(): Mesh {
  const b = new Builder(), wire: Mat = { c: [0.6, 0.6, 0.62], m: 1 };
  b.tube(Array.from({ length: 150 }, (_, i) => { const a = i * 0.13, r = 0.036 + 0.0022 * Math.sin(i * 0.5); return [r * Math.cos(a), r * Math.sin(a), 0.004 * Math.sin(i * 0.21)] as V3; }), 0.00075, wire, 6);
  const end = (y: number, up: number) => { b.tube([[0.036, up * 0.004, 0.002], [0.043, y * 0.5, 0.003], [0.045, y, 0.004]], 0.00075, wire, 6); };
  end(0.022, 1); end(-0.024, -1);
  b.ball([0.0455, 0.03, 0.004], [0.0031, 0.0052, 0.0031], { c: BRASS, m: 1 }); b.ring([0.0455, 0.0385, 0.004], 0.0036, 0.0007, { c: BRASS, m: 1 }); b.ring([0.0455, 0.0235, 0.004], 0.0028, 0.0007, { c: BRASS, m: 1 });
  b.tube(Array.from({ length: 26 }, (_, i) => { const a = (i / 25) * 5.7 - 1.2; return [0.045 + 0.0052 * Math.cos(a), -0.037 + 0.0125 * Math.sin(a), 0.004] as V3; }), 0.0009, wire, 8); b.ball([0.045, -0.0245, 0.004], [0.0027, 0.0036, 0.0027], { c: BRASS, m: 1 });
  return b.done();
}
/** Klapanker met opgeschoten touw. */
export function anchor(): Mesh {
  const b = new Builder(), zinc: Mat = { c: [0.5, 0.53, 0.55], m: 1 };
  b.tube([[0, 0.02, 0], [0, 0.17, 0], [0, 0.34, 0]], t => 0.0115 - 0.003 * t, zinc, 14); b.tube([[0, 0.05, 0], [0, 0.085, 0]], 0.02, zinc, 16); b.ring([0, 0.362, 0], 0.024, 0.0042, zinc);
  for (let k = 0; k < 4; k++) {
    const a = (k * TAU) / 4 + 0.5, c = Math.cos(a), s = Math.sin(a), pts: V3[] = Array.from({ length: 14 }, (_, i) => { const t = i / 13, r = 0.018 + 0.135 * Math.sin(t * 1.75), y = 0.035 - 0.035 * Math.sin(t * Math.PI) + 0.12 * Math.pow(t, 2.2); return [c * r, y, s * r]; });
    b.tube(pts, t => 0.0085 - 0.003 * t, zinc, 10);
    const e = pts[13]; for (const f of [false, true]) b.grid(8, 8, (u, v) => { const x = (v - 0.5) * 2 * 0.032 * Math.sin(Math.PI * (0.12 + 0.88 * u) * 0.96); return [e[0] - s * x - c * 0.002, e[1] - 0.055 + 0.085 * u, e[2] + c * x - s * 0.002] as V3; }, () => zinc, f);
  }
  b.tube(Array.from({ length: 200 }, (_, i) => { const a = i * 0.19, n = Math.floor(a / TAU), r = 0.1 - 0.006 * (n % 3); return [r * Math.cos(a) + 0.16, 0.012 + 0.009 * n * 0.75, r * Math.sin(a) + 0.05] as V3; }), 0.0068, { c: [0.45, 0.36, 0.2], m: 2 }, 7);
  return b.done();
}
/** Dieptemeter met schermpje waarop de bodem en een vis staan. */
export function sounder(): Mesh {
  const b = new Builder(), sh: V3 = [0.035, 0.038, 0.042], sq = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 0.36);
  b.grid(30, 48, (u, v) => { const a = u * Math.PI, w = v * TAU, r = Math.pow(Math.sin(a), 0.32); return [0.082 * r * sq(Math.cos(w)), 0.115 + 0.058 * r * sq(Math.sin(w)), 0.02 * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.5)]; }, () => ({ c: sh }), true);
  b.grid(56, 84, (u, v) => [(v - 0.5) * 0.122, 0.158 - 0.074 * u, 0.0212], (u, v) => {
    const floor = 0.66 + 0.13 * Math.sin(v * 7 + 0.6) + 0.04 * Math.sin(v * 23), fish = Math.pow((v - 0.6) / 0.085, 2) + Math.pow((u - (0.43 + 3.4 * Math.pow(v - 0.6, 2))) / 0.03, 2) < 1, digit = u < 0.24 && v < 0.3 && u > 0.07 && v > 0.05 && (Math.floor(v * 25) % 3 !== 0) && (Math.floor(u * 36) % 3 !== 1);
    const c: V3 = digit ? [2.6, 2.7, 2.6] : fish ? [2.4, 1.3, 0.12] : u > floor + 0.12 ? [0.75, 0.3, 0.04] : u > floor ? [1.9, 0.95, 0.1] : u < 0.03 ? [1, 1.4, 1.7] : [0.03, 0.2 + 0.25 * (1 - u), 0.6]; return { c };
  });
  for (let k = 0; k < 4; k++) b.ball([0.0712, 0.143 - 0.018 * k, 0.0195], [0.0052, 0.0052, 0.0035], { c: k ? [0.2, 0.21, 0.22] : [0.6, 0.05, 0.03] }, 8);
  b.tube([[0, 0.062, 0], [0, 0.03, 0], [0, 0.012, 0]], 0.012, { c: sh }, 14);
  b.ball([0, 0.006, 0], [0.05, 0.0075, 0.038], { c: sh }); return b.done();
}

const HOOK: Mat = { c: [0.42, 0.34, 0.2], m: 1 };
/** Enkele haak met oog op z = 0.011; de bocht wijst naar +x. */
function single(b: Builder, k = 1) {
  const p: V3[] = [[0, 0, 0.011 * k], [0, 0, 0]]; for (let i = 1; i <= 12; i++) { const a = (Math.PI * 1.06 * i) / 12, r = 0.0028 * k; p.push([r - r * Math.cos(a), 0, -r * Math.sin(a) * 1.15]); }
  const l = p[p.length - 1]; p.push([l[0] + 0.0003 * k, 0, l[2] + 0.0042 * k]); b.tube(p, t => 0.00034 * k * (t > 0.92 ? 1 - (t - 0.92) * 11 : 1), HOOK, 7); b.ring([0, 0, 0.0117 * k], 0.0008 * k, 0.00026 * k, HOOK, true);
}
const maggot = (b: Builder, at: V3, a: number, L: number, bend: number) => b.tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12 - 0.5, c = bend * (0.25 - t * t); return [at[0] + L * t * Math.cos(a) - c * Math.sin(a) * L, at[1] + 0.0004 * Math.sin(t * 5), at[2] + L * t * Math.sin(a) + c * Math.cos(a) * L] as V3; }), t => 0.00145 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.05 + t * 0.93)), 0.55) * (0.55 + 0.5 * t) * (1 + 0.07 * Math.sin(t * 62)), { c: [0.78, 0.68, 0.46], m: 2 }, 12);
const kernel = (b: Builder, c: V3, r: number, a: number) => b.grid(14, 18, (u, v) => { const p = u * Math.PI, q = v * TAU, k = 0.72 + 0.28 * Math.cos(p); const x = r * Math.sin(p) * Math.cos(q) * (1.15 - 0.3 * k), y = r * 0.72 * Math.sin(p) * Math.sin(q), z = r * 1.15 * Math.cos(p); return [c[0] + x * Math.cos(a) - z * Math.sin(a), c[1] + y, c[2] + x * Math.sin(a) + z * Math.cos(a)]; }, u => ({ c: u > 0.86 ? [0.8, 0.7, 0.42] : [0.86, 0.52 + 0.06 * Math.cos(u * 3), 0.035] }), true);
const wormTube = (b: Builder, path: V3[], r: number) => b.tube(path, t => r * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.02 + t * 0.965)), 0.3) * (1 + 0.05 * Math.sin(t * 190)) * (t > 0.24 && t < 0.33 ? 1.17 : 1), { c: [0.42, 0.13, 0.085] }, 12);
/** Haak met aas, zoals het aan je lijn hangt. */
export function hookBait(id: 'maden' | 'mais' | 'worm' | 'brood'): Mesh {
  const b = new Builder(); single(b);
  if (id === 'maden') { maggot(b, [0.004, 0, -0.0036], 0.5, 0.011, 0.5); maggot(b, [0.0012, 0.0012, -0.0038], -0.9, 0.0115, -0.6); maggot(b, [0.0058, -0.0008, -0.0004], 1.35, 0.01, 0.4); }
  if (id === 'mais') { kernel(b, [0.0026, 0, -0.0042], 0.0041, 0.5); kernel(b, [-0.0003, 0.0006, 0.0025], 0.0037, -0.3); }
  if (id === 'brood') b.grid(26, 34, (u, v) => { const p = u * Math.PI, q = v * TAU, k = 1 + 0.17 * Math.sin(q * 3 + p * 4) * Math.sin(p * 5 + 1) + 0.07 * Math.sin(q * 11 + p * 9); return [0.0022 + 0.0054 * k * Math.sin(p) * Math.cos(q), 0.0044 * k * Math.sin(p) * Math.sin(q), -0.001 + 0.0068 * k * Math.cos(p)]; }, (u, v) => { const g = 0.8 + 0.3 * Math.sin(u * 47 + Math.sin(v * 60)) * Math.sin(v * 71); return { c: [0.8 * g, 0.72 * g, 0.55 * g], m: 2 }; }, true);
  if (id === 'worm') wormTube(b, Array.from({ length: 40 }, (_, i) => { const t = i / 39; return [0.0145 * Math.sin(t * 8.2) * (0.35 + 0.65 * t), 0.002 * Math.sin(t * 9), 0.006 - 0.034 * t + 0.005 * Math.sin(t * 13)] as V3; }), 0.0019);
  return b.done();
}
/** Pennetje van kurk en balsa; z = 0 is de waterlijn. */
export function float(): Mesh {
  const b = new Builder(), red: V3 = [0.95, 0.12, 0.02];
  const band = (z1: number, z0: number, c: V3) => b.lathe([[z1, 0.0031], [z0, 0.0033]], { c }, 0, 0, 16);
  b.lathe([[0.058, 0], [0.0575, 0.0024], [0.055, 0.0031]], { c: [1.5, 0.22, 0.03] }, 0, 0, 16); band(0.055, 0.034, [1.5, 0.22, 0.03]); band(0.034, 0.024, [0.02, 0.02, 0.02]); band(0.024, 0.012, [1.3, 0.85, 0.06]); b.lathe([[0.012, 0.0033], [0.003, 0.0038]], { c: red }, 0, 0, 16);
  b.lathe([[0.003, 0.0038], [-0.006, 0.0066], [-0.02, 0.0078], [-0.036, 0.0062], [-0.056, 0.003], [-0.062, 0.0016]], t => ({ c: t < 0.2 ? [0.02, 0.05, 0.03] : t > 0.86 ? [0.02, 0.05, 0.03] : mix([0.42, 0.24, 0.1], [0.55, 0.36, 0.17], Math.abs(Math.sin(t * 60))) }), 0, 0, 22);
  b.lathe([[-0.062, 0.0014], [-0.112, 0.001], [-0.113, 0]], { c: [0.035, 0.035, 0.035] }, 0, 0, 10); b.tube([[-0.0004, 0, -0.018], [0.0085, 0, -0.018]], 0.0005, { c: STEEL, m: 1 }, 6);
  return b.done();
}
/** Knijploodjes op de lijn. */
export function shot(): Mesh { const b = new Builder(); for (const [z, r] of [[0, 0.0024], [0.011, 0.0024], [0.05, 0.0018]]) b.ball([0, 0, z], [r, r, r], { c: [0.2, 0.2, 0.21], m: 1 }, 8); return b.done(); }
/** Geopend blik mais, rechtop (y omhoog). */
const upright = (b: Builder): Mesh => { const m = b.done(), d = m.data; for (let i = 0; i < d.length; i += 11) for (const o of [0, 3]) { const y = d[i + o + 1], z = d[i + o + 2]; d[i + o + 1] = z; d[i + o + 2] = -y; } return m; };
export function tin(): Mesh {
  const b = new Builder(), R = 0.037, H = 0.082, tinC: Mat = { c: [0.7, 0.7, 0.68], m: 1 };
  b.lathe([[0, 0], [0.0005, R], [0.003, R + 0.001], [0.005, R]], tinC, 0, 0, 48);
  b.grid(64, 224, (u, v) => { const a = v * TAU; return [R * Math.cos(a), R * Math.sin(a), 0.005 + (H - 0.01) * u]; }, (u, v) => { const g = Math.abs((v * 4) % 1 - 0.5), cob = Math.pow(g / 0.17, 2) + Math.pow((u - 0.5) / 0.33, 2) < 1; return { c: u < 0.06 || u > 0.94 ? [0.85, 0.66, 0.2] : cob ? (Math.sin(u * 95) * Math.sin(v * 330) > -0.2 ? [0.95, 0.62, 0.05] : [0.7, 0.4, 0.03]) : [0.03, 0.2, 0.09] }; }, true);
  b.lathe([[H - 0.005, R], [H - 0.002, R + 0.001], [H, R], [H - 0.001, R - 0.0025], [H - 0.02, R - 0.003]], tinC, 0, 0, 48); b.lathe([[H - 0.012, R - 0.002], [H - 0.0115, 0]], { c: [0.6, 0.42, 0.08] }, 0, 0, 24);
  for (let i = 0; i < 46; i++) { const a = i * 2.4, r = (R - 0.007) * Math.sqrt((i + 0.4) / 46); kernel(b, [r * Math.cos(a), r * Math.sin(a), H - 0.008 + 0.0045 * ((i * 7) % 5) / 4 + 0.004 * (1 - r / R)], 0.0052, i * 1.7); }
  return upright(b);
}
/** Bakje aarde met wormen, deksel ernaast. */
export function tub(): Mesh {
  const b = new Builder(), k: Mat = { c: [0.62, 0.63, 0.58] };
  b.lathe([[0, 0], [0.0005, 0.036], [0.042, 0.045], [0.044, 0.048], [0.0455, 0.047], [0.043, 0.043], [0.03, 0.0415]], k, 0, 0, 48);
  b.grid(20, 40, (u, v) => { const a = v * TAU, r = 0.0425 * u; return [r * Math.cos(a), r * Math.sin(a), 0.041 + 0.003 * Math.sin(r * 420 + a * 3) * Math.sin(a * 5 + r * 200) * 0.7 + 0.005 * (1 - u)]; }, (u, v) => { const g = 0.6 + 0.8 * Math.abs(Math.sin(u * 77 + v * 141) * Math.sin(v * 233)); return { c: [0.07 * g, 0.042 * g, 0.024 * g], m: 2 }; });
  for (let n = 0; n < 6; n++) wormTube(b, Array.from({ length: 34 }, (_, i) => { const t = i / 33, a = n * 1.05 + t * (n % 2 ? 2.6 : -2.2), r = 0.008 + 0.029 * Math.abs(Math.sin(t * 2.4 + n * 0.9)); return [r * Math.cos(a), r * Math.sin(a), 0.0475 + 0.0035 * Math.sin(t * 9 + n * 2)] as V3; }), 0.0024);
  return upright(b);
}
/** Doosje met krioelende maden in zaagsel, deksel ertegenaan. */
export function maggotBox(): Mesh {
  const b = new Builder(), green: Mat = { c: [0.05, 0.2, 0.09] };
  b.lathe([[0, 0], [0.0005, 0.04], [0.03, 0.044], [0.032, 0.0462], [0.0335, 0.045], [0.031, 0.0418], [0.012, 0.04]], green, 0, 0, 56);
  b.grid(18, 40, (u, v) => { const a = v * TAU, r = 0.0415 * u; return [r * Math.cos(a), r * Math.sin(a), 0.0225 + 0.0016 * Math.sin(r * 800 + a * 7)]; }, (u, v) => { const g = 0.7 + 0.5 * Math.abs(Math.sin(u * 90 + v * 190)); return { c: [0.42 * g, 0.28 * g, 0.14 * g], m: 2 }; });
  for (let i = 0; i < 74; i++) { const a = i * 2.4, r = 0.036 * Math.sqrt((i + 0.5) / 74), w = i * 1.9, x = r * Math.cos(a), y = r * Math.sin(a), z = 0.0245 + 0.0035 * ((i * 7) % 5) / 4; b.tube(Array.from({ length: 11 }, (_, k) => { const t = k / 10 - 0.5; return [x + 0.0135 * t * Math.cos(w) - 0.004 * (0.25 - t * t) * Math.sin(w) * (i % 2 ? 1.6 : -1.6), y + 0.0135 * t * Math.sin(w) + 0.004 * (0.25 - t * t) * Math.cos(w) * (i % 2 ? 1.6 : -1.6), z + 0.0016 * Math.sin(t * 4 + i)] as V3; }), t => 0.0018 * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.05 + t * 0.93)), 0.5) * (0.6 + 0.5 * t), { c: i % 9 === 0 ? [0.72, 0.3, 0.2] : [0.8, 0.7, 0.48], m: 2 }, 8); }
  return upright(b);
}
/** Half witbrood met een afgesneden plak. */
export function loaf(): Mesh {
  const b = new Builder(), sq = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e), at = (a: number, k = 1): [number, number] => { const s = Math.sin(a); return [0.047 * k * sq(Math.cos(a), 0.55), 0.042 + 0.042 * k * (s > 0 ? sq(s, 0.62) * 1.12 : sq(s, 0.4))]; };
  const crust = (v: number, z: number): Mat => { const y = Math.sin(v * TAU), g = 0.88 + 0.16 * Math.sin(z * 900 + v * 40) * Math.sin(v * 130); return { c: mix([0.52 * g, 0.29 * g, 0.1 * g], [0.36 * g, 0.15 * g, 0.045 * g], y * 1.2), m: 2 }; };
  const crumb = (u: number, v: number): Mat => { const h = Math.sin(u * 61 + Math.sin(v * 53) * 2) * Math.sin(v * 97 + u * 20), k = h > 0.72 ? 0.66 : 1; return u > 0.93 ? { c: [0.5, 0.28, 0.1], m: 2 } : { c: [0.82 * k, 0.72 * k, 0.52 * k], m: 2 }; };
  b.grid(34, 60, (u, v) => { const z = -0.085 + 0.115 * u, k = Math.pow(Math.min(1, u * 5 + 0.05), 0.35), [x, y] = at(v * TAU, k); return [x, y - 0.0 + 0.0016 * Math.sin(u * 22) * Math.max(0, Math.sin(v * TAU)), z]; }, (_u, v, p) => crust(v, p[2]), true);
  b.grid(24, 60, (u, v) => { const [x, y] = at(v * TAU, u); return [x, y, 0.03]; }, crumb);
  // Plak, schuin ervoor
  const lay = (p: V3): V3 => { const c = Math.cos(0.95), s = Math.sin(0.95); return [p[0] + 0.012, p[1] * c - p[2] * s + 0.004, 0.092 - p[1] * s * -0.0 - p[1] * 0.62 + p[2] * c]; };
  for (const [z, f] of [[0.011, false], [0, true]] as const) b.grid(22, 56, (u, v) => { const [x, y] = at(v * TAU, u); return lay([x, y, z]); }, crumb, f); b.grid(3, 56, (u, v) => { const [x, y] = at(v * TAU); return lay([x, y, 0.011 * u]); }, (_u, v, p) => crust(v, p[0]), true);
  return b.done();
}
/** Drie ballen lokvoer op een berg kruim. */
export function groundbait(): Mesh {
  const b = new Builder(), lump = (c: V3, r: number, sd: number) => b.grid(44, 72, (u, v) => { const p = u * Math.PI, q = v * TAU, k = 1 + 0.035 * Math.sin(q * 5 + p * 7 + sd) * Math.sin(p * 6 + sd) + 0.018 * Math.sin(q * 17 + p * 13 + sd) * Math.sin(p * 19); return [c[0] + r * k * Math.sin(p) * Math.cos(q), c[1] + r * k * Math.cos(p), c[2] + r * k * Math.sin(p) * Math.sin(q)]; }, (u, v) => { const q = Math.sin(Math.round(u * 44) * 12.9898 + Math.round(v * 72) * 78.233 + sd) * 43758.5453, g = 2 * (q - Math.floor(q)) - 1, h = Math.sin(g * 40); return { c: g > 0.86 ? [0.78, 0.5, 0.09] : g > 0.82 ? [0.45, 0.07, 0.04] : g < -0.8 ? [0.1, 0.06, 0.03] : [0.36 + 0.07 * h, 0.23 + 0.05 * h, 0.1], m: 2 }; }, false);
  lump([-0.036, 0.034, 0.004], 0.034, 1); lump([0.034, 0.033, 0.012], 0.033, 4); lump([0.002, 0.082, 0.004], 0.032, 7);
  for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 0.05 + 0.042 * Math.sqrt(((i * 37) % 70) / 70), k = 0.0016 + 0.0016 * ((i * 13) % 7) / 7; b.ball([r * Math.cos(a), k * 0.7, r * Math.sin(a) * 0.72], [k, k * 0.8, k], { c: i % 5 ? [0.36, 0.23, 0.1] : [0.76, 0.5, 0.1], m: 2 }, 5); }
  return b.done();
}
/** Klosje topelastiek, met het elastiek in een lus. */
export function elastic(): Mesh {
  const b = new Builder(), red: V3 = [0.62, 0.05, 0.03], rim: Mat = { c: [0.72, 0.73, 0.72] };
  for (const s of [-1, 1]) b.lathe([[s * 0.009, 0], [s * 0.0092, 0.029], [s * 0.0108, 0.0305], [s * 0.0124, 0.029], [s * 0.0124, 0.01], [s * 0.011, 0]], rim, 0, 0, 56);
  b.lathe([[-0.009, 0.0235], [0.009, 0.0235]], t => ({ c: Math.sin(t * 64) > -0.2 ? red : [0.34, 0.02, 0.014], m: 2 }), 0, 0, 56);
  b.tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = t * 5.4; return [0.0245 + 0.034 * Math.sin(t * Math.PI) * (1 + 0.25 * Math.sin(a)), 0.004 + 0.021 * Math.sin(a) - 0.026 * t, 0.004 + 0.008 * Math.sin(t * 9)] as V3; }), 0.0012, { c: red, m: 2 }, 8);
  b.ball([0.0245, -0.0265, 0.007], [0.0026, 0.004, 0.0026], { c: [0.03, 0.03, 0.03] }, 8); return b.done();
}
/** Schepnet met gerubberd net; de steel wijst naar achteren. */
export function net(): Mesh {
  const b = new Builder(), alu: Mat = { c: [0.55, 0.57, 0.58], m: 1 }, mesh: Mat = { c: [0.05, 0.09, 0.07], m: 2 }, A = 0.2, B = 0.24, D = 0.2;
  const rim = (a: number): V3 => [A * Math.cos(a), 0, B * Math.sin(a) + 0.12]; b.tube(Array.from({ length: 61 }, (_, i) => rim((i / 60) * TAU)), 0.0058, alu, 10);
  const bag = (u: number, a: number): V3 => { const k = Math.pow(1 - Math.pow(u, 2.6), 0.5), p = rim(a); return [p[0] * k, -D * u, (p[2] - 0.12) * k + 0.12]; };
  for (let i = 0; i < 34; i++) for (const s of [-1, 1]) b.tube(Array.from({ length: 15 }, (_, j) => bag((j / 14) * 0.99, (i / 34) * TAU + s * (j / 14) * 1.05)), 0.0011, mesh, 4);
  b.tube([[0, 0, -0.12], [0, 0.004, -0.2]], 0.015, { c: [0.02, 0.02, 0.022] }, 16); b.tube([[0, 0.004, -0.19], [0, 0.012, -0.5]], 0.0095, alu, 14); b.tube([[0, 0.0118, -0.49], [0, 0.0148, -0.62]], t => 0.0125 + 0.0012 * Math.sin(t * 28), { c: [0.03, 0.03, 0.032], m: 2 }, 16); return b.done();
}
/** Polaroidbril: dun montuur, amberkleurige glazen, pootjes half open. */
export function shades(): Mesh {
  const b = new Builder(), fr: Mat = { c: [0.025, 0.024, 0.022] }, W = 0.0275, H = 0.019, sq = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e), dome = (x: number) => 0.018 - 5.2 * x * x;
  for (const s of [-1, 1]) {
    const at = (a: number, k = 1): V3 => { const x = s * 0.0335 + W * k * sq(Math.cos(a), 0.78), y = 0.021 + H * k * sq(Math.sin(a), 0.72) - 0.0025 * k * Math.cos(a) * s; return [x, y, dome(x)]; };
    b.tube(Array.from({ length: 57 }, (_, i) => at((i / 56) * TAU)), 0.0022, fr, 10);
    for (const f of [false, true]) b.grid(12, 40, (u, v) => { const p = at(v * TAU, u * 0.99); return [p[0], p[1], p[2] + (f ? -0.0021 : 0.0006)]; }, (_u, _v, p) => { const k = Math.min(1, Math.max(0, (p[1] - 0.004) / 0.034)); return { c: mix([0.34, 0.15, 0.03], [0.05, 0.022, 0.012], k), m: 0.75 }; }, f);
    const e = s * 0.0625; b.tube([[e - s * 0.002, 0.031, dome(e) + 0.001], [e + s * 0.003, 0.0315, dome(e) - 0.006], [e + s * 0.001, 0.031, dome(e) - 0.04], [e - s * 0.006, 0.027, dome(e) - 0.085], [e - s * 0.01, 0.009, dome(e) - 0.115]], t => 0.0022 + 0.0008 * t, fr, 10);
  }
  b.tube([[-0.0075, 0.027, dome(0.006)], [0, 0.031, dome(0) + 0.001], [0.0075, 0.027, dome(0.006)]], 0.0022, fr, 10); return b.done();
}
/** Werphengel in delen met de beginnersmolen erop. */
export function castingRod(): Mesh {
  const b = new Builder(), r = reel(false), n = r.data.length; for (let i = 0; i < n; i++) b.v.push(r.data[i]); for (const i of r.index) b.ix.push(i);
  const cork = (t: number): Mat => ({ c: mix([0.4, 0.25, 0.13], [0.56, 0.38, 0.21], Math.abs(Math.sin(t * 90)) * 0.8), m: 2 }), blank: Mat = { c: [0.03, 0.032, 0.038] }, wrap: Mat = { c: [0.4, 0.07, 0.025] };
  b.lathe([[-0.262, 0], [-0.258, 0.014], [-0.24, 0.0145], [-0.235, 0.0125], [-0.08, 0.0118]], t => cork(t), 0, 0, 24); b.lathe([[-0.08, 0.0125], [0.075, 0.0125]], { c: [0.03, 0.03, 0.032] }, 0, 0, 24); b.lathe([[0.075, 0.0132], [0.09, 0.0128], [0.15, 0.0108], [0.156, 0.007]], t => cork(t), 0, 0, 24); b.lathe([[0.155, 0.0062], [0.34, 0.0054], [0.341, 0]], blank, 0, 0, 14);
  const eye = (y: number, z: number, R: number) => { b.ring([0, y - R - 0.006, z], R, 0.0011, { c: STEEL, m: 1 }); for (const s of [-1, 1]) b.tube([[s * R * 0.8, y - R - 0.006, z], [0, y - 0.003, z + 0.016]], 0.0008, { c: STEEL, m: 1 }, 6); b.lathe([[z + 0.008, 0.0052], [z + 0.024, 0.0052]], wrap, 0, y, 12); };
  eye(0, 0.27, 0.0125);
  for (const [y, r0, r1, R] of [[0.036, 0.0052, 0.0038, 0.009], [0.062, 0.0036, 0.0016, 0.0055]]) { b.lathe([[-0.26, 0], [-0.259, r0], [0.34, r1], [0.341, 0]], blank, 0, y, 12); for (const z of y < 0.05 ? [-0.12, 0.15] : [-0.16, 0.02, 0.18]) eye(y, z, R * (1 - 0.2 * z)); b.lathe([[-0.262, r0 + 0.001], [-0.235, r0 + 0.0008]], wrap, 0, y, 12); }
  return b.done();
}

/** Zelfde vorm, maar om de x-as gedraaid (voor spoelen dwars op de hengel). */
function across(to: Builder, make: (b: Builder) => void, y: number, z: number) {
  const m = new Builder(); make(m); const s = to.v.length / 11, v = m.v;
  for (let i = 0; i < v.length; i += 11) { const r = v.slice(i, i + 11); for (const o of [0, 3]) [r[o], r[o + 1], r[o + 2]] = [r[o + 2], r[o], r[o + 1]]; r[1] += y; r[2] += z; to.v.push(...r); }
  for (const i of m.ix) to.ix.push(s + i);
}
/** Ronde baitcaster boven op de hengel; spoel en slinger draaien om de x-as door y = CAST_AXIS. */
export const CAST_AXIS = 0.043;
export function castReel(): Mesh {
  const b = new Builder(), wine: V3 = [0.3, 0.014, 0.018], alu: Mat = { c: [0.72, 0.72, 0.73], m: 1 }, black: V3 = [0.02, 0.02, 0.022], y = CAST_AXIS;
  // Voet en zadel
  b.grid(14, 14, (u, v) => { const a = v * TAU, q = 0.036 - 0.072 * u, r = Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * u)), 0.4); return [0.009 * r * Math.cos(a), 0.0135 + 0.003 * r * Math.sin(a), q]; }, () => alu, true);
  b.grid(6, 24, (u, v) => { const a = v * TAU; return [0.0125 * Math.cos(a), 0.014 + 0.009 * u, 0.013 * Math.sin(a) * (1 + 0.25 * u)]; }, () => alu, true);
  // Zijplaten: gewelfd, diep rood met zilveren rand
  for (const s of [-1, 1]) across(b, m => m.lathe(s > 0 ? [[0.0195, 0.0245], [0.021, 0.0262], [0.0245, 0.0262], [0.026, 0.025], [0.0275, 0.0235], [0.031, 0.018], [0.0325, 0.009], [0.0328, 0]] : [[-0.0328, 0], [-0.0325, 0.009], [-0.031, 0.018], [-0.0275, 0.0235], [-0.026, 0.025], [-0.0245, 0.0262], [-0.021, 0.0262], [-0.0195, 0.0245]], t => ((s > 0 ? t : 1 - t) < 0.42 ? alu : { c: wine }), 0, 0, 56), y, 0);
  // Spoel met zware gele lijn, en stijlen eromheen
  across(b, m => { m.lathe([[-0.0195, 0.0215], [-0.0175, 0.0215], [-0.017, 0.0165]], { ...alu }, 0, 0, 44); m.lathe([[0.017, 0.0165], [0.0175, 0.0215], [0.0195, 0.0215]], { ...alu }, 0, 0, 44); m.lathe([[-0.0172, 0.0172], [0, 0.0182], [0.0172, 0.0172]], t => ({ c: Math.sin(t * 190) > 0 ? [0.5, 0.53, 0.09] : [0.34, 0.37, 0.05], m: 2 }), 0, 0, 44); }, y, 0);
  for (const a of [0.55, 2.55, -2.1]) b.tube([[-0.021, y + 0.0238 * Math.sin(a), 0.0238 * Math.cos(a)], [0.021, y + 0.0238 * Math.sin(a), 0.0238 * Math.cos(a)]], 0.0019, alu, 10);
  // Lijngeleider voorop
  b.tube([[-0.02, y - 0.006, 0.0295], [0.02, y - 0.006, 0.0295]], 0.0021, alu, 10); b.ring([0, y + 0.0015, 0.0295], 0.0034, 0.0011, alu); b.ball([0, y - 0.0055, 0.0295], [0.0042, 0.0032, 0.0034], { c: black }, 8);
  // Duimbalk, sterslip en dubbele slinger rechts
  b.tube([[-0.017, y - 0.008, -0.0268], [0.017, y - 0.008, -0.0268]], 0.0036, { c: black, m: 2 }, 12);
  across(b, m => m.lathe([[0.032, 0.007], [0.039, 0.0062], [0.043, 0.0058], [0.0435, 0]], { ...alu, part: 3 }, 0, 0, 20), y, 0);
  for (let k = 0; k < 5; k++) { const a = (k * TAU) / 5; b.tube([[0.0365, y, 0], [0.0365, y + 0.0135 * Math.sin(a), 0.0135 * Math.cos(a)]], t => 0.0021 + 0.0008 * t, { ...alu, part: 3 }, 8); b.ball([0.0365, y + 0.0145 * Math.sin(a), 0.0145 * Math.cos(a)], [0.0026, 0.0033, 0.0033], { ...alu, part: 3 }, 8); }
  b.tube([[0.0415, y - 0.036, 0], [0.0425, y, 0], [0.0415, y + 0.036, 0]], t => 0.0032 + 0.0012 * Math.sin(t * Math.PI), { ...alu, part: 3 }, 10);
  for (const s of [-1, 1]) { b.tube([[0.0415, y + s * 0.036, 0], [0.0475, y + s * 0.036, 0]], 0.0017, { ...alu, part: 3 }, 8); b.ball([0.0545, y + s * 0.036, 0], [0.0095, 0.0068, 0.0068], { c: [0.44, 0.29, 0.16], m: 2, part: 3 }, 12); }
  return b.done();
}
const cork = (t: number): Mat => ({ c: mix([0.4, 0.25, 0.13], [0.56, 0.38, 0.21], Math.abs(Math.sin(t * 90)) * 0.8), m: 2 });
/** Korte baitcasthengel in twee delen, molen en ogen bovenop. */
export function baitcastRod(): Mesh {
  const b = new Builder(), r = castReel(), n = r.data.length; for (let i = 0; i < n; i++) b.v.push(r.data[i]); for (const i of r.index) b.ix.push(i);
  const blank: Mat = { c: [0.03, 0.032, 0.038] }, wrap: Mat = { c: [0.32, 0.02, 0.025] };
  b.lathe([[-0.272, 0], [-0.268, 0.0138], [-0.235, 0.0142], [-0.23, 0.012], [-0.06, 0.0118]], cork, 0, 0, 24); b.lathe([[-0.06, 0.0128], [0.05, 0.0126]], { c: [0.03, 0.03, 0.032] }, 0, 0, 24); b.lathe([[0.05, 0.0125], [0.1, 0.0105], [0.106, 0.007]], cork, 0, 0, 24); b.lathe([[0.105, 0.0066], [0.34, 0.0056], [0.341, 0]], blank, 0, 0, 14);
  b.tube([[0, -0.009, -0.022], [0, -0.024, -0.028], [0, -0.033, -0.022]], t => 0.0052 - 0.002 * t, { c: [0.03, 0.03, 0.032] }, 12);
  const eye = (y: number, z: number, R: number) => { b.ring([0, y + R + 0.006, z], R, 0.0011, { c: STEEL, m: 1 }); for (const s of [-1, 1]) b.tube([[s * R * 0.8, y + R + 0.006, z], [0, y + 0.003, z + 0.013]], 0.0008, { c: STEEL, m: 1 }, 6); b.lathe([[z + 0.006, 0.0062], [z + 0.021, 0.006]], wrap, 0, y, 12); };
  eye(0, 0.21, 0.008); b.lathe([[-0.27, 0], [-0.269, 0.0054], [0.34, 0.0019], [0.341, 0]], blank, 0, -0.05, 12); b.lathe([[-0.271, 0.0066], [-0.24, 0.0063]], wrap, 0, -0.05, 12);
  for (const [z, R] of [[-0.17, 0.0065], [-0.02, 0.0055], [0.12, 0.0046], [0.24, 0.004]]) eye(-0.05, z, R); return b.done();
}
/** Bamboestok in drie delen met messing bussen. */
export function bambooRod(): Mesh {
  const b = new Builder();
  for (const [y, r0, r1, sd] of [[-0.021, 0.0125, 0.0105, 1], [0.006, 0.0098, 0.0072, 2.3], [0.027, 0.0066, 0.0034, 3.7]]) {
    const node = (z: number) => Math.pow(Math.max(0, 1 - Math.abs((((z + 0.31) * 9 + sd) % 1) - 0.5) / 0.09), 1);
    b.grid(120, 18, (u, v) => { const z = -0.3 + 0.62 * u, a = v * TAU, r = (r0 + (r1 - r0) * u) * (1 + 0.09 * node(z)); return [r * Math.cos(a), y + r * Math.sin(a), z]; }, (u, v, p) => { const k = node(p[2]), g = 0.85 + 0.15 * Math.sin(v * 40 + Math.sin(u * 9) * 2); return { c: mix([0.62 * g, 0.38 * g, 0.13 * g], [0.2, 0.09, 0.03], k * 0.85) }; }, true);
    b.lathe([[-0.303, 0], [-0.302, r0 * 1.12], [-0.262, r0 * 1.1]], { c: GOLD, m: 1 }, 0, y, 22); b.lathe([[0.295, r1 * 1.12], [0.322, r1 * 1.12], [0.323, 0]], { c: GOLD, m: 1 }, 0, y, 22);
  }
  return b.done();
}
/** Telescopische carbon stok, een stukje uitgeschoven. */
export function carbonRod(): Mesh {
  const b = new Builder(), weave = (t: number, a: number): Mat => ({ c: Math.sin(t * 230 + a * 6) * Math.sin(t * 230 - a * 6) > 0 ? [0.018, 0.019, 0.022] : [0.04, 0.042, 0.048] });
  b.lathe([[-0.34, 0], [-0.338, 0.0145], [-0.325, 0.0152], [-0.31, 0.0145]], { c: [0.02, 0.02, 0.02], m: 2 }, 0, 0, 26);
  const part = (z0: number, z1: number, r0: number, r1: number) => { b.grid(70, 36, (u, v) => { const a = v * TAU, r = r0 + (r1 - r0) * u; return [r * Math.cos(a), r * Math.sin(a), z0 + (z1 - z0) * u]; }, (u, v) => weave(u, v * TAU), true); b.lathe([[z1 - 0.024, r1 + 0.0006], [z1 - 0.002, r1 + 0.0006], [z1, 0]], { c: [0.5, 0.035, 0.02] }, 0, 0, 24); b.lathe([[z1 - 0.029, r1 + 0.0007], [z1 - 0.024, r1 + 0.0007]], { c: GOLD, m: 1 }, 0, 0, 24); };
  part(-0.31, 0.03, 0.0142, 0.0128); part(0.03, 0.14, 0.0106, 0.0102); part(0.14, 0.23, 0.0081, 0.0077); part(0.23, 0.3, 0.0057, 0.0053); b.lathe([[0.3, 0.0032], [0.36, 0.0027], [0.361, 0]], { c: [0.03, 0.03, 0.034] }, 0, 0, 14);
  b.lathe([[-0.29, 0.0149], [-0.13, 0.0143]], t => ({ c: Math.sin(t * 150) > 0.2 ? [0.03, 0.03, 0.03] : [0.05, 0.05, 0.052], m: 2 }), 0, 0, 26);
  return b.done();
}

/** Poldermolen: achtkant met riet, witte kap en een draaiend wiekenkruis (deel 1, om de as op y = MILL_AXIS). */
export const MILL_AXIS = 10.6;
export function windmill(): Mesh {
  const b = new Builder(), thatch: V3 = [0.12, 0.095, 0.06], white: V3 = [0.62, 0.6, 0.55], green: V3 = [0.025, 0.075, 0.045], wood: V3 = [0.16, 0.09, 0.045];
  const oct = (y: number, r: number, a: number): V3 => { const k = Math.PI / 4, m = ((a % k) + k) % k - k / 2, q = (r * Math.cos(k / 2)) / Math.cos(m); return [q * Math.cos(a), y, q * Math.sin(a)]; };
  b.grid(3, 64, (u, v) => oct(-0.2 + 2.2 * u, 3.4 - 0.12 * u, v * TAU), (_u, v, p) => ({ c: Math.abs(p[0]) < 0.5 && p[2] > 0 && p[1] < 1.9 ? green : Math.sin(p[1] * 60) > 0.9 || Math.floor(v * 80) % 9 === 0 ? [0.2, 0.09, 0.06] : [0.27, 0.12, 0.075] }), true);
  b.grid(26, 64, (u, v) => oct(2 + 7.6 * u, 3.32 - 1.55 * u + 0.12 * Math.pow(u, 3), v * TAU), (u, v, p) => { const g = 0.75 + 0.45 * Math.abs(Math.sin(v * 311 + Math.sin(u * 40) * 2)); return { c: Math.abs(p[0]) < 0.26 && p[2] > 0 && Math.abs(p[1] - 5.4) < 0.36 ? white : [thatch[0] * g, thatch[1] * g, thatch[2] * g], m: 2 }; }, true);
  b.grid(18, 28, (u, v) => { const a = u * Math.PI * 0.5, q = v * TAU; return [1.75 * Math.cos(a) * Math.cos(q), 9.5 + 1.9 * Math.sin(a), 0.1 + 2.15 * Math.cos(a) * Math.sin(q)]; }, () => ({ c: [0.1, 0.08, 0.052], m: 2 }), true);
  b.tube([[0, MILL_AXIS, 1.2], [0, MILL_AXIS, 2.95]], 0.24, { c: wood }, 10); b.ball([0, MILL_AXIS, 2.98], [0.34, 0.34, 0.3], { c: [0.5, 0.05, 0.03], part: 1 }, 10);
  // Staart met schoren
  for (const s of [-1, 0, 1]) b.tube([[s * 1.3, 9.7, -1.5], [s * 0.35, 1.2, -5.2]], 0.085, { c: white }, 6);
  for (let k = 0; k < 4; k++) {
    const a = (k * TAU) / 4 + 0.4, c = Math.cos(a), s = Math.sin(a), at = (r: number, w: number, z: number): V3 => [c * r - s * w, MILL_AXIS + s * r + c * w, z];
    b.tube([at(0, 0, 2.9), at(8.2, 0, 2.9)], t => 0.13 - 0.07 * t, { c: white, part: 1 }, 7);
    for (let i = 0; i <= 15; i++) { const r = 1.4 + (6.7 * i) / 15; b.tube([at(r, -0.32, 2.86), at(r, 1.35, 2.98)], 0.028, { c: wood, part: 1 }, 4); }
    for (const w of [0.5, 0.95, 1.35]) b.tube([at(1.4, w, 2.93), at(8.1, w, 2.93)], 0.026, { c: wood, part: 1 }, 4);
    for (const f of [false, true]) b.grid(8, 4, (u, v) => at(1.7 + 4.3 * u, 0.1 + 1.2 * v, 2.9 + 0.05 * Math.sin(v * 3) + (f ? 0.02 : 0)), () => ({ c: [0.55, 0.45, 0.34], part: 1 }), f);
  }
  return b.done();
}
/** Houten steiger: jij staat op (0, 0), de planken lopen achter je naar de kant (-z). */
export function pier(): Mesh {
  const b = new Builder(), r = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
  for (let i = 0; i < 67; i++) { const z = 2.6 - i * 0.135, g = 0.72 + 0.5 * r(i), y = -0.012 + 0.012 * r(i + 7), w = 0.72 + 0.03 * r(i + 3), c: V3 = [0.19 * g, 0.16 * g, 0.125 * g];
    b.grid(8, 20, (u, v) => { const a = v * TAU, q = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), 0.3); return [w * (u * 2 - 1), y + 0.02 * q(Math.sin(a)), z + 0.061 * q(Math.cos(a))]; }, (_u, _v, p) => { const k = 0.78 + 0.35 * Math.abs(Math.sin(p[2] * 210 + Math.sin(p[0] * 7 + i) * 1.6)); return { c: Math.abs(Math.abs(p[0]) - 0.55) < 0.012 && Math.abs(p[2] - z) < 0.012 ? [0.05, 0.045, 0.04] : [c[0] * k, c[1] * k, c[2] * k], m: 2 }; });
  }
  for (const s of [-1, 1]) { b.tube([[s * 0.55, -0.08, 2.6], [s * 0.55, -0.08, -6.4]], 0.055, { c: [0.1, 0.085, 0.065] }, 8); for (const [z, h] of [[2.5, 0.66], [0.2, 0.04], [-2, 0.5], [-5.2, 0.04]]) { b.tube([[s * 0.8, -1.6, z], [s * 0.8, h, z]], 0.075, { c: [0.13, 0.11, 0.085], m: 2 }, 14); b.ball([s * 0.8, h, z], [0.075, 0.02, 0.075], { c: [0.24, 0.21, 0.17], m: 2 }, 8); } }
  // Touw om de voorste paal
  b.tube(Array.from({ length: 60 }, (_, i) => { const a = i * 0.32; return [0.8 + 0.09 * Math.cos(a), 0.4 + 0.006 * i * 0.5, 2.5 + 0.09 * Math.sin(a)] as V3; }), 0.012, { c: [0.36, 0.29, 0.18], m: 2 }, 6);
  return b.done();
}
/** Omgevallen den, half in het water: van de kant (oorsprong) naar +z. */
export function fallen(): Mesh {
  const b = new Builder(), N = 40, path: V3[] = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [0.35 * Math.sin(t * 3), 0.85 - 1.05 * t + 0.12 * Math.sin(t * 7), -1.2 + 8.6 * t]; });
  const bark = (u: number, v: number, p: V3): Mat => { const g = 0.6 + 0.6 * Math.abs(Math.sin(v * 41 + Math.sin(u * 60) * 1.7)), moss = Math.sin(v * TAU) > 0.35 ? 0.75 : 0, c: V3 = [0.15 * g, 0.105 * g, 0.075 * g]; return { c: mix(p[1] < 0.06 ? [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45] : c, [0.07, 0.115, 0.03], p[1] > 0.1 ? moss : 0), m: 2 }; };
  b.grid(N, 20, (u, v) => { const x = u * N, i = Math.min(Math.floor(x), N - 1), t = x - i, a = v * TAU, r = (0.21 - 0.14 * u) * (1 + 0.06 * Math.sin(a * 5 + u * 20)); return [path[i][0] + (path[i + 1][0] - path[i][0]) * t + r * Math.cos(a), path[i][1] + (path[i + 1][1] - path[i][1]) * t + r * Math.sin(a), path[i][2] + (path[i + 1][2] - path[i][2]) * t]; }, bark, true);
  for (let k = 0; k < 13; k++) { const p = path[12 + k * 2], a = 0.3 + ((k * 2.4) % 2.6), L = 0.5 + 0.9 * Math.abs(Math.sin(k * 3.1)); b.tube([p, [p[0] + Math.cos(a) * L * 0.6, p[1] + Math.sin(a) * L * 0.7, p[2] + L * 0.5 * Math.sin(k * 5.3)], [p[0] + Math.cos(a) * L, p[1] + Math.sin(a) * L * (0.8 + 0.3 * Math.sin(k * 2.1)), p[2] + L * 0.95 * Math.sin(k * 5.3 + 0.4)]], t => 0.032 * (1 - 0.8 * t), { c: [0.12, 0.095, 0.075], m: 2 }, 6); }
  for (let k = 0; k < 9; k++) { const a = k * 0.7; b.tube([[0, 0.85, -1.15], [0.45 * Math.cos(a), 0.85 + 0.45 * Math.sin(a), -1.4], [0.85 * Math.cos(a + 0.3), 0.85 + 0.8 * Math.sin(a + 0.2), -1.35]], t => 0.07 * (1 - 0.85 * t), { c: [0.1, 0.075, 0.055], m: 2 }, 6); }
  return b.done();
}
