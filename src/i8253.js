// 8253 programmable interval timer: three 16-bit down counters, each with its own clock, gate and output.
// Time comes from outside: the board tells each counter how many of its own clock cycles have gone by (clocks(i, n));
// the counter keeps a running total and works out its count and its output from it, so nothing is done per cycle.
// Modelled: the control word (counter, read/load, mode, BCD), loading by low byte, high byte or both, reading back,
// the latch command, and the outputs of all six modes with the gate high or low. The edge-triggered behaviour of the
// gate (modes 1 and 5 start on a rising edge; in modes 2 and 3 a rising edge reloads) is modelled at the moment the
// gate is set with setGate().
// There is no reset pin: after power-on a counter does nothing until it has been given a mode and a count.
class I8253Counter {
  constructor() { this.t = 0; this.gate = 1; this.power(); }
  power() {
    this.mode = -1;            // -1: no control word yet
    this.rl = 3; this.bcd = false;
    this.n = 0;                // the count it runs with (0 means none loaded)
    this.reg = 0;              // the count register as written (takes effect at once here)
    this.wrHi = false; this.rdHi = false; this.latch = -1;
    this.t0 = 0;               // the running total of clocks when the count was loaded
    this.stopped = 0;          // clocks that went by with the gate low (modes 0, 2, 3, 4 hold while it is low)
    this.armed = false;        // modes 1 and 5: waiting for the gate's rising edge
  }
  full() { return this.bcd ? 10000 : 65536; }
  // clocks counted since the load
  e() { return this.t - this.t0 - this.stopped; }
  control(v) {
    const rl = (v >> 4) & 3;
    if (rl === 0) { if (this.latch < 0) this.latch = this.value(); return; }      // latch the count for reading
    let m = (v >> 1) & 7; if (m > 5) m -= 4;                                       // 6 and 7 are modes 2 and 3
    this.mode = m; this.rl = rl; this.bcd = !!(v & 1);
    this.n = 0; this.wrHi = false; this.rdHi = false; this.latch = -1; this.armed = false;
  }
  write(v) {
    v &= 0xFF;
    if (this.mode < 0) return;
    if (this.rl === 1) this.reg = v;
    else if (this.rl === 2) this.reg = v << 8;
    else if (!this.wrHi) { this.reg = (this.reg & 0xFF00) | v; this.wrHi = true; return; }
    else { this.reg = (this.reg & 0xFF) | (v << 8); this.wrHi = false; }
    let n = this.reg;
    if (this.bcd) n = (n >> 12) * 1000 + ((n >> 8) & 15) * 100 + ((n >> 4) & 15) * 10 + (n & 15);
    this.n = n || this.full();
    if (this.mode === 1 || this.mode === 5) { this.armed = true; return; }          // starts on the gate's rising edge
    this.t0 = this.t; this.stopped = 0;
  }
  // the count as it stands (binary), for reading back
  value() {
    if (this.mode < 0 || !this.n) return 0;
    const e = this.e(), n = this.n, F = this.full();
    if (this.armed) return n % F;
    if (this.mode === 2) return n - (e % n);
    if (this.mode === 3) { const half = Math.ceil(n / 2), p = e % n; let v = p < half ? n - 2 * p : n - 2 * (p - half); if (n & 1) v -= 1; return v > 0 ? v : 2; }   // counts down in twos, twice per period
    return ((n - e) % F + F) % F;                                                   // modes 0, 1, 4, 5 count on through zero
  }
  read() {
    let v = this.latch >= 0 ? this.latch : this.value();
    if (this.bcd) { const d = v % 10000; v = (Math.floor(d / 1000) << 12) | (Math.floor(d / 100) % 10 << 8) | (Math.floor(d / 10) % 10 << 4) | d % 10; }
    v &= 0xFFFF;
    if (this.rl === 1) { this.latch = -1; return v & 0xFF; }
    if (this.rl === 2) { this.latch = -1; return v >> 8; }
    if (!this.rdHi) { this.rdHi = true; return v & 0xFF; }
    this.rdHi = false; this.latch = -1; return v >> 8;
  }
  // the OUT pin: 1 or 0, or -1 before the counter has been given a mode (the level is then not defined)
  out() {
    if (this.mode < 0) return -1;
    const n = this.n, e = this.e();
    switch (this.mode) {
      case 0: return n && e >= n ? 1 : 0;                                           // low until the count runs out
      case 1: return n && !this.armed && e < n ? 0 : 1;                             // one-shot: low for n clocks
      case 2: return n && this.gate && e % n === n - 1 ? 0 : 1;                     // low for one clock in every n
      case 3: return !n || !this.gate ? 1 : e % n < Math.ceil(n / 2) ? 1 : 0;       // square wave
      case 4: return n && e === n ? 0 : 1;                                          // strobe: low for one clock when it runs out
      default: return n && !this.armed && e === n ? 0 : 1;                          // mode 5: the same, started by the gate
    }
  }
  // the period of the output in clocks while it is a steady wave (modes 2 and 3, loaded, gate high); otherwise 0
  period() { return (this.mode === 2 || this.mode === 3) && this.n && this.gate ? this.n : 0; }
  clocks(k) { if (k <= 0) return; this.t += k; if (!this.gate && this.mode !== 1 && this.mode !== 5) this.stopped += k; }
  setGate(g) {
    g = g ? 1 : 0; if (g === this.gate) return;
    this.gate = g; if (!g || !this.n) return;
    if (this.mode === 1 || this.mode === 5 || this.mode === 2 || this.mode === 3) { this.t0 = this.t; this.stopped = 0; this.armed = false; }   // a rising edge (re)starts these
  }
  describe() {
    if (this.mode < 0) return 'not programmed';
    return `mode ${this.mode}${this.bcd ? ' BCD' : ''}, ` + (this.n ? `count ${this.n}` : 'no count loaded');
  }
}
class I8253 {
  constructor() { this.c = [new I8253Counter(), new I8253Counter(), new I8253Counter()]; }
  power() { for (const c of this.c) { c.power(); c.t = 0; } }
  // A1 A0: 0-2 the counters, 3 the control word (write only: reading it gives a floating bus)
  write(reg, v) { reg &= 3; if (reg === 3) { const sc = (v >> 6) & 3; if (sc < 3) this.c[sc].control(v); } else this.c[reg].write(v); }
  read(reg) { reg &= 3; return reg === 3 ? 0xFF : this.c[reg].read(); }
  clocks(i, k) { this.c[i].clocks(k); }
  out(i) { return this.c[i].out(); }
  period(i) { return this.c[i].period(); }
}
if (typeof module !== 'undefined') module.exports = { I8253, I8253Counter };
