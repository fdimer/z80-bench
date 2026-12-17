// Osborne Executive: the display's data path as chips (OCC2 schematic, sheets 10 and 11), with pin faults.
//
// Each character clock a byte from the video RAM is latched in UA9 (74LS374) and its attribute nibble in UA6 (a
// 74LS374 used as two four-bit stages, one behind the other). UA9's Q0-Q6 are the font RAM's A4-A10; UC13 (74LS157)
// puts the scan line on A0-A3 (or the processor's address while it loads the fonts). The font byte is loaded into
// the shift register UA13 (74LS166) and leaves from QH, bit 7 first, as VIDEO. UA9's Q7, a character clock later in
// UE19 (74LS175), is INV VID. Then, on sheet 11:
//     U  = UNDERLINE and SCAN0 and SCAN3                 UE23 (74LS11), pins 9, 11, 10 -> 8     (scan line 9)
//     A  = U or VIDEO                                    UC19 (74LS32), pins 12, 13 -> 11
//     NB = not (BLINK and BLINK RATE)                    UE4  (74LS00), pins 10, 9 -> 8
//     B  = INV VID or NB                                 UC19, pins 9, 10 -> 8
//     C  = INV VID and NB                                UE21 (74LS08), pins 10, 9 -> 8
//     D  = A and B                                       UE21, pins 1, 2 -> 3
//     E  = D xor C                                       UF16 (74S86), pins 9, 10 -> 8
//     F  = E and CBLANK*                                 UF15 (74LS08), pins 2, 1 -> 3
// CBLANK* is HBLANK* and VBLANK* (UE21, pins 12, 13 -> 11) delayed by two character clocks in UE19. F goes through
// one half of UE22 (74LS74) on the dot clock; its Q* is the video line, low for a lit dot, and its clear input is the
// video enable latch (set by an output to port 1Ch, cleared by reset). The other half of UE22 takes HALF INTENSITY*
// and its Q* is DIM. So a blinking character goes dark in the blink phase, and a blinking reverse-video character
// shows un-reversed in it. (Reverse video does not depend on the alternate font attribute on this schematic.)
// The real-time clock is UE13 (74LS393): its first half counts vertical blanking, its 1QD clocks the second half,
// and 2QA is BLINK RATE. UF13 (74LS244) puts the eight bits on the data bus for port 18h.
//
// Pins are named as in the TTL data books; sections of a chip that these two sheets do not use are left out.
const OSB_VID_PARTS = {
  '74LS374': [[1, 'OE'], [2, 'Q0'], [3, 'D0'], [4, 'D1'], [5, 'Q1'], [6, 'Q2'], [7, 'D2'], [8, 'D3'], [9, 'Q3'], [10, 'GND', 'g'], [11, 'CLK'], [12, 'Q4'], [13, 'D4'], [14, 'D5'], [15, 'Q5'], [16, 'Q6'], [17, 'D6'], [18, 'D7'], [19, 'Q7'], [20, 'VCC', 'p']],
  '74LS157': [[1, 'S'], [2, '1A'], [3, '1B'], [4, '1Y'], [5, '2A'], [6, '2B'], [7, '2Y'], [8, 'GND', 'g'], [9, '3Y'], [10, '3B'], [11, '3A'], [12, '4Y'], [13, '4B'], [14, '4A'], [15, 'G'], [16, 'VCC', 'p']],
  '74LS166': [[1, 'SER'], [2, 'A'], [3, 'B'], [4, 'C'], [5, 'D'], [6, 'CLK INH'], [7, 'CLK'], [8, 'GND', 'g'], [9, 'CLR'], [10, 'E'], [11, 'F'], [12, 'G'], [13, 'QH'], [14, 'H'], [15, 'SH/LD'], [16, 'VCC', 'p']],
  '74LS175': [[1, 'CLR'], [2, '1Q'], [3, '1Q*', 'c'], [4, '1D'], [5, '2D'], [6, '2Q*', 'c'], [7, '2Q'], [8, 'GND', 'g'], [9, 'CLK'], [10, '3Q', 'c'], [11, '3Q*', 'c'], [12, '3D', 'c'], [13, '4D'], [14, '4Q*', 'c'], [15, '4Q'], [16, 'VCC', 'p']],
  '74LS74': [[1, '1CLR'], [2, '1D'], [3, '1CLK'], [4, '1PRE'], [5, '1Q', 'c'], [6, '1Q*'], [7, 'GND', 'g'], [8, '2Q*'], [9, '2Q', 'c'], [10, '2PRE'], [11, '2CLK'], [12, '2D'], [13, '2CLR'], [14, 'VCC', 'p']],
  '74LS11': [[1, '1A', 'c'], [2, '1B', 'c'], [3, '2A', 'c'], [4, '2B', 'c'], [5, '2C', 'c'], [6, '2Y', 'c'], [7, 'GND', 'g'], [8, '3Y'], [9, '3A'], [10, '3B'], [11, '3C'], [12, '1Y', 'c'], [13, '1C', 'c'], [14, 'VCC', 'p']],
  '74LS393': [[1, '1A'], [2, '1CLR'], [3, '1QA'], [4, '1QB'], [5, '1QC'], [6, '1QD'], [7, 'GND', 'g'], [8, '2QD'], [9, '2QC'], [10, '2QB'], [11, '2QA'], [12, '2CLR'], [13, '2A'], [14, 'VCC', 'p']],
  '74LS244': [[1, '1G'], [2, '1A1'], [3, '2Y4'], [4, '1A2'], [5, '2Y3'], [6, '1A3'], [7, '2Y2'], [8, '1A4'], [9, '2Y1'], [10, 'GND', 'g'], [11, '2A1'], [12, '1Y4'], [13, '2A2'], [14, '1Y3'], [15, '2A3'], [16, '1Y2'], [17, '2A4'], [18, '1Y1'], [19, '2G'], [20, 'VCC', 'p']]
};
// a quad two-input gate package with only some of its four gates on these sheets
const osbQuad = used => { const out = []; for (let g = 1; g <= 4; g++) { const k = used.includes(g) ? 'i' : 'c', p = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]][g - 1]; out.push([p[0], g + 'A', k], [p[1], g + 'B', k], [p[2], g + 'Y', k]); } out.push([7, 'GND', 'g'], [14, 'VCC', 'p']); return out.sort((a, b) => a[0] - b[0]); };
// [id, part, pin list key, what it does, where]
const OSB_VID_CHIPS = [
  ['UA9', '74LS374', null, 'character latch: the video RAM byte, held for one character', 'Q0-Q6 to the font RAMs\' A4-A10, Q7 to reverse video'],
  ['UA6', '74LS374', null, 'attribute latch, two stages of four bits', 'half intensity, underline, blink, alternate font'],
  ['UC13', '74LS157', null, 'font address multiplexer: the scan line, or the processor\'s ADR0-ADR3', 'the font RAMs\' A0-A3'],
  ['UA13', '74LS166', null, 'video shift register: one font byte out, bit 7 first', 'VIDEO'],
  ['UE19', '74LS175', null, 'reverse-video and blanking flip-flops', 'INV VID, CBLANK*'],
  ['UE23', '74LS11', null, 'underline gate (one of three)', 'UNDERLINE and SCAN0 and SCAN3'],
  ['UC19', '74LS32', [3, 4], 'OR gates (two of four)', 'underline or VIDEO; INV VID or not-blinking'],
  ['UE4', '74LS00', [3], 'blink gate (one of four)', 'BLINK and BLINK RATE'],
  ['UE21', '74LS08', [1, 3, 4], 'AND gates (three of four)', 'reverse video and blanking'],
  ['UF16', '74S86', [3], 'reverse-video XOR (one of four)', 'turns the dots over'],
  ['UF15', '74LS08', [1], 'blanking gate (one of four)', 'the dots and CBLANK*'],
  ['UE22', '74LS74', null, 'output flip-flops, on the dot clock', 'the video line and DIM'],
  ['UE13', '74LS393', null, 'real-time clock: counts vertical blanking', 'port 18h and BLINK RATE'],
  ['UF13', '74LS244', null, 'real-time clock buffer onto the data bus', 'port 18h']
];
for (const [, part, used] of OSB_VID_CHIPS) if (used && !OSB_VID_PARTS[part + ':' + used]) OSB_VID_PARTS[part + ':' + used] = osbQuad(used);
const OSB_VID_AL = new Set(['OE', 'G', 'CLR', '1CLR', '2CLR', '1PRE', '2PRE', '1G', '2G', '1Q*', '2Q*', '3Q*', '4Q*']);
// UA6's two stages, by pin name: [stage 1 D, stage 1 Q, stage 2 D, stage 2 Q, attribute RAM bit]
const OSB_UA6 = [['D3', 'Q3', 'D0', 'Q0', 7], ['D4', 'Q4', 'D7', 'Q7', 6], ['D2', 'Q2', 'D1', 'Q1', 5], ['D6', 'Q6', 'D5', 'Q5', 4]];      // half intensity*, underline, blink, alternate font
const OSB_SR_IN = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];      // UA13's parallel inputs: font data D0-D7
// UE13's outputs, low bit first, and the UF13 input and output each one meets
const OSB_RTC = [['1QA', '1A1', '1Y1'], ['1QB', '1A2', '1Y2'], ['1QC', '1A3', '1Y3'], ['1QD', '1A4', '1Y4'], ['2QA', '2A1', '2Y1'], ['2QB', '2A2', '2Y2'], ['2QC', '2A3', '2Y3'], ['2QD', '2A4', '2Y4']];

const OSB_VIDEO = {
  vidBuild(pinouts) {
    this.vc = {};
    for (const [id, part, used, what, range] of OSB_VID_CHIPS) {
      const key = used ? part + ':' + used : part;
      pinouts[key] = OSB_VID_PARTS[key].map(([n, nm, k]) => [n, nm, k || 'i']);
      const c = new BoardChip(id, key, what, range, { label: id, vid: true, ttl: part }); this.vc[id] = c; this.chips.push(c);
    }
    this.vidChips = Object.values(this.vc); this.vf = false;
  },
  // the lines between these chips, and to the RAMs and the data bus
  vidNets(N) {
    const L = (k, label, d, pins) => { N[k] = { label, d, pins }; };
    for (let n = 0; n < 8; n++) L('VMD' + n, `video data line VMD${n} (character RAMs to the character latch)`, -1, [['UC3', 'D' + n], ['UC6', 'D' + n], ['UA9', 'D' + n]]);
    OSB_UA6.forEach(([d1, q1, d2, q2, bit], i) => {
      L('VMA' + bit, `video data line VMD${'FEDC'[i]} (attribute RAMs to the attribute latch)`, -1, [['UA3', 'D' + bit], ['UA4', 'D' + bit], ['UA6', d1]]);
      L('UA6S' + i, 'UA6, first stage to second stage', 0, [['UA6', q1], ['UA6', d2]]);
    });
    for (let n = 0; n < 4; n++) L('FA' + n, `font RAM address line A${n}`, 0, [['UC13', (n + 1) + 'Y'], ['UB12', 'A' + n], ['UA11', 'A' + n]]);
    for (let n = 0; n < 7; n++) L('FA' + (n + 4), `font RAM address line A${n + 4} (bit ${n} of the character)`, 0, [['UA9', 'Q' + n], ['UB12', 'A' + (n + 4)], ['UA11', 'A' + (n + 4)]]);
    for (let n = 0; n < 8; n++) L('FD' + n, `font data line ${n}`, -1, [['UB12', 'D' + n], ['UA11', 'D' + n], ['UA13', OSB_SR_IN[n]]]);
    L('VCH7', 'bit 7 of the character, to the reverse-video flip-flop', 0, [['UA9', 'Q7'], ['UE19', '2D']]);
    L('INVVID', 'INV VID', 0, [['UE19', '2Q'], ['UC19', '3A'], ['UE21', '3B']]);
    L('HALF', 'HALF INTENSITY*', 0, [['UA6', 'Q0'], ['UE22', '1D']]);
    L('ULINE', 'UNDERLINE', 0, [['UA6', 'Q7'], ['UE23', '3A']]);
    L('BLINK', 'BLINK', 0, [['UA6', 'Q1'], ['UE4', '3B']]);
    L('SCAN0', 'SCAN0', -1, [['UC13', '1B'], ['UE23', '3C']]);
    L('SCAN3', 'SCAN3', -1, [['UC13', '4B'], ['UE23', '3B']]);
    L('VIDEO', 'VIDEO (the shift register\'s output)', 0, [['UA13', 'QH'], ['UC19', '4B']]);
    L('VU', 'the underline gate\'s output', 0, [['UE23', '3Y'], ['UC19', '4A']]);
    L('VA', 'VIDEO or underline', 0, [['UC19', '4Y'], ['UE21', '1A']]);
    L('VNB', 'not blinking now', 0, [['UE4', '3Y'], ['UC19', '3B'], ['UE21', '3A']]);
    L('VB', 'INV VID or not blinking', 0, [['UC19', '3Y'], ['UE21', '1B']]);
    L('VC', 'INV VID and not blinking', 0, [['UE21', '3Y'], ['UF16', '3B']]);
    L('VD', 'the dots before reverse video', 0, [['UE21', '1Y'], ['UF16', '3A']]);
    L('VE', 'the dots after reverse video', 0, [['UF16', '3Y'], ['UF15', '1B']]);
    L('VF', 'the dots after blanking', 0, [['UF15', '1Y'], ['UE22', '2D']]);
    L('CB0', 'HBLANK* and VBLANK*', 0, [['UE21', '4Y'], ['UE19', '1D']]);
    L('CB1', 'blanking, one character late', 0, [['UE19', '1Q'], ['UE19', '4D']]);
    L('CBLANK', 'CBLANK*', 0, [['UE19', '4Q'], ['UF15', '1A']]);
    L('CHARCLK', 'CHAR CLK*', -1, [['UA9', 'CLK'], ['UA6', 'CLK'], ['UE19', 'CLK']]);
    L('DOTCLK', 'DOT CLK', -1, [['UA13', 'CLK'], ['UE22', '1CLK'], ['UE22', '2CLK']]);
    L('VBLK', 'VBLANK*', -1, [['UE21', '4B'], ['UE13', '1A']]);
    OSB_RTC.forEach(([q, a], i) => L('RTC' + i, i === 4 ? 'real-time clock bit 4 (BLINK RATE)' : i === 3 ? 'real-time clock bit 3 (it clocks the second half)' : `real-time clock bit ${i}`, 0, [['UE13', q], ['UF13', a], ...(i === 4 ? [['UE4', '3A']] : i === 3 ? [['UE13', '2A']] : [])]));
    L('RTCSEL', 'RTC SEL* (port 18h)', -1, [['UF13', '1G'], ['UF13', '2G']]);
    for (let n = 0; n < 8; n++) N['D' + n].pins.push(['UF13', OSB_RTC[n][2]]);
  },
  // faults changed
  vidRefault() {
    this.vf = this.vidChips.some(c => c.faulty);
    this.vfRtc = this.vc.UE13.faulty || this.vc.UF13.faulty;
    this.vTab = null;
  },
  // the level a pin sees: its fault's, or what the circuit gives it
  vp(id, pin, nat) { const L = this.vc[id].lv; return pin in L ? L[pin] : nat; },
  // ---- the real-time clock ----
  // one vertical blanking: the first half counts unless its clock or clear is stuck; the second half counts when 1QD falls
  rtcTick() {
    if (!this.vfRtc) { this.rtc = (this.rtc + 1) & 0xFF; return; }
    const L = this.vc.UE13.lv; let lo = this.rtc & 15, hi = this.rtc >> 4;
    const d0 = this.rtcQ(3);
    if (L['1CLR'] === 1) lo = 0; else if (!('1A' in L)) lo = (lo + 1) & 15;
    this.rtc = hi << 4 | lo;
    const d1 = this.rtcQ(3);
    if (L['2CLR'] === 1) hi = 0; else if (!('2A' in L) && d0 === 1 && d1 === 0) hi = (hi + 1) & 15;      // (2A cut off or held: no clock for the second half)
    this.rtc = hi << 4 | lo;
  },
  rtcQ(i) { return this.vp('UE13', OSB_RTC[i][0], this.vc.UE13.lv[i < 4 ? '1CLR' : '2CLR'] === 1 ? 0 : (this.rtc >> i) & 1); },
  // what port 18h reads: each bit through UE13's output pin, UF13's input and output; the buffer off (G high) floats high
  rtcRead() {
    if (!this.vfRtc) return this.rtc;
    let v = 0;
    for (let i = 0; i < 8; i++) { const [, a, y] = OSB_RTC[i], g = this.vp('UF13', i < 4 ? '1G' : '2G', 0); v |= this.vp('UF13', y, g ? 1 : this.vp('UF13', a, this.rtcQ(i))) << i; }
    return v;
  },
  blinkRate() { return this.vfRtc ? this.rtcQ(4) : (this.rtc >> 4) & 1; },
  // ---- one character cell through the latches: o is its place in the video RAM, scan its scan line (0-9) ----
  // returns the font byte at the shift register's inputs and the attribute signals; rec, if given, collects pin levels
  vidCell(o, scan, rec) {
    const ch = this.chips, hi = o >> 11, vp = (id, pin, nat) => { const v = this.vp(id, pin, nat); if (rec) rec[id + '.' + pin] = v; return v; };
    const raw = ch[2 + hi].rd(o, true), att = ch[4 + hi].rd(o, true);
    // UA9: a stuck clock leaves it holding one byte (taken here as the first cell's); OE high and its outputs float
    const A9 = this.vc.UA9.lv, src9 = 'CLK' in A9 ? this.chips[2].rd(0, true) : raw, oe9 = vp('UA9', 'OE', 0); vp('UA9', 'CLK', 0);
    let code = 0, q7 = 0;
    for (let b = 0; b < 8; b++) { const d = vp('UA9', 'D' + b, (src9 >> b) & 1), q = vp('UA9', 'Q' + b, oe9 ? 1 : d); if (b < 7) code |= q << b; else q7 = q; }
    // UA6
    const A6 = this.vc.UA6.lv, src6 = 'CLK' in A6 ? this.chips[4].rd(0, true) : att, oe6 = vp('UA6', 'OE', 0), sig = []; vp('UA6', 'CLK', 0);
    for (const [d1, q1, d2, q2, bit] of OSB_UA6) { const a = vp('UA6', d1, (src6 >> bit) & 1), b = vp('UA6', q1, oe6 ? 1 : a), c = vp('UA6', d2, b); sig.push(vp('UA6', q2, oe6 ? 1 : c)); }
    const [halfN, uline, blink, alt] = sig;
    // UC13: S high passes the scan line (B), low the processor's address (A: taken as 0 here); G high forces the outputs low
    const s = vp('UC13', 'S', 1), g = vp('UC13', 'G', 0); let fa = 0;
    for (let n = 0; n < 4; n++) { const a = vp('UC13', (n + 1) + 'A', 0), b = vp('UC13', (n + 1) + 'B', (scan >> n) & 1); fa |= vp('UC13', (n + 1) + 'Y', g ? 0 : s ? b : a) << n; }
    // the font RAM the attribute picks (its own pin faults apply inside rd)
    const fb = ch[alt ? 7 : 6].rd((code << 4) | fa, true);
    let sr = 0; for (let b = 0; b < 8; b++) sr |= vp('UA13', OSB_SR_IN[b], (fb >> b) & 1) << b;
    // UE19: reverse video, a character clock later (a stuck clock holds it; CLR low clears it)
    const E19 = this.vc.UE19.lv, clr = vp('UE19', 'CLR', 1), d2 = vp('UE19', '2D', q7); vp('UE19', 'CLK', 0);
    const inv = vp('UE19', '2Q', clr === 0 ? 0 : 'CLK' in E19 ? 0 : d2);
    return { sr, halfN, uline, blink, alt, inv, code, fa };
  },
  // the shift register's output for dot x (0 the leftmost) of a font byte
  vidShift(sr, x, rec) {
    const vp = (id, pin, nat) => { const v = this.vp(id, pin, nat); if (rec) rec[id + '.' + pin] = v; return v; };
    const L = this.vc.UA13.lv, clr = vp('UA13', 'CLR', 1), ld = vp('UA13', 'SH/LD', x === 0 ? 0 : 1), inh = vp('UA13', 'CLK INH', 0), ser = vp('UA13', 'SER', 0); vp('UA13', 'CLK', x & 1);
    let q;
    if (clr === 0) q = 0;
    else if ('CLK' in L || inh === 1) q = 0;                          // no clock: it holds whatever it had (taken as 0)
    else if ('SH/LD' in L) q = ld === 0 ? (sr >> 7) & 1 : ser;        // held low it loads on every dot, so H shows all the time; held high it never loads
    else q = (sr >> (7 - x)) & 1;
    return vp('UA13', 'QH', q);
  },
  // the gates of sheet 11 for one dot; vis is HBLANK* and VBLANK* (1 inside the picture)
  vidGates(video, uline, scan, inv, blink, rate, vis, rec) {
    const vp = (id, pin, nat) => { const v = this.vp(id, pin, nat); if (rec) rec[id + '.' + pin] = v; return v; };
    const U = vp('UE23', '3Y', vp('UE23', '3A', uline) & vp('UE23', '3C', scan & 1) & vp('UE23', '3B', (scan >> 3) & 1));
    const A = vp('UC19', '4Y', vp('UC19', '4A', U) | vp('UC19', '4B', video));
    const NB = vp('UE4', '3Y', (vp('UE4', '3B', blink) & vp('UE4', '3A', rate)) ^ 1);
    const B = vp('UC19', '3Y', vp('UC19', '3A', inv) | vp('UC19', '3B', NB));
    const C = vp('UE21', '3Y', vp('UE21', '3B', inv) & vp('UE21', '3A', NB));
    const D = vp('UE21', '1Y', vp('UE21', '1A', A) & vp('UE21', '1B', B));
    const E = vp('UF16', '3Y', vp('UF16', '3A', D) ^ vp('UF16', '3B', C));
    const E19 = this.vc.UE19.lv, clr = this.vp('UE19', 'CLR', 1), stuck = 'CLK' in E19;
    const c0 = vp('UE21', '4Y', vp('UE21', '4A', vis) & vp('UE21', '4B', vis));
    const c1 = vp('UE19', '1Q', clr === 0 || stuck ? 0 : vp('UE19', '1D', c0));
    const cb = vp('UE19', '4Q', clr === 0 || stuck ? 0 : vp('UE19', '4D', c1));
    return vp('UF15', '1Y', vp('UF15', '1B', E) & vp('UF15', '1A', cb));
  },
  // the output flip-flops: returns 0 dark, 1 dim, 2 bright
  vidOut(F, halfN, rec) {
    const vp = (id, pin, nat) => { const v = this.vp(id, pin, nat); if (rec) rec[id + '.' + pin] = v; return v; };
    const L = this.vc.UE22.lv, ff = (n, d, clrNat) => { const D = vp('UE22', n + 'D', d), clr = vp('UE22', n + 'CLR', clrNat), pre = vp('UE22', n + 'PRE', 1); vp('UE22', n + 'CLK', 0);
      return vp('UE22', n + 'Q*', clr === 0 && pre === 0 ? 1 : clr === 0 ? 1 : pre === 0 ? 0 : (n + 'CLK') in L ? 1 : D ^ 1); };
    const videoN = ff(2, F, this.vidEna ? 1 : 0), dim = ff(1, halfN, 1);
    return videoN === 0 ? (dim ? 1 : 2) : 0;
  },
  // ---- the picture with faults on these chips: the same result as renderFrame, the long way ----
  renderFrameF(px) {
    const rate = this.blinkRate();
    // the gates as a table over (video, underline, reverse, blink) for each scan line, worked out once per frame
    for (let y = 0; y < OSB.ROWS * OSB.CELL_H; y++) {
      const row = (y / OSB.CELL_H) | 0, scan = y % OSB.CELL_H, base = row * OSB.ROW_STRIDE;
      const tab = new Uint8Array(16); for (let k = 0; k < 16; k++) tab[k] = this.vidGates(k & 1, (k >> 1) & 1, scan, (k >> 2) & 1, (k >> 3) & 1, rate, 1);
      for (let x = 0; x < OSB.COLS; x++) {
        const c = this.vidCell(base + x, scan), k = c.uline << 1 | c.inv << 2 | c.blink << 3, po = y * 640 + x * 8;
        const on = this.vidOut(1, c.halfN), off = this.vidOut(0, c.halfN);
        for (let b = 0; b < 8; b++) px[po + b] = tab[k | this.vidShift(c.sr, b)] ? on : off;
      }
    }
  },
  // every modelled pin's level at one point of the picture (for the live pin display)
  vidProbe(o, scan, x, vis) {
    const rec = {}, c = this.vidCell(o, scan, rec), v = this.vidShift(c.sr, x, rec), rate = this.blinkRate();
    this.vidOut(this.vidGates(v, c.uline, scan, c.inv, c.blink, rate, vis ? 1 : 0, rec), c.halfN, rec);
    const L = this.vc.UE13.lv, U = this.vc.UF13;
    rec['UE13.1A'] = this.vp('UE13', '1A', this.vblank ? 0 : 1); rec['UE13.1CLR'] = this.vp('UE13', '1CLR', 0); rec['UE13.2CLR'] = this.vp('UE13', '2CLR', 0);
    OSB_RTC.forEach(([q, a], i) => { const lv = this.vfRtc ? this.rtcQ(i) : (this.rtc >> i) & 1; rec['UE13.' + q] = lv; rec['UF13.' + a] = this.vp('UF13', a, lv); });
    rec['UE13.2A'] = this.vp('UE13', '2A', rec['UE13.1QD']);
    return rec;
  }
};
if (typeof module !== 'undefined') module.exports = { OSB_VIDEO, OSB_VID_CHIPS, OSB_VID_PARTS, OSB_VID_AL };
