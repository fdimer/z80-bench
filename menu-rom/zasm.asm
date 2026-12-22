; ---------------- Z80 assembler and disassembler ----------------
; L addr lists instructions; A addr takes instructions a line at a time and stores them (a blank line ends).
; The assembler has no tables of its own: it tries every opcode, has the disassembler write out its instruction with
; gaps for the numbers, and takes the first whose text matches the line typed. Numbers are hex and start with a digit.
  ORG 6000h
  JP zstart
pc: DW 7000h
rdp: DW 0
obp: DW 0
op: DB 0
idx: DB 0               ; 0 HL, 1 IX, 2 IY
tmode: DB 0             ; 1: write gaps (codes 1-4) where the numbers go
dpre: DB 0
dsave: DB 0
ckind: DB 0
cop: DB 0
wantx: DB 0
nval: DB 0
mkind: DB 0
dsign: DB 0
cand: DS 4
vals: DS 8
OB: DS 40
IB: DS 82

zstart: LD HL,t_hello
  CALL puts
zl: LD SP,STACK
  LD A,'*'
  CALL conout
  CALL getline
  CALL skipsp
  LD A,(HL)
  OR A
  JR Z,zl
  INC HL
  CALL upc
  CP 'L'
  JP Z,clist
  CP 'A'
  JP Z,casm
  CP 'G'
  JP Z,cgo
  CP 'Q'
  JP Z,progmenu
  LD HL,t_help
  CALL puts
  JR zl
cgo: CALL gethex
  JP Z,zl
  LD HL,zl
  PUSH HL
  EX DE,HL
  JP (HL)
clist: CALL gethex
  JR Z,cl0
  LD (pc),DE
cl0: LD B,20
cl1: PUSH BC
  LD HL,(pc)
  PUSH HL
  CALL puthex16
  LD A,' '
  CALL conout
  CALL conout
  LD HL,(pc)
  LD (rdp),HL
  XOR A
  LD (tmode),A
  CALL dis
  POP HL
  LD DE,(rdp)
  LD (pc),DE
  LD B,4
cl2: LD A,L
  CP E
  JR NZ,cl3
  LD A,H
  CP D
  JR Z,cl4
cl3: LD A,(HL)
  CALL puthex
  INC HL
  JR cl5
cl4: LD A,' '
  CALL conout
  CALL conout
cl5: LD A,' '
  CALL conout
  DJNZ cl2
  LD A,' '
  CALL conout
  LD HL,OB
  CALL puts
  CALL crlf
  POP BC
  DJNZ cl1
  JP zl
casm: CALL gethex
  JR Z,ca0
  LD (pc),DE
ca0: LD HL,(pc)
  CALL puthex16
  LD A,':'
  CALL conout
  LD A,' '
  CALL conout
  CALL getline
  CALL skipsp
  LD A,(HL)
  OR A
  JP Z,zl
  CALL asmline
  JR NC,ca0
  LD HL,t_err
  CALL puts
  JR ca0
; ---- the assembler ----
asmline: LD DE,IB         ; the line in capitals, keeping one space after the instruction's name and no others
  LD C,0                  ; C: 0 nothing yet, 1 in the name, 2 a space is owed, 3 it has been given
an1: LD A,(HL)
  INC HL
  OR A
  JR Z,an2
  CP ' '
  JR NZ,an1b
  LD A,C
  CP 1
  JR NZ,an1
  INC C
  JR an1
an1b: LD B,A
  LD A,C
  OR A
  JR NZ,an1c
  INC C
an1c: CP 2
  JR NZ,an1d
  LD A,' '
  LD (DE),A
  INC DE
  INC C
an1d: LD A,B
  CALL upc
  LD (DE),A
  INC DE
  JR an1
an2: LD (DE),A
  XOR A
  LD (wantx),A
  LD HL,IB
an3: LD A,(HL)
  OR A
  JR Z,an5
  INC HL
  CP 'I'
  JR NZ,an3
  LD A,(HL)
  CP 'X'
  JR NZ,an4
  LD A,1
  LD (wantx),A
  JR an5
an4: CP 'Y'
  JR NZ,an3
  LD A,2
  LD (wantx),A
an5: LD A,(wantx)
  OR A
  JR NZ,anx
  XOR A                   ; plain opcodes, then CB, then ED
  CALL tryall
  RET NC
  LD A,1
  CALL tryall
  RET NC
  LD A,2
  JP tryall
anx: ADD A,2              ; DD or FD, then DD CB or FD CB
  PUSH AF
  CALL tryall
  POP BC
  RET NC
  LD A,B
  ADD A,2
tryall: LD (ckind),A
  XOR A
  LD (cop),A
ta1: CALL mkcand
  JR C,ta2
  LD HL,cand
  LD (rdp),HL
  LD A,1
  LD (tmode),A
  CALL dis
  CALL match
  JP NC,emit
ta2: LD HL,cop
  INC (HL)
  JR NZ,ta1
  SCF
  RET
mkcand: LD A,(cop)        ; the candidate's bytes into cand; carry if this is not one to try
  LD C,A
  LD HL,cand
  LD A,(ckind)
  OR A
  JR NZ,mc1
mc0: LD A,C
  CP 0CBh
  JR Z,mcno
  CP 0DDh
  JR Z,mcno
  CP 0EDh
  JR Z,mcno
  CP 0FDh
  JR Z,mcno
  LD (HL),C
  OR A
  RET
mc1: DEC A
  JR NZ,mc2
  LD (HL),0CBh
  INC HL
  LD (HL),C
  OR A
  RET
mc2: DEC A
  JR NZ,mc3
  LD A,C
  CP 40h
  JR C,mcno
  CP 0C0h
  JR NC,mcno
  LD (HL),0EDh
  INC HL
  LD (HL),C
  OR A
  RET
mc3: DEC A
  JR NZ,mc4
  LD (HL),0DDh
  INC HL
  JR mc0
mc4: DEC A
  JR NZ,mc5
  LD (HL),0FDh
  INC HL
  JR mc0
mc5: DEC A
  JR NZ,mc6
  LD (HL),0DDh
  JR mc56
mc6: LD (HL),0FDh
mc56: LD A,C
  AND 7
  CP 6
  JR NZ,mcno
  INC HL
  LD (HL),0CBh
  INC HL
  LD (HL),C
  OR A
  RET
mcno: SCF
  RET
; match: does the line in IB fit the pattern in OB? Carry if not. The numbers found go to vals (kind, low, high)
match: LD HL,OB
  LD DE,IB
  XOR A
  LD (nval),A
mt1: LD A,(HL)
  INC HL
  OR A
  JR Z,mtend
  CP 5
  JR C,mtnum
  LD B,A
  LD A,(DE)
  CP B
  JR NZ,mtfail
  INC DE
  JR mt1
mtend: LD A,(DE)
  OR A
  RET Z
mtfail: SCF
  RET
mtnum: LD (mkind),A
  LD C,A
  XOR A
  LD (dsign),A
  LD A,C
  CP 3
  JR NZ,mn1
  LD A,(DE)
  INC DE
  CP '+'
  JR Z,mn1
  CP '-'
  JR NZ,mtfail
  LD A,1
  LD (dsign),A
mn1: CALL gnum
  JR C,mtfail
  LD A,(dsign)
  OR A
  JR Z,mn2
  XOR A
  SUB C
  LD C,A
  SBC A,A
  SUB B
  LD B,A
mn2: PUSH HL
  PUSH DE
  LD A,(nval)
  LD L,A
  ADD A,A
  ADD A,L
  LD L,A
  LD H,0
  LD DE,vals
  ADD HL,DE
  POP DE
  LD A,(mkind)
  LD (HL),A
  INC HL
  LD (HL),C
  INC HL
  LD (HL),B
  LD HL,nval
  INC (HL)
  POP HL
  JR mt1
; gnum: a hex number at DE (it must start with a digit; an H after it is allowed) into BC. Carry if there is none
gnum: LD A,(DE)
  CP '0'
  RET C
  CP '9'+1
  CCF
  RET C
  PUSH HL
  LD HL,0
gn1: LD A,(DE)
  CP '0'
  JR C,gn2
  CP '9'+1
  JR C,gn1a
  CP 'A'
  JR C,gn2
  CP 'G'
  JR NC,gn2
  SUB 7
gn1a: SUB '0'
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  ADD HL,HL
  OR L
  LD L,A
  INC DE
  JR gn1
gn2: LD A,(DE)
  CP 'H'
  JR NZ,gn3
  INC DE
gn3: LD B,H
  LD C,L
  POP HL
  OR A
  RET
; emit: store the instruction at pc and move pc past it. Carry if a relative jump is out of reach
emit: LD HL,(pc)
  LD A,(ckind)
  CP 5
  JR NC,em56
  LD DE,cand
  LD B,1
  OR A
  JR Z,em1
  LD B,2
em1: LD A,(DE)
  LD (HL),A
  INC HL
  INC DE
  DJNZ em1
  LD IX,vals
  LD A,(nval)
  OR A
  JR Z,emdone
  LD B,A
em2: LD A,(IX+0)
  CP 2
  JR NZ,em3
  LD A,(IX+1)
  LD (HL),A
  INC HL
  LD A,(IX+2)
  LD (HL),A
  INC HL
  JR em5
em3: CP 4
  JR NZ,em4
  PUSH HL                 ; a relative jump: from the byte after this one
  INC HL
  EX DE,HL
  LD L,(IX+1)
  LD H,(IX+2)
  OR A
  SBC HL,DE
  LD A,L
  RLA
  SBC A,A
  CP H
  LD A,L
  POP HL
  JR NZ,emerr
  LD (HL),A
  INC HL
  JR em5
emerr: SCF
  RET
em4: LD A,(IX+1)
  LD (HL),A
  INC HL
em5: INC IX
  INC IX
  INC IX
  DJNZ em2
emdone: LD (pc),HL
  OR A
  RET
em56: LD A,(cand)
  LD (HL),A
  INC HL
  LD (HL),0CBh
  INC HL
  LD A,(vals+1)
  LD (HL),A
  INC HL
  LD A,(cand+2)
  LD (HL),A
  INC HL
  JR emdone
; ---- the disassembler: the instruction at rdp as text in OB; rdp moves past it ----
fetch: PUSH HL
  LD HL,(rdp)
  LD A,(HL)
  INC HL
  LD (rdp),HL
  POP HL
  RET
dis: LD HL,OB
  LD (obp),HL
  XOR A
  LD (idx),A
  LD (dpre),A
ds0: CALL fetch
  CP 0DDh
  JR NZ,ds1
  LD A,1
  LD (idx),A
  JR ds0
ds1: CP 0FDh
  JR NZ,ds2
  LD A,2
  LD (idx),A
  JR ds0
ds2: CP 0EDh
  JR Z,ded
  CP 0CBh
  JP Z,dcb
  LD (op),A
  CP 76h
  LD HL,s_halt
  JR Z,dfmt
  AND 0C0h
  CP 40h
  LD HL,s_ldrs
  JR Z,dfmt
  CP 80h
  LD HL,s_alus
  JR Z,dfmt
  OR A
  LD HL,tx0
  JR Z,dsel
  LD HL,tx3
dsel: LD A,(op)           ; the group's table: by the low three bits, a way of choosing and a list of patterns
  AND 7
  LD E,A
  ADD A,A
  ADD A,E
  LD E,A
  LD D,0
  ADD HL,DE
  LD A,(HL)
  INC HL
  LD E,(HL)
  INC HL
  LD D,(HL)
  EX DE,HL
  OR A
  JR Z,dfmt
  DEC A
  JR NZ,dsy
  LD A,(op)
  RRCA
  RRCA
  RRCA
  AND 1
  JR dnth
dsy: CALL gy
dnth: OR A
  JR Z,dfmt
  LD B,A
dn1: LD A,(HL)
  INC HL
  OR A
  JR NZ,dn1
  DJNZ dn1
dfmt: CALL ofmt
  LD HL,(obp)
  LD (HL),0
  RET
ded: XOR A
  LD (idx),A
  CALL fetch
  LD (op),A
  AND 0C0h
  CP 40h
  LD HL,txe
  JR Z,dsel
  CP 80h
  JR NZ,dbad
  LD A,(op)
  AND 7
  CP 4
  JR NC,dbad
  LD B,A
  CALL gy
  SUB 4
  JR C,dbad
  ADD A,A
  ADD A,A
  ADD A,B
  LD HL,tblk
  JR dnth
dbad: LD HL,s_bad
  JR dfmt
dcb: LD A,(idx)
  OR A
  JR Z,dcb1
  LD A,(tmode)
  OR A
  JR NZ,dcb1
  CALL fetch
  LD (dsave),A
  LD A,1
  LD (dpre),A
dcb1: CALL fetch
  LD (op),A
  RLCA
  RLCA
  AND 3
  LD HL,tcb
  JR dnth
; ofmt: write out the pattern at HL. Small letters stand for the parts that depend on the opcode
ofmt: LD A,(HL)
  INC HL
  OR A
  RET Z
  PUSH HL
  CP 'a'
  JR NC,of1
  CALL oc
ofn: POP HL
  JR ofmt
of1: CP 'n'
  JR NZ,of2
  CALL on
  JR ofn
of2: CP 'w'
  JR NZ,of3
  CALL onn
  JR ofn
of3: CP 'e'
  JR NZ,of4
  CALL oe
  JR ofn
of4: CP 'h'
  JR NZ,of5
  CALL ohl
  JR ofn
of5: CP 'p'
  JR NZ,of6
  CALL gp
  CALL orp
  JR ofn
of6: CP 'q'
  JR NZ,of7
  CALL gp
  CALL orp2
  JR ofn
of7: CP 'r'
  JR NZ,of8
  CALL gy
  CALL or8
  JR ofn
of8: CP 's'
  JR NZ,of9
  LD A,(op)
  AND 7
  CALL or8
  JR ofn
of9: CP 'c'
  JR NZ,of10
  CALL gy
  LD HL,t_cc
  CALL onth
  JR ofn
of10: CP 'a'
  JR NZ,of11
  CALL gy
  LD HL,t_alu
  CALL onth
  JR ofn
of11: CP 'b'
  JR NZ,of12
  CALL gy
  ADD A,'0'
  CALL oc
  JP ofn
of12: CP 't'
  JR NZ,of13
  CALL gy
  ADD A,A
  ADD A,A
  ADD A,A
  CALL oh2
  JP ofn
of13: CALL gy             ; 'o': a rotate or shift
  LD HL,t_rot
  CALL onth
  JP ofn
onth: OR A
  JR Z,os
  LD B,A
on1: LD A,(HL)
  INC HL
  OR A
  JR NZ,on1
  DJNZ on1
os: LD A,(HL)
  OR A
  RET Z
  CALL oc
  INC HL
  JR os
oc: PUSH HL
  LD HL,(obp)
  LD (HL),A
  INC HL
  LD (obp),HL
  POP HL
  RET
gy: LD A,(op)
  RRCA
  RRCA
  RRCA
  AND 7
  RET
gp: LD A,(op)
  RRCA
  RRCA
  RRCA
  RRCA
  AND 3
  RET
oh4: LD A,H
  CALL oh2
  LD A,L
oh2: PUSH AF
  RRCA
  RRCA
  RRCA
  RRCA
  CALL ohd
  POP AF
ohd: AND 0Fh
  ADD A,90h
  DAA
  ADC A,40h
  DAA
  JP oc
on: LD A,(tmode)
  OR A
  LD A,1
  JP NZ,oc
  CALL fetch
  JP oh2
onn: LD A,(tmode)
  OR A
  LD A,2
  JP NZ,oc
  CALL fetch
  LD L,A
  CALL fetch
  LD H,A
  JP oh4
oe: LD A,(tmode)
  OR A
  LD A,4
  JP NZ,oc
  CALL fetch
  LD E,A
  RLA
  SBC A,A
  LD D,A
  LD HL,(rdp)
  ADD HL,DE
  JP oh4
ohl: LD A,(idx)
  LD HL,t_hl
  JP onth
orp: CP 2
  JR Z,ohl
  LD HL,t_rp
  JP onth
orp2: CP 3
  JR NZ,orp
  LD HL,s_af
  JP os
or8: CP 6
  JR Z,om
  LD HL,t_r8
  ADD A,L
  LD L,A
  JR NC,or1
  INC H
or1: LD A,(HL)
  JP oc
om: LD A,(idx)
  OR A
  JR NZ,om1
  LD HL,s_mhl
  JP os
om1: LD A,'('
  CALL oc
  CALL ohl
  LD A,(tmode)
  OR A
  JR Z,om2
  LD A,3
  CALL oc
  JR om4
om2: LD A,(dpre)
  OR A
  LD A,(dsave)
  JR NZ,om3
  CALL fetch
om3: OR A
  JP P,om3a
  NEG
  PUSH AF
  LD A,'-'
  CALL oc
  POP AF
  JR om3b
om3a: PUSH AF
  LD A,'+'
  CALL oc
  POP AF
om3b: CALL oh2
om4: LD A,')'
  JP oc
s_halt: DB "HALT",0
s_ldrs: DB "LD r,s",0
s_alus: DB "as",0
s_bad: DB "?",0
s_af: DB "AF",0
s_mhl: DB "(HL)",0
t_r8: DB "BCDEHL?A"
t_rp: DB "BC",0,"DE",0,"HL",0,"SP",0
t_hl: DB "HL",0,"IX",0,"IY",0
t_cc: DB "NZ",0,"Z",0,"NC",0,"C",0,"PO",0,"PE",0,"P",0,"M",0
t_alu: DB "ADD A,",0,"ADC A,",0,"SUB ",0,"SBC A,",0,"AND ",0,"XOR ",0,"OR ",0,"CP ",0
t_rot: DB "RLC",0,"RRC",0,"RL",0,"RR",0,"SLA",0,"SRA",0,"SLL",0,"SRL",0
tx0: DB 2
  DW t00
  DB 1
  DW t01
  DB 2
  DW t02
  DB 1
  DW t03
  DB 0
  DW s_incr
  DB 0
  DW s_decr
  DB 0
  DW s_ldrn
  DB 2
  DW t07
tx3: DB 0
  DW s_retc
  DB 2
  DW t31
  DB 0
  DW s_jpc
  DB 2
  DW t33
  DB 0
  DW s_callc
  DB 2
  DW t35
  DB 0
  DW s_alun
  DB 0
  DW s_rst
txe: DB 0
  DW s_in
  DB 0
  DW s_out
  DB 1
  DW te2
  DB 1
  DW te3
  DB 0
  DW s_neg
  DB 2
  DW te5
  DB 2
  DW te6
  DB 2
  DW te7
t00: DB "NOP",0,"EX AF,AF'",0,"DJNZ e",0,"JR e",0,"JR NZ,e",0,"JR Z,e",0,"JR NC,e",0,"JR C,e",0
t01: DB "LD p,w",0,"ADD h,p",0
t02: DB "LD (BC),A",0,"LD A,(BC)",0,"LD (DE),A",0,"LD A,(DE)",0,"LD (w),h",0,"LD h,(w)",0,"LD (w),A",0,"LD A,(w)",0
t03: DB "INC p",0,"DEC p",0
s_incr: DB "INC r",0
s_decr: DB "DEC r",0
s_ldrn: DB "LD r,n",0
t07: DB "RLCA",0,"RRCA",0,"RLA",0,"RRA",0,"DAA",0,"CPL",0,"SCF",0,"CCF",0
s_retc: DB "RET c",0
t31: DB "POP q",0,"RET",0,"POP q",0,"EXX",0,"POP q",0,"JP (h)",0,"POP q",0,"LD SP,h",0
s_jpc: DB "JP c,w",0
t33: DB "JP w",0,"?",0,"OUT (n),A",0,"IN A,(n)",0,"EX (SP),h",0,"EX DE,HL",0,"DI",0,"EI",0
s_callc: DB "CALL c,w",0
t35: DB "PUSH q",0,"CALL w",0,"PUSH q",0,"?",0,"PUSH q",0,"?",0,"PUSH q",0,"?",0
s_alun: DB "an",0
s_rst: DB "RST t",0
s_in: DB "IN r,(C)",0
s_out: DB "OUT (C),r",0
te2: DB "SBC HL,p",0,"ADC HL,p",0
te3: DB "LD (w),p",0,"LD p,(w)",0
s_neg: DB "NEG",0
te5: DB "RETN",0,"RETI",0,"?",0,"?",0,"?",0,"?",0,"?",0,"?",0
te6: DB "IM 0",0,"?",0,"IM 1",0,"IM 2",0,"?",0,"?",0,"?",0,"?",0
te7: DB "LD I,A",0,"LD R,A",0,"LD A,I",0,"LD A,R",0,"RRD",0,"RLD",0,"?",0,"?",0
tblk: DB "LDI",0,"CPI",0,"INI",0,"OUTI",0,"LDD",0,"CPD",0,"IND",0,"OUTD",0,"LDIR",0,"CPIR",0,"INIR",0,"OTIR",0,"LDDR",0,"CPDR",0,"INDR",0,"OTDR",0
tcb: DB "o s",0,"BIT b,s",0,"RES b,s",0,"SET b,s",0
t_hello: DB "Z80 assembler.  L addr list, A addr assemble, G addr run, Q leave.  ? help",13,10,0
t_help: DB "L 7000       list 20 instructions (L alone carries on)",13,10
  DB "A 7000       type instructions; an empty line ends",13,10
  DB "G 7000       call the code (end it with RET)",13,10
  DB "Numbers are hex and must start with a digit: LD A,0FF  JP 7000  RST 38",13,10
  DB "Free memory for your code: 7000 to AFFF",13,10,0
t_err: DB "?",13,10,0
