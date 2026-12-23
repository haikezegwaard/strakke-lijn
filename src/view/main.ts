import { DT, Game, kg, type Cause } from '../sim/game.ts';
import { clamp } from '../sim/rng.ts';
import { LURES } from '../sim/lures.ts';
import { View } from './view.ts';
import { lineSounds, splash, wake } from './sound.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('view');
let view: View | null = null;
const reel = $<HTMLButtonElement>('reel'), rod = $<HTMLButtonElement>('rod'), drag = $<HTMLInputElement>('drag');
const HEAD: Record<Cause, string> = {
  geland: 'Geland!', lijnbreuk: 'Lijnbreuk', slap: 'Los geschud', uitgescheurd: 'Haak uitgescheurd',
  plant: 'Stuk op de planten', 'te-laat': 'Te laat', 'geen-interesse': 'Geen beet', geweigerd: 'Hij draaide af',
};
interface Entry { cause: Cause; cm: number; s: number; kg: string }
interface Hot { snapshot?(f: () => unknown): void; ready?(f: (d: { log?: Entry[] }) => void): void }
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;

let log: Entry[] = [];
let bait = LURES[0];
let game = new Game(seed(), bait);
const held = { reel: false, rod: false };
let charge = 0, charging = false, acc = 0, last = 0, clock = 0, wasPhase = game.phase, wasY = 1;

function seed() { return Math.floor(Math.random() * 2 ** 31); }

function press(which: 'reel' | 'rod', down: boolean) {
  if (down) wake();
  (which === 'reel' ? reel : rod).classList.toggle('on', down);
  if (which === 'reel' && game.phase === 'klaar') {
    if (down) { charging = true; charge = 0; }
    else if (charging) { charging = false; game.cast(charge); held.reel = false; }
    return;
  }
  held[which] = down;
}
for (const [el, k] of [[reel, 'reel'], [rod, 'rod']] as const) {
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); press(k, true); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => press(k, false));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
const KEYS: Record<string, 'reel' | 'rod'> = { ' ': 'reel', ArrowUp: 'rod' };
addEventListener('keydown', e => {
  if (!$('end').hidden) return;
  if (KEYS[e.key]) { e.preventDefault(); if (!e.repeat) press(KEYS[e.key], true); }
  if (e.target !== drag && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { drag.valueAsNumber += e.key === 'ArrowLeft' ? -1 : 1; showDrag(); }
});
addEventListener('keyup', e => { if (KEYS[e.key]) press(KEYS[e.key], false); });
addEventListener('blur', () => { held.reel = held.rod = charging = false; reel.classList.remove('on'); rod.classList.remove('on'); });
drag.addEventListener('input', showDrag);
for (const l of LURES) {
  const b = document.createElement('button'); b.textContent = l.name; b.id = `aas-${l.id}`;
  b.addEventListener('click', () => { bait = game.bait = l; showLures(); });
  $('lures').append(b);
}
let under = true;
$('uw').addEventListener('click', () => { if (game.phase === 'klaar') return; under = !under; $('uw').setAttribute('aria-pressed', String(under));  });
function showLures() { for (const l of LURES) $(`aas-${l.id}`).setAttribute('aria-pressed', String(l === bait)); }
showLures();
function showDrag() {
  $('dragv').textContent = `${kg(drag.valueAsNumber)} kg`;
  $('mark').style.left = `calc(${(drag.valueAsNumber / game.tackle.breakN) * 100}% - 1px)`;
}
$('again').addEventListener('click', () => {
  game = new Game(seed(), bait); wasPhase = game.phase; charge = 0; view?.reset();
  $('end').hidden = true; held.reel = held.rod = false;
});

function say(): string {
  const g = game;
  if (g.phase === 'klaar') return charging ? 'Loslaten om te werpen' : bait.hint;
  if (g.phase === 'binnenvissen') {
    if (g.mood === 'merkt') return 'Er beweegt iets bij de planten';
    if (g.mood === 'volgt') return `Hij volgt je ${bait.name.toLowerCase()}`;
    if (g.mood === 'weigert') return 'Hij vertrouwt het niet';
    return g.phaseTime < 5 ? 'Haal in en stop af en toe kort' : bait.id === 'shad' && g.lure.y > 2.4 ? 'Je voelt de bodem' : '';
  }
  if (g.phase === 'aanbeet') return 'Beet! Hengel op!';
  if (g.phase === 'dril') {
    if (g.move === 'sprong') return 'Hij springt: hengel laten zakken';
    if (g.inWeeds > 0.4) return 'Hij zit in de planten';
    if (g.tension < 0.8 && g.phaseTime > 1) return 'Slappe lijn: inhalen!';
    if (g.slip > 0.3) return 'Hij neemt lijn';
    if (g.move === 'kopschudden') return 'Hij schudt met zijn kop';
    if (g.energy < 0.3) return 'Hij wordt moe';
  }
  return '';
}

function ended() {
  const r = game.result!;
  $('head').textContent = HEAD[r.cause]; $('tip').textContent = r.tip;
  const weight = r.mass.toFixed(1).replace('.', ',');
  $('facts').textContent = r.time
    ? `Snoek van ${Math.round(r.length)} cm, ongeveer ${weight} kg. Dril ${Math.round(r.time)} s, ${r.runs} ${r.runs === 1 ? 'sprint' : 'sprints'}, piek ${kg(r.peakN)} kg.`
    : '';
  if (r.time) log = [{ cause: r.cause, cm: Math.round(r.length), s: Math.round(r.time), kg: kg(r.peakN) }, ...log].slice(0, 5);
  showLog(); $('end').hidden = false;
}
function showLog() {
  $('log').replaceChildren(...log.map(e => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = `${HEAD[e.cause]}, ${e.cm} cm`; b.textContent = `${e.s} s, piek ${e.kg} kg`;
    li.append(a, b); return li;
  }));
  $('log').hidden = !log.length;
}

function frame(ms: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((ms - last) / 1000, 0.05); last = ms; clock += dt;
  if (charging) charge = clamp(charge + dt / 1.1, 0, 1);
  acc += dt;
  const input = { reel: held.reel, rodUp: held.rod, drag: drag.valueAsNumber };
  while (acc >= DT) { game.step(input); acc -= DT; }
  if (game.phase !== wasPhase) {
    if (game.phase === 'binnenvissen') { view?.splash(game.lure.x, 0.35); splash(0.15); }
    if (game.phase === 'aanbeet') { try { navigator.vibrate?.([40, 40, 80]); } catch { /* niet beschikbaar */ } }
    wasPhase = game.phase;
    if (game.phase === 'einde') { held.reel = held.rod = false; setTimeout(ended, 700); }
  }
  if ((wasY < 0) !== (game.pos.y < 0)) { view?.splash(game.pos.x, 1.2); splash(0.8); }
  wasY = game.pos.y;
  lineSounds(game.phase === 'dril' ? game.slip : 0, game.winding, dt);

  const sees = game.phase === 'binnenvissen' || game.phase === 'aanbeet', uw = $('uw'), pick = game.phase === 'klaar' && !charging; uw.hidden = !sees && !pick;
  uw.classList.toggle('pick', pick); const lbl = pick || under ? '' : 'Onder water'; if (uw.textContent !== lbl) uw.textContent = lbl;
  const box = pick || (sees && under) ? uw.getBoundingClientRect() : null;
  view!.inset = box && box.width ? { x: box.left, y: box.top, w: box.width, h: box.height } : null;
  view!.draw(game, clock, dt);

  const ready = game.phase === 'klaar';
  reel.textContent = ready ? 'Werpen' : 'Inhalen';
  const strain = ready ? charge : game.phase === 'einde' ? 0 : game.tension / game.strength;
  const fill = $('fill'); fill.style.transform = `scaleX(${clamp(strain, 0, 1)})`;
  fill.style.background = ready ? '#f4d36b' : strain > 0.75 ? '#e5432d' : strain > 0.5 ? '#ff7a2f' : '#7fc29b';
  $('mark').hidden = ready; $('lures').hidden = !ready || charging; $('sliprow').hidden = ready;
  const at = game.phase === 'dril' || game.phase === 'aanbeet' ? game.pos : game.lure;
  $('dist').textContent = ready || game.phase === 'einde' ? '' : `${Math.round(at.x)} m`;
  $('state').textContent = game.phase === 'dril' ? `${kg(game.tension)} kg op de lijn` : '';
  $('say').textContent = say();
}
function start(d: { log?: Entry[] }) { log = d?.log ?? []; hot?.snapshot?.(() => ({ log })); }
if (hot?.ready) hot.ready(start); else start({});
showDrag();
function load(t: number) {
  const p = view!.prepare(); $('bar').style.width = `${p * 100}%`;
  if (p < 1) { requestAnimationFrame(load); return; }
  $('load').hidden = true; last = t; frame(t);
}
try { view = new View(cv); requestAnimationFrame(load); }
catch (e) { $('loadmsg').textContent = 'Het 3D-beeld kon niet starten op dit toestel.'; console.error(e); }
