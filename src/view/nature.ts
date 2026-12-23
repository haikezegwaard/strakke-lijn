/** Natuurgeluid op de achtergrond, volledig in code: wind, riet, water, regen, vogels en de varende boot. */
import type { SceneId } from './weather.ts';

type Voice = 'mees' | 'merel' | 'tjiftjaf' | 'koekoek' | 'duif' | 'rietzanger' | 'eend' | 'gans' | 'krekel' | 'kikker' | 'uil';
interface Mix { wind: number; reed: number; lap: number; rain: number; /** Gemiddeld aantal seconden tussen twee vogels. */ gap: number; voices: Voice[] }
export const MIXES: Record<SceneId, Mix> = {
  mist: { wind: 0.12, reed: 0.05, lap: 0.35, rain: 0, gap: 5, voices: ['merel', 'merel', 'koekoek', 'duif', 'eend', 'rietzanger'] },
  goud: { wind: 0.35, reed: 0.3, lap: 0.5, rain: 0, gap: 3.6, voices: ['merel', 'mees', 'tjiftjaf', 'koekoek', 'rietzanger', 'duif', 'eend'] },
  zon: { wind: 0.4, reed: 0.35, lap: 0.55, rain: 0, gap: 4, voices: ['mees', 'tjiftjaf', 'rietzanger', 'duif', 'mees', 'eend'] },
  wolken: { wind: 0.75, reed: 0.7, lap: 0.85, rain: 0, gap: 6.5, voices: ['tjiftjaf', 'gans', 'eend', 'mees', 'rietzanger'] },
  grijs: { wind: 0.45, reed: 0.4, lap: 0.55, rain: 0, gap: 7, voices: ['duif', 'mees', 'eend', 'gans', 'merel'] },
  regen: { wind: 0.35, reed: 0.3, lap: 0.35, rain: 1, gap: 15, voices: ['merel', 'eend', 'duif'] },
  avond: { wind: 0.22, reed: 0.18, lap: 0.45, rain: 0, gap: 4.6, voices: ['merel', 'merel', 'koekoek', 'duif', 'gans', 'krekel', 'kikker'] },
  schemer: { wind: 0.16, reed: 0.12, lap: 0.4, rain: 0, gap: 3.4, voices: ['krekel', 'krekel', 'kikker', 'kikker', 'uil', 'eend'] },
};
export interface Moment { scene: SceneId; /** Bootsnelheid (m/s) en of er een riem door het water trekt. */ boat: number; stroke: boolean; under: boolean; indoors: boolean }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export class Nature {
  private c: AudioContext; private bus: GainNode; private tone: BiquadFilterNode; private dry: GainNode; private wet: GainNode; private noise: AudioBuffer;
  private beds: Record<'wind' | 'reed' | 'lap' | 'rain' | 'patter' | 'hull' | 'pull' | 'deep', { g: GainNode; f: BiquadFilterNode }>;
  private t = 0; private gust = 0.5; private gustTo = 0.5; private gustT = 0; private bird = 2.5; private lapT = 1; private dripT = 0; private dripN = 0; private gurgle = 0; private was = false; private lastVoice: Voice | null = null; private creak = 0;

  constructor(c: AudioContext, out: AudioNode) {
    this.c = c; const n = c.sampleRate * 5; this.noise = c.createBuffer(2, n, c.sampleRate);
    for (const ch of [0, 1]) { const d = this.noise.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const m = 2000; for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + d[n - m + i] * Math.sqrt(1 - k); } } // naadloze lus
    this.bus = c.createGain(); this.bus.gain.value = 0; this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.bus.connect(this.tone).connect(out);
    this.dry = c.createGain(); this.dry.connect(this.bus); this.wet = c.createGain(); this.wet.gain.value = 0.9;
    // Open plas met bomen: zachte, lange nagalm
    const L = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, L, c.sampleRate); for (const ch of [0, 1]) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < L; i++) { const k = i / L; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.42 * k); d[i] = lp * Math.pow(1 - k, 2.6) * (i < c.sampleRate * 0.03 ? 0.15 : 1); } }
    const rev = c.createConvolver(); rev.buffer = ir; this.wet.connect(rev).connect(this.bus);
    const bed = (type: BiquadFilterType, f: number, q: number, rate: number) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.bus); s.start(0, Math.random() * 4); return { g, f: fl }; };
    this.beds = { wind: bed('lowpass', 420, 0.3, 0.55), reed: bed('bandpass', 4200, 0.55, 0.9), lap: bed('bandpass', 520, 0.9, 0.5), rain: bed('bandpass', 2300, 0.45, 0.9), patter: bed('bandpass', 750, 0.6, 0.7), hull: bed('bandpass', 620, 1.4, 0.6), pull: bed('bandpass', 480, 1.3, 0.6), deep: bed('lowpass', 170, 0.6, 0.5) };
  }
  private set(k: keyof Nature['beds'], v: number, slow = 0.5) { this.beds[k].g.gain.setTargetAtTime(v, this.c.currentTime, slow); }

  update(m: Moment, dt: number) {
    const x = MIXES[m.scene], now = this.c.currentTime; this.t += dt;
    this.bus.gain.setTargetAtTime(m.indoors ? 0.35 : 2.1, now, 0.6); this.tone.frequency.setTargetAtTime(m.under ? 420 : m.indoors ? 1100 : 18000, now, 0.12);
    // Wind komt in vlagen, en het riet ruist mee
    if ((this.gustT -= dt) < 0) { this.gustT = rnd(2.5, 7); this.gustTo = rnd(0.25, 1); } this.gust += (this.gustTo - this.gust) * Math.min(1, dt * 0.6);
    const g = this.gust; this.set('wind', x.wind * (0.05 + 0.13 * g)); this.beds.wind.f.frequency.setTargetAtTime(240 + 380 * g * (0.5 + x.wind), now, 0.8); this.set('reed', x.reed * 0.05 * g * g); this.beds.reed.f.frequency.setTargetAtTime(3300 + 1700 * g, now, 0.8);
    this.set('lap', x.lap * (0.010 + 0.014 * (0.5 + 0.5 * Math.sin(this.t * 1.3)) * (0.5 + 0.5 * Math.sin(this.t * 0.47 + 1))), 0.25);
    this.set('rain', x.rain * (0.040 + 0.012 * g), 1.2); this.set('patter', x.rain * 0.06, 1.2); this.set('deep', m.under ? 0.28 : 0, 0.2);
    if (x.rain && !m.indoors) for (let i = Math.floor(rnd(0, 1) + 26 * dt); i > 0; i--) this.drip(rnd(0.006, 0.02), rnd(900, 2600), rnd(0, 0.03));
    if ((this.lapT -= dt) < 0) { this.lapT = rnd(0.5, 2.8) / (0.4 + x.lap); this.plop(0.05 * x.lap * rnd(0.3, 1)); }

    // Boot: kabbelen langs de romp, een riemslag die trekt, en druppels als het blad loskomt
    const v = Math.min(m.boat / 1.2, 1); if ((this.gurgle -= dt) < 0) { this.gurgle = rnd(0.07, 0.24); this.set('hull', v * rnd(0.03, 0.15), 0.06); this.beds.hull.f.frequency.setTargetAtTime(rnd(380, 980), now, 0.08); if (v > 0.15 && Math.random() < v * 0.5) this.plop(0.05 * v); }
    if (m.stroke !== this.was) {
      this.was = m.stroke; this.set('pull', m.stroke ? 0.15 : 0, m.stroke ? 0.16 : 0.22); this.beds.pull.f.frequency.setTargetAtTime(m.stroke ? 760 : 380, now, 0.3);
      if (m.stroke) { this.plop(0.13); this.plop(0.09); if ((this.creak = 1 - this.creak)) this.squeak(); } else { this.dripN = 7; this.dripT = 0.1; }
    }
    if (this.dripN > 0 && (this.dripT -= dt) < 0) { this.dripN--; this.dripT = rnd(0.05, 0.17); this.drip(rnd(0.02, 0.05), rnd(900, 1900), 0); }

    if ((this.bird -= dt) < 0) { this.bird = x.gap * rnd(0.45, 1.6); if (!m.under) { const pool = x.voices.filter(k => k !== this.lastVoice), k = pool[Math.floor(Math.random() * pool.length)] ?? x.voices[0]; this.lastVoice = k; this.sing(k); } }
  }

  /** Toon met glijdende hoogte: [tijd, frequentie, sterkte] per punt. */
  private note(at: number, pts: [number, number, number][], to: AudioNode, type: OscillatorType = 'sine', vib = 0, rate = 0) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at, end = pts[pts.length - 1][0]; o.type = type; o.frequency.setValueAtTime(pts[0][1], t); g.gain.setValueAtTime(0, t);
    for (const [q, f, a] of pts) { o.frequency.linearRampToValueAtTime(f, t + q); g.gain.linearRampToValueAtTime(a, t + q); }
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + end + 0.05); }
    o.connect(g).connect(to); o.start(t); o.stop(t + end + 0.05);
  }
  /** Plek in het landschap: links of rechts, en hoe ver weg. */
  private place(near: number, level: number): GainNode {
    const c = this.c, inp = c.createGain(), p = c.createStereoPanner(), lp = c.createBiquadFilter(), d = c.createGain(), w = c.createGain(); inp.gain.value = level; p.pan.value = rnd(-0.85, 0.85); lp.type = 'lowpass'; lp.frequency.value = 2500 + 9000 * near; d.gain.value = 0.25 + 0.75 * near; w.gain.value = 1 - 0.55 * near;
    inp.connect(lp).connect(p); p.connect(d).connect(this.dry); p.connect(w).connect(this.wet); setTimeout(() => { inp.disconnect(); p.disconnect(); d.disconnect(); w.disconnect(); }, 14000); return inp;
  }
  private sing(v: Voice) {
    const near = rnd(0.05, 0.6);
    if (v === 'mees') { const o = this.place(near, 0.035), hi = rnd(4300, 5000), lo = hi * rnd(0.72, 0.8), n = Math.floor(rnd(3, 7)); for (let i = 0; i < n; i++) { const t = i * 0.33; this.note(t, [[0.012, hi, 1], [0.09, hi * 0.985, 0.8], [0.12, hi, 0]], o); this.note(t + 0.15, [[0.012, lo, 0.9], [0.1, lo * 1.01, 0.7], [0.14, lo, 0]], o); } }
    if (v === 'merel') { // elke strofe anders: fluitende tonen, met een hoog gekwetter aan het eind
      const o = this.place(near, 0.05); let t = 0; for (let s = 0, m = Math.floor(rnd(1, 3.4)); s < m; s++) { let f = rnd(1700, 2500); for (let i = 0, n = Math.floor(rnd(3, 7)); i < n; i++) { const d = rnd(0.09, 0.3), g = f * rnd(0.8, 1.28); this.note(t, [[0.02, f, 0.9], [d * 0.6, g, 1], [d, g * rnd(0.94, 1.06), 0]], o, 'sine', rnd(0, 30), rnd(18, 32)); t += d + rnd(0.0, 0.07); f = Math.min(2900, Math.max(1500, g * rnd(0.82, 1.2))); } for (let i = 0; i < 5; i++) { const q = rnd(4200, 6400); this.note(t + i * 0.055, [[0.008, q, 0.22], [0.03, q * rnd(0.7, 1.3), 0.18], [0.05, q, 0]], o); } t += rnd(1.8, 3); }
    }
    if (v === 'tjiftjaf') { const o = this.place(near, 0.035); let t = 0; for (let i = 0, n = Math.floor(rnd(7, 13)); i < n; i++) { const f = Math.random() < 0.5 ? 4600 : 3800; this.note(t, [[0.008, f * 1.5, 0.7], [0.05, f, 1], [0.11, f * 0.93, 0]], o); t += rnd(0.23, 0.29); } }
    if (v === 'koekoek') { const o = this.place(0.08, 0.07); for (let i = 0, n = Math.floor(rnd(3, 6)); i < n; i++) { const t = i * 1.35; this.note(t, [[0.03, 668, 1], [0.16, 655, 0.8], [0.22, 640, 0]], o); this.note(t + 0.38, [[0.04, 528, 1], [0.26, 520, 0.8], [0.36, 512, 0]], o); } }
    if (v === 'duif') { const o = this.place(near, 0.055); for (let i = 0, n = Math.floor(rnd(2, 4)); i < n; i++) { let t = i * 2.5; for (const [d, f, a] of [[0.24, 455, 0.6], [0.52, 520, 1], [0.4, 480, 0.9], [0.24, 440, 0.55], [0.3, 450, 0.6]]) { this.note(t, [[0.05, f * 0.95, a], [d * 0.6, f, a], [d, f * 0.93, 0]], o, 'sine', 7, 27); t += d + 0.09; } } }
    if (v === 'rietzanger') { const o = this.place(rnd(0.35, 0.7), 0.017); let t = 0; for (let k = 0, m = Math.floor(rnd(4, 8)); k < m; k++) { const f = rnd(2700, 5600), sl = rnd(0.7, 1.4), d = rnd(0.055, 0.11), ty: OscillatorType = Math.random() < 0.4 ? 'triangle' : 'sine'; for (let i = 0, n = Math.floor(rnd(3, 8)); i < n; i++) { this.note(t, [[0.008, f, 0.9], [d * 0.5, f * sl, 1], [d * 0.9, f, 0]], o, ty, rnd(0, 180), 60); t += d; } t += rnd(0, 0.1); } }
    if (v === 'eend' || v === 'gans') { const eend = v === 'eend', c = this.c, o = this.place(eend ? rnd(0.15, 0.5) : 0.05, eend ? 0.15 : 0.1), bp = c.createBiquadFilter(), b2 = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = eend ? 1150 : 900; bp.Q.value = 1.6; b2.type = 'peaking'; b2.frequency.value = 2300; b2.gain.value = 7; bp.connect(b2).connect(o); let t = 0; for (let i = 0, n = Math.floor(eend ? rnd(3, 6) : rnd(5, 9)); i < n; i++) { const f = eend ? 235 * rnd(0.95, 1.05) : rnd(0, 1) < 0.5 ? 430 : 560, a = 1 - i * (eend ? 0.13 : 0.03), d = eend ? 0.17 : 0.2; this.note(t, eend ? [[0.02, f * 0.9, a], [d * 0.5, f, a], [d, f * 0.8, 0]] : [[0.03, f * 0.85, a], [d * 0.55, f * 1.15, a], [d, f, 0]], bp, 'sawtooth'); t += eend ? rnd(0.24, 0.3) : rnd(0.25, 0.7); } }
    if (v === 'krekel') { const o = this.place(rnd(0.3, 0.6), 0.012), f = rnd(4300, 4900); for (let i = 0, n = Math.floor(rnd(5, 10)); i < n; i++) for (let k = 0; k < 4; k++) this.note(i * 0.42 + k * 0.045, [[0.008, f, 1], [0.022, f, 0.9], [0.036, f, 0]], o); }
    if (v === 'kikker') { const c = this.c, o = this.place(rnd(0.15, 0.5), 0.15), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.3; bp.connect(o); let t = 0; for (let i = 0, n = Math.floor(rnd(1, 4)); i < n; i++) { const f = rnd(165, 210); for (let k = 0, m = Math.floor(rnd(9, 17)); k < m; k++) { const a = Math.sin((Math.PI * (k + 0.6)) / m); this.note(t, [[0.004, f * 3, a], [0.018, f * 2.6, a * 0.6], [0.03, f * 2, 0]], bp, 'square'); t += 0.043; } t += rnd(0.5, 1.4); } }
    if (v === 'uil') { const o = this.place(0.06, 0.08); this.note(0, [[0.1, 385, 0.9], [0.45, 395, 0.8], [0.65, 370, 0]], o); this.note(1.9, [[0.05, 380, 0.4], [0.16, 385, 0]], o); this.note(2.25, [[0.12, 390, 0.9], [0.8, 382, 0.85], [1.3, 345, 0]], o, 'sine', 16, 8.5); }
  }
  /** Zachte klots: een luchtbel die onder water omhoog plopt. */
  private plop(a: number) { const f = rnd(220, 520), o = this.place(0.9, a); this.note(rnd(0, 0.09), [[0.012, f, 1], [0.05, f * rnd(1.25, 1.7), 0.6], [0.11, f * 1.9, 0]], o); }
  private drip(a: number, f: number, at: number) { const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.04); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.06); }
  /** Riem in de dol: kort, dof hout. */
  private squeak() { const o = this.place(0.9, 0.012), f = rnd(190, 240); this.note(0.1, [[0.03, f, 1], [0.12, f * 1.25, 0.7], [0.26, f * 1.1, 0]], o, 'triangle', 26, 41); }
}
