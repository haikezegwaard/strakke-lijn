import { Rng, clamp } from './rng.ts';

export interface Pike {
  length: number; mass: number;
  aggression: number; jumper: number; weedLover: number;
  hunger: number; wariness: number;
}

/** Gewicht bij benadering (W = a·L^b); a en b zijn startwaarden voor een normale snoek. */
export const pikeMass = (cm: number) => (0.0045 * Math.pow(cm, 3.08)) / 1000;

export function spawnPike(rng: Rng, boost = 0): Pike {
  const length = 48 + 62 * Math.pow(rng.next(), 1.7 - 0.75 * boost);
  return {
    length, mass: pikeMass(length),
    aggression: rng.next(), jumper: rng.next(), weedLover: rng.next(),
    hunger: rng.range(0.45, 1), wariness: rng.range(0.05, 0.5) + (length - 48) / 250,
  };
}

/** Sprintkracht: een kleine vis is relatief sterker dan een grote. */
export const burstForce = (p: Pike) => 13.5 * Math.pow(p.mass, 0.78) * (0.85 + 0.3 * p.aggression);

/** Waterweerstand bij snelheid v: ~0,5·rho·Cd·S·v². */
export function waterDrag(p: Pike, v: number, sideways: boolean): number {
  const L = p.length / 100;
  const s = 0.4 * L * L * (sideways ? 0.12 : 0.018);
  return 500 * s * v * Math.abs(v);
}

export type Move = 'vlucht' | 'plant' | 'duik' | 'kopschudden' | 'sprong' | 'rust';

export function chooseMove(rng: Rng, p: Pike, energy: number, x: number, depthFrac: number): { move: Move; time: number } {
  const near = clamp((7 - x) / 5, 0, 1);
  const w: [Move, number, number, number][] = [
    ['vlucht', (0.7 + p.aggression + 1.2 * near) * energy, 1.2, 3.4],
    ['plant', 1.5 * p.weedLover * energy, 1.5, 3.5],
    ['duik', 0.6 * energy, 0.8, 1.8],
    ['kopschudden', 0.5 + 0.6 * p.aggression, 0.7, 1.7],
    ['sprong', depthFrac < 0.55 ? 1.3 * p.jumper * energy : 0, 0.9, 1.2],
    ['rust', 0.35 + 2.2 * (1 - energy), 1.2, 3.2],
  ];
  let r = rng.next() * w.reduce((s, m) => s + m[1], 0);
  for (const [move, weight, a, b] of w) if ((r -= weight) <= 0) return { move, time: rng.range(a, b) };
  return { move: 'rust', time: 1.5 };
}
