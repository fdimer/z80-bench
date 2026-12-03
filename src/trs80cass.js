// TRS-80 Model I cassette: a tape that moves under the head while the motor relay (port FFh D2) is closed and the
// recorder's PLAY or RECORD key is down. From the Technical Reference Handbook (1978), pp. 45-51:
//  - out: Z59 latches D0-D1 and a resistor network makes three levels, D0=1 0.85 V, both 0 0.46 V (rest), D1=1 0 V.
//    The ROM makes each pulse by writing 01 then 10 then 00, so a pulse is a step up and a step down.
//  - in: Z4 filters the tape audio (high pass, about 2 kHz roll-off, against motor noise and hum), rectifies it
//    full-wave, amplifies it and compares it with a reference made from the signal itself (CR6, CR7, C39). Each pulse
//    sets flip-flop Z24; writing port FFh resets it; reading port FFh returns it on D7.
// Bits: a clock pulse starts every bit, and a 1 has a second pulse halfway. The software sets the speed: Level I is
// about 250 baud (a clock pulse every 6,775 T-states, 3.8 ms), Level II about 500 baud.
// The tape is kept as audio samples, so it can be saved and loaded as a WAV file (to and from a real recorder) or as
// a CAS file (the bytes, which most TRS-80 emulators use).

const CASS = {
  RATE: 44100,                    // samples a second of a tape the bench makes
  CPU_HZ: 10644480 / 6,
  PULSE_S: 222 / (10644480 / 6),  // each half of a pulse as the Level I ROM makes it: 125 us
  L1_BIT_S: 6775 / (10644480 / 6),
  L2_BIT_S: 2.0e-3,
};

class TRSCassette {
  constructor() { this.blank(); }
  blank(seconds = 0) {
    this.rate = CASS.RATE; this.samples = new Float32Array(Math.round(seconds * this.rate)); this.name = '';
    this.mode = 'stop'; this.rewind();
  }
  rewind() { this.time = 0; this.lastT = null; this.si = 0; this.resetDetector(); this.rec = null; }
  get length() { return this.samples.length / this.rate; }          // seconds
  get end() { return this.dataEnd != null ? this.dataEnd : this.length; }
  setSamples(s, rate, name) { this.samples = s; this.rate = rate; this.name = name || ''; this.dataEnd = null; this.mode = 'stop'; this.rewind(); }

  // ---- the recorder's keys ----
  setMode(m, t) {               // 'stop', 'play' or 'record'; t = the machine's T-state count now
    if (this.mode === 'record' && m !== 'record') this.finishRecording();
    this.mode = m; this.lastT = t == null ? null : t; this.resetDetector();
    if (m === 'record') this.rec = { start: this.time, ev: [], level: 0 };
    if (m === 'play') this.si = Math.floor(this.time * this.rate);
  }

  // ---- moving the tape ----
  // Called with the machine's T-state count before anything changes the port; returns true if a pulse reached the
  // flip-flop since the last call.
  advance(t, motor) {
    if (this.lastT == null) this.lastT = t;
    const dt = t - this.lastT; this.lastT = t;
    if (!motor || this.mode === 'stop' || dt <= 0) return false;
    this.time += dt / CASS.CPU_HZ;
    if (this.mode !== 'play') return false;
    const target = Math.min(Math.floor(this.time * this.rate), this.samples.length);
    let hit = false;
    for (; this.si < target; this.si++) if (this.detect(this.samples[this.si])) hit = true;
    if (this.time >= this.length) this.time = this.length;      // the end of the tape: it stops moving
    return hit;
  }
  // the level detector's output now (Z4 pin 10 low): while it is low the flip-flop cannot be reset
  get active() { return this.mode === 'play' && this.det.on; }

  // ---- Z4: high pass, full-wave rectifier, level detector ----
  resetDetector() { this.det = { x: 0, y: 0, x2: 0, y2: 0, z: 0, env: 0, on: false, last: -1e9, hits: [] }; }
  detect(x) {
    // two-pole high pass at 1 kHz (Z4's active filter: hum and motor noise out), low pass at 6 kHz (hiss out)
    const d = this.det, dt = 1 / this.rate, rc = 1 / (2 * Math.PI * 1000), a = rc / (rc + dt);
    d.y = a * (d.y + x - d.x); d.x = x;
    d.y2 = a * (d.y2 + d.y - d.x2); d.x2 = d.y;
    d.z += (1 - Math.exp(-2 * Math.PI * Math.min(6000, this.rate * 0.4) * dt)) * (d.y2 - d.z);
    const r = Math.abs(d.z);                                     // full-wave rectified
    d.env = Math.max(r, d.env * Math.exp(-dt / 0.1));             // the reference follows the peaks, decaying in 0.1 s
    const on = Math.max(0.45 * d.env, 0.02);
    if (!d.on && r > on) {
      // the two halves of one pulse can cross zero in between: one pulse sets the flip-flop once
      if (this.si - d.last > 0.00035 * this.rate) { d.on = true; d.last = this.si; d.hits.push(this.si); if (d.hits.length > 64) d.hits.shift(); return true; }
    } else if (d.on && r < on * 0.5) d.on = false;
    return false;
  }

  // ---- recording ----
  // the output level changed (cassOut = D1:D0); called after advance() for the same T-state
  out(level, motor) {
    if (this.mode !== 'record' || !motor) return;
    const r = this.rec; if (level === r.level) return;
    r.ev.push([this.time, level]); r.level = level;
  }
  static volts(level) { return level === 1 ? 0.85 : level === 2 ? 0 : 0.46; }
  finishRecording() {
    const r = this.rec; this.rec = null; if (!r || !r.ev.length) return;
    const from = Math.floor(r.start * this.rate), to = Math.ceil(this.time * this.rate);
    if (to > this.samples.length) { const s = new Float32Array(to); s.set(this.samples); this.samples = s; }
    // centred on the rest level: D0 high is +0.39 V, D1 high -0.46 V; scaled so a pulse is near full scale
    const amp = lv => (CASS_volts(lv) - 0.46) / 0.5;
    let i = 0, lv = 0;
    for (let n = from; n < to; n++) {
      const tm = n / this.rate;
      while (i < r.ev.length && r.ev[i][0] <= tm) lv = r.ev[i++][1];
      this.samples[n] = amp(lv);
    }
    this.dataEnd = Math.max(this.dataEnd || 0, this.time);
  }
  // the last ms milliseconds before the head, for the scope: {samples, rate, hits (sample offsets), live levels}
  scope(ms) {
    const n = Math.round(ms / 1000 * this.rate);
    if (this.mode === 'record' && this.rec) {
      const out = new Float32Array(n), r = this.rec, t0 = this.time - ms / 1000; let i = 0, lv = 0;
      while (i < r.ev.length && r.ev[i][0] <= t0) lv = r.ev[i++][1];
      for (let k = 0; k < n; k++) { const tm = t0 + k / this.rate; while (i < r.ev.length && r.ev[i][0] <= tm) lv = r.ev[i++][1]; out[k] = tm < r.start ? 0 : (CASS_volts(lv) - 0.46) / 0.5; }
      return { samples: out, hits: [] };
    }
    const endI = Math.min(Math.floor(this.time * this.rate), this.samples.length), startI = endI - n, out = new Float32Array(n);
    for (let k = 0; k < n; k++) { const j = startI + k; out[k] = j >= 0 && j < this.samples.length ? this.samples[j] : 0; }
    return { samples: out, hits: this.mode === 'play' ? this.det.hits.filter(h => h >= startI && h < endI).map(h => h - startI) : [] };
  }

  // ---- WAV ----
  static parseWav(buf) {
    const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const tag = o => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
    if (b.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a WAV file');
    let o = 12, fmt = null, data = null;
    while (o + 8 <= b.length) {
      const id = tag(o), len = dv.getUint32(o + 4, true);
      if (id === 'fmt ') fmt = { code: dv.getUint16(o + 8, true), ch: dv.getUint16(o + 10, true), rate: dv.getUint32(o + 12, true), bits: dv.getUint16(o + 22, true), sub: len >= 40 ? dv.getUint16(o + 32, true) : 0 };
      if (id === 'data') data = [o + 8, Math.min(len, b.length - o - 8)];
      o += 8 + len + (len & 1);
    }
    if (!fmt || !data) throw new Error('WAV file without fmt or data');
    const { code, ch, rate, bits } = fmt, bps = bits / 8, frames = Math.floor(data[1] / (bps * ch)), s = new Float32Array(frames);
    if (!((code === 1 && (bits === 8 || bits === 16 || bits === 24 || bits === 32)) || (code === 3 && bits === 32) || code === 0xFFFE)) throw new Error('unsupported WAV encoding');
    const float = code === 3 || (code === 0xFFFE && fmt.sub === 3);
    for (let f = 0; f < frames; f++) {
      const p = data[0] + f * bps * ch;           // first channel only
      let v;
      if (float) v = dv.getFloat32(p, true);
      else if (bits === 8) v = (b[p] - 128) / 128;
      else if (bits === 16) v = dv.getInt16(p, true) / 32768;
      else if (bits === 24) v = ((b[p] | b[p + 1] << 8 | b[p + 2] << 16) << 8 >> 8) / 8388608;
      else v = dv.getInt32(p, true) / 2147483648;
      s[f] = v;
    }
    return { samples: s, rate };
  }
  toWav() {
    const n = Math.ceil(Math.min(this.end + 0.5, this.length) * this.rate), buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < 4; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, this.rate, true); dv.setUint32(28, this.rate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, this.samples[i] || 0)) * 0.8 * 32767, true);
    return new Uint8Array(buf);
  }

  // ---- CAS: the bytes on the tape, from the leader's zero bytes to the end, most significant bit first ----
  // reading: the pulses as the detector finds them, sorted into clock and data pulses
  pulses() {
    const save = [this.det, this.si, this.mode]; this.resetDetector(); this.mode = 'play';
    const p = [], end = Math.min(this.samples.length, Math.ceil(this.end * this.rate));
    for (this.si = 0; this.si < end; this.si++) if (this.detect(this.samples[this.si])) p.push(this.si / this.rate);
    [this.det, this.si, this.mode] = save; return p;
  }
  static bitsFromPulses(p) {
    // the leader is all zeros: its pulses are evenly spaced, one bit apart
    const runs = [];
    for (let i = 1; i < p.length; i++) runs.push(p[i] - p[i - 1]);
    const blocks = []; let i = 0;
    while (i < runs.length) {
      // find a leader: 32 nearly equal gaps
      let j = i; const g = runs[i];
      while (j < runs.length && Math.abs(runs[j] - g) < g * 0.2) j++;
      if (j - i < 32) { i++; continue; }
      const bitT = g, bits = []; let c = p[i], k = i + 1;
      while (k < p.length) {
        const d = p[k] - c;
        if (d > bitT * 1.6) break;                     // a gap: the end of this block
        if (d < bitT * 0.75) {                         // a data pulse: a 1
          bits.push(1); k++;
          if (k < p.length && p[k] - c < bitT * 1.4) { c = p[k]; k++; } else { c = null; break; }
        } else { bits.push(0); c = p[k]; k += 1; }
      }
      if (c != null) bits.push(0);                     // the last bit's clock pulse with nothing after it: a 0
      blocks.push({ bitT, bits });
      i = k;
    }
    return blocks;
  }
  static bytesFromBits(bits) {
    // the sync byte A5h after at least 16 of the leader's zeros: align the bytes there (a noise pulse in the leader
    // reads as a stray 1, so the first 1 is not good enough)
    const A5 = [1, 0, 1, 0, 0, 1, 0, 1];
    let s = -1;
    for (let i = 16; i + 8 <= bits.length && s < 0; i++)
      if (A5.every((b, k) => bits[i + k] === b) && bits.slice(i - 16, i).every(b => b === 0)) s = i;
    if (s < 0) { s = bits.indexOf(1); if (s < 0) return null; }
    const lead = Math.floor(s / 8), out = new Array(lead).fill(0);
    for (; s + 8 <= bits.length; s += 8) { let v = 0; for (let k = 0; k < 8; k++) v = v << 1 | bits[s + k]; out.push(v); }
    return out;
  }
  toCas() {
    const blocks = TRSCassette.bitsFromPulses(this.pulses()), out = [];
    for (const bl of blocks) { const by = TRSCassette.bytesFromBits(bl.bits); if (by) out.push(...by); }
    return { bytes: new Uint8Array(out), blocks: blocks.length, baud: blocks.length ? Math.round(1 / blocks[0].bitT) : 0 };
  }
  // writing: Level I or Level II speed from the bytes after A5h (Level II's SYSTEM tapes have 55h, BASIC D3h D3h D3h)
  static casBitTime(bytes) {
    const a = bytes.indexOf(0xA5);
    return a >= 0 && (bytes[a + 1] === 0x55 || bytes[a + 1] === 0xD3) ? CASS.L2_BIT_S : CASS.L1_BIT_S;
  }
  loadCas(bytes, name) {
    bytes = new Uint8Array(bytes);
    const bitT = TRSCassette.casBitTime(bytes), rate = CASS.RATE, lead = 0.5;
    const n = Math.ceil((lead * 2 + bytes.length * 8 * bitT) * rate), s = new Float32Array(n);
    const pulse = t => { const a = Math.round(t * rate), w = Math.max(1, Math.round(CASS.PULSE_S * rate));
      for (let k = 0; k < w; k++) { s[a + k] = (0.85 - 0.46) / 0.5; s[a + w + k] = -0.46 / 0.5; } };
    let t = lead;
    for (const v of bytes) for (let k = 7; k >= 0; k--) { pulse(t); if (v >> k & 1) pulse(t + bitT / 2); t += bitT; }
    this.setSamples(s, rate, name); this.dataEnd = t;
    return { baud: Math.round(1 / bitT), seconds: t + lead };
  }
}
function CASS_volts(level) { return TRSCassette.volts(level); }
if (typeof module !== 'undefined') module.exports = { TRSCassette, CASS };
