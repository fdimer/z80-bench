# Generates build/boardtest.asm: Osborne Executive board test ROM (2764 / 28C64 for UD18).
import itertools
cnt = itertools.count()
out = []
def L(s=''): out.append(s)
def call(reg, label):            # call without a stack: the return address goes in IY or IX
    r = f'r{next(cnt)}'
    L(f'  LD {reg},{r}'); L(f'  JP {label}'); L(f'{r}:')
def beep(ok):                    # high pip = pass, low buzz = fail
    if ok is True: L('  LD L,60'); L('  LD DE,400')
    elif ok is False: L('  LD L,0'); L('  LD DE,700')
    call('IY', 'beep'); L('  LD DE,200'); call('IY', 'delay')
def beepA():                     # A = 0: pip, else buzz
    r = next(cnt)
    L('  OR A'); L(f'  JR NZ,bz{r}'); L('  LD L,60'); L('  LD DE,400'); L(f'  JR bb{r}')
    L(f'bz{r}: LD L,0'); L('  LD DE,700'); L(f'bb{r}:'); call('IY', 'beep'); L('  LD DE,200'); call('IY', 'delay')
def at(row, col): return 0xC000 + row * 128 + col
def text(row, col, label):
    L(f'  LD HL,0{at(row, col):04X}h'); L(f'  LD DE,{label}'); call('IY', 'pstr')
def memtest(ranges, attr=False):  # mask ends in A', a failing address in SP
    L('  LD SP,0'); L("  EX AF,AF'"); L('  XOR A'); L("  EX AF,AF'")
    for s, e in ranges:
        L(f'  LD HL,0{s:04X}h'); L(f'  LD DE,0{e & 0xFFFF:04X}h'); call('IY', 'mta' if attr else 'mt')

PA, CRA, PB, CRB, VIDENA, RTC, SIOA, SIOB = 0x00, 0x01, 0x02, 0x03, 0x1C, 0x18, 0x0D, 0x0F
L('; Osborne Executive board test ROM, version 3. For UD18 (2764 or 28C64), 0000h-1FFFh.')
L('; Uses no RAM and no stack until each part has been tested. Results: tones and the screen.')
L('  ORG 0'); L('start: DI'); L('  XOR A'); L('  LD I,A          ; I counts the passes'); L('  JP pass')
L('  DB " OSBORNE EXECUTIVE BOARD TEST V3 "')
L('  ORG 66h'); L('  JP start        ; NMI')
L('  ORG 80h')
L('pass: DI'); L('  LD A,I'); L('  INC A'); L('  LD I,A')
L('; ---- I/O burst: IORQ*, IOCS*, SYS SEL* and VID ENA* each pulse 512 times ----')
L('  LD DE,512'); L('io1: IN A,(01h)'); L(f'  OUT (0{VIDENA:02X}h),A'); L('  DEC DE'); L('  LD A,D'); L('  OR E'); L('  JR NZ,io1')
L('; ---- system PIA UD12: port A all inputs (banks float on), PB3 output for the speaker ----')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({PA}),A'); L(f'  OUT ({CRB}),A'); L('  LD A,08h'); L(f'  OUT ({PB}),A')
L('  LD A,04h'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({CRB}),A'); L('  XOR A'); L(f'  OUT ({PB}),A')
L('; start of pass: two quick rising pips')
L('  LD L,90'); L('  LD DE,200'); call('IY', 'beep'); L('  LD DE,60'); call('IY', 'delay'); L('  LD L,45'); L('  LD DE,300'); call('IY', 'beep')
L('  LD DE,500'); call('IY', 'delay')
L("; ---- tests 1-4: video RAM; masks kept in B', D', E', H' ----")
for i, (s, attr, reg) in enumerate([(0xC000, False, 'B'), (0xC800, False, 'D'), (0xD000, True, 'E'), (0xD800, True, 'H')]):
    memtest([(s, s + 0x800)], attr)
    L("  EX AF,AF'"); L('  EXX'); L(f'  LD {reg},A'); L('  EXX'); beepA()
L('; ---- font: clear UB12, then load the shapes (writes to 0000h-07FFh reach the font RAM) ----')
L('  LD HL,0'); L('fc1: LD (HL),0'); L('  INC HL'); L('  LD A,H'); L('  CP 08h'); L('  JR NZ,fc1')
L('  LD DE,font'); L('fl1: LD A,(DE)'); L('  CP 0FFh'); L('  JR Z,fl3'); L('  LD L,A'); L('  LD H,0')
L('  ADD HL,HL'); L('  ADD HL,HL'); L('  ADD HL,HL'); L('  ADD HL,HL'); L('  INC HL'); L('  INC DE'); L('  LD B,7')
L('fl2: LD A,(DE)'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  DJNZ fl2'); L('  JR fl1'); L('fl3:')
L('; ---- clear the screen: spaces, then full-intensity attributes ----')
L('  LD HL,0C000h'); L('cl1: LD (HL),20h'); L('  INC HL'); L('  LD A,H'); L('  CP 0D0h'); L('  JR NZ,cl1')
L('cl2: LD (HL),80h'); L('  INC HL'); L('  LD A,H'); L('  CP 0E0h'); L('  JR NZ,cl2')
L('  LD A,(0C000h)   ; loads the attribute latch with 80h, so printed characters get full intensity')
L(f'  OUT (0{VIDENA:02X}h),A')
text(0, 0, 'm_title'); L(f'  LD HL,0{at(0, 46):04X}h'); L('  LD A,I'); call('IX', 'phex')
for r in range(11): text(2 + r, 0, f'm_t{r + 1}')
text(14, 0, 'm_key1'); text(15, 0, 'm_key2')
for r, reg in enumerate('BDEH'):
    L('  EXX'); L(f'  LD A,{reg}'); L('  EXX'); L(f'  LD HL,0{at(2 + r, 36):04X}h'); call('IY', 'pres')
def resline(row, ranges, chips=None):
    memtest(ranges)
    L("  EX AF,AF'"); L('  LD C,A'); L(f'  LD HL,0{at(row, 36):04X}h'); call('IY', 'pres')
    L('  EX DE,HL'); L('  LD HL,0'); L('  ADD HL,SP'); L('  EX DE,HL     ; DE = a failing address')
    r = next(cnt)
    L('  LD A,C'); L('  OR A'); L(f'  JR Z,ok{r}')
    L('  LD (HL),"A"'); L('  INC HL'); L('  LD (HL),"T"'); L('  INC HL'); L('  INC HL')
    L('  LD A,D'); call('IX', 'phex'); L('  LD A,E'); call('IX', 'phex')
    if chips:
        r2 = next(cnt)
        L('  INC HL'); L('  LD A,C'); L('  CP 0FFh'); L(f'  JR NZ,ac{r2}'); L('  LD DE,m_all'); call('IY', 'pstr'); L(f'  JR ad{r2}')
        L(f'ac{r2}: LD DE,{chips}'); call('IY', 'pchips'); L(f'ad{r2}:')
    L(f'ok{r}: LD A,C'); beepA()
L('; ---- test 5: scratch RAM UD15 ----')
resline(6, [(0x2000, 0x2800)])
L('; ---- tests 6-7: RAM board, PRI1 (PA0) low then high ----')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L('  INC A'); L(f'  OUT ({PA}),A     ; DDRA: PA0 output'); L('  LD A,04h'); L(f'  OUT ({CRA}),A')
L('  XOR A'); L(f'  OUT ({PA}),A     ; PRI1 low')
resline(7, [(0x4000, 0xC000), (0xE000, 0x10000)], 'chips0')
L('  LD A,01h'); L(f'  OUT ({PA}),A     ; PRI1 high')
resline(8, [(0x4000, 0xC000), (0xE000, 0xF000)], 'chips1')
exec(compile("\nL('; ---- test 8: RAM board read-back right after each write (no refresh needed) ----')\nL('  LD C,0          ; C collects wrong bits')\ndef rbrow(row, label, addr, pri):\n    text(row, 0, label)\n    L(f'  LD A,{pri}'); L(f'  OUT ({PA}),A')\n    L(f'  LD HL,0{at(row, 45):04X}h')\n    for w in (0x00, 0xFF, 0x55, 0xAA, 0x01, 0x80):\n        L(f'  LD A,0{w:02X}h'); L(f'  LD (0{addr:04X}h),A'); L(f'  LD A,(0{addr:04X}h)'); L('  LD E,A'); L(f'  XOR 0{w:02X}h'); L('  OR C'); L('  LD C,A'); L('  LD A,E')\n        call('IX', 'phex'); L('  INC HL')\nrbrow(17, 'm_rb0', 0xF000, 0)\nrbrow(18, 'm_rb1', 0x4000, 0)\nrbrow(19, 'm_rb2', 0x4000, 1)\nL(f'  LD HL,0{at(9, 36):04X}h'); L('  LD A,C'); call('IY', 'pres'); L('  LD A,C'); beepA()\n",'rb','exec'))
L('  XOR A'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({PA}),A     ; DDRA: all inputs again'); L('  LD A,04h'); L(f'  OUT ({CRA}),A')
L('; ---- test 9: SIO UD4 answers (RR0 of both channels after a channel reset) ----')
L('  LD A,18h'); L(f'  OUT (0{SIOA:02X}h),A'); L(f'  OUT (0{SIOB:02X}h),A')
L(f'  IN A,(0{SIOA:02X}h)'); L('  LD D,A'); L(f'  IN A,(0{SIOB:02X}h)'); L('  LD E,A')
L(f'  LD HL,0{at(10, 26):04X}h'); L('  LD A,D'); call('IX', 'phex'); L('  INC HL'); L('  LD A,E'); call('IX', 'phex')
L('  LD C,0'); L('  LD A,D'); L('  CP 0FFh'); L('  JR NZ,si1'); L('  INC C'); L('si1: LD A,E'); L('  CP 0FFh'); L('  JR NZ,si2'); L('  INC C')
L(f'si2: LD HL,0{at(10, 36):04X}h'); L('  LD A,C'); L('  OR A'); L('  JR Z,si3'); L('  LD DE,m_norep'); call('IY', 'pstr'); L('  JR si4')
L('si3: LD DE,m_ok'); call('IY', 'pstr'); L('si4: LD A,C'); beepA()
L('; ---- test 10: the VBLANK counter UE13 (port 18h) moves ----')
L(f'  IN A,(0{RTC:02X}h)'); L('  LD C,A'); L('  LD DE,150'); call('IY', 'delay'); L('  LD D,C'); L(f'  IN A,(0{RTC:02X}h)'); L('  LD E,A')
L(f'  LD HL,0{at(11, 26):04X}h'); L('  LD A,D'); call('IX', 'phex'); L('  INC HL'); L('  LD A,E'); call('IX', 'phex')
L(f'  LD HL,0{at(11, 36):04X}h'); L('  LD A,E'); L('  CP D'); L('  JR NZ,vb1'); L('  LD DE,m_stuck'); call('IY', 'pstr'); L('  LD A,1'); L('  JR vb2')
L('vb1: LD DE,m_ok'); call('IY', 'pstr'); L('  XOR A'); L('vb2:'); beepA()
L('; ---- test 11: the stack at FDDCh (where the boot ROM puts it) ----')
L(f'  LD HL,0{at(12, 36):04X}h'); L('  LD (HL),"."')
L('  LD HL,0FDD0h'); L('  LD B,16'); L('  LD C,0')
L('sg1: LD (HL),55h'); L('  LD A,(HL)'); L('  XOR 55h'); L('  OR C'); L('  LD C,A'); L('  LD (HL),0AAh'); L('  LD A,(HL)'); L('  XOR 0AAh'); L('  OR C'); L('  LD C,A'); L('  INC HL'); L('  DJNZ sg1')
L('  LD A,C'); L('  OR A'); L('  JR Z,sg2'); L(f'  LD HL,0{at(12, 36):04X}h'); L('  LD DE,m_skip'); call('IY', 'pstr'); L('  LD A,1'); beepA(); L('  JP sgend')
L('sg2: LD SP,0FDDCh'); L('  LD BC,1234h'); L('  LD DE,0A55Ah'); L('  PUSH BC'); L('  PUSH DE'); L('  LD BC,0'); L('  LD DE,0')
L('  POP DE'); L('  POP BC'); L('  LD A,0'); L('  CALL stsub'); L('  CP 77h'); L('  JR NZ,stbad')
L('  LD A,B'); L('  CP 12h'); L('  JR NZ,stbad'); L('  LD A,C'); L('  CP 34h'); L('  JR NZ,stbad')
L('  LD A,D'); L('  CP 0A5h'); L('  JR NZ,stbad'); L('  LD A,E'); L('  CP 5Ah'); L('  JR NZ,stbad')
L('  XOR A'); L('  JR stres'); L('stsub: LD A,77h'); L('  RET'); L('stbad: LD A,1')
L('stres: LD C,A'); L(f'  LD HL,0{at(12, 36):04X}h'); L('  LD DE,m_ok'); L('  OR A'); L('  JR Z,st2'); L('  LD DE,m_fail'); L('st2:'); call('IY', 'pstr'); L('  LD A,C'); beepA()
L('sgend:')
L('; ---- scope loop 1: about 15 s writing 00/FF to one cell in each character RAM ----')
text(21, 0, 'm_l1'); text(22, 0, 'm_l2'); text(23, 0, 'm_l3')
beep(True)
L('  LD BC,0'); L('  LD E,18'); L('  XOR A')
L('wl1: LD (0C064h),A'); L('  LD (0C864h),A'); L('  CPL'); L('  DEC BC'); L('  LD D,A'); L('  LD A,B'); L('  OR C'); L('  LD A,D'); L('  JR NZ,wl1'); L('  DEC E'); L('  JR NZ,wl1')
L('; ---- scope loop 2: about 15 s reading the two cells (4Bh and 57h), collecting wrong bits ----')
beep(True); beep(True)
L('  LD A,4Bh'); L('  LD (0C064h),A'); L('  LD A,57h'); L('  LD (0C864h),A')
L('  LD BC,0'); L('  LD E,14'); L('  LD HL,0')
L('rl1: LD A,(0C064h)'); L('  XOR 4Bh'); L('  OR H'); L('  LD H,A'); L('  LD A,(0C864h)'); L('  XOR 57h'); L('  OR L'); L('  LD L,A')
L('  DEC BC'); L('  LD A,B'); L('  OR C'); L('  JR NZ,rl1'); L('  DEC E'); L('  JR NZ,rl1')
L('  LD D,H'); L('  LD E,L'); L(f'  LD HL,0{at(22, 47):04X}h'); L('  LD A,D'); call('IX', 'phex'); L('  INC HL'); L('  LD A,E'); call('IX', 'phex')
beep(True); beep(True); beep(True)
L('; ---- end of pass: about 2 s of reads and writes at F000h for the scope, then go again ----')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L('  INC A'); L(f'  OUT ({PA}),A'); L('  LD A,04h'); L(f'  OUT ({CRA}),A'); L('  XOR A'); L(f'  OUT ({PA}),A')
L('  LD BC,0'); L('  LD E,15')
L('sl1: LD (0F000h),A'); L('  LD A,(0F000h)'); L('  INC A'); L('  DEC BC'); L('  LD D,A'); L('  LD A,B'); L('  OR C'); L('  LD A,D'); L('  JR NZ,sl1'); L('  DEC E'); L('  JR NZ,sl1')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({PA}),A'); L('  LD A,04h'); L(f'  OUT ({CRA}),A')
L('  JP pass')
L()
L('; ---- routines (return through IY, or IX for phex) ----')
L('; beep: L = half-period count (0 = 256, lowest), DE = number of half cycles; PB3 toggles')
L('beep: LD C,0'); L('bp1: LD A,C'); L('  XOR 08h'); L('  LD C,A'); L(f'  OUT ({PB}),A'); L('  LD B,L'); L('bp2: DJNZ bp2')
L('  DEC DE'); L('  LD A,D'); L('  OR E'); L('  JR NZ,bp1'); L('  XOR A'); L(f'  OUT ({PB}),A'); L('  JP (IY)')
L('; delay: DE x about 0.84 ms'); L('delay: LD B,0'); L('dl1: DJNZ dl1'); L('  DEC DE'); L('  LD A,D'); L('  OR E'); L('  JR NZ,delay'); L('  JP (IY)')
L('; pstr: string at DE (ends with 0) to the screen at HL'); L('pstr: LD A,(DE)'); L('  OR A'); L('  JR Z,ps1'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  JR pstr'); L('ps1: JP (IY)')
L('; phex: A as two hex digits at HL (uses B)'); L('phex: LD B,A'); L('  RRCA'); L('  RRCA'); L('  RRCA'); L('  RRCA'); L('  CALLHEX1')
L('; pres: A = 0: "OK", else "BAD BITS xx " (HL left after it)')
L('pres: OR A'); L('  JR NZ,pr1'); L('  LD DE,m_ok'); L('  JP pstr'); L('pr1: LD B,A'); L('  LD DE,m_bad'); L('pr2: LD A,(DE)'); L('  OR A'); L('  JR Z,pr3'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  JR pr2')
L('pr3: LD A,B'); L('  LD IX,pr4'); L('  JP phex'); L('pr4: INC HL'); L('  JP (IY)')
L('; pchips: A = bad bits, DE = 8 names of 4 bytes (bit 0 first)'); L('pchips: LD C,A'); L('  LD B,8')
L('pc1: RR C'); L('  JR NC,pc2'); L('  LD A,(DE)'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  LD A,(DE)'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE')
L('  LD A,(DE)'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  LD A,(DE)'); L('  LD (HL),A'); L('  INC HL'); L('  INC DE'); L('  JR pc3')
L('pc2: INC DE'); L('  INC DE'); L('  INC DE'); L('  INC DE'); L('pc3: DJNZ pc1'); L('  JP (IY)')
for nm, msk in (('mt', ''), ('mta', '  AND 0F0h')):
    L(f'; {nm}: test HL up to DE (not included): writes all, then checks; pattern (H rotated) xor L, then its complement')
    L(f'{nm}: LD B,H'); L('  LD C,L')
    for p, cpl in ((1, False), (2, True)):
        L(f'{nm}w{p}: LD A,H'); L('  RLCA'); L('  XOR L')
        if cpl: L('  CPL')
        L('  LD (HL),A'); L('  INC HL'); L('  LD A,L'); L('  CP E'); L(f'  JR NZ,{nm}w{p}'); L('  LD A,H'); L('  CP D'); L(f'  JR NZ,{nm}w{p}')
        L('  LD H,B'); L('  LD L,C')
        L(f'{nm}v{p}: LD A,H'); L('  RLCA'); L('  XOR L')
        if cpl: L('  CPL')
        L('  XOR (HL)')
        if msk: L(msk)
        L(f'  JR NZ,{nm}f{p}')
        L(f'{nm}n{p}: INC HL'); L('  LD A,L'); L('  CP E'); L(f'  JR NZ,{nm}v{p}'); L('  LD A,H'); L('  CP D'); L(f'  JR NZ,{nm}v{p}')
        L('  LD H,B'); L('  LD L,C')
    L('  JP (IY)')
    for p in (1, 2):
        L(f"{nm}f{p}: LD SP,HL"); L('  EXX'); L('  LD C,A'); L("  EX AF,AF'"); L('  OR C'); L("  EX AF,AF'"); L('  EXX'); L(f'  JP {nm}n{p}')
msgs = {
 'm_title': 'OSBORNE EXECUTIVE BOARD TEST V3      PASS',
 'm_t1': ' 1 VIDEO RAM UC3   C000-C7FF', 'm_t2': ' 2 VIDEO RAM UC6   C800-CFFF',
 'm_t3': ' 3 ATTRIB RAM UA3  D000-D7FF D7-D4', 'm_t4': ' 4 ATTRIB RAM UA4  D800-DFFF D7-D4',
 'm_t5': ' 5 SCRATCH RAM UD15 2000-27FF', 'm_t6': ' 6 RAM BOARD PRI1 LOW', 'm_t7': ' 7 RAM BOARD PRI1 HIGH',
 'm_t8': ' 8 RAM BOARD READ-BACK (ROWS BELOW)', 'm_t9': ' 9 SIO UD4 RR0 A B', 'm_t10': '10 VBLANK COUNT UE13', 'm_t11': '11 STACK AT FDDC (LAST)',
 'm_rb0': 'F000 PRI1 LOW  WROTE 00 FF 55 AA 01 80 READ', 'm_rb1': '4000 PRI1 LOW  WROTE 00 FF 55 AA 01 80 READ', 'm_rb2': '4000 PRI1 HIGH WROTE 00 FF 55 AA 01 80 READ',
 'm_key1': 'TONES AFTER THE TWO RISING PIPS: ONE PER TEST IN THIS ORDER',
 'm_key2': 'SHORT HIGH PIP = PASS   LONG LOW BUZZ = FAIL',
 'm_ok': 'OK', 'm_bad': 'BAD BITS ', 'm_norep': 'NO REPLY', 'm_stuck': 'STUCK', 'm_fail': 'FAIL', 'm_skip': 'SKIPPED: RAM AT FDD0 BAD', 'm_all': 'ALL 8 CHIPS',
 'm_l1': 'LOOP 1 20S WRITE 00/FF TO C064 AND C864', 'm_l2': 'LOOP 2 20S READ C064=4B C864=57 BAD BITS', 'm_l3': 'LOOP 3 20S WRITE/READ F000 PRI1 LOW'}
for k, v in msgs.items(): L(f'{k}: DB "{v}",0')
L('chips0: DB "U8  U9  U10 U11 U12 U13 U14 U15 "'); L('chips1: DB "U17 U18 U19 U20 U21 U22 U23 U24 "')
G = {
 ' ':'.....|.....|.....|.....|.....|.....|.....', '0':'.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', '1':'..#..|.##..|..#..|..#..|..#..|..#..|.###.',
 '2':'.###.|#...#|....#|...#.|..#..|.#...|#####', '3':'#####|...#.|..#..|...#.|....#|#...#|.###.', '4':'...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
 '5':'#####|#....|####.|....#|....#|#...#|.###.', '6':'..##.|.#...|#....|####.|#...#|#...#|.###.', '7':'#####|....#|...#.|..#..|.#...|.#...|.#...',
 '8':'.###.|#...#|#...#|.###.|#...#|#...#|.###.', '9':'.###.|#...#|#...#|.####|....#|...#.|.##..',
 'A':'.###.|#...#|#...#|#####|#...#|#...#|#...#', 'B':'####.|#...#|#...#|####.|#...#|#...#|####.', 'C':'.###.|#...#|#....|#....|#....|#...#|.###.',
 'D':'###..|#..#.|#...#|#...#|#...#|#..#.|###..', 'E':'#####|#....|#....|####.|#....|#....|#####', 'F':'#####|#....|#....|####.|#....|#....|#....',
 'G':'.###.|#...#|#....|#.###|#...#|#...#|.####', 'H':'#...#|#...#|#...#|#####|#...#|#...#|#...#', 'I':'.###.|..#..|..#..|..#..|..#..|..#..|.###.',
 'J':'..###|...#.|...#.|...#.|...#.|#..#.|.##..', 'K':'#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', 'L':'#....|#....|#....|#....|#....|#....|#####',
 'M':'#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', 'N':'#...#|#...#|##..#|#.#.#|#..##|#...#|#...#', 'O':'.###.|#...#|#...#|#...#|#...#|#...#|.###.',
 'P':'####.|#...#|#...#|####.|#....|#....|#....', 'Q':'.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', 'R':'####.|#...#|#...#|####.|#.#..|#..#.|#...#',
 'S':'.####|#....|#....|.###.|....#|....#|####.', 'T':'#####|..#..|..#..|..#..|..#..|..#..|..#..', 'U':'#...#|#...#|#...#|#...#|#...#|#...#|.###.',
 'V':'#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', 'W':'#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', 'X':'#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
 'Y':'#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', 'Z':'#####|....#|...#.|..#..|.#...|#....|#####',
 '-':'.....|.....|.....|#####|.....|.....|.....', ':':'.....|..#..|.....|.....|.....|..#..|.....', '=':'.....|.....|#####|.....|#####|.....|.....',
 '.':'.....|.....|.....|.....|.....|.##..|.##..', '/':'.....|....#|...#.|..#..|.#...|#....|.....'}
L('font:')
for ch, g in G.items():
    rows = [sum(1 << (6 - i) for i, c in enumerate(r) if c == '#') for r in g.split('|')]
    L(f'  DB {ord(ch)},' + ','.join(f'0{v:02X}h' for v in rows))
L('  DB 0FFh')
src = '\n'.join(out).replace('  CALLHEX1', '''  CALL_HEXDIGIT
  LD A,B
  CALL_HEXDIGIT
  JP (IX)''')
src = src.replace('  CALL_HEXDIGIT', '''  AND 0Fh
  ADD A,90h
  DAA
  ADC A,40h
  DAA
  LD (HL),A
  INC HL''')
open('build/boardtest.asm', 'w').write(src + '\n')
