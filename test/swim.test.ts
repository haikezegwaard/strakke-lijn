import test from 'node:test'; import assert from 'node:assert/strict';
import { BANK, Pond, depth, setPlace, shore } from '../src/sim/pond.ts'; import { PLACES } from '../src/sim/places.ts'; import { DT, Game } from '../src/sim/game.ts'; import { Pole } from '../src/sim/pole.ts';
import { BAITS, LURES } from '../src/sim/lures.ts'; import { whiteOf } from '../src/sim/white.ts'; import { whip } from './bots.ts';
const stand = { ...BANK, boat: false };

test('elke stek heeft scholen binnen bereik van de vaste stok', () => {
  for (const p of PLACES) { setPlace(p.id); for (let i = 1; i <= 20; i++) { const s = new Pond(i).live().swim!; for (const q of s.schools) assert.ok(shore(q.x, q.z) > 0.5, `${p.name} op de kant`); assert.ok(s.schools.filter(q => q.bank && Math.hypot(q.x - BANK.x, q.z - BANK.z) < 8.6).length >= 1, p.name); } } setPlace('plas');
});
test('na een paar vissen kent de school je aas en trekt hij weg', () => {
  const sw = new Pond(3).live().swim!, s = sw.schools[0], x = s.x, z = s.z; for (let i = 0; i < 2; i++) sw.took(s.kind, 'maden', true, s); assert.ok(sw.wise(s.kind, 'maden') > 0.5); assert.equal(sw.wise(s.kind, 'worm'), 0);
  for (let i = 0; i < 2; i++) sw.took(s.kind, 'maden', true, s); for (let i = 0; i < 40; i++) sw.step(1); assert.ok(Math.hypot(s.x - x, s.z - z) > 2.5);
});
test('goed kijken loont: op de school met passend aas vang je veel sneller dan ernaast', () => {
  const run = (on: boolean) => { let t = 0; for (let i = 1; i <= 30; i++) { const pond = new Pond(i).live(), s = pond.swim!.schools[0], x = s.x + (on ? 0 : 3.4), d = Math.hypot(x - BANK.x, s.z - BANK.z), g = new Pole(i, BAITS.reduce((a, b) => (whiteOf(s.kind)!.taste[b.id as 'maden'] > whiteOf(s.kind)!.taste[a.id as 'maden'] ? b : a)), pond, stand); pond.swim!.schools.length = 1; g.deep = Math.min(2, s.level * depth(x, s.z)); g.cast((d - 4.3) / (g.far - 4.3), Math.atan2(x - BANK.x, s.z - BANK.z)); while (g.phase !== 'aanbeet' && g.time < 200) g.step({ reel: false, rodUp: false, drag: 0 }); t += g.time; } return t / 30; };
  const [on, off] = [run(true), run(false)]; console.log(`# beet na ${on.toFixed(0)} s, ernaast na ${off.toFixed(0)} s`); assert.ok(off > 2.5 * on);
});
test('snoek wil telkens een ander tempo', () => {
  const pull = { traag: (g: Game) => g.time % 1.7 < 0.75, stop: (g: Game) => g.time % 2.6 < 1.7, snel: () => true }, bites = (want: 'traag' | 'stop' | 'snel', how: 'traag' | 'stop' | 'snel') => { let n = 0; for (let s = 1; s <= 100; s++) { const pond = new Pond(s).live(); pond.swim!.style = want; pond.mix(); pond.hunters.length = 0; /* alleen snoek */ const g = new Game(s, LURES[1], pond, stand); g.cast(0.85, (s % 7 - 3) * 0.13); while (g.phase !== 'einde' && g.phase !== 'aanbeet' && g.time < 200) g.step({ reel: pull[how](g), rodUp: false, drag: 11 }, DT); if (g.phase === 'aanbeet' && g.species === 'snoek') n++; } return n; };
  for (const w of ['traag', 'stop', 'snel'] as const) assert.ok(bites(w, w) >= 35, w); assert.ok(bites('snel', 'snel') > 3 * bites('snel', 'stop')); assert.ok(bites('traag', 'traag') > 2 * bites('traag', 'stop'));
});
