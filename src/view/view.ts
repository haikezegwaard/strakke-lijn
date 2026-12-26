/** Beeld vanaf de oever in WebGL2. Leest de simulatie, verandert er niets aan. */
import type { Game } from '../sim/game.ts';
import { clamp } from '../sim/rng.ts';
import { Scaler } from './scaler.ts';
import * as S from './shaders.ts';
import { fishMesh, SPECS } from './fish.ts';
import { grass, reeds, type Mesh } from './mesh.ts';
import { Pole, poleAngle } from '../sim/pole.ts';
import type { RodId } from '../sim/tackle.ts';
import type { SpeciesId } from '../sim/white.ts';
import { STREET, mountains, barge, boathouse, boulders, canal, castle, steelBridge } from './buildings.ts';
import { elastic, frog, groundbait, loaf, maggotBox, net, shades, AXIS, CAST_AXIS, CRANK, anchor, baitcastRod, bambooRod, carbonRod, castReel, castingRod, float, hookBait, leader, lineSpool, oar, reel, rowboat, MILL_AXIS, fallen, pier, windmill, shot, sounder, tin, tub, boilieBag, wormPail } from './props.ts';
import { boilie, glide, jerk, plug, shad, spinner, spoon, swimbait, wormBunch } from './lures3d.ts';
import { BANK, place, shore, shoreR } from '../sim/pond.ts';
import type { PlaceId } from '../sim/places.ts';
import { Rng } from '../sim/rng.ts';
import { KINDS, sprigs, tree, type Kind } from './trees.ts';
import { SCENES, pack, sceneOf, type Scene, type SceneId } from './weather.ts';
import type { Boat } from '../sim/boat.ts';
import type { Lure } from '../sim/lures.ts';

type V3 = [number, number, number];
interface Spring { x: number; v: number }
const spring = (x: number): Spring => ({ x, v: 0 });
/** Veer met stijfheid k en dempingsgraad z (1 = geen doorschieten). */
const step = (s: Spring, to: number, k: number, z: number, h: number) => { s.v += ((to - s.x) * k - 2 * z * Math.sqrt(k) * s.v) * h; s.x += s.v * h; };
const ENV_W = 4096, ENV_H = 1024, TILES = 32;
interface Vao { vao: WebGLVertexArrayObject; n: number; lo: V3; hi: V3 }
const halfSize = (m: Vao) => Math.hypot(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]) / 2;
/** Alles wat je in de winkel, de koffer of het vangstboek ziet. */
const KIND: Record<SpeciesId, number> = { snoek: 0, blankvoorn: 1, rietvoorn: 2, baars: 3, brasem: 4, karper: 5, meerval: 6, snoekbaars: 7, roofblei: 8 };
const isFish = (id: string): id is SpeciesId => id in KIND;
export type Product = Lure['id'] | SpeciesId | 'blik' | 'bakje' | 'doosje' | 'broodje' | 'lokvoer' | 'elastiek' | 'schepnet' | 'bril' | RodId | 'staal' | 'lijn' | 'molen' | 'boot' | 'anker' | 'diepte' | 'riem' | 'zak' | 'emmer';
/** Mooiste kant voor de foto (draaiing, kanteling) en of het op de toonbank staat. */
const POSE: Record<Product, { yaw: number; tilt: number; stand: boolean; up?: boolean }> = {
  spinner: { yaw: 1.35, tilt: 0.12, stand: false }, lepel: { yaw: 1.3, tilt: 1.0, stand: false }, plug: { yaw: 1.3, tilt: 0.1, stand: false }, shad: { yaw: 1.3, tilt: 0.08, stand: false },
  kikker: { yaw: 0.95, tilt: 0.1, stand: false }, jerk: { yaw: 1.3, tilt: 0.1, stand: false }, brood: { yaw: 2.8, tilt: 0, stand: false, up: true }, doosje: { yaw: 0.4, tilt: 0, stand: true }, broodje: { yaw: 0.7, tilt: 0, stand: true }, lokvoer: { yaw: 0.35, tilt: 0, stand: true }, elastiek: { yaw: 0.55, tilt: 0, stand: true }, schepnet: { yaw: 1.05, tilt: 0.1, stand: false }, bril: { yaw: 0.45, tilt: 0, stand: true },
  maden: { yaw: 3.0, tilt: 0, stand: false, up: true }, mais: { yaw: 2.8, tilt: 0, stand: false, up: true }, worm: { yaw: 3.1, tilt: 0, stand: false, up: true }, blik: { yaw: 0.75, tilt: 0, stand: true }, bakje: { yaw: 0.3, tilt: 0, stand: true }, werphengel: { yaw: 1.25, tilt: 0.06, stand: false }, baitcaster: { yaw: 1.05, tilt: 0.12, stand: false }, bamboe: { yaw: 1.25, tilt: 0.05, stand: false }, carbon: { yaw: 1.2, tilt: 0.05, stand: false },
  blankvoorn: { yaw: Math.PI / 2, tilt: 0, stand: false }, rietvoorn: { yaw: Math.PI / 2, tilt: 0, stand: false }, baars: { yaw: Math.PI / 2, tilt: 0, stand: false }, brasem: { yaw: Math.PI / 2, tilt: 0, stand: false },
  snoekbaars: { yaw: Math.PI / 2, tilt: 0, stand: false }, roofblei: { yaw: Math.PI / 2, tilt: 0, stand: false }, karper: { yaw: Math.PI / 2, tilt: 0, stand: false }, meerval: { yaw: Math.PI / 2, tilt: 0, stand: false }, baarsshad: { yaw: 1.3, tilt: 0.08, stand: false }, swimbait: { yaw: 1.25, tilt: 0.08, stand: false }, glide: { yaw: 1.3, tilt: 0.08, stand: false }, boilie: { yaw: 2.9, tilt: 0, stand: false, up: true }, tros: { yaw: 3.0, tilt: 0, stand: false, up: true }, zak: { yaw: 0.35, tilt: 0, stand: true }, emmer: { yaw: 0.4, tilt: 0, stand: true }, karperhengel: { yaw: 1.25, tilt: 0.06, stand: false }, meervalhengel: { yaw: 1.05, tilt: 0.1, stand: false },
  staal: { yaw: 0.35, tilt: 0, stand: true }, lijn: { yaw: 0.6, tilt: 0, stand: true }, molen: { yaw: 2.2, tilt: 0, stand: true }, boot: { yaw: 0.95, tilt: 0, stand: true }, anker: { yaw: 0.4, tilt: 0, stand: true }, diepte: { yaw: -0.35, tilt: 0, stand: true }, snoek: { yaw: Math.PI / 2, tilt: 0, stand: false }, riem: { yaw: 1.2, tilt: 0.3, stand: false },
};
/** Hoekverschil in het bereik -pi..pi. */
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Lijnoog per kunstaas: [hoogte, voorkant] in meters. */
const TIE: Record<Lure['id'], [number, number]> = { spinner: [0, 0.0378], lepel: [0.0012, 0.0445], plug: [-0.001, 0.0537], shad: [0.0167, 0.0495], baarsshad: [0.0104, 0.0307], kikker: [0, 0.035], swimbait: [0.0005, 0.0793], glide: [-0.0005, 0.0902], jerk: [0, 0.0802], boilie: [0, 0.0152], tros: [0, 0.0197], brood: [0, 0.0122], maden: [0, 0.0122], mais: [0, 0.0122], worm: [0, 0.0122] };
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
    const b = gl.getUniformBlockIndex(this.p, 'Light'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.p, b, 0);
  }
  set(name: string, ...v: number[]) {
    if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.p, name));
    const l = this.loc.get(name)!;
    if (v.length === 1) this.gl.uniform1f(l, v[0]); else if (v.length === 2) this.gl.uniform2f(l, v[0], v[1]);
    else if (v.length === 3) this.gl.uniform3f(l, v[0], v[1], v[2]); else this.gl.uniform4f(l, v[0], v[1], v[2], v[3]);
  }
  sampler(name: string, unit: number) { this.gl.uniform1i(this.gl.getUniformLocation(this.p, name), unit); }
}

interface Stood { at: V3; size: number; turn: number; kind: Kind }
/** Echte bomen vlak bij de visplek, ten opzichte van waar je staat. */
const STANDS: Record<PlaceId, Stood[]> = {
  gracht: [],
  kasteel: [{ kind: 'knotwilg', at: [-7.2, 0, -0.6], size: 1.1, turn: 0.4 }, { kind: 'eik', at: [9.6, 0, -4.4], size: 1.05, turn: 2.2 }, { kind: 'struik', at: [-11, 0, -3], size: 0.8, turn: 1 }, { kind: 'eik', at: [-9, 0, -12], size: 1.2, turn: 3 }],
  rivier: [{ kind: 'knotwilg2', at: [8.5, 0, 3.4], size: 1.05, turn: 2.2 }, { kind: 'knotwilg', at: [12, 0, 14], size: 1.1, turn: 1 }, { kind: 'struik', at: [6.4, 0, -4], size: 0.7, turn: 2 }],
  berg: [{ kind: 'spar', at: [-8.6, 0, -2.4], size: 1.05, turn: 0.4 }, { kind: 'spar', at: [8.2, 0, -3.2], size: 0.95, turn: 2.2 }, { kind: 'den', at: [11.6, 0, -5.4], size: 1.05, turn: 1 }, { kind: 'spar', at: [-12.5, 0, -5], size: 1.1, turn: 3 }],
  plas: [
    { kind: 'knotwilg', at: [-6.4, 0, 0.2], size: 1.05, turn: 0.4 }, { kind: 'knotwilg2', at: [6.9, 0, -1.4], size: 1.1, turn: 2.2 }, { kind: 'knotwilg', at: [13.5, 0, -0.5], size: 0.95, turn: 4 },
    { kind: 'berk', at: [-8.5, 0, -8.5], size: 1, turn: 1 }, { kind: 'berk', at: [-10.6, 0, -9.8], size: 0.82, turn: 3 }, { kind: 'eik', at: [6.5, 0, -14], size: 1.15, turn: 0.7 }, { kind: 'struik', at: [-3.6, 0, -7.5], size: 0.8, turn: 2 }, { kind: 'struik', at: [10.4, 0, -8.6], size: 0.95, turn: 5 }, { kind: 'els', at: [-15.5, 0, -3.5], size: 0.95, turn: 1.3 },
  ],
  ven: [
    { kind: 'den', at: [-7.4, 0, 0.1], size: 1.05, turn: 0.4 }, { kind: 'berk', at: [6.6, 0, -0.9], size: 0.95, turn: 2.2 }, { kind: 'spar', at: [10.5, 0, -1.6], size: 0.95, turn: 1 }, { kind: 'den', at: [-11.5, 0, -2.2], size: 0.95, turn: 3 }, { kind: 'spar', at: [-15, 0, -1.5], size: 1.05, turn: 2 },
    { kind: 'den', at: [-4.5, 0, -7], size: 1, turn: 5 }, { kind: 'spar', at: [3.6, 0, -8.5], size: 0.85, turn: 0 }, { kind: 'berk', at: [8, 0, -7], size: 0.9, turn: 1.4 }, { kind: 'den', at: [14.5, 0, -5], size: 1.05, turn: 4.1 },
  ],
  vaart: [
    { kind: 'knotwilg', at: [-7.8, 0, -1.6], size: 1.1, turn: 0.4 }, { kind: 'knotwilg2', at: [8.6, 0, -1.7], size: 1.05, turn: 2.2 }, { kind: 'knotwilg', at: [17.4, 0, -1.8], size: 1, turn: 4 }, { kind: 'knotwilg2', at: [-16.5, 0, -1.8], size: 1.1, turn: 1 }, { kind: 'struik', at: [-3.4, 0, -9], size: 0.7, turn: 2 },
  ],
  meer: [
    { kind: 'els', at: [-8.5, 0, -6.6], size: 0.95, turn: 1.3 }, { kind: 'els', at: [9.5, 0, -7], size: 1, turn: 3 }, { kind: 'berk', at: [-4.2, 0, -11], size: 0.95, turn: 1 }, { kind: 'struik', at: [4.2, 0, -8.6], size: 0.85, turn: 2 }, { kind: 'eik', at: [7, 0, -16], size: 1.1, turn: 0.7 }, { kind: 'struik', at: [-13, 0, -6.2], size: 0.9, turn: 5 },
  ],
};
const NEARBY = new Set(Object.values(STANDS).flat().map(q => q.kind));

export class View {
  private gl: WebGL2RenderingContext; private cv: HTMLCanvasElement;
  private env: WebGLTexture; private fbo: WebGLFramebuffer; private tile = 0; private treeTex: WebGLTexture; private reedTex: WebGLTexture; private sprigTex: WebGLTexture;
  /** Echte 3D-bomen rond de visplek; verder weg staan platen van dezelfde bomen. */
  private get stand3d() { return STANDS[place.id]; }
  private trees = new Map<Kind, Vao>();
  private refl: { tex: WebGLTexture; fbo: WebGLFramebuffer; depth: WebGLRenderbuffer; w: number; h: number };
  private p: Record<'env' | 'water' | 'sky' | 'reed' | 'bill' | 'tube' | 'line' | 'fish' | 'drop' | 'prop' | 'uw' | 'tree', Prog>;
  private sprigProg: Prog; private copy: Prog; private empty: WebGLVertexArrayObject; private reed: Vao; private clump: Vao; private grass: Vao; private fish: Vao; private bills: Vao; private hull: Vao; private oarV: Vao; private reel: Vao; private floatV: Vao; private shotV: Vao; private lures: Record<Lure['id'], Vao>;
  private tube: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private line: { vao: WebGLVertexArrayObject; buf: WebGLBuffer }; private drop: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private ringData = new Float32Array(80); private ringNext = 0; private drops: { p: V3; v: V3; life: number; still?: boolean }[] = [];
  /** Kijkrichting van de camera in de wereld (0 = noord). */
  yaw = 0; private fov = 50; private lift = 0; private aim = 0;
  private el = spring(1.5); private lean = spring(-0.1); private hand: V3 = [0.22, 0.95, 0]; private handV: V3 = [0, 0, 0]; private bend = spring(0);
  private lineLen = 2; private tipWas: V3 | null = null; private launch: V3 = [0, 0, 0]; private start: V3 | null = null;
  private crank = 0; private rotor = 0; private spool = 0; private lureSpin = 0; private bob: V3 = [0, 0, 0]; private bobV: V3 = [0, 0, 0]; private bobSet = false;
  private dipWas = 0; private heading = 0; private swim = 0; private swirl = 0; private trophy = 0; private uwShift = 0.34; private goods = new Map<string, Vao>(); private pBench: Prog;
  /** Draaiing en sprongetje van het product op de toonbank. */
  /** Polaroidbril op. */
  shaded = false; spin = 0; spinV = 0; pop = 0; private shown: Product | null = null; private enter = 1;
  private uwYaw = Math.PI; private roll = spring(0); private pitchB = spring(0); private stow = 0;
  private scaler: Scaler;
  /** Huidig weer, en het weer waarvan de lucht op de achtergrond wordt voorbereid. */
  scene: Scene; private coming: Scene | null = null; private env2: WebGLTexture | null = null; private step2 = 0; private light: WebGLBuffer; private light2: WebGLBuffer; private pRain: Prog;
  /** Kijk mee op aasdiepte in plaats van boven water. */
  under = false;
  /** De boot ligt er pas als hij gekocht is. */
  boatVisible = true;
  /** 0..1: hoe ver de hengel naar achteren is gebracht. */
  charge = 0;
  /** Bezig met doorzwiepen; `release` wordt aangeroepen op het moment van loslaten. */
  throwing = false; private power = 0; private release: (() => void) | null = null;

  constructor(cv: HTMLCanvasElement, scene: SceneId = 'goud') {
    this.cv = cv; this.scene = sceneOf(scene);
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Dit toestel heeft geen WebGL2');
    this.gl = gl; this.scaler = new Scaler(Math.min(devicePixelRatio || 1, 2));
    this.p = {
      env: new Prog(gl, S.QUAD_VS, S.ENV_FS), water: new Prog(gl, S.QUAD_VS, S.waterFs()), sky: new Prog(gl, S.QUAD_VS, S.SKY_FS), reed: new Prog(gl, S.REED_VS, S.REED_FS), bill: new Prog(gl, S.BILL_VS, S.BILL_FS),
      tube: new Prog(gl, S.TUBE_VS, S.TUBE_FS), line: new Prog(gl, S.LINE_VS, S.LINE_FS), fish: new Prog(gl, S.FISH_VS, S.FISH_FS), drop: new Prog(gl, S.DROP_VS, S.DROP_FS), prop: new Prog(gl, S.PROP_VS, S.PROP_FS), uw: new Prog(gl, S.QUAD_VS, S.underFs()), tree: new Prog(gl, S.TREE_VS, S.TREE_FS),
    };
    this.sprigProg = new Prog(gl, S.SPRIG_VS, S.SPRIG_FS); this.copy = new Prog(gl, S.QUAD_VS, S.COPY_FS); this.pBench = new Prog(gl, S.QUAD_VS, S.BENCH_FS); this.pRain = new Prog(gl, S.QUAD_VS, S.RAIN_FS); this.pMat = new Prog(gl, S.QUAD_VS, S.MAT_FS); this.empty = gl.createVertexArray()!;
    [this.light, this.light2] = [0, 1].map(() => { const b = gl.createBuffer()!; gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, 160, gl.DYNAMIC_DRAW); return b; }); this.shine(pack(this.scene));
    this.reed = this.upload(reeds()); this.clump = this.upload(reeds(11, true)); this.grass = this.upload(grass()); this.fish = this.upload(fishMesh('snoek')); this.hull = this.upload(rowboat()); this.oarV = this.upload(oar()); this.reel = this.upload(reel(false)); this.bills = this.upload(this.plant());
    this.lures = { spinner: this.upload(spinner()), lepel: this.upload(spoon()), plug: this.upload(plug()), shad: this.upload(shad()), baarsshad: this.upload(shad(true)), kikker: this.upload(frog()), swimbait: this.upload(swimbait()), glide: this.upload(glide()), jerk: this.upload(jerk()), boilie: this.upload(boilie()), tros: this.upload(wormBunch()), brood: this.upload(hookBait('brood')), maden: this.upload(hookBait('maden')), mais: this.upload(hookBait('mais')), worm: this.upload(hookBait('worm')) }; this.floatV = this.upload(float()); this.shotV = this.upload(shot());
    this.tube = this.stream([3, 3, 2]); this.line = this.stream([3, 3, 2]); this.drop = this.stream([4]);
    const tex = (w: number, h: number, wrap: number) => {
      const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
    };
    this.newEnv = () => tex(ENV_W, ENV_H, gl.REPEAT); this.env = this.newEnv(); this.treeTex = tex(4096, 3072, gl.CLAMP_TO_EDGE); this.sprigTex = tex(1024, 1024, gl.CLAMP_TO_EDGE); this.reedTex = tex(2048, 1024, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer()!;
    this.refl = { tex: gl.createTexture()!, fbo: gl.createFramebuffer()!, depth: gl.createRenderbuffer()!, w: 0, h: 0 };
    this.noise();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.treeTex); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.reedTex); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.sprigTex); gl.activeTexture(gl.TEXTURE0);
  }

  private newEnv: () => WebGLTexture;
  private shine(d: Float32Array, buf = this.light) { d[39] = place.id === 'gracht' ? 1 : 0; const gl = this.gl; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d); }
  /** Bereidt ander weer voor; `bake` tekent de nieuwe lucht in kleine reepjes. */
  plan(id: SceneId) { if (id === this.scene.id && !this.coming) return; this.coming = id === this.scene.id ? null : sceneOf(id); this.step2 = 0; }
  /** Doet `n` reepjes; waar zodra het nieuwe weer klaarstaat. */
  bake(n: number): boolean {
    const s = this.coming, gl = this.gl, N = 256; if (!s) return false; if (this.step2 > N) return true;
    this.env2 ??= this.newEnv(); this.shine(pack(s), this.light2); gl.activeTexture(gl.TEXTURE0);
    if (this.step2 === N) { gl.bindTexture(gl.TEXTURE_2D, this.env2); gl.generateMipmap(gl.TEXTURE_2D); this.step2++; }
    else {
      gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.env2, 0); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, ENV_W, ENV_H); gl.enable(gl.SCISSOR_TEST); gl.useProgram(this.p.env.p); this.p.env.set('land', ...place.far); gl.bindVertexArray(this.empty);
      n = Math.min(n, N - this.step2); gl.scissor((this.step2 * ENV_W) / N, 0, (n * ENV_W) / N, ENV_H); gl.drawArrays(gl.TRIANGLES, 0, 3); this.step2 += n; gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.light); return this.step2 > N;
  }
  /** Wisselt naar het voorbereide weer. */
  turn() { if (!this.coming || this.step2 <= 256) return; [this.env, this.env2] = [this.env2!, this.env]; this.scene = this.coming; this.coming = null; }
  /** Zon door de wolken: rustig wisselend licht. */
  private dim(t: number) { const s = this.scene; if (!s.breathe) return 1; const w = 0.5 + 0.3 * Math.sin(t * 0.11) + 0.2 * Math.sin(t * 0.047 + 2) + 0.1 * Math.sin(t * 0.23 + 1), k = clamp((w - 0.3) / 0.35, 0, 1); return 0.28 + 0.72 * k * k * (3 - 2 * k); }

  /** Bouwt lucht, bomen en riet in stappen, zodat de telefoon niet vastloopt. Geeft voortgang 0..1. */
  prepare(): number {
    const gl = this.gl, total = this.moving ? TILES : TILES + KINDS.length + 2, i = this.tile; if (i >= total) { this.moving = false; return 1; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const target = (t: WebGLTexture) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0), mips = (t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); };
    if (i < TILES) {
      target(this.env); gl.viewport(0, 0, ENV_W, ENV_H); gl.enable(gl.SCISSOR_TEST); gl.scissor((i * ENV_W) / TILES, 0, ENV_W / TILES, ENV_H);
      gl.useProgram(this.p.env.p); this.p.env.set('land', ...place.far); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
      if (i === TILES - 1) mips(this.env);
    } else if (i <= TILES + KINDS.length) {
      // Dubbel zo groot tekenen en verkleinen geeft gladde bladranden
      const N = 2048, big = gl.createTexture()!, dep = gl.createRenderbuffer()!, k = i - TILES - 1;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, big); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, N, N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, N, N); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dep);
      target(big); gl.viewport(0, 0, N, N); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let m: Vao;
      if (k < 0) { m = this.upload(sprigs()); gl.useProgram(this.sprigProg.p); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
      else { m = this.upload(tree(KINDS[k])); if (NEARBY.has(KINDS[k])) this.trees.set(KINDS[k], m); gl.enable(gl.DEPTH_TEST); const q = this.p.tree; gl.useProgram(q.p); q.set('bake', 1); q.sampler('sprig', 5); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); q.set('bake', 0); gl.disable(gl.DEPTH_TEST); }
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); target(k < 0 ? this.sprigTex : this.treeTex); if (k < 0) gl.viewport(0, 0, 1024, 1024); else gl.viewport((k % 4) * 1024, Math.floor(k / 4) * 1024, 1024, 1024);
      gl.useProgram(this.copy.p); this.copy.sampler('src', 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteTexture(big); gl.deleteRenderbuffer(dep);
      if (k < 0) mips(this.sprigTex); if (k === KINDS.length - 1) mips(this.treeTex);
    } else {
      target(this.reedTex); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const q = this.p.reed; gl.useProgram(q.p); q.set('bake', 1);
      for (const k of [0, 1]) { gl.viewport(k * 1024, 0, 1024, 1024); gl.bindVertexArray(this.clump.vao); gl.drawElements(gl.TRIANGLES, k ? Math.floor(this.clump.n * 0.72 / 3) * 3 : this.clump.n, gl.UNSIGNED_INT, 0); }
      q.set('bake', 0); mips(this.reedTex);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return ++this.tile / total;
  }

  private moving = false;
  /** Verhuist naar de gekozen stek: ander water, andere oever, andere horizon. Daarna `prepare()` tot hij klaar is. */
  relocate() {
    const gl = this.gl; gl.deleteProgram(this.p.water.p); gl.deleteProgram(this.p.uw.p); this.p.water = new Prog(gl, S.QUAD_VS, S.waterFs()); this.p.uw = new Prog(gl, S.QUAD_VS, S.underFs());
    gl.deleteVertexArray(this.bills.vao); this.bills = this.upload(this.plant()); this.coming = null; this.step2 = 0; this.shine(pack(this.scene)); this.tile = 0; this.moving = true; this.ringData.fill(0); this.reset(); this.yaw = 0; this.trophy = 0;
  }
  /** Losse blikvangers per stek: molen, steiger, omgevallen boom. */
  private scenery(cam: (p: Prog) => void, time: number) {
    const id = place.id; if (id === 'plas') return; if (id !== 'ven' && id !== 'vaart' && id !== 'meer') return this.landmarks(cam, time); const gl = this.gl, p = this.p.prop; cam(p); p.sampler('env', 0); p.set('Q', id === 'vaart' ? MILL_AXIS : 0, 0, 0); p.set('G', time * (0.18 + 0.5 * this.scene.wind), 0, 0, 0);
    const draw = (m: Vao, at: V3, a: number, k: number, wet: number, haze: number) => { p.set('P', ...at); p.set('X', Math.cos(a), 0, -Math.sin(a)); p.set('Y', 0, 1, 0); p.set('Z', Math.sin(a), 0, Math.cos(a)); p.set('S', k, wet, 0, haze); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
    if (id === 'vaart') { const m = this.good('windmill', windmill); draw(m, [9, 0, 53], Math.PI + 0.3, 1.08, 0, 1); draw(m, [-62, 0, 118], Math.PI - 0.5, 1.1, 0, 1); }
    if (id === 'meer') draw(this.good('pier', pier), [BANK.x, 0, BANK.z], 0, 1, 3, 0);
    if (id === 'ven') { const x = -5.6; let z = BANK.z - 3; while (shore(x, z) < 0 && z < BANK.z + 6) z += 0.1; draw(this.good('fallen', fallen), [x, 0, z], 0.42, 1, 3, 0); }
  }

  /** Gebouwen en rotsen van de nieuwe stekken. */
  private landmarks(cam: (p: Prog) => void, time: number) {
    const id = place.id, gl = this.gl, p = this.p.prop; cam(p); p.sampler('env', 0); p.set('Q', 0, 0, 0); p.set('G', 0, 0, 0, 0);
    const draw = (m: Vao, at: V3, a: number, k = 1, haze = 1) => { p.set('P', ...at); p.set('X', Math.cos(a), 0, -Math.sin(a)); p.set('Y', 0, 1, 0); p.set('Z', Math.sin(a), 0, Math.cos(a)); p.set('S', k, 3, 0, haze); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
    if (id === 'gracht') { draw(this.good('canal', canal), [0, 0, 0], 0); for (const [x, z, a] of [[-5.6, -36, 0.03], [6.2, -28, 3.2], [-3.3, -9, 0.2], [8, -6, 3.3]]) draw(this.hull, [x, 0.02 + 0.012 * Math.sin(time * 0.9 + z), z], a, 1, 0); }
    if (id === 'kasteel') draw(this.good('castle', castle), [0, 0, 30.6], 0);
    if (id === 'rivier') { draw(this.good('steelBridge', steelBridge), [26, 0, 65], 0.384); const u = ((time * 2.1 + 95) % 330) - 165; draw(this.good('barge', barge), [0.375 * u - 0.927 * 9, 0.03 * Math.sin(time * 0.7), 0.927 * u + 0.375 * 9], 0.384); }
    if (id === 'berg') { draw(this.good('mountains', mountains), [0, -1, 0], 0.62, 0.575); const m = this.good('boulders', boulders); draw(m, [BANK.x - 5.4, -0.1, BANK.z + 2.6], 0.4, 1.15, 0); draw(m, [BANK.x + 6.4, -0.1, BANK.z + 3.4], 2.1, 1, 0); draw(m, [BANK.x + 12.5, -0.15, BANK.z + 1.2], 4, 1.7, 0); for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.63, R = shoreR(a) - 0.4; draw(m, [Math.cos(a) * R, -0.2, Math.sin(a) * R], i * 1.3, 1.5 + (i % 3) * 0.7); } const h = 1.86, R = shoreR(h); draw(this.good('boathouse', boathouse), [Math.cos(h) * R, 0, Math.sin(h) * R - 3.2], -0.2, 1.25); }
  }
  /** Oeverlijn met punten om de `gap` meter: plek en richting het land in. */
  private outline(gap: number): { x: number; z: number; nx: number; nz: number }[] {
    const pts: [number, number][] = Array.from({ length: 1440 }, (_, i) => { const a = -Math.PI + (i / 1440) * 6.28319, q = shoreR(a); return [Math.cos(a) * q, Math.sin(a) * q]; }), out: { x: number; z: number; nx: number; nz: number }[] = []; let left = 0;
    for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], d = Math.hypot(x1 - x0, z1 - z0); let t = left; for (; t < d; t += gap) { const x = x0 + ((x1 - x0) * t) / d, z = z0 + ((z1 - z0) * t) / d, s = shore(x, z), gx = s - shore(x + 0.3, z), gz = s - shore(x, z + 0.3), l = Math.hypot(gx, gz) || 1; out.push({ x, z, nx: gx / l, nz: gz / l }); } left = t - d; }
    return out;
  }
  /** Zet bomen en rietkragen rond de plas; bij de visplek op de kant blijft het open. */
  private plant(): Mesh {
    const r = new Rng(21), v: number[] = [], ix: number[] = [];
    const quad = (x: number, z: number, w: number, h: number, kind: number, tile: number, y = 0) => { const s = v.length / 9, m = (tile + 1) * (r.next() < 0.5 ? -1 : 1); for (const [a, b] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) v.push(x, y, z, a, b, w, h, kind, m); ix.push(s, s + 1, s + 2, s + 1, s + 3, s + 2); };
    const at = (a: number, out: number): [number, number] => { const q = shoreR(a) + out; return [Math.cos(a) * q, Math.sin(a) * q]; };
    if (place.id !== 'plas') return this.plantAt(r, quad, () => ({ data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 2, 4] }));
    // Elzen, struiken en knotwilgen langs het water; eiken, populieren en berken erachter
    const T = (k: Kind) => KINDS.indexOf(k), near = (x: number, z: number) => Math.hypot(x - BANK.x, z - BANK.z);
    const put = (x: number, z: number, kind: Kind, k: number) => { if (near(x, z) > 19) quad(x, z, 12 * k, 12 * k, 0, T(kind), -0.1 * k); };
    for (let i = 0; i < 260; i++) {
      const a = r.range(-Math.PI, Math.PI), wood = 0.5 + 0.5 * Math.sin(a * 5 + 0.8) + 0.35 * Math.sin(a * 11 + 2); if (r.next() > wood * 0.95 + 0.1) continue;
      const out = 3 + 36 * Math.pow(r.next(), 1.3), [x, z] = at(a, out), q = r.next();
      if (out < 9) put(x, z, q < 0.42 ? 'els' : q < 0.8 ? 'struik' : 'knotwilg', q < 0.42 ? r.range(0.55, 0.9) : r.range(0.75, 1.15)); else put(x, z, q < 0.3 ? 'eik' : q < 0.55 ? 'eik2' : q < 0.72 ? 'els' : q < 0.88 ? 'berk' : 'struik', q >= 0.88 ? r.range(0.9, 1.3) : r.range(0.8, 1.3));
    }
    for (const [a0, a1, n] of [[-0.35, 0.15, 7], [2.5, 2.95, 6]]) for (let i = 0; i < n; i++) { const [x, z] = at(a0 + ((a1 - a0) * i) / (n - 1), 2.6); put(x, z, i % 2 ? 'knotwilg' : 'knotwilg2', r.range(0.95, 1.15)); }
    for (let i = 0; i < 13; i++) { const [x, z] = at(1.0 + i * 0.055, 34 - i * 0.8); put(x, z, 'populier', r.range(1.35, 1.6)); }
    // Rietkraag: twee rijen, met hier en daar een opening
    for (let i = 0; i < 560; i++) {
      const a = -Math.PI + (i / 560) * 6.2832 + r.range(-0.006, 0.006); if (Math.sin(a * 9 + 1) + 0.5 * Math.sin(a * 23) < -1.05) continue;
      const [x, z] = at(a, -0.55 + (i % 2) * 0.9 + r.range(-0.25, 0.25)); if (Math.hypot(x - BANK.x, z - BANK.z) < 5.2) continue;
      const k = r.range(0.75, 1.15); quad(x, z, 3 * k, 3 * k, 1, r.next() < 0.6 ? 0 : 1, -0.15 * k);
    }
    return { data: new Float32Array(v), index: new Uint32Array(ix), stride: [3, 2, 4] };
  }

  /** Beplanting van de andere stekken, langs de hele oeverlijn. */
  private plantAt(r: Rng, quad: (x: number, z: number, w: number, h: number, kind: number, tile: number, y?: number) => void, done: () => Mesh): Mesh {
    const id = place.id, free = id === 'ven' ? 14 : 19, line = this.outline(0.5), pick = () => line[Math.floor(r.next() * line.length)];
    const put = (x: number, z: number, kind: Kind, k: number) => { if (Math.hypot(x - BANK.x, z - BANK.z) > free && shore(x, z) < -0.4) quad(x, z, 12 * k, 12 * k, 0, KINDS.indexOf(kind), -0.1 * k); };
    const off = (out: number): [number, number] => { const q = pick(); return [q.x + q.nx * out, q.z + q.nz * out]; };
    if (id === 'ven') for (let i = 0; i < 460; i++) { const out = 1.6 + 32 * Math.pow(r.next(), 1.25), [x, z] = off(out), q = r.next(); if (out < 4.5) put(x, z, q < 0.42 ? 'struik' : q < 0.75 ? 'berk' : 'den', q < 0.42 ? r.range(0.45, 0.8) : r.range(0.7, 1)); else put(x, z, q < 0.48 ? 'den' : q < 0.78 ? 'spar' : q < 0.95 ? 'berk' : 'eik', r.range(0.85, 1.3)); }
    if (id === 'vaart') {
      for (const s of [-1, 1]) for (let x = -90; x < 92; x += 8.6) { if (r.next() < 0.13) continue; const z0 = s * (shoreR(Math.PI / 2) + 2.4) + r.range(-0.3, 0.3); put(x + r.range(-0.6, 0.6), z0 + s * 0.9 * Math.sin(0.07 * x), r.next() < 0.5 ? 'knotwilg' : 'knotwilg2', r.range(0.95, 1.15)); }
      for (let i = 0; i < 26; i++) { const [x, z] = off(r.range(1.5, 4)); put(x, z, 'struik', r.range(0.35, 0.6)); }
      for (const [cx, cz, n] of [[-38, 62, 13], [44, 74, 12], [-70, 40, 8], [30, -62, 9]]) for (let i = 0; i < n; i++) { const q = r.next(); put(cx + r.range(-11, 11), cz + r.range(-6, 6), q < 0.4 ? 'populier' : q < 0.65 ? 'eik' : q < 0.85 ? 'els' : 'struik', q < 0.4 ? r.range(1.15, 1.4) : r.range(0.8, 1.15)); }
    }
    if (id === 'meer') for (let i = 0; i < 520; i++) { const [x, z] = off(2.5 + 34 * Math.pow(r.next(), 1.4)), a = Math.atan2(z, x), wood = 0.5 + 0.5 * Math.sin(a * 7 + 0.4) + 0.4 * Math.sin(a * 17 + 2), q = r.next(); if (r.next() > wood * 0.95 + 0.12) continue; put(x, z, q < 0.28 ? 'els' : q < 0.5 ? 'struik' : q < 0.68 ? 'eik' : q < 0.82 ? 'berk' : q < 0.92 ? 'populier' : 'den', r.range(0.8, 1.35)); }
    if (id === 'gracht') for (const s of [-1, 1]) for (let z = -47; z < 52; z += 9.7) { const k = r.range(0.62, 0.78); quad(16 * ((z + 48) / 98) ** 2 + s * 12.1, z + s * 2, 12 * k, 12 * k, 0, KINDS.indexOf(r.next() < 0.6 ? 'els' : 'eik2'), STREET - 0.05); }
    if (id === 'kasteel') for (let i = 0; i < 420; i++) { const [x, z] = off(2.2 + 34 * Math.pow(r.next(), 1.25)), q = r.next(); if (z > 26 && Math.abs(x) < 25) continue; put(x, z, q < 0.34 ? 'eik' : q < 0.6 ? 'eik2' : q < 0.75 ? 'els' : q < 0.9 ? 'struik' : 'berk', r.range(0.8, 1.3)); }
    if (id === 'kasteel') for (const s of [-1, 1]) for (let i = 0; i < 7; i++) quad(s * (25 + 0.2 * i), 31 + i * 6, 14, 14, 0, KINDS.indexOf('populier'), -0.1);
    if (id === 'rivier') { for (let i = 0; i < 90; i++) { const [x, z] = off(2 + 26 * Math.pow(r.next(), 1.3)), q = r.next(); if (r.next() < 0.45) continue; put(x, z, q < 0.35 ? 'knotwilg' : q < 0.6 ? 'knotwilg2' : q < 0.85 ? 'struik' : 'els', r.range(0.6, 1.05)); } for (let i = 0; i < 15; i++) put(-62 + i * 1.4, 10 + i * 6.4, 'populier', r.range(1.4, 1.65)); }
    if (id === 'berg') for (let i = 0; i < 640; i++) { const [x, z] = off(3 + 40 * Math.pow(r.next(), 1.15)), q = r.next(); put(x, z, q < 0.66 ? 'spar' : q < 0.94 ? 'den' : 'berk', r.range(0.8, 1.4)); }
    // Rietkraag in plukken; bij de visplek blijft het open
    if (!place.reed) return done(); const step = 0.42; let n = 0; for (const q of this.outline(step)) {
      n++; const c = 0.5 + 0.32 * Math.sin(n * step * 0.11 + 1) + 0.24 * Math.sin(n * step * 0.37) + r.range(-0.12, 0.12); if (c > place.reed + 0.12) continue;
      const o = -0.55 + (n % 2) * 0.9 + r.range(-0.25, 0.25), x = q.x + q.nx * o, z = q.z + q.nz * o; if (Math.hypot(x - BANK.x, z - BANK.z) < (place.pier ? 4.4 : 5.2) || (Math.abs(x - BANK.x) < (place.pier ? 2.4 : 0) && z < BANK.z)) continue; if (id === 'kasteel' && z > 27) continue; const k = r.range(0.75, 1.15) * (id === 'ven' ? 0.6 : 1); quad(x, z, 3 * k, 3 * k, 1, r.next() < 0.6 ? 0 : 1, -0.15 * k);
    }
    return done();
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
    const w = m.stride.reduce((a, b) => a + b), lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    if (m.stride[0] === 3) for (let i = 0; i < m.data.length; i += w) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.data[i + k]); hi[k] = Math.max(hi[k], m.data[i + k]); }
    return { vao, n: m.index.length, lo, hi };
  }
  private stream(stride: number[]) {
    const gl = this.gl, vao = gl.createVertexArray()!, buf = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); this.attribs(stride); gl.bindVertexArray(null);
    return { vao, buf };
  }

  ring(x: number, z: number, size: number) { this.ringData.set([x, z, 0, size], this.ringNext * 4); this.ringNext = (this.ringNext + 1) % 20; }
  /** Teken van vis: belletjes, een kring, opspattende visjes of een jagende snoek. */
  sign(type: 'bel' | 'kring' | 'vlucht' | 'jacht' | 'rol' | 'brok', x: number, z: number) {
    if (type === 'rol') { this.splash(x, z, 0.65); this.ring(x, z, 1); return; } if (type === 'brok') { for (let i = 0; i < 3; i++) this.sign('bel', x + (Math.random() - 0.5) * 0.9, z + (Math.random() - 0.5) * 0.9); return; } // karper rolt, meerval borrelt
    if (type === 'bel') { this.ring(x, z, 0.3); for (let i = 0; i < 5; i++) this.drops.push({ p: [x + (Math.random() - 0.5) * 0.3, 0.01, z + (Math.random() - 0.5) * 0.3], v: [0, 0, 0], life: 1.2 + 1.6 * Math.random(), still: true }); } else if (type === 'kring') this.ring(x, z, 0.55);
    else if (type === 'jacht') this.splash(x, z, 0.9); else for (let i = 0; i < 4; i++) setTimeout(() => this.splash(x + (Math.random() - 0.5) * 1.5, z + (Math.random() - 0.5) * 1.5, 0.12), i * 90);
  }
  splash(x: number, z: number, size: number) {
    this.ring(x, z, 0.6 + size);
    for (let i = 0; i < 130 * size; i++) {
      const a = Math.random() * 6.28, s = Math.random();
      this.drops.push({ p: [x + Math.cos(a) * 0.18 * size, 0.02, z + Math.sin(a) * 0.18 * size], v: [Math.cos(a) * (0.4 + 1.3 * s) * size, (1.2 + 3 * Math.random()) * Math.sqrt(size), Math.sin(a) * (0.4 + 1.3 * s) * size], life: 0.6 + 0.7 * Math.random() });
    }
  }
  /** De gevangen vis ligt op de onthaakmat. */
  mat = false; private lies = 0; private nums: WebGLTexture | null = null; private pMat!: Prog;
  reset() { this.mat = false; this.lies = 0; this.trophy = 0; this.drops = []; this.uwShift = 0.34; this.bobSet = false; this.tipWas = null; this.start = null; this.lineLen = 0.7; this.charge = 0; this.throwing = false; }

  private mirrorSize(w: number, h: number) {
    const gl = this.gl, m = this.refl; if (m.w === w && m.h === h) return; m.w = w; m.h = h;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.activeTexture(gl.TEXTURE0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, m.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m.tex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** `look` is de gekozen kijkrichting; `sail` = varen in plaats van vissen. */
  /** Vangst van dichtbij: recht van boven, vis op zijn zij, kop links. */
  private drawCatch(g: Game, time: number, dt: number, W: number, H: number) {
    const gl = this.gl, sp = SPECS[g.species], L = g.fish.length / 100, land = W > H, ky = 1 / 0.36, kx = (ky * H) / W, half = (t: number, k: number) => { let v = sp.body[0][k]; for (let i = 1; i < sp.body.length; i++) { const [a, b] = [sp.body[i - 1], sp.body[i]]; if (t <= b[0]) return a[k] + ((b[k] - a[k]) * (t - a[0])) / (b[0] - a[0]); v = b[k]; } return v; }; this.lies += dt;
    const F = norm([0, -1, 0.3]), R: V3 = [1, 0, 0], U = cross(F, R), ease = 1 - Math.pow(1 - Math.min(1, this.lies / 2.6), 3), D = L * 0.565 * kx * (land ? 2.05 : 1) * (1.07 - 0.07 * ease), deep = Math.max(...sp.body.map(q => q[1] - q[2])), aim = add(add([0, 0, 0], U, land ? 0 : (-D / ky) * 0.40), R, land ? (D / kx) * 0.52 : 0), E = add(aim, F, -D);
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); p.set('mir', 0); p.set('hdr', 0); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (!this.nums) { // cijfers van de meetlat, echt gezet
      const c = document.createElement('canvas'); c.width = 1022; c.height = 256; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1022, 256); x.fillStyle = '#fff'; x.font = '500 104px Barlow, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 14; i++) x.fillText(String((i + 1) * 10), (i % 7) * 146 + 73, Math.floor(i / 7) * 128 + 68, 138);
      this.nums = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.nums); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.nums); gl.activeTexture(gl.TEXTURE0);
    const m = this.pMat, my = Math.max(0.15, L * (deep * 0.5 + 0.13) + 0.05), low = Math.min(...sp.body.map(q => q[2])) * L, cz = low - 0.022 - 0.085 * L - 0.054 + my; cam(m); m.sampler('nums', 6); m.set('fish', L, 0, cz); m.set('matSize', Math.max(0.3, L * 0.56 + 0.05), my); m.set('surf', g.stand.boat || place.pier ? 1 : 0);
    for (const [name, k] of [['ups', 1], ['lows', 2]] as const) gl.uniform1fv(gl.getUniformLocation(m.p, name), Float32Array.from({ length: 20 }, (_, i) => { const t = i / 19, e = sp.body[sp.body.length - 1][0]; return t < e ? half(t, k) : (k === 1 ? 1 : -1) * (0.04 + (t - e) * 0.32); }));
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Hij ademt, en slaat af en toe met zijn staart
    const c = (time * 0.17) % 1, flick = c < 0.09 ? Math.sin((c / 0.09) * Math.PI) * (0.6 + 0.4 * Math.sin(c * 260)) : 0, body = this.product(g.species), p = this.p.fish, w = Math.max(...sp.body.map(q => q[3]));
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); cam(p); p.set('kind', KIND[g.species]); p.set('P', 0, L * w * 0.8, 0); p.set('A', L, -Math.PI / 2, 0, 3); p.set('W', -1.35 - 0.2 * flick, 0.012 + 0.15 * flick, 0.7); p.set('roll', -Math.PI / 2); p.set('show', 1); p.set('gill', sp.gill.t, 0.0045 * (0.5 + 0.5 * Math.sin(time * 2.6)));
    gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_INT, 0); p.set('gill', 0.2, 0); gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
  draw(g: Game, boat: Boat, look: number, sail: boolean, head: { yaw: number; pitch: number }, time: number, dt: number) {
    this.shine(pack(this.scene, this.dim(time), this.scene.rain * (0.82 + 0.18 * Math.sin(time * 0.21))));
    dt = clamp(dt, 0.001, 0.05); // een stap van nul zou de slinger door nul laten delen
    const gl = this.gl, cw = this.cv.clientWidth, ch = this.cv.clientHeight; this.scaler.frame(dt); const sc = this.scaler.scale;
    const W = Math.max(1, Math.round(cw * sc)), H = Math.max(1, Math.round(ch * sc)); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }

    if (this.mat && g.phase === 'einde') { this.drawCatch(g, time, dt, W, H); return; }
    const fight = g.phase === 'dril', on = fight || g.phase === 'aanbeet' || g.phase === 'einde', pole = g instanceof Pole ? g : null, watch = !!pole && (g.phase === 'binnenvissen' || g.phase === 'aanbeet'), obj = watch ? { x: pole!.float.x, y: 0, z: pole!.float.z } : on ? g.pos : g.lure, speed = Math.hypot(g.pos.vx, g.pos.vy, g.pos.vz), ready = g.phase === 'klaar';
    this.crank += (g.winding / 0.75) * 6.2832 * dt; this.rotor = this.crank * 5.2; this.spool -= (g.slip * dt) / 0.021;
    const wet = g.phase === 'binnenvissen';
    this.lureSpin += dt * (wet ? 5 + 26 * g.lure.u : g.phase === 'vlucht' ? 30 : 0.7);
    this.swim += dt * (fight && g.move === 'kopschudden' ? 22 : 4 + 7 * Math.min(speed, 3));
    if (fight && obj.y < 0.55 && obj.y > 0 && speed > 0.7 && (this.swirl -= dt) < 0) { this.ring(obj.x, obj.z, 0.75); this.swirl = 0.35; }
    if (watch) { const v = Math.abs(pole!.float.dip - this.dipWas) / dt; this.dipWas = pole!.float.dip; if (v > 0.13 && (this.swirl -= dt) < 0) { this.ring(obj.x, obj.z, 0.2); this.swirl = 0.16; } }
    else if (wet && (this.swirl -= dt) < 0) { const k = Math.min(0.5, obj.y * 0.12); this.ring(obj.x + (g.stand.x - obj.x) * k, obj.z + (g.stand.z - obj.z) * k, 0.16); this.swirl = 0.7; }
    if (this.under && (wet || g.phase === 'aanbeet')) { this.underwater(g, time, W, H); return; }

    // Boot deint op de golfjes en helt mee met de lijn en de riemslag
    const [px, pz] = g.pullOnStand(), bs = Math.sin(boat.yaw), bc = Math.cos(boat.yaw), side = g.stand.boat ? (px * bc - pz * bs) * 0.0016 : 0;
    step(this.roll, side + (sail ? 0.012 * Math.sin(boat.oar[0] * 6.28) : 0) + 0.011 * Math.sin(time * 1.13) + 0.007 * Math.sin(time * 1.9 + 1), 9, 0.25, dt);
    step(this.pitchB, 0.008 * Math.sin(time * 0.83 + 2) + (sail ? 0.012 * Math.cos(boat.oar[0] * 6.28) : 0), 9, 0.3, dt);
    const heave = 0.012 * Math.sin(time * 1.05), hx: V3 = [bc, 0, -bs], hz: V3 = [bs, 0, bc];
    const BZ = norm(add(hz, [0, 1, 0], this.pitchB.x)), BX = norm(add(hx, [0, 1, 0], this.roll.x)), BY = cross(BZ, BX), bp: V3 = [boat.x, heave, boat.z];

    // Camera op ooghoogte: staand op de kant, zittend in de boot
    const inBoat = g.stand.boat, R0 = g.reach(obj), far = ready ? 10 : clamp(R0, 2, 30), land = cw > ch, toward = Math.atan2(obj.x - g.stand.x, obj.z - g.stand.z);
    const tf = watch ? (land ? 20 : 26) * clamp(7.5 / Math.max(R0, 1), 0.55, 1) : pole && fight ? (land ? 40 : 50) : sail ? (land ? 52 : 66) : ready && !this.throwing ? (land ? 38 : 47) : (land ? 46 : 58) - 6 * clamp((far - 6) / 16, 0, 1); this.fov += (tf - this.fov) * Math.min(1, (watch ? 2.4 : 1.6) * dt);
    const wantYaw = ready || g.phase === 'vlucht' ? look + 0.2 * this.charge : this.trophy > 0 ? this.yaw : toward + turnTo(toward, look) * 0.2 * (fight ? 0 : 1);
    this.yaw += turnTo(this.yaw, wantYaw) * Math.min(1, (ready ? 12 : fight ? 2.6 : 2.2) * dt);
    this.stow += ((sail ? 1 : 0) - this.stow) * Math.min(1, 4 * dt);
    const eyeH = inBoat ? 1.42 + heave * 1.5 : 1.75, climb = watch ? 0.115 + (inBoat ? 0.03 : 0) - Math.atan2(eyeH, R0 + 0.5) - (land ? 0 : 0.05) + 0.22 * g.rod : pole && fight ? 0.02 + 0.14 * g.rod : fight ? 0.075 * g.rod : g.phase === 'vlucht' ? clamp(Math.atan2(-g.lure.y - eyeH, R0 + 0.5) * 0.7 + 0.08, 0, 0.3) : this.charge * 0.1;
    this.lift += (climb - this.lift) * Math.min(1, (g.phase === 'vlucht' ? 5 : 1.8) * dt);
    const hy = this.yaw + head.yaw, rel = turnTo(boat.yaw, hy), tiltP = inBoat ? 0.55 * (this.pitchB.x * Math.cos(rel) + this.roll.x * Math.sin(rel)) : 0, tiltR = inBoat ? 0.55 * (this.roll.x * Math.cos(rel) - this.pitchB.x * Math.sin(rel)) : 0;
    const pitch = -0.115 - (inBoat ? 0.03 : 0) - 0.2 * this.stow + this.lift + 0.004 * Math.sin(time * 0.5) + tiltP + head.pitch;
    // Lichaam (fwd, rt) draagt de hengel; het hoofd (F, R, U) kijkt daar los van rond
    const fwd: V3 = [Math.sin(this.yaw), 0, Math.cos(this.yaw)], rt: V3 = [fwd[2], 0, -fwd[0]], sy = Math.sin(hy), cy = Math.cos(hy), sp = Math.sin(pitch), cp = Math.cos(pitch), side0: V3 = [cy, 0, -sy];
    const B: V3 = add([g.stand.x, 0, g.stand.z], fwd, inBoat ? 0.5 - 0.55 * this.stow : 0), E: V3 = add([B[0], eyeH + 0.008 * Math.sin(time * 0.8), B[2]], fwd, -0.5), F: V3 = [sy * cp, sp, cy * cp], U0: V3 = [-sy * sp, cp, -cy * sp];
    const R = norm(add(side0, U0, tiltR)), U = norm(add(U0, side0, -tiltR)), ky = 1 / Math.tan((this.fov * Math.PI) / 360), kx = (ky * H) / W;
    let mir = 0;
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); p.set('mir', mir); p.set('hdr', mir); };

    const world = () => {
      const b = this.p.bill; cam(b); b.sampler('trees', 2); b.sampler('reed', 3); if (!mir) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.bindVertexArray(this.bills.vao); gl.drawElements(gl.TRIANGLES, this.bills.n, gl.UNSIGNED_INT, 0); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      if (Math.hypot(E[0] - BANK.x, E[2] - BANK.z) < (mir ? 14 : 45)) { const q = this.p.reed; cam(q); q.set('at', BANK.x, BANK.z, 0, 1); gl.bindVertexArray(this.reed.vao); if (place.near) gl.drawElements(gl.TRIANGLES, this.reed.n, gl.UNSIGNED_INT, 0); if (!mir && !g.stand.boat && place.grass) { gl.bindVertexArray(this.grass.vao); gl.drawElements(gl.TRIANGLES, this.grass.n, gl.UNSIGNED_INT, 0); } }
      const t = this.p.tree; cam(t); t.sampler('sprig', 5); if (!mir) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      for (const q of this.stand3d) {
        const p = add([BANK.x, 0, BANK.z], q.at), m = this.trees.get(q.kind), away = add(p, E, -1), front = away[0] * F[0] + away[2] * F[2]; if (!m || front < -7 * q.size) continue; // achter je rug
        t.set('at', ...p, q.size); t.set('turn', Math.cos(q.turn), Math.sin(q.turn)); t.set('kind', KINDS.indexOf(q.kind)); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      this.scenery(cam, time);
      if (this.boatVisible) this.boatParts(cam, boat, bp, BX, BY, BZ, sail);
    };

    // 1. Spiegelbeeld op halve resolutie
    this.mirrorSize(Math.max(2, W >> 1), Math.max(2, H >> 1));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.refl.fbo); gl.viewport(0, 0, this.refl.w, this.refl.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.env);
    mir = 1; cam(this.p.sky); this.p.sky.sampler('env', 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); world(); mir = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.refl.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0);

    // 2. Lucht, water en weiland
    gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    for (let i = 0; i < 20; i++) if (this.ringData[i * 4 + 3] > 0 && (this.ringData[i * 4 + 2] += dt) > 4.5) this.ringData[i * 4 + 3] = 0;
    const w = this.p.water; cam(w); w.sampler('env', 0); w.sampler('noi', 1); w.sampler('refl', 4); gl.uniform4fv(gl.getUniformLocation(w.p, 'rings'), this.ringData); w.set('pola', this.shaded ? 1 : 0);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); world(); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // 3. Snoek
    const landed = g.phase === 'einde' && g.result?.cause === 'geland'; this.trophy = clamp(this.trophy + (landed ? dt / 0.9 : -9), 0, 1);
    let mouth: V3 | null = null, face: V3 = fwd;
    if (g.mood !== 'rust' || on) {
      cam(this.p.fish); const p = this.p.fish, L = g.fish.length / 100, body = this.product(g.species); p.set('kind', KIND[g.species]); const shake = fight && g.move === 'kopschudden';
      if (this.trophy > 0) {
        const e = 1 - Math.pow(1 - this.trophy, 3), d = Math.max(L * (land ? 1.5 : 1.62 / Math.min(1, (kx > 0 ? ky / kx : 1) * 1.45)), pole ? 0.46 : 0.9), c = add(add(E, F, d), U, d * (land ? 0.12 : 0.27) - (1 - e) * 1.2);
        const yw = -Math.PI / 2 + hy + 0.22 * Math.sin(time * 0.6); face = [Math.sin(yw), 0, Math.cos(yw)]; mouth = add(c, face, L * 0.485);
        p.set('P', ...c); p.set('A', L, yw, 0.03 * Math.sin(time * 0.9), 0); p.set('W', time * 2, 0.035, 4); p.set('roll', 0.1 * Math.sin(time * 0.7)); p.set('show', 1);
      } else {
        const v = g.pos; if (Math.hypot(v.vx, v.vz) > 0.08) this.heading += turnTo(this.heading, Math.atan2(v.vx, v.vz)) * Math.min(1, 5 * dt);
        const air = v.y < 0, pt = pole && air ? clamp(0.3 - v.y * 3, 0, 1.4) : clamp(-v.vy * 0.28, -0.8, 0.9); face = [Math.sin(this.heading) * Math.cos(pt), Math.sin(pt), Math.cos(this.heading) * Math.cos(pt)];
        if (on) mouth = add([v.x, -v.y, v.z], face, L * 0.485);
        p.set('P', v.x, -v.y, v.z); p.set('A', L, this.heading, pt, 1); p.set('W', this.swim, shake ? 0.17 : 0.05 + 0.04 * Math.min(speed, 2), 5); p.set('roll', air ? 0.9 * Math.sin(time * 9) : 0); p.set('show', 0);
      }
      gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_INT, 0);
    }

    // 4. Hengel, molen, lijn en aas
    if (this.stow > 0.6) { this.bobSet = false; this.tipWas = null; }
    else if (this.trophy < 0.3) this.rodAndLine(g, obj, cam, dt, time, W, H, mouth, B, fwd, rt, eyeH - 1.75);
    else if (mouth) { const z = norm(add(face, [0, -0.8, 0])); this.placeLure(g, cam, add(add(mouth, z, pole ? -0.004 : g.bait.cm * 0.0042), F, pole ? -0.006 : -0.022), z, 1, 0, 0); }

    if (this.drops.length) {
      const a = new Float32Array(this.drops.length * 4);
      this.drops.forEach((d, i) => { d.life -= dt; if (!d.still) d.v[1] -= 9.81 * dt; d.p = add(d.p, d.v, dt); a.set([...d.p, d.still ? 0.75 + 0.35 * (i % 3) : d.life * (0.5 + (i % 7) / 7)], i * 4); });
      cam(this.p.drop); this.p.drop.set('ph', H * 0.5); gl.depthMask(false); gl.bindVertexArray(this.drop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.drop.buf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); gl.drawArrays(gl.POINTS, 0, this.drops.length); gl.depthMask(true);
      this.drops = this.drops.filter(d => d.life > 0 && d.p[1] > -0.02);
    }
    if (this.scene.rain) { gl.disable(gl.DEPTH_TEST); cam(this.pRain); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindVertexArray(null);
  }

  private boatParts(cam: (p: Prog) => void, boat: Boat, at: V3, X: V3, Y: V3, Z: V3, sail: boolean) {
    const gl = this.gl, p = this.p.prop; cam(p); p.sampler('env', 0); p.set('S', 1, 3, 0, 0); p.set('G', 0, 0, 0, 0); p.set('Q', 0, 0, 0);
    const mesh = (m: Vao, o: V3, x: V3, y: V3, z: V3) => { p.set('P', ...o); p.set('X', ...x); p.set('Y', ...y); p.set('Z', ...z); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
    mesh(this.hull, at, X, Y, Z);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, k = boat.oar[i], pin = add(add(add(at, X, s * 0.735), Y, 0.535), Z, 0.06);
      // Slag: blad van voor naar achter door het water, terug door de lucht; in rust ligt de riem langszij
      const sweep = sail ? (k < 0.45 ? 0.62 - 1.24 * (k / 0.45) : -0.62 + 1.24 * ((k - 0.45) / 0.55)) : -1.12, dip = sail ? (k < 0.45 ? -0.34 : -0.34 + 0.42 * Math.sin((Math.PI * (k - 0.45)) / 0.55)) : 0.02;
      const out = norm(add(add([X[0] * s * Math.cos(sweep), X[1] * s * Math.cos(sweep), X[2] * s * Math.cos(sweep)], Z, Math.sin(sweep)), Y, dip)), y = norm(add(Y, out, -(Y[0] * out[0] + Y[1] * out[1] + Y[2] * out[2])));
      mesh(this.oarV, pin, cross(y, out), y, out);
    }
  }

  /** Start de voorwaartse zwaai; het aas laat los zodra de hengel ver genoeg naar voren is. */
  cast(power: number, release: () => void) { this.throwing = true; this.power = power; this.release = release; }

  /** Houding van hengel en handen als geveerde beweging, zodat niets verspringt. */
  private pose(g: Game, dt: number) {
    const pole = g.pole, ready = g.phase === 'klaar', back = this.charge, whip = this.throwing || g.phase === 'vlucht';
    // Rechtop om het aas te bekijken, naar achteren bij het opladen, laag tijdens het vissen
    const el = pole ? (this.throwing ? 0.3 : ready ? 1.1 + 0.05 * ((g as Pole).len - 5.3) + 0.2 * back : g.phase === 'vlucht' ? 0.24 : g.phase === 'dril' ? 0.24 + 0.6 * g.rod : poleAngle(g.rod)) : this.throwing ? 0.42 : ready ? 1.5 + 0.37 * back : g.phase === 'vlucht' ? 0.44 : g.phase === 'dril' ? 0.36 + 0.46 * g.rod : 0.27 + 0.3 * g.rod;
    const hand: V3 = pole ? (ready && !this.throwing ? [0.27, 1.2 - 0.1 * back, 0.05 + 0.1 * back] : [0.2, 1.35, 0.25]) : this.throwing ? [0.2, 1.42, 0.02] : ready ? [(g.tackle.thumb ? 0.125 : 0.2) + 0.03 * back, 0.95 + 0.3 * back, 0.02 + 0.22 * back] : g.phase === 'vlucht' ? [0.19, 1.4, -0.08] : g.tackle.thumb ? [0.2, 1.2, 0.06] : [0.185, 1.38, -0.2];
    // Druk op de vis: de hengel loopt eerst snel krom in de top en gaat dan tot in het handvat door; je houdt hem een beetje opzij
    const force = (n: number, soft: number, top = 2.9) => top * (1 - Math.exp(-n / soft)), side = clamp(Math.sin(turnTo(g.aim, this.yaw)) * 0.8, -0.2, 0.2) - 0.06 * clamp(g.tension / 10, 0, 1);
    // Ook een kleine vis trekt de dunne top krom, en elke staartslag zie je terug
    const alive = 1 + 0.16 * Math.sin(g.phaseTime * 13) * Math.sin(g.phaseTime * 3.1), pullN = Math.max(g.tension, pole ? Math.min(1 + 13 * g.fish.mass, 5) : Math.min(2.5 + 2 * g.fish.mass, 9)) * alive, h = dt / 8, k = pole ? (this.throwing ? 90 + 90 * this.power : ready ? 26 : 110) : this.throwing ? 260 + 420 * this.power : g.phase === 'dril' ? 160 : back > 0 ? 55 : 32;
    for (let i = 0; i < 8; i++) {
      step(this.el, el, k, 1, h); step(this.lean, ready && !this.throwing ? -0.075 * (1 - back) + 0.03 * back : g.phase === 'dril' ? side : 0, k * 0.6, 1, h);
      for (let j = 0; j < 3; j++) { this.handV[j] += ((hand[j] - this.hand[j]) * k * 0.45 - 2 * Math.sqrt(k * 0.45) * this.handV[j]) * h; this.hand[j] += this.handV[j] * h; }
      // De top loopt achter op de hand en veert na: licht gedempt, ongeveer 5 trillingen per seconde
      const load = pole ? (ready ? 0.03 + clamp(-this.el.v * 0.1, -0.2, 0.5) : g.phase === 'vlucht' ? 0.02 : 0.03 + (g.phase !== 'dril' ? clamp(g.tension * 0.1, 0, 0.5) : force(pullN, (g as Pole).len > 6 ? 3.4 : 2.7, 1.85))) : ready ? 0.035 + clamp(-this.el.v * 0.06, -0.25, 0.62) : g.phase === 'vlucht' ? 0 : force(g.phase === 'dril' ? pullN : g.tension, g.tackle.thumb ? 22 : 11);
      step(this.bend, load, pole ? 420 : this.throwing ? 1600 : 1000, whip ? 0.22 : 0.32, h);
    }
    this.aim += turnTo(this.aim, ready ? this.yaw - 0.02 : g.aim) * Math.min(1, (ready ? 9 : 5) * dt);
    if (this.throwing && this.el.x < (pole ? 0.8 : 1.02)) { this.throwing = false; this.charge = 0; this.release?.(); this.release = null; }
  }

  private rodAndLine(g: Game, obj: { x: number; y: number; z: number }, cam: (p: Prog) => void, dt: number, time: number, W: number, H: number, mouth: V3 | null, B: V3, fwd: V3, rt: V3, low: number) {
    const gl = this.gl, out = g.phase !== 'klaar', pole = g instanceof Pole ? g : null, watch = !!pole && (g.phase === 'binnenvissen' || g.phase === 'aanbeet');
    this.pose(g, dt);
    const el = this.el.x, lean = this.lean.x, len = pole ? pole.len : g.tackle.thumb ? 2.7 : g.tackle.rodLength > 3 ? 3.5 : 2.95, h0 = this.hand, hand = add(add([B[0], h0[1] + low, B[2]], rt, h0[0]), fwd, h0[2]);
    const sa = Math.sin(this.aim), ca = Math.cos(this.aim), dir = norm([sa * Math.cos(el) + ca * lean, Math.sin(el), ca * Math.cos(el) - sa * lean]);
    const end: V3 = out ? [obj.x, -obj.y, obj.z] : [...this.bob];
    if (g.phase === 'vlucht') { this.start ??= add(this.launch, end, -1); const k = Math.exp(-g.phaseTime * 7); for (let i = 0; i < 3; i++) end[i] += this.start[i] * k; }
    if (watch) { end[0] = pole!.float.x; end[1] = 0; end[2] = pole!.float.z; }
    const pull = norm(add(end, add(hand, dir, len), -1));
    const jit = g.phase === 'aanbeet' && !pole ? 0.05 * Math.sin(time * 38) : 0, b = this.bend.x + jit;
    // Kromme: de richting draait naar de top toe steeds verder naar de lijn
    const deepBend = 2.6 - 1.15 * clamp(b / 2.6, 0, 1), N = 40, pts: V3[] = [hand]; let p = hand;
    for (let i = 1; i <= N; i++) { const t = i / N, k = b * Math.pow(pole ? t : Math.max(0, (t - 0.12) / 0.88), deepBend); p = add(p, norm(add(dir, pull, k)), len / N); pts.push(p); }
    const v: number[] = [], seg = 10;
    const ringAt = (c: V3, d: V3, r: number, t: number, kind: number) => { const s = norm(cross([0, 1, 0], d)), u = cross(d, s); return Array.from({ length: seg + 1 }, (_, j) => { const a = (j / seg) * 6.2832, n = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)); return [...add(c, n, r), ...n, t, kind]; }); };
    const loft = (a: number[][], c: number[][]) => { for (let j = 0; j < seg; j++) v.push(...a[j], ...c[j], ...a[j + 1], ...a[j + 1], ...c[j], ...c[j + 1]); };
    const rad = (t: number) => pole ? 0.0135 * Math.pow(1 - t, 0.85) + 0.0013 : (t < 0.265 ? 0.0118 : 0.0062 * Math.pow(1 - t, 0.8) + 0.0011);
    let prev: number[][] | null = null;
    if (pole) { const e = add(hand, dir, -0.55); prev = ringAt(e, dir, rad(0) * 1.02, 0, 0); for (let j = 0; j < seg; j++) v.push(...e, ...norm(add([0, 0, 0], dir, -1)), 0, 0, ...prev[j + 1], ...prev[j]); }
    pts.forEach((q, i) => { const d = norm(add(pts[Math.min(i + 1, N)], pts[Math.max(i - 1, 0)], -1)), r = ringAt(q, d, rad(i / N), i / N, 0); if (prev) loft(prev, r); prev = r; });
    // Geleideogen onder de hengel
    const eyes: V3[] = [];
    if (pole) eyes.push(pts[N]); else for (const [i, R0] of [[15, 0.02], [19, 0.014], [23, 0.01], [27, 0.0075], [31, 0.006], [36, 0.005], [40, 0.004]]) {
      const q = pts[i], d = norm(add(pts[Math.min(i + 1, N)], pts[i - 1], -1)), s = norm(cross([0, 1, 0], d)), u = cross(d, s), c = add(q, u, (g.tackle.thumb ? 1 : -1) * (R0 * (g.tackle.thumb ? 0.6 : 1) + 0.007)); eyes.push(c);
      let pr: number[][] | null = null;
      for (let k = 0; k <= 14; k++) { const a = (k / 14) * 6.2832, rd = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], u, Math.sin(a)), tg = add([-s[0] * Math.sin(a), -s[1] * Math.sin(a), -s[2] * Math.sin(a)], u, Math.cos(a)); const r = ringAt(add(c, rd, g.tackle.thumb ? R0 * 0.6 : R0), tg, 0.0011, 0, 1); if (pr) loft(pr, r); pr = r; }
    }
    cam(this.p.tube); this.p.tube.set('stok', pole ? (pole.len > 6 ? 2 : 1) : 0); gl.bindVertexArray(this.tube.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tube.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, v.length / 8);

    // Molen onder het handvat, en de lijnrol waar de lijn vandaan komt
    // Hij zit op de hengel vast: plek en stand komen van de kromme zelf, dus hij buigt en draait mee
    const sit = (0.63 / len) * N, s0 = Math.floor(sit), at = add(pts[s0], add(pts[s0 + 1], pts[s0], -1), sit - s0), axis = norm(add(pts[s0 + 2], pts[s0 - 1], -1)), rs = norm(cross([0, 1, 0], axis)), ru = cross(axis, rs), osc = 0.006 * Math.sin(this.crank * 0.8);
    cam(this.p.prop); const q = this.p.prop; q.sampler('env', 0); q.set('P', ...at); q.set('X', ...rs); q.set('Y', ...ru); q.set('Z', ...axis); q.set('S', 1, 0, 0, 0);
    q.set('G', this.rotor, this.crank, this.spool, osc); const top = !!g.tackle.thumb, rv = top ? this.good('castreel', castReel) : this.reel; q.set('Q', top ? CAST_AXIS : AXIS, top ? 0 : CRANK, 0); if (!pole) gl.bindVertexArray(rv.vao); if (!pole) gl.drawElements(gl.TRIANGLES, rv.n, gl.UNSIGNED_INT, 0);
    const roll = top ? add(add(add(at, ru, CAST_AXIS + 0.0015), axis, 0.0295), rs, 0.012 * Math.sin(this.crank * 0.8)) : add(add(add(at, rs, 0.0335 * Math.cos(this.rotor)), ru, AXIS + 0.0335 * Math.sin(this.rotor)), axis, 0.055);

    // Lijn door de ogen en naar het aas
    const tip = eyes[eyes.length - 1], gone = g.phase === 'einde', b0 = g.bait, half = b0.cm * 0.0052;
    let lp: V3, lz: V3, water = 0, big = 1;
    if (!out) {
      // Het aas is een slinger aan de hengeltop: zwaartekracht trekt, de lijn houdt de lengte vast
      const want = pole ? clamp(tip[1] - 1.42 - low + 0.45 * (Math.min(pole.deep, 1.6) - 0.8), 1, pole.line) : this.charge > 0 || this.throwing ? 0.6 : clamp(tip[1] - 1.87 - low, 0.6, 3), was = this.lineLen;
      this.lineLen += clamp(want - was, -3.4 * dt, 1.6 * dt); if (!pole) this.crank += (Math.max(0, was - this.lineLen) / 0.75) * 6.2832;
      const from = this.tipWas ?? tip, n = 14;
      if (!this.bobSet && pole) this.lineLen = want;
      if (!this.bobSet) { this.bob = [tip[0], tip[1] - this.lineLen, tip[2]]; this.bobV = [0.1, 0, 0.05]; this.bobSet = true; }
      const len0 = this.lineLen;
      for (let i = 1, h = dt / n; i <= n; i++) {
        const top = add(from, add(tip, from, -1), i / n), k = 1 - 0.9 * h;
        this.bobV = add([this.bobV[0] * k, this.bobV[1] * k, this.bobV[2] * k], [0.05 * Math.sin(time * 0.7), -9.81, 0.03 * Math.sin(time * 1.1)], h);
        const free = add(this.bob, this.bobV, h), d = add(free, top, -1), r = Math.hypot(...d);
        const held = r > len0 ? add(top, norm(d), len0) : free, v = add(held, this.bob, -1); this.bobV = [v[0] / h, v[1] / h, v[2] / h]; this.bob = held;
      }
      this.launch = this.bob;
      lz = norm(add(tip, this.bob, -1)); if (pole) big = 2; lp = add(this.bob, lz, -half);
    } else if (mouth) { lz = norm(add(tip, mouth, -1)); lp = add(mouth, lz, half * 0.4); water = 1; }
    else {
      const t = norm(add(tip, end, -1)), u = clamp(g.lure.u, 0, 1), far = g.reach(obj); lp = end; water = 1; big = g.phase === 'vlucht' ? clamp(far / 4, 1, 5) : clamp(far / 9, 1, 2.2);
      lz = g.phase === 'vlucht' ? norm([-sa, 0.2, -ca]) : norm([t[0], g.lure.vy > 0.2 && u < 0.3 ? 0.55 : b0.dive * u > 0.5 && g.lure.y < 1.3 ? -0.35 : t[1] * 0.4, t[2]]);
    }
    this.tipWas = [...tip];
    if (pole && out && !gone) { this.bob = watch ? [g.lure.x, -g.lure.y, g.lure.z] : [...lp]; this.bobV = [0, 0, 0]; this.bobSet = true; this.lineLen = Math.min(Math.hypot(...add(tip, this.bob, -1)), pole.line + 0.6); if (watch) { lz = [0, 1, 0]; big = 1; lp = this.bob; } else if (g.phase === 'vlucht') { lz = norm(add(tip, lp, -1)); big = 1.6; } }
    if (!gone) { const eye = this.placeLure(g, cam, lp, lz, big, water, g.phase === 'binnenvissen' ? clamp(g.lure.u + Math.abs(g.lure.vy) * 0.8, 0, 1) : 0); end[0] = eye[0]; end[1] = eye[1]; end[2] = eye[2]; }

    const path: V3[] = pole ? [tip] : [roll, ...eyes];
    if (pole && !gone) {
      // Dobber: hangt aan de lijn, of staat in het water
      let at: V3, up: V3, wet = 0; const f = pole.float;
      if (watch) { const a = f.lean * 1.5, w = 0.004 * Math.sin(time * 1.9 + f.x) + 0.002 * Math.sin(time * 3.3); at = [f.x, w - f.dip, f.z]; up = norm(add([rt[0] * Math.sin(a), Math.cos(a), rt[2] * Math.sin(a)], fwd, 0.1 * Math.sin(a) + 0.03 * Math.sin(time * 1.3))); wet = 1; }
      else { up = norm(add(tip, end, -1)); at = add(end, up, Math.min(pole.deep, 0.75 * Math.hypot(...add(tip, end, -1)))); }
      const k = watch ? 1.9 : 1.35, sx = norm(cross(Math.abs(up[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0], up)), draw = (m: Vao, p: V3, k: number) => { cam(q); q.set('P', ...p); q.set('X', ...sx); q.set('Y', ...cross(up, sx)); q.set('Z', ...up); q.set('S', k, wet, 13, 0); q.set('G', 0, 0, 0, 0); q.set('Q', 0, 0, 0); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); };
      draw(this.floatV, at, k); if (!watch) draw(this.shotV, add(end, up, 0.17), 1.3);
      if (watch) { end[0] = at[0]; end[1] = Math.max(at[1], 0.002); end[2] = at[2]; }
    }
    if (out && !gone) {
      const sag = watch ? 0.55 * (1 - g.rod) : pole ? (g.phase === 'vlucht' ? 0.1 : 0.25 * clamp(1 - g.tension, 0, 1)) : g.phase === 'vlucht' ? 0.9 : 1.1 * Math.pow(clamp(1 - g.tension / 5, 0, 1), 1.5) * clamp(g.reach(obj) / 18, 0.05, 1);
      for (let i = 1; i <= 36; i++) { const t = i / 36, q = add(tip, add(end, tip, -1), t); q[1] -= sag * 4 * t * (1 - t) * 0.5; if (q[1] < 0 && obj.y > 0) q[1] *= 0.75; path.push(q); }
    } else if (!gone) for (let i = 1; i <= 16; i++) { path.push(add(tip, add(end, tip, -1), i / 16)); }
    else path.push([tip[0] + 0.02 * Math.sin(time * 1.4), tip[1] - 0.3, tip[2]]);
    const lv: number[] = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], c = path[i], e = add(c, add(c, a, -1)); // elk uiteinde kent zijn richting
      const A0 = [...a, ...c, -1, 0], A1 = [...a, ...c, 1, 0], C0 = [...c, ...e, -1, 0], C1 = [...c, ...e, 1, 0]; lv.push(...A0, ...A1, ...C0, ...A1, ...C1, ...C0);
    }
    cam(this.p.line); const lw = 1 + 0.6 * this.scaler.scale; this.p.line.set('px', lw / W, lw / H); this.p.line.set('strain', clamp(g.tension / g.strength, 0, 1));
    gl.depthMask(false); gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lv), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, lv.length / 8); gl.depthMask(true);
  }

  /** Tweede camera: op aasdiepte, opzij van de lijn waarlangs het aas binnenkomt. */
  private underwater(g: Game, time: number, w: number, h: number) {
    const gl = this.gl, tall = h > w, o = g.phase === 'aanbeet' ? g.pos : g.lure, at: V3 = [o.x, -o.y, o.z], D = g.reach(o) || 1;
    // R wijst van de visser af, F kijkt er haaks op
    const R: V3 = [(o.x - g.stand.x) / D, 0, (o.z - g.stand.z) / D], F: V3 = [-R[2], 0, R[0]], U: V3 = [0, 1, 0], ky = 1 / Math.tan(tall ? 0.6 : 0.42), kx = (ky * h) / w;
    const rel = (g.pos.x - o.x) * R[0] + (g.pos.z - o.z) * R[2], dist = Math.hypot(g.pos.x - o.x, g.pos.z - o.z), close = dist < 2.2, side = rel < -0.02 ? 1 : -1, flee = g.mood === 'weigert' ? Math.sign(g.pos.vx * R[0] + g.pos.vz * R[2]) || side : side;
    this.uwShift += ((close ? -side * (tall ? 0.2 : 0.36) : tall ? 0.12 : 0.34) - this.uwShift) * 0.06; this.uwYaw += ((flee > 0 ? 0 : Math.PI) - this.uwYaw) * 0.09;
    const near = g.pole ? 0.62 : 1, E = add(add([at[0], Math.min(at[1] + 0.05, -0.06), at[2]], F, (tall ? -1.12 : -0.92) * near), R, this.uwShift * near), base = Math.atan2(R[0], R[2]);
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); p.set('mir', 0); p.set('hdr', 0); };
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.env);
    cam(this.p.uw); this.p.uw.sampler('noi', 1); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (dist < 5 && (!g.pole || g.mood !== 'rust' || g.phase === 'aanbeet')) {
      const L = g.fish.length / 100, sp = Math.hypot(g.pos.vx, g.pos.vy, g.pos.vz), back = -Math.cos(this.uwYaw) * L * (g.phase === 'aanbeet' ? 0.46 : 0.36), lat = (g.pos.x - o.x) * F[0] + (g.pos.z - o.z) * F[2];
      const body = this.product(g.species); cam(this.p.fish); const p = this.p.fish; p.set('kind', KIND[g.species]); p.set('P', ...add(add([at[0], -g.pos.y, at[2]], R, rel + back), F, clamp(lat, -0.4, 3) + 0.05)); p.set('A', L, base + this.uwYaw, clamp(-g.pos.vy * 0.3, -0.5, 0.5), 2);
      p.set('W', this.swim, 0.05 + 0.04 * Math.min(sp, 2), 5); p.set('roll', 0); p.set('show', 0); gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_INT, 0);
    }
    const u = clamp(g.lure.u, 0, 1), tilt = g.lure.vy > 0.2 && u < 0.35 ? (g.bait.id === 'shad' || g.bait.id === 'baarsshad' ? -0.35 : 0.5) : g.bait.id === 'plug' && u > 0.3 ? -0.3 : 0.12;
    const eye = this.placeLure(g, cam, at, g.pole ? [0, 1, 0] : norm([-R[0], tilt, -R[2]]), g.pole ? 1.3 : 1.7, 2, clamp(u + Math.abs(g.lure.vy) * 0.8, 0, 1)), way: V3 = g.pole ? [0, 1, 0] : [-R[0], 0.32, -R[2]], b = add(eye, norm(way), 2.5), lv: number[] = [];
    for (const [p, m] of [[eye, -1], [eye, 1], [b, -1], [eye, 1], [b, 1], [b, -1]] as [V3, number][]) lv.push(...p, ...add(p, way, 0.1), m, 0);
    cam(this.p.line); this.p.line.set('px', 2 / w, 2 / h); this.p.line.set('strain', 0); gl.bindVertexArray(this.line.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.line.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lv), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null);
  }

  /** Molen en lijn op je hengel passen bij wat je gekocht hebt. */
  fit(fine: boolean, strong: boolean) { this.reel = this.good(`molen${fine ? 1 : 0}${strong ? 1 : 0}`, () => reel(fine, strong)); }
  private good(id: string, make: () => Mesh): Vao { let m = this.goods.get(id); if (!m) { m = this.upload(make()); this.goods.set(id, m); } return m; }
  private product(id: Product): Vao {
    switch (id) {
      case 'spinner': case 'lepel': case 'plug': case 'shad': case 'maden': case 'mais': case 'worm': case 'kikker': case 'jerk': case 'brood': case 'baarsshad': case 'swimbait': case 'glide': case 'boilie': case 'tros': return this.lures[id];
      case 'zak': return this.good(id, boilieBag); case 'emmer': return this.good(id, wormPail); case 'karperhengel': return this.good(id, () => castingRod('karper')); case 'meervalhengel': return this.good(id, () => castingRod('meerval'));
      case 'doosje': return this.good(id, maggotBox); case 'broodje': return this.good(id, loaf); case 'lokvoer': return this.good(id, groundbait); case 'elastiek': return this.good(id, elastic); case 'schepnet': return this.good(id, net); case 'bril': return this.good(id, shades);
      case 'blankvoorn': case 'rietvoorn': case 'baars': case 'brasem': case 'karper': case 'meerval': case 'snoekbaars': case 'roofblei': return this.good(id, () => fishMesh(id));
      case 'blik': return this.good('blik', tin); case 'bakje': return this.good('bakje', tub); case 'werphengel': return this.good('werphengel', () => castingRod()); case 'baitcaster': return this.good('baitcaster', baitcastRod); case 'bamboe': return this.good('bamboe', bambooRod); case 'carbon': return this.good('carbon', carbonRod);
      case 'boot': return this.hull; case 'riem': return this.oarV; case 'snoek': return this.fish;
      case 'molen': return this.good('molen11', () => reel(true, true)); case 'lijn': return this.good('lijn', lineSpool); case 'staal': return this.good('staal', leader); case 'anker': return this.good('anker', anchor); default: return this.good('diepte', sounder);
    }
  }
  /** Tekent een product passend in een bol met straal `r` rond `at`. */
  private putProduct(id: Product, cam: (p: Prog) => void, at: V3, r: number, yaw: number, time: number) {
    const gl = this.gl, m = this.product(id), q = POSE[id], a = q.yaw + yaw, c: V3 = [(m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, (m.lo[2] + m.hi[2]) / 2], k = r / halfSize(m);
    const Z: V3 = q.up ? [0, 1, 0] : [Math.sin(a), 0, Math.cos(a)], X0: V3 = [Math.cos(a), 0, -Math.sin(a)], ct = Math.cos(q.tilt), st = Math.sin(q.tilt), X: V3 = [X0[0] * ct, st, X0[2] * ct], Y: V3 = q.up ? cross(Z, X0) : [-X0[0] * st, ct, -X0[2] * st];
    if (q.stand) at = [at[0], ((m.hi[1] - m.lo[1]) / 2) * k + at[1], at[2]];
    if (isFish(id)) { const p = this.p.fish; cam(p); p.set('kind', KIND[id]); p.set('P', ...at); p.set('A', k, a, 0, 0); p.set('W', time * 2, 0.02, 4); p.set('roll', 0); p.set('show', 1); }
    else {
      const p = this.p.prop, cast = id === 'baitcaster', molen = id === 'molen' || id === 'werphengel' || id === 'karperhengel' || id === 'meervalhengel' || cast; cam(p); p.sampler('env', 0); p.set('P', ...add(add(add(at, X, -c[0] * k), Y, -c[1] * k), Z, -c[2] * k)); p.set('X', ...X); p.set('Y', ...Y); p.set('Z', ...Z); p.set('S', k, 0, 0, 0);
      p.set('G', molen ? time * 1.6 : id === 'spinner' || id === 'shad' || id === 'baarsshad' || id === 'swimbait' ? time * 5 : 0, molen ? time * 0.31 : id === 'shad' || id === 'baarsshad' ? 0.5 : id === 'swimbait' ? 0.45 : 0, 0, 0); p.set('Q', cast ? CAST_AXIS : molen ? AXIS : 0, molen && !cast ? CRANK : 0, 0);
    }
    const clear = id === 'plug' || id === 'zak'; if (clear) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); if (clear) gl.disable(gl.BLEND);
  }
  /** De toonbank met één draaiend product. `nx, ny` is waar het product in beeld komt (-1..1). */
  drawShop(id: Product, time: number, dt: number, nx: number, ny: number) {
    const gl = this.gl, sc = this.scaler.scale, W = Math.max(1, Math.round(this.cv.clientWidth * sc)), H = Math.max(1, Math.round(this.cv.clientHeight * sc)); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    this.shine(pack(SCENES[0])); dt = clamp(dt, 0.001, 0.05); if (this.shown !== id) { this.shown = id; this.enter = 0; this.spin = -0.9; this.spinV = 0; }
    this.enter = Math.min(1, this.enter + dt * 2.6); this.spinV *= Math.exp(-2.2 * dt); this.spin += (this.spinV + 0.42) * dt; this.pop = Math.max(0, this.pop - dt * 1.7);
    const q = POSE[id], big = id === 'boot' ? 0.56 : id === 'werphengel' || id === 'baitcaster' || id === 'karperhengel' || id === 'meervalhengel' ? 0.5 : id === 'carbon' ? 0.55 : id === 'blik' || id === 'bakje' || id === 'doosje' || id === 'lokvoer' || id === 'zak' || id === 'emmer' ? 0.38 : id === 'broodje' || id === 'elastiek' || id === 'bril' ? 0.36 : id === 'molen' ? 0.4 : id === 'staal' || id === 'lijn' ? 0.33 : id === 'anker' || id === 'diepte' ? 0.42 : 0.46, m = this.product(id), mid = q.stand ? ((m.hi[1] - m.lo[1]) / 2 / halfSize(m)) * big : 0.33;
    const e = 1 - Math.pow(1 - this.enter, 3), tv = Math.max(0.4, (0.29 * H) / W), E: V3 = [0, 0.66, 2.05], F = norm([nx * tv * (W / H) * 2, mid - ny * tv * 2.15 - E[1], -2.05]), R = norm([F[2], 0, -F[0]]), U = cross(F, R), ky = 1 / tv, kx = (ky * H) / W;
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', time); p.set('mir', 0); p.set('hdr', 0); };
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.env);
    const wave = Math.sin(Math.PI * this.pop), hop = wave * 0.16, r = big * (0.55 + 0.45 * e) * (1 + 0.12 * wave);
    cam(this.pBench); this.pBench.set('blob', big * 0.9, big * 0.42, (q.stand ? 0.72 : 0.42) * e * (1 - hop * 3)); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); this.putProduct(id, cam, [0, (q.stand ? 0.004 : 0.33 + 0.012 * Math.sin(time * 1.5)) + hop + (1 - e) * 0.25, 0], r, this.spin + this.pop * 5, time); gl.bindVertexArray(null);
  }
  /** Productfoto met doorzichtige achtergrond, als adres voor een <img>. */
  photo(id: Product, w: number, h: number): string {
    this.shine(pack(SCENES[0])); const gl = this.gl, N = 3, W = w * N, H = h * N, t = gl.createTexture()!, d = gl.createRenderbuffer()!, f = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    gl.bindTexture(gl.TEXTURE_2D, this.env); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const F = norm([0, -0.16, -1]), R: V3 = [-1, 0, 0], U = cross(F, R), tan = 0.17, E: V3 = [-F[0] * 6, -F[1] * 6, -F[2] * 6], ky = 1 / tan, kx = (ky * H) / W;
    const cam = (p: Prog) => { gl.useProgram(p.p); p.set('E', ...E); p.set('R', ...R); p.set('U', ...U); p.set('F', ...F); p.set('K', kx, ky); p.set('T', 0); p.set('mir', 0); p.set('hdr', 0); };
    // Vul het vak: omtrek langs de camera-assen
    const m = this.product(id), q = POSE[id], dx = m.hi[0] - m.lo[0], dy = m.hi[1] - m.lo[1], dz = m.hi[2] - m.lo[2], cy = Math.abs(Math.cos(q.yaw)), sy = Math.abs(Math.sin(q.yaw)), wide = (cy * dx + sy * (q.up ? dy : dz)) / 2, tall = q.up ? dz / 2 : (dy * Math.cos(q.tilt) + Math.abs(Math.sin(q.tilt)) * dx) / 2 + 0.08 * (cy * dz + sy * dx);
    const k = 0.9 * Math.min(6 / kx / wide, 6 / ky / tall); this.putProduct(id, cam, [0, q.stand ? (-dy / 2) * k : 0, 0], halfSize(m) * k, 0, 0.4);
    const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); gl.deleteRenderbuffer(d); gl.bindVertexArray(null);
    // Verkleinen met gemiddelde, gewogen naar dekking
    const out = document.createElement('canvas'); out.width = w; out.height = h; const x = out.getContext('2d')!, im = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = [0, 0, 0]; let A = 0;
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const s = ((H - 1 - (j * N + b)) * W + i * N + a) * 4, al = px[s + 3]; for (const n of [0, 1, 2]) c[n] += px[s + n] * al; A += al; }
      if (A) { const o = (j * w + i) * 4; for (const n of [0, 1, 2]) im.data[o + n] = c[n] / A; im.data[o + 3] = A / (N * N); }
    }
    x.putImageData(im, 0, 0); return out.toDataURL('image/png');
  }

  /** Tekent het gekozen kunstaas; `z` wijst naar het lijnoog, `act` is hoe hard het werkt (0..1). */
  private placeLure(g: Game, cam: (p: Prog) => void, at: V3, z: V3, scale: number, water: number, act: number): V3 {
    const gl = this.gl, id = g.bait.id, show = g.phase === 'klaar', a = this.lureSpin;
    // Eigen actie: lepel schommelt om zijn as, plug slingert, spinner en shad blijven rustig
    const roll = show ? (g.pole ? a * 0.35 : a * 1.1) : id === 'lepel' ? 1.25 * Math.sin(a * 0.55) * act : id === 'plug' ? 0.35 * Math.sin(a * 0.9) * act : 0;
    const wob = id === 'plug' && !show ? 0.28 * act * Math.sin(a * 0.9 + 1) : 0;
    if (id === 'glide' && !show) { const q = Math.sin(a * 0.22), x0 = norm(cross([0, 1, 0], z)); at = add(at, x0, 0.16 * q * act * Math.min(scale, 1.5)); z = norm(add(z, x0, 0.62 * act * Math.cos(a * 0.22))); } // breed zwenken
    let x = norm(cross(Math.abs(z[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0], z)); let y = cross(z, x);
    z = norm(add(z, x, wob)); x = norm(cross(y, z));
    const c = Math.cos(roll), s = Math.sin(roll), X: V3 = add([x[0] * c, x[1] * c, x[2] * c], y, s), Y: V3 = add([y[0] * c, y[1] * c, y[2] * c], x, -s);
    cam(this.p.prop); const p = this.p.prop; p.sampler('env', 0); p.set('P', ...at); p.set('X', ...X); p.set('Y', ...Y); p.set('Z', ...z); p.set('S', scale, water, 0, 0);
    if (g.pole) p.set('G', 0, 0, 0, 0); else p.set('G', id === 'shad' || id === 'baarsshad' ? a * 0.9 : id === 'swimbait' ? a * 0.5 : a, id === 'swimbait' ? 0.25 + act : 0.35 + 0.65 * act, 0, 0); p.set('Q', 0, 0, 0);
    gl.bindVertexArray(this.lures[id].vao); gl.drawElements(gl.TRIANGLES, this.lures[id].n, gl.UNSIGNED_INT, 0);
    const [ty, tz] = TIE[id]; return add(add(at, Y, ty * scale), z, tz * scale);
  }
}
