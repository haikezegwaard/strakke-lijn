import type { BaitId } from './white.ts';
import type { Style } from './swim.ts';
/** Kunstaas. Snelheden in m/s, lengte in cm. Startwaarden, nog niet geijkt. */
export interface Lure {
  id: 'spinner' | 'lepel' | 'plug' | 'shad' | 'baarsshad' | 'kikker' | 'swimbait' | 'glide' | 'jerk' | 'boilie' | 'tros' | BaitId;
  name: string; hint: string; cm: number;
  /** Zinksnelheid bij stilstand; negatief = drijft op. */
  sink: number;
  /** Hoeveel het inhalen hem optilt, per m/s. */
  lift: number;
  /** Duiklip: trekt hem omlaag tot maximaal deze diepte. */
  dive: number; maxDepth: number;
  /** Werpgewicht: hoe ver hij vliegt ten opzichte van de spinner. */
  cast: number;
  /** Aantrekkingskracht door flitsen bij tempowisseling en door bewegen tijdens het zakken. */
  flash: number; flutter: number;
  /** Loopt niet vast in planten; alleen voor de baitcaster. */
  weedless?: boolean; heavy?: boolean;
  /** Het tempo waarin dit aas het mooist loopt. */ best?: Style;
}
export const LURES: Lure[] = [
  { id: 'spinner', name: 'Spinner', hint: 'Draait en flitst. Haal rustig in en stop af en toe kort.', cm: 7, sink: 0.42, lift: 0.38, dive: 0, maxDepth: 9, cast: 1, flash: 1, flutter: 0.15 },
  { id: 'lepel', name: 'Lepel', hint: 'Werpt het verst. Laat hem tussendoor zakken: dan schommelt hij.', cm: 9, sink: 0.62, lift: 0.5, dive: 0, maxDepth: 9, cast: 1.06, flash: 0.75, flutter: 0.65 },
  { id: 'plug', name: 'Plug', hint: 'Drijft, en duikt als je inhaalt. Blijft boven de planten.', cm: 11, sink: -0.2, lift: 0, dive: 1.5, maxDepth: 1.7, cast: 0.94, flash: 1.1, flutter: 0 },
  { id: 'shad', name: 'Shad', hint: 'Zinkt snel. Vis hem met tikjes langs de bodem, voor de grote.', cm: 13, sink: 0.85, lift: 0.55, dive: 0, maxDepth: 9, cast: 1.03, flash: 0.6, flutter: 0.6 },
  { id: 'baarsshad', name: 'Baarsshad', hint: 'Klein en zacht, op een licht loodkopje. Laat hem over de bodem huppelen voor baars.', cm: 7, sink: 0.6, lift: 0.45, dive: 0, maxDepth: 9, cast: 0.9, flash: 0.85, flutter: 0.75, best: 'stop' },
  { id: 'kikker', name: 'Kikker', hint: 'Zwemt over het blad van de waterplanten zonder vast te lopen.', cm: 10, sink: -0.9, lift: 0, dive: 0, maxDepth: 1, cast: 0.92, flash: 1.25, flutter: 0, weedless: true },
  { id: 'swimbait', name: 'Swimbait', hint: 'Geleed lijf dat zwemt als een echte voorn. Haal hem rustig en gelijkmatig in.', cm: 16, sink: 0.36, lift: 0.3, dive: 0, maxDepth: 9, cast: 1.06, flash: 0.8, flutter: 0.25, best: 'traag' },
  { id: 'glide', name: 'Glidebait', hint: 'Zwenkt breed van links naar rechts. Geef korte tikken en laat hem uitglijden.', cm: 18, sink: 0.14, lift: 0.08, dive: 0.2, maxDepth: 2, cast: 1.14, flash: 1.3, flutter: 0.2, heavy: true, best: 'stop' },
  { id: 'jerk', name: 'Jerkbait', hint: 'Zwaar hout dat bij elke tik wegglijdt. Voor de metersnoek.', cm: 17, sink: 0.22, lift: 0.1, dive: 0.35, maxDepth: 2.2, cast: 1.12, flash: 1.35, flutter: 0.35, heavy: true },
];
const natural = (id: BaitId, name: string, hint: string): Lure => ({ id, name, hint, cm: 2, sink: 0.3, lift: 0, dive: 0, maxDepth: 9, cast: 1, flash: 0, flutter: 0 });
/** Aas voor aan de haak van de vaste stok. */
export const BAITS: Lure[] = [natural('maden', 'Maden', 'Alle witvis lust ze.'), natural('mais', 'Mais', 'Voor grotere voorn en brasem.'), natural('worm', 'Worm', 'Voor baars en brasem.'), natural('brood', 'Brood', 'Zakt langzaam: voor rietvoorn hoog in het water.')];
/** Aas dat zwaar op de bodem ligt, voor de karper- en de meervalhengel. */
const ground = (id: 'boilie' | 'tros', name: string, hint: string, cm: number, cast: number): Lure => ({ id, name, hint, cm, sink: 1.1, lift: 0, dive: 0, maxDepth: 9, cast, flash: 0, flutter: 0 });
export const GROUND: Lure[] = [ground('boilie', 'Boilie', 'Harde aasbal op een haar naast de haak. Voor karper.', 2, 1.12), ground('tros', 'Tros wormen', 'Dikke bos dauwwormen op een grote haak. Voor meerval.', 9, 0.95)];
export const isGround = (id: Lure['id']) => id === 'boilie' || id === 'tros';
export const ALL_BAIT = [...BAITS, ...LURES, ...GROUND];
/** Baars jaagt op kleiner spul dan snoek: zo'n kwart van zijn eigen lengte. */
export const perchFit = (lureCm: number, fishCm: number) => Math.max(0.04, 1 - 0.85 * Math.abs(lureCm / (fishCm * 0.25) - 1));
export const isBait = (id: Lure['id']) => BAITS.some(b => b.id === id);
/** Een snoek kiest het liefst een prooi van zo'n 13% van zijn eigen lengte. */
export const sizeFit = (lureCm: number, fishCm: number) => Math.max(0.6, 1 - 0.55 * Math.abs(lureCm / (fishCm * 0.13) - 1));
