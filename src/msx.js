// MSX1 machine model for Z80 Bench, set up as the Sony HB-55P (16K RAM) or HB-75P (64K RAM).
// An MSX is a Z80A at 3.58 MHz with three support chips:
//   TMS9929A video processor (ports 98h data, 99h control/status): 16K of its own video RAM, four screen
//     modes, 32 sprites, and the machine's only interrupt, once per frame (50 Hz on these PAL machines).
//   8255 PPI (ports A8h-ABh): port A is the slot-select register, port B reads the keyboard columns,
//     port C picks the keyboard row (bits 0-3) and drives the cassette motor, cassette output, CAPS lamp and
//     key click.
//   AY-3-8910 sound generator (ports A0h address, A1h write, A2h read): its I/O port A reads the joysticks
//     and the cassette input.
// Memory is four 16K pages; each page shows one of four primary slots, chosen by two bits of PPI port A
// (bits 1-0 page 0 ... bits 7-6 page 3). Slot 0 holds the 32K BIOS + BASIC ROM, on these Sonys also the 16K
// Personal Data Bank firmware at 8000h, and on the HB-55P its 16K of RAM at C000h. Slots 1 and 3 are the
// cartridge slots. The HB-75P has 64K of RAM in slot 2.
// Memory chips (src/memchips.js), for the pin display and fault simulation, from the Sony service manual's
// schematic (MAIN 1/2): IC42 (BIOS) and IC43 (BASIC) are the two 16K halves of the system ROM (one 32K mask ROM in
// IC42 on some boards), IC44 is the firmware ROM; IC58-IC61 and IC65-IC68 are the main RAM, one chip per data bit D0-D7 (4116s
// for the HB-55P's 16K, 64K chips for the HB-75P); IC3-IC6 and IC9-IC12 are the eight 4116s of the video RAM,
// IC3 holding the video processor's RD0 (the most significant bit) and IC12 its RD7.
// Address multiplexing as drawn: main RAM pins A0-A6 carry AB0-AB6 then AB7-AB13, and A7 carries AB14 then AB15;
// video RAM pin An is the video processor's AD(n+1), which carries address bit 6-n (row) then 13-n (column).
// Cassette: .cas tape images are handled by trapping the BIOS tape routines (TAPION 00E1h, TAPIN 00E4h, TAPIOF
// 00E7h, TAPOON 00EAh, TAPOUT 00EDh, TAPOOF 00F0h) instead of modelling the audio signal, so loading and saving
// are instant. A .cas file is the bytes of each tape block, every block preceded by an 8-byte marker.
// With tapeReal set the routines run instead and the audio signal is modelled: see 'the cassette as a signal'.
// Sound: the AY-3-8910's three square-wave tone channels, noise generator and envelope are computed sample by
// sample as emulated time passes (when audioRate is set) into a ring buffer the page plays; the 1-bit key click
// on PPI port C bit 7 is mixed in.
// The Z80 on an MSX gets one wait state in every opcode fetch, so M1 cycles take 5 T-states.
// The three support chips are board chips with pins too, from the same schematic: IC2 the TMS9929ANL video processor,
// IC16 the uPD8255AC-5 PPI, IC48 the AY-3-8910 sound chip. See ioFaults for what their pin faults do.

const MSX = {
  CPU_HZ: 3579545,
  TAPE_BIT: 3579545 / 1200,      // T-states in one bit on tape
  LINE_T: 228,              // T-states per scan line (CPU clock = video clock / 3)
  LINES: 313,               // PAL
  W: 256, H: 192, BORDER: 12,
  PALETTE: [[0, 0, 0], [0, 0, 0], [33, 200, 66], [94, 220, 120], [84, 85, 237], [125, 118, 252], [212, 82, 77], [66, 235, 245],
            [252, 85, 84], [255, 121, 120], [212, 193, 84], [230, 206, 128], [33, 176, 59], [201, 91, 186], [204, 204, 204], [255, 255, 255]],
  COLOUR_NAMES: ['transparent', 'black', 'medium green', 'light green', 'dark blue', 'light blue', 'dark red', 'cyan', 'medium red', 'light red', 'dark yellow', 'light yellow', 'dark green', 'magenta', 'grey', 'white'],
  MODE_NAMES: { g1: 'Graphics I (SCREEN 1)', g2: 'Graphics II (SCREEN 2)', text: 'Text 40x24 (SCREEN 0)', mc: 'Multicolour (SCREEN 3)' }
};
MSX.FW = MSX.W + 2 * MSX.BORDER; MSX.FH = MSX.H + 2 * MSX.BORDER;
// Keyboard matrix (international layout): row selected by PPI port C bits 0-3, columns read on port B, active low.
const MSX_KEYS = [
  ['0', '1', '2', '3', '4', '5', '6', '7'],
  ['8', '9', '-', '=', '\\', '[', ']', ';'],
  ["'", '`', ',', '.', '/', 'Dead', 'A', 'B'],
  ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
  ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'],
  ['S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'],
  ['Shift', 'Ctrl', 'Graph', 'Caps', 'Code', 'F1', 'F2', 'F3'],
  ['F4', 'F5', 'Esc', 'Tab', 'Stop', 'BS', 'Select', 'Return'],
  ['Space', 'Home', 'Ins', 'Del', 'Left', 'Up', 'Down', 'Right']
];
const MSX_KEYPOS = {}; MSX_KEYS.forEach((row, r) => row.forEach((k, c) => { MSX_KEYPOS[k] = [r, c]; }));
const MSX_CAS_HDR = [0x1F, 0xA6, 0xDE, 0xBA, 0xCC, 0x13, 0x7D, 0x74];
const MSX_PSG_VOL = [0, 0.0078, 0.011, 0.0156, 0.0221, 0.0313, 0.0442, 0.0625, 0.0884, 0.125, 0.1768, 0.25, 0.3536, 0.5, 0.7071, 1];
const MSX_PSG_TICK_HZ = MSX.CPU_HZ / 16;      // a tone output flips every (period) of these ticks; noise and envelope step every 2 x period
// the support chips' pinouts
MEM_PINOUTS.uPD8255 = [[1, 'PA3'], [2, 'PA2'], [3, 'PA1'], [4, 'PA0'], [5, 'RD'], [6, 'CS'], [7, 'GND', 'g'], [8, 'A1'], [9, 'A0'], [10, 'PC7'], [11, 'PC6'], [12, 'PC5'], [13, 'PC4'], [14, 'PC0'], [15, 'PC1'], [16, 'PC2'], [17, 'PC3'],
  [18, 'PB0'], [19, 'PB1'], [20, 'PB2'], [21, 'PB3'], [22, 'PB4'], [23, 'PB5'], [24, 'PB6'], [25, 'PB7'], [26, 'VCC', 'p'], [27, 'D7'], [28, 'D6'], [29, 'D5'], [30, 'D4'], [31, 'D3'], [32, 'D2'], [33, 'D1'], [34, 'D0'],
  [35, 'RESET'], [36, 'WR'], [37, 'PA7'], [38, 'PA6'], [39, 'PA5'], [40, 'PA4']].map(([n, name, k]) => [n, name, k || 'i']);
MEM_PINOUTS['AY-3-8910'] = [[1, 'GND', 'g'], [2, 'NC', 'c'], [3, 'B'], [4, 'A'], [5, 'NC', 'c'], ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [6 + k, 'IOB' + n]), ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [14 + k, 'IOA' + n]),
  [22, 'CLOCK'], [23, 'RESET'], [24, 'A9'], [25, 'A8'], [26, 'TEST2', 'c'], [27, 'BDIR'], [28, 'BC2'], [29, 'BC1'], ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [30 + k, 'DA' + n]), [38, 'C'], [39, 'TEST1', 'c'], [40, 'VCC', 'p']].map(([n, name, k]) => [n, name, k || 'i']);
MEM_PINOUTS.TMS9929A = [[1, 'RAS'], [2, 'CAS'], ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [3 + k, 'AD' + n]), [11, 'R/W'], [12, 'VSS', 'g'], [13, 'MODE'], [14, 'CSW'], [15, 'CSR'], [16, 'INT'],
  ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [17 + k, 'CD' + n]), ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, k) => [25 + k, 'RD' + n]), [33, 'VCC', 'p'], [34, 'RESET'], [35, 'B-Y'], [36, 'Y'], [37, 'CPUCLK', 'c'], [38, 'R-Y'], [39, 'XTAL1'], [40, 'XTAL2']].map(([n, name, k]) => [n, name, k || 'i']);
for (const n of ['CSW', 'CSR', 'INT', 'RD', 'WR', 'CS']) MEM_ACTIVE_LOW.add(n);
const MSX_CYC_T = { M1: 5, MR: 3, MW: 3, IR: 4, IW: 4, IA: 7 };

// MSX BASIC keywords: tokens 81h-FCh, and the functions that follow an FFh prefix (81h-B0h)
const MSX_TOKENS = ['END', 'FOR', 'NEXT', 'DATA', 'INPUT', 'DIM', 'READ', 'LET', 'GOTO', 'RUN', 'IF', 'RESTORE', 'GOSUB', 'RETURN', 'REM', 'STOP', 'PRINT', 'CLEAR', 'LIST', 'NEW',
  'ON', 'WAIT', 'DEF', 'POKE', 'CONT', 'CSAVE', 'CLOAD', 'OUT', 'LPRINT', 'LLIST', 'CLS', 'WIDTH', 'ELSE', 'TRON', 'TROFF', 'SWAP', 'ERASE', 'ERROR', 'RESUME', 'DELETE',
  'AUTO', 'RENUM', 'DEFSTR', 'DEFINT', 'DEFSNG', 'DEFDBL', 'LINE', 'OPEN', 'FIELD', 'GET', 'PUT', 'CLOSE', 'LOAD', 'MERGE', 'FILES', 'LSET', 'RSET', 'SAVE', 'LFILES', 'CIRCLE',
  'COLOR', 'DRAW', 'PAINT', 'BEEP', 'PLAY', 'PSET', 'PRESET', 'SOUND', 'SCREEN', 'VPOKE', 'SPRITE', 'VDP', 'BASE', 'CALL', 'TIME', 'KEY', 'MAX', 'MOTOR', 'BLOAD', 'BSAVE',
  'DSKO$', 'SET', 'NAME', 'KILL', 'IPL', 'COPY', 'CMD', 'LOCATE', 'TO', 'THEN', 'TAB(', 'STEP', 'USR', 'FN', 'SPC(', 'NOT', 'ERL', 'ERR', 'STRING$', 'USING',
  'INSTR', "'", 'VARPTR', 'CSRLIN', 'ATTR$', 'DSKI$', 'OFF', 'INKEY$', 'POINT', '>', '=', '<', '+', '-', '*', '/', '^', 'AND', 'OR', 'XOR', 'EQV', 'IMP', 'MOD', '\\'];
const MSX_FUNCS = ['LEFT$', 'RIGHT$', 'MID$', 'SGN', 'INT', 'ABS', 'SQR', 'RND', 'SIN', 'LOG', 'EXP', 'COS', 'TAN', 'ATN', 'FRE', 'INP', 'POS', 'LEN', 'STR$', 'VAL', 'ASC', 'CHR$', 'PEEK', 'VPEEK',
  'SPACE$', 'OCT$', 'HEX$', 'LPOS', 'BIN$', 'CINT', 'CSNG', 'CDBL', 'FIX', 'STICK', 'STRIG', 'PDL', 'PAD', 'DSKF', 'FPOS', 'CVI', 'CVS', 'CVD', 'EOF', 'LOC', 'LOF', 'MKI$', 'MKS$', 'MKD$'];
const MSX_SYSVARS = [
  [0xF672, 'MEMSIZ', 2, 'top of string space'], [0xF674, 'STKTOP', 2, 'top of the machine stack'], [0xF676, 'TXTTAB', 2, 'start of the BASIC program'],
  [0xF6C2, 'VARTAB', 2, 'start of simple variables (end of program)'], [0xF6C4, 'ARYTAB', 2, 'start of arrays'], [0xF6C6, 'STREND', 2, 'end of arrays (start of free space)'],
  [0xF69B, 'FRETOP', 2, 'bottom of used string space'], [0xFC48, 'BOTTOM', 2, 'lowest RAM address found'], [0xFC4A, 'HIMEM', 2, 'highest address BASIC may use'],
  [0xF41C, 'CURLIN', 2, 'line being run (FFFFh = direct mode)'], [0xFCAF, 'SCRMOD', 1, 'screen mode'], [0xF3B0, 'LINLEN', 1, 'line width'],
  [0xF3DC, 'CSRY', 1, 'cursor row'], [0xF3DD, 'CSRX', 1, 'cursor column'], [0xF3E9, 'FORCLR', 1, 'foreground colour'], [0xF3EA, 'BAKCLR', 1, 'background colour'], [0xF3EB, 'BDRCLR', 1, 'border colour'],
  [0xF3DF, 'RG0SAV', 1, 'copy of VDP register 0'], [0xF3E0, 'RG1SAV', 1, 'copy of VDP register 1'], [0xF3E7, 'STATFL', 1, 'copy of the VDP status'],
  [0xFC9E, 'JIFFY', 2, 'frame counter (TIME)'], [0xFCAB, 'CAPST', 1, 'CAPS lock state'], [0xF3F8, 'PUTPNT', 2, 'keyboard buffer: next free'], [0xF3FA, 'GETPNT', 2, 'keyboard buffer: next to read'],
  [0xFCC1, 'EXPTBL', 1, 'slot 0 expanded flag / main ROM slot'], [0xFAF8, 'EXBRSA', 1, 'sub-ROM slot (0 on MSX1)']
];

// A cartridge: a plain ROM placed at its base address, or a "mega ROM" whose 8K segments are switched by
// writes into the cartridge's own address space (four common mapper types).
const MSX_MAPPERS = { plain: 'plain ROM', konami: 'Konami', scc: 'Konami SCC', ascii8: 'ASCII 8K', ascii16: 'ASCII 16K' };
class MSXCart {
  constructor(rom, type) {
    this.rom = rom; this.len = rom.length; this.name = '';
    this.type = type || MSXCart.guess(rom);
    this.base = 0x4000; this.reset();
    if (this.type === 'plain') {
      const ab = o => rom[o] === 0x41 && rom[o + 1] === 0x42, w = o => rom[o] | rom[o + 1] << 8;
      if (this.len > 0x8000) this.base = ab(0x4000) || this.len > 0xC000 ? 0 : 0x4000;
      else if (this.len <= 0x4000 && ab(0)) { const init = w(2); if ((init === 0 && w(8)) || (init >= 0x8000 && init < 0xC000)) this.base = 0x8000; }
    }
  }
  reset() { this.bank = this.type === 'ascii8' ? [0, 0, 0, 0] : this.type === 'ascii16' ? [0, 1, 0, 1] : [0, 1, 2, 3]; }
  // how openMSX-style guessing works: count the LD (nnnn),A instructions that write to each mapper's switch addresses
  static guess(rom) {
    if (rom.length <= 0x10000) return 'plain';
    const n = { konami: 0, scc: 0, ascii8: 0, ascii16: 0 };
    for (let i = 0; i < rom.length - 2; i++) if (rom[i] === 0x32) {
      const a = rom[i + 1] | rom[i + 2] << 8;
      if (a === 0x5000 || a === 0x9000 || a === 0xB000) n.scc += 2;
      else if (a === 0x4000 || a === 0x8000 || a === 0xA000) n.konami += 2;
      else if (a === 0x6800 || a === 0x7800) n.ascii8 += 2;
      else if (a === 0x6000) { n.konami++; n.ascii8++; n.ascii16++; }
      else if (a === 0x7000) { n.scc++; n.ascii8++; n.ascii16++; }
      else if (a === 0x77FF) n.ascii16 += 2;
    }
    let best = 'ascii8'; for (const k of ['konami', 'scc', 'ascii16']) if (n[k] > n[best]) best = k;
    return best;
  }
  read(a) {
    if (this.type === 'plain') {
      if (this.len <= 0x4000) {
        if (a < this.base || a >= 0xC000) return 0xFF;
        return this.rom[(a - this.base) % this.len];          // 8K and 16K ROMs repeat up to BFFFh
      }
      const o = a - this.base; return o >= 0 && o < this.len ? this.rom[o] : 0xFF;
    }
    if (a < 0x4000 || a >= 0xC000) return 0xFF;
    return this.rom[(this.bank[(a - 0x4000) >> 13] * 0x2000 + (a & 0x1FFF)) % this.len];
  }
  write(a, v) {
    const b = this.bank;
    switch (this.type) {
      case 'konami': if (a >= 0x6000 && a < 0xC000) b[(a - 0x4000) >> 13] = v; break;
      case 'scc': if ((a & 0x1800) === 0x1000 && a >= 0x5000 && a < 0xC000) b[(a - 0x4000) >> 13] = v; break;
      case 'ascii8': if (a >= 0x6000 && a < 0x8000) b[(a >> 11) & 3] = v; break;
      case 'ascii16': if (a >= 0x6000 && a < 0x6800) { b[0] = v * 2; b[1] = v * 2 + 1; } else if (a >= 0x7000 && a < 0x7800) { b[2] = v * 2; b[3] = v * 2 + 1; } break;
    }
  }
}

class MSXMachine {
  constructor() {
    this.bios = new Uint8Array(0x8000); this.hasBios = false;
    this.fw = new Uint8Array(0x4000); this.hasFw = false; this.fwOn = true;
    this.ram = new Uint8Array(0x10000);
    this.vram = new Uint8Array(0x4000);
    const C = (id, part, what, range, arr, base, abits, extra) => new MemChip(id, part, what, range, arr, base, abits, extra);
    this.romChips = [C('IC42', '27128', 'system ROM: BIOS', '0000h-3FFFh in slot 0', this.bios, 0, 14, { rom: true }), C('IC43', '27128', 'system ROM: BASIC', '4000h-7FFFh in slot 0', this.bios, 0x4000, 14, { rom: true }),
      C('IC44', '27128', 'firmware ROM: Personal Data Bank', '8000h-BFFFh in slot 0', this.fw, 0, 14, { rom: true })];
    const amap16 = [0, 1, 2, 3, 4, 5, 6].map(n => (1 << n) | (1 << (n + 7))), amap64 = [...amap16, 0xC000];
    this.ram16 = [0, 1, 2, 3, 4, 5, 6, 7].map(bit => C('IC' + [58, 59, 60, 61, 65, 66, 67, 68][bit], '4116', `main RAM, data bit ${bit}`, 'C000h-FFFFh in slot 0', this.ram, 0xC000, 14, { dram: true, bit, mux: 7, amap: amap16 }));
    this.ram64 = [0, 1, 2, 3, 4, 5, 6, 7].map(bit => C('IC' + [58, 59, 60, 61, 65, 66, 67, 68][bit], '4164', `main RAM, data bit ${bit}`, '0000h-FFFFh in slot 2', this.ram, 0, 16, { dram: true, bit, mux: 8, amap: amap64 }));
    const vmap = [0, 1, 2, 3, 4, 5, 6].map(n => (1 << (6 - n)) | (1 << (13 - n)));
    this.vBank = [3, 4, 5, 6, 9, 10, 11, 12].map((ic, k) => C('IC' + ic, '4116', `video RAM, data bit ${7 - k} (RD${k})`, 'video RAM 0000h-3FFFh, reached through the video processor', this.vram, 0, 14, { dram: true, bit: 7 - k, mux: 7, amap: vmap }));
    this.acc = new Uint32Array(5);                  // accesses: 0 BIOS, 1 BASIC, 2 firmware, 3 main RAM, 4 video RAM
    this.z80c = new BoardChip('IC41', 'Z80', 'processor (Sharp LH0080A, a Z80A)', 'address, data and control lines', { label: 'IC41' });
    this.vdpC = new BoardChip('IC2', 'TMS9929A', 'video processor (TMS9929ANL)', 'ports 98h (data) and 99h (control and status)', { label: 'IC2' });
    this.ppiC8 = new BoardChip('IC16', 'uPD8255', 'PPI (uPD8255AC-5): slot select, keyboard, cassette, CAPS lamp, key click', 'ports A8h-ABh', { label: 'IC16' });
    this.psgC = new BoardChip('IC48', 'AY-3-8910', 'sound chip: three tone channels, noise, envelope; its port A reads the joysticks and the tape', 'ports A0h (address), A1h (write), A2h (read)', { label: 'IC48' });
    this.pinF = {}; this.netF = {}; this.heldWhy = null; this.fx = false;
    this.faulty = false; this.vview = null;
    this.setMachine('hb55p');
    this.carts = [null, null, null, null];          // by primary slot; 1 and 3 are the cartridge slots
    this.vreg = new Uint8Array(8);
    this.psg = new Uint8Array(16);
    this.keys = new Uint8Array(11);                 // bit set = key down
    this.joy = 0x3F;                                // joystick port 1, active low: up down left right A B
    this.fb = new Uint8Array(MSX.FW * MSX.FH);      // picture being drawn, as palette numbers
    this.front = new Uint8Array(MSX.FW * MSX.FH);   // last complete picture
    this.sprLine = new Uint8Array(256); this.sprHit = new Uint8Array(256);
    this.bus = { read: a => this.read(a), write: (a, v) => this.write(a, v), input: p => this.input(p), output: (p, v) => this.output(p, v) };
    this.cpu = new Z80(this.bus);
    this.cpu.intVector = 0xFF;
    // a held processor (no clock, or RESET, BUSREQ or WAIT low at its pin) does nothing for four clocks at a time
    const run = this.cpu.step.bind(this.cpu);
    this.cpu.step = () => {
      const why = this.heldWhy; if (!why) { this.zr = false; return run(); }
      if (!this.zr && this.z80c.lv.RESET === 0) { this.cpu.reset(); this.zr = true; }
      this.cpu.lastEvent = null; return [{ k: 'ID', n: 4, held: why }];
    };
    this.audioRate = 0; this.abuf = new Float32Array(32768); this.aw = 0; this.audioT = 0;
    this.tape = null; this.tapePos = 0; this.rec = []; this.onTape = () => {};
    this.tapeReal = false; this.deck = null; this.recS = null; this.pcSeen = 0;      // the tape as a signal: see below
    this.reset();
  }
  // HB-55P: 16K of RAM at C000h in slot 0. HB-75P: 64K of RAM in slot 2.
  setMachine(m) {
    this.machine = m; this.ramSlot = m === 'hb75p' ? 2 : 0; this.ramBase = m === 'hb75p' ? 0 : 0xC000; this.ramSize = 0x10000 - this.ramBase;
    this.ramBank = m === 'hb75p' ? this.ram64 : this.ram16;
    this.chips = [...this.romChips, ...this.ramBank, ...this.vBank, this.z80c, this.vdpC, this.ppiC8, this.psgC];      // the processor and the support chips last, so the other indexes stay put
    this.banks = [[this.romChips[0]], [this.romChips[1]], [this.romChips[2]], this.ramBank, this.vBank];
    this.chipById = {}; for (const c of this.chips) this.chipById[c.id] = c;
    this.vview = null;
    if (this.cpu) this.clearFaults();                // the RAM chips change with the machine
  }
  // ---- lines and faults (the shared scheme in memchips.js) ----
  // The lines, from the service manual's schematic (MAIN 1/2). The Z80 (IC41) drives the address bus through the
  // buffers IC47, IC54 and IC56 (AB0-AB15, which reach the ROMs, the RAM's address multiplexers and the slots) and the
  // slots' data bus through IC40 (DB0-DB7); its own data bus D0-D7 goes straight to the ROMs, to each main RAM chip's
  // DIN and DOUT, and to the video processor, the PPI and the sound chip. The main RAM's address pins share the lines
  // from the multiplexers IC57 and IC49, and RAS, CAS and WE are common to all eight chips. The video RAM hangs off the
  // video processor's own lines. The buffers, multiplexers and support chips are not drawn, so a line they drive has
  // no drawn driver.
  nets() {
    if (this.netSig === this.machine) return this.NETS;
    const N = {}, Z = 'IC41', roms = this.romChips.map(c => c.id), ram = this.ramBank.map(c => c.id), vram = this.vBank.map(c => c.id);
    for (let n = 0; n < 8; n++) N['D' + n] = { label: `data line D${n} (the Z80's own data bus)`, d: -1, pins: [[Z, 'D' + n], ...roms.map(r => [r, 'O' + n]), [ram[n], 'DIN'], [ram[n], 'DOUT']] };
    for (let n = 0; n < 14; n++) N['AB' + n] = { label: `buffered address line AB${n}`, d: -1, pins: roms.map(r => [r, 'A' + n]) };
    const ra = this.machine === 'hb75p' ? 8 : 7;
    for (let n = 0; n < ra; n++) N['MA' + n] = { label: `main RAM address line ${n} (from the multiplexers IC57 and IC49)`, d: -1, pins: ram.map(r => [r, 'A' + n]) };
    for (const k of ['RAS', 'CAS', 'WE']) N[k] = { label: `main RAM ${k} line`, d: -1, pins: ram.map(r => [r, k]) };
    for (let n = 0; n < 7; n++) N['VA' + n] = { label: `video RAM address line ${n} (the video processor's AD${n + 1})`, d: -1, pins: vram.map(r => [r, 'A' + n]) };
    for (let k = 0; k < 8; k++) N['RD' + k] = { label: `video RAM data line RD${k}`, d: -1, pins: [[vram[k], 'DIN'], [vram[k], 'DOUT']] };
    for (const k of ['RAS', 'CAS', 'WE']) N['V' + k] = { label: `video RAM ${k === 'WE' ? 'R/W' : k} line (from the video processor)`, d: 0, pins: [['IC2', k === 'WE' ? 'R/W' : k], ...vram.map(r => [r, k])] };
    // the support chips (MAIN 1/2): the video processor's CD7-CD0 are D0-D7 (reversed), the PPI's D0-D7 and the sound
    // chip's DA0-DA7 are D0-D7; AB0 is the PPI's A0 and the video processor's MODE, AB1 the PPI's A1. The video processor
    // drives the video RAM's address lines (its AD1-AD7 on the RAMs' A0-A6), reads RD0-RD7 and pulls INT.
    for (let n = 0; n < 8; n++) N['D' + n].pins.push(['IC2', 'CD' + (7 - n)], ['IC16', 'D' + n], ['IC48', 'DA' + n]);
    N.AB0.pins.push(['IC16', 'A0'], ['IC2', 'MODE']); N.AB1.pins.push(['IC16', 'A1']);
    for (let n = 0; n < 7; n++) { N['VA' + n].pins.unshift(['IC2', 'AD' + (n + 1)]); N['VA' + n].d = 0; }
    for (let k = 0; k < 8; k++) N['RD' + k].pins.push(['IC2', 'RD' + k]);
    N.INT = { label: 'INT (the Z80\'s interrupt line)', d: -1, pins: [[Z, 'INT'], ['IC2', 'INT']] };
    N.RESETN = { label: 'RESET (to the video processor and the sound chip)', d: -1, pins: [['IC2', 'RESET'], ['IC48', 'RESET']] };
    N.V5 = { label: '+5 V (the sound chip\'s BC2 and A8)', d: -1, pins: [['IC48', 'BC2'], ['IC48', 'A8']] };
    this.NETS = N; this.netSig = this.machine; return N;
  }
  // Faults changed: what the Z80's pins do. An address pin at a level changes the buffered address for everything; a
  // data pin changes every byte that passes it; MREQ, IORQ, RD or WR held high stop those cycles; CLK, RESET, BUSREQ and
  // WAIT hold the processor; INT and NMI at a level act on it.
  refault() {
    const z = this.z80c.lv;
    this.fx = this.z80c.faulty;
    this.heldWhy = 'CLK' in z ? 'no clock at the Z80\'s CLK pin' : z.RESET === 0 ? 'RESET is low at the Z80: it is held in reset' : z.BUSREQ === 0 ? 'BUSREQ is low at the Z80: it has released the bus' : z.WAIT === 0 ? 'WAIT is low at the Z80: it waits' : null;
    if (z.NMI === 0 && !this.nmiLow && this.cpu) this.cpu.nmiPending = true;     // the pin going low is one falling edge
    this.nmiLow = z.NMI === 0;
    if (this.psgC) this.ioFaults();
  }
  held() { return this.heldWhy; }
  // ---- what the support chips' pin faults do ----
  // PPI: CS low selects it (from the decoder, ports A8h-ABh), A0 and A1 pick the port, RD and WR the direction;
  // RESET is active high, so held high (or floating) the 8255 stays in reset with every port an input, and the slot
  // select lines float high. A port pin at a level is what the chip and its line see: port A selects the slots,
  // PB0-PB7 read the keyboard columns, PC0-PC3 pick the keyboard row, PC4 runs the cassette motor, PC5 is the cassette
  // output, PC6 the CAPS lamp and PC7 the key click.
  // Sound chip: BDIR, BC2 and BC1 say what a cycle does (gates make them from A0 and A1 on ports A0h-A2h; BC2 and A8 are
  // tied high, A9 to ground: A8 low or A9 high and the chip never answers). RESET low holds it in reset; without CLOCK
  // it makes no sound; an IOA pin at a level is what port A reads (the joysticks, the keyboard layout bit and the tape
  // input); an output (A, B, C) at a level is silent.
  // Video processor: CSW and CSR low select it for a write or a read (ports 98h and 99h), MODE picks data or control;
  // a select held low makes it take every I/O write or answer every I/O read. RESET low holds it, and with no clock it
  // stops: no picture and no interrupt. INT cut off: no interrupts reach the Z80. RD pins: the bits it reads from video
  // RAM. Y at a level: a black or white picture.
  ioFaults() {
    const mask = (L, pre, map) => { let a = 0xFF, o = 0; for (let n = 0; n < 8; n++) { const k = pre + n; if (k in L) { const b = map ? map(n) : n; if (L[k]) o |= 1 << b; else a &= ~(1 << b); } } return [a, o]; };
    const P = this.ppiC8.lv, Y = this.psgC.lv, V = this.vdpC.lv;
    this.ppiF = this.ppiC8.faulty; this.ppiHeld = P.RESET === 1;
    [this.paAnd, this.paOr] = mask(P, 'PA'); [this.pbAnd, this.pbOr] = mask(P, 'PB'); [this.pcAnd, this.pcOr] = mask(P, 'PC');
    this.psgF = this.psgC.faulty; this.psgHeld = Y.RESET === 0; this.psgNoClk = 'CLOCK' in Y;
    [this.daAnd, this.daOr] = mask(Y, 'DA'); [this.ioaAnd, this.ioaOr] = mask(Y, 'IOA'); this.chOff = [0, 1, 2].map(c => 'ABC'[c] in Y);
    if (this.psgHeld) this.psg.fill(0);
    this.vdpF = this.vdpC.faulty; this.vdpHeld = V.RESET === 0; this.vdpStop = this.vdpHeld || 'XTAL1' in V || 'XTAL2' in V;
    [this.cdAnd, this.cdOr] = mask(V, 'CD', n => 7 - n); [this.rdAnd, this.rdOr] = mask(V, 'RD', n => 7 - n);
    this.intCut = 'INT' in V; this.yLevel = 'Y' in V ? V.Y : -1;
    if (this.vdpHeld) { this.vreg.fill(0); this.vstat = 0; }
    this.ioF = this.ppiF || this.psgF || this.vdpF;
    this.slots();
  }
  // the slot select lines (PPI port A) and port C as the board sees them
  slots() { this.slotReg = this.ppiF ? (this.ppiHeld || this.ppiCtl & 0x10 ? 0xFF : this.ppiA) & this.paAnd | this.paOr : this.ppiA; }
  pcOut() { return this.ppiF ? (this.ppiHeld ? 0xFF : this.ppiC) & this.pcAnd | this.pcOr : this.ppiC; }
  // ---- I/O with faults on the support chips ----
  ioIn(p) {
    const lo = p & 0xFF; let v = 0xFF;
    const P = this.ppiC8.lv, pSel = 'CS' in P ? P.CS === 0 : (lo & 0xFC) === 0xA8;
    if (pSel && !this.ppiHeld && P.RD !== 1) {
      if (P.WR === 0) this.ppiPut(this.ppiPort(lo), 0xFF);                   // WR held low too: it stores the floating bus
      else { let d = this.ppiGet(this.ppiPort(lo)); if (this.ppiF) d = this.ppiC8.busD(d); v &= d; }
    }
    const m = this.psgMode(lo, false);
    if (m === 'read') { let d = this.psgGet(); if (this.psgF) d = d & this.daAnd | this.daOr; v &= d; } else if (m === 'addr') this.psgAddr = 0xFF & this.daAnd & 15; else if (m === 'write') this.psgPut(0xFF & this.daAnd | this.daOr);
    const V = this.vdpC.lv;
    if ((V.CSR !== undefined ? V.CSR === 0 : (lo & 0xFE) === 0x98) && !this.vdpHeld && !this.vdpStop) v &= this.vdpGet((V.MODE !== undefined ? V.MODE : lo & 1)) & this.cdAnd | this.cdOr;
    return v;
  }
  ioOut(p, v) {
    const lo = p & 0xFF, P = this.ppiC8.lv, pSel = 'CS' in P ? P.CS === 0 : (lo & 0xFC) === 0xA8;
    if (pSel && !this.ppiHeld && P.WR !== 1) this.ppiPut(this.ppiPort(lo), this.ppiF ? this.ppiC8.busD(v) : v);
    const m = this.psgMode(lo, true), d = v & this.daAnd | this.daOr;
    if (m === 'addr') this.psgAddr = d & 15; else if (m === 'write') this.psgPut(d);
    const V = this.vdpC.lv;
    if ((V.CSW !== undefined ? V.CSW === 0 : (lo & 0xFE) === 0x98) && !this.vdpHeld && !this.vdpStop) this.vdpPut(V.MODE !== undefined ? V.MODE : lo & 1, v & this.cdAnd | this.cdOr);
  }
  ppiPort(lo) { const P = this.ppiC8.lv; return (P.A1 !== undefined ? P.A1 : lo >> 1 & 1) << 1 | (P.A0 !== undefined ? P.A0 : lo & 1); }
  ppiGet(r) { return r === 0 ? (this.ppiF ? this.slotReg : this.ppiA) : r === 1 ? this.keyCols() : r === 2 ? this.pcOut() : this.ppiCtl; }
  ppiPut(r, v) {
    if (r === 0) this.ppiA = v; else if (r === 2) this.ppiC = v;
    else if (r === 3) { if (v & 0x80) { this.ppiCtl = v; this.ppiC = 0; } else { const b = 1 << ((v >> 1) & 7); this.ppiC = v & 1 ? this.ppiC | b : this.ppiC & ~b; } }
    this.slots(); if (this.tapeReal) this.tapePc();
  }
  keyCols() { const row = this.pcOut() & 15, v = row < 11 ? ~this.keys[row] & 0xFF : 0xFF; return this.ppiF ? v & this.pbAnd | this.pbOr : v; }
  // the sound chip's BDIR, BC2 and BC1 for this cycle, as it sees them, and what they make it do
  psgMode(lo, wr) {
    const Y = this.psgC.lv; if (this.psgHeld || (Y.A8 !== undefined && Y.A8 === 0) || Y.A9 === 1) return null;
    const bdir = Y.BDIR !== undefined ? Y.BDIR : wr && (lo === 0xA0 || lo === 0xA1) ? 1 : 0, bc1 = Y.BC1 !== undefined ? Y.BC1 : lo === 0xA0 && wr || lo === 0xA2 && !wr ? 1 : 0, bc2 = Y.BC2 !== undefined ? Y.BC2 : 1;
    const k = bdir << 2 | bc2 << 1 | bc1; return k === 1 || k === 4 || k === 7 ? 'addr' : k === 6 ? 'write' : k === 3 ? 'read' : null;
  }
  psgGet() { const v = this.psgAddr === 14 ? (this.joy & 0x3F) | 0x40 | this.tapeIn() << 7 : this.psg[this.psgAddr & 15]; return this.psgAddr === 14 && this.psgF ? v & this.ioaAnd | this.ioaOr : v; }
  psgPut(v) { this.psg[this.psgAddr] = v; if (this.psgAddr === 13) { this.envPos = 0; this.envCnt = 0; } }
  vdpGet(mode) { if (mode) { const v = this.vstat; this.vstat &= 0x1F; this.vlatch = -1; return v; } const v = this.vbuf; this.vbuf = this.vget(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = -1; return v; }
  vdpPut(mode, v) {
    if (!mode) { this.vput(this.vaddr, v); this.vbuf = v; this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = -1; this.vdpWrites++; return; }
    if (this.vlatch < 0) { this.vlatch = v; return; }
    if (v & 0x80) this.vreg[v & 7] = this.vlatch;
    else { this.vaddr = ((v & 0x3F) << 8) | this.vlatch; if (!(v & 0x40)) { this.vbuf = this.vget(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; } }
    this.vlatch = -1;
  }
  busA(a) { return this.fx ? this.z80c.busA(a) : a; }
  reset() {
    this.cpu.reset();
    this.t = 0; this.nextLine = MSX.LINE_T; this.line = 0; this.frames = 0;
    this.ppiA = 0; this.ppiC = 0; this.ppiCtl = 0x82; this.slotReg = 0; if (this.ioF) this.ioFaults();
    if (this.deck) { this.deck.lastT = 0; this.deck.motor = true; } this.pcSeen = 0; this.recS = null;
    this.vreg.fill(0); this.vstat = 0; this.vaddr = 0; this.vbuf = 0; this.vlatch = -1;
    this.psg.fill(0); this.psgAddr = 0; this.psg[7] = 0xFF;
    this.toneCnt = [0, 0, 0]; this.toneOut = [0, 0, 0]; this.noiseCnt = 0; this.lfsr = 1; this.envCnt = 0; this.envPos = 0;
    for (const c of this.carts) if (c) c.reset();
    this.fb.fill(1); this.front.fill(1);
    this.vdpWrites = 0; this.ints = 0;
  }
  // ---- memory: page -> primary slot -> device ----
  slotOf(page) { return (this.slotReg >> (page * 2)) & 3; }
  // what a slot holds at an address: 'bios', 'fw', 'ram', 'cart' or null (nothing: reads FFh)
  device(slot, a) {
    if (slot === this.ramSlot && a >= this.ramBase) return 'ram';
    if (slot === 0) { if (a < 0x8000) return 'bios'; if (a < 0xC000 && this.hasFw && this.fwOn) return 'fw'; return null; }
    return this.carts[slot] ? 'cart' : null;
  }
  readSlot(slot, a, quiet) {
    const f = this.faulty; let v = 0xFF, sel = -1;
    switch (this.device(slot, a)) {
      case 'ram': if (!quiet) this.acc[3]++; v = f && this.ramBank.faulty ? memBankRead(this.ramBank, a - this.ramBase, quiet) : this.ram[a]; break;
      case 'bios': sel = a >> 14; if (!quiet) this.acc[sel]++; v = f && this.romChips[sel].faulty ? memBankRead(this.banks[sel], a & 0x3FFF, quiet) : this.bios[a]; break;
      case 'fw': sel = 2; if (!quiet) this.acc[2]++; v = f && this.romChips[2].faulty ? memBankRead(this.banks[2], a - 0x8000, quiet) : this.fw[a - 0x8000]; break;
      case 'cart': v = this.carts[slot].read(a); break;
    }
    // a ROM whose chip enable is stuck low drives the bus during every memory read: the lines carry the AND of the two
    if (f) for (let i = 0; i < 3; i++) { const c = this.romChips[i]; if (c.always && i !== sel && (i < 2 ? this.hasBios : this.hasFw)) v &= memBankRead(this.banks[i], a & 0x3FFF, true); }
    return v;
  }
  read(a) {
    if (this.fx) { const z = this.z80c.lv; if (z.MREQ === 1 || z.RD === 1) return this.z80c.busD(0xFF); a = this.z80c.busA(a); return this.z80c.busD(this.readSlot((this.slotReg >> ((a >> 14) * 2)) & 3, a)); }
    return this.readSlot((this.slotReg >> ((a >> 14) * 2)) & 3, a);
  }
  peek(a) { return this.readSlot((this.slotReg >> ((a >> 14) * 2)) & 3, a, true); }
  peekW(a) { return this.read(a) | this.read((a + 1) & 0xFFFF) << 8; }
  write(a, v) {
    if (this.fx) { const z = this.z80c.lv; if (z.MREQ === 1 || z.WR === 1) return; a = this.z80c.busA(a); v = this.z80c.busD(v); }
    const slot = (this.slotReg >> ((a >> 14) * 2)) & 3, d = this.device(slot, a);
    if (d === 'ram') { this.acc[3]++; if (this.faulty && this.ramBank.faulty) memBankWrite(this.ramBank, a - this.ramBase, v); else this.ram[a] = v; } else if (d === 'cart') this.carts[slot].write(a, v);
  }
  // ---- I/O ports ----
  input(p) {
    if (this.fx) { const z = this.z80c.lv; if (z.IORQ === 1 || z.RD === 1) return this.z80c.busD(0xFF); return this.z80c.busD(this.inputPort(this.z80c.busA(p))); }
    return this.inputPort(p);
  }
  inputPort(p) {
    if (this.ioF) return this.ioIn(p);
    switch (p & 0xFF) {
      case 0x98: { const v = this.vbuf; this.vbuf = this.vget(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = -1; return v; }
      case 0x99: { const v = this.vstat; this.vstat &= 0x1F; this.vlatch = -1; return v; }
      case 0xA2: return this.psgAddr === 14 ? (this.joy & 0x3F) | 0x40 | this.tapeIn() << 7 : this.psg[this.psgAddr & 15];   // bit 6: ANSI keyboard; bit 7: cassette input
      case 0xA8: return this.ppiA;
      case 0xA9: { const row = this.ppiC & 15; return row < 11 ? ~this.keys[row] & 0xFF : 0xFF; }
      case 0xAA: return this.ppiC;
      case 0xAB: return this.ppiCtl;
    }
    return 0xFF;
  }
  output(p, v) {
    if (this.fx) { const z = this.z80c.lv; if (z.IORQ === 1 || z.WR === 1) return; p = this.z80c.busA(p); v = this.z80c.busD(v); }
    if (this.ioF) return this.ioOut(p, v);
    switch (p & 0xFF) {
      case 0x98: this.vput(this.vaddr, v); this.vbuf = v; this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = -1; this.vdpWrites++; break;
      case 0x99:
        if (this.vlatch < 0) { this.vlatch = v; break; }
        if (v & 0x80) this.vreg[v & 7] = this.vlatch;
        else { this.vaddr = ((v & 0x3F) << 8) | this.vlatch; if (!(v & 0x40)) { this.vbuf = this.vget(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; } }
        this.vlatch = -1; break;
      case 0xA0: this.psgAddr = v & 15; break;
      case 0xA1: this.psg[this.psgAddr] = v; if (this.psgAddr === 13) { this.envPos = 0; this.envCnt = 0; } break;      // writing the shape restarts the envelope
      case 0xA8: this.ppiA = v; this.slotReg = v; break;
      case 0xAA: this.ppiC = v; break;
      case 0xAB:
        if (v & 0x80) { this.ppiCtl = v; this.ppiC = 0; }                       // mode word: outputs are cleared
        else { const b = 1 << ((v >> 1) & 7); this.ppiC = v & 1 ? this.ppiC | b : this.ppiC & ~b; }   // set or clear one bit of port C
        break;
    }
    if (this.tapeReal && (p & 0xFE) === 0xAA) this.tapePc();
  }
  // the video processor's own reads and writes of its RAM
  vget(a) { this.acc[4]++; const v = this.faulty && this.vBank.faulty ? memBankRead(this.vBank, a, false) : this.vram[a]; return this.vdpF ? v & this.rdAnd | this.rdOr : v; }
  vput(a, v) { this.acc[4]++; if (this.faulty && this.vBank.faulty) memBankWrite(this.vBank, a, v); else this.vram[a] = v; }
  // with a video RAM fault, the display reads a copy of the RAM as seen through the faulty chips, refreshed every frame
  videoView() {
    if (!(this.faulty && this.vBank.faulty)) { this.vview = null; return; }
    if (!this.vview) this.vview = new Uint8Array(0x4000);
    for (let a = 0; a < 0x4000; a++) this.vview[a] = memBankRead(this.vBank, a, true);
  }
  key(name, down) { const p = MSX_KEYPOS[name]; if (!p) return; if (down) this.keys[p[0]] |= 1 << p[1]; else this.keys[p[0]] &= ~(1 << p[1]); }
  // ---- video ----
  mode() { const r0 = this.vreg[0], r1 = this.vreg[1]; return r1 & 0x10 ? 'text' : r1 & 0x08 ? 'mc' : r0 & 0x02 ? 'g2' : 'g1'; }
  // where the tables are in video RAM, from registers 2-6 (Graphics II masks the pattern and colour tables)
  tables() {
    const r = this.vreg, m = this.mode(), g2 = m === 'g2';
    return {
      mode: m, name: (r[2] & 0x0F) << 10,
      colour: g2 ? (r[3] & 0x80) << 6 : r[3] << 6, colourMask: g2 ? ((r[3] & 0x7F) << 6) | 0x3F : 0x3FFF, colourLen: g2 ? 0x1800 : m === 'g1' ? 32 : 0,
      pattern: g2 ? (r[4] & 0x04) << 11 : (r[4] & 0x07) << 11, patternMask: g2 ? ((r[4] & 0x03) << 11) | 0x7FF : 0x3FFF, patternLen: g2 ? 0x1800 : 0x800,
      nameLen: m === 'text' ? 960 : 768,
      sprAttr: (r[5] & 0x7F) << 7, sprPattern: (r[6] & 0x07) << 11
    };
  }
  renderLine(y) {
    const r = this.vreg, vr = this.vview || this.vram, fb = this.fb, B = MSX.BORDER, FW = MSX.FW;
    const bd = r[7] & 15 || 1, row = (y + B) * FW;
    for (let x = 0; x < B; x++) { fb[row + x] = bd; fb[row + B + 256 + x] = bd; }
    const out = row + B;
    if (!(r[1] & 0x40)) { for (let x = 0; x < 256; x++) fb[out + x] = bd; return; }      // display blanked
    const T = this.tables(), cr = y >> 3, fy = y & 7;
    if (T.mode === 'text') {
      const fg = r[7] >> 4 || bd, bg = r[7] & 15 || bd;
      for (let x = 0; x < 8; x++) { fb[out + x] = bg; fb[out + 248 + x] = bg; }
      for (let cx = 0; cx < 40; cx++) {
        const bits = vr[(T.pattern + vr[(T.name + cr * 40 + cx) & 0x3FFF] * 8 + fy) & 0x3FFF], o = out + 8 + cx * 6;
        for (let k = 0; k < 6; k++) fb[o + k] = bits & (0x80 >> k) ? fg : bg;
      }
      return;
    }
    for (let cx = 0; cx < 32; cx++) {
      const ch = vr[(T.name + cr * 32 + cx) & 0x3FFF], o = out + cx * 8;
      if (T.mode === 'mc') {
        const c = vr[(T.pattern + ch * 8 + ((y >> 2) & 7)) & 0x3FFF], l = c >> 4 || bd, rr = c & 15 || bd;
        for (let k = 0; k < 4; k++) { fb[o + k] = l; fb[o + 4 + k] = rr; }
        continue;
      }
      let bits, col;
      if (T.mode === 'g2') {
        const i = ((cr & 0x18) << 5 | ch) * 8 + fy;          // each third of the screen has its own 256 patterns
        bits = vr[T.pattern + (i & T.patternMask)]; col = vr[T.colour + (i & T.colourMask)];
      } else { bits = vr[(T.pattern + ch * 8 + fy) & 0x3FFF]; col = vr[(T.colour + (ch >> 3)) & 0x3FFF]; }
      const fg = col >> 4 || bd, bg = col & 15 || bd;
      for (let k = 0; k < 8; k++) fb[o + k] = bits & (0x80 >> k) ? fg : bg;
    }
    // sprites: at most four on a line; the fifth sets a status flag. Lower-numbered sprites are in front.
    const size = r[1] & 2 ? 16 : 8, mag = r[1] & 1, h = size << mag, sl = this.sprLine, hit = this.sprHit;
    let n = 0, any = false, last = 31;
    for (let i = 0; i < 32; i++) {
      const a = T.sprAttr + i * 4; let sy = vr[a];
      if (sy === 208) { last = i; break; }
      if (sy > 208) sy -= 256;
      sy++;
      if (y < sy || y >= sy + h) continue;
      if (++n > 4) { if (!(this.vstat & 0x40)) this.vstat = (this.vstat & 0xE0) | 0x40 | i; last = -1; break; }
      if (!any) { sl.fill(0); hit.fill(0); any = true; }
      const colb = vr[a + 3], c = colb & 15, line = (y - sy) >> mag, pat = size === 16 ? vr[a + 2] & 0xFC : vr[a + 2];
      let x = vr[a + 1] - (colb & 0x80 ? 32 : 0);
      const pa = T.sprPattern + pat * 8 + line;
      const bits = size === 16 ? vr[pa & 0x3FFF] << 8 | vr[(pa + 16) & 0x3FFF] : vr[pa & 0x3FFF] << 8;
      for (let k = 0; k < size; k++) {
        if (bits & (0x8000 >> k)) for (let m = 0; m <= mag; m++) {
          const xx = x + (k << mag) + m; if (xx < 0 || xx > 255) continue;
          if (hit[xx]) this.vstat |= 0x20; else hit[xx] = 1;
          if (!sl[xx] && c) sl[xx] = c;
        }
      }
    }
    if (last >= 0 && !(this.vstat & 0x40)) this.vstat = (this.vstat & 0xE0) | last;
    if (any) for (let x = 0; x < 256; x++) if (sl[x]) fb[out + x] = sl[x];
  }
  endFrame() {
    const bd = this.vreg[7] & 15 || 1, B = MSX.BORDER, FW = MSX.FW;
    this.fb.fill(bd, 0, B * FW); this.fb.fill(bd, (B + 192) * FW);
    if (this.vdpF && this.yLevel >= 0) this.fb.fill(this.yLevel ? 15 : 1);      // Y (the brightness signal) at a level: a white or black picture
    const f = this.front; this.front = this.fb; this.fb = f;
    this.frames++; this.videoView();
  }
  // ---- per instruction ----
  // ---- sound ----
  envLevel() {      // 0-15 from the envelope shape (register 13: continue, attack, alternate, hold) and position
    const sh = this.psg[13], cyc = this.envPos >> 4, i = this.envPos & 15, up0 = !!(sh & 4), alt = !!(sh & 2);
    if (cyc >= 1) { if (!(sh & 8)) return 0; if (sh & 1) return up0 !== alt ? 15 : 0; }
    const up = alt && (cyc & 1) ? !up0 : up0;
    return up ? i : 15 - i;
  }
  audioSample() {
    const g = this.psg, ticks = MSX_PSG_TICK_HZ / this.audioRate, mix = g[7];
    const np = ((g[6] & 31) || 1) * 2; this.noiseCnt += ticks;
    while (this.noiseCnt >= np) { this.noiseCnt -= np; const b = (this.lfsr ^ (this.lfsr >> 3)) & 1; this.lfsr = (this.lfsr >> 1) | (b << 16); }
    const ep = ((g[11] | g[12] << 8) || 1) * 2; this.envCnt += ticks;
    while (this.envCnt >= ep) { this.envCnt -= ep; if (++this.envPos >= 64) this.envPos -= 32; }
    const noise = this.lfsr & 1; let out = 0;
    for (let ch = 0; ch < 3; ch++) {
      const p = (g[ch * 2] | (g[ch * 2 + 1] & 15) << 8) || 1;
      this.toneCnt[ch] += ticks;
      if (this.toneCnt[ch] >= p) { const n = Math.floor(this.toneCnt[ch] / p); this.toneCnt[ch] -= n * p; if (n & 1) this.toneOut[ch] ^= 1; }
      const on = (this.toneOut[ch] | ((mix >> ch) & 1)) & (noise | ((mix >> (ch + 3)) & 1));
      if (on && !(this.psgF && (this.chOff[ch] || this.psgNoClk))) { const v = g[8 + ch]; out += MSX_PSG_VOL[v & 16 ? this.envLevel() : v & 15]; }
    }
    return out / 3 + (this.pcOut() & 0x80 ? 0.25 : 0);
  }
  // ---- cassette ----
  insertTape(bytes) { this.tape = bytes; this.tapePos = 0; }
  casHeaderAt(p) { const t = this.tape; for (let i = 0; i < 8; i++) if (t[p + i] !== MSX_CAS_HDR[i]) return false; return true; }
  // the files on the tape: BASIC (CLOAD), binary (BLOAD) and ASCII (LOAD) files start with a block of ten marker bytes and a 6-letter name
  tapeFiles() {
    const out = [], t = this.tape; if (!t) return out;
    for (let p = 0; p + 24 <= t.length; p += 8) {
      if (!this.casHeaderAt(p)) continue;
      const m = t[p + 8], kind = m === 0xD3 ? 'basic' : m === 0xD0 ? 'binary' : m === 0xEA ? 'ascii' : null; if (!kind) continue;
      let same = true; for (let i = 1; i < 10; i++) if (t[p + 8 + i] !== m) same = false; if (!same) continue;
      let name = ''; for (let i = 0; i < 6; i++) { const c = t[p + 18 + i]; name += c >= 32 && c < 127 ? String.fromCharCode(c) : ' '; }
      out.push({ kind, name: name.trim(), at: p });
    }
    return out;
  }
  tapeTrap() {
    const c = this.cpu, pc = c.pc;
    if (pc < 0xE1 || pc > 0xF0 || (pc - 0xE1) % 3 || !this.hasBios || (this.slotReg & 3) !== 0 || c.halted) return;
    let cy = 0;
    switch (pc) {
      case 0xE1: {   // TAPION: find the next block; returns with interrupts off, carry set on failure
        let found = -1; if (this.tape) for (let p = (this.tapePos + 7) & ~7; p + 8 <= this.tape.length; p += 8) if (this.casHeaderAt(p)) { found = p; break; }
        if (found < 0) { cy = 1; this.onTape('error', this.tape ? 'end' : 'none'); } else { this.tapePos = found + 8; this.onTape('block', found); }
        c.iff1 = c.iff2 = 0; break;
      }
      case 0xE4: if (this.tape && this.tapePos < this.tape.length) c.a = this.tape[this.tapePos++]; else cy = 1; break;   // TAPIN: one byte in A
      case 0xE7: c.iff1 = c.iff2 = 1; this.onTape('idle'); break;                                                       // TAPIOF
      case 0xEA: while (this.rec.length % 8) this.rec.push(0); this.rec.push(...MSX_CAS_HDR); c.iff1 = c.iff2 = 0; break; // TAPOON: start a block
      case 0xED: this.rec.push(c.a); break;                                                                              // TAPOUT: one byte from A
      case 0xF0: c.iff1 = c.iff2 = 1; this.onTape('recorded', this.rec.length); break;                                   // TAPOOF
    }
    c.f = (c.f & 0xFE) | cy;
    c.pc = this.read(c.sp) | this.read((c.sp + 1) & 0xFFFF) << 8; c.sp = (c.sp + 2) & 0xFFFF;                          // RET
  }
  // ---- the cassette as a signal (tapeReal): the BIOS's own tape routines run, at the machine's speed ----
  // MSX tape is 1200 baud FSK: a 0 is one cycle of 1200 Hz, a 1 two cycles of 2400 Hz; a byte is a start bit (0),
  // eight data bits, least significant first, and two stop bits (1). Each block is preceded by a header of 2400 Hz:
  // a long one (16,000 cycles, 6.7 s) before a file's first block, a short one (4,000 cycles, 1.7 s) before the
  // others. Playing: the blocks of the .cas file become that signal on the sound chip's IOA7 pin, and the tape
  // moves only while the deck is playing and the computer holds the motor relay on (PPI PC4 low). Recording: the
  // edges of PC5, the cassette output, are timed and turned back into bytes; each block ends when the motor stops,
  // when a new header starts, or after a silence.
  motorOn() { return !(this.pcOut() & 0x10); }
  tapeIn() { const D = this.deck; if (!D || !this.tapeReal) return 1; this.deckSync(); return this.deckLevel(D.tau); }
  deckSync() { const D = this.deck; if (!D) return; if (D.playing && D.motor) { D.tau += this.t - D.lastT; if (D.tau >= D.end) return this.deckEnd(); } D.lastT = this.t; }
  deckEnd() { const D = this.deck; this.deck = null; this.tapePos = this.tape ? this.tape.length : 0; this.onTape('played'); }
  // start the deck from the block at or after tapePos
  tapePlay() {
    const t = this.tape; if (!t) return false;
    const segs = []; let at = 0, first = true; const B = MSX.TAPE_BIT, add = (kind, len, x) => { segs.push(Object.assign({ kind, t0: at, len }, x)); at += len; };
    for (let p = (this.tapePos + 7) & ~7; p + 8 <= t.length; p += 8) {
      if (!this.casHeaderAt(p)) continue;
      let e = p + 8; while (e < t.length && !((e & 7) === 0 && e + 8 <= t.length && this.casHeaderAt(e))) e++;
      let n = e - p - 8, m = t[p + 8], file = n >= 16 && (m === 0xD3 || m === 0xD0 || m === 0xEA); if (file) for (let i = 1; i < 10; i++) if (t[p + 8 + i] !== m) file = false;
      if (file) n = 16;                                                       // a file's name block is ten marker bytes and six letters; padding after it is not on the tape
      add('sil', first ? MSX.CPU_HZ / 2 : MSX.CPU_HZ, { pos: p }); first = false;
      add('hdr', (file ? 16000 : 4000) * B / 2, { pos: p });
      add('data', n * 11 * B, { from: p + 8, n, pos: p + 8 });
      p = ((e + 7) & ~7) - 8;
    }
    if (!segs.length) return false;
    add('sil', MSX.CPU_HZ / 4, { pos: t.length });
    this.deck = { segs, end: at, tau: 0, lastT: this.t, playing: true, motor: this.motorOn(), hint: 0 };
    this.onTape('play'); return true;
  }
  tapeStop() { if (this.deck) { this.deckSync(); if (this.deck) { this.tapePos = this.deckSeg(this.deck.tau).pos; this.deck = null; } this.onTape('stop'); } }
  deckSeg(tau) { const D = this.deck, S = D.segs; let i = D.hint; if (S[i].t0 > tau || S[i].t0 + S[i].len <= tau) { i = 0; while (i < S.length - 1 && S[i].t0 + S[i].len <= tau) i++; D.hint = i; } return S[i]; }
  deckLevel(tau) {
    const g = this.deckSeg(tau), x = tau - g.t0, B = MSX.TAPE_BIT;
    if (g.kind === 'sil') return 1;
    if (g.kind === 'hdr') return Math.floor(x / (B / 4)) & 1 ? 0 : 1;
    const i = Math.floor(x / B), k = Math.floor(i / 11), b = i % 11, bit = b === 0 ? 0 : b <= 8 ? (this.tape[g.from + k] >> (b - 1)) & 1 : 1;
    return Math.floor((x - i * B) / (bit ? B / 4 : B / 2)) & 1 ? 0 : 1;
  }
  deckProgress() { const D = this.deck; if (!D) return null; const g = this.deckSeg(D.tau); return { frac: D.tau / D.end, secs: D.end / MSX.CPU_HZ, pos: g.kind === 'data' ? g.from + Math.floor((D.tau - g.t0) / (11 * MSX.TAPE_BIT)) : g.pos, kind: g.kind, moving: D.playing && D.motor }; }
  // port C has been written: the motor relay (PC4) and the cassette output (PC5)
  tapePc() {
    const v = this.pcOut(), ch = v ^ this.pcSeen; this.pcSeen = v; const on = !(v & 0x10);
    if (this.deck && (ch & 0x10)) { this.deckSync(); if (this.deck) { this.deck.motor = on; this.deck.lastT = this.t; } }
    if (ch & 0x20) this.recEdge();
    if ((ch & 0x10) && !on) this.recGap();
  }
  recEdge() {
    const R = this.recS || (this.recS = { last: -1e12, s: 0, l: 0, ones: 0, st: 'idle', n: 0, v: 0, bytes: [] }), dt = this.t - R.last, B = MSX.TAPE_BIT; R.last = this.t;
    if (dt > B * 0.875) return this.recGap(true);                             // longer than any half cycle: the signal had stopped
    if (dt < B * 0.375) { R.l = 0; if (++R.s === 4) { R.s = 0; this.recBit(1); } }
    else { R.s = 0; if (++R.l === 2) { R.l = 0; this.recBit(0); } }
  }
  recBit(b) {
    const R = this.recS;
    if (R.st === 'data') { if (R.n < 8) { R.v |= b << R.n; if (++R.n === 8) R.bytes.push(R.v); } else { R.st = 'gap'; R.ones = b; if (!b) this.recBit(0); } return; }
    if (b) { if (++R.ones === 200 && R.bytes.length) this.recBlock(); return; }          // a run of 1s this long is a new header
    if (R.ones >= 1 && (R.st === 'gap' || R.ones >= 100)) { R.st = 'data'; R.n = 0; R.v = 0; } R.ones = 0;      // a start bit, after stop bits or after a header
  }
  recGap(keepEdge) { const R = this.recS; if (!R) return; if (R.bytes.length) this.recBlock(); R.s = R.l = R.ones = 0; R.st = 'idle'; }
  recBlock() {
    const R = this.recS; while (this.rec.length % 8) this.rec.push(0);
    this.rec.push(...MSX_CAS_HDR, ...R.bytes); R.bytes = []; R.st = 'idle'; this.onTape('recorded', this.rec.length);
  }
  tapeTick() { const D = this.deck; if (D && D.playing && D.motor && this.t - D.lastT > MSX.CPU_HZ / 50) this.deckSync(); const R = this.recS; if (R && R.bytes.length && this.t - R.last > MSX.CPU_HZ / 20) this.recGap(); }
  preStep() { if (this.tapeReal) this.tapeTick(); else this.tapeTrap(); }
  intOut() { return !(this.vdpF && this.intCut) && !!(this.vstat & 0x80) && !!(this.vreg[1] & 0x20); }      // the VDP's /INT pin: frame flag and interrupt enable
  syncInt() { const i = this.z80c.lv.INT; this.cpu.intLine = i !== undefined ? i === 0 : this.intOut(); }
  afterStep(cyc) {
    let t = 0; for (const c of cyc) t += MSX_CYC_T[c.k] || c.n || 0;
    this.t += t;
    if (this.audioRate) { this.audioT += t * this.audioRate; while (this.audioT >= MSX.CPU_HZ) { this.audioT -= MSX.CPU_HZ; this.abuf[this.aw++ & 32767] = this.audioSample(); } }
    if (this.cpu.lastEvent === 'INT') this.ints++;
    if (this.vdpF && this.vdpStop) { while (this.t >= this.nextLine) this.nextLine += MSX.LINE_T; return t; }      // the video processor stopped: no lines, no frame flag
    while (this.t >= this.nextLine) {
      this.nextLine += MSX.LINE_T;
      if (this.line < 192) this.renderLine(this.line);
      this.line++;
      if (this.line === 192) { this.vstat |= 0x80; this.endFrame(); }      // end of the picture: frame flag, and /INT if enabled
      if (this.line >= MSX.LINES) this.line = 0;
    }
    return t;
  }
  step() { this.preStep(); this.syncInt(); return this.afterStep(this.cpu.step()); }
  run(tStates) { let t = 0; while (t < tStates) t += this.step(); return t; }
  beam() { return { line: this.line, x: Math.min(255, Math.max(0, Math.round((this.t - (this.nextLine - MSX.LINE_T)) * 342 / 228) - 40)) }; }
  // ---- the screen as text (modes with a character grid) ----
  screenText() {
    const T = this.tables(), w = T.mode === 'text' ? 40 : 32, out = [];
    for (let y = 0; y < 24; y++) { let s = ''; for (let x = 0; x < w; x++) { const c = this.vram[(T.name + y * w + x) & 0x3FFF]; s += c >= 32 && c < 127 ? String.fromCharCode(c) : c === 255 ? '█' : '.'; } out.push(s.replace(/\s+$/, '')); }
    return out;
  }
  // ---- BASIC program as text ----
  basicNumber(a, n) {    // BCD floating point: sign and exponent byte, then n mantissa bytes
    const e = this.read(a); if (!e) return '0';
    let d = ''; for (let i = 1; i <= n; i++) d += this.read(a + i).toString(16).padStart(2, '0');
    const exp = (e & 0x7F) - 0x40; d = d.replace(/0+$/, '') || '0';
    let s;
    if (exp > 14 || exp < -3) s = d[0] + (d.length > 1 ? '.' + d.slice(1) : '') + 'E' + (exp - 1 >= 0 ? '+' : '') + (exp - 1);
    else if (exp <= 0) s = '.' + '0'.repeat(-exp) + d;
    else if (d.length <= exp) s = d + '0'.repeat(exp - d.length);
    else s = d.slice(0, exp) + '.' + d.slice(exp);
    return (e & 0x80 ? '-' : '') + s;
  }
  basicLine(a, end) {
    let s = '', quote = false, rem = false, data = false; const rd = x => this.read(x & 0xFFFF);
    while (a < end) {
      const c = rd(a++); if (!c) break;
      if (quote || rem) { if (c === 0x22 && !rem) quote = false; s += c >= 32 && c < 127 ? String.fromCharCode(c) : '{' + c.toString(16).toUpperCase().padStart(2, '0') + '}'; continue; }
      if (c === 0x22) { quote = true; s += '"'; continue; }
      if (data) { if (c === 0x3A) data = false; s += String.fromCharCode(c); continue; }
      if (c === 0x3A && rd(a) === 0x8F && rd(a + 1) === 0xE6) { s += "'"; a += 2; rem = true; continue; }
      if (c === 0x3A && rd(a) === 0xA1) { s += 'ELSE'; a++; continue; }
      if (c === 0xFF) { const f = MSX_FUNCS[rd(a++) - 0x81]; s += f || '?'; continue; }
      if (c >= 0x81) { const k = MSX_TOKENS[c - 0x81] || '?'; s += k; if (c === 0x8F) rem = true; if (c === 0x84) data = true; continue; }
      if (c === 0x0B) { s += '&O' + (rd(a) | rd(a + 1) << 8).toString(8); a += 2; continue; }
      if (c === 0x0C) { s += '&H' + (rd(a) | rd(a + 1) << 8).toString(16).toUpperCase(); a += 2; continue; }
      if (c === 0x0D) { const p = rd(a) | rd(a + 1) << 8; s += rd(p + 3) | rd(p + 4) << 8; a += 2; continue; }      // pointer to the target line, once the program has run
      if (c === 0x0E || c === 0x1C) { s += rd(a) | rd(a + 1) << 8; a += 2; continue; }
      if (c === 0x0F) { s += rd(a++); continue; }
      if (c >= 0x11 && c <= 0x1A) { s += c - 0x11; continue; }
      if (c === 0x1D) { const v = this.basicNumber(a, 3); s += v + (/[.E]/.test(v) ? '' : '!'); a += 4; continue; }
      if (c === 0x1F) { const v = this.basicNumber(a, 7); s += v + (/E/.test(v) ? '' : '#'); a += 8; continue; }
      s += c >= 32 && c < 127 ? String.fromCharCode(c) : '{' + c.toString(16).toUpperCase().padStart(2, '0') + '}';
    }
    return s;
  }
  basicListing() {
    const out = []; let a = this.peekW(0xF676), guard = 0; const end = this.peekW(0xF6C2);
    if (a < 0x8000 || end < a) return out;
    while (guard++ < 5000) {
      const next = this.peekW(a); if (!next || next <= a || next > end) break;
      out.push(this.peekW(a + 2) + ' ' + this.basicLine(a + 4, next));
      a = next;
    }
    return out;
  }
  ramReport() {
    const h2 = v => v.toString(16).toUpperCase().padStart(2, '0'), h4 = v => v.toString(16).toUpperCase().padStart(4, '0'), out = [], c = this.cpu;
    out.push(`MSX RAM listing: Sony ${this.machine === 'hb75p' ? 'HB-75P, 64K RAM in slot 2' : 'HB-55P, 16K RAM at C000h in slot 0'}`);
    out.push(`CPU  PC ${h4(c.pc)}  SP ${h4(c.sp)}  AF ${h2(c.a)}${h2(c.f)}  BC ${h2(c.b)}${h2(c.c)}  DE ${h2(c.d)}${h2(c.e)}  HL ${h2(c.h)}${h2(c.l)}  IX ${h4(c.ix)}  IY ${h4(c.iy)}  IM ${c.im}  IFF1 ${c.iff1}`);
    out.push(`Slots  PPI port A = ${h2(this.ppiA)}h: ` + [0, 1, 2, 3].map(p => `page ${p} (${h4(p << 14)}h) slot ${this.slotOf(p)}`).join(', '), '');
    out.push('System variables');
    for (const [a, name, w, what] of MSX_SYSVARS) out.push(`  ${h4(a)}  ${name.padEnd(7)} ${w === 2 ? h4(this.peekW(a)) : h2(this.read(a)) + 'h  '}   ${what}`);
    out.push('', 'VDP registers  ' + [...this.vreg].map((v, i) => `R${i}=${h2(v)}`).join(' ') + `  status ${h2(this.vstat)}  mode: ${MSX.MODE_NAMES[this.mode()]}`);
    const T = this.tables(); out.push(`  name table ${h4(T.name)}h  pattern table ${h4(T.pattern)}h  colour table ${h4(T.colour)}h  sprite attributes ${h4(T.sprAttr)}h  sprite patterns ${h4(T.sprPattern)}h`);
    out.push('', 'BASIC program'); const prog = this.basicListing(); out.push(...(prog.length ? prog.map(l => '  ' + l) : ['  (none)']));
    if (T.mode === 'text' || T.mode === 'g1') out.push('', 'Screen', ...this.screenText().map(l => '  |' + l));
    const dump = (title, get, from, to) => {
      out.push('', title);
      for (let a = from; a < to; a += 16) {
        let hx = '', as = '', zero = true; for (let i = 0; i < 16; i++) { const v = get(a + i); if (v) zero = false; hx += h2(v) + ' '; as += v >= 32 && v < 127 ? String.fromCharCode(v) : '.'; }
        if (!zero) out.push(`  ${h4(a)}  ${hx} ${as}`);
      }
    };
    dump(`RAM ${h4(this.ramBase)}h-FFFFh (rows of zeros left out)`, a => this.ram[a], this.ramBase, 0x10000);
    dump('Video RAM 0000h-3FFFh (rows of zeros left out)', a => this.vram[a], 0, 0x4000);
    return out.join('\n') + '\n';
  }
}
Object.assign(MSXMachine.prototype, BOARD_FAULTS);
if (typeof module !== 'undefined') module.exports = { MSXMachine, MSXCart, MSX, MSX_KEYS, MSX_TOKENS };
