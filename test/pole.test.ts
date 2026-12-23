import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../src/sim/game.ts';
import { BAITS } from '../src/sim/lures.ts';
import { Pole } from '../src/sim/pole.ts';
import { BANK, Pond } from '../src/sim/pond.ts';
import { PLACES } from '../src/sim/places.ts';
import { poleTip } from '../src/sim/sky.ts';
import { whip } from './bots.ts';

const make = (seed: number, bait: number, deep: number) => { const g = new Pole(seed, BAITS[bait], new Pond(seed), { ...BANK, boat: false }); g.deep = deep; return g; };
const many = (bait: number, deep: number, careful = true) => Array.from({ length: 60 }, (_, i) => { const g = make(i + 1, bait, deep); whip(g, 0.45, careful); return g; });
const share = (gs: Pole[], id: string) => gs.filter(g => g.result?.species === id).length / gs.length;

test('diepte bepaalt de soort: rietvoorn hoog, brasem op de bodem', () => { assert.ok(share(many(0, 0.4), 'rietvoorn') > 0.8); const low = many(1, 1.35); assert.ok(share(low, 'brasem') > 0.35); assert.equal(share(low, 'rietvoorn'), 0); });
test('aas bepaalt de soort: worm voor baars, geen baars op mais', () => { assert.ok(share(many(2, 1.1), 'baars') > 0.4); assert.equal(share(many(1, 1.1), 'baars'), 0); });
test('brasem forceren kost je de haaklijn vaker dan rustig drillen', () => { const lost = (c: boolean) => many(1, 1.35, c).filter(g => g.result?.cause === 'lijnbreuk').length; assert.ok(lost(false) > lost(true) + 5, `${lost(false)} ${lost(true)}`); });
test('te vroeg slaan haakt niets, en ophalen brengt je terug bij het begin', () => {
  const g = make(3, 0, 1); g.cast(0.7, 0); let t = 0, was = false; while (g.early === 0 && t < 120) { t += DT; const up = g.float.dip > 0.012 && g.phase === 'binnenvissen' && g.phaseTime > 4; g.step({ reel: false, rodUp: up && !was, drag: 0 }); was = up; if (g.phase === 'aanbeet') break; }
  if (g.phase === 'binnenvissen') { for (let i = 0; i < 240; i++) g.step({ reel: false, rodUp: true, drag: 0 }); assert.equal(g.phase, 'klaar'); }
  assert.equal(g.result, null);
});
test('te diep afgesteld: dobber valt plat', () => { const g = make(5, 0, 2); g.cast(0.3, 0); for (let i = 0; i < 240 * 9 && g.phase !== 'aanbeet'; i++) g.step({ reel: false, rodUp: false, drag: 0 }); assert.ok(g.flat && g.float.lean > 0.6); });
test('zelfde seed geeft dezelfde vis', () => { const [a, b] = [make(9, 0, 1), make(9, 0, 1)]; whip(a); whip(b); assert.deepEqual(a.result, b.result); });
test('carbon komt verder, in dieper water, en vangt groter', () => {
  const size = (kind: 'bamboe' | 'carbon', deep: number) => { let cm = 0, far = 0; for (let s = 1; s <= 80; s++) { const g = new Pole(s, BAITS[0], new Pond(s), { ...BANK, boat: false }, kind); g.deep = deep; whip(g); cm += g.result?.length ?? 0; far = g.far; } return [cm / 80, far]; };
  const [a, fa] = size('bamboe', 1.1), [b, fb] = size('carbon', 1.7); assert.ok(b > a + 1, `${a} ${b}`); assert.ok(fb > fa + 2, `${fa} ${fb}`);
});
test('weer stuurt de vis: rietvoorn bij zon, grote brasem in de schemer', () => {
  const run = (sky: 'zon' | 'goud' | 'schemer', bait: number, deep: number) => Array.from({ length: 90 }, (_, i) => { const g = make(i + 1, bait, deep); g.sky = sky; whip(g); return g; });
  const mid = 0.8, big = (gs: Pole[]) => { const b = gs.filter(g => g.result?.species === 'brasem'); return b.reduce((a, g) => a + g.result!.length, 0) / b.length; };
  assert.ok(share(run('zon', 0, mid), 'rietvoorn') > share(run('schemer', 0, mid), 'rietvoorn') + 0.1);
  const day = run('goud', 1, 1.3), dusk = run('schemer', 1, 1.3); assert.ok(share(dusk, 'brasem') > share(day, 'brasem') + 0.15); assert.ok(big(dusk) > big(day) + 1, `${big(day)} ${big(dusk)}`);
});
test('advies past bij weer en stek', () => {
  const [plas, ven] = ['plas', 'ven'].map(id => PLACES.find(p => p.id === id)!.fish); assert.match(poleTip('schemer', plas), /brasem/); assert.match(poleTip('schemer', ven), /weinig beet/); assert.match(poleTip('zon', ven), /Rietvoorn/); assert.equal(poleTip('goud', plas), 'Van alles bijt');
});

test('lokvoer geeft sneller en grotere vis', () => {
  const run = (chum: number) => { let t = 0, cm = 0; for (let s = 1; s <= 80; s++) { const g = make(s, 0, 1.1); g.chum = chum; t += whip(g); cm += g.result?.length ?? 0; } return [t / 80, cm / 80]; }; const [t0, a] = run(0), [t1, b] = run(999); assert.ok(t1 < t0 * 0.9, `${t0} ${t1}`); assert.ok(b > a + 1, `${a} ${b}`);
});
