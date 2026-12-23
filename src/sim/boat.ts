/** Polyester roeiboot: roeien, driften, anker en trekkracht van de lijn. */
import { shore } from './pond.ts';
import { clamp } from './rng.ts';

export interface Helm { left: boolean; right: boolean; ahead: boolean }
const MASS = 235, INERTIA = 170, STROKE = 1.7;
export class Boat {
  x: number; z: number; yaw: number; vx = 0; vz = 0; spin = 0;
  anchor: { x: number; z: number } | null = null;
  /** Fase van de slag 0..1 per riem; onder 0,45 zit het blad in het water. */
  oar = [0.75, 0.75];
  time = 0;
  constructor(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; }
  get speed() { return Math.hypot(this.vx, this.vz); }

  step(dt: number, helm: Helm, pullX = 0, pullZ = 0) {
    this.time += dt;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // Links sturen: de rechterriem trekt; de linkerriem houdt tegen
    const work = [helm.ahead || helm.right, helm.ahead || helm.left], back = [helm.left && !helm.ahead, helm.right && !helm.ahead];
    let ahead = 0, turn = 0;
    for (const i of [0, 1]) {
      const on = work[i] || back[i], p = this.oar[i];
      if (on || p < 0.45 || p > 0.8 || p < 0.7) this.oar[i] = (p + dt / STROKE) % 1;
      const f = on && this.oar[i] < 0.45 ? 128 * Math.sin((this.oar[i] / 0.45) * Math.PI) * (work[i] ? 1 : -0.55) : 0;
      ahead += f; turn += f * 0.95 * (i ? -1 : 1);
    }
    const along = this.vx * s + this.vz * c, side = this.vx * c - this.vz * s;
    // Lichte zuidwestenwind met vlagen
    const gust = 0.75 + 0.35 * Math.sin(this.time * 0.13) + 0.2 * Math.sin(this.time * 0.37 + 1), wx = 0.8 * gust, wz = 0.6 * gust;
    const fa = ahead + 6 * (wx * s + wz * c) - along * 26 - along * Math.abs(along) * 34 + pullX * s + pullZ * c;
    const fs = 26 * (wx * c - wz * s) - side * 230 - side * Math.abs(side) * 260 + pullX * c - pullZ * s;
    let ax = (fa * s + fs * c) / MASS, az = (fa * c - fs * s) / MASS;
    // Trekkracht grijpt aan bij de visser, net voor het midden; wind duwt de boeg weg
    turn += (pullX * c - pullZ * s) * 0.35 + 5 * (wx * c - wz * s) - this.spin * 210;
    if (this.anchor) {
      const dx = this.anchor.x - this.x, dz = this.anchor.z - this.z, d = Math.hypot(dx, dz), k = Math.max(0, d - 0.9) * 0.5;
      if (d > 0) { ax += (dx / d) * k - this.vx * 0.5; az += (dz / d) * k - this.vz * 0.5; }
    }
    const e = 0.5, d0 = shore(this.x, this.z);
    if (d0 < 2.4) { const gx = shore(this.x + e, this.z) - d0, gz = shore(this.x, this.z + e) - d0, l = Math.hypot(gx, gz) || 1, k = clamp(2.4 - d0, 0, 1.5) * 2.4; ax += (gx / l) * k - this.vx * 1.4; az += (gz / l) * k - this.vz * 1.4; }
    this.vx += ax * dt; this.vz += az * dt; this.spin += (turn / INERTIA) * dt;
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.spin * dt;
  }
}
