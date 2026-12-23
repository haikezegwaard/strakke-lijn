/**
 * Rondkijken door te slepen. Vóór de worp draait je hele lichaam mee en richt je dus ook de hengel;
 * tijdens varen, inhalen en drillen draait alleen je hoofd en kijk je daarna vanzelf weer terug.
 */
import { clamp } from '../sim/rng.ts';
export const UP = 0.55, DOWN = -0.85;
export class Gaze {
  /** Hoofd ten opzichte van het lichaam. */
  yaw = 0; pitch = 0;
  private vx = 0; private vy = 0; private idle = 0; private held = false;
  /** Geeft terug hoeveel het lichaam moet draaien. */
  drag(dx: number, dy: number, dt: number, body: boolean): number {
    this.held = true; this.idle = 0; const k = Math.min(1, dt * 25);
    this.vx += (dx / Math.max(dt, 0.004) - this.vx) * k; this.vy += (dy / Math.max(dt, 0.004) - this.vy) * k;
    return this.move(dx, dy, body);
  }
  release(paused: boolean) { this.held = false; if (paused) this.vx = this.vy = 0; }
  private move(dx: number, dy: number, body: boolean): number {
    this.pitch = clamp(this.pitch + dy, DOWN, UP);
    if (body) return dx;
    this.yaw = Math.atan2(Math.sin(this.yaw + dx), Math.cos(this.yaw + dx)); return 0;
  }
  /** `busy`: er gebeurt iets waar je naar wilt kijken, dus na even stilstaan terugkijken. */
  step(dt: number, body: boolean, busy: boolean, now = false): number {
    let turn = 0;
    if (!this.held) {
      const f = Math.exp(-5 * dt); this.vx *= f; this.vy *= f;
      if (Math.hypot(this.vx, this.vy) > 0.02) turn = this.move(this.vx * dt, this.vy * dt, body); else this.idle += dt;
      if (now || (busy && this.idle > 1.6)) { const k = Math.exp(-(now ? 5 : 2.4) * dt); this.yaw *= k; this.pitch *= k; }
    }
    // Van varen naar vissen: het lichaam neemt de kijkrichting van het hoofd over
    if (body && this.yaw !== 0) { turn += this.yaw; this.yaw = 0; }
    return turn;
  }
  reset() { this.yaw = this.pitch = this.vx = this.vy = 0; this.held = false; }
}
