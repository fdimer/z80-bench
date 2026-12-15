// ---- MicroBee cassette: the tape as the times at which the signal changes level ----
// The MicroBee has no motor relay: PIO port B bit 1 goes out to the recorder's microphone socket and bit 0 comes
// back from its earphone socket, and the user works the PLAY and RECORD keys. The tape here is format-free: it
// keeps the edges of whatever was recorded, in CPU clocks (2 MHz), so anything the machine can save it can load,
// and a tape can be exchanged with a real recorder as a WAV file.
class BeeTape {
  constructor() { this.edges = []; this.mode = 'stop'; this.pos = 0; this.t0 = 0; this.name = ''; this.dirty = false; }
  get length() { return this.edges.length ? this.edges[this.edges.length - 1] : 0; }
  // bring the tape position up to clock time now
  sync(now) { if (this.mode !== 'stop') { this.pos += Math.max(0, now - this.t0); if (this.mode === 'play' && this.pos > this.length + BeeTape.TAIL) { this.pos = this.length + BeeTape.TAIL; this.mode = 'stop'; } } this.t0 = now; }
  // the bench restarted its clock at zero
  rebase(now) { this.sync(now); this.t0 = 0; }
  stop(now) { this.sync(now); this.mode = 'stop'; }
  play(now) { this.sync(now); this.mode = 'play'; this.t0 = now; }
  // recording wipes what was on the tape from here on
  record(now) { this.sync(now); const i = this.indexAt(this.pos); this.edges.length = i; this.mode = 'record'; this.t0 = now; this.dirty = true; }
  rewind(now) { this.sync(now); this.mode = 'stop'; this.pos = 0; }
  clear() { this.edges = []; this.pos = 0; this.mode = 'stop'; this.name = ''; this.dirty = false; }
  indexAt(pos) { const e = this.edges; let lo = 0, hi = e.length; while (lo < hi) { const m = (lo + hi) >> 1; if (e[m] <= pos) lo = m + 1; else hi = m; } return lo; }
  // the signal level under the head: low before the first edge, each edge flips it
  level(now) { if (this.mode !== 'play') return 0; return this.indexAt(this.pos + Math.max(0, now - this.t0)) & 1; }
  // the machine's output changed level
  edge(now) { if (this.mode !== 'record') return; const p = this.pos + Math.max(0, now - this.t0); if (!this.edges.length || p > this.edges[this.edges.length - 1]) this.edges.push(p); else this.edges.pop(); }
  // ---- WAV: 8-bit mono, for a real recorder or another emulator ----
  toWav(rate = 22050, hz = 2000000) {
    const n = Math.ceil((this.length / hz + 0.5) * rate), b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
    const tag = (o, s) => { for (let i = 0; i < 4; i++) b[o + i] = s.charCodeAt(i); };
    tag(0, 'RIFF'); dv.setUint32(4, 36 + n, true); tag(8, 'WAVE'); tag(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); tag(36, 'data'); dv.setUint32(40, n, true);
    let k = 0; const lead = 0.25 * hz;
    for (let i = 0; i < n; i++) { const t = i / rate * hz - lead; while (k < this.edges.length && this.edges[k] <= t) k++; b[44 + i] = t < 0 || k === 0 || k === this.edges.length ? 128 : k & 1 ? 208 : 48; }
    return b;
  }
  // returns a sentence if the file cannot be used
  fromWav(bytes, hz = 2000000) {
    const b = new Uint8Array(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), str = o => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
    if (b.length < 44 || str(0) !== 'RIFF' || str(8) !== 'WAVE') return 'not a WAV file';
    let p = 12, fmt = null, data = null;
    while (p + 8 <= b.length) { const id = str(p), len = dv.getUint32(p + 4, true); if (id === 'fmt ') fmt = p + 8; if (id === 'data') { data = [p + 8, Math.min(len, b.length - p - 8)]; break; } p += 8 + len + (len & 1); }
    if (fmt === null || !data) return 'no sound data in the file';
    const kind = dv.getUint16(fmt, true), ch = dv.getUint16(fmt + 2, true), rate = dv.getUint32(fmt + 4, true), bits = dv.getUint16(fmt + 14, true);
    if (kind !== 1 || (bits !== 8 && bits !== 16) || !ch || !rate) return 'only plain 8 or 16 bit PCM WAV files are read';
    const step = ch * bits / 8, n = Math.floor(data[1] / step), s = new Float32Array(n);
    for (let i = 0; i < n; i++) s[i] = bits === 8 ? (b[data[0] + i * step] - 128) / 128 : dv.getInt16(data[0] + i * step, true) / 32768;
    // level with hysteresis around a slowly following mean, edge times interpolated between samples
    let mean = 0, peak = 0; for (let i = 0; i < n; i++) { mean += s[i]; } mean /= n || 1; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(s[i] - mean));
    if (peak < 0.02) return 'the recording is silent';
    const th = peak * 0.12, edges = []; let lv = 0, dc = mean;
    for (let i = 1; i < n; i++) {
      dc += (s[i] - dc) * 0.0005; const v = s[i] - dc, u = s[i - 1] - dc;
      if (!lv && v > th) { lv = 1; edges.push((i - 1 + (u < th && v !== u ? (th - u) / (v - u) : 1)) / rate * hz); }
      else if (lv && v < -th) { lv = 0; edges.push((i - 1 + (u > -th && v !== u ? (-th - u) / (v - u) : 1)) / rate * hz); }
    }
    this.edges = edges; this.pos = 0; this.mode = 'stop'; this.dirty = false;
    return null;
  }
}
BeeTape.TAIL = 2000000;      // a second of blank tape after the last sound before the recorder is stopped for you
if (typeof module !== 'undefined') module.exports = { BeeTape };
