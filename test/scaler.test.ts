import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scaler } from '../src/view/scaler.ts';

test('vast op 30 beelden per seconde: het beeld blijft scherp', () => {
  const s = new Scaler(2); for (let i = 0; i < 3000; i++) s.frame(1 / 30); assert.equal(s.scale, 2);
});
test('te zware videokaart: resolutie zakt tot het vloeiend is, niet verder dan nodig', () => {
  const s = new Scaler(2); for (let i = 0; i < 3000; i++) s.frame(Math.max(1 / 60, 0.011 * s.scale * s.scale));
  assert.ok(s.scale < 1.6 && s.scale >= 1, String(s.scale));
});
test('vloeiend toestel houdt volle resolutie', () => {
  const s = new Scaler(2); for (let i = 0; i < 1000; i++) s.frame(1 / 60); assert.equal(s.scale, 2);
});
