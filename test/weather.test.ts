import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, after, pack } from '../src/view/weather.ts';

test('weer: elk sfeerbeeld is compleet en leidt naar een bestaand vervolg', () => {
  for (const s of SCENES) { const p = pack(s); assert.equal(p.length, 40); assert.ok(p.every(Number.isFinite), s.id); for (const n of s.next) assert.ok(n !== s.id && SCENES.some(q => q.id === n)); }
});
test('weer: vanuit elk beeld kom je uiteindelijk overal', () => {
  const seen = new Set<string>(); let id = SCENES[0].id, r = 0.37; for (let i = 0; i < 400; i++) { seen.add(id); r = (r * 9301 + 0.49297) % 1; id = after(id, r); } assert.equal(seen.size, SCENES.length);
});
