// Osborne Executive: the IEEE-488 / parallel port P3 (OCC2 schematic, sheet 14), and two things to plug into it.
//
// The port is the second 6821 (UD8, ports 10h-13h) behind open-collector gates. The PIA works in true-high logic and
// the gates turn it over, so on the connector every line is low when true, as IEEE-488 wants:
//   DIO1-8   port A through 7438s (UE9, UE10) while PB0 is low: DIO = not PA. While PB0 is high the port listens
//            instead: the receivers (UF9, UF10) put not-DIO on the port A pins. (The sheet labels the receivers
//            74LS08 but draws them, like UF8, as NAND gates, and only that makes sense of the circuit and of the
//            ROM, which complements what it reads; they are taken as NAND here.)
//   DAV, EOI   PB5 and PB3. PB2 low: the 7438 (UE8) drives them, line = not PB. PB2 high: UF8 (74LS03) reads them,
//            PB = not line.
//   NRFD, NDAC PB7 and PB6, the same way round with PB1: low to drive them, high to read them.
//   ATN      PB4 through a 7406 (UF7): always driven, line = not PB4.
//   IFC, REN CA2 and CB2 through 7406s.
//   SRQ      to CA1 through a NOR (UE6) with not-PB1: CA1 is high while SRQ is low and PB1 is high.
// Every line has 3.3K to +5 V and 6.8K to ground, so a line nobody drives is high (false). CB1 is not on the
// connector: it is the disk controller's interrupt.
// The gates are not drawn as chips with pin faults; faults on the PIA's own pins do reach the port.
//
// The ROM also uses the port for a Centronics printer (the CEN device): data true-high on DIO1-8 (it writes the
// byte complemented), DAV as the strobe (low for a moment), and NDAC as BUSY: it sends only while NDAC is low. With
// nothing plugged in NDAC sits high, so the CEN device is never ready.
const OSB_IEEE_LINES = ['DAV', 'NRFD', 'NDAC', 'EOI', 'ATN', 'SRQ', 'IFC', 'REN'];
const OSB_IEEE = {
  ieeeBuild() {
    // dv: what the plugged-in device does to each line (1 = lets go, 0 = pulls low); bus: the levels on the connector
    this.ieee = { dev: null, addr: 4, busy: false, dv: this.ieeeIdle(), bus: null, out: [], listen: false, taken: false, lastDav: 1, lastAtn: 1, lastIfc: 1, log: [] };
    const p = this.pia1, up = () => this.ieeeUpdate();
    p.onPA = up; p.onPB = up; p.onCA2 = up; p.onCB2 = up;
    this.ieeeUpdate();
  },
  ieeeIdle() { return { dio: 0xFF, dav: 1, nrfd: 1, ndac: 1, eoi: 1, srq: 1 }; },
  // what: null (nothing), 'cen' (a Centronics printer) or 'ieee' (an IEEE-488 printer that listens at address ieee.addr)
  ieeePlug(what) { const I = this.ieee; I.dev = what || null; I.dv = this.ieeeIdle(); I.listen = false; I.taken = false; I.lastDav = 1; this.ieeeUpdate(); },
  ieeeSetBusy(b) { this.ieee.busy = !!b; this.ieeeUpdate(); },
  // the levels on the PIA's port pins as the gates see them: an output shows its register, an input floats high
  ieeePins() {
    const p = this.pia1, pin = (ddr, or, fm, fv, n) => (fm >> n) & 1 ? (fv >> n) & 1 : (ddr >> n) & 1 ? (or >> n) & 1 : 1;
    let pa = 0, pb = 0; for (let n = 0; n < 8; n++) { pa |= pin(p.ddra, p.ora, p.fmA, p.fvA, n) << n; pb |= pin(p.ddrb, p.orb, p.fmB, p.fvB, n) << n; }
    return { pa, pb, ca2: p.ca2(), cb2: p.cb2() };
  },
  ieeeBus() {
    const { pa, pb, ca2, cb2 } = this.ieeePins(), d = this.ieee.dv, b = n => (pb >> n) & 1;
    const src = !b(2), acc = !b(1), talk = !b(0);
    return {
      dio: (talk ? ~pa & 0xFF : 0xFF) & d.dio,
      dav: (src ? b(5) ^ 1 : 1) & d.dav, eoi: (src ? b(3) ^ 1 : 1) & d.eoi,
      nrfd: (acc ? b(7) ^ 1 : 1) & d.nrfd, ndac: (acc ? b(6) ^ 1 : 1) & d.ndac,
      atn: b(4) ^ 1, ifc: ca2 ^ 1, ren: cb2 ^ 1, srq: d.srq,
      src, acc, talk
    };
  },
  ieeeUpdate() {
    const I = this.ieee; if (!I) return;
    if (I.busyNow) { I.again = true; return; }
    I.busyNow = true;
    for (let k = 0; k < 12; k++) {
      I.again = false;
      const B = I.bus = this.ieeeBus(), p = this.pia1;
      // what comes back to the PIA: the receivers pull a port B pin low when their line is high and they are switched on
      p.inA = B.talk ? 0xFF : ~B.dio & 0xFF;
      p.inB = 0xFF & ~((!B.acc && B.nrfd ? 0x80 : 0) | (!B.acc && B.ndac ? 0x40 : 0) | (!B.src && B.dav ? 0x20 : 0) | (!B.src && B.eoi ? 0x08 : 0));
      p.setCA1(!B.srq && !B.acc ? 1 : 0);
      const before = JSON.stringify(I.dv);
      if (I.dev === 'cen') this.ieeeCen(B); else if (I.dev === 'ieee') this.ieeeDevice(B);
      if (!I.again && JSON.stringify(I.dv) === before) break;
    }
    I.busyNow = false;
  },
  ieeeGot(v, kind) { const I = this.ieee; if (kind === 'data') { I.out.push(v); if (I.out.length > 65536) I.out.splice(0, 32768); } I.log.push([kind, v]); if (I.log.length > 64) I.log.shift(); if (this.onParallel) this.onParallel(v, kind); },
  // a Centronics printer on the cable the manual gives: DIO1-8 are its data lines, DAV its strobe, NDAC its BUSY
  ieeeCen(B) {
    const I = this.ieee; I.dv.ndac = I.busy ? 1 : 0;
    if (I.lastDav === 1 && B.dav === 0 && !I.busy) this.ieeeGot(B.dio, 'data');
    I.lastDav = B.dav;
  },
  // an IEEE-488 device that only listens (a printer): it answers every byte sent with ATN, and data bytes once it
  // has been told to listen (its listen address is 20h + addr; 3Fh, unlisten, or IFC lets it go again)
  ieeeDevice(B) {
    const I = this.ieee, d = I.dv;
    if (B.ifc === 0) I.listen = false;
    const mine = B.atn === 0 || (I.listen && !I.busy);
    if (!mine) { d.nrfd = 1; d.ndac = 1; I.taken = false; I.lastDav = B.dav; return; }
    if (B.dav === 0 && !I.taken) {
      const v = ~B.dio & 0xFF; I.taken = true;
      if (B.atn === 0) { const c = v & 0x7F; if (c === 0x20 + I.addr) I.listen = true; else if (c === 0x3F) I.listen = false; this.ieeeGot(c, 'command'); }
      else { this.ieeeGot(v, 'data'); if (B.eoi === 0) this.ieeeGot(v, 'end'); }
    }
    if (B.dav === 1) I.taken = false;
    d.nrfd = I.taken ? 0 : 1;      // not ready for the next one while this one is on the lines
    d.ndac = I.taken ? 1 : 0;      // lets NDAC go once it has the byte
    I.lastDav = B.dav;
  },
  // the lines as text, for the page
  ieeeInfo() {
    const I = this.ieee, B = I.bus, who = (mine, theirs) => mine ? 'computer' : theirs ? 'device' : '';
    const P = this.ieeePins(), b = n => (P.pb >> n) & 1, d = I.dv;
    return { dev: I.dev, listen: I.listen, dio: B.dio, talk: B.talk, src: B.src, acc: B.acc,
      lines: { DAV: [B.dav, who(B.src && b(5), !d.dav)], NRFD: [B.nrfd, who(B.acc && b(7), !d.nrfd)], NDAC: [B.ndac, who(B.acc && b(6), !d.ndac)], EOI: [B.eoi, who(B.src && b(3), !d.eoi)],
        ATN: [B.atn, who(!B.atn, false)], SRQ: [B.srq, who(false, !d.srq)], IFC: [B.ifc, who(!B.ifc, false)], REN: [B.ren, who(!B.ren, false)] } };
  }
};
if (typeof module !== 'undefined') module.exports = { OSB_IEEE, OSB_IEEE_LINES };
