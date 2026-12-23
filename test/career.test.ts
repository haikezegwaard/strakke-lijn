import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, DT, type Result } from '../src/sim/game.ts';
import { LURES } from '../src/sim/lures.ts';
import { Pond, BANK } from '../src/sim/pond.ts';
import { blocked, buy, has, ITEMS, levelOf, openQuests, revive, reward, rodsOf, settle, spend, GIFT, start, stockOf, tackleOf, type Career, type LureId } from '../src/sim/career.ts';
import { pikeMass } from '../src/sim/pike.ts';
import { good, lure as fishing, whip } from './bots.ts';
import { BAITS } from '../src/sim/lures.ts';
import { Pole } from '../src/sim/pole.ts';

const res = (p: Partial<Result>): Result => ({ cause: 'geland', species: 'snoek', length: 60, mass: 1.4, time: 40, peakN: 20, dragN: 11, runs: 2, jumps: 0, maxDrag: 11, tip: '', ...p });
const out = (p: Partial<Result>, lure: LureId = 'spinner', boat = false) => ({ result: res(p), lure, boat, day: '2026-12-23' });
const rich = (p: Partial<Career> = {}): Career => ({ ...start(), money: 2000, xp: 900, owned: ['werphengel'], ...p });

test('vergoeding loopt van 6 naar 50 euro', () => { assert.equal(reward(45), 6); assert.equal(reward(100), 50); assert.ok(reward(70) > reward(60)); });
test('nieuwe speler: vaste stok met maden, de rest moet je verdienen', () => {
  const c = start(); assert.equal(stockOf(c, 'maden'), 20); for (const id of ['mais', 'worm', 'spinner', 'plug'] as const) assert.equal(stockOf(c, id), 0);
  const plug = ITEMS.find(i => i.id === 'plug')!; assert.match(blocked({ ...c, money: 500 }, plug)!, /werphengel/); assert.equal(tackleOf(c).steel, false);
  assert.match(blocked({ ...c, money: 500 }, ITEMS.find(i => i.id === 'werphengel')!)!, /carbon/); const d = buy(buy({ ...c, money: 145 }, 'carbon'), 'werphengel'); assert.equal(d.money, 0); assert.deepEqual(rodsOf(d), ['bamboe', 'carbon', 'werphengel']); assert.equal(stockOf(d, 'spinner'), 3); assert.ok(openQuests(c).every(q => q.pole));
});
test('oude stand van een snoekvisser houdt zijn werphengel', () => {
  const c = revive({ v: 1, money: 30, xp: 45, total: 2, best: { spinner: 71 }, catches: [{ cm: 71, kg: 2.3, lure: 'spinner', day: '' }] });
  assert.ok(has(c, 'werphengel')); assert.equal(c.top.snoek, 71); assert.equal(c.catches[0].fish, 'snoek'); assert.ok(!has(revive({ v: 1, money: 0, xp: 2 }), 'werphengel'));
});
test('witvis: record en eerste vangst per soort, geen snoekopdracht', () => {
  const white = (length: number, species: 'blankvoorn' | 'baars' = 'blankvoorn') => ({ ...out({ length, species, mass: 0.05 }, 'maden'), }), a = settle(rich(), white(15)).career;
  assert.ok(a.done.includes('witvis') && !a.done.includes('eerste')); assert.ok(settle(a, white(20)).news.some(n => n.kind === 'record')); assert.ok(settle(a, white(14, 'baars')).news.some(n => n.kind === 'first')); assert.equal(a.top.blankvoorn, 15);
});
test('sparen voor de werphengel duurt ongeveer 12 tot 30 vissen', () => {
  const n: number[] = [], min: number[] = [];
  for (let p = 1; p <= 20; p++) {
    let c = start(), t = 0; for (let k = 0; k < 80 && !has(c, 'werphengel'); k++) {
      c = buy(c, 'carbon'); c = buy(c, 'werphengel'); if (has(c, 'werphengel')) break; for (const id of ['maden', 'mais', 'worm'] as const) if (!stockOf(c, id)) c = buy(c, id);
      const have = BAITS.filter(b => stockOf(c, b.id)), bait = have[k % have.length], g = new Pole(p * 100 + k, bait, new Pond(p), { ...BANK, boat: false }, has(c, 'carbon') ? 'carbon' : 'bamboe'); g.deep = has(c, 'carbon') ? 1.2 + 0.25 * (k % 5) : 0.6 + 0.2 * (k % 5); t += whip(g); if (g.result) c = settle(c, { result: g.result, lure: bait.id, boat: false, day: '' }).career;
    } n.push(c.total); min.push(t / 60);
  }
  n.sort((a, b) => a - b); min.sort((a, b) => a - b); console.log('vissen tot de werphengel:', n.join(' '), 'minuten:', min.map(m => m.toFixed(0)).join(' ')); assert.ok(n[10] >= 12 && n[10] <= 30, String(n[10]));
});
test('kopen: prijs, niveau, volgorde en niet dubbel', () => {
  const boot = ITEMS.find(i => i.id === 'boot')!, anker = ITEMS.find(i => i.id === 'anker')!;
  assert.match(blocked({ ...start(), money: 999 }, boot)!, /Stekkenkenner/); assert.match(blocked(rich({ money: 100 }), boot)!, /500/); assert.match(blocked(rich(), anker)!, /roeiboot/);
  const c = buy(rich(), 'boot'); assert.equal(c.money, 1400); assert.ok(has(c, 'boot')); assert.equal(buy(c, 'boot'), c); assert.equal(blocked(c, anker), null);
  assert.equal(stockOf(buy(buy(rich(), 'plug'), 'plug'), 'plug'), 2);
});
test('lijnbreuk en vastlopen kosten het aasje', () => {
  const c = buy(rich(), 'plug'); assert.equal(stockOf(settle(c, out({ cause: 'lijnbreuk' }, 'plug')).career, 'plug'), 0);
  assert.equal(stockOf(settle(c, out({ cause: 'slap' }, 'plug')).career, 'plug'), 1); const d = rich({ stock: { spinner: 2 } }); assert.equal(stockOf(settle(d, out({ cause: 'lijnbreuk' })).career, 'spinner'), 1); const k = settle(d, out({ cause: 'kwijt' })).career; assert.equal(stockOf(k, 'spinner'), 1); assert.equal(k.lost, 0);
});
test('opdrachten betalen één keer uit en maken plaats voor nieuwe', () => {
  const a = settle({ ...start(), owned: ['werphengel'] }, out({})); assert.ok(a.career.done.includes('eerste')); const paid = a.news.reduce((t, n) => t + ('amount' in n ? n.amount : 0), 0); assert.equal(a.career.money, paid); assert.ok(a.news.some(n => n.kind === 'quest' && n.amount === 15)); assert.equal(openQuests(a.career).length, 3);
  assert.ok(!settle(a.career, out({})).news.some(n => n.kind === 'quest' && n.text.includes('eerste snoek'))); assert.ok(!openQuests(a.career).some(q => q.id === 'eerste'));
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
    let c: Career = { ...start(), owned: ['werphengel'], stock: { spinner: 3 } }, used = 0; const pond = new Pond(p);
    for (let k = 0; k < 120 && !has(c, 'boot'); k++) {
      const want = (['lepel', 'staal', 'plug', 'molen', 'shad', 'lijn', 'boot'] as const).find(id => (ITEMS.find(i => i.id === id)!.pack ? !stockOf(c, id as LureId) && !c.done.includes(id) : !has(c, id))); if (!stockOf(c, 'spinner')) c = buy(c, 'spinner'); if (want) c = buy(c, want);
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

test('aas raakt op; blut zonder aas krijg je maden van de visclub', () => {
  let c = { ...start(), stock: { maden: 1 } } as Career; c = spend(c, 'maden'); assert.equal(stockOf(c, 'maden'), GIFT); assert.equal(stockOf(spend({ ...start(), money: 5, stock: { maden: 1 } }, 'maden'), 'maden'), 0);
  const w = settle(start(), out({ species: 'blankvoorn', length: 15, mass: 0.05 }, 'maden')).career; assert.equal(stockOf(w, 'maden'), 19);
  assert.equal(stockOf(buy({ ...start(), money: 6 }, 'lokvoer'), 'lokvoer'), 3);
});
test('oude koffer wordt één keer omgezet en niet opnieuw gevuld', () => {
  const c = revive({ v: 1, money: 3, xp: 90, total: 9, owned: ['mais', 'carbon', 'werphengel'], stock: { plug: 1 }, top: {} }); assert.deepEqual([stockOf(c, 'maden'), stockOf(c, 'mais'), stockOf(c, 'spinner'), stockOf(c, 'plug')], [20, 15, 3, 1]); assert.ok(!has(c, 'mais'));
  assert.equal(stockOf(revive(JSON.parse(JSON.stringify({ ...c, stock: {} }))), 'maden'), 0);
});
