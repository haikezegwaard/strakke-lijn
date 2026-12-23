import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOWN, Gaze, UP } from '../src/view/gaze.ts';
test('vóór de worp draait het lichaam, daarna alleen het hoofd', () => {
  const g = new Gaze(); assert.equal(g.drag(0.3, 0, 0.016, true), 0.3); assert.equal(g.yaw, 0);
  assert.equal(g.drag(0.3, 0, 0.016, false), 0); assert.ok(Math.abs(g.yaw - 0.3) < 1e-9);
});
test('helemaal rond, maar niet over de kop', () => {
  const g = new Gaze(); for (let i = 0; i < 100; i++) g.drag(0.1, 0.1, 0.016, false);
  assert.ok(Math.abs(g.yaw) <= Math.PI); assert.equal(g.pitch, UP); for (let i = 0; i < 100; i++) g.drag(0, -0.1, 0.016, false); assert.equal(g.pitch, DOWN);
});
test('tijdens de dril kijk je vanzelf terug, in rust blijft je blik staan', () => {
  for (const busy of [true, false]) { const g = new Gaze(); g.drag(1, 0, 0.5, false); g.release(true); for (let i = 0; i < 360; i++) g.step(1 / 60, false, busy); busy ? assert.ok(Math.abs(g.yaw) < 0.05) : assert.ok(g.yaw > 0.9); }
});
