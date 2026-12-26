/** Beloningen en moeilijkheid. Alles puur en testbaar; bedragen zijn startwaarden die met bots zijn nagerekend. */
import { Rng, clamp } from './rng.ts';
import type { SkyId } from './sky.ts';
import type { PlaceId } from './places.ts';
import type { LureId } from './career.ts';
import { whiteMass, whiteOf, type SpeciesId } from './white.ts';
import { pikeMass, type Pike } from './pike.ts';
import { hunterMass, isHunter } from './hunters.ts';
import { bigMass, isBig } from './big.ts';

// 1. Flow: het spel volgt hoe goed je het doet. Landen maakt de vis iets sterker, verspelen iets makkelijker;
//    in evenwicht land je ongeveer 70% van de vissen.
export const learn = (skill: number, landed: boolean) => clamp(landed ? skill + 0.1 * (1 - skill) : skill - 0.22 * (1 + skill), -1, 1);
/** Moeilijkheid voor de simulatie: vaardigheid plus een beetje per level. */
export const challenge = (skill: number, level: number) => clamp(skill + 0.05 * level, -1, 1.3);

// 2. Pseudo-willekeur met vangnet: de kans groeit met elke poging zonder prijs, dus nooit lang pech en nooit voorspelbaar.
export const chance = (step: number, tries: number) => Math.min(1, step * (tries + 1));

// 3. Maat: medailles per soort, en een betere vergoeding voor een betere vis.
export const MEDALS = ['brons', 'zilver', 'goud', 'platina'] as const;
export const SIZES: Record<SpeciesId, [number, number, number, number]> = { blankvoorn: [18, 24, 29, 34], rietvoorn: [17, 22, 26, 31], baars: [20, 27, 33, 40], brasem: [32, 42, 50, 58], snoek: [60, 80, 100, 115], karper: [50, 62, 75, 87], meerval: [90, 120, 160, 200], snoekbaars: [42, 55, 70, 85], roofblei: [42, 54, 65, 75] };
export const gradeOf = (fish: SpeciesId, cm: number) => SIZES[fish].filter(n => cm >= n).length;
export const GRADES = [{ name: '', pay: 1 }, { name: '', pay: 1 }, { name: 'Mooie vis', pay: 1.25 }, { name: 'Grote vis', pay: 1.6 }, { name: 'Kapitaal!', pay: 2.5 }];
export const medalPay = (fish: SpeciesId, grade: number) => (fish === 'meerval' ? [12, 35, 90, 220] : fish === 'snoek' || fish === 'karper' || fish === 'snoekbaars' || fish === 'roofblei' ? [5, 15, 45, 120] : [1, 3, 12, 50])[grade - 1];
/** Op dreef: elke vis op rij telt 5% extra, tot de helft. */
export const rowBonus = (streak: number) => 1 + 0.05 * clamp(streak - 1, 0, 10);
export const COUNTS = [10, 25, 50, 100, 250, 500], countPay = (n: number, fish: SpeciesId) => Math.round((fish === 'snoek' || fish === 'snoekbaars' || fish === 'roofblei' ? 2.4 : isBig(fish) ? 3 : 1) * Math.sqrt(n) * 1.3);
/** Beloning bij een nieuw level. */
export const levelPay = (level: number) => 3 * level + Math.round(0.8 * level * level);

// 4. Legendes: één bepaalde vis, op één stek, bij het juiste weer en aas.
export interface Legend { id: string; name: string; fish: SpeciesId; cm: number; place: PlaceId; sky: SkyId[]; lure: LureId[]; pay: number; clue: string }
export const LEGENDS: Legend[] = [
  { id: 'zilver', name: 'De Zilveren', fish: 'blankvoorn', cm: 41, place: 'plas', sky: ['goud', 'wolken'], lure: ['maden'], pay: 90, clue: 'Azen op maden als de zon laag staat of door de wolken breekt.' },
  { id: 'gijs', name: 'Ouwe Gijs', fish: 'snoek', cm: 118, place: 'plas', sky: ['grijs', 'mist'], lure: ['shad', 'lepel'], pay: 200, clue: 'Komt los in grijs weer of mist, voor een shad of lepel.' },
  { id: 'molenaar', name: 'De Molenaar', fish: 'brasem', cm: 61, place: 'vaart', sky: ['schemer', 'mist'], lure: ['mais'], pay: 120, clue: 'Schuimt in schemer of mist de bodem af naar mais.' },
  { id: 'krommerug', name: 'Krommerug', fish: 'snoek', cm: 112, place: 'vaart', sky: ['avond', 'wolken'], lure: ['plug', 'kikker'], pay: 180, clue: 'Ligt onder de planten en pakt iets dat er vlak boven zwemt, bij avondrood of wolken.' },
  { id: 'sien', name: 'Rooie Sien', fish: 'rietvoorn', cm: 38, place: 'ven', sky: ['zon', 'goud'], lure: ['brood'], pay: 110, clue: 'Zont vlak onder de oppervlakte en houdt van brood.' },
  { id: 'prior', name: 'De Prior', fish: 'baars', cm: 50, place: 'ven', sky: ['avond', 'wolken'], lure: ['worm'], pay: 140, clue: 'Jaagt tussen de dode takken. Een worm, als het licht zakt of breekt.' },
  { id: 'bisschop', name: 'De Bisschop', fish: 'brasem', cm: 68, place: 'meer', sky: ['regen', 'schemer'], lure: ['worm', 'mais'], pay: 220, clue: 'Regen of schemer lokt hem naar de steiger. Zorg voor sterk materiaal.' },
  { id: 'griet', name: 'Grote Griet', fish: 'snoek', cm: 132, place: 'meer', sky: ['grijs', 'regen', 'avond'], lure: ['jerk', 'shad'], pay: 400, clue: 'Somber weer en groot aas. Neem staal mee.' },
  { id: 'burgemeester', name: 'De Burgemeester', fish: 'baars', cm: 48, place: 'gracht', sky: ['avond', 'schemer', 'regen'], lure: ['worm'], pay: 150, clue: 'Patrouilleert langs de kademuur als de lantaarns aangaan. Een worm.' },
  { id: 'jonkvrouw', name: 'De Jonkvrouw', fish: 'rietvoorn', cm: 41, place: 'kasteel', sky: ['zon', 'goud', 'avond'], lure: ['brood'], pay: 170, clue: 'Glijdt goudrood langs de lelies en kent alleen het brood van de keuken.' },
  { id: 'schipper', name: 'De Schipper', fish: 'brasem', cm: 66, place: 'rivier', sky: ['wolken', 'grijs', 'regen'], lure: ['mais', 'worm'], pay: 260, clue: 'Volgt de stroomnaad onder een grijze lucht en raapt mais van de bodem.' },
  { id: 'gletsjer', name: 'De Gletsjer', fish: 'snoek', cm: 126, place: 'berg', sky: ['mist', 'goud', 'wolken'], lure: ['lepel', 'jerk'], pay: 420, clue: 'Een bleke schim in het blauw. Iets blinkends of iets groots, vroeg op de dag.' },
  { id: 'abt', name: 'De Abt', fish: 'karper', cm: 98, place: 'kasteel', sky: ['mist', 'schemer', 'goud'], lure: ['boilie'], pay: 380, clue: 'Zwaar en oud. Rolt in mist of schemer bij de lelies en raapt alleen een boilie op.' },
  { id: 'neptunus', name: 'Neptunus', fish: 'meerval', cm: 228, place: 'rivier', sky: ['schemer', 'regen', 'avond'], lure: ['tros'], pay: 700, clue: 'In de diepste kuil van de rivier, als het donker wordt of giet. Alleen vanaf de boot.' },
  { id: 'nachtwaker', name: 'De Nachtwaker', fish: 'snoekbaars', cm: 98, place: 'gracht', sky: ['schemer', 'avond', 'mist'], lure: ['shad', 'swimbait'], pay: 320, clue: 'Glazen ogen onder de brug als het donker wordt. Laat een shad over de bodem huppelen.' },
  { id: 'bliksem', name: 'De Bliksem', fish: 'roofblei', cm: 84, place: 'rivier', sky: ['zon', 'goud', 'wolken'], lure: ['lepel', 'spinner'], pay: 340, clue: 'Slaat bij helder weer kleine visjes uit de stroom. Iets blinkends, hoog en snel.' },
];
export const legendFor = (caught: string[], place: PlaceId, sky: SkyId, lure: LureId) => LEGENDS.find(l => !caught.includes(l.id) && l.place === place && l.sky.includes(sky) && l.lure.includes(lure));
export const LEGEND_STEP = 0.022;
export function legendPike(l: Legend): Pike { const w = whiteOf(l.fish); return { length: l.cm, mass: w ? whiteMass(w, l.cm) : isBig(l.fish) ? bigMass(l.fish, l.cm) : isHunter(l.fish) ? hunterMass(l.fish, l.cm) : pikeMass(l.cm), aggression: 0.8, jumper: isBig(l.fish) ? 0 : 0.7, weedLover: 0.5, hunger: 1.8, wariness: 0.05 }; }

// 5. Vondsten: af en toe komt er iets extra's mee.
export const FIND_STEP = 0.022;

// 6. Dagopdrachten: elke dag drie nieuwe, voor iedereen met dezelfde spullen gelijk. Een dag overslaan kost niets.
export interface Daily { id: string; text: string; goal: number; pay: number; /** Telt mee per gelande vis. */ hit: (e: DayCatch) => number }
export interface DayCatch { fish: SpeciesId; cm: number; lure: LureId; place: PlaceId; streak: number; paid: number }
export interface DayKit { places: PlaceId[]; casting: boolean; level: number; carp?: boolean; cat?: boolean }
const PL: Record<PlaceId, string> = { plas: 'op de Polderplas', vaart: 'in de Poldervaart', ven: 'in het Bosven', meer: 'op het Groot meer', gracht: 'in de Stadsgracht', kasteel: 'in de Kasteelvijver', rivier: 'op de Rivier', berg: 'op het Bergmeer' }, plural: Record<SpeciesId, string> = { blankvoorn: 'blankvoorns', rietvoorn: 'rietvoorns', baars: 'baarzen', brasem: 'brasems', snoek: 'snoeken', karper: 'karpers', meerval: 'meervallen', snoekbaars: 'snoekbaarzen', roofblei: 'roofbleien' };
export function dailies(day: string, kit: DayKit): Daily[] {
  let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const r = new Rng(h >>> 0), k = 1 + 0.18 * kit.level, pay = (n: number) => Math.round(n * k), pick = <T,>(a: T[]) => a[Math.floor(r.next() * a.length) % a.length];
  const w = pick<SpeciesId>(['blankvoorn', 'rietvoorn', 'blankvoorn', 'brasem', 'baars']), w2 = pick<SpeciesId>(['blankvoorn', 'rietvoorn', 'baars', 'brasem']), p = pick(kit.places), b = pick<LureId>(['maden', 'brood', 'mais', 'worm']), n = 4 + Math.floor(r.next() * 4), m = w === 'brasem' || w === 'baars' ? 2 : 3;
  const bn = { maden: 'maden', brood: 'brood', mais: 'mais', worm: 'worm' }[b as 'maden'];
  const easy: Daily[] = [{ id: 'veel', text: `Vang ${n} vissen`, goal: n, pay: pay(n), hit: () => 1 }, { id: 'plek', text: `Vang ${n - 1} vissen ${PL[p]}`, goal: n - 1, pay: pay(n + 1), hit: e => (e.place === p ? 1 : 0) }, { id: 'aas', text: `Vang 3 vissen op ${bn}`, goal: 3, pay: pay(5), hit: e => (e.lure === b ? 1 : 0) }];
  const mid: Daily[] = [{ id: 'soort', text: `Vang ${m} ${plural[w]}`, goal: m, pay: pay(7), hit: e => (e.fish === w ? 1 : 0) }, { id: 'geld', text: 'Verdien €15 met je vangst', goal: 15, pay: pay(6), hit: e => e.paid }, ...(kit.casting ? [{ id: 'snoek', text: 'Land een snoek', goal: 1, pay: pay(12), hit: (e: DayCatch) => (e.fish === 'snoek' ? 1 : 0) }, { id: 'jager', text: 'Vang 2 baarzen op kunstaas', goal: 2, pay: pay(10), hit: (e: DayCatch) => (e.fish === 'baars' && !BAIT.includes(e.lure) ? 1 : 0) }, { id: 'nacht', text: 'Land een snoekbaars of roofblei', goal: 1, pay: pay(14), hit: (e: DayCatch) => (e.fish === 'snoekbaars' || e.fish === 'roofblei' ? 1 : 0) }] : []), ...(kit.carp ? [{ id: 'karper', text: 'Land een karper', goal: 1, pay: pay(12), hit: (e: DayCatch) => (e.fish === 'karper' ? 1 : 0) }] : []), ...(kit.cat ? [{ id: 'meerval', text: 'Land een meerval', goal: 1, pay: pay(16), hit: (e: DayCatch) => (e.fish === 'meerval' ? 1 : 0) }] : [])];
  const cm = kit.casting && r.next() < 0.5 ? 75 : SIZES[w2][1], hard: Daily[] = [{ id: 'rij', text: 'Land vijf vissen op rij', goal: 5, pay: pay(9), hit: () => 1 }, cm === 75 ? { id: 'groot', text: 'Land een snoek van 75 cm of meer', goal: 1, pay: pay(18), hit: e => (e.fish === 'snoek' && e.cm >= 75 ? 1 : 0) } : { id: 'groot', text: `Vang een ${w2} van ${cm} cm of meer`, goal: 1, pay: pay(11), hit: e => (e.fish === w2 && e.cm >= cm ? 1 : 0) }];
  return [pick(easy), pick(mid), pick(hard)];
}
const BAIT: LureId[] = ['maden', 'brood', 'mais', 'worm'];
export const DAY_BONUS = 8;
