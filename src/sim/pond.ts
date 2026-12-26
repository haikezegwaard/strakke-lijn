/** De plas in bovenaanzicht: x naar het oosten, z naar het noorden, in meters. */
import { Rng, clamp } from './rng.ts';
import { spawnPike, type Pike } from './pike.ts';
import { Swim } from './swim.ts';
import { HUNTERS, spawnHunter, type HunterId } from './hunters.ts';
import type { SkyId } from './sky.ts';
import type { SpeciesId } from './white.ts';
import { PLACES, type Place, type PlaceId } from './places.ts';

/** De gekozen stek. Alles hieronder verandert mee met `setPlace`. */
export let place: Place = PLACES[0];
/** Afstand tot de oever; positief in het water. */
export const shore = (x: number, z: number) => place.shore(x, z);
/** Afstand van het midden tot de oever, per richting. */
export function shoreR(a: number): number { const c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 130; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (shore(c * m, s * m) > 0) lo = m; else hi = m; } return lo; }
/** Duwt een punt terug tot minstens `min` meter uit de kant. */
export function keepIn(p: { x: number; z: number }, min: number) { const s = shore(p.x, p.z); if (s >= min) return; const e = 0.2, gx = shore(p.x + e, p.z) - s, gz = shore(p.x, p.z + e) - s, l = Math.hypot(gx, gz) || 1; p.x += (gx / l) * (min - s); p.z += (gz / l) * (min - s); }

/** Plantenbedden: [x, z, straal]. */
export const WEEDS: [number, number, number][] = [...place.weeds];
export const WEED_HEIGHT = 1.3;
export const weedAt = (x: number, z: number) => { let m = 0; for (const [a, b, r] of WEEDS) m = Math.max(m, clamp((1 - Math.hypot(x - a, z - b) / r) * 2.2, 0, 1)); return m; };

export function depth(x: number, z: number): number {
  const d = shore(x, z); if (d <= 0) return 0;
  let y = 0.3 + place.deep * clamp(d / place.slope, 0, 1);
  for (const [a, b, r, h] of place.shapes) y += h * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r)) * clamp(d / 8, 0, 1);
  return Math.max(y, 0.2);
}
/** Dezelfde stek voor de videokaart, uit dezelfde getallen. */
const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`), v3 = (c: number[]) => `vec3(${c.map(f).join(',')})`;
export const pondGlsl = () => `
const vec3 BODY=${v3(place.body)}, CLEAR=${v3(place.clear)}, GROUND0=${v3(place.ground[0])}, GROUND1=${v3(place.ground[1])}; const float WAVE=${f(place.wave)}; const vec2 FLOW=vec2(${f(place.flow?.[0] ?? 0)},${f(place.flow?.[1] ?? 0)}); const float PEB=${place.id === 'berg' ? '1.' : '0.'}, SLAB=${place.id === 'gracht' ? '1.' : '0.'};
float shore(vec2 p){ ${place.glsl} }
float weed(vec2 p){ float m=0.; ${(place.bare ? [] : WEEDS).map(([a, b, r]) => `m=max(m,clamp((1.-length(p-vec2(${f(a)},${f(b)}))/${f(r)})*2.2,0.,1.));`).join(' ')} return m; }
float bed(vec2 p,float d){ if(d<=0.) return 0.; float k=clamp(d/8.,0.,1.),y=.3+${f(place.deep)}*clamp(d/${f(place.slope)},0.,1.); vec2 q; ${place.shapes.map(([a, b, r, h]) => `q=p-vec2(${f(a)},${f(b)}); y+=${f(h)}*exp(-dot(q,q)/${f(r * r)})*k;`).join(' ')} return max(y,.2); }
`;

/** Vaste plek op de zuidoever; je kijkt naar het noorden. */
export const BANK = { x: 0, z: 0 };
export function setPlace(id: PlaceId) { place = PLACES.find(p => p.id === id) ?? PLACES[0]; WEEDS.splice(0, WEEDS.length, ...place.weeds); BANK.z = -shoreR(-Math.PI / 2) - 0.9 + (place.pier && place.pier + 0.9); }
setPlace('plas');

export interface Resident { pike: Pike; x: number; z: number; spooked: number; /** Zonder soort is het een snoek. */ species?: SpeciesId }
export class Pond {
  /** Trekkende scholen; zonder `swim` gedraagt de plas zich overal gelijk (voor tests van losse onderdelen). */
  swim: Swim | null = null;
  live(sky?: SkyId) { this.swim = new Swim(Math.floor(this.rng.next() * 2 ** 31), { shore, bank: { ...BANK }, fish: place.fish, weeds: WEEDS, hug: place.hug, shy: place.shy, depth }, sky); this.gather(); return this; }
  /** Baars, snoekbaars en roofblei jagen in groepjes en pakken kunstaas. `hunters` is alles bij elkaar. */
  packs: { id: HunterId; wide: boolean; at: Resident[] }[] = []; hunters: Resident[] = [];
  private gather() {
    this.packs = Array.from({ length: 4 }, () => ({ id: 'baars' as HunterId, wide: false, at: [] }));
    for (const id of ['snoekbaars', 'roofblei'] as const) for (let i = 0; i < 5; i++) if (this.rng.next() < place.hunt[id] * (i < 3 ? 0.62 : 0.8)) this.packs.push({ id, wide: i > 2, at: [] });
    for (const p of this.packs) this.pod(p);
  }
  /** Zoekt een plek die bij de soort past: baars bij de kant, snoekbaars in het diepste, roofblei in open water. */
  private pod(p: Pond['packs'][number]) {
    const r = this.rng, big = r.next(); let x = BANK.x, z = BANK.z + 12, best = -1;
    for (let k = 0; k < 80; k++) {
      const a = p.wide ? r.range(0, 6.283) : r.range(-1.05, 1.05), d = p.wide ? r.range(4, 60) : r.range(p.id === 'baars' ? 8 : 10, 27), o = p.wide ? { x: 0, z: 0 } : BANK, px = o.x + Math.sin(a) * d, pz = o.z + Math.cos(a) * d, e = shore(px, pz); if (e < 1.3) continue;
      if (p.id === 'baars') { if (e < 6 || weedAt(px, pz) > 0.05 || k > 40) { x = px; z = pz; break; } }
      else { const v = p.id === 'snoekbaars' ? depth(px, pz) + r.next() * 0.9 : Math.min(e, 9) / 9 + r.next(); if (v > best) { best = v; x = px; z = pz; } if (k > 14 && best > 0) break; }
    }
    p.at = Array.from({ length: HUNTERS[p.id].pod }, () => { const q = { x: x + r.range(-1.6, 1.6), z: z + r.range(-1.6, 1.6) }; keepIn(q, 1); return { species: p.id, pike: spawnHunter(r, p.id, big, place.boost), x: q.x, z: q.z, spooked: 0 }; });
    this.hunters = this.packs.flatMap(p => p.at);
  }
  /** Vangnet: groeit zolang er geen mooie vis is gevangen (0..1,5). */
  luck = 0;
  readonly rng: Rng;
  readonly fish: Resident[];
  constructor(seed: number) {
    this.rng = new Rng(seed);
    this.fish = WEEDS.map(([x, z, r]) => this.settle(x, z, r * 0.75));
    const R = Math.min(shoreR(0), 60); while (this.fish.length < 13) { const x = this.rng.range(-R, R), z = this.rng.range(-R, R), d = shore(x, z); if (d > 2.5 && d < 9) this.fish.push(this.settle(x, z, 0)); }
  }
  private settle(x: number, z: number, r: number): Resident {
    const a = this.rng.range(0, 6.283), q = r * this.rng.range(0.4, 1);
    return { pike: spawnPike(this.rng, place.boost + 0.35 * this.luck), x: x + Math.cos(a) * q, z: z + Math.sin(a) * q, spooked: 0 };
  }
  /** Roeien of ankeren vlak boven een snoek maakt hem schuw; hij kalmeert langzaam. */
  disturb(x: number, z: number, noise: number, dt: number) {
    for (const f of this.fish) { const d = Math.hypot(f.x - x, f.z - z); f.spooked = clamp(f.spooked + (noise * clamp(1 - d / 8, 0, 1) * 0.5 - 0.012) * dt, 0, 1); }
  }
  /** Na een vangst zwemt er een andere snoek naar een van de stekken. */
  replace(r: Resident) { if (r.species) { r.spooked = 1; return; } const [x, z, w] = WEEDS[Math.floor(this.rng.next() * WEEDS.length)]; Object.assign(r, this.settle(x, z, w * 0.75)); }
  /** Tussen twee worpen zwemt een deel van de snoeken naar een andere stek; er blijven er altijd een paar binnen bereik van de kant. */
  mix() {
    const r = this.rng, near = (f: { x: number; z: number }) => { const d = Math.hypot(f.x - BANK.x, f.z - BANK.z); return d > 8 && d < 34; };
    const move = (f: Resident, bank: boolean) => {
      for (let i = 0; i < 60; i++) {
        let x: number, z: number;
        if (bank) { const a = r.range(-1.05, 1.05), d = r.range(11, 33); x = BANK.x + Math.sin(a) * d; z = BANK.z + Math.cos(a) * d; }
        else { const [bx, bz, w] = WEEDS[Math.floor(r.next() * WEEDS.length)], a = r.range(0, 6.283); x = bx + Math.cos(a) * w * 0.7; z = bz + Math.sin(a) * w * 0.7; }
        if (shore(x, z) > 1.8) { f.x = x; f.z = z; f.spooked *= 0.3; break; }
      }
      f.pike.hunger = r.range(0.45, 1);
    };
    for (const p of this.packs) if (p.at.every(f => f.spooked > 0.6) || r.next() < 0.22) this.pod(p);
    for (const f of this.fish) if (r.next() < (f.spooked > 0.6 ? 0.9 : 0.35)) move(f, r.next() < 0.35);
    let n = this.fish.filter(near).length;
    while (n < 5) { const far = this.fish.filter(f => !near(f)); move(far[Math.floor(r.next() * far.length)], true); const now = this.fish.filter(near).length; if (now === n) break; n = now; }
  }
}
