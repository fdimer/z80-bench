// node timing/test.js: the simulated timing against the figures measured on the real board (December 2026)
const { Z80 } = require('../src/z80core.js'), T = require('./sim.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
function run(prog, opts, us = 60) { const b = T.buildBoard(T.cyclesFor(Z80, prog), opts); b.sim.run(us * 1000); return b; }
const widths = (b, n, lvl) => { const t = b.sim.nets[n].tr, o = []; for (let i = 1; i + 1 < t.length; i++) if (t[i][1] === lvl) o.push(t[i + 1][0] - t[i][0]); return o; };
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
{
  const b = run('ram');
  const phi = widths(b, 'PHI', 1), per = b.sim.nets.PHI.tr.filter(x => x[1]).map(x => x[0]);
  ok(Math.abs(per[5] - per[4] - 250.4) < 0.5, 'clock: 24 MHz / 6 = 4 MHz, period ' + (per[5] - per[4]).toFixed(1) + ' ns');
  const acc = b.ram.acc.filter(a => a.cas && a.done), rf = b.ram.acc.filter(a => !a.cas && a.ras);
  ok(acc.length > 10 && acc.every(a => a.ok), 'healthy: every RAM access selects the chip (' + acc.length + ' accesses)');
  ok(Math.abs(med(acc.map(a => a.ras)) - 320) < 25, 'healthy: RAS about 320 ns (measured 320): ' + med(acc.map(a => a.ras)).toFixed(0));
  ok(Math.abs(med(acc.map(a => a.rsh)) - 230) < 40, 'healthy: RAS stays about 230 ns after CAS* falls (measured 230): ' + med(acc.map(a => a.rsh)).toFixed(0));
  const cas = widths(b, 'CAS*', 0);
  ok(Math.abs(med(cas) - 410) < 30, 'healthy: CAS* low about 410 ns (measured 412): ' + med(cas).toFixed(0));
  ok(Math.abs(med(rf.map(a => a.ras)) - 240) < 25, 'refresh: RAS about 240 ns and no CAS* (measured 230-240): ' + med(rf.map(a => a.ras)).toFixed(0));
  const q2 = widths(b, 'Q2', 0); ok(Math.abs(med(q2) - 180) < 25, 'healthy: second stage low for the last 180 ns of an access (measured 180): ' + med(q2).toFixed(0) + ' ns');
}
{
  const b = run('ram', { fault: 'ub24a-early' });
  const acc = b.ram.acc.filter(a => a.cas && a.done);
  ok(acc.length > 10 && acc.every(a => !a.ok), 'UB24 fault: no RAM access selects the chip');
  ok(Math.abs(med(acc.map(a => a.ras)) - 78) < 20, 'UB24 fault: RAS about 75-80 ns (measured 80): ' + med(acc.map(a => a.ras)).toFixed(0));
  const cas = widths(b, 'CAS*', 0); ok(Math.abs(med(cas) - 470) < 30, 'UB24 fault: CAS* low about 470 ns (measured 470): ' + med(cas).toFixed(0));
  const rf = b.ram.acc.filter(a => !a.cas && a.ras); ok(med(rf.map(a => a.ras)) < 100, 'UB24 fault: refresh RAS also cut short: ' + med(rf.map(a => a.ras)).toFixed(0) + ' ns');
}
{
  const b = run('io'); const s = b.sim;
  const iocs = widths(b, 'IOCS*', 0), wait = widths(b, 'IOWAIT*', 0);
  ok(iocs.length > 5, 'I/O: IOCS* pulses on every IN and OUT (' + iocs.length + '), ' + med(iocs).toFixed(0) + ' ns low');
  ok(wait.length > 5 && med(wait) > 500, 'I/O: IOWAIT* holds the processor for ' + med(wait).toFixed(0) + ' ns');
  ok(widths(b, 'RAS', 1).every(w => w < 260), 'I/O program: only refresh RAS pulses, no RAM access');
  ok(widths(b, 'CAS*', 0).length === 0, 'I/O program: no CAS*');
}
{
  const b = run('rom'); ok(b.sim.nets['ROMDEC*'].tr.length > 20 && widths(b, 'CAS*', 0).length === 0, 'ROM program: ROMDEC* pulses, the RAM board is never selected');
  const v = run('vram'); ok(v.sim.nets['VRAMDEC*'].tr.length > 10 && widths(v, 'CAS*', 0).length === 0, 'video RAM program: VRAMDEC* pulses, no CAS*');
}
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
