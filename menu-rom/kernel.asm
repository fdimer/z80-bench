; Osborne Executive menu ROM: the system block. It is stored in slice 6 of the 27512 and copied to RAM at 4000h,
; where it runs with the ROM bank and the video RAM switched in. Holds the shared routines (screen, keyboard, lines of
; input), the programs menu, the monitor and the serial terminal.
STACK   EQU 0BC00h
VARS    EQU 0BC00h
crow    EQU VARS+0      ; cursor row and column
ccol    EQU VARS+1
klast   EQU VARS+2      ; keyboard: the key being held, the candidate, the repeat count, the modifiers
kcand   EQU VARS+3
krep    EQU VARS+4
kmod    EQU VARS+5
pbsh    EQU VARS+6      ; what was last written to PIA port B
dptr    EQU VARS+8      ; monitor: where the next dump starts
tport   EQU VARS+10     ; terminal
tstate  EQU VARS+11
trow    EQU VARS+12
tcnt    EQU VARS+13
rxh     EQU VARS+14
rxt     EQU VARS+15
lbuf    EQU 0BC80h      ; line of input
VECT    EQU 0BD00h      ; interrupt vector table (mode 2)
RXBUF   EQU 0BE00h      ; 256 received characters

  ORG 4000h
kstart: JP kinit
; entry points for programs kept in other slices: these addresses stay fixed
  JP conout
  JP conin
  JP kget
  JP puts
  JP puthex
  JP cls
  JP gotoxy
  JP getline
  JP progmenu
  JP beep
  JP crlf
  JP puthex16
  JP gethex
  JP skipsp
  JP fload
  JP fsave
  JP getname
  JP eask
  JP dly4
  JP curon
  JP curoff
  JP caddr
  JP upc
  JP kraw

kinit: DI
  LD SP,STACK
  IM 1
  LD HL,0                 ; character shapes: writes to 0000h-07FFh reach the font RAM
kf0: LD (HL),0
  INC HL
  LD A,H
  CP 08h
  JR NZ,kf0
  LD DE,font
  LD HL,0201h             ; code 20h, scan line 1
  LD C,95
kf1: LD B,7
kf2: LD A,(DE)
  LD (HL),A
  INC HL
  INC DE
  DJNZ kf2
  LD A,L
  ADD A,9
  LD L,A
  JR NC,kf3
  INC H
kf3: DEC C
  JR NZ,kf1
  XOR A
  LD (klast),A
  LD (kcand),A
  LD (pbsh),A
  LD (dselv),A
  LD (einit),A
  LD HL,4000h
  LD (dptr),HL

progmenu: DI
  IM 1
  LD SP,STACK
  CALL cls
  LD HL,pm_txt
  CALL puts
pm1: CALL conin
  CP '1'
  JP Z,mon
  CP '2'
  JP Z,term
  CP '3'
  JP Z,edit
  CP '0'
  JR NZ,pm2
  LD A,0DEh               ; slice 7 again, and its start
  OUT (0),A
  JP 0
pm2: CP 'A'              ; 4-9, then A, B, C...
  JR C,pm3
  CALL upc
  SUB 'A'-'9'-1
pm3: SUB '4'
  JP C,pm1
  CP NPROG
  JP NC,pm1
; a program kept in another slice: copy it to 6000h and start it. Table entries: slice, offset in the slice, length
  LD L,A
  LD H,0
  LD D,H
  LD E,L
  ADD HL,HL
  ADD HL,HL
  ADD HL,DE
  LD DE,progtab
  ADD HL,DE
  LD A,(HL)
  INC HL
  LD E,(HL)
  INC HL
  LD D,(HL)
  INC HL
  LD C,(HL)
  INC HL
  LD B,(HL)
  ADD A,A
  ADD A,A
  OR 0C2h
  OUT (0),A               ; that slice in view (this code runs in RAM)
  EX DE,HL
  LD DE,6000h
  LDIR
  LD A,0DAh
  OUT (0),A
  XOR A
  LD (einit),A            ; the editor's text has been overwritten
  CALL cls
  JP 6000h

; ---------------- screen ----------------
cls: LD HL,0C000h
cl1: LD (HL),20h
  INC HL
  LD A,H
  CP 0D0h
  JR NZ,cl1
cl2: LD (HL),80h
  INC HL
  LD A,H
  CP 0E0h
  JR NZ,cl2
  XOR A
  LD (crow),A
  LD (ccol),A
  JP curon
caddr: LD A,(crow)        ; HL = the cursor's place in the video RAM (rows are 128 bytes apart)
  LD H,A
  LD L,0
  SRL H
  RR L
  LD A,(ccol)
  OR L
  LD L,A
  LD A,H
  ADD A,0C0h
  LD H,A
  RET
curon: CALL caddr         ; the cursor is the character under it in reverse video (bit 7)
  SET 7,(HL)
  RET
curoff: CALL caddr
  RES 7,(HL)
  RET
; conout: character in A to the screen. 0Dh, 0Ah, 08h and 07h act; other codes below 20h are ignored. Keeps every register
conout: PUSH AF
  PUSH BC
  PUSH DE
  PUSH HL
  LD C,A
  CALL curoff
  LD A,C
  CP 20h
  JR C,coctl
  CALL caddr
  LD (HL),C
  LD A,(ccol)
  INC A
  CP 80
  JR C,co1
  XOR A
  LD (ccol),A
  CALL newline
  JR codone
co1: LD (ccol),A
codone: CALL curon
  POP HL
  POP DE
  POP BC
  POP AF
  RET
coctl: CP 0Dh
  JR NZ,co2
  XOR A
  LD (ccol),A
  JR codone
co2: CP 0Ah
  JR NZ,co3
  CALL newline
  JR codone
co3: CP 08h
  JR NZ,co4
  LD A,(ccol)
  OR A
  JR Z,codone
  DEC A
  LD (ccol),A
  JR codone
co4: CP 07h
  JR NZ,codone
  CALL beep
  JR codone
newline: LD A,(crow)
  INC A
  CP 24
  JR C,nl1
  CALL scroll
  LD A,23
nl1: LD (crow),A
  RET
scroll: LD HL,0C080h
  LD DE,0C000h
  LD B,23
sc1: PUSH BC
  LD BC,80
  LDIR
  LD BC,48
  ADD HL,BC
  EX DE,HL
  ADD HL,BC
  EX DE,HL
  POP BC
  DJNZ sc1
  LD HL,0CB80h
  LD B,80
sc2: LD (HL),20h
  INC HL
  DJNZ sc2
  RET
puts: LD A,(HL)           ; text at HL, ending with 0
  OR A
  RET Z
  CALL conout
  INC HL
  JR puts
crlf: LD A,0Dh
  CALL conout
  LD A,0Ah
  JP conout
puthex16: LD A,H
  CALL puthex
  LD A,L
puthex: PUSH AF
  RRCA
  RRCA
  RRCA
  RRCA
  CALL ph1
  POP AF
ph1: AND 0Fh
  ADD A,90h
  DAA
  ADC A,40h
  DAA
  JP conout
gotoxy: PUSH HL           ; H = row, L = column
  CALL curoff
  POP HL
  LD A,H
  LD (crow),A
  LD A,L
  LD (ccol),A
  JP curon
beep: PUSH AF
  PUSH BC
  PUSH DE
  LD DE,160
bp1: LD A,(pbsh)
  XOR 08h
  LD (pbsh),A
  OUT (2),A
  LD B,120
bp2: DJNZ bp2
  DEC DE
  LD A,D
  OR E
  JR NZ,bp1
  LD A,(pbsh)
  AND 0F7h
  LD (pbsh),A
  OUT (2),A
  POP DE
  POP BC
  POP AF
  RET

; ---------------- keyboard ----------------
; kraw: A = number of the first key that is down (1-64: row x 8 + place, bit 7 first), 0 if none. Shift, Ctrl and Alpha Lock go to kmod
kraw: LD D,0
  LD E,01h
  LD HL,0
kr1: LD B,E
  LD C,14h
  IN A,(C)
  CPL
  LD C,A
  LD A,E
  CP 01h
  JR NZ,kr2
  BIT 4,C
  JR Z,kr1a
  SET 0,H
kr1a: BIT 2,C
  JR Z,kr1b
  SET 1,H
kr1b: LD A,C
  AND 0EBh
  LD C,A
  JR kr3
kr2: CP 80h
  JR NZ,kr3
  BIT 3,C
  JR Z,kr2a
  SET 2,H
kr2a: LD C,0
kr3: LD A,C
  OR A
  JR Z,kr5
  LD A,L
  OR A
  JR NZ,kr5
  LD B,8
  LD A,D
kr4: INC A
  RLC C
  JR C,kr4f
  DJNZ kr4
kr4f: LD L,A
kr5: LD A,D
  ADD A,8
  LD D,A
  SLA E
  JR NZ,kr1
  LD A,H
  LD (kmod),A
  LD A,L
  RET
; kget: A = the character of a key just pressed (or repeating), 0 and Z if there is none. Shift and Esc together give FFh.
; Call it every 4 ms or so: a key must be seen twice to count, and repeats after 100 calls, then every 12
kget: PUSH BC
  PUSH DE
  PUSH HL
  CALL kraw
  OR A
  JR NZ,kg1
  LD (klast),A
  LD (kcand),A
  JR kgx
kg1: LD B,A
  LD A,(klast)
  CP B
  JR Z,kgrep
  LD A,(kcand)
  CP B
  JR Z,kgnew
  LD A,B
  LD (kcand),A
  XOR A
  JR kgx
kgnew: LD A,B
  LD (klast),A
  LD A,100
  LD (krep),A
  JR kgtr
kgrep: LD HL,krep
  DEC (HL)
  JR Z,kgr2
  XOR A
  JR kgx
kgr2: LD (HL),12
kgtr: LD A,(kmod)
  LD C,A
  LD HL,kt_norm-1
  BIT 0,C
  JR Z,kgt1
  LD HL,kt_shift-1
kgt1: LD E,B
  LD D,0
  ADD HL,DE
  LD A,(HL)
  BIT 1,C
  JR Z,kgt2
  CP 40h
  JR C,kgt2
  CP 0FFh
  JR Z,kgx
  AND 1Fh
  JR kgx
kgt2: BIT 2,C
  JR Z,kgx
  CP 'a'
  JR C,kgx
  CP 'z'+1
  JR NC,kgx
  AND 5Fh
kgx: POP HL
  POP DE
  POP BC
  OR A
  RET
conin: CALL kget          ; wait for a key
  RET NZ
  CALL dly4
  JR conin
dly4: PUSH BC             ; about 4 ms
  LD C,5
dl1: LD B,0
dl2: DJNZ dl2
  DEC C
  JR NZ,dl1
  POP BC
  RET
; getline: a line of up to 78 characters into lbuf, ending with 0; HL = lbuf. Shift and Esc: the programs menu
getline: LD HL,lbuf
  LD B,0
gl1: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP 0Dh
  JR Z,gl3
  CP 08h
  JR Z,gl2
  CP 7Fh
  JR Z,gl2
  CP 20h
  JR C,gl1
  LD C,A
  LD A,B
  CP 78
  JR NC,gl1
  LD (HL),C
  INC HL
  INC B
  LD A,C
  CALL conout
  JR gl1
gl2: LD A,B
  OR A
  JR Z,gl1
  DEC HL
  DEC B
  LD A,8
  CALL conout
  LD A,' '
  CALL conout
  LD A,8
  CALL conout
  JR gl1
gl3: LD (HL),0
  CALL crlf
  LD HL,lbuf
  RET
skipsp: LD A,(HL)
  CP ' '
  RET NZ
  INC HL
  JR skipsp
; gethex: a hex number at HL into DE; HL moves past it. Z if there was no digit
gethex: CALL skipsp
  LD DE,0
  LD C,0
gh1: LD A,(HL)
  CALL hexval
  JR C,gh2
  EX DE,HL
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  OR L
  LD L,A
  EX DE,HL
  INC HL
  INC C
  JR gh1
gh2: LD A,C
  OR A
  RET
hexval: CP '0'            ; A = the value of a hex digit, carry if it is not one
  RET C
  CP '9'+1
  JR NC,hv1
  SUB '0'
  RET
hv1: AND 5Fh
  CP 'A'
  RET C
  CP 'G'
  CCF
  RET C
  SUB 'A'-10
  RET

; ---------------- the monitor ----------------
mon: CALL cls
  LD HL,mn_title
  CALL puts
mn1: LD SP,STACK
  LD A,'>'
  CALL conout
  CALL getline
  CALL skipsp
  LD A,(HL)
  OR A
  JR Z,mn1
  INC HL
  CP '?'
  JR Z,mhelp
  AND 5Fh
  CP 'D'
  JP Z,mdump
  CP 'E'
  JP Z,ment
  CP 'F'
  JP Z,mfill
  CP 'G'
  JP Z,mgo
  CP 'I'
  JP Z,min
  CP 'O'
  JP Z,mout
  CP 'Q'
  JP Z,progmenu
merr: LD HL,mn_err
  CALL puts
  JR mn1
mhelp: LD HL,mn_help
  CALL puts
  JR mn1
mdump: CALL gethex
  JR Z,md0
  LD (dptr),DE
md0: LD HL,(dptr)
  LD C,8
md1: PUSH BC
  CALL puthex16
  LD A,' '
  CALL conout
  PUSH HL
  LD B,16
md2: LD A,' '
  CALL conout
  LD A,(HL)
  CALL puthex
  INC HL
  DJNZ md2
  LD A,' '
  CALL conout
  CALL conout
  POP HL
  LD B,16
md3: LD A,(HL)
  CP 20h
  JR C,md4
  CP 7Fh
  JR C,md5
md4: LD A,'.'
md5: CALL conout
  INC HL
  DJNZ md3
  CALL crlf
  POP BC
  DEC C
  JR NZ,md1
  LD (dptr),HL
  JP mn1
ment: CALL gethex
  JP Z,merr
  PUSH DE
  POP IX
me1: CALL gethex
  JP Z,mn1
  LD (IX+0),E
  INC IX
  JR me1
mfill: CALL gethex
  JP Z,merr
  PUSH DE
  CALL gethex
  JP Z,merr
  PUSH DE
  CALL gethex
  JP Z,merr
  LD A,E
  POP DE
  POP HL
mf1: LD (HL),A
  PUSH AF
  LD A,H
  CP D
  JR NZ,mf2
  LD A,L
  CP E
  JR Z,mf3
mf2: POP AF
  INC HL
  JR mf1
mf3: POP AF
  JP mn1
mgo: CALL gethex
  JP Z,merr
  LD HL,mn1
  PUSH HL
  EX DE,HL
  JP (HL)
min: CALL gethex
  JP Z,merr
  LD B,D
  LD C,E
  IN A,(C)
  CALL puthex
  CALL crlf
  JP mn1
mout: CALL gethex
  JP Z,merr
  PUSH DE
  CALL gethex
  JP Z,merr
  LD A,E
  POP BC
  OUT (C),A
  JP mn1

; ---------------- the serial terminal ----------------
term: CALL cls
  LD HL,tm_port
  CALL puts
tp1: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP '1'
  JR Z,tp2
  CP '2'
  JR NZ,tp1
tp2: CALL conout
  SUB '1'
  LD (tport),A
  LD HL,tm_baud
  CALL puts
tb1: CALL conin
  CP 0FFh
  JP Z,progmenu
  SUB '1'
  CP 6
  JR NC,tb1
  ADD A,A
  LD E,A
  LD D,0
  LD HL,bauds
  ADD HL,DE
  LD E,(HL)
  INC HL
  LD D,(HL)
  LD A,(tport)
  OR A
  JR NZ,tb2
  LD A,34h                ; 8253 counter 0: the modem port's clock
  OUT (7),A
  LD A,E
  OUT (4),A
  LD A,D
  OUT (4),A
  JR tb3
tb2: LD A,74h             ; counter 1: the printer port's clock
  OUT (7),A
  LD A,E
  OUT (5),A
  LD A,D
  OUT (5),A
tb3: XOR A                ; PB3-PB5 outputs and low: both clocks from the 8253
  OUT (3),A
  LD A,38h
  OUT (2),A
  LD A,04h
  OUT (3),A
  XOR A
  OUT (2),A
  LD (pbsh),A
  LD A,(tport)
  ADD A,A
  ADD A,0Ch               ; the channel's data port; its control port is one higher
  LD (isr_d+1),A
  LD (tx_d+1),A
  INC A
  LD (isr_c+1),A
  LD (tx_c+1),A
  LD C,A
  LD A,18h                ; reset both channels
  OUT (0Dh),A
  OUT (0Fh),A
  LD A,02h                ; the interrupt vector lives in channel B's register 2
  OUT (0Fh),A
  XOR A
  OUT (0Fh),A
  LD HL,tinit
  LD B,tinitend-tinit
ti1: LD A,(HL)
  OUT (C),A
  INC HL
  DJNZ ti1
  LD HL,isr
  LD (VECT),HL
  XOR A
  LD (rxh),A
  LD (rxt),A
  LD (tstate),A
  LD A,5
  LD (tcnt),A
  LD A,VECT>>8
  LD I,A
  IM 2
  CALL cls
  EI
tloop: LD A,(rxt)
  LD HL,rxh
  CP (HL)
  JR Z,tl2
  LD L,A
  LD H,RXBUF>>8
  LD A,(HL)
  LD HL,rxt
  INC (HL)
  CALL tout
  JR tloop
tl2: LD B,0
tl3: DJNZ tl3
  LD HL,tcnt
  DEC (HL)
  JR NZ,tloop
  LD (HL),5
  CALL kget
  JR Z,tloop
  CP 0FFh
  JR Z,texit
  LD B,A
tx_c: IN A,(0Dh)
  AND 04h
  JR Z,tx_c
  LD A,B
tx_d: OUT (0Ch),A
  JR tloop
texit: DI
  IM 1
  LD A,(isr_c+1)
  LD C,A
  LD A,01h
  OUT (C),A
  XOR A
  OUT (C),A
  JP progmenu
isr: PUSH AF
  PUSH HL
isr_c: IN A,(0Dh)
  RRA
  JR NC,isr2
isr_d: IN A,(0Ch)
  PUSH AF
  LD A,(rxh)
  LD L,A
  LD H,RXBUF>>8
  INC A
  LD (rxh),A
  POP AF
  LD (HL),A
  JR isr_c
isr2: LD A,38h
  OUT (0Dh),A
  POP HL
  POP AF
  EI
  RETI
; tout: one received character to the screen, with the Osborne's own screen codes (the ADM-3A set):
; ^Z clear, ^^ home, ^K up, ^L right, ^H left, ^J down, ESC = row col (each + 20h), ESC T clear to end of line
tout: LD C,A
  LD A,(tstate)
  OR A
  JR NZ,tos
  LD A,C
  CP 1Bh
  JR NZ,to1
  LD A,1
  LD (tstate),A
  RET
to1: CP 1Ah
  JP Z,cls
  CP 1Eh
  JR NZ,to2
  LD HL,0
  JP gotoxy
to2: CP 0Bh
  JR NZ,to3
  LD A,(crow)
  OR A
  RET Z
  DEC A
  LD H,A
  LD A,(ccol)
  LD L,A
  JP gotoxy
to3: CP 0Ch
  JR NZ,to4
  LD A,(ccol)
  CP 79
  RET NC
  INC A
  LD L,A
  LD A,(crow)
  LD H,A
  JP gotoxy
to4: AND 7Fh
  JP conout
tos: DEC A
  JR NZ,tos2
  LD (tstate),A
  LD A,C
  CP '='
  JR NZ,toe1
  LD A,2
  LD (tstate),A
  RET
toe1: CP 'T'
  JR Z,cleol
  CP '*'
  JP Z,cls
  CP ':'
  JP Z,cls
  RET
tos2: DEC A
  JR NZ,tos3
  LD A,C
  SUB 20h
  LD (trow),A
  LD A,3
  LD (tstate),A
  RET
tos3: XOR A
  LD (tstate),A
  LD A,C
  SUB 20h
  CP 80
  RET NC
  LD L,A
  LD A,(trow)
  CP 24
  RET NC
  LD H,A
  JP gotoxy
cleol: CALL curoff
  LD A,(ccol)
  LD B,A
  LD A,80
  SUB B
  LD B,A
ce1: LD (HL),20h
  INC HL
  DJNZ ce1
  JP curon
tinit: DB 04h,44h,03h,0C1h,05h,0EAh,01h,18h
tinitend:
bauds: DW 384,96,48,24,12,6

pm_txt: DB "Osborne Executive   Programs",13,10,10
  DB "1  Monitor",13,10
  DB "2  Serial terminal",13,10
  DB "3  Text editor (CP/M files on drive A)",13,10
;PROGMENU
  DB 10,"0  Main menu",13,10,10
  DB "In any program, Shift and Esc together come back here.",13,10,0
;PROGTAB
mn_title: DB "Monitor.   ? for help",13,10,0
mn_err: DB "?",13,10,0
mn_help: DB "D addr       dump 128 bytes (D alone carries on)",13,10
  DB "E addr bytes enter bytes",13,10
  DB "F from to byte   fill",13,10
  DB "G addr       call",13,10
  DB "I port       read a port     O port byte   write a port",13,10
  DB "Q            leave           All numbers are hex.",13,10,0
tm_port: DB "Serial terminal",13,10,10,"Port:  1 modem   2 printer  ",0
tm_baud: DB 13,10,"Speed: 1 300   2 1200   3 2400   4 4800   5 9600   6 19200  ",0
