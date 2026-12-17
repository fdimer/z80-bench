// Z80 core against the SingleStepTests (github.com/SingleStepTests/z80, directory v1): 1,000 cases per instruction,
// each giving the registers and memory before and after one instruction. The data is not in this repository.
// Run: node tests/singlestep-run.js /path/to/z80/v1 [file prefix] [-v]
// Compared: every register, both interrupt flip-flops, the interrupt mode, memory, port writes and the number of
// clock periods. The tests'
// internal registers WZ and Q are loaded and compared when the core has them.
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = process.argv[2], only = process.argv[3] && process.argv[3] !== '-v' ? process.argv[3] : '', verbose = process.argv.includes('-v');
if (!dir || !fs.existsSync(dir)) { console.log('SingleStepTests data not found: pass the path of its v1 directory.'); process.exit(0); }
const ctx = { console }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'z80core.js'), 'utf8') + '\nthis.Z80 = Z80;', ctx);
const mem = new Uint8Array(65536); let ports = [], pin = [];
const bus = { read: a => mem[a], write: (a, v) => { mem[a] = v; }, input: p => { const e = pin.find(x => x[0] === p); return e ? e[1] : 0xFF; }, output: (p, v) => ports.push([p, v]) };
const cpu = new ctx.Z80(bus); cpu.log = true;      // the cycle log gives the instruction's length in clock periods
const TS = { M1: 4, MR: 3, MW: 3, IR: 4, IW: 4 };
const hasWZ = 'wz' in cpu, hasQ = 'q' in cpu;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f.startsWith(only)).sort();
let bad = 0, total = 0; const worst = [];
for (const f of files) {
  const T = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); let fails = 0, why = {};
  for (const t of T) {
    const i = t.initial, e = t.final;
    cpu.pc = i.pc; cpu.sp = i.sp; cpu.a = i.a; cpu.f = i.f; cpu.b = i.b; cpu.c = i.c; cpu.d = i.d; cpu.e = i.e; cpu.h = i.h; cpu.l = i.l; cpu.i = i.i; cpu.r = i.r; cpu.ix = i.ix; cpu.iy = i.iy;
    cpu.a_ = i.af_ >> 8; cpu.f_ = i.af_ & 0xFF; cpu.b_ = i.bc_ >> 8; cpu.c_ = i.bc_ & 0xFF; cpu.d_ = i.de_ >> 8; cpu.e_ = i.de_ & 0xFF; cpu.h_ = i.hl_ >> 8; cpu.l_ = i.hl_ & 0xFF;
    cpu.im = i.im; cpu.iff1 = i.iff1; cpu.iff2 = i.iff2; cpu.halted = false; cpu.eiDelay = false; cpu.nmiPending = false; cpu.intLine = false;
    if (hasWZ) cpu.wz = i.wz; if (hasQ) cpu.q = i.q;
    for (const [a, v] of i.ram) mem[a] = v;
    ports = []; pin = (t.ports || []).filter(p => p[2] === 'r');
    const cyc = cpu.step(); let ts = 0; for (const c of cyc) ts += c.k === 'ID' ? c.n : TS[c.k];
    const got = { pc: cpu.pc, sp: cpu.sp, a: cpu.a, f: cpu.f, b: cpu.b, c: cpu.c, d: cpu.d, e: cpu.e, h: cpu.h, l: cpu.l, i: cpu.i, r: cpu.r, ix: cpu.ix, iy: cpu.iy,
      af_: cpu.a_ << 8 | cpu.f_, bc_: cpu.b_ << 8 | cpu.c_, de_: cpu.d_ << 8 | cpu.e_, hl_: cpu.h_ << 8 | cpu.l_, im: cpu.im, iff1: cpu.iff1 ? 1 : 0, iff2: cpu.iff2 ? 1 : 0 };
    if (hasWZ) got.wz = cpu.wz; if (hasQ) got.q = cpu.q;
    let ok = true; if (ts !== t.cycles.length) { ok = false; why.clocks = (why.clocks || 0) + 1; }
    for (const k in got) if (got[k] !== e[k]) { ok = false; const key = k === 'f' ? 'f:' + ((got.f ^ e.f) & 0x28 ? '35' : '') + ((got.f ^ e.f) & 0xD7 ? 'other' : '') : k; why[key] = (why[key] || 0) + 1; }
    for (const [a, v] of e.ram) if (mem[a] !== v) { ok = false; why.ram = (why.ram || 0) + 1; }
    const pw = (t.ports || []).filter(p => p[2] === 'w'); if (pw.length !== ports.length || pw.some((p, k) => p[0] !== ports[k][0] || p[1] !== ports[k][1])) { ok = false; why.ports = (why.ports || 0) + 1; }
    for (const [a] of e.ram) mem[a] = 0; for (const [a] of i.ram) mem[a] = 0;
    if (!ok) fails++;
  }
  total += T.length; if (fails) { bad++; worst.push([f, fails, why]); if (verbose) console.log(f, fails, JSON.stringify(why)); }
}
worst.sort((a, b) => b[1] - a[1]);
console.log(`${files.length} files, ${total} cases: ${files.length - bad} files pass completely, ${bad} have failures${hasWZ ? '' : ' (WZ not compared)'}`);
for (const [f, n, why] of worst.slice(0, verbose ? 0 : 400)) console.log('  ' + f.replace('.json', '').padEnd(12), String(n).padStart(4), JSON.stringify(why));
process.exit(bad ? 1 : 0);
