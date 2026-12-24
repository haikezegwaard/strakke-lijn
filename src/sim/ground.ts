/** Zwaar aas op de bodem: werpen, laten zinken en wachten tot de beetmelder gaat. Karper op boilies, meerval op een tros wormen. */
import { clamp } from './rng.ts';
import { BIGS, isBig, spawnBig, type BigId } from './big.ts';
import { FEED } from './sky.ts';
import { DT, Game, type Cause, type Input, type Stand } from './game.ts';
import { GROUND, type Lure } from './lures.ts';
import type { Tackle } from './tackle.ts';
import { Pond, depth, keepIn, place, shore } from './pond.ts';

export class Ground extends Game {
  readonly kind: BigId;
  /** Ligt je aas stil op de bodem? En hoelang al (s). */
  lying = false; lie = 0;
  /** Tikjes op de beetmelder: telt op bij elke piep. */
  beeps = 0; private nextBeep = 0;
  /** Lokvoer in de buurt (s). */
  chum = 0;
  private sniff = 0; private pullIn = 0; private runX = 0; private runZ = 0;
  constructor(seed: number, bait: Lure = GROUND[0], pond: Pond = new Pond(seed).live(), stand?: Stand, tackle?: Tackle) {
    super(seed, bait, pond, stand, tackle); this.kind = bait.id === 'tros' ? 'meerval' : 'karper'; this.species = this.kind; const b = BIGS[this.kind];
    this.stamina = b.tire; this.twist = 0.055; this.chafe = this.kind === 'karper' ? 4 : 1; this.soft = 0.4 * this.tackle.breakN; this.fresh();
  }
  /** Een heel zware vis trekt wel harder, maar niet evenredig: anders duurt de dril minutenlang. */
  private heft() { this.vigor = BIGS[this.kind].power * Math.pow(Math.max(1, this.fish.mass / 6), -0.32); }
  private fresh() { this.who = { pike: spawnBig(this.rng, this.kind, place.boost + 0.5 * this.pond.luck), x: 0, z: 0, spooked: 0 }; this.pos = { x: this.lure.x, y: 9, z: this.lure.z, vx: 0, vy: 0, vz: 0 }; this.heft(); }
  /** Hoe goed je aas ligt (0..1). */
  get spot(): number { return this.easy ? 1 : this.pond.swim?.big(this.kind, this.lure.x, this.lure.z, this.stand.boat) ?? 0.5; }
  protected override splashDown() { this.lying = false; this.lie = 0; this.sniff = 0; this.mood = 'rust'; this.pullIn = 0; this.fresh(); this.setPhase('binnenvissen'); }
  protected override lose() { this.finish('kwijt'); }

  protected override retrieve(input: Input, dt: number) {
    if (this.stuck) { this.tug(input, dt); return; }
    const l = this.lure, deep = depth(l.x, l.z); this.chum = Math.max(0, this.chum - dt);
    // Een kind drukt al snel op de knop: dan pas inhalen als hij blijft vasthouden
    this.pullIn = input.reel ? this.pullIn + dt : 0; const reel = input.reel && (!this.kid || this.pullIn > (this.lie > 45 ? 0.8 : 6));
    const v = reel ? this.tackle.lureSpeed : 0, t = this.tip(), th = Math.hypot(t.x - l.x, t.z - l.z) || 1; this.winding = v; l.u += (v - l.u) * Math.min(1, 5 * dt);
    l.x += ((t.x - l.x) / th) * l.u * dt; l.z += ((t.z - l.z) / th) * l.u * dt; l.vy += ((l.u > 0.2 ? -0.35 * l.u : 1.1) - l.vy) * Math.min(1, 5 * dt); l.y = clamp(l.y + l.vy * dt, 0.05, Math.max(deep - 0.04, 0.05));
    this.lineOut = this.reach(l); this.tension = 1.2 + 4 * l.u;
    if (l.u > 0.15) { this.lying = false; this.lie = 0; this.sniff = 0; this.mood = 'rust'; if (this.reach(l) < 2) { this.lineOut = 0; this.setPhase('klaar'); } return; }
    if (l.y > deep - 0.1) { this.lying = true; this.lie += dt; } if (!this.lying) return;
    const p = this.pos;
    if (!this.sniff) {
      const rate = this.spot * FEED[this.sky].bite[this.kind] * (place.big?.[this.kind] ?? 0.5) * (this.chum > 0 ? 1.8 : 1) * (this.easy ? 2.4 : this.mid ? 1.5 : 1) * (1 - 0.15 * this.flow) / 17;
      if (this.lie > 2 && this.rng.next() < rate * dt) {
        if (this.legend && isBig(this.legend.species)) this.who = { pike: this.legend.pike, x: l.x, z: l.z, spooked: 0 }; this.heft();
        this.sniff = this.rng.range(2.5, 6); this.nextBeep = 0.4; this.mood = 'merkt'; const a = this.rng.range(0, 6.283); p.x = l.x + Math.cos(a) * 1.6; p.z = l.z + Math.sin(a) * 1.6; p.y = Math.max(deep - 0.25, 0.2); keepIn(p, 0.8);
      }
      return;
    }
    // Hij keurt het aas: losse piepjes, dan de aanbeet
    this.sniff -= dt; const k = Math.min(1, 1.2 * dt); p.x += (l.x - p.x) * k; p.z += (l.z - p.z) * k; p.y += (Math.max(deep - 0.15, 0.2) - p.y) * k; this.tension += 1.5 * Math.max(0, Math.sin(this.time * 9));
    if ((this.nextBeep -= dt) <= 0) { this.nextBeep = this.rng.range(0.6, 1.9); this.beeps++; }
    if (this.sniff <= 0) { this.sniff = 0; this.mood = 'volgt'; const a = Math.atan2(p.x - this.stand.x, p.z - this.stand.z) + this.rng.range(-0.8, 0.8); this.runX = Math.sin(a); this.runZ = Math.cos(a); p.x = l.x; p.z = l.z; this.setPhase('aanbeet'); }
  }
  /** Hij zwemt weg met je aas; de vrijloop geeft lijn en de beetmelder loopt door. */
  protected override bite(input: Input, dt = DT) {
    const p = this.pos, s = BIGS[this.kind], v = 0.9 * Math.min(1, this.phaseTime * 1.5); p.vx = this.runX * v; p.vz = this.runZ * v; p.x += p.vx * dt; p.z += p.vz * dt; if (shore(p.x, p.z) < 1.2) { this.runX *= -1; this.runZ *= -1; } keepIn(p, 1); this.lure.x = p.x; this.lure.z = p.z; this.lure.y = p.y = clamp(p.y, 0.2, Math.max(depth(p.x, p.z) - 0.15, 0.2));
    if ((this.nextBeep -= dt) <= 0) { this.nextBeep = 0.13; this.beeps++; } this.tension = 4 + 2 * Math.sin(this.phaseTime * 21);
    if (input.rodUp || input.reel) { this.strike(this.kid || this.phaseTime > s.wait ? 1 : 0.4); return; }
    if (this.phaseTime > s.run * (this.kid ? 1.6 : 1) * (1 - 0.2 * this.flow)) this.finish('te-laat');
  }
  protected override finish(cause: Cause) { if (cause === 'geland') this.pond.swim?.moved(this.kind, this.lure.x, this.lure.z); super.finish(cause); }
  protected override excuse(cause: string): string | null {
    const d = this.kind === 'meerval'; if (cause === 'uitgescheurd' && this.twisted > 5) return 'Je draaide door terwijl hij lijn nam, en zo werkte de haak zich los. Stop met draaien zolang de slip ratelt.';
    return ({ 'te-laat': 'Hij zwom weg met je aas en spuugde het uit. Sla aan als de beetmelder doorloopt.', uitgescheurd: d ? 'De haak scheurde uit. Laat hem even weglopen voor je aanslaat, en geef lijn als hij sprint.' : 'De haak scheurde uit. Een karper heeft een zachte bek: zet de slip lichter.',
      plant: 'Hij trok je lijn door de planten. Houd meer druk als hij die kant op zwemt.', kwijt: 'Je montage zat vast en de lijn knapte. Leg hem iets verder van de kant.' } as Record<string, string>)[cause] ?? null;
  }
}
