/** Eenvoudig zijaanzicht om de simulatie te beoordelen; niet het uiteindelijke beeld. */
import { WEEDS, bottom, type Game } from '../sim/game.ts';
import { clamp } from '../sim/rng.ts';

let cam = 0;
const rings: { x: number; t: number; s: number }[] = [];
export const ring = (x: number, s: number) => { rings.push({ x, t: 0, s }); };
export const resetCamera = () => { cam = 0; rings.length = 0; };

export function draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, time: number, dt: number) {
  const span = clamp(w / 52, 7.5, 20), k = w / span;
  const surf = Math.max(h * 0.32, 100), v = (h - surf - 64) / 3.25;
  const onLine = g.phase === 'dril' || g.phase === 'einde' || g.phase === 'aanbeet';
  const f = onLine ? g.pos : g.lure;
  const want = clamp(f.x - span * 0.62, -1.6, 44 - span + 2);
  cam = g.phase === 'klaar' ? -1.6 : cam + (want - cam) * Math.min(1, 4 * dt);
  const X = (x: number) => (x - cam) * k, Y = (y: number) => surf + y * (y < 0 ? k : v);

  // Lucht en overkant
  let gr = c.createLinearGradient(0, 0, 0, surf);
  gr.addColorStop(0, '#9fc3c9'); gr.addColorStop(1, '#f6d9ae');
  c.fillStyle = gr; c.fillRect(0, 0, w, surf);
  const far = (base: number, amp: number, par: number, col: string) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, surf);
    for (let i = 0; i <= w + 8; i += 8) {
      const q = i / 46 + cam * par;
      c.lineTo(i, surf - base - amp * (Math.sin(q) + 0.6 * Math.sin(q * 2.3 + 1) + 0.3 * Math.sin(q * 5.1)));
    }
    c.lineTo(w, surf); c.fill();
  };
  far(20, 7, 0.12, '#b3b795'); far(9, 4, 0.3, '#75886a');

  // Water en bodem
  gr = c.createLinearGradient(0, surf, 0, h);
  gr.addColorStop(0, '#7d9a7c'); gr.addColorStop(0.12, '#4f7664'); gr.addColorStop(1, '#17332e');
  c.fillStyle = gr; c.fillRect(0, surf, w, h - surf);
  c.fillStyle = 'rgba(246,222,170,.07)';
  for (let i = 0; i < 6; i++) {
    const x = ((i * 97 - cam * k * 0.6 + Math.sin(time * 0.3 + i) * 12) % (w + 160) + w + 160) % (w + 160) - 80;
    c.beginPath(); c.moveTo(x, surf); c.lineTo(x + 26, surf); c.lineTo(x - 30, h); c.lineTo(x - 90, h); c.fill();
  }
  c.fillStyle = '#2c2a1f'; c.beginPath(); c.moveTo(0, h);
  for (let i = 0; i <= w + 10; i += 10) {
    const x = i / k + cam;
    c.lineTo(i, x < 0 ? Y(0) - 16 - Math.min(-x, 1) * 14 : Y(bottom(x) * Math.min(1, x / 0.8)) + 2 * Math.sin(x * 3));
  }
  c.lineTo(w, h); c.fill();

  const plants = (from: number, to: number, step: number, height: number, col: string, z: number) => {
    c.strokeStyle = col; c.lineCap = 'round';
    for (let x = from; x <= to; x += step) {
      const px = X(x), r = Math.sin(x * 127.1 + z) * 0.5 + 0.5;
      if (px < -30 || px > w + 30) continue;
      const y0 = Y(bottom(x)), y1 = Y(bottom(x) - height * (0.6 + 0.5 * r)), sway = 7 * Math.sin(time * 0.9 + x * 1.7);
      c.lineWidth = 2 + 2.5 * r; c.beginPath(); c.moveTo(px, y0);
      c.quadraticCurveTo(px + 9 * (r - 0.5), (y0 + y1) / 2, px + sway, y1); c.stroke();
    }
  };
  plants(WEEDS.from, WEEDS.to, 0.23, WEEDS.height, '#28513a', 0);
  drawPike(c, X(g.pos.x), Y(g.pos.y), (g.fish.length / 100) * k * 1.7, g, time);
  plants(WEEDS.from + 0.1, WEEDS.to, 0.37, WEEDS.height * 0.8, '#3f7048', 4);

  // Riet op de eigen oever
  c.strokeStyle = '#54683a'; c.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const x = X(-1.7 + i * 0.13), r = Math.sin(i * 91.7) * 0.5 + 0.5; if (x > w) break;
    c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, surf + 6);
    c.quadraticCurveTo(x, surf - 30, x + 6 + 5 * Math.sin(time + i), surf - 42 - 34 * r); c.stroke();
  }

  // Hengel staat vast in beeld, zodat de buiging altijd zichtbaar is
  const bx = -8, by = surf - 6, len = Math.min(w * 0.36, 210), ang = 0.12 + 1.02 * g.rod;
  const bend = clamp(g.bend() / 1.32, 0, 1);
  const tx = bx + len * Math.cos(ang) + len * 0.34 * bend * Math.sin(ang);
  const ty = by - len * Math.sin(ang) * (1 - 0.5 * bend) + len * 0.1 * bend;
  c.strokeStyle = '#2a211a'; c.lineCap = 'round';
  const cx = bx + len * 0.55 * Math.cos(ang), cy = by - len * 0.62 * Math.sin(ang);
  for (const [lw, a, b] of [[7, 0, 0.35], [4, 0.3, 0.7], [2.2, 0.65, 1]] as const) {
    c.lineWidth = lw; c.beginPath();
    for (let i = 0; i <= 8; i++) {
      const q = a + ((b - a) * i) / 8, u = 1 - q;
      const px = u * u * bx + 2 * u * q * cx + q * q * tx, py = u * u * by + 2 * u * q * cy + q * q * ty;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.stroke();
  }

  // Lijn en spinner
  if (g.phase !== 'klaar' && !(g.phase === 'einde' && g.result?.cause !== 'geland')) {
    const mouth = onLine ? { x: X(f.x) + g.facing * (g.fish.length / 100) * k * 0.85, y: Y(f.y) } : { x: X(f.x), y: Y(f.y) };
    const strain = clamp(g.tension / g.strength, 0, 1), sag = g.phase === 'vlucht' ? 24 : 46 * Math.pow(clamp(1 - g.tension / 5, 0, 1), 2);
    c.strokeStyle = strain > 0.6 ? '#ff7a2f' : 'rgba(250,246,228,.9)'; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo((tx + mouth.x) / 2, (ty + mouth.y) / 2 + sag, mouth.x, mouth.y); c.stroke();
    if (!onLine) {
      c.fillStyle = '#f4d36b'; const s = Math.abs(Math.cos(time * 22 * Math.min(1, Math.abs(g.lure.vx)))) * 4 + 1.5;
      c.beginPath(); c.ellipse(mouth.x, mouth.y, 6, s, 0, 0, 7); c.fill();
      c.fillStyle = '#c4391d'; c.beginPath(); c.arc(mouth.x + 8, mouth.y, 3, 0, 7); c.fill();
    }
  }

  // Oppervlak en kringen
  c.strokeStyle = 'rgba(255,240,208,.65)'; c.lineWidth = 1.5; c.beginPath();
  for (let i = Math.max(0, X(0)); i <= w; i += 6) c.lineTo(i, surf + 1.4 * Math.sin(i / 17 + time * 1.6));
  c.stroke();
  for (const r of rings) {
    r.t += dt; const a = 1 - r.t / 1.8; if (a <= 0) continue;
    c.strokeStyle = `rgba(255,248,226,${a})`; c.lineWidth = 2;
    for (const q of [1, 0.55]) { c.beginPath(); c.ellipse(X(r.x), surf + 2, (8 + 48 * r.t) * r.s * q, (2 + 7 * r.t) * r.s * q, 0, 0, 7); c.stroke(); }
    if (r.t < 0.5) { c.fillStyle = `rgba(255,250,235,${a})`; for (let i = -3; i <= 3; i++) { const u = r.t * 2; c.beginPath(); c.arc(X(r.x) + i * 9 * u * r.s, surf - (46 - 7 * i * i / 2) * r.s * u * (1.1 - u), 2.4 * r.s, 0, 7); c.fill(); } }
  }
  while (rings[0] && rings[0].t > 1.8) rings.shift();
}

function drawPike(c: CanvasRenderingContext2D, x: number, y: number, L: number, g: Game, time: number) {
  const { vx, vy } = g.pos, sp = Math.hypot(vx, vy);
  const shake = g.phase === 'dril' && g.move === 'kopschudden';
  const amp = L * (shake ? 0.1 : 0.018 + 0.035 * clamp(sp / 3, 0, 1)), fr = shake ? 20 : 3 + 7 * Math.min(sp, 3);
  c.save(); c.translate(x, y); c.scale(g.facing, 1);
  c.rotate(clamp(Math.atan2(vy, Math.abs(vx) + 0.5), -1, 1) * 0.7);
  const wave = (q: number) => amp * Math.sin(time * fr - q * 5) * (shake ? 1 - 0.6 * q : 0.15 + q * q);
  const P = (q: number): [number, number] => [L * (0.5 - q), wave(q)];
  // Halve hoogte langs het lijf: platte snuit, lang lijf, smalle staartwortel
  const prof: [number, number, number][] = [[0, 0.004, 0.012], [0.05, 0.016, 0.02], [0.13, 0.032, 0.034], [0.25, 0.062, 0.058], [0.45, 0.074, 0.078], [0.65, 0.07, 0.07], [0.78, 0.048, 0.044], [0.88, 0.026, 0.025], [0.92, 0.024, 0.024]];
  const fin = (q0: number, q1: number, side: number, r: number) => {
    const [ax, ay] = P(q0), [bx, by] = P(q1);
    c.beginPath(); c.moveTo(ax, ay + side * L * 0.045);
    c.quadraticCurveTo(ax - L * 0.02, ay + side * L * (0.05 + r), bx, by + side * L * (0.04 + r));
    c.lineTo(bx + L * 0.01, by + side * L * 0.03); c.fill();
  };
  c.fillStyle = '#8c5a33'; fin(0.68, 0.84, -1, 0.075); fin(0.7, 0.84, 1, 0.065); fin(0.48, 0.55, 1, 0.045); fin(0.26, 0.33, 1, 0.045);
  const [tx, ty] = P(0.91), flick = wave(1.05);
  c.beginPath(); c.moveTo(tx, ty - L * 0.022); c.lineTo(tx - L * 0.12, flick - L * 0.085); c.quadraticCurveTo(tx - L * 0.07, flick, tx - L * 0.12, flick + L * 0.085); c.lineTo(tx, ty + L * 0.022); c.fill();
  const gr = c.createLinearGradient(0, -L * 0.08, 0, L * 0.08);
  gr.addColorStop(0, '#37472a'); gr.addColorStop(0.55, '#7d8a45'); gr.addColorStop(1, '#e6dfb4');
  c.fillStyle = gr; c.beginPath();
  prof.forEach(([q, a], i) => { const [px, py] = P(q); if (i) c.lineTo(px, py - L * a); else c.moveTo(px, py - L * a); });
  [...prof].reverse().forEach(([q, , b]) => { const [px, py] = P(q); c.lineTo(px, py + L * b); });
  c.closePath(); c.lineJoin = 'round'; c.fill();
  c.fillStyle = 'rgba(236,228,164,.75)';
  for (let i = 0; i < 26; i++) {
    const q = 0.27 + (i % 13) * 0.046 + (i > 12 ? 0.022 : 0), [px, py] = P(q);
    c.beginPath(); c.ellipse(px, py + L * (i > 12 ? 0.018 : -0.022), L * 0.013, L * 0.006, 0, 0, 7); c.fill();
  }
  const [ex, ey] = P(0.115);
  c.fillStyle = '#f0c64a'; c.beginPath(); c.arc(ex, ey - L * 0.014, L * 0.011, 0, 7); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(ex, ey - L * 0.014, L * 0.0055, 0, 7); c.fill();
  c.strokeStyle = '#2b341f'; c.lineWidth = 1; c.beginPath(); c.moveTo(...P(0)); c.lineTo(ex, ey + L * 0.012); c.stroke();
  c.restore();
}
