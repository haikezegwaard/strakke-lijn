/** Beeld vanaf de oever in WebGL2. Leest de simulatie, verandert er niets aan. */
import type { Game } from '../sim/game.ts';
import { clamp } from '../sim/rng.ts';
import * as S from './shaders.ts';
import { pike, reeds, type Mesh } from './mesh.ts';

type V3 = [number, number, number];
const ENV_W = 4096, ENV_H = 1024, TILES = 32;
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
  private pEnv: Prog; private pWater: Prog; private pReed: Prog; private pTube: Prog; private pLine: Prog; private pFish: Prog; private pDrop: Prog;
  private empty: WebGLVertexArrayObject;
  private reed: { vao: WebGLVertexArrayObject; n: number }; private fish: { vao: WebGLVertexArrayObject; n: number };
  private tube: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private line: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private drop: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private ringData = new Float32Array(32); private ringNext = 0;
  private drops: { p: V3; v: V3; life: number }[] = [];
  private yaw = 0; private fov = 56; private aim = 0; private heading = Math.PI / 2;
  private lat = 0; private latV = 0; private swim = 0; private swirl = 0; private bend = 0; private trophy = 0; private lift = 0;
  private scale: number; private slow = 0; private frames = 0;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Dit toestel heeft geen WebGL2');
    this.gl = gl; this.scale = Math.min(devicePixelRatio || 1, 2);
    this.pEnv = new Prog(gl, S.QUAD_VS, S.ENV_FS); this.pWater = new Prog(gl, S.QUAD_VS, S.WATER_FS);
    this.pReed = new Prog(gl, S.REED_VS, S.REED_FS); this.pTube = new Prog(gl, S.TUBE_VS, S.TUBE_FS);
    this.pLine = new Prog(gl, S.LINE_VS, S.LINE_FS); this.pFish = new Prog(gl, S.FISH_VS, S.FISH_FS); this.pDrop = new Prog(gl, S.DROP_VS, S.DROP_FS);
    this.empty = gl.createVertexArray()!;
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
  reset() { this.lat = 0; this.latV = 0; this.trophy = 0; this.aim = 0; this.drops = []; this.ringData.fill(0); }

  /** Past de resolutie aan het toestel aan. */
  private adapt(dt: number) {
    if (++this.frames < 40) return;
    this.slow += ((dt > 0.024 ? 1 : dt < 0.0185 ? -0.35 : 0) - this.slow) * 0.03;
    if (this.slow > 0.45 && this.scale > 0.8) { this.scale *= 0.86; this.slow = 0; }
  }

  draw(g: Game, time: number, dt: number) {
    const gl = this.gl, cw = this.cv.clientWidth, ch = this.cv.clientHeight;
    this.adapt(dt);
    const W = Math.max(1, Math.round(cw * this.scale)), H = Math.max(1, Math.round(ch * this.scale));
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

    // Camera: ooghoogte op de oever, kijkt mee en zoomt licht in op afstand
    const far = g.phase === 'klaar' ? 10 : clamp(obj.x, 2, 30), land = cw > ch;
    const tf = (land ? 46 : 58) - (land ? 6 : 6) * clamp((far - 6) / 16, 0, 1); this.fov += (tf - this.fov) * Math.min(1, 1.6 * dt);
    this.yaw += (Math.atan2(this.lat, far + 1) * 0.75 - this.yaw) * Math.min(1, 2 * dt);
    this.lift += ((fight ? 0.075 * g.rod : 0) - this.lift) * Math.min(1, 1.5 * dt);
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
        p.set('P', ...c); p.set('A', L, -Math.PI / 2 + this.yaw + 0.22 * Math.sin(time * 0.6), 0.03 * Math.sin(time * 0.9), 0); p.set('W', time * 2, 0.035, 4); p.set('roll', 0.1 * Math.sin(time * 0.7)); p.set('show', 1);
      } else {
        const want = Math.atan2(this.latV + (fight ? 0 : 0.2), g.pos.vx || 0.01); let dA = want - this.heading; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); this.heading += dA * Math.min(1, 4 * dt);
        const air = g.pos.y < 0; p.set('P', this.lat, -g.pos.y, g.pos.x); p.set('A', L, this.heading, clamp(-g.pos.vy * 0.28, -0.8, 0.9), 1);
        p.set('W', this.swim, shake ? 0.17 : 0.05 + 0.04 * Math.min(speed, 2), 5); p.set('roll', air ? 0.9 * Math.sin(time * 9) : 0); p.set('show', 0);
      }
      gl.bindVertexArray(this.fish.vao); gl.drawElements(gl.TRIANGLES, this.fish.n, gl.UNSIGNED_INT, 0);
    }

    // Hengel buigt naar de vis, lijn van top tot het water
    if (this.trophy < 0.3) this.rodAndLine(g, obj, cam, dt, time, W, H);

    cam(this.pReed); gl.bindVertexArray(this.reed.vao); gl.drawElements(gl.TRIANGLES, this.reed.n, gl.UNSIGNED_INT, 0);

    if (this.drops.length) {
      const a = new Float32Array(this.drops.length * 4);
      this.drops.forEach((d, i) => { d.life -= dt; d.v[1] -= 9.81 * dt; d.p = add(d.p, d.v, dt); a.set([...d.p, d.life * (0.5 + (i % 7) / 7)], i * 4); });
      cam(this.pDrop); this.pDrop.set('ph', H * 0.5); gl.depthMask(false); gl.bindVertexArray(this.drop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.drop.buf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); gl.drawArrays(gl.POINTS, 0, this.drops.length); gl.depthMask(true);
      this.drops = this.drops.filter(d => d.life > 0 && d.p[1] > -0.02);
    }
    gl.bindVertexArray(null);
  }

  private rodAndLine(g: Game, obj: { x: number; y: number }, cam: (p: Prog) => void, dt: number, time: number, W: number, H: number) {
    const gl = this.gl, out = g.phase !== 'klaar';
    this.aim += ((out ? Math.atan2(this.lat - 0.2, obj.x + 1) : -0.03) - this.aim) * Math.min(1, 4 * dt);
    this.bend += (clamp(g.bend() / 1.32, 0, 1) - this.bend) * Math.min(1, 16 * dt);
    const el = 0.27 + 0.30 * g.rod, hand: V3 = [0.23, 1.2, 0.12], len = 2.5;
    const dir: V3 = [Math.sin(this.aim) * Math.cos(el), Math.sin(el), Math.cos(this.aim) * Math.cos(el)];
    const end: V3 = [this.lat, -obj.y, obj.x], pull = norm(add(end, add(hand, dir, len), -1));
    const jit = g.phase === 'aanbeet' ? 0.05 * Math.sin(time * 38) : 0, b = this.bend * 1.7 + jit;
    // Kromme: de richting draait naar de top toe steeds verder naar de lijn
    const N = 40, pts: V3[] = [hand]; let p = hand;
    for (let i = 1; i <= N; i++) { const t = i / N, k = b * Math.pow(t, 2.4); p = add(p, norm(add(dir, pull, k)), len / N); pts.push(p); }
    const v: number[] = [], seg = 10;
    const ringAt = (c: V3, d: V3, r: number, t: number, kind: number) => { const s = norm(cross([0, 1, 0], d)), u = cross(d, s); return Array.from({ length: seg + 1 }, (_, j) => { const a = (j / seg) * 6.2832, n = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)); return [...add(c, n, r), ...n, t, kind]; }); };
    const loft = (a: number[][], c: number[][]) => { for (let j = 0; j < seg; j++) v.push(...a[j], ...c[j], ...a[j + 1], ...a[j + 1], ...c[j], ...c[j + 1]); };
    const rad = (t: number) => (t < 0.165 ? 0.0125 : 0.0062 * Math.pow(1 - t, 0.8) + 0.0011);
    let prev: number[][] | null = null;
    pts.forEach((q, i) => { const d = norm(add(pts[Math.min(i + 1, N)], pts[Math.max(i - 1, 0)], -1)), r = ringAt(q, d, rad(i / N), i / N, 0); if (prev) loft(prev, r); prev = r; });
    // Geleideogen onder de hengel
    const eyes: V3[] = [];
    for (const [i, R0] of [[10, 0.02], [15, 0.014], [20, 0.01], [25, 0.0075], [30, 0.006], [35, 0.005], [40, 0.004]]) {
      const q = pts[i], d = norm(add(pts[Math.min(i + 1, N)], pts[i - 1], -1)), s = norm(cross([0, 1, 0], d)), u = cross(d, s), c = add(q, u, -(R0 + 0.007)); eyes.push(c);
      let pr: number[][] | null = null;
      for (let k = 0; k <= 14; k++) { const a = (k / 14) * 6.2832, rd = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)), tg = add([-s[0] * Math.sin(a), -s[1] * Math.sin(a), -s[2] * Math.sin(a)], u, Math.cos(a)); const r = ringAt(add(c, rd, R0), tg, 0.0011, 0, 1); if (pr) loft(pr, r); pr = r; }
    }
    cam(this.pTube); gl.bindVertexArray(this.tube.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tube.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, v.length / 8);

    // Lijn door de ogen en naar het aas
    const path: V3[] = [[0.23, 1.12, 0.3], ...eyes], tip = eyes[eyes.length - 1], gone = g.phase === 'einde';
    if (out && !gone) {
      const sag = g.phase === 'vlucht' ? 0.9 : 1.1 * Math.pow(clamp(1 - g.tension / 5, 0, 1), 1.5) * clamp(obj.x / 18, 0.05, 1);
      for (let i = 1; i <= 36; i++) { const t = i / 36, q = add(tip, add(end, tip, -1), t); q[1] -= sag * 4 * t * (1 - t) * 0.5; if (q[1] < 0 && obj.y > 0) q[1] *= 0.75; path.push(q); }
    } else path.push([tip[0] + 0.004 * Math.sin(time * 1.4), tip[1] - 0.18, tip[2]], [tip[0] + 0.01 * Math.sin(time * 1.4), tip[1] - 0.36, tip[2]]);
    const lv: number[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], c = path[i], e = add(c, add(c, a, -1)); // elk uiteinde kent zijn richting
      const A0 = [...a, ...c, -1, 0], A1 = [...a, ...c, 1, 0], C0 = [...c, ...e, -1, 0], C1 = [...c, ...e, 1, 0]; lv.push(...A0, ...A1, ...C0, ...A1, ...C1, ...C0);
    }
    cam(this.pLine); this.pLine.set('px', (2 * (devicePixelRatio > 1 ? 1.3 : 1)) / W, (2 * (devicePixelRatio > 1 ? 1.3 : 1)) / H); this.pLine.set('strain', clamp(g.tension / g.strength, 0, 1));
    gl.depthMask(false); gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lv), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, lv.length / 8); gl.depthMask(true);
  }
}
