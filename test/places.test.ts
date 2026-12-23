import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES } from '../src/sim/places.ts';
import { BANK, Pond, WEEDS, depth, setPlace, shore } from '../src/sim/pond.ts';
import { Boat } from '../src/sim/boat.ts';
import { Pole } from '../src/sim/pole.ts';
import { BAITS } from '../src/sim/lures.ts';
import { openPlaces, settle, start } from '../src/sim/career.ts';
import { good, lure, playFrom, whip } from './bots.ts';

for (const p of PLACES) test(`stek ${p.name}: water voor je voeten, vis in het water, vangst met stok en werphengel`, () => {
  setPlace(p.id); try {
    assert.ok(p.pier ? shore(BANK.x, BANK.z) > 3 : shore(BANK.x, BANK.z) < 0); assert.ok(depth(BANK.x, BANK.z + 6) > 0.9 && depth(BANK.x, BANK.z + 6) < 3.2);
    for (const [x, z] of WEEDS) assert.ok(shore(x, z) > 1, `${x},${z}`);
    for (let s = 1; s < 9; s++) for (const f of new Pond(s).fish) assert.ok(shore(f.x, f.z) > 0.3, `${f.x},${f.z}`);
    const b = new Boat(BANK.x - 4.9, BANK.z + 6, 0.35); assert.ok(shore(b.x, b.z) > 1); for (let i = 0; i < 240 * 120; i++) b.step(1 / 240, { left: false, right: false, ahead: true }); assert.ok(shore(b.x, b.z) > 0.6);
    const pole = Array.from({ length: 20 }, (_, i) => { const g = new Pole(i + 1, BAITS[0], new Pond(i), { ...BANK, boat: false }); whip(g); return g.result?.cause; }); assert.ok(pole.filter(c => c === 'geland').length >= 14, pole.join());
    let bites = 0; for (let i = 1; i <= 40; i++) { const pond = new Pond(i); pond.mix(); if (playFrom(i, good, pond, { ...BANK, boat: false }, 0, 0.9).result?.time) bites++; } console.log(p.name, 'aanbeten per 40 worpen:', bites); assert.ok(bites >= 8, String(bites)); void lure;
  } finally { setPlace('plas'); }
});

test('stekken ontdek je door te levelen, en betere stekken geven grotere vis', () => {
  assert.deepEqual(openPlaces(start()), ['plas', 'vaart']); assert.deepEqual(openPlaces({ ...start(), xp: 60 }), ['plas', 'ven', 'vaart', 'gracht']); assert.equal(openPlaces({ ...start(), xp: 200 }).length, 6); assert.equal(openPlaces({ ...start(), xp: 800 }).length, 8);
  const n = settle({ ...start(), xp: 58, total: 3 }, { result: { cause: 'geland', species: 'blankvoorn', length: 15, mass: 0.05, time: 3, peakN: 1, dragN: 0, runs: 1, jumps: 0, maxDrag: 0, tip: '' }, lure: 'maden', boat: false, day: '' }).news; assert.ok(n.some(q => q.kind === 'place' && /Bosven/.test(q.text)));
  const mean = (id: 'plas' | 'meer') => { setPlace(id); let l = 0, k = 0; for (let s = 1; s < 40; s++) for (const f of new Pond(s).fish) { l += f.pike.length; k++; } setPlace('plas'); return l / k; }; assert.ok(mean('meer') > mean('plas') + 5, `${mean('plas')} ${mean('meer')}`);
});
