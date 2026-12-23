/** Eén oever, één spinhengel, één snoek. Zijaanzicht: x = afstand tot de oever, y = diepte. */
import { Rng, clamp } from './rng.ts';
import { LURES, sizeFit, type Lure } from './lures.ts';
import { SPINNING, dragForce, rodBend, tensionFor, type Tackle } from './tackle.ts';
import { burstForce, chooseMove, spawnPike, waterDrag, type Move, type Pike } from './pike.ts';

export const DT = 1 / 240;
export const POND = 44;
export const WEEDS = { from: 19, to: 25, height: 1.3 };
export const TIP_HEIGHT = 1.6;

/** Bodemdiepte: talud vanaf de oever tot 3,2 meter. */
export const bottom = (x: number) => 0.35 + 2.85 * clamp(x / 14, 0, 1) - 0.5 * clamp((x - 36) / 8, 0, 1);

export type Phase = 'klaar' | 'vlucht' | 'binnenvissen' | 'aanbeet' | 'dril' | 'einde';
export type Mood = 'rust' | 'merkt' | 'volgt' | 'weigert';
export type Cause =
  | 'geland' | 'lijnbreuk' | 'slap' | 'uitgescheurd' | 'plant' | 'te-laat' | 'geen-interesse' | 'geweigerd';

export interface Input { reel: boolean; rodUp: boolean; drag: number }
export interface Result {
  cause: Cause; length: number; mass: number; time: number;
  peakN: number; dragN: number; runs: number; jumps: number; tip: string;
}

export class Game {
  readonly tackle: Tackle;
  readonly rng: Rng;
  readonly fish: Pike;
  phase: Phase = 'klaar';
  mood: Mood = 'rust';
  move: Move = 'rust';
  time = 0;
  phaseTime = 0;

  /** Gekozen kunstaas; te wisselen zolang je nog niet geworpen hebt. */
  bait: Lure;
  /** Hoe snel de molen nu lijn opspoelt (m/s). */
  winding = 0;
  lure = { x: 0, y: 0, vx: 0, vy: 0 };
  pos = { x: 0, y: 0, vx: 0, vy: 0 };
  facing = -1;
  rod = 0.3;
  lineOut = 0;
  tension = 0;
  slip = 0;
  energy = 1;
  /** 1 = haak zit muurvast, 0 = haak valt eruit. */
  hold = 1;
  /** Slijtage van de lijn door planten. */
  wear = 0;
  inWeeds = 0;
  interest = 0;
  peakN = 0; peakDrag = 0; runs = 0; jumps = 0;
  result: Result | null = null;

  private moveLeft = 0;
  private slack = 0;
  private leapt = false;
  private speedAvg = 0;
  private boredom = 0;
  private home: number;

  constructor(seed: number, bait: Lure = LURES[0], tackle: Tackle = SPINNING) {
    this.bait = bait;
    this.tackle = tackle;
    this.rng = new Rng(seed);
    this.fish = spawnPike(this.rng);
    this.home = this.rng.range(WEEDS.from + 1, WEEDS.to + 3);
    this.pos.x = this.home;
    this.pos.y = bottom(this.home) - 0.7;
  }

  /** Positie van de hengeltop; hengel omhoog haalt lijn binnen (pompen). */
  tip() { return { x: 2.1 - 2.0 * this.rod, y: -(0.9 + 1.9 * this.rod) }; }
  get strength() { return this.tackle.breakN * (1 - this.wear); }

  cast(power: number) {
    if (this.phase !== 'klaar') return;
    const v = (7 + 13.5 * clamp(power, 0, 1)) * this.bait.cast;
    this.lure = { x: 1, y: -2.4, vx: v * 0.8, vy: -v * 0.6 };
    this.setPhase('vlucht');
  }

  private setPhase(p: Phase) { this.phase = p; this.phaseTime = 0; }

  step(input: Input, dt = DT) {
    if (this.phase === 'einde' || this.phase === 'klaar') { this.winding = 0; return; }
    this.time += dt; this.phaseTime += dt; this.winding = 0;
    const target = input.rodUp ? 1 : 0.25;
    this.rod += clamp(target - this.rod, -3 * dt, (this.phase === 'dril' ? 1.6 : 4.5) * dt);
    if (this.phase === 'vlucht') this.fly(dt);
    else if (this.phase === 'binnenvissen') this.retrieve(input, dt);
    else if (this.phase === 'aanbeet') this.bite(input);
    else if (this.phase === 'dril') this.fight(input, dt);
  }

  private fly(dt: number) {
    const l = this.lure;
    l.vy += 9.81 * dt; l.vx -= l.vx * 0.12 * dt;
    l.x = Math.min(l.x + l.vx * dt, POND - 1); l.y += l.vy * dt;
    if (l.y >= 0) {
      l.y = 0; l.vx = 0; l.vy = 0;
      this.lineOut = this.distance(l);
      // Een plons vlak boven zijn kop maakt een schuwe snoek nog schuwer.
      const d = Math.abs(l.x - this.pos.x);
      if (d < 1.5) this.interest -= this.fish.wariness;
      this.setPhase('binnenvissen');
    }
  }

  private distance(p: { x: number; y: number }) {
    const t = this.tip();
    return Math.hypot(p.x - t.x, p.y - t.y);
  }

  private retrieve(input: Input, dt: number) {
    const l = this.lure, f = this.fish, b = this.bait;
    const v = input.reel ? this.tackle.lureSpeed : 0;
    const lift = input.rodUp ? 0.35 : 0;
    l.vx += (-v - l.vx) * Math.min(1, 7 * dt);
    const u = Math.abs(l.vx), sink = b.sink - b.lift * u + b.dive * u * (1 - l.y / b.maxDepth) - lift;
    l.vy += (sink - l.vy) * Math.min(1, 6 * dt);
    this.winding = v;
    l.x += l.vx * dt;
    l.y = clamp(l.y + l.vy * dt, 0.05, bottom(Math.max(l.x, 0)) - 0.08);
    this.lineOut = this.distance(l);
    this.tension = 0.6 + 1.6 * Math.abs(l.vx);

    // Afwisseling in tempo (stop-and-go) valt op; steeds hetzelfde tempo veel minder.
    const speed = Math.abs(l.vx);
    this.speedAvg += (speed - this.speedAvg) * Math.min(1, dt / 1.4);
    const falling = speed < 0.4 && l.vy > 0.2 && l.y < bottom(l.x) - 0.12;
    const change = clamp(Math.abs(speed - this.speedAvg) * 2.2 * b.flash + (falling ? b.flutter : 0), 0, 1);
    const dx = l.x - this.pos.x, dy = l.y - this.pos.y, d = Math.hypot(dx, dy);
    const seen = clamp((6.5 - d) / 4, 0, 1);
    const alive = speed > 0.15 || l.y < bottom(l.x) - 0.3 ? 1 : 0;
    const height = 1 - clamp(Math.abs(dy) / 2.6, 0, 0.7);

    if (this.mood !== 'weigert') {
      const gain = seen * alive * height * f.hunger * sizeFit(b.cm, f.length) * (0.2 + 1.1 * change);
      this.interest = clamp(this.interest + (gain - 0.05 - 0.13 * f.wariness * (seen > 0 ? 1 : 0)) * dt, -0.5, 1.2);
    }
    if (seen > 0.3 && this.mood === 'rust' && this.interest > 0.02) this.mood = 'merkt';
    if (this.mood === 'merkt' && this.interest > 0.16) this.mood = 'volgt';
    if (this.mood === 'volgt') {
      this.boredom += dt * (0.55 + f.wariness) * (change > 0.35 ? 0.35 : 1);
      const lunge = this.interest > 0.42 || (this.interest > 0.28 && change > 0.55);
      const want = lunge ? 3.4 : clamp((d - 0.9) * 1.6, 0, 1.6);
      this.pos.vx += ((dx / (d || 1)) * want - this.pos.vx) * Math.min(1, 5 * dt);
      this.pos.vy += ((dy / (d || 1)) * want - this.pos.vy) * Math.min(1, 5 * dt);
      if (d < 0.3) {
        this.pos.x = l.x; this.pos.y = l.y;
        this.setPhase('aanbeet');
        return;
      }
      if (this.boredom > 6 || l.x < 2.2) this.mood = 'weigert';
    } else {
      const back = this.mood === 'weigert' ? 1 : 0;
      this.pos.vx += (clamp((this.home - this.pos.x) * 0.8, -1, 1) * back - this.pos.vx) * Math.min(1, 3 * dt);
      this.pos.vy += (clamp(bottom(this.pos.x) - 0.7 - this.pos.y, -0.4, 0.4) - this.pos.vy) * Math.min(1, 3 * dt);
    }
    this.move_(dt);
    if (l.x < 1.4) this.finish(this.mood === 'weigert' ? 'geweigerd' : 'geen-interesse');
  }

  private bite(input: Input) {
    this.tension = 5 + 4 * Math.sin(this.phaseTime * 34);
    if (input.rodUp) {
      const t = this.phaseTime;
      // Meteen slaan trekt het aas uit de bek; te lang wachten en hij spuugt het uit.
      const q = t < 0.12 ? 0.35 + 3 * t : t < 0.75 ? 1 : 1 - (t - 0.75) * 0.8;
      this.hold = clamp(q, 0.35, 1);
      this.lineOut = this.distance(this.pos);
      this.setPhase('dril');
      this.move = 'vlucht'; this.moveLeft = 2.2; this.runs = 1;
      return;
    }
    if (this.phaseTime > 1.4) this.finish('te-laat');
  }

  private fight(input: Input, dt: number) {
    const f = this.fish, p = this.pos, t = this.tackle;
    // 1. Wat wil de snoek?
    if ((this.moveLeft -= dt) <= 0) {
      const c = chooseMove(this.rng, f, this.energy, p.x, p.y / bottom(p.x));
      if (c.move !== this.move && (c.move === 'vlucht' || c.move === 'plant')) this.runs++;
      if (c.move === 'sprong') this.jumps++;
      this.move = c.move; this.moveLeft = c.time;
      this.leapt = false;
    }
    const power = burstForce(f) * (0.22 + 0.78 * this.energy);
    let fx = 0, fy = 0, effort = 0;
    const phase = this.time * 2 * Math.PI;
    if (this.move === 'vlucht') { fx = power; fy = 0.12 * power; effort = 1; }
    if (this.move === 'plant') {
      const wx = (WEEDS.from + WEEDS.to) / 2 - p.x;
      fx = power * clamp(wx, -1, 1); fy = 0.4 * power; effort = 0.9;
    }
    if (this.move === 'duik') { fx = 0.3 * power; fy = 0.8 * power; effort = 0.8; }
    if (this.move === 'kopschudden') { fx = 0.35 * power + 0.75 * power * Math.sin(phase * 3.2); fy = 0.2 * power * Math.cos(phase * 3.2); effort = 0.55; }
    if (this.move === 'sprong') { fx = 0.2 * power; fy = -1.5 * power; effort = 1; }
    if (this.move === 'rust') { fx = 0.14 * power; fy = 0.1 * power; effort = 0.08; }

    // 2. Lijn: slip geeft lijn, molen haalt lijn in.
    const airborne = p.y < 0;
    if (airborne) this.leapt = true;
    else if (this.leapt && this.move === 'sprong') this.moveLeft = 0; // één keer springen, dan iets anders
    const setting = dragForce(input.drag, this.lineOut);
    const T = tensionFor(t, this.rod, this.distance(p) - this.lineOut, this.lineOut);
    const threshold = this.slip > 0.02 ? setting : setting * 1.15;
    if (T > threshold || this.slip > 0) this.slip = clamp(this.slip + ((T - setting) / 0.25) * dt, 0, 12);
    this.lineOut += this.slip * dt;
    if (input.reel) this.winding = t.reelSpeed * clamp(1 - T / t.reelStallN, 0, 1);
    this.lineOut -= this.winding * dt;
    this.lineOut = Math.max(this.lineOut, 0.5);

    // 3. Waterplanten: remmen, dempen de trekkracht en slijten de lijn.
    const weedy = p.x > WEEDS.from && p.x < WEEDS.to && p.y > bottom(p.x) - WEEDS.height;
    this.inWeeds = clamp(this.inWeeds + (weedy ? 0.45 : -1.4) * dt, 0, 1);
    this.wear = clamp(this.wear + this.inWeeds * 0.009 * dt, 0, 0.6);
    const grip = this.inWeeds * 13 * Math.min(1, Math.hypot(p.vx, p.vy) * 4);

    // 4. Krachten op de vis.
    const tip = this.tip(), d = Math.max(this.distance(p), 0.1);
    const pull = T * (1 - 0.3 * this.inWeeds) + (T > 0.2 ? 0.05 * this.lineOut * Math.max(p.vx, 0) : 0);
    fx += ((tip.x - p.x) / d) * pull; fy += ((tip.y - p.y) / d) * pull;
    if (airborne) { fy = f.mass * 9.81; fx *= 0.2; }
    else {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      fx -= waterDrag(f, p.vx, false) + (p.vx / speed) * grip + 2.2 * f.mass * p.vx;
      fy -= waterDrag(f, p.vy, this.move !== 'sprong') + (p.vy / speed) * grip + 1.2 * f.mass * p.vy;
    }
    const m = f.mass * (airborne ? 1 : 1.1);
    p.vx += (fx / m) * dt; p.vy += (fy / m) * dt;
    this.move_(dt);

    // 5. Vermoeidheid: sprinten kost kracht, zwemmen tegen druk nog meer.
    const load = 0.35 + 1.5 * clamp(T / (burstForce(f) + 4), 0, 1);
    const cost = effort * load * 0.047;
    this.energy = clamp(this.energy - (cost - (T < 3 ? 0.03 : 0.004)) * dt, 0, 1);

    // 6. Houvast van de haak.
    this.tension = T;
    if (T > this.peakN) { this.peakN = T; this.peakDrag = input.drag; }
    const shaking = this.move === 'kopschudden' || airborne || this.move === 'sprong';
    this.slack = T < 0.8 ? this.slack + dt : Math.max(0, this.slack - 3 * dt);
    if (this.slack > 0.6) this.hold -= (shaking ? 0.4 : 0.11) * dt;
    if (T > 17) this.hold -= (T - 17) * (shaking ? 0.022 : 0.006) * dt;
    if (airborne && T > 9) this.hold -= 0.35 * dt;

    // 7. Afloop.
    if (T > this.strength) return this.finish(this.wear > 0.2 ? 'plant' : 'lijnbreuk');
    if (this.hold <= 0) return this.finish(this.slack > 0.6 ? 'slap' : 'uitgescheurd');
    if (p.x < 2.6 && this.energy < 0.3 && this.move !== 'vlucht') this.finish('geland');
  }

  private move_(dt: number) {
    const p = this.pos;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < 1.2) { p.x = 1.2; p.vx = Math.max(p.vx, 0); }
    if (p.x > POND) { p.x = POND; p.vx = Math.min(p.vx, 0); }
    const deep = bottom(p.x) - 0.12;
    if (p.y > deep) { p.y = deep; p.vy = Math.min(p.vy, 0); }
    if (p.y < 0.12 && this.move !== 'sprong' && p.vy < 0) { p.y = 0.12; p.vy = 0; }
    if (Math.abs(p.vx) > 0.15) this.facing = Math.sign(p.vx);
  }

  private finish(cause: Cause) {
    const share = Math.round((this.peakDrag / this.tackle.breakN) * 100);
    const aas = this.bait.name.toLowerCase();
    const tips: Record<Cause, string> = {
      'geland': 'Goed gedaan: druk houden als hij rust, lijn geven als hij sprint.',
      'lijnbreuk': `De lijn brak op ${kg(this.peakN)} kg. Je slip stond op ${share}% van de breeksterkte. ${share > 45 ? 'Zet hem lichter, dan geeft de molen lijn vóór de knoop breekt.' : 'Houd de hengel omhoog: die vangt de klappen op.'}`,
      'slap': 'De lijn hing slap en hij schudde de haak eruit. Blijf inhalen als hij naar je toe zwemt.',
      'uitgescheurd': this.jumps > 0 ? 'De haak scheurde uit. Zet minder druk en laat de hengel zakken als hij springt.' : 'De haak scheurde uit door te veel druk. Zet de slip iets lichter.',
      'plant': 'Hij trok je lijn door de waterplanten en die sleet door. Keer hem met iets meer slip vóór hij de planten haalt.',
      'te-laat': `Hij had je ${aas} en spuugde hem weer uit. Haal de hengel op zodra je de tik ziet.`,
      'geen-interesse': `Hij heeft je ${aas} niet goed gezien. Werp voorbij de waterplanten en vis er dichter langs, of kies ander kunstaas.`,
      'geweigerd': `Hij volgde je ${aas}, maar vertrouwde het niet. Wissel meer van tempo of kies een ander formaat.`,
    };
    this.result = {
      cause, length: this.fish.length, mass: this.fish.mass,
      time: this.phase === 'dril' ? this.phaseTime : 0, peakN: this.peakN, dragN: this.peakDrag,
      runs: this.runs, jumps: this.jumps, tip: tips[cause],
    };
    this.setPhase('einde');
  }

  /** Voor het beeld: hoe ver de hengeltop doorbuigt in meters. */
  bend() { return rodBend(this.tackle, this.rod, this.tension); }
}

export const kg = (n: number) => (n / 9.81).toFixed(1).replace('.', ',');
