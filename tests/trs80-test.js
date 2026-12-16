// TRS-80 Model I checks with a synthetic ROM (no Tandy code): node tests/trs80-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'z80asm.js', 'memchips.js', 'trs80cass.js', 'trs80.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.TRS80 = TRS80; this.TRS = TRS; this.TRS_FONT = TRS_FONT; this.assemble = assemble; this.trsKeyFor = trsKeyFor; this.TRSCassette = TRSCassette; this.CASS = CASS;', ctx);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = `
        ORG  0
        ld   sp,4100h
        ld   hl,3C00h       ; write 'HI' and a graphics block to video RAM
        ld   (hl),'H'
        inc  hl
        ld   (hl),'I'
        inc  hl
        ld   (hl),0BFh      ; all six blocks lit
        inc  hl
        ld   (hl),01h       ; code 01h: bit 6 comes back set, so it reads as 'A'
        ld   a,8
        out  (0FFh),a       ; 32-character mode
loop:   ld   a,(3801h)      ; keyboard row 0 (@ A-G)
        ld   (4000h),a
        ld   a,(3840h)      ; row 6 (ENTER ... SPACE)
        ld   (4001h),a
        in   a,(0FFh)
        ld   (4002h),a
        jr   loop
`;
const asm = ctx.assemble(src);
if (asm.errors.length) { console.log(asm.errors); process.exit(1); }
const rom = new Uint8Array(4096); for (const ch of asm.chunks) ch.bytes.forEach((v, i) => { rom[ch.addr + i] = v; });
const m = new ctx.TRS80(rom, { ramK: 16 });
ok(m.level === 'Level I', '4K ROM is treated as Level I');
ok(Math.abs(ctx.TRS.CPU_HZ - 1774083) < 1, 'CPU clock is 10.6445 MHz / 6');
ok(ctx.TRS.FRAME_T === 29568 && Math.abs(ctx.TRS.CPU_HZ / ctx.TRS.FRAME_T - 60) < 0.01, '264 lines of 112 clocks: 60 Hz frames');
m.runT(2000);
m.modesel = 0; ok(m.textLines()[0].startsWith('HI#A'), 'video RAM shows HI, a graphics cell and 01h read as A'); m.modesel = 1;
ok(m.textLines()[0].startsWith('H#'), 'in 32-character mode only the even addresses are shown');
ok(m.peek(0x3C00) === 0x48 && m.peek(0x3C02) === 0xBF && m.peek(0x3C03) === 0x41, 'bit 6 of video RAM is NOR of bits 5 and 7');
ok(m.modesel === 1, 'OUT (FFh) bit 3 selects 32 characters');
m.setKey('A', true); m.setKey('SPACE', true); m.runT(2000);
ok(m.ram[0] === 0x02 && m.ram[1] === 0x80, 'keyboard rows: A on 3801h bit 1, SPACE on 3840h bit 7');
ok(m.peek(0x3803) === 0x02, 'reading two rows at once ORs them');
m.releaseAll(); m.runT(2000);
ok(m.ram[0] === 0 && m.ram[1] === 0, 'released keys read 0');
ok((m.ram[2] & 0x40) === 0x40, 'IN (FFh) bit 6 shows MODESEL');
ok(m.peek(0x8000) === 0xFF && m.peek(0x7FFF) !== undefined, 'nothing above 16K of RAM');
const t0 = m.t; m.runFrame(); ok(m.t - t0 > 0 && m.frameT < 40, 'runFrame stops at a frame boundary');
const px = new Uint8Array(384 * 192 * 4); m.render(px);
let lit = 0; for (let y = 0; y < 12; y++) for (let x = 12; x < 24; x++) if (px[(y * 384 + x) * 4] > 100) lit++;
ok(lit === 144, 'in 32-character mode a full graphics cell is 12 dots wide and 12 lines high');
ok(JSON.stringify(ctx.trsKeyFor('?')) === '["/",true]' && ctx.trsKeyFor('a')[0] === 'A', 'host characters map to keys');

// ---- memory chips (board numbers and bit order from the 1978 schematic) ----
const ids = m.vbank.map(c => c.id + ':' + c.bit).join(' ');
ok(ids === 'Z48:0 Z47:1 Z46:2 Z45:3 Z61:4 Z62:5 Z63:7', 'video RAM chips: Z48 bit 0 ... Z62 bit 5, Z63 bit 7 (graphics)');
ok(m.rbank.map(c => c.id).join(' ') === 'Z17 Z16 Z18 Z19 Z15 Z20 Z14 Z13' && m.rbank[0].part === '4116', 'RAM chips Z17 (D0) ... Z13 (D7), 4116s on a 16K board');
m.write(0x3C10, 0x41);
m.setFault('Z62', 'DOUT', 1);                        // bit 5 stuck high: 'A' (41h) reads 61h, and bit 6 drops out
ok(m.peek(0x3C10) === 0x21, 'Z62 output stuck high: 41h reads back as 21h (bit 5 set, so Z30 clears bit 6)');
m.clearFaults();
ok(m.peek(0x3C10) === 0x41, 'faults cleared');
// ---- the chips that are not RAM: ROMs, character generator, port latch, keyboard ----
{ const F = ctx.TRS_FONT, H = 0x48;
  ok(m.roms.map(c => c.id).join(' ') === 'Z33 Z34' && m.roms[0].part === 'MM2716E' && m.cgen.id === 'Z29' && m.port.id === 'Z59' && m.kchips.map(c => c.id).join(' ') === 'Z1 Z2 Z3 Z4', 'Z33 and Z34 (Level I ROMs), Z29, Z59 and the four keyboard chips Z1-Z4');
  const r1 = m.read(1), r801 = rom[0x801];
  m.setFault('Z33', 'D0', 1); ok(m.read(1) === (r1 | 1) && m.read(0x801) === r801, 'Z33 data pin 0 stuck high: 0000h-07FFh gains bit 0, ROM B is untouched');
  m.setFault('Z33', 'D0', null); m.setFault('Z34', 'CS', 1); ok(m.read(0x801) === 0xFF && m.read(1) === r1, 'Z34 chip select stuck high: 0800h-0FFFh reads FFh'); m.clearFaults('Z34');
  // character generator
  ok(m.glyph(H, 0) === F[H * 7] && m.glyph(H, 7) === 0, 'no faults: Z29 gives the font, seven rows');
  m.setFault('Z29', 'A0', 1); ok(m.glyph(H, 3) === F[(H | 1) * 7 + 3], 'Z29 A0 stuck high: H shows as I'); m.clearFaults('Z29');
  m.setFault('Z29', 'RS1', 0); ok(m.glyph(H, 3) === F[H * 7 + 2] && m.glyph(H, 9) === 0, 'Z29 RS1 stuck low: each odd row repeats the even one; the lines below stay blank'); m.clearFaults('Z29');
  m.setFault('Z29', 'D4', 0); ok((m.glyph(H, 0) & 0x10) === 0 && (F[H * 7] & 0x10) !== 0, 'Z29 D4 stuck low: the left dot column is missing'); m.clearFaults('Z29');
  m.setFault('Z29', 'CS', 1); ok(m.glyph(0x20, 2) === 0x1F && m.cellDots(0x20)[2] === 0x3E, 'Z29 chip select high: every character cell is a block of 5 by 7 dots'); m.clearFaults('Z29');
  // port latch
  m.output(0xFF, 0x0D); ok(m.cassOut === 1 && m.motor === 1 && m.modesel === 1, 'no faults: port FFh sets cassette level, motor and 32-character mode');
  m.setFault('Z59', '3Q', 0); ok(m.motor === 0 && m.modesel === 1, 'Z59 pin 10 stuck low: the motor relay never closes');
  m.clearFaults('Z59'); ok(m.motor === 1, 'cleared: the latch still holds what was written');
  m.setFault('Z59', '4D', 0); m.output(0xFF, 0x08); ok(m.modesel === 0, 'Z59 D input for bit 3 stuck low: 32-character mode cannot be set'); m.clearFaults('Z59');
  m.output(0xFF, 0x08); m.setFault('Z59', 'CLK', 1); m.output(0xFF, 0x00); ok(m.modesel === 1, 'Z59 with no clock: the port keeps its last value');
  m.clearFaults('Z59'); m.setFault('Z59', 'CLR', 0); ok(m.modesel === 0 && m.cassOut === 0, 'Z59 CLR held low: all outputs at rest'); m.clearFaults('Z59'); m.output(0xFF, 0);
  // keyboard: A is row 0 (A0, Z1 pins 9 and 8), column 1 (Z3 pins 4 and 5)
  m.releaseAll(); m.setKey('A', true);
  ok(m.kbd(0x01) === 0x02 && m.kbd(0x02) === 0, 'no faults: A reads on row 0 only');
  m.setFault('Z1', '4Y', 1); ok(m.kbd(0x01) === 0, 'Z1 pin 8 (row 0 driver output) stuck high: the row is never pulled low and its keys are dead'); m.clearFaults('Z1');
  m.setFault('Z1', '4Y', 0); ok(m.kbd(0x02) === 0x02, 'the same output stuck low: row 0 is always selected, so A shows up on every row (as I, Q, Y ...)'); m.clearFaults('Z1');
  m.setFault('Z1', '4A', 0); ok(m.kbd(0x01) === 0, 'Z1 pin 9 (A0 input) stuck low: row 0 is never selected'); m.clearFaults('Z1');
  m.setFault('Z3', '2A', 1); ok(m.kbd(0x01) === 0, 'Z3 pin 4 (column 1 input) stuck high: D1 never shows a key'); m.clearFaults('Z3');
  m.releaseAll(); m.setFault('Z3', '2Y', 1); ok(m.kbd(0x80) === 0x02, 'Z3 pin 5 (D1 output) stuck high: a key seems down in column 1 of every row'); m.clearFaults('Z3');
  m.setFault('Z4', 'G1', 1); ok(m.kbd(0x01) === 0xF0, 'Z4 enable stuck high: D4-D7 float high, four keys seem down'); m.clearFaults('Z4');
  m.setFault('Z2', '2A', 1); m.setKey('SHIFT', true); ok(m.kbd(0x01) === 0x01, 'Z2 pin 3 (A7 input) stuck high: row 7 is always selected, so SHIFT reads as @ too'); m.clearFaults(); m.releaseAll();
  ok(!m.faulty && m.kbd(0xFF) === 0, 'all cleared');
  const m2 = new ctx.TRS80(new Uint8Array(12288)); ok(m2.roms.length === 0 && m2.chipById.Z29, 'a Level II ROM has no chips on this board; the rest are there');
}
m.setFault('Z17', 'CAS', 'z');                       // D0 chip out of circuit: bit 0 floats high
m.ram[0x1000] = 0; m.write(0x5000, 0xFF); ok(m.peek(0x5000) === 0xFF && (m.ram[0x1000] & 1) === 0, 'Z17 without CAS: D0 reads 1, and its write is lost');
m.clearFaults();
m.setFault('Z13', 'A0', 0); m.write(0x4001, 0x80); ok((m.peek(0x4000) & 0x80) === 0x80, 'Z13 A0 stuck low: 4001h and 4000h share a cell for bit 7');
m.clearFaults();
const m4 = new ctx.TRS80(rom, { ramK: 4 });
ok(m4.rbank[0].part === '4096' && m4.rbank[0].mux === 6, '4K board: 4096s, 6 row and 6 column address bits');
m4.setFault('Z17', 'CS', 1); m4.write(0x4000, 0); ok(m4.peek(0x4000) === 1, '4096 chip select held high: out of circuit');
// ---- beam and snow ----
let b = m.beam(0); ok(b.line === 0 && b.clk === 0 && b.V === 0 && !b.blank, 'frame starts at the top left of the picture');
m.modesel = 0; b = m.beam(112 * 13 + 5); ok(b.row === 1 && b.scan === 1 && b.V === 64 + 5, 'line 13 is row 1, scan line 1; clock 5 reads address 69');
b = m.beam(112 * 13 + 70); ok(b.blank && b.z50 === 8, 'clocks 64-111 are border and retrace (Z50 at 8-13)');
b = m.beam(112 * 200); ok(b.blank && b.row === 16, 'lines 192-263 are the vertical border');
const ms = new ctx.TRS80(rom, { ramK: 16 }); ms.runT(200);
ok(ms.snow.length >= 3 && ms.snow.every(k => (k & 63) < 64 && (k >> 6) === 0), 'the program writes video RAM while the picture is drawn: snow streaks recorded');
ms.snowOn = false; ms.snow = []; ms.runT(29568 * 2); ok(ms.snow.length === 0, 'snow can be turned off');
const cd = m.cellDots(0x41); ok(cd[0] === TRSF(0x41, 0) && cd[7] === 0 && cd.length === 12, 'cellDots: character rows from the character generator, then blank lines');
ok(m.cellDots(0x81)[0] === 0b111000 && m.cellDots(0x81)[4] === 0, 'cellDots: graphics block 0 is the top left third');
function TRSF(c, r) { return vm.runInContext(`TRS_FONT[${c} * 7 + ${r}] << 1`, ctx); }
// ---- cassette ----
const bytes = [...new Array(32).fill(0), 0xA5, 0x42, 0x00, 0x42, 0x03, 0x12, 0x34, 0x56, 0x9C];
const tp = new ctx.TRSCassette(); let info = tp.loadCas(bytes, 't.cas');
ok(info.baud > 250 && info.baud < 275, 'a CAS file without a Level II header is written at Level I speed (about 260 baud)');
const back = tp.toCas(); ok(back.bytes.length === bytes.length && back.bytes.every((v, i) => v === bytes[i]), 'CAS to tape and back: the same bytes');
const w = ctx.TRSCassette.parseWav(tp.toWav()); tp.setSamples(w.samples, w.rate);
const back2 = tp.toCas(); ok(back2.bytes.every((v, i) => v === bytes[i]) && back2.bytes.length === bytes.length, 'through a 16-bit WAV file: the same bytes');
ok(ctx.TRSCassette.casBitTime([0, 0, 0xA5, 0x55]) === ctx.CASS.L2_BIT_S, 'Level II SYSTEM tape (A5h 55h): 500 baud');
{ // a worn tape: inverted, muffled (2 kHz), quiet, 60 Hz hum stronger than the pulses, some hiss, at 22,050 Hz
  const src = new ctx.TRSCassette(); src.loadCas(bytes); const R = 22050, n = Math.floor(src.samples.length / 2), o = new Float32Array(n);
  let y = 0, seed = 7; const a = 1 - Math.exp(-2 * Math.PI * 2000 / R);
  for (let i = 0; i < n; i++) { y += a * (src.samples[i * 2] - y); seed = seed * 1103515245 + 12345 >>> 0; o[i] = -0.15 * y + 0.2 * Math.sin(2 * Math.PI * 60 * i / R) + 0.01 * (seed / 2 ** 32 - 0.5); }
  src.setSamples(o, R); const got = src.toCas().bytes; const from = got.indexOf(0xA5);
  ok(from >= 0 && got.length - from === bytes.length - 32 && bytes.slice(32).every((v, i) => got[from + i] === v), 'a worn tape (inverted, muffled, hum, hiss, 22 kHz): the same bytes after the leader');
}
const mt = new ctx.TRS80(rom, { ramK: 16 }); mt.runT(400);
mt.tape.loadCas(bytes); mt.tape.setMode('play', mt.t);
mt.runT(20000); ok(mt.cassLatch === 0 && mt.tape.time === 0, 'motor off: the tape does not move');
mt.output(0xFF, 0x04); mt.runT(1774083 * 0.6);
ok(mt.tape.time > 0.55 && mt.cassLatch === 1 && (mt.peek(0x4002) & 0x80), 'motor on: pulses set the flip-flop, read on D7 of port FFh');
mt.runT(3000); mt.output(0xFF, 0x04); ok(mt.cassLatch === 0, 'writing port FFh resets the flip-flop');
const mr = new ctx.TRS80(rom, { ramK: 16 }); mr.tape.setMode('record', mr.t); mr.output(0xFF, 4);
for (let k = 0; k < 40; k++) { mr.runT(3000); mr.output(0xFF, 5); mr.runT(222); mr.output(0xFF, 6); mr.runT(222); mr.output(0xFF, 4); }
mr.runT(3000); mr.output(0xFF, 0); mr.tape.setMode('stop', mr.t);
ok(Math.abs(mr.tape.pulses().length - 40) <= 1, 'recording: 40 pulses written through port FFh are found again on the tape');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
