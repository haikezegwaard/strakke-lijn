import test from 'node:test'; import assert from 'node:assert/strict';
import { DT, Game, type Result } from '../src/sim/game.ts'; import { LURES } from '../src/sim/lures.ts'; import { BANK, Pond, depth, setPlace } from '../src/sim/pond.ts'; import { settle, start } from '../src/sim/career.ts'; import type { PlaceId } from '../src/sim/places.ts'; import type { SkyId } from '../src/sim/sky.ts';
/** Vist met één techniek: over de bodem huppelen, of hoog en vlot doordraaien. */
function fish(place: PlaceId, sky: SkyId, id: string, hop: boolean, mode?: 'easy' | 'mid', N = 40) {
  setPlace(place); const n: Record<string, number> = {}; let hooked = 0, landed = 0;
  for (let s = 1; s <= N; s++) {
    const g = new Game(s, LURES.find(l => l.id === id)!, new Pond(s).live(sky), { ...BANK, boat: false }); g.sky = sky; if (mode) g[mode] = true; g.cast(0.6 + 0.1 * (s % 4), ((s % 7) - 3) * 0.22); let lift = 0; const slips: number[] = [];
    while (g.phase !== 'einde' && g.time < 260) { slips.push(g.slip); if (slips.length > 90) slips.shift(); if (depth(g.lure.x, g.lure.z) - g.lure.y < 0.15) lift = 0.8; lift -= DT; g.step({ reel: g.phase === 'dril' ? slips[0] < 0.05 && g.tension < 15 : g.phase === 'aanbeet' ? !!mode && Math.sin(g.time * 12) > 0 : !hop || lift > 0, rodUp: g.phase === 'dril' ? g.move !== 'sprong' : g.phase === 'aanbeet' && g.phaseTime > 0.35, drag: 11 }, DT); }
    if (g.result?.time) { hooked++; if (g.result.cause === 'geland') { landed++; n[g.species] = (n[g.species] ?? 0) + 1; } }
  }
  setPlace('plas'); console.log(`# ${place} ${sky} ${id} ${hop ? 'huppelen' : 'doordraaien'} ${mode ?? ''}: ${JSON.stringify(n)}, ${landed} van ${hooked} geland`); return { z: n.snoekbaars ?? 0, a: n.roofblei ?? 0, share: landed / Math.max(1, hooked) };
}
test('snoekbaars wil aas over de bodem, roofblei wil het hoog en snel', () => {
  const hop = fish('rivier', 'goud', 'baarsshad', true), fast = fish('rivier', 'goud', 'spinner', false); assert.ok(hop.z >= 4 && hop.a <= 1); assert.ok(fast.a >= 6 && fast.z <= 1); assert.ok(hop.share > 0.7 && fast.share > 0.7);
});
test('snoekbaars wordt wakker als het donker wordt', () => { assert.ok(fish('gracht', 'schemer', 'shad', true).z > fish('gracht', 'zon', 'shad', true).z); });
test('ook in de makkelijke en middelste stand te vangen, met alleen de knop vasthouden', () => { for (const m of ['easy', 'mid'] as const) { const r = fish('rivier', 'goud', 'lepel', false, m); assert.ok(r.z >= 2 && r.a >= 2, m); } });
test('in het Bosven zwemmen ze niet, op de rivier wel', () => { const has = (p: PlaceId) => { setPlace(p); const s = new Set<string>(); for (let i = 1; i < 12; i++) for (const h of new Pond(i).live().hunters) s.add(h.species!); setPlace('plas'); return s; }; assert.deepEqual([...has('ven')], ['baars']); assert.equal(has('rivier').size, 3); });
test('eerste snoekbaars telt als opdracht en niet als witvis', () => {
  const result: Result = { cause: 'geland', species: 'snoekbaars', length: 64, mass: 2.5, time: 30, peakN: 20, dragN: 11, runs: 2, jumps: 0, maxDrag: 11, tip: '' }, a = settle({ ...start(), owned: ['werphengel'], done: ['eerste', 'lepel', 'jager'] }, { result, rod: 'werphengel', lure: 'shad', boat: false, day: '' });
  assert.ok(a.career.done.includes('snoekbaars') && !a.career.done.includes('witvis')); assert.equal(a.career.top.snoekbaars, 64); assert.ok(a.career.money > 20);
});
