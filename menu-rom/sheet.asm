; ---------------- spreadsheet ----------------
; 16 columns (A-P) by 32 rows. A cell holds a label, a number, or a formula starting with = (cells, + - * /, brackets,
; SUM(A1:B9)). Numbers are kept as 32-bit integers of hundredths, so money adds up exactly.
NCOL  EQU 16
NROW  EQU 32
CSZ   EQU 20            ; a cell: value (4), kind (1: 0 empty, 1 number, 2 label, 3 error), text (14 and a 0)
CELLS EQU 7000h
FB    EQU 9800h         ; file text
FBMAX EQU 0AA00h
VSTK  EQU 6E00h         ; value stack for formulas

  ORG 6000h
  JP sstart
cx: DB 0                ; cursor column and row
cy: DB 0
lx: DB 0                ; first column and row on the screen
ty: DB 0
pp: DW 0                ; where the formula reader is
vsp: DW VSTK
esp: DW 0
sgn: DB 0
ACC: DS 8
MA: DS 4
MB: DS 4
DV: DS 4
RM: DS 4
T: DS 4
NB: DS 12
dcp: DW 0
s1: DW 0
s2: DW 0
srow: DB 0
scol: DB 0

sstart: CALL clrall
main: LD SP,STACK
  CALL draw
m1: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP 08h
  JR NZ,m2
  LD A,(cx)
  OR A
  JR Z,m1
  DEC A
  LD (cx),A
  JR mmove
m2: CP 0Ch
  JR NZ,m3
  LD A,(cx)
  CP NCOL-1
  JR Z,m1
  INC A
  LD (cx),A
  JR mmove
m3: CP 0Bh
  JR NZ,m4
  LD A,(cy)
  OR A
  JR Z,m1
  DEC A
  LD (cy),A
  JR mmove
m4: CP 0Ah
  JR Z,m4a
  CP 0Dh
  JR NZ,m5
m4a: LD A,(cy)
  CP NROW-1
  JR Z,m1
  INC A
  LD (cy),A
mmove: LD A,(cx)          ; keep the cursor on the screen: 7 columns and 20 rows show
  LD HL,lx
  CP (HL)
  JR NC,mv1
  LD (HL),A
mv1: SUB 6
  JR C,mv2
  CP (HL)
  JR C,mv2
  LD (HL),A
mv2: LD A,(cy)
  LD HL,ty
  CP (HL)
  JR NC,mv3
  LD (HL),A
mv3: SUB 19
  JR C,main
  CP (HL)
  JR C,main
  LD (HL),A
  JR main
m5: CP 7Fh
  JR Z,mclr
  CP 07h
  JR NZ,m6
mclr: CALL curcell
  LD B,CSZ
mc1: LD (HL),0
  INC HL
  DJNZ mc1
  CALL recalc
  JP main
m6: CP 13h
  JP Z,ssave
  CP 0Fh
  JP Z,sopen
  CP 0Eh
  JR NZ,m7
  LD HL,t_new
  CALL eask
  CALL conin
  CALL upc
  CP 'Y'
  JP NZ,main
  CALL clrall
  JP main
m7: CP 20h
  JP C,m1
  LD HL,lbuf              ; anything else starts an entry on the bottom line
  LD (HL),A
  PUSH AF
  LD HL,t_ent
  CALL eask
  POP AF
  CALL conout
  LD HL,lbuf+1
  LD B,1
en1: CALL conin
  CP 0Dh
  JR Z,en3
  CP 1Bh
  JP Z,main
  CP 0FFh
  JP Z,main
  CP 08h
  JR Z,en2
  CP 7Fh
  JR Z,en2
  CP 20h
  JR C,en1
  LD C,A
  LD A,B
  CP 14
  JR NC,en1
  LD (HL),C
  INC HL
  INC B
  LD A,C
  CALL conout
  JR en1
en2: LD A,B
  OR A
  JR Z,en1
  DEC HL
  DEC B
  LD A,8
  CALL conout
  LD A,' '
  CALL conout
  LD A,8
  CALL conout
  JR en1
en3: LD (HL),0
  CALL curcell
  LD DE,lbuf
  CALL setcell
  CALL recalc
  LD A,(cy)               ; Return moves on to the cell below
  CP NROW-1
  JP Z,main
  INC A
  LD (cy),A
  JP mmove
; setcell: the text at DE becomes the contents of the cell at HL
setcell: PUSH HL
  LD B,CSZ
sc0: LD (HL),0
  INC HL
  DJNZ sc0
  POP HL
  LD A,(DE)
  OR A
  RET Z
  PUSH HL
  INC HL
  INC HL
  INC HL
  INC HL
  LD C,2                  ; a label, unless it starts like a number or a formula
  CP '='
  JR Z,sc1
  CP '+'
  JR Z,sc1
  CP '-'
  JR Z,sc1
  CP '('
  JR Z,sc1
  CP '.'
  JR Z,sc1
  CP '0'
  JR C,sc2
  CP '9'+1
  JR NC,sc2
sc1: LD C,1
sc2: LD (HL),C
  INC HL
  LD B,14
sc3: LD A,(DE)
  OR A
  JR Z,sc4
  LD (HL),A
  INC HL
  INC DE
  DJNZ sc3
sc4: POP HL
  RET
clrall: LD HL,CELLS
  LD BC,NCOL*NROW*CSZ
ca1: LD (HL),0
  INC HL
  DEC BC
  LD A,B
  OR C
  JR NZ,ca1
  XOR A
  LD (cx),A
  LD (cy),A
  LD (lx),A
  LD (ty),A
  RET
curcell: LD A,(cy)
  LD D,A
  LD A,(cx)
  LD E,A
; celladr: HL = the cell in row D, column E
celladr: LD L,D
  LD H,0
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  LD A,E
  OR L
  LD L,A
  ADD HL,HL
  ADD HL,HL
  PUSH HL
  ADD HL,HL
  ADD HL,HL
  POP BC
  ADD HL,BC
  LD BC,CELLS
  ADD HL,BC
  RET

; ---------------- 32-bit arithmetic on numbers in memory ----------------
add32: LD B,4             ; (HL) = (HL) + (DE); carry out
  OR A
ad1: LD A,(DE)
  ADC A,(HL)
  LD (HL),A
  INC HL
  INC DE
  DJNZ ad1
  RET
sub32: LD B,4             ; (HL) = (HL) - (DE)
  OR A
sb1: LD A,(HL)
  EX DE,HL
  SBC A,(HL)
  EX DE,HL
  LD (HL),A
  INC HL
  INC DE
  DJNZ sb1
  RET
neg32: LD B,4             ; (HL) = -(HL)
  SCF
ng1: LD A,(HL)
  CPL
  ADC A,0
  LD (HL),A
  INC HL
  DJNZ ng1
  RET
; absv: make the number at HL positive; flips sgn if it was negative
absv: INC HL
  INC HL
  INC HL
  BIT 7,(HL)
  DEC HL
  DEC HL
  DEC HL
  RET Z
  LD A,(sgn)
  XOR 1
  LD (sgn),A
  JR neg32
shlacc: LD HL,ACC         ; the 64-bit ACC one place left; carry out
  LD B,8
  OR A
sh1: RL (HL)
  INC HL
  DJNZ sh1
  RET
mulraw: LD HL,ACC         ; ACC = MA x MB (unsigned)
  LD B,8
mr0: LD (HL),0
  INC HL
  DJNZ mr0
  LD C,32
mu1: CALL shlacc
  LD HL,MB
  LD B,4
  OR A
mu2: RL (HL)
  INC HL
  DJNZ mu2
  JR NC,mu4
  LD HL,ACC
  LD DE,MA
  CALL add32
  JR NC,mu4
  LD HL,ACC+4
mu3: INC (HL)
  JR NZ,mu4
  INC HL
  JR mu3
mu4: DEC C
  JR NZ,mu1
  RET
divraw: LD HL,0           ; ACC = ACC / DV (unsigned, 64 by 32)
  LD (RM),HL
  LD (RM+2),HL
  LD C,64
dv1: CALL shlacc
  LD HL,RM
  LD B,4
dv3: RL (HL)
  INC HL
  DJNZ dv3
  JR C,dv5
  LD HL,RM
  LD DE,DV
  LD B,4
  OR A
dv4: LD A,(HL)
  EX DE,HL
  SBC A,(HL)
  EX DE,HL
  INC HL
  INC DE
  DJNZ dv4
  JR C,dv6
dv5: LD HL,RM
  LD DE,DV
  CALL sub32
  LD HL,ACC
  SET 0,(HL)
dv6: DEC C
  JR NZ,dv1
  RET
cp4: LD BC,4              ; four bytes from HL to DE
  LDIR
  RET
; the two numbers on top of the value stack: HL = the lower (the result goes there), DE = the upper; the stack drops one
top2: LD HL,(vsp)
  LD DE,-4
  ADD HL,DE
  LD (vsp),HL
  EX DE,HL
  LD HL,-4
  ADD HL,DE
  RET
vadd: CALL top2
  JP add32
vsub: CALL top2
  JP sub32
vmul: CALL top2
  PUSH HL
  XOR A
  LD (sgn),A
  PUSH DE
  CALL absv
  POP HL
  PUSH HL
  CALL absv
  POP HL
  LD DE,MB
  CALL cp4
  POP HL
  PUSH HL
  LD DE,MA
  CALL cp4
  CALL mulraw
  LD HL,100
  LD (DV),HL
  LD HL,0
  LD (DV+2),HL
  CALL divraw
vfin: POP DE              ; the result from ACC, with its sign
  PUSH DE
  LD HL,ACC
  CALL cp4
  POP HL
  LD A,(sgn)
  OR A
  RET Z
  JP neg32
vdiv: CALL top2
  PUSH HL
  XOR A
  LD (sgn),A
  PUSH DE
  CALL absv
  POP HL
  PUSH HL
  CALL absv
  POP HL
  LD DE,DV
  CALL cp4
  LD HL,(DV)
  LD A,H
  OR L
  LD HL,(DV+2)
  OR H
  OR L
  JP Z,perr               ; division by zero
  POP HL
  PUSH HL
  LD DE,MA
  CALL cp4
  LD HL,100
  LD (MB),HL
  LD HL,0
  LD (MB+2),HL
  CALL mulraw
  CALL divraw
  JR vfin
mul10: PUSH HL            ; (HL) = (HL) x 10
  LD DE,T
  CALL cp4
  POP HL
  PUSH HL
  CALL shl32
  POP HL
  PUSH HL
  LD DE,T
  PUSH HL
  EX DE,HL
  CALL shl32              ; T = 2x
  POP HL
  CALL shl32
  POP HL
  PUSH HL
  CALL shl32              ; 8x
  POP HL
  LD DE,T
  JP add32
shl32: LD B,4
  OR A
sl1: RL (HL)
  INC HL
  DJNZ sl1
  RET

; ---------------- reading a formula ----------------
pchr: LD HL,(pp)          ; A = the next character that is not a space
pc1: LD A,(HL)
  CP ' '
  JR NZ,pc2
  INC HL
  JR pc1
pc2: LD (pp),HL
  RET
padv: LD HL,(pp)
  INC HL
  LD (pp),HL
  RET
perr: LD SP,(esp)         ; give up on this formula
  SCF
  RET
vpush0: LD HL,(vsp)       ; a zero on the value stack; HL = it
  PUSH HL
  LD (HL),0
  INC HL
  LD (HL),0
  INC HL
  LD (HL),0
  INC HL
  LD (HL),0
  INC HL
  LD (vsp),HL
  POP HL
  RET
expr: CALL term
ex1: CALL pchr
  CP '+'
  JR Z,exa
  CP '-'
  RET NZ
  CALL padv
  CALL term
  CALL vsub
  JR ex1
exa: CALL padv
  CALL term
  CALL vadd
  JR ex1
term: CALL factor
tm1: CALL pchr
  CP '*'
  JR Z,tma
  CP '/'
  RET NZ
  CALL padv
  CALL factor
  CALL vdiv
  JR tm1
tma: CALL padv
  CALL factor
  CALL vmul
  JR tm1
factor: CALL pchr
  CP '('
  JR NZ,f1
  CALL padv
  CALL expr
  CALL pchr
  CP ')'
  JP NZ,perr
  JP padv
f1: CP '-'
  JR NZ,f2
  CALL padv
  CALL factor
  LD HL,(vsp)
  LD DE,-4
  ADD HL,DE
  JP neg32
f2: CP '.'
  JP Z,fnum
  CP '0'
  JP C,perr
  CP '9'+1
  JP C,fnum
  CALL upc
  CP 'S'
  JP NZ,fref
  LD HL,(pp)
  INC HL
  LD A,(HL)
  CALL upc
  CP 'U'
  JP NZ,fref
  INC HL
  LD A,(HL)
  CALL upc
  CP 'M'
  JP NZ,perr
  INC HL
  LD A,(HL)
  CP '('
  JP NZ,perr
  INC HL
  LD (pp),HL
  CALL cref               ; SUM(first:last)
  LD (s1),DE
  CALL pchr
  CP ':'
  JP NZ,perr
  CALL padv
  CALL cref
  LD (s2),DE
  CALL pchr
  CP ')'
  JP NZ,perr
  CALL padv
  CALL vpush0
  LD A,(s1+1)
  LD (srow),A
fs1: LD A,(s1)
  LD (scol),A
fs2: LD A,(srow)
  LD D,A
  LD A,(scol)
  LD E,A
  CALL celladr
  PUSH HL
  INC HL
  INC HL
  INC HL
  INC HL
  LD A,(HL)
  POP DE
  CP 1
  JR NZ,fs3
  LD HL,(vsp)
  LD BC,-4
  ADD HL,BC
  CALL add32
fs3: LD A,(s2)
  LD B,A
  LD A,(scol)
  CP B
  JR NC,fs4
  INC A
  LD (scol),A
  JR fs2
fs4: LD A,(s2+1)
  LD B,A
  LD A,(srow)
  CP B
  RET NC
  INC A
  LD (srow),A
  JR fs1
fref: CALL cref           ; a cell: its number (a label or an empty cell counts as 0; an error spreads)
  CALL celladr
  PUSH HL
  INC HL
  INC HL
  INC HL
  INC HL
  LD A,(HL)
  CP 3
  JP Z,perr
  CP 1
  JR Z,fr1
  POP HL
  JP vpush0
fr1: CALL vpush0
  EX DE,HL
  POP HL
  JP cp4
fnum: CALL vpush0         ; a number, with up to two decimal places
  LD C,0FFh               ; C = decimals seen (FFh before the point)
fn1: LD HL,(pp)
  LD A,(HL)
  CP '.'
  JR NZ,fn2
  INC C
  JP NZ,perr
  CALL padv
  JR fn1
fn2: SUB '0'
  JR C,fn4
  CP 10
  JR NC,fn4
  LD B,A
  LD A,C
  CP 2
  JR NZ,fn3
  CALL padv               ; a third decimal and beyond: dropped
  JR fn1
fn3: CP 0FFh
  JR Z,fn3a
  INC C
fn3a: PUSH BC
  LD HL,(vsp)
  LD DE,-4
  ADD HL,DE
  PUSH HL
  CALL mul10
  POP HL
  POP BC
  LD A,(HL)
  ADD A,B
  LD (HL),A
  JR NC,fn3b
  INC HL
  INC (HL)
  JR NZ,fn3b
  INC HL
  INC (HL)
fn3b: CALL padv
  JR fn1
fn4: LD A,C               ; scale to hundredths
  INC A
  JR NZ,fn5
  LD C,0
fn5: LD A,C
  CP 2
  RET Z
  INC C
  PUSH BC
  LD HL,(vsp)
  LD DE,-4
  ADD HL,DE
  CALL mul10
  POP BC
  JR fn5
; cref: a cell name such as B12 into D (row) and E (column)
cref: CALL pchr
  CALL upc
  SUB 'A'
  JP C,perr
  CP NCOL
  JP NC,perr
  LD E,A
  CALL padv
  LD D,0
cr1: LD HL,(pp)
  LD A,(HL)
  SUB '0'
  JR C,cr2
  CP 10
  JR NC,cr2
  LD B,A
  LD A,D
  ADD A,A
  ADD A,A
  ADD A,D
  ADD A,A
  ADD A,B
  LD D,A
  CALL padv
  JR cr1
cr2: LD A,D
  OR A
  JP Z,perr
  CP NROW+1
  JP NC,perr
  DEC D
  RET
; recalc: work out every formula, four times over so that cells depending on later cells settle
recalc: LD A,4
rc0: PUSH AF
  LD HL,CELLS
  LD BC,NCOL*NROW
rc1: PUSH BC
  PUSH HL
  INC HL
  INC HL
  INC HL
  INC HL
  LD A,(HL)
  CP 1
  JR Z,rc2
  CP 3
  JR NZ,rc4
rc2: INC HL
  LD A,(HL)
  CP '='
  JR NZ,rc2a
  INC HL
rc2a: LD (pp),HL
  LD HL,VSTK
  LD (vsp),HL
  CALL evalx
  POP HL
  PUSH HL
  JR C,rc3
  EX DE,HL
  LD HL,VSTK
  CALL cp4
  LD A,1
  LD (DE),A
  JR rc4
rc3: INC HL
  INC HL
  INC HL
  INC HL
  LD (HL),3
rc4: POP HL
  LD BC,CSZ
  ADD HL,BC
  POP BC
  DEC BC
  LD A,B
  OR C
  JR NZ,rc1
  POP AF
  DEC A
  JR NZ,rc0
  RET
evalx: LD (esp),SP        ; carry set if the formula is wrong
  CALL expr
  CALL pchr
  OR A
  RET Z
  SCF
  RET

; ---------------- the screen ----------------
; fmt: the number at HL as text, right-aligned in the ten characters at NB
fmt: LD DE,T
  CALL cp4
  LD HL,NB
  LD B,10
fm0: LD (HL),' '
  INC HL
  DJNZ fm0
  XOR A
  LD (sgn),A
  LD HL,T
  CALL absv
  LD IX,NB+9
  CALL div10              ; hundredths, then tenths
  LD E,A
  CALL div10
  LD D,A
  OR E
  JR Z,fm1
  LD A,E
  ADD A,'0'
  LD (IX+0),A
  DEC IX
  LD A,D
  ADD A,'0'
  LD (IX+0),A
  DEC IX
  LD (IX+0),'.'
  DEC IX
fm1: CALL div10
  ADD A,'0'
  LD (IX+0),A
  DEC IX
  LD HL,(T)
  LD A,H
  OR L
  LD HL,(T+2)
  OR H
  OR L
  JR NZ,fm1
  LD A,(sgn)
  OR A
  RET Z
  LD (IX+0),'-'
  RET
div10: LD HL,T+3          ; T = T / 10, A = the remainder
  XOR A
  LD C,4
dt1: LD B,8
dt2: SLA (HL)
  RLA
  CP 10
  JR C,dt3
  SUB 10
  INC (HL)
dt3: DJNZ dt2
  DEC HL
  DEC C
  JR NZ,dt1
  RET
draw: CALL curoff
  LD DE,0C000h            ; top line: the cell's name and what was typed into it
  LD A,(cx)
  ADD A,'A'
  LD (DE),A
  INC DE
  LD A,(cy)
  INC A
  CALL dec2
  LD A,':'
  LD (DE),A
  INC DE
  LD A,' '
  LD (DE),A
  INC DE
  PUSH DE
  CALL curcell
  LD DE,5
  ADD HL,DE
  POP DE
  LD B,14
dr1: LD A,(HL)
  OR A
  JR NZ,dr2
  LD A,' '
  DEC HL
dr2: LD (DE),A
  INC HL
  INC DE
  DJNZ dr1
  LD HL,t_keys
dr3: LD A,(HL)
  OR A
  JR Z,dr4
  LD (DE),A
  INC HL
  INC DE
  JR dr3
dr4: LD DE,0C080h         ; column letters
  LD A,' '
  LD (DE),A
  INC DE
  LD (DE),A
  INC DE
  LD (DE),A
  INC DE
  LD A,(lx)
  LD C,7
dr5: LD B,5
  PUSH AF
dr6: LD A,' '
  LD (DE),A
  INC DE
  DJNZ dr6
  POP AF
  PUSH AF
  ADD A,'A'
  LD (DE),A
  INC DE
  LD B,5
dr7: LD A,' '
  LD (DE),A
  INC DE
  DJNZ dr7
  POP AF
  INC A
  DEC C
  JR NZ,dr5
  LD DE,0C100h            ; the rows
  LD A,(ty)
  LD B,20
dr8: PUSH BC
  PUSH AF
  PUSH DE
  INC A
  CALL dec2
  LD A,' '
  LD (DE),A
  INC DE
  POP HL
  POP AF
  PUSH AF
  PUSH HL
  LD C,A                  ; C = row
  LD A,(lx)
  LD B,7
dr9: PUSH BC
  PUSH AF
  PUSH DE
  LD D,C
  LD E,A
  CALL celladr            ; HL = cell
  POP DE
  CALL dcell
  POP AF
  POP BC
  INC A
  DJNZ dr9
  POP DE
  LD HL,128
  ADD HL,DE
  EX DE,HL
  POP AF
  POP BC
  INC A
  DJNZ dr8
  LD HL,0CB80h            ; clear the entry line
  LD B,80
dr10: LD (HL),' '
  INC HL
  DJNZ dr10
  RET
; dcell: the cell at HL into the 11 characters at DE (DE moves on); the cursor's cell in reverse video
dcell: LD (dcp),HL
  PUSH HL
  PUSH DE
  LD DE,4
  ADD HL,DE
  LD A,(HL)
  POP DE
  OR A
  JR Z,dcb
  CP 2
  JR Z,dcl
  CP 3
  JR Z,dce
  POP HL
  PUSH HL
  PUSH DE
  CALL fmt
  POP DE
  LD HL,NB
  LD B,10
dc1: LD A,(HL)
  LD (DE),A
  INC HL
  INC DE
  DJNZ dc1
  JR dcx
dce: LD HL,t_err
  JR dcl1
dcl: INC HL
dcl1: LD B,10
dc2: LD A,(HL)
  OR A
  JR NZ,dc3
  LD A,' '
  DEC HL
dc3: LD (DE),A
  INC HL
  INC DE
  DJNZ dc2
  JR dcx
dcb: LD B,10
dc4: LD A,' '
  LD (DE),A
  INC DE
  DJNZ dc4
dcx: LD A,' '
  LD (DE),A
  INC DE
  POP HL
  PUSH DE                 ; is this the cursor's cell? then mark its ten characters
  CALL curcell
  LD DE,(dcp)
  LD A,H
  CP D
  JR NZ,dcy
  LD A,L
  CP E
  JR NZ,dcy
  POP HL
  PUSH HL
  LD B,10
  DEC HL
dc5: DEC HL
  SET 7,(HL)
  DJNZ dc5
dcy: POP DE
  RET
dec2: LD B,'0'            ; A (1-99) as two digits at DE
d21: CP 10
  JR C,d22
  SUB 10
  INC B
  JR d21
d22: PUSH AF
  LD A,B
  CP '0'
  JR NZ,d23
  LD A,' '
d23: LD (DE),A
  INC DE
  POP AF
  ADD A,'0'
  LD (DE),A
  INC DE
  RET

; ---------------- files: one line a cell, like B3:=A1+A2 ----------------
ssave: LD HL,t_saveas
  CALL getname
  JP Z,main
  LD HL,t_busy
  CALL eask
  LD IX,FB
  LD HL,CELLS
  LD D,0
sv1: LD E,0
sv2: PUSH DE
  PUSH HL
  LD BC,4
  ADD HL,BC
  LD A,(HL)
  OR A
  JR Z,sv5
  LD A,E
  ADD A,'A'
  LD (IX+0),A
  INC IX
  LD A,D
  INC A
  LD B,'0'
sv3: CP 10
  JR C,sv3a
  SUB 10
  INC B
  JR sv3
sv3a: LD C,A
  LD A,B
  CP '0'
  JR Z,sv3b
  LD (IX+0),A
  INC IX
sv3b: LD A,C
  ADD A,'0'
  LD (IX+0),A
  INC IX
  LD (IX+0),':'
  INC IX
sv4: INC HL
  LD A,(HL)
  OR A
  JR Z,sv4a
  LD (IX+0),A
  INC IX
  JR sv4
sv4a: LD (IX+0),0Dh
  INC IX
  LD (IX+0),0Ah
  INC IX
sv5: POP HL
  LD BC,CSZ
  ADD HL,BC
  POP DE
  PUSH IX
  POP BC
  LD A,B
  CP FBMAX>>8
  JR NC,sv6
  INC E
  LD A,E
  CP NCOL
  JR NZ,sv2
  INC D
  LD A,D
  CP NROW
  JR NZ,sv1
sv6: PUSH IX
  POP DE
  LD HL,FB
  CALL fsave
  LD HL,t_saved
  JR NC,sv7
  LD HL,t_fail
sv7: CALL eask
  CALL conin
  JP main
sopen: LD HL,t_open
  CALL getname
  JP Z,main
  LD HL,t_busy
  CALL eask
  LD HL,FB
  CALL fload
  JR NC,so1
  LD HL,t_fail
  CALL eask
  CALL conin
  JP main
so1: LD (HL),1Ah
  CALL clrall
  LD HL,FB
so2: LD A,(HL)
  CP 1Ah
  JR Z,so9
  LD (pp),HL
  LD (esp),SP
  CALL solin
  LD HL,(pp)              ; on to the next line
so3: LD A,(HL)
  CP 1Ah
  JR Z,so9
  INC HL
  CP 0Ah
  JR NZ,so3
  JR so2
so9: CALL recalc
  JP main
solin: CALL cref          ; one line: name, colon, text (a bad line is skipped)
  CALL pchr
  CP ':'
  RET NZ
  CALL padv
  PUSH DE
  LD HL,(pp)
  LD DE,lbuf
  LD B,14
sl2: LD A,(HL)
  CP 0Dh
  JR Z,sl3
  CP 1Ah
  JR Z,sl3
  LD (DE),A
  INC HL
  INC DE
  DJNZ sl2
sl3: XOR A
  LD (DE),A
  POP DE
  CALL celladr
  LD DE,lbuf
  JP setcell
t_keys: DB "   ^S save ^O open ^N new ^G clear cell   = starts a formula",0
t_err: DB "#ERR",0
t_ent: DB "> ",0
t_new: DB "Clear the whole sheet? Y / N ",0
t_saveas: DB "Save as (NAME.TYP): ",0
t_open: DB "Open (NAME.TYP): ",0
t_busy: DB "Disk...",0
t_saved: DB "Saved. Any key.",0
t_fail: DB "That did not work: disk full, no such file, or a disk error. Any key.",0
