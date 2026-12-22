const fs = require('fs'), vm = require('vm'), S = require('path').join(__dirname, '..', '..', 'src') + '/';
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'm6821.js', 'z80sio.js', 'i8253.js', 'wd1793.js', 'memchips.js', 'osbvideo.js', 'osbieee.js', 'osborne.js']) vm.runInContext(fs.readFileSync(S + f, 'utf8'), ctx, { filename: f });
vm.runInContext('this.Osborne = Osborne; this.OSB = OSB; this.parseDiskImage = parseDiskImage;', ctx);
// OSB_DISK: a CP/M Plus boot disk image (.imd) for drive A. The image under test is ../build/full.bin (built with OSB_ROM set)
const m = new ctx.Osborne(); m.setRom64(new Uint8Array(fs.readFileSync(__dirname + '/../build/full.bin'))); m.reset();
if (process.env.OSB_DISK) m.drives[0].disk = ctx.parseDiskImage(fs.readFileSync(process.env.OSB_DISK), 'disk.imd');
const run = s => m.run(Math.round(s * ctx.OSB.CPU_HZ));
const rows = () => { const out = []; for (let r = 0; r < 24; r++) { let s = ''; for (let c = 0; c < 80; c++) { const ch = m.vchar[r * 128 + c]; s += (ch & 0x80 ? '\u2588' : (ch & 0x7F) >= 32 && (ch & 0x7F) < 127 ? String.fromCharCode(ch & 0x7F) : ' '); } out.push(s.replace(/\s+$/, '')); } return out; };
const show = l => { console.log('--- ' + l + '  [slice ' + m.romSliceN + ']'); rows().forEach((x, i) => { if (x.trim()) console.log(String(i).padStart(2), '|' + x); }); };
const tap = (k, t = 0.06) => { m.key(k, true); run(t); m.key(k, false); run(0.06); };
const SH = { '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '|': '\\', ']': '[' };
const type = s => { for (const ch of s) { if (ch === '\n') tap('Return'); else if (ch === ' ') tap('Space'); else if (SH[ch]) { m.key('Shift', true); tap(SH[ch]); m.key('Shift', false); run(0.02); } else if (ch >= 'A' && ch <= 'Z') { m.key('Shift', true); tap(ch); m.key('Shift', false); run(0.02); } else tap(ch.toUpperCase()); } };
const leave = () => { m.key('Shift', true); m.key('Esc', true); run(0.1); m.key('Shift', false); m.key('Esc', false); run(0.3); };
m.alphaLock = false;
module.exports = { m, run, show, tap, type, leave, rows, ctx };
