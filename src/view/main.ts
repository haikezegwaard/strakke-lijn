import { DT, Game, kg, type Cause, type Stand } from '../sim/game.ts';
import { LURES } from '../sim/lures.ts';
import { ITEMS, LEVELS, blocked, buy, has, levelOf, openQuests, QUESTS, revive, settle, start as newCareer, stockOf, tackleOf, type Career, type Item, type News } from '../sim/career.ts';
import { BANK, Pond, depth, shore } from '../sim/pond.ts';
import { Boat } from '../sim/boat.ts';
import { clamp } from '../sim/rng.ts';
import { Gaze } from './gaze.ts';
import { View, type Product } from './view.ts';
import { drawing } from './art.ts';
import { click, coin, lineSounds, splash, swish, wake } from './sound.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $<HTMLCanvasElement>('view'), drag = $<HTMLInputElement>('drag');
const HEAD: Record<Cause, string> = {
  geland: 'Geland!', lijnbreuk: 'Lijnbreuk', slap: 'Los geschud', uitgescheurd: 'Haak uitgescheurd',
  plant: 'Stuk op de planten', doorgebeten: 'Doorgebeten', 'te-laat': 'Te laat', 'geen-interesse': 'Geen beet', geweigerd: 'Hij draaide af',
};
interface Hot { snapshot?(f: () => unknown): void; ready?(f: (d: { career?: unknown }) => void): void }
const hot = (globalThis as unknown as { claude?: { hot?: Hot } }).claude?.hot;
const seed = () => Math.floor(Math.random() * 2 ** 31);

// De stand wordt op dit toestel bewaard; lukt dat niet, dan speel je gewoon door
const KEY = 'strakke-lijn';
const load0 = (): Career => { try { return revive(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return newCareer(); } };
let career = load0();
function keep(c: Career) { career = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* alleen deze sessie */ } }
let view: View | null = null, bait = LURES[0];
/** Foto's van de echte 3D-modellen, gemaakt tijdens het laden. */
const SHOTS: [Product, number, number][] = [['spinner', 220, 160], ['lepel', 220, 160], ['plug', 220, 160], ['shad', 220, 160], ['staal', 220, 160], ['lijn', 220, 160], ['molen', 280, 200], ['boot', 320, 220], ['anker', 220, 160], ['diepte', 220, 160], ['riem', 260, 120], ['snoek', 640, 180]];
const photos: Partial<Record<Product, string>> = {};
function photo(id: Product): HTMLImageElement { const i = document.createElement('img'); i.alt = ''; i.dataset.ph = id; if (photos[id]) i.src = photos[id]!; return i; }
const priceOf = (id: string) => ITEMS.find(i => i.id === id || i.lure === id)?.price ?? 0;
const pond = new Pond(seed()), boat = new Boat(BANK.x - 4.9, BANK.z + 6, 0.35), stand: Stand = { x: BANK.x, z: BANK.z, boat: false };
let game = new Game(seed(), bait, pond, stand, tackleOf(career));
/** `look` is de gekozen richting; `sail` = aan de riemen in plaats van de hengel. */
let look = 0, sail = false, aimed = false, under = false, charge = 0, charging = false, acc = 0, last = 0, clock = 0, crank = 0, wasPhase = game.phase, wasY = 1, playing = false;
const held = { reel: false, rod: false, left: false, right: false, ahead: false };
type Hold = keyof typeof held;
const wasWet = [false, false], gaze = new Gaze();
/** Draait het lichaam mee? Alleen als je met de hengel klaarstaat. */
const body = () => game.phase === 'klaar' && !sail;
/** Ligt er water in de kijkrichting? */
const overWater = () => shore(stand.x + Math.sin(look) * 6, stand.z + Math.cos(look) * 6) > 0.5;

function seat() { if (stand.boat) { stand.x = boat.x - Math.sin(boat.yaw) * 0.35; stand.z = boat.z - Math.cos(boat.yaw) * 0.35; } else { stand.x = BANK.x; stand.z = BANK.z; } }
function release() { for (const k of Object.keys(held) as Hold[]) held[k] = false; charging = false; document.querySelectorAll('button.on').forEach(b => b.classList.remove('on')); }
function fresh() { view?.fit(has(career, 'molen'), has(career, 'lijn')); if (!stockOf(career, bait.id)) bait = LURES[0]; game = new Game(seed(), bait, pond, stand, tackleOf(career)); showLures(); showDrag(); wasPhase = game.phase; charge = 0; view?.reset(); release(); }
/** Kies kant of boot. De boot ligt vlak bij de visplek afgemeerd en blijft liggen waar je hem achterlaat. */
function go(toBoat: boolean) {
  if (toBoat && !has(career, 'boot')) { shop('winkel', 'boot'); return; }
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
  if (!$('shop').hidden) { if (e.key === 'Escape') closeShop(); return; }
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
  const b = document.createElement('button'); b.id = `aas-${l.id}`; b.append(photo(l.id), document.createElement('em'));
  b.addEventListener('click', () => { if (!stockOf(career, l.id)) { shop('winkel', l.id); return; } bait = game.bait = l; aimed = true; showLures(); }); $('lures').append(b);
}
function showLures() {
  for (const l of LURES) {
    const n = stockOf(career, l.id), b = $(`aas-${l.id}`), e = b.querySelector('em')!; b.setAttribute('aria-pressed', String(l === bait)); b.classList.toggle('none', !n);
    b.setAttribute('aria-label', n ? `${l.name}, ${n === Infinity ? 'altijd gratis' : `${n} in je koffer`}` : `${l.name}, te koop voor ${priceOf(l.id)} euro`);
    if (n) e.textContent = n === Infinity ? '∞' : String(n); else { const c = document.createElement('i'); c.className = 'coin'; e.replaceChildren(c, String(priceOf(l.id))); }
  }
}
const turnOf = (v: number) => ((v - 3) / 52) * 270 - 135;
function showDrag() {
  const v = drag.valueAsNumber; $('dragv').textContent = kg(v); $('knobface').style.transform = `rotate(${turnOf(v)}deg)`; drag.setAttribute('aria-valuetext', `${kg(v)} kilo`);
  $('mark').setAttribute('transform', `rotate(${clamp(v / game.tackle.breakN, 0, 1) * 360} 62 62)`);
}
$('teeth').setAttribute('d', Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2, q = i % 4 < 2 ? 42.5 : 38.5; return `${i ? 'L' : 'M'}${(44 + q * Math.sin(a)).toFixed(1)} ${(44 - q * Math.cos(a)).toFixed(1)}`; }).join('') + 'Z');
{ // Slipknop: draai hem, of sleep omhoog en omlaag
  const k = $('knob'); let id = -1, x = 0, y = 0, val = 0;
  k.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; x = e.clientX; y = e.clientY; val = drag.valueAsNumber; k.setPointerCapture(id); });
  k.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return; const q = k.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + 44, near = Math.hypot(e.clientX - cx, e.clientY - cy) < 62;
    if (near) { const d = Math.atan2(e.clientY - cy, e.clientX - cx) - Math.atan2(y - cy, x - cx); val += (Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI) * (52 / 270); } else val += (y - e.clientY + (e.clientX - x)) * 0.16;
    x = e.clientX; y = e.clientY; val = clamp(val, 3, 55); const was = drag.valueAsNumber; drag.valueAsNumber = Math.round(val); if (drag.valueAsNumber !== was) { showDrag(); click(); }
  });
  for (const n of ['pointerup', 'pointercancel'] as const) k.addEventListener(n, e => { if (e.pointerId === id) id = -1; });
}
drag.addEventListener('input', showDrag);
$('uw').addEventListener('click', () => { under = !under; $('uw').setAttribute('aria-pressed', String(under)); $('uw').querySelector('use')!.setAttribute('href', under ? '#i-sun' : '#i-dive'); $('uw').lastElementChild!.textContent = under ? 'Boven water' : 'Onder water'; });
$('place').addEventListener('click', () => go(false));
$('swap2').addEventListener('click', () => { if (stand.boat) $('swap').click(); else go(true); });
$('swap').addEventListener('click', () => { sail = !sail; release(); look = boat.yaw; if (view) view.yaw = sail ? boat.yaw : view.yaw; });
$('anchor').addEventListener('click', () => { if (boat.anchor) boat.anchor = null; else { boat.anchor = { x: boat.x, z: boat.z }; pond.disturb(boat.x, boat.z, 1, 1); view?.splash(boat.x + Math.sin(boat.yaw) * 1.9, boat.z + Math.cos(boat.yaw) * 1.9, 0.5); splash(0.4); } });
// Een duim die nog op Inhalen lag mag het resultaat niet wegtikken: alleen tikken die hier beginnen tellen
let onEnd = false;

$('end').addEventListener('pointerdown', () => { onEnd = true; });
$('end').addEventListener('click', e => { if (!onEnd && e.detail) e.stopPropagation(); }, true);
$('again').addEventListener('click', () => { if (game.result?.cause === 'geland') pond.replace(game.who); pond.mix(); look = view?.yaw ?? look; fresh(); $('end').hidden = true; });
$('bank').addEventListener('click', () => { wake(); go(false); });
$('boat').addEventListener('click', () => { wake(); go(true); });
$('money').addEventListener('click', () => shop('winkel')); $('spend').addEventListener('click', () => shop('winkel')); $('close').addEventListener('click', closeShop);

function say(): string {
  const g = game;
  if (sail) return boat.anchor ? 'Het anker ligt uit: haal het eerst op' : boat.speed < 0.15 && !held.ahead ? aimed ? 'Roei naar een stek en laat je het laatste stuk drijven' : 'Sleep om rond te kijken' : '';
  if (g.phase === 'klaar') return view?.throwing ? '' : charging ? 'Loslaten om te werpen' : !overWater() ? 'Draai naar het water om te werpen' : aimed ? bait.name : 'Sleep om te richten';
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
  const r = game.result; if (!r) return; const won = r.cause === 'geland', cm = Math.round(r.length);
  text('head', HEAD[r.cause]); text('tip', won ? '' : r.tip); show('tip', !won); show('mat', won); show('size', won);
  const { career: next, news } = settle(career, { result: r, lure: bait.id, boat: stand.boat, day: today() }), lure = bait.id; keep(next); showLures();
  if (won) { const p = $<HTMLImageElement>('catch'), w = `${(cm / RULE) * 100}%`; p.src = photos.snoek ?? ''; p.style.width = '0'; setTimeout(() => { p.style.width = w; }, 60); $('size').replaceChildren(`${cm} cm`, el('small', `${r.mass.toFixed(1).replace('.', ',')} kg`)); }
  const chip = (n: News): HTMLElement => {
    if (n.kind === 'pay') return el('li', '', 'pay', sum(n.amount, '+'));
    if (n.kind === 'quest') { const q = QUESTS.find(k => k.text === n.text); return el('li', '', 'quest-done', ...(q ? [photo(q.art)] : []), el('span', n.text), sum(n.amount, '+')); }
    if (n.kind === 'lost') return el('li', n.text, 'lost', photo(lure)); if (n.kind === 'first') return el('li', '', '', photo(lure), el('span', n.text));
    return el('li', '', '', icon(n.kind === 'level' ? 'bag' : 'star'), el('span', n.kind === 'level' ? `${n.text}: nieuw in de winkel` : n.text));
  };
  $('log').replaceChildren(...news.map((n, i) => { const c = chip(n); c.style.animationDelay = `${0.35 + i * 0.22}s`; return c; })); $('log').hidden = !news.length; if (won) setTimeout(coin, 380);
  onEnd = false; $('end').hidden = false; $('told').scrollTop = 0;
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function el(tag: string, txt = '', cls = '', ...kids: Node[]) { const e = document.createElement(tag); if (txt) e.textContent = txt; if (cls) e.className = cls; e.append(...kids); return e; }
function icon(id: string) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', 'ic'); u.setAttribute('href', `#i-${id}`); s.append(u); return s; }
const sum = (n: number, plus = '') => el('span', '', 'sum', document.createTextNode(plus), el('i', '', 'coin'), document.createTextNode(String(n)));
/** Meetlint van 0 tot 115 cm. */
const RULE = 115;
function ruler(svg: SVGElement) {
  let d = ''; for (let i = 0; i <= RULE; i += 1) d += `M${i} 100v${i % 10 ? (i % 5 ? -9 : -15) : -24}`;
  svg.setAttribute('viewBox', `0 0 ${RULE} 100`); svg.setAttribute('preserveAspectRatio', 'none'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); p.setAttribute('stroke', '#5a3a06'); p.setAttribute('stroke-width', '1.4'); p.setAttribute('vector-effect', 'non-scaling-stroke'); svg.replaceChildren(p); return svg;
}
ruler(document.querySelector('.ruler')!);

// Hengelsportzaak: één product op de toonbank, de rest op de plank eronder
type Tab = 'winkel' | 'opdrachten' | 'vangstboek';
const TABS: Tab[] = ['winkel', 'opdrachten', 'vangstboek'];
let tab: Tab = 'winkel', item: Item = ITEMS[0], sure = false;
for (const t of TABS) $(`tab-${t}`).addEventListener('click', () => shop(t));
for (const i of ITEMS) { const b = el('button', '', '', photo(i.id as Product), el('em')); b.id = `plank-${i.id}`; b.addEventListener('click', () => { click(); item = i; showShop(); b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }); $('shelf').append(b); }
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
  if (sell) counter(); else if (tab === 'opdrachten') quests(); else book();
}
function counter() {
  for (const i of ITEMS) {
    const b = $(`plank-${i.id}`), e = b.querySelector('em')!, n = i.lure ? stockOf(career, i.lure) : 0, own = !i.lure && has(career, i.id), far = !own && (levelOf(career) < i.level || !!(i.needs && !has(career, i.needs)));
    b.setAttribute('aria-pressed', String(i === item)); b.classList.toggle('far', far); b.setAttribute('aria-label', `${i.name}, ${own ? 'in bezit' : `${i.price} euro`}`); e.hidden = !(n || own || far); e.replaceChildren(own ? icon('check') : far ? icon('lock') : document.createTextNode(String(n)));
  }
  text('iname', item.name); text('itext', item.text); $('iart').innerHTML = drawing(item.id as Product, id => photos[id] ?? '');
  const b = $<HTMLButtonElement>('buy'), own = !item.lure && has(career, item.id), low = levelOf(career) < item.level, needs = item.needs && !has(career, item.needs); b.disabled = own || low || !!needs || career.money < item.price; b.className = own ? 'big mine' : 'big';
  if (own) b.replaceChildren(icon('check'), el('span', 'Van jou')); else if (low) b.replaceChildren(icon('lock'), el('span', LEVELS[item.level].name)); else if (needs) b.replaceChildren(icon('lock'), el('span', `Eerst de ${ITEMS.find(i => i.id === item.needs)!.name.toLowerCase()}`));
  else if (career.money < item.price) { const bar = el('i'); bar.style.width = `${(career.money / item.price) * 100}%`; const t = sum(item.price); t.prepend(`${career.money} van `); b.replaceChildren(bar, t); }
  else b.replaceChildren(el('span', 'Koop'), sum(item.price));
  b.setAttribute('aria-label', own ? `${item.name} is van jou` : `${item.name}: ${blocked(career, item) ?? `kopen voor ${item.price} euro`}`);
}
$('buy').addEventListener('click', () => {
  if (blocked(career, item)) return; keep(buy(career, item.id)); coin(); if (view) view.pop = 1; if (item.lure && game.phase === 'klaar') bait = game.bait = LURES.find(l => l.id === item.lure)!;
  $('burst').replaceChildren(...Array.from({ length: 12 }, (_, i) => { const c = el('i', '', 'coin'), a = (i / 12) * 6.28; c.style.setProperty('--x', `${Math.cos(a) * (70 + (i % 3) * 34)}px`); c.style.setProperty('--y', `${Math.sin(a) * 70 - 40}px`); return c; }));
  const p = $('purse'); p.classList.remove('hit'); void p.offsetWidth; p.classList.add('hit'); try { navigator.vibrate?.(30); } catch { /* niet beschikbaar */ } showLures(); showShop();
});
{ // Draai het product met je vinger
  const st = $('stage'); let id = -1, x = 0, t = 0;
  st.addEventListener('pointerdown', e => { id = e.pointerId; x = e.clientX; t = e.timeStamp; st.setPointerCapture(id); });
  st.addEventListener('pointermove', e => { if (e.pointerId !== id || !view) return; const d = (x - e.clientX) * 0.012; view.spin += d; view.spinV = d / Math.max((e.timeStamp - t) / 1000, 0.008) * 0.6; x = e.clientX; t = e.timeStamp; });
  for (const n of ['pointerup', 'pointercancel'] as const) st.addEventListener(n, () => { id = -1; });
}
function quests() {
  const open = openQuests(career);
  $('page').replaceChildren(...open.map(q => { const d = el('div', '', '', document.createTextNode(q.text)); if (q.id === 'drie') d.append(el('div', '', 'pips', ...[0, 1, 2].map(i => el('i', '', i < career.streak ? 'hit' : '')))); return el('div', '', 'quest', photo(q.art), d, sum(q.pay)); }),
    el('div', '', 'stamps', ...QUESTS.map((q, i) => { const hit = career.done.includes(q.id), e = el('i', '', hit ? 'hit' : '', ...(hit ? [photo(q.art)] : [])); e.style.setProperty('--r', `${((i * 37) % 24) - 12}deg`); e.title = q.text; return e; })));
}
function book() {
  const top = Math.max(0, ...career.catches.map(c => c.cm)), date = (d: string) => { const [y, m, k] = d.split('-').map(Number); return y ? new Date(y, m - 1, k).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) : ''; };
  const wipe = el('button', sure ? 'Ja, wis alles' : 'Opnieuw beginnen'); wipe.id = 'wipe'; wipe.addEventListener('click', () => { if (!sure) { sure = true; book(); return; } keep(newCareer()); sure = false; bait = LURES[0]; if (stand.boat) go(false); shop('winkel', 'lepel'); });
  $('page').replaceChildren(...(career.catches.length ? career.catches.map(c => {
    const p = photo('snoek'), b = photo(c.lure), n = el('b', `${c.cm} cm`); p.className = 'pike'; p.style.width = `${(c.cm / RULE) * 100}%`; b.className = 'bait'; if (c.cm === top) n.append(icon('star'));
    return el('div', '', 'fish', ruler(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), p, b, n, el('span', `${String(c.kg).replace('.', ',')} kg, ${date(c.day)}`));
  }) : [el('div', '', 'none-yet', photo('snoek'), el('b', 'Hier komt je eerste snoek'))]), ...(career.total || career.money ? [wipe] : []));
}
/** Keuze op het beginscherm: de boot is een silhouet zolang je hem niet hebt. */
function startCards() { const own = has(career, 'boot'); $('boat').classList.toggle('shut', !own); $('boatcap').replaceChildren(own ? 'Met de boot' : sum(ITEMS.find(i => i.id === 'boot')!.price)); }

const show = (id: string, on: boolean) => { const e = $(id); if (e.hidden === on) e.hidden = !on; };
const text = (id: string, t: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
function frame(ms: number) {
  requestAnimationFrame(frame);
  const dt = Math.min((ms - last) / 1000, 0.05); last = ms; clock += dt;
  if (!$('shop').hidden) { // de plas staat stil zolang je in de winkel bent
    const q = tab === 'winkel' ? $('stage').getBoundingClientRect() : { left: 0, width: cv.clientWidth, top: -cv.clientHeight * 0.9, height: 0 };
    view!.drawShop(item.id as Product, clock, dt, ((q.left + q.width / 2) / cv.clientWidth) * 2 - 1, 1 - ((q.top + q.height * 0.52) / cv.clientHeight) * 2); return;
  }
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

  const ready = game.phase === 'klaar', busy = charging || view!.throwing, calm = playing && ready && !busy, own = has(career, 'boot');
  show('ctl', playing && !!$('end').hidden); show('uw', playing && (game.phase === 'binnenvissen' || game.phase === 'aanbeet')); show('place', calm && stand.boat); show('anchor', calm && stand.boat && has(career, 'anker')); text('anchorcap', boat.anchor ? 'Ophalen' : 'Anker uit');
  show('lures', calm && !sail); show('fishing', !sail); show('rowing', sail); show('moor', sail); show('money', ready && !busy); show('swap2', ready && !busy); show('rod', !ready); show('knob', !ready); text('cash', String(career.money));
  $('fishing').style.justifyContent = busy ? 'center' : ''; const side = stand.boat ? 'riem' : 'boot', cap = stand.boat ? 'Varen' : own ? 'Boot' : '';
  if ($('swap2').dataset.is !== side + own) { $('swap2').dataset.is = side + own; const p = photo(side); if (!stand.boat && !own) p.style.filter = 'brightness(0) opacity(.6)'; $('swapart').replaceChildren(p); $('swapcap').replaceChildren(cap || sum(priceOf('boot'))); $('swap2').setAttribute('aria-label', cap || 'Roeiboot bekijken in de winkel'); }
  view!.boatVisible = own; view!.under = under; if (charging) view!.charge = charge;
  view!.draw(game, boat, look, sail, gaze, clock, dt);

  // Grote knop: dobber om te werpen, molen om in te halen; de ring toont worpkracht of spanning
  const strain = clamp(ready ? charge * (busy ? 1 : 0) : game.phase === 'einde' ? 0 : game.tension / game.strength, 0, 1), rb = $('reel'), ring = $('ring');
  if (rb.className.includes('cast') !== ready) { rb.classList.toggle('cast', ready); rb.classList.toggle('wind', !ready); rb.setAttribute('aria-label', ready ? 'Werpen' : 'Inhalen'); }
  text('reelcap', busy ? '' : ready ? 'Werpen' : 'Inhalen'); ring.setAttribute('stroke-dasharray', `${(strain * 100).toFixed(1)} 100`); ring.style.opacity = strain > 0.01 ? '1' : '0'; ring.style.stroke = ready ? '#ffcf45' : strain > 0.75 ? '#ff3b22' : strain > 0.5 ? '#ff9a2f' : '#8fd6a8';
  $('mark').style.display = ready ? 'none' : ''; crank += game.winding * dt * 480; $('crank').style.transform = `rotate(${crank % 360}deg)`;
  text('dist', ready || game.phase === 'einde' ? '' : `${Math.round(game.reach(game.phase === 'dril' || game.phase === 'aanbeet' ? game.pos : game.lure))} m`);
  text('state', game.phase === 'dril' ? `${kg(game.tension)} kg` : stand.boat && ready && playing && has(career, 'diepte') ? `${depth(boat.x, boat.z).toFixed(1).replace('.', ',')} m diep` : '');
  text('say', playing ? say() : '');
}
function boot(d: { career?: unknown }) { if (d?.career) keep(revive(d.career)); hot?.snapshot?.(() => ({ career })); }
if (hot?.ready) hot.ready(boot); else boot({});
showDrag(); showLures();
let shot = 0;
function load(t: number) {
  const p = view!.prepare(); $('bar').style.width = `${(p * 0.8 + (shot / SHOTS.length) * 0.2) * 100}%`;
  if (p < 1) { requestAnimationFrame(load); return; }
  if (shot < SHOTS.length) { const [id, w, h] = SHOTS[shot++], src = view!.photo(id, w, h); photos[id] = src; document.querySelectorAll<HTMLImageElement>(`img[data-ph="${id}"]`).forEach(i => { i.src = src; }); requestAnimationFrame(load); return; }
  $('load').hidden = true; $('start').hidden = false; startCards(); last = t; frame(t);
}
try { view = new View(cv); requestAnimationFrame(load); }
catch (e) { $('loadmsg').textContent = 'Het 3D-beeld kon niet starten op dit toestel.'; console.error(e); }
