# Builds the MicroBee bench page from main's z80-bench.html (run from the branch root):
#   git show main:z80-bench.html > /tmp/main.html && python3 tools/make_microbee_page.py /tmp/main.html
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
out = src
def rep(old, new, count=1):
    global out
    n = out.count(old)
    assert n == count, f'expected {count} x {old[:70]!r}, found {n}'
    out = out.replace(old, new)

# ---------- head, header, toolbar ----------
rep('<title>Z80 Bench</title>', '<title>MicroBee Bench</title>')
rep('<h1>Z80 Bench <span>· CPU and bus debugger</span></h1>', '<h1>MicroBee Bench <span>· Z80 Bench with the MicroBee\'s memory, 6545 screen and keyboard</span></h1>')
rep('''.grid { display: grid;''', '''#pScreen { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 2; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen { grid-column: 1 / -1; } }
.scrrow { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.scrleft { flex: 3 1 480px; min-width: 0; max-width: var(--scrw, 880px); }
.scrright { flex: 1 1 250px; max-width: 340px; min-width: 0; }
.keyhead { font-weight: 600; font-size: 13px; margin-bottom: 6px; display: flex; justify-content: space-between; gap: 8px; }
.keyhead .aside { font-weight: 400; color: var(--muted); }
.screenwrap { background: #0a0804; border-radius: 6px; padding: 12px; }
#beeScreen { display: block; width: 100%; aspect-ratio: 4 / 3; outline: none; border-radius: 3px; cursor: text; }
#beeScreen:focus { box-shadow: 0 0 0 2px var(--sel); }
.scrinfo { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: 12.5px; color: var(--muted); }
.scrinfo b { color: var(--fg); font-weight: 600; }
.keyrow { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.keyrow button { min-width: 54px; }
.keyrow button.down { background: var(--sel); color: #fff; }
#typeIn { width: 100%; min-height: 58px; font-family: var(--font-mono); font-size: 13px; }
.romlist { font-size: 12.5px; width: 100%; border-collapse: collapse; margin-top: 8px; }
.romlist td { padding: 2px 6px 2px 0; vertical-align: top; }
.romlist td:first-child { white-space: nowrap; color: var(--muted); }
.grid { display: grid;''')
rep('''    <button id="btnRun">Run<kbd>R</kbd></button>''', '''    <button id="btnRun">Run<kbd>R</kbd></button>
    <button id="btnBeeReset" type="button" title="The RESET key: the Z80 restarts at 0000h and reads NOPs up to the ROM at 8000h. RAM is kept, so BASIC finds the program still there">RESET key</button>
    <button id="btnPower" type="button" title="A MicroBee with a flat backup battery, switched off and on: RAM, screen RAM and the programmable characters lose their contents">Power off and on</button>''')
rep('''        <option value="max" selected>Full speed</option>''', '''        <option value="real" selected>Real speed (2 MHz)</option>
        <option value="max">Full speed</option>''')
rep("let running = false, runRate = 'max',", "let running = false, runRate = 'real',")

# ---------- panels ----------
rep('''  <div class="grid">
    <div class="col">''', '''  <div class="grid">
    <section class="panel" id="pScreen">
      <h2>Screen <span class="aside"><span id="scrMode">64 × 16</span> · <label class="inline" for="scrSize">Size <select id="scrSize"><option value="640">Medium</option><option value="880" selected>Large</option><option value="0">Full width</option></select></label> · <label class="inline" for="scrTint">Tube <select id="scrTint"><option value="amber" selected>Amber</option><option value="green">Green</option><option value="white">White</option></select></label></span></h2>
      <div class="scrrow">
        <div class="scrleft">
          <div class="screenwrap"><canvas id="beeScreen" width="1024" height="768" tabindex="0" aria-label="MicroBee screen: click it, then type"></canvas></div>
          <div class="scrinfo"><span>Keyboard <b id="kbFocus">click the screen to type</b></span><span>Characters <b id="chrInfo">stand-in</b></span><span>Speaker <b id="spkInfo">quiet</b></span><span>Frame <b id="frameNo">0</b></span></div>
        </div>
        <div class="scrright" id="pKeys">
          <div class="keyhead">Keyboard <span class="aside">60 keys, read through the 6545</span></div>
          <div class="keyrow" id="keyBtns"></div>
          <label class="inline" for="typeIn" style="margin-top:10px">Type into the MicroBee</label>
          <textarea id="typeIn" spellcheck="false" placeholder="10 FOR I=1 TO 5&#10;20 PRINT I, I*I&#10;30 NEXT I&#10;RUN"></textarea>
          <div class="row"><button id="btnType" class="primary" type="button">Type it</button><span class="msg" id="typeMsg"></span></div>
          <p class="hint">Click the screen and type. Esc is ESC, Backspace is BS, Delete is DEL, the down arrow is LINE FEED, Caps Lock is LOCK, End or Pause is BREAK, and Ctrl with a letter is CTRL. The buttons hold a key down for as long as you press them; Type it presses the keys one by one at typing speed.</p>
          <p class="hint">The keyboard has no port of its own. The 6545's address lines MA4–MA9 pick one key at a time, and a key that is down pulls the chip's light pen input; the ROM asks the 6545 to put one key's address on those lines and then looks for the light pen flag.</p>
        </div>
      </div>
      <p class="hint">64 characters by 16 lines from the 2K screen RAM at F000h. Each cell is 8 × 16 dots, taken from the character ROM, or from the programmable character RAM at F800h when bit 7 of the screen byte is set (how the MicroBee draws its graphics). The 6545 sets the timing: 96 character clocks by 313 lines once BASIC has programmed it, giving 15,625 Hz lines and 49.92 Hz frames.</p>
    </section>
    <div class="col">''')

rep('''      <section class="panel">
        <h2>Program''', '''      <section class="panel" id="pRom">
        <h2>MicroBee <span class="aside" id="romInfo">no ROMs loaded</span></h2>
        <div class="row"><button id="btnRom" class="primary" type="button">Load ROMs…</button><button id="btnRomClear" type="button" hidden>Remove ROMs</button><input type="file" id="romIn" hidden multiple accept=".rom,.bin,.zip"></div>
        <table class="romlist" id="romList"></table>
        <div class="fieldgrid" style="margin-top:8px">
          <label for="ramK">RAM</label>
          <select id="ramK">
            <option value="16" selected>16K (0000–3FFF)</option>
            <option value="32">32K (0000–7FFF)</option>
          </select>
        </div>
        <div class="msg" id="romMsg"></div>
        <p class="hint">Load the ROMs of your own machine, several files at once if you like (zip files are opened): the 16K BASIC as one file or as its four 4K EPROMs, the 2K character ROM, and optionally EDASM (8K) and the network ROM (4K). The bench tells them apart by size and file name and keeps them in this browser only; they are copyright, so none is included. Without a character ROM the screen uses stand-in characters drawn by your browser. Without BASIC the bench runs whatever you load in Program at 8000h, as a bare MicroBee.</p>
      </section>

      <section class="panel">
        <h2>Program''')

# System panel: the MicroBee's memory map instead of the generic memory settings
sys_start = out.index('        <div class="fieldgrid">\n          <label for="memSize">')
sys_end = out.index('        <div class="msg" id="portList"></div>') + len('        <div class="msg" id="portList"></div>')
out = out[:sys_start] + '''        <table class="memmap mono" style="font-size:12.5px;width:100%;border-collapse:collapse">
          <tr><td>0000–3FFF</td><td>RAM, eight 6116s (16K)</td></tr>
          <tr><td>4000–7FFF</td><td>RAM, eight more (32K)</td></tr>
          <tr><td>8000–BFFF</td><td>BASIC, four 2532 EPROMs</td></tr>
          <tr><td>C000–DFFF</td><td>EDASM, two EPROMs</td></tr>
          <tr><td>E000–EFFF</td><td>Network ROM</td></tr>
          <tr><td>F000–F7FF</td><td>Screen RAM (or the character ROM)</td></tr>
          <tr><td>F800–FFFF</td><td>Programmable character RAM</td></tr>
          <tr><td>Ports 00–03</td><td>Z80 PIO: A data, A control, B data, B control</td></tr>
          <tr><td>Port 0B</td><td>D0: character ROM at F000h</td></tr>
          <tr><td>Ports 0C, 0D</td><td>6545: status / register number, register</td></tr>
        </table>
        <p class="hint">CPU clock 12 MHz ÷ 6 = 2 MHz with no wait states. There is no ROM at 0000h: after a reset the data bus buffer is off, so the Z80 reads 00h (NOP) and runs up through memory until the ROM answers at 8000h, 66 ms later. Address line A4 is not decoded, so every port also answers 10h higher. PIO port B: bit 0 cassette in, 1 cassette out, 2–5 RS-232, 6 speaker.</p>''' + out[sys_end:]

# ---------- script ----------
rep('<script src="src/z80asm.js"></script>', '<script src="src/z80asm.js"></script>\n<script src="src/memchips.js"></script>\n<script src="src/microbee.js"></script>')
rep('''const mem = new Uint8Array(65536);
let memSize = 4096, mirror = false;
const portIn = new Map();
let inDefault = 0xFF;''', '''const bee = new MicroBee(null, { ramK: 16 });
const portIn = new Map();''')
rep('''  read(a) { if (a < memSize) return mem[a]; return mirror ? mem[a % memSize] : 0xFF; },
  write(a, v) { disDirty = true; if (a < memSize) mem[a] = v; else if (mirror) mem[a % memSize] = v; },
  input(p) { const lo = p & 0xFF; const v = portIn.has(lo) ? portIn.get(lo) : inDefault; ioLog.push({ dir: 'IN', p, v, t: tTotal }); trimLog(); return v; },
  output(p, v) { portOut.set(p & 0xFF, v); ioLog.push({ dir: 'OUT', p, v, t: tTotal }); trimLog(); }''', '''  read(a) { return bee.read(a & 0xFFFF); },
  peek(a) { return bee.peek(a & 0xFFFF); },
  write(a, v) { disDirty = true; bee.write(a & 0xFFFF, v & 0xFF); },
  input(p) { const v = bee.input(p); ioLog.push({ dir: 'IN', p, v, t: tTotal }); trimLog(); return v; },
  output(p, v) { bee.output(p, v); portOut.set(p & 0xFF, v); ioLog.push({ dir: 'OUT', p, v, t: tTotal }); trimLog(); }''')
rep('const cpu = new Z80(bus);', 'const cpu = new Z80(bus);\nbee.cpu = cpu;\nbee.clockBase = () => tTotal;')
rep('      const mapped = a < memSize || mirror;', '      const mapped = beeMapped(a);')
rep("  $('memInfo').textContent = (memSize / 1024) + ' KB installed';", "  $('memInfo').textContent = (roms.basic ? 'BASIC ROM, ' : progRom ? 'your program at 8000h, ' : 'no ROM, ') + bee.ramK + 'K RAM';")
rep("  const pl = [...portIn.entries()].sort((a, b) => a[0] - b[0]).map(([p, v]) => `${h2(p)}h→${h2(v)}h`).join('  ');\n  $('portList').textContent = pl ? 'Input ports: ' + pl + '  (click Set with an empty value to remove)' : '';\n", '')
rep('  renderPins(); renderRegs(); renderStops(); renderDebug(); bmpDraw(); renderTiming(); renderDis(focus); renderMem(focus); renderIO();',
    '  renderPins(); renderRegs(); renderStops(); renderDebug(); bmpDraw(); renderTiming(); renderDis(focus); renderMem(focus); renderIO(); drawScreen();')
rep('const MAPPED = a => a < memSize || mirror;', '''function beeMapped(a) { return a < bee.ramTop() || a >= 0xF000 || (a >= 0x8000 && (progRom || bee.romIn[(a - 0x8000) >> 12])); }
const MAPPED = beeMapped;''')
rep('''  if ($('clearFirst').checked) mem.fill(0);
  let total = 0, outside = 0; const ranges = [];
  for (const c of chunks) {
    c.bytes.forEach((v, i) => { const a = (c.addr + i) & 0xFFFF; if (a >= memSize) outside++; mem[a] = v; });''', '''  if ($('clearFirst').checked) { bee.ram.fill(0); if (!roms.basic) { for (let i = 0; i < 0x7000; i++) if (!bee.romIn[i >> 12]) bee.rom[i] = 0xFF; progRom = false; } }
  let total = 0, outside = 0; const ranges = [];
  for (const c of chunks) {
    c.bytes.forEach((v, i) => { const a = (c.addr + i) & 0xFFFF; if (!beePoke(a, v)) outside++; });''')
rep(" won't be visible to the CPU; raise Installed memory in the System panel.", " fall where the MicroBee has no memory (above the RAM and below 8000h), or in a ROM socket that holds one of your ROMs.")
rep('''  $('memSize').onchange = () => { memSize = +$('memSize').value; disDirty = true; render(); };
  $('unmapped').onchange = () => { mirror = $('unmapped').value === 'mirror'; disDirty = true; render(); };
  hexField('intVec', v => { cpu.intVector = v; });
  hexField('inDefault', v => { inDefault = v; });
  $('btnPort').onclick = () => {
    const p = parseInt($('portNo').value, 16), v = parseInt($('portVal').value, 16);
    if (isNaN(p)) return;
    if (isNaN(v)) portIn.delete(p & 0xFF); else portIn.set(p & 0xFF, v & 0xFF);
    render();
  };''', '''  bindBee();''')
rep("const BMP = { size: 0x10000, read: a => mem[a], has: () => true, what: 'memory' };", "const BMP = { size: 0x10000, read: a => bee.peek(a), has: a => a === undefined || beeMapped(a), what: 'memory' };")
rep('''  cpu.nmiPending = false;
  mem.fill(0);
  resetCPU();''', '''  cpu.nmiPending = false;
  bee.ram.fill(0); bee.vram.fill(0x20); bee.pcg.fill(0); typeQ.length = 0; bee.releaseAll();
  resetCPU();''')
rep("  setStatus('Master reset: ROM and RAM (all 64K) cleared; all breakpoints and stops removed; input pins released');",
    "  setStatus('Master reset: RAM, screen RAM and programmable characters cleared (the ROMs are kept); all breakpoints and stops removed; input pins released');")
rep('''title="Clears ROM, RAM, every breakpoint and stop, and returns all input pins to their normal level, then resets the CPU. Your source in the editor is kept."''',
    '''title="Clears RAM, screen RAM and the programmable characters, every breakpoint and stop, and returns all input pins to their normal level, then resets the CPU. The ROMs and your source in the editor are kept."''')
# a CPU reset is the board's RESET line: the power-on jump is armed again and the character ROM latch cleared
rep('''  cpu.reset(); cpu.intLine = pins.int === 0;
  timeline = null;''', '''  cpu.reset(); cpu.intLine = pins.int === 0; bee.boot = true; bee.romLatch = 0; bee.timeReset();
  timeline = null;''')
rep("  setStatus('CPU reset: PC = 0000h');", "  setStatus('CPU reset: PC = 0000h. The Z80 reads NOPs from here up to the ROM at 8000h');")
# real speed: run the MicroBee's own clock rate, and feed typed keys as emulated time passes
rep('''  // full speed
  const t0 = performance.now();
  let last = null, stall = null;
  while (performance.now() - t0 < 12) {
    for (let k = 0; k < 400; k++) {''', '''  // full speed, or real speed: as many T-states as 2 MHz gives for the time since the last frame
  const t0 = performance.now();
  let last = null, stall = null;
  const budget = runRate === 'real' ? Math.min(dt, 100) * BEE.CPU_HZ / 1000 : Infinity;
  let spent = 0;
  while (performance.now() - t0 < 12 && spent < budget) {
    for (let k = 0; k < 400 && spent < budget; k++) {
      if (typeQ.length && tTotal >= typeAt) typeNext();''')
rep('''        const r = tick();
        if (pinHit) { watchStop(takePin()); return; }
        if (r === 'done') { const wn = stopCheck(); if (wn != null) { watchStop(wn); return; } if (checkBoundary()) return; }
        if (r === 'wait' || r === 'busreq' || r === 'reset' || r === 'noclock') { stall = r; break; }
        continue;''', '''        const r = tick(); spent++;
        if (pinHit) { watchStop(takePin()); return; }
        if (r === 'done') { const wn = stopCheck(); if (wn != null) { watchStop(wn); return; } if (checkBoundary()) return; }
        if (r === 'wait' || r === 'busreq' || r === 'reset' || r === 'noclock') { stall = r; break; }
        continue;''')
rep('''      tTotal += cycleT(cyc); instrCount++; last = cyc;
      if (checkBoundary()) { finishFast(last, pc); return; }''', '''      const ct = cycleT(cyc); tTotal += ct; spent += ct; instrCount++; last = cyc;
      if (checkBoundary()) { finishFast(last, pc); return; }''')
rep("  if (stall) stalledMsg(stall); else setStatus('Running at full speed', false, true);",
    "  if (stall) stalledMsg(stall); else setStatus(runRate === 'real' ? 'Running at 2 MHz' : 'Running at full speed', false, true);")
rep("  if (runRate !== 'max') {\n    acc += dt", "  if (runRate !== 'max' && runRate !== 'real') {\n    acc += dt")

# ---------- MicroBee code: ROMs, screen, keyboard, typing ----------
rep('''// ---------- init ----------''', r'''// ---------- MicroBee: ROMs, screen, keyboard ----------
// The ROM sockets as the user filled them. basic is always a 16K image (parts says which quarters are in it).
const roms = { basic: null, chr: null, edasm: null, net: null };
const romNames = { basic: '', chr: '', edasm: '', net: '' };
let basicParts = 0, edasmParts = 0, progRom = false;
const LS_ROM = 'microbeebench.rom.', LS_RAM = 'microbeebench.ramK';
const ROM_WHAT = { basic: ['BASIC', '8000h–BFFFh, 16K'], chr: ['Characters', '2K'], edasm: ['EDASM', 'C000h–DFFFh, 8K'], net: ['Network', 'E000h–EFFFh, 4K'] };
function beePoke(a, v) {         // Program loads: RAM, an empty ROM socket (as if burning an EPROM), or the video memories
  if (a < 0x8000) { if (a >= bee.ramTop()) return false; bee.ram[a] = v; return true; }
  if (a < 0xF000) { if (bee.romIn[(a - 0x8000) >> 12]) return false; bee.rom[a - 0x8000] = v; progRom = true; return true; }
  if (a < 0xF800) bee.vram[a & 0x7FF] = v; else bee.pcg[a & 0x7FF] = v;
  return true;
}
function romCrc(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return (~c >>> 0).toString(16).padStart(8, '0'); }
// Stand-in characters for a bench with no character ROM: the browser's own monospace face, drawn into 8 x 16 cells
let standIn = null;
function standInChars() {
  if (standIn) return standIn;
  standIn = new Uint8Array(2048);
  const c = document.createElement('canvas'); c.width = 8; c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true }); g.font = '13px monospace'; g.textBaseline = 'alphabetic';
  for (let ch = 32; ch < 127; ch++) {
    g.fillStyle = '#000'; g.fillRect(0, 0, 8, 16); g.fillStyle = '#fff'; g.fillText(String.fromCharCode(ch), 0, 11, 8);
    const d = g.getImageData(0, 0, 8, 16).data;
    for (let y = 0; y < 16; y++) { let b = 0; for (let x = 0; x < 8; x++) if (d[(y * 8 + x) * 4] > 110) b |= 0x80 >> x; standIn[ch * 16 + y] = b; }
  }
  return standIn;
}
// Put the sockets' contents into the machine
function fitRoms() {
  const keep = progRom && !roms.basic ? bee.rom.slice() : null;
  bee.clearRoms();
  if (keep) bee.rom.set(keep);
  if (roms.basic) { for (let i = 0; i < 4; i++) if (basicParts & 1 << i) bee.loadRom(i * 0x1000, roms.basic.subarray(i * 0x1000, (i + 1) * 0x1000)); progRom = false; }
  if (roms.edasm) for (let i = 0; i < 2; i++) if (edasmParts & 1 << i) bee.loadRom(0x4000 + i * 0x1000, roms.edasm.subarray(i * 0x1000, (i + 1) * 0x1000));
  if (roms.net) bee.loadRom(0x6000, roms.net);
  if (roms.chr) bee.loadChr(roms.chr); else { bee.chr.set(standInChars()); bee.chrIn = false; }
}
function romSave() {
  for (const k of Object.keys(roms)) {
    try {
      if (!roms[k]) { localStorage.removeItem(LS_ROM + k); continue; }
      let s = ''; for (let i = 0; i < roms[k].length; i += 4096) s += String.fromCharCode(...roms[k].subarray(i, i + 4096));
      localStorage.setItem(LS_ROM + k, btoa(s) + '|' + (k === 'basic' ? basicParts : k === 'edasm' ? edasmParts : 1) + '|' + romNames[k]);
    } catch (e) {}
  }
}
function romRestore() {
  let any = false;
  for (const k of Object.keys(roms)) {
    let s = null; try { s = localStorage.getItem(LS_ROM + k); } catch (e) {}
    if (!s) continue;
    const [b64, parts, name] = s.split('|'); const bin = atob(b64); const b = new Uint8Array(bin.length); for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
    roms[k] = b; romNames[k] = name || k; if (k === 'basic') basicParts = +parts || 15; if (k === 'edasm') edasmParts = +parts || 3; any = true;
  }
  return any;
}
// Which socket a file belongs in, from its size and name. Returns [slot, part] or a sentence saying why not.
function romKind(name, len) {
  const n = name.toLowerCase().replace(/^.*[\\/]/, '');
  if (len === 32) return 'the 82S123 PROM: not needed, the bench works out what that chip does';
  if (len === 2048) return ['chr', 0];
  if (len === 16384) return ['basic', -1];
  if (len === 8192) return /bas/.test(n) ? 'an 8K BASIC image: load the 16K file, or the four 4K EPROMs' : ['edasm', -1];
  if (len === 4096) {
    if (/net/.test(n)) return ['net', 0];
    const m = /(?:_|-|\b|rom)([a-d])\.[a-z0-9]+$/.exec(n) || /([a-d])\.[a-z0-9]+$/.exec(n);
    if (/edasm|edas|asm/.test(n)) return m && 'ab'.includes(m[1]) ? ['edasm', 'ab'.indexOf(m[1])] : '4K, EDASM by its name, but which half? End the name in a or b';
    const ic = /(?:ic|u)(25|27|28|30|31|33|34)/.exec(n);
    if (ic) { const i = ['25', '27', '28', '30', '31', '33', '34'].indexOf(ic[1]); return i < 4 ? ['basic', i] : i < 6 ? ['edasm', i - 4] : ['net', 0]; }
    if (m) return ['basic', 'abcd'.indexOf(m[1])];
    return '4K, but the name does not say which socket: end it in a, b, c or d for the BASIC EPROMs, or include "net" or "edasm"';
  }
  return len + ' bytes: not a MicroBee ROM size (2K characters, 4K EPROM, 8K EDASM, 16K BASIC)';
}
// A zip's files (stored or deflated), read from its central directory
async function unzipAll(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  let e = bytes.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return out;
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let i = 0; i < n && dv.getUint32(p, true) === 0x02014b50; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl));
    const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = bytes.subarray(ds, ds + csize);
    if (!name.endsWith('/')) {
      if (method === 0) out.push({ name, bytes: raw.slice() });
      else if (method === 8 && typeof DecompressionStream === 'function') { try { out.push({ name, bytes: new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) }); } catch (err) {} }
    }
    p += 46 + nl + xl + cl;
  }
  return out;
}
async function romFiles(list) {
  const files = [];
  for (const f of list) {
    const b = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) { for (const z of await unzipAll(b)) if (/\.(rom|bin)$/i.test(z.name)) files.push(z); }
    else files.push({ name: f.name, bytes: b });
  }
  const got = [], not = []; let whole16 = false;
  // a 16K BASIC image wins over loose quarters in the same batch
  files.sort((a, b) => a.bytes.length - b.bytes.length);
  for (const f of files) {
    const k = romKind(f.name, f.bytes.length), short = f.name.replace(/^.*[\\/]/, '');
    if (typeof k === 'string') { if (f.bytes.length !== 32 || files.length === 1) not.push(short + ': ' + k); continue; }
    const [slot, part] = k;
    if (slot === 'basic') {
      if (part < 0) { roms.basic = f.bytes.slice(); basicParts = 15; romNames.basic = short; whole16 = true; }
      else { if (!roms.basic || basicParts === 15 && !whole16 && !got.includes('basic')) { roms.basic = new Uint8Array(16384).fill(0xFF); basicParts = 0; } roms.basic.set(f.bytes, part * 4096); basicParts |= 1 << part; romNames.basic = short.replace(/[_-]?[a-d](\.[a-z0-9]+)$/i, '$1'); }
    } else if (slot === 'edasm') {
      if (part < 0) { roms.edasm = f.bytes.slice(); edasmParts = 3; romNames.edasm = short; }
      else { if (!roms.edasm) { roms.edasm = new Uint8Array(8192).fill(0xFF); edasmParts = 0; } roms.edasm.set(f.bytes, part * 4096); edasmParts |= 1 << part; romNames.edasm = short.replace(/[_-]?[ab](\.[a-z0-9]+)$/i, '$1'); }
    } else { roms[slot] = f.bytes.slice(); romNames[slot] = short; }
    if (!got.includes(slot)) got.push(slot);
  }
  if (got.length) { romSave(); fitRoms(); }
  const msg = [];
  if (got.length) msg.push('Loaded ' + got.map(k => ROM_WHAT[k][0]).join(', ') + '.');
  if (roms.basic && basicParts !== 15) msg.push('BASIC is missing EPROM ' + 'abcd'.split('').filter((c, i) => !(basicParts & 1 << i)).join(', ') + '.');
  if (not.length) msg.push('Not used: ' + not.join('; ') + '.');
  if (!files.length) msg.push('No .rom or .bin files found.');
  $('romMsg').className = 'msg ' + (not.length || !got.length ? 'err' : 'ok'); $('romMsg').textContent = msg.join(' ');
  romUi(); if (got.length) powerCycle(true); else render();
}
function romUi() {
  const have = Object.keys(roms).filter(k => roms[k]);
  $('romInfo').textContent = have.length ? have.map(k => ROM_WHAT[k][0]).join(' · ') : 'no ROMs loaded';
  $('btnRomClear').hidden = !have.length;
  $('romList').innerHTML = '';
  for (const k of Object.keys(roms)) {
    const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td');
    a.textContent = ROM_WHAT[k][0]; b.textContent = roms[k] ? `${romNames[k]} · CRC ${romCrc(roms[k])}${k === 'basic' && basicParts !== 15 ? ' · incomplete' : ''}` : `empty (${ROM_WHAT[k][1]})`;
    tr.append(a, b); $('romList').appendChild(tr);
  }
  $('chrInfo').textContent = roms.chr ? 'character ROM' : 'stand-in (no character ROM)';
}
function powerCycle(quiet) {
  if (running) stopRun();
  bee.powerOn(); bee.cpu = cpu; resetCPU(); typeQ.length = 0; frameNo = 0;
  if (!quiet) setStatus('Power off and on: RAM holds whatever it woke with; the CPU starts at 0000h and runs up to the ROM');
  disDirty = true; render();
}
// screen
const scr = { ctx: null, img: null, w: 0, h: 0 };
const TINTS = { amber: [255, 176, 0], green: [80, 255, 120], white: [232, 238, 245] };
let frameNo = 0, tint = 'amber', spkLast = 0, spkEdges = 0, spkSeenT = 0;
function drawScreen() {
  if (!scr.ctx) { scr.ctx = $('beeScreen').getContext('2d'); scr.off = document.createElement('canvas'); scr.octx = scr.off.getContext('2d'); }
  const { w, h } = bee.size();
  if (w !== scr.w || h !== scr.h) { if (!w || !h || w > 1024 || h > 640) return; scr.w = scr.off.width = w; scr.h = scr.off.height = h; scr.img = scr.octx.createImageData(w, h); }
  frameNo = Math.floor(tTotal / bee.frameT());
  bee.render(scr.img.data, TINTS[tint], [10, 8, 4], frameNo);
  scr.octx.putImageData(scr.img, 0, 0); scr.ctx.imageSmoothingEnabled = false; scr.ctx.drawImage(scr.off, 0, 0, 1024, 768);
  $('scrMode').textContent = `${bee.cols()} × ${bee.rows()}`;
  $('frameNo').textContent = frameNo.toLocaleString('en-AU');
  $('spkInfo').textContent = tTotal - spkSeenT < BEE.CPU_HZ / 4 && spkSeenT ? 'sounding' : 'quiet';
}
bee.onPortB = (v, t) => { const s = v >> 6 & 1; if (s !== spkLast) { spkLast = s; spkSeenT = t; } };
// keyboard: host keys held down -> matrix keys
const held = new Map();      // host code -> [bee key, needs shift, needs ctrl]
const btnHeld = new Set();
function applyKeys() {
  bee.releaseAll(); let shift = false, ctrl = false;
  for (const [k, s, c] of held.values()) { bee.setKey(k, true); if (s) shift = true; if (c) ctrl = true; }
  for (const k of btnHeld) bee.setKey(k, true);
  if (shift) bee.setKey('SHIFT', true);
  if (ctrl) bee.setKey('CTRL', true);
  for (const b of document.querySelectorAll('#keyBtns button')) b.classList.toggle('down', btnHeld.has(b.dataset.k));
}
const HOST_SPECIAL = { Enter: 'CR', Escape: 'ESC', Backspace: 'BS', Tab: 'TAB', Delete: 'DEL', ArrowDown: 'LF', ArrowLeft: 'BS', End: 'BREAK', Pause: 'BREAK', CapsLock: 'LOCK', ' ': 'SPACE' };
function hostKey(e, down) {
  if (e.metaKey || e.altKey) return;
  if (!down) { if (held.delete(e.code)) applyKeys(); return; }
  let k = null;
  if (HOST_SPECIAL[e.key]) k = [HOST_SPECIAL[e.key], e.shiftKey, e.ctrlKey];
  else if (e.ctrlKey) { if (/^[a-z@\[\\\]^]$/i.test(e.key)) k = [e.key.toUpperCase(), false, true]; else return; }
  else if (e.key.length === 1) k = beeKeyFor(e.key);
  if (!k) return;
  e.preventDefault();
  held.set(e.code, k); applyKeys();
  if (!running && $('beeScreen') === document.activeElement) setStatus('Key held, but the CPU is not running: press Run so the ROM can read it', true);
}
// typing a text: hold each key for 5 frames, release for 5, wait longer after RETURN
const typeQ = []; let typeAt = 0, typeDown = false;
function typeText(s) {
  for (const ch of s.replace(/\r\n?/g, '\n')) { const k = beeKeyFor(ch); if (k) typeQ.push(k); }
  typeAt = tTotal; typeDown = false;
}
function typeNext() {
  const F = bee.frameT();
  if (!typeDown) { const [k, sh] = typeQ[0]; bee.releaseAll(); bee.setKey(k, true); if (sh) bee.setKey('SHIFT', true); typeDown = true; typeAt = tTotal + 5 * F; return; }
  const [k] = typeQ.shift(); bee.releaseAll(); applyKeys(); typeDown = false;
  typeAt = tTotal + (k === 'CR' ? 25 : 5) * F;
  if (!typeQ.length) { $('typeMsg').className = 'msg ok'; $('typeMsg').textContent = 'Typed.'; }
}
function bindBee() {
  $('btnBeeReset').onclick = () => { resetCPU(); setStatus('RESET key: the Z80 restarts at 0000h; RAM is kept'); startRun(); };
  $('btnPower').onclick = () => powerCycle(false);
  const setSize = v => { document.documentElement.style.setProperty('--scrw', +v ? v + 'px' : 'none'); $('scrSize').value = v; try { localStorage.setItem('microbeebench.scrSize', v); } catch (e) {} };
  let sz = null, tn = null; try { sz = localStorage.getItem('microbeebench.scrSize'); tn = localStorage.getItem('microbeebench.tint'); } catch (e) {}
  setSize(['640', '880', '0'].includes(sz) ? sz : '880');
  $('scrSize').onchange = () => setSize($('scrSize').value);
  if (TINTS[tn]) { tint = tn; $('scrTint').value = tn; }
  $('scrTint').onchange = () => { tint = $('scrTint').value; try { localStorage.setItem('microbeebench.tint', tint); } catch (e) {} drawScreen(); };
  $('btnRom').onclick = () => $('romIn').click();
  $('romIn').onchange = () => { romFiles([...$('romIn').files]); $('romIn').value = ''; };
  $('btnRomClear').onclick = () => { for (const k of Object.keys(roms)) { roms[k] = null; romNames[k] = ''; } basicParts = edasmParts = 0; progRom = false; romSave(); fitRoms(); $('romMsg').className = 'msg'; $('romMsg').textContent = 'ROMs removed from this browser.'; romUi(); powerCycle(true); };
  $('ramK').onchange = () => { bee.setRamK(+$('ramK').value); try { localStorage.setItem(LS_RAM, bee.ramK); } catch (e) {} disDirty = true; powerCycle(false); };
  const c = $('beeScreen');
  c.addEventListener('keydown', e => hostKey(e, true));
  c.addEventListener('keyup', e => hostKey(e, false));
  c.addEventListener('focus', () => { $('kbFocus').textContent = 'typing goes to the MicroBee'; });
  c.addEventListener('blur', () => { held.clear(); applyKeys(); $('kbFocus').textContent = 'click the screen to type'; });
  c.addEventListener('pointerdown', () => { if (!running) startRun(); });
  const kb = $('keyBtns');
  for (const k of ['BREAK', 'ESC', 'CR', 'SHIFT', 'CTRL', 'LOCK', 'LF', 'BS', 'DEL', 'TAB']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = { CR: 'RETURN', LF: 'LINE FEED', BS: 'BACK SPACE' }[k] || k; b.dataset.k = k; b.title = k + ' key';
    const up = () => { btnHeld.delete(k); applyKeys(); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); btnHeld.add(k); applyKeys(); if (!running) startRun(); });
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
    kb.appendChild(b);
  }
  $('btnType').onclick = () => {
    const s = $('typeIn').value; if (!s.trim()) return;
    typeText(s.endsWith('\n') ? s : s + '\n'); $('typeMsg').className = 'msg'; $('typeMsg').textContent = `Typing ${typeQ.length} keys…`;
    if (!running) startRun();
  };
}

// ---------- init ----------
window.beeBench = { bee, cpu, roms, render: () => { disDirty = true; render(); }, loadRoms: romFiles };''')
rep('''portIn.set(0x02, 0x5A);
setMode(savedMode === 'hex' ? 'hex' : 'asm');
loadProgram();
if ($('loadMsg').classList.contains('ok')) $('loadMsg').textContent += ' Press Step instruction to begin.';''', '''setMode(savedMode === 'hex' ? 'hex' : 'asm');
try { const rk = +localStorage.getItem(LS_RAM); if ([16, 32].includes(rk)) { bee.setRamK(rk); $('ramK').value = rk; } } catch (e) {}
const hadRoms = romRestore();
fitRoms(); romUi();
if (roms.basic) {
  powerCycle(true);
  $('romMsg').className = 'msg ok'; $('romMsg').textContent = 'ROMs kept in this browser. Press Run.';
  setStatus('BASIC ROM loaded: press Run, then click the screen and type');
} else {
  loadProgram();
  if ($('loadMsg').classList.contains('ok')) $('loadMsg').textContent += ' No BASIC ROM is loaded, so this runs as the MicroBee\\'s own program at 8000h: press Run. Load your ROMs in the MicroBee panel to run BASIC.';
}
render();''')
# sample program: a bare-machine demo instead of the port counter
s0 = out.index('const SAMPLE_ASM = `'); s1 = out.index('\n`;', s0) + 3
out = out[:s0] + r'''const SAMPLE_ASM = `; Sample program for a bare MicroBee (no ROMs). It sits at 8000h, where the
; Z80 arrives after reading NOPs all the way up from 0000h.
; It programs the 6545, writes a title to the screen RAM at F000h, then tests
; the 64 key positions one by one and shows each as . (up) or # (down).
        ORG  8000h
        ld   sp,4000h
        ld   hl,crt         ; 6545 registers R0-R15
        ld   b,0
init:   ld   a,b
        out  (0Ch),a
        ld   a,(hl)
        out  (0Dh),a
        inc  hl
        inc  b
        ld   a,b
        cp   16
        jr   nz,init
        ld   hl,0F000h      ; clear the screen
        ld   de,0F001h
        ld   bc,03FFh
        ld   (hl),' '
        ldir
        ld   hl,title
        ld   de,0F000h
copy:   ld   a,(hl)
        or   a
        jr   z,scan
        ld   (de),a
        inc  hl
        inc  de
        jr   copy
scan:   ld   c,0            ; key number: column * 8 + row
        ld   hl,0F080h      ; draw from line 2
key:    ld   a,1
        out  (0Bh),a        ; keep the display scan away from the keys
        ld   a,18           ; update address = key number * 16 (MA4-MA9)
        out  (0Ch),a
        ld   a,c
        rrca
        rrca
        rrca
        rrca
        and  0Fh
        out  (0Dh),a
        ld   a,19
        out  (0Ch),a
        ld   a,c
        add  a,a
        add  a,a
        add  a,a
        add  a,a
        out  (0Dh),a
        ld   a,16
        out  (0Ch),a
        in   a,(0Dh)        ; empty the light pen register
        ld   a,31
        out  (0Ch),a
        out  (0Dh),a        ; ask the 6545 to show that address
wait:   in   a,(0Ch)
        bit  7,a            ; done?
        jr   z,wait
        ld   b,'.'
        bit  6,a            ; light pen flag: the key is down
        jr   z,up
        ld   b,'#'
up:     xor  a
        out  (0Bh),a        ; screen RAM back at F000h
        ld   (hl),b
        inc  hl
        inc  hl
        inc  c
        ld   a,c
        and  7
        jr   nz,key
        ld   de,64-16       ; next column of the matrix on the next line
        add  hl,de
        ld   a,c
        cp   64
        jr   nz,key
        jr   scan
crt:    db   95,64,75,55,18,9,16,18,48h,15,6Fh,15,0,0,0,0
title:  db   'MicroBee Bench: no ROM. Press keys (click the screen first)',0
`;''' + out[s1:]
rep("const LS_ASM = 'z80bench.asm';", "const LS_ASM = 'microbeebench.asm';")
out = out.replace("localStorage.getItem('z80bench.", "localStorage.getItem('microbeebench.").replace("localStorage.setItem('z80bench.", "localStorage.setItem('microbeebench.")

# the bench's C / S / R shortcuts must not fire while typing on the MicroBee screen
rep("    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;",
    "    if (e.target.closest('input, textarea, select, #beeScreen') || e.ctrlKey || e.metaKey || e.altKey) return;")
rep("  document.addEventListener('keydown', e => { if (!e.target.closest('input, textarea, select') && 'csr'.includes(e.key.toLowerCase())) snapshotPrevRegs(); }, true);",
    "  document.addEventListener('keydown', e => { if (!e.target.closest('input, textarea, select, #beeScreen') && 'csr'.includes(e.key.toLowerCase())) snapshotPrevRegs(); }, true);")

# the bench's own views must not act on the machine: a read at 8000h ends the power-on jump, so they look without touching
rep("disasm(bus.read, ", "disasm(viewRd, ", 4)
rep("      const v = bus.read(a);", "      const v = viewRd(a);")
rep("const peekB = a => bus.read(a & 0xFFFF);", "const peekB = a => viewRd(a & 0xFFFF);")
rep("inp.value = h2(bus.read(a));", "inp.value = h2(bee.peek(a));")
rep("if (save && !isNaN(v)) bus.write(a, v & 0xFF);", "if (save && !isNaN(v)) beePoke(a, v & 0xFF);")
rep("const cpu = new Z80(bus);", "const viewRd = a => bee.peekCpu(a);\nconst cpu = new Z80(bus);")

# ================= cassette and sound =================
rep('<script src="src/microbee.js"></script>', '<script src="src/microbeetape.js"></script>\n<script src="src/microbee.js"></script>')
rep("""      <section class="panel">
        <h2>Program""", """      <section class="panel" id="pTape">
        <h2>Cassette <span class="aside" id="tapeInfo">empty tape</span></h2>
        <div class="row"><button id="tapeRec" type="button" title="RECORD and PLAY together: what the MicroBee sends is recorded from here on, over anything already there">● Record</button><button id="tapePlay" type="button">▶ Play</button><button id="tapeStop" type="button">■ Stop</button><button id="tapeRew" type="button">⏮ Rewind</button></div>
        <div class="row" style="margin-top:6px"><button id="tapeLoad" type="button">Open WAV…</button><button id="tapeSave" type="button">Save WAV</button><button id="tapeNew" type="button">New tape</button><input type="file" id="tapeIn" hidden accept=".wav,audio/wav,audio/x-wav"></div>
        <div class="msg" id="tapeMsg"></div>
        <p class="hint">The MicroBee does not start or stop the recorder, so you work the keys as on the real thing. To save: press Record, then type <span class="mono">SAVE "NAME"</span>; press Stop when the prompt returns. To load: Rewind, type <span class="mono">LOAD</span>, then press Play. The tape runs only while the CPU runs, at the speed of the emulated clock, so Full speed winds through it faster. Save WAV gives a sound file a real MicroBee can load from a phone or computer, and Open WAV reads a recording of a real tape.</p>
      </section>

      <section class="panel">
        <h2>Program""")

# ================= memory chips and their faults =================
rep("""#pScreen { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 2; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen { grid-column: 1 / -1; } }""", """#pScreen, #pChips { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 3; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen, #pChips { grid-column: 1 / -1; } }
.chipgrp { margin: 6px 0 12px; }
.chipgrp h3 { font-size: 13px; margin: 0 0 6px; font-weight: 600; }
.chiptiles { display: flex; flex-wrap: wrap; gap: 8px; }
.ctile { border: 1px solid var(--line, #ccd); border-radius: 6px; padding: 6px; background: var(--bg); cursor: pointer; text-align: left; font: inherit; color: inherit; }
.ctile.sel { outline: 2px solid var(--sel); }
.ctile.fault { border-color: #c0392b; }
.ctile.logic { min-width: 74px; justify-content: center; }
.ctile.logic i { font-style: normal; font-size: 11px; opacity: .75; margin-right: 5px; }
.ctile.logic b { margin-right: 5px; }
.ctile.empty { opacity: .5; }
.ctile canvas { display: block; image-rendering: pixelated; background: #07090c; margin-bottom: 4px; width: 96px; height: 96px; }
.ctile b { font-size: 12.5px; } .ctile span { font-size: 11.5px; color: var(--muted); margin-left: 4px; }
.ctile .nf { color: #c0392b; display: block; margin: 0; }
.pinlist { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 18px; font-size: 12.5px; max-width: 560px; margin-top: 8px; }
.pinlist label { display: flex; align-items: center; gap: 6px; justify-content: space-between; }
.pinlist label.flt { color: #c0392b; font-weight: 600; }
.pinlist select { font-size: 12px; padding: 1px 4px; }""")
rep("""    </section>
    <div class="col">""", """    </section>
    <section class="panel" id="pChips">
      <h2>Chips <span class="aside" id="chipInfo">click a chip for its pins and faults</span></h2>
      <div class="chipgrp"><h3>Main board: screen RAM and programmable character RAM (6116, 2K × 8)</h3><div class="chiptiles" id="vTiles"></div></div>
      <div class="chipgrp"><h3>Main board: character ROM, 6545, PIO and the two keyboard chips</h3><div class="chiptiles" id="lTiles"></div></div>
      <div class="chipgrp"><h3 id="rTitle">Core board: eight 6116 static RAMs</h3><div class="chiptiles" id="rTiles"></div></div>
      <div class="chipgrp"><h3>Core board: seven 2732 EPROM sockets, 8000h–EFFFh</h3><div class="chiptiles" id="eTiles"></div></div>
      <div id="chipSel"></div>
      <p class="hint">Board numbers from the kit schematic: U5 and U18 on the main board, U1 to U24 on the core board (which has a U5 of its own). Each map shows a chip's 2048 bytes as bits, 16 bytes to a row, bit 7 on the left (white = 1). To simulate a fault, pick a chip, then set a pin: Open lifts it (an input then floats high), Low or High holds it there. An address pin fault makes the chip use the wrong cell; a data pin fault changes that bit on reads and writes; CE or OE held high takes the chip off the bus, and WE held high stops writes. Faults are listed under Debug, and Clear all there removes them too.</p>
    </section>
    <div class="col">""")
rep("  bee.render(scr.img.data, TINTS[tint], [10, 8, 4], frameNo);", "  bee.render(scr.img.data, TINTS[tint], [10, 8, 4], frameNo);\n  renderChips();")
rep("  for (const [n, v] of Object.entries(pinF)) items.push(['pfault:' + n, 'pin fault', faultText(n, v)]);",
    "  for (const [n, v] of Object.entries(pinF)) items.push(['pfault:' + n, 'pin fault', faultText(n, v)]);\n  for (const [key, pin, v] of bee.faultList()) { const c = bee.chipById[key]; items.push(['cfault:' + key + ':' + pin, 'chip fault', `${c.id} on the ${c.board} (${c.what}) pin ${pin} ${v === 'z' ? 'open' : v ? 'held high' : 'held low'}`]); }")
rep("else if (t === 'pfault') setPinFault(v, null);", "else if (t === 'pfault') setPinFault(v, null); else if (t === 'cfault') { const j = v.indexOf(':'); bee.setFault(v.slice(0, j), v.slice(j + 1), null); disDirty = true; chipSig = ''; }")
rep("$('dbgClear').onclick = () => { for (const n of Object.keys(pinF)) delete pinF[n];", "$('dbgClear').onclick = () => { bee.clearFaults(); disDirty = true; chipSig = ''; for (const n of Object.keys(pinF)) delete pinF[n];")
rep("""function bindBee() {""", r"""// ---------- memory chips ----------
let chipSel = 'MU5', chipSig = '', chipT = 0;
const tileCv = {};
const CHIP_NOTES = {
  '6545': 'What a fault here does: CS high, E not moving or RESET low take the chip off the bus (its ports read FFh); no CLK, or RESET low, and nothing is scanned: no picture and no keys. A data pin changes what is read and written. MA0–MA13 are the address to the screen RAM and, on MA4–MA9, to the keyboard. RA0–RA3 pick the line of each character; RA4 carries the update strobe that scans a key. LPEN stuck gives no keys. DISPLAY ENABLE low, or HSYNC or VSYNC stuck, is shown as a blank screen. CURSOR low hides the cursor; high shows it in every cell. Open means the pin is cut off and floats high.',
  'Z80 PIO': 'What a fault here does: CE or IORQ high, or M1 low, take the chip off the bus. C/D and B/A pick the register. PB0 is the cassette input, PB1 the cassette output, PB6 the speaker; a level held on a port B pin is what the machine and the outside see. Port A, the handshake lines and the interrupt lines show on the pins only: the machine does not use them.',
  '74LS151': 'I0–I7 are the eight key rows, S0–S2 (MA4–MA6) pick one, and W sends it, inverted, to the 6545\'s light pen input. A row input held low reads as a key down in every column.',
  '74LS156': 'SA, SB (MA7, MA8) and the two C inputs (MA9) pick one of eight columns, Y0–Y7, and pull it low. 1G and 2G are the strobes of the upper and lower four columns. A column output stuck high never scans its keys; stuck low, its keys are seen whichever column is addressed.',
  '2732': 'An empty socket has nothing to fault. The chips\' contents are not drawn here.',
  '2516': 'The character ROM is read by the video circuit all the time and by the Z80 when the latch at port 0Bh is set.'
};
function chipTiles() {
  $('rTitle').textContent = bee.ramK >= 32 ? 'Core board: sixteen 6116 static RAMs (2K × 8), 0000h–7FFFh' : 'Core board: eight 6116 static RAMs (2K × 8), 0000h–3FFFh';
  const sig = bee.chips.map(c => c.key + Object.keys(c.f).length).join() + chipSel + bee.romIn.join('') + bee.chrIn + progRom;
  if (sig === chipSig) return; chipSig = sig;
  if (!bee.chipById[chipSel]) chipSel = 'MU5';
  // RAM chips show their bits; ROMs and logic chips show their name only (a ROM's bits are its contents)
  const tile = c => { const n = Object.keys(c.f).length, ram = c.arr && !c.rom, empty = c.rom && (c.socket === undefined ? !bee.chrIn : !bee.romIn[c.socket] && !progRom); return `<button type="button" class="ctile${ram ? '' : ' logic'}${c.key === chipSel ? ' sel' : ''}${n ? ' fault' : ''}${empty ? ' empty' : ''}" data-id="${c.key}" title="${c.id} on the ${c.board}: ${c.part}, ${c.what}, ${c.range}">${ram ? '<canvas width="128" height="128"></canvas>' : `<i>${c.part}</i>`}<b>${c.id}</b><span>${ram ? c.range.slice(0, 4) + 'h' : empty ? 'empty' : c.rom && c.socket !== undefined ? c.range.slice(0, 4) + 'h' : c.what.split(' ').slice(-2).join(' ')}</span>${n ? `<span class="nf">${n} fault${n > 1 ? 's' : ''}</span>` : ''}</button>`; };
  $('vTiles').innerHTML = [bee.vchip, bee.pchip].map(tile).join('');
  $('lTiles').innerHTML = [bee.cchip, ...bee.lchips].map(tile).join('');
  $('rTiles').innerHTML = bee.rchips.map(tile).join('');
  $('eTiles').innerHTML = bee.echips.map(tile).join('');
  for (const c of bee.chips) tileCv[c.key] = document.querySelector(`.ctile[data-id="${c.key}"] canvas`);
  const nf = bee.faultList().length; $('chipInfo').textContent = nf ? `${nf} chip fault${nf > 1 ? 's' : ''} set` : 'click a chip for its pins and faults';
  chipDetail();
}
function chipBitmaps() {
  for (const c of bee.chips) {
    const cv = tileCv[c.key]; if (!cv || !c.arr || c.rom) continue;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(128, 128), d = img.data;
    for (let i = 0; i < 2048; i++) { const v = c.arr[c.base + i]; for (let b = 0; b < 8; b++) { const o = (i * 8 + b) * 4; d[o] = d[o + 1] = d[o + 2] = v & (0x80 >> b) ? 230 : 18; d[o + 3] = 255; } }
    ctx.putImageData(img, 0, 0);
  }
}
function chipDetail() {
  const c = bee.chipById[chipSel]; if (!c) { $('chipSel').innerHTML = ''; return; }
  const pins = MEM_PINOUTS[c.part];
  const sel = (name, kind) => {
    if (kind === 'p' || kind === 'g' || kind === 'c') return `<span class="muted">${kind === 'g' ? 'ground' : kind === 'c' ? 'not used' : 'supply'}</span>`;
    const v = c.f[name], cur = v === undefined ? '' : v === 'z' ? 'z' : String(v);
    return `<select data-pin="${name}" aria-label="${c.id} pin ${name}">${[['', 'OK'], ['z', 'Open'], ['0', 'Low'], ['1', 'High']].map(([k, t]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  };
  $('chipSel').innerHTML = `<div class="row" style="align-items:baseline;gap:12px"><b>${c.id}, ${c.board}</b><span>${c.part}, ${c.what} (${c.range})</span><button type="button" id="chipClr" class="small">Clear this chip</button><button type="button" id="chipClrAll" class="small">Clear all chip faults</button></div>
    <div class="pinlist mono">${pins.map(([n, name, kind]) => `<label class="${c.f[name] !== undefined ? 'flt' : ''}"><span>${String(n).padStart(2)} ${name}</span>${sel(name, kind)}</label>`).join('')}</div>${CHIP_NOTES[c.part] ? `<p class="hint">${CHIP_NOTES[c.part]}</p>` : ''}`;
  $('chipClr').onclick = () => { bee.clearFaults(c.key); disDirty = true; chipSig = ''; render(); };
  $('chipClrAll').onclick = () => { bee.clearFaults(); disDirty = true; chipSig = ''; render(); };
  for (const s of $('chipSel').querySelectorAll('select')) s.onchange = () => { const v = s.value; bee.setFault(c.key, s.dataset.pin, v === '' ? null : v === 'z' ? 'z' : +v); disDirty = true; chipSig = ''; render(); };
}
function renderChips() {
  chipTiles();
  const now = performance.now(); if (running && now - chipT < 200) return; chipT = now;
  chipBitmaps();
}

function bindBee() {
  for (const id of ['vTiles', 'lTiles', 'rTiles', 'eTiles']) $(id).addEventListener('click', e => { const t = e.target.closest('[data-id]'); if (!t) return; chipSel = t.dataset.id; chipSig = ''; renderChips(); });""")
rep("  $('ramK').onchange = () => { bee.setRamK(+$('ramK').value);", "  $('ramK').onchange = () => { bee.setRamK(+$('ramK').value); chipSig = '';")

rep("""<span>Speaker <b id="spkInfo">quiet</b></span>""", """<span>Speaker <b id="spkInfo">quiet</b></span><span><label class="inline" for="beeSound" title="The speaker (PIO port B bit 6), played while the machine runs at real speed">Sound <select id="beeSound"><option value="on" selected>On</option><option value="off">Off</option></select></label></span>""")
rep("  $('spkInfo').textContent = tTotal - spkSeenT < BEE.CPU_HZ / 4 && spkSeenT ? 'sounding' : 'quiet';", "  $('spkInfo').textContent = tTotal - spkSeenT < BEE.CPU_HZ / 4 && spkSeenT ? 'sounding' : 'quiet';\n  bee.audioSync(); tapeRender();")
rep("""function bindBee() {""", r"""// ---------- cassette ----------
const tape = bee.tape;
let tapeSig = '';
const tapeClock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function tapeRender() {
  tape.sync(tTotal);
  const len = tape.length / BEE.CPU_HZ, pos = tape.pos / BEE.CPU_HZ;
  const sig = tape.mode + '|' + Math.floor(pos) + '|' + Math.floor(len) + '|' + tape.name + '|' + tape.edges.length;
  if (sig === tapeSig) return; tapeSig = sig;
  $('tapeInfo').textContent = (tape.mode === 'record' ? 'recording · ' : tape.mode === 'play' ? 'playing · ' : '') + (tape.edges.length || tape.mode === 'record' ? `${tapeClock(pos)} of ${tapeClock(Math.max(len, pos))}` + (tape.name ? ' · ' + tape.name : '') : 'empty tape');
  for (const [id, md] of [['tapeRec', 'record'], ['tapePlay', 'play']]) $(id).classList.toggle('primary', tape.mode === md);
  $('tapeSave').disabled = !tape.edges.length; $('tapePlay').disabled = !tape.edges.length;
}
function tapeSay(t, cls) { $('tapeMsg').className = 'msg' + (cls ? ' ' + cls : ''); $('tapeMsg').textContent = t; }
function bindTape() {
  $('tapeRec').onclick = () => { tape.record(tTotal); tapeSay(running ? 'Recording. Type SAVE "NAME" on the MicroBee.' : 'Recording will start when the CPU runs.'); tapeRender(); };
  $('tapePlay').onclick = () => { if (tape.pos >= tape.length) tape.rewind(tTotal); tape.play(tTotal); tapeSay(running ? 'Playing.' : 'The tape will move when the CPU runs.'); tapeRender(); };
  $('tapeStop').onclick = () => { const was = tape.mode; tape.stop(tTotal); tapeSay(was === 'record' ? `Stopped: ${tapeClock(tape.length / BEE.CPU_HZ)} recorded. Save WAV keeps it; the tape is not kept when the page closes.` : 'Stopped.'); tapeRender(); };
  $('tapeRew').onclick = () => { tape.rewind(tTotal); tapeSay('Rewound.'); tapeRender(); };
  $('tapeNew').onclick = () => { tape.clear(); tapeSay('A blank tape.'); tapeRender(); };
  $('tapeLoad').onclick = () => $('tapeIn').click();
  $('tapeIn').onchange = async () => {
    const f = $('tapeIn').files[0]; $('tapeIn').value = ''; if (!f) return;
    const err = tape.fromWav(new Uint8Array(await f.arrayBuffer()));
    if (err) { tapeSay(`${f.name}: ${err}.`, 'err'); return; }
    tape.name = f.name; tapeSay(`${f.name}: ${tapeClock(tape.length / BEE.CPU_HZ)} of tape. Type LOAD on the MicroBee, then press Play.`, 'ok'); tapeRender();
  };
  $('tapeSave').onclick = () => {
    if (tape.mode !== 'stop') tape.stop(tTotal);
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([tape.toWav()], { type: 'audio/wav' }));
    a.href = url; a.download = (tape.name || 'microbee-tape').replace(/\.wav$/i, '') + '.wav'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    tape.dirty = false; tapeSay('Saved as a WAV file (22,050 Hz, 8 bit).', 'ok'); tapeRender();
  };
  tapeRender();
}
// ---------- sound: the speaker ----------
// The machine fills a ring buffer with the speaker's level as emulated time passes; a script processor plays it. Only at
// real speed, and browsers only allow it to start from a click or a key press.
let beeAudio = null, beeAr = 0, beeLast = 0, beeHp = 0;
function beeAudioStart() {
  if ($('beeSound').value === 'off') return;
  if (beeAudio) { if (beeAudio.state === 'suspended') beeAudio.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    beeAudio = new AC(); const node = beeAudio.createScriptProcessor(1024, 0, 1);
    node.onaudioprocess = e => {
      const out = e.outputBuffer.getChannelData(0), live = running && runRate === 'real' && $('beeSound').value !== 'off', rate = bee.audioRate;
      if (bee.aw - beeAr > rate * 0.2 || bee.aw < beeAr) beeAr = Math.max(0, bee.aw - Math.round(rate * 0.06));
      for (let i = 0; i < out.length; i++) {
        if (live && beeAr < bee.aw) beeLast = bee.abuf[beeAr++ & 32767]; else if (!live) { beeLast = 0; beeAr = bee.aw; }
        beeHp += (beeLast - beeHp) * 0.002; out[i] = Math.max(-1, Math.min(1, (beeLast - beeHp) * 0.6));
      }
    };
    node.connect(beeAudio.destination); bee.audioT = tTotal; bee.audioRate = beeAudio.sampleRate; beeAr = bee.aw;
  } catch (e) { beeAudio = null; }
}

function bindBee() {
  bindTape();
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, beeAudioStart, { passive: true });
  $('beeSound').onchange = () => { try { localStorage.setItem('microbeebench.sound', $('beeSound').value); } catch (e) {} if ($('beeSound').value !== 'off') beeAudioStart(); else if (beeAudio) beeAudio.suspend().catch(() => {}); };
  try { const v = localStorage.getItem('microbeebench.sound'); if (v === 'off' || v === 'on') $('beeSound').value = v; } catch (e) {}""")
rep("window.beeBench = { bee, cpu, roms,", "window.beeBench = { bee, cpu, roms, tape,")

# the on-screen keyboard (tools/osk.html, the same block in every emulator) goes at the end of the page
i = out.rindex('</html>'); out = out[:i] + pathlib.Path(__file__).with_name('osk.html').read_text(encoding='utf-8') + out[i:]
pathlib.Path('z80-bench.html').write_text(out, encoding='utf-8')
print('wrote z80-bench.html', len(out))
