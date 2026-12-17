// The display's chips (osbvideo.js): the plain renderer against the pin-by-pin one, the gates of sheet 11, faults, the clock, the speaker.
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'm6821.js', 'z80sio.js', 'i8253.js', 'wd1793.js', 'memchips.js', 'osbvideo.js', 'osbieee.js', 'osborne.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.X = { Osborne, OSB, OSB_VID_CHIPS, OSB_PINOUTS }', ctx);
const { Osborne, OSB, OSB_VID_CHIPS, OSB_PINOUTS } = ctx.X;
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FAIL ') + s); if (!c) fails++; };
const m = new Osborne(new Uint8Array(0x2000)); m.clearFaults(); m.vidEna = true;
// a screen with every attribute combination, and both fonts filled with patterns
let r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) >>> 0) >> 16 & 0xFF;
for (let i = 0; i < m.font.length; i++) m.font[i] = rnd();
for (let i = 0; i < m.vchar.length; i++) { m.vchar[i] = rnd(); m.vattr[i] = rnd() & 0xF0; }
const W = 640, H = OSB.ROWS * OSB.CELL_H, frame = () => { const p = new Uint8Array(W * H); m.renderFrame(p); return p; };
const same = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
// 1. every chip has a pin list with the right number of pins, and every line's pins exist
{ let bad = [];
  for (const [id, part] of OSB_VID_CHIPS) { const c = m.chipById[id], P = OSB_PINOUTS[c.part], n = /374|244/.test(part) ? 20 : /157|166|175/.test(part) ? 16 : 14;
    if (!P || P.length !== n || new Set(P.map(p => p[0])).size !== n) bad.push(id); }
  ok(bad.length === 0, 'fourteen chips, each with a full pin list' + (bad.length ? ': ' + bad : ''));
  const N = m.nets(); bad = [];
  for (const k in N) for (const [id, pin] of N[k].pins) { const c = m.chipById[id]; if (!c) { bad.push(k + ':' + id); continue; } const P = OSB_PINOUTS[c.part] || ctx.X.OSB_PINOUTS[c.part]; if (P && !P.some(p => p[1] === pin) && c.vid) bad.push(k + ':' + id + '.' + pin); }
  ok(bad.length === 0, 'every line ends on pins that exist' + (bad.length ? ': ' + bad.slice(0, 6) : '')); }
// 2. the two renderers agree in both blink phases
for (const rtc of [0x00, 0x10]) { m.rtc = rtc; const a = frame(); m.vf = true; const b = frame(); m.vf = false; ok(same(a, b), `plain and pin-by-pin pictures agree, blink phase ${rtc >> 4}`); }
// 3. the rules of sheet 11 on single cells
{ const cell = (ch, at, rtc, line) => { m.vchar[0] = ch; m.vattr[0] = at; m.rtc = rtc; const p = frame(); let v = 0; for (let b = 0; b < 8; b++) v = v << 1 | (p[line * W + b] ? 1 : 0); return v; };
  m.font[0x41 * 16 + 2] = 0x3C; m.font[0x41 * 16 + 9] = 0x00; m.font[0x800 + 0x41 * 16 + 2] = 0x18;
  ok(cell(0x41, 0x80, 0, 2) === 0x3C, 'a character shows its font byte');
  ok(cell(0xC1, 0x80, 0, 2) === 0xC3, 'bit 7 of the character reverses it');
  ok(cell(0xC1, 0x90, 0, 2) === 0xE7, 'and still does with the alternate font (INV VID does not depend on it)');
  ok(cell(0x41, 0xC0, 0, 9) === 0xFF && cell(0x41, 0xC0, 0, 8) !== 0xFF, 'underline lights scan line 9 only');
  ok(cell(0xC1, 0xC0, 0, 9) === 0x00, 'underline on a reversed character is dark');
  ok(cell(0x41, 0xA0, 0x10, 2) === 0x00 && cell(0x41, 0xA0, 0x00, 2) === 0x3C, 'a blinking character goes dark in the blink phase');
  ok(cell(0xC1, 0xA0, 0x10, 2) === 0x3C && cell(0xC1, 0xA0, 0x00, 2) === 0xC3, 'a blinking reversed character shows un-reversed in the blink phase');
  m.vchar[0] = 0x41; m.vattr[0] = 0x00; let p = frame(); ok(p[2 * W + 2] === 1, 'half intensity: attribute bit 7 clear gives a dim dot');
  m.vattr[0] = 0x80; p = frame(); ok(p[2 * W + 2] === 2, 'and set gives a bright one'); }
// 4. faults
m.rtc = 0; for (let i = 0; i < m.vchar.length; i++) { m.vchar[i] = 0x41; m.vattr[i] = 0x80; }
const ref = frame(), lit = p => { let n = 0; for (const v of p) if (v) n++; return n; };
const withF = (id, pin, v, f) => { m.setPinFault(id, pin, v); const p = frame(); m.setPinFault(id, pin, null); return f(p); };
ok(withF('UA13', 'QH', 0, p => lit(p) === 0), 'UA13 QH stuck low: a dark screen');
ok(withF('UA13', 'QH', 1, p => lit(p) === p.length), 'UA13 QH stuck high: a lit screen');
ok(withF('UF16', '3B', 1, p => p.every((v, i) => !!v !== !!ref[i])), 'UF16 pin 10 high: the whole picture reversed');
ok(withF('UE22', '2CLR', 0, p => lit(p) === 0), 'UE22 clear held low: no video (as with the display switched off)');
ok(withF('UE22', '1D', 0, p => p.every((v, i) => v === (ref[i] ? 1 : 0))), 'UE22 1D low: everything dim');
ok(withF('UF15', '1A', 0, p => lit(p) === 0), 'UF15 pin 1 (CBLANK*) low: blanked all the time');
m.font[0x40 * 16 + 2] = 0x81; ok(withF('UA9', 'Q0', 0, q => !!(q[2 * W] && q[2 * W + 7] && !q[2 * W + 2])), 'UA9 Q0 low: every A shows as @ (character 40h)');
ok(withF('UA9', 'D7', 1, p => p.every((v, i) => !!v !== !!ref[i])), 'UA9 D7 high: every character reversed');
ok(withF('UC13', '1Y', 0, p => { for (let x = 0; x < 8; x++) if (p[3 * W + x] !== p[2 * W + x]) return false; return true; }), 'UC13 1Y low: odd scan lines repeat the even ones');
ok(withF('UE23', '3A', 1, p => { for (let x = 0; x < 8; x++) if (!p[9 * W + x]) return false; return !same(p, ref); }), 'UE23 pin 9 high: every character underlined');
ok(withF('UA6', 'Q5', 1, p => !same(p, ref)), 'UA6 Q5 high: the alternate font everywhere');
m.setNetFault('VIDEO', 1); ok(lit(frame()) === W * H, 'the VIDEO line held high: a lit screen'); m.setNetFault('VIDEO', null);
m.setNetFault('FD0', 0); { const p = frame(); let on = false; for (let i = 7; i < p.length; i += 8) if (p[i]) on = true; ok(!on, 'font data line 0 held low: the right-hand dot of every cell is dark'); } m.setNetFault('FD0', null);
ok(same(frame(), ref) && !m.vf, 'faults cleared: the picture is back');
// 5. the real-time clock
m.rtc = 0; for (let i = 0; i < 17; i++) m.rtcTick(); ok(m.rtc === 17 && m.rtcRead() === 17, 'the clock counts vertical blankings');
m.setPinFault('UF13', '1Y1', 0); ok(m.rtcRead() === 16, 'UF13 1Y1 low: port 18h reads bit 0 as 0'); m.setPinFault('UF13', '1Y1', null);
m.setPinFault('UF13', '2G', 1); ok(m.rtcRead() === 0xF1, 'UF13 2G high: the top four bits float high'); m.setPinFault('UF13', '2G', null);
m.setPinFault('UE13', '2A', 'z'); m.rtc = 0; for (let i = 0; i < 40; i++) m.rtcTick(); ok(m.rtc === 8 && m.blinkRate() === 0, 'UE13 2A disconnected: the second half stops, so nothing blinks'); m.setPinFault('UE13', '2A', null);
m.setPinFault('UE13', '1QD', 1); m.rtc = 0; for (let i = 0; i < 40; i++) m.rtcTick(); ok((m.rtc >> 4) === 0 && (m.rtcRead() & 8) === 8, 'UE13 1QD stuck high: the second half gets no clock and bit 3 reads 1'); m.setPinFault('UE13', '1QD', null);
m.setPinFault('UE13', '1A', 0); m.rtc = 5; m.rtcTick(); ok(m.rtc === 5, 'UE13 1A held: the clock stops'); m.setPinFault('UE13', '1A', null);
m.rtc = 0x10; m.vchar[0] = 0x41; m.vattr[0] = 0xA0; ok(!frame()[2 * W + 2], 'blink phase'); m.setPinFault('UE4', '3A', 0); ok(!!frame()[2 * W + 2], 'UE4 pin 9 (BLINK RATE) low: blinking characters stay on'); m.setPinFault('UE4', '3A', null);
// 6. the probe gives a level for every pin that is not power or unused
{ const rec = m.vidProbe(0, 2, 2, true); const miss = [];
  for (const [id] of OSB_VID_CHIPS) for (const [, nm, k] of OSB_PINOUTS[m.chipById[id].part]) if (k === 'i' && !((id + '.' + nm) in rec) && !/^UF13\.(1G|2G|.Y.)$/.test(id + '.' + nm)) miss.push(id + '.' + nm);
  ok(miss.length === 0, 'the probe covers every pin' + (miss.length ? ': missing ' + miss.join(' ') : '')); }
// 7. the speaker: PB3 of the system PIA, edges counted and put in the sound buffer
{ const s = new Osborne(new Uint8Array(0x2000)); s.audioRate = 8000; s.audioT = s.now;
  ok(s.speaker === 1 && s.spkEdges === 0, 'speaker: at rest');
  s.pia0.onPB(0x00); ok(s.spkEdges === 1 && s.speaker === 0, 'PB3 falling is one edge'); s.pia0.onPB(0x00); ok(s.spkEdges === 1, 'no change, no edge');
  s.now += OSB.CPU_HZ / 100; s.pia0.onPB(0x08); s.now += OSB.CPU_HZ / 100; s.audioSync();
  let lo = 0, hi = 0; for (let i = 0; i < s.aw; i++) (s.abuf[i] > 0 ? hi++ : lo++);
  ok(Math.abs(s.aw - 160) <= 2 && Math.abs(lo - hi) <= 4, `10 ms low then 10 ms high at 8 kHz: ${s.aw} samples, ${lo} one way and ${hi} the other`); }
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
