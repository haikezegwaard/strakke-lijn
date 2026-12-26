/** Eén worp: vlucht, binnenvissen, aanbeet en dril. x en z zijn plek op de plas, y is diepte. */
import { Rng, clamp } from './rng.ts';
import { HUNTERS, isHunter, lies, lured, preyFit, takes } from './hunters.ts';
import { LURES, sizeFit, type Lure } from './lures.ts';
import { SPINNING, dragForce, rodBend, tensionFor, type Tackle } from './tackle.ts';
import { burstForce, chooseMove, waterDrag, type Move, type Pike } from './pike.ts';
import type { SpeciesId } from './white.ts';
import { BANK, Pond, WEEDS, WEED_HEIGHT, depth, keepIn, place, shore, weedAt, type Resident } from './pond.ts';
import { FEED, type SkyId } from './sky.ts';

export const DT = 1 / 240;
export type Phase = 'klaar' | 'vlucht' | 'binnenvissen' | 'aanbeet' | 'dril' | 'einde';
export type Mood = 'rust' | 'merkt' | 'volgt' | 'weigert';
export type Cause = 'geland' | 'lijnbreuk' | 'slap' | 'uitgescheurd' | 'plant' | 'doorgebeten' | 'te-laat' | 'geen-interesse' | 'geweigerd' | 'kwijt';

export interface Input { reel: boolean; rodUp: boolean; drag: number }
/** Waar de visser staat; bij de boot beweegt dit mee. */
export interface Stand { x: number; z: number; boat: boolean }
export interface Result { /** Naam van een legendarische vis, zie `rewards.ts`. */ legend?: string; cause: Cause; species: SpeciesId; length: number; mass: number; time: number; peakN: number; dragN: number; runs: number; jumps: number; maxDrag: number; tip: string }

export class Game {
  readonly tackle: Tackle; readonly rng: Rng; readonly pond: Pond; readonly stand: Stand;
  bait: Lure;
  /** Vaste stok (zie `pole.ts`) of werphengel. */
  readonly pole: boolean = false;
  species: SpeciesId = 'snoek';
  /** Het weer van dit moment. */
  sky: SkyId = 'goud';
  /** Moeilijkheid van -1 (makkelijk) tot 1,3 (zwaar); 0 is de basis. */
  flow = 0;
  /** Een legende die bij deze worp langs kan komen. */
  legend: { id: string; pike: Pike; species: SpeciesId } | null = null;
  /** Uit het riet gevist: iemands verspeelde aas. */
  found = false;
  /** De snoek waar het om gaat: de dichtstbijzijnde bij het aas. */
  who: Resident;
  phase: Phase = 'klaar'; mood: Mood = 'rust'; move: Move = 'rust';
  time = 0; phaseTime = 0;
  /** Kijkrichting van de hengel (0 = noord). */
  aim = 0;
  /** Hoe snel de molen nu lijn opspoelt (m/s). */
  winding = 0;
  /** `u` is de snelheid naar de visser toe. */
  lure = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, u: 0 };
  pos = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  rod = 0.3; lineOut = 0; tension = 0; slip = 0; energy = 1;
  /** 1 = haak zit muurvast, 0 = haak valt eruit. */
  hold = 1;
  wear = 0; inWeeds = 0; interest = 0; peakN = 0; peakDrag = 0; runs = 0; jumps = 0;
  /** Slijtage van een dunne onderlijn tussen de tanden; bij 1 is hij door. */
  fray = 0; private maxDrag = 0;
  result: Result | null = null;
  /** Pruik: zoveel seconden ben je nog aan het ontwarren. */
  tangle = 0; private grace = 0;
  /** Aas zit vast: 0 = vrij, daarna loopt het op tot de lijn losschiet of breekt. */
  stuck = 0; protected stuckIn: 'riet' | 'planten' = 'riet'; get snag() { return this.stuckIn; }
  private moveLeft = 0; private slack = 0; private leapt = false; private turn = 0; private speedAvg = 0; private boredom = 0; private jerky = 0;
  /** Past je tempo bij wat de snoek nu wil (0..1)? */
  suit = 1; private nearest = 99;
  /** Makkelijke stand, voor jonge kinderen: één knop, vis in de buurt, en wat je haakt raak je niet kwijt. */
  easy = false;
  /** Middelste stand: ook één knop, maar op tijd drukken, op de spanning letten en een plek zoeken doe je zelf. */
  mid = false; private held = false; get kid() { return this.easy || this.mid; }

  constructor(seed: number, bait: Lure = LURES[0], pond: Pond = new Pond(seed), stand: Stand = { ...BANK, boat: false }, tackle: Tackle = SPINNING) {
    this.rng = new Rng(seed ^ 0x5f3759df); this.bait = bait; this.pond = pond; this.stand = stand; this.tackle = tackle;
    this.who = pond.fish[0]; this.take(this.who);
  }
  get fish(): Pike { return this.who.pike; }
  /** Kracht en taaiheid ten opzichte van een snoek, en de trekkracht waarboven de haak gaat scheuren (N). */
  protected vigor = 1; protected stamina = 1; protected soft = 17; /** Hoe snel de haak losraakt als je doordraait terwijl hij lijn neemt. */ protected twist = 0; twisted = 0; private against = 0; /** Hoe hard de lijn in de planten slijt. */ protected chafe = 1;
  /** Vissen die dit aas aankunnen: snoek, en de andere jagers als het hun maat en smaak is. */
  private prey(): Resident[] { return this.pond.hunters.filter(p => takes(p.species as 'baars', p.pike.length, this.bait)); }
  private get pool(): Resident[] { return this.pond.hunters.length ? [...this.pond.fish, ...this.prey()] : this.pond.fish; }
  private take(r: Resident) { this.who = r; this.species = r.species ?? 'snoek'; this.pos = { x: r.x, y: lies(this.species, depth(r.x, r.z)), z: r.z, vx: 0, vy: 0, vz: 0 }; }

  tip() { const f = 2.1 - 2 * this.rod; return { x: this.stand.x + Math.sin(this.aim) * f, y: -(0.9 + 1.9 * this.rod), z: this.stand.z + Math.cos(this.aim) * f }; }
  /** Horizontale afstand tot de visser. */
  reach(p: { x: number; z: number }) { return Math.hypot(p.x - this.stand.x, p.z - this.stand.z); }
  get strength() { return this.tackle.breakN * (1 - this.wear); }
  private span(p: { x: number; y: number; z: number }) { const t = this.tip(); return Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z); }

  cast(power: number, aim = this.aim) {
    if (this.phase !== 'klaar') return;
    this.aim = aim;
    const v = (7 + 13.5 * clamp(power, 0, 1)) * this.bait.cast, s = Math.sin(aim), c = Math.cos(aim);
    this.lure = { x: this.stand.x + s, y: -2.4, z: this.stand.z + c, vx: v * 0.8 * s, vy: -v * 0.6, vz: v * 0.8 * c, u: 0 };
    this.setPhase('vlucht');
  }
  protected setPhase(p: Phase) { this.phase = p; this.phaseTime = 0; }

  step(input: Input, dt = DT) {
    this.winding = 0;
    if (this.phase === 'einde' || this.phase === 'klaar') return;
    this.time += dt; this.phaseTime += dt;
    if (this.easy) input = this.phase === 'aanbeet' ? { ...input, rodUp: input.rodUp || (input.reel && this.phaseTime > 0.3) || this.phaseTime > 1.3 } : this.phase === 'dril' ? { reel: input.reel && this.tension < this.tackle.breakN * 0.45, rodUp: this.move !== 'sprong', drag: this.tackle.breakN * 0.27 } : input;
    if (this.mid) { const tap = input.reel && !this.held; this.held = input.reel; if (this.phase === 'aanbeet') input = { ...input, rodUp: input.rodUp || tap }; else if (this.phase === 'dril') input = { reel: input.reel, rodUp: this.move !== 'sprong' || input.reel, drag: this.tackle.breakN * 0.27 }; }
    this.rod += clamp((input.rodUp ? 1 : 0.25) - this.rod, -3 * dt, (this.phase === 'dril' ? 1.6 : 4.5) * dt);
    if (this.phase !== 'vlucht') {
      const o = this.phase === 'dril' ? this.pos : this.lure, want = Math.atan2(o.x - this.stand.x, o.z - this.stand.z), d = want - this.aim;
      this.aim += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, 3 * dt);
    }
    if (this.phase === 'vlucht') this.fly(input, dt);
    else if (this.phase === 'binnenvissen') this.retrieve(input, dt);
    else if (this.phase === 'aanbeet') this.bite(input, dt);
    else if (this.phase === 'dril') this.fight(input, dt);
  }

  private fly(input: Input, dt: number) {
    const l = this.lure, brake = this.tackle.thumb && input.reel && this.phaseTime > 0.15, k = 1 - (brake ? 3.2 : 0.12) * dt;
    l.vy += 9.81 * dt; l.vx *= k; l.vz *= k;
    const nx = l.x + l.vx * dt, nz = l.z + l.vz * dt;
    // Boven de rietkraag aan de overkant valt het aas recht omlaag, net in het water
    if (this.reach(l) > 4 && shore(nx, nz) < 0.7) { l.vx = 0; l.vz = 0; } else { l.x = nx; l.z = nz; }
    l.y += l.vy * dt;
    if (l.y < 0) return;
    if (shore(l.x, l.z) < 0.5) { const t = 2.6; l.x = this.stand.x + Math.sin(this.aim) * t; l.z = this.stand.z + Math.cos(this.aim) * t; }
    Object.assign(l, { y: 0, vx: 0, vy: 0, vz: 0, u: 0 }); this.lineOut = this.span(l);
    this.splashDown(!!brake);
  }
  /** Aas op het water. */
  protected splashDown(brake: boolean) {
    const l = this.lure;
    if (this.legend && (this.legend.species === 'snoek' || isHunter(this.legend.species))) { const k = this.rng.range(0.25, 0.45), o = this.rng.next() < 0.5 ? 1.2 : -1.2; /* op de baan van je aas */ this.who = { pike: this.legend.pike, x: l.x + (this.stand.x - l.x) * k + o * Math.cos(this.aim), z: l.z + (this.stand.z - l.z) * k - o * Math.sin(this.aim), spooked: 0, species: this.legend.species === 'snoek' ? undefined : this.legend.species }; keepIn(this.who, 1); this.pond.fish.push(this.who); }
    if (this.kid && this.who.pike !== this.legend?.pike && this.rng.next() < (this.easy ? 0.85 : 0.6)) { // er ligt altijd wel een roofvis op de baan van je aas
      const prey = this.prey(), kinds = [...new Set(prey.map(p => p.species))], kind = kinds[Math.floor(this.rng.next() * kinds.length)], f = (kind && this.rng.next() < 0.6 ? prey.filter(p => p.species === kind) : this.pond.fish).reduce((a, b) => (Math.hypot(a.x - l.x, a.z - l.z) < Math.hypot(b.x - l.x, b.z - l.z) ? a : b)), k = this.rng.range(0.15, 0.4); f.x = l.x + (this.stand.x - l.x) * k; f.z = l.z + (this.stand.z - l.z) * k; f.spooked = 0; keepIn(f, 1); this.take(f);
    }
    this.seek(); if (this.tackle.thumb && !brake && !this.kid) this.grace = 0.3;
    if (Math.hypot(l.x - this.pos.x, l.z - this.pos.z) < 1.5) this.interest -= this.fish.wariness;
    this.setPhase('binnenvissen'); this.hang(shore(l.x, l.z));
  }
  /** Vlak tegen het riet geworpen: soms blijft het hangen. */
  protected hang(edge: number) { if (!this.kid && !this.bait.weedless && edge < 1.5 && this.rng.next() < 0.42 * (1.5 - edge) / 0.9 * (place.reed > 0.2 ? 1 : 0.5)) { this.stuck = 0.01; this.stuckIn = 'riet'; } }
  /** Lostrekken. Rustig wippen met de hengel lukt vaker dan hard inhalen. */
  protected tug(input: Input, dt: number): boolean {
    if (!this.stuck) return false; const lift = input.rodUp && !input.reel, pull = lift || input.reel; if (pull) this.stuck += dt; this.tension += ((pull ? (lift ? 0.3 : 0.62) * this.tackle.breakN * (0.8 + 0.2 * Math.sin(this.time * 9)) : 0.3) - this.tension) * Math.min(1, 5 * dt);
    if (this.stuck > 1.7) { const free = (lift ? 0.7 : 0.42) + (this.tackle.breakN > 80 ? 0.12 : 0) + (this.stuckIn === 'planten' ? 0.27 : 0); this.stuck = 0; if (this.rng.next() > free) { this.lose(); return true; } if (this.stuckIn === 'riet' && this.rng.next() < 0.14) this.found = true; }
    return true;
  }
  protected lose() { this.finish('kwijt'); }

  /** Zolang er niets volgt telt steeds de dichtstbijzijnde snoek. */
  private seek() {
    const l = this.lure; let best = this.who, bd = Infinity;
    for (const f of this.pool) { const d = Math.hypot(f.x - l.x, f.z - l.z); if (d < bd) { bd = d; best = f; } }
    this.nearest = Math.min(this.nearest, bd);
    if (best !== this.who) { this.take(best); this.interest = Math.min(this.interest, 0); }
  }

  protected retrieve(input: Input, dt: number) {
    if (this.stuck) { this.tug(input, dt); return; }
    if (this.mood === 'rust') this.seek();
    const l = this.lure, f = this.fish, b = this.bait, p = this.pos;
    // Duim te laat op de spoel: die draait door en de lijn springt in de knoop
    if (this.grace > 0) { if (input.reel) this.grace = 0; else if ((this.grace -= dt) <= 0) this.tangle = this.rng.range(3, 5.5); }
    this.tangle = Math.max(0, this.tangle - dt);
    const v = input.reel && !this.tangle ? this.tackle.lureSpeed : 0, lift = input.rodUp ? 0.35 : 0;
    this.winding = v; l.u += (v - l.u) * Math.min(1, 7 * dt);
    const t = this.tip(), th = Math.hypot(t.x - l.x, t.z - l.z) || 1;
    l.vx = ((t.x - l.x) / th) * l.u; l.vz = ((t.z - l.z) / th) * l.u;
    const sink = b.sink - b.lift * l.u + b.dive * l.u * (1 - l.y / b.maxDepth) - lift;
    l.vy += (sink - l.vy) * Math.min(1, 6 * dt);
    l.x += l.vx * dt; l.z += l.vz * dt; if (place.flow && shore(l.x, l.z) > 1) { l.x += place.flow[0] * 0.8 * dt; l.z += place.flow[1] * 0.8 * dt; }
    const deep = depth(l.x, l.z); l.y = clamp(l.y + l.vy * dt, 0.05, Math.max(deep - 0.08, 0.05));
    this.lineOut = this.span(l); this.tension = 0.6 + 1.6 * l.u;

    // Afwisseling in tempo (stop-and-go) valt op; steeds hetzelfde tempo veel minder.
    this.speedAvg += (l.u - this.speedAvg) * Math.min(1, dt / 1.4);
    const falling = l.u < 0.4 && l.vy > 0.2 && l.y < deep - 0.12;
    const change0 = clamp(Math.abs(l.u - this.speedAvg) * 2.2 * b.flash + (falling ? b.flutter : 0), 0, 1);
    this.jerky += (change0 - this.jerky) * Math.min(1, dt / 2.5); this.suit = this.pond.swim ? this.pond.swim.suits(this.speedAvg / this.tackle.lureSpeed, this.jerky) : 1;
    // Zonder levend water telt alleen afwisseling; anders het tempo waar de snoek nu zin in heeft
    const kind = isHunter(this.species) ? this.species : null, own = kind && lured(kind, { y: l.y, deep: depth(l.x, l.z), pace: this.speedAvg / this.tackle.lureSpeed, jerky: this.jerky }); if (own !== null) this.suit = own;
    const change = this.pond.swim || own !== null ? 0.08 * change0 + 0.5 * this.suit * (0.7 + 0.3 * Math.min(1.2, b.flash)) : change0, wise = this.pond.swim?.wise(this.species, b.id) ?? 0, likes = own !== null ? 0.25 + own : b.best && b.best === this.pond.swim?.style ? 1.2 : 1;
    const dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z, d = Math.hypot(dx, dy, dz);
    const seen = clamp((6.5 - d) / 4, 0, 1), alive = l.u > 0.15 || l.y < deep - 0.3 ? 1 : 0, height = 1 - clamp(Math.abs(dy) / 2.6, 0, 0.7);
    if (this.mood !== 'weigert') {
      const gain = seen * alive * height * f.hunger * FEED[this.sky].bite[this.species] * (kind ? HUNTERS[kind].keen * (HUNTERS[kind].taste[b.id] ?? 0) * (kind === 'baars' ? Math.min(1.3, 0.55 + 0.45 * place.fish.baars) : 1) : 1) * likes * (1 - 0.12 * this.flow) * (1 - 0.75 * this.who.spooked) * (kind ? preyFit(kind, b.cm, f.length) : sizeFit(b.cm, f.length)) * (f === this.legend?.pike ? 1.6 : 1) * (0.2 + 1.1 * change) * (1 - 0.8 * wise);
      if (this.kid) this.interest = Math.max(0, Math.min(1.2, this.interest + Math.max(gain, seen * (this.easy ? 0.55 : 0.36)) * dt)); else this.interest = clamp(this.interest + (gain - 0.05 - 0.13 * f.wariness * (seen > 0 ? 1 : 0)) * dt, -0.5, 1.2);
    }
    if (seen > 0.3 && this.mood === 'rust' && this.interest > 0.02) this.mood = 'merkt';
    if (this.mood === 'merkt' && this.interest > 0.16) this.mood = 'volgt';
    if (this.mood === 'volgt') {
      this.boredom += dt * (0.55 + f.wariness) * (change > 0.35 ? 0.35 : 1);
      const lunge = this.interest > 0.42 || (this.interest > 0.28 && change > 0.55);
      const want = lunge ? 3.4 : clamp((d - 0.9) * 1.6, 0, 1.6), k = Math.min(1, 5 * dt), q = want / (d || 1);
      p.vx += (dx * q - p.vx) * k; p.vy += (dy * q - p.vy) * k; p.vz += (dz * q - p.vz) * k;
      if (d < 0.3) { p.x = l.x; p.y = l.y; p.z = l.z; this.setPhase('aanbeet'); return; }
      if ((this.boredom > 6 && !this.kid) || this.reach(l) < 2.4) this.mood = 'weigert';
    } else {
      const back = this.mood === 'weigert' ? 1 : 0, k = Math.min(1, 3 * dt);
      p.vx += (clamp((this.who.x - p.x) * 0.8, -1, 1) * back - p.vx) * k; p.vz += (clamp((this.who.z - p.z) * 0.8, -1, 1) * back - p.vz) * k;
      p.vy += (clamp(lies(this.species, depth(p.x, p.z)) - p.y, -0.4, 0.4) - p.vy) * k;
    }
    // Laag door de waterplanten: af en toe grijpt een stengel de haak
    if (!this.kid && !b.weedless && l.u > 0.2 && this.mood === 'rust' && deep - l.y < WEED_HEIGHT * 0.75 && weedAt(l.x, l.z) > 0.3 && this.rng.next() < 0.022 * dt) { this.stuck = 0.01; this.stuckIn = 'planten'; }
    this.drift(dt);
    if (this.reach(l) < 1.7) this.finish(this.mood === 'weigert' || this.mood === 'volgt' ? 'geweigerd' : 'geen-interesse');
  }

  protected strike(hold: number) { this.hold = hold; if (isHunter(this.species)) { this.stamina = HUNTERS[this.species].tire; this.vigor = HUNTERS[this.species].power; } this.lineOut = this.span(this.pos); this.setPhase('dril'); this.move = 'vlucht'; this.moveLeft = 2.2; this.runs = 1; this.turn = this.rng.range(-0.7, 0.7); }
  protected bite(input: Input, _dt = DT) {
    this.tension = 5 + 4 * Math.sin(this.phaseTime * 34);
    if (input.rodUp) {
      const t = this.phaseTime;
      // Meteen slaan trekt het aas uit de bek; te lang wachten en hij spuugt het uit.
      this.hold = clamp(t < 0.12 ? 0.35 + 3 * t : t < 0.75 ? 1 : 1 - (t - 0.75) * 0.8, 0.35, 1);
      this.strike(this.hold); return;
    }
    if (this.phaseTime > (this.mid ? 2.4 : 1.4) * (1 - 0.22 * this.flow)) this.finish('te-laat');
  }

  private fight(input: Input, dt: number) {
    const f = this.fish, p = this.pos, t = this.tackle, R = this.reach(p), deep = Math.max(depth(p.x, p.z), 0.25);
    // 1. Wat wil de snoek?
    if ((this.moveLeft -= dt) <= 0) {
      const c = chooseMove(this.rng, f, this.energy, R, p.y / deep);
      if (c.move !== this.move && (c.move === 'vlucht' || c.move === 'plant')) this.runs++;
      if (c.move === 'sprong') this.jumps++;
      this.move = c.move; this.moveLeft = c.time; this.leapt = false; this.turn = this.rng.range(-1.15, 1.15);
    }
    const power = burstForce(f) * this.vigor * (1 + 0.14 * this.flow) * (0.22 + 0.78 * this.energy), ax = (p.x - this.stand.x) / (R || 1), az = (p.z - this.stand.z) / (R || 1);
    const ct = Math.cos(this.turn), st = Math.sin(this.turn), rx = ax * ct + az * st, rz = az * ct - ax * st;
    let ahead = 0, fy = 0, effort = 0, dirX = rx, dirZ = rz; const ph = this.time * 2 * Math.PI;
    if (this.move === 'vlucht') { ahead = power; fy = 0.12 * power; effort = 1; }
    if (this.move === 'plant') {
      let bd = 16; for (const [x, z, r] of WEEDS) { const d = Math.hypot(x - p.x, z - p.z); if (d < bd + r) { bd = d; dirX = (x - p.x) / Math.max(d, 1); dirZ = (z - p.z) / Math.max(d, 1); } }
      ahead = power; fy = 0.4 * power; effort = 0.9;
    }
    if (this.move === 'duik') { ahead = 0.3 * power; fy = 0.8 * power; effort = 0.8; }
    if (this.move === 'kopschudden') { ahead = 0.35 * power + 0.75 * power * Math.sin(ph * 3.2); dirX = ax; dirZ = az; fy = 0.2 * power * Math.cos(ph * 3.2); effort = 0.55; }
    if (this.move === 'sprong') { ahead = 0.2 * power; fy = -1.5 * power; effort = 1; }
    if (this.move === 'rust') { ahead = 0.14 * power; fy = 0.1 * power; effort = 0.08; }
    let fx = ahead * dirX, fz = ahead * dirZ;

    // 2. Lijn: slip geeft lijn, molen haalt lijn in.
    const airborne = p.y < 0;
    if (airborne) this.leapt = true;
    else if (this.leapt && this.move === 'sprong') this.moveLeft = 0; // één keer springen, dan iets anders
    const setting = dragForce(input.drag, this.lineOut), d = Math.max(this.span(p), 0.1);
    const T = tensionFor(t, this.rod, d - this.lineOut, this.lineOut), threshold = this.slip > 0.02 ? setting : setting * t.stick;
    if (T > threshold || this.slip > 0) this.slip = clamp(this.slip + ((T - setting) / 0.25) * dt, 0, 12);
    this.lineOut += this.slip * dt;
    if (input.reel) this.winding = t.reelSpeed * clamp(1 - T / t.reelStallN, 0, 1);
    this.lineOut = Math.max(this.lineOut - this.winding * dt, 0.5);

    // 3. Waterplanten: remmen, dempen de trekkracht en slijten de lijn.
    const weedy = p.y > deep - WEED_HEIGHT ? weedAt(p.x, p.z) : 0;
    this.inWeeds = clamp(this.inWeeds + (weedy > 0.3 ? 0.45 : -1.4) * dt, 0, 1);
    this.wear = clamp(this.wear + this.inWeeds * 0.009 * this.chafe * dt, 0, 0.6);
    const vh = Math.hypot(p.vx, p.vz), sp = Math.hypot(vh, p.vy), grip = this.inWeeds * 13 * Math.min(1, sp * 4);

    // 4. Krachten op de vis.
    const tip = this.tip(), pull = (T * (1 - 0.3 * this.inWeeds) + (T > 0.2 ? 0.05 * this.lineOut * Math.max(p.vx * ax + p.vz * az, 0) : 0)) / d;
    fx += (tip.x - p.x) * pull; fy += (tip.y - p.y) * pull; fz += (tip.z - p.z) * pull;
    if (airborne) { fy = f.mass * 9.81; fx *= 0.2; fz *= 0.2; }
    else {
      const k = waterDrag(f, vh, false) / (vh || 1) + grip / (sp || 1) + 2.2 * f.mass;
      fx -= p.vx * k; fz -= p.vz * k; fy -= waterDrag(f, p.vy, this.move !== 'sprong') + (p.vy / (sp || 1)) * grip + 1.2 * f.mass * p.vy;
    }
    const m = f.mass * (airborne ? 1 : 1.1);
    p.vx += (fx / m) * dt; p.vy += (fy / m) * dt; p.vz += (fz / m) * dt;
    this.drift(dt);

    // 5. Vermoeidheid: sprinten kost kracht, zwemmen tegen druk nog meer.
    const load = 0.35 + 1.5 * clamp(T / (burstForce(f) * this.vigor + 4), 0, 1);
    this.energy = clamp(this.energy - (effort * load * 0.047 * this.stamina - (T < 3 ? 0.03 : 0.004)) * dt * (this.easy ? 2 : this.mid ? 1.5 : 1), 0, 1);

    // 6. Houvast van de haak.
    this.tension = T;
    if (T > this.peakN) { this.peakN = T; this.peakDrag = input.drag; }
    const shaking = this.move === 'kopschudden' || airborne || this.move === 'sprong';
    this.slack = T < Math.min(0.8, 0.5 * f.mass * 9.81) ? this.slack + dt : Math.max(0, this.slack - 3 * dt);
    if (this.slack > 0.6) this.hold -= (shaking ? 0.4 : 0.11) * dt;
    if (T > this.soft) this.hold -= (T - this.soft) * (17 / this.soft) * (shaking ? 0.022 : 0.006) * dt;
    this.against = this.twist && input.reel && this.slip > 0.25 ? this.against + dt : 0;
    if (this.against > 0.75) { /* even tijd om te reageren */ this.hold -= this.twist * (this.mid ? 0.7 : 1) * dt; this.twisted += dt; }
    if (airborne && T > 9) this.hold -= 0.35 * dt;

    // 7. Een dunne onderlijn schuurt langs de tanden: hoe groter de snoek en hoe langer de dril, hoe erger
    this.maxDrag = Math.max(this.maxDrag, input.drag);
    if (!t.steel && this.species === 'snoek') this.fray += Math.pow(clamp((f.length - 62) / 40, 0, 1.2), 1.5) * (this.move === 'kopschudden' ? 0.04 : 0.008) * dt;

    // 8. Afloop.
    if (this.mid) { this.fray = 0; this.wear = 0; }
    if (this.easy) { this.fray = 0; this.wear = 0; this.hold = 1; } else {
    if (this.fray > 1) return this.finish('doorgebeten');
    if (T > this.strength) return this.finish(this.wear > 0.2 ? 'plant' : 'lijnbreuk');
    if (this.hold <= 0) return this.finish(this.slack > 0.6 ? 'slap' : 'uitgescheurd');
    }
    if (this.reach(p) < 2.7 && this.energy < (this.easy ? 0.6 : this.mid ? 0.45 : this.tackle.net ? 0.45 : 0.3) && this.move !== 'vlucht') this.finish('geland');
  }

  private drift(dt: number) {
    const p = this.pos; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    // Niet onder de voeten van de visser door, en niet het riet in
    const R = this.reach(p); if (R < 1.3) { const k = 1.3 / (R || 1); p.x = this.stand.x + (p.x - this.stand.x) * k; p.z = this.stand.z + (p.z - this.stand.z) * k; }
    keepIn(p, 0.7);
    const deep = Math.max(depth(p.x, p.z) - 0.12, 0.14);
    if (p.y > deep) { p.y = deep; p.vy = Math.min(p.vy, 0); }
    if (p.y < 0.12 && this.move !== 'sprong' && p.vy < 0) { p.y = 0.12; p.vy = 0; }
  }

  /** Eigen uitleg van een andere manier van vissen. */
  protected excuse(_cause: string): string | null { return null; }
  protected finish(cause: Cause) {
    const share = Math.round((this.peakDrag / this.tackle.breakN) * 100), aas = this.bait.name.toLowerCase();
    const tips: Record<Cause, string> = {
      'geland': 'Goed gedaan: druk houden als hij rust, lijn geven als hij sprint.',
      'lijnbreuk': `De lijn brak op ${kg(this.peakN)} kg. Je slip stond op ${share}% van de breeksterkte. ${share > 45 ? 'Zet hem lichter, dan geeft de molen lijn vóór de knoop breekt.' : 'Houd de hengel omhoog: die vangt de klappen op.'}`,
      'slap': 'De lijn hing slap en hij schudde de haak eruit. Blijf inhalen als hij naar je toe zwemt.',
      'uitgescheurd': this.jumps > 0 ? 'De haak scheurde uit. Zet minder druk en laat de hengel zakken als hij springt.' : 'De haak scheurde uit door te veel druk. Zet de slip iets lichter.',
      'plant': 'Hij trok je lijn door de waterplanten en die sleet door. Keer hem met iets meer slip vóór hij de planten haalt.',
      'kwijt': 'Je aas bleef vastzitten en de lijn knapte. Gooi iets minder ver, of wip het voorzichtig los met de hengel.',
      'doorgebeten': 'Hij beet door je dunne onderlijn. Een kortere dril helpt; met een stalen onderlijn gebeurt dit niet.',
      'te-laat': `Hij had je ${aas} en spuugde hem weer uit. Haal de hengel op zodra je de tik ziet.`,
      'geen-interesse': this.nearest > 6.5 ? 'Hier lag geen vis in de buurt. Zoek waterplanten, de rietkant of een diepteverschil op.' : `Er lag een ${this.species}, maar je ${aas} kwam niet goed langs. Vis er dichter en op zijn diepte langs, of kies ander kunstaas.`,
      'geweigerd': this.who.spooked > 0.35 ? 'Hij was al verstoord door de boot. Roei de laatste meters niet en laat je erheen drijven.' : `Hij volgde je ${aas}, maar vertrouwde het niet. ${this.species === 'snoekbaars' ? 'Snoekbaars wil je aas over de bodem zien huppelen: laat het telkens zakken.' : this.species === 'roofblei' ? 'Roofblei jaagt hoog en snel: blijf vlot doordraaien.' : this.pond.swim ? this.pond.swim.wise(this.species, this.bait.id) > 0.4 ? 'Ze hebben dit aas hier te vaak gezien: neem iets anders.' : { traag: 'Hij wil het nu rustig: haal in met korte halen.', stop: 'Hij wil het nu grillig: haal in en stop steeds even.', snel: 'Hij wil het nu vlot: blijf doordraaien.' }[this.pond.swim.style] : 'Wissel meer van tempo of kies een ander formaat.'}`,
    };
    const fought = this.phase === 'dril';
    this.result = { cause, legend: this.legend && this.legend.pike === this.fish ? this.legend.id : undefined, species: this.species, length: this.fish.length, mass: this.fish.mass, time: fought ? this.phaseTime : 0, peakN: this.peakN, dragN: this.peakDrag, runs: this.runs, jumps: this.jumps, maxDrag: this.maxDrag, tip: this.excuse(cause) ?? tips[cause] };
    if (fought) this.who.spooked = 1;
    if (!this.easy && cause !== 'kwijt' && cause !== 'geen-interesse') this.pond.swim?.took(this.species, this.bait.id, cause === 'geland', null);
    this.setPhase('einde');
  }
  /** Kracht waarmee de lijn aan de visser trekt; de boot voelt dit ook. */
  pullOnStand(): [number, number] {
    if (this.phase !== 'dril' && this.phase !== 'aanbeet') return [0, 0];
    const d = this.span(this.pos) || 1; return [((this.pos.x - this.stand.x) / d) * this.tension, ((this.pos.z - this.stand.z) / d) * this.tension];
  }
  bend() { return rodBend(this.tackle, this.rod, this.tension); }
}
export const kg = (n: number) => (n / 9.81).toFixed(1).replace('.', ',');
