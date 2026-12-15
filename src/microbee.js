// ---- Applied Technology MicroBee (the 1982 kit and the 16K / 32K machines built on the same two boards) ----
// Sources: the owner's manual (supplement to Your Computer, February 1982), the kit schematic, and Rhys Weatherley's
// redrawing of both boards (github.com/rweather/microbee-restoration); Synertek's SY6545 application note AN3 (1980).
//
// Main board: Z80 at 12 MHz / 6 = 2 MHz; SY6545-1 CRT controller on a 12 MHz / 8 = 1.5 MHz character clock;
//   2K screen RAM (U5) at F000h, 2K character ROM (U13) and 2K programmable character RAM (U18) at F800h;
//   Z80 PIO (U1) for the cassette, speaker and RS-232; the keyboard is scanned by the 6545's address lines and
//   read back through its light-pen input.
// Core board: 2K static RAMs from 0000h (U1 U3 U5 U6 U8 U9 U10 U12 = 16K, U13 ... U24 = the second 16K),
//   4K EPROM sockets from 8000h: BASIC in U25 U27 U28 U30, EDASM in U31 U33, a network ROM in U34.
// There is no ROM at 0000h. After a reset the data bus buffer is switched off, so the Z80 reads 00h (NOP) and runs up
// through memory until the ROM decoder answers for 8000h; writes are blocked until then.
// All ROMs are supplied by the user at run time and never ship with the bench.

const BEE = {
  XTAL: 12000000,
  CPU_HZ: 2000000,               // 12 MHz / 6 (U32, a 74LS92 with its first stage unused)
  CCLK_HZ: 1500000,              // 12 MHz / 8 (U26, a 74LS161): one character every 8 dots
  CELL_W: 8,
  ROM_BASE: 0x8000,
};

// Keyboard: U7 (74LS156) pulls one of eight columns low from MA7-MA9, U4 (74LS151) picks one of eight rows with
// MA4-MA6 and sends it, inverted, to the 6545's LPEN pin. A key's number is column * 8 + row = bits 4-9 of the address.
const BEE_KEYS = [
  ['@', 'A', 'B', 'C', 'D', 'E', 'F', 'G'],
  ['H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
  ['P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W'],
  ['X', 'Y', 'Z', '[', '\\', ']', '^', 'DEL'],
  ['0', '1', '2', '3', '4', '5', '6', '7'],
  ['8', '9', ':', ';', ',', '-', '.', '/'],
  ['ESC', 'BS', 'TAB', 'LF', 'CR', 'LOCK', 'BREAK', 'SPACE'],
  ['', 'CTRL', '', '', '', '', '', 'SHIFT'],
];
// The shifted legends on the key tops: * + < = > ? over : ; , - . / and the usual symbols over the digits
const BEE_SHIFTED = { '!': '1', '"': '2', '#': '3', '$': '4', '%': '5', '&': '6', "'": '7', '(': '8', ')': '9',
  '*': ':', '+': ';', '<': ',', '=': '-', '>': '.', '?': '/', '`': '@', '{': '[', '|': '\\', '}': ']', '~': '^' };
function beeKeyFor(ch) {
  if (ch === '\n' || ch === '\r') return ['CR', false];
  if (ch === ' ') return ['SPACE', false];
  if (BEE_SHIFTED[ch]) return [BEE_SHIFTED[ch], true];
  if (ch >= 'a' && ch <= 'z') return [ch.toUpperCase(), false];
  if (ch >= 'A' && ch <= 'Z') return [ch, true];
  for (const col of BEE_KEYS) if (col.includes(ch)) return [ch, false];
  return null;
}

// Core board chips, in address order
const BEE_RAM_CHIPS = ['U1', 'U3', 'U5', 'U6', 'U8', 'U9', 'U10', 'U12', 'U13', 'U15', 'U17', 'U18', 'U20', 'U21', 'U22', 'U24'];
const BEE_ROM_SOCKETS = [['U25', 0x8000, 'BASIC a'], ['U27', 0x9000, 'BASIC b'], ['U28', 0xA000, 'BASIC c'], ['U30', 0xB000, 'BASIC d'],
  ['U31', 0xC000, 'EDASM a'], ['U33', 0xD000, 'EDASM b'], ['U34', 0xE000, 'NET']];

// T-states per logged bus cycle (the MicroBee adds no wait states)
const BEE_CYC_T = { M1: 4, MR: 3, MW: 3, IR: 4, IW: 4, IA: 6 };

// ---- Synertek SY6545-1 CRT controller ----
// Registers R0-R17 as on a 6845; the 6545 adds a status register (read at RS = 0), R8 mode control, the update
// address R18/R19 and the dummy register R31 for "transparent addressing": the processor leaves an address in
// R18/R19, touches R31, and in the next blanking interval the chip puts that address on MA0-MA13 for three character
// clocks, with a strobe on RA4 for the middle one, then counts the update address on by one.
class SY6545 {
  constructor() { this.reset(); }
  reset() {
    this.reg = new Uint8Array(32); this.ar = 0;
    this.lpen = 0; this.lpenFull = false;
    this.upReady = true; this.upDue = -1;         // character-clock time at which a pending update strobe happens
    this.calc();
  }
  static get MASK() { return [0xFF, 0xFF, 0xFF, 0xFF, 0x7F, 0x1F, 0x7F, 0x7F, 0xFF, 0x1F, 0x7F, 0x1F, 0x3F, 0xFF, 0x3F, 0xFF, 0x3F, 0xFF, 0x3F, 0xFF]; }
  calc() {
    const r = this.reg;
    this.hTotal = r[0] + 1; this.hDisp = r[1];
    this.scans = (r[9] & 0x1F) + 1;
    this.vDisp = r[6] & 0x7F;
    this.lines = ((r[4] & 0x7F) + 1) * this.scans + (r[5] & 0x1F);
    this.frame = this.hTotal * this.lines;        // character clocks per frame
    this.start = ((r[12] & 0x3F) << 8) | r[13];
    this.cursor = ((r[14] & 0x3F) << 8) | r[15];
    this.update = ((r[18] & 0x3F) << 8) | r[19];
    this.transparent = !!(r[8] & 0x08);           // R8 bit 3: transparent addressing
    this.strobePin = !!(r[8] & 0x40);             // R8 bit 6: RA4 carries the update strobe
  }
  // where the scan is at character-clock time c
  beam(c) {
    const f = this.frame || 1, fc = ((c % f) + f) % f;
    const line = Math.floor(fc / this.hTotal), col = fc % this.hTotal;
    const row = Math.floor(line / this.scans), ra = line % this.scans;
    const de = row < this.vDisp && col < this.hDisp;
    return { line, col, row, ra, de, vblank: row >= this.vDisp, ma: (this.start + row * this.hDisp + col) & 0x3FFF };
  }
  // the next character clock, at or after c, at which the display is blanked
  nextBlank(c) {
    const b = this.beam(c);
    return b.de ? c + (this.hDisp - b.col) : c;
  }
  status(c) { return (this.upReady ? 0x80 : 0) | (this.lpenFull ? 0x40 : 0) | (this.beam(c).vblank ? 0x20 : 0); }
  read(rs, c) {
    if (!rs) return this.status(c);
    const n = this.ar;
    if (n === 16 || n === 17) { this.lpenFull = false; return n === 16 ? (this.lpen >> 8) & 0x3F : this.lpen & 0xFF; }
    if (n === 14 || n === 15) return this.reg[n];
    if (n === 31) { this.touch31(c); return 0xFF; }     // R31 holds nothing and does not drive the bus
    return 0;
  }
  write(rs, v, c) {
    if (!rs) { this.ar = v & 0x1F; return; }
    const n = this.ar;
    if (n === 31) { this.touch31(c); return; }
    if (n < 20 && n !== 16 && n !== 17) { this.reg[n] = v & SY6545.MASK[n]; this.calc(); }
  }
  touch31(c) {
    if (!this.transparent) return;
    this.upReady = false;
    this.upDue = this.nextBlank(c + 2) + 1;     // the address appears as blanking starts; the strobe is its second clock
  }
  lightPen(ma) { this.lpen = ma & 0x3FFF; this.lpenFull = true; }
}

class MicroBee {
  constructor(roms, opts = {}) {
    this.ramK = opts.ramK || 16;            // 16K or 32K on the core board
    this.ram = new Uint8Array(0x8000);
    this.vram = new Uint8Array(0x800);      // U5, screen RAM
    this.pcg = new Uint8Array(0x800);       // U18, programmable characters
    this.rom = new Uint8Array(0x7000).fill(0xFF);   // 8000h-EFFFh, seven 4K sockets
    this.romIn = new Array(7).fill(false);
    this.chr = new Uint8Array(0x800);       // U13, character generator
    this.chrIn = false;
    this.keys = new Uint8Array(64);
    this.crtc = new SY6545();
    this.cpu = new Z80(this);
    this.cpu.log = true;
    this.t = 0;
    this.clockBase = null;
    this.tape = typeof BeeTape === 'function' ? new BeeTape() : null;
    this.abuf = new Float32Array(32768); this.aw = 0; this.audioRate = 0; this.audioT = 0; this.audioAcc = 0;
    this.setRoms(roms || {});
    this.buildChips();
    this.powerOn();
  }
  // roms: { basic: 16K (8000h), edasm: 8K (C000h), net: 4K (E000h), chr: 2K }
  setRoms(r) {
    if (r.basic) this.loadRom(0, r.basic);
    if (r.edasm) this.loadRom(0x4000, r.edasm);
    if (r.net) this.loadRom(0x6000, r.net);
    if (r.chr) this.loadChr(r.chr);
  }
  // at: offset from 8000h; marks every 4K socket the image covers as fitted
  loadRom(at, data) {
    const d = new Uint8Array(data), n = Math.min(d.length, 0x7000 - at);
    this.rom.set(d.subarray(0, n), at);
    for (let i = at >> 12; i < (at + n + 0xFFF) >> 12; i++) this.romIn[i] = true;
  }
  loadChr(data) { this.chr.fill(0); this.chr.set(new Uint8Array(data).subarray(0, 0x800)); this.chrIn = true; }
  clearRoms() { this.rom.fill(0xFF); this.romIn.fill(false); this.chr.fill(0); this.chrIn = false; }
  powerOn() {
    // RAM is battery backed on the real machine; a bench with no history starts with the pattern static RAMs wake with
    for (let i = 0; i < this.ram.length; i++) this.ram[i] = (i >> 4) & 1 ? 0xFF : 0x00;
    for (let i = 0; i < 0x800; i++) { this.vram[i] = (i * 2654435761) >>> 24; this.pcg[i] = (i * 40503) >>> 8 & 0xFF; }
    this.crtc.reset();
    this.pio = { data: [0, 0], mode: [1, 1], mask: [0xFF, 0xFF], vec: [0, 0], ie: [0, 0], next: ['', ''] };
    if (this.tape) this.tape.stop(this.now());
    this.t = 0; this.speaker = 0; this.cassOut = 0;
    this.reset();
  }
  // RESET* (power-up, the power-fail detector, or the reset key): the CPU restarts, the character ROM latch is
  // cleared and the power-on jump flip-flop (U33B) is armed again
  reset() { this.cpu.reset(); this.boot = true; this.romLatch = 0; this.timeReset(); }
  // the bench restarts its clock at a reset: nothing may be left waiting on the old time
  timeReset() { if (this.crtc.upDue >= 0) this.crtc.upDue = 0; this.lastSync = undefined; if (this.tape) this.tape.rebase(this.now()); this.audioSync(); this.audioT = 0; }

  // ---- memory chips ----
  // U5 is a RAM on the core board and the screen RAM on the main board, so chips are looked up by a key:
  // C or M for the board, then the board number (CU5, MU5)
  buildChips() {
    const old = this.chips ? this.faultList() : [];
    const n = this.ramK >= 32 ? 16 : 8, h4 = v => v.toString(16).toUpperCase().padStart(4, '0');
    this.rchips = BEE_RAM_CHIPS.slice(0, n).map((id, i) => new MemChip(id, '6116', 'RAM', `${h4(i * 0x800)}h-${h4(i * 0x800 + 0x7FF)}h`, this.ram, i * 0x800, 11, { en: 'CE', key: 'C' + id, board: 'core board' }));
    this.vchip = new MemChip('U5', '6116', 'screen RAM', 'F000h-F7FFh', this.vram, 0, 11, { en: 'CE', key: 'MU5', board: 'main board' });
    this.pchip = new MemChip('U18', '6116', 'programmable character RAM', 'F800h-FFFFh', this.pcg, 0, 11, { en: 'CE', key: 'MU18', board: 'main board' });
    this.chips = [...this.rchips, this.vchip, this.pchip];
    this.chipById = {}; for (const c of this.chips) this.chipById[c.key] = c;
    this.banks = this.chips.map(c => [c]);
    for (const [key, pin, v] of old) if (this.chipById[key]) this.chipById[key].setFault(pin, v);
    this.reflag();
  }
  reflag() { for (const b of this.banks) memBankFlag(b); this.faulty = this.chips.some(c => c.faulty); }
  setFault(key, pin, v) { this.chipById[key].setFault(pin, v); this.reflag(); }
  clearFaults(key) { for (const c of this.chips) if (!key || c.key === key) { c.f = {}; c.recalc(); } this.reflag(); }
  faultList() { const out = []; for (const c of this.chips) for (const k in c.f) out.push([c.key, k, c.f[k]]); return out; }
  setRamK(k) { this.ramK = k; this.buildChips(); }
  ramTop() { return this.ramK >= 32 ? 0x8000 : 0x4000; }

  // ---- the 82S123 at U16: who drives the video memories ----
  // Inputs: XWR*, SEL (A11 while the CPU has the memory), the character ROM latch, F000*, MREQ*. With the CPU on
  // F000h-FFFFh: latch clear, A11 low = screen RAM; A11 high = programmable character RAM; latch set and A11 low =
  // the character ROM is read and writes go nowhere. This function gives the PROM's eight outputs (active low:
  // bit 0 TWR, 1 TOE, 2 SEL*, 4 SWR, 5 SOE, 6 TDB, 7 SDB) and is checked against a dump of the real chip in the tests.
  static decode(xwr, sel, latch, f000, mreq) {
    const cpu = !f000 && !mreq, wr = !xwr;
    const scr = cpu && !sel && !latch, tert = cpu && (sel || latch);
    const SDB = scr ? 0 : 1, TDB = tert ? 0 : 1;
    const SOE = scr && wr ? 1 : 0, SWR = scr && wr ? 0 : 1;
    const SELn = sel ? 0 : 1;
    const TOE = tert && wr ? 1 : 0, TWR = tert && wr ? 0 : 1;
    return SDB << 7 | TDB << 6 | SOE << 5 | SWR << 4 | SELn << 2 | TOE << 1 | TWR;
  }

  // ---- memory ----
  ramAt(a) { const c = this.rchips[a >> 11]; return c.faulty ? memBankRead([c], a & 0x7FF) : this.ram[a]; }
  read(a) {
    if (this.boot) {
      // the ROM decoder's first output (U26 pin 15, 8000h-8FFFh being read) sets U33B and turns the data buffer on
      if (a >= 0x8000 && a < 0x9000) this.boot = false; else return 0x00;
    }
    if (a < 0x8000) return a < this.ramTop() ? this.ramAt(a) : 0xFF;
    if (a < 0xF000) return this.rom[a - 0x8000];
    this.vidAccess();
    if (a < 0xF800) return this.romLatch ? this.chr[a & 0x7FF] : this.vread(a & 0x7FF);
    return this.pread(a & 0x7FF);
  }
  write(a, v) {
    if (this.boot) return;                     // XWR* is held off until the ROM is found
    if (a < 0x8000) {
      if (a < this.ramTop()) { const c = this.rchips[a >> 11]; if (c.faulty) memBankWrite([c], a & 0x7FF, v); else this.ram[a] = v; }
    } else if (a >= 0xF000) {
      this.vidAccess();
      if (a >= 0xF800) { if (this.pchip.faulty) memBankWrite([this.pchip], a & 0x7FF, v); else this.pcg[a & 0x7FF] = v; }
      else if (!this.romLatch) { if (this.vchip.faulty) memBankWrite([this.vchip], a & 0x7FF, v); else this.vram[a & 0x7FF] = v; }
    }
  }
  vread(i, quiet) { return this.vchip.faulty ? memBankRead([this.vchip], i, quiet) : this.vram[i]; }
  pread(i, quiet) { return this.pchip.faulty ? memBankRead([this.pchip], i, quiet) : this.pcg[i]; }
  peek(a) {                                    // what a read would give, with no side effects
    a &= 0xFFFF;
    if (a < 0x8000) return a < this.ramTop() ? (this.rchips[a >> 11].faulty ? memBankRead([this.rchips[a >> 11]], a & 0x7FF, true) : this.ram[a]) : 0xFF;
    if (a < 0xF000) return this.rom[a - 0x8000];
    if (a < 0xF800) return this.romLatch ? this.chr[a & 0x7FF] : this.vread(a & 0x7FF, true);
    return this.pread(a & 0x7FF, true);
  }
  // what the Z80 would read, with no side effects: 00h everywhere but the first ROM while the power-on jump is running
  peekCpu(a) { a &= 0xFFFF; return this.boot && !(a >= 0x8000 && a < 0x9000) ? 0x00 : this.peek(a); }
  vidAccess() { /* the access-blanking streaks are drawn by the page; nothing to record yet */ }

  // ---- time ----
  now() { return this.clockBase ? this.clockBase() : this.t; }
  cclk(t) { return Math.floor((t === undefined ? this.now() : t) * 3 / 4); }     // 1.5 MHz character clocks at 2 MHz T-states

  // ---- I/O ----
  // U27 (74LS85) answers when IORQ* is low with M1* high and A5-A7 low; A4 is not looked at, so every port appears
  // twice (00h-0Fh and 10h-1Fh). U34: 00h-03h the PIO, 08h-0Bh single ports (0Bh the character ROM latch), 0Ch-0Fh the 6545.
  input(p) {
    p &= 0xFF; if (p & 0xE0) return 0xFF;
    const n = p & 0x0F;
    if (n < 4) return this.pioRead(n);
    if (n >= 12) { this.crtcSync(); return this.crtc.read(n & 1, this.cclk()); }
    if (n === 11) this.romLatch = 1;           // LATCH_ROM clocks U33A with whatever is on D0: nothing drives it on a read
    return 0xFF;
  }
  output(p, v) {
    p &= 0xFF; if (p & 0xE0) return;
    const n = p & 0x0F;
    if (n < 4) this.pioWrite(n, v);
    else if (n >= 12) { this.crtcSync(); this.crtc.write(n & 1, v, this.cclk()); }
    else if (n === 11) this.romLatch = v & 1;
  }

  // ---- Z80 PIO (U1): 00h port A data, 01h port A control, 02h port B data, 03h port B control ----
  // Port B: bit 0 cassette in, 1 cassette out, 2 RS-232 clock, 3 CTS in, 4 RxD in, 5 TxD out, 6 speaker, 7 network clock.
  // Port A goes to the 15-way user port and is not used by the machine itself.
  pioWrite(n, v) {
    const ch = n >> 1, P = this.pio;
    if (!(n & 1)) { P.data[ch] = v; if (ch === 1) this.portB(v); return; }
    if (P.next[ch] === 'mask') { P.mask[ch] = v; P.next[ch] = ''; return; }
    if (P.next[ch] === 'imask') { P.next[ch] = ''; return; }
    if ((v & 0x0F) === 0x0F) { P.mode[ch] = v >> 6; if (P.mode[ch] === 3) P.next[ch] = 'mask'; }
    else if ((v & 0x0F) === 0x07) { P.ie[ch] = v >> 7; if (v & 0x10) P.next[ch] = 'imask'; }
    else if ((v & 0x0F) === 0x03) P.ie[ch] = v >> 7;
    else if (!(v & 1)) P.vec[ch] = v;
  }
  pioRead(n) {
    const ch = n >> 1, P = this.pio;
    if (n & 1) return 0xFF;
    const pins = ch ? this.portBPins() : 0xFF;
    if (P.mode[ch] === 0) return P.data[ch];
    if (P.mode[ch] === 3) return (P.data[ch] & ~P.mask[ch]) | (pins & P.mask[ch]);
    return pins;
  }
  // CTS (R0) and PB7 (R7) are pulled up and nothing is plugged into the RS-232 socket. The cassette input comes
  // through the CA3140 at U35, wired as an inverting comparator.
  portBPins() { return 0xFE | (this.tape && this.tape.mode === 'play' ? this.tape.level(this.now()) ^ 1 : 1); }
  portB(v) {
    const spk = (v >> 6) & 1, out = (v >> 1) & 1;
    if (spk !== this.speaker) { this.audioSync(); this.speaker = spk; this.spkT = this.now(); }
    if (out !== this.cassOut) { this.cassOut = out; if (this.tape) this.tape.edge(this.now()); }
    if (this.onPortB) this.onPortB(v, this.now());
  }
  // ---- sound: the speaker's level, sampled into a ring buffer as emulated time passes (the page plays it) ----
  audioSync() {
    if (!this.audioRate) return;
    const now = this.now(); let n = (now - this.audioT) * this.audioRate / BEE.CPU_HZ + this.audioAcc; this.audioT = now;
    if (n < 0 || n > this.audioRate) { this.audioAcc = 0; return; }
    const whole = Math.floor(n); this.audioAcc = n - whole;
    const lv = this.speaker ? 0.5 : -0.5; for (let i = 0; i < whole; i++) this.abuf[this.aw++ & 32767] = lv;
  }

  // ---- keyboard ----
  // The keyboard decoder (U7) is switched on by DISPLAY ENABLE or by the update strobe on RA4. While the character ROM
  // latch is set, D7 holds the DISPLAY ENABLE side off, so only the update strobe scans the keys.
  setKey(name, down) {
    for (let c = 0; c < 8; c++) { const r = BEE_KEYS[c].indexOf(name); if (name && r >= 0) { this.keys[c * 8 + r] = down ? 1 : 0; return true; } }
    return false;
  }
  releaseAll() { this.keys.fill(0); }
  anyKey() { for (let i = 0; i < 64; i++) if (this.keys[i]) return true; return false; }
  // Bring the 6545's light-pen latch and update cycle up to the present
  crtcSync() {
    const k = this.crtc, c = this.cclk();
    if (k.upDue >= 0 && c >= k.upDue) {
      // the update address is on MA0-MA13 with the strobe on RA4: a pressed key at that address raises LPEN
      if (k.strobePin && this.keys[(k.update >> 4) & 63]) k.lightPen(k.update);
      k.update = (k.update + 1) & 0x3FFF; k.reg[18] = k.update >> 8; k.reg[19] = k.update & 0xFF;
      k.upReady = true; k.upDue = -1;
    }
    if (!this.romLatch && !k.lpenFull && k.frame > 1 && this.anyKey()) this.scanStrobe(c);
    this.lastSync = c;
  }
  // The display scan since the last look: the first displayed address whose key is down strobes LPEN. The 6545 stores
  // the address one character on from the one that caused the strobe (AN3, section 7.6).
  scanStrobe(c) {
    const k = this.crtc, from = this.lastSync === undefined ? c - k.frame : Math.max(this.lastSync, c - k.frame);
    if (c <= from) return;
    let best = -1, bestC = Infinity;
    for (let key = 0; key < 64; key++) {
      if (!this.keys[key]) continue;
      // addresses with bits 4-9 = key: start + n, so n runs over the residues with ((start + n) >> 4 & 63) = key
      for (let base = 0; base < k.hDisp * k.vDisp + 1024; base += 1024) {
        const first = ((key << 4) - k.start + base) & 0x3FFF;             // offset of the first of the 16 characters
        for (let n = first; n < first + 16; n++) {
          if (n < 0 || n >= k.hDisp * k.vDisp) continue;
          const row = Math.floor(n / k.hDisp), col = n % k.hDisp;
          for (let ra = 0; ra < k.scans; ra++) {
            const fc = (row * k.scans + ra) * k.hTotal + col;
            let when = Math.floor(from / k.frame) * k.frame + fc; if (when <= from) when += k.frame;
            if (when <= c && when < bestC) { bestC = when; best = (k.start + n) & 0x3FFF; }
          }
          break;                                                            // LPEN rises on the first of the run only
        }
      }
    }
    if (best >= 0) k.lightPen(best + 1);
  }

  // ---- running ----
  cycleT(cyc) { let t = 0; for (const c of cyc) t += c.k === 'ID' ? c.n : BEE_CYC_T[c.k] || 0; return t; }
  step() { const t = this.cycleT(this.cpu.step()); this.t += t; return t; }
  runT(n) { const end = this.t + n; while (this.t < end) this.step(); }
  frameT() { const f = this.crtc.frame; return f > 1000 ? Math.round(f * 4 / 3) : 40000; }   // until the 6545 is programmed, 50 Hz
  runFrame() { this.runT(this.frameT()); this.crtcSync(); }

  // ---- screen ----
  cols() { return this.crtc.hDisp || 64; }
  rows() { return this.crtc.vDisp || 16; }
  cellAt(n) { return this.vread((this.crtc.start + n) & 0x7FF, true); }
  // one scan line of one cell: 8 dots, bit 7 leftmost. Bit 7 of the screen byte picks the programmable characters.
  glyphRow(v, ra) { const i = ((v & 0x7F) << 4) | (ra & 15); return v & 0x80 ? this.pread(i, true) : this.chr[i]; }
  textLines() {
    const out = [], W = this.cols();
    for (let r = 0; r < this.rows(); r++) {
      let s = '';
      for (let c = 0; c < W; c++) { const v = this.cellAt(r * W + c); s += v & 0x80 ? '#' : v >= 0x20 && v < 0x7F ? String.fromCharCode(v) : ' '; }
      out.push(s.replace(/\s+$/, ''));
    }
    return out;
  }
  size() { return { w: this.cols() * 8, h: this.rows() * this.crtc.scans }; }
  // Draw into RGBA pixels of size(); frameNo drives the cursor blink
  render(px, fg = [255, 176, 0], bg = [10, 8, 4], frameNo = 0) {
    const k = this.crtc, W = this.cols(), H = this.rows(), S = k.scans, pw = W * 8;
    const cs = k.reg[10] & 0x1F, ce = k.reg[11] & 0x1F, mode = (k.reg[10] >> 5) & 3;
    const curOn = mode === 0 || (mode === 2 && (frameNo >> 4) & 1) || (mode === 3 && (frameNo >> 5) & 1);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const n = r * W + c, v = this.cellAt(n), isCur = curOn && mode !== 1 && ((k.start + n) & 0x3FFF) === k.cursor;
      for (let y = 0; y < S; y++) {
        let bits = this.glyphRow(v, y);
        if (isCur && y >= cs && y <= ce) bits ^= 0xFF;
        for (let d = 0; d < 8; d++) {
          const col = (bits >> (7 - d)) & 1 ? fg : bg, o = ((r * S + y) * pw + c * 8 + d) * 4;
          px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
        }
      }
    }
  }
}

if (typeof module !== 'undefined') module.exports = { MicroBee, SY6545, BEE, BEE_KEYS, BEE_RAM_CHIPS, BEE_ROM_SOCKETS, beeKeyFor };
