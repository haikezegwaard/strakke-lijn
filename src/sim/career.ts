/** Loopbaan: geld, ervaring, uitrusting en opdrachten. Alle bedragen zijn startwaarden. */
import type { Result } from './game.ts';
import { LURES, type Lure } from './lures.ts';
import { SPINNING, type Tackle } from './tackle.ts';
import { clamp } from './rng.ts';

export type LureId = Lure['id'];
export interface Catch { cm: number; kg: number; lure: LureId; boat: boolean; day: string }
export interface Career {
  v: 1; money: number; xp: number;
  /** Eenmalige aankopen. */
  owned: string[];
  /** Voorraad kunstaas; de spinner is altijd gratis. */
  stock: Partial<Record<LureId, number>>;
  done: string[]; streak: number; total: number; lost: number;
  best: Partial<Record<LureId, number>>; catches: Catch[];
}
export const start = (): Career => ({ v: 1, money: 0, xp: 0, owned: [], stock: {}, done: [], streak: 0, total: 0, lost: 0, best: {}, catches: [] });

export const LEVELS = [{ name: 'Beginner', xp: 0 }, { name: 'Oevervisser', xp: 60 }, { name: 'Stekkenkenner', xp: 200 }, { name: 'Schipper', xp: 420 }, { name: 'Specialist', xp: 800 }];
export const levelOf = (c: Career) => { let n = 0; LEVELS.forEach((l, i) => { if (c.xp >= l.xp) n = i; }); return n; };

export interface Item { id: string; name: string; text: string; price: number; level: number; lure?: LureId; needs?: string }
export const ITEMS: Item[] = [
  { id: 'lepel', lure: 'lepel', name: 'Lepel', text: 'Werpt het verst en schommelt als hij zakt.', price: 15, level: 0 },
  { id: 'shad', lure: 'shad', name: 'Shad', text: 'Voor langs de bodem, vooral voor grotere snoek.', price: 18, level: 0 },
  { id: 'plug', lure: 'plug', name: 'Plug', text: 'Duikt bij het inhalen en blijft boven de planten.', price: 25, level: 0 },
  { id: 'staal', name: 'Stalen onderlijn', text: 'Een grote snoek kan hem niet doorbijten.', price: 40, level: 1 },
  { id: 'lijn', name: 'Sterkere lijn', text: 'Breekt bij 8,7 in plaats van 6,1 kg.', price: 45, level: 1 },
  { id: 'molen', name: 'Soepele molen', text: 'Slip zonder schokken, en hij haalt sneller binnen.', price: 85, level: 1 },
  { id: 'boot', name: 'Roeiboot', text: 'Roei zelf naar de beste stekken op de plas.', price: 400, level: 2 },
  { id: 'anker', name: 'Anker', text: 'Blijf op je stek liggen, ook met wind.', price: 50, level: 2, needs: 'boot' },
  { id: 'diepte', name: 'Dieptemeter', text: 'Toont de diepte onder de boot.', price: 90, level: 2, needs: 'boot' },
];
export const has = (c: Career, id: string) => c.owned.includes(id);
export const stockOf = (c: Career, id: LureId) => (id === 'spinner' ? Infinity : c.stock[id] ?? 0);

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
export const tackleOf = (c: Career): Tackle => ({
  ...SPINNING, steel: has(c, 'staal'), breakN: has(c, 'lijn') ? 85 : SPINNING.breakN,
  ...(has(c, 'molen') ? { stick: 1.03, reelSpeed: 2.3, reelStallN: 44 } : {}),
});

/** Vergoeding van de visclub voor meten, fotograferen en terugzetten. */
export const reward = (cm: number) => Math.round(10 + 90 * Math.pow(clamp((cm - 45) / 55, 0, 1.3), 2.1));

interface Outcome { result: Result; lure: LureId; boat: boolean; day: string }
export interface Quest { id: string; text: string; art: 'snoek' | 'lepel' | 'plug' | 'shad' | 'molen' | 'boot'; pay: number; needs?: string; met: (o: Outcome, c: Career) => boolean }
export const QUESTS: Quest[] = [
  { id: 'eerste', art: 'snoek', text: 'Vang je eerste snoek', pay: 15, met: () => true },
  { id: 'lepel', art: 'lepel', text: 'Vang een snoek op de lepel', pay: 20, met: o => o.lure === 'lepel' },
  { id: 'slip', art: 'molen', text: 'Land een snoek met de slip steeds onder 1 kg', pay: 30, met: o => o.result.maxDrag < 9.81 },
  { id: 'plug', art: 'plug', text: 'Vang een snoek op de plug', pay: 25, met: o => o.lure === 'plug' },
  { id: 'tachtig', art: 'snoek', text: 'Vang een snoek van 80 cm of meer', pay: 40, met: o => o.result.length >= 80 },
  { id: 'drie', art: 'snoek', text: 'Land drie snoeken achter elkaar', pay: 40, met: (_o, c) => c.streak >= 3 },
  { id: 'shad', art: 'shad', text: 'Vang een snoek op de shad', pay: 25, met: o => o.lure === 'shad' },
  { id: 'sprong', art: 'snoek', text: 'Land een snoek die is gesprongen', pay: 30, met: o => o.result.jumps > 0 },
  { id: 'boot', art: 'boot', text: 'Vang een snoek vanuit de boot', pay: 40, needs: 'boot', met: o => o.boat },
  { id: 'meter', art: 'snoek', text: 'Vang een snoek van een meter', pay: 100, met: o => o.result.length >= 100 },
];
/** De eerste drie open opdrachten tellen; de rest komt daarna. */
export const openQuests = (c: Career) => QUESTS.filter(q => !c.done.includes(q.id) && (!q.needs || has(c, q.needs))).slice(0, 3);

export type News = { kind: 'pay' | 'quest'; amount: number; text: string } | { kind: 'record' | 'first' | 'lost' | 'level'; text: string };
/** Verwerkt een afgelopen worp. Geeft de nieuwe stand en wat er te melden is. */
export function settle(c0: Career, o: Outcome): { career: Career; news: News[] } {
  const c: Career = { ...c0, stock: { ...c0.stock }, best: { ...c0.best }, done: [...c0.done] }, news: News[] = [], before = levelOf(c0), { cause, length, mass } = o.result;
  if (cause === 'geland') {
    const cm = Math.round(length), pay = reward(length), record = Math.max(0, ...Object.values(c0.best) as number[]);
    c.total++; c.streak++; c.money += pay; c.xp += 10; news.push({ kind: 'pay', amount: pay, text: 'Van de visclub' });
    if (c0.best[o.lure] === undefined) { c.xp += 15; if (c0.total) news.push({ kind: 'first', text: 'Eerste op dit aas' }); }
    if (c0.total && cm > record) { c.xp += 10; news.push({ kind: 'record', text: 'Nieuw record' }); }
    c.best[o.lure] = Math.max(c0.best[o.lure] ?? 0, cm); c.catches = [{ cm, kg: Math.round(mass * 10) / 10, lure: o.lure, boat: o.boat, day: o.day }, ...c0.catches].slice(0, 30);
    for (const q of openQuests(c0)) if (q.met(o, c)) { c.done.push(q.id); c.money += q.pay; c.xp += 20; news.push({ kind: 'quest', amount: q.pay, text: q.text }); }
  } else if (o.result.time) {
    c.streak = 0; c.lost++; c.xp += 2;
    if (['lijnbreuk', 'plant', 'doorgebeten'].includes(cause) && o.lure !== 'spinner') { c.stock[o.lure] = Math.max(0, stockOf(c0, o.lure) - 1); news.push({ kind: 'lost', text: `${LURES.find(l => l.id === o.lure)!.name} kwijt` }); }
  }
  if (levelOf(c) > before) news.push({ kind: 'level', text: LEVELS[levelOf(c)].name });
  return { career: c, news };
}

/** Leest een bewaarde stand; onbekende of kapotte gegevens leveren een nieuw begin op. */
export function revive(raw: unknown): Career {
  const d = raw as Partial<Career> | null; if (!d || typeof d !== 'object' || d.v !== 1) return start();
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0), strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  const map = (x: unknown) => { const o: Partial<Record<LureId, number>> = {}; for (const l of LURES) { const v = n((x as Record<string, unknown> | undefined)?.[l.id]); if (v) o[l.id] = v; } return o; };
  return { v: 1, money: n(d.money), xp: n(d.xp), owned: strs(d.owned), stock: map(d.stock), done: strs(d.done), streak: n(d.streak), total: n(d.total), lost: n(d.lost), best: map(d.best),
    catches: (Array.isArray(d.catches) ? d.catches : []).filter(k => k && LURES.some(l => l.id === k.lure)).map(k => ({ cm: n(k.cm), kg: n(k.kg), lure: k.lure, boat: !!k.boat, day: String(k.day ?? '') })).slice(0, 30) };
}
