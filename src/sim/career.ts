/** Loopbaan: geld, ervaring, uitrusting en opdrachten. Alle bedragen zijn startwaarden. */
import type { Result } from './game.ts';
import { ALL_BAIT, BAITS, GROUND, isBait, isGround, type Lure } from './lures.ts';
import { NAMES, whiteOf, WHITES, type SpeciesId } from './white.ts';
import { isBig } from './big.ts';
import { BAITCASTER, CARP, CATFISH, RODS, SPINNING, type RodId, type Tackle } from './tackle.ts';
import { clamp } from './rng.ts';
import { PLACES, type PlaceId } from './places.ts';
import { COUNTS, DAY_BONUS, FIND_STEP, GRADES, LEGENDS, MEDALS, chance, countPay, dailies, gradeOf, learn, levelPay, medalPay, rowBonus } from './rewards.ts';

export type LureId = Lure['id'];
export type StockId = LureId | 'lokvoer';
export interface Catch { fish: SpeciesId; cm: number; kg: number; lure: LureId; boat: boolean; day: string }
export interface Career {
  v: 1; name: string; money: number; xp: number;
  /** Eenmalige aankopen. */
  owned: string[];
  /** Voorraad: porties aas, kunstaas en lokvoer. Alles raakt op. */
  stock: Partial<Record<StockId, number>>;
  /** Versie van de koffer, om oude standen om te zetten. */ kit: 2;
  done: string[]; streak: number; total: number; lost: number;
  best: Partial<Record<LureId, number>>;
  /** Grootste per vissoort in cm. */
  top: Partial<Record<SpeciesId, number>>; catches: Catch[];
  /** Aantal per soort, gevangen legendes, en hoe goed het je afgaat (-1..1). */
  count: Partial<Record<SpeciesId, number>>; legends: string[]; skill: number;
  /** Pogingen sinds de laatste mooie vis, vondst en legende. */
  dry: { big: number; find: number; legend: number };
  /** Dagopdrachten van vandaag, met voortgang; `days` is het aantal dagen dat je alles haalde. */
  daily: { day: string; prog: number[] }; days: number;
}
export const start = (): Career => ({ v: 1, name: '', money: 0, xp: 0, owned: [], stock: { maden: 20 }, kit: 2, done: [], streak: 0, total: 0, lost: 0, best: {}, top: {}, catches: [], count: {}, legends: [], skill: 0, dry: { big: 0, find: 0, legend: 0 }, daily: { day: '', prog: [0, 0, 0] }, days: 0 });

export const LEVELS = [{ name: 'Beginner', xp: 0 }, { name: 'Oevervisser', xp: 60 }, { name: 'Stekkenkenner', xp: 200 }, { name: 'Schipper', xp: 420 }, { name: 'Specialist', xp: 800 }, { name: 'Vaste gast', xp: 1300 }, { name: 'Viskenner', xp: 1950 }, { name: 'Gids', xp: 2800 }, { name: 'Meestervisser', xp: 3900 }, { name: 'Oude rot', xp: 5300 }, { name: 'Legende van de polder', xp: 7200 }];
export const levelOf = (c: Career) => { let n = 0; LEVELS.forEach((l, i) => { if (c.xp >= l.xp) n = i; }); return n; };

/** Stekken die je al ontdekt hebt. */
export const openPlaces = (c: Career): PlaceId[] => PLACES.filter(p => p.level <= levelOf(c)).map(p => p.id);

export interface Item { id: string; name: string; text: string; price: number; level: number; /** Voorraad per aankoop; zonder `pack` koop je het één keer. */ pack?: number; needs?: string }
export const ITEMS: Item[] = [
  { id: 'maden', pack: 20, name: 'Doosje maden', text: 'Twintig porties. Alle witvis lust ze.', price: 2, level: 0 },
  { id: 'brood', pack: 12, name: 'Brood', text: 'Zakt langzaam: voor rietvoorn hoog in het water.', price: 3, level: 0 },
  { id: 'mais', pack: 15, name: 'Blik mais', text: 'Vijftien porties voor grotere voorn en brasem.', price: 4, level: 0 },
  { id: 'worm', pack: 10, name: 'Bakje wormen', text: 'Tien stuks. Baars kan er niet afblijven.', price: 5, level: 0 },
  { id: 'lokvoer', pack: 3, name: 'Lokvoer', text: 'Drie ballen. Lokt minutenlang meer en grotere vis.', price: 6, level: 0 },
  { id: 'carbon', name: 'Carbon stok', text: 'Twee meter langer: dieper water en grotere vis.', price: 45, level: 0 },
  { id: 'elastiek', name: 'Topelastiek', text: 'Vangt klappen op: je haaklijn houdt bijna de helft meer.', price: 30, level: 0 },
  { id: 'werphengel', name: 'Werphengel', text: 'Met molen en drie spinners, op snoek.', price: 100, level: 0, needs: 'carbon' },
  { id: 'spinner', pack: 1, name: 'Spinner', text: 'Draait en flitst. Goed om mee te beginnen.', price: 8, level: 0, needs: 'werphengel' },
  { id: 'baarsshad', pack: 1, name: 'Baarsshad', text: 'Klein en zacht. Laat hem huppelen: baars en snoekbaars!', price: 6, level: 0, needs: 'werphengel' },
  { id: 'lepel', pack: 1, name: 'Lepel', text: 'Werpt het verst en schommelt als hij zakt.', price: 15, level: 0, needs: 'werphengel' },
  { id: 'shad', pack: 1, name: 'Shad', text: 'Voor langs de bodem, vooral voor grotere snoek.', price: 18, level: 0, needs: 'werphengel' },
  { id: 'plug', pack: 1, name: 'Plug', text: 'Duikt bij het inhalen en blijft boven de planten.', price: 25, level: 0, needs: 'werphengel' },
  { id: 'kikker', pack: 1, name: 'Kikker', text: 'Zwemt over de planten en loopt nooit vast.', price: 22, level: 1, needs: 'werphengel' },
  { id: 'schepnet', name: 'Schepnet', text: 'Schep een vis die nog niet helemaal moe is.', price: 35, level: 1 },
  { id: 'staal', name: 'Stalen onderlijn', text: 'Een grote snoek kan hem niet doorbijten.', price: 40, level: 1, needs: 'werphengel' },
  { id: 'lijn', name: 'Sterkere lijn', text: 'Breekt bij 8,7 in plaats van 6,1 kg.', price: 45, level: 1, needs: 'werphengel' },
  { id: 'bril', name: 'Polaroidbril', text: 'Haalt de spiegeling weg: je kijkt in het water.', price: 55, level: 1 },
  { id: 'molen', name: 'Soepele molen', text: 'Slip zonder schokken, en hij haalt sneller binnen.', price: 85, level: 1, needs: 'werphengel' },
  { id: 'swimbait', pack: 1, name: 'Swimbait', text: 'Geleed visje dat echt zwemt. Haal rustig in.', price: 30, level: 1, needs: 'werphengel' },
  { id: 'karperhengel', name: 'Karperhengel', text: 'Lang en zacht, met beetmelder en 12 boilies.', price: 160, level: 1, needs: 'werphengel' },
  { id: 'boilie', pack: 12, name: 'Zak boilies', text: 'Harde aasballen die alleen een karper eet.', price: 9, level: 1, needs: 'karperhengel' },
  { id: 'baitcaster', name: 'Baitcaster', text: 'Rem met je duim en leg je aas precies neer.', price: 240, level: 2, needs: 'werphengel' },
  { id: 'glide', pack: 1, name: 'Glidebait', text: 'Zwenkt breed heen en weer. Alleen op de baitcaster.', price: 42, level: 2, needs: 'baitcaster' },
  { id: 'jerk', pack: 1, name: 'Jerkbait', text: 'Zwaar hout voor de metersnoek. Alleen op de baitcaster.', price: 38, level: 2, needs: 'baitcaster' },
  { id: 'boot', name: 'Roeiboot', text: 'Roei zelf naar de beste stekken op de plas.', price: 600, level: 2 },
  { id: 'meervalhengel', name: 'Meervalhengel', text: 'Loeisterk, met 6 trossen wormen. Alleen vanaf de boot.', price: 280, level: 2, needs: 'boot' },
  { id: 'tros', pack: 6, name: 'Trossen wormen', text: 'Dikke bossen dauwwormen voor meerval.', price: 10, level: 2, needs: 'meervalhengel' },
  { id: 'anker', name: 'Anker', text: 'Blijf op je stek liggen, ook met wind.', price: 70, level: 2, needs: 'boot' },
  { id: 'diepte', name: 'Dieptemeter', text: 'Toont de diepte onder de boot.', price: 90, level: 2, needs: 'boot' },
];
export const has = (c: Career, id: string) => c.owned.includes(id);
export const stockOf = (c: Career, id: StockId) => c.stock[id] ?? 0;
/** Eén portie of stuk minder. Is al je aas voor de stok op en ben je blut, dan geeft de visclub een handje maden. */
export function spend(c: Career, id: StockId): Career { const d = { ...c, stock: { ...c.stock, [id]: Math.max(0, stockOf(c, id) - 1) } }; return BAITS.some(b => stockOf(d, b.id)) || d.money >= 2 ? d : { ...d, stock: { ...d.stock, maden: GIFT } }; }
export const GIFT = 8;
/** Je kunt altijd vissen: zonder aas en zonder geld krijg je een handje maden. */
export const relief = (c: Career): Career => (c.money >= 2 || BAITS.some(b => stockOf(c, b.id)) ? c : { ...c, stock: { ...c.stock, maden: GIFT } });

/** Waarom iets niet te koop is, of null als het kan. */
export function blocked(c: Career, item: Item): string | null {
  if (!item.pack && has(c, item.id)) return 'In bezit';
  if (levelOf(c) < item.level) return `Vanaf ${LEVELS[item.level].name}`;
  if (item.needs && !has(c, item.needs)) return `Eerst de ${ITEMS.find(i => i.id === item.needs)!.name.toLowerCase()}`;
  return c.money < item.price ? `Nog €${item.price - c.money}` : null;
}
export function buy(c: Career, id: string): Career {
  const item = ITEMS.find(i => i.id === id); if (!item || blocked(c, item)) return c;
  const d = { ...c, money: c.money - item.price }, more = (k: StockId, n: number) => ({ ...c.stock, [k]: stockOf(c, k) + n });
  return item.pack ? { ...d, stock: more(id as StockId, item.pack) } : { ...d, owned: [...c.owned, id], stock: id === 'werphengel' ? more('spinner', 3) : id === 'karperhengel' ? more('boilie', 12) : id === 'meervalhengel' ? more('tros', 6) : c.stock };
}
/** Vergoeding voor witvis: een kleine voorn brengt twee euro op, een grote brasem ruim tien. */
export const rewardWhite = (cm: number) => Math.round(1 + 3.2 * Math.pow(cm / 25, 1.9));
/** Hengels die je hebt, van eerste tot beste. */
export const rodsOf = (c: Career): RodId[] => RODS.filter(r => r === 'bamboe' || has(c, r));
export const tackleOf = (c: Career, rod: RodId = 'werphengel'): Tackle => rod === 'karperhengel' || rod === 'meervalhengel' ? { ...(rod === 'karperhengel' ? CARP : CATFISH), net: has(c, 'schepnet') } : rod === 'baitcaster' ? { ...BAITCASTER, steel: has(c, 'staal'), net: has(c, 'schepnet') } : ({
  ...SPINNING, net: has(c, 'schepnet'), steel: has(c, 'staal'), breakN: has(c, 'lijn') ? 85 : SPINNING.breakN,
  ...(has(c, 'molen') ? { stick: 1.03, reelSpeed: 2.3, reelStallN: 44 } : {}),
});

/** Vergoeding van de visclub voor meten, fotograferen en terugzetten. */
export const reward = (cm: number) => Math.round(6 + 44 * Math.pow(clamp((cm - 45) / 55, 0, 1.3), 2.1));

/** Karper en meerval leveren meer op; een grote meerval is de hoofdprijs. */
export const rewardBig = (fish: SpeciesId, cm: number) => Math.round(fish === 'karper' ? 8 + 34 * Math.pow(clamp((cm - 42) / 48, 0, 1.3), 1.8) : 18 + 90 * Math.pow(clamp((cm - 72) / 128, 0, 1.2), 1.7));

/** Snoekbaars en roofblei: kleiner dan snoek, maar lastiger te verleiden. */
export const rewardChase = (cm: number) => Math.round(6 + 30 * Math.pow(clamp((cm - 34) / 42, 0, 1.4), 1.9));

interface Outcome { result: Result; rod?: RodId; lure: LureId; boat: boolean; day: string; place?: PlaceId; /** Toeval, voor vondsten. */ rnd?: () => number }
export interface Quest { id: string; text: string; art: SpeciesId | 'mais' | 'baitcaster' | 'lepel' | 'plug' | 'shad' | 'kikker' | 'jerk' | 'brood' | 'baarsshad' | 'swimbait' | 'glide' | 'karperhengel' | 'meervalhengel' | 'molen' | 'boot'; pay: number; needs?: string; pole?: boolean; met: (o: Outcome, c: Career) => boolean }
const pike = (o: Outcome) => o.result.species === 'snoek', lured = (o: Outcome) => !isBait(o.lure) && !isGround(o.lure);
const kinds = (c: Career) => WHITES.filter(w => c.top[w.id]).length;
export const QUESTS: Quest[] = [
  { id: 'witvis', art: 'blankvoorn', text: 'Vang je eerste witvis', pay: 5, pole: true, met: () => true },
  { id: 'mais', art: 'mais', text: 'Vang een vis op mais', pay: 8, pole: true, met: o => o.lure === 'mais' },
  { id: 'soorten', art: 'rietvoorn', text: 'Vang drie verschillende soorten', pay: 12, pole: true, met: (_o, c) => kinds(c) >= 3 },
  { id: 'brood', art: 'brood', text: 'Vang een rietvoorn op brood', pay: 8, pole: true, met: o => o.lure === 'brood' && o.result.species === 'rietvoorn' },
  { id: 'baars', art: 'baars', text: 'Vang een baars', pay: 8, pole: true, met: o => o.result.species === 'baars' },
  { id: 'brasem', art: 'brasem', text: 'Vang een brasem van 35 cm of meer', pay: 15, pole: true, met: o => o.result.species === 'brasem' && o.result.length >= 35 },
  { id: 'eerste', art: 'snoek', text: 'Vang je eerste snoek', pay: 15, met: pike },
  { id: 'lepel', art: 'lepel', text: 'Vang een snoek op de lepel', pay: 20, met: o => pike(o) && o.lure === 'lepel' },
  { id: 'jager', art: 'baarsshad', text: 'Vang een baars op kunstaas', pay: 15, met: o => lured(o) && o.result.species === 'baars' },
  { id: 'snoekbaars', art: 'snoekbaars', text: 'Vang je eerste snoekbaars', pay: 25, met: o => o.result.species === 'snoekbaars' },
  { id: 'roofblei', art: 'roofblei', text: 'Vang je eerste roofblei', pay: 30, met: o => o.result.species === 'roofblei' },
  { id: 'slip', art: 'molen', text: 'Land een snoek met de slip steeds onder 1 kg', pay: 30, met: o => pike(o) && o.result.maxDrag < 9.81 },
  { id: 'plug', art: 'plug', text: 'Vang een snoek op de plug', pay: 25, met: o => pike(o) && o.lure === 'plug' },
  { id: 'tachtig', art: 'snoek', text: 'Vang een snoek van 80 cm of meer', pay: 40, met: o => pike(o) && o.result.length >= 80 },
  { id: 'drie', art: 'snoek', text: 'Land drie snoeken achter elkaar', pay: 40, met: (o, c) => pike(o) && c.streak >= 3 },
  { id: 'shad', art: 'shad', text: 'Vang een snoek op de shad', pay: 25, met: o => pike(o) && o.lure === 'shad' },
  { id: 'kikker', art: 'kikker', text: 'Vang een snoek op de kikker', pay: 30, met: o => pike(o) && o.lure === 'kikker' },
  { id: 'karper', art: 'karper', text: 'Vang je eerste karper', pay: 25, needs: 'karperhengel', met: o => o.result.species === 'karper' },
  { id: 'swimbait', art: 'swimbait', text: 'Vang een vis op de swimbait', pay: 30, needs: 'swimbait', met: o => o.lure === 'swimbait' },
  { id: 'sprong', art: 'snoek', text: 'Land een snoek die is gesprongen', pay: 30, met: o => pike(o) && o.result.jumps > 0 },
  { id: 'boot', art: 'boot', text: 'Vang een snoek vanuit de boot', pay: 40, needs: 'boot', met: o => pike(o) && o.boat },
  { id: 'duim', art: 'baitcaster', text: 'Vang een snoek met de baitcaster', pay: 40, needs: 'baitcaster', met: o => pike(o) && o.rod === 'baitcaster' },
  { id: 'jerk', art: 'jerk', text: 'Vang een snoek op de jerkbait', pay: 40, needs: 'baitcaster', met: o => pike(o) && o.lure === 'jerk' },
  { id: 'glide', art: 'glide', text: 'Vang een snoek op de glidebait', pay: 40, needs: 'baitcaster', met: o => pike(o) && o.lure === 'glide' },
  { id: 'karper75', art: 'karper', text: 'Vang een karper van 75 cm of meer', pay: 50, needs: 'karperhengel', met: o => o.result.species === 'karper' && o.result.length >= 75 },
  { id: 'meerval', art: 'meerval', text: 'Vang je eerste meerval', pay: 60, needs: 'meervalhengel', met: o => o.result.species === 'meerval' },
  { id: 'reus', art: 'meerval', text: 'Vang een meerval van anderhalve meter', pay: 150, needs: 'meervalhengel', met: o => o.result.species === 'meerval' && o.result.length >= 150 },
  { id: 'glasoog', art: 'snoekbaars', text: 'Vang een snoekbaars van 70 cm of meer', pay: 60, met: o => o.result.species === 'snoekbaars' && o.result.length >= 70 },
  { id: 'torpedo', art: 'roofblei', text: 'Vang een roofblei van 65 cm of meer', pay: 60, met: o => o.result.species === 'roofblei' && o.result.length >= 65 },
  { id: 'meter', art: 'snoek', text: 'Vang een snoek van een meter', pay: 100, met: o => pike(o) && o.result.length >= 100 },
];
/** Drie open opdrachten tegelijk; met werphengel twee voor snoek en één voor de stok. */
export function openQuests(c: Career): Quest[] {
  const open = QUESTS.filter(q => !c.done.includes(q.id) && (q.pole || has(c, 'werphengel')) && (!q.needs || has(c, q.needs) || (c.stock[q.needs as StockId] ?? 0) > 0)), cast = open.filter(q => !q.pole).sort((a, b) => Number(b.id === b.art) * Number(isBig(b.art as SpeciesId)) - Number(a.id === a.art) * Number(isBig(a.art as SpeciesId))) /* een nieuwe vissoort staat vooraan */, pole = open.filter(q => q.pole);
  const n = Math.min(cast.length, Math.max(2, 3 - pole.length)); return [...cast.slice(0, n), ...pole.slice(0, 3 - n)];
}

export type News = { kind: 'pay' | 'quest' | 'medal' | 'count' | 'daily' | 'find' | 'legend' | 'up'; amount: number; text: string } | { kind: 'record' | 'first' | 'lost' | 'level' | 'place' | 'gift'; text: string };
/** Wat je dagopdrachten vandaag zijn. */
export const todays = (c: Career, day: string) => dailies(day, { places: openPlaces(c), casting: has(c, 'werphengel'), level: levelOf(c), carp: has(c, 'karperhengel'), cat: has(c, 'meervalhengel') });
/** Medailles en aantallen die het dichtst bij zijn, voor het overzicht. */
export function goals(c: Career): { fish: SpeciesId; text: string; at: number; pay: number }[] {
  const out = (Object.keys(NAMES) as SpeciesId[]).filter(f => ((f !== 'snoek' && f !== 'snoekbaars' && f !== 'roofblei') || has(c, 'werphengel')) && (f !== 'karper' || has(c, 'karperhengel')) && (f !== 'meerval' || has(c, 'meervalhengel'))).map(fish => { const n = c.count[fish] ?? 0, g = COUNTS.find(k => k > n) ?? 0; return { fish, text: `${g} keer ${NAMES[fish].toLowerCase()}`, at: g ? n / g : 0, pay: countPay(g, fish) }; });
  return out.sort((a, b) => b.at - a.at).slice(0, 3);
}
/** Verwerkt een afgelopen worp. Geeft de nieuwe stand en wat er te melden is. */
export function settle(c0: Career, o: Outcome): { career: Career; news: News[] } {
  const c: Career = { ...c0, stock: { ...c0.stock }, best: { ...c0.best }, top: { ...c0.top }, done: [...c0.done], count: { ...c0.count }, dry: { ...c0.dry } }, news: News[] = [], before = levelOf(c0), { cause, length, mass } = o.result;
  if (cause === 'geland') {
    const cm = Math.round(length), fish = o.result.species, big = isBig(fish), chase = fish === 'snoekbaars' || fish === 'roofblei', white = fish !== 'snoek' && !big && !chase, record = c0.top[fish] ?? 0, grade = gradeOf(fish, cm), g = GRADES[grade], rnd = o.rnd ?? Math.random, give = (kind: 'quest' | 'medal' | 'count' | 'daily' | 'find' | 'legend', amount: number, text: string, xp = 0) => { c.money += amount; c.xp += xp; news.push({ kind, amount, text }); };
    c.total++; c.streak++; c.skill = learn(c0.skill, true); const row = rowBonus(c.streak), pay = Math.round((big ? rewardBig(fish, length) : chase ? rewardChase(length) : white ? rewardWhite(length) : reward(length)) * g.pay * row);
    c.money += pay; c.xp += (fish === 'meerval' ? 18 : white ? 3 : 10) + [0, 0, 2, 6, 15][grade]; news.push({ kind: 'pay', amount: pay, text: g.name || (c.streak > 2 ? `${c.streak} op rij` : 'Van de visclub') });
    const L = LEGENDS.find(l => l.id === o.result.legend); if (L && !c.legends.includes(L.id)) { c.legends = [...c.legends, L.id]; give('legend', L.pay, `${L.name} gevangen!`, 60); }
    if (!record) { c.xp += white ? 5 : 10; if (c0.total) news.push({ kind: 'first', text: `Je eerste ${NAMES[fish].toLowerCase()}` }); }
    else if (c0.best[o.lure] === undefined) { c.xp += white ? 2 : 15; if (c0.total) news.push({ kind: 'first', text: 'Eerste op dit aas' }); }
    if (record && cm > record) { c.xp += 10; news.push({ kind: 'record', text: `Grootste ${NAMES[fish].toLowerCase()} tot nu toe` }); }
    for (let k = gradeOf(fish, record) + 1; k <= grade; k++) if (record || k > 0) give('medal', medalPay(fish, k), `${NAMES[fish]} ${MEDALS[k - 1]}`, 4 * k);
    const n = (c.count[fish] = (c0.count[fish] ?? 0) + 1); if (COUNTS.includes(n)) give('count', countPay(n, fish), `${n} keer ${NAMES[fish].toLowerCase()}`, 10);
    c.best[o.lure] = Math.max(c0.best[o.lure] ?? 0, cm); c.top[fish] = Math.max(record, cm); c.catches = [{ fish, cm, kg: Math.round(mass * 100) / 100, lure: o.lure, boat: o.boat, day: o.day }, ...c0.catches].slice(0, 30);
    for (const q of openQuests(c0)) if (!!q.pole === isBait(o.lure) && q.met(o, c)) { c.done.push(q.id); give('quest', q.pay, q.text, white ? 8 : 20); }
    // Dagopdrachten
    if (o.day) {
      const list = todays(c0, o.day), prog = c0.daily.day === o.day ? [...c0.daily.prog] : [0, 0, 0], was = list.every((d, i) => prog[i] >= d.goal);
      list.forEach((d, i) => { if (prog[i] >= d.goal) return; prog[i] = d.id === 'rij' ? Math.min(c.streak, prog[i] + 1) : prog[i] + d.hit({ fish, cm, lure: o.lure, place: o.place ?? 'plas', streak: c.streak, paid: pay }); if (prog[i] >= d.goal) give('daily', d.pay, d.text, 10); });
      c.daily = { day: o.day, prog }; if (!was && list.every((d, i) => prog[i] >= d.goal)) { c.days++; c.stock.lokvoer = stockOf(c, 'lokvoer') + 1; give('daily', DAY_BONUS, 'Alle drie van vandaag, plus lokvoer', 15); }
    }
    // Vangnet en vondsten
    c.dry.big = grade >= 2 ? 0 : c0.dry.big + 1;
    if (rnd() < chance(FIND_STEP, c0.dry.find)) { c.dry.find = 0; const q = rnd(), lv = levelOf(c); if (q < 0.45) give('find', Math.round(2 + rnd() * (3 + 3 * lv)), 'Gevonden aan de waterkant'); else { const pool: [StockId, number, string][] = has(c, 'werphengel') && q > 0.72 ? [['spinner', 1, 'spinner'], ['baarsshad', 1, 'baarsshad'], ['lepel', 1, 'lepel'], ['shad', 1, 'shad']] : [['lokvoer', 1, 'bal lokvoer'], ['worm', 5, 'handje wormen'], ['mais', 6, 'beetje mais']], [id, k, t] = pool[Math.floor(rnd() * pool.length) % pool.length]; c.stock[id] = stockOf(c, id) + k; news.push({ kind: 'gift', text: `Gekregen van een andere visser: ${t}` }); } } else c.dry.find = c0.dry.find + 1;
  } else if (cause === 'kwijt') { if (!isBait(o.lure) && !isGround(o.lure)) { c.stock = spend(c, o.lure).stock; news.push({ kind: 'lost', text: `${ALL_BAIT.find(l => l.id === o.lure)!.name} kwijt` }); }
  } else if (o.result.time) {
    c.streak = 0; c.lost++; c.skill = learn(c0.skill, false); if (c.daily.day === o.day && o.day) { const i = todays(c0, o.day).findIndex(d => d.id === 'rij'); if (i >= 0 && c.daily.prog[i] < 5) c.daily = { ...c.daily, prog: c.daily.prog.map((p, k) => (k === i ? 0 : p)) }; } c.xp += !whiteOf(o.result.species) ? 2 : 1;
    if (['lijnbreuk', 'plant', 'doorgebeten'].includes(cause) && !isBait(o.lure) && !isGround(o.lure)) { c.stock = spend(c, o.lure).stock; news.push({ kind: 'lost', text: `${ALL_BAIT.find(l => l.id === o.lure)!.name} kwijt` }); }
  }
  if (isGround(o.lure)) { c.stock = spend(c, o.lure).stock; if (!stockOf(c, o.lure)) news.push({ kind: 'lost', text: `Je ${GROUND.find(l => l.id === o.lure)!.id === 'boilie' ? 'boilies' : 'trossen wormen'} zijn op` }); }
  if (isBait(o.lure)) { const n = stockOf(c, o.lure) - 1, d = spend(c, o.lure); c.stock = d.stock; if (n < 1) news.push({ kind: 'lost', text: `Je ${ALL_BAIT.find(l => l.id === o.lure)!.name.toLowerCase()} ${o.lure === 'maden' ? 'zijn' : 'is'} op` }); if (o.lure !== 'maden' ? stockOf(d, 'maden') > stockOf(c0, 'maden') : stockOf(d, 'maden') === GIFT && n < 1) news.push({ kind: 'gift', text: 'Handje maden van de visclub' }); }
  for (let k = before + 1; k <= levelOf(c); k++) { c.money += levelPay(k); news.push({ kind: 'up', amount: levelPay(k), text: `Level ${k + 1}: ${LEVELS[k].name}` }); }
  if (levelOf(c) > before) news.push( ...PLACES.filter(p => p.level > before && p.level <= levelOf(c)).map(p => ({ kind: 'place' as const, text: `Nieuwe stek ontdekt: ${p.name}` })));
  return { career: c, news };
}

/** Leest een bewaarde stand; onbekende of kapotte gegevens leveren een nieuw begin op. */
export function revive(raw: unknown): Career {
  const d = raw as Partial<Career> | null; if (!d || typeof d !== 'object' || d.v !== 1) return start();
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0), strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  const map = (x: unknown) => { const o: Partial<Record<LureId, number>> = {}; for (const l of ALL_BAIT) { const v = n((x as Record<string, unknown> | undefined)?.[l.id]); if (v) o[l.id] = v; } return o; };
  const fishOf = (k: Partial<Catch>): SpeciesId => (k.fish && k.fish in NAMES ? k.fish : 'snoek'), best = map(d.best), top: Career['top'] = {};
  for (const f of Object.keys(NAMES) as SpeciesId[]) { const v = n((d.top as Record<string, unknown> | undefined)?.[f]); if (v) top[f] = v; }
  // Standen van voor de vaste stok: wie al snoek ving, houdt zijn werphengel
  const owned = strs(d.owned), old = !d.top; if (old && n(d.total) && !owned.includes('werphengel')) owned.push('werphengel');
  if (old && n(d.total)) top.snoek = Math.max(0, ...Object.values(best) as number[]) || undefined;
  const stock: Career['stock'] = map(d.stock), lok = n((d.stock as Record<string, unknown> | undefined)?.lokvoer); if (lok) stock.lokvoer = lok;
  const counts = (q: Partial<Career>) => { const o: Career['count'] = {}, old = !q.count; for (const f of Object.keys(NAMES) as SpeciesId[]) { const v = old ? (Array.isArray(q.catches) ? q.catches.filter(k => k && fishOf(k) === f).length : 0) : n((q.count as Record<string, unknown>)[f]); if (v) o[f] = v; } return o; };
  // Koffer van voor aas opraakte: wie een soort had, krijgt een vol pak; de werphengel krijgt spinners
  if (d.kit !== 2) { stock.maden = 20; if (owned.includes('mais')) stock.mais = 15; if (owned.includes('worm')) stock.worm = 10; if (owned.includes('werphengel')) stock.spinner = 3; }
  return { v: 1, kit: 2, name: typeof d.name === 'string' ? d.name.slice(0, 20) : '', money: n(d.money), xp: n(d.xp), owned: owned.filter(o => o !== 'mais' && o !== 'worm'), stock, done: strs(d.done), streak: n(d.streak), total: n(d.total), lost: n(d.lost), best, top,
    count: counts(d), legends: strs(d.legends).filter(l => LEGENDS.some(k => k.id === l)), skill: typeof d.skill === 'number' && Number.isFinite(d.skill) ? clamp(d.skill, -1, 1) : 0, dry: { big: n(d.dry?.big), find: n(d.dry?.find), legend: n(d.dry?.legend) }, days: n(d.days),
    daily: { day: typeof d.daily?.day === 'string' ? d.daily.day : '', prog: [0, 1, 2].map(i => n(d.daily?.prog?.[i])) },
    catches: (Array.isArray(d.catches) ? d.catches : []).filter(k => k && ALL_BAIT.some(l => l.id === k.lure)).map(k => ({ fish: fishOf(k), cm: n(k.cm), kg: n(k.kg), lure: k.lure, boat: !!k.boat, day: String(k.day ?? '') })).slice(0, 30) };
}
