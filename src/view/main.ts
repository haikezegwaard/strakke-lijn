import { DT, Game, kg, type Cause, type Stand } from '../sim/game.ts';
import { ALL_BAIT, BAITS, isBait, isGround, type Lure } from '../sim/lures.ts';
import { Ground } from '../sim/ground.ts';
import { Pole } from '../sim/pole.ts';
import { isGroundRod, isPole, RODS, type RodId } from '../sim/tackle.ts';
import { NAMES, whiteOf, type SpeciesId } from '../sim/white.ts';
import { LEGENDS, LEGEND_STEP, MEDALS, SIZES, challenge, chance, gradeOf, legendFor, legendPike } from '../sim/rewards.ts';
import { BOARDS, boardOpen, connect, join, joined, leave, report, top, type BoardId } from './board.ts';
import { ITEMS, LEVELS, blocked, buy, goals, has, relief, spend, todays, levelOf, openPlaces, openQuests, QUESTS, revive, rodsOf, settle, start as newCareer, stockOf, tackleOf, type Career, type Item, type News, type StockId } from '../sim/career.ts';
import { BANK, Pond, depth, place, setPlace, shore } from '../sim/pond.ts';
import { PLACES, type PlaceId } from '../sim/places.ts';
import { Boat } from '../sim/boat.ts';
import { MOST, become, join as newPlayer, justSwitched, nameAt, players, slot, who } from './who.ts';
import { Rng, clamp } from '../sim/rng.ts';
import { Gaze } from './gaze.ts';
import { View, type Product } from './view.ts';
import { drawing } from './art.ts';
import { ambience, beep, click, coin, lineSounds, mute, splash, swish, wake } from './sound.ts';
import { FEED, poleTip } from '../sim/sky.ts';
import { SCENES, after, type SceneId } from './weather.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('view'), drag = $<HTMLInputElement>('drag');
const HEAD: Record<Cause, string> = {
  geland: 'Geland!', lijnbreuk: 'Lijnbreuk', slap: 'Los geschud', uitgescheurd: 'Haak uitgescheurd',
  plant: 'Stuk op de planten', doorgebeten: 'Doorgebeten', 'te-laat': 'Te laat', 'geen-interesse': 'Geen beet', geweigerd: 'Hij draaide af', kwijt: 'Aas kwijt',
};
interface Hot { snapshot?(f: () => unknown): void; ready?(f: (d: { career?: unknown }) => void): void }
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;
const seed = () => Math.floor(Math.random() * 2 ** 31);

// De stand wordt op dit toestel bewaard; lukt dat niet, dan speel je gewoon door
const KEY = slot('strakke-lijn');
const load0 = (): Career => { try { return revive(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return newCareer(); } };
let career = load0();
function keep(c: Career) { career = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* alleen deze sessie */ } startCards(); report(c); }
const ROD: Record<RodId, string> = { bamboe: 'Bamboe stok', carbon: 'Carbon stok', werphengel: 'Werphengel', baitcaster: 'Baitcaster', karperhengel: 'Karperhengel', meervalhengel: 'Meervalhengel' };
/** Je begint met je beste hengel en het gratis aas dat erbij hoort. */
const bestRod = () => rodsOf(career).filter(r => !isGroundRod(r)).at(-1)!;
let rod: RodId = bestRod();
const suitsRod = (l: Lure, r: RodId) => isGround(l.id) || isGroundRod(r) ? (l.id === 'boilie' && r === 'karperhengel') || (l.id === 'tros' && r === 'meervalhengel') : isBait(l.id) === isPole(r) && (!l.heavy || r === 'baitcaster');
const fits = (l: Lure) => suitsRod(l, rod);
/** Eerste aas dat je hebt en dat bij je hengel past. Heb je geen kunstaas meer, dan pak je de vaste stok. */
function standard(): Lure {
  const l = ALL_BAIT.find(l => fits(l) && stockOf(career, l.id)); if (l) return l;
  if (isGroundRod(rod)) { rod = bestRod(); return standard(); }
  if (!isPole(rod)) { rod = rodsOf(career).filter(isPole).at(-1)!; return standard(); } return BAITS[0];
}
let view: View | null = null, bait = standard();
/** Foto's van de echte 3D-modellen, gemaakt tijdens het laden. */
const SHOTS: [Product, number, number][] = [['spinner', 220, 160], ['lepel', 220, 160], ['plug', 220, 160], ['shad', 220, 160], ['staal', 220, 160], ['lijn', 220, 160], ['kikker', 220, 160], ['jerk', 220, 160], ['baarsshad', 220, 160], ['swimbait', 220, 160], ['glide', 220, 160], ['boilie', 220, 160], ['tros', 220, 160], ['zak', 220, 160], ['emmer', 220, 160], ['karperhengel', 320, 160], ['meervalhengel', 320, 160], ['karper', 520, 220], ['snoekbaars', 480, 170], ['roofblei', 480, 190], ['meerval', 640, 200], ['brood', 220, 160], ['doosje', 220, 160], ['broodje', 220, 160], ['lokvoer', 220, 160], ['elastiek', 220, 160], ['schepnet', 220, 160], ['bril', 220, 160], ['molen', 280, 200], ['boot', 320, 220], ['anker', 220, 160], ['diepte', 220, 160], ['riem', 260, 120], ['snoek', 640, 180],
  ['maden', 220, 160], ['mais', 220, 160], ['worm', 220, 160], ['blik', 220, 160], ['bakje', 220, 160], ['werphengel', 320, 160], ['baitcaster', 320, 160], ['carbon', 320, 160], ['bamboe', 320, 160], ['blankvoorn', 400, 160], ['rietvoorn', 400, 170], ['baars', 400, 170], ['brasem', 400, 210]];
/** Wat er op de plank ligt: het aas in zijn verpakking. */
const goods = (id: string): Product => (({ mais: 'blik', worm: 'bakje', maden: 'doosje', brood: 'broodje', boilie: 'zak', tros: 'emmer' } as Record<string, Product>)[id] ?? (id as Product));
const photos: Partial<Record<Product, string>> = {};
function photo(id: Product): HTMLImageElement { const i = document.createElement('img'); i.alt = ''; i.dataset.ph = id; if (photos[id]) i.src = photos[id]!; return i; }
const priceOf = (id: string) => ITEMS.find(i => i.id === id)?.price ?? 0;
// Sfeer: het weer wisselt vanzelf, of blijft staan op wat je kiest; elke keer een andere stek
interface Mood { easy?: boolean; mid?: boolean; signs?: boolean; last?: SceneId; pick?: SceneId | null; quiet?: boolean; place?: PlaceId }
const MOOD = slot('strakke-sfeer'), isScene = (x: unknown): x is SceneId => SCENES.some(s => s.id === x);
let mood: Mood = {}; try { const m = JSON.parse(localStorage.getItem(MOOD) ?? '{}') as Mood; mood = { easy: !!m.easy, mid: !!m.mid && !m.easy, signs: !!m.signs, last: isScene(m.last) ? m.last : undefined, pick: isScene(m.pick) ? m.pick : null, quiet: !!m.quiet, place: PLACES.some(p => p.id === m.place) ? m.place : undefined }; } catch { /* standaard */ }
{ const open = openPlaces(career); setPlace(mood.place ? open[(open.indexOf(mood.place) + 1) % open.length] : 'plas'); }
/** Welke stek je op het hoofdscherm bekijkt, en of het landschap nu wordt opgebouwd. */
let seen = PLACES.findIndex(p => p.id === place.id), moving = false;
const water = () => new Pond(seed()).live(view?.scene.id ?? mood.pick ?? undefined);
let pond = water(), boat = new Boat(BANK.x - 4.9, BANK.z + 6, 0.35); const stand: Stand = { x: BANK.x, z: BANK.z, boat: false };
/** Afstelling van de vaste stok: meters tussen dobber en haak. */
let deep = 0.8, slipN = 11, slipFor = '';
/** Een goede beginstand van de slip voor elke molen. */
const slipStart = () => { if (slipFor === rod || isPole(rod)) return; slipFor = rod; slipN = rod === 'karperhengel' ? 25 : rod === 'meervalhengel' ? 62 : rod === 'baitcaster' ? 16 : 11; };
/** Lokvoer op je stek: seconden dat het nog werkt. */
let feed = 0;
/** Zwemt er bij dit weer en dit aas een legende langs? De kans groeit elke keer dat het niet zo is. */
const rare = () => legendFor(career.legends, place.id, view?.scene.id ?? 'goud', bait.id);
function rig(): Game {
  let g: Game; for (let i = pond.fish.length; i--;) if (LEGENDS.some(l => l.cm === pond.fish[i].pike.length)) pond.fish.splice(i, 1); /* een legende blijft niet hangen */ pond.luck = Math.min(1.5, career.dry.big * 0.08);
  slipStart(); if (isGroundRod(rod)) { const q = new Ground(seed(), bait, pond, stand, tackleOf(career, rod)); q.chum = feed; g = q; }
  else if (rod === 'werphengel' || rod === 'baitcaster') g = new Game(seed(), bait, pond, stand, tackleOf(career, rod));
  else { const p = new Pole(seed(), bait, pond, stand, rod === 'carbon' ? 'carbon' : 'bamboe', { elastic: has(career, 'elastiek'), net: has(career, 'schepnet') }); deep = Math.min(deep, rod === 'carbon' ? 2.6 : 2); p.deep = deep; p.chum = feed; g = p; }
  g.easy = !!mood.easy; g.mid = !!mood.mid; g.flow = g.easy ? 0 : (g.mid ? 0.6 : 1) * challenge(career.skill, levelOf(career)); const l = rare(); // zelfde stand, zelfde worp: van aas wisselen helpt niet
  if (l && new Rng(career.total * 7919 + career.lost * 104729 + career.dry.legend * 31 + 5).next() < chance(LEGEND_STEP, career.dry.legend)) g.legend = { id: l.id, pike: legendPike(l), species: l.fish };
  return g;
}
const saveMood = () => { try { localStorage.setItem(MOOD, JSON.stringify(mood)); } catch { /* alleen deze sessie */ } };
const opening = (): SceneId => { if (mood.pick) return mood.pick; const o = (['goud', 'mist', 'zon', 'wolken', 'avond'] as SceneId[]).filter(s => s !== mood.last); return mood.last ? o[Math.floor(Math.random() * o.length)] : 'goud'; };
/** Seconden tot het volgende weer, en hoelang het beeld al stilstaat. */
let turnIn = 240, still = 0, hint = 0;
mute(!!mood.quiet);
const veil = $<HTMLCanvasElement>('veil');
/** Laat het oude beeld langzaam wegvloeien over het nieuwe weer. */
function dissolve() {
  veil.width = cv.width; veil.height = cv.height; const x = veil.getContext('2d'); if (x) x.drawImage(cv, 0, 0);
  view!.turn(); hint = 6; mood.last = view!.scene.id; saveMood(); turnIn = 200 + Math.random() * 130; veil.style.transition = 'none'; veil.style.opacity = '1'; void veil.offsetWidth; veil.style.transition = 'opacity 7s ease-in-out'; veil.style.opacity = '0';
}
/** Reist naar een andere stek; het oude beeld blijft staan tot het nieuwe landschap klaar is. */
function travel(id: PlaceId) {
  feed = 0;
  if (id === place.id || moving || !view) return; veil.width = cv.width; veil.height = cv.height; veil.getContext('2d')?.drawImage(cv, 0, 0); veil.style.transition = 'none'; veil.style.opacity = '1';
  setPlace(id); mood.place = id; saveMood(); pond = water(); boat = new Boat(BANK.x - 4.9, BANK.z + 6, 0.35); stand.boat = false; sail = false; look = 0; seat(); gaze.reset(); view.relocate(); moving = true; turnIn = Math.max(turnIn, 90); fresh();
}
function showPlace() {
  const p = PLACES[seen], open = openPlaces(career).includes(p.id); text('pname2', p.name); text('pabout', open ? p.about : `Ontdek je als ${LEVELS[p.level].name}`); show('plock', !open); for (const b of ['bank', 'boat']) $<HTMLButtonElement>(b).disabled = !open; if (open) travel(p.id);
}
for (const [b, d] of [['pprev', -1], ['pnext', 1]] as const) $(b).addEventListener('click', () => { if (moving) return; click(); seen = (seen + d + PLACES.length) % PLACES.length; showPlace(); });
$('home').addEventListener('click', () => { click(); playing = false; tray = false; stand.boat = false; sail = false; look = 0; seat(); gaze.reset(); fresh(); if (view) view.yaw = 0; seen = PLACES.findIndex(p => p.id === place.id); $('start').hidden = false; showPlace(); });
const calmNowFor = (g: Game) => playing && g.phase === 'klaar' && !sail && !charging;
/** Beweegt het beeld, dan mag het oude niet als schim blijven hangen. */
const hurry = () => { if (veil.style.opacity === '0' && veil.style.transition.includes('7s')) veil.style.transition = 'opacity .5s'; };
let game = rig();
const stok = () => (game instanceof Pole ? game : null);
/** `look` is de gekozen richting; `sail` = aan de riemen in plaats van de hengel. */
let look = 0, sail = false, aimed = false, under = false, charge = 0, charging = false, acc = 0, last = 0, clock = 0, crank = 0, tray = false, wasPhase = game.phase, wasY = 1, playing = false;
const held = { reel: false, rod: false, left: false, right: false, ahead: false };
type Hold = keyof typeof held;
const wasWet = [false, false], gaze = new Gaze();
/** Draait het lichaam mee? Alleen als je met de hengel klaarstaat. */
const body = () => game.phase === 'klaar' && !sail;
/** Ligt er water in de kijkrichting? */
const overWater = () => shore(stand.x + Math.sin(look) * 6, stand.z + Math.cos(look) * 6) > 0.5;

function seat() { if (stand.boat) { stand.x = boat.x - Math.sin(boat.yaw) * 0.35; stand.z = boat.z - Math.cos(boat.yaw) * 0.35; } else { stand.x = BANK.x; stand.z = BANK.z; } }
function release() { for (const k of Object.keys(held) as Hold[]) held[k] = false; charging = false; document.querySelectorAll('button.on').forEach(b => b.classList.remove('on')); }
function fresh() { career = relief(career); if (view) view.shaded = has(career, 'bril'); if (view?.mat) cv.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out' }); view?.fit(has(career, 'molen'), has(career, 'lijn')); if (!rodsOf(career).includes(rod) || (rod === 'meervalhengel' && !stand.boat)) rod = bestRod(); if (!stockOf(career, bait.id) || !fits(bait)) bait = standard(); game = rig(); showLures(); showDrag(); wasPhase = game.phase; charge = 0; view?.reset(); release(); }
/** Kies kant of boot. De boot ligt vlak bij de visplek afgemeerd en blijft liggen waar je hem achterlaat. */
function go(toBoat: boolean) {
  tray = false;
  if (toBoat && !has(career, 'boot')) { shop('winkel', 'boot'); return; }
  stand.boat = toBoat; sail = toBoat; aimed = false; look = toBoat ? boat.yaw : 0;
  if (toBoat) boat.anchor = null;
  seat(); gaze.reset(); fresh(); if (view) view.yaw = look; playing = true; hint = 5; $('start').hidden = true; $('end').hidden = true;
}

function press(k: Hold, down: boolean, el: HTMLElement) {
  if (down) wake();
  el.classList.toggle('on', down);
  if (k === 'reel' && game.phase === 'klaar') {
    if (view?.throwing || (down && !overWater())) return; if (!charging && !stockOf(career, bait.id)) { if (!down) setTimeout(() => shop('winkel', 'maden'), 60); return; }
    if (down) { charging = true; charge = 0; }
    else if (charging) {
      const p = Math.max(charge, 0.12), g = game; charging = false; swish(p);
      view!.cast(p, () => { if (g === game) g.cast(p, look); });
    }
    return;
  }
  held[k === 'reel' && game.pole ? 'rod' : k] = down;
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
  if (e.target instanceof HTMLInputElement && (e.target.id === 'pname' || e.target.id === 'bname')) return;
  if (!$('shop').hidden) { if (e.key === 'Escape') closeShop(); return; }
  if (!playing || !$('end').hidden || (e.key === ' ' && e.target instanceof HTMLButtonElement && e.target.id !== 'reel')) return;
  const k = keyFor(e.key); if (k) { e.preventDefault(); if (!e.repeat) press(k, true, $(k)); return; }
  if (e.target !== drag && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const s = e.key === 'ArrowLeft' ? -1 : 1; if (game.phase === 'klaar') { aimed = true; look += s * 0.06; } else if (!game.pole) { drag.valueAsNumber += s; setKnob(); } }
});
addEventListener('keyup', e => { const k = keyFor(e.key); if (k && (held[k] || (k === 'reel' && held.rod) || charging)) press(k, false, $(k)); });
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

const change = () => { aimed = true; click(); const y = view?.yaw ?? look; fresh(); if (view) view.yaw = y; };
for (const r of RODS) { const b = document.createElement('button'); b.id = `hengel-${r}`; b.setAttribute('aria-label', ROD[r]); b.append(photo(r)); b.addEventListener('click', () => { if (r === 'meervalhengel' && !stand.boat) { note('Meerval vang je alleen vanaf de boot'); return; } if (isGroundRod(r) && !stockOf(career, r === 'karperhengel' ? 'boilie' : 'tros')) { shop('winkel', r === 'karperhengel' ? 'boilie' : 'tros'); return; } rod = r; change(); }); $('rods').append(b); }
for (const l of ALL_BAIT) {
  const b = document.createElement('button'); b.id = `aas-${l.id}`; b.append(photo(l.id), document.createElement('em'));
  b.addEventListener('click', () => { if (!stockOf(career, l.id)) { shop('winkel', l.id); return; } bait = l; tray = false; change(); }); $(isBait(l.id) ? 'baits' : 'casts').append(b);
}
{ // Lokvoer: gooi een bal bij je stek
  const b = document.createElement('button'); b.id = 'voer'; b.append(photo('lokvoer'), document.createElement('em')); $('baits').append(b);
  b.addEventListener('click', () => {
    if (!stockOf(career, 'lokvoer')) { shop('winkel', 'lokvoer'); return; } const p = stok() ?? (game instanceof Ground ? game : null); if (!p || p.phase !== 'klaar') return;
    keep(spend(career, 'lokvoer')); feed = p.chum = Math.min(p.chum, 60) + 180; tray = false; showLures(); const d = p instanceof Pole ? p.far * 0.8 : 14, x = stand.x + Math.sin(look) * d, z = stand.z + Math.cos(look) * d;
    pond.swim?.feed(x, z); note(p.pole ? 'Je voer ligt erin: leg je dobber erbij' : 'Je voer ligt erin: gooi je aas erbij', 5); setTimeout(() => { view?.splash(x, z, 0.8); splash(0.5); }, 350);
  });
}
$('bait').addEventListener('click', () => { tray = !tray; click(); });
function showLures() {
  const art = photos[bait.id]; if (art) $<HTMLImageElement>('baitart').src = art; $('bait').setAttribute('aria-label', `Aas: ${bait.name}. Tik om te wisselen`);
  const mine = rodsOf(career); show('rods', mine.length > 1); for (const r of RODS) { show(`hengel-${r}`, mine.includes(r)); $(`hengel-${r}`).setAttribute('aria-pressed', String(r === rod)); } show('baits', isPole(rod)); show('casts', !isPole(rod)); $(isPole(rod) ? 'baits' : 'casts').append($('voer')); show('voer', isPole(rod) || isGroundRod(rod));
  for (const l of ALL_BAIT) {
    const n = stockOf(career, l.id), b = $(`aas-${l.id}`), it = ITEMS.find(i => i.id === l.id)!; b.hidden = !n && (levelOf(career) < it.level || !!(it.needs && !has(career, it.needs))) || !isPole(rod) && !fits(l); const e = b.querySelector('em')!; b.setAttribute('aria-pressed', String(l === bait)); b.classList.toggle('none', !n);
    b.setAttribute('aria-label', n ? `${l.name}, ${`${n} over`}` : `${l.name}, te koop voor ${priceOf(l.id)} euro`);
    e.textContent = n ? String(n) : '';
  }
  { const n = stockOf(career, 'lokvoer'), b = $('voer'); b.classList.toggle('none', !n); b.querySelector('em')!.textContent = n ? String(n) : ''; b.setAttribute('aria-label', n ? `Lokvoer gooien, ${n} over` : `Lokvoer, te koop voor ${priceOf('lokvoer')} euro`); text('baitn', stockOf(career, bait.id) < 6 ? String(stockOf(career, bait.id)) : ''); }
}
/** De knop regelt de slip van de molen, of bij de stok hoe diep het aas hangt. */
function setKnob() { if (game.pole) { deep = drag.valueAsNumber / 100; const p = stok(); if (p) p.deep = deep; } else slipN = drag.valueAsNumber; showDrag(); }
function showDrag() {
  const p = game.pole, lo = p ? 30 : 3, hi = p ? (rod === 'carbon' ? 260 : 200) : isGroundRod(rod) ? Math.round(game.tackle.breakN * 0.6) : 55; if (Number(drag.max) !== hi) { drag.min = String(lo); drag.max = String(hi); drag.step = p ? '5' : '1'; } drag.valueAsNumber = p ? Math.round(deep * 100) : slipN;
  const v = drag.valueAsNumber, t = p ? `${(v / 100).toFixed(2).replace(/0$/, '').replace('.', ',')} m` : kg(v); text('dragv', t); $('knobface').style.transform = `rotate(${((v - lo) / (hi - lo)) * 270 - 135}deg)`; drag.setAttribute('aria-valuetext', p ? t : `${t} kilo`); drag.setAttribute('aria-label', p ? 'Diepte van je aas' : 'Slip'); text('knobcap', p ? 'Diepte' : 'Slip'); if (p) return;
  $('mark').setAttribute('transform', `rotate(${clamp(v / game.tackle.breakN, 0, 1) * 360} 48 48)`);
}
{ // Slipknop: draai hem, of sleep omhoog en omlaag
  const k = $('knob'); let id = -1, x = 0, y = 0, val = 0;
  k.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; x = e.clientX; y = e.clientY; val = drag.valueAsNumber; k.setPointerCapture(id); });
  k.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; const q = k.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + 38, near = Math.hypot(e.clientX - cx, e.clientY - cy) < 62, range = Number(drag.max) - Number(drag.min);
    if (near) { const d = Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(y - cy, x - cx); val += (Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI) * (range / 270); } else val += (y - e.clientY + (e.clientX - x)) * 0.003 * range;
    x = e.clientX; y = e.clientY; val = clamp(val, Number(drag.min), Number(drag.max)); const was = drag.valueAsNumber; drag.valueAsNumber = Math.round(val); if (drag.valueAsNumber !== was) { setKnob(); click(); }
  });
  for (const n of ['pointerup', 'pointercancel'] as const) k.addEventListener(n, e => { if (e.pointerId === id) id = -1; });
}
drag.addEventListener('input', setKnob);
$('uw').addEventListener('click', () => { under = !under; $('uw').setAttribute('aria-pressed', String(under)); $('uw').querySelector('use')!.setAttribute('href', under ? '#i-sun' : '#i-dive'); $('uw').lastElementChild!.textContent = under ? 'Boven water' : 'Onder water'; });
$('place').addEventListener('click', () => go(false));
$('swap2').addEventListener('click', () => { if (stand.boat) $('swap').click(); else go(true); });
$('swap').addEventListener('click', () => { sail = !sail; release(); look = boat.yaw; if (view) view.yaw = sail ? boat.yaw : view.yaw; });
$('anchor').addEventListener('click', () => { if (boat.anchor) boat.anchor = null; else { boat.anchor = { x: boat.x, z: boat.z }; pond.disturb(boat.x, boat.z, 1, 1); view?.splash(boat.x + Math.sin(boat.yaw) * 1.9, boat.z + Math.cos(boat.yaw) * 1.9, 0.5); splash(0.4); } });
// Een duim die nog op Inhalen lag mag het resultaat niet wegtikken: alleen tikken die hier beginnen tellen
let onEnd = false;

$('end').addEventListener('pointerdown', () => { onEnd = true; });
$('end').addEventListener('click', e => { if (!onEnd && e.detail) e.stopPropagation(); }, true);
$('again').addEventListener('click', () => { if (game.result?.cause === 'geland' && !game.pole) pond.replace(game.who); if (!game.pole) pond.mix(); look = view?.yaw ?? look; fresh(); $('end').hidden = true; });
for (const id of ['srank', 'sprofile', 'me']) $(id).addEventListener('click', () => shop('profiel'));
$('sshop').addEventListener('click', () => shop('winkel'));
$('bank').addEventListener('click', () => { wake(); go(false); });
$('boat').addEventListener('click', () => { wake(); go(true); });
$('money').addEventListener('click', () => shop('winkel')); $('spend').addEventListener('click', () => shop('winkel')); $('close').addEventListener('click', closeShop);

/** Kort bericht boven de knoppen. */
let told = '', toldFor = 0; const note = (t: string, s = 4) => { told = t; toldFor = s; };
const stuckIn = () => place.junk ?? (game.snag === 'riet' ? 'het riet' : 'de planten');
let beeped = 0, earlySeen = 0, earlyAt = 0;
/** Vissen met zwaar aas op de bodem: wachten op de beetmelder, laten lopen, en niet draaien als hij trekt. */
function sayGround(g: Ground, on: boolean): string {
  const cat = g.kind === 'meerval', kid = !!mood.easy || !!mood.mid, learn = (career.count[g.kind] ?? 0) < 3;
  if (g.phase === 'klaar') return view?.throwing ? '' : charging ? kid ? 'Laat los!' : '' : !overWater() ? 'Draai naar het water' : kid ? 'Druk op de knop' : learn || hint > 0 ? cat ? (pond.swim?.big('meerval', stand.x + Math.sin(look) * 9, stand.z + Math.cos(look) * 9, true) ?? 0) > 0.5 ? 'Hier is een diepe kuil: gooi maar' : 'Roei naar een diepe kuil: daar borrelt het soms' : 'Gooi waar een karper rolt, of langs de planten' : '';
  if (g.phase === 'binnenvissen') {
    if (g.mood === 'merkt') return kid ? 'Piep! Nog even wachten' : learn ? 'Hij zit aan je aas: nog niet slaan' : '';
    if (!g.lying) return on ? 'Je haalt op' : ''; if (on) return 'Loslaten: je aas moet blijven liggen';
    if (g.lie > 40 && g.spot < 0.35 && !mood.easy) return cat ? 'Al een tijd stil. Zoek dieper water' : 'Al een tijd stil. Zoek een plek waar karper rolt'; return g.lie < 6 || learn ? 'Wacht op de beetmelder' : '';
  }
  if (g.phase === 'aanbeet') return kid ? 'Beet! Druk!' : cat && g.phaseTime < 1.1 ? 'Hij loopt: heel even wachten' : 'Hij loopt! Hengel op!';
  if (g.phase === 'dril') { if (mood.easy) return on ? 'Goed zo! Hou vast!' : 'Druk en hou vast!'; if (g.slip > 0.25) return on ? kid ? 'Hij trekt! Laat los!' : 'Hij neemt lijn: niet draaien' : kid ? 'Goed zo! Even wachten' : 'Hij neemt lijn'; if (kid) return on ? 'Goed zo! Draai door!' : 'Nu draaien!'; if (g.inWeeds > 0.3) return 'Hij zoekt de planten: keer hem'; if (g.tension < 0.8 && g.phaseTime > 1) return 'Slappe lijn: inhalen!'; return g.energy < 0.3 ? 'Hij wordt moe' : ''; }
  return '';
}
/** Makkelijke stand: korte woorden, groot moment. */
function sayEasy(): string {
  const g = game, on = held.reel || held.rod;
  if (sail) return boat.anchor ? 'Haal het anker op' : 'Roei maar!';
  if (g instanceof Ground) return sayGround(g, on);
  if (g.phase === 'klaar') return view?.throwing ? '' : charging ? 'Laat los!' : !overWater() ? 'Draai naar het water' : 'Druk op de knop';
  if (g.phase === 'vlucht' || g.phase === 'einde') return '';
  if (g.phase === 'aanbeet') return 'Beet! Druk!';
  if (mood.mid) { // zelf opletten: wanneer drukken, wanneer loslaten
    if (g.phase === 'dril') return g.pole ? g.move === 'vlucht' ? on ? 'Hij trekt! Laat los!' : 'Goed zo! Even wachten' : on ? 'Goed zo!' : 'Nu trekken!' : g.move === 'sprong' ? 'Hij springt! Laat los!' : on ? 'Goed zo! Draai door!' : 'Draai!';
    if (g instanceof Pole) { if (g.early !== earlySeen) { if ((earlyAt ||= clock) && clock - earlyAt > 2) { earlySeen = g.early; earlyAt = 0; } return 'Te vroeg! Wacht even'; } return g.mood === 'volgt' ? 'Wacht tot hij onder gaat' : g.phaseTime > 10 && g.why === 'plek' ? 'Gooi bij de kringen' : 'Kijk naar je dobber'; }
  }
  if (g.phase === 'dril') return on ? 'Goed zo! Hou vast!' : 'Druk en hou vast!';
  if (g.pole) return g.mood === 'volgt' ? 'Daar komt een vis!' : 'Kijk naar je dobber';
  return g.mood === 'merkt' || g.mood === 'volgt' ? `Een ${NAMES[g.species].toLowerCase()}! Draai door!` : on ? 'Goed zo! Draai door!' : 'Druk en hou vast!';
}
function say(): string {
  const g = game;
  if (toldFor > 0) return told;
  if (mood.easy || mood.mid) return sayEasy();
  if (g.stuck > 0) return `Je aas zit vast in ${stuckIn()}: ${g.pole ? 'wip het los met je hengel' : 'wip het los, trek niet te hard'}`;
  if (sail) return boat.anchor ? 'Het anker ligt uit: haal het eerst op' : boat.speed < 0.15 && !held.ahead ? aimed ? 'Roei naar een stek en laat je het laatste stuk drijven' : 'Sleep om rond te kijken' : '';
  if (g instanceof Ground && !tray) return sayGround(g, held.reel || held.rod);
  if (g.phase === 'klaar') return view?.throwing ? '' : charging ? (career.total < 3 ? game.pole ? 'Langer vasthouden is verder' : 'Loslaten om te werpen' : '') : !overWater() ? 'Draai naar het water' : tray ? `${ROD[rod]}, ${bait.name.toLowerCase()}` : hint > 0 && career.total > 2 ? game.pole ? poleTip(game.sky, place.fish) : FEED[game.sky].cast : aimed || career.total > 2 ? '' : 'Sleep om te richten';
  if (g instanceof Pole) {
    const learn = career.total < 3, f = g.float;
    if (g.phase === 'binnenvissen') {
      if (g.early !== earlySeen) { if (g.phaseTime > 2 && (earlyAt ||= clock) && clock - earlyAt > 2.5) { earlySeen = g.early; earlyAt = 0; } return 'Te vroeg: wacht tot hij echt onder gaat'; }
      if (g.flat && g.phaseTime > 4) return 'De dobber ligt plat: je aas hangt te diep';
      if (g.bare && g.phaseTime > 7) return 'Al een tijd stil. Zit je aas er nog aan?';
      if (g.drag > 0.5) return 'De stroom trekt je lijn strak: leg opnieuw in';
      if (g.phaseTime > 13 && g.why) return levelOf(career) > 3 ? 'Geen beet. Wat kun je veranderen?' : { plek: 'Hier zit weinig. Zoek kringen of belletjes', diepte: 'Er zit vis, maar niet op deze diepte', aas: `Er zit vis, maar niet voor ${bait.name.toLowerCase()}`, schuw: 'De vis is hier schuw geworden: zoek een andere plek' }[g.why];
      return learn ? (f.dip > 0.012 && g.phaseTime > 3 ? 'Kleine tikjes: nog even wachten' : g.phaseTime > 2 && g.phaseTime < 7 ? 'Kijk naar je dobber' : '') : '';
    }
    if (g.phase === 'aanbeet') return learn && g.phaseTime > (g.species === 'brasem' ? 0.8 : 0.2) ? 'Nu: hengel op!' : '';
    if (g.phase === 'dril') return g.tension > 8 ? 'Te veel druk: laat even zakken' : learn ? 'Houd vast om hem binnen te halen' : '';
    if (g.phase === 'vlucht' || g.phase === 'einde') return '';
  }
  if (g.phase === 'vlucht') return g.tackle.thumb && !held.reel && g.lure.vy > -1 ? 'Duim op de spoel' : '';
  if (g.phase === 'binnenvissen') {
    if (g.tangle) return 'Pruik in je lijn: even ontwarren';
    if (g.mood === 'merkt') return 'Er beweegt iets onder water';
    if (g.mood === 'volgt') return g.suit < 0.35 && pond.swim ? { traag: 'Hij volgt, maar je haalt te snel in', stop: 'Hij volgt: stop eens even', snel: 'Hij volgt, maar wil het sneller' }[pond.swim.style] : `Hij volgt je ${bait.name.toLowerCase()}`;
    if (g.mood === 'weigert') return 'Hij vertrouwt het niet';
    return g.phaseTime < 5 && career.total < 3 ? 'Haal in en stop af en toe kort' : (bait.id === 'shad' || bait.id === 'baarsshad') && g.lure.y > depth(g.lure.x, g.lure.z) - 0.15 ? 'Je voelt de bodem' : '';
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
  const r = game.result; if (!r) return; const won = r.cause === 'geland', cm = Math.round(r.length);
  const L = LEGENDS.find(l => l.id === r.legend); text('head', won ? L?.name ?? NAMES[r.species] : r.cause === 'kwijt' ? `Kwijt in ${stuckIn()}` : HEAD[r.cause]); text('tip', won ? '' : mood.mid || mood.easy ? { lijnbreuk: 'Hij trok te hard. Laat eerder los!', slap: 'Te lang gewacht. Blijf trekken!', uitgescheurd: 'Bijna! Probeer het nog eens.', 'te-laat': 'Te laat! Druk sneller.' }[r.cause as string] ?? 'Gooi nog een keer!' : r.tip); show('tip', !won); show('size', won);
  const near = rare(), { career: next, news } = settle(career, { result: r, rod, lure: bait.id, boat: stand.boat, day: today(), place: place.id });
  if (mood.easy || mood.mid) { next.stock = { ...next.stock, [bait.id]: Math.max(stockOf(next, bait.id), stockOf(career, bait.id)) }; if (mood.easy) next.skill = career.skill; } // aas raakt niet op
  if (near) next.dry = { ...next.dry, legend: r.legend && r.time ? 0 : next.dry.legend + 1 }; keep(next); showLures();
  if (won) $('size').replaceChildren(`${cm} cm`, el('small', weight(r.mass)));
  // Eerst wat telt; bij een grote vangst vat de laatste regel de rest samen
  const RANK: Partial<Record<News['kind'], number>> = { pay: 0, lost: 1, legend: 2, up: 3, place: 4, record: 5, medal: 6, daily: 7, quest: 7, gift: 8, find: 8, count: 9, first: 9 }, list = [...news].sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9)), head = list.slice(0, list.length > 6 ? 5 : 6), rest = list.slice(head.length), more = rest.reduce((t, n) => t + ('amount' in n ? n.amount : 0), 0);
  const line = (n: News, i: number) => { const e = el('li', '', n.kind, el('span', n.text), ...('amount' in n && n.amount ? [sum(n.amount, '+')] : [])); e.style.animationDelay = `${0.25 + i * 0.22}s`; return e; };
  $('log').replaceChildren(...head.map(line)); if (rest.length) { const e = el('li', '', '', el('span', `En nog ${rest.length} beloningen`), ...(more ? [sum(more, '+')] : [])); e.style.animationDelay = `${0.25 + head.length * 0.22}s`; $('log').append(e); }
  $('log').hidden = !news.length; if (won) setTimeout(coin, 380);
  onEnd = false; $('end').hidden = false; $('told').scrollTop = 0;
}

const weight = (kg: number) => (kg < 1 ? `${Math.max(10, Math.round(kg * 100) * 10)} g` : `${kg.toFixed(1).replace('.', ',')} kg`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function el(tag: string, txt = '', cls = '', ...kids: Node[]) { const e = document.createElement(tag); if (txt) e.textContent = txt; if (cls) e.className = cls; e.append(...kids); return e; }
function icon(id: string) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'ic'); u.setAttribute('href', `#i-${id}`); s.append(u); return s; }
const sum = (n: number, plus = '') => el('span', '', 'sum', document.createTextNode(plus), el('i', '', 'coin'), document.createTextNode(String(n)));
/** Meetlint van 0 tot 115 cm. */
const RULE = 115;
function ruler(svg: SVGElement, RULE = 115) {
  let d = ''; for (let i = 0; i <= RULE; i += 1) d += `M${i} 100v${i % 10 ? (i % 5 ? -9 : -15) : -24}`;
  svg.setAttribute('viewBox', `0 0 ${RULE} 100`); svg.setAttribute('preserveAspectRatio', 'none'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); p.setAttribute('stroke', '#f6efdf'); p.setAttribute('stroke-width', '1'); p.setAttribute('vector-effect', 'non-scaling-stroke'); svg.replaceChildren(p); return svg;
}

// Hengelsportzaak: één product op de toonbank, de rest op de plank eronder
type Tab = 'winkel' | 'opdrachten' | 'vangstboek' | 'profiel';
const TABS: Tab[] = ['winkel', 'opdrachten', 'vangstboek', 'profiel'];
let tab: Tab = 'winkel', item: Item = ITEMS.find(i => !has(career, i.id)) ?? ITEMS[0], sure = false;
for (const t of TABS) $(`tab-${t}`).addEventListener('click', () => shop(t));
for (const i of ITEMS) { const b = el('button', '', '', photo(goods(i.id)), el('em')); b.id = `plank-${i.id}`; b.addEventListener('click', () => { click(); item = i; showShop(); b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }); $('shelf').append(b); }
function closeShop() {
  $('shop').hidden = true; document.body.classList.remove('shopping'); startCards();
  // Nieuwe uitrusting geldt meteen, zolang je nog niet geworpen hebt
  if (playing && game.phase === 'klaar') { const y = view?.yaw ?? look; fresh(); if (view) view.yaw = y; }
}
function shop(t: Tab, id?: string) { if (t !== tab) sure = false; tab = t; if (id) item = ITEMS.find(i => i.id === id) ?? item; release(); wake(); $('shop').hidden = false; document.body.classList.add('shopping'); showShop(); if (id) $(`plank-${id}`).scrollIntoView({ inline: 'center', block: 'nearest' }); }
function showShop() {
  const lv = levelOf(career), up = LEVELS[lv + 1]; text('gold', String(career.money)); text('level', LEVELS[lv].name);
  $('xp').style.width = `${up ? ((career.xp - LEVELS[lv].xp) / (up.xp - LEVELS[lv].xp)) * 100 : 100}%`; for (const k of TABS) $(`tab-${k}`).setAttribute('aria-pressed', String(k === tab));
  const sell = tab === 'winkel'; show('stage', sell); show('tag', sell); show('shelf', sell); show('page', !sell);
  if (sell) counter(); else if (tab === 'opdrachten') quests(); else if (tab === 'profiel') profile(); else book();
}
function counter() {
  for (const i of ITEMS) {
    const b = $(`plank-${i.id}`), e = b.querySelector('em')!, n = i.pack ? stockOf(career, i.id as StockId) : 0, own = !i.pack && has(career, i.id), far = !own && (levelOf(career) < i.level || !!(i.needs && !has(career, i.needs)));
    b.setAttribute('aria-pressed', String(i === item)); b.classList.toggle('far', far); b.setAttribute('aria-label', `${i.name}, ${own ? 'in bezit' : `${i.price} euro`}`); e.hidden = !(n || own || far); e.replaceChildren(own ? icon('check') : far ? icon('lock') : document.createTextNode(String(n)));
  }
  text('iname', item.name); text('itext', item.text); $('iart').innerHTML = drawing(goods(item.id), id => photos[id] ?? '');
  const b = $<HTMLButtonElement>('buy'), own = !item.pack && has(career, item.id), low = levelOf(career) < item.level, needs = item.needs && !has(career, item.needs); b.disabled = own || low || !!needs || career.money < item.price; b.className = 'pill';
  if (own) b.replaceChildren(icon('check'), el('span', 'Van jou')); else if (low) b.replaceChildren(icon('lock'), el('span', LEVELS[item.level].name)); else if (needs) b.replaceChildren(icon('lock'), el('span', item.needs === 'werphengel' && !RODS.includes(item.id as RodId) ? 'Voor de werphengel' : `Eerst de ${ITEMS.find(i => i.id === item.needs)!.name.toLowerCase()}`));
  else if (career.money < item.price) { const bar = el('i'); bar.style.width = `${(career.money / item.price) * 100}%`; const t = sum(item.price); t.prepend(`${career.money} van `); b.replaceChildren(bar, t); }
  else b.replaceChildren(el('span', 'Kopen'), sum(item.price));
  b.setAttribute('aria-label', own ? `${item.name} is van jou` : `${item.name}: ${blocked(career, item) ?? `kopen voor ${item.price} euro`}`);
}
$('buy').addEventListener('click', () => {
  if (blocked(career, item)) return; keep(buy(career, item.id)); coin(); if (view) view.pop = 1; { // Wat je koopt heb je meteen in handen
    const r = RODS.find(r => r === item.id), l = ALL_BAIT.find(l => l.id === item.id); if (game.phase === 'klaar') { if (r && (r !== 'meervalhengel' || stand.boat)) rod = r; if (l) { const q = rodsOf(career).filter(q => suitsRod(l, q) && (q !== 'meervalhengel' || stand.boat)).at(-1); if (q) { bait = l; if (!fits(l)) rod = q; } } }
  }
  try { navigator.vibrate?.(30); } catch { /* niet beschikbaar */ } showLures(); showShop();
});
{ // Draai het product met je vinger
  const st = $('stage'); let id = -1, x = 0, t = 0;
  st.addEventListener('pointerdown', e => { id = e.pointerId; x = e.clientX; t = e.timeStamp; st.setPointerCapture(id); });
  st.addEventListener('pointermove', e => { if (e.pointerId !== id || !view) return; const d = (x - e.clientX) * 0.012; view.spin += d; view.spinV = d / Math.max((e.timeStamp - t) / 1000, 0.008) * 0.6; x = e.clientX; t = e.timeStamp; });
  for (const n of ['pointerup', 'pointercancel'] as const) st.addEventListener(n, () => { id = -1; });
}
const bar = (k: number) => { const i = el('i'), e = el('em', '', '', i); e.className = 'bar'; i.style.width = `${clamp(k, 0, 1) * 100}%`; return e; };
function quests() {
  const day = today(), list = todays(career, day), prog = career.daily.day === day ? career.daily.prog : [0, 0, 0], open = openQuests(career);
  const daily = list.map((d, i) => { const n = Math.min(prog[i], d.goal), done = n >= d.goal; return el('div', '', done ? 'quest day done' : 'quest day', el('div', '', '', document.createTextNode(d.text), ...(done ? [] : [bar(n / d.goal)])), done ? icon('check') : sum(d.pay)); });
  $('page').replaceChildren(el('h3', 'Vandaag'), ...daily, el('h3', 'Opdrachten'),
    ...open.map(q => { const d = el('div', '', '', document.createTextNode(q.text)); const n = q.id === 'drie' ? career.streak : q.id === 'soorten' ? Object.keys(career.top).filter(k => whiteOf(k as SpeciesId)).length : -1; if (n >= 0) d.append(el('div', '', 'pips', ...[0, 1, 2].map(i => el('i', '', i < n ? 'hit' : '')))); return el('div', '', 'quest', photo(q.art), d, sum(q.pay)); }),
    el('div', `${career.done.length} van ${QUESTS.length} gehaald`, 'note'), el('h3', 'Onderweg'), ...goals(career).map(g => el('div', '', 'quest day', el('div', '', '', document.createTextNode(g.text), bar(g.at)), sum(g.pay))));
}
let shelfOf: 'boek' | 'legendes' | 'scores' = 'boek', board: BoardId = 'xp', asked = 0;
const chip = (t: string, on: boolean, f: () => void) => { const b = el('button', t, 'chip'); b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => { click(); f(); }); return b; };
/** Drie bladen in het vangstboek: je vangsten, de legendes en het scorebord. */
function book() {
  const pages: [typeof shelfOf, string][] = [['boek', 'Vangsten'], ['legendes', 'Legendes'], ...(boardOpen() ? [['scores', 'Scores'] as [typeof shelfOf, string]] : [])];
  const nav = el('div', '', 'chips', ...pages.map(([id, t]) => chip(t, shelfOf === id, () => { shelfOf = id; $('page').scrollTop = 0; book(); }))), body = el('div'); $('page').replaceChildren(nav, body);
  if (shelfOf === 'legendes') legends(body); else if (shelfOf === 'scores' && boardOpen()) scores(body); else catches(body);
}
function legends(to: HTMLElement) {
  to.replaceChildren(...LEGENDS.map(l => { const got = career.legends.includes(l.id), p = PLACES.find(p => p.id === l.place)!, seenPlace = openPlaces(career).includes(l.place); return el('div', '', got ? 'legend got' : 'legend', photo(l.fish), el('div', '', '', el('b', l.name), el('small', got ? `${NAMES[l.fish]}, ${l.cm} cm` : seenPlace ? `${p.name}. ${l.clue}` : `Leeft op een stek die je nog moet ontdekken`))); }),
    el('div', `${career.legends.length} van ${LEGENDS.length} gevangen`, 'note'));
}
function scores(to: HTMLElement) {
  const turn = ++asked, list = el('ol', '', 'ranks'), say = (t: string) => { list.replaceChildren(el('li', t, 'dimmed')); }, foot = el('div', '', 'wipe');
  to.replaceChildren(el('div', '', 'chips small', ...BOARDS.map(b => chip(b.name, b.id === board, () => { board = b.id; book(); }))), list, foot); say('Even kijken...');
  top(board, career).then(rows => { if (turn !== asked) return; if (!rows.length) { say('Nog niemand. Jij kunt de eerste zijn.'); return; } list.replaceChildren(...rows.map(r => el('li', '', r.me ? 'mine' : '', el('i', String(r.rank)), el('span', r.name), el('b', board === 'xp' ? r.score.toLocaleString('nl-NL') : `${r.score} cm`)))); }).catch(() => { if (turn === asked) say('Het scorebord is nu niet bereikbaar.'); });
  const again = () => { if (tab === 'vangstboek' && shelfOf === 'scores') book(); }, fail = () => { foot.append(el('p', 'Dat lukte niet. Probeer het later nog eens.')); };
  if (joined()) { const b = el('button', 'Van het bord af', 'pill soft'); b.id = 'unjoin'; b.addEventListener('click', () => { leave().then(ok => (ok ? again() : fail())).catch(fail); }); foot.append(b); return; }
  const name = document.createElement('input'), b = el('button', 'Doe mee', 'pill') as HTMLButtonElement; name.id = 'bname'; name.className = 'line'; name.maxLength = 20; name.placeholder = 'Naam op het bord'; name.value = career.name; name.autocomplete = 'off'; name.setAttribute('aria-label', 'Naam op het scorebord'); b.id = 'join'; const ok = () => { b.disabled = !name.value.trim(); }; ok(); name.addEventListener('input', ok);
  b.addEventListener('click', () => { b.disabled = true; keep({ ...career, name: name.value.trim() }); join(career).then(done => (done ? again() : fail())).catch(fail); });
  foot.append(el('p', 'Iedereen ziet deze naam, je punten en je grootste vissen. Gebruik een bijnaam.'), name, b);
}
function catches(to: HTMLElement) {
  const date = (d: string) => { const [y, m, k] = d.split('-').map(Number); return y ? new Date(y, m - 1, k).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : ''; };
  to.replaceChildren(...(career.catches.length ? career.catches.map(c => {
    const p = photo(c.fish), n = el('b', c.fish === 'snoek' ? `${c.cm} cm` : `${NAMES[c.fish]} ${c.cm} cm`); p.className = !whiteOf(c.fish) ? 'pike' : 'pike white'; p.style.width = `${Math.min(1, c.cm / RULE) * 100}%`; if (c.cm === career.top[c.fish]) n.append(icon('star'));
    return el('div', '', 'fish', ruler(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), p, n, el('span', `${weight(c.kg)}, ${date(c.day)}`));
  }) : [el('div', '', 'none-yet', photo('blankvoorn'), el('b', 'Hier komt je eerste vis'))]));
}
/** Medailles voor maat: brons, zilver, goud, platina. */
function medals(k: SpeciesId, cm = 0) { const g = gradeOf(k, cm), e = el('small', '', 'medals', ...MEDALS.map((m, i) => el('i', '', i < g ? m : '')), document.createTextNode(g < 4 ? `${MEDALS[g]} vanaf ${SIZES[k][g]} cm` : 'alles gehaald')); return e; }
/** Wie je bent, wat je hebt bereikt en je hengels. Hier begin je ook opnieuw. */
function profile() {
  const lv = levelOf(career), up = LEVELS[lv + 1], name = document.createElement('input'), own = rodsOf(career);
  name.id = 'pname'; name.value = career.name; name.maxLength = 20; name.placeholder = 'Je naam'; name.autocomplete = 'off'; name.spellcheck = false; name.setAttribute('aria-label', 'Je naam');
  name.addEventListener('input', () => keep({ ...career, name: name.value.trimStart() })); name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  const stat = (n: number, t: string) => el('div', '', '', el('b', String(n)), el('span', t));
  const kinds = (Object.keys(NAMES) as (keyof typeof NAMES)[]).map(k => { const p = photo(k), cm = career.top[k]; return el('li', '', cm ? '' : 'none', p, el('span', NAMES[k], '', medals(k, cm)), el('b', cm ? `${cm} cm` : '')); });
  const wipe = el('div', '', 'wipe');
  if (!sure) { const b = el('button', 'Opnieuw beginnen', 'pill soft'); b.id = 'wipe'; b.addEventListener('click', () => { sure = true; profile(); $('wipe').scrollIntoView({ block: 'end' }); }); wipe.append(b); }
  else {
    const no = el('button', 'Annuleren', 'pill soft'), yes = el('button', 'Ja, opnieuw', 'pill'); yes.id = 'wipe'; no.id = 'nowipe';
    no.addEventListener('click', () => { sure = false; profile(); }); yes.addEventListener('click', restart); wipe.append(el('p', 'Je geld, hengels en vangsten gaan weg. Je begint weer met de bamboe stok.'), el('div', '', 'two', no, yes));
  }
  const pick = (t: string, on: boolean, f: () => void) => chip(t, on, () => { f(); saveMood(); profile(); });
  const sky = el('div', '', 'chips', pick('Wisselend', !mood.pick, () => { mood.pick = null; turnIn = Math.min(turnIn, 200); }), ...SCENES.map(s => pick(s.name, mood.pick === s.id, () => { mood.pick = s.id; view?.plan(s.id); })));
  const sound = el('div', '', 'chips', pick('Aan', !mood.quiet, () => { mood.quiet = false; mute(false); }), pick('Uit', !!mood.quiet, () => { mood.quiet = true; mute(true); }));
  const hard = el('div', '', 'chips', pick('Makkelijk', !!mood.easy, () => { mood.easy = true; mood.mid = false; if (!playing || game.phase === 'klaar') fresh(); }), pick('Middel', !!mood.mid, () => { mood.mid = true; mood.easy = false; if (!playing || game.phase === 'klaar') fresh(); }), pick('Gewoon', !mood.easy && !mood.mid, () => { mood.easy = mood.mid = false; if (!playing || game.phase === 'klaar') fresh(); }));
  const all = players(), team = el('div', '', 'chips', ...all.map((id, i) => chip(id === who ? career.name.trim() || nameAt(id, i) : nameAt(id, i), id === who, () => { if (id !== who) become(id); })), ...(all.length < MOST ? [chip('Nieuwe speler', false, newPlayer)] : []));
  const at = $('page').scrollTop; $('page').replaceChildren(name, el('p', `${LEVELS[lv].name}${up ? `, nog ${up.xp - career.xp} punten tot ${up.name}` : ''}`, 'rank'), el('div', '', 'stats', stat(career.total, 'gevangen'), stat(career.lost, 'verspeeld'), stat(career.done.length, 'opdrachten')),
    el('h3', 'Wie speelt er?'), team, el('h3', 'Hoe moeilijk?'), hard, el('p', mood.easy ? 'Eén knop, overal vis en je aas raakt niet op.' : mood.mid ? 'Druk op tijd, laat los als de vis trekt en gooi waar je kringen ziet.' : 'Zoek de vis, kies je aas en let op je lijn.', 'rank'),
    el('h3', own.length > 1 ? 'Je hengels' : 'Je hengel'), el('div', '', 'gear', ...own.map(q => el('div', '', '', photo(q), el('span', ROD[q])))), el('h3', 'Grootste per soort'), el('ul', '', 'kinds', ...kinds), el('h3', 'Weer'), sky, el('h3', 'Geluid'), sound, wipe); $('page').scrollTop = at;
}
/** Alles op nul, naam blijft; je komt weer op het hoofdscherm. */
function restart() {
  keep({ ...newCareer(), name: career.name }); sure = false; feed = 0; rod = 'bamboe'; bait = standard(); deep = 0.8; earlySeen = 0; stand.boat = false; sail = false; boat.anchor = null; look = 0; seat(); gaze.reset(); fresh(); if (view) view.yaw = 0;
  item = ITEMS[0]; seen = 0; closeShop(); showPlace(); playing = false; $('end').hidden = true; $('start').hidden = false; $('page').scrollTop = 0;
}
/** Hoofdscherm: wie je bent, wat je hebt en waar je heen kunt. */
function startCards() {
  const lv = levelOf(career), up = LEVELS[lv + 1]; text('slevel', career.name.trim() || LEVELS[lv].name); text('srankname', career.name.trim() ? LEVELS[lv].name : ''); $('sxp').style.width = `${up ? ((career.xp - LEVELS[lv].xp) / (up.xp - LEVELS[lv].xp)) * 100 : 100}%`;
  $('scash').replaceChildren(sum(career.money)); show('boat', has(career, 'boot')); text('bank', has(career, 'boot') ? 'Vanaf de kant' : 'Vissen');
}

const show = (id: string, on: boolean) => { const e = $(id); if (e.hidden === on) e.hidden = !on; };
const text = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function frame(ms: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((ms - last) / 1000, 0.05); last = ms; clock += dt;
  if (!$('shop').hidden) { // de plas staat stil zolang je in de winkel bent
    view!.bake(3); ambience({ scene: view!.scene.id, boat: 0, stroke: false, under: false, indoors: true }, dt);
    const q = tab === 'winkel' ? $('stage').getBoundingClientRect() : { left: 0, width: cv.clientWidth, top: -cv.clientHeight * 0.9, height: 0 };
    view!.drawShop(goods(item.id), clock, dt, ((q.left + q.width / 2) / cv.clientWidth) * 2 - 1, 1 - ((q.top + q.height * 0.52) / cv.clientHeight) * 2); return;
  }
  if (moving) { // landschap opbouwen in stapjes; daarna vloeit het oude beeld weg
    let p = 0; for (let i = 0; i < 2 && p < 1; i++) p = view!.prepare(); if (p < 1) return; moving = false; void veil.offsetWidth; veil.style.transition = 'opacity 1.6s ease-in-out'; veil.style.opacity = '0';
  }
  if (charging) charge = clamp(charge + dt / 1.1, 0, 1);
  acc += dt; const input = { reel: held.reel, rodUp: held.rod, drag: slipN }, helm = sail && !boat.anchor ? held : { left: false, right: false, ahead: false };
  while (acc >= DT) { const [fx, fz] = stand.boat ? game.pullOnStand() : [0, 0]; boat.step(DT, helm, fx, fz); seat(); game.step(input); acc -= DT; }
  toldFor -= dt; if (game instanceof Pole || game instanceof Ground) feed = game.chum; else feed = Math.max(0, feed - dt);
  if (game.found) { // iemand anders was hier ook al eens iets kwijt
    game.found = false; const pool = has(career, 'werphengel') ? ['spinner', 'lepel', 'shad', 'plug'] as const : ['worm'] as const, id = pool[Math.floor(Math.random() * pool.length)], n = id === 'worm' ? 4 : 1;
    keep({ ...career, stock: { ...career.stock, [id]: stockOf(career, id) + n } }); showLures(); note(id === 'worm' ? 'Gevonden in het riet: een bakje met wat wormen' : `Gevonden in het riet: een ${id}`, 6); coin();
  }
  if (playing && pond.swim) { // tekenen van vis: kijken loont
    pond.swim.sky = view!.scene.id; pond.swim.step(dt, [...pond.fish, ...pond.hunters.flatMap(f => (f.species === 'roofblei' ? [f, f, f] : []))]); // roofblei jaagt het vaakst zichtbaar
    for (const s of pond.swim.signs.splice(0)) { const d = Math.hypot(s.x - stand.x, s.z - stand.z); if (d > 38) continue; view!.sign(s.type, s.x, s.z); if (s.type !== 'bel' && s.type !== 'brok') splash((s.type === 'jacht' ? 0.4 : s.type === 'rol' ? 0.3 : 0.08) * clamp(9 / d, 0.15, 1)); }
    if (career.total > 2 && !mood.signs && game.phase === 'klaar' && toldFor <= 0) { mood.signs = true; saveMood(); note('Kringen en belletjes verraden waar de vis zit', 8); }
  }
  pond.disturb(boat.x, boat.z, helm.ahead || helm.left || helm.right ? 1 : 0, dt);
  if (sail) look = boat.yaw;
  { const t = gaze.step(dt, body(), game.phase !== 'klaar' || (sail && (helm.ahead || helm.left || helm.right)), charging || view!.throwing || game.phase === 'einde'); if (!charging && !view!.throwing) look += t; }
  // Riemen: kringen en geluid als het blad het water raakt
  for (const i of [0, 1]) { const wet = sail && boat.oar[i] < 0.45 && (helm.ahead || helm.left || helm.right); if (wet !== wasWet[i]) { const s = i ? 1 : -1, k = wet ? 0.9 : -0.9; view!.ring(boat.x + Math.cos(boat.yaw) * s * 1.7 + Math.sin(boat.yaw) * k, boat.z - Math.sin(boat.yaw) * s * 1.7 + Math.cos(boat.yaw) * k, 0.8); if (wet) splash(0.12); wasWet[i] = wet; } }
  if (game.phase !== wasPhase) {
    if (game.phase === 'binnenvissen') { view!.splash(game.lure.x, game.lure.z, 0.35); splash(0.15); }
    if (game.phase === 'aanbeet' && !game.pole) { try { navigator.vibrate?.([40, 40, 80]); } catch { /* niet beschikbaar */ } }
    if (game.phase === 'klaar' && stok()?.bare) { // kaal opgehaald: er is een portie op
      stok()!.bare = false; if (!mood.easy && !mood.mid) keep(spend(career, bait.id)); if (!stockOf(career, bait.id)) { const was = bait.name.toLowerCase(), y = view!.yaw; fresh(); view!.yaw = y; note(stockOf(career, bait.id) ? `Je ${was} ${was === 'maden' ? 'zijn' : 'is'} op, je vist nu met ${bait.name.toLowerCase()}` : `Je ${was} ${was === 'maden' ? 'zijn' : 'is'} op`, 5); } else showLures();
    }
    if (game.phase === 'klaar') { release(); look = view!.yaw; charge = 0; } // stok opgehaald: meteen weer inleggen
    wasPhase = game.phase;
    if (game.phase === 'einde') { release(); const g = game; setTimeout(() => { if (g === game) ended(); }, 700); }
  }
  if ((wasY < 0) !== (game.pos.y < 0)) { view!.splash(game.pos.x, game.pos.z, 1.2); splash(0.8); }
  wasY = game.pos.y;
  if (game instanceof Ground && game.beeps !== beeped) { if (game.beeps > beeped) beep(game.kind === 'meerval' ? 880 : 1320); beeped = game.beeps; }
  lineSounds(game.phase === 'dril' ? game.slip : 0, game.winding, dt);

  const ready = game.phase === 'klaar', busy = charging || view!.throwing, calm = playing && ready && !busy, own = has(career, 'boot');
  show('ctl', playing && !!$('end').hidden); show('uw', playing && (game.phase === 'binnenvissen' || game.phase === 'aanbeet')); show('place', calm && stand.boat); show('anchor', calm && stand.boat && has(career, 'anker')); text('anchorcap', boat.anchor ? 'Ophalen' : 'Anker uit');
  if (!calm || sail) tray = false; show('lures', tray); $('bait').setAttribute('aria-expanded', String(tray)); show('bait', ready && !busy); $('fishing').className = `deck ${ready ? 'ready' : 'live'}${game.pole ? ' pole' : ''}`; document.body.classList.toggle('new', career.total < 3); document.body.classList.toggle('calm', calm);
  show('fishing', !sail); show('rowing', sail); show('moor', sail); show('money', calm); show('home', calm); show('me', calm); show('sky', calm); text('mlevel', LEVELS[levelOf(career)].name); $('mxp').style.width = $('sxp').style.width; show('swap2', calm && own); show('rod', !ready && !game.pole && !mood.easy && !mood.mid); show('knob', !mood.easy && !mood.mid && (game.pole ? calm : !ready)); text('cash', String(career.money));
  const side = stand.boat ? 'riem' : 'boot'; if ($('swap2').dataset.is !== side) { $('swap2').dataset.is = side; $('swapart').replaceChildren(photo(side)); text('swapcap', stand.boat ? 'Varen' : 'Boot'); $('swap2').setAttribute('aria-label', stand.boat ? 'Varen' : 'Naar de boot'); }
  view!.boatVisible = own; view!.under = under; if (charging) view!.charge = charge;
  view!.draw(game, boat, look, sail, gaze, clock, dt);
  if (game.phase === 'einde' && game.result?.cause === 'geland' && !view!.mat) { // van het water naar de onthaakmat
    veil.width = cv.width; veil.height = cv.height; veil.getContext('2d')?.drawImage(cv, 0, 0); veil.style.transition = 'none'; veil.style.opacity = '1'; void veil.offsetWidth; veil.style.transition = 'opacity .7s ease-in-out'; veil.style.opacity = '0'; view!.mat = true;
  }

  // Grote knop: dobber om te werpen, molen om in te halen; de ring toont worpkracht of spanning
  const tug = mood.mid && game.phase === 'dril' && game.move === 'vlucht' && game.pole, strain = tug || (mood.mid && game.phase === 'dril' && game.pole) ? 1 : clamp(ready ? charge * (busy ? 1 : 0) : game.phase === 'einde' ? 0 : game.tension / game.strength, 0, 1), rb = $('reel'), ring = $('ring');
  if (rb.dataset.is !== `${ready}${game.pole}`) { rb.dataset.is = `${ready}${game.pole}`; rb.classList.toggle('cast', ready || game.pole); rb.classList.toggle('wind', !ready && !game.pole); rb.setAttribute('aria-label', ready ? 'Werpen' : game.pole ? 'Hengel op' : game.tackle.thumb && game.phase === 'vlucht' ? 'Duim op de spoel' : 'Inhalen'); }
  text('reelcap', busy ? '' : ready ? 'Werpen' : game.pole ? 'Hengel op' : 'Inhalen'); ring.setAttribute('stroke-dasharray', `${(strain * 100).toFixed(1)} 100`); ring.style.opacity = strain > 0.01 ? '1' : '0'; ring.style.stroke = tug ? '#f0906a' : mood.mid && game.phase === 'dril' ? '#a9cf8f' : ready || mood.easy || strain < 0.5 ? '#f6efdf' : strain < 0.75 ? '#e0bd7c' : '#f0906a';
  $('mark').style.display = ready || game.pole ? 'none' : ''; crank += game.winding * dt * 480; $('crank').style.transform = `rotate(${crank % 360}deg)`;
  text('dist', ready || game.pole || game.phase === 'einde' ? '' : `${Math.round(game.reach(game.phase === 'dril' || game.phase === 'aanbeet' ? game.pos : game.lure))} m`);
  text('state', game.phase === 'dril' && !game.pole ? `${kg(game.tension)} kg` : stand.boat && ready && playing && has(career, 'diepte') ? `${depth(boat.x, boat.z).toFixed(1).replace('.', ',')} m diep` : '');
  text('say', playing ? say() : '');
  game.sky = view!.scene.id; if (calmNowFor(game)) hint -= dt;
  // Weer: op de achtergrond voorbereiden, en wisselen op een rustig moment
  const calmNow = game.phase === 'klaar' && !charging && !view!.throwing && !finger && !sail; still = calmNow || game.phase === 'einde' ? still + dt : 0; if (!calmNow && game.phase !== 'einde') hurry();
  if (!mood.pick && (turnIn -= dt) < 0) { turnIn = 1e9; view!.plan(after(view!.scene.id, Math.random())); }
  if (game.phase !== 'dril' && game.phase !== 'aanbeet' && view!.bake(1) && still > 1.2) dissolve();
  ambience({ scene: view!.scene.id, boat: Math.abs(boat.speed), stroke: wasWet[0] || wasWet[1], under: under && (game.phase === 'binnenvissen' || game.phase === 'aanbeet'), indoors: false }, dt);
}
function boot(d: { career?: unknown }) { if (d?.career) { keep(revive(d.career)); rod = rodsOf(career).at(-1)!; fresh(); } hot?.snapshot?.(() => ({ career })); }
if (hot?.ready) hot.ready(boot); else boot({});
showDrag(); showLures(); connect().then(ok => { if (ok && !$('shop').hidden && tab === 'vangstboek') book(); });
let shot = 0;
function load(t: number) {
  const p = view!.prepare(); $('bar').style.width = `${(p * 0.8 + (shot / SHOTS.length) * 0.2) * 100}%`;
  if (p < 1) { requestAnimationFrame(load); return; }
  if (shot < SHOTS.length) { const [id, w, h] = SHOTS[shot++], src = view!.photo(id, w, h); photos[id] = src; document.querySelectorAll<HTMLImageElement>(`img[data-ph="${id}"]`).forEach(i => { i.src = src; }); requestAnimationFrame(load); return; }
  $('load').hidden = true; $('start').hidden = false; mood.last = view!.scene.id; mood.place = place.id; saveMood(); showPlace(); startCards(); last = t; frame(t); if (justSwitched()) shop('profiel');
}
try { view = new View(cv, opening()); requestAnimationFrame(load); }
catch (e) { $('loadmsg').textContent = 'Het 3D-beeld kon niet starten op dit toestel.'; console.error(e); }
