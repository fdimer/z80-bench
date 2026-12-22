# python3 fixjr.py prog.asm : turn out-of-range JR into JP in the source, using the last build's prelude
import sys, subprocess, json, re, pathlib
src = pathlib.Path(sys.argv[1]); built = pathlib.Path('build') / src.name
for _ in range(30):
    pre = pathlib.Path('build/prelude.inc').read_text()
    built.write_text(pre + src.read_text())
    r = subprocess.run(['node', 'asm2.js', str(built), str(built).replace('.asm', '.bin')], capture_output=True, text=True)
    if r.returncode == 0: print('clean:', r.stdout.strip()); break
    errs = json.loads(r.stdout[r.stdout.index('['):]); off = pre.count('\n'); lines = src.read_text().split('\n'); n = 0
    for e in errs:
        i = e['line'] - 1 - off
        if 'relative jumps' in e['msg'] and re.search(r'\bJR\b', lines[i]): lines[i] = re.sub(r'\bJR\b', 'JP', lines[i]); n += 1
        else: print('other error:', e, lines[i] if 0 <= i < len(lines) else '')
    src.write_text('\n'.join(lines))
    if not n: break
