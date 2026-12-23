/** Loopbaan: geld, ervaring, uitrusting en opdrachten. Alle bedragen zijn startwaarden. */
import type { Result } from './game.ts';
import { ALL_BAIT, isBait, type Lure } from './lures.ts';
import { NAMES, WHITES, type SpeciesId } from './white.ts';
import { BAITCASTER, RODS, SPINNING, type RodId, type Tackle } from './tackle.ts';
import { clamp } from './rng.ts';
import { PLACES, type PlaceId } from './places.ts';

export type LureId = Lure['id'];
export interface Catch { fish: SpeciesId; cm: number; kg: number; lure: LureId; boat: boolean; day: string }
export interface Career {
  v: 1; name: string; money: number; xp: number;
  /** Eenmalige aankopen. */
  owned: string[];
  /** Voorraad kunstaas; de spinner hoort bij de werphengel. */
  stock: Partial<Record<LureId, number>>;
  done: string[]; streak: number; total: number; lost: number;
  best: Partial<Record<LureId, number>>;
  /** Grootste per vissoort in cm. */
  top: Partial<Record<SpeciesId, number>>; catches: Catch[];
}
export const start = (): Career => ({ v: 1, name: '', money: 0, xp: 0, owned: [], stock: {}, done: [], streak: 0, total: 0, lost: 0, best: {}, top: {}, catches: [] });

export const LEVELS = [{ name: 'Beginner', xp: 0 }, { name: 'Oevervisser', xp: 60 }, { name: 'Stekkenkenner', xp: 200 }, { name: 'Schipper', xp: 420 }, { name: 'Specialist', xp: 800 }];
export const levelOf = (c: Career) => { let n = 0; LEVELS.forEach((l, i) => { if (c.xp >= l.xp) n = i; }); return n; };

/** Stekken die je al ontdekt hebt. */
export const openPlaces = (c: Career): PlaceId[] => PLACES.filter(p => p.level <= levelOf(c)).map(p => p.id);

export interface Item { id: string; name: string; text: string; price: number; level: number; lure?: LureId; needs?: string }
export const ITEMS: Item[] = [
  { id: 'mais', name: 'Blik mais', text: 'Zoete korrels voor grotere voorn en brasem.', price: 4, level: 0 },
  { id: 'worm', name: 'Bakje wormen', text: 'Baars kan er niet afblijven, brasem ook niet.', price: 7, level: 0 },
  { id: 'carbon', name: 'Carbon stok', text: 'Twee meter langer: dieper water en grotere vis.', price: 30, level: 0 },
  { id: 'werphengel', name: 'Werphengel', text: 'Met molen en spinner: tot 30 meter ver, op snoek.', price: 60, level: 0, needs: 'carbon' },
  { id: 'lepel', lure: 'lepel', name: 'Lepel', text: 'Werpt het verst en schommelt als hij zakt.', price: 15, level: 0, needs: 'werphengel' },
  { id: 'shad', lure: 'shad', name: 'Shad', text: 'Voor langs de bodem, vooral voor grotere snoek.', price: 18, level: 0, needs: 'werphengel' },
  { id: 'plug', lure: 'plug', name: 'Plug', text: 'Duikt bij het inhalen en blijft boven de planten.', price: 25, level: 0, needs: 'werphengel' },
  { id: 'staal', name: 'Stalen onderlijn', text: 'Een grote snoek kan hem niet doorbijten.', price: 40, level: 1, needs: 'werphengel' },
  { id: 'lijn', name: 'Sterkere lijn', text: 'Breekt bij 8,7 in plaats van 6,1 kg.', price: 45, level: 1, needs: 'werphengel' },
  { id: 'molen', name: 'Soepele molen', text: 'Slip zonder schokken, en hij haalt sneller binnen.', price: 85, level: 1, needs: 'werphengel' },
  { id: 'baitcaster', name: 'Baitcaster', text: 'Rem met je duim en leg je aas precies neer.', price: 160, level: 2, needs: 'werphengel' },
  { id: 'boot', name: 'Roeiboot', text: 'Roei zelf naar de beste stekken op de plas.', price: 400, level: 2 },
  { id: 'anker', name: 'Anker', text: 'Blijf op je stek liggen, ook met wind.', price: 50, level: 2, needs: 'boot' },
  { id: 'diepte', name: 'Dieptemeter', text: 'Toont de diepte onder de boot.', price: 90, level: 2, needs: 'boot' },
];
export const has = (c: Career, id: string) => c.owned.includes(id);
/** Aas voor de stok koop je één keer; kunstaas kun je verspelen. */
export const stockOf = (c: Career, id: LureId) => (id === 'maden' || (id === 'spinner' ? has(c, 'werphengel') : isBait(id) && has(c, id)) ? Infinity : c.stock[id] ?? 0);

/** Waarom iets niet te koop is, of null als het kan. */
export function blocked(c: Career, item: Item): string | null {
  if (!item.lure && has(c, item.id)) return 'In bezit';
  if (levelOf(c) < item.level) return `Vanaf ${LEVELS[item.level].name}`;
  if (item.needs && !has(c, item.needs)) return `Eerst de ${ITEMS.find(i => i.id === item.needs)!.name.toLowerCase()}`;
  return c.money < item.price ? `Nog €${item.price - c.money}` : null;
}
export function buy(c: Career, id: string): Career {
  const item = ITEMS.find(i => i.id === id); if (!item || blocked(c, item)) return c;
  return item.lure ? { ...c, money: c.money - item.price, stock: { ...c.stock, [item.lure]: stockOf(c, item.lure) + 1 } } : { ...c, money: c.money - item.price, owned: [...c.owned, id] };
}
/** Vergoeding voor witvis: een kleine voorn brengt twee euro op, een grote brasem ruim tien. */
export const rewardWhite = (cm: number) => Math.round(1 + 3.2 * Math.pow(cm / 25, 1.9));
/** Hengels die je hebt, van eerste tot beste. */
export const rodsOf = (c: Career): RodId[] => RODS.filter(r => r === 'bamboe' || has(c, r));
export const tackleOf = (c: Career, rod: RodId = 'werphengel'): Tackle => rod === 'baitcaster' ? { ...BAITCASTER, steel: has(c, 'staal') } : ({
  ...SPINNING, steel: has(c, 'staal'), breakN: has(c, 'lijn') ? 85 : SPINNING.breakN,
  ...(has(c, 'molen') ? { stick: 1.03, reelSpeed: 2.3, reelStallN: 44 } : {}),
});

/** Vergoeding van de visclub voor meten, fotograferen en terugzetten. */
export const reward = (cm: number) => Math.round(10 + 90 * Math.pow(clamp((cm - 45) / 55, 0, 1.3), 2.1));

interface Outcome { result: Result; rod?: RodId; lure: LureId; boat: boolean; day: string }
export interface Quest { id: string; text: string; art: SpeciesId | 'mais' | 'baitcaster' | 'lepel' | 'plug' | 'shad' | 'molen' | 'boot'; pay: number; needs?: string; pole?: boolean; met: (o: Outcome, c: Career) => boolean }
const kinds = (c: Career) => WHITES.filter(w => c.top[w.id]).length;
export const QUESTS: Quest[] = [
  { id: 'witvis', art: 'blankvoorn', text: 'Vang je eerste witvis', pay: 5, pole: true, met: () => true },
  { id: 'mais', art: 'mais', text: 'Vang een vis op mais', pay: 8, pole: true, met: o => o.lure === 'mais' },
  { id: 'soorten', art: 'rietvoorn', text: 'Vang drie verschillende soorten', pay: 12, pole: true, met: (_o, c) => kinds(c) >= 3 },
  { id: 'baars', art: 'baars', text: 'Vang een baars', pay: 8, pole: true, met: o => o.result.species === 'baars' },
  { id: 'brasem', art: 'brasem', text: 'Vang een brasem van 35 cm of meer', pay: 15, pole: true, met: o => o.result.species === 'brasem' && o.result.length >= 35 },
  { id: 'eerste', art: 'snoek', text: 'Vang je eerste snoek', pay: 15, met: () => true },
  { id: 'lepel', art: 'lepel', text: 'Vang een snoek op de lepel', pay: 20, met: o => o.lure === 'lepel' },
  { id: 'slip', art: 'molen', text: 'Land een snoek met de slip steeds onder 1 kg', pay: 30, met: o => o.result.maxDrag < 9.81 },
  { id: 'plug', art: 'plug', text: 'Vang een snoek op de plug', pay: 25, met: o => o.lure === 'plug' },
  { id: 'tachtig', art: 'snoek', text: 'Vang een snoek van 80 cm of meer', pay: 40, met: o => o.result.length >= 80 },
  { id: 'drie', art: 'snoek', text: 'Land drie snoeken achter elkaar', pay: 40, met: (_o, c) => c.streak >= 3 },
  { id: 'shad', art: 'shad', text: 'Vang een snoek op de shad', pay: 25, met: o => o.lure === 'shad' },
  { id: 'sprong', art: 'snoek', text: 'Land een snoek die is gesprongen', pay: 30, met: o => o.result.jumps > 0 },
  { id: 'boot', art: 'boot', text: 'Vang een snoek vanuit de boot', pay: 40, needs: 'boot', met: o => o.boat },
  { id: 'duim', art: 'baitcaster', text: 'Vang een snoek met de baitcaster', pay: 40, needs: 'baitcaster', met: o => o.rod === 'baitcaster' },
  { id: 'meter', art: 'snoek', text: 'Vang een snoek van een meter', pay: 100, met: o => o.result.length >= 100 },
];
/** Drie open opdrachten tegelijk; met werphengel twee voor snoek en één voor de stok. */
export function openQuests(c: Career): Quest[] {
  const open = QUESTS.filter(q => !c.done.includes(q.id) && (q.pole || has(c, 'werphengel')) && (!q.needs || has(c, q.needs))), cast = open.filter(q => !q.pole), pole = open.filter(q => q.pole);
  const n = Math.min(cast.length, Math.max(2, 3 - pole.length)); return [...cast.slice(0, n), ...pole.slice(0, 3 - n)];
}

export type News = { kind: 'pay' | 'quest'; amount: number; text: string } | { kind: 'record' | 'first' | 'lost' | 'level' | 'place'; text: string };
/** Verwerkt een afgelopen worp. Geeft de nieuwe stand en wat er te melden is. */
export function settle(c0: Career, o: Outcome): { career: Career; news: News[] } {
  const c: Career = { ...c0, stock: { ...c0.stock }, best: { ...c0.best }, top: { ...c0.top }, done: [...c0.done] }, news: News[] = [], before = levelOf(c0), { cause, length, mass } = o.result;
  if (cause === 'geland') {
    const cm = Math.round(length), fish = o.result.species, white = fish !== 'snoek', pay = white ? rewardWhite(length) : reward(length), record = c0.top[fish] ?? 0;
    c.total++; c.streak++; c.money += pay; c.xp += white ? 3 : 10; news.push({ kind: 'pay', amount: pay, text: 'Van de visclub' });
    if (!record) { c.xp += white ? 5 : 10; if (c0.total) news.push({ kind: 'first', text: `Je eerste ${NAMES[fish].toLowerCase()}` }); }
    else if (c0.best[o.lure] === undefined) { c.xp += white ? 2 : 15; if (c0.total) news.push({ kind: 'first', text: 'Eerste op dit aas' }); }
    if (record && cm > record) { c.xp += 10; news.push({ kind: 'record', text: `Grootste ${NAMES[fish].toLowerCase()} tot nu toe` }); }
    c.best[o.lure] = Math.max(c0.best[o.lure] ?? 0, cm); c.top[fish] = Math.max(record, cm); c.catches = [{ fish, cm, kg: Math.round(mass * 100) / 100, lure: o.lure, boat: o.boat, day: o.day }, ...c0.catches].slice(0, 30);
    for (const q of openQuests(c0)) if (!!q.pole === white && q.met(o, c)) { c.done.push(q.id); c.money += q.pay; c.xp += white ? 8 : 20; news.push({ kind: 'quest', amount: q.pay, text: q.text }); }
  } else if (o.result.time) {
    c.streak = 0; c.lost++; c.xp += o.result.species === 'snoek' ? 2 : 1;
    if (['lijnbreuk', 'plant', 'doorgebeten'].includes(cause) && o.lure !== 'spinner' && !isBait(o.lure)) { c.stock[o.lure] = Math.max(0, stockOf(c0, o.lure) - 1); news.push({ kind: 'lost', text: `${ALL_BAIT.find(l => l.id === o.lure)!.name} kwijt` }); }
  }
  if (levelOf(c) > before) news.push({ kind: 'level', text: LEVELS[levelOf(c)].name }, ...PLACES.filter(p => p.level > before && p.level <= levelOf(c)).map(p => ({ kind: 'place' as const, text: `Nieuwe stek ontdekt: ${p.name}` })));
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
  return { v: 1, name: typeof d.name === 'string' ? d.name.slice(0, 20) : '', money: n(d.money), xp: n(d.xp), owned, stock: map(d.stock), done: strs(d.done), streak: n(d.streak), total: n(d.total), lost: n(d.lost), best, top,
    catches: (Array.isArray(d.catches) ? d.catches : []).filter(k => k && ALL_BAIT.some(l => l.id === k.lure)).map(k => ({ fish: fishOf(k), cm: n(k.cm), kg: n(k.kg), lure: k.lure, boat: !!k.boat, day: String(k.day ?? '') })).slice(0, 30) };
}
