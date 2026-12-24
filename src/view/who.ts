/** Wie speelt er? Elke speler op dit toestel heeft zijn eigen stand, sfeer en plek op het scorebord. De eerste speler houdt de oude namen zonder achtervoegsel. */
const NOW = 'strakke-wie', ALL = 'strakke-spelers';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const ok = (x: unknown): x is string => typeof x === 'string' && /^[0-9]{0,3}$/.test(x);
export const players = (): string[] => { try { const l = JSON.parse(read(ALL) ?? '[""]') as unknown[]; const a = l.filter(ok); return a.includes('') ? a : ['', ...a]; } catch { return ['']; } };
export const who = ((): string => { const w = read(NOW) ?? ''; return players().includes(w) ? w : ''; })();
/** Bewaarplaats voor deze speler. */
export const slot = (key: string, id = who) => (id ? `${key}:${id}` : key);
export const nameAt = (id: string, i: number): string => { try { return String((JSON.parse(read(slot('strakke-lijn', id)) ?? '{}') as { name?: unknown }).name ?? '').trim().slice(0, 20) || `Speler ${i + 1}`; } catch { return `Speler ${i + 1}`; } };
export const MOST = 6;
/** Wisselt van speler; het spel start daarna opnieuw op met zijn stand. */
export function become(id: string) { try { localStorage.setItem(NOW, id); sessionStorage.setItem('strakke-open', 'profiel'); location.reload(); } catch { /* geen opslag: één speler */ } }
export function join() { const l = players(); if (l.length >= MOST) return; const id = String(Math.max(1, ...l.map(Number)) + 1); try { localStorage.setItem(ALL, JSON.stringify([...l, id])); } catch { return; } become(id); }
export const justSwitched = () => { try { const v = sessionStorage.getItem('strakke-open'); sessionStorage.removeItem('strakke-open'); return v === 'profiel'; } catch { return false; } };
