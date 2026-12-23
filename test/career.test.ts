import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, DT, type Result } from '../src/sim/game.ts';
import { LURES } from '../src/sim/lures.ts';
import { Pond, BANK } from '../src/sim/pond.ts';
import { blocked, buy, has, ITEMS, levelOf, openQuests, revive, reward, settle, start, stockOf, tackleOf, type Career, type LureId } from '../src/sim/career.ts';
import { pikeMass } from '../src/sim/pike.ts';
import { good, lure as fishing } from './bots.ts';

const res = (p: Partial<Result>): Result => ({ cause: 'geland', length: 60, mass: 1.4, time: 40, peakN: 20, dragN: 11, runs: 2, jumps: 0, maxDrag: 11, tip: '', ...p });
const out = (p: Partial<Result>, lure: LureId = 'spinner', boat = false) => ({ result: res(p), lure, boat, day: '2026-12-23' });
const rich = (p: Partial<Career> = {}): Career => ({ ...start(), money: 2000, xp: 900, ...p });

test('vergoeding loopt van 10 naar 100 euro', () => { assert.equal(reward(45), 10); assert.equal(reward(100), 100); assert.ok(reward(70) > reward(60)); });
test('nieuwe speler: alleen spinner, geen boot, altijd kunnen vissen', () => { const c = start(); assert.equal(stockOf(c, 'spinner'), Infinity); assert.equal(stockOf(c, 'plug'), 0); assert.ok(!has(c, 'boot')); assert.equal(tackleOf(c).steel, false); });
test('kopen: prijs, niveau, volgorde en niet dubbel', () => {
  const boot = ITEMS.find(i => i.id === 'boot')!, anker = ITEMS.find(i => i.id === 'anker')!;
  assert.match(blocked({ ...start(), money: 999 }, boot)!, /Stekkenkenner/); assert.match(blocked(rich({ money: 100 }), boot)!, /300/); assert.match(blocked(rich(), anker)!, /roeiboot/);
  const c = buy(rich(), 'boot'); assert.equal(c.money, 1600); assert.ok(has(c, 'boot')); assert.equal(buy(c, 'boot'), c); assert.equal(blocked(c, anker), null);
  assert.equal(stockOf(buy(buy(rich(), 'plug'), 'plug'), 'plug'), 2);
});
test('lijnbreuk kost het aasje, de spinner nooit', () => {
  const c = buy(rich(), 'plug'); assert.equal(stockOf(settle(c, out({ cause: 'lijnbreuk' }, 'plug')).career, 'plug'), 0);
  assert.equal(stockOf(settle(c, out({ cause: 'slap' }, 'plug')).career, 'plug'), 1); assert.equal(stockOf(settle(c, out({ cause: 'lijnbreuk' })).career, 'spinner'), Infinity);
});
test('opdrachten betalen één keer uit en maken plaats voor nieuwe', () => {
  const a = settle(start(), out({})); assert.ok(a.career.done.includes('eerste')); assert.equal(a.career.money, reward(60) + 15); assert.equal(openQuests(a.career).length, 3);
  assert.equal(settle(a.career, out({})).career.money, a.career.money + reward(60)); assert.ok(!openQuests(a.career).some(q => q.id === 'eerste'));
});
test('kapotte opslag geeft een nieuw begin, goede opslag komt terug', () => {
  assert.deepEqual(revive('x'), start()); assert.deepEqual(revive({ v: 9 }), start()); assert.equal(revive({ v: 1, money: -5, xp: NaN }).money, 0);
  const c = settle(buy(rich(), 'lepel'), out({}, 'lepel')).career; assert.deepEqual(revive(JSON.parse(JSON.stringify(c))), c);
});
test('dunne onderlijn: grote snoek bijt door, met staal niet', () => {
  const run = (steel: boolean) => { let bitten = 0, n = 0; for (let s = 1; s < 60; s++) { const pond = new Pond(s); for (const f of pond.fish) { f.pike.length = 100; f.pike.mass = pikeMass(100); } const g = new Game(s, LURES[0], pond, { ...BANK, boat: false }, { ...tackleOf(start()), steel }); g.cast(0.92, 0); while (g.phase !== 'einde' && g.time < 400) { const i = g.phase === 'dril' ? good(g) : fishing(g); if (g.phase === 'aanbeet' && g.phaseTime > 0.3) i.rodUp = true; g.step(i, DT); } if (g.result?.time) { n++; if (g.result.cause === 'doorgebeten') bitten++; } } return bitten / n; };
  assert.equal(run(true), 0); assert.ok(run(false) > 0.4, String(run(false)));
});
test('de roeiboot is haalbaar na ongeveer 10 tot 25 vangsten', () => {
  const counts: number[] = [], casts: number[] = [];
  for (let p = 1; p <= 12; p++) {
    let c = start(), used = 0; const pond = new Pond(p);
    for (let k = 0; k < 120 && !has(c, 'boot'); k++) {
      const want = (['lepel', 'staal', 'plug', 'molen', 'shad', 'lijn', 'boot'] as const).find(id => (ITEMS.find(i => i.id === id)!.lure ? !stockOf(c, id as LureId) && !c.done.includes(id) : !has(c, id))); if (want) c = buy(c, want);
      const lure = LURES.find(l => l.id !== 'spinner' && stockOf(c, l.id) && !c.done.includes(l.id)) ?? LURES[0], g = new Game(p * 1000 + k, lure, pond, { ...BANK, boat: false }, tackleOf(c)); g.cast(0.92, ((k % 5) - 2) * 0.3);
      while (g.phase !== 'einde' && g.time < 400) { const i = g.phase === 'dril' ? good(g) : fishing(g); if (g.phase === 'aanbeet' && g.phaseTime > 0.3) i.rodUp = true; g.step(i, DT); }
      pond.mix();
      used++; if (g.result) c = settle(c, { result: g.result, lure: lure.id, boat: false, day: '' }).career; if (g.result?.cause === 'geland') pond.replace(g.who);
    }
    if (has(c, 'boot')) { counts.push(c.total); casts.push(used); } else console.log('geen boot:', JSON.stringify({ ...c, catches: 0 }));
  }
  counts.sort((a, b) => a - b); const mid = counts[Math.floor(counts.length / 2)]; console.log('vangsten tot de boot:', counts.join(' '), 'worpen:', casts.join(' '));
  assert.ok(counts.length >= 10, `${counts.length} van 12`); assert.ok(mid >= 10 && mid <= 25, String(mid));
});
