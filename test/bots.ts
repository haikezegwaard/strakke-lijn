import type { Tackle } from '../src/sim/tackle.ts';
import type { Lure } from '../src/sim/lures.ts';
import { LURES } from '../src/sim/lures.ts';
import type { Pond } from '../src/sim/pond.ts';
import { DT, Game, type Input, type Stand } from '../src/sim/game.ts';

import type { Pole } from '../src/sim/pole.ts';
/** Let op de spanning en tilt geen vis van meer dan ruim een kilo op. Vist met de vaste stok tot er een vis geland of verspeeld is; geeft de tijd in seconden. */
export function whip(g: Pole, react = 0.45, careful = true): number {
  let t = 0; while (g.phase !== 'einde' && t < 400) { t += DT; if (g.phase === 'klaar') g.cast(0.7, 0); const up = g.phase === 'aanbeet' ? g.phaseTime > react + (g.species === 'brasem' ? 0.6 : 0) : g.phase === 'dril' ? !careful || (g.tension < g.tackle.breakN * 0.48 && !(g.pos.y < -0.15 && g.fish.mass > 1.2)) : g.phase === 'binnenvissen' && (g.bare || g.drag > 0.9); g.step({ reel: false, rodUp: up, drag: 0 }, DT); } return t;
}
export type Bot = (g: Game) => Input;
/** Werpt voorbij de planten en vist stop-and-go. */
export const lure = (g: Game): Input => ({ reel: g.time % 2.6 < 1.7, rodUp: false, drag: 11 });
/** Houdt druk, geeft lijn bij een sprint, zakt mee bij een sprong. */
export const good: Bot = g => ({ reel: g.slip < 0.05 && g.tension < 15, rodUp: g.move !== 'sprong', drag: 11 });
/** Slip helemaal dicht, hengel laag, altijd draaien. */
export const brute: Bot = () => ({ reel: true, rodUp: false, drag: 55 });
/** Doet na het aanslaan niets meer, met een open slip. */
export const lazy: Bot = () => ({ reel: false, rodUp: false, drag: 1.5 });

export function play(seed: number, bot: Bot, max = 400, power = 0.92, bait = LURES[0]) { return run(new Game(seed, bait), bot, max, power, 0); }
export function playFrom(seed: number, bot: Bot, pond: Pond, stand: Stand, aim: number, power: number, bait: Lure = LURES[0], tackle?: Tackle, flow = 0) { const g = new Game(seed, bait, pond, stand, tackle); g.flow = flow; return run(g, bot, 400, power, aim); }
function run(g: Game, bot: Bot, max: number, power: number, aim: number) {
  g.cast(power, aim);
  while (g.phase !== 'einde' && g.time < max) {
    let i: Input;
    if (g.phase === 'dril') i = bot(g);
    else { i = lure(g); if (g.phase === 'aanbeet' && g.phaseTime > 0.3) i.rodUp = true; }
    g.step(i, DT);
  }
  return g;
}
