/** Beeld vanaf de oever in WebGL2. Leest de simulatie, verandert er niets aan. */
import type { Game } from '../sim/game.ts';
import { clamp } from '../sim/rng.ts';
import { Scaler } from './scaler.ts';
import * as S from './shaders.ts';
import { pike, reeds, type Mesh } from './mesh.ts';
import { AXIS, CRANK, plug, reel, shad, spinner, spoon } from './props.ts';
import type { Lure } from '../sim/lures.ts';

type V3 = [number, number, number];
interface Spring { x: number; v: number }
const spring = (x: number): Spring => ({ x, v: 0 });
/** Veer met stijfheid k en dempingsgraad z (1 = geen doorschieten). */
const step = (s: Spring, to: number, k: number, z: number, h: number) => { s.v += ((to - s.x) * k - 2 * z * Math.sqrt(k) * s.v) * h; s.x += s.v * h; };
const ENV_W = 4096, ENV_H = 1024, TILES = 32;
/** Lijnoog per kunstaas: [hoogte, voorkant] in meters. */
const TIE: Record<Lure['id'], [number, number]> = { spinner: [0, 0.0378], lepel: [0.0016, 0.042], plug: [-0.001, 0.0553], shad: [0.0167, 0.0495] };
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

class Prog {
  readonly p: WebGLProgram;
  private loc = new Map<string, WebGLUniformLocation | null>();
  private gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext, vs: string, fs: string) {
    this.gl = gl; this.p = gl.createProgram()!;
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(this.p, s);
    }
    gl.linkProgram(this.p);
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.p) ?? 'link');
  }
  set(name: string, ...v: number[]) {
    if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.p, name));
    const l = this.loc.get(name)!;
    if (v.length === 1) this.gl.uniform1f(l, v[0]); else if (v.length === 2) this.gl.uniform2f(l, v[0], v[1]);
    else if (v.length === 3) this.gl.uniform3f(l, v[0], v[1], v[2]); else this.gl.uniform4f(l, v[0], v[1], v[2], v[3]);
  }
  sampler(name: string, unit: number) { this.gl.uniform1i(this.gl.getUniformLocation(this.p, name), unit); }
}

export class View {
  private gl: WebGL2RenderingContext;
  private cv: HTMLCanvasElement;
  private env: WebGLTexture; private fbo: WebGLFramebuffer; private tile = 0;
  private pEnv: Prog; private pWater: Prog; private pReed: Prog; private pTube: Prog; private pLine: Prog; private pFish: Prog; private pDrop: Prog; private pProp: Prog; private pUw: Prog;
  private lures: Record<Lure['id'], { vao: WebGLVertexArrayObject; n: number }>; private reel: { vao: WebGLVertexArrayObject; n: number };
  /** Molenstand: slinger, rotor en spoel in radialen. */
  private crank = 0; private rotor = 0; private spool = 0; private lureSpin = 0;
  /** Waar de lijn aan vastzit: oog van het kunstaas. */
  private eye: V3 = [0, 0, 0];
  /** Kijk mee op aasdiepte in plaats van vanaf de oever. */
  under = false;
  private empty: WebGLVertexArrayObject;
  private reed: { vao: WebGLVertexArrayObject; n: number }; private fish: { vao: WebGLVertexArrayObject; n: number };
  private tube: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private line: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private drop: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private ringData = new Float32Array(32); private ringNext = 0;
  private drops: { p: V3; v: V3; life: number }[] = [];
  private yaw = 0; private fov = 56; private aim = 0; private el = spring(1.5); private lean = spring(-0.1); private hand: V3 = [0.22, 0.95, 0]; private handV: V3 = [0, 0, 0];
  private lineLen = 2; private tipWas: V3 | null = null; private launch: V3 = [0, 0, 0];
  /** 0..1: hoe ver de hengel naar achteren is gebracht. */
  charge = 0;
  /** Bezig met doorzwiepen; `release` wordt aangeroepen op het moment van loslaten. */
  throwing = false; private power = 0; private release: (() => void) | null = null;
  private heading = Math.PI / 2;
  private lat = 0; private latV = 0; private swim = 0; private swirl = 0; private bend = spring(0); private trophy = 0; private uwShift = 0.34; private uwYaw = Math.PI; private lift = 0;
  private scaler: Scaler;
  /** Slinger: plek en snelheid van het hangende aas. */
  private bob: V3 = [0, 0, 0]; private bobV: V3 = [0, 0, 0]; private bobSet = false;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Dit toestel heeft geen WebGL2');
    this.gl = gl; this.scaler = new Scaler(Math.min(devicePixelRatio || 1, 2));
    this.pEnv = new Prog(gl, S.QUAD_VS, S.ENV_FS); this.pWater = new Prog(gl, S.QUAD_VS, S.WATER_FS);
    this.pReed = new Prog(gl, S.REED_VS, S.REED_FS); this.pTube = new Prog(gl, S.TUBE_VS, S.TUBE_FS);
    this.pLine = new Prog(gl, S.LINE_VS, S.LINE_FS); this.pFish = new Prog(gl, S.FISH_VS, S.FISH_FS); this.pDrop = new Prog(gl, S.DROP_VS, S.DROP_FS);
    this.pUw = new Prog(gl, S.QUAD_VS, S.UW_FS); this.pProp = new Prog(gl, S.PROP_VS, S.PROP_FS);
    this.empty = gl.createVertexArray()!;
    this.lures = { spinner: this.upload(spinner()), lepel: this.upload(spoon()), plug: this.upload(plug()), shad: this.upload(shad()) }; this.reel = this.upload(reel());
    this.reed = this.upload(reeds()); this.fish = this.upload(pike());
    this.tube = this.stream([3, 3, 2]); this.line = this.stream([3, 3, 2]); this.drop = this.stream([4]);

    this.env = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.env);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, ENV_W, ENV_H);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.env, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.noise();
  }

  /** Bouwt het panorama in stroken, zodat de telefoon niet vastloopt. Geeft voortgang 0..1. */
  prepare(): number {
    const gl = this.gl; if (this.tile >= TILES) return 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, ENV_W, ENV_H); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.scissor((this.tile * ENV_W) / TILES, 0, ENV_W / TILES, ENV_H);
    gl.useProgram(this.pEnv.p); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (++this.tile === TILES) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.env); gl.generateMipmap(gl.TEXTURE_2D); }
    return this.tile / TILES;
  }

  private noise() {
    // Naadloze ruis: rg = helling, b = hoogte
    const n = 256, h = new Float32Array(n * n), px = new Uint8Array(n * n * 4);
    let sd = 7; const rnd = () => ((sd = Math.imul(sd, 48271) % 2147483647) & 0x7fffffff) / 2147483647;
    for (const [cells, amp] of [[8, 1], [16, 0.55], [32, 0.3], [64, 0.14]]) {
      const g = Float32Array.from({ length: cells * cells }, rnd), c = n / cells;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = Math.floor(x / c), j = Math.floor(y / c); let u = x / c - i, w = y / c - j; u = u * u * u * (u * (u * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
        const q = (a: number, b: number) => g[(b % cells) * cells + (a % cells)];
        h[y * n + x] += amp * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w);
      }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = y * n + x, dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      px[k * 4] = clamp(128 + dx * 620, 0, 255); px[k * 4 + 1] = clamp(128 + dy * 620, 0, 255); px[k * 4 + 2] = clamp(h[k] * 128, 0, 255); px[k * 4 + 3] = 255;
    }
    const gl = this.gl; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.activeTexture(gl.TEXTURE0);
  }

  private attribs(stride: number[]) {
    const gl = this.gl, total = stride.reduce((a, b) => a + b) * 4; let off = 0;
    stride.forEach((s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, total, off); off += s * 4; });
  }
  private upload(m: Mesh) {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW); this.attribs(m.stride);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, n: m.index.length };
  }
  private stream(stride: number[]) {
    const gl = this.gl, vao = gl.createVertexArray()!, buf = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); this.attribs(stride); gl.bindVertexArray(null);
    return { vao, buf };
  }

  ring(z: number, size: number, x = this.lat) { this.ringData.set([x, z, 0, size], this.ringNext * 4); this.ringNext = (this.ringNext + 1) % 8; }
  splash(z: number, size: number) {
    this.ring(z, 0.6 + size);
    for (let i = 0; i < 130 * size; i++) {
      const a = Math.random() * 6.28, s = Math.random();
      this.drops.push({ p: [this.lat + Math.cos(a) * 0.18 * size, 0.02, z + Math.sin(a) * 0.18 * size], v: [Math.cos(a) * (0.4 + 1.3 * s) * size, (1.2 + 3 * Math.random()) * Math.sqrt(size), Math.sin(a) * (0.4 + 1.3 * s) * size], life: 0.6 + 0.7 * Math.random() });
    }
  }
  reset() { this.lat = 0; this.latV = 0; this.trophy = 0; this.uwShift = 0.34; this.aim = 0; this.drops = []; this.ringData.fill(0); this.bobSet = false; this.tipWas = null; this.lineLen = 0.7; this.charge = 0; this.throwing = false; }

  draw(g: Game, time: number, dt: number) {
    dt = clamp(dt, 0.001, 0.05); // een stap van nul zou de slinger door nul laten delen
    const gl = this.gl, cw = this.cv.clientWidth, ch = this.cv.clientHeight;
    this.scaler.frame(dt); const sc = this.scaler.scale;
    const W = Math.max(1, Math.round(cw * sc)), H = Math.max(1, Math.round(ch * sc));
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }

    // Zijwaartse beweging hoort alleen bij het beeld: de simulatie rekent in afstand en diepte
    const fight = g.phase === 'dril', on = fight || g.phase === 'aanbeet' || g.phase === 'einde', obj = on ? g.pos : g.lure;
    const speed = Math.hypot(g.pos.vx, g.pos.vy);
    if (fight) {
      const dir = Math.sin(time * 0.31 + g.fish.length) > 0 ? 1 : -1, room = 0.2 + obj.x * 0.2;
      this.latV += ((g.move === 'vlucht' || g.move === 'plant' ? dir * 1.5 : dir * 0.35) - this.latV) * Math.min(1, 1.5 * dt);
      this.lat += this.latV * dt; if (Math.abs(this.lat) > room) { this.lat += (Math.sign(this.lat) * room - this.lat) * Math.min(1, 3 * dt); this.latV *= 1 - Math.min(1, 3 * dt); }
      if (obj.y < 0.55 && obj.y > 0 && speed > 0.7 && (this.swirl -= dt) < 0) { this.ring(obj.x, 0.75); this.swirl = 0.35; }
    } else if (g.phase === 'binnenvissen') { this.lat *= 1 - 0.1 * dt; if ((this.swirl -= dt) < 0) { this.ring(obj.x * (1 - Math.min(0.5, obj.y * 0.12)), 0.16); this.swirl = 0.7; } }

    if (this.under && (g.phase === 'binnenvissen' || g.phase === 'aanbeet')) {
      this.swim += dt * (4 + 7 * Math.min(speed, 3)); this.lureSpin += dt * (5 + 26 * Math.abs(g.lure.vx)); this.underwater(g, time, W, H); return;
    }

    // Camera: ooghoogte op de oever, kijkt mee en zoomt licht in op afstand
    const ready = g.phase === 'klaar', far = ready ? 10 : clamp(obj.x, 2, 30), land = cw > ch;
    const tf = ready && !this.throwing ? (land ? 38 : 47) : (land ? 46 : 58) - (land ? 6 : 6) * clamp((far - 6) / 16, 0, 1); this.fov += (tf - this.fov) * Math.min(1, 1.6 * dt);
    this.yaw += (Math.atan2(this.lat, far + 1) * 0.75 + (ready ? 0.2 * this.charge : 0) - this.yaw) * Math.min(1, 2 * dt);
    const look = fight ? 0.075 * g.rod : g.phase === 'vlucht' ? clamp(Math.atan2(-g.lure.y - 1.75, g.lure.x + 0.5) * 0.7 + 0.08, 0, 0.3) : this.charge * 0.1;
    this.lift += (look - this.lift) * Math.min(1, (g.phase === 'vlucht' ? 5 : 1.8) * dt);
    const pitch = -0.115 + this.lift + 0.004 * Math.sin(time * 0.5), E: V3 = [0.01 * Math.sin(time * 0.37), 1.75 + 0.008 * Math.sin(time * 0.8), -0.5];
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const F: V3 = [sy * cp, sp, cy * cp], R: V3 = [cy, 0, -sy], U: V3 = [-sy * sp, cp, -cy * sp];
    const ky = 1 / Math.tan((this.fov * Math.PI) / 360), kx = (ky * H) / W;
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); };

    gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    for (let i = 0; i < 8; i++) if (this.ringData[i * 4 + 3] > 0 && (this.ringData[i * 4 + 2] += dt) > 4.5) this.ringData[i * 4 + 3] = 0;
    cam(this.pWater); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.env);
    this.pWater.sampler('env', 0); this.pWater.sampler('noi', 1); gl.uniform4fv(gl.getUniformLocation(this.pWater.p, 'rings'), this.ringData);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Molen: overbrenging 5,2 op 1; de spoel draait alleen als de slip lijn geeft
    this.crank += (g.winding / 0.75) * 6.2832 * dt; this.rotor = this.crank * 5.2; this.spool -= (g.slip * dt) / 0.021;
    const wet = g.phase === 'binnenvissen';
    this.lureSpin += dt * (wet ? 5 + 26 * Math.abs(g.lure.vx) : g.phase === 'vlucht' ? 30 : 0.7);
    let mouth: V3 | null = null, face: V3 = [0, 0, 1];
    // Snoek
    const landed = g.phase === 'einde' && g.result?.cause === 'geland';
    this.trophy = clamp(this.trophy + (landed ? dt / 0.9 : -9), 0, 1);
    const shake = fight && g.move === 'kopschudden';
    this.swim += dt * (shake ? 22 : 4 + 7 * Math.min(speed, 3));
    if (g.mood !== 'rust' || on) {
      cam(this.pFish); const p = this.pFish, L = g.fish.length / 100;
      if (this.trophy > 0) {
        const e = 1 - Math.pow(1 - this.trophy, 3), d = Math.max(L * (land ? 1.5 : 1.62 / Math.min(1, (kx > 0 ? ky / kx : 1) * 1.45)), 0.9);
        const c = add(add(E, F, d), U, d * (land ? 0.12 : 0.17) - (1 - e) * 1.2);
        const yw = -Math.PI / 2 + this.yaw + 0.22 * Math.sin(time * 0.6); face = [Math.sin(yw), 0, Math.cos(yw)]; mouth = add(c, face, L * 0.485);
        p.set('P', ...c); p.set('A', L, yw, 0.03 * Math.sin(time * 0.9), 0); p.set('W', time * 2, 0.035, 4); p.set('roll', 0.1 * Math.sin(time * 0.7)); p.set('show', 1);
      } else {
        const want = Math.atan2(this.latV + (fight ? 0 : 0.2), g.pos.vx || 0.01); let dA = want - this.heading; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); this.heading += dA * Math.min(1, 4 * dt);
        const air = g.pos.y < 0, pt = clamp(-g.pos.vy * 0.28, -0.8, 0.9); face = [Math.sin(this.heading) * Math.cos(pt), Math.sin(pt), Math.cos(this.heading) * Math.cos(pt)];
        if (on) mouth = add([this.lat, -g.pos.y, g.pos.x], face, L * 0.485); p.set('P', this.lat, -g.pos.y, g.pos.x); p.set('A', L, this.heading, clamp(-g.pos.vy * 0.28, -0.8, 0.9), 1);
        p.set('W', this.swim, shake ? 0.17 : 0.05 + 0.04 * Math.min(speed, 2), 5); p.set('roll', air ? 0.9 * Math.sin(time * 9) : 0); p.set('show', 0);
      }
      gl.bindVertexArray(this.fish.vao); gl.drawElements(gl.TRIANGLES, this.fish.n, gl.UNSIGNED_INT, 0);
    }

    // Hengel buigt naar de vis, lijn van top tot het water
    if (this.trophy < 0.3) this.rodAndLine(g, obj, cam, dt, time, W, H, mouth, E, F, R, U);
    else if (mouth) { const z = norm(add(face, [0, -0.8, 0])); this.placeLure(g, cam, add(add(mouth, z, g.bait.cm * 0.0042), F, -0.022), z, 1, 0, 0); };

    cam(this.pReed); gl.bindVertexArray(this.reed.vao); gl.drawElements(gl.TRIANGLES, this.reed.n, gl.UNSIGNED_INT, 0);

    if (this.drops.length) {
      const a = new Float32Array(this.drops.length * 4);
      this.drops.forEach((d, i) => { d.life -= dt; d.v[1] -= 9.81 * dt; d.p = add(d.p, d.v, dt); a.set([...d.p, d.life * (0.5 + (i % 7) / 7)], i * 4); });
      cam(this.pDrop); this.pDrop.set('ph', H * 0.5); gl.depthMask(false); gl.bindVertexArray(this.drop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.drop.buf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); gl.drawArrays(gl.POINTS, 0, this.drops.length); gl.depthMask(true);
      this.drops = this.drops.filter(d => d.life > 0 && d.p[1] > -0.02);
    }
    gl.bindVertexArray(null);
  }

  /** Start de voorwaartse zwaai; het aas laat los zodra de hengel ver genoeg naar voren is. */
  cast(power: number, release: () => void) { this.throwing = true; this.power = power; this.release = release; }

  /** Houding van hengel en handen als geveerde beweging, zodat niets verspringt. */
  private pose(g: Game, obj: { x: number }, dt: number) {
    const ready = g.phase === 'klaar', back = this.charge, whip = this.throwing || g.phase === 'vlucht';
    // Rechtop om het aas te bekijken, naar achteren bij het opladen, laag tijdens het vissen
    const el = this.throwing ? 0.42 : ready ? 1.5 + 0.37 * back : g.phase === 'vlucht' ? 0.44 : 0.27 + 0.3 * g.rod;
    const hand: V3 = this.throwing ? [0.2, 1.42, 0.02] : ready ? [0.2 + 0.03 * back, 0.95 + 0.3 * back, 0.02 + 0.22 * back] : g.phase === 'vlucht' ? [0.19, 1.4, -0.08] : [0.185, 1.38, -0.2];
    const h = dt / 8, k = this.throwing ? 260 + 420 * this.power : g.phase === 'dril' ? 160 : back > 0 ? 55 : 32;
    for (let i = 0; i < 8; i++) {
      step(this.el, el, k, 1, h); step(this.lean, ready && !this.throwing ? -0.075 * (1 - back) + 0.03 * back : 0, k * 0.6, 1, h);
      for (let j = 0; j < 3; j++) { this.handV[j] += ((hand[j] - this.hand[j]) * k * 0.45 - 2 * Math.sqrt(k * 0.45) * this.handV[j]) * h; this.hand[j] += this.handV[j] * h; }
      // De top loopt achter op de hand en veert na: licht gedempt, ongeveer 5 trillingen per seconde
      const load = ready ? 0.035 + clamp(-this.el.v * 0.06, -0.25, 0.62) : g.phase === 'vlucht' ? 0 : clamp(g.bend() / 1.32, 0, 1) * 1.7;
      step(this.bend, load, this.throwing ? 1600 : 1000, whip ? 0.22 : 0.32, h);
    }
    this.aim += ((ready ? -0.02 : Math.atan2(this.lat - 0.2, obj.x + 1)) - this.aim) * Math.min(1, 4 * dt);
    if (this.throwing && this.el.x < 1.02) { this.throwing = false; this.charge = 0; this.release?.(); this.release = null; }
  }

  private rodAndLine(g: Game, obj: { x: number; y: number }, cam: (p: Prog) => void, dt: number, time: number, W: number, H: number, mouth: V3 | null, E: V3, F: V3, R: V3, U: V3) {
    const gl = this.gl, out = g.phase !== 'klaar';
    this.pose(g, obj, dt);
    const el = this.el.x, lean = this.lean.x, len = 2.95, hand = this.hand;
    const dir = norm([Math.sin(this.aim) * Math.cos(el) + lean, Math.sin(el), Math.cos(this.aim) * Math.cos(el)]);
    const end: V3 = out ? [this.lat, -obj.y, obj.x] : [...this.bob], pull = norm(add(end, add(hand, dir, len), -1));
    const jit = g.phase === 'aanbeet' ? 0.05 * Math.sin(time * 38) : 0, b = this.bend.x + jit;
    // Kromme: de richting draait naar de top toe steeds verder naar de lijn
    const N = 40, pts: V3[] = [hand]; let p = hand;
    for (let i = 1; i <= N; i++) { const t = i / N, k = b * Math.pow(t, 2.4); p = add(p, norm(add(dir, pull, k)), len / N); pts.push(p); }
    const v: number[] = [], seg = 10;
    const ringAt = (c: V3, d: V3, r: number, t: number, kind: number) => { const s = norm(cross([0, 1, 0], d)), u = cross(d, s); return Array.from({ length: seg + 1 }, (_, j) => { const a = (j / seg) * 6.2832, n = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)); return [...add(c, n, r), ...n, t, kind]; }); };
    const loft = (a: number[][], c: number[][]) => { for (let j = 0; j < seg; j++) v.push(...a[j], ...c[j], ...a[j + 1], ...a[j + 1], ...c[j], ...c[j + 1]); };
    const rad = (t: number) => (t < 0.265 ? 0.0118 : 0.0062 * Math.pow(1 - t, 0.8) + 0.0011);
    let prev: number[][] | null = null;
    pts.forEach((q, i) => { const d = norm(add(pts[Math.min(i + 1, N)], pts[Math.max(i - 1, 0)], -1)), r = ringAt(q, d, rad(i / N), i / N, 0); if (prev) loft(prev, r); prev = r; });
    // Geleideogen onder de hengel
    const eyes: V3[] = [];
    for (const [i, R0] of [[15, 0.02], [19, 0.014], [23, 0.01], [27, 0.0075], [31, 0.006], [36, 0.005], [40, 0.004]]) {
      const q = pts[i], d = norm(add(pts[Math.min(i + 1, N)], pts[i - 1], -1)), s = norm(cross([0, 1, 0], d)), u = cross(d, s), c = add(q, u, -(R0 + 0.007)); eyes.push(c);
      let pr: number[][] | null = null;
      for (let k = 0; k <= 14; k++) { const a = (k / 14) * 6.2832, rd = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)), tg = add([-s[0] * Math.sin(a), -s[1] * Math.sin(a), -s[2] * Math.sin(a)], u, Math.cos(a)); const r = ringAt(add(c, rd, R0), tg, 0.0011, 0, 1); if (pr) loft(pr, r); pr = r; }
    }
    cam(this.pTube); gl.bindVertexArray(this.tube.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tube.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, v.length / 8);

    // Molen onder het handvat, en de lijnrol waar de lijn vandaan komt
    const at = add(hand, dir, 0.63), rs = norm(cross([0, 1, 0], dir)), ru = cross(dir, rs), osc = 0.006 * Math.sin(this.crank * 0.8);
    cam(this.pProp); const q = this.pProp; q.sampler('env', 0); q.set('P', ...at); q.set('X', ...rs); q.set('Y', ...ru); q.set('Z', ...dir); q.set('S', 1, 0, 0, 0);
    q.set('G', this.rotor, this.crank, this.spool, osc); q.set('Q', AXIS, CRANK, 0); gl.bindVertexArray(this.reel.vao); gl.drawElements(gl.TRIANGLES, this.reel.n, gl.UNSIGNED_INT, 0);
    const roll = add(add(add(at, rs, 0.0335 * Math.cos(this.rotor)), ru, AXIS + 0.0335 * Math.sin(this.rotor)), dir, 0.055);

    // Lijn door de ogen en naar het aas
    const tip = eyes[eyes.length - 1], gone = g.phase === 'einde', b0 = g.bait, half = b0.cm * 0.0052;
    if (g.phase === 'vlucht') { const k = Math.exp(-g.phaseTime * 7), s0: V3 = [0, 2.4, 1]; for (let i = 0; i < 3; i++) end[i] += (this.launch[i] - s0[i]) * k; }
    let lp: V3, lz: V3, water = 0, big = 1;
    if (!out) {
      // Het aas is een slinger aan de hengeltop: zwaartekracht trekt, de lijn houdt de lengte vast
      const want = this.charge > 0 || this.throwing ? 0.6 : clamp(tip[1] - 1.87, 0.6, 3), was = this.lineLen;
      this.lineLen += clamp(want - was, -3.4 * dt, 1.6 * dt); this.crank += (Math.max(0, was - this.lineLen) / 0.75) * 6.2832;
      const len0 = this.lineLen, from = this.tipWas ?? tip, n = 14;
      if (!this.bobSet) { this.bob = [tip[0], tip[1] - len0, tip[2]]; this.bobV = [0.1, 0, 0.05]; this.bobSet = true; }
      for (let i = 1, h = dt / n; i <= n; i++) {
        const top = add(from, add(tip, from, -1), i / n), k = 1 - 0.9 * h;
        this.bobV = add([this.bobV[0] * k, this.bobV[1] * k, this.bobV[2] * k], [0.05 * Math.sin(time * 0.7), -9.81, 0.03 * Math.sin(time * 1.1)], h);
        const free = add(this.bob, this.bobV, h), d = add(free, top, -1), r = Math.hypot(...d);
        const held = r > len0 ? add(top, norm(d), len0) : free, v = add(held, this.bob, -1); this.bobV = [v[0] / h, v[1] / h, v[2] / h]; this.bob = held;
      }
      this.launch = this.bob;
      lz = norm(add(tip, this.bob, -1)); lp = add(this.bob, lz, -half);
    } else if (mouth) { lz = norm(add(tip, mouth, -1)); lp = add(mouth, lz, half * 0.4); water = 1; }
    else {
      const t = norm(add(tip, end, -1)), u = clamp(-g.lure.vx, 0, 1); lp = end; water = 1; big = g.phase === 'vlucht' ? clamp(obj.x / 4, 1, 5) : clamp(obj.x / 9, 1, 2.2);
      lz = g.phase === 'vlucht' ? norm([0, 0.2, -1]) : norm([t[0], g.lure.vy > 0.2 && u < 0.3 ? 0.55 : b0.dive * u > 0.5 && g.lure.y < 1.3 ? -0.35 : t[1] * 0.4, t[2]]);
    }
    this.tipWas = [...tip];
    if (!gone) this.eye = this.placeLure(g, cam, lp, lz, big, water, g.phase === 'binnenvissen' ? clamp(Math.abs(g.lure.vx) + Math.abs(g.lure.vy) * 0.8, 0, 1) : 0);
    end[0] = this.eye[0]; end[1] = this.eye[1]; end[2] = this.eye[2];
    const path: V3[] = [roll, ...eyes];
    if (out && !gone) {
      const sag = g.phase === 'vlucht' ? 0.9 : 1.1 * Math.pow(clamp(1 - g.tension / 5, 0, 1), 1.5) * clamp(obj.x / 18, 0.05, 1);
      for (let i = 1; i <= 36; i++) { const t = i / 36, q = add(tip, add(end, tip, -1), t); q[1] -= sag * 4 * t * (1 - t) * 0.5; if (q[1] < 0 && obj.y > 0) q[1] *= 0.75; path.push(q); }
    } else if (!gone) for (let i = 1; i <= 16; i++) { path.push(add(tip, add(end, tip, -1), i / 16)); }
    else path.push([tip[0] + 0.02 * Math.sin(time * 1.4), tip[1] - 0.3, tip[2] - 0.05]);
    const lv: number[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], c = path[i], e = add(c, add(c, a, -1)); // elk uiteinde kent zijn richting
      const A0 = [...a, ...c, -1, 0], A1 = [...a, ...c, 1, 0], C0 = [...c, ...e, -1, 0], C1 = [...c, ...e, 1, 0]; lv.push(...A0, ...A1, ...C0, ...A1, ...C1, ...C0);
    }
    cam(this.pLine); const lw = 1 + 0.6 * this.scaler.scale; this.pLine.set('px', lw / W, lw / H); this.pLine.set('strain', clamp(g.tension / g.strength, 0, 1));
    gl.depthMask(false); gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lv), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, lv.length / 8); gl.depthMask(true);
  }

  /** Tweede camera: op aasdiepte, een halve meter opzij. */
  private underwater(g: Game, time: number, w: number, h: number) {
    const gl = this.gl, tall = h > w;
    const o = g.phase === 'aanbeet' ? g.pos : g.lure, at: V3 = [0, -o.y, o.x];
    // De snoek kijkt naar het aas, van welke kant hij ook komt; de camera schuift zijn kant op
    const close = Math.abs(g.pos.x - o.x) < 2.2, side = g.lure.x > g.pos.x + 0.02 ? 1 : -1, s = g.mood === 'weigert' ? Math.sign(g.pos.vx) || side : side;
    this.uwShift += ((close ? -side * (h > w ? 0.2 : 0.36) : h > w ? 0.12 : 0.34) - this.uwShift) * 0.06; this.uwYaw += ((s > 0 ? 0 : Math.PI) - this.uwYaw) * 0.09;
    const E: V3 = [tall ? 1.12 : 0.92, Math.min(at[1] + 0.05, -0.06), at[2] + this.uwShift], F: V3 = [-1, 0, 0], R: V3 = [0, 0, 1], U: V3 = [0, 1, 0], ky = 1 / Math.tan(tall ? 0.6 : 0.42), kx = (ky * h) / w;
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); };
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    cam(this.pUw); this.pUw.sampler('noi', 1); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (Math.abs(g.pos.x - o.x) < 5) {
      const L = g.fish.length / 100, sp = Math.hypot(g.pos.vx, g.pos.vy);
      cam(this.pFish); const p = this.pFish; p.set('P', -0.05, -g.pos.y, g.pos.x - Math.cos(this.uwYaw) * L * (g.phase === 'aanbeet' ? 0.46 : 0.36)); p.set('A', L, this.uwYaw, clamp(-g.pos.vy * 0.3, -0.5, 0.5), 2);
      p.set('W', this.swim, 0.05 + 0.04 * Math.min(sp, 2), 5); p.set('roll', 0); p.set('show', 0); gl.bindVertexArray(this.fish.vao); gl.drawElements(gl.TRIANGLES, this.fish.n, gl.UNSIGNED_INT, 0);
    }
    const u = clamp(-g.lure.vx, 0, 1), tilt = g.lure.vy > 0.2 && u < 0.35 ? (g.bait.id === 'shad' ? -0.35 : 0.5) : g.bait.id === 'plug' && u > 0.3 ? -0.3 : 0.12;
    const eye = this.placeLure(g, cam, at, norm([0, tilt, -1]), 1.7, 2, clamp(u + Math.abs(g.lure.vy) * 0.8, 0, 1));
    // Lijn schuin omhoog naar de hengel
    const lv: number[] = [], a = eye, b = add(eye, norm([0, 0.32, -1]), 2.5);
    for (const [p, m] of [[a, -1], [a, 1], [b, -1], [a, 1], [b, 1], [b, -1]] as [V3, number][]) lv.push(...p, ...add(p, [0, 0.32, -1], 0.1), m, 0);
    cam(this.pLine); this.pLine.set('px', 2 / w, 2 / h); this.pLine.set('strain', 0); gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lv), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null);
  }

  /** Tekent het gekozen kunstaas; `z` wijst naar het lijnoog, `act` is hoe hard het werkt (0..1). */
  private placeLure(g: Game, cam: (p: Prog) => void, at: V3, z: V3, scale: number, water: number, act: number): V3 {
    const gl = this.gl, id = g.bait.id, show = g.phase === 'klaar', a = this.lureSpin;
    // Eigen actie: lepel schommelt om zijn as, plug slingert, spinner en shad blijven rustig
    const roll = show ? a * 1.1 : id === 'lepel' ? 1.25 * Math.sin(a * 0.55) * act : id === 'plug' ? 0.35 * Math.sin(a * 0.9) * act : 0;
    const wob = id === 'plug' && !show ? 0.28 * act * Math.sin(a * 0.9 + 1) : 0;
    let x = norm(cross(Math.abs(z[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0], z)); let y = cross(z, x);
    z = norm(add(z, x, wob)); x = norm(cross(y, z));
    const c = Math.cos(roll), s = Math.sin(roll), X: V3 = add([x[0] * c, x[1] * c, x[2] * c], y, s), Y: V3 = add([y[0] * c, y[1] * c, y[2] * c], x, -s);
    cam(this.pProp); const p = this.pProp; p.sampler('env', 0); p.set('P', ...at); p.set('X', ...X); p.set('Y', ...Y); p.set('Z', ...z); p.set('S', scale, water, 0, 0);
    p.set('G', id === 'shad' ? a * 0.9 : a, 0.35 + 0.65 * act, 0, 0); p.set('Q', 0, 0, 0);
    gl.bindVertexArray(this.lures[id].vao); gl.drawElements(gl.TRIANGLES, this.lures[id].n, gl.UNSIGNED_INT, 0);
    const [ty, tz] = TIE[id]; return add(add(at, Y, ty * scale), z, tz * scale);
  }
}
