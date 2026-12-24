/** Kunstaas in echte maten (meter): gelakte lijven met schubfolie, zacht rubber met glitter, gehamerd metaal en dreggen aan splitringen. */
import type { Mesh } from './mesh.ts';
import { Builder, TREBLE, mix, type Mat, type V3 } from './props.ts';
import { SPECS, curve } from './fish.ts';
const TAU = Math.PI * 2, { sin, cos, abs, pow, sign, hypot, exp, min, max, PI } = Math;
const STEEL: Mat = { c: [0.5, 0.5, 0.52], m: 1 }, DARK: Mat = { c: [0.2, 0.2, 0.22], m: 1 }, BRASS: V3 = [0.75, 0.5, 0.2], GOLD: V3 = [0.95, 0.66, 0.26], SILVER: V3 = [0.86, 0.87, 0.88];
/** Lak met schubfolie (0..1), rubber met glitter, metaal met hamerslag. */
const foil = (c: V3, k: number): Mat => ({ c, m: 9 + 0.9 * max(0, min(1, k)) }), soft = (c: V3, k = 0.3, part = 0): Mat => ({ c, m: 10 + 0.9 * k, part }), beaten = (c: V3, k = 0.5, part = 0): Mat => ({ c, m: 11 + 0.9 * k, part });
const g = (x: number, w: number) => exp(-(x * x) / (w * w)), ss = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Vaste, herhaalbare ruis per vlekje. */
const rnd = (n: number) => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

type Prof = (t: number) => [number, number, number];
type Paint = (t: number, h: number, s: number) => Mat;
interface Body { L: number; z0: number; prof: Prof; paint: Paint; from?: number; to?: number; U?: number; V?: number; part?: number; sq?: number; /** Kieuwspleet en bek ingesneden. */ gill?: number; mouth?: number }
/** Lijf uit een zijprofiel; h loopt van -1 (buik) tot 1 (rug). */
function body(b: Builder, o: Body) {
  const { L, z0, prof, from = 0, to = 1, part = 0, sq = 0.95 } = o;
  const at = (t: number, a: number, k = 1): V3 => {
    const [u, d, w] = prof(t), c = (u + d) / 2, hh = (u - d) / 2, y = sign(sin(a)) * pow(abs(sin(a)), sq); let r = 1;
    if (o.gill) r -= 0.055 * g(t - o.gill + 0.035 * y * y, 0.0055) * ss(0.95, 0.6, abs(y)) - 0.025 * g(t - o.gill + 0.018 + 0.035 * y * y, 0.014);
    if (o.mouth) r -= 0.09 * g(y + 0.12 + t * 3.2, 0.09) * ss(o.mouth, o.mouth * 0.7, t);
    return [w * L * r * k * sign(cos(a)) * pow(abs(cos(a)), sq), (c + hh * y * r * k) * L, z0 - L * t];
  };
  b.grid(o.U ?? 84, o.V ?? 64, (u, v) => at(from + (to - from) * u, v * TAU), (u, v) => { const k = o.paint(from + (to - from) * u, sin(v * TAU), cos(v * TAU)); return { ...k, part }; }, true);
  for (const [t, f] of [[from, false], [to, true]] as const) if (t > 0.01 && t < 0.99) b.grid(4, 40, (u, v) => { const p = at(t, v * TAU, u); return [p[0], p[1], p[2] + (f ? -1 : 1) * 0.0022 * (1 - u * u)]; }, () => ({ c: [0.03, 0.03, 0.03], part }), !f);
  return at;
}
/** Bol oog met metalen iris in een donkere kas. */
function eye(b: Builder, at: V3, r: number, iris: V3, part = 0) { for (const s of [-1, 1]) { const x = at[0] * s; b.ball([x, at[1], at[2]], [r * 0.42, r * 1.12, r * 1.12], { c: [0.02, 0.02, 0.018], part }, 12); b.ball([x + s * r * 0.16, at[1], at[2]], [r * 0.42, r, r], { c: iris, m: 1, part }, 14); b.ball([x + s * r * 0.33, at[1], at[2] + r * 0.06], [r * 0.32, r * 0.5, r * 0.5], { c: [0.004, 0.004, 0.004], part }, 12); } }
/** Dreg aan een splitring onder het oogje. */
function treble(b: Builder, z: number, y: number, size: number) { b.ring([0, y, z], size * 0.17, 0.00055, STEEL, true); b.ring([0.0004, y, z - 0.0003], size * 0.17, 0.00045, STEEL, true); b.hook(z - size * 0.17, y, size, TREBLE); }
/** Hechtoogje: half verzonken draadlus. */
const loop = (b: Builder, z: number, y: number, r = 0.0022) => b.ring([0, y, z], r, 0.00055, STEEL, true);
/** Zachte vin: `f(u, t)` van aanzet (t = 0) naar rand, met stralen. */
const fin = (b: Builder, f: (u: number, t: number) => V3, c: V3, part = 0, rays = 12) => { for (const back of [false, true]) b.grid(rays * 3, 8, (u, v) => { const p = f(u, v); return [p[0] + (back ? -1 : 1) * 0.00035 * (1 - v) + 0.0002 * sin(u * rays * TAU) * v, p[1], p[2]]; }, (u, v) => { const k = 0.72 + 0.4 * (0.5 + 0.5 * cos(u * rays * TAU)) * (0.4 + 0.6 * v); return soft([c[0] * k, c[1] * k, c[2] * k], 0.1, part); }, back); };

export function spinner(): Mesh {
  const b = new Builder();
  b.tube([[0, 0, 0.0335], [0, 0, -0.0185]], 0.00055, STEEL); loop(b, 0.0355, 0, 0.0024); b.tube(Array.from({ length: 36 }, (_, i) => [0.0009 * cos(i * 1.1), 0.0009 * sin(i * 1.1), 0.0325 - i * 0.00011] as V3), 0.0003, STEEL, 5);
  // Zwaar gedraaid lijf met groeven, een rode kraal en een zwarte ring
  b.lathe([[0.0035, 0], [0.003, 0.0026], [0.001, 0.0034], [-0.001, 0.0032], [-0.0015, 0.0044], [-0.0045, 0.0047], [-0.0052, 0.0038], [-0.0058, 0.0047], [-0.0085, 0.0046], [-0.0092, 0.0036], [-0.0098, 0.0043], [-0.013, 0.0038], [-0.0165, 0.0026], [-0.0185, 0.0012], [-0.019, 0]], t => (t > 0.4 && t < 0.56 ? { c: [0.015, 0.015, 0.017] } : { c: BRASS, m: 1 }), 0, 0, 40);
  b.ball([0, 0, 0.0068], [0.0031, 0.0031, 0.0031], { c: [0.72, 0.02, 0.015] }, 18); b.ball([0, 0, 0.0112], [0.0018, 0.0018, 0.0014], { c: BRASS, m: 1 }, 12);
  // Blad: druppelvormig, gehamerd, bol van buiten en hol van binnen
  const blade = (u: number, v: number, back: number): V3 => { const x = (v - 0.5) * 2, w = 0.0108 * pow(sin(PI * min(1, 0.035 + 0.955 * pow(u, 0.8))), 0.6); return [w * x, 0.0042 + 0.0128 * pow(u, 0.75) - 0.0042 * x * x * sin(PI * u) + 0.0024 * sin(PI * u) - back, 0.0165 - 0.0355 * u]; };
  for (const f of [false, true]) b.grid(44, 36, (u, v) => blade(u, v, f ? 0.00045 : 0), (u, v) => { const d = hypot((v - 0.5) * 1.5, u - 0.64); return !f && d < 0.115 ? { c: [0.72, 0.03, 0.02], part: 1 } : !f && d < 0.14 ? { c: [0.02, 0.02, 0.02], part: 1 } : beaten(f ? SILVER : GOLD, f ? 0.12 : 0.75, 1); }, f);
  b.tube([[-0.0016, 0.0002, 0.0125], [-0.0019, 0.0032, 0.0138], [0, 0.0052, 0.0152], [0.0019, 0.0032, 0.0138], [0.0016, 0.0002, 0.0125]], 0.0006, { c: BRASS, m: 1, part: 1 }, 8);
  b.hook(-0.0195, 0, 0.0125, TREBLE); b.tube(Array.from({ length: 40 }, (_, i) => [0.0014 * cos(i * 1.2), 0.0014 * sin(i * 1.2), -0.0212 - i * 0.00007] as V3), 0.0004, { c: [0.5, 0.02, 0.02], m: 2 }, 5);
  for (let i = 0; i < 90; i++) { const a = i * 2.4, r = 0.0012 + 0.0052 * pow(rnd(i), 0.7), l = 0.012 + 0.011 * rnd(i + 40), w = 0.0009 * (rnd(i + 80) - 0.5), k = 0.75 + 0.5 * rnd(i + 9); b.tube([[cos(a) * 0.001, sin(a) * 0.001, -0.0215], [cos(a) * r * 0.55, sin(a) * r * 0.55, -0.0215 - l * 0.45], [cos(a) * r + w, sin(a) * r + w, -0.0215 - l]], t => 0.00021 * (1 - 0.6 * t), { c: i % 4 ? [0.58 * k, 0.045 * k, 0.03 * k] : [0.74 * k, 0.7 * k, 0.6 * k], m: 2 }, 4); }
  return b.done();
}
export function spoon(): Mesh {
  const b = new Builder(), at = (u: number, v: number, f: number): V3 => { const x = (v - 0.5) * 2, w = 0.013 * pow(sin(PI * (0.05 + 0.9 * pow(u, 1.25))), 0.6) * (0.75 + 0.35 * u); return [w * x, 0.0058 * sin(u * TAU * 0.92) + 0.0048 * x * x * sin(PI * u) - f, 0.036 - 0.074 * u]; };
  // Voorkant: gehamerd zilver met een gelakte rode baan en zwarte bies; achterkant glad koper
  for (const f of [false, true]) b.grid(72, 44, (u, v) => at(u, v, f ? 0.0009 : 0), (u, v) => { const d = abs((v - 0.5) * 2 + 0.9 * sin(u * 5)), on = !f && u > 0.05 && u < 0.95; return on && d < 0.33 ? foil([0.62, 0.02, 0.015], 0.25) : on && d < 0.4 ? { c: [0.02, 0.02, 0.02] } : beaten(f ? [0.86, 0.5, 0.3] : SILVER, f ? 0.05 : 0.95); }, f);
  for (const s of [0, 1]) b.tube(Array.from({ length: 41 }, (_, i) => add3(at(i / 40, s, 0), [0, -0.00045, 0])), 0.0005, { c: SILVER, m: 1 }, 6);
  for (const [z, y] of [[0.0372, 0.0012], [-0.0392, -0.0004]]) { b.ring([0, y, z], 0.0034, 0.00055, STEEL, true); b.ring([0.0005, y, z - 0.0004], 0.0034, 0.0005, STEEL, true); }
  b.ball([0, 0.0012, 0.0425], [0.0014, 0.0014, 0.0021], { c: BRASS, m: 1 }, 10); b.hook(-0.0425, -0.0004, 0.014, TREBLE); return b.done();
}
const add3 = (a: V3, c: V3): V3 => [a[0] + c[0], a[1] + c[1], a[2] + c[2]];
/** Baars- of vuurtijgertekening met schubfolie op de flank. */
const barred = (belly: V3, side: V3, back: V3, n: number, breast: V3, shine: number): Paint => (t, h) => { const f = sin(t * n * TAU + 0.8 * sin(h * 3)), bar = ss(0.35, 0.75, f) * ss(-0.45, 0.0, h) * ss(0.17, 0.24, t) * ss(0.96, 0.9, t); let c = mix(belly, side, (h + 0.7) * 1.5); c = mix(c, back, (h - 0.25) * 2.1); c = mix(c, [0.012, 0.03, 0.012], bar * 0.88); if (h < 0) c = mix(c, breast, ss(0.34, 0.12, t) * ss(0.05, -0.5, h) * 0.85); return foil(c, shine * (1 - bar * 0.8) * ss(-0.95, -0.4, h) * ss(0.9, 0.35, h)); };
export function plug(): Mesh {
  const b = new Builder(), L = 0.1, h = (t: number) => 0.118 * pow(sin(PI * min(1, 0.045 + 0.94 * pow(t, 0.72))), 0.72);
  body(b, { L, z0: L / 2, prof: t => [h(t) * 1.02 + 0.012 * sin(t * PI), -h(t) * 1.06 + 0.012 * sin(t * PI), h(t) * 0.64], paint: barred([0.86, 0.32, 0.03], [0.62, 0.62, 0.05], [0.03, 0.11, 0.03], 6.5, [0.75, 0.1, 0.02], 0.75), gill: 0.215, mouth: 0.09 });
  eye(b, [0.0052, 0.0034, 0.0375], 0.0033, [0.9, 0.62, 0.15]); loop(b, 0.0515, -0.001);
  treble(b, 0.014, -0.0142, 0.0115); treble(b, -0.0535, 0, 0.0115);
  // Doorzichtige duiklip, als laatste getekend
  for (const f of [false, true]) b.grid(18, 18, (u, v) => { const x = (v - 0.5) * 2; return [0.0092 * x * Math.sqrt(1 - 0.5 * u * u), -0.004 - 0.0125 * u + (f ? -0.0011 : 0), 0.0435 + 0.0185 * u * Math.sqrt(1 - 0.5 * x * x)]; }, () => ({ c: [0.62, 0.68, 0.66], m: 12 }), f);
  return b.done();
}
/** Zware houten jerkbait in baarskleur. */
export function jerk(): Mesh {
  const b = new Builder(), L = 0.15, h = (t: number) => 0.137 * pow(sin(PI * min(1, 0.05 + 0.93 * pow(t, 0.8))), 0.55);
  body(b, { L, z0: L / 2, prof: t => [h(t), -h(t), h(t) * 0.5], sq: 0.8, paint: barred([0.78, 0.72, 0.56], [0.46, 0.46, 0.1], [0.045, 0.085, 0.03], 5.4, [0.72, 0.15, 0.03], 0.6), gill: 0.21, mouth: 0.08 });
  eye(b, [0.0078, 0.0055, 0.0545], 0.0046, [0.85, 0.58, 0.12]); loop(b, 0.0772, 0, 0.003); treble(b, 0.02, -0.0235, 0.0155); treble(b, -0.0785, 0, 0.0155); return b.done();
}
/** Zachte shad op een loodkopje; de kleine is voor baars. */
export function shad(small = false): Mesh {
  const b = new Builder(), back: V3 = small ? [0.13, 0.15, 0.03] : [0.05, 0.085, 0.05], side: V3 = small ? [0.62, 0.55, 0.06] : [0.42, 0.45, 0.38], belly: V3 = small ? [0.88, 0.76, 0.2] : [0.82, 0.78, 0.68], start = b.v.length;
  // Kop van lood met lak, ogen en een kraagje
  b.ball([0, -0.001, 0.045], [0.0084, 0.0112, 0.0135], p => foil(mix(belly, small ? [0.55, 0.14, 0.02] : [0.05, 0.1, 0.05], (p[1] + 0.005) * 130), 0.45), 28); eye(b, [0.0071, 0.0018, 0.0482], 0.0034, small ? [0.9, 0.7, 0.2] : [0.95, 0.4, 0.08]);
  // Lijf: ribbels, dikke rug, dunne staartsteel
  const w = curve([[0, 0.0078], [0.12, 0.0088], [0.35, 0.0078], [0.6, 0.005], [0.8, 0.0028], [0.92, 0.0022], [1, 0.0022]], 1), hh = curve([[0, 0.0102], [0.12, 0.0128], [0.3, 0.0122], [0.55, 0.0088], [0.78, 0.0045], [0.92, 0.0032], [1, 0.0032]], 1), z0 = 0.036, L = 0.082;
  b.grid(110, 48, (u, v) => { const a = v * TAU, rib = 1 - 0.05 * (0.5 + 0.5 * cos(u * 26 * TAU)) * ss(0.1, 0.16, u) * ss(0.82, 0.72, u); return [w(u) * rib * cos(a), hh(u) * rib * (sin(a) < 0 ? 1.06 : 0.94) * sin(a), z0 - L * u]; }, (u, v) => { const y = sin(v * TAU), spot = g(u - 0.12, 0.035) * g(y - 0.15, 0.32); return soft(mix(mix(mix(belly, side, (y + 0.6) * 1.4), back, (y - 0.1) * 2.2), [0.02, 0.02, 0.02], spot * 0.8), 0.85, 2); }, true);
  // Peddelstaart: schuine schijf die water vangt
  for (const f of [false, true]) b.grid(12, 40, (u, v) => { const a = v * TAU; return [0.0072 * u * cos(a), -0.0035 + 0.0098 * u * sin(a), -0.0468 - 0.007 * u * sin(a) + (f ? -0.0016 : 0) * (1 - 0.6 * u * u)]; }, () => soft(small ? [0.75, 0.2, 0.03] : [0.5, 0.48, 0.4], 0.7, 2), f);
  fin(b, (u, t) => [0, hh(0.22 + 0.36 * u) * 0.9 + 0.0065 * t * sin(PI * (0.15 + 0.75 * u)), z0 - L * (0.22 + 0.36 * u) - 0.004 * t], back, 2, 9);
  // Haak die uit de rug steekt en het oogje bovenop de kop
  b.tube([[0, 0.0085, 0.044], [0, 0.0125, 0.0465]], 0.0008, DARK, 8); b.ring([0, 0.0148, 0.0475], 0.0021, 0.0007, DARK, true);
  b.tube([[0, 0.006, 0.004], [0, 0.0125, -0.004], [0, 0.0185, -0.003], [0, 0.0212, 0.0035], [0, 0.0212, 0.0092], [0, 0.0208, 0.0135]], t => 0.0009 * (t > 0.86 ? 1 - (t - 0.86) * 6.5 : 1), DARK, 10); b.tube([[0, 0.0211, 0.0098], [0, 0.0196, 0.0076]], t => 0.0005 * (1 - 0.8 * t), DARK, 6);
  if (small) for (let i = start; i < b.v.length; i += 11) { b.v[i] *= 0.62; b.v[i + 1] *= 0.62; b.v[i + 2] *= 0.62; } return b.done();
}
/** Scharnieren van de swimbait: hier knikt het lijf (zie deel 5 in de shader). */
const JOINT = 0.031, J0 = 0.026;
/** Geleed lijf in vier delen, geschilderd als een blankvoorn, met rubberen vinnen. */
export function swimbait(): Mesh {
  const b = new Builder(), L = 0.158, z0 = 0.076, B = SPECS.blankvoorn.body.map(r => [r[0] / 0.856, r[1], r[2], r[3]]), up = curve(B, 1), dn = curve(B, 2), wd = curve(B, 3), k = 0.98, LB = L * 0.86;
  const prof: Prof = t => [up(t) * k, dn(t) * k, wd(t) * 1.12 + 0.004], paint: Paint = (t, h) => { let c = mix([0.86, 0.85, 0.8], [0.68, 0.72, 0.7], (h + 0.8) * 1.4); c = mix(c, [0.05, 0.075, 0.06], (h - 0.3) * 2.3); c = mix(c, [0.6, 0.2, 0.08], 0.55 * g(t - 0.215, 0.02) * ss(0.1, -0.7, h)); return foil(c, ss(-1, -0.6, h) * ss(0.85, 0.3, h)); };
  const cuts = [0, ...[0, 1, 2].map(i => (z0 - (J0 - JOINT * i)) / LB), 1];
  for (let i = 0; i < 4; i++) body(b, { L: LB, z0, prof, paint, from: cuts[i] + (i ? 0.008 : 0), to: cuts[i + 1] - (i < 3 ? 0.008 : 0), part: 5, U: i ? 34 : 90, gill: i ? 0 : 0.21, mouth: i ? 0 : 0.045 });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const z = J0 - JOINT * i, y = (up((z0 - z) / LB) * 0.5) * LB * s; b.tube([[0, y, z + 0.004], [0, y, z - 0.004]], 0.0011, { ...STEEL, part: 5 }, 8); }
  eye(b, [0.0052, 0.0022, z0 - 0.066 * LB], 0.0027, [0.8, 0.22, 0.06], 5);
  const red: V3 = [0.62, 0.13, 0.05], dull: V3 = [0.2, 0.18, 0.12], y = (t: number, top: boolean) => (top ? up(t) : dn(t)) * k * LB;
  fin(b, (u, t) => { const q = 0.475 + 0.095 * u; return [0, y(q, true) - 0.001 + 0.0175 * t * (1 - 0.5 * u), z0 - LB * q - 0.0085 * t]; }, dull, 5, 9); fin(b, (u, t) => { const q = 0.72 + 0.08 * u; return [0, y(q, false) + 0.001 - 0.012 * t * (1 - 0.45 * u), z0 - LB * q - 0.007 * t]; }, red, 5, 8);
  for (const s of [-1, 1]) { fin(b, (u, t) => [s * (wd(0.24) * 1.1 * LB * 0.86 + 0.005 * t), y(0.24, false) * 0.62 - 0.0025 * u - 0.005 * t, z0 - LB * 0.235 - 0.0145 * t * (1 - 0.3 * u)], red, 5, 7); fin(b, (u, t) => [s * (0.0025 + 0.0035 * t), y(0.48, false) + 0.001 - 0.007 * t, z0 - LB * (0.475 + 0.025 * u) - 0.011 * t * (1 - 0.3 * u)], red, 5, 6); }
  fin(b, (u, t) => { const q = 1 - 2 * u, m = abs(q); return [0, q * 0.0052 + sin(q * 0.52) * (0.013 + 0.012 * pow(m, 1.3)) * t, z0 - LB * 0.985 - (0.013 + 0.0125 * pow(m, 1.3)) * t]; }, dull, 5, 16);
  loop(b, z0 + 0.0008, 0.0005, 0.0026); treble(b, 0.037, y(0.29, false) - 0.0018, 0.0135); treble(b, -0.028, y(0.78, false) - 0.0018, 0.0125); return b.done();
}
/** Glidebait: hoog, plat lijf in regenboogforelkleur dat breed van links naar rechts zwenkt. */
export function glide(): Mesh {
  const b = new Builder(), L = 0.17, z0 = 0.086, up = curve([[0, 0.002], [0.02, 0.03], [0.08, 0.062], [0.2, 0.1], [0.36, 0.122], [0.55, 0.112], [0.72, 0.078], [0.86, 0.048], [0.95, 0.038], [1, 0.03]], 1), dn = curve([[0, -0.012], [0.02, -0.036], [0.08, -0.064], [0.2, -0.1], [0.38, -0.125], [0.58, -0.108], [0.74, -0.072], [0.87, -0.045], [0.95, -0.037], [1, -0.03]], 1), w = curve([[0, 0.012], [0.03, 0.032], [0.15, 0.054], [0.35, 0.058], [0.6, 0.046], [0.82, 0.024], [1, 0.008]], 1);
  const spots = Array.from({ length: 210 }, (_, i) => [0.05 + 0.93 * rnd(i), -0.35 + 1.4 * rnd(i + 300), 0.0055 + 0.0055 * rnd(i + 600)]);
  body(b, { L, z0, prof: t => [up(t), dn(t), w(t)], sq: 0.88, U: 190, V: 96, gill: 0.2, mouth: 0.07, paint: (t, h) => { let c = mix([0.88, 0.85, 0.78], [0.74, 0.74, 0.68], (h + 0.8) * 1.4); c = mix(c, [0.13, 0.17, 0.05], (h - 0.22) * 2.2); c = mix(c, [0.82, 0.14, 0.17], 0.8 * g(h - 0.06, 0.2) * ss(0.02, 0.14, t)); let d = 1; for (const [a, y, r] of spots) d = min(d, hypot(t - a, (y - h) * 0.095) / r); const k = ss(1, 0.6, d); return foil(mix(c, [0.02, 0.022, 0.015], k * 0.92), (1 - k) * ss(-1, -0.5, h) * ss(0.95, 0.4, h)); } });
  eye(b, [0.0078, 0.0052, z0 - 0.095 * L], 0.0047, [0.88, 0.62, 0.16]);
  fin(b, (u, t) => { const q = 1 - 2 * u, m = abs(q); return [0, q * 0.0048 + sin(q * 0.6) * 0.03 * t, z0 - L * 0.985 - (0.021 + 0.006 * m) * t]; }, [0.3, 0.27, 0.14], 0, 18); fin(b, (u, t) => { const q = 0.42 + 0.13 * u; return [0, up(q) * L - 0.001 + 0.017 * t * (1 - 0.45 * u), z0 - L * q - 0.009 * t]; }, [0.24, 0.24, 0.12], 0, 11);
  loop(b, z0 + 0.0012, -0.0005, 0.003); treble(b, 0.034, dn(0.305) * L - 0.0022, 0.0165); treble(b, -0.045, dn(0.77) * L - 0.0022, 0.0155); return b.done();
}
/** Boilie op een haar naast een korte karperhaak. */
export function boilie(): Mesh {
  const b = new Builder(), R = 0.0092;
  b.ball([0.0005, 0, -0.0165], [R, R, R], p => { const n = sin(p[0] * 2900 + 3 * sin(p[1] * 1700)) * sin(p[1] * 2300 + p[2] * 2100), k = 0.85 + 0.25 * n; return { c: n > 0.62 ? [0.62, 0.42, 0.2] : n < -0.7 ? [0.1, 0.03, 0.015] : [0.36 * k, 0.115 * k, 0.045 * k], m: 2 }; }, 40);
  b.tube([[0.0005, 0, -0.0275], [0.0005, 0, -0.0055], [0.0015, 0.0003, 0.002], [0, 0.0006, 0.0085]], 0.00022, { c: [0.25, 0.22, 0.12], m: 2 }, 5); b.tube([[-0.0011, 0, -0.0262], [0.0021, 0, -0.0262]], 0.0005, { c: [0.75, 0.75, 0.7] }, 6);
  bigHook(b, 0.0062, 0.0125, DARK); return b.done();
}
function bigHook(b: Builder, r: number, z: number, k: Mat, wire = 0.00062) { const p: V3[] = [[0, 0, z], [0, 0, z - r * 2.2]]; for (let i = 1; i <= 16; i++) { const a = (PI * 1.06 * i) / 16; p.push([r - r * cos(a), 0, z - r * 2.2 - r * sin(a) * 1.15]); } const l = p[p.length - 1]; p.push([l[0] - r * 0.05, 0, l[2] + r * 0.85]); b.tube(p, t => wire * (t > 0.93 ? 1 - (t - 0.93) * 13 : 1), k, 8); b.tube([[l[0], 0, l[2] + r * 0.45], [l[0] - r * 0.22, 0, l[2] + r * 0.18]], t => wire * 0.6 * (1 - 0.8 * t), k, 5); b.ring([0, 0, z + 0.0013], 0.0015, wire * 0.8, k, true); }
/** Tros dauwwormen op een grote meervalhaak. */
export function wormBunch(): Mesh {
  const b = new Builder(); bigHook(b, 0.0125, 0.017, DARK, 0.0011);
  for (let n = 0; n < 9; n++) { const a = n * 2.4, L = 0.05 + 0.022 * rnd(n), r0 = 0.0021 + 0.0005 * rnd(n + 7), k = 0.8 + 0.4 * rnd(n + 3), y0 = -0.004 - 0.022 * rnd(n + 20); b.tube(Array.from({ length: 44 }, (_, i) => { const t = i / 43, q = t - 0.5, bow = 0.017 * abs(q) * 2 + 0.004 * sin(t * 9 + n), s = q < 0 ? -1 : 1; return [0.006 + cos(a + s * 0.7) * bow + 0.003 * sin(t * 13 + n * 2), sin(a + s * 0.7) * bow + 0.003 * cos(t * 11 + n), y0 - abs(q) * L * (0.55 + 0.35 * rnd(n + 30 + s)) + 0.004 * sin(t * 15 + n)] as V3; }), t => r0 * pow(sin(PI * min(0.985, 0.02 + t * 0.965)), 0.32) * (1 + 0.06 * sin(t * 210)) * (t > 0.22 && t < 0.32 ? 1.2 : 1), { c: [0.2 * k, 0.062 * k, 0.05 * k], m: 2 }, 12); }
  return b.done();
}
