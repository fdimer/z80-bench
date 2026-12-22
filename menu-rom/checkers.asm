; ---------------- checkers (English draughts) ----------------
; You are White, at the bottom, and move first. Jumps must be taken, and a piece that can jump again goes on jumping.
; The board is a 0x88 array: square = rank x 16 + file. 1 White man, 2 White king, 9 Black man, 10 Black king.
BD  EQU 0A000h
ML  EQU 0A300h          ; move lists, three bytes a move: from, to, the square jumped over (FFh for a plain move)
US  EQU 0A800h          ; undo stack
FR  EQU 0A900h          ; search frames

  ORG 6000h
  JP kstart
side: DB 0              ; 0 White to move, 8 Black
must: DB 80h            ; the piece that has to go on jumping, 80h if none
level: DB 5
gmode: DB 0
anyj: DB 0
mlp: DW ML
usp: DW US
esc: DW 0
bestmv: DB 0,0,0
dirs: DB 15,17,-15,-17
pch: DB ".wW??????bB"

kstart:
newgame: LD HL,BD
ng0: LD (HL),0
  INC L
  JP P,ng0
  LD L,0
ng1: LD A,L
  AND 88h
  JR NZ,ng3
  LD A,L                  ; dark squares: rank + file even
  RRCA
  RRCA
  RRCA
  RRCA
  XOR L
  AND 1
  JR NZ,ng3
  LD A,L
  AND 70h
  CP 30h
  JR NC,ng2
  LD (HL),1
  JR ng3
ng2: CP 50h
  JR C,ng3
  LD (HL),9
ng3: INC L
  JP P,ng1
  XOR A
  LD (side),A
  LD A,80h
  LD (must),A
  CALL cls
turn: LD SP,STACK
  CALL draw
  LD HL,ML
  LD (mlp),HL
  LD HL,US
  LD (usp),HL
  CALL gen
  LD HL,(mlp)
  LD DE,ML
  OR A
  SBC HL,DE
  JR NZ,tn1
  LD HL,m_iwin            ; the side to move has no move: it loses
  LD A,(side)
  OR A
  JR Z,tn0
  LD HL,m_youwin
tn0: CALL msg
  CALL conin
  CP 0FFh
  JP Z,progmenu
  JP newgame
tn1: LD A,(side)
  OR A
  JP NZ,cmove
  LD HL,m_blank
  LD A,(anyj)
  OR A
  JR Z,tn2
  LD HL,m_jump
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
  JR NZ,tn4
  INC HL
  LD A,(HL)
  SUB '0'
  JP Z,turn
  CP 9
  JP NC,turn
  LD (level),A
  JP turn
tn4: CALL sqin
  JP C,turn
  LD D,A
  CALL sqin
  JP C,turn
  LD E,A
  LD IX,ML
tn5: LD HL,(mlp)
  PUSH IX
  POP BC
  LD A,L
  CP C
  JR NZ,tn6
  LD A,H
  CP B
  JR Z,tnbad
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
tn8: CALL make
  JP turn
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
  LD HL,ML
  LD (mlp),HL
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
  LD C,70h
dw1: LD A,B
  ADD A,'0'
  CALL conout
  LD A,' '
  CALL conout
  CALL conout
  LD D,8
  LD H,BD>>8
  LD L,C
dw2: LD A,L               ; light squares are left blank
  RRCA
  RRCA
  RRCA
  RRCA
  XOR L
  AND 1
  LD A,' '
  JR NZ,dw4
  LD A,(HL)
  PUSH HL
  LD HL,pch
  ADD A,L
  LD L,A
  JR NC,dw3
  INC H
dw3: LD A,(HL)
  POP HL
dw4: CALL conout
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
; gen: the moves of the side to move, added at mlp: the jumps if there are any, otherwise the plain moves
gen: XOR A
  LD (anyj),A
  INC A
  CALL genp
  LD A,(anyj)
  OR A
  RET NZ
  XOR A
genp: LD (gmode),A
  LD E,0
gp1: LD A,E
  AND 88h
  JR NZ,gpn
  LD A,(must)
  CP 80h
  JR Z,gp2
  CP E
  JR NZ,gpn
gp2: LD H,BD>>8
  LD L,E
  LD A,(HL)
  OR A
  JR Z,gpn
  LD B,A
  LD A,(side)
  XOR B
  CP 3
  JR NC,gpn
  LD IX,dirs
  LD B,4
  CP 2
  JR Z,gp3
  LD B,2
  LD A,(side)
  OR A
  JR Z,gp3
  LD IX,dirs+2
gp3: LD A,E
  ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,gp6
  LD A,(HL)
  OR A
  JR NZ,gp4
  LD A,(gmode)
  OR A
  JR NZ,gp6
  LD C,0FFh
  CALL addm
  JR gp6
gp4: LD C,A
  LD A,(gmode)
  OR A
  JR Z,gp6
  LD A,(side)
  XOR C
  AND 8
  JR Z,gp6
  LD C,L
  LD A,L
  ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,gp6
  LD A,(HL)
  OR A
  JR NZ,gp6
  CALL addm
  LD A,1
  LD (anyj),A
gp6: INC IX
  DJNZ gp3
gpn: INC E
  JP P,gp1
  RET
; canjump: NZ if the piece on square E has a jump
canjump: PUSH IX
  LD H,BD>>8
  LD L,E
  LD C,(HL)
  LD IX,dirs
  LD B,4
  LD A,C
  AND 7
  CP 2
  JR Z,cj1
  LD B,2
  BIT 3,C
  JR Z,cj1
  LD IX,dirs+2
cj1: LD A,E
  ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,cj3
  LD A,(HL)
  OR A
  JR Z,cj3
  XOR C
  AND 8
  JR Z,cj3
  LD A,L
  ADD A,(IX+0)
  LD L,A
  AND 88h
  JR NZ,cj3
  LD A,(HL)
  OR A
  JR NZ,cj3
  POP IX
  OR 1
  RET
cj3: INC IX
  DJNZ cj1
  POP IX
  XOR A
  RET
; make: play the move at IX. The same side moves again if the piece can go on jumping
make: LD DE,(usp)
  LD A,(side)
  LD (DE),A
  INC DE
  LD A,(must)
  LD (DE),A
  INC DE
  LD H,BD>>8
  LD L,(IX+0)
  LD B,(HL)
  LD (HL),0
  LD A,B
  LD (DE),A
  INC DE
  LD C,0
  LD A,(IX+2)
  CP 0FFh
  JR Z,mk1
  LD L,A
  LD C,(HL)
  LD (HL),0
mk1: LD A,C
  LD (DE),A
  INC DE
  LD (usp),DE
  LD L,(IX+1)
  LD (HL),B
  LD D,0
  LD A,B
  AND 7
  CP 1
  JR NZ,mk3
  LD A,L
  AND 70h
  BIT 3,B
  JR NZ,mk2
  CP 70h
  JR NZ,mk3
  JR mkp
mk2: OR A
  JR NZ,mk3
mkp: INC B                ; crowned: the move ends here
  LD (HL),B
  LD D,1
mk3: LD A,80h
  LD (must),A
  LD A,C
  OR A
  JR Z,mksw
  LD A,D
  OR A
  JR NZ,mksw
  LD E,L
  CALL canjump
  JR Z,mksw
  LD A,E
  LD (must),A
  RET
mksw: LD A,(side)
  XOR 8
  LD (side),A
  RET
unmake: LD DE,(usp)
  DEC DE
  LD A,(DE)
  LD C,A
  DEC DE
  LD A,(DE)
  LD B,A
  DEC DE
  LD A,(DE)
  LD (must),A
  DEC DE
  LD A,(DE)
  LD (side),A
  LD (usp),DE
  LD H,BD>>8
  LD L,(IX+1)
  LD (HL),0
  LD L,(IX+0)
  LD (HL),B
  LD A,(IX+2)
  CP 0FFh
  RET Z
  LD L,A
  LD (HL),C
  RET
neg: XOR A
  SUB L
  LD L,A
  SBC A,A
  SUB H
  LD H,A
  RET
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
; search: alpha-beta. Frame at IY: alpha (0,1), beta (2,3), depth (4). HL = the score for the side to move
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
  LD DE,(mlp)
  LD A,L
  CP E
  JR NZ,s1
  LD A,H
  CP D
  JR NZ,s1
  POP HL                  ; no move: lost, and worse the sooner
  LD L,(IY+4)
  LD H,0
  LD DE,-30000
  EX DE,HL
  OR A
  SBC HL,DE
  RET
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
  LD A,(side)
  PUSH AF
  CALL make
  POP AF
  LD B,A
  LD A,(side)
  CP B
  JR Z,ssame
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
  JR sjoin
ssame: LD A,(IY+0)        ; the same side goes on: same window, same depth, no change of sign
  LD (IY+8),A
  LD A,(IY+1)
  LD (IY+9),A
  LD A,(IY+2)
  LD (IY+10),A
  LD A,(IY+3)
  LD (IY+11),A
  LD A,(IY+4)
  LD (IY+12),A
  LD DE,8
  ADD IY,DE
  CALL search
  LD DE,-8
  ADD IY,DE
sjoin: POP IX
  PUSH HL
  CALL unmake
  POP HL
  LD E,(IY+0)
  LD D,(IY+1)
  CALL sgt
  JP NC,s1
  LD (IY+0),L
  LD (IY+1),H
  PUSH IY
  POP BC
  LD A,C
  OR A
  JR NZ,s3
  LD A,(IX+0)
  LD (bestmv),A
  LD A,(IX+1)
  LD (bestmv+1),A
  LD A,(IX+2)
  LD (bestmv+2),A
s3: EX DE,HL
  LD L,(IY+2)
  LD H,(IY+3)
  CALL sgt
  JP C,s1
sdone: POP HL
  LD (mlp),HL
  LD L,(IY+0)
  LD H,(IY+1)
  RET
; eval: men 100 and a little for each rank advanced, kings 160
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
  AND 7
  CP 2
  LD DE,160
  JR Z,ev2
  LD A,L
  RRCA
  RRCA
  AND 1Ch
  BIT 3,C
  JR Z,ev1a
  LD B,A
  LD A,1Ch
  SUB B
ev1a: ADD A,100
  LD E,A
  LD D,0
ev2: EX DE,HL
  BIT 3,C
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
m_title: DB "Checkers     you are w (kings W), I am b (kings B)",13,10,10,0
m_files: DB 10,"   a b c d e f g h",13,10,0
m_prompt: DB "Move (like c3d4; a jump like c3e5), N new, L1-L8 level, Q quit: ","            ",8,8,8,8,8,8,8,8,8,8,8,8,0
m_blank: DB "                      ",0
m_jump: DB "You must jump.        ",0
m_think: DB "Thinking...           ",0
m_youwin: DB "You win. Any key.     ",0
m_iwin: DB "I win. Any key.       ",0
m_mine: DB "My move: ",0
