/** Scorebord met andere spelers. Zonder instellingen in `scorebord.json` bestaat het bord niet; zonder verbinding speel je gewoon door. */
import { slot } from './who.ts';
import type { Career } from '../sim/career.ts';

export type BoardId = 'xp' | 'snoek' | 'brasem' | 'baars' | 'blankvoorn' | 'rietvoorn';
export const BOARDS: { id: BoardId; name: string }[] = [{ id: 'xp', name: 'Punten' }, { id: 'snoek', name: 'Snoek' }, { id: 'brasem', name: 'Brasem' }, { id: 'baars', name: 'Baars' }, { id: 'blankvoorn', name: 'Blankvoorn' }, { id: 'rietvoorn', name: 'Rietvoorn' }];
export interface Row { rank: number; name: string; score: number; me: boolean }
interface Me { id: string; key: string; on: boolean }
const KEY = slot('strakke-bord');
let url = '', apikey = '', me: Me | null = null, sent = '', timer = 0;

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
/** Willekeurig nummer in de vorm van een uuid; werkt ook zonder https. */
const uuid = () => { const h = hex(16); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`; };
try { const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Me | null; if (m && typeof m.id === 'string' && typeof m.key === 'string') me = { id: m.id, key: m.key, on: !!m.on }; } catch { /* geen bord */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* alleen deze sessie */ } };

export const boardOpen = () => !!url;
export const joined = () => !!me?.on;
/** Leest waar het bord staat. Alleen een https-adres telt. */
export async function connect(): Promise<boolean> {
  if (!location.protocol.startsWith('http')) return false;
  try { const c = await (await fetch('scorebord.json', { cache: 'no-cache' })).json() as { url?: unknown; key?: unknown }; if (typeof c.url === 'string' && /^https:\/\//.test(c.url) && typeof c.key === 'string' && c.key) { url = c.url.replace(/\/+$/, ''); apikey = c.key; } } catch { /* geen bord */ }
  return !!url;
}
async function call<T>(fn: string, body: object): Promise<T> {
  const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`scorebord ${r.status}`); return await r.json() as T;
}
const scoreOf = (c: Career) => ({ xp: Math.floor(c.xp), total: c.total, ...Object.fromEntries(BOARDS.slice(1).map(b => [b.id, Math.round(c.top[b.id as 'snoek'] ?? 0)])) });
async function send(c: Career) { if (!me) return false; const s = JSON.stringify([c.name.trim(), scoreOf(c)]); if (s === sent) return true; const ok = await call<boolean>('submit_score', { p_id: me.id, p_key: me.key, p_name: c.name.trim(), p_score: scoreOf(c) }); if (ok) sent = s; return ok; }
export async function join(c: Career): Promise<boolean> { me ??= { id: uuid(), key: hex(24), on: false }; const ok = await send(c); if (ok) { me.on = true; save(); } return ok; }
export async function leave(): Promise<boolean> { if (!me) return true; const ok = await call<boolean>('remove_score', { p_id: me.id, p_key: me.key }); if (ok) { me = null; sent = ''; save(); } return ok; }
/** Geeft de stand door, hooguit eens per twintig seconden. */
export function report(c: Career) { if (!url || !me?.on || !c.name.trim()) return; clearTimeout(timer); timer = setTimeout(() => { send(c).catch(() => { /* volgende keer weer */ }); }, 20000) as unknown as number; }
export async function top(board: BoardId, c: Career): Promise<Row[]> {
  if (me?.on) await send(c).catch(() => false);
  const rows = await call<unknown>('top_scores', { p_board: board, p_id: me?.id ?? null, p_key: me?.key ?? null }); if (!Array.isArray(rows)) throw new Error('scorebord');
  return rows.map(r => ({ rank: Number(r.rank), name: String(r.name).slice(0, 20), score: Number(r.score), me: !!r.me }));
}
