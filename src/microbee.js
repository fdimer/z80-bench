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

// Pinouts of the chips that are not in memchips.js. Pin numbers of U4 and U7 and the lines on them are from the
// keyboard sheet of the redrawn schematic.
MEM_PINOUTS['2516'] = [[1, 'A7'], [2, 'A6'], [3, 'A5'], [4, 'A4'], [5, 'A3'], [6, 'A2'], [7, 'A1'], [8, 'A0'], [9, 'O0'], [10, 'O1'], [11, 'O2'], [12, 'GND', 'g'],
  [13, 'O3'], [14, 'O4'], [15, 'O5'], [16, 'O6'], [17, 'O7'], [18, 'CE'], [19, 'A10'], [20, 'OE'], [21, 'VPP', 'p'], [22, 'A9'], [23, 'A8'], [24, 'VCC', 'p']].map(([n, name, k]) => [n, name, k || 'i']);
MEM_PINOUTS['6545'] = [[1, 'GND', 'g'], [2, 'RESET'], [3, 'LPEN'], ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(n => [4 + n, 'MA' + n]), [18, 'DE'], [19, 'CURSOR'], [20, 'VCC', 'p'],
  [21, 'CLK'], [22, 'R/W'], [23, 'E'], [24, 'RS'], [25, 'CS'], ...[7, 6, 5, 4, 3, 2, 1, 0].map((d, i) => [26 + i, 'D' + d]), ...[4, 3, 2, 1, 0].map((r, i) => [34 + i, 'RA' + r]), [39, 'HSYNC'], [40, 'VSYNC']].map(([n, name, k]) => [n, name, k || 'i']);
MEM_PINOUTS['Z80 PIO'] = [[1, 'D2'], [2, 'D7'], [3, 'D6'], [4, 'CE'], [5, 'C/D'], [6, 'B/A'], [7, 'PA7'], [8, 'PA6'], [9, 'PA5'], [10, 'PA4'], [11, 'GND', 'g'], [12, 'PA3'], [13, 'PA2'], [14, 'PA1'], [15, 'PA0'],
  [16, 'ASTB'], [17, 'BSTB'], [18, 'ARDY'], [19, 'D0'], [20, 'D1'], [21, 'BRDY'], [22, 'IEO'], [23, 'INT'], [24, 'IEI'], [25, 'CLK'], [26, 'VCC', 'p'], ...[0, 1, 2, 3, 4, 5, 6, 7].map(n => [27 + n, 'PB' + n]),
  [35, 'RD'], [36, 'IORQ'], [37, 'M1'], [38, 'D5'], [39, 'D4'], [40, 'D3']].map(([n, name, k]) => [n, name, k || 'i']);
// U4: I0-I7 are the key rows R1-R8, S0-S2 are MA4-MA6, W (the inverted output) goes to the 6545's LPEN, G is grounded
MEM_PINOUTS['74LS151'] = [[1, 'I3'], [2, 'I2'], [3, 'I1'], [4, 'I0'], [5, 'Y', 'c'], [6, 'W'], [7, 'G'], [8, 'GND', 'g'], [9, 'S2'], [10, 'S1'], [11, 'S0'], [12, 'I7'], [13, 'I6'], [14, 'I5'], [15, 'I4'], [16, 'VCC', 'p']].map(([n, name, k]) => [n, name, k || 'i']);
// U7, wired as a one-of-eight decoder: SA and SB are MA7 and MA8, both C inputs are MA9, both strobes come from U20
// (DISPLAY ENABLE or the update strobe); Y0-Y7 are the key columns C1-C8
MEM_PINOUTS['74LS156'] = [[1, '1C'], [2, '1G'], [3, 'SB'], [4, 'Y7'], [5, 'Y6'], [6, 'Y5'], [7, 'Y4'], [8, 'GND', 'g'], [9, 'Y0'], [10, 'Y1'], [11, 'Y2'], [12, 'Y3'], [13, 'SA'], [14, '2G'], [15, '2C'], [16, 'VCC', 'p']].map(([n, name, k]) => [n, name, k || 'i']);
['CE', 'OE', 'CS', 'RESET', 'M1', 'IORQ', 'RD', 'INT', 'ASTB', 'BSTB', 'W', 'G', '1G', '2G', '2C'].forEach(n => MEM_ACTIVE_LOW.add(n));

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
    this.t = 0; this.speaker = 0; this.cassOut = 0; this.pbOut = 0;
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
    this.cchip = new MemChip('U13', '2516', 'character ROM', '2K, read at F000h with the latch set', this.chr, 0, 11, { rom: true, en: 'CE', key: 'MU13', board: 'main board' });
    this.echips = BEE_ROM_SOCKETS.map(([id, at, what], i) => new MemChip(id, '2732', what, `${h4(at)}h-${h4(at + 0xFFF)}h`, this.rom, i * 0x1000, 12, { rom: true, en: 'CE', key: 'C' + id, board: 'core board', socket: i }));
    this.crtcChip = new BoardChip('U9', '6545', 'CRT controller', 'ports 0Ch-0Fh', { key: 'MU9', board: 'main board' });
    this.pioChip = new BoardChip('U1', 'Z80 PIO', 'parallel ports', 'ports 00h-03h', { key: 'MU1', board: 'main board' });
    this.k151 = new BoardChip('U4', '74LS151', 'keyboard row selector', 'rows R1-R8 to LPEN', { key: 'MU4', board: 'main board' });
    this.k156 = new BoardChip('U7', '74LS156', 'keyboard column decoder', 'columns C1-C8', { key: 'MU7', board: 'main board' });
    this.lchips = [this.crtcChip, this.pioChip, this.k151, this.k156];
    this.chips = [...this.rchips, this.vchip, this.pchip, this.cchip, ...this.echips, ...this.lchips];
    this.chipById = {}; for (const c of this.chips) this.chipById[c.key] = c;
    this.banks = this.chips.filter(c => c.arr).map(c => [c]);
    for (const [key, pin, v] of old) if (this.chipById[key]) this.chipById[key].setFault(pin, v);
    this.reflag();
  }
  reflag() { for (const b of this.banks) memBankFlag(b); this.faulty = this.chips.some(c => c.faulty); this.refault(); }
  // ---- what the faults on the 6545, the PIO and the two keyboard chips do, worked out once each time they change ----
  refault() {
    const K = this.crtcChip.lv, P = this.pioChip.lv, R = this.k151.lv, C = this.k156.lv, fx = this.fx = {};
    const bits = (lv, name, n) => { let and = ~0, or = 0; for (let i = 0; i < n; i++) if (name + i in lv) { if (lv[name + i]) or |= 1 << i; else and &= ~(1 << i); } return [and, or]; };
    // 6545: off the bus with CS high or E not moving; RESET low holds it; no CLK and nothing is scanned
    fx.kOff = K.CS === 1 || 'E' in K || K.RESET === 0;
    fx.kDead = fx.kOff && K.RESET === 0 || 'CLK' in K;
    fx.kNoRead = fx.kOff || K['R/W'] === 0; fx.kNoWrite = fx.kOff || K['R/W'] === 1;
    [fx.maAnd, fx.maOr] = bits(K, 'MA', 14); [fx.raAnd, fx.raOr] = bits(K, 'RA', 4);
    fx.ma = fx.maAnd !== ~0 || fx.maOr !== 0; fx.ra = fx.raAnd !== ~0 || fx.raOr !== 0;
    fx.noStrobe = K.RA4 === 0;                         // the update strobe never leaves the chip
    fx.noPen = 'LPEN' in K;                            // a pin that cannot move gives no rising edge
    fx.blank = fx.kDead || K.DE === 0 || 'HSYNC' in K || 'VSYNC' in K;
    fx.noSync = 'HSYNC' in K || 'VSYNC' in K;
    fx.cursor = K.CURSOR;                              // 0: never shown; 1: every cell shows it
    // keyboard: U7 pulls a column low, U4 passes one row, inverted, to LPEN
    const [rAnd, rOr] = bits(R, 'S', 3);
    fx.cSel = [0, 1, 2].map(i => i === 0 ? C.SA : i === 1 ? C.SB : ('1C' in C ? C['1C'] : C['2C']));
    fx.cAnd = ~0; fx.cOr = 0; fx.cSel.forEach((v, i) => { if (v === 1) fx.cOr |= 1 << i; else if (v === 0) fx.cAnd &= ~(1 << i); });
    fx.rAnd = rAnd; fx.rOr = rOr;
    // with its two C inputs at different levels neither half is picked (both low: the lower half; both high: the upper)
    fx.cHalfOff = '1C' in C && '2C' in C && C['1C'] !== C['2C'] ? (C['1C'] === 0 && C['2C'] === 1) : false;
    fx.cOff = C['1G'] === 1 && C['2G'] === 1 || fx.cHalfOff;
    fx.cDeadLo = C['2G'] === 1; fx.cDeadHi = C['1G'] === 1;      // one half of the decoder with its strobe held off
    fx.colDead = 0; fx.colLow = 0; for (let i = 0; i < 8; i++) if ('Y' + i in C) { if (C['Y' + i]) fx.colDead |= 1 << i; else fx.colLow |= 1 << i; }
    fx.rowLow = 0; fx.rowHigh = 0; for (let i = 0; i < 8; i++) if ('I' + i in R) { if (R['I' + i]) fx.rowHigh |= 1 << i; else fx.rowLow |= 1 << i; }
    fx.noOut = 'W' in R || R.G === 1;
    fx.kb = this.k151.faulty || this.k156.faulty || fx.ma || fx.noStrobe || fx.noPen || fx.kDead || K.DE === 0;
    // PIO: off the bus with CE or IORQ high, or held in reset by M1 low
    fx.pOff = P.CE === 1 || P.IORQ === 1 || P.M1 === 0;
    fx.pNoRead = fx.pOff || P.RD === 1; fx.pNoWrite = fx.pOff || P.RD === 0;
    fx.pSel = [P['C/D'], P['B/A']];
    [fx.pbAnd, fx.pbOr] = bits(P, 'PB', 8); fx.pbAnd &= 0xFF;
    fx.pb = this.pioChip.faulty;
    this.portLevels();
    this.kbSig = '';
  }
  // the address as it leaves the 6545's MA pins
  ma(a) { return this.fx.ma ? (a & this.fx.maAnd | this.fx.maOr) & 0x3FFF : a & 0x3FFF; }
  // is the key that address a picks seen as down? (bits 4-6 the row for U4, bits 7-9 the column for U7)
  keyAt(a) {
    const fx = this.fx;
    if (!this.k151.faulty && !this.k156.faulty) return !!this.keys[(a >> 4) & 63];
    if (fx.noOut) return false;
    const row = ((a >> 4) & 7) & fx.rAnd | fx.rOr, col = ((a >> 7) & 7) & fx.cAnd | fx.cOr;
    if (fx.rowLow >> row & 1) return true;             // the row input held low reads as a key down
    if (fx.rowHigh >> row & 1) return false;
    let low = fx.colLow;                               // columns held low, whichever one is being addressed
    if (!(fx.cOff || (col < 4 ? fx.cDeadLo : fx.cDeadHi)) && !(fx.colDead >> col & 1)) low |= 1 << col;
    for (let c = 0; c < 8; c++) if (low >> c & 1 && this.keys[c * 8 + row]) return true;
    return false;
  }
  // the speaker and the cassette output follow the PIO's pins, which a fault can hold
  portLevels(v) {
    if (!this.pio) return;
    if (v === undefined) v = this.pbOut || 0; else this.pbOut = v;
    const fx = this.fx, pin = n => (fx.pb ? (v & fx.pbAnd | fx.pbOr) : v) >> n & 1;
    const spk = pin(6), out = pin(1);
    if (spk !== this.speaker) { this.audioSync(); this.speaker = spk; this.spkT = this.now(); }
    if (out !== this.cassOut) { this.cassOut = out; if (this.tape) this.tape.edge(this.now()); }
  }
  setFault(key, pin, v) { this.chipById[key].setFault(pin, v); this.reflag(); }
  clearFaults(key) { for (const c of this.chips) if (!key || c.key === key) { c.f = {}; c.recalc(); } this.reflag(); }
  romAt(o) { const c = this.echips[o >> 12]; return c.faulty ? memBankRead([c], o & 0xFFF, true) : this.rom[o]; }
  chrAt(i) { return this.cchip.faulty ? memBankRead([this.cchip], i, true) : this.chr[i]; }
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
    if (a < 0xF000) return this.romAt(a - 0x8000);
    this.vidAccess();
    if (a < 0xF800) return this.romLatch ? this.chrAt(a & 0x7FF) : this.vread(a & 0x7FF);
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
    if (a < 0xF000) return this.romAt(a - 0x8000);
    if (a < 0xF800) return this.romLatch ? this.chrAt(a & 0x7FF) : this.vread(a & 0x7FF, true);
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
    if (n >= 12) {
      const fx = this.fx, K = this.crtcChip;
      if (K.faulty) { if (fx.kNoRead) return 0xFF; this.crtcSync(); return K.busD(this.crtc.read('RS' in K.lv ? K.lv.RS : n & 1, this.cclk())); }
      this.crtcSync(); return this.crtc.read(n & 1, this.cclk());
    }
    if (n === 11) this.romLatch = 1;           // LATCH_ROM clocks U33A with whatever is on D0: nothing drives it on a read
    return 0xFF;
  }
  output(p, v) {
    p &= 0xFF; if (p & 0xE0) return;
    const n = p & 0x0F;
    if (n < 4) this.pioWrite(n, v);
    else if (n >= 12) {
      const K = this.crtcChip;
      if (K.faulty) { if (this.fx.kNoWrite) return; this.crtcSync(); this.crtc.write('RS' in K.lv ? K.lv.RS : n & 1, K.busD(v), this.cclk()); }
      else { this.crtcSync(); this.crtc.write(n & 1, v, this.cclk()); }
    }
    else if (n === 11) this.romLatch = v & 1;
  }

  // ---- Z80 PIO (U1): 00h port A data, 01h port A control, 02h port B data, 03h port B control ----
  // Port B: bit 0 cassette in, 1 cassette out, 2 RS-232 clock, 3 CTS in, 4 RxD in, 5 TxD out, 6 speaker, 7 network clock.
  // Port A goes to the 15-way user port and is not used by the machine itself.
  pioWrite(n, v) {
    if (this.pioChip.faulty) { const fx = this.fx; if (fx.pNoWrite) return; v = this.pioChip.busD(v); n = (fx.pSel[0] === undefined ? n & 1 : fx.pSel[0]) | (fx.pSel[1] === undefined ? n & 2 : fx.pSel[1] << 1); }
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
    if (!this.pioChip.faulty) return this.pioReg(n);
    const fx = this.fx; if (fx.pNoRead) return 0xFF;
    return this.pioChip.busD(this.pioReg((fx.pSel[0] === undefined ? n & 1 : fx.pSel[0]) | (fx.pSel[1] === undefined ? n & 2 : fx.pSel[1] << 1)));
  }
  pioReg(n) {
    const ch = n >> 1, P = this.pio;
    if (n & 1) return 0xFF;
    let pins = ch ? this.portBPins() : 0xFF;
    if (ch && this.fx.pb) pins = pins & this.fx.pbAnd | this.fx.pbOr;
    if (P.mode[ch] === 0) return ch && this.fx.pb ? P.data[ch] & this.fx.pbAnd | this.fx.pbOr : P.data[ch];
    if (P.mode[ch] === 3) return (P.data[ch] & ~P.mask[ch]) | (pins & P.mask[ch]);
    return pins;
  }
  // CTS (R0) and PB7 (R7) are pulled up and nothing is plugged into the RS-232 socket. The cassette input comes
  // through the CA3140 at U35, wired as an inverting comparator.
  portBPins() { return 0xFE | (this.tape && this.tape.mode === 'play' ? this.tape.level(this.now()) ^ 1 : 1); }
  portB(v) {
    this.portLevels(v);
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
    const k = this.crtc, c = this.cclk(), fx = this.fx;
    if (fx.kDead) { this.lastSync = c; return; }                  // no clock, or held in reset: nothing is scanned
    if (k.upDue >= 0 && c >= k.upDue) {
      // the update address is on MA0-MA13 with the strobe on RA4: a pressed key at that address raises LPEN
      if (k.strobePin && !fx.noStrobe && !fx.noPen && this.keyAt(this.ma(k.update))) k.lightPen(k.update);
      k.update = (k.update + 1) & 0x3FFF; k.reg[18] = k.update >> 8; k.reg[19] = k.update & 0xFF;
      k.upReady = true; k.upDue = -1;
    }
    if (!this.romLatch && !k.lpenFull && k.frame > 1) {
      if (fx.kb) { if (!fx.noPen && this.crtcChip.lv.DE !== 0) this.scanFaulty(c); }
      else if (this.anyKey()) this.scanStrobe(c);
    }
    this.lastSync = c;
  }
  // The same with faults on the way: every displayed address is tried through ma() and keyAt(). LPEN rises at the
  // first character of each run of addresses whose key is seen as down, on every scan line of the row.
  scanFaulty(c) {
    const k = this.crtc, from = this.lastSync === undefined ? c - k.frame : Math.max(this.lastSync, c - k.frame);
    if (c <= from) return;
    const W = k.hDisp, H = k.vDisp, sig = k.start + ',' + W + ',' + H + ',' + this.keys.join('');
    if (sig !== this.kbSig) {
      this.kbSig = sig; this.kbEdges = [];
      for (let r = 0; r < H; r++) { let was = false; for (let col = 0; col < W; col++) { const on = this.keyAt(this.ma(k.start + r * W + col)); if (on && !was) this.kbEdges.push(r * W + col); was = on; } }
    }
    let best = -1, bestC = Infinity;
    for (const n of this.kbEdges) {
      const row = Math.floor(n / W), col = n % W;
      for (let ra = 0; ra < k.scans; ra++) {
        const fc = (row * k.scans + ra) * k.hTotal + col;
        let when = Math.floor(from / k.frame) * k.frame + fc; if (when <= from) when += k.frame;
        if (when <= c && when < bestC) { bestC = when; best = (k.start + n) & 0x3FFF; }
      }
    }
    if (best >= 0) k.lightPen(best + 1);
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
  cellAt(n) { return this.vread(this.ma(this.crtc.start + n) & 0x7FF, true); }
  // one scan line of one cell: 8 dots, bit 7 leftmost. Bit 7 of the screen byte picks the programmable characters.
  glyphRow(v, ra) { if (this.fx.ra) ra = ra & this.fx.raAnd | this.fx.raOr; const i = ((v & 0x7F) << 4) | (ra & 15); return v & 0x80 ? this.pread(i, true) : this.chrAt(i); }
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
    const curOn = mode === 0 || (mode === 2 && (frameNo >> 4) & 1) || (mode === 3 && (frameNo >> 5) & 1), fx = this.fx;
    if (fx.blank) { for (let o = 0; o < W * H * S * 32; o += 4) { px[o] = bg[0]; px[o + 1] = bg[1]; px[o + 2] = bg[2]; px[o + 3] = 255; } return; }
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const n = r * W + c, v = this.cellAt(n), isCur = fx.cursor === undefined ? curOn && mode !== 1 && ((k.start + n) & 0x3FFF) === k.cursor : fx.cursor === 1;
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
