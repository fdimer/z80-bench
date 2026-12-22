// node asm2.js in.asm out.bin  -> raw bytes from the lowest to the highest address used; prints the range
const fs = require('fs'), vm = require('vm'); const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'z80asm.js']) vm.runInContext(fs.readFileSync(require('path').join(__dirname, '..', 'src', f), 'utf8'), ctx);
const r = vm.runInContext('assemble', ctx)(fs.readFileSync(process.argv[2], 'utf8'));
if (r.errors && r.errors.length) { console.log(JSON.stringify(r.errors.slice(0, 12), null, 1)); process.exit(1); }
const lo = Math.min(...r.chunks.map(c => c.addr)), hi = Math.max(...r.chunks.map(c => c.addr + c.bytes.length));
const out = new Uint8Array(hi - lo).fill(0xFF); for (const c of r.chunks) out.set(c.bytes, c.addr - lo);
fs.writeFileSync(process.argv[3], out); fs.writeFileSync(process.argv[3].replace(/\.bin$/, '.sym.json'), JSON.stringify(Object.fromEntries([...r.syms]))); console.log(process.argv[2], lo.toString(16), '-', hi.toString(16), '(' + (hi - lo) + ' bytes)');
