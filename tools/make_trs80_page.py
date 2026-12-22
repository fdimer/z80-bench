# Builds the TRS-80 Model I bench page from main's z80-bench.html (run from the branch root):
#   git show main:z80-bench.html > /tmp/main.html && python3 tools/make_trs80_page.py /tmp/main.html
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
out = src
def rep(old, new, count=1):
    global out
    n = out.count(old)
    assert n == count, f'expected {count} x {old[:70]!r}, found {n}'
    out = out.replace(old, new)

# ---------- head, header, toolbar ----------
rep('<title>Z80 Bench</title>', '<title>TRS-80 Model I Bench</title>')
rep('<h1>Z80 Bench <span>· CPU and bus debugger</span></h1>', '<h1>TRS-80 Model I Bench <span>· Z80 Bench with the Model I\'s memory, screen and keyboard</span></h1>')
rep('''.grid { display: grid;''', '''#pScreen { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 2; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen { grid-column: 1 / -1; } }
.scrrow { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.scrleft { flex: 3 1 480px; min-width: 0; max-width: var(--scrw, 880px); }
.scrright { flex: 1 1 250px; max-width: 340px; min-width: 0; }
.keyhead { font-weight: 600; font-size: 13px; margin-bottom: 6px; display: flex; justify-content: space-between; gap: 8px; }
.keyhead .aside { font-weight: 400; color: var(--muted); }
.screenwrap { background: #07090c; border-radius: 6px; padding: 12px; }
#trsScreen { display: block; width: 100%; aspect-ratio: 4 / 3; outline: none; border-radius: 3px; cursor: text; }
#trsScreen:focus { box-shadow: 0 0 0 2px var(--sel); }
.scrinfo { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: 12.5px; color: var(--muted); }
.scrinfo b { color: var(--fg); font-weight: 600; }
.keyrow { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.keyrow button { min-width: 54px; }
.keyrow button.down { background: var(--sel); color: #fff; }
#typeIn { width: 100%; min-height: 58px; font-family: var(--font-mono); font-size: 13px; }
.grid { display: grid;''')
rep('''    <button id="btnRun">Run<kbd>R</kbd></button>''', '''    <button id="btnRun">Run<kbd>R</kbd></button>
    <button id="btnTrsReset" type="button" title="The RESET switch at the back of the keyboard: it pulls /NMI, and the ROM restarts BASIC at 0066h without clearing the program">RESET switch</button>
    <button id="btnPower" type="button" title="Switch the TRS-80 off and on: RAM and video RAM fill with random bytes, the CPU starts at 0000h">Power off and on</button>''')
rep('''        <option value="max" selected>Full speed</option>''', '''        <option value="real" selected>Real speed (1.774 MHz)</option>
        <option value="max">Full speed</option>''')
rep("let running = false, runRate = 'max',", "let running = false, runRate = 'real',")

# ---------- panels ----------
rep('''  <div class="grid">
    <div class="col">''', '''  <div class="grid">
    <section class="panel" id="pScreen">
      <h2>Screen <span class="aside"><span id="scrMode">64 × 16</span> · <label class="inline" for="scrSize">Size <select id="scrSize"><option value="640">Medium</option><option value="880" selected>Large</option><option value="0">Full width</option></select></label></span></h2>
      <div class="scrrow">
        <div class="scrleft">
          <div class="screenwrap"><canvas id="trsScreen" width="768" height="576" tabindex="0" aria-label="TRS-80 screen: click it, then type"></canvas></div>
          <div class="scrinfo"><span>Keyboard <b id="kbFocus">click the screen to type</b></span><span>Cassette motor <b id="cassMotor">off</b></span><span>Frame <b id="frameNo">0</b></span></div>
        </div>
        <div class="scrright" id="pKeys">
          <div class="keyhead">Keyboard <span class="aside">the 53-key matrix at 3800h</span></div>
          <div class="keyrow" id="keyBtns"></div>
          <label class="inline" for="typeIn" style="margin-top:10px">Type into the TRS-80</label>
          <textarea id="typeIn" spellcheck="false" placeholder="10 PRINT &quot;HELLO&quot;&#10;20 GOTO 10&#10;RUN"></textarea>
          <div class="row"><button id="btnType" class="primary" type="button">Type it</button><span class="msg" id="typeMsg"></span></div>
          <p class="hint">Click the screen and type: Esc is BREAK, Home is CLEAR, the arrow keys are the arrows, Backspace is the left arrow. The buttons hold a key down for as long as you press them; Type it presses the keys one by one at typing speed, with lines ending in ENTER.</p>
          <p class="hint">The keyboard is not an ASCII encoder: each of its eight rows is one address line (3801h, 3802h, 3804h … 3880h) and each column one data bit, so the ROM scans it like memory.</p>
        </div>
      </div>
      <p class="hint">64 characters by 16 lines from the 1K video RAM at 3C00h, or 32 wide characters when bit 3 of port FFh is set. Each cell is 6 × 12 dots: a 5 × 7 character, or 2 × 3 graphics blocks when bit 7 of the byte is set (what <span class="mono">SET</span> and <span class="mono">RESET</span> draw). The Model I keeps only 7 bits of each byte: bit 6 is made from bits 5 and 7, so there is no lowercase.</p>
    </section>
    <div class="col">''')

rep('''      <section class="panel">
        <h2>Program''', '''      <section class="panel" id="pRom">
        <h2>TRS-80 <span class="aside" id="romInfo">no ROM loaded</span></h2>
        <div class="row"><button id="btnRom" class="primary" type="button">Load ROM…</button><button id="btnRomClear" type="button" hidden>Remove ROM</button><input type="file" id="romIn" hidden accept=".rom,.bin,.zip"></div>
        <div class="fieldgrid" style="margin-top:8px">
          <label for="ramK">RAM</label>
          <select id="ramK">
            <option value="4">4K (4000–4FFF)</option>
            <option value="16" selected>16K (4000–7FFF)</option>
            <option value="48">48K (4000–FFFF, with an Expansion Interface)</option>
          </select>
        </div>
        <div class="msg" id="romMsg"></div>
        <p class="hint">Load the ROM of your own machine: Level I is 4K (two 2K chips, or one 4K file), Level II is 12K. The bench keeps it in this browser only; it is Tandy / Microsoft copyright, so it is not included. Without a ROM the bench runs whatever you load in Program at 0000h, as a bare Model I board.</p>
      </section>

      <section class="panel">
        <h2>Program''')
rep('''value="0000" size="5" maxlength="4">h</label>''', '''value="0000" size="5" maxlength="4">h</label>''')

# System panel: the Model I's memory map instead of the generic memory settings
sys_start = out.index('        <div class="fieldgrid">\n          <label for="memSize">')
sys_end = out.index('        <div class="msg" id="portList"></div>') + len('        <div class="msg" id="portList"></div>')
out = out[:sys_start] + '''        <table class="memmap mono" style="font-size:12.5px;width:100%;border-collapse:collapse">
          <tr><td>0000–0FFF</td><td>ROM, Level I (4K)</td></tr>
          <tr><td>0000–2FFF</td><td>ROM, Level II (12K)</td></tr>
          <tr><td>3800–3BFF</td><td>Keyboard matrix (rows on A0–A7)</td></tr>
          <tr><td>3C00–3FFF</td><td>Video RAM, 1K × 7 bits</td></tr>
          <tr><td>4000–</td><td>RAM (4K, 16K or 48K)</td></tr>
          <tr><td>Port FFh out</td><td>D0–D1 cassette, D2 motor, D3 32 chars</td></tr>
          <tr><td>Port FFh in</td><td>D7 cassette input, D6 MODESEL</td></tr>
        </table>
        <p class="hint">CPU clock 10.6445 MHz ÷ 6 = 1.774 MHz with no wait states; 264 lines of 112 clocks make a 60 Hz frame. The bare Model I uses no interrupts: /INT only comes from the Expansion Interface. Nothing else answers on the bus, so reads with no memory behind them return FFh.</p>''' + out[sys_end:]

# ---------- script ----------
rep('<script src="src/z80asm.js"></script>', '<script src="src/z80asm.js"></script>\n<script src="src/trs80.js"></script>')
rep('''const mem = new Uint8Array(65536);
let memSize = 4096, mirror = false;
const portIn = new Map();
let inDefault = 0xFF;''', '''const trs = new TRS80(null, { ramK: 16 });
const portIn = new Map();''')
rep('''  read(a) { if (a < memSize) return mem[a]; return mirror ? mem[a % memSize] : 0xFF; },
  write(a, v) { disDirty = true; if (a < memSize) mem[a] = v; else if (mirror) mem[a % memSize] = v; },
  input(p) { const lo = p & 0xFF; const v = portIn.has(lo) ? portIn.get(lo) : inDefault; ioLog.push({ dir: 'IN', p, v, t: tTotal }); trimLog(); return v; },
  output(p, v) { portOut.set(p & 0xFF, v); ioLog.push({ dir: 'OUT', p, v, t: tTotal }); trimLog(); }''', '''  read(a) { return trs.read(a & 0xFFFF); },
  peek(a) { return trs.peek(a & 0xFFFF); },
  write(a, v) { disDirty = true; trs.write(a & 0xFFFF, v & 0xFF); },
  input(p) { const v = trs.input(p); if ((p & 0xFF) === 0xFF && trs.motor) { /* cassette polling is too busy to log */ } else { ioLog.push({ dir: 'IN', p, v, t: tTotal }); trimLog(); } return v; },
  output(p, v) { trs.output(p, v); portOut.set(p & 0xFF, v); ioLog.push({ dir: 'OUT', p, v, t: tTotal }); trimLog(); }''')
rep('const cpu = new Z80(bus);', 'const cpu = new Z80(bus);\ntrs.cpu = cpu;')
rep('      const mapped = a < memSize || mirror;', '      const mapped = trsMapped(a);')
rep("  $('memInfo').textContent = (memSize / 1024) + ' KB installed';", "  $('memInfo').textContent = (trs.level === 'none' ? 'no ROM, ' : trs.level + ' ROM, ') + trs.ramK + 'K RAM';")
rep("  const pl = [...portIn.entries()].sort((a, b) => a[0] - b[0]).map(([p, v]) => `${h2(p)}h→${h2(v)}h`).join('  ');\n  $('portList').textContent = pl ? 'Input ports: ' + pl + '  (click Set with an empty value to remove)' : '';\n", '')
rep('  renderPins(); renderRegs(); renderStops(); renderDebug(); bmpDraw(); renderTiming(); renderDis(focus); renderMem(focus); renderIO();',
    '  renderPins(); renderRegs(); renderStops(); renderDebug(); bmpDraw(); renderTiming(); renderDis(focus); renderMem(focus); renderIO(); drawScreen();')
rep('const MAPPED = a => a < memSize || mirror;', '''function trsMapped(a) { return a < trs.romEnd || (a >= 0x3800 && a < trs.ramTop()); }
const MAPPED = trsMapped;''')
rep('''  if ($('clearFirst').checked) mem.fill(0);
  let total = 0, outside = 0; const ranges = [];
  for (const c of chunks) {
    c.bytes.forEach((v, i) => { const a = (c.addr + i) & 0xFFFF; if (a >= memSize) outside++; mem[a] = v; });''', '''  if ($('clearFirst').checked) { trs.ram.fill(0); if (!romName) { trs.setRom(new Uint8Array(0x3000)); } }
  let total = 0, outside = 0; const ranges = [];
  for (const c of chunks) {
    c.bytes.forEach((v, i) => { const a = (c.addr + i) & 0xFFFF; if (!trsPoke(a, v)) outside++; });''')
rep(" won't be visible to the CPU; raise Installed memory in the System panel.", " fall where the Model I has no memory (1000h–37FFh with a Level I ROM, or above the RAM); raise RAM in the TRS-80 panel.")
rep('''  $('memSize').onchange = () => { memSize = +$('memSize').value; disDirty = true; render(); };
  $('unmapped').onchange = () => { mirror = $('unmapped').value === 'mirror'; disDirty = true; render(); };
  hexField('intVec', v => { cpu.intVector = v; });
  hexField('inDefault', v => { inDefault = v; });
  $('btnPort').onclick = () => {
    const p = parseInt($('portNo').value, 16), v = parseInt($('portVal').value, 16);
    if (isNaN(p)) return;
    if (isNaN(v)) portIn.delete(p & 0xFF); else portIn.set(p & 0xFF, v & 0xFF);
    render();
  };''', '''  bindTrs();''')
rep("const BMP = { size: 0x10000, read: a => mem[a], has: () => true, what: 'memory' };", "const BMP = { size: 0x10000, read: a => trs.peek(a), has: a => a === undefined || trsMapped(a), what: 'memory' };")
rep('''  cpu.nmiPending = false;
  mem.fill(0);
  resetCPU();''', '''  cpu.nmiPending = false;
  trs.ram.fill(0); trs.vram.fill(0x20); typeQ.length = 0; trs.releaseAll();
  resetCPU();''')
rep("  setStatus('Master reset: ROM and RAM (all 64K) cleared; all breakpoints and stops removed; input pins released');",
    "  setStatus('Master reset: RAM and video RAM cleared (the ROM is kept); all breakpoints and stops removed; input pins released');")
rep('''title="Clears ROM, RAM, every breakpoint and stop, and returns all input pins to their normal level, then resets the CPU. Your source in the editor is kept."''',
    '''title="Clears RAM and video RAM, every breakpoint and stop, and returns all input pins to their normal level, then resets the CPU. The ROM and your source in the editor are kept."''')
# real speed: run the TRS-80's own clock rate, and feed typed keys as emulated time passes
rep('''  // full speed
  const t0 = performance.now();
  let last = null, stall = null;
  while (performance.now() - t0 < 12) {
    for (let k = 0; k < 400; k++) {''', '''  // full speed, or real speed: as many T-states as 1.774 MHz gives for the time since the last frame
  const t0 = performance.now();
  let last = null, stall = null;
  const budget = runRate === 'real' ? dt * TRS.CPU_HZ / 1000 : Infinity;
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
    "  if (stall) stalledMsg(stall); else setStatus(runRate === 'real' ? 'Running at 1.774 MHz' : 'Running at full speed', false, true);")
rep("  if (runRate !== 'max') {\n    acc += dt", "  if (runRate !== 'max' && runRate !== 'real') {\n    acc += dt")

# ---------- TRS-80 code: ROM, screen, keyboard, typing ----------
rep('''// ---------- init ----------''', r'''// ---------- TRS-80: ROM, screen, keyboard ----------
let romName = null;
const LS_ROM = 'trs80bench.rom', LS_RAM = 'trs80bench.ramK';
function trsPoke(a, v) {         // Program loads: ROM area (as if burning the chips), video RAM or RAM
  if (a < 0x3000) { if (a >= trs.rom.length) { const r = new Uint8Array(0x3000); r.set(trs.rom); trs.setRom(r); } trs.rom[a] = v; return a < trs.romEnd; }
  if (a >= 0x3C00 && a < 0x4000) { trs.write(a, v); return true; }
  if (a >= 0x4000 && a < trs.ramTop()) { trs.write(a, v); return true; }
  return false;
}
function romCrc(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return (~c >>> 0).toString(16).padStart(8, '0'); }
const KNOWN_ROMS = { '70d06dff': 'Level I' };
function trimRom(b) {           // dumps padded to a larger chip: drop trailing blank 2K pages and repeats
  let n = b.length;
  while (n > 2048 && b.slice(n - 2048, n).every(x => x === 0 || x === 0xFF)) n -= 2048;
  if (n === 8192 && b.slice(0, 4096).every((x, i) => x === b[4096 + i])) n = 4096;
  return b.slice(0, n);
}
function installRom(bytes, name, quiet) {
  const b = trimRom(new Uint8Array(bytes));
  if (b.length !== 4096 && b.length !== 12288 && b.length !== 2048) {
    $('romMsg').className = 'msg err'; $('romMsg').textContent = `${name}: ${b.length} bytes. A Level I ROM is 4096 bytes (or two 2048-byte halves loaded one after the other), a Level II ROM 12288.`; return false;
  }
  let img = b;
  if (b.length === 2048) {         // one 2K chip of Level I: the first loaded goes at 0000h, the second at 0800h
    img = new Uint8Array(4096);
    if (pendingHalf) { img.set(pendingHalf); img.set(b, 2048); pendingHalf = null; }
    else { pendingHalf = b; $('romMsg').className = 'msg'; $('romMsg').textContent = `${name}: 2K, the first half of Level I (0000h–07FFh). Load the second chip (0800h–0FFFh) next.`; return false; }
  }
  trs.setRom(img); romName = name;
  try { localStorage.setItem(LS_ROM, btoa(String.fromCharCode(...img)) + '|' + name); } catch (e) {}
  const crc = romCrc(img);
  $('romMsg').className = 'msg ok'; $('romMsg').textContent = quiet ? '' : `${name}: ${trs.level}, ${img.length} bytes, CRC ${crc}${KNOWN_ROMS[crc] ? ' (the catalogued ' + KNOWN_ROMS[crc] + ' ROM)' : ''}${bytes.length !== img.length ? ` (trimmed from ${bytes.length} bytes: the rest was blank)` : ''}.`;
  powerCycle(true);
  return true;
}
let pendingHalf = null;
function romUi() {
  $('romInfo').textContent = trs.level === 'none' ? 'no ROM loaded' : (romName || 'ROM') + ' · ' + trs.level;
  $('btnRomClear').hidden = trs.level === 'none' || !romName;
}
async function romFile(f) {
  if (!f) return;
  let bytes = new Uint8Array(await f.arrayBuffer()), name = f.name;
  if (/\.zip$/i.test(name) && typeof unzipFirst === 'function') { const z = await unzipFirst(bytes); if (z) { bytes = z.bytes; name = z.name; } }
  installRom(bytes, name); romUi(); render();
}
function powerCycle(quiet) {
  if (running) stopRun();
  trs.powerOn(); trs.cpu = cpu; resetCPU(); typeQ.length = 0; frameNo = 0;
  if (!quiet) setStatus('Power off and on: RAM holds random bytes, the CPU starts at 0000h');
  disDirty = true; render();
}
// screen
const scr = { ctx: null, img: null };
let frameNo = 0, lastFrameT = 0;
function drawScreen() {
  if (!scr.ctx) { const c = $('trsScreen'); scr.ctx = c.getContext('2d'); scr.off = document.createElement('canvas'); scr.off.width = 384; scr.off.height = 192; scr.octx = scr.off.getContext('2d'); scr.img = scr.octx.createImageData(384, 192); }
  const dark = !document.documentElement.classList.contains('light');
  trs.render(scr.img.data, [214, 232, 255], [6, 8, 12]);
  scr.ctx.putImageData(scr.img, 0, 0);
  $('scrMode').textContent = trs.modesel ? '32 × 16 (wide characters)' : '64 × 16';
  $('cassMotor').textContent = trs.motor ? 'on' : 'off';
  frameNo = Math.floor(tTotal / TRS.FRAME_T); $('frameNo').textContent = frameNo.toLocaleString('en-AU');
}
// keyboard: host keys held down -> matrix keys
const held = new Map();      // host code -> [trs key, needs shift]
const btnHeld = new Set();
function applyKeys() {
  trs.releaseAll(); let shift = false, unshift = false;
  for (const [k, s] of held.values()) { trs.setKey(k, true); if (s === true) shift = true; if (s === false && k.length === 1) unshift = true; }
  for (const k of btnHeld) { trs.setKey(k, true); if (k === 'SHIFT') shift = true; }
  if (shift) trs.setKey('SHIFT', true);
  for (const b of document.querySelectorAll('#keyBtns button')) b.classList.toggle('down', btnHeld.has(b.dataset.k));
}
const HOST_SPECIAL = { Enter: 'ENTER', Escape: 'BREAK', Home: 'CLEAR', Delete: 'CLEAR', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', Backspace: 'LEFT', ArrowRight: 'RIGHT', ' ': 'SPACE' };
function hostKey(e, down) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!down) { if (held.delete(e.code)) applyKeys(); return; }
  let k = null;
  if (HOST_SPECIAL[e.key]) k = [HOST_SPECIAL[e.key], null];
  else if (e.key.length === 1) k = trsKeyFor(e.key);
  if (!k) return;
  e.preventDefault();
  held.set(e.code, k); applyKeys();
  if (!running && $('trsScreen') === document.activeElement) setStatus('Key held, but the CPU is not running: press Run so the ROM can read it', true);
}
// typing a text: hold each key for 4 frames, release for 4, wait longer after ENTER
const typeQ = []; let typeAt = 0, typeDown = false;
function typeText(s) {
  for (const ch of s.replace(/\r\n?/g, '\n')) { const k = trsKeyFor(ch); if (k) typeQ.push(k); }
  typeAt = tTotal; typeDown = false;
}
function typeNext() {
  if (!typeDown) { const [k, sh] = typeQ[0]; trs.releaseAll(); trs.setKey(k, true); if (sh) trs.setKey('SHIFT', true); typeDown = true; typeAt = tTotal + 4 * TRS.FRAME_T; return; }
  const [k] = typeQ.shift(); trs.releaseAll(); applyKeys(); typeDown = false;
  typeAt = tTotal + (k === 'ENTER' ? 30 : 4) * TRS.FRAME_T;
  if (!typeQ.length) { $('typeMsg').className = 'msg ok'; $('typeMsg').textContent = 'Typed.'; }
}
function bindTrs() {
  $('btnTrsReset').onclick = () => { trs.resetButton(); setStatus('RESET switch: /NMI sent, the ROM restarts at 0066h'); if (!running) startRun(); };
  $('btnPower').onclick = () => powerCycle(false);
  const setSize = v => { document.documentElement.style.setProperty('--scrw', +v ? v + 'px' : 'none'); $('scrSize').value = v; try { localStorage.setItem('trs80bench.scrSize', v); } catch (e) {} };
  let sz = null; try { sz = localStorage.getItem('trs80bench.scrSize'); } catch (e) {}
  setSize(['640', '880', '0'].includes(sz) ? sz : '880');
  $('scrSize').onchange = () => setSize($('scrSize').value);
  $('btnRom').onclick = () => $('romIn').click();
  $('romIn').onchange = () => { romFile($('romIn').files[0]); $('romIn').value = ''; };
  $('btnRomClear').onclick = () => { try { localStorage.removeItem(LS_ROM); } catch (e) {} romName = null; trs.setRom(new Uint8Array(0)); $('romMsg').textContent = 'ROM removed from this browser.'; romUi(); powerCycle(true); };
  $('ramK').onchange = () => { trs.ramK = +$('ramK').value; try { localStorage.setItem(LS_RAM, trs.ramK); } catch (e) {} disDirty = true; powerCycle(false); };
  const c = $('trsScreen');
  c.addEventListener('keydown', e => hostKey(e, true));
  c.addEventListener('keyup', e => hostKey(e, false));
  c.addEventListener('focus', () => { $('kbFocus').textContent = 'typing goes to the TRS-80'; });
  c.addEventListener('blur', () => { held.clear(); applyKeys(); $('kbFocus').textContent = 'click the screen to type'; });
  c.addEventListener('pointerdown', () => { if (!running) startRun(); });
  const kb = $('keyBtns');
  for (const k of ['BREAK', 'CLEAR', 'ENTER', 'SHIFT', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE', '@']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' }[k] || k; b.dataset.k = k; b.title = k + ' key';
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

// ---------- init ----------''')
rep('''portIn.set(0x02, 0x5A);
setMode(savedMode === 'hex' ? 'hex' : 'asm');
loadProgram();
if ($('loadMsg').classList.contains('ok')) $('loadMsg').textContent += ' Press Step instruction to begin.';''', '''setMode(savedMode === 'hex' ? 'hex' : 'asm');
try { const rk = +localStorage.getItem(LS_RAM); if ([4, 16, 48].includes(rk)) { trs.ramK = rk; $('ramK').value = rk; } } catch (e) {}
let savedRom = null; try { savedRom = localStorage.getItem(LS_ROM); } catch (e) {}
if (savedRom) {
  const [b64, name] = savedRom.split('|'); const bin = atob(b64); const b = new Uint8Array(bin.length); for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
  installRom(b, name || 'ROM', true); romUi();
  $('romMsg').className = 'msg ok'; $('romMsg').textContent = `${romName}: ${trs.level} ROM, kept in this browser. Press Run.`;
  setStatus(trs.level + ' ROM loaded: press Run, then click the screen and type');
} else {
  loadProgram(); romUi();
  if ($('loadMsg').classList.contains('ok')) $('loadMsg').textContent += ' No ROM is loaded, so this runs as the Model I\\'s own program: press Run. Load your ROM in the TRS-80 panel to run BASIC.';
}
render();''')
# sample program: a bare-machine demo instead of the port counter
s0 = out.index('const SAMPLE_ASM = `'); s1 = out.index('\n`;', s0) + 3
out = out[:s0] + r'''const SAMPLE_ASM = `; Sample program for a bare TRS-80 Model I (no ROM): it runs from 0000h.
; It writes a title to the video RAM at 3C00h, then shows the keyboard matrix:
; each of the 8 rows (3801h, 3802h ... 3880h) as a graphics cell per key.
        ORG  0000h
        ld   sp,4100h
        ld   hl,3C00h       ; clear the screen
        ld   de,3C01h
        ld   bc,03FFh
        ld   (hl),' '
        ldir
        ld   hl,title       ; title on line 0
        ld   de,3C00h
copy:   ld   a,(hl)
        or   a
        jr   z,scan
        ld   (de),a
        inc  hl
        inc  de
        jr   copy
scan:   ld   hl,3801h       ; row address: one bit of A0-A7 per row
        ld   de,3C80h       ; draw at line 2
row:    ld   a,(hl)         ; read the row: one bit per key held
        ld   b,8
bit:    rrca
        ld   c,80h          ; graphics cell, all blocks off
        jr   nc,up
        ld   c,0BFh         ; all six blocks lit: key down
up:     ex   de,hl
        ld   (hl),c
        inc  hl
        inc  hl
        ex   de,hl
        djnz bit
        push hl             ; next screen line
        ld   hl,64-16
        add  hl,de
        ex   de,hl
        pop  hl
        ld   a,l
        add  a,a            ; next row bit
        ld   l,a
        jr   nz,row
        jr   scan
title:  db   'TRS-80 MODEL I BENCH: NO ROM. PRESS KEYS (CLICK THE SCREEN FIRST)',0
`;''' + out[s1:]
rep("const LS_ASM = 'z80bench.asm';", "const LS_ASM = 'trs80bench.asm';")
out = out.replace("localStorage.getItem('z80bench.", "localStorage.getItem('trs80bench.").replace("localStorage.setItem('z80bench.", "localStorage.setItem('trs80bench.")

# the bench's C / S / R shortcuts must not fire while typing on the TRS-80 screen
rep("    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;",
    "    if (e.target.closest('input, textarea, select, #trsScreen') || e.ctrlKey || e.metaKey || e.altKey) return;")
rep("  document.addEventListener('keydown', e => { if (!e.target.closest('input, textarea, select') && 'csr'.includes(e.key.toLowerCase())) snapshotPrevRegs(); }, true);",
    "  document.addEventListener('keydown', e => { if (!e.target.closest('input, textarea, select, #trsScreen') && 'csr'.includes(e.key.toLowerCase())) snapshotPrevRegs(); }, true);")
# a program loaded into the ROM area is not a Level II ROM
rep("if (!romName) { trs.setRom(new Uint8Array(0x3000)); } }", "if (!romName) { trs.setRom(new Uint8Array(0x3000)); trs.level = 'program'; } }")
rep("  if (a < 0x3000) { if (a >= trs.rom.length) { const r = new Uint8Array(0x3000); r.set(trs.rom); trs.setRom(r); } trs.rom[a] = v; return a < trs.romEnd; }",
    "  if (a < 0x3000) { if (a >= trs.rom.length) { const r = new Uint8Array(0x3000); r.set(trs.rom); const lv = trs.level; trs.setRom(r); trs.level = lv === 'none' ? 'program' : lv; } trs.rom[a] = v; return a < trs.romEnd; }")
rep("  $('memInfo').textContent = (trs.level === 'none' ? 'no ROM, ' : trs.level + ' ROM, ') + trs.ramK + 'K RAM';",
    "  $('memInfo').textContent = (trs.level === 'none' ? 'no ROM, ' : trs.level === 'program' ? 'your program at 0000h, ' : trs.level + ' ROM, ') + trs.ramK + 'K RAM';")
rep("  $('romInfo').textContent = trs.level === 'none' ? 'no ROM loaded' : (romName || 'ROM') + ' · ' + trs.level;",
    "  $('romInfo').textContent = !romName ? 'no ROM loaded' : romName + ' · ' + trs.level;")
# shown smaller than its 384 dots: scale smoothly so no dot columns vanish; larger: crisp pixels
rep("  scr.ctx.putImageData(scr.img, 0, 0);", "  scr.octx.putImageData(scr.img, 0, 0); scr.ctx.imageSmoothingEnabled = false; scr.ctx.drawImage(scr.off, 0, 0, 768, 576);")

# ================= step 3: video circuit and memory chips =================
rep('<script src="src/trs80.js"></script>', '<script src="src/memchips.js"></script>\n<script src="src/trs80.js"></script>')
rep("""#pScreen { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 2; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen { grid-column: 1 / -1; } }""", """#pScreen, #pVideo, #pChips { grid-column: 1 / 4; }
@media (min-width: 1181px) { .side { grid-row: 1 / span 4; grid-column: 4; } }
@media (max-width: 1180px) { #pScreen, #pVideo, #pChips { grid-column: 1 / -1; } }
.vidrow { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start; }
.vidcell { flex: 0 0 auto; text-align: center; }
#vidCell { width: 120px; height: 240px; image-rendering: pixelated; border-radius: 4px; background: #07090c; display: block; }
.vidtab { border-collapse: collapse; font-size: 12.5px; }
.vidtab td, .vidtab th { padding: 2px 8px 2px 0; text-align: left; vertical-align: top; white-space: nowrap; }
.vidtab th { color: var(--muted); font-weight: 500; }
.vidtab .on { color: var(--sel); font-weight: 600; }
/* on a narrow screen the last column wraps, and anything still too wide scrolls inside the table, not the page */
@media (max-width: 760px) { .vidtab { display: block; max-width: 100%; overflow-x: auto; } .vidtab td:last-child { white-space: normal; } }
.bits { letter-spacing: 1px; }
.dots i { display: inline-block; width: 11px; height: 11px; margin-right: 2px; border-radius: 2px; background: var(--line, #ccd); vertical-align: middle; }
.dots i.on { background: var(--fg); }
.chipgrp { margin: 6px 0 12px; }
.chipgrp h3 { font-size: 13px; margin: 0 0 6px; font-weight: 600; }
.chiptiles { display: flex; flex-wrap: wrap; gap: 8px; }
.ctile { border: 1px solid var(--line, #ccd); border-radius: 6px; padding: 6px; background: var(--bg); cursor: pointer; text-align: left; font: inherit; color: inherit; }
.ctile.sel { outline: 2px solid var(--sel); }
.ctile.fault { border-color: #c0392b; }
.ctile.logic i { font-style: normal; font-size: 11px; opacity: .75; margin-right: 5px; }
.ctile canvas { display: block; image-rendering: pixelated; background: #07090c; margin-bottom: 4px; }
.ctile b { font-size: 12.5px; } .ctile span { font-size: 11.5px; color: var(--muted); margin-left: 4px; }
.ctile .nf { color: #c0392b; display: block; margin: 0; }
.ctile.virt { cursor: default; opacity: .75; }
.pinlist { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3px 18px; font-size: 12.5px; max-width: 560px; }
.pinlist label { display: flex; align-items: center; gap: 6px; justify-content: space-between; }
.pinlist label.flt { color: #c0392b; font-weight: 600; }
.pinlist select { font-size: 12px; padding: 1px 4px; }""")
rep("""    </section>
    <div class="col">""", """    </section>
    <section class="panel" id="pVideo">
      <h2>Video circuit <span class="aside"><label class="inline"><input type="checkbox" id="snowOn" checked> Snow (the CPU's black streaks)</label> · <button type="button" id="vidBeam" class="small">Follow the beam</button></span></h2>
      <div class="vidrow">
        <div class="vidcell"><canvas id="vidCell" width="6" height="12" aria-label="The cell under the beam, as dots"></canvas><div class="msg" id="vidCellCap"></div></div>
        <table class="vidtab mono" id="vidChain"></table>
        <table class="vidtab mono" id="vidData"></table>
      </div>
      <p class="hint" id="vidHint">The divider chain (sheet 2 of the schematic) scans the video RAM: one character per CPU clock, 112 clocks a line (Z65 and C1 count the columns, Z50 the groups of eight: 0–7 shown, 8–13 the right border and retrace), 12 scan lines a row (Z12: L1, L2, L4 counting the character's rows, L8 the five blank lines), 22 rows a frame (Z32: rows 16–21 are the top and bottom borders). Each byte is latched into Z28 (bits 0–5) and Z27 (graphics bit, bit 6, L8, BLANK*); Z29, the MCM6670 character generator, or Z8, the graphics multiplexer, gives the row of dots, and the shift register sends them out. When the CPU takes the video RAM (VID* low), Z7 clears the latches, so the beam draws black for about three characters: the snow. Shown: the beam at the current T-state, or shift-click a character on the screen to look at that cell.</p>
    </section>
    <section class="panel" id="pChips">
      <h2>Chips <span class="aside" id="chipInfo">click a chip for its pins and faults</span></h2>
      <div class="chipgrp"><h3>Video RAM: seven 2102 static RAMs (1K × 1), shown in screen layout</h3><div class="chiptiles" id="vTiles"></div></div>
      <div class="chipgrp"><h3 id="rTitle">RAM: eight dynamic RAMs</h3><div class="chiptiles" id="rTiles"></div></div>
      <div class="chipgrp"><h3 id="lTitle">ROMs, character generator, port latch and the keyboard board's chips</h3><div class="chiptiles" id="lTiles"></div></div>
      <div id="chipSel"></div>
      <p class="hint">Board numbers and bit order from the Technical Reference Handbook (1978) schematic. Each chip holds one bit of every byte; its map shows that bit for every address (white = 1). The video RAM maps are laid out like the screen (64 × 16); the RAM maps run row by row from 4000h. To simulate a fault, pick a chip, then set a pin: Open lifts it (an input then floats high), Low or High holds it there. An address pin fault makes the chip use the wrong cell; DIN or DOUT faults change that bit on writes or reads; chip select (CE, CS) high or a RAS or CAS fault takes the chip out of circuit, so its bit reads 1; WE high loses writes. Video RAM faults change the picture as well as what the CPU reads; a bad RAM chip is what Level I's memory size test runs into. RAM above 7FFFh (an Expansion Interface) has no chips here.</p>
    </section>
    <div class="col">""")
rep("const cpu = new Z80(bus);\ntrs.cpu = cpu;", "const cpu = new Z80(bus);\ntrs.cpu = cpu;\ntrs.clockBase = () => tTotal;")
rep("  peek(a) { return trs.peek(a & 0xFFFF); },", "  peek(a) { return trs.peekQuiet(a & 0xFFFF); },")
rep("const BMP = { size: 0x10000, read: a => trs.peek(a), has: a => a === undefined || trsMapped(a), what: 'memory' };", "const BMP = { size: 0x10000, read: a => trs.peekQuiet(a), has: a => a === undefined || trsMapped(a), what: 'memory' };")
rep("  trs.render(scr.img.data, [214, 232, 255], [6, 8, 12]);", "  trs.render(scr.img.data, [214, 232, 255], [6, 8, 12], Math.floor(tTotal / TRS.FRAME_T));\n  renderVideo(); renderChips();")
rep("  $('ramK').onchange = () => { trs.ramK = +$('ramK').value;", "  $('ramK').onchange = () => { trs.setRamK(+$('ramK').value);")
rep("try { const rk = +localStorage.getItem(LS_RAM); if ([4, 16, 48].includes(rk)) { trs.ramK = rk; $('ramK').value = rk; } } catch (e) {}",
    "try { const rk = +localStorage.getItem(LS_RAM); if ([4, 16, 48].includes(rk)) { trs.setRamK(rk); $('ramK').value = rk; } } catch (e) {}")
# debug list: chip faults
rep("  for (const [n, v] of Object.entries(pinF)) items.push(['pfault:' + n, 'pin fault', faultText(n, v)]);",
    "  for (const [n, v] of Object.entries(pinF)) items.push(['pfault:' + n, 'pin fault', faultText(n, v)]);\n  for (const [id, pin, v] of trs.faultList()) items.push(['cfault:' + id + ':' + pin, 'chip fault', `${id} (${trs.chipById[id].what}) ${CHIP_PIN_LABEL[pin] || pin} ${v === 'z' ? 'open' : v ? 'held high' : 'held low'}`]);")
rep("else if (t === 'pfault') setPinFault(v, null);", "else if (t === 'pfault') setPinFault(v, null); else if (t === 'cfault') { const j = v.indexOf(':'); trs.setFault(v.slice(0, j), v.slice(j + 1), null); disDirty = true; }")
rep("$('dbgClear').onclick = () => { for (const n of Object.keys(pinF)) delete pinF[n];", "$('dbgClear').onclick = () => { trs.clearFaults(); disDirty = true; for (const n of Object.keys(pinF)) delete pinF[n];")
rep("""function bindTrs() {""", r"""// ---------- video circuit ----------
let probe = null;                 // null: follow the beam; otherwise a video RAM address picked on the screen
const vid = { ctx: null, img: null, sig: '' };
const bitsOf = (v, n) => v.toString(2).padStart(n, '0');
function renderVideo() {
  const b = trs.beam(tTotal), V = probe !== null ? probe : b.V;
  if (!vid.ctx) { vid.ctx = $('vidCell').getContext('2d'); vid.img = vid.ctx.createImageData(6, 12); }
  const shown = V >= 0, v = shown ? trs.vread(V, true) : 0, rows = shown ? trs.cellDots(v) : new Array(12).fill(0);
  const cpuVid = cpu.cyc.some(c => (c.k === 'MR' || c.k === 'MW') && c.a >= 0x3C00 && c.a < 0x4000);
  const curScan = probe !== null ? -1 : b.scan;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) {
    const on = (rows[y] >> (5 - x)) & 1, o = (y * 6 + x) * 4, hl = y === curScan;
    vid.img.data[o] = on ? 214 : hl ? 40 : 8; vid.img.data[o + 1] = on ? 232 : hl ? 70 : 10; vid.img.data[o + 2] = on ? 255 : hl ? 120 : 14; vid.img.data[o + 3] = 255;
  }
  vid.ctx.putImageData(vid.img, 0, 0);
  $('vidCellCap').textContent = shown ? `${h4(0x3C00 + V)}h · row ${V >> 6}, column ${V & 63}` + (probe !== null ? ' (picked)' : '') : 'beam in the border';
  const yes = (c, t) => `<span class="${c ? 'on' : ''}">${t}</span>`;
  const chain = [
    ['Beam', `line ${b.line} of 264 · clock ${b.clk} of 112`],
    ['C1, Z65', `${b.c1} · ${bitsOf(b.z65, 2)}   column within 8: ${b.clk & 7}`],
    ['Z50', `${b.z50} of 0–13 ${b.z50 > 7 ? '(right border, retrace)' : ''}`],
    ['Z12  L8 L4 L2 L1', `${bitsOf(b.scan, 4)}  scan line ${b.scan} ${b.l8 ? '(blank line)' : b.scan === 7 ? '(blank line)' : ''}`],
    ['Z32', `row ${b.row} ${b.row > 15 ? '(top / bottom border)' : ''}`],
    ['V9–V0', shown ? `${bitsOf(V, 10)}  = ${h4(V)}h` : '— (border)'],
    ['BLANK*', yes(!b.blank, b.blank ? 'low: border, beam off' : 'high: picture')],
    ['VID*', yes(cpuVid, cpuVid ? 'low: the CPU has the video RAM' : 'high: the divider chain has it')],
    ['Mode', trs.modesel ? '32 characters (C1 held low)' : '64 characters'],
  ];
  const chips = TRS_VRAM_CHIPS.map(([id, bit]) => `${id}:${(v >> bit) & 1}`).join(' ');
  const gen = v & 0x80 ? `Z8 graphics: blocks ${bitsOf(v & 0x3F, 6)} (bit 0 top left)` : `Z29 character "${String.fromCharCode(v & 0x7F)}" (${h2(v & 0x7F)}h)`;
  const rowDots = shown && curScan >= 0 ? rows[curScan] : -1;
  const data = [
    ['Video RAM byte', shown ? `${h2(v)}h  ${bitsOf(v, 8)}` : '—'],
    ['Chips', shown ? chips + `  Z30 (bit 6): ${(v >> 6) & 1}` : '—'],
    ['Z28 latch', shown ? bitsOf(v & 0x3F, 6) + '  (bits 5–0)' : '—'],
    ['Z27 latch', shown ? `graphics ${(v >> 7) & 1} · bit 6 ${(v >> 6) & 1} · L8 ${b.l8 ? 1 : 0} · BLANK* ${b.blank ? 0 : 1}` : '—'],
    ['Generator', shown ? gen : '—'],
    ['Dots out', rowDots >= 0 ? '<span class="dots">' + [5, 4, 3, 2, 1, 0].map(d => `<i class="${(rowDots >> d) & 1 ? 'on' : ''}"></i>`).join('') + '</span>' + (cpuVid && trs.snowOn ? '  latch cleared: black' : '') : '—'],
  ];
  const html = r => r.map(([k, x]) => `<tr><th>${k}</th><td>${x}</td></tr>`).join('');
  const sig = html(chain) + html(data);
  if (sig !== vid.sig) { vid.sig = sig; $('vidChain').innerHTML = html(chain); $('vidData').innerHTML = html(data); }
}
// ---------- memory chips ----------
const CHIP_PIN_LABEL = { WE: 'WE (R/W)', DIN: 'DIN', DOUT: 'DOUT',
  Z59: { '1D': '1D (D0)', '2D': '2D (D1)', '3D': '3D (D2)', '4D': '4D (D3)', '1Q': '1Q cass out', '2Q*': '2Q* cass out', '3Q': '3Q motor', '4Q*': '4Q* 32/64' },
  Z1: { '4A': '4A (A0)', '4Y': '4Y KR0', '1A': '1A (A1)', '1Y': '1Y KR1', '5A': '5A (A2)', '5Y': '5Y KR2', '3A': '3A (A4)', '3Y': '3Y KR4', '2A': '2A (A5)', '2Y': '2Y KR5', '6A': '6A (A6)', '6Y': '6Y KR6' },
  Z2: { '1A': '1A (A3)', '1Y': '1Y KR3', '2A': '2A (A7)', '2Y': '2Y KR7', '3A': '3A spare', '3Y': '3Y spare', '4A': '4A spare', '4Y': '4Y spare', '5A': '5A spare', '5Y': '5Y spare', '6A': '6A spare', '6Y': '6Y spare' },
  Z3: { G1: 'G1 (KYBD*)', '1A': '1A KC0', '1Y': '1Y (D0)', '2A': '2A KC1', '2Y': '2Y (D1)', '3A': '3A KC3', '3Y': '3Y (D3)', '4A': '4A KC2', '4Y': '4Y (D2)' },
  Z4: { G1: 'G1 (KYBD*)', '1A': '1A KC6', '1Y': '1Y (D6)', '2A': '2A KC5', '2Y': '2Y (D5)', '3A': '3A KC7', '3Y': '3Y (D7)', '4A': '4A KC4', '4Y': '4Y (D4)' } };
const CHIP_NOTES = {
  MM2716E: 'The two Level I ROMs, 2K each. Pin 20 is the chip select the address decoder drives (ROMA* or ROMB*). The chips\' contents are not drawn here.',
  MCM6670: 'A0–A6 are the character code (bits 0–5 from latch Z28, bit 6 from Z27), RS1–RS3 the scan line of the character (L1, L2, L4), D0–D4 the five dots, D4 the leftmost. With CS high the outputs float and the shift register reads them as dots. Graphics cells do not go through this chip.',
  '74LS175': 'Clocked by each write to port FFh. D0 and D1 make the cassette output, D2 the motor relay, D3 the 32 or 64 character line. With no clock the outputs keep their last value; CLR low puts them at rest.',
  '74LS05': 'Open-collector inverters: an address line high pulls its row of keys low. An output stuck low keeps the row selected, so its keys show up on every row; stuck high or open, the row\'s keys are dead.',
  '74LS368': 'Inverting buffers, switched on by KYBD* on pin 1, that put the key columns on the data bus. A column input held low reads as a key down. With the enable high the four bits float and read as 1s. (An output stuck while the keyboard is not being read would also disturb the data bus; that is not shown.)'
};
let chipSel = 'Z63', chipSig = '', chipT = 0;
const tileCv = {};
function chipTiles() {
  const k16 = trs.ramK >= 16;
  $('rTitle').textContent = k16 ? 'RAM: eight 4116 dynamic RAMs (16K × 1), 4000h–7FFFh' : 'RAM: eight 4096 dynamic RAMs (4K × 1), 4000h–4FFFh';
  const sig = trs.chips.map(c => c.id + c.part + Object.keys(c.f).length).join() + chipSel + trs.rom.length;
  if (!trs.chipById[chipSel]) chipSel = 'Z63';
  if (sig === chipSig) return; chipSig = sig;
  const tile = c => { const n = Object.keys(c.f).length; return `<button type="button" class="ctile${c.id === chipSel ? ' sel' : ''}${n ? ' fault' : ''}" data-id="${c.id}" title="${c.id}: ${c.part}, ${c.what}"><canvas width="${c.part === '2102' ? 64 : k16 ? 128 : 64}" height="${c.part === '2102' ? 16 : k16 ? 128 : 64}" style="width:${c.part === '2102' ? 128 : 128}px;height:${c.part === '2102' ? 32 : 128}px"></canvas><b>${c.id}</b><span>${c.part === '2102' ? 'bit ' + c.bit : 'D' + c.bit}</span>${n ? `<span class="nf">${n} fault${n > 1 ? 's' : ''}</span>` : ''}</button>`; };
  const vt = trs.vbank.map(tile); vt.splice(6, 0, `<div class="ctile virt" title="No chip: Z30 makes bit 6"><div style="width:128px;height:32px;display:flex;align-items:center;justify-content:center;font-size:11.5px">NOR of bits 5, 7</div><b>Z30</b><span>bit 6</span></div>`);
  $('vTiles').innerHTML = vt.join('');
  $('rTiles').innerHTML = trs.rbank.map(tile).join('');
  // ROMs and logic chips show their name only (a ROM's bits are its contents)
  const ltile = c => { const n = Object.keys(c.f).length; return `<button type="button" class="ctile logic${c.id === chipSel ? ' sel' : ''}${n ? ' fault' : ''}" data-id="${c.id}" title="${c.id}: ${c.part}, ${c.what}, ${c.range}"><i>${c.part}</i><b>${c.id}</b><span>${c.what.replace('keyboard ', '')}</span>${n ? `<span class="nf">${n} fault${n > 1 ? 's' : ''}</span>` : ''}</button>`; };
  $('lTiles').innerHTML = [...trs.roms, ...trs.lchips].map(ltile).join('');
  $('lTitle').textContent = (trs.roms.length ? 'Level I ROMs, c' : trs.level === 'Level II' ? 'Level II ROMs are on their own board and have no chips here. C' : 'C') + 'haracter generator, port latch and the keyboard board\'s chips';
  const nf = trs.faultList().length; $('chipInfo').textContent = nf ? `${nf} chip fault${nf > 1 ? 's' : ''} set` : 'click a chip for its pins and faults';
  for (const c of trs.chips) tileCv[c.id] = document.querySelector(`.ctile[data-id="${c.id}"] canvas`);
  chipDetail();
}
function chipBitmaps() {
  for (const c of trs.chips) {
    const cv = tileCv[c.id]; if (!cv) continue;
    const ctx = cv.getContext('2d'), W = cv.width, Hh = cv.height, img = ctx.createImageData(W, Hh), d = img.data, n = W * Hh, m = 1 << c.bit;
    for (let i = 0; i < n; i++) { const on = c.arr[c.base + i] & m, o = i * 4; d[o] = d[o + 1] = d[o + 2] = on ? 230 : 18; d[o + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
}
function chipDetail() {
  const c = trs.chipById[chipSel]; if (!c) { $('chipSel').innerHTML = ''; return; }
  const pins = MEM_PINOUTS[c.part];
  const sel = (name, kind) => {
    if (kind === 'p' || kind === 'g' || kind === 'c') return `<span class="muted">${kind === 'g' ? 'ground' : kind === 'c' ? 'not used' : 'supply'}</span>`;
    const v = c.f[name], cur = v === undefined ? '' : v === 'z' ? 'z' : String(v);
    return `<select data-pin="${name}" aria-label="${c.id} pin ${name}">${[['', 'OK'], ['z', 'Open'], ['0', 'Low'], ['1', 'High']].map(([k, t]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  };
  $('chipSel').innerHTML = `<div class="row" style="align-items:baseline;gap:12px"><b>${c.id}</b><span>${c.part}, ${c.what} (${c.range})</span><button type="button" id="chipClr" class="small">Clear this chip</button><button type="button" id="chipClrAll" class="small">Clear all chip faults</button></div>
    <div class="pinlist mono">${pins.map(([n, name, kind]) => `<label class="${c.f[name] !== undefined ? 'flt' : ''}"><span>${String(n).padStart(2)} ${(CHIP_PIN_LABEL[c.id] || {})[name] || CHIP_PIN_LABEL[name] || name}</span>${sel(name, kind)}</label>`).join('')}</div>${CHIP_NOTES[c.part] ? `<p class="hint">${CHIP_NOTES[c.part]}</p>` : ''}`;
  $('chipClr').onclick = () => { trs.clearFaults(c.id); disDirty = true; chipSig = ''; render(); };
  $('chipClrAll').onclick = () => { trs.clearFaults(); disDirty = true; chipSig = ''; render(); };
  for (const s of $('chipSel').querySelectorAll('select')) s.onchange = () => { const v = s.value; trs.setFault(c.id, s.dataset.pin, v === '' ? null : v === 'z' ? 'z' : +v); disDirty = true; chipSig = ''; render(); };
}
function renderChips() {
  chipTiles();
  const now = performance.now(); if (running && now - chipT < 200) return; chipT = now;
  chipBitmaps();
}

function bindTrs() {
  $('snowOn').onchange = () => { trs.snowOn = $('snowOn').checked; trs.snow = []; trs.snowPrev = []; };
  $('vidBeam').onclick = () => { probe = null; renderVideo(); };
  $('trsScreen').addEventListener('click', e => {
    if (!e.shiftKey) return;
    const r = $('trsScreen').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 384, y = (e.clientY - r.top) / r.height * 192;
    let col = Math.floor(x / 6), row = Math.floor(y / 12); if (trs.modesel) col &= ~1;
    probe = Math.max(0, Math.min(15, row)) * 64 + Math.max(0, Math.min(63, col)); renderVideo();
  });
  for (const id of ['vTiles', 'rTiles', 'lTiles']) $(id).addEventListener('click', e => { const t = e.target.closest('[data-id]'); if (!t) return; chipSel = t.dataset.id; chipSig = ''; renderChips(); });""")

# for the documentation's screenshot script and for tests: the machine, the CPU and a redraw
rep("// ---------- init ----------", "// ---------- init ----------\nwindow.trsBench = { trs, cpu, render: () => { disDirty = true; render(); }, followBeam: () => { probe = null; } };")

# ---------- cassette ----------
rep('<script src="src/trs80.js"></script>', '<script src="src/trs80cass.js"></script>\n<script src="src/trs80.js"></script>')
rep("""      <section class="panel">
        <h2>Program""", """      <section class="panel" id="pCass">
        <h2>Cassette <span class="aside" id="cassInfo">blank tape</span></h2>
        <div class="row cassbtns">
          <button type="button" id="cassPlay" data-m="play">▶ Play</button><button type="button" id="cassRec" data-m="record">● Record</button><button type="button" id="cassStop" data-m="stop">■ Stop</button><button type="button" id="cassRew">⏮ Rewind</button>
        </div>
        <div class="row" style="margin-top:6px">
          <button type="button" id="cassLoad" class="primary">Load tape…</button><input type="file" id="cassIn" hidden accept=".wav,.cas">
          <button type="button" id="cassWav">Save WAV</button><button type="button" id="cassCas">Save CAS</button><button type="button" id="cassBlank">Blank tape</button>
        </div>
        <canvas id="cassScope" width="600" height="110" aria-label="The tape signal at the head"></canvas>
        <div class="scrinfo mono" style="font-size:12.5px"><span>Tape <b id="cassPos">0.0 s</b></span><span>Motor <b id="cassMot">off</b></span><span>Out <b id="cassOutLv">0.46 V</b></span><span>Z24 <b id="cassZ24">0</b></span></div>
        <div class="msg" id="cassMsg"></div>
        <p class="hint">Like the recorder: press Play or Record, then type <span class="mono">CLOAD</span> or <span class="mono">CSAVE</span>; the tape moves only while the TRS-80 closes the motor relay (port FFh bit 2). CSAVE writes pulses through port FFh bits 0–1 (0.85 V, then 0 V, back to 0.46 V); on playback the input circuit, Z4, filters, rectifies and level-detects the tape, and each pulse sets flip-flop Z24, read on bit 7. Each bit starts with a clock pulse, and a 1 has a second pulse halfway: about 250 baud from Level I, 500 from Level II. A WAV file plays and records like a real tape: save one to play into a real Model I, or load a recording of one of your tapes. A CAS file holds just the bytes.</p>
        <p class="hint">The scope shows the last 25 ms at the head: the tape signal, and a mark where the level detector set Z24.</p>
      </section>

      <section class="panel">
        <h2>Program""")
rep(".pinlist select { font-size: 12px; padding: 1px 4px; }", """.pinlist select { font-size: 12px; padding: 1px 4px; }
.cassbtns button.on { outline: 2px solid var(--sel); font-weight: 600; }
#cassScope { width: 100%; height: auto; display: block; margin-top: 10px; border-radius: 4px; background: #07090c; }""")
rep("  $('cassMotor').textContent = trs.motor ? 'on' : 'off';", "  $('cassMotor').textContent = trs.motor ? 'on' : 'off';\n  trs.tapeSync(); renderCass();")
rep("// ---------- init ----------", r"""// cassette
const tape = trs.tape;
function cassMode(m) {
  tape.setMode(m, tTotal);
  $('cassMsg').textContent = m === 'record' ? 'Recording: type CSAVE (the tape moves while the motor runs). Press Stop when it is done.' : m === 'play' ? 'Playing: type CLOAD; the tape moves while the motor runs.' : '';
  renderCass();
}
function cassDownload(bytes, name, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
let cassSig = '';
function renderCass() {
  const len = tape.end, info = (tape.name ? tape.name + ', ' : '') + (len ? len.toFixed(1) + ' s' : 'blank tape');
  $('cassInfo').textContent = info;
  $('cassPos').textContent = tape.time.toFixed(1) + ' s';
  $('cassMot').textContent = trs.motor ? (tape.mode === 'stop' ? 'on (tape stopped: press Play or Record)' : 'on') : 'off';
  $('cassOutLv').textContent = TRSCassette.volts(trs.cassOut).toFixed(2) + ' V';
  $('cassZ24').textContent = trs.cassLatch ? '1 (set)' : '0';
  for (const b of document.querySelectorAll('.cassbtns [data-m]')) b.classList.toggle('on', b.dataset.m === tape.mode);
  $('cassWav').disabled = $('cassCas').disabled = !len;
  const sig = tape.time + tape.mode + len + (document.documentElement.classList.contains('light') ? 'l' : 'd');
  if (sig === cassSig) return; cassSig = sig;
  const c = $('cassScope'), g = c.getContext('2d'), W = c.width, H = c.height, sc = tape.scope(25), n = sc.samples.length;
  g.fillStyle = '#07090c'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#26303c'; g.lineWidth = 1; g.beginPath();
  for (let ms = 0; ms <= 25; ms += 5) { const x = Math.round(ms / 25 * (W - 1)) + 0.5; g.moveTo(x, 0); g.lineTo(x, H); }
  g.moveTo(0, H / 2 + 0.5); g.lineTo(W, H / 2 + 0.5); g.stroke();
  g.fillStyle = '#e0a030'; for (const h of sc.hits) g.fillRect(Math.round(h / n * W) - 1, 0, 3, 8);
  g.strokeStyle = tape.mode === 'record' ? '#ff6b6b' : '#d6e8ff'; g.lineWidth = 1.5; g.beginPath();
  for (let x = 0; x < W; x++) {
    const a = Math.floor(x / W * n), b = Math.max(a + 1, Math.floor((x + 1) / W * n)); let lo = 1, hi = -1;
    for (let k = a; k < b && k < n; k++) { lo = Math.min(lo, sc.samples[k]); hi = Math.max(hi, sc.samples[k]); }
    const y1 = H / 2 - hi * H * 0.42, y2 = H / 2 - lo * H * 0.42;
    if (x === 0) g.moveTo(x, y1); g.lineTo(x, y1); g.lineTo(x, y2);
  }
  g.stroke();
  g.fillStyle = '#7d8a99'; g.font = '11px IBM Plex Mono, monospace'; g.fillText('−25 ms', 4, H - 5); g.fillText('head', W - 34, H - 5);
}
function wireCass() {
  for (const b of document.querySelectorAll('.cassbtns [data-m]')) b.onclick = () => cassMode(b.dataset.m);
  $('cassRew').onclick = () => { const m = tape.mode; tape.setMode('stop', tTotal); tape.rewind(); if (m !== 'stop') tape.setMode(m, tTotal); cassSig = ''; renderCass(); };
  $('cassBlank').onclick = () => { tape.blank(); $('cassMsg').textContent = 'A blank tape is in.'; cassSig = ''; renderCass(); };
  $('cassLoad').onclick = () => $('cassIn').click();
  $('cassIn').onchange = async () => {
    const f = $('cassIn').files[0]; if (!f) return; $('cassIn').value = '';
    const buf = new Uint8Array(await f.arrayBuffer());
    try {
      if (/\.wav$/i.test(f.name) || (buf[0] === 0x52 && buf[1] === 0x49)) {
        const w = TRSCassette.parseWav(buf); tape.setSamples(w.samples, w.rate, f.name);
        $('cassMsg').textContent = `${f.name}: ${(w.samples.length / w.rate).toFixed(1)} s at ${w.rate} Hz. Press Play, then type CLOAD.`;
      } else {
        const r = tape.loadCas(buf, f.name);
        $('cassMsg').textContent = `${f.name}: ${buf.length} bytes, written to tape at ${r.baud} baud (${r.seconds.toFixed(1)} s). Press Play, then type CLOAD.`;
      }
    } catch (e) { $('cassMsg').textContent = f.name + ': ' + e.message; }
    cassSig = ''; renderCass();
  };
  $('cassWav').onclick = () => { if (tape.mode === 'record') cassMode('stop'); cassDownload(tape.toWav(), (tape.name || 'tape').replace(/\.\w+$/, '') + '.wav', 'audio/wav'); };
  $('cassCas').onclick = () => {
    if (tape.mode === 'record') cassMode('stop');
    const r = tape.toCas();
    if (!r.bytes.length) { $('cassMsg').textContent = 'No data found on the tape.'; return; }
    cassDownload(r.bytes, (tape.name || 'tape').replace(/\.\w+$/, '') + '.cas', 'application/octet-stream');
    $('cassMsg').textContent = `Saved ${r.bytes.length} bytes from ${r.blocks} block${r.blocks === 1 ? '' : 's'} at ${r.baud} baud.`;
  };
  renderCass();
}
// ---------- init ----------""")
rep("window.trsBench = { trs, cpu,", "wireCass();\nwindow.trsBench = { trs, cpu, tape,")

# the on-screen keyboard (tools/osk.html, the same block in every emulator) goes at the end of the page
i = out.rindex('</html>'); out = out[:i] + pathlib.Path(__file__).with_name('osk.html').read_text(encoding='utf-8') + out[i:]
pathlib.Path('z80-bench.html').write_text(out, encoding='utf-8')
print('wrote z80-bench.html', len(out))
