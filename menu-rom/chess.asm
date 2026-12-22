; ---------------- chess ----------------
; You are White. Full rules: castling, en passant, promotion (to a queen), check, mate and stalemate.
; The board is a 0x88 array: square = rank x 16 + file. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; + 8 for Black.
BD  EQU 0A000h          ; the board
CM  EQU 0A100h          ; per square: the castling rights that survive a move from or to it
CT  EQU 0A200h          ; per square: how central it is
ML  EQU 0A300h          ; move lists, three bytes a move: from, to, kind
US  EQU 0A800h          ; undo stack
FR  EQU 0A900h          ; search frames, eight bytes a ply

  ORG 6000h
  JP cstart
side: DB 0              ; 0 White to move, 8 Black
castle: DB 0            ; bit 0 White king side, 1 White queen side, 2 Black king side, 3 Black queen side
ep: DB 80h              ; en passant square, 80h none
wk: DB 0
bk: DB 0
level: DB 3
rootd: DB 0
mlp: DW ML
usp: DW US
esc: DW 0
bestmv: DB 0,0,0
cnt: DW 0,0
koffs: DB 1,-1,16,-16,15,-15,17,-17
noffs: DB 33,31,18,14,-33,-31,-18,-14
pval: DW 0,100,300,310,500,900,0
back: DB 4,2,3,5,6,3,2,4
pch: DB ".PNBRQK?.pnbrqk?"

cstart: LD HL,CM
ci0: LD (HL),0Fh
  INC L
  JP P,ci0
  LD A,0Dh
  LD (CM),A
  LD A,0Eh
  LD (CM+7),A
  LD A,0Ch
  LD (CM+4),A
  LD A,07h
  LD (CM+70h),A
  LD A,0Bh
  LD (CM+77h),A
  LD A,03h
  LD (CM+74h),A
  LD HL,CT
ci1: LD A,L
  AND 7
  CALL cval
  LD B,A
  LD A,L
  RRCA
  RRCA
  RRCA
  RRCA
  AND 7
  CALL cval
  ADD A,B
  LD (HL),A
  INC L
  JP P,ci1
newgame: LD HL,BD
ng0: LD (HL),0
  INC L
  JP P,ng0
  LD DE,back
  LD L,0
ng1: LD A,(DE)
  LD (HL),A               ; rank 1
  OR 8
  LD C,A
  LD A,L
  OR 70h
  LD L,A
  LD (HL),C               ; rank 8
  AND 07h
  OR 10h
  LD L,A
  LD (HL),1               ; rank 2
  AND 07h
  OR 60h
  LD L,A
  LD (HL),9               ; rank 7
  AND 07h
  LD L,A
  INC L
  INC DE
  LD A,L
  CP 8
  JR NZ,ng1
  XOR A
  LD (side),A
  LD A,0Fh
  LD (castle),A
  LD A,80h
  LD (ep),A
  LD A,04h
  LD (wk),A
  LD A,74h
  LD (bk),A
  CALL cls
turn: LD SP,STACK
  CALL draw
  LD HL,ML
  LD (mlp),HL
  LD HL,US
  LD (usp),HL
  CALL anylegal
  JR NZ,tn1
  CALL incheck            ; no move: mate or stalemate
  LD HL,m_stale
  JR Z,tn0
  LD HL,m_mate
tn0: CALL msg
  CALL conin
  CP 0FFh
  JP Z,progmenu
  JP newgame
tn1: LD A,(side)
  OR A
  JP NZ,cmove
  CALL incheck
  LD HL,m_blank
  JR Z,tn2
  LD HL,m_check
tn2: CALL msg
  LD HL,1300h
  CALL gotoxy
  LD HL,m_prompt
  CALL puts
  CALL getline
  CALL skipsp
  LD A,(HL)
  CALL upc
  CP 'N'
  JP Z,newgame
  CP 'Q'
  JP Z,progmenu
  CP 'L'
  JR NZ,tn3
  INC HL
  LD A,(HL)
  SUB '0'
  JR Z,turn
  CP 5
  JR NC,turn
  LD (level),A
  JR turn
tn3: CP 'P'
  JR NZ,tn4
  INC HL                  ; P n: count the positions n moves deep (a check of the move generator)
  LD A,(HL)
  SUB '0'
  PUSH AF
  LD HL,0
  LD (cnt),HL
  LD (cnt+2),HL
  POP AF
  CALL perft
  LD HL,1500h
  CALL gotoxy
  LD HL,(cnt+2)
  CALL puthex16
  LD HL,(cnt)
  CALL puthex16
  CALL conin
  JP turn
tn4: CALL sqin            ; a move: two squares
  JP C,turn
  LD D,A
  CALL sqin
  JP C,turn
  LD E,A                  ; D = from, E = to
  PUSH DE
  CALL gen
  POP DE
  LD IX,ML
tn5: LD HL,(mlp)
  PUSH IX
  POP BC
  LD A,L
  CP C
  JR NZ,tn6
  LD A,H
  CP B
  JP Z,tnbad
tn6: LD A,(IX+0)
  CP D
  JR NZ,tn7
  LD A,(IX+1)
  CP E
  JR Z,tn8
tn7: INC IX
  INC IX
  INC IX
  JR tn5
tn8: CALL mkl
  JP Z,turn               ; done: Black to move
  CALL unmake
tnbad: CALL beep
  JP turn
cmove: LD HL,m_think
  CALL msg
  LD IY,FR
  LD HL,-32000
  LD (IY+0),L
  LD (IY+1),H
  LD HL,32000
  LD (IY+2),L
  LD (IY+3),H
  LD A,(level)
  LD (IY+4),A
  LD (rootd),A
  CALL search
  LD IX,bestmv
  CALL make
  LD HL,1500h
  CALL gotoxy
  LD HL,m_mine
  CALL puts
  LD A,(bestmv)
  CALL sqout
  LD A,(bestmv+1)
  CALL sqout
  LD A,' '
  CALL conout
  JP turn
; sqin: a square such as e2 at HL into A; carry set if it is not one
sqin: LD A,(HL)
  CALL upc
  SUB 'A'
  RET C
  CP 8
  CCF
  RET C
  LD B,A
  INC HL
  LD A,(HL)
  SUB '1'
  RET C
  CP 8
  CCF
  RET C
  INC HL
  RLCA
  RLCA
  RLCA
  RLCA
  OR B
  RET
sqout: PUSH AF
  AND 7
  ADD A,'a'
  CALL conout
  POP AF
  RRCA
  RRCA
  RRCA
  RRCA
  AND 7
  ADD A,'1'
  JP conout
msg: PUSH HL
  LD HL,1200h
  CALL gotoxy
  POP HL
  JP puts
draw: LD HL,0
  CALL gotoxy
  LD HL,m_title
  CALL puts
  LD B,8
  LD C,70h                ; rank 8 first
dw1: LD A,B
  ADD A,'0'
  CALL conout
  LD A,' '
  CALL conout
  CALL conout
  LD D,8
  LD H,BD>>8
  LD L,C
dw2: LD A,(HL)
  PUSH HL
  LD HL,pch
  ADD A,L
  LD L,A
  JR NC,dw3
  INC H
dw3: LD A,(HL)
  POP HL
  CALL conout
  LD A,' '
  CALL conout
  INC L
  DEC D
  JR NZ,dw2
  CALL crlf
  LD A,C
  SUB 10h
  LD C,A
  DJNZ dw1
  LD HL,m_files
  JP puts
cval: CP 4
  JR C,cv1
  CPL
  AND 7
cv1: ADD A,A
  RET
; incheck: NZ if the side to move is in check
incheck: LD A,(side)
  XOR 8
  LD D,A
  LD A,(side)
  OR A
  LD A,(wk)
  JR Z,ick1
  LD A,(bk)
ick1: LD E,A
; attk: NZ if square E is attacked by colour D
attk: LD H,BD>>8
  LD A,D
  OR 1
  LD C,A
  LD A,D
  OR A
  LD A,E
  JR NZ,at1
  SUB 15
  CALL atsq
  JR Z,atyes
  LD A,E
  SUB 17
  CALL atsq
  JR Z,atyes
  JR at2
at1: ADD A,15
  CALL atsq
  JR Z,atyes
  LD A,E
  ADD A,17
  CALL atsq
  JR Z,atyes
at2: INC C
  LD IX,noffs
  LD B,8
at3: LD A,E
  ADD A,(IX+0)
  CALL atsq
  JR Z,atyes
  INC IX
  DJNZ at3
  LD A,C
  ADD A,4
  LD C,A
  LD IX,koffs
  LD B,8
at4: LD A,E
  ADD A,(IX+0)
  CALL atsq
  JR Z,atyes
  INC IX
  DJNZ at4
  LD IX,koffs
  LD B,8
at5: LD A,E
at6: ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,at8
  LD A,(HL)
  OR A
  JR NZ,at7
  LD A,L
  JR at6
at7: XOR D
  CP 5
  JR Z,atyes
  LD C,A
  LD A,B
  CP 5
  LD A,C
  JR C,atdg
  CP 4
  JR Z,atyes
  JR at8
atdg: CP 3
  JR Z,atyes
at8: INC IX
  DJNZ at5
  XOR A
  RET
atyes: OR 1
  RET
atsq: LD L,A
  AND 88h
  RET NZ
  LD A,(HL)
  CP C
  RET
; gen: every move of the side to move, legal or not, added at mlp
addm: PUSH HL
  LD A,L
  LD HL,(mlp)
  LD (HL),E
  INC HL
  LD (HL),A
  INC HL
  LD (HL),C
  INC HL
  LD (mlp),HL
  POP HL
  RET
gen: LD E,0
g1: LD A,E
  AND 88h
  JR NZ,gnext
  LD H,BD>>8
  LD L,E
  LD A,(HL)
  OR A
  JR Z,gnext
  LD B,A
  LD A,(side)
  XOR B
  CP 7
  JR NC,gnext
  DEC A
  JP Z,gpawn
  DEC A
  JR Z,gknight
  CP 4
  JR Z,gking
  LD IX,koffs             ; bishop 1, rook 2, queen 3
  LD B,8
  CP 3
  JR Z,gs0
  LD B,4
  CP 2
  JR Z,gs0
  LD IX,koffs+4
gs0: LD A,E
gs1: ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,gs3
  LD A,(HL)
  OR A
  JR NZ,gs2
  LD C,0
  CALL addm
  LD A,L
  JR gs1
gs2: LD C,A
  LD A,(side)
  XOR C
  AND 8
  JR Z,gs3
  LD C,0
  CALL addm
gs3: INC IX
  DJNZ gs0
gnext: INC E
  JP P,g1
  RET
gknight: LD IX,noffs
  JR gk0
gking: CALL gcastle
  LD IX,koffs
gk0: LD B,8
gk1: LD A,E
  ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,gk2
  LD A,(HL)
  OR A
  JR Z,gk1a
  LD C,A
  LD A,(side)
  XOR C
  AND 8
  JR Z,gk2
gk1a: LD C,0
  CALL addm
gk2: INC IX
  DJNZ gk1
  JR gnext
gcastle: LD A,(side)
  OR A
  LD A,(castle)
  JR Z,gc0
  RRCA
  RRCA
gc0: AND 3
  RET Z
  LD B,A
  PUSH DE
  PUSH BC
  LD A,(side)
  XOR 8
  LD D,A
  CALL attk
  POP BC
  POP DE
  RET NZ
  BIT 0,B
  JR Z,gc2
  LD H,BD>>8
  LD L,E
  INC L
  LD A,(HL)
  OR A
  JR NZ,gc2
  INC L
  LD A,(HL)
  OR A
  JR NZ,gc2
  PUSH DE
  PUSH BC
  INC E
  LD A,(side)
  XOR 8
  LD D,A
  CALL attk
  POP BC
  POP DE
  JR NZ,gc2
  LD H,BD>>8
  LD L,E
  INC L
  INC L
  LD C,2
  CALL addm
gc2: BIT 1,B
  RET Z
  LD H,BD>>8
  LD L,E
  DEC L
  LD A,(HL)
  OR A
  RET NZ
  DEC L
  LD A,(HL)
  OR A
  RET NZ
  DEC L
  LD A,(HL)
  OR A
  RET NZ
  PUSH DE
  PUSH BC
  DEC E
  LD A,(side)
  XOR 8
  LD D,A
  CALL attk
  POP BC
  POP DE
  RET NZ
  LD H,BD>>8
  LD L,E
  DEC L
  DEC L
  LD C,3
  JP addm
gpawn: LD A,(side)
  OR A
  JR NZ,gpb
  LD A,E
  ADD A,16
  LD L,A
  LD A,(HL)
  OR A
  JR NZ,gpw2
  CALL gpadd
  LD A,E
  AND 70h
  CP 10h
  JR NZ,gpw2
  LD A,L
  ADD A,16
  LD L,A
  LD A,(HL)
  OR A
  JR NZ,gpw2
  LD C,5
  CALL addm
gpw2: LD A,E
  ADD A,15
  CALL gpcap
  LD A,E
  ADD A,17
  CALL gpcap
  JP gnext
gpb: LD A,E
  SUB 16
  LD L,A
  LD A,(HL)
  OR A
  JR NZ,gpb2
  CALL gpadd
  LD A,E
  AND 70h
  CP 60h
  JR NZ,gpb2
  LD A,L
  SUB 16
  LD L,A
  LD A,(HL)
  OR A
  JR NZ,gpb2
  LD C,5
  CALL addm
gpb2: LD A,E
  SUB 15
  CALL gpcap
  LD A,E
  SUB 17
  CALL gpcap
  JP gnext
gpadd: LD C,0
  LD A,L
  AND 70h
  JR Z,gpa1
  CP 70h
  JR NZ,gpa2
gpa1: LD C,4
gpa2: JP addm
gpcap: LD L,A
  AND 88h
  RET NZ
  LD A,(ep)
  CP L
  JR NZ,gpc1
  LD C,1
  JP addm
gpc1: LD A,(HL)
  OR A
  RET Z
  LD C,A
  LD A,(side)
  XOR C
  AND 8
  RET Z
  JP gpadd
; make: play the move at IX. unmake: take it back
make: LD HL,(usp)
  LD A,(castle)
  LD (HL),A
  INC HL
  LD A,(ep)
  LD (HL),A
  INC HL
  PUSH HL
  LD H,BD>>8
  LD L,(IX+0)
  LD B,(HL)
  LD (HL),0
  LD E,L
  LD L,(IX+1)
  LD C,(HL)
  LD (HL),B
  LD D,L
  PUSH HL
  LD H,CM>>8
  LD L,E
  LD A,(castle)
  AND (HL)
  LD L,D
  AND (HL)
  LD (castle),A
  POP HL
  LD A,80h
  LD (ep),A
  LD A,B
  AND 7
  CP 6
  JR NZ,mk1
  LD A,(side)
  OR A
  LD A,D
  JR NZ,mk0
  LD (wk),A
  JR mk1
mk0: LD (bk),A
mk1: LD A,(IX+2)
  OR A
  JR Z,mkdone
  DEC A
  JR NZ,mk2
  LD A,(side)
  OR A
  LD A,D
  JR NZ,mke1
  SUB 16
  JR mke2
mke1: ADD A,16
mke2: LD L,A
  LD C,(HL)
  LD (HL),0
  JR mkdone
mk2: DEC A
  JR NZ,mk3
  LD L,E
  INC L
  INC L
  INC L
  LD A,(HL)
  LD (HL),0
  DEC L
  DEC L
  LD (HL),A
  JR mkdone
mk3: DEC A
  JR NZ,mk4
  LD L,E
  DEC L
  DEC L
  DEC L
  DEC L
  LD A,(HL)
  LD (HL),0
  INC L
  INC L
  INC L
  LD (HL),A
  JR mkdone
mk4: DEC A
  JR NZ,mk5
  LD L,D
  LD A,B
  AND 8
  OR 5
  LD (HL),A
  JR mkdone
mk5: LD A,E
  ADD A,D
  SRL A
  LD (ep),A
mkdone: POP HL
  LD (HL),C
  INC HL
  LD (usp),HL
  LD A,(side)
  XOR 8
  LD (side),A
  RET
unmake: LD A,(side)
  XOR 8
  LD (side),A
  LD HL,(usp)
  DEC HL
  LD C,(HL)
  DEC HL
  LD A,(HL)
  LD (ep),A
  DEC HL
  LD A,(HL)
  LD (castle),A
  LD (usp),HL
  LD H,BD>>8
  LD L,(IX+1)
  LD B,(HL)
  LD D,L
  LD E,(IX+0)
  LD A,(IX+2)
  CP 4
  JR NZ,um1
  LD A,B
  AND 8
  OR 1
  LD B,A
um1: LD (HL),C
  LD L,E
  LD (HL),B
  LD A,B
  AND 7
  CP 6
  JR NZ,um2
  LD A,(side)
  OR A
  LD A,E
  JR NZ,um1b
  LD (wk),A
  JR um2
um1b: LD (bk),A
um2: LD A,(IX+2)
  DEC A
  JR NZ,um3
  LD L,D
  LD (HL),0
  LD A,(side)
  OR A
  LD A,D
  JR NZ,ume1
  SUB 16
  JR ume2
ume1: ADD A,16
ume2: LD L,A
  LD (HL),C
  RET
um3: DEC A
  JR NZ,um4
  LD L,E
  INC L
  LD A,(HL)
  LD (HL),0
  INC L
  INC L
  LD (HL),A
  RET
um4: DEC A
  RET NZ
  LD L,E
  DEC L
  LD A,(HL)
  LD (HL),0
  DEC L
  DEC L
  DEC L
  LD (HL),A
  RET
; mkl: play the move at IX; NZ if it leaves the mover's own king attacked (the move stays played either way)
mkl: CALL make
  LD A,(side)
  LD D,A
  OR A
  LD A,(wk)
  JR NZ,ml1
  LD A,(bk)
ml1: LD E,A
  PUSH IX
  CALL attk
  POP IX
  RET
; anylegal: NZ if the side to move has a legal move
anylegal: LD HL,ML
  LD (mlp),HL
  CALL gen
  LD IX,ML
al1: LD HL,(mlp)
  PUSH IX
  POP BC
  LD A,L
  CP C
  JR NZ,al2
  LD A,H
  CP B
  RET Z
al2: CALL mkl
  PUSH AF
  CALL unmake
  POP AF
  JR Z,al3
  INC IX
  INC IX
  INC IX
  JR al1
al3: OR 1
  RET
perft: OR A
  JR NZ,pf1
  LD HL,(cnt)
  INC HL
  LD (cnt),HL
  LD A,H
  OR L
  RET NZ
  LD HL,(cnt+2)
  INC HL
  LD (cnt+2),HL
  RET
pf1: LD B,A
  LD HL,(mlp)
  PUSH HL
  PUSH BC
  CALL gen
  POP BC
  POP HL
  PUSH HL
pf2: LD DE,(mlp)
  LD A,L
  CP E
  JR NZ,pf3
  LD A,H
  CP D
  JR Z,pf9
pf3: PUSH HL
  PUSH BC
  PUSH HL
  POP IX
  CALL mkl
  JR NZ,pf4
  POP BC
  PUSH BC
  LD A,B
  DEC A
  PUSH IX
  CALL perft
  POP IX
pf4: CALL unmake
  POP BC
  POP HL
  INC HL
  INC HL
  INC HL
  JR pf2
pf9: POP HL
  LD (mlp),HL
  RET
neg: XOR A
  SUB L
  LD L,A
  SBC A,A
  SUB H
  LD H,A
  RET
; sgt: carry set if HL > DE, as signed numbers
sgt: PUSH HL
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
; search: alpha-beta. The frame at IY holds alpha (0,1), beta (2,3) and the depth (4). HL = the score for the side to move
search: LD A,(IY+4)
  OR A
  JP Z,eval
  LD HL,(mlp)
  PUSH HL
  CALL gen
  POP HL
  PUSH HL
  LD (IY+5),L
  LD (IY+6),H
  LD (IY+7),0
s1: LD L,(IY+5)
  LD H,(IY+6)
  LD DE,(mlp)
  LD A,L
  CP E
  JR NZ,s2
  LD A,H
  CP D
  JP Z,sdone
s2: PUSH HL
  POP IX
  INC HL
  INC HL
  INC HL
  LD (IY+5),L
  LD (IY+6),H
  PUSH IX
  CALL mkl
  JP NZ,sill
  LD (IY+7),1
  LD L,(IY+2)
  LD H,(IY+3)
  CALL neg
  LD (IY+8),L
  LD (IY+9),H
  LD L,(IY+0)
  LD H,(IY+1)
  CALL neg
  LD (IY+10),L
  LD (IY+11),H
  LD A,(IY+4)
  DEC A
  LD (IY+12),A
  LD DE,8
  ADD IY,DE
  CALL search
  LD DE,-8
  ADD IY,DE
  CALL neg
  POP IX
  PUSH HL
  CALL unmake
  POP HL
  LD E,(IY+0)
  LD D,(IY+1)
  CALL sgt
  JR NC,s1
  LD (IY+0),L
  LD (IY+1),H
  LD A,(rootd)
  CP (IY+4)
  JR NZ,s3
  LD A,(IX+0)
  LD (bestmv),A
  LD A,(IX+1)
  LD (bestmv+1),A
  LD A,(IX+2)
  LD (bestmv+2),A
s3: EX DE,HL              ; DE = alpha
  LD L,(IY+2)
  LD H,(IY+3)
  CALL sgt                ; beta > alpha: carry on
  JP C,s1
  JR sdone
sill: POP IX
  CALL unmake
  JP s1
sdone: POP HL
  LD (mlp),HL
  LD A,(IY+7)
  OR A
  JR NZ,sret
  CALL incheck
  LD HL,0
  RET Z
  LD A,(IY+4)             ; mated: worse the sooner it happens
  LD L,A
  LD H,0
  LD DE,-30000
  EX DE,HL
  OR A
  SBC HL,DE
  RET
sret: LD L,(IY+0)
  LD H,(IY+1)
  RET
; eval: material and how central the pieces stand, from the side to move's point of view
eval: LD HL,0
  LD (esc),HL
  LD L,0
ev1: LD H,BD>>8
  LD A,L
  AND 88h
  JR NZ,ev4
  LD A,(HL)
  OR A
  JR Z,ev4
  LD C,A
  PUSH HL
  LD H,CT>>8
  LD E,(HL)
  LD D,0
  AND 7
  LD B,A
  ADD A,A
  LD L,A
  LD H,0
  PUSH DE
  LD DE,pval
  ADD HL,DE
  POP DE
  LD A,(HL)
  INC HL
  LD H,(HL)
  LD L,A
  LD A,B
  CP 6
  JR Z,ev1k
  ADD HL,DE
  JR ev2
ev1k: OR A
  SBC HL,DE
ev2: BIT 3,C
  JR Z,ev3
  CALL neg
ev3: LD DE,(esc)
  ADD HL,DE
  LD (esc),HL
  POP HL
ev4: INC L
  JP P,ev1
  LD HL,(esc)
  LD A,(side)
  OR A
  RET Z
  JP neg
m_title: DB "Chess     you are White",13,10,10,0
m_files: DB 10,"   a b c d e f g h",13,10,0
m_prompt: DB "Move (like e2e4), N new game, L1-L4 level, Q quit: ","            ",8,8,8,8,8,8,8,8,8,8,8,8,0
m_blank: DB "                    ",0
m_check: DB "Check.              ",0
m_think: DB "Thinking...         ",0
m_mate: DB "Checkmate. Any key. ",0
m_stale: DB "Stalemate. Any key. ",0
m_mine: DB "My move: ",0
