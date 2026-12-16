# Builds the standalone page: one self-contained file with every script from src/ inlined
# (handy for emailing, for opening without the src/ folder, and for publishing).
# Usage: python build.py
import pathlib, re
here = pathlib.Path(__file__).parent
SRC = next(p for p in sorted(here.glob('*-bench.html')) if 'standalone' not in p.name)
page = SRC.read_text(encoding='utf-8')
assert page.lstrip().lower().startswith('<!doctype html>'), 'the page must start with <!doctype html>'
assert '<meta name="viewport"' in page, 'the page needs its viewport line, or phones lay it out 980 pixels wide'
def inline(m):
    return '<script>\n' + (here / 'src' / m.group(1)).read_text(encoding='utf-8') + '</script>'
page, n = re.subn(r'<script src="src/([\w.-]+)"></script>', inline, page)
assert n >= 2 and '<script src="src/' not in page, 'a script was left out'
out = here / SRC.name.replace('.html', '-standalone.html')
out.write_text(page, encoding='utf-8')
print('wrote', out.name + ',', len(page), 'bytes,', n, 'scripts inlined')
