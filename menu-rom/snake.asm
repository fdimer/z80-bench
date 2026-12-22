; ---------------- snake ----------------
; Arrow keys steer. The field is the screen itself (rows 1-22); the snake's squares are kept in a ring of screen addresses.
RING EQU 7000h          ; 2,048 two-byte entries
  ORG 6000h
start: CALL cls
  CALL curoff
  LD HL,t_top
  LD DE,0C000h
st1: LD A,(HL)
  OR A
  JR Z,st2
  LD (DE),A
  INC HL
  INC DE
  JR st1
st2: LD A,R
  LD L,A
  LD H,0A5h
  LD (seed),HL
  LD HL,0
  LD (score),HL
  LD (headi),HL
  LD (taili),HL
  LD HL,0C600h+38         ; row 12
  LD (head),HL
  LD (HL),'O'
  LD (RING),HL
  LD HL,1
  LD (delta),HL
  LD A,4
  LD (grow),A
  CALL food
loop: LD B,18             ; about 75 ms a step, reading the keys meanwhile
lp1: PUSH BC
  CALL kget
  POP BC
  JR Z,lp4
  CP 0FFh
  JP Z,progmenu
  LD HL,(delta)
  LD DE,1
  CP 0Ch
  JR Z,lp2
  LD DE,-1
  CP 08h
  JR Z,lp2
  LD DE,128
  CP 0Ah
  JR Z,lp2
  LD DE,-128
  CP 0Bh
  JR NZ,lp4
lp2: PUSH HL              ; no turning straight back
  ADD HL,DE
  LD A,H
  OR L
  POP HL
  JR Z,lp4
  LD (delta),DE
lp4: CALL dly4
  DJNZ lp1
  LD HL,(head)
  LD DE,(delta)
  ADD HL,DE
  LD A,L                  ; off the side?
  AND 7Fh
  CP 80
  JP NC,dead
  LD DE,0C080h            ; off the top or the bottom?
  PUSH HL
  OR A
  SBC HL,DE
  POP HL
  JP C,dead
  LD DE,0CB80h
  PUSH HL
  OR A
  SBC HL,DE
  POP HL
  JR NC,dead
  LD A,(HL)
  CP ' '
  JR Z,move
  CP '*'
  JR NZ,dead
  PUSH HL
  LD HL,(score)
  INC HL
  LD (score),HL
  LD A,(grow)
  ADD A,3
  LD (grow),A
  CALL shows
  POP HL
  LD (HL),' '
  PUSH HL
  CALL food
  POP HL
move: LD (HL),'O'
  LD (head),HL
  EX DE,HL
  LD HL,(headi)
  INC HL
  INC HL
  LD A,H
  AND 0Fh
  LD H,A
  LD (headi),HL
  LD BC,RING
  ADD HL,BC
  LD (HL),E
  INC HL
  LD (HL),D
  LD A,(grow)
  OR A
  JR Z,mv1
  DEC A
  LD (grow),A
  JP loop
mv1: LD HL,(taili)        ; rub out the tail
  PUSH HL
  LD BC,RING
  ADD HL,BC
  LD E,(HL)
  INC HL
  LD D,(HL)
  LD A,' '
  LD (DE),A
  POP HL
  INC HL
  INC HL
  LD A,H
  AND 0Fh
  LD H,A
  LD (taili),HL
  JP loop
dead: CALL beep
  LD HL,t_over
  LD DE,0C000h+50
dd1: LD A,(HL)
  OR A
  JR Z,dd2
  LD (DE),A
  INC HL
  INC DE
  JR dd1
dd2: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP 0Dh
  JR NZ,dd2
  JP start
food: CALL rand           ; a * on an empty square
  AND 1Fh
  CP 22
  JR NC,food
  INC A
  LD H,A
  LD L,0
  SRL H
  RR L
  LD A,H
  ADD A,0C0h
  LD H,A
fd1: CALL rand
  AND 7Fh
  CP 80
  JR NC,fd1
  OR L
  LD L,A
  LD A,(HL)
  CP ' '
  JR NZ,food
  LD (HL),'*'
  RET
shows: LD HL,(score)      ; the score as three digits
  LD DE,0C000h+31
  LD BC,100
  CALL dig
  LD BC,10
  CALL dig
  LD A,L
  ADD A,'0'
  LD (DE),A
  RET
dig: LD A,'0'-1
dg1: INC A
  OR A
  SBC HL,BC
  JR NC,dg1
  ADD HL,BC
  LD (DE),A
  INC DE
  RET
rand: PUSH HL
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
  POP HL
  RET
seed: DW 1
score: DW 0
head: DW 0
headi: DW 0
taili: DW 0
delta: DW 1
grow: DB 0
t_top: DB "Snake    arrows steer    score 000",0
t_over: DB "Game over. Return: again",0
