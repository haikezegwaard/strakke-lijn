/** Sfeerbeelden: licht, lucht, nevel, wind en regen. Kleuren zijn lineair licht. */
type C = [number, number, number];
export type SceneId = 'goud' | 'mist' | 'zon' | 'wolken' | 'grijs' | 'regen' | 'avond' | 'schemer';
export interface Scene {
  id: SceneId; name: string;
  /** Richting en kleur van zon of maan; `disc` is hoe scherp je hem ziet. */
  sun: C; sunc: C; disc: number; expose: number;
  /** Tint van het licht uit de lucht, en hoe dicht de nevel is (1 = gewoon). */
  sky: C; haze: number; far: C; glow: C; wind: number; rain: number;
  zen: C; mid: C; hor: C; cover: number; seed: number; dark: C; lit: C; cirrus: number; stars: number;
  /** Zon die af en toe achter een wolk schuift. */
  breathe: number;
  /** Wat er daarna kan komen, zoals het weer dat in het echt doet. */
  next: SceneId[];
}
export const SCENES: Scene[] = [
  { id: 'goud', name: 'Gouden ochtend', sun: [-0.36, 0.185, 1], sunc: [1, 0.66, 0.36], disc: 1, expose: 1, sky: [1, 1, 1], haze: 1, far: [0.6, 0.6, 0.58], glow: [1.12, 0.76, 0.46], wind: 1, rain: 0, zen: [0.17, 0.28, 0.44], mid: [0.4, 0.5, 0.6], hor: [0.6, 0.62, 0.62], cover: 0.54, seed: 0, dark: [0.27, 0.28, 0.35], lit: [1.35, 0.9, 0.62], cirrus: 0.35, stars: 0, breathe: 0, next: ['zon', 'wolken'] },
  { id: 'mist', name: 'Ochtendmist', sun: [-0.22, 0.13, 1], sunc: [0.62, 0.47, 0.33], disc: 0.3, expose: 1.02, sky: [1, 1.0, 1.04], haze: 3.6, far: [0.68, 0.7, 0.72], glow: [1.12, 0.95, 0.76], wind: 0.28, rain: 0, zen: [0.4, 0.48, 0.58], mid: [0.62, 0.67, 0.72], hor: [0.8, 0.8, 0.79], cover: 0.3, seed: 2.7, dark: [0.55, 0.57, 0.62], lit: [1.05, 0.93, 0.82], cirrus: 0.2, stars: 0, breathe: 0, next: ['goud', 'zon', 'grijs'] },
  { id: 'zon', name: 'Zonnig', sun: [0.55, 0.7, 0.8], sunc: [1.22, 1.1, 0.9], disc: 1, expose: 0.92, sky: [0.82, 0.98, 1.22], haze: 0.45, far: [0.6, 0.71, 0.83], glow: [0.92, 0.9, 0.86], wind: 0.85, rain: 0, zen: [0.07, 0.2, 0.52], mid: [0.2, 0.42, 0.78], hor: [0.55, 0.71, 0.88], cover: 0.36, seed: 4.1, dark: [0.52, 0.57, 0.66], lit: [1.5, 1.45, 1.38], cirrus: 0.3, stars: 0, breathe: 0, next: ['wolken', 'avond'] },
  { id: 'wolken', name: 'Wolkenvelden', sun: [-0.75, 0.55, 0.6], sunc: [1.12, 1.0, 0.8], disc: 0.8, expose: 0.95, sky: [0.92, 0.99, 1.1], haze: 0.7, far: [0.6, 0.66, 0.73], glow: [0.95, 0.88, 0.78], wind: 1.25, rain: 0, zen: [0.13, 0.25, 0.47], mid: [0.33, 0.46, 0.63], hor: [0.64, 0.7, 0.76], cover: 0.56, seed: 5.9, dark: [0.25, 0.28, 0.36], lit: [1.34, 1.26, 1.16], cirrus: 0.15, stars: 0, breathe: 1, next: ['grijs', 'zon', 'avond', 'regen'] },
  { id: 'grijs', name: 'Bewolkt', sun: [-0.3, 0.7, 0.7], sunc: [0.17, 0.17, 0.17], disc: 0, expose: 1, sky: [1.08, 1.1, 1.13], haze: 1.3, far: [0.62, 0.645, 0.67], glow: [0.68, 0.69, 0.7], wind: 0.75, rain: 0, zen: [0.38, 0.41, 0.46], mid: [0.5, 0.53, 0.57], hor: [0.66, 0.68, 0.7], cover: 0.93, seed: 7.7, dark: [0.36, 0.385, 0.425], lit: [0.78, 0.8, 0.83], cirrus: 0, stars: 0, breathe: 0, next: ['regen', 'wolken'] },
  { id: 'regen', name: 'Regen', sun: [-0.3, 0.7, 0.7], sunc: [0.1, 0.105, 0.11], disc: 0, expose: 1.08, sky: [0.8, 0.86, 0.92], haze: 2.3, far: [0.46, 0.49, 0.52], glow: [0.5, 0.525, 0.55], wind: 0.7, rain: 1, zen: [0.26, 0.29, 0.33], mid: [0.36, 0.39, 0.43], hor: [0.48, 0.51, 0.54], cover: 0.98, seed: 11.3, dark: [0.24, 0.265, 0.3], lit: [0.52, 0.55, 0.59], cirrus: 0, stars: 0, breathe: 0, next: ['wolken', 'grijs', 'avond'] },
  { id: 'avond', name: 'Avondrood', sun: [0.4, 0.085, 1], sunc: [1.12, 0.43, 0.17], disc: 1, expose: 1.04, sky: [0.8, 0.74, 0.9], haze: 1, far: [0.5, 0.41, 0.44], glow: [1.42, 0.64, 0.29], wind: 0.45, rain: 0, zen: [0.11, 0.14, 0.31], mid: [0.4, 0.31, 0.42], hor: [0.78, 0.5, 0.4], cover: 0.52, seed: 14.2, dark: [0.22, 0.175, 0.26], lit: [1.45, 0.64, 0.4], cirrus: 0.5, stars: 0.1, breathe: 0, next: ['schemer'] },
  { id: 'schemer', name: 'Schemer', sun: [-0.34, 0.36, 0.9], sunc: [0.13, 0.155, 0.21], disc: 1, expose: 1.45, sky: [0.25, 0.32, 0.48], haze: 1.5, far: [0.14, 0.175, 0.255], glow: [0.2, 0.225, 0.3], wind: 0.3, rain: 0, zen: [0.02, 0.036, 0.095], mid: [0.055, 0.095, 0.2], hor: [0.2, 0.22, 0.31], cover: 0.38, seed: 17.5, dark: [0.045, 0.058, 0.1], lit: [0.14, 0.165, 0.23], cirrus: 0.1, stars: 1, breathe: 0, next: ['mist', 'goud'] },
];
export const sceneOf = (id: SceneId) => SCENES.find(s => s.id === id) ?? SCENES[0];
/** Volgend weer: loopt natuurlijk door, met een beetje toeval. */
export const after = (id: SceneId, r: number): SceneId => { const n = sceneOf(id).next; return n[Math.min(n.length - 1, Math.floor(r * n.length))]; };

/** Tien vec4's, in dezelfde volgorde als het blok `Light` in de shaders. `dim` is hoeveel zon er nu doorkomt. */
export function pack(s: Scene, dim = 1, rain = s.rain): Float32Array {
  const l = Math.hypot(...s.sun), k = dim;
  return new Float32Array([s.sun[0] / l, s.sun[1] / l, s.sun[2] / l, s.disc * k, s.sunc[0] * k, s.sunc[1] * k, s.sunc[2] * k, s.expose, ...s.sky, s.haze, ...s.far, s.wind, ...s.glow, rain, ...s.zen, s.cover, ...s.mid, s.seed, ...s.hor, s.cirrus, ...s.dark, s.stars, ...s.lit, 0]);
}
