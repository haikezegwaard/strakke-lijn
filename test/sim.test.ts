import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brute, good, lazy, play, type Bot } from './bots.ts';
import { dragForce, tensionFor, SPINNING } from '../src/sim/tackle.ts';
import { pikeMass } from '../src/sim/pike.ts';

const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1);
const landed = (bot: Bot) => SEEDS.filter(s => play(s, bot).result?.cause === 'geland').length / SEEDS.length;

test('zelfde seed geeft exact dezelfde dril', () => {
  assert.deepEqual(play(7, good).result, play(7, good).result);
});
test('elke dril eindigt met een oorzaak en uitleg', () => {
  for (const s of SEEDS) for (const bot of [good, brute, lazy]) {
    const g = play(s, bot);
    assert.ok(g.result, `seed ${s} liep vast in ${g.phase}`);
    assert.ok(g.result.tip.length > 20);
  }
});
test('goed drillen loont: beter dan forceren, en niets doen verliest', () => {
  const [g, b, l] = [landed(good), landed(brute), landed(lazy)];
  assert.ok(g > 0.65, `goed ${g}`);
  assert.ok(g > b + 0.2, `goed ${g}, forceren ${b}`);
  assert.ok(l < 0.05, `niets doen ${l}`);
});
test('met een lichte slip breekt de lijn niet zonder planten', () => {
  for (const s of SEEDS) assert.notEqual(play(s, good).result?.cause, 'lijnbreuk');
});
test('vijf drillen achter elkaar verschillen', () => {
  const r = [1, 2, 3, 4, 5].map(s => play(s, good).result!);
  assert.equal(new Set(r.map(x => `${Math.round(x.time / 5)}-${x.runs}-${x.jumps}`)).size, 5);
});
test('materiaal: rechte hengel is stijver, lege spoel remt harder, spanning loopt op', () => {
  assert.ok(tensionFor(SPINNING, 0, 0.4, 20) > tensionFor(SPINNING, 1, 0.4, 20));
  assert.ok(dragForce(10, 40) > dragForce(10, 5));
  assert.ok(tensionFor(SPINNING, 1, 0.8, 20) > tensionFor(SPINNING, 1, 0.4, 20));
  assert.equal(tensionFor(SPINNING, 1, -0.1, 20), 0);
});
test('gewicht van een snoek is geloofwaardig', () => {
  assert.ok(pikeMass(80) > 2.8 && pikeMass(80) < 4.5);
});
