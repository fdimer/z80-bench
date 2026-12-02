// TRS-80 Model I checks with a synthetic ROM (no Tandy code): node tests/trs80-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = { console }; vm.createContext(ctx);
for (const f of ['z80core.js', 'z80asm.js', 'trs80.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.TRS80 = TRS80; this.TRS = TRS; this.assemble = assemble; this.trsKeyFor = trsKeyFor;', ctx);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = `
        ORG  0
        ld   sp,4100h
        ld   hl,3C00h       ; write 'HI' and a graphics block to video RAM
        ld   (hl),'H'
        inc  hl
        ld   (hl),'I'
        inc  hl
        ld   (hl),0BFh      ; all six blocks lit
        inc  hl
        ld   (hl),01h       ; code 01h: bit 6 comes back set, so it reads as 'A'
        ld   a,8
        out  (0FFh),a       ; 32-character mode
loop:   ld   a,(3801h)      ; keyboard row 0 (@ A-G)
        ld   (4000h),a
        ld   a,(3840h)      ; row 6 (ENTER ... SPACE)
        ld   (4001h),a
        in   a,(0FFh)
        ld   (4002h),a
        jr   loop
`;
const asm = ctx.assemble(src);
if (asm.errors.length) { console.log(asm.errors); process.exit(1); }
const rom = new Uint8Array(4096); for (const ch of asm.chunks) ch.bytes.forEach((v, i) => { rom[ch.addr + i] = v; });
const m = new ctx.TRS80(rom, { ramK: 16 });
ok(m.level === 'Level I', '4K ROM is treated as Level I');
ok(Math.abs(ctx.TRS.CPU_HZ - 1774083) < 1, 'CPU clock is 10.6445 MHz / 6');
ok(ctx.TRS.FRAME_T === 29568 && Math.abs(ctx.TRS.CPU_HZ / ctx.TRS.FRAME_T - 60) < 0.01, '264 lines of 112 clocks: 60 Hz frames');
m.runT(2000);
m.modesel = 0; ok(m.textLines()[0].startsWith('HI#A'), 'video RAM shows HI, a graphics cell and 01h read as A'); m.modesel = 1;
ok(m.textLines()[0].startsWith('H#'), 'in 32-character mode only the even addresses are shown');
ok(m.peek(0x3C00) === 0x48 && m.peek(0x3C02) === 0xBF && m.peek(0x3C03) === 0x41, 'bit 6 of video RAM is NOR of bits 5 and 7');
ok(m.modesel === 1, 'OUT (FFh) bit 3 selects 32 characters');
m.setKey('A', true); m.setKey('SPACE', true); m.runT(2000);
ok(m.ram[0] === 0x02 && m.ram[1] === 0x80, 'keyboard rows: A on 3801h bit 1, SPACE on 3840h bit 7');
ok(m.peek(0x3803) === 0x02, 'reading two rows at once ORs them');
m.releaseAll(); m.runT(2000);
ok(m.ram[0] === 0 && m.ram[1] === 0, 'released keys read 0');
ok((m.ram[2] & 0x40) === 0x40, 'IN (FFh) bit 6 shows MODESEL');
ok(m.peek(0x8000) === 0xFF && m.peek(0x7FFF) !== undefined, 'nothing above 16K of RAM');
const t0 = m.t; m.runFrame(); ok(m.t - t0 > 0 && m.frameT < 40, 'runFrame stops at a frame boundary');
const px = new Uint8Array(384 * 192 * 4); m.render(px);
let lit = 0; for (let y = 0; y < 12; y++) for (let x = 12; x < 24; x++) if (px[(y * 384 + x) * 4] > 100) lit++;
ok(lit === 144, 'in 32-character mode a full graphics cell is 12 dots wide and 12 lines high');
ok(JSON.stringify(ctx.trsKeyFor('?')) === '["/",true]' && ctx.trsKeyFor('a')[0] === 'A', 'host characters map to keys');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
