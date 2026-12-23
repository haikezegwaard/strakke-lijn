/** Grote decorstukken per stek, in meters op wereldmaat: gracht, kasteel, rivierbrug met schip, en rotsen. */
import { Builder, type Mat } from './props.ts';
import type { Mesh } from './mesh.ts';
import { Rng } from '../sim/rng.ts';
type V3 = [number, number, number];
const TAU = Math.PI * 2, WHITE: Mat = { c: [0.62, 0.6, 0.54] }, GLASS: Mat = { c: [0.022, 0.026, 0.03], m: 4 }, IRON: Mat = { c: [0.025, 0.03, 0.028] }, STONE: Mat = { c: [0.42, 0.39, 0.33], m: 6 };

/** Vlak assenstelsel: `u` langs de gevel, `y` omhoog, `d` naar voren. */
type At = (u: number, y: number, d: number) => V3;
const frame = (x: number, z: number, a: number): At => { const c = Math.cos(a), s = Math.sin(a); return (u, y, d) => [x + u * c + d * s, y, z - u * s + d * c]; };
const flat = (b: Builder, p: (u: number, v: number) => V3, m: Mat, nu = 1, nv = 1) => b.grid(nu, nv, p, () => m);
const pane = (b: Builder, at: At, u0: number, u1: number, y0: number, y1: number, d: number, m: Mat) => flat(b, (u, v) => at(u0 + (u1 - u0) * u, y0 + (y1 - y0) * v, d), m);
/** Blok met vijf zichtbare zijden. */
function box(b: Builder, at: At, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, m: Mat) {
  pane(b, at, u0, u1, y0, y1, d1, m); pane(b, at, u0, u1, y0, y1, d0, m); flat(b, (u, v) => at(u0 + (u1 - u0) * u, y1, d0 + (d1 - d0) * v), m); for (const q of [u0, u1]) flat(b, (u, v) => at(q, y0 + (y1 - y0) * u, d0 + (d1 - d0) * v), m);
}
/** Schuifraam met wit kozijn en roeden, boven een stenen dorpel. */
function sash(b: Builder, at: At, u: number, y: number, w: number, h: number, d: number, bars = true) {
  pane(b, at, u - w / 2 - 0.09, u + w / 2 + 0.09, y - 0.08, y + h + 0.1, d + 0.03, WHITE); pane(b, at, u - w / 2, u + w / 2, y, y + h, d + 0.05, GLASS); box(b, at, u - w / 2 - 0.14, u + w / 2 + 0.14, y - 0.17, y - 0.08, d, d + 0.13, STONE);
  if (bars) { pane(b, at, u - 0.025, u + 0.025, y, y + h, d + 0.07, WHITE); for (const k of [0.33, 0.58]) pane(b, at, u - w / 2, u + w / 2, y + h * k - (k > 0.5 ? 0.045 : 0.02), y + h * k + (k > 0.5 ? 0.045 : 0.02), d + 0.07, WHITE); }
}
/** Eén grachtenpand met trap-, klok- of lijstgevel. */
function house(b: Builder, at: At, w: number, floors: number, r: Rng, y0: number) {
  const tone = r.next(), wall: Mat = tone < 0.62 ? { c: [0.26 + 0.1 * r.next(), 0.095 + 0.04 * r.next(), 0.058], m: 3 } : tone < 0.8 ? { c: [0.13, 0.075, 0.06], m: 3 } : { c: tone < 0.9 ? [0.6, 0.57, 0.49] : [0.42, 0.47, 0.43], m: 2 }, fh = 3.05, H = y0 + 0.4 + floors * fh, deep = -9, kind = Math.floor(r.next() * 4), hw = w / 2 - 0.03, tile: Mat = { c: r.next() < 0.6 ? [0.3, 0.1, 0.055] : [0.07, 0.075, 0.085], m: 5 };
  pane(b, at, -hw, hw, y0, H, 0, wall); for (const s of [-1, 1]) flat(b, (u, v) => at(s * hw, y0 + (H - y0) * u, deep * v), wall); pane(b, at, -hw, hw, y0, y0 + 0.55, 0.035, { c: [0.16, 0.16, 0.155], m: 6 });
  const cols = w > 6.4 ? 4 : w > 5 ? 3 : 2, gap = (w - 0.7) / cols, door = Math.floor(r.next() * cols), paint: V3 = ([[0.02, 0.07, 0.045], [0.13, 0.018, 0.018], [0.02, 0.035, 0.08], [0.03, 0.03, 0.032]] as V3[])[Math.floor(r.next() * 4)];
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const u = -w / 2 + 0.35 + gap * (c + 0.5), h = f === 0 ? 2.05 : f === floors - 1 ? 1.35 : 1.8, y = y0 + 0.4 + f * fh + 0.62;
    if (f === 0 && c === door) { pane(b, at, u - 0.62, u + 0.62, y0 + 0.25, y0 + 3.05, 0.03, WHITE); pane(b, at, u - 0.5, u + 0.5, y0 + 0.25, y0 + 2.45, 0.05, { c: paint }); pane(b, at, u - 0.5, u + 0.5, y0 + 2.52, y0 + 2.95, 0.05, GLASS); box(b, at, u - 0.8, u + 0.8, y0, y0 + 0.24, 0, 0.75, STONE); continue; }
    sash(b, at, u, y, Math.min(1.12, gap * 0.7), h, 0); if (tone > 0.8 && f > 0 && f < floors - 1) for (const s of [-1, 1]) pane(b, at, u + s * 0.93 - 0.2, u + s * 0.93 + 0.2, y - 0.05, y + h, 0.04, { c: paint });
  }
  // Gevel en kap
  const rise = kind === 3 ? 2.2 : w * 0.62, top = (y: number, q: number) => pane(b, at, -q, q, y, y + 0.02, 0, wall);
  void top;
  if (kind === 3) { box(b, at, -hw - 0.12, hw + 0.12, H, H + 0.42, -0.15, 0.34, WHITE); flat(b, (u, v) => at(-hw + 2 * hw * u, H + 0.4 + rise * v, -0.2 - 3.4 * v), tile); }
  else {
    const n = 5; if (kind === 0) for (let i = 0; i < n; i++) { const q = hw * (1 - i / n), y = H + (rise * i) / n; box(b, at, -q, q, y, y + rise / n + 0.02, -0.3, 0, wall); for (const s of [-1, 1]) box(b, at, s * q - 0.24, s * q + 0.24, y + rise / n, y + rise / n + 0.11, -0.34, 0.06, WHITE); }
    else { const prof = (t: number) => (kind === 1 ? hw * (0.36 + 0.64 * Math.pow(1 - t, 2.6)) : hw * Math.max(0.12, 1 - t)); b.grid(16, 1, (u, v) => at((v * 2 - 1) * prof(u), H + rise * u, 0), () => wall); for (const s of [-1, 1]) b.tube(Array.from({ length: 17 }, (_, i) => at(s * prof(i / 16), H + (rise * i) / 16, 0.03)), 0.1, WHITE, 6); if (kind === 1) b.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return at(-Math.cos(a) * hw * 0.38, H + rise + Math.sin(a) * 0.5, 0.03); }), 0.12, WHITE, 6); }
    for (const s of [-1, 1]) flat(b, (u, v) => at(s * hw * (1 - u), H + rise * 0.94 * u, -0.05 + (deep + 0.05) * v), tile); sash(b, at, 0, H + 0.45, 0.8, 1.05, 0.02, false); b.tube([at(0, H + rise * 0.72, 0), at(0, H + rise * 0.74, 0.75)], 0.07, { c: [0.08, 0.05, 0.03] }, 6);
  }
  if (r.next() < 0.6) box(b, at, hw * 0.4, hw * 0.4 + 0.6, H + rise * 0.5, H + rise + 0.9, -3.4, -2.8, { c: [0.2, 0.08, 0.05], m: 3 });
}
/** Gietijzeren lantaarn; `y` is de voet. */
function lamp(b: Builder, p: V3, h = 3.6) {
  b.tube([p, [p[0], p[1] + 0.6, p[2]], [p[0], p[1] + 0.62, p[2]], [p[0], p[1] + h, p[2]]], t => (t < 0.5 ? 0.09 : 0.045), IRON, 8); const y = p[1] + h;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785, c = (i + 1) / 4 * TAU + 0.785; flat(b, (u, v) => { const q = 0.12 + 0.1 * v, g = a + (c - a) * u; return [p[0] + Math.cos(g) * q * 1.3, y + 0.42 * v, p[2] + Math.sin(g) * q * 1.3]; }, { c: [0.75, 0.66, 0.45], m: 7 }, 1, 1); }
  b.grid(6, 10, (u, v) => { const g = v * TAU, q = 0.32 * (1 - u); return [p[0] + Math.cos(g) * q, y + 0.42 + 0.26 * u, p[2] + Math.sin(g) * q]; }, () => IRON); b.ball([p[0], y + 0.72, p[2]], [0.045, 0.06, 0.045], IRON, 6);
}
/** Stenen boogbrug dwars over de gracht, midden op (x, z). */
function archBridge(b: Builder, x: number, z: number, half: number, deck: number) {
  const brick: Mat = { c: [0.29, 0.125, 0.085], m: 3 }, R = 5.6, rise = deck - 0.85, arc = (u: number) => (Math.abs(u) < R ? rise * Math.sqrt(1 - (u / R) ** 2) : -0.4), top = (u: number) => deck + 0.55 * (1 - (u / half) ** 2);
  for (const s of [-1, 1]) {
    b.grid(72, 6, (u, v) => { const q = -half + 2 * half * u, lo = arc(q); return [x + q, lo + (top(q) + 0.95 - lo) * v, z + s * 2.6]; }, () => brick);
    b.tube(Array.from({ length: 41 }, (_, i) => { const a = Math.PI * (i / 40); return [x - Math.cos(a) * (R + 0.18), rise * Math.sin(a) + 0.12, z + s * 2.66] as V3; }), 0.2, STONE, 6); b.tube(Array.from({ length: 31 }, (_, i) => { const q = -half + (2 * half * i) / 30; return [x + q, top(q) + 1, z + s * 2.6] as V3; }), 0.17, STONE, 6);
    lamp(b, [x - 3.6, top(-3.6) + 1, z + s * 2.6], 2.1); lamp(b, [x + 3.6, top(3.6) + 1, z + s * 2.6], 2.1);
  }
  b.grid(40, 4, (u, v) => { const a = Math.PI * u; return [x - Math.cos(a) * R, rise * Math.sin(a) - 0.05, z - 2.6 + 5.2 * v]; }, () => ({ c: [0.15, 0.075, 0.055], m: 3 }));
}
/** Stadsgracht: lage werf aan het water, kademuur met kelders, straat met lantaarns en de panden. */
export const STREET = 2.7;
export function canal(): Mesh {
  const b = new Builder(), r = new Rng(77), mid = (z: number) => 16 * ((z + 48) / 98) ** 2, quay: Mat = { c: [0.2, 0.09, 0.065], m: 3 }, slab: Mat = { c: [0.2, 0.19, 0.175], m: 6 };
  for (const s of [-1, 1]) {
    const edge = (z: number) => mid(z) + s * 7.25, N = 48, Z = (u: number) => -49 + 100 * u;
    b.grid(N, 1, (u, v) => { const z = Z(u); return [edge(z), -0.5 + 0.56 * v, z]; }, () => quay); b.grid(N, 1, (u, v) => { const z = Z(u); return [edge(z) + s * 0.35 * v, 0.07, z]; }, () => STONE); b.grid(N, 2, (u, v) => { const z = Z(u); return [edge(z) + s * (0.35 + 2.7 * v), 0.065, z]; }, () => slab);
    b.grid(N, 2, (u, v) => { const z = Z(u); return [edge(z) + s * 3, 0.06 + (STREET - 0.06) * v, z]; }, () => quay); b.grid(N, 1, (u, v) => { const z = Z(u); return [edge(z) + s * (2.88 + 0.4 * v), STREET + 0.03, z]; }, () => STONE); b.grid(N, 2, (u, v) => { const z = Z(u); return [edge(z) + s * (3.28 + 5 * v), STREET, z]; }, () => slab);
    // Werfkelders, hekwerk en lantaarns
    for (let z = -46; z < 50; z += 5.4) { const a = (s > 0 ? -1 : 1) * Math.PI / 2, at = frame(edge(z) + s * 2.97, z, a), kind = Math.floor(r.next() * 3); b.grid(18, 1, (u, v) => { const g = Math.PI * u; return at(-Math.cos(g) * 1.14 * v, 0.56 + (0.62 + 0.82 * Math.sin(g)) * v, 0.03); }, () => STONE); pane(b, at, -0.95, 0.95, 0.06, 1.2, 0.05, { c: [0.02, 0.05, 0.035] }); b.grid(16, 1, (u, v) => { const g = Math.PI * u; return at(-Math.cos(g) * 0.95 * v, 1.15 + 0.72 * Math.sin(g) * v, 0.06); }, () => (kind ? GLASS : { c: [0.02, 0.05, 0.035] })); if (kind === 1) { pane(b, at, -0.8, -0.1, 0.35, 1.12, 0.07, GLASS); pane(b, at, 0.1, 0.8, 0.35, 1.12, 0.07, GLASS); } }
    for (const h of [0.55, 1]) b.tube(Array.from({ length: 41 }, (_, i) => { const z = -49 + 2.5 * i; return [edge(z) + s * 3.08, STREET + h, z] as V3; }), 0.028, IRON, 5); for (let z = -49; z < 51; z += 2.5) b.tube([[edge(z) + s * 3.08, STREET, z], [edge(z) + s * 3.08, STREET + 1.06, z]], 0.038, IRON, 5);
    for (let z = -43.5; z < 50; z += 13) lamp(b, [edge(z) + s * 3.6, STREET, z + (s > 0 ? 4 : 0)]); for (let z = -38; z < 50; z += 6.2) b.tube([[edge(z) + s * 0.55, 0, z], [edge(z) + s * 0.55, 0.42, z]], 0.075, IRON, 8);
    let z = -50; while (z < 54) { const w = r.range(4.7, 7.4); house(b, frame(mid(z + w / 2) + s * (15.6 + r.range(-0.12, 0.12)), z + w / 2, (s > 0 ? -1 : 1) * Math.PI / 2), w, 3 + Math.floor(r.next() * 2), r, STREET); z += w; }
  }
  // Achterkant van je werf en de huizenrij die de gracht afsluit
  const back: Mat = quay; b.grid(1, 1, (u, v) => [-14 + 28 * u, 0.06 + (STREET - 0.06) * v, -53.5], () => back); b.grid(1, 1, (u, v) => [-22 + 44 * u, STREET, -53.5 - 7 * v], () => slab);
  for (const [zz, a, x0] of [[-60, 0, -22], [58, Math.PI, -8]] as const) { let x: number = x0; while (x < x0 + 48) { const w = r.range(5, 7.2); house(b, frame(x + w / 2, zz, a), w, 3 + Math.floor(r.next() * 2), r, STREET); x += w; } }
  b.grid(1, 1, (u, v) => [-6 + 44 * u, -0.5 + (STREET + 0.5) * v, 50.5], () => quay);
  for (const zb of [4]) archBridge(b, mid(zb), zb, 10.4, STREET + 0.75);
  return b.done();
}

/** Waterkasteel met torens, op de noordoever; oorsprong is het midden van de voorgevel. */
export function castle(): Mesh {
  const b = new Builder(), brick: Mat = { c: [0.42, 0.18, 0.115], m: 3 }, band: Mat = { c: [0.6, 0.56, 0.46], m: 2 }, slate: Mat = { c: [0.075, 0.085, 0.105], m: 5 }, base: Mat = { c: [0.34, 0.32, 0.28], m: 6 };
  const tower = (x: number, z: number, R: number, H: number, cone: number) => {
    const ring = (y0: number, y1: number, r0: number, r1: number, m: Mat) => b.grid(2, 40, (u, v) => { const a = v * TAU, q = r0 + (r1 - r0) * u; return [x + q * Math.cos(a), y0 + (y1 - y0) * u, z + q * Math.sin(a)]; }, () => m, true);
    ring(-0.5, 1.5, R * 1.1, R * 1.03, base); ring(1.5, H, R * 1.01, R, brick); for (const h of [0.36, 0.68]) ring(H * h, H * h + 0.22, R * 1.02, R * 1.02, band); ring(H - 0.5, H, R * 1.01, R * 1.13, band); ring(H, H + 0.25, R * 1.2, R * 1.2, WHITE);
    b.grid(10, 40, (u, v) => { const a = v * TAU, q = R * 1.24 * Math.pow(1 - u, 1.12); return [x + q * Math.cos(a), H + 0.2 + cone * u, z + q * Math.sin(a)]; }, () => slate, true); b.tube([[x, H + cone, z], [x, H + cone + 1.5, z]], 0.05, { c: [0.75, 0.55, 0.2], m: 1 }, 6); flat(b, (u, v) => [x + 0.95 * u, H + cone + 1.02 + 0.32 * v, z], { c: [0.6, 0.45, 0.16], m: 1 });
    for (const a of [-Math.PI / 2, -Math.PI / 2 - 0.95, -Math.PI / 2 + 0.95]) for (const y of [H * 0.2, H * 0.48, H * 0.8]) { const f = Math.PI + (Math.PI / 2 - a) - 0 * a, at = frame(x + Math.cos(a) * R, z + Math.sin(a) * R, Math.atan2(Math.cos(a), Math.sin(a))); void f; sash(b, at, 0, y, 0.62, 1.35, 0.06, false); }
  };
  const block = (x0: number, x1: number, z0: number, z1: number, H: number, rise: number, cols: number, floors: number) => {
    const front = frame((x0 + x1) / 2, z0, Math.PI), hw = (x1 - x0) / 2, D = z1 - z0; box(b, front, -hw - 0.18, hw + 0.18, -0.5, 1.4, -D, 0.18, base); box(b, front, -hw, hw, 1.4, H, -D, 0, brick);
    for (let f = 1; f <= floors; f++) box(b, front, -hw - 0.05, hw + 0.05, 1.4 + ((H - 1.4) * f) / floors - 0.22, 1.4 + ((H - 1.4) * f) / floors, -D, 0.07, band);
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) sash(b, front, -hw + (2 * hw * (c + 0.5)) / cols, 1.4 + ((H - 1.4) * f) / floors + 0.75, 1.1, (H - 1.4) / floors - 1.55, 0);
    for (const s of [0, 1]) flat(b, (u, v) => front(-hw - 0.2 + (2 * hw + 0.4) * u, H + rise * v, s ? -D - 0.3 + (D / 2 + 0.3) * v : 0.35 - (D / 2 + 0.35) * v), slate);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const q = (D / 2) * (1 - i / 6); box(b, front, s * hw - 0.22, s * hw + 0.22, H + (rise * i) / 6, H + (rise * (i + 1)) / 6 + 0.25, -D / 2 - q, -D / 2 + q, brick); }
    for (let i = 1; i < cols; i += 2) { const u = -hw + (2 * hw * i) / cols; box(b, front, u - 0.62, u + 0.62, H + 0.5, H + 2.3, -1.9, -0.2, band); pane(b, front, u - 0.42, u + 0.42, H + 0.75, H + 2, -0.17, GLASS); for (const s of [-1, 1]) flat(b, (p, v) => front(u + s * 0.8 * (1 - p), H + 2.25 + 0.75 * p, -0.05 - 2.4 * v), slate); }
    box(b, front, hw * 0.5, hw * 0.5 + 1, H + rise * 0.6, H + rise + 1.6, -D / 2 - 0.5, -D / 2 + 0.5, brick);
  };
  block(-10, 10, 1.5, 11, 10.2, 5, 6, 3); block(-4.2, 4.2, 0, 6, 13.2, 4.4, 3, 4); block(-17, -9, 4, 12, 7.2, 4, 3, 2); block(9, 17, 4, 12, 7.2, 4, 3, 2);
  tower(-10.6, 1.2, 2.5, 13.4, 6.8); tower(10.6, 1.2, 2.5, 13.4, 6.8); tower(-17.6, 3.6, 1.7, 9.2, 4.6); tower(17.6, 3.6, 1.7, 9.2, 4.6); tower(6.5, 9.5, 2.1, 18.5, 7.6);
  // Poort met bruggetje aan de zijkant en trap in het water
  const gate = frame(0, 0, Math.PI); b.grid(14, 1, (u, v) => { const g = Math.PI * u; return gate(-Math.cos(g) * 1.25 * v, 1.5 + (1.1 + 1.25 * Math.sin(g)) * v, 0.09); }, () => ({ c: [0.09, 0.05, 0.028] })); for (let i = 0; i < 6; i++) box(b, gate, -2.2 - i * 0.18, 2.2 + i * 0.18, -0.4, 1.35 - i * 0.24, 0, 0.5 + i * 0.4, STONE);
  return b.done();
}

/** Stalen boogbrug over de rivier; langs x, oorsprong midden op het water. */
export function steelBridge(): Mesh {
  const b = new Builder(), steel: Mat = { c: [0.2, 0.27, 0.29] }, con: Mat = { c: [0.4, 0.39, 0.36], m: 6 }, L = 34, Y = 9.5, arch = (u: number) => Y + 15 * (1 - (u / L) ** 2);
  for (const z of [-4.2, 4.2]) {
    for (const k of [0, 1]) b.tube(Array.from({ length: 33 }, (_, i) => { const u = -L + (2 * L * i) / 32; return [u, k ? Y + 0.2 + (arch(u) - Y) * 0.86 : arch(u), z] as V3; }), 0.42, steel, 6); b.tube([[-L - 60, Y, z], [L + 60, Y, z]], 0.75, steel, 6);
    for (let i = 1; i < 16; i++) { const u = -L + (2 * L * i) / 16, v = u + L / 8; b.tube([[u, Y, z], [u, arch(u), z]], 0.13, steel, 5); if (i < 15) b.tube([[u, Y + (arch(u) - Y) * 0.86, z], [v, arch(v), z]], 0.13, steel, 5); }
  }
  for (let i = 3; i < 14; i++) { const u = -L + (2 * L * i) / 16; b.tube([[u, arch(u), -4.2], [u, arch(u), 4.2]], 0.16, steel, 5); } box(b, (u, y, d) => [u, y, d], -L - 60, L + 60, Y - 0.35, Y + 0.25, -4.4, 4.4, con);
  for (const u of [-L, L, -L - 30, L + 30]) box(b, (q, y, d) => [q, y, d], u - 1.6, u + 1.6, -1, Y - 0.5, -5.2, 5.2, con); return b.done();
}
/** Binnenvaartschip, boeg naar +z, waterlijn op y = 0. */
export function barge(): Mesh {
  const b = new Builder(), hull: Mat = { c: [0.02, 0.035, 0.075] }, L = 19, w = (t: number) => 3.1 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.86) / 0.14), 2)), 0.5) * (t < 0.05 ? 0.75 + 5 * t : 1);
  for (const s of [-1, 1]) { b.grid(60, 3, (u, v) => [s * w(u) * (0.94 + 0.06 * v), -0.4 + (1.5 + 0.9 * Math.pow(Math.max(0, u - 0.8) / 0.2, 2)) * v, -L + 2 * L * u], (_u, v) => (v > 0.8 ? { c: [0.6, 0.58, 0.52] } : hull)); }
  b.grid(50, 1, (u, v) => [(v * 2 - 1) * w(u), 1.02, -L + 2 * L * u], () => ({ c: [0.16, 0.055, 0.035] })); const at: At = (u, y, d) => [u, y, d]; box(b, at, -2.3, 2.3, 1, 1.95, -10, 14, { c: [0.27, 0.29, 0.28] }); for (let i = 0; i < 12; i++) box(b, at, -2.4, 2.4, 1.95, 2.02, -9.9 + 2 * i, -9.7 + 2 * i, { c: [0.13, 0.14, 0.14] });
  box(b, at, -2.4, 2.4, 1, 2.9, -17.6, -11.2, WHITE); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = frame(s * 2.4, -16.8 + 1.5 * i, s * Math.PI / 2); pane(b, a, -0.35, 0.35, 1.75, 2.5, 0.03, GLASS); }
  box(b, at, -1.7, 1.7, 2.9, 5, -14.4, -11.8, WHITE); for (const [d, a] of [[-11.8, 0], [-14.4, Math.PI]] as const) pane(b, frame(0, d, a), -1.5, 1.5, 3.8, 4.75, 0.03, GLASS); for (const s of [-1, 1]) pane(b, frame(s * 1.7, -13.1, s * Math.PI / 2), -1.1, 1.1, 3.8, 4.75, 0.03, GLASS); box(b, at, -1.95, 1.95, 5, 5.12, -14.7, -11.4, { c: [0.13, 0.14, 0.14] });
  b.tube([[0, 5.1, -13.4], [0, 7.2, -13.4]], 0.05, WHITE, 6); b.tube([[0, 1, 17], [0, 4, 17]], 0.05, WHITE, 6); b.tube([[-0.0, 1.1, -18.2], [0, 3.6, -18.9]], 0.04, WHITE, 5); for (const [q, c] of [[0, [0.5, 0.03, 0.03]], [1, [0.7, 0.68, 0.64]], [2, [0.03, 0.06, 0.25]]] as [number, V3][]) flat(b, (u, v) => [0.06 * Math.sin(u * 6), 3.3 - 0.27 * (q + v), -18.85 - 1.3 * u], { c }, 5, 1); return b.done();
}
/** Verweerde keien, half in het water. */
export function boulders(): Mesh {
  const b = new Builder(), r = new Rng(5); const rock = (x: number, y: number, z: number, R: number, sd: number) => b.grid(18, 26, (u, v) => { const p = u * Math.PI, q = v * TAU, k = 1 + 0.2 * Math.sin(q * 2 + sd) * Math.sin(p * 2 + sd * 2) + 0.13 * Math.sin(q * 3 + sd * 3) * Math.sin(p) + 0.06 * Math.sin(q * 7 + sd) * Math.sin(p * 5); return [x + R * 1.15 * k * Math.sin(p) * Math.cos(q), y + R * 0.68 * k * Math.cos(p), z + R * k * Math.sin(p) * Math.sin(q)]; }, () => ({ c: [0.27, 0.27, 0.255], m: 6 }));
  for (let i = 0; i < 15; i++) { const a = i * 2.4, d = 1.7 * Math.sqrt(i / 15), R = r.range(0.22, 0.6) * (i < 3 ? 1.9 : 1); rock(Math.cos(a) * d * 1.5, R * 0.12, Math.sin(a) * d, R, i * 1.7); } return b.done();
}
/** Houten boothuis op palen aan een bergmeer. */
export function boathouse(): Mesh {
  const b = new Builder(), wood: Mat = { c: [0.16, 0.085, 0.045], m: 2 }, at = frame(0, 0, Math.PI); for (const x of [-2.6, 2.6]) for (const z of [0.2, 3, 5.8]) b.tube([[x, -1.5, z], [x, 0.7, z]], 0.13, wood, 8);
  box(b, at, -3, 3, 0.55, 0.72, -6.2, 1.2, wood); box(b, at, -2.7, 2.7, 0.7, 3.1, -6, 0, wood); for (let i = 0; i < 9; i++) pane(b, at, -2.7, 2.7, 0.92 + i * 0.26, 0.95 + i * 0.26, 0.02, { c: [0.05, 0.028, 0.016] }); flat(b, (u, v) => at((u * 2 - 1) * 2.7 * (1 - v * 0.999), 3.1 + 1.9 * v, 0), wood);
  for (const s of [-1, 1]) flat(b, (u, v) => at(s * 3.2 * (1 - u), 2.85 + 2.3 * u, 0.55 - 7 * v), { c: [0.13, 0.12, 0.11], m: 5 }); sash(b, at, -1.4, 1.4, 0.9, 1, 0.01); sash(b, at, 1.4, 1.4, 0.9, 1, 0.01); pane(b, at, -0.5, 0.5, 0.72, 2.6, 0.03, { c: [0.13, 0.02, 0.018] }); return b.done();
}

/** Bergketen rondom: een echt hoogteveld met graten en dalen. Kleur: g = hoogte boven het bos, b = hoogte voor sneeuw. */
export function mountains(): Mesh {
  const N = 560, M = 60, h2 = (x: number, y: number) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
  const vn = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
  const ridge = (x: number, y: number) => { let s = 0, a = 0.6, w = 1; for (let k = 0; k < 5; k++) { const q = Math.pow(1 - Math.abs(2 * vn(x, y) - 1), 1.7) * w; s += a * q; w = Math.min(1, 0.35 + q * 1.1); a *= 0.42; [x, y] = [1.62 * x + 1.18 * y + 3.7, -1.18 * x + 1.62 * y + 1.9]; } return s; };
  const height = (x: number, z: number) => { const R = Math.hypot(x, z), t = Math.max(0, (R - 135) / 430), a = Math.atan2(x, z), env = Math.pow(Math.min(1, t / 0.68), 1.25) * (t > 0.8 ? Math.max(0.2, 1 - (t - 0.8) * 2.5) : 1), wide = 0.62 + 0.38 * Math.sin(a * 3 + 0.7) * Math.sin(a * 2 - 0.5) + 0.16 * Math.cos(a - 0.1); return -9 + 15 * Math.min(1, Math.max(0, t - 0.12) * 5) + 122 * env * wide * (0.16 + 0.95 * ridge(x * 0.0085 + 11.3, z * 0.0085 + 4.1)); };
  const v: number[] = [], ix: number[] = [];
  for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) { const R = 135 + 430 * Math.pow(i / M, 0.92), a = (j / N) * TAU, x = Math.sin(a) * R, z = Math.cos(a) * R, y = height(x, z), e = 3.2, nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz); v.push(x, y, z, nx / l, (2 * e) / l, nz / l, 0, Math.max(0, Math.min(1, (y - 10) / 64)), Math.max(0, Math.min(1, (y - 4) / 74)), 8, 0); if (i && j) { const q = i * (N + 1) + j; ix.push(q, q - 1, q - N - 2, q, q - N - 2, q - N - 1); } }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 3, 3, 2] };
}
