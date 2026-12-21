// ---- Osborne Executive: oscillator, CPU, memory and I/O timing (schematic 1K00035 rev 10, sheet 2) ----
// A stand-alone, event-driven simulation of the chips on sheet 2, driven by a pin-level Z80 that runs a real
// program, with a behavioural 4164 on the RAM board. Times are in nanoseconds. Every chip output is a named net
// whose changes are recorded, so a logic analyser can draw any of them.
//
// Delays are typical datasheet values: 74S gates 3 ns, 74S flip-flops 6 ns, 74LS gates 10 ns, 74LS flip-flops 20 ns.
// The Z80A's own output delays (address, MREQ*, RD*, ...) are typical figures for a 4 MHz part.

const TPD = { S: 3, SFF: 6, LS: 10, LSFF: 20 };
const OSC_HZ = 23961600, OSC_T = 1e9 / OSC_HZ;          // X1 K1114A, 23.9616 MHz: a period of 41.73 ns

class Sim {
  constructor() {
    this.t = 0; this.nets = {}; this.q = []; this.seq = 0; this.watch = {}; this.stuck = {};
  }
  net(name, v = 0, info) {
    if (!this.nets[name]) this.nets[name] = { name, v, tr: [[0, v]], pend: 0, info: info || null };
    else if (info) this.nets[name].info = info;
    return this.nets[name];
  }
  val(name) { return this.nets[name].v; }
  // schedule a change (inertial: a later request for the same net replaces an earlier one that has not happened yet)
  set(name, v, delay = 0) {
    const n = this.nets[name] || this.net(name, 0);
    const id = ++this.seq; n.pend = id;
    this.q.push({ t: this.t + delay, id, n, v }); this.dirty = true;
  }
  on(name, fn) { (this.watch[name] = this.watch[name] || []).push(fn); }
  after(delay, fn) { this.q.push({ t: this.t + delay, id: ++this.seq, fn }); this.dirty = true; }
  // a chip: when any input changes, work out the outputs and schedule them after the chip's delay
  chip(inputs, fn) { for (const i of inputs) this.on(i, fn); fn(); }
  run(until) {
    for (;;) {
      if (this.dirty) { this.q.sort((a, b) => a.t - b.t || a.id - b.id); this.dirty = false; }
      const e = this.q[0];
      if (!e || e.t > until) break;
      this.q.shift(); this.t = e.t;
      if (e.fn) { e.fn(); continue; }
      const n = e.n;
      if (n.pend !== e.id) continue;                    // superseded
      const v = n.name in this.stuck ? this.stuck[n.name] : e.v;
      if (v === n.v) continue;
      n.v = v; n.tr.push([this.t, v]);
      const w = this.watch[n.name];
      if (w) for (const f of w) f(n.name, v);
    }
    this.t = until;
  }
}

// ---- gates and flip-flops ----
function gate(sim, out, ins, f, tpd) { sim.net(out, 0); for (const i of ins) sim.net(i); sim.chip(ins, () => sim.set(out, f(...ins.map(i => sim.val(i))) ? 1 : 0, tpd)); }
const NOT = a => !a, NAND = (...a) => !a.every(Boolean), NOR = (...a) => !a.some(Boolean), AND = (...a) => a.every(Boolean);

// one half of a 7474: D, clock (rising edge), S* and R* (active low, asynchronous), outputs Q and Q*.
// fault 'early': the output does not wait for the clock. As soon as S* is released it follows D (what UB24 pin 9 did).
function dff(sim, o, tpd, fault) {
  const { d, ck, s, r, q, qn } = o;
  for (const n of [d, ck, s, r]) if (n) sim.net(n, 1);
  sim.net(q, 1); sim.net(qn, 0);
  const S = () => (s ? sim.val(s) : 1), R = () => (r ? sim.val(r) : 1);
  const out = v => { sim.set(q, v, tpd); sim.set(qn, v ? 0 : 1, tpd); };
  const asyn = () => {
    if (!S() && !R()) { sim.set(q, 1, tpd); sim.set(qn, 1, tpd); return true; }
    if (!S()) { out(1); return true; }
    if (!R()) { out(0); return true; }
    return false;
  };
  if (s) sim.on(s, () => { if (!asyn() && fault === 'early') out(sim.val(d)); });
  if (r) sim.on(r, asyn);
  sim.on(ck, (n, v) => { if (v && !asyn()) out(sim.val(d)); });
  if (fault === 'early') sim.on(d, () => { if (S() && R()) out(sim.val(d)); });
  asyn();
}

// ---- the Z80A at pin level: it walks the machine cycles that the real core produced ----
// cycle kinds from z80core.js: M1 (opcode fetch + refresh), MR, MW, IR, IW, ID (internal T states)
const ZD = { addr: 60, m1: 55, mreq: 50, rd: 50, wr: 50, iorq: 55, rfsh: 70 };   // typical output delays after the clock edge
class Z80Pins {
  constructor(sim, cycles, clk) {
    this.sim = sim; this.cycles = cycles; this.ci = 0; this.ts = 0; this.marks = []; this.addr = 0;
    for (const n of ['MREQ*', 'RD*', 'WR*', 'IORQ*', 'M1*', 'RFSH*']) sim.net(n, 1, { chip: 'UD22', pin: { 'MREQ*': 19, 'RD*': 21, 'WR*': 22, 'IORQ*': 20, 'M1*': 27, 'RFSH*': 28 }[n] });
    for (const n of ['ADR15', 'ADR14', 'ADR13']) sim.net(n, 0, { chip: 'UD22', pin: { ADR15: 5, ADR14: 4, ADR13: 3 }[n] });
    sim.net('WAIT*', 1);
    this.cur = null; this.wait = false;
    sim.on(clk, (n, v) => (v ? this.rise() : this.fall()));
  }
  setAddr(a) { this.addr = a & 0xFFFF; const s = this.sim; s.set('ADR15', (a >> 15) & 1, ZD.addr); s.set('ADR14', (a >> 14) & 1, ZD.addr); s.set('ADR13', (a >> 13) & 1, ZD.addr); }
  next() {
    const c = this.cycles[this.ci++ % this.cycles.length];
    this.cur = c; this.ts = 1; this.tw = 0;
    this.len = c.k === 'M1' ? 4 : c.k === 'ID' ? c.n : c.k === 'IR' || c.k === 'IW' ? 3 : 3;
    this.marks.push({ t: this.sim.t, k: c.k, a: c.a, d: c.d });
  }
  rise() {
    const s = this.sim;
    if (!this.cur || this.ts > this.len) this.next(); else if (this.inWait) { /* a wait state: nothing changes */ }
    const c = this.cur, T = this.ts, k = c.k;
    if (this.inWait) return;
    if (k === 'M1') {
      if (T === 1) { s.set('RFSH*', 1, ZD.rfsh); this.setAddr(c.a); s.set('M1*', 0, ZD.m1); }
      if (T === 3) { s.set('MREQ*', 1, ZD.mreq); s.set('RD*', 1, ZD.rd); s.set('M1*', 1, ZD.m1); this.setAddr(c.rf); s.set('RFSH*', 0, ZD.rfsh); }
    } else if (k === 'MR' || k === 'MW') {
      if (T === 1) { s.set('RFSH*', 1, ZD.rfsh); this.setAddr(c.a); }
    } else if (k === 'IR' || k === 'IW') {
      if (T === 1) { s.set('RFSH*', 1, ZD.rfsh); this.setAddr(c.a); }
      if (T === 2) { s.set('IORQ*', 0, ZD.iorq); s.set(k === 'IR' ? 'RD*' : 'WR*', 0, ZD.rd); }
    } else if (T === 1) s.set('RFSH*', 1, ZD.rfsh);
  }
  fall() {
    const s = this.sim, c = this.cur; if (!c) return;
    const T = this.ts, k = c.k;
    if (k === 'M1') {
      if (T === 1) { s.set('MREQ*', 0, ZD.mreq); s.set('RD*', 0, ZD.rd); }
      if (T === 3) s.set('MREQ*', 0, ZD.mreq);
      if (T === 4) s.set('MREQ*', 1, ZD.mreq);
    } else if (k === 'MR') {
      if (T === 1) { s.set('MREQ*', 0, ZD.mreq); s.set('RD*', 0, ZD.rd); }
      if (T === 3) { s.set('MREQ*', 1, ZD.mreq); s.set('RD*', 1, ZD.rd); }
    } else if (k === 'MW') {
      if (T === 1) s.set('MREQ*', 0, ZD.mreq);
      if (T === 2) s.set('WR*', 0, ZD.wr);
      if (T === 3) { s.set('WR*', 1, ZD.wr); s.set('MREQ*', 1, ZD.mreq); }
    } else if (k === 'IR' || k === 'IW') {
      // T1, T2, one automatic wait state, then more for as long as WAIT* is low at the falling edge
      if (T === 2 && !this.inWait) { this.inWait = true; this.tw = 1; return; }
      if (this.inWait) { if (s.val('WAIT*')) this.inWait = false; else { this.tw++; return; } }
      if (T === 3) { s.set('IORQ*', 1, ZD.iorq); s.set('RD*', 1, ZD.rd); s.set('WR*', 1, ZD.wr); }
    }
    this.ts++;
  }
}

// ---- the board ----
// opts: { fault: 'none' | 'ub24a-early', stuck: { net: 0|1 }, pri8: 1, pri7: 1 }
function buildBoard(cycles, opts = {}) {
  const sim = new Sim(), N = (n, v, chip, pin, note) => sim.net(n, v, { chip, pin, note });
  Object.assign(sim.stuck, opts.stuck || {});
  // names and where each net comes from (chip and pin), used by the analyser's list
  N('OSC', 0, 'X1', 8, 'crystal oscillator, 23.9616 MHz');
  N('24MHZ', 0, 'UB23', 6); N('QA', 0, 'UB25', 10); N('QA*', 1, 'UB25', 11); N('QB', 0, 'UB25', 2); N('QB*', 1, 'UB25', 3);
  N('PHI*', 0, 'UB25', 15, 'Q of the third stage'); N('PHI', 1, 'UB25', 14, 'Q* of the third stage: the 4 MHz clock for the timing chains');
  N('DOTCLK', 0, 'UB25', 7, '12 MHz dot clock'); N('DOTCLK*', 1, 'UB25', 6); N('DIVCLR*', 1, 'UB22', 12, 'clears the divider if it ever reaches the state 1-0-1');
  N('CPUPHI', 1, 'UB23', 2, 'clock to the Z80 (pins 2 and 4 in parallel)');
  N('PRI8', opts.pri8 === 0 ? 0 : 1, 'UD12', 9, 'ROM bank enable from the system PIA'); N('PRI7', opts.pri7 === 0 ? 0 : 1, 'UD12', 8, 'video RAM bank enable');
  N('+5', 1);

  // oscillator
  // the oscillator re-arms itself on every edge (its events are pushed directly so that nothing can cancel them)
  let osc = 0;
  const oscStep = () => { osc ^= 1; const n = sim.nets.OSC; n.pend = ++sim.seq; sim.q.push({ t: sim.t + OSC_T / 2, id: n.pend, n, v: osc }); sim.dirty = true; };
  sim.on('OSC', oscStep);
  gate(sim, '24MHZ', ['OSC'], NOT, TPD.S);                                         // UB23 pin 5 -> 6

  // UB25 74S175: three stages as a twisted-ring counter (24 MHz / 6 = 4 MHz), the fourth stage halves 24 MHz
  const st = { a: 0, b: 0, c: 0, d: 0 };
  const put175 = () => { sim.set('QA', st.a, TPD.SFF); sim.set('QA*', st.a ^ 1, TPD.SFF); sim.set('QB', st.b, TPD.SFF); sim.set('QB*', st.b ^ 1, TPD.SFF);
    sim.set('PHI*', st.c, TPD.SFF); sim.set('PHI', st.c ^ 1, TPD.SFF); sim.set('DOTCLK', st.d, TPD.SFF); sim.set('DOTCLK*', st.d ^ 1, TPD.SFF); };
  sim.on('24MHZ', (n, v) => { if (!v) return; if (!sim.val('DIVCLR*')) return;
    const a = sim.val('PHI'), b = sim.val('QA'), c = sim.val('QB'), d = sim.val('DOTCLK*'); st.a = a; st.b = b; st.c = c; st.d = d; put175(); });
  sim.on('DIVCLR*', (n, v) => { if (!v) { st.a = st.b = st.c = st.d = 0; put175(); } });
  gate(sim, 'DIVCLR*', ['QA', 'QB*', 'PHI*'], NAND, TPD.LS);                        // UB22 pins 1, 2, 13 -> 12
  gate(sim, 'CPUPHI', ['PHI*'], NOT, TPD.S);                                       // UB23 pins 1, 3 -> 2, 4

  const cpu = new Z80Pins(sim, cycles, 'CPUPHI');

  // ---- memory decoding ----
  N('RFSH', 0, 'UF17', 4); N('REFRESH*', 1, 'UF17', 6); N('A14*', 1, 'UE2', 10); N('PRI8*', 0, 'UE15', 4);
  N('ROMSEL', 0, 'UE6', 13, 'PRI8 and not ADR15'); N('LOW8K', 0, 'UH15', 13, 'not refresh and not ADR13');
  N('ROMDEC*', 1, 'UE5', 8, 'P11 pin 2: low for 0000-3FFF when the ROM bank is on'); N('VRAMDEC*', 1, 'UE5', 6, 'P11 pin 4: low for C000-DFFF when the video RAM bank is on');
  N('NOTRAM', 0, 'UE4', 6, 'high when the ROM or the video RAM is addressed'); N('REQ', 0, 'UE6', 4, 'RFSH OR RAM RQ: a RAM board access or a refresh');
  N('VRAMRQ', 0, 'UE6', 1); N('RAMRQ', 0, 'UB21', 11, 'a RAM board access (not a refresh)'); N('REQ*', 1, 'UB23', 12);
  gate(sim, 'RFSH', ['RFSH*'], NOT, TPD.LS);                                       // UF17 3 -> 4
  gate(sim, 'REFRESH*', ['RFSH'], NOT, TPD.LS);                                    // UF17 5 -> 6
  gate(sim, 'A14*', ['ADR14'], NOT, TPD.LS);                                       // UE2 11 -> 10 (J3 in the 2732/2764 position)
  gate(sim, 'PRI8*', ['PRI8'], NOT, TPD.LS);                                       // UE15 3 -> 4
  gate(sim, 'ROMSEL', ['PRI8*', 'ADR15'], NOR, TPD.LS);                            // UE6 12, 11 -> 13
  gate(sim, 'LOW8K', ['RFSH', 'ADR13'], NOR, TPD.LS);                              // UH15 11, 12 -> 13
  gate(sim, 'ROMDEC*', ['+5', 'A14*', 'ROMSEL', 'REFRESH*'], NAND, TPD.LS);        // UE5 10, 13, 12, 9 -> 8 (J8 open: pin 10 pulled up by RN8)
  gate(sim, 'VRAMDEC*', ['LOW8K', 'PRI7', 'ADR14', 'ADR15'], NAND, TPD.LS);        // UE5 4, 1, 2, 5 -> 6
  gate(sim, 'NOTRAM', ['ROMDEC*', 'VRAMDEC*'], NAND, TPD.LS);                      // UE4 5, 4 -> 6
  gate(sim, 'REQ', ['NOTRAM', 'MREQ*'], NOR, TPD.LS);                              // UE6 5, 6 -> 4
  gate(sim, 'VRAMRQ', ['MREQ*', 'VRAMDEC*'], NOR, TPD.LS);                         // UE6 2, 3 -> 1
  gate(sim, 'RAMRQ', ['REFRESH*', 'REQ'], AND, TPD.S);                             // UB21 12, 13 -> 11
  gate(sim, 'REQ*', ['REQ'], NOT, TPD.S);                                          // UB23 13 -> 12

  // ---- dynamic RAM timing ----
  N('CAE*', 1, 'UB24', 9, 'P11 pin 17: first stage. Low = column address on the RAM pins'); N('RAE*', 0, 'UB24', 8, 'P11 pin 19: low = row address on the RAM pins');
  N('Q2', 1, 'UB24', 5, 'second stage: ends RAS one clock after the first'); N('Q2*', 0, 'UB24', 6);
  N('RAS', 0, 'UB21', 3, 'P11 pin 7: high = row strobe'); N('CAS*', 1, 'UF25', 9, 'the column strobe, low = active (the drawing calls pin 9 CAS and pin 8 CAS*)'); N('CAS', 0, 'UF25', 8);
  dff(sim, { d: 'REQ*', ck: 'PHI', s: 'REQ', q: 'CAE*', qn: 'RAE*' }, TPD.SFF, opts.fault === 'ub24a-early' ? 'early' : null);   // UB24 pins 12, 11, 10 -> 9, 8
  dff(sim, { d: 'CAE*', ck: 'PHI', s: 'REQ', q: 'Q2', qn: 'Q2*' }, TPD.SFF);       // UB24 pins 2, 3, 4 -> 5, 6
  gate(sim, 'RAS', ['Q2', 'REQ'], AND, TPD.S);                                     // UB21 1, 2 -> 3
  dff(sim, { d: 'CAE*', ck: '24MHZ', s: 'RAMRQ', q: 'CAS*', qn: 'CAS' }, TPD.SFF); // UF25 pins 12, 11, 10 -> 9, 8

  // UC24 74LS74: 2 MHz and 1 MHz
  N('2MHZ', 0, 'UC24', 5); N('2MHZ*', 1, 'UC24', 6); N('1MHZ', 0, 'UC24', 9); N('1MHZ*', 1, 'UC24', 8);
  dff(sim, { d: '2MHZ*', ck: 'PHI', q: '2MHZ', qn: '2MHZ*' }, TPD.LSFF);
  dff(sim, { d: '1MHZ*', ck: '2MHZ*', q: '1MHZ', qn: '1MHZ*' }, TPD.LSFF);
  sim.set('2MHZ', 0); sim.set('2MHZ*', 1); sim.set('1MHZ', 0); sim.set('1MHZ*', 1);

  // ---- I/O timing ----
  N('RD', 0, 'UF19', 12); N('WR', 0, 'UF19', 2); N('NORW', 1, 'UH15', 10); N('IOREQ', 0, 'UC21', 1, 'high during IN and OUT');
  N('IOQ1', 0, 'UC22', 15); N('IOQ2', 0, 'UC22', 10); N('IOQ3', 0, 'UC22', 7); N('IOEND', 0, 'UF25', 5); N('IOEND*', 1, 'UF25', 6);
  N('IOWAIT*', 1, 'UC20', 11, 'holds the Z80 in wait states during I/O'); N('68ENABLE', 0, 'UC20', 8, 'E clock for the 6821 PIAs');
  N('DISKWE*', 1, 'UB22', 6); N('DISKRE*', 1, 'UE4', 3); N('IOW*/R', 1, 'UC23', 6); N('IOW', 0, 'UC23', 5); N('IOLATE', 0, 'UC23', 9); N('IOLATE*', 1, 'UC23', 8);
  N('IOCS*', 1, 'UC21', 13, 'enables the I/O decoder UE14: low during I/O and for one clock after');
  N('VRAMWAIT*', 1, 'sheet 6', '', 'from the video RAM timing, not simulated: held high'); N('WAIT*', 1, 'UB21', 8, 'to Z80 pin 24');
  gate(sim, 'RD', ['RD*'], NOT, TPD.LS); gate(sim, 'WR', ['WR*'], NOT, TPD.LS);    // UF19 (sheet 3)
  gate(sim, 'NORW', ['WR', 'RD'], NOR, TPD.LS);                                    // UH15 9, 8 -> 10
  gate(sim, 'IOREQ', ['IORQ*', 'NORW'], NOR, TPD.LS);                              // UC21 3, 2 -> 1
  // UC22 74LS175: a three-stage shift register cleared while IOREQ is low
  const io = { a: 0, b: 0, c: 0 };
  const put22 = () => { sim.set('IOQ1', io.a, TPD.LSFF); sim.set('IOQ2', io.b, TPD.LSFF); sim.set('IOQ3', io.c, TPD.LSFF); };
  sim.on('PHI', (n, v) => { if (v && sim.val('IOREQ')) { io.c = sim.val('IOQ2'); io.b = sim.val('IOQ1'); io.a = 1; put22(); } });
  sim.on('IOREQ', (n, v) => { if (!v) { io.a = io.b = io.c = 0; put22(); } });
  dff(sim, { d: 'IOQ3', ck: 'PHI*', r: 'IOREQ', q: 'IOEND', qn: 'IOEND*' }, TPD.SFF);     // UF25 pins 2, 3, 1 -> 5, 6
  gate(sim, 'IOWAIT*', ['IOREQ', 'IOEND*'], NAND, TPD.LS);                         // UC20 12, 13 -> 11
  gate(sim, '68ENABLE', ['REFRESH*', 'IOEND*'], NAND, TPD.LS);                     // UC20 10, 9 -> 8 (pin 10 traced with less certainty)
  gate(sim, 'DISKWE*', ['IOEND*', 'IOQ1', 'WR'], NAND, TPD.LS);                    // UB22 5, 4, 3 -> 6
  gate(sim, 'DISKRE*', ['IOQ1', 'RD'], NAND, TPD.LS);                              // UE4 1, 2 -> 3
  dff(sim, { d: 'WR', ck: 'PHI', q: 'IOW', qn: 'IOW*/R' }, TPD.LSFF);              // UC23 pins 2, 3 -> 5, 6
  dff(sim, { d: 'IOREQ', ck: 'PHI', q: 'IOLATE', qn: 'IOLATE*' }, TPD.LSFF);       // UC23 pins 12, 11 -> 9, 8
  gate(sim, 'IOCS*', ['IOLATE', 'IOREQ'], NOR, TPD.LS);                            // UC21 11, 12 -> 13
  gate(sim, 'WAIT*', ['IOWAIT*', 'VRAMWAIT*'], AND, TPD.S);                        // UB21 9, 10 -> 8 (sheet 3)

  // ---- the RAM board, seen from one 4164: what it needs, and what the processor would read ----
  const ram = { reads: [], acc: [] }; let rasUp = -1, casDown = -1, rasDown = -1, cur = null;
  N('RAS* at chip', 1, 'U8', 4, 'RAM board: RAS inverted and gated to one bank'); gate(sim, 'RAS* at chip', ['RAS'], NOT, 8);
  N('DOUT', 0, 'U8', 14, 'high = the RAM is driving the data line');
  sim.on('RAS', (n, v) => { if (v) { rasUp = sim.t; rasDown = -1; cur = { t: sim.t, ras: 0, cas: false, rsh: 0 }; ram.acc.push(cur); }
    else { rasDown = sim.t; if (cur) { cur.ras = sim.t - rasUp; if (cur.cas) cur.rsh = sim.t - casDown; } } });
  sim.on('CAS*', (n, v) => {
    if (!v) {
      casDown = sim.t; const mine = cur; if (!cur) return; cur.cas = true; cur.early = !sim.val('RAS');
      // data appears about 100 ns after CAS* falls, if the chip was properly selected: RAS active when CAS* fell,
      // still active now, and active for at least 150 ns (4164-15: tRAS 150 ns, tRSH 100 ns)
      sim.after(100, () => { if (cur === mine && !mine.early && sim.val('RAS') && sim.t - rasUp >= 150 && !sim.val('CAS*')) { mine.sel = true; sim.set('DOUT', 1, 0); } });
    } else if (cur && cur.cas) {
      cur.rsh = cur.rsh || (sim.val('RAS') ? sim.t - casDown : 0); cur.ras = cur.ras || (sim.val('RAS') ? sim.t - rasUp : 0);
      cur.ok = !!cur.sel; cur.done = true; sim.set('DOUT', 0, 5);
    }
  });

  oscStep();
  return { sim, cpu, ram };
}

// ---- programs: run them on the real core to get the list of machine cycles ----
const PROGRAMS = {
  ram: { name: 'RAM board: write F000h, read it back', code: [0x3E, 0x55, 0x32, 0x00, 0xF0, 0x3A, 0x00, 0xF0, 0x2F, 0xC3, 0x02, 0x00] },
  io: { name: 'I/O: OUT (1Ch), IN (01h)', code: [0x3E, 0x55, 0xD3, 0x1C, 0xDB, 0x01, 0xC3, 0x02, 0x00] },
  vram: { name: 'Video RAM: write C064h, read it back', code: [0x3E, 0x55, 0x32, 0x64, 0xC0, 0x3A, 0x64, 0xC0, 0xC3, 0x02, 0x00] },
  rom: { name: 'ROM only: NOPs', code: [0x00, 0x00, 0x00, 0xC3, 0x00, 0x00] },
  mix: { name: 'Mixed: RAM, video RAM, OUT, IN', code: [0x3E, 0x55, 0x32, 0x00, 0xF0, 0x3A, 0x00, 0xF0, 0x32, 0x64, 0xC0, 0xD3, 0x1C, 0xDB, 0x01, 0x2F, 0xC3, 0x02, 0x00] },
};
function cyclesFor(Z80, prog, instructions = 40) {
  const mem = new Uint8Array(65536); mem.set(PROGRAMS[prog].code, 0);
  const cpu = new Z80({ read: a => mem[a], write: (a, v) => { if (a >= 0x2000) mem[a] = v; }, input: () => 0xFF, output: () => {} });
  const out = [];
  for (let i = 0; i < instructions; i++) { cpu.cyc = []; cpu.step(); for (const c of cpu.cyc) out.push(c); }
  return out;
}

// measurements used by the page and the tests: the RAM accesses and refreshes, with RAS and CAS* figures
function measure(board) {
  const { sim, ram } = board, tr = n => sim.nets[n].tr;
  const pulses = (n, level) => { const t = tr(n), o = []; for (let i = 1; i < t.length; i++) if (t[i][1] === level) o.push([t[i][0], i + 1 < t.length ? t[i + 1][0] : null]); return o; };
  return { ras: pulses('RAS', 1), cas: pulses('CAS*', 0), acc: ram.acc };
}

if (typeof module !== 'undefined') module.exports = { Sim, buildBoard, PROGRAMS, cyclesFor, measure, OSC_T, TPD };
