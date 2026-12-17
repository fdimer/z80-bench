// The IEEE-488 / parallel port (osbieee.js): the gates of sheet 14 and the two printers. Run: node tests/ieee-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'm6821.js', 'z80sio.js', 'i8253.js', 'wd1793.js', 'memchips.js', 'osbvideo.js', 'osbieee.js', 'osborne.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.Osborne = Osborne;', ctx);
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FAIL ') + s); if (!c) fails++; };
const mk = () => new ctx.Osborne(new Uint8Array(0x2000));
const out = (m, p, v) => m.output(p, v), inp = (m, p) => m.input(p);
// set the PIA up: ddra, ddrb, then data registers selected
const setup = (m, ddra, ddrb, cra, crb) => { out(m, 0x11, 0); out(m, 0x10, ddra); out(m, 0x11, cra | 4); out(m, 0x13, 0); out(m, 0x12, ddrb); out(m, 0x13, crb | 4); };
{ const m = mk(), B = m.ieee.bus;
  ok(B.dio === 0xFF && B.dav && B.nrfd && B.ndac && B.eoi && B.srq, 'after reset the port drives no data or handshake line');
  ok(B.atn === 0 && B.ifc === 0 && B.ren === 0, 'but ATN, IFC and REN sit low until the PIA is set up (its pins float high into the 7406s)');
  setup(m, 0xFF, 0xFF, 0x30, 0x30); out(m, 0x12, 0x00); out(m, 0x10, 0x5A);
  ok(m.ieee.bus.dio === 0xA5, 'PB0 low: DIO = not PA');
  ok(m.ieee.bus.atn === 1 && m.ieee.bus.ifc === 1 && m.ieee.bus.ren === 1, 'PB4 low, CA2 and CB2 low: ATN, IFC, REN high');
  out(m, 0x12, 0x01); ok(m.ieee.bus.dio === 0xFF, 'PB0 high: the drivers let go');
  out(m, 0x12, 0x28); ok(m.ieee.bus.dav === 0 && m.ieee.bus.eoi === 0, 'PB2 low: PB5 and PB3 high pull DAV and EOI low');
  out(m, 0x12, 0x2C); ok(m.ieee.bus.dav === 1 && m.ieee.bus.eoi === 1, 'PB2 high: they are let go');
  out(m, 0x12, 0xC0); ok(m.ieee.bus.nrfd === 0 && m.ieee.bus.ndac === 0, 'PB1 low: PB7 and PB6 high pull NRFD and NDAC low');
  out(m, 0x12, 0xC2); ok(m.ieee.bus.nrfd === 1 && m.ieee.bus.ndac === 1, 'PB1 high: they are let go');
  out(m, 0x12, 0x10); ok(m.ieee.bus.atn === 0, 'PB4 high: ATN low');
  out(m, 0x11, 0x3C); ok(m.ieee.bus.ifc === 0, 'CA2 high: IFC low'); out(m, 0x13, 0x3C); ok(m.ieee.bus.ren === 0, 'CB2 high: REN low'); }
{ const m = mk(); setup(m, 0x00, 0x17, 0x30, 0x30); out(m, 0x12, 0x07);                 // listening: PB0, PB1, PB2 high; PB7, 6, 5, 3 inputs
  ok((inp(m, 0x12) & 0xE8) === 0x00 && inp(m, 0x10) === 0x00, 'reading: idle lines (high) come back as 0 on PB7, 6, 5, 3 and on port A');
  m.ieee.dv.dio = 0x3C; m.ieee.dv.dav = 0; m.ieee.dv.ndac = 0; m.ieeeUpdate();
  ok(inp(m, 0x10) === 0xC3 && (inp(m, 0x12) & 0xE8) === 0x60, 'a device pulling lines low: port A reads not-DIO, PB5 (DAV) and PB6 (NDAC) read 1');
  m.ieee.dv.srq = 0; m.ieeeUpdate(); ok(m.pia1.ca1 === 1, 'SRQ low with PB1 high: CA1 high');
  out(m, 0x12, 0x05); ok(m.pia1.ca1 === 0, 'PB1 low hides SRQ from CA1'); }
// the Centronics printer, driven the way the ROM does it
{ const m = mk(); m.ieeePlug('cen'); setup(m, 0xFF, 0xBF, 0x28, 0x00); out(m, 0x12, 0x02);
  ok((inp(m, 0x12) & 0x40) === 0x40, 'Centronics printer ready: PB6 reads 1 (NDAC, its BUSY, is low)');
  for (const ch of [0x48, 0x69]) { out(m, 0x10, ~ch & 0xFF); out(m, 0x12, 0x22); out(m, 0x12, 0x02); }
  ok(m.ieee.out.join() === '72,105', 'two bytes written complemented and strobed with DAV arrive true');
  m.ieeeSetBusy(true); ok((inp(m, 0x12) & 0x40) === 0, 'printer busy: PB6 reads 0');
  out(m, 0x10, 0); out(m, 0x12, 0x22); out(m, 0x12, 0x02); ok(m.ieee.out.length === 2, 'and a strobe while busy is ignored');
  m.ieeePlug(null); ok((inp(m, 0x12) & 0x40) === 0, 'nothing plugged in: PB6 reads 0, so the ROM never finds CEN ready'); }
// the IEEE-488 printer: source handshake as the ROM does it (PB1 high reads NRFD/NDAC, PB2 low drives DAV)
{ const m = mk(); m.ieeePlug('ieee'); setup(m, 0xFF, 0x3F, 0x30, 0x30);
  const send = (v, atn, eoi) => { const base = 0x02 | (atn ? 0x10 : 0); out(m, 0x12, base); out(m, 0x10, v);
    const r0 = inp(m, 0x12); out(m, 0x12, base | 0x20 | (eoi ? 0x08 : 0)); const r1 = inp(m, 0x12); out(m, 0x12, base); return [r0 & 0xC0, r1 & 0xC0]; };
  let r = send(0x3F, true); ok(r[0] === 0x40 && r[1] === 0x80, 'a command byte: before DAV the device is ready and has not accepted (NRFD high, NDAC low); after DAV it has (NRFD low, NDAC high)');
  r = send(0x41, false); ok(r[0] === 0x00 && m.ieee.out.length === 0, 'not addressed: a data byte gets no answer (both lines high)');
  send(0x24, true); ok(m.ieee.listen, 'listen address 24h (address 4) makes it listen');
  send(0x4F, false); send(0x4B, false, true); ok(m.ieee.out.join() === '79,75' && m.ieee.log.some(e => e[0] === 'end'), 'data bytes arrive, the last one with EOI');
  send(0x25, true); ok(m.ieee.listen, 'another address leaves it listening');
  send(0x3F, true); ok(!m.ieee.listen, 'unlisten (3Fh) lets it go');
  send(0x24, true); out(m, 0x11, 0x3C); ok(!m.ieee.listen, 'IFC lets it go too'); }
// a fault on the PIA's own pin reaches the connector
{ const m = mk(); setup(m, 0xFF, 0xFF, 0x30, 0x30); out(m, 0x12, 0x00); m.setPinFault('UD8', 'PB4', 1); ok(m.ieee.bus.atn === 0, 'UD8 PB4 stuck high: ATN held low'); m.setPinFault('UD8', 'PB4', null); ok(m.ieee.bus.atn === 1, 'and back'); }
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
