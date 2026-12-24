/** Karper en meerval: zware vis van de bodem. Maten en gewichten bij benadering, startwaarden. */
import type { Rng } from './rng.ts';
import type { Pike } from './pike.ts';
import type { SpeciesId } from './white.ts';
export type BigId = 'karper' | 'meerval';
export interface Big {
  id: BigId; min: number; max: number; a: number; b: number;
  /** Hoeveel kleine tegenover grote vissen: hoger is schaarser. */ skew: number;
  /** Kracht ten opzichte van een snoek van hetzelfde gewicht, en hoe snel hij moe wordt. */ power: number; tire: number;
  /** Trekt graag de planten in, of juist naar de bodem. */ weeds: number;
  /** Seconden dat hij met het aas wegzwemt voor hij het loslaat, en hoelang je hem minstens moet laten lopen. */ run: number; wait: number;
}
export const BIGS: Record<BigId, Big> = {
  karper: { id: 'karper', min: 42, max: 96, a: 0.0172, b: 3.0, skew: 1.7, power: 0.95, tire: 0.68, weeds: 0.85, run: 7, wait: 0.25 },
  meerval: { id: 'meerval', min: 72, max: 218, a: 0.0062, b: 3.0, skew: 1.9, power: 0.85, tire: 0.48, weeds: 0.15, run: 6, wait: 1.1 },
};
export const isBig = (s: SpeciesId): s is BigId => s === 'karper' || s === 'meerval';
export const bigMass = (id: BigId, cm: number) => (BIGS[id].a * Math.pow(cm, BIGS[id].b)) / 1000;
export function spawnBig(rng: Rng, id: BigId, extra = 0): Pike {
  const s = BIGS[id], length = s.min + (s.max - s.min) * Math.pow(rng.next(), Math.max(1, s.skew - 0.5 * extra));
  return { length, mass: bigMass(id, length), aggression: rng.next(), jumper: 0, weedLover: s.weeds * rng.range(0.6, 1.2), hunger: 1, wariness: rng.range(0, 0.6) };
}
