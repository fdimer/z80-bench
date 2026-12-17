// Memory-chip fault model checks (no ROM needed): node tests/fault-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'm6821.js', 'z80sio.js', 'i8253.js', 'wd1793.js', 'memchips.js', 'osbvideo.js', 'osbieee.js', 'osborne.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.Osborne = Osborne;', ctx);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const m = new ctx.Osborne(new Uint8Array(0x2000).fill(0xA5));
m.pa = 0x00;                                  // bank 0, ROM and video banks off
m.write(0x1234, 0xFF); ok(m.read(0x1234) === 0xFF && !m.faulty, 'no faults: RAM reads back');
m.setFault('U11', 'DOUT', 0); ok(m.read(0x1234) === 0xF7, '4164 DOUT stuck low clears that bit on reads');
m.setFault('U11', 'DOUT', null); ok(m.read(0x1234) === 0xFF && !m.faulty, 'the cell itself was not changed');
m.setFault('U13', 'DIN', 0); m.write(0x2000, 0xFF); m.setFault('U13', 'DIN', null); ok(m.read(0x2000) === 0xDF, '4164 DIN stuck low stores a 0');
m.setFault('U8', 'A4', 1); m.write(0x0000, 0x01); m.write(0x1010, 0x00);
ok((m.read(0x0000) & 1) === 0, '4164 address pin stuck: two addresses share one cell (row and column bit 4)');
m.setFault('U8', 'A4', null);
m.write(0x0004, 0x00); m.write(0x0000, 0x00); m.setFault('U8', 'A1', 1); m.write(0x0000, 0x01); m.setFault('U8', 'A1', null);
ok((m.read(0x0404) & 1) === 1 && (m.read(0x0000) & 1) === 0, 'RAM pin A1 carries A2 and A10 on the RD1140 board: stuck high, the write lands at 0404h');
m.setFault('U15', 'WE', 1); m.write(0x3000, 0x80); m.setFault('U15', 'WE', null); ok((m.read(0x3000) & 0x80) === 0, '4164 WE stuck high: the write is lost');
m.setFault('U9', 'RAS', 'z'); ok((m.read(0x3000) & 2) === 2, '4164 with RAS disconnected reads 1'); m.setFault('U9', 'RAS', null);
m.pa = 0x80;                                  // ROM bank on
ok(m.read(0x0100) === 0xA5, 'ROM reads'); m.setFault('UD18', 'O2', 0); ok(m.read(0x0100) === 0xA1, '2764 output stuck low');
m.setFault('UD18', 'O2', null); m.setFault('UD18', 'CE', 1); ok(m.read(0x0100) === 0xFF, '2764 chip enable stuck high: the bus floats'); m.setFault('UD18', 'CE', null);
m.write(0x2005, 0x3C); m.setFault('UD15', 'A0', 0); ok(m.read(0x2005) !== 0x3C || m.read(0x2004) === m.read(0x2005), '6116 address pin stuck low: odd addresses read the even cell'); m.setFault('UD15', 'A0', null);
m.pa = 0x40;                                  // video bank on
m.write(0xC010, 0x41); m.setFault('UC3', 'D0', 0); ok(m.read(0xC010) === 0x40, 'video RAM data pin stuck low');
const px = new Uint8Array(640 * 240); m.vidEna = true; m.renderFrame(px); ok(true, 'the display renders through the faulty chip');
m.setFault('UC3', 'D0', null); m.setFault('UC3', 'CE', 0); m.pa = 0; m.write(0x4010, 0xFF); m.vchar[0x010] = 0x0F;
ok(m.read(0x4010) === 0x0F, 'chip enable stuck low: the video RAM fights the DRAM on the bus (AND of the two)');
m.clearFaults(); ok(!m.faulty && m.read(0x4010) === 0xFF && m.faultList().length === 0, 'clearing the faults restores normal reads');
// ---- faults on P1, the RAM board's connector ----
vm.runInContext('this.OSB = OSB;', ctx);
m.pa = 0x00; m.write(0x1000, 0x5A); m.write(0x1200, 0x00);
m.setFault('P1', 'A9', 'z'); ok(m.faulty && m.read(0x1000) === 0x00, 'P1 A9 disconnected: the board sees A9 high, so 1000h reads the cell at 1200h');
m.write(0x1000, 0x77); m.setFault('P1', 'A9', null); ok(m.read(0x1000) === 0x5A && m.read(0x1200) === 0x77, 'and a write to 1000h lands at 1200h');
m.setFault('P1', 'D3', 0); m.write(0x2100, 0xFF); ok(m.read(0x2100) === 0xF7, 'P1 D3 stuck low: the bit reads 0'); m.setFault('P1', 'D3', null); ok(m.read(0x2100) === 0xF7, 'and was stored as 0');
m.dram[1][0x3000] = 0x11; m.dram[0][0x3000] = 0x22; m.dram[0][0xF800] = 0x33;
m.setFault('P1', 'PRI1', 'z'); ok(m.read(0x3000) === 0x11 && m.read(0xF800) === 0x33, 'P1 PRI1 disconnected: bank 1 answers below F000h whatever port A says, and F000h up is still bank 0'); m.setFault('P1', 'PRI1', null);
m.pa = 0x80; m.dram[1][0x0100] = 0x0F; ok(m.read(0x0100) === 0xA5, 'ROM bank on: the RAM board stands aside');
m.setFault('P1', 'ROMDEC', 'z'); ok(m.read(0x0100) === (0xA5 & m.dram[0][0x0100]), 'P1 ROMDEC* disconnected: the RAM board answers as well, and the bus carries the AND of ROM and RAM');
m.write(0x0100, 0x3C); ok(m.dram[0][0x0100] === 0x3C && m.font[0x100] === 0x3C, 'and a write goes to the font RAM and to the DRAM'); m.setFault('P1', 'ROMDEC', null);
m.pa = 0x00; m.write(0x4000, 0x99);
m.setFault('P1', 'ROMDEC', 0); ok(m.read(0x4000) === 0xFF, 'P1 ROMDEC* stuck low: the board never answers, reads float'); m.setFault('P1', 'ROMDEC', null);
m.setFault('P1', 'CAS', 1); m.write(0x4000, 0x00); ok(m.read(0x4000) === 0xFF, 'P1 CAS* stuck high: no cell is read'); m.setFault('P1', 'CAS', null); ok(m.read(0x4000) === 0x99, 'or written');
m.setFault('P1', 'RD', 0); m.write(0x4000, 0x00); m.setFault('P1', 'RD', null); ok(m.read(0x4000) === 0x99, 'P1 RD* stuck low: write enable never goes low, the write is lost');
m.setFault('P1', 'RD', 'z'); m.read(0x4000); m.setFault('P1', 'RD', null); ok(m.read(0x4000) === 0xFF, 'P1 RD* disconnected: every access is a write, a read overwrites the cell with 1s');
m.write(0x5512, 0x42); m.write(0x55FF, 0x24); m.setFault('P1', 'RAE', 1); ok(m.read(0x5512) === 0x24, 'P1 RAE* stuck high: the row address floats to FFh'); m.setFault('P1', 'RAE', null);
m.write(0x1234, 0x01); m.write(0x1210, 0xAB); m.setFault('P1', 'CAE', 0); ok(m.read(0x1234) === 0xAB, 'P1 CAE* stuck low: the row is the AND of the two address bytes, so 1234h reads the cell at 1210h'); m.setFault('P1', 'CAE', null);
m.write(0x6010, 0x12); m.write(0x6090, 0x34); m.setFault('P1', 'RFSH', 0); ok(m.read(0x6010) === 0x34, 'P1 RFSH* stuck low: row bit 7 comes from the refresh bit, 6010h reads the cell at 6090h'); m.setFault('P1', 'RFSH', null);
m.setFault('P1', 'MREQ', 'z'); ok(m.read(0x6010) === 0x12, 'P1 MREQ* disconnected: no effect'); m.setFault('P1', 'MREQ', null);
// refresh: run a small loop in bank 0 for longer than the RAMs hold their data
{ const run = t => { let n = 0; while (n < t) n += m.step(); };
  m.clearFaults(); m.reset(); m.pia0.onPA = () => {}; m.pa = 0x00;
  m.dram[0].fill(0); m.dram[1].fill(0x55); m.dram[0][0] = 0x18; m.dram[0][1] = 0xFE;      // JR $ at 0000h
  m.setFault('P1', 'D0', 0); run(3 * ctx.OSB.DRAM_HOLD_T); m.setFault('P1', 'D0', null);
  ok(m.dram[1][0x1234] === 0x55 && m.dram[0][0x4321] === 0x00, 'with a fault that leaves refresh alone, both banks keep their data');
  m.cpu.i = 0xFF; m.setFault('P1', 'RFSH', 'z'); run(3 * ctx.OSB.DRAM_HOLD_T); m.setFault('P1', 'RFSH', null);
  ok(m.dram[0][0x4321] === 0x00 && m.dram[0][0] === 0x18, 'P1 RFSH* disconnected, I = FFh: refresh still reaches bank 0 (its address is F000h up)');
  ok(m.dram[1][0x1234] === 0xFF && m.dram[1][0xE0FF] === 0xFF, 'but bank 1 gets no RAS and forgets');
  m.dram[0][0x4321] = 0x77; m.setFault('P1', 'RAS', 0); run(3 * ctx.OSB.DRAM_HOLD_T); m.setFault('P1', 'RAS', null);
  ok(m.dram[0][0x4321] === 0xFF, 'P1 RAS stuck low: nothing is refreshed and everything is forgotten'); }
m.clearFaults(); ok(!m.faulty && m.faultList().length === 0, 'all P1 faults cleared');
// lines and the two kinds of fault (a line held, a pin disconnected), and the Z80's pins
{ const z = new ctx.Osborne(new Uint8Array(0x2000).fill(0xA5)); z.pa = 0x00; z.clearFaults();
  const N = z.nets();
  ok(N.RA3.pins.length === 16 && N.D3.pins.join() === 'UD22,D3,UD18,O3,UD15,D3,P1,D3,U11,DIN,U11,DOUT,U20,DIN,U20,DOUT,UD12,D3,UD8,D3,UD4,D3,UB17,D3,UD1,D3,UF13,1Y4' && N.A12.pins.join() === 'UD22,A12,UD18,A12,P1,A12' && N.A3.pins.length === 4 && N.A0.pins.length === 9 && N.RAS0.pins.length === 8 && N.CAS.pins.length === 16, 'lines: the Z80, the two ROM sockets and P1 on each address and data line (and the five I/O chips on the data lines, A0 and A1); a data line goes on to the two RAM chips of its bit; sixteen RAM chips on each RAM address line');
  z.write(0x1234, 0x5A); z.pa = 1; z.write(0x1234, 0xA5); z.pa = 0;
  z.setNetFault('D3', 1); ok(z.read(0x1234) === 0x5A && z.read(0x1235) === (z.dram[0][0x1235] | 8), 'data line DATA3 held high: RAM reads have bit 3 set'); z.pa = 0x80; ok((z.read(0x0100) & 8) === 8 && z.chipById.UD18.f.O3 === 1, 'and so do ROM reads'); z.pa = 0; ok(z.p1.f.D3 === 1 && z.chipById.U20.f.DOUT === 1, 'and every pin on it shows it'); z.clearFaults();
  z.setNetFault('RAS1', 1); ok(z.read(0x1234) === 0x5A, 'RAS of row 1 held high: row 0 still works'); z.pa = 1; ok(z.read(0x1234) === 0xFF, 'and row 1 reads FFh'); z.pa = 0; z.clearFaults();
  z.setPinFault('UD22', 'A12', 0); ok(z.read(0x1234) === z.read(0x0234) && z.busA(0x1234) === 0x0234, 'Z80 A12 stuck low: 1234h reads 0234h'); z.clearFaults();
  z.setPinFault('UD22', 'D7', 1); ok(z.read(0x1234) === 0xDA, 'Z80 D7 stuck high: bit 7 of every read is set'); z.clearFaults();
  z.setPinFault('UD22', 'WR', 'z'); z.write(0x1234, 0x00); z.clearFaults(); ok(z.read(0x1234) === 0x5A, 'Z80 WR disconnected: writes are lost');
  z.setPinFault('UD22', 'RESET', 0); ok(/reset/.test(z.held()) && z.cpu.step()[0].held, 'Z80 RESET stuck low: the processor is held in reset'); z.clearFaults(); ok(z.held() === null, 'and runs again once cleared');
  z.setNetFault('CAS', 0); z.setPinFault('UD18', 'CE', 1); ok(z.faultList().length === 2 && z.chipFaults('U8').join() === 'CAS: line held low', 'faults are listed as lines and as pins'); z.clearFaults(); }
// ---- the I/O chips: the two PIAs, the SIO and the disk controller ----
{ const q = new ctx.Osborne(new Uint8Array(0x2000).fill(0xA5)), out = (p, v) => q.output(p, v), inp = p => q.input(p);
  const bankSetup = () => { out(0x01, 0x00); out(0x00, 0xFF); out(0x01, 0x04); out(0x00, 0x81); };
  bankSetup(); ok(q.pa === 0x81, 'PIA UD12: port A drives the bank lines (ROM bank on, bank 1)');
  q.setNetFault('PRI1', 0); ok(q.pa === 0x80 && q.p1.f.PRI1 === 0, 'PRI1 line held low: the PIA\'s PA0 and the RAM board\'s PRI1 both see it');
  q.clearFaults(); ok(q.pa === 0x81, 'released: back to bank 1');
  q.setPinFault('UD12', 'PA7', 0); ok(!(q.pa & 0x80) && q.read(0x0100) !== 0xA5, 'PA7 stuck low: the ROM bank cannot be switched in'); q.clearFaults();
  q.setPinFault('UD12', 'E', 0); ok(inp(0x01) === 0xFF, 'PIA E stuck low: it is never clocked and never answers');
  out(0x01, 0x05); q.clearFaults(); ok(q.pia0.cra === 0x04, 'and a write to it is lost');
  q.setPinFault('UD12', 'D0', 0); ok(inp(0x01) === 0x04 && (out(0x01, 0x07), q.pia0.cra === 0x06), 'PIA D0 cut off and low: bit 0 of what it reads and writes is low'); q.clearFaults(); out(0x01, 0x04);
  q.setPinFault('UD12', 'R/W', 1); out(0x01, 0x3C); ok(q.pia0.cra === 0x04, 'PIA R/W stuck high: a write becomes a read and is lost'); q.clearFaults();
  q.setPinFault('UD12', 'CS2', 0); out(0x11, 0x05); ok(q.pia0.cra === 0x05 && q.pia1.cra === 0x05, 'PIA CS2 stuck low: it takes the writes meant for the other PIA too'); q.clearFaults(); out(0x01, 0x04); out(0x11, 0x00);
  q.setPinFault('UD12', 'RS0', 1); ok(inp(0x00) === 0x04, 'PIA RS0 stuck high: port 00h reads the control register'); q.clearFaults();
  out(0x03, 0x07); q.pia0.setCB1(0); q.pia0.setCB1(1); ok(q.intRequest(), 'VBLANK on UD12 CB1 raises IRQ*');
  q.setPinFault('UD12', 'IRQB', 'z'); ok(!q.intRequest(), 'UD12 IRQB cut off from IRQ*: the interrupt no longer reaches the Z80'); q.clearFaults();
  q.setNetFault('INT', 1); q.syncInt(); ok(!q.cpu.intLine, 'IRQ* held high: no interrupts'); q.clearFaults(); inp(0x02);
  q.setPinFault('UD12', 'CB1', 0); q.setPinFault('UD12', 'CB1', 1); ok(q.pia0.cb1 === 1 && (q.pia0.setCB1(0), q.pia0.cb1 === 1), 'UD12 CB1 at a level ignores VBLANK'); q.clearFaults();
  q.setPinFault('UD12', 'RESET', 'z'); out(0x01, 0x34); q.reset(); ok(q.pia0.cra === 0x34, 'PIA RESET cut off: the reset does not reach it'); q.clearFaults(); q.reset();
  q.setNetFault('RESET', 0); out(0x01, 0x04); ok(q.pia0.cra === 0 && /reset/.test(q.held()), 'RESET* held low: the Z80 and the PIAs stay in reset'); q.clearFaults();
  // disk controller
  out(0x0A, 0x05); ok(inp(0x0A) === 0x05, 'FD1793: the sector register reads back');
  q.setPinFault('UB17', 'A0', 0); out(0x0B, 0x07); ok(q.fdc.sector === 0x07, 'FDC A0 stuck low: a write to the data register lands in the sector register'); q.clearFaults();
  q.setPinFault('UB17', 'CS', 'z'); ok(inp(0x0A) === 0xFF, 'FDC CS disconnected: it never answers'); q.clearFaults();
  q.setPinFault('UB17', 'D2', 1); ok(inp(0x0A) === 0x07, 'FDC D2 cut off and high: bit 2 reads high'); q.clearFaults();
  q.setPinFault('UB17', 'TR00', 0); ok(inp(0x08) & 0x04, 'TR00* held low: the controller thinks the head is on track 0'); q.clearFaults();
  q.setPinFault('UB17', 'RDY', 0); out(0x08, 0xD0); out(0x08, 0x80); ok(!(inp(0x08) & 1) && inp(0x08) & 0x80, 'READY low: Read Sector is not run, and the status shows Not Ready'); q.clearFaults();
  q.setPinFault('UB17', 'STEP', 'z'); q.fdc.drive = q.drives[0]; q.drives[0].cyl = 5; out(0x08, 0xD0); q.fdc.track = 5; out(0x08, 0x58); q.fdc.advance(4e6); ok(q.drives[0].cyl === 5 && q.fdc.track === 6, 'FDC STEP disconnected: the track register counts but the head stays put'); q.clearFaults();
  q.setNetFault('FDCIRQ', 0); out(0x08, 0xD8); ok(q.fdc.intrq && q.pia1.cb1 === 0, 'FDC IRQ line held low: UD8 CB1 never sees the interrupt'); q.clearFaults();
  q.setPinFault('UB17', 'MR', 0); out(0x0A, 0x09); ok(q.fdc.sector === 0, 'FDC MR low: held in reset'); q.clearFaults();
  q.setPinFault('UD12', 'PB0', 1); ok(!q.fdc.dden, 'PB0 stuck high: the controller sees single density (DDEN* is the same line)'); q.clearFaults();
  // SIO
  out(0x0F, 0x02); out(0x0F, 0x40); out(0x0F, 0x02); ok(inp(0x0F) === 0x40, 'SIO: write register 2 (the vector) reads back through read register 2');
  q.setPinFault('UD4', 'CE', 'z'); out(0x0F, 0x02); ok(inp(0x0F) === 0xFF, 'SIO CE disconnected: it never answers'); q.clearFaults();
  q.setNetFault('M1', 0); ok(q.sio.held && inp(0x0D) === 0xFF, 'M1* held low: the SIO is kept in reset'); q.clearFaults();
  q.setPinFault('UD4', 'CLK', 'z'); ok(inp(0x0D) === 0xFF, 'SIO with no clock does nothing'); q.clearFaults();
  q.setPinFault('UD4', 'CTSA', 0); ok(q.sio.ch[0].cts === 0, 'SIO CTSA at a level: the channel sees it'); q.clearFaults();
  ok(!q.ioF && q.faultList().length === 0, 'all cleared'); }
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
