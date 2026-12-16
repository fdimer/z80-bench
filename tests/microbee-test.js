// MicroBee checks with a synthetic ROM (no MicroWorld code): node tests/microbee-test.js
// Optional: BEE_PROM=<dump of the 82S123 at U16> also checks the video decoding against the real chip.
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'z80asm.js', 'memchips.js', 'microbeetape.js', 'microbee.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.MicroBee = MicroBee; this.BEE = BEE; this.SY6545 = SY6545; this.assemble = assemble; this.beeKeyFor = beeKeyFor; this.BeeTape = BeeTape;', ctx);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = `
        ORG  8000h
        ld   sp,4000h
        ld   hl,crt          ; program the 6545: 64 x 16 cells of 16 lines, 96 x 313 in all
        ld   b,0
init:   ld   a,b
        out  (0Ch),a
        ld   a,(hl)
        out  (0Dh),a
        inc  hl
        inc  b
        ld   a,b
        cp   16
        jr   nz,init
        ld   hl,0F000h
        ld   (hl),'H'
        inc  hl
        ld   (hl),'I'
        inc  hl
        ld   (hl),80h        ; programmable character 0
        ld   a,0AAh
        ld   (0F800h),a      ; its top line
        ld   a,(0F008h)
        ld   (0101h),a       ; screen RAM, before the latch
        ld   a,1
        out  (0Bh),a         ; character ROM in place of the screen RAM
        ld   a,(0F008h)
        ld   (0100h),a
        ld   a,55h
        ld   (0F008h),a      ; goes nowhere
        xor  a
        out  (0Bh),a
        ld   a,(0F008h)
        ld   (0102h),a
loop:   ld   a,1
        out  (0Bh),a         ; keep the display scan off the keys while one key is tested
        ld   a,18
        out  (0Ch),a
        ld   a,(0110h)       ; key number * 16, high part
        out  (0Dh),a
        ld   a,19
        out  (0Ch),a
        ld   a,(0111h)
        out  (0Dh),a
        ld   a,16
        out  (0Ch),a
        in   a,(0Dh)         ; empty the light pen register
        ld   a,31
        out  (0Ch),a
        out  (0Dh),a         ; ask for an update cycle
wait:   in   a,(0Ch)
        bit  7,a
        jr   z,wait
        ld   (0103h),a       ; status: bit 6 set if the key is down
        ld   a,16
        out  (0Ch),a
        in   a,(0Dh)
        ld   (0104h),a
        ld   a,17
        out  (0Ch),a
        in   a,(0Dh)
        ld   (0105h),a
        xor  a
        out  (0Bh),a
        ld   a,40h
        out  (02h),a         ; speaker bit
        in   a,(02h)
        ld   (0106h),a
        jr   loop
crt:    db   95,64,75,55,18,9,16,18,48h,15,6Fh,15,0,0,0,2
`;
const asm = ctx.assemble(src);
if (asm.errors.length) { console.log(asm.errors); process.exit(1); }
const rom = new Uint8Array(4096).fill(0xFF); for (const ch of asm.chunks) ch.bytes.forEach((v, i) => { rom[ch.addr - 0x8000 + i] = v; });
const chr = new Uint8Array(2048); for (let i = 0; i < 2048; i++) chr[i] = (i * 7 + 3) & 0xFF;
const m = new ctx.MicroBee({ basic: rom, chr }, { ramK: 16 });

ok(ctx.BEE.CPU_HZ === 2000000 && ctx.BEE.CCLK_HZ === 1500000, 'clocks: 12 MHz / 6 for the Z80, / 8 for the 6545');
// power-on jump
ok(m.boot && m.read(0x0000) === 0 && m.read(0x7FFF) === 0, 'after reset every read below 8000h gives 00h (NOP)');
{ const was = m.ram[0x100]; m.write(0x0100, was ^ 0xFF); ok(m.ram[0x100] === was, 'writes are blocked until the ROM is reached'); }
m.powerOn();
let n = 0; while (m.cpu.pc !== 0x8000 && n < 40000) { m.step(); n++; }
ok(n === 32768 && m.t === 32768 * 4, 'the Z80 runs 32768 NOPs up to 8000h (131072 clocks, 66 ms)');
m.step(); ok(!m.boot, 'the first ROM read switches the data buffer on');
m.poke = (a, v) => { m.ram[a] = v; };
m.poke(0x110, 0x00); m.poke(0x111, 0x10);           // key 1 = 'A'
for (let i = 0; i < 4; i++) m.runFrame();
const k = m.crtc;
ok(k.hTotal === 96 && k.lines === 313 && k.frame === 30048, '6545: 96 character clocks by 313 lines');
ok(Math.abs(1500000 / 96 - 15625) < 1 && Math.abs(1500000 / k.frame - 49.92) < 0.01, '15625 Hz lines, 49.92 Hz frames');
ok(m.cols() === 64 && m.rows() === 16 && m.size().w === 512 && m.size().h === 256, 'screen: 64 x 16 cells of 8 x 16 dots');
ok(m.textLines()[0].startsWith('HI#'), 'screen RAM at F000h shows HI and a programmable character');
ok(k.cursor === 2 && k.transparent && k.strobePin, 'cursor at cell 2; R8 = 48h: transparent addressing, strobe on RA4');
ok(m.ram[0x100] === chr[8] && m.ram[0x102] === m.ram[0x101] && m.vram[8] === m.ram[0x101], 'port 0Bh bit 0: F000h reads the character ROM, and writes do not reach the screen RAM');
ok(m.pcg[0] === 0xAA && m.glyphRow(0x80, 0) === 0xAA && m.glyphRow('H'.charCodeAt(0), 3) === chr[0x48 * 16 + 3], 'bit 7 of a screen byte picks the programmable characters at F800h');
ok(m.peek(0x4000) === 0xFF && m.peek(0x3FFF) !== undefined, 'nothing above 16K of RAM on a 16K board');
// keyboard through the light pen
ok((m.ram[0x103] & 0x40) === 0, 'no key down: the update strobe leaves the light pen register empty');
m.setKey('A', true); for (let i = 0; i < 3; i++) m.runFrame();
ok((m.ram[0x103] & 0xC0) === 0xC0, 'A down and its address strobed: status bits 7 (update ready) and 6 (light pen full)');
ok(((m.ram[0x104] << 8 | m.ram[0x105]) >> 4 & 63) === 1, 'the latched address names key 1 (A)');
m.poke(0x110, 0x03); m.poke(0x111, 0xF0); for (let i = 0; i < 3; i++) m.runFrame();     // key 63 = SHIFT
ok((m.ram[0x103] & 0x40) === 0, 'testing another key while A is down finds nothing');
m.setKey('SHIFT', true); for (let i = 0; i < 3; i++) m.runFrame();
ok((m.ram[0x103] & 0x40) === 0x40, 'SHIFT is key 63');
m.releaseAll(); for (let i = 0; i < 3; i++) m.runFrame();
ok((m.ram[0x103] & 0x40) === 0, 'released keys read as up');
ok(JSON.stringify(ctx.beeKeyFor('?')) === '["/",true]' && JSON.stringify(ctx.beeKeyFor('*')) === '[":",true]' && ctx.beeKeyFor('\n')[0] === 'CR', 'host characters map to keys');
// display scan strobes the light pen too (how a key is first noticed)
{ const c = new ctx.MicroBee({ basic: rom, chr }); c.runT(140000); for (let i = 0; i < 3; i++) c.runFrame();
  c.romLatch = 0; c.crtc.lpenFull = false; c.setKey('B', true); c.lastSync = c.cclk(); c.t += 40064; c.crtcSync();
  ok(c.crtc.lpenFull && c.crtc.lpen === 0x21, 'display scan: B (key 2) strobes at address 020h, and the 6545 latches one further on (AN3 7.6)');
  c.crtc.lpenFull = false; c.romLatch = 1; c.lastSync = c.cclk(); c.t += 40064; c.crtcSync();
  ok(!c.crtc.lpenFull, 'with the character ROM latch set the display scan does not reach the keys'); }
// PIO
ok(m.speaker === 1 && (m.ram[0x106] & 0x88) === 0x88, 'port 02h: bit 6 drives the speaker; inputs read their pull-ups');
// ports repeat
m.output(0x1B, 1); ok(m.romLatch === 1, 'A4 is not decoded: port 1Bh is port 0Bh'); m.output(0x0B, 0);
m.output(0x2B, 1); ok(m.romLatch === 0, 'ports with A5-A7 set are not the MicroBee\'s');
// chips
ok(m.rchips.map(c => c.id).join(' ') === 'U1 U3 U5 U6 U8 U9 U10 U12' && m.rchips[0].part === '6116', '16K: eight 6116s, U1 ... U12');
m.setRamK(32); m.write(0x7FFE, 0x5A); ok(m.rchips.length === 16 && m.rchips[15].id === 'U24' && m.peek(0x7FFE) === 0x5A, '32K: sixteen, up to U24, and RAM answers to 7FFFh'); m.setRamK(16);
m.write(0x0900, 0x41); m.setFault('CU3', 'D0', 0);
ok(m.read(0x0900) === 0x40 && m.read(0x0100) === m.ram[0x100], 'core U3 data pin 0 stuck low: 0800h-0FFFh loses bit 0, the rest of RAM is untouched');
m.write(0xF010, 0x41); m.setFault('MU5', 'A0', 1);
ok(m.read(0xF010) === m.vram[0x11] && m.faultList().length === 2, 'main U5 address pin 0 stuck high: screen cell 10h shows cell 11h');
m.setFault('CU5', 'WE', 1); const before = m.ram[0x1000]; m.write(0x1000, before ^ 0xFF);
ok(m.ram[0x1000] === before, 'core U5 is a different chip from main U5: its write enable stuck high keeps 1000h-17FFh from changing');
m.setRamK(32); ok(m.faultList().length === 3, 'faults stay on their chips when the RAM size changes'); m.setRamK(16);
m.clearFaults('MU5'); ok(m.faultList().length === 2 && m.read(0xF010) === 0x41, 'one chip cleared');
m.clearFaults(); ok(m.read(0x0900) === 0x41 && !m.faulty, 'all faults cleared');
// ---- the other chips: EPROMs, character ROM, 6545, PIO and the two keyboard chips ----
{ const key = n => { m.ram[0x110] = n >> 4; m.ram[0x111] = (n << 4) & 0xFF; m.runT(40000); return m.ram[0x103] & 0x40; };
  ok(m.echips.map(c => c.id).join(' ') === 'U25 U27 U28 U30 U31 U33 U34' && m.cchip.part === '2516' && m.chipById.MU9.part === '6545' && m.chipById.MU1.part === 'Z80 PIO', 'seven 2732 sockets on the core board; U13, the 6545 (U9), the PIO (U1), U4 and U7 on the main board');
  const r0 = m.read(0x8003);
  m.setFault('CU25', 'D0', 0); ok(m.read(0x8003) === (r0 & 0xFE) && m.read(0x8003 + 0) === m.peek(0x8003), 'core U25 output 0 stuck low: 8000h-8FFFh loses bit 0');
  m.setFault('CU25', 'D0', null); m.setFault('CU25', 'CE', 1); ok(m.read(0x8003) === 0xFF, 'U25 chip enable stuck high: the first ROM reads as FFh'); m.clearFaults('CU25');
  m.setFault('MU13', 'A0', 1); ok(m.glyphRow(0x48, 2) === chr[0x48 * 16 + 3] && m.glyphRow(0x48, 3) === chr[0x48 * 16 + 3], 'U13 address pin 0 stuck high: every character shows its odd lines twice'); m.clearFaults('MU13');
  // keyboard: A is key 1 (column 0, row 1)
  m.releaseAll(); m.setKey('A', true); ok(key(1), 'A is seen with no faults');
  m.setFault('MU4', 'W', 1); ok(!key(1), 'U4 output to LPEN stuck: no key is ever seen'); m.clearFaults('MU4');
  m.setFault('MU7', 'Y0', 1); ok(!key(1) , 'U7 column 1 output stuck high: the keys of that column are dead'); m.clearFaults('MU7');
  m.setFault('MU7', 'Y0', 0); ok(key(1) && key(9) && !key(2), 'U7 column 1 output stuck low: A shows up in every column (as I, Q, Y ...), on its own row only'); m.clearFaults('MU7');
  m.setFault('MU4', 'I1', 0); m.releaseAll(); ok(key(1) && key(17) && !key(0), 'U4 row 2 input stuck low: every key of that row reads as down with nothing pressed'); m.clearFaults('MU4');
  m.setKey('A', true); m.setFault('MU4', 'S0', 0); ok(!key(1) && !key(0), 'U4 select 0 stuck low: only even rows can be read, so A (row 2 of 8) is not found'); m.clearFaults('MU4');
  m.setFault('MU7', '2G', 1); ok(!key(1), 'U7 strobe of the lower half held off: columns 1-4 are dead'); m.setKey('A', false); m.setKey('7', true); ok(key(39), 'and columns 5-8 still work (7 is key 39)'); m.clearFaults('MU7'); m.releaseAll();
  // 6545
  m.setKey('A', true);
  m.setFault('MU9', 'MA4', 0); ok(!key(1) && m.cellAt(0x10) === m.vram[0] , '6545 MA4 stuck low: odd rows of keys cannot be addressed, and screen cell 10h shows cell 00h'); m.clearFaults('MU9');
  m.setFault('MU9', 'RA4', 0); ok(!key(1), '6545 RA4 stuck low: the update strobe never reaches the keyboard'); m.clearFaults('MU9');
  m.setFault('MU9', 'LPEN', 0); ok(!key(1), '6545 LPEN stuck: no key is latched'); m.clearFaults('MU9');
  m.setFault('MU9', 'CS', 1); ok(m.input(0x0C) === 0xFF, '6545 chip select stuck high: its ports read FFh'); m.clearFaults('MU9');
  m.setFault('MU9', 'D7', 0); ok((m.input(0x0C) & 0x80) === 0, '6545 D7 stuck low: the update-ready bit never shows'); m.clearFaults('MU9');
  m.setFault('MU9', 'RA0', 0); ok(m.glyphRow(0x48, 3) === chr[0x48 * 16 + 2], '6545 RA0 stuck low: each character line pair shows the even one'); m.clearFaults('MU9');
  { const px = new Uint8Array(512 * 256 * 4), lit = () => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 100) n++; return n; };
    m.render(px); const normal = lit(); m.setFault('MU9', 'DE', 0); m.render(px); ok(normal > 0 && lit() === 0, '6545 DISPLAY ENABLE stuck low: a blank screen'); m.clearFaults('MU9');
    m.setFault('MU9', 'CLK', 'z'); m.render(px); ok(lit() === 0 && !key(1), '6545 with no clock: no picture and no keys'); m.clearFaults('MU9'); }
  ok(key(1), 'with the faults cleared A is seen again'); m.releaseAll();
  // PIO
  m.portB(0x40); m.setFault('MU1', 'PB6', 0); ok(m.speaker === 0, 'PIO PB6 stuck low: the speaker line stays low');
  m.clearFaults('MU1'); ok(m.speaker === 1, 'and follows the port again when cleared'); m.portB(0);
  m.setFault('MU1', 'PB0', 0); ok((m.portBPins() & 1) === 1 && (m.pioRead(2) & 1) === 0, 'PIO PB0 stuck low: the cassette input reads 0 whatever the tape does'); m.clearFaults('MU1');
  m.setFault('MU1', 'CE', 1); ok(m.input(0x02) === 0xFF, 'PIO chip enable stuck high: its ports read FFh'); m.clearFaults();
  m.setFault('MU9', 'MA4', 0); m.setRamK(32); ok(m.faultList().length === 1 && m.fx.ma, 'a 6545 fault stays when the RAM size changes'); m.setRamK(16); m.clearFaults(); ok(!m.faulty && !m.fx.kb, 'all cleared');
}
// cassette: port B bit 1 out, bit 0 in through an inverting comparator
{ const tp = m.tape; tp.clear(); m.t = 1000; tp.record(m.t);
  for (let i = 0; i < 40; i++) { m.t += i < 20 ? 833 : 417; m.portB(i & 1 ? 0 : 2); }
  m.portB(0); tp.stop(m.t);
  ok(tp.edges.length === 40 && Math.abs(tp.edges[1] - tp.edges[0] - 833) < 1, 'recording keeps the times at which port B bit 1 changes');
  tp.rewind(m.t); ok(m.portBPins() === 0xFF, 'tape stopped: the cassette input rests high');
  tp.play(m.t); const t0 = m.t; m.t = t0 + tp.edges[0] + 10; const a = m.portBPins() & 1; m.t = t0 + tp.edges[1] + 10; const b = m.portBPins() & 1;
  ok(a === 0 && b === 1, 'playing: bit 0 follows the tape, inverted');
  const w = tp.toWav(), t2 = new ctx.BeeTape(); const err = t2.fromWav(w);
  const gaps = []; for (let i = 1; i < t2.edges.length; i++) gaps.push(t2.edges[i] - t2.edges[i - 1]);
  ok(err === null && Math.abs(t2.edges.length - 40) <= 1 && Math.abs(gaps[5] - 833) < 95 && Math.abs(gaps[30] - 417) < 95, 'a WAV file written from the tape reads back with the same timing, to a sample');
  ok(new ctx.BeeTape().fromWav(new Uint8Array(100)) === 'not a WAV file', 'other files are refused');
  m.t = t0 + tp.length + ctx.BeeTape.TAIL + 5000; tp.sync(m.t); ok(tp.mode === 'stop', 'the tape stops a second after its last sound');
  tp.clear(); }
// speaker samples
{ m.audioRate = 44100; m.audioT = m.t; m.aw = 0; m.portB(0x40); m.t += 2000000 / 100; m.portB(0); m.t += 2000000 / 100; m.audioSync();
  ok(Math.abs(m.aw - 882) <= 1 && m.abuf[100] === 0.5 && m.abuf[700] === -0.5, 'speaker: 20 ms of emulated time gives 882 samples at 44.1 kHz, high then low'); m.audioRate = 0; }
// render
const px = new Uint8Array(512 * 256 * 4); m.render(px);
let lit = 0; for (let d = 0; d < 8; d++) if (px[(0 * 512 + 16 + d) * 4] > 100) lit++;
ok(lit === 4, 'the programmable character\'s top line AAh draws four dots');
// PROM
const want = i => ctx.MicroBee.decode(i & 1, i >> 1 & 1, i >> 2 & 1, i >> 3 & 1, i >> 4 & 1);
ok(want(1) === 0x55 && want(0) === 0x65 && want(2) === 0x92 && want(5) === 0x95 && want(31) === 0xD1 && want(8) === 0xD5, 'video decoding: screen RAM read and write, programmable character write, character ROM read, idle');
if (process.env.BEE_PROM) {
  const prom = fs.readFileSync(process.env.BEE_PROM); let bad = 0;
  for (let i = 0; i < 32; i++) if ((prom[i] & 0xF7) !== (want(i) & 0xF7)) { bad++; console.log('  entry', i, prom[i].toString(16), want(i).toString(16)); }
  ok(bad === 0, 'video decoding matches all 32 entries of the 82S123 dump (output 4 is not connected)');
} else console.log('skip  82S123 comparison (set BEE_PROM to a dump of U16)');
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
