// The serial ports on the board: the 8253 (UD1) clocks the SIO (UD4). Run: node tests/serial-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'm6821.js', 'z80sio.js', 'i8253.js', 'wd1793.js', 'memchips.js', 'osbvideo.js', 'osbieee.js', 'osborne.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.Osborne = Osborne; this.OSB = OSB;', ctx);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const OSB = ctx.OSB, near = (a, b, tol) => Math.abs(a - b) <= tol;
const mk = () => { const m = new ctx.Osborne(new Uint8Array(0x2000)); m.out = [[], []]; m.onSerial = (ch, v) => m.out[ch].push(v); return m; };
const O = (m, p, v) => m.output(p, v);
// 8253 counter i, mode 3, count n; SIO channel: x16, 8 bits, no parity, 1 stop, Tx and Rx on
const baud = (m, i, n) => { O(m, 7, i << 6 | 0x36); O(m, 4 + i, n & 0xFF); O(m, 4 + i, n >> 8); };
const sioSet = (m, ch) => { const c = 0x0D + ch * 2; for (const v of [0x18, 4, 0x44, 3, 0xC1, 5, 0x68]) O(m, c, v); };
const selLow = m => { O(m, 1, 0x00); O(m, 0, 0); O(m, 3, 0x00); O(m, 2, 0x30); O(m, 3, 0x04); O(m, 2, 0x00); };   // PB5 and PB4 outputs, low
// run until a character has left the port (or the time is up); returns the T-states it took
const sendT = (m, ch, v, max) => { const n0 = m.out[ch].length; O(m, 0x0C + ch * 2, v); let t = 0; while (m.out[ch].length === n0 && t < max) { m.advance(64); t += 64; } return m.out[ch].length > n0 ? t : -1; };
const bitT = n => n * 16 * 13 / 6;        // T-states per bit: count x 16 clocks of 1.8432 MHz, 13/6 T-states each

let m = mk();
ok(m.chipById.UD1 && m.chipById.UD1.part === '8253' && near(OSB.CK_HZ, 1843200, 0.5), 'UD1 is the 8253; its counters 0 and 1 run from 1.8432 MHz (23.9616 MHz / 13)');
ok(m.input(4) === 0 && m.ctc.out(0) === -1, 'after power-on the 8253 is not programmed');
// channel B, the printer port: always on COMM CLK B
sioSet(m, 1); ok(sendT(m, 1, 0x55, 400000) === -1 && /not been programmed/.test(m.serialInfo(1).whyTx), 'printer port with the 8253 not programmed: the character never leaves');
m = mk(); sioSet(m, 1); baud(m, 1, 12);
let t = sendT(m, 1, 0x41, 400000);
ok(m.out[1][0] === 0x41 && near(t, 10 * bitT(12), bitT(12)), `printer port at 9600 baud: 'A' leaves in ten bit times (${t} T-states, expected about ${Math.round(10 * bitT(12))})`);
ok(near(m.serialInfo(1).baud, 9600, 0.01) && m.serialInfo(1).txBits === 8 && m.serialInfo(1).parity === 'none' && m.serialInfo(1).stop === 1, 'the port reports 9600 baud, 8 bits, no parity, 1 stop');
baud(m, 1, 96); t = sendT(m, 1, 0x42, 4000000);
ok(near(t, 10 * bitT(96), bitT(96)) && near(m.serialInfo(1).baud, 1200, 0.01), `count 96: 1200 baud, eight times slower (${t} T-states)`);
// channel A, the modem port: the 4066 switches
m = mk(); sioSet(m, 0); baud(m, 0, 12);
ok(sendT(m, 0, 0x43, 400000) === -1 && /select line is high/.test(m.serialInfo(0).whyTx), 'modem port after a reset: TXC SEL is pulled high, the clock is the modem\'s, and nothing is sent');
selLow(m); t = sendT(m, 0, 0x43, 400000);
ok(m.out[0].join() === '67' && near(t, 10 * bitT(12), 2 * bitT(12)), 'with PB5 low the modem port uses COMM CLK A and the character leaves');
ok(m.out[1].length === 0, 'nothing came out of the other port');
// receiving needs something plugged in
m.serialSend(0, [0x31]); m.advance(60000); ok(!(m.input(0x0D) & 1), 'nothing plugged in: nothing arrives');
ok((m.input(0x0D) & 0x28) === 0, 'and CTS and DCD read inactive');
m.plug(0, true); ok((m.input(0x0D) & 0x28) === 0x28 && !(m.pia0.pb() & 0x40), 'a device plugged into the modem port holds CTS and DCD active, and DSR on PB6 low');
m.serialSend(0, [0x31, 0x32]); m.advance(Math.round(10.5 * bitT(12)));
ok((m.input(0x0D) & 1) === 1 && m.input(0x0C) === 0x31, 'a character sent by the device arrives after ten bit times');
m.advance(Math.round(10.5 * bitT(12))); ok(m.input(0x0C) === 0x32, 'and the next one after ten more');
// PB4 high: the receive clock is the modem's, so the receiver stops while the transmitter runs on
O(m, 2, 0x10); m.serialSend(0, [0x33]); m.advance(60000);
ok(!(m.input(0x0D) & 1) && sendT(m, 0, 0x44, 400000) > 0 && /select line is high/.test(m.serialInfo(0).whyRx), 'RXC SEL high: nothing is received, but sending still works');
O(m, 2, 0x00); m.plug(0, false); ok((m.input(0x0D) & 0x28) === 0 && (m.pia0.pb() & 0x40) === 0x40, 'unplugged: the lines go back to inactive');
// the 8253 is not reset by RESET
m = mk(); baud(m, 1, 12); m.reset(); ok(m.ctc.period(1) === 12, 'a reset does not touch the 8253: it has no reset pin');
// faults
m = mk(); sioSet(m, 1); baud(m, 1, 12);
m.setFault('UD1', 'OUT1', 'z'); ok(sendT(m, 1, 0x45, 400000) === -1 && /output pin/.test(m.serialInfo(1).whyTx), '8253 OUT1 cut off: the printer port has no clock');
m.clearFaults(); ok(sendT(m, 1, 0x46, 400000) > 0 || m.out[1].length > 0, 'fault cleared: the waiting character leaves');
m.setFault('UD1', 'CLK1', 0); ok(sendT(m, 1, 0x47, 400000) === -1 && /no clock/.test(m.serialInfo(1).whyTx), '8253 CK1 held: counter 1 stands still');
m.clearFaults(); sendT(m, 1, 0x48, 400000);
m.setFault('UD1', 'GATE1', 0); ok(m.ctc.period(1) === 0 && /gate is low/.test(m.serialInfo(1).whyTx), '8253 GATE1 low: no wave'); m.clearFaults(); ok(m.ctc.period(1) === 12, 'gate released: the wave is back');
m.setFault('UD4', 'TxCB', 1); ok(m.serialInfo(1).tx === false && m.serialInfo(1).rx === true, 'the SIO\'s TxCB pin held: no transmit clock, the receive clock still arrives'); m.clearFaults();
m.setFault('UD1', 'CS', 1); baud(m, 1, 96); ok(m.ctc.period(1) === 12 && m.input(5) === 0xFF, '8253 chip select held high: writes do not reach it and it reads as FFh'); m.clearFaults();
m.setFault('UD1', 'D0', 1); baud(m, 1, 12); ok(m.ctc.c[1].bcd && m.ctc.period(1) === 113, '8253 D0 held high: the control word now asks for BCD and both count bytes gain a 1, so 12 is loaded as 113'); m.clearFaults();
baud(m, 0, 12); baud(m, 1, 12);
m.setFault('UD1', 'A0', 0); O(m, 5, 24); O(m, 5, 0); ok(m.ctc.period(1) === 12 && m.ctc.period(0) === 24, '8253 A0 held low: a write meant for counter 1 goes to counter 0'); m.clearFaults();
m.setFault('UD1', 'WR', 1); baud(m, 1, 48); ok(m.ctc.period(1) === 12, '8253 WR* held high: nothing can be written'); m.clearFaults();
m.conn.ctc = false; baud(m, 1, 48); ok(m.ctc.period(1) === 12 && m.input(5) === 0xFF, '8253 disconnected from the bus: it keeps running as it was'); m.conn.ctc = true;
ok(m.faultList().length === 0, 'all faults cleared');
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
