// ---- Radio Shack TRS-80 Model I ----
// The machine from the Technical Reference Handbook (26-2103): Z80 at 10.6445 MHz / 6 = 1.774 MHz, no wait
// states and no interrupts on the bare machine. ROM at 0000h (Level I 4K, Level II 12K), keyboard matrix
// memory-mapped at 3800h, 1K video RAM at 3C00h, RAM from 4000h. One I/O port, FFh: cassette out (D0-D1),
// cassette motor (D2), 32/64-character select (D3); reading it returns the cassette input latch on D7.
// The ROM is supplied by the user at run time; it is Tandy / Microsoft copyright and never ships with the bench.

const TRS = {
  XTAL: 10644500,
  CPU_HZ: 10644500 / 6,          // 1.774083 MHz
  LINE_T: 112,                   // 15.840 kHz horizontal: 1774083 / 15840 = 112 CPU clocks per scan line
  LINES: 264,                    // 192 picture lines + 72 blanking/border lines, 60 Hz
  FRAME_T: 112 * 264,            // 29568 T-states per frame
  COLS: 64, ROWS: 16, CELL_W: 6, CELL_H: 12, DOTS_H: 7,
  ROM_SIZES: { 4096: 'Level I', 12288: 'Level II' },
};

// Keyboard matrix: address lines A0-A7 drive the rows (3801h, 3802h, 3804h ... 3880h), the data bits are the columns.
const TRS_KEYS = [
  ['@', 'A', 'B', 'C', 'D', 'E', 'F', 'G'],
  ['H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
  ['P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W'],
  ['X', 'Y', 'Z', '', '', '', '', ''],
  ['0', '1', '2', '3', '4', '5', '6', '7'],
  ['8', '9', ':', ';', ',', '-', '.', '/'],
  ['ENTER', 'CLEAR', 'BREAK', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE'],
  ['SHIFT', '', '', '', '', '', '', ''],
];
// Characters typed on a host keyboard -> [key, shifted]
const TRS_SHIFTED = { '!': '1', '"': '2', '#': '3', '$': '4', '%': '5', '&': '6', "'": '7', '(': '8', ')': '9', '*': ':', '+': ';', '<': ',', '=': '-', '>': '.', '?': '/' };
function trsKeyFor(ch) {
  if (ch === '\n' || ch === '\r') return ['ENTER', false];
  if (ch === ' ') return ['SPACE', false];
  const u = ch.toUpperCase();
  if (TRS_SHIFTED[u]) return [TRS_SHIFTED[u], true];
  for (const row of TRS_KEYS) if (row.includes(u)) return [u, false];
  return null;
}

// Character generator: 5 x 7 dots for codes 20h-5Fh. The Model I has no lowercase: video RAM bit 6 is not stored,
// it is made by a NOR of bits 5 and 7, so only these 64 shapes can appear. The Model I's chip is a Motorola MCM6670,
// a mask-programmed character generator; these shapes are read from the dot chart of its preprogrammed version,
// the MCM6674 (Motorola data sheet, figure 6). On the Model I, 5Bh-5Eh show arrows (up, down, left, right) instead
// of the MCM6674's [ \ ] ^. Each glyph is 7 rows, 5 bits per row (bit 4 = leftmost dot).
const TRS_FONT_SRC = {
  0x20: '00000,00000,00000,00000,00000,00000,00000', 0x21: '00100,00100,00100,00100,00100,00000,00100',
  0x22: '01010,01010,01010,00000,00000,00000,00000', 0x23: '01010,01010,11111,01010,11111,01010,01010',
  0x24: '00100,01111,10100,01110,00101,11110,00100', 0x25: '11000,11001,00010,00100,01000,10011,00011',
  0x26: '01000,10100,10100,01000,10101,10010,01101', 0x27: '01100,01100,01000,10000,00000,00000,00000',
  0x28: '00010,00100,01000,01000,01000,00100,00010', 0x29: '01000,00100,00010,00010,00010,00100,01000',
  0x2A: '00100,10101,01110,11111,01110,10101,00100', 0x2B: '00000,00100,00100,11111,00100,00100,00000',
  0x2C: '00000,00000,00000,01100,01100,01000,10000', 0x2D: '00000,00000,00000,11111,00000,00000,00000',
  0x2E: '00000,00000,00000,00000,00000,01100,01100', 0x2F: '00000,00001,00010,00100,01000,10000,00000',
  0x30: '01110,10001,10011,10101,11001,10001,01110', 0x31: '00100,01100,00100,00100,00100,00100,01110',
  0x32: '01110,10001,00001,01110,10000,10000,11111', 0x33: '01110,10001,00001,00110,00001,10001,01110',
  0x34: '00010,00110,01010,10010,11111,00010,00010', 0x35: '11111,10000,11110,00001,00001,10001,01110',
  0x36: '00110,01000,10000,11110,10001,10001,01110', 0x37: '11111,00001,00010,00100,01000,10000,10000',
  0x38: '01110,10001,10001,01110,10001,10001,01110', 0x39: '01110,10001,10001,01111,00001,00010,01100',
  0x3A: '00000,01100,01100,00000,01100,01100,00000', 0x3B: '01100,01100,00000,01100,01100,01000,10000',
  0x3C: '00010,00100,01000,10000,01000,00100,00010', 0x3D: '00000,00000,11111,00000,11111,00000,00000',
  0x3E: '01000,00100,00010,00001,00010,00100,01000', 0x3F: '01110,10001,00001,00010,00100,00000,00100',
  0x40: '01110,10001,00001,01101,10101,10101,01110', 0x41: '00100,01010,10001,10001,11111,10001,10001',
  0x42: '11110,01001,01001,01110,01001,01001,11110', 0x43: '01110,10001,10000,10000,10000,10001,01110',
  0x44: '11110,01001,01001,01001,01001,01001,11110', 0x45: '11111,10000,10000,11100,10000,10000,11111',
  0x46: '11111,10000,10000,11100,10000,10000,10000', 0x47: '01111,10000,10000,10011,10001,10001,01111',
  0x48: '10001,10001,10001,11111,10001,10001,10001', 0x49: '01110,00100,00100,00100,00100,00100,01110',
  0x4A: '00001,00001,00001,00001,00001,10001,01110', 0x4B: '10001,10010,10100,11000,10100,10010,10001',
  0x4C: '10000,10000,10000,10000,10000,10000,11111', 0x4D: '10001,11011,10101,10101,10001,10001,10001',
  0x4E: '10001,11001,10101,10011,10001,10001,10001', 0x4F: '01110,10001,10001,10001,10001,10001,01110',
  0x50: '11110,10001,10001,11110,10000,10000,10000', 0x51: '01110,10001,10001,10001,10101,10010,01101',
  0x52: '11110,10001,10001,11110,10100,10010,10001', 0x53: '01110,10001,10000,01110,00001,10001,01110',
  0x54: '11111,00100,00100,00100,00100,00100,00100', 0x55: '10001,10001,10001,10001,10001,10001,01110',
  0x56: '10001,10001,10001,01010,01010,00100,00100', 0x57: '10001,10001,10001,10001,10101,11011,10001',
  0x58: '10001,10001,01010,00100,01010,10001,10001', 0x59: '10001,10001,01010,00100,00100,00100,00100',
  0x5A: '11111,00001,00010,00100,01000,10000,11111', 0x5B: '00100,01110,10101,00100,00100,00100,00100',
  0x5C: '00100,00100,00100,00100,10101,01110,00100', 0x5D: '00000,00100,01000,11111,01000,00100,00000',
  0x5E: '00000,00100,00010,11111,00010,00100,00000', 0x5F: '00000,00000,00000,00000,00000,00000,11111',
};
const TRS_FONT = new Uint8Array(128 * 7);
for (const [code, rows] of Object.entries(TRS_FONT_SRC)) rows.split(',').forEach((r, i) => { TRS_FONT[+code * 7 + i] = parseInt(r, 2); });

// The board's memory chips (Technical Reference Handbook parts list and schematic, 1978):
//   video RAM: seven 2102 1K x 1 static RAMs, one per bit; bit 6 has no chip, Z30 makes it (NOR of bits 5 and 7)
//   main RAM: eight dynamic RAMs Z13-Z20, one per data bit: 4096 (4K x 1) on a 4K board, 4116 (16K x 1) on 16K
const TRS_VRAM_CHIPS = [['Z48', 0], ['Z47', 1], ['Z46', 2], ['Z45', 3], ['Z61', 4], ['Z62', 5], ['Z63', 7]];
const TRS_RAM_CHIPS = [['Z17', 0], ['Z16', 1], ['Z18', 2], ['Z19', 3], ['Z15', 4], ['Z20', 5], ['Z14', 6], ['Z13', 7]];

// T-states per logged bus cycle (no wait states on the Model I)
const TRS_CYC_T = { M1: 4, MR: 3, MW: 3, IR: 4, IW: 4, IA: 6 };

class TRS80 {
  constructor(rom, opts = {}) {
    this.setRom(rom);
    this.ramK = opts.ramK || 16;           // 4K or 16K on the main board (X3/X71 shunts); 48K with an Expansion Interface
    this.ram = new Uint8Array(0xC000);
    this.vram = new Uint8Array(1024);
    this.keys = new Uint8Array(8);          // pressed keys, one byte per matrix row
    this.cpu = new Z80(this);
    this.cpu.log = true;
    this.t = 0;                             // T-states since power-up
    this.frameT = 0;
    this.modesel = 0;                       // 1 = 32 characters per line
    this.cassOut = 0; this.motor = 0; this.cassLatch = 0;
    this.tape = typeof TRSCassette !== 'undefined' ? new TRSCassette() : null;
    this.lastLevel = 0;
    this.snowOn = true; this.snow = []; this.snowPrev = []; this.snowFrame = -1;
    this.clockBase = null;                  // the page can supply the T-state count at the start of the instruction
    this.buildChips();
    this.powerOn();
  }
  setRom(rom) {
    const r = rom ? new Uint8Array(rom) : new Uint8Array(0);
    this.rom = r.length > 12288 ? r.slice(0, 12288) : r;
    this.romEnd = this.rom.length ? (this.rom.length <= 4096 ? 0x1000 : 0x3000) : 0;
    this.level = TRS.ROM_SIZES[this.rom.length] || (this.rom.length ? 'custom' : 'none');
  }
  powerOn() {
    // power-up: RAM and video RAM hold random contents, CPU starts at 0000h
    for (let i = 0; i < this.ram.length; i++) this.ram[i] = (i * 1103515245 + 12345) >>> 16 & 0xFF;
    for (let i = 0; i < 1024; i++) this.vram[i] = (i * 2654435761) >>> 24 & 0xBF;
    this.cpu.reset(); this.t = 0; this.frameT = 0; this.modesel = 0; this.cassOut = 0; this.motor = 0; this.cassLatch = 0;
    this.snow = []; this.snowPrev = []; this.snowFrame = -1;
    if (this.tape) this.tape.lastT = null;
  }
  // ---- memory chips ----
  buildChips() {
    const old = this.chips ? memFaultList(this) : [];
    this.vbank = TRS_VRAM_CHIPS.map(([id, bit]) => new MemChip(id, '2102', `video RAM, bit ${bit}`, '3C00h-3FFFh', this.vram, 0, 10, { dram: true, bit, en: 'CE' }));
    const k16 = this.ramK >= 16;
    this.rbank = TRS_RAM_CHIPS.map(([id, bit]) => new MemChip(id, k16 ? '4116' : '4096', `RAM, bit ${bit}`, k16 ? '4000h-7FFFh' : '4000h-4FFFh',
      this.ram, 0, k16 ? 14 : 12, { dram: true, bit, mux: k16 ? 7 : 6, en: k16 ? 'RAS' : 'CS' }));
    this.chips = [...this.vbank, ...this.rbank];
    this.chipById = Object.fromEntries(this.chips.map(c => [c.id, c]));
    this.banks = [this.vbank, this.rbank];
    for (const [id, pin, v] of old) if (this.chipById[id] && MEM_PINOUTS[this.chipById[id].part].some(q => q[1] === pin)) this.chipById[id].setFault(pin, v);
    for (const b of this.banks) memBankFlag(b); this.faulty = this.chips.some(c => c.faulty);
  }
  setFault(id, pin, v) { memSetFault(this, id, pin, v); }
  clearFaults(id) { if (id) { this.chipById[id].f = {}; this.chipById[id].recalc(); for (const b of this.banks) memBankFlag(b); this.faulty = this.chips.some(c => c.faulty); } else memClearFaults(this); }
  faultList() { return memFaultList(this); }
  setRamK(k) { this.ramK = k; this.buildChips(); }
  onBoardTop() { return this.ramK >= 16 ? 0x8000 : 0x5000; }

  resetButton() { this.cpu.nmiPending = true; }   // the RESET switch on the back pulls /NMI: the ROM restarts at 0066h
  ramTop() { return 0x4000 + this.ramK * 1024; }

  // ---- memory ----
  read(a) {
    if (a < 0x3800) return a < this.romEnd ? (a < this.rom.length ? this.rom[a] : 0xFF) : 0xFF;
    if (a < 0x3C00) return this.kbd(a);
    if (a < 0x4000) { this.vidAccess(); return this.vread(a & 0x3FF); }
    if (a >= this.ramTop()) return 0xFF;
    return this.rbank.faulty && a < this.onBoardTop() ? memBankRead(this.rbank, a - 0x4000) : this.ram[a - 0x4000];
  }
  write(a, v) {
    if (a >= 0x3C00 && a < 0x4000) {                                    // bit 6 is not stored
      this.vidAccess();
      if (this.vbank.faulty) { memBankWrite(this.vbank, a & 0x3FF, v & 0xBF); this.vram[a & 0x3FF] &= 0xBF; } else this.vram[a & 0x3FF] = v & 0xBF;
    } else if (a >= 0x4000 && a < this.ramTop()) {
      if (this.rbank.faulty && a < this.onBoardTop()) memBankWrite(this.rbank, a - 0x4000, v); else this.ram[a - 0x4000] = v;
    }
  }
  vraw(i, quiet) { return this.vbank.faulty ? memBankRead(this.vbank, i, quiet) & 0xBF : this.vram[i]; }
  vread(i, quiet) { const v = this.vraw(i, quiet); return v | ((v & 0xA0) ? 0 : 0x40); } // bit 6 = NOR(bit 5, bit 7) (Z30)
  peekQuiet(a) { a &= 0xFFFF; if (a >= 0x3C00 && a < 0x4000) return this.vread(a & 0x3FF, true); if (a >= 0x4000 && a < this.ramTop() && this.rbank.faulty && a < this.onBoardTop()) return memBankRead(this.rbank, a - 0x4000, true); return a >= 0x3800 && a < 0x3C00 ? this.kbd(a) : this.read(a); }

  // ---- video timing: the beam position at T-state t (frame start = top left of the picture) ----
  // One character per CPU clock (6 dots of the 10.6445 MHz dot clock); 112 clocks a line (64 shown, 48 border and
  // retrace: the Z50 counter's 0-7 shown, 8-13 not); 12 scan lines a character row (Z12); 22 row times a frame (Z32:
  // 16 shown). In 32-character mode each character takes two clocks and only even addresses are read (C1 held low).
  beam(t) {
    const ft = ((t % TRS.FRAME_T) + TRS.FRAME_T) % TRS.FRAME_T, line = Math.floor(ft / TRS.LINE_T), clk = ft % TRS.LINE_T;
    const row = Math.floor(line / 12), scan = line % 12, shownLine = line < 192, shownCol = clk < 64;
    const col = this.modesel ? clk & ~1 : clk;
    return { frame: Math.floor(t / TRS.FRAME_T), line, clk, row, scan, col, blank: !(shownLine && shownCol),
             V: shownLine ? row * 64 + (col & 63) : -1, z50: clk >> 3, z65: (clk >> 1) & 3, c1: this.modesel ? 0 : clk & 1, l8: scan >= 8 };
  }
  // The CPU taking the video RAM (VID* low) clears the latches Z27/Z28 through Z7: the beam draws black until the next
  // latch pulse after the CPU lets go. A memory cycle holds VID* for about two clocks, so about three characters on that
  // scan line go black: the "snow" streaks of the Model I.
  vidAccess() {
    if (!this.snowOn) return;
    let t = this.clockBase ? this.clockBase() : this.t;
    for (const c of this.cpu.cyc) t += c.k === 'ID' ? c.n : TRS_CYC_T[c.k] || 0;
    t += 1;                                  // MREQ goes low in T1 of the access
    const b = this.beam(t);
    if (b.frame !== this.snowFrame) { this.snowPrev = b.frame === this.snowFrame + 1 ? this.snow : []; this.snow = []; this.snowFrame = b.frame; }
    if (!b.blank && this.snow.length < 4000) this.snow.push(b.line * 64 + b.clk);
  }
  snowShown(nowFrame) {      // the streaks of the last whole frame
    if (nowFrame > this.snowFrame + 1) return [];
    return nowFrame === this.snowFrame + 1 ? this.snow : this.snowPrev;
  }
  kbd(a) { let v = 0; for (let r = 0; r < 8; r++) if (a & (1 << r)) v |= this.keys[r]; return v; }
  peek(a) { return this.read(a & 0xFFFF); }

  // ---- I/O: port FFh only (decoded from A0-A7) ----
  // The tape moves with the T-state count; it is brought up to date whenever the CPU uses the port (and each frame).
  tapeSync() {
    const t = (this.clockBase ? this.clockBase() : this.t) + 8;   // IN and OUT use the port about 8 clocks in
    if (this.tape && this.tape.advance(t, this.motor)) this.cassLatch = 1;   // a pulse sets Z24
  }
  input(p) {
    if ((p & 0xFF) !== 0xFF) return 0xFF;
    this.tapeSync();
    return (this.cassLatch ? 0x80 : 0) | (this.modesel ? 0x40 : 0) | 0x3F;
  }
  output(p, v) {
    if ((p & 0xFF) !== 0xFF) return;
    this.tapeSync();
    this.cassOut = v & 3; this.motor = (v >> 2) & 1; this.modesel = (v >> 3) & 1;
    if (this.tape) this.tape.out(this.cassOut, this.motor);
    // writing the port resets the cassette input flip-flop, unless the level detector is still holding it set
    this.cassLatch = this.tape && this.tape.active ? 1 : 0;
  }

  // ---- keyboard ----
  setKey(name, down) {
    for (let r = 0; r < 8; r++) { const c = TRS_KEYS[r].indexOf(name); if (c >= 0) { if (down) this.keys[r] |= 1 << c; else this.keys[r] &= ~(1 << c); return true; } }
    return false;
  }
  releaseAll() { this.keys.fill(0); }

  // ---- running ----
  cycleT(cyc) { let t = 0; for (const c of cyc) t += c.k === 'ID' ? c.n : TRS_CYC_T[c.k] || 0; return t; }
  step() { const cyc = this.cpu.step(); const t = this.cycleT(cyc); this.t += t; this.frameT += t; return t; }
  runT(n) { const end = this.t + n; while (this.t < end) this.step(); }
  runFrame() { this.runT(TRS.FRAME_T - this.frameT % TRS.FRAME_T || TRS.FRAME_T); this.frameT %= TRS.FRAME_T; this.tapeSync(); }

  // ---- screen ----
  // what the video circuit makes of one cell: 12 rows of 6 dots (bit 5 = leftmost)
  cellDots(v) {
    const rows = [];
    for (let y = 0; y < 12; y++) {
      if (v & 0x80) { const blk = v >> ((y >> 2) * 2); rows.push((blk & 1 ? 0b111000 : 0) | (blk & 2 ? 0b000111 : 0)); }
      else rows.push(y < 7 ? TRS_FONT[(v & 0x7F) * 7 + y] << 1 : 0);
    }
    return rows;
  }
  textLines() {            // the screen as text (graphics cells as '#'), for tests and copying
    const out = [];
    for (let r = 0; r < 16; r++) {
      let s = '';
      for (let c = 0; c < 64; c += this.modesel ? 2 : 1) {
        const v = this.vread(r * 64 + c);
        s += v & 0x80 ? ((v & 0x3F) ? '#' : ' ') : String.fromCharCode(v & 0x7F);
      }
      out.push(s.replace(/\s+$/, ''));
    }
    return out;
  }
  // Draw into RGBA pixels: 384 x 192 dots (6 x 12 per cell); in 32-character mode each dot is twice as wide
  // and only the even video addresses are shown.
  render(px, fg = [220, 232, 255], bg = [8, 10, 14], frameNow) {
    const W = 384;
    for (let r = 0; r < 16; r++) for (let c = 0; c < 64; c++) {
      const src = this.modesel ? (c & ~1) : c, v = this.vread(r * 64 + src, true);
      for (let y = 0; y < 12; y++) {
        let bits = 0;
        if (v & 0x80) {                 // graphics: 2 x 3 blocks, each 3 dots wide and 4 lines high
          const blk = v >> ((y >> 2) * 2);
          bits = (blk & 1 ? 0b111000 : 0) | (blk & 2 ? 0b000111 : 0);
        } else if (y < 7) bits = TRS_FONT[(v & 0x7F) * 7 + y] << 1;   // 5 dots plus a blank column
        if (this.modesel) {             // 32-character mode: dots doubled across a pair of cells
          const half = c & 1, wide = [];
          for (let d = 5; d >= 0; d--) wide.push((bits >> d) & 1, (bits >> d) & 1);
          bits = 0; for (let d = 0; d < 6; d++) bits = bits << 1 | wide[half * 6 + d];
        }
        for (let d = 0; d < 6; d++) {
          const on = (bits >> (5 - d)) & 1, o = ((r * 12 + y) * W + c * 6 + d) * 4;
          const col = on ? fg : bg; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
        }
      }
    }
    if (this.snowOn && frameNow !== undefined) {
      for (const k of this.snowShown(frameNow)) {
        const line = k >> 6, clk = k & 63;
        for (let x = clk * 6; x < Math.min(384, (clk + 3) * 6); x++) { const o = (line * W + x) * 4; px[o] = bg[0]; px[o + 1] = bg[1]; px[o + 2] = bg[2]; }
      }
    }
  }
}

if (typeof module !== 'undefined') module.exports = { TRS80, TRS, TRS_KEYS, TRS_FONT, TRS_VRAM_CHIPS, TRS_RAM_CHIPS, trsKeyFor };
