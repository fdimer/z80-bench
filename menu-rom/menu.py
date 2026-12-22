# Builds build/gen_menu.py from boardtest.py (the board test generator): adds the menu, the hand-over to the original ROM
# and the tests that use a stack in the scratch RAM. build.py runs it.
s = open('boardtest.py').read()
old = "L('  ORG 0'); L('start: DI'); L('  XOR A'); L('  LD I,A          ; I counts the passes'); L('  JP pass')"
assert old in s
s = s.replace(old, "L('  ORG 0'); L('start: DI'); L('  XOR A'); L('  LD I,A          ; I counts the passes'); L('  JP menu')\nL('  ORG 8'); L('; swslice: the same bytes at the same place in every custom slice. A = port A value (C2h + 4 x slice), HL = entry in the new slice'); L('swslice: OUT (0),A'); L('  JP (HL)'); L('  ORG 10h'); L('; slice 6 starts here. Reaching this copy of it means the slice lines did not move: the add-on is not fitted'); L('  JP noadd')")
s = s.replace('DB " OSBORNE EXECUTIVE BOARD TEST V3 "', 'DB " OSBORNE EXECUTIVE MENU ROM V2 "')
s = s.replace("; Osborne Executive board test ROM, version 3. For UD18 (2764 or 28C64), 0000h-1FFFh.", "; Osborne Executive menu ROM, slice 7 of the 27512 (chip addresses E000h-FFFFh), seen at 0000h-1FFFh. Menu, tests, hand-over to the original ROM.")
i = s.index("L('; ---- font: clear UB12"); j = s.index("text(0, 0, 'm_title')")
blk = s[i:j]
fn = "def fontclear(p):\n" + "".join("    " + ln.replace("fc1", "{p}fc1").replace("fl1", "{p}fl1").replace("fl2", "{p}fl2").replace("fl3", "{p}fl3").replace("cl1", "{p}cl1").replace("cl2", "{p}cl2").replace("L('", "L(f'") + "\n" for ln in blk.strip().split("\n"))
s = s[:i] + fn + "fontclear('')\n" + s[j:]
k = s.index("L('; ---- routines (return through IY")
menu = r'''
L('; ---- the menu ----')
L('menu: DI')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({PA}),A'); L(f'  OUT ({CRB}),A'); L('  LD A,08h'); L(f'  OUT ({PB}),A')
L('  LD A,04h'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({CRB}),A'); L('  XOR A'); L(f'  OUT ({PB}),A')
fontclear('m')
for r, m in enumerate(['mm_title', None, 'mm_1', 'mm_2', 'mm_3', 'mm_4', 'mm_5', 'mm_6', None, 'mm_key']):
    if m: text(r, 0, m)
L('  LD L,45'); L('  LD DE,300'); call('IY', 'beep')
L('; wait for every key in the digit row to be up, then for one of 1-6 (row 1: A9 high during IN A,(14h); a pressed key reads 0)')
L('mk0: LD BC,0214h'); L('  IN A,(C)'); L('  CPL'); L('  AND 3Fh'); L('  JR NZ,mk0')
L('mk1: LD BC,0214h'); L('  IN A,(C)'); L('  CPL'); L('  AND 3Fh'); L('  JR Z,mk1')
L('  LD C,A'); L('  LD DE,25'); call('IY', 'delay'); L('  LD A,C     ; debounce: the same key must still be down')
L('  LD D,A'); L('  LD BC,0214h'); L('  IN A,(C)'); L('  CPL'); L('  AND 3Fh'); L('  AND D'); L('  JR Z,mk1')
L('  RRCA'); L('  JP C,pass'); L('  RRCA'); L('  JP C,boot'); L('  RRCA'); L('  JP C,kbt'); L('  RRCA'); L('  JP C,sert'); L('  RRCA'); L('  JP C,dskt'); L('  RRCA'); L('  JP C,prog')
L(f'  LD HL,0{at(11, 0):04X}h'); L('  LD DE,mm_none'); call('IY', 'pstr'); L('  LD L,0'); L('  LD DE,300'); call('IY', 'beep'); L('  JP mk0')
L('; ---- 6: the programs, in slice 6. Port A becomes outputs at the levels the lines already have, then the slice lines change ----')
L('prog: LD A,04h'); L(f'  OUT ({CRA}),A'); L('  LD A,0DEh'); L(f'  OUT ({PA}),A'); L('  XOR A'); L(f'  OUT ({CRA}),A'); L('  DEC A'); L(f'  OUT ({PA}),A')
L('  LD A,04h'); L(f'  OUT ({CRA}),A'); L('  LD A,0DAh       ; ROM and video on, PA1 high, slice 6, RAM bank 0'); L('  LD HL,0010h'); L('  JP swslice')
L(f'noadd: LD HL,0{at(11, 0):04X}h'); L('  LD DE,mm_noadd'); call('IY', 'pstr'); L('  LD L,0'); L('  LD DE,300'); call('IY', 'beep'); L('  LD DE,3000'); call('IY', 'delay'); L('  JP menu')
L('; ---- 2: hand over to the original ROM. The latch clears on a rising edge of PA1, so the last steps run from the scratch RAM (UD15) ----')
L('boot: LD HL,bstub'); L('  LD DE,2000h'); L('  LD B,bend-bstub'); L('bc1: LD A,(HL)'); L('  LD (DE),A'); L('  INC HL'); L('  INC DE'); L('  DJNZ bc1'); L('  JP 2000h')
L('bstub: LD A,04h'); L(f'  OUT ({CRA}),A'); L('  LD A,0DEh'); L(f'  OUT ({PA}),A    ; output register: ROM and video on, PA1 high, slice lines high')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L('  DEC A'); L(f'  OUT ({PA}),A    ; DDRA = FF: the lines keep their levels')
L('  LD A,04h'); L(f'  OUT ({CRA}),A'); L('  LD A,0DCh'); L(f'  OUT ({PA}),A    ; PA1 low'); L('  LD A,0DEh'); L(f'  OUT ({PA}),A    ; PA1 high: the latch clears, the original ROM is in the socket')
L('  XOR A'); L(f'  OUT ({CRA}),A'); L(f'  OUT ({PA}),A    ; both ports back to inputs, as after a reset'); L(f'  OUT ({CRB}),A'); L(f'  OUT ({PB}),A')
L('  JP 0'); L('bend:')
L()
def A(row, col=0): return f'0{at(row, col):04X}h'
X = f"""
; ---- tests 3-5 use a stack, in the scratch RAM UD15 (static, on the main board: no RAM board needed) ----
xcls: LD HL,0C000h
xc1: LD (HL),20h
  INC HL
  LD A,H
  CP 0D0h
  JR NZ,xc1
xc2: LD (HL),80h
  INC HL
  LD A,H
  CP 0E0h
  JR NZ,xc2
  RET
xclrl: PUSH HL            ; 80 spaces from HL
  LD B,80
xcl1: LD (HL),20h
  INC HL
  DJNZ xcl1
  POP HL
  RET
xputs: LD A,(DE)          ; string at DE to the screen at HL
  OR A
  RET Z
  LD (HL),A
  INC HL
  INC DE
  JR xputs
xhex: PUSH AF             ; A as two hex digits at HL
  RRCA
  RRCA
  RRCA
  RRCA
  CALL xhx1
  POP AF
xhx1: AND 0Fh
  ADD A,90h
  DAA
  ADC A,40h
  DAA
  LD (HL),A
  INC HL
  RET
xdelay: LD B,0            ; DE x about 0.84 ms
xd1: DJNZ xd1
  DEC DE
  LD A,D
  OR E
  JR NZ,xdelay
  RET
xesc: LD BC,0114h         ; NZ if Esc is down
  IN A,(C)
  CPL
  AND 01h
  RET
xwesc: CALL xesc          ; wait for Esc, then the menu
  JR Z,xwesc
  JP menu

; ---- 3: keyboard. Each row of the matrix: its byte, and the name of every key that is down ----
kbt: LD SP,27FEh
  CALL xcls
  LD HL,{A(0)}
  LD DE,k_title
  CALL xputs
  LD HL,{A(1)}
  LD DE,k_help
  CALL xputs
kb1: LD D,0
  LD E,01h
kb2: LD B,E
  LD C,14h
  IN A,(C)
  CPL
  LD C,A                  ; C = keys down in this row
  PUSH DE
  LD A,D
  ADD A,3
  LD H,A
  LD L,0
  SRL H
  RR L
  LD A,H
  ADD A,0C0h
  LD H,A                  ; HL = start of screen row 3 + D
  LD A,D
  ADD A,30h
  LD (HL),A
  INC HL
  INC HL
  LD A,C
  CALL xhex
  INC HL
  INC HL
  PUSH HL
  LD A,D
  ADD A,A
  ADD A,A
  ADD A,A
  LD L,A
  LD H,0
  LD D,H
  LD E,L
  ADD HL,HL
  ADD HL,HL
  ADD HL,DE
  LD DE,knames
  ADD HL,DE
  EX DE,HL                ; DE = this row's eight names, bit 7 first
  POP HL
  LD B,8
kb3: RLC C
  PUSH BC
  LD B,5
  JR C,kb5
kb4: LD (HL),20h
  INC HL
  INC DE
  DJNZ kb4
  JR kb6
kb5: LD A,(DE)
  LD (HL),A
  INC HL
  INC DE
  DJNZ kb5
kb6: INC HL
  POP BC
  DJNZ kb3
  POP DE
  INC D
  RLC E
  LD A,D
  CP 8
  JP NZ,kb2
  LD BC,0114h             ; Shift and Esc together: back to the menu
  IN A,(C)
  CPL
  AND 11h
  CP 11h
  JP Z,menu
  JP kb1

; ---- 4: serial ports. Both at 1,200 baud from the 8253; each sends four bytes and expects them back (loopback plug) ----
sert: LD SP,27FEh
  CALL xcls
  XOR A
  LD (2700h),A
  LD HL,{A(0)}
  LD DE,s_title
  CALL xputs
  LD HL,{A(1)}
  LD DE,s_help
  CALL xputs
  LD HL,{A(9)}
  LD DE,x_esc
  CALL xputs
  XOR A                   ; PB3-PB5 outputs and low: speaker off, both clocks from the 8253
  OUT ({CRB}),A
  LD A,38h
  OUT ({PB}),A
  LD A,04h
  OUT ({CRB}),A
  XOR A
  OUT ({PB}),A
  LD A,34h
  OUT (07h),A
  LD A,60h
  OUT (04h),A
  XOR A
  OUT (04h),A
  LD A,74h
  OUT (07h),A
  LD A,60h
  OUT (05h),A
  XOR A
  OUT (05h),A
se0: LD HL,{A(4)}
  CALL xclrl
  LD C,0Dh
  LD DE,s_modem
  CALL sport
  LD HL,{A(6)}
  CALL xclrl
  LD C,0Fh
  LD DE,s_print
  CALL sport
  LD DE,500
  CALL xdelay
  CALL xesc
  JP NZ,menu
  JR se0
; sport: C = the channel's control port (its data port is C - 1), HL = screen, DE = label
sport: CALL xputs
  PUSH HL
  LD HL,sinit
  LD B,sinitend-sinit
sp1: LD A,(HL)
  OUT (C),A
  INC HL
  DJNZ sp1
  POP HL
  DEC C
  IN A,(C)                ; throw away anything already received
  INC C
  LD IX,spat
  LD B,4
sp2: PUSH BC
  CALL stxw
  JR Z,spto
  DEC C
  LD A,(IX+0)
  OUT (C),A
  INC C
  CALL srxw
  JR Z,spto
  DEC C
  IN A,(C)
  INC C
  PUSH AF
  CALL xhex
  INC HL
  POP AF
  CP (IX+0)
  JR Z,sp3
  LD A,1
  LD (2700h),A
sp3: INC IX
  POP BC
  DJNZ sp2
  INC HL
  LD DE,m_ok
  LD A,(2700h)
  OR A
  JR Z,sp4
  LD DE,s_wrong
sp4: XOR A
  LD (2700h),A
  JP xputs
spto: POP BC
  XOR A
  LD (2700h),A
  LD DE,s_nodata
  JP xputs
stxw: LD DE,0             ; wait for the transmitter: Z = timed out
st1: IN A,(C)
  AND 04h
  RET NZ
  DEC DE
  LD A,D
  OR E
  JR NZ,st1
  RET
srxw: LD DE,8000          ; wait up to about 80 ms for a character: Z = timed out
sr1: IN A,(C)
  AND 01h
  RET NZ
  DEC DE
  LD A,D
  OR E
  JR NZ,sr1
  RET
sinit: DB 18h,04h,44h,03h,0C1h,05h,0EAh,01h,00h
sinitend:
spat: DB 55h,0AAh,01h,80h

; ---- 5: disk drive A and the FD1793: restore, seek to track 10, restore, read track 0 sector 1 ----
dskt: LD SP,27FEh
  CALL xcls
  LD HL,{A(0)}
  LD DE,d_title
  CALL xputs
  LD HL,{A(1)}
  LD DE,d_help
  CALL xputs
  XOR A
  OUT ({CRB}),A
  LD A,3Fh
  OUT ({PB}),A
  LD A,04h
  OUT ({CRB}),A
  LD A,04h                ; PB1 low: drive A, motors on; PB0 low: double density
  OUT ({PB}),A
  LD DE,1200
  CALL xdelay
  LD A,0D0h
  OUT (08h),A
  LD DE,5
  CALL xdelay
  LD HL,{A(3)}
  LD DE,d_rest
  CALL xputs
  LD A,02h
  CALL xfcmd
  LD D,04h
  CALL xres
  LD HL,{A(4)}
  LD DE,d_seek
  CALL xputs
  LD A,10
  OUT (0Bh),A
  LD A,12h
  CALL xfcmd
  LD D,00h
  CALL xres
  LD HL,{A(5)}
  LD DE,d_rest
  CALL xputs
  LD A,02h
  CALL xfcmd
  LD D,04h
  CALL xres
  LD HL,{A(6)}
  LD DE,d_read
  CALL xputs
  PUSH HL
  LD A,1
  OUT (0Ah),A
  LD HL,2100h
  LD DE,0
  LD A,4
  EX AF,AF'
  LD BC,0
  LD A,88h
  OUT (08h),A
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
dr1: IN A,(08h)
  RRA
  JR NC,dr3               ; no longer busy: finished
  RRA
  JR C,dr2                ; a byte is waiting
  DEC BC
  LD A,B
  OR C
  JR NZ,dr1
  EX AF,AF'
  DEC A
  JR Z,drto
  EX AF,AF'
  JR dr1
drto: LD A,0D0h
  OUT (08h),A
  POP HL
  LD DE,d_none
  CALL xputs
  JR drend
dr2: IN A,(0Bh)
  BIT 2,D
  JR NZ,dr2b              ; keep the first 1,024 bytes
  LD (HL),A
  INC HL
dr2b: INC DE
  JR dr1
dr3: IN A,(08h)
  LD C,A
  POP HL
  LD A,D
  CALL xhex
  LD A,E
  CALL xhex
  PUSH DE
  LD DE,d_stat
  CALL xputs
  POP DE
  LD A,C
  CALL xhex
  INC HL
  LD A,C
  AND 9Ch
  JR NZ,drbad
  LD A,D
  CP 04h
  JR NZ,drbad
  LD A,E
  OR A
  JR NZ,drbad
  LD DE,m_ok
  JR drp
drbad: LD DE,m_fail
drp: CALL xputs
drend: LD A,06h           ; drive off
  OUT ({PB}),A
  LD HL,{A(9)}
  LD DE,x_esc
  CALL xputs
  JP xwesc
; xfcmd: give the 1793 a seek-type command and wait: A = status, carry set if it never finished
xfcmd: OUT (08h),A
  LD B,20
xf0: DJNZ xf0
  LD E,4
  LD BC,0
xf1: IN A,(08h)
  RRA
  JR NC,xf2
  DEC BC
  LD A,B
  OR C
  JR NZ,xf1
  DEC E
  JR NZ,xf1
  LD A,0D0h
  OUT (08h),A
  SCF
  RET
xf2: IN A,(08h)
  OR A
  RET
; xres: print the status and OK if (status AND 94h) = D (not ready, seek error and track 0), else FAIL
xres: JR NC,xr1
  LD DE,d_tout
  JP xputs
xr1: LD C,A
  CALL xhex
  INC HL
  LD A,C
  AND 94h
  CP D
  LD DE,m_ok
  JP Z,xputs
  LD DE,m_fail
  JP xputs
"""
for ln in X.split('\n'): L(ln)
KN = [['[', "'", 'RET', 'SHIFT', '', 'CTRL', 'TAB', 'ESC'], list('87654321'), list('IUYTREWQ'), list('KJHGFDSA'), [',', 'M', 'N', 'B', 'V', 'C', 'X', 'Z'],
      ['9', 'O', 'P', '.', 'SPACE', '0', 'LEFT', 'UP'], ['=', 'L', chr(92), ';', '/', '-', 'DOWN', 'RIGHT'], ['', '', '', '', 'ALOCK', '', '', '']]
L('knames:')
for row in KN: L('  DB ' + ','.join(str(ord(c)) for n in row for c in n.ljust(5)))
'''
s = s[:k] + menu + s[k:]
s = s.replace("msgs = {", "msgs = {\n 'mm_title': 'OSBORNE EXECUTIVE', 'mm_1': '1  BOARD TEST', 'mm_2': '2  BOOT DISK - ORIGINAL ROM', 'mm_3': '3  KEYBOARD TEST', 'mm_4': '4  SERIAL PORT TEST', 'mm_5': '5  DISK DRIVE TEST', 'mm_6': '6  PROGRAMS', 'mm_key': 'PRESS 1 TO 6.   RESET RETURNS HERE', 'mm_none': 'NOT BUILT YET', 'mm_noadd': 'THE PROGRAMS NEED THE ADD-ON BOARD AND A 27512',\n"
 " 'k_title': 'KEYBOARD TEST', 'k_help': 'ROW AND BYTE, THEN EVERY KEY THAT IS DOWN.   SHIFT AND ESC TOGETHER: MENU',\n"
 " 's_title': 'SERIAL PORT TEST     1200 BAUD', 's_help': 'NEEDS A LOOPBACK PLUG: TXD JOINED TO RXD', 's_modem': 'MODEM PORT    SENT 55 AA 01 80   GOT ', 's_print': 'PRINTER PORT  SENT 55 AA 01 80   GOT ', 's_wrong': 'WRONG', 's_nodata': 'NOTHING CAME BACK',\n"
 " 'd_title': 'DISK DRIVE TEST     DRIVE A', 'd_help': 'PUT A FORMATTED DISK IN DRIVE A. NOTHING IS WRITTEN', 'd_rest': 'RESTORE TO TRACK 0       STATUS ', 'd_seek': 'SEEK TO TRACK 10         STATUS ', 'd_read': 'READ TRACK 0 SECTOR 1    BYTES ', 'd_stat': '  STATUS ', 'd_tout': 'NO REPLY', 'd_none': 'NO DATA: NO DISK, OR NOT FORMATTED', 'x_esc': 'ESC: MENU',")
# a few more shapes for the key names
s = s.replace("G = {", "G = {\n \"'\":'..#..|..#..|.....|.....|.....|.....|.....', ',':'.....|.....|.....|.....|.##..|..#..|.#...', ';':'.....|..#..|.....|.....|.##..|..#..|.#...',\n '[':'.###.|.#...|.#...|.#...|.#...|.#...|.###.', chr(92):'.....|#....|.#...|..#..|...#.|....#|.....',")
s = s.replace("build/boardtest.asm", "build/menu7.asm")
open('build/gen_menu.py', 'w').write(s)
