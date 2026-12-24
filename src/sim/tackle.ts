/**
 * Hengel, lijn en slip als veren in serie. Eenheden: meter, seconde, newton.
 * De materiaalwaarden zijn startwaarden en nog niet geijkt aan echt materiaal.
 */
import { clamp } from './rng.ts';

export interface Tackle {
  /** Breeksterkte van de zwakste schakel, de knoop. */
  breakN: number;
  /** Rek bij breken als deel van de lengte: gevlochten ~0,03, nylon ~0,25. */
  stretch: number;
  /** Veerconstante hengeltop, rechtop (buigt mee) en naar de vis wijzend (stijf). */
  rodSoft: number;
  rodStiff: number;
  rodLength: number;
  /** Inhaalsnelheid tijdens het vissen en, onbelast, tijdens de dril (m/s). */
  lureSpeed: number;
  reelSpeed: number;
  /** Spanning waarbij de molen stilvalt. */
  reelStallN: number;
  /** Losbreekweerstand van de slip: 1 = volkomen soepel. */
  stick: number;
  /** Stalen onderlijn: een snoek bijt er niet doorheen. */
  steel: boolean;
  /** Baitcaster: de spoel draait mee tijdens de worp en moet je met je duim remmen. */
  thumb?: boolean;
  /** Schepnet: een vis hoeft minder uitgeput te zijn om hem te landen. */
  net?: boolean;
}
/** Van eerste hengel tot topstuk. */
export type RodId = 'bamboe' | 'carbon' | 'werphengel' | 'baitcaster' | 'karperhengel' | 'meervalhengel';
export const RODS: RodId[] = ['bamboe', 'carbon', 'werphengel', 'baitcaster', 'karperhengel', 'meervalhengel'];
export const isPole = (r: RodId) => r === 'bamboe' || r === 'carbon';

export const SPINNING: Tackle = {
  breakN: 60, stretch: 0.03, rodSoft: 26, rodStiff: 420, rodLength: 2.4,
  lureSpeed: 0.95, reelSpeed: 1.9, reelStallN: 34, stick: 1.15, steel: true,
};

/** Baitcaster op een korte, stevige hengel met zware lijn. */
export const BAITCASTER: Tackle = { breakN: 105, stretch: 0.03, rodSoft: 36, rodStiff: 560, rodLength: 2.2, lureSpeed: 1.1, reelSpeed: 2.5, reelStallN: 60, stick: 1.04, steel: true, thumb: true };

/** Lange, zachte karperhengel met nylon: vangt klappen op. */
export const CARP: Tackle = { breakN: 88, stretch: 0.1, rodSoft: 24, rodStiff: 330, rodLength: 3.6, lureSpeed: 1.5, reelSpeed: 1.9, reelStallN: 44, stick: 1.05, steel: true };
/** Korte, loeisterke meervalhengel met dikke gevlochten lijn. */
export const CATFISH: Tackle = { breakN: 225, stretch: 0.04, rodSoft: 62, rodStiff: 820, rodLength: 2.7, lureSpeed: 1.4, reelSpeed: 1.6, reelStallN: 120, stick: 1.04, steel: true };
export const isGroundRod = (r: RodId) => r === 'karperhengel' || r === 'meervalhengel';

/** Hengelstand 0 = wijst naar de vis, 1 = rechtop. */
export function rodStiffness(t: Tackle, rod: number): number {
  return t.rodSoft * Math.pow(t.rodStiff / t.rodSoft, Math.pow(1 - rod, 2));
}

/** Buiging van de top bij een trekkracht: wordt stijver naarmate hij verder buigt. */
export function rodBend(t: Tackle, rod: number, f: number): number {
  const k = rodStiffness(t, rod);
  const max = t.rodLength * 0.55;
  return (max * (f / k)) / (max + f / k);
}

/** Kracht waarbij hengel en lijn samen precies `ext` meter toegeven. */
export function tensionFor(t: Tackle, rod: number, ext: number, lineOut: number): number {
  if (ext <= 0) return 0;
  const lineK = t.breakN / (t.stretch * Math.max(lineOut, 1));
  let lo = 0, hi = t.breakN * 4;
  for (let i = 0; i < 26; i++) {
    const f = (lo + hi) / 2;
    if (rodBend(t, rod, f) + f / lineK > ext) hi = f; else lo = f;
  }
  return (lo + hi) / 2;
}

/** Een legere spoel heeft een kleinere straal, dus dezelfde slip remt harder. */
export function dragForce(setting: number, lineOut: number): number {
  return setting * (1 + clamp(lineOut / 150, 0, 0.6));
}
