import { DT, Game, kg, type Cause, type Stand } from '../sim/game.ts';
import { LURES } from '../sim/lures.ts';
import { BANK, Pond, depth, shore } from '../sim/pond.ts';
import { Boat } from '../sim/boat.ts';
import { clamp } from '../sim/rng.ts';
import { Gaze } from './gaze.ts';
import { View } from './view.ts';
import { lineSounds, splash, swish, wake } from './sound.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('view'), drag = $<HTMLInputElement>('drag');
const HEAD: Record<Cause, string> = {
  geland: 'Geland!', lijnbreuk: 'Lijnbreuk', slap: 'Los geschud', uitgescheurd: 'Haak uitgescheurd',
  plant: 'Stuk op de planten', 'te-laat': 'Te laat', 'geen-interesse': 'Geen beet', geweigerd: 'Hij draaide af',
};
interface Entry { cause: Cause; cm: number; s: number; kg: string }
interface Hot { snapshot?(f: () => unknown): void; ready?(f: (d: { log?: Entry[] }) => void): void }
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;
const seed = () => Math.floor(Math.random() * 2 ** 31);

let view: View | null = null, log: Entry[] = [], bait = LURES[0];
const pond = new Pond(seed()), boat = new Boat(BANK.x - 4.9, BANK.z + 6, 0.35), stand: Stand = { x: BANK.x, z: BANK.z, boat: false };
let game = new Game(seed(), bait, pond, stand);
/** `look` is de gekozen richting; `sail` = aan de riemen in plaats van de hengel. */
let look = 0, sail = false, aimed = false, under = false, charge = 0, charging = false, acc = 0, last = 0, clock = 0, wasPhase = game.phase, wasY = 1, playing = false;
const held = { reel: false, rod: false, left: false, right: false, ahead: false };
type Hold = keyof typeof held;
const wasWet = [false, false], gaze = new Gaze();
/** Draait het lichaam mee? Alleen als je met de hengel klaarstaat. */
const body = () => game.phase === 'klaar' && !sail;
/** Ligt er water in de kijkrichting? */
const overWater = () => shore(stand.x + Math.sin(look) * 6, stand.z + Math.cos(look) * 6) > 0.5;

function seat() { if (stand.boat) { stand.x = boat.x - Math.sin(boat.yaw) * 0.35; stand.z = boat.z - Math.cos(boat.yaw) * 0.35; } else { stand.x = BANK.x; stand.z = BANK.z; } }
function release() { for (const k of Object.keys(held) as Hold[]) held[k] = false; charging = false; document.querySelectorAll('button.on').forEach(b => b.classList.remove('on')); }
function fresh() { game = new Game(seed(), bait, pond, stand); wasPhase = game.phase; charge = 0; view?.reset(); release(); }
/** Kies kant of boot. De boot ligt vlak bij de visplek afgemeerd en blijft liggen waar je hem achterlaat. */
function go(toBoat: boolean) {
  stand.boat = toBoat; sail = toBoat; aimed = false; look = toBoat ? boat.yaw : 0;
  if (toBoat) boat.anchor = null;
  seat(); gaze.reset(); fresh(); if (view) view.yaw = look; playing = true; $('start').hidden = true; $('end').hidden = true;
}

function press(k: Hold, down: boolean, el: HTMLElement) {
  if (down) wake();
  el.classList.toggle('on', down);
  if (k === 'reel' && game.phase === 'klaar') {
    if (view?.throwing || (down && !overWater())) return;
    if (down) { charging = true; charge = 0; }
    else if (charging) {
      const p = Math.max(charge, 0.12), g = game; charging = false; swish(p);
      view!.cast(p, () => { if (g === game) g.cast(p, look); });
    }
    return;
  }
  held[k] = down;
}
const HOLD: Record<string, Hold> = { reel: 'reel', rod: 'rod', left: 'left', right: 'right', ahead: 'ahead' };
for (const [id, k] of Object.entries(HOLD)) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); press(k, true, el); });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => press(k, false, el));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
const keyFor = (key: string): Hold | null => sail ? ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'ahead' } as Record<string, Hold>)[key] ?? null : ({ ' ': 'reel', ArrowUp: 'rod' } as Record<string, Hold>)[key] ?? null;
addEventListener('keydown', e => {
  if (!playing || !$('end').hidden || (e.key === ' ' && e.target instanceof HTMLButtonElement && e.target.id !== 'reel')) return;
  const k = keyFor(e.key); if (k) { e.preventDefault(); if (!e.repeat) press(k, true, $(k)); return; }
  if (e.target !== drag && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const s = e.key === 'ArrowLeft' ? -1 : 1; if (game.phase === 'klaar') { aimed = true; look += s * 0.06; } else { drag.valueAsNumber += s; showDrag(); } }
});
addEventListener('keyup', e => { const k = keyFor(e.key); if (k && (held[k] || charging)) press(k, false, $(k)); });
addEventListener('blur', () => { if (charging && view) view.charge = 0; release(); });

// Rondkijken: sleep over het beeld, ook terwijl je andere duim een knop vasthoudt
let finger: { id: number; x: number; y: number; t: number } | null = null;
cv.addEventListener('pointerdown', e => { if (!playing || finger) return; finger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!finger || e.pointerId !== finger.id) return;
  // Het beeld plakt aan je vinger: een schermbreedte is ongeveer één kijkhoek
  const k = 1 / Math.max(cv.clientHeight, 1), dx = (finger.x - e.clientX) * k * 1.25, dy = (e.clientY - finger.y) * k * 1.1, dt = clamp((e.timeStamp - finger.t) / 1000, 0.004, 0.1);
  const t = gaze.drag(dx, dy, dt, body()); if (!charging && !view?.throwing) look += t;
  if (Math.abs(dx) > 0.002) aimed = true; finger.x = e.clientX; finger.y = e.clientY; finger.t = e.timeStamp;
});
for (const n of ['pointerup', 'pointercancel'] as const) cv.addEventListener(n, e => { if (finger?.id !== e.pointerId) return; gaze.release(e.timeStamp - finger.t > 70); finger = null; });

for (const l of LURES) {
  const b = document.createElement('button'); b.textContent = l.name; b.id = `aas-${l.id}`;
  b.addEventListener('click', () => { bait = game.bait = l; aimed = true; showLures(); }); $('lures').append(b);
}
function showLures() { for (const l of LURES) $(`aas-${l.id}`).setAttribute('aria-pressed', String(l === bait)); }
function showDrag() { $('dragv').textContent = `${kg(drag.valueAsNumber)} kg`; $('mark').style.left = `calc(${(drag.valueAsNumber / game.tackle.breakN) * 100}% - 1px)`; }
drag.addEventListener('input', showDrag);
$('uw').addEventListener('click', () => { under = !under; $('uw').setAttribute('aria-pressed', String(under)); $('uw').textContent = under ? 'Boven water' : 'Onder water'; });
$('place').addEventListener('click', () => go(!stand.boat));
$('swap').addEventListener('click', () => { sail = !sail; release(); look = boat.yaw; if (view) view.yaw = sail ? boat.yaw : view.yaw; });
$('anchor').addEventListener('click', () => { if (boat.anchor) boat.anchor = null; else { boat.anchor = { x: boat.x, z: boat.z }; pond.disturb(boat.x, boat.z, 1, 1); view?.splash(boat.x + Math.sin(boat.yaw) * 1.9, boat.z + Math.cos(boat.yaw) * 1.9, 0.5); splash(0.4); } });
$('again').addEventListener('click', () => { if (game.result?.cause === 'geland') pond.replace(game.who); look = view?.yaw ?? look; fresh(); $('end').hidden = true; });
$('bank').addEventListener('click', () => { wake(); go(false); });
$('boat').addEventListener('click', () => { wake(); go(true); });

function say(): string {
  const g = game;
  if (sail) return boat.anchor ? 'Het anker ligt uit: haal het eerst op' : boat.speed < 0.15 && !held.ahead ? aimed ? 'Roei naar een stek en laat je het laatste stuk drijven' : 'Sleep om rond te kijken' : '';
  if (g.phase === 'klaar') return view?.throwing ? '' : charging ? 'Loslaten om te werpen' : !overWater() ? 'Draai naar het water om te werpen' : aimed ? bait.hint : 'Sleep om rond te kijken en te richten';
  if (g.phase === 'binnenvissen') {
    if (g.mood === 'merkt') return 'Er beweegt iets onder water';
    if (g.mood === 'volgt') return `Hij volgt je ${bait.name.toLowerCase()}`;
    if (g.mood === 'weigert') return 'Hij vertrouwt het niet';
    return g.phaseTime < 5 ? 'Haal in en stop af en toe kort' : bait.id === 'shad' && g.lure.y > depth(g.lure.x, g.lure.z) - 0.15 ? 'Je voelt de bodem' : '';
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
  const r = game.result; if (!r) return;
  $('head').textContent = HEAD[r.cause]; $('tip').textContent = r.tip;
  $('facts').textContent = r.time ? `Snoek van ${Math.round(r.length)} cm, ongeveer ${r.mass.toFixed(1).replace('.', ',')} kg. Dril ${Math.round(r.time)} s, ${r.runs} ${r.runs === 1 ? 'sprint' : 'sprints'}, piek ${kg(r.peakN)} kg.` : '';
  if (r.time) log = [{ cause: r.cause, cm: Math.round(r.length), s: Math.round(r.time), kg: kg(r.peakN) }, ...log].slice(0, 5);
  $('log').replaceChildren(...log.map(e => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = `${HEAD[e.cause]}, ${e.cm} cm`; b.textContent = `${e.s} s, piek ${e.kg} kg`; li.append(a, b); return li; }));
  $('log').hidden = !log.length; $('end').hidden = false;
}

const show = (id: string, on: boolean) => { const e = $(id); if (e.hidden === on) e.hidden = !on; };
const text = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function frame(ms: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((ms - last) / 1000, 0.05); last = ms; clock += dt;
  if (charging) charge = clamp(charge + dt / 1.1, 0, 1);
  acc += dt; const input = { reel: held.reel, rodUp: held.rod, drag: drag.valueAsNumber }, helm = sail && !boat.anchor ? held : { left: false, right: false, ahead: false };
  while (acc >= DT) { const [fx, fz] = stand.boat ? game.pullOnStand() : [0, 0]; boat.step(DT, helm, fx, fz); seat(); game.step(input); acc -= DT; }
  pond.disturb(boat.x, boat.z, helm.ahead || helm.left || helm.right ? 1 : 0, dt);
  if (sail) look = boat.yaw;
  { const t = gaze.step(dt, body(), game.phase !== 'klaar' || (sail && (helm.ahead || helm.left || helm.right)), charging || view!.throwing || game.phase === 'einde'); if (!charging && !view!.throwing) look += t; }
  // Riemen: kringen en geluid als het blad het water raakt
  for (const i of [0, 1]) { const wet = sail && boat.oar[i] < 0.45 && (helm.ahead || helm.left || helm.right); if (wet !== wasWet[i]) { const s = i ? 1 : -1, k = wet ? 0.9 : -0.9; view!.ring(boat.x + Math.cos(boat.yaw) * s * 1.7 + Math.sin(boat.yaw) * k, boat.z - Math.sin(boat.yaw) * s * 1.7 + Math.cos(boat.yaw) * k, 0.8); if (wet) splash(0.12); wasWet[i] = wet; } }
  if (game.phase !== wasPhase) {
    if (game.phase === 'binnenvissen') { view!.splash(game.lure.x, game.lure.z, 0.35); splash(0.15); }
    if (game.phase === 'aanbeet') { try { navigator.vibrate?.([40, 40, 80]); } catch { /* niet beschikbaar */ } }
    wasPhase = game.phase;
    if (game.phase === 'einde') { release(); const g = game; setTimeout(() => { if (g === game) ended(); }, 700); }
  }
  if ((wasY < 0) !== (game.pos.y < 0)) { view!.splash(game.pos.x, game.pos.z, 1.2); splash(0.8); }
  wasY = game.pos.y;
  lineSounds(game.phase === 'dril' ? game.slip : 0, game.winding, dt);

  const ready = game.phase === 'klaar', busy = charging || view!.throwing;
  show('uw', playing && (game.phase === 'binnenvissen' || game.phase === 'aanbeet')); show('place', playing && ready && !busy); text('place', stand.boat ? 'Naar de kant' : 'Naar de boot');
  show('lures', ready && !sail && !busy); show('sliprow', !ready); show('meterbox', !sail); show('fishing', !sail); show('rowing', sail); show('tools', stand.boat && ready && !busy);
  text('swap', sail ? 'Vissen' : 'Varen'); text('anchor', boat.anchor ? 'Anker ophalen' : 'Anker uit'); show('rod', !ready); show('ctl', playing);
  view!.under = under; if (charging) view!.charge = charge;
  view!.draw(game, boat, look, sail, gaze, clock, dt);

  text('reel', ready ? 'Werpen' : 'Inhalen');
  const strain = ready ? charge * (busy ? 1 : 0) : game.phase === 'einde' ? 0 : game.tension / game.strength, fill = $('fill');
  fill.style.transform = `scaleX(${clamp(strain, 0, 1)})`; fill.style.background = ready ? '#f4d36b' : strain > 0.75 ? '#e5432d' : strain > 0.5 ? '#ff7a2f' : '#7fc29b'; $('mark').hidden = ready;
  text('dist', ready || game.phase === 'einde' ? '' : `${Math.round(game.reach(game.phase === 'dril' || game.phase === 'aanbeet' ? game.pos : game.lure))} m`);
  text('state', game.phase === 'dril' ? `${kg(game.tension)} kg op de lijn` : stand.boat && ready && playing ? `Diepte ${depth(boat.x, boat.z).toFixed(1).replace('.', ',')} m` : '');
  text('say', playing ? say() : '');
}
function boot(d: { log?: Entry[] }) { log = d?.log ?? []; hot?.snapshot?.(() => ({ log })); }
if (hot?.ready) hot.ready(boot); else boot({});
showDrag(); showLures();
function load(t: number) {
  const p = view!.prepare(); $('bar').style.width = `${p * 100}%`;
  if (p < 1) { requestAnimationFrame(load); return; }
  $('load').hidden = true; $('start').hidden = false; last = t; frame(t);
}
try { view = new View(cv); requestAnimationFrame(load); }
catch (e) { $('loadmsg').textContent = 'Het 3D-beeld kon niet starten op dit toestel.'; console.error(e); }
