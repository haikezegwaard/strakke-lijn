/** Vissen opgebouwd naar hun anatomie. Lengte is 1 (snuit tot staartpunt); x = opzij, y = omhoog, z = 0,5 - t. */
import type { Mesh } from './mesh.ts';
import type { SpeciesId } from '../sim/white.ts';
type V3 = [number, number, number];
const { sin, cos, abs, pow, sign, hypot, exp, PI, min, max } = Math;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ss = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x: number, w: number) => exp(-(x * x) / (w * w));
/** Vloeiende kromme door punten zonder uitschieters. */
export function curve(rows: number[][], k: number): (x: number) => number {
  const n = rows.length, d = rows.slice(1).map((r, i) => (r[k] - rows[i][k]) / (r[0] - rows[i][0])), m = rows.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return x => { if (x <= rows[0][0]) return rows[0][k]; if (x >= rows[n - 1][0]) return rows[n - 1][k]; let i = 0; while (rows[i + 1][0] < x) i++; const h = rows[i + 1][0] - rows[i][0], t = (x - rows[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * rows[i][k] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * rows[i + 1][k] + (t3 - t2) * h * m[i + 1]; };
}

interface Fin { kind: number; rays: number; /** Van en tot langs het lichaam. */ from: number; to: number; len: (u: number) => number; /** Hoek naar achteren (rad), voorste en achterste straal. */ tilt: [number, number]; curl: number }
interface Spec {
  /** t, rug, buik, halve breedte */ body: number[][];
  /** Vorm van de doorsnede: 1 = ellips, lager = hoekiger. */ sq: (t: number) => number;
  scale: number; eye: { t: number; y: number; r: number }; gill: { t: number; y: number; r: number; k: number };
  mouth: { y0: number; t1: number; y1: number; lip: number }; fins: Fin[];
  tail: { t: number; h: number; rays: number; out: number; mid: number; spread: number; low: number };
  pect: { t: number; y: number; len: number; rays: number }; pelv: { t: number; len: number; rays: number };
  /** Bekdraden: vanaf plek (t, y), lengte, en richting [opzij, omhoog, naar achteren]. */ barbels?: { t: number; y: number; len: number; r: number; dir: [number, number, number]; droop: number }[];
}
const lin = (a: number, b: number, p = 1) => (u: number) => a + (b - a) * pow(u, p);
const soft = (f: (u: number) => number) => (u: number) => f(u) * (0.62 + 0.38 * ss(0, 0.14, u));
export const SPECS: Record<SpeciesId, Spec> = {
  blankvoorn: {
    body: [[0, 0.002, -0.008, 0.004], [0.006, 0.014, -0.019, 0.013], [0.018, 0.026, -0.029, 0.021], [0.045, 0.044, -0.045, 0.031], [0.08, 0.063, -0.061, 0.0395], [0.12, 0.081, -0.076, 0.046], [0.17, 0.098, -0.091, 0.051], [0.24, 0.113, -0.107, 0.0555], [0.32, 0.12, -0.116, 0.0565], [0.4, 0.118, -0.115, 0.055], [0.48, 0.107, -0.105, 0.05], [0.56, 0.09, -0.089, 0.042], [0.64, 0.07, -0.066, 0.032], [0.71, 0.053, -0.049, 0.023], [0.77, 0.044, -0.041, 0.0155], [0.815, 0.042, -0.041, 0.0095], [0.842, 0.044, -0.043, 0.005], [0.856, 0.038, -0.037, 0.0015]],
    sq: () => 1.04, scale: 0.0195, eye: { t: 0.056, y: 0.013, r: 0.0158 }, gill: { t: 0.178, y: -0.012, r: 0.085, k: 0.036 }, mouth: { y0: -0.004, t1: 0.03, y1: -0.019, lip: 1 },
    fins: [{ kind: 1, rays: 12, from: 0.405, to: 0.5, len: soft(lin(0.122, 0.052, 0.8)), tilt: [0.5, 1.02], curl: 0.1 }, { kind: 2, rays: 12, from: 0.618, to: 0.7, len: soft(lin(0.088, 0.04, 0.8)), tilt: [0.62, 1.05], curl: 0.08 }],
    tail: { t: 0.843, h: 0.037, rays: 19, out: 0.158, mid: 0.082, spread: 0.46, low: 1.03 }, pect: { t: 0.19, y: -0.066, len: 0.108, rays: 16 }, pelv: { t: 0.415, len: 0.1, rays: 9 },
  },
  rietvoorn: {
    body: [[0, 0.004, -0.006, 0.004], [0.006, 0.014, -0.02, 0.013], [0.018, 0.026, -0.032, 0.021], [0.045, 0.044, -0.052, 0.031], [0.08, 0.064, -0.073, 0.039], [0.12, 0.085, -0.091, 0.045], [0.17, 0.106, -0.107, 0.05], [0.24, 0.126, -0.124, 0.054], [0.32, 0.136, -0.133, 0.055], [0.4, 0.135, -0.13, 0.0535], [0.48, 0.124, -0.117, 0.0485], [0.56, 0.104, -0.098, 0.041], [0.64, 0.079, -0.071, 0.031], [0.71, 0.058, -0.051, 0.022], [0.77, 0.046, -0.042, 0.015], [0.815, 0.043, -0.041, 0.009], [0.842, 0.045, -0.044, 0.005], [0.856, 0.039, -0.038, 0.0015]],
    sq: () => 1.05, scale: 0.0202, eye: { t: 0.055, y: 0.012, r: 0.0156 }, gill: { t: 0.176, y: -0.014, r: 0.09, k: 0.036 }, mouth: { y0: 0.004, t1: 0.024, y1: -0.024, lip: 1 },
    fins: [{ kind: 1, rays: 12, from: 0.49, to: 0.575, len: soft(lin(0.115, 0.05, 0.8)), tilt: [0.55, 1.05], curl: 0.1 }, { kind: 2, rays: 14, from: 0.622, to: 0.715, len: soft(lin(0.094, 0.04, 0.8)), tilt: [0.62, 1.05], curl: 0.08 }],
    tail: { t: 0.843, h: 0.038, rays: 19, out: 0.158, mid: 0.084, spread: 0.48, low: 1.03 }, pect: { t: 0.188, y: -0.078, len: 0.108, rays: 16 }, pelv: { t: 0.4, len: 0.1, rays: 9 },
  },
  brasem: {
    body: [[0, 0.002, -0.008, 0.004], [0.006, 0.014, -0.018, 0.0125], [0.018, 0.027, -0.028, 0.02], [0.045, 0.049, -0.047, 0.029], [0.08, 0.077, -0.07, 0.0365], [0.12, 0.107, -0.093, 0.0415], [0.17, 0.138, -0.117, 0.045], [0.24, 0.166, -0.141, 0.0475], [0.31, 0.176, -0.152, 0.0475], [0.39, 0.168, -0.152, 0.046], [0.47, 0.146, -0.139, 0.0415], [0.55, 0.116, -0.113, 0.035], [0.63, 0.085, -0.082, 0.0265], [0.7, 0.062, -0.058, 0.019], [0.76, 0.05, -0.046, 0.013], [0.805, 0.047, -0.044, 0.0085], [0.83, 0.049, -0.047, 0.005], [0.844, 0.042, -0.041, 0.0015]],
    sq: () => 1.08, scale: 0.0163, eye: { t: 0.054, y: 0.012, r: 0.0142 }, gill: { t: 0.18, y: -0.012, r: 0.11, k: 0.036 }, mouth: { y0: -0.009, t1: 0.024, y1: -0.024, lip: 1.25 },
    fins: [{ kind: 1, rays: 12, from: 0.42, to: 0.497, len: soft(lin(0.15, 0.048, 0.62)), tilt: [0.42, 1.0], curl: 0.1 }, { kind: 2, rays: 27, from: 0.5, to: 0.725, len: soft(u => 0.034 + 0.078 * pow(1 - u, 2.6)), tilt: [0.55, 0.95], curl: 0.1 }],
    tail: { t: 0.831, h: 0.041, rays: 19, out: 0.172, mid: 0.076, spread: 0.55, low: 1.12 }, pect: { t: 0.192, y: -0.083, len: 0.125, rays: 16 }, pelv: { t: 0.385, len: 0.105, rays: 9 },
  },
  baars: {
    body: [[0, 0.003, -0.012, 0.005], [0.006, 0.013, -0.022, 0.014], [0.018, 0.024, -0.031, 0.0225], [0.045, 0.041, -0.046, 0.033], [0.08, 0.059, -0.06, 0.042], [0.12, 0.078, -0.073, 0.0485], [0.17, 0.101, -0.086, 0.0545], [0.23, 0.12, -0.097, 0.058], [0.3, 0.126, -0.103, 0.0585], [0.38, 0.12, -0.103, 0.0565], [0.46, 0.108, -0.097, 0.0515], [0.55, 0.089, -0.083, 0.0425], [0.63, 0.07, -0.064, 0.0325], [0.7, 0.052, -0.047, 0.0235], [0.765, 0.042, -0.038, 0.0165], [0.82, 0.04, -0.038, 0.01], [0.85, 0.042, -0.041, 0.0055], [0.864, 0.036, -0.035, 0.0015]],
    sq: () => 0.98, scale: 0.0132, eye: { t: 0.074, y: 0.017, r: 0.0156 }, gill: { t: 0.232, y: 0.004, r: 0.1, k: 0.055 }, mouth: { y0: -0.005, t1: 0.073, y1: -0.03, lip: 1.2 },
    fins: [{ kind: 8, rays: 14, from: 0.258, to: 0.47, len: u => 0.03 + 0.077 * pow(sin(PI * min(1, 0.2 + 0.78 * pow(u, 0.72))), 0.8), tilt: [0.28, 0.85], curl: 0.05 }, { kind: 1, rays: 15, from: 0.488, to: 0.615, len: soft(lin(0.088, 0.042, 0.9)), tilt: [0.55, 1.0], curl: 0.08 }, { kind: 2, rays: 10, from: 0.61, to: 0.685, len: soft(lin(0.08, 0.042, 0.9)), tilt: [0.6, 1.0], curl: 0.08 }],
    tail: { t: 0.851, h: 0.036, rays: 17, out: 0.132, mid: 0.096, spread: 0.47, low: 1 }, pect: { t: 0.243, y: -0.04, len: 0.1, rays: 14 }, pelv: { t: 0.272, len: 0.1, rays: 6 },
  },
  snoekbaars: {
    body: [[0, 0.002, -0.008, 0.005], [0.006, 0.011, -0.017, 0.013], [0.018, 0.018, -0.024, 0.02], [0.045, 0.028, -0.034, 0.029], [0.08, 0.039, -0.044, 0.036], [0.12, 0.051, -0.053, 0.0415], [0.17, 0.065, -0.063, 0.046], [0.23, 0.078, -0.073, 0.049], [0.3, 0.085, -0.079, 0.05], [0.38, 0.084, -0.079, 0.0485], [0.46, 0.077, -0.074, 0.044], [0.55, 0.066, -0.064, 0.037], [0.63, 0.054, -0.051, 0.029], [0.7, 0.043, -0.04, 0.0215], [0.765, 0.036, -0.033, 0.0155], [0.82, 0.034, -0.032, 0.0095], [0.85, 0.035, -0.034, 0.0055], [0.864, 0.031, -0.03, 0.0015]],
    sq: () => 0.98, scale: 0.0088, eye: { t: 0.077, y: 0.013, r: 0.0128 }, gill: { t: 0.25, y: -0.002, r: 0.075, k: 0.05 }, mouth: { y0: -0.004, t1: 0.096, y1: -0.024, lip: 1.15 },
    fins: [{ kind: 8, rays: 14, from: 0.3, to: 0.505, len: u => 0.03 + 0.058 * pow(sin(PI * min(1, 0.2 + 0.78 * pow(u, 0.72))), 0.8), tilt: [0.32, 0.9], curl: 0.05 }, { kind: 1, rays: 21, from: 0.527, to: 0.715, len: soft(lin(0.078, 0.034, 0.9)), tilt: [0.55, 1.0], curl: 0.08 }, { kind: 2, rays: 12, from: 0.6, to: 0.692, len: soft(lin(0.074, 0.036, 0.9)), tilt: [0.6, 1.0], curl: 0.08 }],
    tail: { t: 0.851, h: 0.03, rays: 17, out: 0.137, mid: 0.092, spread: 0.43, low: 1 }, pect: { t: 0.262, y: -0.028, len: 0.088, rays: 15 }, pelv: { t: 0.292, len: 0.09, rays: 6 },
  },
  roofblei: {
    body: [[0, 0.001, -0.011, 0.005], [0.006, 0.011, -0.02, 0.013], [0.018, 0.02, -0.028, 0.0205], [0.045, 0.033, -0.04, 0.0295], [0.08, 0.046, -0.052, 0.037], [0.12, 0.059, -0.063, 0.0425], [0.17, 0.073, -0.075, 0.047], [0.24, 0.085, -0.087, 0.05], [0.32, 0.09, -0.094, 0.05], [0.4, 0.088, -0.093, 0.048], [0.48, 0.08, -0.086, 0.0435], [0.56, 0.068, -0.074, 0.0365], [0.64, 0.054, -0.057, 0.028], [0.71, 0.042, -0.043, 0.0205], [0.77, 0.036, -0.037, 0.014], [0.815, 0.035, -0.036, 0.009], [0.842, 0.037, -0.038, 0.005], [0.856, 0.033, -0.034, 0.0015]],
    sq: () => 1.03, scale: 0.0134, eye: { t: 0.066, y: 0.009, r: 0.0108 }, gill: { t: 0.196, y: -0.01, r: 0.076, k: 0.04 }, mouth: { y0: 0, t1: 0.07, y1: -0.024, lip: 1.25 },
    fins: [{ kind: 1, rays: 11, from: 0.462, to: 0.552, len: soft(lin(0.13, 0.05, 0.8)), tilt: [0.48, 1.02], curl: 0.1 }, { kind: 2, rays: 16, from: 0.6, to: 0.705, len: soft(u => 0.036 + 0.062 * pow(1 - u, 2.4)), tilt: [0.6, 1.05], curl: 0.1 }],
    tail: { t: 0.843, h: 0.032, rays: 19, out: 0.178, mid: 0.072, spread: 0.5, low: 1.06 }, pect: { t: 0.206, y: -0.05, len: 0.115, rays: 16 }, pelv: { t: 0.395, len: 0.095, rays: 9 },
  },
  karper: {
    body: [[0, -0.002, -0.014, 0.007], [0.006, 0.011, -0.025, 0.018], [0.018, 0.022, -0.034, 0.0275], [0.045, 0.04, -0.05, 0.04], [0.08, 0.062, -0.067, 0.051], [0.12, 0.088, -0.083, 0.06], [0.17, 0.118, -0.1, 0.067], [0.23, 0.142, -0.116, 0.0715], [0.3, 0.153, -0.126, 0.0725], [0.38, 0.15, -0.127, 0.07], [0.46, 0.137, -0.12, 0.064], [0.55, 0.116, -0.105, 0.0545], [0.63, 0.093, -0.083, 0.043], [0.7, 0.072, -0.063, 0.032], [0.76, 0.058, -0.052, 0.0225], [0.805, 0.053, -0.049, 0.014], [0.83, 0.055, -0.052, 0.0075], [0.844, 0.047, -0.045, 0.002]],
    sq: () => 0.98, scale: 0.0292, eye: { t: 0.082, y: 0.016, r: 0.0122 }, gill: { t: 0.212, y: -0.006, r: 0.1, k: 0.04 }, mouth: { y0: -0.013, t1: 0.034, y1: -0.032, lip: 1.9 },
    fins: [{ kind: 1, rays: 22, from: 0.345, to: 0.665, len: soft(u => 0.056 + 0.062 * pow(1 - u, 3)), tilt: [0.5, 1.02], curl: 0.1 }, { kind: 2, rays: 8, from: 0.655, to: 0.715, len: soft(lin(0.1, 0.05, 0.8)), tilt: [0.62, 1.02], curl: 0.08 }],
    tail: { t: 0.831, h: 0.046, rays: 19, out: 0.17, mid: 0.092, spread: 0.52, low: 1.02 }, pect: { t: 0.226, y: -0.08, len: 0.122, rays: 17 }, pelv: { t: 0.375, len: 0.105, rays: 9 },
    barbels: [{ t: 0.032, y: -0.03, len: 0.044, r: 0.0026, dir: [0.5, -0.75, 0.35], droop: 0.6 }, { t: 0.016, y: -0.014, len: 0.021, r: 0.0017, dir: [0.75, -0.6, 0.1], droop: 0.5 }],
  },
  meerval: {
    body: [[0, -0.004, -0.02, 0.026], [0.006, 0.004, -0.029, 0.043], [0.018, 0.012, -0.037, 0.056], [0.045, 0.024, -0.048, 0.069], [0.08, 0.036, -0.058, 0.0765], [0.12, 0.047, -0.067, 0.0785], [0.17, 0.057, -0.079, 0.075], [0.23, 0.064, -0.091, 0.069], [0.3, 0.066, -0.095, 0.063], [0.37, 0.063, -0.085, 0.0535], [0.45, 0.057, -0.068, 0.0435], [0.55, 0.05, -0.056, 0.0345], [0.65, 0.043, -0.048, 0.027], [0.75, 0.036, -0.04, 0.0195], [0.83, 0.029, -0.032, 0.0125], [0.89, 0.023, -0.025, 0.0065], [0.915, 0.018, -0.02, 0.002]],
    sq: t => 0.86 + 0.14 * ss(0.1, 0.35, t), scale: 0.011, eye: { t: 0.066, y: 0.008, r: 0.0055 }, gill: { t: 0.205, y: -0.02, r: 0.075, k: 0.045 }, mouth: { y0: -0.013, t1: 0.05, y1: -0.021, lip: 1.7 },
    fins: [{ kind: 1, rays: 4, from: 0.285, to: 0.305, len: lin(0.056, 0.038), tilt: [0.5, 0.95], curl: 0.1 }, { kind: 2, rays: 84, from: 0.435, to: 0.9, len: u => 0.052 * pow(sin(PI * min(1, 0.1 + 0.82 * u)), 0.4) * (1 - 0.25 * u), tilt: [0.6, 0.95], curl: 0.12 }],
    tail: { t: 0.905, h: 0.021, rays: 17, out: 0.074, mid: 0.092, spread: 0.42, low: 1 }, pect: { t: 0.212, y: -0.052, len: 0.105, rays: 15 }, pelv: { t: 0.405, len: 0.058, rays: 11 },
    barbels: [{ t: 0.03, y: -0.004, len: 0.27, r: 0.0042, dir: [0.8, 0.12, 0.55], droop: 0.5 }, { t: 0.055, y: -0.046, len: 0.07, r: 0.0022, dir: [0.35, -0.75, 0.55], droop: 0.35 }, { t: 0.04, y: -0.043, len: 0.052, r: 0.002, dir: [0.12, -0.8, 0.5], droop: 0.35 }],
  },
  snoek: {
    body: [[0, -0.007, -0.02, 0.012], [0.006, -0.0005, -0.0235, 0.0185], [0.02, 0.003, -0.026, 0.0235], [0.045, 0.0075, -0.0295, 0.026], [0.075, 0.0155, -0.034, 0.0275], [0.105, 0.0275, -0.039, 0.03], [0.14, 0.036, -0.0455, 0.0345], [0.18, 0.042, -0.053, 0.0395], [0.24, 0.0505, -0.0605, 0.044], [0.32, 0.0575, -0.0675, 0.047], [0.42, 0.062, -0.0725, 0.0485], [0.52, 0.062, -0.0725, 0.0475], [0.6, 0.0585, -0.067, 0.0435], [0.67, 0.052, -0.0565, 0.0375], [0.73, 0.042, -0.0435, 0.029], [0.785, 0.031, -0.0315, 0.02], [0.83, 0.0275, -0.0285, 0.012], [0.855, 0.0295, -0.03, 0.006], [0.868, 0.025, -0.026, 0.0015]],
    sq: t => 0.7 + 0.24 * ss(0.05, 0.24, t), scale: 0.0071, eye: { t: 0.112, y: 0.0165, r: 0.0112 }, gill: { t: 0.243, y: -0.006, r: 0.07, k: 0.034 }, mouth: { y0: -0.0085, t1: 0.105, y1: -0.0215, lip: 1.1 },
    fins: [{ kind: 1, rays: 20, from: 0.678, to: 0.785, len: u => 0.088 * pow(sin(PI * (0.17 + 0.7 * u)), 0.55), tilt: [0.62, 1.12], curl: 0.05 }, { kind: 2, rays: 18, from: 0.7, to: 0.79, len: u => 0.08 * pow(sin(PI * (0.17 + 0.7 * u)), 0.55), tilt: [0.68, 1.12], curl: 0.05 }],
    tail: { t: 0.856, h: 0.025, rays: 19, out: 0.142, mid: 0.082, spread: 0.58, low: 1.02 }, pect: { t: 0.248, y: -0.047, len: 0.088, rays: 14 }, pelv: { t: 0.5, len: 0.082, rays: 10 },
  },
};

export function fishMesh(id: SpeciesId): Mesh {
  const S = SPECS[id], v: number[] = [], ix: number[] = [], top = curve(S.body, 1), bot = curve(S.body, 2), wid = curve(S.body, 3), END = S.body[S.body.length - 1][0];
  const hMax = max(...S.body.map(r => r[1] - r[2])), put = (p: V3, n: V3, a: number, b: number, c: number, d: number, e: number, f: number) => v.push(...p, ...n, a, b, c, d, e, f);
  const eye = S.eye, G = S.gill, M = S.mouth, pike = id === 'snoek';
  const gillAt = (y: number) => G.t - G.k * pow((y - G.y) / G.r, 2) * 1.6;
  /** Reliëf van de kop (naar buiten) en hoe diep iets in een plooi ligt. */
  const relief = (t: number, y: number): [number, number] => {
    if (t > G.t + 0.05) return [0, 0]; let r = 0, c = 0; const d = t - gillAt(y);
    const flap = 0.0036 * ss(-0.075, -0.014, d) * (1 - ss(-0.0075, 0.0035, d)); r += flap; c += 0.92 * gauss(d - 0.001, 0.0042) * (0.72 + 0.28 * sin(y * 90)) + 0.35 * ss(0, 0.004, d) * (1 - ss(0.004, 0.02, d));
    const pre = t - (gillAt(y) - G.t * 0.29 + 0.02 * ss(0, -G.r, y - G.y)); { const k = ss(G.r * 0.75, -G.r * 0.1, y - G.y); r -= 0.0011 * k * gauss(pre, 0.005); r += 0.0007 * k * gauss(pre + 0.008, 0.007); c += 0.2 * k * gauss(pre, 0.0045); } // voordeksel
    const sub = t - (G.t * 0.8 + (y - G.y) * 0.55); if (y < G.y && y > G.y - G.r) { r -= 0.0008 * gauss(sub, 0.003) * ss(-0.02, 0.01, t - G.t * 0.62); c += 0.22 * gauss(sub, 0.003) * ss(-0.02, 0.01, t - G.t * 0.62); }
    const er = hypot(t - eye.t, y - eye.y) / eye.r; r -= 0.0024 * gauss(er - 1.12, 0.17); r += 0.0011 * gauss(er - 1.42, 0.22); c += 0.55 * gauss(er - 1.07, 0.14); // oogkas
    const br = hypot((t - eye.t) / 1.9, y - eye.y) / eye.r; if (y < eye.y) { r -= 0.0007 * gauss(br - 1.85, 0.12); c += 0.16 * gauss(br - 1.85, 0.12); }
    // Bek: van de snuit schuin naar de mondhoek, met lippen en een plooi erachter
    const q = min(1, max(0, t / M.t1)), my = M.y0 + (M.y1 - M.y0) * pow(q, pike ? 0.75 : 1.25), dy = y - my, in1 = 1 - ss(M.t1 * 0.94, M.t1 * 1.08, t), w = 0.0021 * M.lip;
    r -= 0.0034 * gauss(dy, w * 0.75) * in1; r += 0.0021 * M.lip * (gauss(dy - w * 1.9, w * 1.3) + gauss(dy + w * 1.9, w * 1.3)) * in1 * (pike ? 0.55 : 1); c += 1.1 * gauss(dy, w * 0.62) * in1;
    const fold = hypot((t - M.t1) * 1.4, (y - M.y1) * 0.7); c += 0.3 * gauss(fold, 0.005); r -= 0.001 * gauss(fold, 0.006);
    if (id === 'baars' || id === 'snoekbaars') { const mx = y - (my + 0.012 * q), a = t - M.t1; r += 0.0014 * gauss(mx + 0.004, 0.006) * ss(0.1, 0.6, q) * in1; c += 0.3 * gauss(a - 0.003, 0.0022) * ss(0.018, 0.008, abs(y - M.y1 - 0.006)); } // bovenkaak
    for (const [nt, ny, k] of [[eye.t * (pike ? 0.72 : 0.5), eye.y + eye.r * (pike ? -0.05 : 0.42), 1], [eye.t * (pike ? 0.72 : 0.5) + 0.0065, eye.y + eye.r * (pike ? 0.12 : 0.62), 0.8]]) { const n = hypot(t - nt, y - ny); r += 0.0009 * gauss(n - 0.004, 0.0018) - 0.0022 * k * gauss(n, 0.0024); c += 0.9 * k * gauss(n, 0.0022); }
    if (pike) { for (let i = 0; i < 5; i++) { const n = hypot(t - 0.02 - i * 0.018, y + 0.0275 + i * 0.0018); c += 0.7 * gauss(n, 0.0016); r -= 0.0009 * gauss(n, 0.0018); } r += 0.0012 * gauss(y - (eye.y + 0.0105), 0.004) * ss(0.03, 0.09, t) * ss(0.17, 0.12, t); }
    return [r, min(1, c)];
  };
  const raw = (t: number, a: number): V3 => { const u = top(t), b = bot(t), w = wid(t), c = (u + b) / 2 + 0.12 * (u - b) * 0, h = (u - b) / 2, s = sin(a), k = cos(a), e = S.sq(t); return [w * sign(s) * pow(abs(s), e), c + h * sign(k) * pow(abs(k), e), 0.5 - t]; };
  const at = (t: number, a: number): V3 => { const p = raw(t, a); if (t > G.t + 0.05) return p; const q = raw(t, a + 0.03), o = raw(t, a - 0.03), l = hypot(q[0] - o[0], q[1] - o[1]) || 1, side = ss(0, 0.3, abs(sin(a))), r = relief(t, p[1])[0] * side; return [p[0] + ((o[1] - q[1]) / l) * r, p[1] + ((q[0] - o[0]) / l) * r, p[2]]; };

  // Lichaam: fijn aan de kop, grover naar de staart. Schubben krijgen eigen coördinaten op ware grootte.
  const N = 250, K = 88, size = (t: number) => S.scale * (0.58 + 0.42 * min(1, (top(t) - bot(t)) / hMax)); let sx = 0, last = 0;
  for (let i = 0; i <= N; i++) {
    const t = END * (0.42 * (i / N) + 0.58 * pow(i / N, 1.9)); sx += (t - last) / size(t); last = t;
    const ring = Array.from({ length: K + 1 }, (_, j) => raw(t, (j / K) * 2 * PI)), arc = [0]; for (let j = 1; j <= K; j++) arc.push(arc[j - 1] + hypot(ring[j][0] - ring[j - 1][0], ring[j][1] - ring[j - 1][1])); const side = arc[K / 4];
    for (let j = 0; j <= K; j++) {
      const a = (j / K) * 2 * PI, p = at(t, a), e = 0.0011, q = at(min(END, t + e), a), q0 = at(max(0, t - e), a), u = at(t, a + 0.035), u0 = at(t, a - 0.035); let n = unit(cross(add(q, q0, -1), add(u, u0, -1))); if (n[0] * sin(a) + n[1] * cos(a) < 0) n = [-n[0], -n[1], -n[2]]; if (i === 0) n = [0, 0, 1];
      const up = j <= K / 2 ? side - arc[j] : side - (arc[K] - arc[j]); put(p, n, t, cos(a), 0, sx, up / size(t), relief(t, p[1])[1] * ss(0, 0.3, abs(sin(a))));
      if (i && j) { const s = i * (K + 1) + j; ix.push(s, s - 1, s - K - 2, s, s - K - 2, s - K - 1); }
    }
  }
  // Ogen: bolle schijf in de oogkas
  for (const s of [1, -1]) {
    let lo = 0, hi = PI; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (raw(eye.t, m)[1] > eye.y) lo = m; else hi = m; } const a = s > 0 ? lo : 2 * PI - lo, c = raw(eye.t, a), f = unit(add(raw(eye.t - 0.004, a), raw(eye.t + 0.004, a), -1)); let n = unit(cross(f, add(raw(eye.t, a + 0.03), raw(eye.t, a - 0.03), -1))); if (n[0] * s < 0) n = [-n[0], -n[1], -n[2]];
    n = unit([n[0], n[1] * 0.7, n[2]]); const U = unit(add(f, n, -(f[0] * n[0] + f[1] * n[1] + f[2] * n[2]))), up0 = cross(n, U), Up: V3 = up0[1] < 0 ? [-up0[0], -up0[1], -up0[2]] : up0, s0 = v.length / 12, R = 9, C = 28;
    for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const q = (i / R) * 1.45, b = (j / C) * 2 * PI, r = sin(q) / sin(1.45), z = (cos(q) - cos(1.45)) * 0.62; const p = add(add(add(c, U, cos(b) * r * eye.r), Up, sin(b) * r * eye.r), n, eye.r * z - 0.0012), k = unit(add(add([n[0] * cos(q), n[1] * cos(q), n[2] * cos(q)], U, sin(q) * 0.62 * cos(b)), Up, sin(q) * 0.62 * sin(b))); put(p, k, eye.t, 0.2, 6, cos(b) * r, sin(b) * r, 0); if (i && j) { const w = s0 + i * (C + 1) + j; ix.push(w, w - 1, w - C - 2, w, w - C - 2, w - C - 1); } }
  }
  /** Vin als waaier van stralen: `pos(u, t)` geeft het punt op straal u, op hoogte t. */
  const fin = (kind: number, rays: number, pos: (u: number, t: number) => V3) => {
    const U = max(24, rays * 3), W = 14, s0 = v.length / 12;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) { const u = i / U, t = j / W, e = 0.012, p = pos(u, t), n = unit(cross(add(pos(min(1, u + e), t), pos(max(0, u - e), t), -1), add(pos(u, min(1, t + e)), pos(u, max(0, t - e)), -1))); put(p, n, t, u, kind, u * rays, rays, 0); if (i && j) { const k = s0 + i * (W + 1) + j; ix.push(k, k - 1, k - W - 2, k, k - W - 2, k - W - 1); } }
  };
  const fold = (u: number, t: number, rays: number, k = 1) => k * (0.0016 * sin(u * rays * PI * 2) * t * (1 - 0.4 * t) + 0.007 * sin(u * 5 + 1) * t * t);
  for (const f of S.fins) { const down = f.kind === 2 ? -1 : 1, edge = down > 0 ? top : bot; fin(f.kind, f.rays, (u, t) => { const b = f.from + (f.to - f.from) * u, L = f.len(u), a = f.tilt[0] + (f.tilt[1] - f.tilt[0]) * u + f.curl * 2.2 * t; return [fold(u, t, f.rays), edge(b) - down * 0.006 + down * (L + 0.006) * t * cos(a), 0.5 - b - (L + 0.004) * t * sin(a)]; }); }
  { const T = S.tail, mid = (top(T.t) + bot(T.t)) / 2; fin(3, T.rays, (u, t) => { const k = 1 - 2 * u, m = abs(k), low = k < 0 ? T.low : 1, a = k * T.spread * (0.55 + 0.45 * m) * (1 - 0.16 * t), L = (T.mid + (T.out - T.mid) * pow(m, 1.35)) * (1 - 0.16 * ss(0.9, 1, m)) * low; return [fold(u, t, T.rays, 0.8), mid + T.h * k * (0.8 + 0.2 * ss(0, 0.25, t)) + sin(a) * L * t, 0.5 - T.t + 0.045 - cos(a) * (L + 0.045) * t]; }); }
  for (const s of [1, -1]) {
    const side = (t: number, y: number): V3 => { let lo = 0, hi = PI; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (raw(t, m)[1] > y) lo = m; else hi = m; } const p = raw(t, lo); return [p[0] * s, p[1], p[2]]; };
    const P = S.pect; fin(4, P.rays, (u, t) => { const b = side(P.t + 0.012 * u, P.y + 0.012 - 0.024 * u), L = P.len * (0.5 + 0.5 * pow(sin(PI * (0.42 + 0.5 * (1 - u))), 0.8)) * (1 - 0.35 * u), a = -0.32 - 0.5 * u - 0.1 * t; return [b[0] * 0.94 + s * (L * t * (0.24 - 0.1 * t) + fold(u, t, P.rays, 0.7)), b[1] + sin(a) * L * t, b[2] - cos(a) * L * t]; });
    const V = S.pelv, vb = bot(V.t); fin(5, V.rays, (u, t) => { const L = V.len * (1 - 0.42 * pow(u, 0.9)) * (0.75 + 0.25 * ss(0, 0.12, u)), a = -0.72 + 0.36 * u - 0.08 * t, b = V.t + 0.03 * u; return [s * (0.017 - 0.008 * u + L * t * (0.2 - 0.05 * t) + fold(u, t, V.rays, 0.7) * s), vb + 0.006 + (bot(b) - vb) + sin(a) * L * t, 0.5 - b - cos(a) * L * t]; });
  }
  // Bekdraden: zachte, taps toelopende draden
  for (const b of S.barbels ?? []) for (const s of [1, -1]) {
    let lo = 0, hi = PI; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (raw(b.t, m)[1] > b.y) lo = m; else hi = m; } const o = raw(b.t, lo), d = unit([b.dir[0], b.dir[1], -b.dir[2]]), n = 22, c = 8, s0 = v.length / 12;
    const path = (t: number): V3 => { const q = b.len * t; return [s * (o[0] * 0.93 + d[0] * q * (1 - 0.35 * t) + 0.03 * b.len * sin(t * 7)), o[1] + d[1] * q - b.droop * b.len * t * t * 0.45 + 0.03 * b.len * sin(t * 6 + 1), o[2] + d[2] * q * (1 + 0.55 * t)]; };
    for (let i = 0; i <= n; i++) { const t = i / n, p = path(t), f = unit(add(path(min(1, t + 0.02)), path(max(0, t - 0.02)), -1)), x = unit(cross(abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], f)), y = cross(f, x), r = b.r * (1 - 0.82 * t); for (let j = 0; j <= c; j++) { const a = (j / c) * 2 * PI, k = unit(add([x[0] * cos(a), x[1] * cos(a), x[2] * cos(a)], y, sin(a))); put(add(p, k, r), k, t, 0.5, 7, t, a, 0); if (i && j) { const w = s0 + i * (c + 1) + j; ix.push(w, w - 1, w - c - 2, w, w - c - 2, w - c - 1); } } }
  }
  return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 3, 3, 3] };
}
