/** Vissen met de vaste stok: geen molen, de lijn zit aan de top. Alles draait om de dobber. */
import { Rng, clamp } from './rng.ts';
import { DT, Game, type Input, type Stand, type Result, type Cause } from './game.ts';
import type { Lure } from './lures.ts';
import { tensionFor, type Tackle } from './tackle.ts';
import { burstForce } from './pike.ts';
import { Pond, depth, keepIn, place, shore } from './pond.ts';
import { FEED } from './sky.ts';
import type { School, Why } from './swim.ts';
import { WHITES, appetite, spawnWhite, whiteOf, type BaitId, type White } from './white.ts';

/** Vaste stok van 5,3 meter met nylon; de haaklijn is de zwakste schakel. */
export const STOK: Tackle = { breakN: 13, stretch: 0.2, rodSoft: 9, rodStiff: 70, rodLength: 5, lureSpeed: 0, reelSpeed: 0, reelStallN: 1, stick: 1, steel: false };
/** Lengte van stok en lijn. Carbon is langer en taaier: je komt bij dieper water. */
export const POLES = {
  bamboe: { len: 5.3, line: 4.8, tackle: STOK },
  carbon: { len: 7.2, line: 6.6, tackle: { ...STOK, breakN: 19, rodSoft: 11, rodStiff: 95, rodLength: 6.8 } },
};
/** Hoek van de stok: laag boven het water tot bijna rechtop. */
export const poleAngle = (rod: number) => 0.2 + 1.1 * rod;
type Stage = 'geen' | 'komt' | 'proeft';

/** Middelste stand: zoveel seconden kun je tegen een trekkende vis in blijven hangen. */
export const SNAP = 2;
export class Pole extends Game {
  override readonly pole = true;
  /** Afstand van dobber tot haak in meters: zelf af te stellen. */
  deep = 0.8;
  /** Dobber: plek op het water, hoe diep hij onder is (m) en hoe scheef hij ligt (0..1). */
  float = { x: 0, z: 0, dip: 0, lean: 1 };
  /** Lijn strak in de stroming (0..1): je aas tilt op en niemand bijt. */
  drag = 0;
  /** Aas opgegeten; van boven zie je dat niet. */
  bare = false;
  /** Er is een portie aas op: opgegeten, vis gehaakt of verspeeld. */
  get used() { return this.bare || this.phase === 'dril' || this.phase === 'einde'; }
  /** Lokvoer op de stek: seconden dat het nog werkt. */
  chum = 0;
  /** Te vroeg geslagen, en het aantal keren dat je hebt ingelegd. */
  early = 0; swings = 0;
  private dipV = 0; private from = { x: 0, z: 0 }; private to = { x: 0, z: 0 };
  private stage: Stage = 'geen'; private left = 0; private nibbles = 0; private pulse = 0; private kind: White = WHITES[0]; private was = false; private up = 0; private quiet = 0; private away = { x: 0, z: 0 };

  readonly len: number; readonly line: number;
  constructor(seed: number, bait: Lure, pond: Pond, stand: Stand, kind: keyof typeof POLES = 'bamboe', extra: { elastic?: boolean; net?: boolean } = {}) { const p = POLES[kind]; super(seed, bait, pond, stand, { ...p.tackle, breakN: p.tackle.breakN * (extra.elastic ? 1.45 : 1), net: extra.net }); this.len = p.len; this.line = p.line; this.rod = 0; }

  override tip() { const a = poleAngle(this.rod), f = 0.25 + this.len * Math.cos(a); return { x: this.stand.x + Math.sin(this.aim) * f, y: -(1.35 + this.len * Math.sin(a)), z: this.stand.z + Math.cos(this.aim) * f }; }
  /** Verste plek waar dobber en haak bij deze afstelling kunnen komen. */
  get far() { const a = poleAngle(0), h = 1.35 + this.len * Math.sin(a), l = Math.max(this.line - this.deep, h + 0.15); return 0.1 + this.len * Math.cos(a) + Math.sqrt(l * l - h * h); }
  /** Zo diep hangt het aas ten opzichte van de bodem: 1 = op de bodem. */
  get level() { return clamp(this.deep / Math.max(depth(this.float.x, this.float.z), 0.2), 0, 1); }
  /** Te diep afgesteld: het lood ligt op de bodem en de dobber valt om. */
  get flat() { return this.deep > depth(this.float.x, this.float.z) + 0.1; }

  override cast(power: number, aim = this.aim) {
    if (this.phase !== 'klaar') return;
    this.aim = aim; const near = this.len - 1; let d = near + (this.far - near) * clamp(power, 0, 1); const s = Math.sin(aim), c = Math.cos(aim);
    while (d > 2.6 && shore(this.stand.x + s * d, this.stand.z + c * d) < 0.8) d -= 0.2;
    this.from = { x: this.stand.x + s * 2, z: this.stand.z + c * 2 }; this.to = { x: this.stand.x + s * d, z: this.stand.z + c * d };
    this.drag = 0; this.bare = false; this.stage = 'geen'; this.mood = 'rust'; this.quiet = this.rng.range(1.5, 4); this.swings++; this.tension = 0; this.rod = 0; this.up = 0; this.was = false;
    this.lure = { x: this.from.x, y: -1.3, z: this.from.z, vx: 0, vy: 0, vz: 0, u: 0 }; this.setPhase('vlucht');
  }

  override step(input: Input, dt = DT) {
    if (this.phase === 'einde' || this.phase === 'klaar') return;
    this.time += dt; this.phaseTime += dt; this.chum = Math.max(0, this.chum - dt);
    if (this.easy && this.phase === 'dril') input = { ...input, rodUp: (input.rodUp || this.phaseTime > 14) && this.tension < this.tackle.breakN * 0.45 }; // na een tijdje helpt het spel mee
    const strike = input.rodUp && !this.was; this.was = input.rodUp;
    const go = this.phase === 'dril' ? (input.rodUp ? 0.85 : this.easy && this.tension < this.tackle.breakN * 0.45 ? -0.2 : -1.1) : input.rodUp ? 1.5 : -1.2;
    if (this.phase !== 'vlucht') this.rod = clamp(this.rod + go * dt, 0, 1);
    if (this.phase === 'vlucht') this.swing(dt);
    else if (this.phase === 'dril') this.play(input, dt);
    else this.watch(strike, input.rodUp, dt);
  }

  private swing(dt: number) {
    const t = clamp(this.phaseTime / 0.95, 0, 1), k = t * (2 - t), l = this.lure;
    l.x = this.from.x + (this.to.x - this.from.x) * k; l.z = this.from.z + (this.to.z - this.from.z) * k; l.y = -(1.3 * (1 - t) + 0.75 * Math.sin(Math.PI * t) * (1 - 0.4 * t));
    void dt; if (t < 1) return;
    l.y = 0.02; this.float = { x: this.to.x, z: this.to.z, dip: 0.02, lean: 1 }; if (this.kid) this.deep = Math.max(0.3, Math.min(this.deep, depth(this.to.x, this.to.z) * 0.8)); this.dipV = 0; this.lineOut = this.line; this.setPhase('binnenvissen'); this.hang(shore(this.to.x, this.to.z) + 0.15);
  }
  protected override lose() { this.end('kwijt'); }

  /** Dobber in de gaten houden: aas zakt, vis komt kijken, tikt en neemt. */
  private watch(strike: boolean, up: boolean, dt: number) {
    if (this.stuck) { this.tug({ reel: false, rodUp: up, drag: 0 }, dt); this.float.lean += (0.8 - this.float.lean) * Math.min(1, 4 * dt); if (!this.stuck && this.phase === 'binnenvissen') { this.up = 0; this.quiet = 2; this.tension = 0; } return; }
    const l = this.lure, f = this.float, bed = depth(f.x, f.z), p = this.pos, b = this.bait.id as BaitId;
    const want = Math.min(this.deep, bed - 0.02), down = l.y >= want - 0.01;
    if (!down) l.y = Math.min(want, l.y + 0.33 * dt); l.vy = down ? 0 : 0.33; l.x = f.x; l.z = f.z;
    // Stroming neemt de dobber mee tot de lijn strak staat
    if (place.flow && !this.kid && this.phase === 'binnenvissen') { const nx = f.x + place.flow[0] * dt, nz = f.z + place.flow[1] * dt; if (Math.hypot(nx - this.stand.x, nz - this.stand.z) < this.far && shore(nx, nz) > 0.7) { f.x = nx; f.z = nz; this.drag = Math.max(0, this.drag - dt); } else this.drag = Math.min(1, this.drag + 2 * dt); l.x = f.x; l.z = f.z; }
    // Dobber: gaat rechtop staan zodra het lood hangt, valt om als het lood op de bodem ligt
    let to = 0, lean = this.flat && down ? 0.93 : Math.max(0.6 * this.drag, clamp(1 - l.y / Math.min(0.3, want), 0, 1));
    this.pulse = Math.max(0, this.pulse - dt);

    if (this.phase === 'aanbeet') {
      const t = this.phaseTime, k = clamp(t / 0.35, 0, 1);
      if (this.kind.take === 'plat') { to = t < 0.9 ? -0.035 * k : 0.02 + 0.12 * clamp((t - 0.9) / 0.8, 0, 1); lean = t < 0.9 ? 0.75 * k : 0.55; } else to = (this.kind.take === 'opzij' ? 0.09 : 0.2) * k;
      if (this.kind.take === 'opzij') lean = Math.max(lean, 0.6 * k);
      const go = this.kind.take === 'onder' ? 0.1 : 0.32; f.x += this.away.x * go * k * dt; f.z += this.away.z * go * k * dt;
      p.x = f.x; p.z = f.z; p.y = l.y; this.tension = 0.4 * k;
      if (strike || (this.easy && ((up && t > 0.3) || t > Math.min(3.5, this.kind.holds * 0.9)))) return this.hook(t); // makkelijk: hij haakt zichzelf
      if (t > this.kind.holds * (1 - 0.25 * this.flow) * (this.mid ? 1.5 : 1)) { this.bare = !this.mid && this.rng.next() < 0.6; this.leave(); }
    } else if (this.stage === 'proeft') {
      if (this.pulse <= 0 && (this.left -= dt) <= 0) {
        if (this.nibbles-- <= 0) { const a = this.rng.range(-2.2, 2.2) + this.aim; this.away = { x: Math.sin(a), z: Math.cos(a) }; this.stage = 'geen'; this.setPhase('aanbeet'); return; }
        this.pulse = 0.16; this.left = this.rng.range(0.25, 1.1);
      }
      to = this.pulse > 0 ? 0.03 : 0; this.follow(l, 0.14, dt);
      if (strike && this.mid) { this.early++; if (this.rng.next() < 0.4) this.leave(); } // te vroeg: soms schrikt hij
      else if (strike && !this.easy) { this.early++; if (this.rng.next() < 0.3) this.bare = true; this.leave(); this.quiet += 2; this.pond.swim?.scare(this.school); }
    } else if (this.stage === 'komt') {
      this.mood = 'volgt'; if (this.follow(l, 0.16, dt) < 0.22) { this.stage = 'proeft'; this.nibbles = Math.round(this.rng.range(0.6, 3.4)); this.left = this.rng.range(0.2, 0.8); }
    } else {
      this.quiet -= dt * (this.chum > 0 ? 2.5 : 1); if (p.vx || p.vz) { p.x += p.vx * dt; p.z += p.vz * dt; if (Math.hypot(p.x - l.x, p.z - l.z) > 4) this.mood = 'rust'; }
      if (down && !this.bare && this.quiet <= 0 && (this.rod < 0.15 || this.kid) && this.drag < 0.5) this.visit(b, bed, dt);
    }
    // Veer van de dobber in het water
    this.dipV += ((to - f.dip) * 190 - 9 * this.dipV) * dt; f.dip += this.dipV * dt; f.lean += (lean - f.lean) * Math.min(1, 6 * dt);
    // Optillen en vasthouden haalt de lijn binnen
    this.up = up ? this.up + dt : 0; if (this.up > (this.easy ? 12 : this.mid ? 1.2 : 0.5) && (!this.easy || this.stage === 'geen')) { this.mood = 'rust'; this.stage = 'geen'; this.tension = 0; this.setPhase('klaar'); }
  }
  /** De school waar deze vis uit kwam, en hoe goed je het deed. */
  private school: School | null = null;
  /** Waarom het stil blijft, na een tijdje wachten. */
  get why(): Why { return this.pond.swim && !this.bare ? this.pond.swim.why(this.float.x, this.float.z, this.level, this.bait.id as BaitId) : ''; }
  private visit(b: BaitId, bed: number, dt: number) {
    const swim = this.pond.swim; let extra = 0;
    if (this.mid && swim) { // de plek telt, aas en diepte niet
      const near = swim.schools.map(s => Math.exp(-Math.pow(Math.hypot(s.x - this.float.x, s.z - this.float.z) / 2.6, 2)) * (1 - s.nerve)), i = near.indexOf(Math.max(...near));
      if (this.rng.next() > (0.045 + 0.4 * near[i]) * dt) return; this.school = this.rng.next() < 0.045 / (0.045 + 0.4 * near[i]) ? null : swim.schools[i];
      this.kind = this.school ? whiteOf(this.school.kind)! : WHITES[0]; return this.arrive(b, bed + (this.school ? 0.6 * near[i] : -1));
    }
    if (this.easy) { // overal vis, op elk aas; de echt grote blijven voor wie zoekt
      if (this.rng.next() > 0.4 * dt) return; const w = WHITES.map(s => place.fish[s.id] * s.common); let r = this.rng.next() * w.reduce((a, c) => a + c, 0);
      this.kind = WHITES[w.findIndex(x => (r -= x) <= 0)] ?? WHITES[0]; this.school = null; return this.arrive(b, bed - 0.3);
    }
    if (swim) {
      // Bij een school is het raak, ernaast komt alleen een verdwaalde kleine vis langs
      const f = this.float, reed = clamp(1.6 - shore(f.x, f.z) / 2.6, 0, 1), chance = swim.schools.map(s => { const w = whiteOf(s.kind)!; return swim.match(s, f.x, f.z, this.level) * (1 - s.nerve) * (1 - swim.wise(s.kind, b)) * Math.min(1.5, w.taste[b]) * Math.sqrt(FEED[this.sky].bite[s.kind]) * 1.9; });
      const stray = WHITES.map(w => 0.03 * appetite(w, b, this.level, reed, this.sky) * (1 - swim.wise(w.id, b))), all = [...chance, ...stray], sum = all.reduce((a, c) => a + c, 0);
      if (this.rng.next() > sum * (this.flat ? 0.45 : 1) * (this.chum > 0 ? 1.8 : 1) * 0.2 * dt) return;
      let r = this.rng.next() * sum; const i = Math.max(0, all.findIndex(x => (r -= x) <= 0)); this.school = swim.schools[i] ?? null; this.kind = this.school ? whiteOf(this.school.kind)! : WHITES[i - swim.schools.length];
      extra = this.school ? 1.5 * swim.match(this.school, f.x, f.z, this.level) * (1 - this.school.nerve) - 0.35 : -1.2; // wie goed ligt, krijgt de grotere
      return this.arrive(b, bed + extra);
    }
    const reed = clamp(1.6 - shore(this.float.x, this.float.z) / 2.6, 0, 1), w = WHITES.map(s => appetite(s, b, this.level, reed, this.sky)), sum = w.reduce((a, c) => a + c, 0);
    if (this.rng.next() > sum * (this.flat ? 0.45 : 1) * (this.chum > 0 ? 3.2 : 1) * 0.2 * dt) return;
    let r = this.rng.next() * sum; this.kind = WHITES[w.findIndex(x => (r -= x) <= 0)] ?? WHITES[0]; this.arrive(b, bed);
  }
  private arrive(b: BaitId, bed: number) {
    const a = this.rng.range(0, 6.283), l = this.lure; this.species = this.kind.id;
    this.who = { pike: spawnWhite(this.rng, this.kind, b, bed + (this.chum > 0 ? 0.9 : 0) + this.pond.luck, this.sky), x: l.x, z: l.z, spooked: 0 };
    if (this.legend && WHITES.some(w => w.id === this.legend!.species)) { this.kind = whiteOf(this.legend.species)!; this.species = this.kind.id; this.who.pike = this.legend.pike; }
    this.pos = { x: l.x + Math.cos(a) * 2.6, y: l.y, z: l.z + Math.sin(a) * 2.6, vx: 0, vy: 0, vz: 0 }; this.stage = 'komt';
  }
  private follow(l: { x: number; y: number; z: number }, gap: number, dt: number) {
    const p = this.pos, dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z, d = Math.hypot(dx, dy, dz) || 1, v = clamp((d - gap) * 1.6, 0, 0.9), k = Math.min(1, 5 * dt);
    p.vx += ((dx / d) * v - p.vx) * k; p.vy += ((dy / d) * v - p.vy) * k; p.vz += ((dz / d) * v - p.vz) * k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; return d;
  }
  private leave() {
    const a = this.rng.range(0, 6.283); Object.assign(this.pos, { vx: Math.cos(a) * 1.3, vy: 0, vz: Math.sin(a) * 1.3 }); this.stage = 'geen'; this.mood = 'weigert'; this.tension = 0; this.quiet = this.rng.range(2, 5); if (this.phase !== 'binnenvissen') this.setPhase('binnenvissen');
  }
  private hook(t: number) {
    // Een brasem moet je tijd gunnen; de andere soorten neem je meteen als de dobber onder is
    const slow = this.kind.take === 'plat' ? 0.7 : 0.15, late = this.kind.holds;
    this.hold = clamp(t < slow ? (this.mid ? 0.75 : 0.35) + ((this.mid ? 0.25 : 0.6) * t) / slow : 1 - 0.35 * clamp((t - 0.6 * late) / (0.4 * late), 0, 1), 0.3, 1);
    const p = this.pos; p.vx = p.vy = p.vz = 0; this.energy = 1; this.runs = 1; this.move = 'vlucht'; this.turnTo(1.2); this.setPhase('dril');
  }
  /** Middelste stand: seconden dat de lijn al te strak staat. */
  over = 0; private idle = 0; private dirX = 0; private dirZ = 1; private leftMove = 0; private loose = 0;
  private turnTo(time: number) { const a = this.aim + this.rng.range(-1.5, 1.5); this.dirX = Math.sin(a); this.dirZ = Math.cos(a); this.leftMove = time; }

  private play(input: Input, dt: number) {
    const f = this.fish, p = this.pos, m = f.mass * 1.1, burst = burstForce(f) * this.kind.power * (1 + 0.3 * this.flow) * (this.mid ? 1.3 : 1), power = burst * (0.2 + 0.8 * this.energy);
    if (this.mid) { // rust en trekken wisselen elkaar af, tot hij moe is
      if ((this.leftMove -= dt) <= 0) { const go = this.move !== 'vlucht' && this.energy > 0.2; this.move = go ? 'vlucht' : 'rust'; if (go) this.runs++; this.turnTo(go ? this.rng.range(1.1, 1.6) : this.rng.range(1.7, 2.6)); }
      if (this.energy > 0.2) this.rod = Math.min(this.rod, 0.72);
    } else if ((this.leftMove -= dt) <= 0) {
      const r = this.rng.next(); this.move = r < 0.2 + 0.45 * this.energy ? 'vlucht' : r < 0.45 + 0.4 * this.energy ? 'kopschudden' : 'rust'; if (this.move === 'vlucht') this.runs++;
      this.turnTo(this.rng.range(0.5, 1.5));
    }
    const ph = this.time * 6.283, run = this.move === 'vlucht' ? 1 : this.move === 'kopschudden' ? 0.4 + 0.5 * Math.sin(ph * 4) : 0.12, air = p.y < 0, wet = clamp(1 + p.y / 0.14, 0, 1); // half boven water draagt en remt het water nog mee
    let fx = power * run * this.dirX, fz = power * run * this.dirZ, fy = power * (this.move === 'vlucht' ? 0.3 : 0.1);
    const tip = this.tip(), d = Math.max(Math.hypot(p.x - tip.x, p.y - tip.y, p.z - tip.z), 0.1), T = tensionFor(this.tackle, this.rod, d - this.line, this.line), pull = T / d;
    if (air) { fx *= wet; fz *= wet; fy = f.mass * 9.81 * (1 - wet) + 0.4 * power * Math.sin(ph * 5); }
    fx += (tip.x - p.x) * pull; fy += (tip.y - p.y) * pull; fz += (tip.z - p.z) * pull;
    const k = 1.6 * m + wet * (0.55 * burst * (0.3 + 0.7 * this.energy) + 0.6 * m); p.vx += ((fx - k * p.vx) / m) * dt; p.vy += ((fy - k * p.vy) / m) * dt; p.vz += ((fz - k * p.vz) / m) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y > 0) { keepIn(p, 0.45); const bed = Math.max(depth(p.x, p.z) - 0.06, 0.1); if (p.y > bed) { p.y = bed; p.vy = Math.min(p.vy, 0); } }
    { const R = this.reach(p); if (R < 1) { const j = 1 / (R || 1); p.x = this.stand.x + (p.x - this.stand.x) * j; p.z = this.stand.z + (p.z - this.stand.z) * j; } }

    const e0 = this.energy, tire = 0.055 * clamp(0.3 / Math.sqrt(f.mass), 0.35, 3); this.energy = clamp(this.energy - tire * (0.3 + 1.2 * run) * (0.3 + clamp(T / (burst + 0.5), 0, 1.2)) * dt * (this.easy ? 3 : this.mid ? 1.7 : 1.4), 0, 1); 
    this.tension = T; if (T > this.peakN) this.peakN = T;
    this.loose = T < 0.06 ? this.loose + dt : Math.max(0, this.loose - 3 * dt); if (this.loose > 0.8) this.hold -= 0.3 * dt;
    if (p.y < -0.2) this.hold -= Math.min(0.03 + 0.24 * f.mass * f.mass, 1.4) * dt; // hangt er echt uit; aan de oppervlakte draagt het water hem nog
    { const soft = this.tackle.breakN / 2; if (T > soft) this.hold -= (T - soft) * 0.035 * dt; }
    if (this.mid) { // rood licht, groen licht: trekt hij, laat dan los; rust hij, trek hem dan binnen
      const on = input.rodUp, wild = this.move === 'vlucht'; this.hold = 1; this.idle = on || wild ? 0 : this.idle + dt; this.over = wild && on ? this.over + dt : Math.max(0, this.over - 0.22 * dt);
      this.energy = clamp(e0 - (on && !wild ? 0.3 * clamp(0.27 / Math.sqrt(f.mass), 0.38, 1.1) : 0) * dt, 0, 1); if (this.over > SNAP) return this.end('lijnbreuk'); if (this.idle > 6) return this.end('slap');
    }
    if (this.easy) this.hold = 1; else if (!this.mid && T > this.tackle.breakN) return this.end('lijnbreuk');
    if (this.hold <= 0) return this.end(this.loose > 0.8 ? 'slap' : 'uitgescheurd');
    // Kleine vis zwaai je in je hand; een grote moet moe zijn voor het schepnet
    const R = this.reach(p); if (this.mid ? this.energy < 0.2 && R < 3.6 : (p.y < -0.45 && R < 3) || (R < 3.4 && p.y < 0.6 && this.energy < (this.easy ? 0.7 : this.mid ? 0.55 : this.tackle.net ? 0.55 : 0.3) && this.phaseTime > 1.5)) this.end('geland');
    void input;
  }
  private end(cause: Cause) {
    const tips: Partial<Record<Cause, string>> = {
      geland: '', kwijt: 'Je haakje bleef in het riet hangen en de lijn knapte. Leg een stukje van de kant af in.', lijnbreuk: 'De haaklijn brak. Met een vaste stok kun je geen lijn geven: laat de stok zakken als een grote vis wegzwemt.',
      slap: 'De lijn hing slap en de haak viel eruit. Houd je stok omhoog.', uitgescheurd: 'De haak scheurde uit. Til een zware vis niet uit het water, maar trek hem moe naar de kant.',
    };
    const r: Result = { cause, legend: this.legend && this.legend.pike === this.fish ? this.legend.id : undefined, species: this.species, length: this.fish.length, mass: this.fish.mass, time: this.phaseTime, peakN: this.peakN, dragN: 0, runs: this.runs, jumps: 0, maxDrag: 0, tip: tips[cause] ?? '' };
    if (cause !== 'kwijt' && !this.easy) this.pond.swim?.took(this.species, this.bait.id, cause === 'geland', this.school, this.chum > 0 ? 0.6 : 1);
    this.result = r; this.setPhase('einde');
  }
}
export const nameOf = (id: Parameters<typeof whiteOf>[0]) => whiteOf(id)?.name ?? 'Snoek';
