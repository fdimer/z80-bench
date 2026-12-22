; ---------------- a small BASIC ----------------
; Whole numbers from -32768 to 32767, variables A to Z, numbered lines.
; PRINT INPUT LET IF..THEN GOTO GOSUB RETURN FOR..TO..STEP NEXT REM END CLS POKE LIST RUN NEW SAVE LOAD BYE
; Functions RND(n) (1 to n), ABS(n), PEEK(a). Esc stops a running program. Programs are saved as plain text.
PROG    EQU 7000h       ; a line: number (2), length of its text with the 0 (1), the text, 0
PROGMAX EQU 8F00h
TB      EQU 9000h       ; text of a program on its way to or from the disk
TBMAX   EQU 0AA00h
GS      EQU 6E00h       ; GOSUB stack: line, place in it
FS      EQU 6F00h       ; FOR stack: variable, limit, step, line, place in it

  ORG 6000h
  JP bstart
pend: DW PROG
curline: DW 0
gsp: DW GS
fsp: DW FS
seed: DW 12345
tmp: DW 0
vars: DS 52
ibuf: DS 82

bstart: LD HL,PROG
  LD (pend),HL
  LD HL,t_hello
  CALL puts
ready: LD SP,STACK
  LD HL,0
  LD (curline),HL
  LD HL,GS
  LD (gsp),HL
  LD HL,FS
  LD (fsp),HL
rl: LD A,'>'
  CALL conout
  CALL getline
  LD DE,ibuf
rl0: LD A,(HL)
  LD (DE),A
  INC HL
  INC DE
  OR A
  JR NZ,rl0
  LD DE,ibuf
  CALL skips
  CP '0'
  JR C,rl1
  CP '9'+1
  JR NC,rl1
  CALL getnum             ; a numbered line: store it
  LD A,(DE)
  CP ' '
  JR NZ,rl0a
  INC DE
rl0a: CALL insline
  JR rl
rl1: JP stmt
; ---- program storage ----
; findline: HL = the first line numbered DE or more (pend if none); Z if it is numbered exactly DE
findline: LD HL,PROG
fl1: PUSH DE
  LD DE,(pend)
  LD A,L
  CP E
  JR NZ,fl2
  LD A,H
  CP D
fl2: POP DE
  JR NZ,fl3
  OR 1
  RET
fl3: PUSH HL
  LD A,(HL)
  INC HL
  LD H,(HL)
  LD L,A
  OR A
  SBC HL,DE
  POP HL
  RET Z
  RET NC
  PUSH DE
  INC HL
  INC HL
  LD E,(HL)
  LD D,0
  INC HL
  ADD HL,DE
  POP DE
  JR fl1
; insline: line number HL, text at DE: replace, add or (empty text) delete
insline: LD (tmp),HL
  LD (itext),DE
  EX DE,HL
  CALL findline
  LD (iplace),HL
  JR NZ,in2
  PUSH HL                 ; take the old one out
  INC HL
  INC HL
  LD C,(HL)
  LD B,0
  INC HL
  ADD HL,BC
  EX DE,HL                ; DE = the line after
  LD HL,(pend)
  OR A
  SBC HL,DE
  LD B,H
  LD C,L
  EX DE,HL
  POP DE
  LD A,B
  OR C
  JR Z,in1
  LDIR
in1: LD (pend),DE
in2: LD DE,(itext)
  LD A,(DE)
  OR A
  RET Z
  LD B,0
in3: LD A,(DE)
  INC DE
  INC B
  OR A
  JR NZ,in3
  LD A,B
  LD (ilen),A
  ADD A,3
  LD C,A
  LD B,0
  LD HL,(pend)
  ADD HL,BC
  LD A,H
  CP PROGMAX>>8
  JP NC,sorry
  PUSH HL
  LD HL,(pend)            ; move everything from the place up, to make room
  LD DE,(iplace)
  OR A
  SBC HL,DE
  LD B,H
  LD C,L
  POP DE
  LD (ntmp),DE
  LD A,B
  OR C
  JR Z,in4
  LD HL,(pend)
  DEC HL
  DEC DE
  LDDR
in4: LD HL,(ntmp)
  LD (pend),HL
  LD HL,(iplace)
  LD DE,(tmp)
  LD (HL),E
  INC HL
  LD (HL),D
  INC HL
  LD A,(ilen)
  LD (HL),A
  INC HL
  LD DE,(itext)
in5: LD A,(DE)
  LD (HL),A
  INC HL
  INC DE
  OR A
  JR NZ,in5
  RET
itext: DW 0
iplace: DW 0
ntmp: DW 0
ilen: DB 0

; ---- running ----
skips: LD A,(DE)          ; A = the next character that is not a space
  CP ' '
  RET NZ
  INC DE
  JR skips
stmt: CALL skips
  OR A
  JR Z,eol
  CP ':'
  JR NZ,st0
  INC DE
  JR stmt
st0: LD HL,ktab
st1: LD A,(HL)
  OR A
  JP Z,let
  PUSH DE
st2: LD A,(HL)
  OR A
  JR Z,st4
  LD B,A
  LD A,(DE)
  CALL upc
  CP B
  JR NZ,st3
  INC HL
  INC DE
  JR st2
st3: POP DE
st3a: LD A,(HL)
  INC HL
  OR A
  JR NZ,st3a
  INC HL
  INC HL
  JR st1
st4: POP AF
  INC HL
  LD A,(HL)
  INC HL
  LD H,(HL)
  LD L,A
  JP (HL)
eol: LD HL,(curline)      ; end of a line: the next one, or back to the prompt
  LD A,H
  OR L
  JP Z,ready
  INC HL
  INC HL
  LD E,(HL)
  LD D,0
  INC HL
  ADD HL,DE
runline: LD DE,(pend)
  LD A,L
  CP E
  JR NZ,rn1
  LD A,H
  CP D
  JP Z,ready
rn1: LD (curline),HL
  INC HL
  INC HL
  INC HL
  PUSH HL
  CALL kget               ; Esc stops the program
  POP DE
  CP 1Bh
  JR Z,brk
  CP 0FFh
  JP Z,progmenu
  JP stmt
brk: LD HL,t_break
  JP err
ktab: DB "PRINT",0
  DW print
  DB "?",0
  DW print
  DB "INPUT",0
  DW input
  DB "IF",0
  DW if
  DB "GOTO",0
  DW goto
  DB "GOSUB",0
  DW gosub
  DB "RETURN",0
  DW return
  DB "FOR",0
  DW for
  DB "NEXT",0
  DW next
  DB "REM",0
  DW rem
  DB "END",0
  DW ready
  DB "STOP",0
  DW ready
  DB "LIST",0
  DW list
  DB "RUN",0
  DW run
  DB "NEW",0
  DW new
  DB "CLS",0
  DW bcls
  DB "POKE",0
  DW poke
  DB "SAVE",0
  DW save
  DB "LOAD",0
  DW load
  DB "BYE",0
  DW progmenu
  DB "LET",0
  DW let
  DB 0
; getvar: a variable's letter at DE: HL = where it is kept. Carry if it is not a letter
getvar: CALL skips
  CALL upc
  SUB 'A'
  RET C
  CP 26
  CCF
  RET C
  INC DE
  ADD A,A
  LD L,A
  LD H,0
  LD BC,vars
  ADD HL,BC
  OR A
  RET
let: CALL getvar
  JP C,what
  PUSH HL
  CALL skips
  CP '='
  JP NZ,what
  INC DE
  CALL expr
  POP BC
  LD A,L
  LD (BC),A
  INC BC
  LD A,H
  LD (BC),A
  JP stmt
print: CALL skips
  OR A
  JR Z,prnl
  CP ':'
  JR Z,prnl
pr1: CP '"'
  JR NZ,pr3
  INC DE
pr2: LD A,(DE)
  OR A
  JR Z,pr4
  INC DE
  CP '"'
  JR Z,pr4
  CALL conout
  JR pr2
pr3: CALL expr
  CALL prnum
pr4: CALL skips
  CP ';'
  JR Z,pr5
  CP ','
  JR Z,pr6
prnl: CALL crlf
  JP stmt
pr6: LD A,' '
  CALL conout
  LD A,(ccol)
  AND 7
  JR NZ,pr6
pr5: INC DE
  CALL skips
  OR A
  JP Z,stmt
  CP ':'
  JP Z,stmt
  JR pr1
goto: CALL expr
gt1: EX DE,HL
  CALL findline
  JP NZ,how
  JP runline
if: CALL expr
  LD A,H
  OR L
  JR Z,rem
  CALL skips
  LD HL,t_then
  CALL kw
  CALL skips
  CP '0'
  JP C,stmt
  CP '9'+1
  JP NC,stmt
  JR goto
rem: LD A,(DE)            ; skip the rest of the line
  OR A
  JP Z,eol
  INC DE
  JR rem
; kw: if the word at HL is next at DE, step over it (Z); otherwise leave DE alone (NZ)
kw: PUSH DE
kw1: LD A,(HL)
  OR A
  JR Z,kw2
  LD B,A
  LD A,(DE)
  CALL upc
  CP B
  JR NZ,kw3
  INC HL
  INC DE
  JR kw1
kw2: POP AF
  XOR A
  RET
kw3: POP DE
  OR 1
  RET
gosub: CALL expr
  PUSH HL
  LD HL,(gsp)
  LD A,L
  CP 0F0h
  JP NC,sorry
  LD BC,(curline)
  LD (HL),C
  INC HL
  LD (HL),B
  INC HL
  LD (HL),E
  INC HL
  LD (HL),D
  INC HL
  LD (gsp),HL
  POP HL
  JR gt1
return: LD HL,(gsp)
  LD A,L
  OR A
  JP Z,how
  DEC HL
  LD D,(HL)
  DEC HL
  LD E,(HL)
  DEC HL
  LD B,(HL)
  DEC HL
  LD C,(HL)
  LD (gsp),HL
  LD (curline),BC
  JP stmt
for: CALL getvar
  JP C,what
  LD (fvar),HL
  CALL skips
  CP '='
  JP NZ,what
  INC DE
  CALL expr
  LD BC,(fvar)
  LD A,L
  LD (BC),A
  INC BC
  LD A,H
  LD (BC),A
  CALL skips
  LD HL,t_to
  CALL kw
  JP NZ,what
  CALL expr
  LD (flim),HL
  CALL skips
  LD HL,t_step
  CALL kw
  LD HL,1
  JR NZ,fo1
  CALL expr
fo1: LD (fstep),HL
  LD HL,(fsp)
  LD A,L
  CP 0F0h
  JP NC,sorry
  LD BC,(fvar)
  LD (HL),C
  INC HL
  LD (HL),B
  INC HL
  LD BC,(flim)
  LD (HL),C
  INC HL
  LD (HL),B
  INC HL
  LD BC,(fstep)
  LD (HL),C
  INC HL
  LD (HL),B
  INC HL
  LD BC,(curline)
  LD (HL),C
  INC HL
  LD (HL),B
  INC HL
  LD (HL),E
  INC HL
  LD (HL),D
  INC HL
  LD (fsp),HL
  JP stmt
next: CALL getvar         ; the variable's name is optional, and not checked
  LD HL,(fsp)
  LD A,L
  OR A
  JP Z,how
  LD BC,-10
  ADD HL,BC
  PUSH HL
  POP IX
  LD L,(IX+0)
  LD H,(IX+1)
  LD C,(HL)
  INC HL
  LD B,(HL)
  LD A,(IX+4)
  ADD A,C
  LD C,A
  LD A,(IX+5)
  ADC A,B
  LD B,A
  LD (HL),B
  DEC HL
  LD (HL),C
  PUSH DE
  LD H,B
  LD L,C
  LD E,(IX+2)
  LD D,(IX+3)
  BIT 7,(IX+5)
  JR NZ,nx1
  CALL sgt                ; counting up: finished once the variable is past the limit
  JR nx2
nx1: EX DE,HL
  CALL sgt
nx2: POP DE
  JR C,nxdone
  LD L,(IX+6)
  LD H,(IX+7)
  LD (curline),HL
  LD E,(IX+8)
  LD D,(IX+9)
  JP stmt
nxdone: PUSH IX
  POP HL
  LD (fsp),HL
  JP stmt
input: CALL skips
  CP '"'
  JR NZ,ip1
  INC DE
ip0: LD A,(DE)
  OR A
  JP Z,what
  INC DE
  CP '"'
  JR Z,ip0a
  CALL conout
  JR ip0
ip0a: CALL skips
  CP ';'
  JR Z,ip0b
  CP ','
  JR NZ,ip1
ip0b: INC DE
ip1: CALL getvar
  JP C,what
  PUSH HL
  PUSH DE
  LD A,'?'
  CALL conout
  LD A,' '
  CALL conout
  CALL getline
  EX DE,HL
  CALL expr
  POP DE
  POP BC
  LD A,L
  LD (BC),A
  INC BC
  LD A,H
  LD (BC),A
  JP stmt
list: CALL skips
  LD HL,0
  CP '0'
  JR C,ls0
  CP '9'+1
  JR NC,ls0
  CALL getnum
ls0: EX DE,HL
  CALL findline
ls1: LD DE,(pend)
  LD A,L
  CP E
  JR NZ,ls2
  LD A,H
  CP D
  JP Z,ready
ls2: PUSH HL
  LD E,(HL)
  INC HL
  LD D,(HL)
  INC HL
  INC HL
  EX DE,HL
  CALL prnum
  LD A,' '
  CALL conout
  EX DE,HL
  CALL puts
  CALL crlf
  POP HL
  INC HL
  INC HL
  LD E,(HL)
  LD D,0
  INC HL
  ADD HL,DE
  PUSH HL
  CALL kget
  POP HL
  CP 1Bh
  JP Z,ready
  JR ls1
run: LD HL,vars
  LD B,52
ru1: LD (HL),0
  INC HL
  DJNZ ru1
  LD HL,GS
  LD (gsp),HL
  LD HL,FS
  LD (fsp),HL
  LD HL,PROG
  JP runline
new: LD HL,PROG
  LD (pend),HL
  JP ready
bcls: CALL cls
  JP stmt
poke: CALL expr
  PUSH HL
  CALL skips
  CP ','
  JP NZ,what
  INC DE
  CALL expr
  POP BC
  LD A,L
  LD (BC),A
  JP stmt
; ---- expressions: the result in HL; DE stays the place in the text ----
expr: CALL aexp
  PUSH HL
  CALL skips
  CP '='
  JR NZ,ex1
  INC DE
  LD C,1
  JR ex4
ex1: CP '<'
  JR NZ,ex2
  INC DE
  LD A,(DE)
  LD C,4
  CP '>'
  JR NZ,ex1a
  INC DE
  LD C,2
  JR ex4
ex1a: CP '='
  JR NZ,ex4
  INC DE
  LD C,3
  JR ex4
ex2: CP '>'
  JR NZ,ex3
  INC DE
  LD A,(DE)
  LD C,6
  CP '='
  JR NZ,ex4
  INC DE
  LD C,5
  JR ex4
ex3: POP HL
  RET
ex4: PUSH BC
  CALL aexp
  POP BC
  EX (SP),HL              ; HL = left, (SP) = right
  LD (etp),DE
  POP DE
  LD A,C
  DEC A
  JR NZ,c2
  OR A
  SBC HL,DE
  JR Z,true
  JR false
c2: DEC A
  JR NZ,c3
  OR A
  SBC HL,DE
  JR NZ,true
  JR false
c3: DEC A
  JR NZ,c4
  CALL sgt
  JR C,false
  JR true
c4: DEC A
  JR NZ,c5
  EX DE,HL
  CALL sgt
  JR C,true
  JR false
c5: DEC A
  JR NZ,c6
  EX DE,HL
  CALL sgt
  JR C,false
  JR true
c6: CALL sgt
  JR C,true
false: LD HL,0
  JR cfin
true: LD HL,1
cfin: LD DE,(etp)
  RET
aexp: CALL skips
  CP '-'
  JR NZ,ae0
  INC DE
  CALL term
  CALL neg
  JR ae1
ae0: CP '+'
  JR NZ,ae0a
  INC DE
ae0a: CALL term
ae1: CALL skips
  CP '+'
  JR NZ,ae2
  INC DE
  PUSH HL
  CALL term
  POP BC
  ADD HL,BC
  JR ae1
ae2: CP '-'
  RET NZ
  INC DE
  PUSH HL
  CALL term
  POP BC
  LD A,C
  SUB L
  LD L,A
  LD A,B
  SBC A,H
  LD H,A
  JR ae1
term: CALL factor
tm1: CALL skips
  CP '*'
  JR NZ,tm2
  INC DE
  PUSH HL
  CALL factor
  POP BC
  CALL mul16
  JR tm1
tm2: CP '/'
  RET NZ
  INC DE
  PUSH HL
  CALL factor
  POP BC
  CALL div16
  JR tm1
factor: CALL skips
  CP '('
  JR NZ,fa1
farg2: INC DE
  CALL expr
  CALL skips
  CP ')'
  JP NZ,what
  INC DE
  RET
fa1: CP '0'
  JR C,fa2
  CP '9'+1
  JP C,getnum
fa2: LD HL,t_rnd
  CALL kw
  JR Z,frnd
  LD HL,t_abs
  CALL kw
  JR Z,fabs
  LD HL,t_peek
  CALL kw
  JR Z,fpeek
  CALL getvar
  JP C,what
  LD A,(HL)
  INC HL
  LD H,(HL)
  LD L,A
  RET
farg: CALL skips
  CP '('
  JP NZ,what
  JR farg2
fabs: CALL farg
  BIT 7,H
  RET Z
  JP neg
fpeek: CALL farg
  LD L,(HL)
  LD H,0
  RET
frnd: CALL farg
  LD A,H
  OR L
  JP Z,how
  BIT 7,H
  JP NZ,how
  PUSH HL
  LD HL,(seed)
  LD A,H
  RRA
  LD A,L
  RRA
  XOR H
  LD H,A
  LD A,L
  RRA
  LD A,H
  RRA
  XOR L
  LD L,A
  XOR H
  LD H,A
  LD (seed),HL
  RES 7,H
  LD B,H
  LD C,L
  POP HL
  CALL div16
  LD HL,(remv)
  INC HL
  RET
getnum: LD HL,0           ; a decimal number at DE
gn1: LD A,(DE)
  SUB '0'
  RET C
  CP 10
  RET NC
  INC DE
  LD B,H
  LD C,L
  ADD HL,HL
  ADD HL,HL
  ADD HL,BC
  ADD HL,HL
  LD C,A
  LD B,0
  ADD HL,BC
  JR gn1
neg: XOR A
  SUB L
  LD L,A
  SBC A,A
  SUB H
  LD H,A
  RET
sgt: PUSH HL              ; carry set if HL > DE, as signed numbers
  PUSH DE
  LD A,H
  XOR 80h
  LD H,A
  LD A,D
  XOR 80h
  LD D,A
  EX DE,HL
  OR A
  SBC HL,DE
  POP DE
  POP HL
  RET
mul16: PUSH DE            ; HL = BC x HL
  EX DE,HL
  LD HL,0
  LD A,16
mu1: ADD HL,HL
  EX DE,HL
  ADD HL,HL
  EX DE,HL
  JR NC,mu2
  ADD HL,BC
mu2: DEC A
  JR NZ,mu1
  POP DE
  RET
div16: LD A,H             ; HL = BC / HL, the remainder (of the sizes) in rem
  OR L
  JP Z,how
  PUSH DE
  LD A,B
  XOR H
  PUSH AF
  BIT 7,H
  JR Z,dv1
  CALL neg
dv1: EX DE,HL
  LD H,B
  LD L,C
  BIT 7,H
  JR Z,dv2
  CALL neg
dv2: LD B,H
  LD C,L
  LD HL,0
  LD A,16
dv3: SLA C
  RL B
  ADC HL,HL
  SBC HL,DE
  JR NC,dv4
  ADD HL,DE
  JR dv5
dv4: INC C
dv5: DEC A
  JR NZ,dv3
  LD (remv),HL
  LD H,B
  LD L,C
  POP AF
  JP P,dv6
  CALL neg
dv6: POP DE
  RET
prnum: BIT 7,H            ; HL as a decimal number
  JR Z,pn0
  LD A,'-'
  CALL conout
  CALL neg
pn0: PUSH DE
  LD B,0
  LD DE,10000
  CALL pnd
  LD DE,1000
  CALL pnd
  LD DE,100
  CALL pnd
  LD DE,10
  CALL pnd
  LD A,L
  ADD A,'0'
  CALL conout
  POP DE
  RET
pnd: LD A,'0'-1
pn1: INC A
  OR A
  SBC HL,DE
  JR NC,pn1
  ADD HL,DE
  CP '0'
  JR NZ,pn2
  INC B
  DEC B
  RET Z
pn2: LD B,1
  JP conout
what: LD HL,t_what
  JR err
how: LD HL,t_how
  JR err
sorry: LD HL,t_sorry
err: CALL puts
  LD HL,(curline)
  LD A,H
  OR L
  JR Z,er1
  PUSH HL
  LD HL,t_inline
  CALL puts
  POP HL
  LD A,(HL)
  INC HL
  LD H,(HL)
  LD L,A
  CALL prnum
er1: CALL crlf
  JP ready
; ---- files: a program is saved as its listing, so the editor can read it too ----
numtx: LD B,0
  LD DE,10000
  CALL ntd
  LD DE,1000
  CALL ntd
  LD DE,100
  CALL ntd
  LD DE,10
  CALL ntd
  LD A,L
  ADD A,'0'
  LD (IX+0),A
  INC IX
  RET
ntd: LD A,'0'-1
nt1: INC A
  OR A
  SBC HL,DE
  JR NC,nt1
  ADD HL,DE
  CP '0'
  JR NZ,nt2
  INC B
  DEC B
  RET Z
nt2: LD B,1
  LD (IX+0),A
  INC IX
  RET
save: LD HL,t_saveas
  CALL getname
  JR Z,sv9
  LD IX,TB
  LD HL,PROG
sv1: LD DE,(pend)
  LD A,L
  CP E
  JR NZ,sv1a
  LD A,H
  CP D
  JR Z,sv5
sv1a: LD E,(HL)
  INC HL
  LD D,(HL)
  INC HL
  INC HL
  PUSH HL
  EX DE,HL
  CALL numtx
  POP HL
  LD (IX+0),' '
  INC IX
sv2: LD A,(HL)
  INC HL
  OR A
  JR Z,sv3
  LD (IX+0),A
  INC IX
  JR sv2
sv3: LD (IX+0),13
  INC IX
  LD (IX+0),10
  INC IX
  PUSH IX
  POP BC
  LD A,B
  CP TBMAX>>8
  JR C,sv1
  JP sorry
sv5: PUSH IX
  POP DE
  LD HL,TB
  CALL fsave
  LD HL,t_saved
  JR NC,sv6
  LD HL,t_fail
sv6: PUSH HL
  CALL crlf
  POP HL
  CALL puts
sv9: CALL crlf
  JP ready
load: LD HL,t_open
  CALL getname
  JR Z,sv9
  LD HL,TB
  CALL fload
  JR NC,ld1
  LD HL,t_fail
  JR sv6
ld1: LD (HL),1Ah
  LD HL,PROG
  LD (pend),HL
  LD HL,TB
ld2: LD A,(HL)
  CP 1Ah
  JR Z,ld9
  CP 0Dh
  JR Z,ld3
  CP 0Ah
  JR NZ,ld4
ld3: INC HL
  JR ld2
ld4: LD DE,ibuf
  LD B,78
ld5: LD A,(HL)
  CP 0Dh
  JR Z,ld6
  CP 1Ah
  JR Z,ld6
  INC HL
  LD (DE),A
  INC DE
  DJNZ ld5
ld5a: LD A,(HL)
  CP 0Dh
  JR Z,ld6
  CP 1Ah
  JR Z,ld6
  INC HL
  JR ld5a
ld6: XOR A
  LD (DE),A
  LD (lptr),HL
  LD DE,ibuf
  CALL skips
  CALL getnum
  LD A,H
  OR L
  JR Z,ld7
  LD A,(DE)
  CP ' '
  JR NZ,ld6a
  INC DE
ld6a: CALL insline
ld7: LD HL,(lptr)
  JR ld2
ld9: LD HL,t_loaded
  JP sv6
fvar: DW 0
flim: DW 0
fstep: DW 0
etp: DW 0
remv: DW 0
lptr: DW 0
t_hello: DB "BASIC.  LIST RUN NEW SAVE LOAD, BYE to leave.  Esc stops a program.",13,10,0
t_then: DB "THEN",0
t_to: DB "TO",0
t_step: DB "STEP",0
t_rnd: DB "RND",0
t_abs: DB "ABS",0
t_peek: DB "PEEK",0
t_what: DB "What?",0
t_how: DB "How?",0
t_sorry: DB "Sorry: no room",0
t_break: DB "Break",0
t_inline: DB " in line ",0
t_saveas: DB "Save as (NAME.TYP): ",0
t_open: DB "Load (NAME.TYP): ",0
t_saved: DB "Saved.",0
t_loaded: DB "Loaded.",0
t_fail: DB "That did not work: no such file, the disk is full, or a disk error.",0
