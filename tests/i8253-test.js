// 8253 timer: programming, the six modes' outputs, reading back. Run: node tests/i8253-test.js
const { I8253 } = require('../src/i8253.js');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wave = (t, i, k) => { let s = ''; for (let j = 0; j < k; j++) { s += t.out(i); t.clocks(i, 1); } return s; };
let t = new I8253();
ok(t.out(0) === -1 && t.period(0) === 0 && t.read(0) === 0, 'after power-on a counter has no mode: no defined output, no period');
t.write(3, 0x36); ok(t.out(0) === 1 && t.period(0) === 0, 'mode 3 set, no count yet: output high, no wave');
t.write(0, 12); ok(t.period(0) === 0, 'low byte alone does not load a two-byte count'); t.write(0, 0);
ok(t.period(0) === 12 && wave(t, 0, 24) === '111111000000111111000000', 'counter 0, mode 3, count 12: a square wave of period 12 (1.8432 MHz / 12 / 16 = 9600 baud)');
t.write(3, 0x76); t.write(1, 5); t.write(1, 0); ok(wave(t, 1, 10) === '1110011100', 'mode 3 with an odd count of 5: high for 3 clocks, low for 2');
ok(t.period(0) === 12, 'programming counter 1 leaves counter 0 alone');
t.write(3, 0xB4); t.write(2, 4); t.write(2, 0); ok(wave(t, 2, 8) === '11101110' && t.period(2) === 4, 'counter 2, mode 2, count 4: low for one clock in four');
t.write(3, 0x30); t.write(0, 3); t.write(0, 0); ok(wave(t, 0, 6) === '000111' && t.period(0) === 0, 'mode 0, count 3: low for three clocks, then high for good');
t.write(3, 0x38); t.write(0, 3); t.write(0, 0); ok(wave(t, 0, 6) === '111011', 'mode 4, count 3: one low strobe when the count runs out');
// one byte loads
t.write(3, 0x16); t.write(0, 6); ok(t.period(0) === 6, 'read/load low byte only: one write loads the count');
t.write(3, 0x26); t.write(0, 1); ok(t.period(0) === 256, 'read/load high byte only: the low byte is 0');
t.write(3, 0x36); t.write(0, 0); t.write(0, 0); ok(t.period(0) === 65536, 'a count of 0 means 65,536');
t.write(3, 0x37); t.write(0, 0x00); t.write(0, 0x01); ok(t.period(0) === 100, 'BCD: 0100h is one hundred');
t.write(3, 0x37); t.write(0, 0); t.write(0, 0); ok(t.period(0) === 10000, 'BCD: 0 means 10,000');
// reading
t = new I8253(); t.write(3, 0x34); t.write(0, 0x10); t.write(0, 0x27);        // mode 2, 10000
t.clocks(0, 100); ok(t.read(0) === (9900 & 0xFF) && t.read(0) === 9900 >> 8, 'reading back: low byte then high byte of the running count (9,900 after 100 clocks)');
t.write(3, 0x00); t.clocks(0, 50); const lo = t.read(0), hi = t.read(0); ok((hi << 8 | lo) === 9900, 'the latch command freezes the count that is read, while the counter runs on');
ok((t.read(0) | t.read(0) << 8) === 9850, 'after the latched read the live count shows again');
ok(t.read(3) === 0xFF, 'the control word cannot be read');
t.write(3, 0xC0); ok(t.period(0) === 10000, 'counter select 3 does not exist on an 8253: the write is ignored');
// gate
t = new I8253(); t.write(3, 0x36); t.write(0, 4); t.write(0, 0); t.c[0].setGate(0);
ok(t.out(0) === 1 && t.period(0) === 0 && (t.clocks(0, 10), t.out(0)) === 1, 'gate low in mode 3: the output stays high and nothing is counted');
t.c[0].setGate(1); ok(wave(t, 0, 8) === '11001100', 'gate high again: the wave restarts from a full count');
t = new I8253(); t.write(3, 0x32); t.write(0, 3); t.write(0, 0); t.c[0].setGate(0);
ok(wave(t, 0, 4) === '1111', 'mode 1 (one-shot): nothing until the gate rises'); t.c[0].setGate(1); ok(wave(t, 0, 5) === '00011', 'then low for the count');
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
