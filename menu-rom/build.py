# Builds the 27512 image: OSB_ROM=/path/to/your/EXEC-ROM.bin python3 build.py   (run it in this folder)
# Slice 0: the original ROM (read from your own copy; it is copyrighted and never kept here). Slices 1-5: programs.
# Slice 6: the system block (copied to RAM at 4000h). Slice 7: menu and tests (what a reset shows).
import subprocess, sys, pathlib, json, os
sys.path.insert(0, '.'); import font
H = pathlib.Path('.'); B = H / 'build'; B.mkdir(exist_ok=True)
PROGS = [p for p in json.loads((H / 'progs.json').read_text()) if (H / p['src']).exists()]   # in menu order: {"src", "title"}
def asm(src, out):
    r = subprocess.run(['node', 'asm2.js', str(src), str(out)], capture_output=True, text=True); print(r.stdout.strip()); assert r.returncode == 0, r.stdout
    return json.loads(pathlib.Path(str(out).replace('.bin', '.sym.json')).read_text())
def keytab():
    N = [['[', "'", 13, 0, 0, 0, 9, 27], list('87654321'), list('iuytrewq'), list('kjhgfdsa'), [',', 'm', 'n', 'b', 'v', 'c', 'x', 'z'], ['9', 'o', 'p', '.', ' ', '0', 8, 11], ['=', 'l', chr(92), ';', '/', '-', 10, 12], [0] * 8]
    S = [[']', '"', 13, 0, 0, 0, 9, 255], list('*&^%$#@!'), list('IUYTREWQ'), list('KJHGFDSA'), ['<', 'M', 'N', 'B', 'V', 'C', 'X', 'Z'], ['(', 'O', 'P', '>', ' ', ')', 127, 11], ['+', 'L', '|', ':', '?', '_', 10, 12], [0] * 8]
    f = lambda T: '\n'.join('  DB ' + ','.join(str(ord(c) if isinstance(c, str) else c) for c in row) for row in T)
    return 'kt_norm:\n' + f(N) + '\nkt_shift:\n' + f(S) + '\n'
def kernel(tab):
    k = (H / 'kernel.asm').read_text() + (H / 'disk.asm').read_text() + (H / 'editor.asm').read_text() + keytab()
    keys = '456789ABCDEFGHIJ'
    menu = ''.join(f'  DB "{keys[i]}  {p["title"]}",13,10\n' for i, p in enumerate(PROGS))
    k = k.replace(';PROGMENU\n', menu).replace(';PROGTAB', f'NPROG EQU {len(PROGS)}\nprogtab:\n' + ''.join(f'  DB {s}\n  DW {o},{n}\n' for s, o, n in tab) + '  DB 0\n')
    k += 'font:\n' + '\n'.join('  DB ' + ','.join(str(v) for v in g) for g in font.rows()) + '\nkend:\n'
    (B / 'sys6.asm').write_text(k); return asm(B / 'sys6.asm', B / 'sys6.bin')
sym = kernel([(0, 0, 0)] * len(PROGS))
API = ['conout', 'conin', 'kget', 'puts', 'puthex', 'cls', 'gotoxy', 'getline', 'progmenu', 'beep', 'crlf', 'puthex16', 'gethex', 'skipsp', 'fload', 'fsave', 'getname', 'eask', 'dly4', 'curon', 'curoff', 'caddr', 'upc', 'kraw']
# programs reach the system block through its jump table (three bytes an entry from 4003h), so they need not be rebuilt when it changes
inc = '; entry points of the system block, and its variables\n' + ''.join(f'{n} EQU {0x4003 + 3 * i}\n' for i, n in enumerate(API))
inc += ''.join(f'{n} EQU {sym[n.upper()]}\n' for n in ['crow', 'ccol', 'kmod', 'fname', 'lbuf', 'STACK'])
(B / 'prelude.inc').write_text(inc)
img = bytearray(b'\xff' * 0x10000); tab = []; sl, off = 5, 0
for p in PROGS:
    name = pathlib.Path(p['src']).stem
    (B / (name + '.asm')).write_text(inc + (H / p['src']).read_text()); asm(B / (name + '.asm'), B / (name + '.bin'))
    b = (B / (name + '.bin')).read_bytes(); assert len(b) <= 0x2000, name
    if off + len(b) > 0x2000: sl, off = sl - 1, 0
    assert sl >= 1, 'out of slices'
    img[sl * 0x2000 + off: sl * 0x2000 + off + len(b)] = b; tab.append((sl, off, len(b))); off += len(b)
kernel(tab)
blob = (B / 'sys6.bin').read_bytes()
stub = f"""; slice 6 of the 27512: copies the system block to RAM and starts it
  ORG 0
  DI
  JP 0010h
  ORG 8
  OUT (0),A               ; swslice: the same bytes in every custom slice
  JP (HL)
  ORG 10h
  LD HL,4000h             ; is there RAM? (no RAM board: back to the main menu)
  LD (HL),55h
  LD A,(HL)
  CP 55h
  JR NZ,bad
  LD (HL),0AAh
  LD A,(HL)
  CP 0AAh
  JR NZ,bad
  LD HL,0100h
  LD DE,4000h
  LD BC,{len(blob)}
  LDIR
  JP 4000h
bad: LD A,0DEh
  LD HL,0
  JP 8
"""
(B / 'stub6.asm').write_text(stub); asm(B / 'stub6.asm', B / 'stub6.bin')
s6 = bytearray(b'\xff' * 0x2000); st = (B / 'stub6.bin').read_bytes(); s6[:len(st)] = st; assert len(st) <= 0x100 and len(blob) <= 0x1F00, len(blob); s6[0x100:0x100 + len(blob)] = blob
subprocess.run([sys.executable, 'menu.py'], check=True); subprocess.run([sys.executable, 'build/gen_menu.py'], check=True, capture_output=True)
asm(B / 'menu7.asm', B / 'menu7.bin'); s7 = (B / 'menu7.bin').read_bytes(); assert len(s7) <= 0x2000
(B / 'menu-slice.bin').write_bytes(s7 + b'\xff' * (0x2000 - len(s7)))      # slice 7 alone: for a 2764 or 28C64, menu and tests only
img[0xC000:0xE000] = s6; img[0xE000:0xE000 + len(s7)] = s7
(B / 'custom.bin').write_bytes(img)
ex = os.environ.get('OSB_ROM')                  # your own copy of the original ROM (8K): it goes in slice 0
if ex: img[0:0x2000] = pathlib.Path(ex).read_bytes()[:0x2000]; (B / 'full.bin').write_bytes(img); print('full image checksum %04X' % (sum(img) & 0xFFFF))
else: print('OSB_ROM is not set: only build/custom.bin was written (slice 0 empty)')
used = sum(n for _, _, n in tab)
print('system block', 0x100 + len(blob), 'of 8192; programs', used, 'bytes in slices', sorted({s for s, _, _ in tab}))
