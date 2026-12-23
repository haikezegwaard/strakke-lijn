import type { WhiteId } from './white.ts';
/** Visstekken: vorm van het water, planten, diepte en hoe het eruitziet. Vorm staat dubbel: voor de simulatie en als GLSL. */
export type PlaceId = 'plas' | 'ven' | 'vaart' | 'meer';
type V4 = [number, number, number, number]; type V3 = [number, number, number];
export interface Place {
  id: PlaceId; name: string;
  /** Vanaf welk level je hem ontdekt, en wat er zwemt. */
  level: number; about: string;
  /** Hoeveel vaker een grote vis langskomt (0..1), en aaslust per witvissoort. */
  boost: number; fish: Record<WhiteId, number>;
  /** Afstand tot de oever, positief in het water. */
  shore: (x: number, z: number) => number; glsl: string;
  weeds: V3[]; shapes: V4[];
  /** Diepte: grootste diepte, en na hoeveel meter uit de kant je die bereikt. */
  deep: number; slope: number;
  /** Zo ver sta je in het water: 0 = op de kant, meer = op een steiger. */
  pier: number;
  /** Water: eigen kleur, uitdoving per kleur, en hoe hoog de golfjes gaan. */
  body: V3; clear: V3; wave: number;
  /** Bodem op de kant, donker en licht. */
  ground: [V3, V3];
  /** Verre horizon: dichtheid van bomen, aandeel naaldbomen, hoogte van de bosrand, kerktoren. */
  far: V4;
  /** Riet: langs de oever (0..1) en naast je voeten; gras om je heen. */
  reed: number; near: boolean; grass: boolean;
}
const round = (r: (a: number) => number) => (x: number, z: number) => (r(Math.atan2(z, x)) - Math.hypot(x, z)) * 0.93;
export const PLACES: Place[] = [
  {
    id: 'plas', name: 'Polderplas', level: 0, about: 'Van alles wat', boost: 0, fish: { blankvoorn: 1, rietvoorn: 1, baars: 1, brasem: 1 },
    shore: round(a => 40 + 5 * Math.sin(2 * a + 0.6) + 3 * Math.sin(3 * a + 2) + 1.6 * Math.sin(5 * a + 1)),
    glsl: 'float a=atan(p.y,p.x); return (40.+5.*sin(2.*a+.6)+3.*sin(3.*a+2.)+1.6*sin(5.*a+1.)-length(p))*.93;',
    weeds: [[-2, -14, 6.5], [20, -19, 6], [-25, -13, 6], [-27, 10, 7], [-8, 27, 6.5], [18, 23, 5.5], [32, 3, 6], [6, 6, 4]], shapes: [[6, 6, 7, -1.5], [-14, -2, 9, 1.3], [16, 4, 8, 1.1], [-2, -14, 8, -0.5]],
    deep: 2.8, slope: 13, pier: 0, body: [0.03, 0.04, 0.02], clear: [1.05, 0.72, 1.25], wave: 1, ground: [[0.055, 0.075, 0.022], [0.16, 0.155, 0.05]], far: [1, 0, 1, 0], reed: 1, near: true, grass: true,
  },
  {
    id: 'ven', name: 'Bosven', level: 1, about: 'Baars, rietvoorn en stevige snoek', boost: 0.35, fish: { blankvoorn: 0.7, rietvoorn: 1.4, baars: 1.7, brasem: 0.3 },
    shore: round(a => 28 + 3.4 * Math.sin(2 * a + 1.1) + 2.1 * Math.sin(3 * a + 0.5) + 1.1 * Math.sin(7 * a)),
    glsl: 'float a=atan(p.y,p.x); return (28.+3.4*sin(2.*a+1.1)+2.1*sin(3.*a+.5)+1.1*sin(7.*a)-length(p))*.93;',
    weeds: [[-9, -13, 5], [12, -12, 4.5], [-17, 2, 5.5], [15, 9, 5.5], [-6, 17, 6], [3, 0, 3.5]], shapes: [[-3, -6, 6, 0.9], [9, 2, 6, 0.8], [3, 0, 5, -0.7]],
    deep: 2.5, slope: 9, pier: 0, body: [0.021, 0.0165, 0.0085], clear: [0.75, 1.05, 1.9], wave: 0.42, ground: [[0.06, 0.044, 0.024], [0.15, 0.105, 0.055]], far: [1.35, 1, 1.5, 0], reed: 0.13, near: false, grass: true,
  },
  {
    id: 'vaart', name: 'Poldervaart', level: 0, about: 'Veel blankvoorn en brasem', boost: 0.1, fish: { blankvoorn: 1.4, rietvoorn: 0.8, baars: 0.7, brasem: 1.5 },
    shore: (x, z) => Math.min(14 + 0.9 * Math.sin(0.07 * x) + 0.45 * Math.sin(0.19 * x + 1) - Math.abs(z), 96 - Math.abs(x)),
    glsl: 'return min(14.+.9*sin(.07*p.x)+.45*sin(.19*p.x+1.)-abs(p.y),96.-abs(p.x));',
    weeds: [[-13, -7, 4.5], [11, 5, 5], [-27, 5, 5], [29, -6, 5], [-1, 8, 4], [46, 5, 5], [-45, -6, 5]], shapes: [[0, -3, 7, 0.4], [18, 0, 8, 0.5], [-20, 0, 8, 0.4]],
    deep: 1.75, slope: 5, pier: 0, body: [0.043, 0.05, 0.024], clear: [1.6, 1.15, 1.75], wave: 0.7, ground: [[0.055, 0.088, 0.02], [0.165, 0.185, 0.048]], far: [0.3, 0, 0.42, 1], reed: 0.36, near: true, grass: true,
  },
  {
    id: 'meer', name: 'Groot meer', level: 2, about: 'Grote brasem en metersnoek', boost: 0.7, fish: { blankvoorn: 1, rietvoorn: 0.5, baars: 1.3, brasem: 1.8 },
    shore: round(a => 80 + 9 * Math.sin(2 * a + 2) + 5 * Math.sin(3 * a + 1) + 2 * Math.sin(8 * a)),
    glsl: 'float a=atan(p.y,p.x); return (80.+9.*sin(2.*a+2.)+5.*sin(3.*a+1.)+2.*sin(8.*a)-length(p))*.93;',
    weeds: [[-13, -58, 6], [15, -55, 6.5], [-30, -40, 8], [30, -36, 7], [2, -34, 5], [-8, -10, 7], [40, 10, 8], [-45, 15, 8]], shapes: [[0, -50, 9, 0.6], [2, -34, 8, -1.2], [-20, -25, 12, 0.9], [20, -20, 12, 1]],
    deep: 3.4, slope: 18, pier: 4.6, body: [0.02, 0.037, 0.034], clear: [0.85, 0.5, 0.68], wave: 1.4, ground: [[0.055, 0.075, 0.025], [0.16, 0.15, 0.055]], far: [0.8, 0.15, 0.8, 0], reed: 0.85, near: false, grass: false,
  },
];
