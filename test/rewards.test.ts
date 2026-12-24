import test from 'node:test'; import assert from 'node:assert/strict';
import { LEGENDS, LEGEND_STEP, chance, dailies, learn, legendFor, legendPike } from '../src/sim/rewards.ts';
import { relief, spend, start, stockOf, tackleOf, type Career } from '../src/sim/career.ts';
import { ALL_BAIT, isBait, isGround } from '../src/sim/lures.ts'; import { Pole } from '../src/sim/pole.ts'; import { DT, Game } from '../src/sim/game.ts';
import { BANK, Pond, setPlace } from '../src/sim/pond.ts'; import { good, lure, whip } from './bots.ts'; import { sit } from './bottom.ts';

test('dagopdrachten: zelfde dag gelijk, drie stuks, en genoeg afwisseling', () => {
  const kit = { places: ['plas', 'vaart'] as const, casting: true, level: 2 } as unknown as Parameters<typeof dailies>[1], line = (d: string) => dailies(d, kit).map(q => q.text).join('|');
  assert.equal(line('2026-12-23'), line('2026-12-23')); assert.equal(dailies('2026-12-23', kit).length, 3);
  const seen = new Set(Array.from({ length: 28 }, (_, i) => line(`2027-02-${String(i + 1).padStart(2, '0')}`))); console.log(`# verschillende dagen op 28: ${seen.size}`); assert.ok(seen.size >= 18);
  for (let i = 1; i < 28; i++) for (const q of dailies(`2027-01-${i}`, { ...kit, casting: false })) assert.ok(!/snoek/.test(q.text), q.text);
});
test('vangnet: een legende komt gemiddeld na ongeveer acht worpen, nooit na meer dan 46', () => {
  let p = 1, mean = 0, n = 0; while (p > 0 && n < 100) { const c = chance(LEGEND_STEP, n); mean += p * c * (n + 1); p *= 1 - c; n++; } console.log(`# gemiddeld ${mean.toFixed(1)}, uiterlijk ${n}`); assert.ok(mean > 6 && mean < 11 && n <= 46);
});
test('moeilijkheid zoekt zelf een evenwicht rond zeventig procent', () => { const s = 0.0, up = learn(s, true) - s, down = s - learn(s, false), rate = down / (up + down); assert.ok(rate > 0.62 && rate < 0.75, String(rate)); });
test('je zit nooit zonder aas en zonder geld', () => { let c: Career = { ...start(), stock: { maden: 1 } }; c = spend(c, 'maden'); assert.ok(stockOf(c, 'maden') > 0); assert.ok(stockOf(relief({ ...start(), stock: {} }), 'maden') > 0); assert.equal(stockOf(relief({ ...start(), stock: {}, money: 5 }), 'maden'), 0); });
test('elke legende bijt en is te landen met de juiste spullen', () => {
  const c: Career = { ...start(), owned: ['carbon', 'elastiek', 'schepnet', 'werphengel', 'baitcaster', 'staal', 'lijn', 'molen'] };
  for (const l of LEGENDS) {
    setPlace(l.place); if (l.fish === 'karper' || l.fish === 'meerval') { let bit = 0, won = 0; for (let s = 1; s <= 8; s++) { const g = sit(s, l.fish, { legend: { id: l.id, pike: legendPike(l), species: l.fish }, sky: l.sky[0] }); if (g.result?.legend === l.id) { bit++; if (g.result.cause === 'geland') won++; } } console.log(`# ${l.name}: ${bit} van 8 gebeten, ${won} geland`); assert.ok(isGround(l.lure[0]) && bit >= 5 && won >= 2, `${l.name} ${bit} ${won}`); continue; }
    let bit = 0, won = 0; const N = l.fish === 'snoek' ? 40 : 16;
    for (let s = 1; s <= N; s++) {
      const bait = ALL_BAIT.find(b => b.id === l.lure[s % l.lure.length])!, pond = new Pond(s * 7), fish = { id: l.id, pike: legendPike(l), species: l.fish }; assert.equal(legendFor([], l.place, l.sky[0], bait.id)?.id, l.id);
      let g: Game;
      if (isBait(bait.id)) { const p = new Pole(s, bait, pond, { ...BANK, boat: false }, 'carbon', { elastic: true, net: true }); p.legend = fish; p.sky = l.sky[0]; p.deep = l.fish === 'rietvoorn' ? 0.7 : l.fish === 'blankvoorn' ? 1.2 : 1.7; whip(p); g = p; }
      else { g = new Game(s, bait, pond, { ...BANK, boat: false }, tackleOf(c, bait.heavy ? 'baitcaster' : 'werphengel')); g.legend = fish; g.sky = l.sky[0]; g.cast(0.75, (s % 7 - 3) * 0.13); while (g.phase !== 'einde' && g.time < 500) { const i = g.phase === 'dril' ? good(g) : lure(g); if (g.phase === 'aanbeet' && g.phaseTime > 0.3) i.rodUp = true; if (g.phase === 'vlucht') i.reel = g.lure.vy > -1 && g.lure.y > -1.2; g.step(i, DT); } }
      if (g.result?.legend === l.id && g.result.time) { bit++; if (g.result.cause === 'geland') won++; }
    }
    console.log(`# ${l.name}: ${bit} van ${N} gebeten, ${won} geland`); assert.ok(bit >= 3 && won >= 1, `${l.name} ${bit} ${won}`);
  }
  setPlace('plas');
});
