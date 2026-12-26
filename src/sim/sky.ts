/** Invloed van het weer op de vis. De gouden ochtend is 1; de rest zijn startwaarden, gebaseerd op vuistregels van vissers. */
import type { SpeciesId, WhiteId } from './white.ts';
export type SkyId = 'goud' | 'mist' | 'zon' | 'wolken' | 'grijs' | 'regen' | 'avond' | 'schemer';
export interface Feed { /** Aaslust per soort. */ bite: Record<SpeciesId, number>; /** Hoe dicht grote vis bij de kant durft te komen (0..1). */ bold: number; /** Kort advies voor de snoekvisser. */ cast: string }
export const FEED: Record<SkyId, Feed> = {
  goud: { bite: { snoek: 1, blankvoorn: 1, rietvoorn: 1, baars: 1, brasem: 1, karper: 1, meerval: 0.8, snoekbaars: 0.9, roofblei: 1.2 }, bold: 0, cast: 'De snoek jaagt rustig' },
  mist: { bite: { snoek: 1.1, blankvoorn: 1.1, rietvoorn: 0.8, baars: 0.7, brasem: 1.4, karper: 1.2, meerval: 0.8, snoekbaars: 1.3, roofblei: 0.5 }, bold: 0.4, cast: 'De snoek is minder schuw' },
  zon: { bite: { snoek: 0.6, blankvoorn: 0.8, rietvoorn: 1.7, baars: 1, brasem: 0.4, karper: 1.1, meerval: 0.5, snoekbaars: 0.35, roofblei: 1.5 }, bold: 0, cast: 'De snoek is lui: vis langzaam bij de planten' },
  wolken: { bite: { snoek: 1.2, blankvoorn: 1, rietvoorn: 0.9, baars: 1.4, brasem: 1, karper: 1, meerval: 0.8, snoekbaars: 0.9, roofblei: 1.1 }, bold: 0.1, cast: 'De snoek is actief' },
  grijs: { bite: { snoek: 1.4, blankvoorn: 1.2, rietvoorn: 0.7, baars: 0.9, brasem: 1.1, karper: 0.9, meerval: 1, snoekbaars: 1.3, roofblei: 0.8 }, bold: 0.2, cast: 'Echt snoekweer' },
  regen: { bite: { snoek: 1.2, blankvoorn: 1.3, rietvoorn: 0.5, baars: 0.8, brasem: 1.5, karper: 1.2, meerval: 1.3, snoekbaars: 1.2, roofblei: 0.7 }, bold: 0.5, cast: 'De snoek is actief' },
  avond: { bite: { snoek: 1.3, blankvoorn: 1, rietvoorn: 1.3, baars: 1.5, brasem: 1.3, karper: 1.3, meerval: 1.5, snoekbaars: 1.6, roofblei: 1.1 }, bold: 0.6, cast: 'De snoek jaagt voor het donker wordt' },
  schemer: { bite: { snoek: 0.65, blankvoorn: 0.7, rietvoorn: 0.5, baars: 0.15, brasem: 2.3, karper: 1.4, meerval: 1.9, snoekbaars: 2, roofblei: 0.3 }, bold: 1, cast: 'Nu wordt de snoekbaars wakker' },
};
/** Advies voor de stok: de soort die het bij dit weer op deze stek het best doet. */
export function poleTip(sky: SkyId, fish: Record<WhiteId, number>): string {
  const [best, second] = (Object.keys(fish) as WhiteId[]).map(id => ({ id, n: fish[id] * FEED[sky].bite[id] })).sort((a, b) => b.n - a.n); if (best.n < 0.8) return 'Het is stil: weinig beet';
  if (best.n < second.n * 1.05) return 'Van alles bijt';
  return { blankvoorn: 'Blankvoorn bijt goed, net boven de bodem', rietvoorn: 'Rietvoorn zwemt hoog in het water', baars: 'Baars is op jacht: probeer wormen', brasem: FEED[sky].bold > 0.8 ? 'Grote brasem komt naar de kant' : 'Brasem zoekt de bodem af' }[best.id];
}
