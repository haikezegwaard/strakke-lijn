import test from 'node:test'; import assert from 'node:assert/strict';
import { BANK, Pond, setPlace } from '../src/sim/pond.ts'; import { PLACES } from '../src/sim/places.ts'; import { DT, Game } from '../src/sim/game.ts'; import { Pole } from '../src/sim/pole.ts';
import { BAITS, LURES } from '../src/sim/lures.ts'; import { BAITCASTER, SPINNING } from '../src/sim/tackle.ts'; import type { Input } from '../src/sim/game.ts';
const stand = { ...BANK, boat: false };
/** Een kind van zeven: drukt wild, houdt vast, of doet even niets; let niet op diepte, spanning of plek. */
const KIDS: Record<string, (t: number) => boolean> = { 'houdt altijd vast': () => true, 'tikt wild': t => t % 0.7 < 0.35, 'is traag': t => t % 6 > 2.5 };

test('makkelijke stand met de stok: elk kind vangt vis, op elke stek', () => {
  for (const [name, down] of Object.entries(KIDS)) { let won = 0, time = 0, n = 0, worst = 0;
    for (const p of PLACES) { setPlace(p.id); for (let s = 1; s <= 12; s++) { const pond = new Pond(s).live(); let t = 0, g = new Pole(s, BAITS[s % BAITS.length], pond, stand, s % 2 ? 'bamboe' : 'carbon'); g.easy = true; g.deep = 0.4 + (s % 5) * 0.4; g.cast((s % 10) / 10, (s % 7 - 3) * 0.2);
      while (g.phase !== 'einde' && t < 240) { if (g.phase === 'klaar') g.cast(0.5, 0); const i: Input = { reel: false, rodUp: down(t), drag: 0 }; g.step(i, DT); t += DT; }
      n++; time += t; worst = Math.max(worst, t); if (g.result?.cause === 'geland') won++; } }
    console.log(`# stok, ${name}: ${won} van ${n}, gemiddeld ${(time / n).toFixed(0)} s, langste ${worst.toFixed(0)} s`); assert.ok(won / n > 0.97, `${name} ${won}/${n}`); assert.ok(time / n < 45); }
  setPlace('plas');
});
test('makkelijke stand op snoek: alleen de draaiknop is genoeg', () => {
  for (const [name, down] of Object.entries(KIDS)) for (const tackle of [SPINNING, BAITCASTER]) { let won = 0, lost = 0, time = 0; const N = 40;
    for (let s = 1; s <= N; s++) { const g = new Game(s, LURES[s % 5], new Pond(s).live(), stand, tackle); g.easy = true; g.cast(0.2 + 0.08 * (s % 10), (s % 7 - 3) * 0.12); while (g.phase !== 'einde' && g.time < 400) g.step({ reel: down(g.time), rodUp: false, drag: 11 }, DT); time += g.time; if (g.result?.cause === 'geland') won++; else if (g.result?.time) lost++; }
    console.log(`# snoek, ${name}: ${won} van ${N} worpen, verspeeld ${lost}, gemiddeld ${(time / N).toFixed(0)} s`); assert.ok(won / N > 0.55, `${name} ${won}`); assert.ok(lost <= 1); }
});
/** Trekt de vis? Een kind ziet het met vertraging. */
const past = new WeakMap<Game, number[]>();
function calm(g: Game, lag: number) { let h = past.get(g); if (!h) past.set(g, h = []); h.push(g.move === 'vlucht' ? 1 : 0); return !h[Math.max(0, h.length - 1 - Math.round(lag / DT))]; }
/** Middelste stand: opletten moet lonen, wild drukken niet altijd. */
test('middelste stand: opletten loont, zomaar vasthouden niet', () => {
  const kids: Record<string, (g: Game, t: number) => boolean> = {
    'let op': g => (g.phase === 'aanbeet' ? g.phaseTime > 0.75 : g.phase === 'dril' ? calm(g, 0.45) : false),
    'is laat': g => (g.phase === 'aanbeet' ? g.phaseTime > 1.5 : g.phase === 'dril' ? calm(g, 0.9) : false),
    'houdt vast': g => (g.phase === 'aanbeet' ? g.phaseTime > 0.75 : g.phase === 'dril'), 'tikt wild': (_g, t) => t % 0.7 < 0.35 };
  const rate: Record<string, number> = {};
  for (const [name, down] of Object.entries(kids)) { let won = 0, lost = 0, time = 0; const N = 150, why: Record<string, number> = {};
    for (let s = 1; s <= N; s++) { const pond = new Pond(s).live(), sw = pond.swim!, q = sw.schools[0], g = new Pole(s, BAITS[s % 4], pond, stand, s % 2 ? 'bamboe' : 'carbon'); g.mid = true; g.flow = 0; const d = Math.hypot(q.x - BANK.x, q.z - BANK.z), aim = Math.atan2(q.x - BANK.x, q.z - BANK.z), p = (d - g.len + 1) / (g.far - g.len + 1); let t = 0; g.cast(p, aim);
      while (g.phase !== 'einde' && t < 120) { if (g.phase === 'klaar') g.cast(p, aim); g.step({ reel: false, rodUp: down(g, t), drag: 0 }, DT); t += DT; } time += t; const c = g.result?.cause ?? 'geen'; why[c] = (why[c] ?? 0) + 1; if (c === 'geland') won++; else lost++; }
    rate[name] = won / N; console.log(`# middel stok, ${name}: ${won} van ${N}, ${(time / N).toFixed(0)} s ${JSON.stringify(why)}`); }
  assert.ok(rate['let op'] > 0.85); assert.ok(rate['is laat'] > 0.55 && rate['is laat'] < 0.95); assert.ok(rate['houdt vast'] < 0.5);
  for (const [name, react, let_go] of [['let op', 0.75, true], ['laat', 1.6, false], ['drukt niet bij beet', 9, false]] as const) { let won = 0, hooked = 0; for (let s = 1; s <= 60; s++) { const g = new Game(s, LURES[s % 5], new Pond(s).live(), stand, SPINNING); g.mid = true; g.cast(0.2 + 0.08 * (s % 10), (s % 7 - 3) * 0.12); while (g.phase !== 'einde' && g.time < 400) g.step({ reel: g.phase === 'aanbeet' ? g.phaseTime > react : g.phase === 'dril' ? !(let_go && g.move === 'sprong') : true, rodUp: false, drag: 0 }, DT); if (g.result?.time) hooked++; if (g.result?.cause === 'geland') won++; } console.log(`# middel snoek, ${name}: gehaakt ${hooked}, geland ${won} van 60 worpen`); if (react < 9) assert.ok(won / 60 > 0.35); }
});
