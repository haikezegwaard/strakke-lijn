import { LURES } from '../src/sim/lures.ts';
import { DT, Game, type Input } from '../src/sim/game.ts';

export type Bot = (g: Game) => Input;
/** Werpt voorbij de planten en vist stop-and-go. */
export const lure = (g: Game): Input => ({ reel: g.time % 2.6 < 1.7, rodUp: false, drag: 11 });
/** Houdt druk, geeft lijn bij een sprint, zakt mee bij een sprong. */
export const good: Bot = g => ({ reel: g.slip < 0.05 && g.tension < 15, rodUp: g.move !== 'sprong', drag: 11 });
/** Slip helemaal dicht, hengel laag, altijd draaien. */
export const brute: Bot = () => ({ reel: true, rodUp: false, drag: 55 });
/** Doet na het aanslaan niets meer, met een open slip. */
export const lazy: Bot = () => ({ reel: false, rodUp: false, drag: 1.5 });

export function play(seed: number, bot: Bot, max = 400, power = 0.92, bait = LURES[0]) {
  const g = new Game(seed, bait);
  g.cast(power);
  while (g.phase !== 'einde' && g.time < max) {
    let i: Input;
    if (g.phase === 'dril') i = bot(g);
    else { i = lure(g); if (g.phase === 'aanbeet' && g.phaseTime > 0.3) i.rodUp = true; }
    g.step(i, DT);
  }
  return g;
}
