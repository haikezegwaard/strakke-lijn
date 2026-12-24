import { Ground } from '../src/sim/ground.ts'; import { DT, type Game } from '../src/sim/game.ts'; import { GROUND } from '../src/sim/lures.ts'; import { CARP, CATFISH } from '../src/sim/tackle.ts'; import { BANK, Pond, shore } from '../src/sim/pond.ts'; import type { SkyId } from '../src/sim/sky.ts';
export interface Sit { legend?: NonNullable<Game['legend']>; sky?: SkyId; mode?: 'easy' | 'mid'; /** Draait door terwijl hij lijn neemt. */ stubborn?: boolean; bank?: boolean; /** Seconden traagheid van de visser. */ lag?: number }
/** Legt zwaar aas op een goede stek en drilt met menselijke traagheid. */
export function sit(seed: number, fish: 'karper' | 'meerval', o: Sit = {}): Ground {
  const T = fish === 'karper' ? CARP : CATFISH, pond = new Pond(seed).live(o.sky), h = pond.swim!.haunts.find(h => h.fish === fish)!; let st = { ...BANK, boat: false };
  if (fish === 'meerval' && !o.bank) for (let k = 0; k < 40; k++) { const x = h.x + 12 * Math.sin(k * 0.4), z = h.z + 12 * Math.cos(k * 0.4); if (shore(x, z) > 2) { st = { x, z, boat: true }; break; } }
  const g = new Ground(seed, GROUND.find(b => b.id === (fish === 'karper' ? 'boilie' : 'tros'))!, pond, st, T); if (o.mode) g[o.mode] = true; g.sky = o.sky ?? 'avond'; g.legend = o.legend ?? null; g.cast(0.5, 0); Object.assign(g.lure, { x: h.x, z: h.z, vx: 0, vz: 0 });
  const slips: number[] = []; let t = 0; while (g.phase !== 'einde' && (t += DT) < 420) { slips.push(g.slip); if (slips.length > (o.lag ?? 0.5) * 240) slips.shift(); const d = g.phase === 'dril'; g.step({ reel: d && (!!o.stubborn || o.mode === 'easy' || (slips[0] < 0.05 && g.tension < T.breakN * 0.34)), rodUp: d || (g.phase === 'aanbeet' && g.phaseTime > 1.4), drag: T.breakN * 0.28 }); }
  return g;
}
