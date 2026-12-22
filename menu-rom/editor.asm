; ---------------- the text editor ----------------
; The text is one block of memory from TXT, lines ending CR LF as CP/M keeps them. The screen is redrawn after each key.
TXT     EQU 6000h
TMAX    EQU 0AB00h
tend    EQU VARS+40     ; one past the last character
tcur    EQU VARS+42     ; the cursor
ttop    EQU VARS+44     ; start of the line at the top of the screen
einit   EQU VARS+46
efound  EQU VARS+47
emsg    EQU VARS+48     ; message for the bottom line, or 0

edit: LD A,(einit)
  CP 0A5h
  JR Z,ed0
  LD A,0A5h
  LD (einit),A
  CALL enew
ed0: CALL edraw
ed1: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP 7Fh
  JP Z,edbs
  CP 20h
  JR C,edctl
  CALL eins
  JR ed0
edctl: CP 0Dh
  JR NZ,ec1
  CALL eins
  LD A,0Ah
  CALL eins
  JR ed0
ec1: CP 09h
  JR NZ,ec2
  LD B,4
ec1a: LD A,' '
  PUSH BC
  CALL eins
  POP BC
  DJNZ ec1a
  JR ed0
ec2: LD HL,ed0
  PUSH HL                 ; the movement keys return to ed0
  CP 08h
  JP Z,eleft
  CP 0Ch
  JP Z,eright
  CP 0Bh
  JP Z,eup
  CP 0Ah
  JP Z,edown
  CP 07h
  JP Z,edel
  CP 12h
  JP Z,epgup
  CP 03h
  JP Z,epgdn
  CP 13h
  JP Z,esave
  CP 17h
  JP Z,esaveas
  CP 0Fh
  JP Z,eopen
  CP 0Eh
  JP Z,enewq
  POP HL
  JR ed1
enew: LD HL,TXT
  LD (tend),HL
  LD (tcur),HL
  LD (ttop),HL
  LD HL,0
  LD (emsg),HL
  LD HL,fname
  LD B,11
en1: LD (HL),' '
  INC HL
  DJNZ en1
  RET
enewq: LD HL,t_new
  CALL eask
  CALL conin
  AND 5Fh
  CP 'Y'
  RET NZ
  JP enew
; ateof: Z if HL is the end of the text
ateof: PUSH DE
  LD DE,(tend)
  LD A,H
  CP D
  JR NZ,ae1
  LD A,L
  CP E
ae1: POP DE
  RET
; lstart: HL back to the start of its line
lstart: LD A,H
  CP TXT>>8
  JR NZ,ls1
  LD A,L
  OR A
  RET Z
ls1: DEC HL
  LD A,(HL)
  CP 0Ah
  JR NZ,lstart
  INC HL
  RET
eins: LD C,A              ; put character A in at the cursor
  LD HL,(tend)
  LD DE,TMAX
  OR A
  SBC HL,DE
  JP NC,beep
  PUSH BC
  LD HL,(tend)
  LD DE,(tcur)
  OR A
  SBC HL,DE
  JR Z,ei2
  LD B,H
  LD C,L
  LD HL,(tend)
  LD D,H
  LD E,L
  DEC HL
  LDDR
ei2: POP BC
  LD HL,(tcur)
  LD (HL),C
  INC HL
  LD (tcur),HL
  LD HL,(tend)
  INC HL
  LD (tend),HL
  RET
edel1: LD HL,(tcur)       ; take out the one byte at the cursor
  CALL ateof
  RET Z
  LD D,H
  LD E,L
  INC HL
  PUSH HL
  LD HL,(tend)
  OR A
  SBC HL,DE
  DEC HL
  LD B,H
  LD C,L
  POP HL
  LD A,B
  OR C
  JR Z,ed1a
  LDIR
ed1a: LD HL,(tend)
  DEC HL
  LD (tend),HL
  RET
edel: LD HL,(tcur)        ; delete the character at the cursor (a line end is two bytes)
  CALL ateof
  RET Z
  LD A,(HL)
  CP 0Dh
  JR NZ,edel1
  CALL edel1
  LD HL,(tcur)
  CALL ateof
  RET Z
  LD A,(HL)
  CP 0Ah
  RET NZ
  JR edel1
edbs: LD HL,(tcur)        ; rub out the character before the cursor
  LD DE,TXT
  OR A
  SBC HL,DE
  JP Z,ed0
  CALL eleft
  CALL edel
  JP ed0
eleft: LD HL,(tcur)
  LD DE,TXT
  OR A
  SBC HL,DE
  RET Z
  LD HL,(tcur)
  DEC HL
  LD (tcur),HL
  LD A,(HL)
  CP 0Ah
  RET NZ
  OR A
  SBC HL,DE
  RET Z
  LD HL,(tcur)
  DEC HL
  LD A,(HL)
  CP 0Dh
  RET NZ
  LD (tcur),HL
  RET
eright: LD HL,(tcur)
  CALL ateof
  RET Z
  LD A,(HL)
  INC HL
  LD (tcur),HL
  CP 0Dh
  RET NZ
  CALL ateof
  RET Z
  LD A,(HL)
  CP 0Ah
  RET NZ
  INC HL
  LD (tcur),HL
  RET
; ecolbc: BC = how far the cursor is along its line; HL = the start of that line
ecolbc: LD HL,(tcur)
  CALL lstart
  PUSH HL
  EX DE,HL
  LD HL,(tcur)
  OR A
  SBC HL,DE
  LD B,H
  LD C,L
  POP HL
  RET
; eadv: the cursor to HL moved along by up to BC characters, stopping at the line end
eadv: LD A,B
  OR C
  JR Z,ea2
  CALL ateof
  JR Z,ea2
  LD A,(HL)
  CP 0Dh
  JR Z,ea2
  INC HL
  DEC BC
  JR eadv
ea2: LD (tcur),HL
  RET
eup: CALL ecolbc
  LD A,H
  CP TXT>>8
  JR NZ,eu1
  LD A,L
  OR A
  RET Z
eu1: DEC HL
  CALL lstart
  JR eadv
edown: CALL ecolbc
  LD HL,(tcur)
edn1: CALL ateof
  RET Z
  LD A,(HL)
  INC HL
  CP 0Ah
  JR NZ,edn1
  JR eadv
epgup: LD B,20
epu1: PUSH BC
  CALL eup
  POP BC
  DJNZ epu1
  RET
epgdn: LD B,20
epd1: PUSH BC
  CALL edown
  POP BC
  DJNZ epd1
  RET
; edraw: the screen from the text
edraw: LD HL,(tcur)
  LD DE,(ttop)
  OR A
  SBC HL,DE
  JR NC,dra
  LD HL,(tcur)
  CALL lstart
  LD (ttop),HL
dra: XOR A
  LD (efound),A
  LD HL,(ttop)
  LD DE,0C000h
  LD B,23
drrow: LD C,0
drch: PUSH DE
  LD DE,(tcur)
  LD A,H
  CP D
  JR NZ,drn
  LD A,L
  CP E
  JR NZ,drn
  LD A,23
  SUB B
  LD (crow),A
  LD A,C
  CP 80
  JR C,drc
  LD A,79
drc: LD (ccol),A
  LD A,1
  LD (efound),A
drn: POP DE
  CALL ateof
  JR Z,dreof
  LD A,(HL)
  INC HL
  CP 0Dh
  JR Z,drch
  CP 0Ah
  JR Z,drnl
  PUSH AF
  LD A,C
  CP 80
  JR NC,drskip
  POP AF
  LD (DE),A
  INC DE
  INC C
  JR drch
drskip: POP AF
  JR drch
drnl: CALL drpad
  DJNZ drrow
  JR drend
dreof: CALL drpad
  LD C,0
  DJNZ dreof
drend: LD A,(efound)
  OR A
  JR NZ,drst
  LD HL,(ttop)            ; the cursor is below the screen: move down a line and draw again
drs1: LD A,(HL)
  INC HL
  CP 0Ah
  JR NZ,drs1
  LD (ttop),HL
  JR dra
drst: LD DE,0CB80h        ; the bottom line: a message, or the file name and the keys
  LD HL,(emsg)
  LD A,H
  OR L
  JR NZ,drm
  LD HL,fname
  LD B,8
drf1: LD A,(HL)
  LD (DE),A
  INC HL
  INC DE
  DJNZ drf1
  LD A,'.'
  LD (DE),A
  INC DE
  LD B,3
drf2: LD A,(HL)
  LD (DE),A
  INC HL
  INC DE
  DJNZ drf2
  LD HL,t_keys
drm: LD A,(HL)
  OR A
  JR Z,drm2
  LD (DE),A
  INC HL
  INC DE
  JR drm
drm2: LD A,E              ; blank the rest of the line (it ends at CBD0h)
  CP 0D0h
  JR Z,drm3
  LD A,' '
  LD (DE),A
  INC DE
  JR drm2
drm3: LD HL,0
  LD (emsg),HL
  JP curon
drpad: LD A,C
  CP 80
  JR NC,dp2
dp1: LD A,20h
  LD (DE),A
  INC DE
  INC C
  LD A,C
  CP 80
  JR C,dp1
dp2: PUSH HL
  LD HL,48
  ADD HL,DE
  EX DE,HL
  POP HL
  RET
; eask: the text at HL on the bottom line, cursor after it
eask: PUSH HL
  CALL curoff
  LD HL,0CB80h
  LD B,80
ek1: LD (HL),' '
  INC HL
  DJNZ ek1
  LD HL,1700h
  CALL gotoxy
  POP HL
  JP puts
; getname: ask (text at HL) for a file name and put it in fname. Z if nothing was typed, or Esc
getname: CALL eask
  LD HL,lbuf
  LD B,0
gn1: CALL conin
  CP 0Dh
  JR Z,gn3
  CP 0FFh
  JR Z,gnc
  CP 1Bh
  JR Z,gnc
  CP 08h
  JR Z,gn2
  CP 7Fh
  JR Z,gn2
  CP 21h
  JR C,gn1
  LD C,A
  LD A,B
  CP 12
  JR NC,gn1
  LD (HL),C
  INC HL
  INC B
  LD A,C
  CALL conout
  JR gn1
gn2: LD A,B
  OR A
  JR Z,gn1
  DEC HL
  DEC B
  LD A,8
  CALL conout
  LD A,' '
  CALL conout
  LD A,8
  CALL conout
  JR gn1
gnc: XOR A
  RET
gn3: LD (HL),0
  LD A,B
  OR A
  RET Z
  LD HL,fname
  LD B,11
gp0: LD (HL),' '
  INC HL
  DJNZ gp0
  LD HL,lbuf
  LD DE,fname
  LD B,8
gp1: LD A,(HL)
  OR A
  JR Z,gpx
  CP '.'
  JR Z,gp3
  INC HL
  CALL upc
  LD (DE),A
  INC DE
  DJNZ gp1
gp2: LD A,(HL)
  OR A
  JR Z,gpx
  CP '.'
  JR Z,gp3
  INC HL
  JR gp2
gp3: INC HL
  LD DE,fname+8
  LD B,3
gp4: LD A,(HL)
  OR A
  JR Z,gpx
  INC HL
  CALL upc
  LD (DE),A
  INC DE
  DJNZ gp4
gpx: OR 1
  RET
upc: CP 'a'
  RET C
  CP 'z'+1
  RET NC
  AND 5Fh
  RET
esaveas: LD HL,t_saveas
  CALL getname
  RET Z
  JR es1
esave: LD A,(fname)
  CP ' '
  JR NZ,es1
  LD HL,t_saveas
  CALL getname
  RET Z
es1: LD HL,t_busy
  CALL eask
  LD HL,TXT
  LD DE,(tend)
  CALL fsave
  LD HL,t_saved
  JR NC,es2
  LD HL,t_full
  DEC A
  JR Z,es2
  LD HL,t_derr
es2: LD (emsg),HL
  RET
eopen: LD HL,t_open
  CALL getname
  RET Z
  LD HL,t_busy
  CALL eask
  LD HL,TXT
  CALL fload
  JR NC,eo1
  CALL enew
  LD HL,t_nofile
  LD (emsg),HL
  RET
eo1: EX DE,HL             ; DE = end of what was read; the text stops at the first ^Z
  LD HL,TXT
eo2: LD A,H
  CP D
  JR NZ,eo3
  LD A,L
  CP E
  JR Z,eo4
eo3: LD A,(HL)
  CP 1Ah
  JR Z,eo4
  INC HL
  JR eo2
eo4: LD (tend),HL
  LD HL,TXT
  LD (tcur),HL
  LD (ttop),HL
  RET
t_keys: DB "  ^S save  ^W save as  ^O open  ^N new  ^G delete  Shift+Left rubout",0
t_saveas: DB "Save as (NAME.TYP): ",0
t_open: DB "Open (NAME.TYP): ",0
t_new: DB "Throw the text away and start a new one? Y / N ",0
t_busy: DB "Disk...",0
t_saved: DB "Saved.",0
t_full: DB "Not saved: the disk or its directory is full.",0
t_derr: DB "Disk error (is there a disk in drive A, and is it write protected?)",0
t_nofile: DB "No such file, or it could not be read.",0
