/** Levend water: scholen die rondtrekken, schuw worden en je aas leren kennen, en snoek die elke keer iets anders wil. Eén vaste aanpak werkt hierdoor nooit lang. */
import { Rng, clamp } from './rng.ts';
import { FEED, type SkyId } from './sky.ts';
import { WHITES, whiteOf, type BaitId, type SpeciesId, type WhiteId } from './white.ts';

export interface School {
  kind: WhiteId; x: number; z: number;
  /** Waar hij nu aast, als deel van de waterdiepte. */
  level: number;
  /** 0 = argeloos, 1 = weg. */
  nerve: number;
  /** Seconden tot hij vanzelf verder trekt, en tot het volgende teken. */
  left: number; sign: number;
  /** Alleen bereikbaar vanaf de kant, of verderop bij de planten. */
  bank: boolean; tx: number; tz: number;
}
/** Hoe een snoek je aas wil zien. */
export type Style = 'traag' | 'stop' | 'snel';
/** Plek van zware vis: karper bij planten en oevers binnen werpafstand, meerval in de diepste kuilen. */
export interface Haunt { fish: 'karper' | 'meerval'; x: number; z: number; left: number; sign: number }
export interface Sign { type: 'bel' | 'kring' | 'vlucht' | 'jacht' | 'rol' | 'brok'; x: number; z: number }
/** Wat er aan je aanpak schort, als het stil blijft. */
export type Why = '' | 'plek' | 'diepte' | 'aas' | 'schuw';
interface Water { shore(x: number, z: number): number; bank: { x: number; z: number }; fish: Record<WhiteId, number>; weeds: [number, number, number][]; hug?: boolean; shy?: number; depth(x: number, z: number): number }

const SIGN: Record<WhiteId, Sign['type']> = { brasem: 'bel', blankvoorn: 'kring', rietvoorn: 'kring', baars: 'vlucht' };
export const REACH = 1.75;
export class Swim {
  sky: SkyId = 'goud'; schools: School[] = []; signs: Sign[] = [];
  style: Style = 'stop'; private turn = 0; private burst: { s: School; n: number; t: number }[] = [];
  private known = new Map<string, number>(); readonly rng: Rng; private w: Water;
  constructor(seed: number, water: Water, sky: SkyId = 'goud') {
    this.rng = new Rng(seed ^ 0x2545f491); this.w = water; this.sky = sky;
    for (let i = 0; i < 6; i++) { const s: School = { kind: 'blankvoorn', x: 0, z: 0, level: 0.7, nerve: 0, left: 0, sign: 0, bank: i < 3, tx: 0, tz: 0 }; this.settle(s, i === 0); s.x = s.tx; s.z = s.tz; s.sign = 1 + 3 * i; this.schools.push(s); }
    this.pickStyle();
    for (let i = 0; i < 3; i++) this.haunts.push(this.lair({ fish: 'karper', x: 0, z: 0, left: 0, sign: 4 + 7 * i }));
    // Kuilen: de diepste punten van de plas, een eind uit elkaar
    const pits: { x: number; z: number; d: number }[] = []; for (let i = 0; i < 900; i++) { const x = this.rng.range(-62, 62), z = this.rng.range(-62, 62); if (water.shore(x, z) > 3) pits.push({ x, z, d: water.depth(x, z) }); }
    pits.sort((a, b) => b.d - a.d); for (const p of pits) if (this.haunts.length < 6 && this.haunts.slice(3).every(h => Math.hypot(h.x - p.x, h.z - p.z) > 13)) this.haunts.push({ fish: 'meerval', x: p.x, z: p.z, left: Infinity, sign: 5 + 6 * this.haunts.length });
  }
  haunts: Haunt[] = [];
  private lair(h: Haunt): Haunt {
    const r = this.rng, w = this.w; for (let i = 0; i < 90; i++) { const a = r.range(-1, 1), d = r.range(9, 26), x = w.bank.x + Math.sin(a) * d, z = w.bank.z + Math.cos(a) * d, e = w.shore(x, z), plant = Math.min(...w.weeds.map(([p, q, s]) => Math.abs(Math.hypot(x - p, z - q) - s))); if (e < 1.4 || Math.hypot(x - h.x, z - h.z) < 6 || (e > 4.5 && plant > 1.6 && i < 70) || this.haunts.some(o => o !== h && Math.hypot(o.x - x, o.z - z) < 6)) continue; h.x = x; h.z = z; break; }
    h.left = r.range(240, 420); return h;
  }
  /** Na een vangst trekt de karper verder; een meervalkuil blijft. */
  moved(fish: 'karper' | 'meerval', x: number, z: number) { if (fish === 'karper') { const h = this.haunts.filter(h => h.fish === fish).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (h && this.rng.next() < 0.5) this.lair(h); } }
  /** Hoe goed zwaar aas hier ligt (0..1). Meerval bijt alleen vanaf de boot goed. */
  big(fish: 'karper' | 'meerval', x: number, z: number, boat: boolean): number { const R = fish === 'karper' ? 3.2 : 6.5, d = Math.min(...this.haunts.filter(h => h.fish === fish).map(h => Math.hypot(h.x - x, h.z - z))); return fish === 'meerval' && !boat ? 0 : 0.08 + 0.92 * Math.exp(-((d / R) ** 2)); }
  /** Zoekt een nieuwe plek en een nieuwe soort; de eerste school ligt altijd binnen handbereik. */
  private settle(s: School, easy = false) {
    const r = this.rng, odds = WHITES.map(w => this.w.fish[w.id] * FEED[this.sky].bite[w.id] * (0.55 + 0.45 * w.common)); let q = r.next() * odds.reduce((a, b) => a + b, 0);
    s.kind = WHITES[odds.findIndex(o => (q -= o) <= 0)]?.id ?? 'blankvoorn'; const ox = s.tx, oz = s.tz;
    for (let i = 0; i < 80; i++) {
      let x: number, z: number;
      if (s.bank) { const a = easy ? r.range(-0.25, 0.25) : r.range(-1.1, 1.1), d = easy ? 6.3 : r.range(4.9, i % 3 ? 8.4 : 11.5); x = this.w.bank.x + Math.sin(a) * d; z = this.w.bank.z + Math.cos(a) * d; }
      else { const [bx, bz, w] = this.w.weeds[Math.floor(r.next() * this.w.weeds.length)], a = r.range(0, 6.283); x = bx + Math.cos(a) * w; z = bz + Math.sin(a) * w; }
      const edge = this.w.shore(x, z); if (edge < 0.9 || (this.w.hug && s.bank && edge > 2.6 && i < 60) || (!easy && Math.hypot(x - ox, z - oz) < 3.2) || this.schools.some(o => o !== s && Math.hypot(o.tx - x, o.tz - z) < 2.8)) continue;
      s.tx = x; s.tz = z; break;
    }
    s.level = clamp(whiteOf(s.kind)!.level + r.range(-0.24, 0.24), 0.18, 1); s.nerve = 0; s.left = r.range(140, 280);
  }
  /** Het weer geeft een aanwijzing, maar is geen garantie. */
  private pickStyle() {
    const by: Style = this.sky === 'zon' || this.sky === 'schemer' || this.sky === 'mist' ? 'traag' : this.sky === 'avond' || this.sky === 'wolken' ? 'snel' : 'stop', was = this.style, all: Style[] = ['traag', 'stop', 'snel'];
    this.style = this.turn === 0 || this.rng.next() < 0.5 ? by : all[Math.floor(this.rng.next() * 3) % 3]; if (this.turn && this.style === was) this.style = all[(all.indexOf(was) + 1) % 3]; this.turn = this.rng.range(200, 330);
  }
  step(dt: number, pikes: { x: number; z: number; spooked: number; pike: { hunger: number } }[] = []) {
    if ((this.turn -= dt) <= 0) { this.turn = 1; this.pickStyle(); }
    for (const [k, v] of this.known) { const n = v - dt / 420; if (n <= 0) this.known.delete(k); else this.known.set(k, n); }
    for (const s of this.schools) {
      s.nerve = Math.max(0, s.nerve - dt / 420); if ((s.left -= dt) <= 0) this.settle(s);
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz); if (d > 0.05) { const v = Math.min(d, 0.45 * dt) / d; s.x += dx * v; s.z += dz * v; }
      if ((s.sign -= dt) <= 0) { s.sign = this.rng.range(7, 15) * (1 + 1.5 * s.nerve); this.burst.push({ s, n: s.kind === 'brasem' ? 9 : s.kind === 'baars' ? 1 : 3, t: 0 }); }
    }
    for (const b of this.burst) if ((b.t -= dt) <= 0) { b.n--; b.t = b.s.kind === 'brasem' ? 0.28 : 0.7; const a = this.rng.range(0, 6.283), q = b.s.kind === 'brasem' ? 0.35 : 1.1 * Math.sqrt(this.rng.next()); this.signs.push({ type: SIGN[b.s.kind], x: b.s.x + Math.cos(a) * q, z: b.s.z + Math.sin(a) * q }); }
    this.burst = this.burst.filter(b => b.n > 0);
    for (const h of this.haunts) { if ((h.left -= dt) <= 0) this.lair(h); if ((h.sign -= dt) <= 0) { h.sign = this.rng.range(14, 30); const a = this.rng.range(0, 6.283); this.signs.push({ type: h.fish === 'karper' ? 'rol' : 'brok', x: h.x + Math.cos(a), z: h.z + Math.sin(a) }); } }
    // Een jagende snoek verraadt zich af en toe
    for (const p of pikes) if (p.spooked < 0.4 && this.rng.next() < dt * 0.012 * p.pike.hunger) this.signs.push({ type: 'jacht', x: p.x, z: p.z });
    if (this.signs.length > 12) this.signs.splice(0, this.signs.length - 12);
  }
  /** Hoe goed vissen dit aas inmiddels kennen (0..1). */
  wise(kind: SpeciesId, bait: string) { return Math.min(0.88, this.known.get(`${kind}/${bait}`) ?? 0); }
  /** Hoe goed je bij een school ligt en vist: plek, diepte en rust. */
  match(s: School, x: number, z: number, level: number) { return Math.exp(-Math.pow(Math.hypot(s.x - x, s.z - z) / REACH, 2)) * Math.exp(-Math.pow((level - s.level) / 0.17, 2)); }
  near(x: number, z: number): School { return this.schools.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }
  why(x: number, z: number, level: number, bait: BaitId): Why {
    const s = this.near(x, z); if (Math.hypot(s.x - x, s.z - z) > REACH * 1.15) return 'plek'; if (s.nerve > 0.5) return 'schuw';
    if (whiteOf(s.kind)!.taste[bait] < 0.3 || this.wise(s.kind, bait) > 0.45) return 'aas'; return Math.abs(level - s.level) > 0.2 ? 'diepte' : '';
  }
  /** Een vis eruit maakt de rest wijzer; een verspeelde vis slaat alarm. */
  took(kind: SpeciesId, bait: string, landed: boolean, s: School | null, calm = 1) {
    const k = `${kind}/${bait}`; this.known.set(k, Math.min(1, (this.known.get(k) ?? 0) + (landed ? 0.27 : 0.12)));
    if (s) { s.nerve += (landed ? 0.27 : 0.45) * calm * (this.w.shy ?? 1); if (s.nerve > 0.8) this.settle(s); }
  }
  scare(s: School | null) { if (s && (s.nerve += 0.08) > 0.8) this.settle(s); }
  /** Lokvoer haalt de dichtstbijzijnde school naar je toe en houdt hem daar. */
  feed(x: number, z: number) { const s = this.near(x, z); s.tx = x; s.tz = z; s.left = Math.max(s.left, 180); s.nerve *= 0.4; }
  /** Past je manier van inhalen bij wat de snoek nu wil? `pace` = gemiddelde snelheid (0..1), `jerky` = hoe onregelmatig (0..1). */
  suits(pace: number, jerky: number): number {
    if (this.style === 'traag') return clamp((0.72 - pace) / 0.25, 0, 1) * clamp(pace / 0.15, 0, 1); if (this.style === 'snel') return clamp((pace - 0.62) / 0.25, 0, 1) * (1 - 0.5 * jerky);
    return clamp(jerky * 2.2, 0, 1);
  }
}
