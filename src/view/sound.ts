/** Kleine synthetische geluiden: tikken van slip en molen, een plons. */
import { Nature, type Moment } from './nature.ts';
let ctx: AudioContext | null = null, out: GainNode, nature: Nature | null = null, muted = false;
/** Start het geluid; mag pas na een aanraking. */
export function wake() {
  try { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 1; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 5; out.connect(lim).connect(ctx.destination); nature = new Nature(ctx, out); } if (ctx.state !== 'running' && !document.hidden) void ctx.resume(); } catch { ctx = null; }
}
export function mute(on: boolean) { muted = on; if (ctx) out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.15); }
export function ambience(m: Moment, dt: number) { if (ctx?.state === 'running' && !muted) nature?.update(m, dt); }
addEventListener('pointerdown', wake); document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); else void ctx?.resume(); });
function tick(freq: number, gain: number, len: number) {
  if (!ctx || ctx.state !== 'running') return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'square'; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
let slipAcc = 0, reelAcc = 0;
export function lineSounds(slip: number, winding: number, dt: number) {
  slipAcc += slip * dt * 16; reelAcc += winding * dt * 14;
  if (slipAcc > 1) { slipAcc %= 1; tick(2100 + 60 * slip, 0.05, 0.018); }
  if (reelAcc > 1) { reelAcc %= 1; tick(320, 0.012, 0.02); }
}
/** Zoevende hengel tijdens de worp. */
export function swish(power: number) {
  if (!ctx || ctx.state !== 'running') return;
  const n = Math.floor(ctx.sampleRate * 0.5), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), t = ctx.currentTime;
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin((Math.PI * i) / n), 2);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(900 + 1100 * power, t + 0.22); f.frequency.linearRampToValueAtTime(400, t + 0.5); g.gain.value = 0.1 + 0.25 * power;
  s.connect(f).connect(g).connect(out); s.start();
}
export function splash(size: number) {
  if (!ctx || ctx.state !== 'running') return;
  const n = Math.floor(ctx.sampleRate * 0.45), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 900 - 400 * size; g.gain.value = 0.12 + 0.3 * size;
  s.connect(f).connect(g).connect(out); s.start();
}
/** Kassa: twee heldere tikken. */
export function coin() {
  if (!ctx || ctx.state !== 'running') return;
  for (const [f, at] of [[1568, 0], [2349, 0.07]]) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(g).connect(out); o.start(t); o.stop(t + 0.45); }
}
/** Tikje bij kiezen en bij elke stand van de slipknop. */
export function click() { tick(1500, 0.03, 0.02); }
/** Beetmelder: kort, helder piepje. */
export function beep(f: number) {
  if (!ctx || ctx.state !== 'running') return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.006); g.gain.setValueAtTime(0.09, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g).connect(out); o.start(t); o.stop(t + 0.12);
}
