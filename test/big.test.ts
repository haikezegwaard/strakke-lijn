import test from 'node:test'; import assert from 'node:assert/strict';
import { sit, type Sit } from './bottom.ts'; import { DT, Game } from '../src/sim/game.ts'; import { LURES } from '../src/sim/lures.ts'; import { BANK, Pond, depth, setPlace, shore } from '../src/sim/pond.ts'; import { PLACES } from '../src/sim/places.ts';
import { buy, settle, start, stockOf, type Career } from '../src/sim/career.ts'; import type { Result } from '../src/sim/game.ts';
const N = 14, run = (f: 'karper' | 'meerval', o: Sit = {}) => { const g = Array.from({ length: N }, (_, i) => sit(i + 1, f, o)), won = g.filter(x => x.result?.cause === 'geland'); return { won: won.length, bit: g.filter(x => x.result?.time).length, time: won.map(x => x.result!.time).sort((a, b) => a - b)[won.length >> 1] ?? 0 }; };
for (const f of ['karper', 'meerval'] as const) test(`${f}: te landen als je oplet, niet als je doordraait`, () => {
  setPlace('plas'); const good = run(f), bad = run(f, { stubborn: true }), easy = run(f, { mode: 'easy' }), mid = run(f, { mode: 'mid' }); console.log(`# ${f} goed ${good.won}/${N} (${good.time.toFixed(0)} s), doordraaien ${bad.won}, makkelijk ${easy.won}, middel ${mid.won}`);
  assert.ok(good.won >= N * 0.7 && good.time > 18 && good.time < 90); assert.ok(bad.won < good.won * 0.7); assert.equal(easy.won, N); assert.ok(mid.won >= N * 0.7);
});
test('meerval bijt vanaf de kant vrijwel niet', () => { setPlace('plas'); assert.ok(run('meerval', { bank: true }).bit <= N * 0.35); });
test('op elke stek liggen de karperplekken binnen bereik en de kuilen in het water', () => { for (const p of PLACES) { setPlace(p.id); const h = new Pond(3).live().swim!.haunts; assert.ok(h.filter(x => x.fish === 'karper').every(x => shore(x.x, x.z) > 1 && Math.hypot(x.x - BANK.x, x.z - BANK.z) < 30), p.id); assert.ok(h.some(x => x.fish === 'meerval' && depth(x.x, x.z) > 1), p.id); } setPlace('plas'); });
test('baars pakt spinner en shad, maar geen jerkbait', () => {
  setPlace('plas'); for (const [id, ok] of [['spinner', true], ['baarsshad', true], ['shad', true], ['jerk', false], ['kikker', false]] as const) {
    let perch = 0, pike = 0; for (let s = 1; s <= 40; s++) { const pond = new Pond(s).live('wolken'), g = new Game(s, LURES.find(l => l.id === id)!, pond, { ...BANK, boat: false }); g.sky = 'wolken'; g.cast(0.6 + 0.1 * (s % 4), ((s % 7) - 3) * 0.22); while (g.phase !== 'einde' && g.time < 200) g.step({ reel: g.phase === 'dril' ? g.slip < 0.05 && g.tension < 15 : g.time % 2.2 < 1.3, rodUp: g.phase === 'dril' ? g.move !== 'sprong' : g.phase === 'aanbeet' && g.phaseTime > 0.3, drag: 11 }, DT); if (g.result?.cause === 'geland') { if (g.species === 'baars') perch++; else pike++; } }
    console.log(`# ${id}: ${perch} baars, ${pike} snoek op 40 worpen`); if (ok) assert.ok(perch >= 3, id); else assert.equal(perch, 0, id);
  }
});
test('karperhengel en meervalhengel komen met aas, en dat raakt op', () => {
  let c: Career = { ...start(), money: 2000, xp: 500, owned: ['carbon', 'werphengel'] }; c = buy(c, 'karperhengel'); assert.equal(stockOf(c, 'boilie'), 12); assert.equal(buy(c, 'meervalhengel'), c); c = buy(buy(c, 'boot'), 'meervalhengel'); assert.equal(stockOf(c, 'tros'), 6);
  const r: Result = { cause: 'geland', species: 'karper', length: 78, mass: 8, time: 40, peakN: 20, dragN: 11, runs: 2, jumps: 0, maxDrag: 11, tip: '' }, a = settle(c, { result: r, rod: 'karperhengel', lure: 'boilie', boat: false, day: '' }); assert.equal(stockOf(a.career, 'boilie'), 11); assert.ok(a.career.done.includes('karper') && !a.career.done.includes('eerste') && !a.career.done.includes('witvis'));
});
