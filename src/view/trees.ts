/** Bomen die takken krijgen zoals echte: stam, zijtakken, twijgen en daaraan plukken blad. Maten in meters. */
import { Rng, clamp } from '../sim/rng.ts';
import type { Mesh } from './mesh.ts';
type V3 = [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Volgorde bepaalt het vakje op de bomenkaart en de bladkleur in de shader. */
export const KINDS = ['eik', 'eik2', 'els', 'populier', 'knotwilg', 'knotwilg2', 'berk', 'struik', 'den', 'spar'] as const;
export type Kind = (typeof KINDS)[number];
/** Welk bladtakje: 0 breed, 1 smal (wilg), 2 klein, 3 gelobd (eik). */
const SPRIG: Record<Kind, number> = { eik: 3, eik2: 3, els: 0, populier: 2, knotwilg: 1, knotwilg2: 1, berk: 2, struik: 0, den: 1, spar: 1 };
interface Leafy { p: V3; d: V3; size: number }

export function tree(kind: Kind): Mesh {
  const r = new Rng(KINDS.indexOf(kind) * 97 + 13), v: number[] = [], ix: number[] = [], leaves: Leafy[] = [];
  const bark = kind === 'berk' ? 0.95 : kind === 'populier' ? 0.5 : kind.startsWith('knot') ? 0.36 : kind === 'els' ? 0.28 : kind === 'den' ? 0.42 : 0.22;
  const push = (p: V3, n: V3, s: number, t: number, a: number, b: number, c: number, d: number) => { v.push(...p, ...n, s, t, a, b, c, d); };

  const limb = (path: V3[], rad: (t: number) => number, sides: number) => {
    const N = path.length - 1, s0 = v.length / 12; let s: V3 = [1, 0, 0];
    path.forEach((p, i) => {
      const d = unit(add(path[Math.min(i + 1, N)], path[Math.max(i - 1, 0)], -1)); s = unit(add(s, d, -(s[0] * d[0] + s[1] * d[1] + s[2] * d[2]))); const u = cross(d, s), R = rad(i / N);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * 6.2832, n = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)), rough = 1 + (R > 0.08 ? 0.1 * Math.sin(a * 5 + i) + 0.07 * Math.sin(a * 11 + i * 2) : 0); push(add(p, n, R * rough), n, j / sides, p[1], 0, bark, 1, 0); if (i && j) { const q = s0 + i * (sides + 1) + j; ix.push(q, q - 1, q - sides - 2, q, q - sides - 2, q - sides - 1); } }
    });
  };
  /** Kromme tak: `rise` buigt omhoog (of omlaag als negatief), `wob` is grilligheid. */
  const grow = (p: V3, d: V3, len: number, segs: number, rise: number, wob: number): V3[] => {
    const out: V3[] = [p]; for (let i = 0; i < segs; i++) { d = unit([d[0] + r.range(-wob, wob), d[1] + rise + r.range(-wob, wob) * 0.6, d[2] + r.range(-wob, wob)]); p = add(p, d, len / segs); out.push(p); } return out;
  };
  const on = (path: V3[], t: number): { p: V3; d: V3 } => { const x = clamp(t, 0, 0.999) * (path.length - 1), i = Math.floor(x), d = add(path[i + 1], path[i], -1); return { p: add(path[i], d, x - i), d: unit(d) }; };
  /** Zijrichting onder hoek `a` met de tak, gedraaid over `spin`. */
  const fork = (d: V3, a: number, spin: number): V3 => { const s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), u = cross(d, s); return unit(add([d[0] * Math.cos(a), d[1] * Math.cos(a), d[2] * Math.cos(a)], add([s[0] * Math.cos(spin), s[1] * Math.cos(spin), s[2] * Math.cos(spin)], u, Math.sin(spin)), Math.sin(a))); };
  const tuft = (path: V3[], n: number, from: number, size: number) => { for (let i = 0; i < n; i++) { const q = on(path, from + (1 - from) * ((i + r.next()) / n)); leaves.push({ p: q.p, d: fork(q.d, r.range(0.2, 1.1), r.range(0, 6.28)), size: size * r.range(0.75, 1.2) }); } };

  if (kind === 'eik' || kind === 'eik2' || kind === 'els') {
    const els = kind === 'els', stems = els ? 3 : 1;
    for (let s = 0; s < stems; s++) {
      const lean = s * 2.1, trunk = grow([els ? 0.25 * Math.cos(lean) : 0, -0.15, els ? 0.25 * Math.sin(lean) : 0], unit([els ? 0.16 * Math.cos(lean) : 0.03, 1, els ? 0.16 * Math.sin(lean) : 0.02]), els ? 8.6 : 6.6, 12, 0.02, els ? 0.05 : 0.09), R = els ? 0.13 : 0.31;
      limb(trunk, t => R * (1 - 0.78 * t) * (1 + 0.55 * Math.exp(-t * 26)), 14);
      const n = els ? 13 : 15; let spin = r.range(0, 6);
      for (let i = 0; i < n; i++) {
        spin += 2.4; const t = (els ? 0.2 : 0.3) + (els ? 0.78 : 0.7) * (i / (n - 1)), q = on(trunk, t), len = els ? 2.5 * Math.sin(Math.PI * (0.22 + 0.7 * t)) + 0.3 : (kind === 'eik' ? 4.3 : 3.7) * (1.05 - 0.55 * t) * r.range(0.8, 1.15);
        const b = grow(q.p, fork(q.d, els ? 0.95 : 1.25 - 0.75 * t, spin), len, 7, els ? 0.05 : 0.07, els ? 0.1 : 0.17), br = R * (1 - 0.78 * t) * 0.55; limb(b, x => br * (1 - 0.8 * x), 8);
        const m = els ? 5 : 7; for (let j = 0; j < m; j++) { const w = on(b, 0.22 + 0.78 * ((j + 0.6) / m)), c = grow(w.p, fork(w.d, r.range(0.5, 1), r.range(0, 6.28)), len * (els ? 0.36 : 0.42) * (1.15 - 0.5 * (j / m)), 5, 0.05, 0.16); limb(c, x => br * 0.3 * (1 - 0.8 * x), 5); tuft(c, els ? 8 : 11, 0.15, els ? 0.55 : 0.62); }
        tuft(b, 5, 0.55, 0.6);
      }
    }
  } else if (kind === 'populier' || kind === 'berk') {
    const berk = kind === 'berk', H = berk ? 9.9 : 10.4, trunk = grow([0, -0.15, 0], [0.01, 1, 0], H, 16, 0.02, berk ? 0.045 : 0.02), R = berk ? 0.13 : 0.19; limb(trunk, t => R * (1 - 0.9 * t) * (1 + 0.4 * Math.exp(-t * 34)), 12);
    const n = berk ? 34 : 54; let spin = 0;
    for (let i = 0; i < n; i++) {
      spin += 2.4; const t = (berk ? 0.26 : 0.13) + (berk ? 0.73 : 0.86) * (i / (n - 1)), q = on(trunk, t), len = berk ? 2.7 * Math.pow(1.05 - t, 0.62) * r.range(0.75, 1.1) : 2.5 * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * t)), 0.7) * r.range(0.8, 1.1);
      const b = grow(q.p, fork(q.d, berk ? 0.9 : 0.42, spin), len, 7, berk ? -0.045 : 0.06, 0.07), br = R * (1 - 0.9 * t) * 0.42 + 0.006; limb(b, x => br * (1 - 0.8 * x), 6);
      const m = berk ? 5 : 3; for (let j = 0; j < m; j++) { const w = on(b, 0.25 + 0.75 * ((j + 0.7) / m)), c = grow(w.p, fork(w.d, 0.6, r.range(0, 6.28)), berk ? 0.95 : 0.75, 5, berk ? -0.2 : 0.06, 0.08); limb(c, x => 0.008 * (1 - 0.6 * x), 4); tuft(c, berk ? 6 : 7, 0.05, berk ? 0.4 : 0.5); }
      tuft(b, berk ? 3 : 5, 0.35, berk ? 0.38 : 0.5);
    }
  } else if (kind === 'den') {
    // Grove den: lange kale stam, brede pluizige etages bovenin
    const trunk = grow([0, -0.15, 0], unit([0.03, 1, 0.01]), 10.3, 16, 0.02, 0.045); limb(trunk, t => 0.17 * (1 - 0.72 * t) * (1 + 0.4 * Math.exp(-t * 34)), 12); let spin = 0;
    for (let i = 0; i < 26; i++) { spin += 2.4; const t = 0.52 + 0.47 * (i / 25), q = on(trunk, t), len = 2.7 * Math.pow(Math.sin(Math.PI * (0.2 + 0.72 * (t - 0.52) / 0.48)), 0.8) * r.range(0.7, 1.15), b = grow(q.p, fork(q.d, 1.25 - 0.5 * (t - 0.5), spin), len, 6, 0.07, 0.12); limb(b, x => 0.045 * (1 - 0.8 * x), 6); for (let j = 0; j < 5; j++) { const w = on(b, 0.35 + 0.65 * ((j + 0.7) / 5)), c = grow(w.p, fork(w.d, 0.9, r.range(0, 6.28)), 0.75, 4, 0.14, 0.1); limb(c, x => 0.012 * (1 - 0.6 * x), 4); tuft(c, 9, 0.1, 0.42); } tuft(b, 7, 0.55, 0.44); }
    for (let i = 0; i < 5; i++) { const q = on(trunk, 0.25 + 0.05 * i), b = grow(q.p, fork(q.d, 1.45, i * 2.4), r.range(0.3, 0.8), 4, -0.03, 0.1); limb(b, x => 0.022 * (1 - 0.85 * x), 5); }
  } else if (kind === 'spar') {
    const trunk = grow([0, -0.15, 0], [0, 1, 0], 11.2, 14, 0.02, 0.008); limb(trunk, t => 0.15 * (1 - 0.93 * t), 10); let spin = 0;
    for (let i = 0; i < 84; i++) { spin += 2.4; const t = 0.07 + 0.92 * Math.pow(i / 83, 0.92), q = on(trunk, t), len = (2.75 * Math.pow(1 - t, 0.85) + 0.18) * r.range(0.8, 1.1), b = grow(q.p, fork(q.d, 1.62 - 0.55 * t, spin), len, 6, i % 3 ? 0.02 : 0.05, 0.035); limb(b, x => 0.026 * (1 - t * 0.6) * (1 - 0.8 * x), 5); tuft(b, Math.ceil(4 + 10 * len / 2.7), 0.12, 0.5); for (const g of [-1, 1]) { const w = on(b, 0.5), c = grow(w.p, fork(w.d, 0.75 * g, 0), len * 0.42, 4, -0.01, 0.05); tuft(c, Math.ceil(2 + 4 * len / 2.7), 0.1, 0.44); } }
  } else if (kind === 'struik') {
    for (let i = 0; i < 17; i++) { const a = i * 2.4, b = grow([0.3 * Math.cos(a), -0.1, 0.3 * Math.sin(a)], unit([Math.cos(a) * r.range(0.15, 0.75), 1, Math.sin(a) * r.range(0.15, 0.75)]), r.range(2.1, 3.7), 7, 0.01, 0.1); limb(b, x => 0.032 * (1 - 0.8 * x), 6); for (let j = 0; j < 6; j++) { const w = on(b, 0.15 + 0.14 * j), c = grow(w.p, fork(w.d, 0.8, r.range(0, 6.28)), 0.95, 4, 0.04, 0.13); limb(c, x => 0.01 * (1 - 0.7 * x), 4); tuft(c, 6, 0, 0.45); } }
  } else {
    // Knotwilg: korte dikke stam, knoestige kop en een krans van rechte loten
    const two = kind === 'knotwilg2', h = two ? 1.9 : 2.3, trunk = grow([0, -0.15, 0], unit([two ? 0.14 : -0.07, 1, 0.04]), h, 9, 0, 0.07), top = trunk[trunk.length - 1];
    limb(trunk, t => 0.33 * (1 - 0.22 * Math.sin(Math.PI * t)) * (1 + 0.45 * Math.exp(-t * 9)) + 0.13 * Math.pow(t, 6), 18);
    for (let k = 0; k < 15; k++) { const a = k * 2.4, y = r.range(-0.12, 0.2), q: V3 = [top[0] + Math.cos(a) * 0.3, top[1] + y, top[2] + Math.sin(a) * 0.3], up: V3 = unit([Math.cos(a), 0.6, Math.sin(a)]); limb([-0.24, -0.16, -0.08, -0.02, 0.03, 0.06].map(h => add(q, up, h)), t => 0.145 * Math.sqrt(Math.max(0.005, 1 - Math.pow(t, 3))), 10); }
    for (let i = 0; i < 62; i++) { const a = i * 2.4, o = Math.sqrt((i + 0.5) / 62), b = grow([top[0] + 0.36 * o * Math.cos(a), top[1] + 0.12, top[2] + 0.36 * o * Math.sin(a)], unit([Math.cos(a) * o * 0.95, 1.05 - 0.45 * o, Math.sin(a) * o * 0.95]), r.range(two ? 2.0 : 2.7, two ? 3.1 : 4.1), 8, -0.012 * o, 0.045); limb(b, x => 0.024 * (1 - 0.8 * x), 5); tuft(b, 15, 0.14, 0.46); }
  }

  // Hoeveel licht een pluk krijgt: tel het blad dat erboven en ervoor hangt
  const cell = 0.5, grid = new Map<number, number>(), key = (p: V3) => Math.floor(p[0] / cell + 40) + 100 * Math.floor(p[1] / cell + 4) + 10000 * Math.floor(p[2] / cell + 40);
  for (const l of leaves) grid.set(key(l.p), (grid.get(key(l.p)) ?? 0) + l.size * l.size);
  const mid: V3 = [0, 0, 0]; for (const l of leaves) for (const k of [0, 1, 2]) mid[k] += l.p[k] / leaves.length;
  const shadeAlong = (p: V3, d: V3) => { let s = 0; for (let i = 1; i <= 7; i++) s += grid.get(key(add(p, d, i * cell))) ?? 0; return Math.exp(-s * 0.13); };
  const tile = SPRIG[kind];
  for (const l of leaves) {
    const out = unit([l.p[0] - mid[0], (l.p[1] - mid[1]) * 0.75 + 0.25, l.p[2] - mid[2]]), ao = 0.5 * shadeAlong(l.p, [0, 1, 0]) + 0.5 * shadeAlong(l.p, out), tone = r.range(0.72, 1), ph = r.next(), spin = r.range(0, 3.14);
    for (const turn of [0, 1.57]) {
      const side = fork(l.d, 1.5708, spin + turn), face = cross(l.d, side), n = unit(add([face[0] * 0.55, face[1] * 0.55, face[2] * 0.55], out)), s0 = v.length / 12, a = l.size / 2;
      for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) push(add(add(l.p, side, x * a), l.d, y * l.size - 0.06), n, (tile % 2 + (x + 1) / 2) / 2, (Math.floor(tile / 2) + y) / 2, 1, ao, tone, ph);
      ix.push(s0, s0 + 1, s0 + 2, s0 + 1, s0 + 3, s0 + 2);
    }
  }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 3, 2, 4] };
}

/** Vier bladtakjes als platte driehoeken: [x, y, toon, vouw, hout]. */
export function sprigs(): Mesh {
  const r = new Rng(4), v: number[] = [], ix: number[] = [];
  const spec = [{ n: 62, l: 0.185, w: 0.44, lobes: 0, spread: 1 }, { n: 74, l: 0.25, w: 0.12, lobes: 0, spread: 0.6 }, { n: 84, l: 0.12, w: 0.46, lobes: 0, spread: 1 }, { n: 60, l: 0.2, w: 0.4, lobes: 1, spread: 0.95 }];
  spec.forEach((s, k) => {
    const ox = k % 2, oy = Math.floor(k / 2), P = (x: number, y: number): [number, number] => [ox + clamp(x, 0.012, 0.988), oy + clamp(y, 0.012, 0.988)];
    const twigs: { p: [number, number]; a: number; l: number }[] = [{ p: [0.5, 0], a: 0, l: 0.72 }]; for (const q of [0.16, 0.3, 0.44, 0.58]) for (const g of [-1, 1]) twigs.push({ p: [0.5, q + 0.03 * g], a: g * r.range(0.55, 0.85) * (k === 1 ? 0.6 : 1), l: r.range(0.26, 0.38) });
    for (const t of twigs) { const s0 = v.length / 5, dx = Math.sin(t.a), dy = Math.cos(t.a); for (const [u, w] of [[0, 0.007], [1, 0.003]]) for (const g of [-1, 1]) v.push(...P(t.p[0] + dx * t.l * u + dy * w * g, t.p[1] + dy * t.l * u - dx * w * g), 0.5, 0.5, 1); ix.push(s0, s0 + 1, s0 + 2, s0 + 1, s0 + 3, s0 + 2); }
    for (let i = 0; i < s.n * 2; i++) {
      const t = twigs[i % twigs.length], u = i < twigs.length ? 1 : r.range(0.12, 1), side = i < twigs.length ? 0 : i % 2 ? 1 : -1, x0 = t.p[0] + Math.sin(t.a) * t.l * u, y0 = t.p[1] + Math.cos(t.a) * t.l * u, a = t.a + side * r.range(0.45, 1.25) * s.spread, L = s.l * r.range(0.6, 1), W = L * s.w * r.range(0.45, 1), tone = r.range(0.45, 1), s0 = v.length / 5, N = 12;
      const dx = Math.sin(a), dy = Math.cos(a), curl = r.range(-0.12, 0.12);
      for (let j = 0; j <= N; j++) { const q = j / N, w = W * Math.pow(Math.sin(Math.PI * Math.pow(q, 0.75)), 0.8) * 0.5 * (s.lobes ? 0.8 + 0.32 * Math.sin(q * 24) : 1) + 0.0015, bx = x0 + dx * L * q + dy * curl * L * q * q, by = y0 + dy * L * q - dx * curl * L * q * q;
        v.push(...P(bx - dy * w, by + dx * w), tone, 0.2, 0, ...P(bx, by), tone, 0.75, 0, ...P(bx, by), tone * 0.8, 0.85, 0, ...P(bx + dy * w, by - dx * w), tone * 0.9, 1, 0);
        if (j) { const b = s0 + j * 4; ix.push(b - 4, b - 3, b, b - 3, b + 1, b, b - 2, b - 1, b + 2, b - 1, b + 3, b + 2); } }
    }
  });
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [2, 3] };
}
