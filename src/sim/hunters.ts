/** Roofvis naast de snoek die ook kunstaas pakt: baars, snoekbaars en roofblei. Elk wil iets anders zien. Startwaarden. */
import { clamp, type Rng } from './rng.ts';
import type { Pike } from './pike.ts';
import type { Lure } from './lures.ts';
import type { SpeciesId } from './white.ts';
export type HunterId = 'baars' | 'snoekbaars' | 'roofblei';
export interface Hunter {
  id: HunterId; min: number; max: number; a: number; b: number; skew: number;
  /** Beste en grootste prooi, als deel van zijn eigen lengte. */ prey: number; limit: number;
  /** Hoe graag hij dit aas pakt; wat er niet staat pakt hij nooit. */ taste: Partial<Record<Lure['id'], number>>;
  /** Hoeveel er samen zwemmen, en hoe happig ze zijn. */ pod: number; keen: number;
  /** Kracht en hoe snel hij moe wordt, ten opzichte van een even zware snoek. */ power: number; tire: number;
  /** Springlust, en hoe graag hij de planten in gaat. */ jumper: number; weeds: number;
}
export const HUNTERS: Record<HunterId, Hunter> = {
  baars: { id: 'baars', min: 14, max: 44, a: 0.0105, b: 3.08, skew: 2.5, prey: 0.25, limit: 0.36, taste: { spinner: 1, baarsshad: 1, lepel: 1, plug: 1, shad: 1, swimbait: 1 }, pod: 3, keen: 1.5, power: 1, tire: 2.4, jumper: 0.15, weeds: 0.1 },
  snoekbaars: { id: 'snoekbaars', min: 34, max: 94, a: 0.0072, b: 3.07, skew: 1.9, prey: 0.17, limit: 0.25, taste: { shad: 1.25, baarsshad: 1.15, swimbait: 0.8, plug: 0.3, lepel: 0.22, spinner: 0.18 }, pod: 2, keen: 1.6, power: 0.85, tire: 1.8, jumper: 0, weeds: 0.05 },
  roofblei: { id: 'roofblei', min: 34, max: 80, a: 0.0078, b: 3.05, skew: 1.7, prey: 0.14, limit: 0.19, taste: { lepel: 1.25, spinner: 1.1, plug: 0.9, baarsshad: 0.6, shad: 0.5 }, pod: 2, keen: 2.3, power: 1.3, tire: 2.1, jumper: 0.35, weeds: 0 },
};
export const isHunter = (s: SpeciesId): s is HunterId => s in HUNTERS;
export const hunterMass = (id: HunterId, cm: number) => (HUNTERS[id].a * Math.pow(cm, HUNTERS[id].b)) / 1000;
export function spawnHunter(r: Rng, id: HunterId, big: number, boost: number): Pike {
  const h = HUNTERS[id], length = h.min + (h.max - h.min) * Math.pow(clamp(big + r.range(-0.12, 0.12), 0, 1), Math.max(1, h.skew - 0.5 * boost));
  return { length, mass: hunterMass(id, length), aggression: r.next(), jumper: h.jumper, weedLover: h.weeds, hunger: r.range(0.7, 1.1), wariness: r.range(0.05, 0.4) };
}
export const takes = (id: HunterId, fishCm: number, lure: Lure) => !!HUNTERS[id].taste[lure.id] && lure.cm < fishCm * HUNTERS[id].limit;
export const preyFit = (id: HunterId, lureCm: number, fishCm: number) => Math.max(0.04, 1 - (id === 'baars' ? 0.85 : 0.6) * Math.abs(lureCm / (fishCm * HUNTERS[id].prey) - 1));
/** Diepte waarop hij ligt (m onder water), bij deze waterdiepte. */
export const lies = (s: SpeciesId, deep: number) => Math.max(s === 'snoekbaars' ? deep - 0.25 : s === 'roofblei' ? Math.min(0.6, deep - 0.3) : deep - 0.7, 0.2);
/** Snoekbaars wil aas dat over de bodem huppelt, roofblei iets dat hoog en vlot wegvlucht (0..1). Baars volgt het tempo van de dag. */
export function lured(id: HunterId, l: { y: number; deep: number; pace: number; jerky: number }): number | null {
  if (id === 'snoekbaars') return clamp((l.y / Math.max(l.deep, 0.3) - 0.5) / 0.28, 0, 1) * clamp(l.jerky * 2.4, 0.1, 1) * clamp((0.95 - l.pace) / 0.2, 0.15, 1);
  if (id === 'roofblei') return clamp((l.pace - 0.5) / 0.3, 0, 1) * clamp((1.9 - l.y) / 0.7, 0.1, 1);
  return null;
}
