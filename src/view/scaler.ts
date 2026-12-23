/**
 * Verlaagt de resolutie alleen als dat aantoonbaar helpt. iOS kan een pagina vast op 30 beelden
 * per seconde zetten; dan verandert een lagere resolutie niets en gaat de scherpte terug.
 */
export class Scaler {
  scale: number;
  private readonly min: number;
  private sum = 0; private n = 0; private skip = 30;
  private before = 0; private prev = 0; private cap = 0;
  constructor(start: number, min = 1) { this.scale = start; this.min = Math.min(min, start); this.prev = start; }
  frame(dt: number) {
    if (this.skip > 0) { this.skip--; return; }
    this.sum += dt; if (++this.n < 50) return;
    const avg = this.sum / this.n; this.sum = 0; this.n = 0;
    if (this.before) {
      const helped = avg < this.before * 0.9; 
      if (!helped) { this.scale = this.prev; this.cap = this.before; }
      this.before = 0; this.skip = 10; if (!helped) return;
    }
    if (avg > Math.max(0.0235, this.cap * 1.25) && this.scale > this.min) {
      this.prev = this.scale; this.before = avg; this.scale = Math.max(this.min, this.scale * 0.82); this.skip = 10;
    }
  }
}
