import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPECS, fishMesh } from '../src/view/fish.ts';
import type { SpeciesId } from '../src/sim/white.ts';

test('vismodellen: geldig, gladde normalen, en van snuit tot staartpunt ongeveer 1 lang', () => {
  for (const id of Object.keys(SPECS) as SpeciesId[]) {
    const m = fishMesh(id), n = m.data.length / 12; let lo = 9, hi = -9; assert.ok(m.data.every(Number.isFinite), id);
    for (let i = 0; i < n; i++) { const z = m.data[i * 12 + 2]; lo = Math.min(lo, z); hi = Math.max(hi, z); const l = Math.hypot(m.data[i * 12 + 3], m.data[i * 12 + 4], m.data[i * 12 + 5]); assert.ok(l > 0.9 && l < 1.1, `${id} ${l}`); }
    assert.ok(m.index.every(k => k < n)); assert.ok(hi - lo > 0.94 && hi - lo < 1.04, `${id} ${hi - lo}`);
  }
});
