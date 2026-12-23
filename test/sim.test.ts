import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Boat } from '../src/sim/boat.ts';
import { BANK, Pond, shore } from '../src/sim/pond.ts';
import { brute, good, lazy, play, playFrom, type Bot } from './bots.ts';
import { BAITCASTER, dragForce, tensionFor, SPINNING } from '../src/sim/tackle.ts';
import { DT, Game } from '../src/sim/game.ts';
import { LURES } from '../src/sim/lures.ts';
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

test('elk kunstaas vangt vis en vist op zijn eigen diepte', () => {
  const depth: Record<string, number> = {};
  for (const b of LURES) {
    const n = SEEDS.filter(s => play(s, good, 400, 0.92, b).result?.cause === 'geland').length / SEEDS.length;
    assert.ok(n > 0.35, `${b.name} ${n}`);
    const g = new Game(1, b); for (const f of g.pond.fish) f.pike.hunger = 0; g.cast(0.92);
    while (g.phase !== 'einde' && !(g.phase === 'binnenvissen' && g.phaseTime > 9)) g.step({ reel: g.time % 2.6 < 1.7, rodUp: false, drag: 11 });
    depth[b.id] = g.lure.y;
  }
  assert.ok(depth.plug < 1.7, `plug ${depth.plug}`);
  assert.ok(depth.shad > depth.plug, `shad ${depth.shad}, plug ${depth.plug}`);
});
test('de molen draait alleen als je inhaalt', () => {
  const g = new Game(3); g.cast(1);
  while (g.phase === 'vlucht') g.step({ reel: false, rodUp: false, drag: 11 });
  g.step({ reel: true, rodUp: false, drag: 11 }); assert.ok(g.winding > 0);
  g.step({ reel: false, rodUp: false, drag: 11 }); assert.equal(g.winding, 0);
});

test('boot: roeien gaat vooruit, sturen draait, anker houdt, oever stopt', () => {
  const no = { left: false, right: false, ahead: false }, run = (b: Boat, h: typeof no, s: number) => { for (let i = 0; i < s * 240; i++) b.step(DT, h); return b; };
  const a = run(new Boat(0, -10, 0), { ...no, ahead: true }, 10); assert.ok(a.z > -4 && a.speed < 2.5, `${a.z} ${a.speed}`);
  assert.ok(run(new Boat(0, 0, 0), { ...no, left: true }, 5).yaw < -0.4); assert.ok(run(new Boat(0, 0, 0), { ...no, right: true }, 5).yaw > 0.4);
  const free = run(new Boat(0, 0, 0), no, 60), held = new Boat(0, 0, 0); held.anchor = { x: 0, z: 0 }; run(held, no, 60);
  assert.ok(Math.hypot(free.x, free.z) > 2, `drift ${Math.hypot(free.x, free.z)}`); assert.ok(Math.hypot(held.x, held.z) < 1.6);
  const b = run(new Boat(0, 0, 0), { ...no, ahead: true }, 90); assert.ok(shore(b.x, b.z) > 0.8, `oever ${shore(b.x, b.z)}`);
});
test('vanuit de boot kun je naar alle kanten vangen, en verstoring kost beet', () => {
  let hit = 0, spooked = 0, n = 0;
  for (let s = 1; s <= 20; s++) for (const quiet of [true, false]) {
    const pond = new Pond(s); const f = pond.fish[s % 8]; if (!quiet) f.spooked = 1;
    const a = (s * 2.4) % 6.28, x = f.x - Math.sin(a) * 15, z = f.z - Math.cos(a) * 15; if (shore(x, z) < 3 || shore(x + Math.sin(a) * 22, z + Math.cos(a) * 22) < 1) continue;
    const g = playFrom(s, good, pond, { x, z, boat: true }, a, 0.42); if (quiet) n++;
    if (g.result?.time) quiet ? hit++ : spooked++;
  }
  assert.ok(n > 4 && hit / n > 0.6, `${hit}/${n}`); assert.ok(spooked < hit, `verstoord ${spooked}, rustig ${hit}`);
});

test('baitcaster: duim remt de worp, te laat geeft een pruik', () => {
  const cast = (thumb: (g: Game) => boolean) => { const g = new Game(4, LURES[0], new Pond(4), undefined, BAITCASTER); g.cast(0.8, 0); while (g.phase === 'vlucht') g.step({ reel: thumb(g), rodUp: false, drag: 11 }); const d = g.reach(g.lure); for (let i = 0; i < 120; i++) g.step({ reel: thumb(g), rodUp: false, drag: 11 }); return { d, tangle: g.tangle }; };
  const late = cast(() => false), good = cast(g => g.phase === 'vlucht' ? g.lure.y > -0.6 && g.lure.vy > 0 : true), early = cast(g => g.phaseTime > 0.6);
  assert.ok(late.tangle > 2); assert.equal(good.tangle, 0); assert.equal(early.tangle, 0); assert.ok(early.d < good.d - 4, `${early.d} ${good.d}`); assert.ok(good.d > late.d * 0.85);
});

test('snoek is actiever bij bewolking dan in de felle zon', () => {
  const bites = (sky: 'zon' | 'goud' | 'grijs') => { let n = 0; for (const s of SEEDS) { const g = new Game(s); g.sky = sky; g.cast(0.92, 0); while (g.phase !== 'einde' && g.phase !== 'aanbeet' && g.time < 120) g.step({ reel: g.time % 2.6 < 1.7, rodUp: false, drag: 11 }); if (g.phase === 'aanbeet') n++; } return n / SEEDS.length; };
  const [z, m, b] = [bites('zon'), bites('goud'), bites('grijs')]; console.log('aanbeten zon/goud/grijs:', z.toFixed(2), m.toFixed(2), b.toFixed(2)); assert.ok(b > m && m > z); assert.ok(z > 0.12, 'zon moet leuk blijven');
});

test('in het riet geworpen loopt je aas soms vast; rustig wippen redt het vaker', () => {
  const run = (lift: boolean, bait = LURES[0]) => { let stuck = 0, gone = 0; for (let s = 1; s <= 400; s++) { const g = new Game(s, bait, new Pond(s), { x: BANK.x, z: BANK.z + 8, boat: true }); g.cast(1, Math.PI / 2 + 0.25); while (g.phase === 'vlucht') g.step({ reel: false, rodUp: false, drag: 11 }); if (!g.stuck) continue; stuck++; for (let i = 0; i < 240 * 6 && g.stuck; i++) g.step({ reel: !lift, rodUp: lift, drag: 11 }); if (g.result?.cause === 'kwijt') gone++; } return [stuck, gone]; };
  const [a, x] = run(true), [b, y] = run(false); console.log('vast/kwijt wippen', a, x, 'inhalen', b, y); assert.ok(a > 60 && a < 320); assert.ok(x / a < y / b - 0.1); assert.equal(run(true, LURES.find(l => l.id === 'kikker')!)[0], 0);
});
