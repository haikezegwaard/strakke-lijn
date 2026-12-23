/** De plas in bovenaanzicht: x naar het oosten, z naar het noorden, in meters. */
import { Rng, clamp } from './rng.ts';
import { spawnPike, type Pike } from './pike.ts';

/** Afstand van het midden tot de oever, per richting. */
export const shoreR = (a: number) => 40 + 5 * Math.sin(2 * a + 0.6) + 3 * Math.sin(3 * a + 2) + 1.6 * Math.sin(5 * a + 1);
/** Afstand tot de oever; positief in het water. */
export const shore = (x: number, z: number) => (shoreR(Math.atan2(z, x)) - Math.hypot(x, z)) * 0.93;

/** Plantenbedden: [x, z, straal]. */
export const WEEDS: [number, number, number][] = [
  [-2, -14, 6.5], [20, -19, 6], [-25, -13, 6], [-27, 10, 7], [-8, 27, 6.5], [18, 23, 5.5], [32, 3, 6], [6, 6, 4],
];
export const WEED_HEIGHT = 1.3;
export const weedAt = (x: number, z: number) => { let m = 0; for (const [a, b, r] of WEEDS) m = Math.max(m, clamp((1 - Math.hypot(x - a, z - b) / r) * 2.2, 0, 1)); return m; };

/** Ondieptes en kuilen: [x, z, straal, hoogteverschil]. */
export const SHAPES: [number, number, number, number][] = [[6, 6, 7, -1.5], [-14, -2, 9, 1.3], [16, 4, 8, 1.1], [-2, -14, 8, -0.5]];
export function depth(x: number, z: number): number {
  const d = shore(x, z); if (d <= 0) return 0;
  let y = 0.3 + 2.8 * clamp(d / 13, 0, 1);
  for (const [a, b, r, h] of SHAPES) y += h * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r)) * clamp(d / 8, 0, 1);
  return Math.max(y, 0.2);
}
/** Dezelfde plas voor de videokaart, uit dezelfde getallen. */
const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`);
export const POND_GLSL = `
float shore(vec2 p){ float a=atan(p.y,p.x); return (40.+5.*sin(2.*a+.6)+3.*sin(3.*a+2.)+1.6*sin(5.*a+1.)-length(p))*.93; }
float weed(vec2 p){ float m=0.; ${WEEDS.map(([a, b, r]) => `m=max(m,clamp((1.-length(p-vec2(${f(a)},${f(b)}))/${f(r)})*2.2,0.,1.));`).join(' ')} return m; }
float bed(vec2 p,float d){ if(d<=0.) return 0.; float k=clamp(d/8.,0.,1.),y=.3+2.8*clamp(d/13.,0.,1.); vec2 q; ${SHAPES.map(([a, b, r, h]) => `q=p-vec2(${f(a)},${f(b)}); y+=${f(h)}*exp(-dot(q,q)/${f(r * r)})*k;`).join(' ')} return max(y,.2); }
`;

/** Vaste plek op de zuidoever; je kijkt naar het noorden. */
export const BANK = { x: 0, z: -shoreR(-Math.PI / 2) - 0.9 };

export interface Resident { pike: Pike; x: number; z: number; spooked: number }
export class Pond {
  readonly rng: Rng;
  readonly fish: Resident[];
  constructor(seed: number) {
    this.rng = new Rng(seed);
    this.fish = WEEDS.map(([x, z, r]) => this.settle(x, z, r * 0.75));
    while (this.fish.length < 13) { const x = this.rng.range(-36, 36), z = this.rng.range(-36, 36), d = shore(x, z); if (d > 2.5 && d < 9) this.fish.push(this.settle(x, z, 0)); }
  }
  private settle(x: number, z: number, r: number): Resident {
    const a = this.rng.range(0, 6.283), q = r * this.rng.range(0.4, 1);
    return { pike: spawnPike(this.rng), x: x + Math.cos(a) * q, z: z + Math.sin(a) * q, spooked: 0 };
  }
  /** Roeien of ankeren vlak boven een snoek maakt hem schuw; hij kalmeert langzaam. */
  disturb(x: number, z: number, noise: number, dt: number) {
    for (const f of this.fish) { const d = Math.hypot(f.x - x, f.z - z); f.spooked = clamp(f.spooked + (noise * clamp(1 - d / 8, 0, 1) * 0.5 - 0.012) * dt, 0, 1); }
  }
  /** Na een vangst zwemt er een andere snoek naar een van de stekken. */
  replace(r: Resident) { const [x, z, w] = WEEDS[Math.floor(this.rng.next() * WEEDS.length)]; Object.assign(r, this.settle(x, z, w * 0.75)); }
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
    for (const f of this.fish) if (r.next() < (f.spooked > 0.6 ? 0.9 : 0.35)) move(f, r.next() < 0.35);
    let n = this.fish.filter(near).length;
    while (n < 5) { const far = this.fish.filter(f => !near(f)); move(far[Math.floor(r.next() * far.length)], true); const now = this.fish.filter(near).length; if (now === n) break; n = now; }
  }
}
