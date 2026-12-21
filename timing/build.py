#!/usr/bin/env python3
# Builds timing/osborne-timing.html: one file with the Z80 core and the timing simulation inside it.
import os, re
here = os.path.dirname(os.path.abspath(__file__))
core = open(os.path.join(here, '..', 'src', 'z80core.js')).read()
sim = open(os.path.join(here, 'sim.js')).read()
strip = lambda s: re.sub(r"\nif \(typeof module !== 'undefined'\).*", '\n', s)
page = open(os.path.join(here, 'page.html')).read().replace('/*Z80CORE*/', strip(core)).replace('/*SIM*/', strip(sim))
open(os.path.join(here, 'osborne-timing.html'), 'w').write(page)
print('built osborne-timing.html,', len(page), 'bytes')
