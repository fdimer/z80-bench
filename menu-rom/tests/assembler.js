const fs = require('fs'), vm = require('vm');
const { m, run, show, tap, type, rows } = require('./h.js');
const SRC = ['RLD', 'RL D', 'CPL', 'CP L', ' rrd ', 'RR  D', 'LD  A , ( IX + 5 )', 'nop ', 'BIT 2,(IX+4)', 'LD A,B'];
// reference bytes from the bench's own assembler
const ctx = { console }; vm.createContext(ctx); for (const f of ['z80core.js', 'z80asm.js']) vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', '..', 'src', f), 'utf8'), ctx);
const fix = s => s.trim().replace(/\s+/g,' ').replace(/ ?([,()+]) ?/g,'$1').replace(/\b([0-9][0-9A-F]*)\b/g, (x) => '0' + x + 'h').replace(/RST 0?38h/, 'RST 38h').replace(/IM 02h/, 'IM 2').replace(/(BIT|SET|RES) 0(\d)h/, '$1 $2');
const r = vm.runInContext('assemble', ctx)('  ORG 7000h\n' + SRC.map(s => '  ' + fix(s)).join('\n') + '\n');
if (r.errors.length) { console.log(r.errors.slice(0, 5)); process.exit(1); }
const ref = new Uint8Array(0x200); for (const c of r.chunks) ref.set(c.bytes, c.addr - 0x7000); const reflen = Math.max(...r.chunks.map(c => c.addr + c.bytes.length)) - 0x7000;
run(1.5); tap('6'); run(1); tap('B'); run(1); type('a 7000\n'); run(0.3);
for (const s of SRC) { type(s + '\n'); let t = 0; while (t++ < 80) { run(0.25); if (/^[0-9A-F]{4}: .$/.test(rows()[23].replace('\u2588', '_')) || /^\?$/.test(rows()[22])) break; } }
type('\n'); run(0.3);
const R = m.dram[0]; let bad = 0; for (let i = 0; i < reflen; i++) if (R[0x7000 + i] !== ref[i]) bad++;
console.log('bytes', reflen, 'mismatches', bad);
if (bad) { let a = 0; for (const l of r.listing) if (l.bytes && l.bytes.length) { const got = [...R.slice(l.addr, l.addr + l.bytes.length)].map(x => x.toString(16)).join(' '), want = l.bytes.map(x => x.toString(16)).join(' '); if (got !== want) console.log(l.text.trim(), '| want', want, '| got', got); } }
type('L 7000\n'); run(3); show('listing'); type('L\n'); run(3); show('more');
