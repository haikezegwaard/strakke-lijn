import test from 'node:test'; import assert from 'node:assert/strict';
import { BANK, Pond, setPlace } from '../src/sim/pond.ts'; import { PLACES } from '../src/sim/places.ts'; import { DT, Game } from '../src/sim/game.ts'; import { Pole } from '../src/sim/pole.ts';
import { BAITS, LURES } from '../src/sim/lures.ts'; import { BAITCASTER, SPINNING } from '../src/sim/tackle.ts'; import type { Input } from '../src/sim/game.ts';
const stand = { ...BANK, boat: false };
/** Een kind van zeven: drukt wild, houdt vast, of doet even niets; let niet op diepte, spanning of plek. */
const KIDS: Record<string, (t: number) => boolean> = { 'houdt altijd vast': () => true, 'tikt wild': t => t % 0.7 < 0.35, 'is traag': t => t % 6 > 2.5 };

test('makkelijke stand met de stok: elk kind vangt vis, op elke stek', () => {
  for (const [name, down] of Object.entries(KIDS)) { let won = 0, time = 0, n = 0, worst = 0;
    for (const p of PLACES) { setPlace(p.id); for (let s = 1; s <= 12; s++) { const pond = new Pond(s).live(); let t = 0, g = new Pole(s, BAITS[s % BAITS.length], pond, stand, s % 2 ? 'bamboe' : 'carbon'); g.easy = true; g.deep = 0.4 + (s % 5) * 0.4; g.cast((s % 10) / 10, (s % 7 - 3) * 0.2);
      while (g.phase !== 'einde' && t < 240) { if (g.phase === 'klaar') g.cast(0.5, 0); const i: Input = { reel: false, rodUp: down(t), drag: 0 }; g.step(i, DT); t += DT; }
      n++; time += t; worst = Math.max(worst, t); if (g.result?.cause === 'geland') won++; } }
    console.log(`# stok, ${name}: ${won} van ${n}, gemiddeld ${(time / n).toFixed(0)} s, langste ${worst.toFixed(0)} s`); assert.ok(won / n > 0.97, `${name} ${won}/${n}`); assert.ok(time / n < 45); }
  setPlace('plas');
});
test('makkelijke stand op snoek: alleen de draaiknop is genoeg', () => {
  for (const [name, down] of Object.entries(KIDS)) for (const tackle of [SPINNING, BAITCASTER]) { let won = 0, lost = 0, time = 0; const N = 40;
    for (let s = 1; s <= N; s++) { const g = new Game(s, LURES[s % 5], new Pond(s).live(), stand, tackle); g.easy = true; g.cast(0.2 + 0.08 * (s % 10), (s % 7 - 3) * 0.12); while (g.phase !== 'einde' && g.time < 400) g.step({ reel: down(g.time), rodUp: false, drag: 11 }, DT); time += g.time; if (g.result?.cause === 'geland') won++; else if (g.result?.time) lost++; }
    console.log(`# snoek, ${name}: ${won} van ${N} worpen, verspeeld ${lost}, gemiddeld ${(time / N).toFixed(0)} s`); assert.ok(won / N > 0.55, `${name} ${won}`); assert.ok(lost <= 1); }
});
