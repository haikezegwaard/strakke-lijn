/** Witvis en baars voor de vaste stok. Maten en gewichten bij benadering; startwaarden, nog niet geijkt. */
import { Rng, clamp } from './rng.ts';
import type { Pike } from './pike.ts';
import { place } from './pond.ts';
import { FEED, type SkyId } from './sky.ts';

export type WhiteId = 'blankvoorn' | 'rietvoorn' | 'baars' | 'brasem';
export type SpeciesId = 'snoek' | WhiteId | 'karper' | 'meerval' | 'snoekbaars' | 'roofblei';
export type BaitId = 'maden' | 'mais' | 'worm' | 'brood';
export interface White {
  id: WhiteId; name: string;
  /** Waar hij aast: 0 = aan de oppervlakte, 1 = op de bodem. */
  level: number;
  min: number; max: number; a: number; b: number;
  common: number; taste: Record<BaitId, number>;
  /** Kracht ten opzichte van een snoek van hetzelfde gewicht. */
  power: number;
  /** Hoe lang hij het aas vasthoudt voor hij het uitspuugt (s). */
  holds: number;
  /** Wat de dobber doet: recht onder, zijwaarts weg, of omhoog en plat. */
  take: 'onder' | 'opzij' | 'plat';
}
export const WHITES: White[] = [
  { id: 'blankvoorn', name: 'Blankvoorn', level: 0.75, min: 9, max: 33, a: 0.0095, b: 3.1, common: 1, taste: { maden: 1, mais: 0.55, worm: 0.25, brood: 0.8 }, power: 1, holds: 1.3, take: 'onder' },
  { id: 'rietvoorn', name: 'Rietvoorn', level: 0.3, min: 9, max: 30, a: 0.01, b: 3.1, common: 0.85, taste: { maden: 1, mais: 0.45, worm: 0.2, brood: 1.6 }, power: 1.1, holds: 1.3, take: 'opzij' },
  { id: 'baars', name: 'Baars', level: 0.8, min: 9, max: 36, a: 0.0105, b: 3.08, common: 0.5, taste: { maden: 0.5, mais: 0, worm: 1.7, brood: 0 }, power: 1.15, holds: 1.9, take: 'onder' },
  { id: 'brasem', name: 'Brasem', level: 1, min: 20, max: 54, a: 0.0085, b: 3.12, common: 0.4, taste: { maden: 0.35, mais: 1.4, worm: 0.9, brood: 0.45 }, power: 0.72, holds: 2.6, take: 'plat' },
];
export const NAMES: Record<SpeciesId, string> = { snoek: 'Snoek', blankvoorn: 'Blankvoorn', rietvoorn: 'Rietvoorn', baars: 'Baars', brasem: 'Brasem', karper: 'Karper', meerval: 'Meerval', snoekbaars: 'Snoekbaars', roofblei: 'Roofblei' };
export const whiteOf = (id: SpeciesId) => WHITES.find(w => w.id === id);
export const whiteMass = (w: White, cm: number) => (w.a * Math.pow(cm, w.b)) / 1000;

/** Hoeveel zin elke soort heeft: `at` is de aasdiepte als deel van de waterdiepte, `reed` hoe dicht bij de rietkant (0..1). */
export const appetite = (w: White, bait: BaitId, at: number, reed: number, sky: SkyId = 'goud') =>
  FEED[sky].bite[w.id] * place.fish[w.id] * w.common * w.taste[bait] * Math.exp(-Math.pow((at - w.level) / 0.24, 2)) * (w.id === 'rietvoorn' ? 0.7 + 1.3 * reed : w.id === 'brasem' ? 1.1 - 0.9 * reed * (1 - FEED[sky].bold) : 1);

/** Grovere vis staat dieper en neemt liever groot aas. */
export function spawnWhite(rng: Rng, w: White, bait: BaitId, deep: number, sky: SkyId = 'goud'): Pike {
  const skew = clamp(2.7 - 0.55 * (deep + 1.1 * FEED[sky].bold) - (bait === 'maden' ? 0 : 0.5) - 0.9 * place.boost, 1.1, 3), length = w.min + (w.max - w.min) * Math.pow(rng.next(), skew);
  return { length, mass: whiteMass(w, length), aggression: rng.next(), jumper: 0, weedLover: 0, hunger: 1, wariness: rng.range(0, 1) };
}
