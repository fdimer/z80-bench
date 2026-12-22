; ---------------- blocks ----------------
; Falling blocks in a well 10 wide and 20 deep. Left and Right move, Up turns, Down drops a row, Space drops all the way.
WELL EQU 7000h          ; 20 rows of 10 bytes: 0 empty, else filled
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
  LD H,3Ch
  LD (seed),HL
  LD HL,WELL
  LD B,200
st3: LD (HL),0
  INC HL
  DJNZ st3
  LD HL,0
  LD (score),HL
  LD A,22
  LD (speed),A
newp: CALL rand           ; a new piece at the top
  AND 7
  CP 7
  JR NC,newp
  LD (pc),A
  XOR A
  LD (rot),A
  LD (py),A
  LD A,3
  LD (px),A
  CALL fits
  JP NZ,over
loop: CALL show
  LD A,(speed)
  LD B,A
lp1: PUSH BC
  CALL kget
  POP BC
  JR Z,lp9
  CP 0FFh
  JP Z,progmenu
  CP 08h
  JR NZ,lp2
  LD HL,px
  DEC (HL)
  CALL fits
  JR Z,lp8
  LD HL,px
  INC (HL)
  JR lp9
lp2: CP 0Ch
  JR NZ,lp3
  LD HL,px
  INC (HL)
  CALL fits
  JR Z,lp8
  LD HL,px
  DEC (HL)
  JR lp9
lp3: CP 0Bh
  JR NZ,lp4
  LD A,(rot)
  PUSH AF
  INC A
  AND 3
  LD (rot),A
  CALL fits
  JR Z,lp3a
  POP AF
  LD (rot),A
  JR lp9
lp3a: POP AF
  JR lp8
lp4: CP 0Ah
  JR Z,down
  CP ' '
  JR NZ,lp9
lp5: LD HL,py             ; all the way down
  INC (HL)
  CALL fits
  JR Z,lp5
  LD HL,py
  DEC (HL)
  JR land
lp8: PUSH BC
  CALL show
  POP BC
lp9: CALL dly4
  DJNZ lp1
down: LD HL,py
  INC (HL)
  CALL fits
  JP Z,loop
  LD HL,py
  DEC (HL)
land: LD A,1              ; fix the piece in the well
  LD (mode),A
  CALL each
  CALL lines
  JP newp
over: CALL show
  CALL beep
  LD HL,t_over
  LD DE,0C000h+50
ov1: LD A,(HL)
  OR A
  JR Z,ov2
  LD (DE),A
  INC HL
  INC DE
  JR ov1
ov2: CALL conin
  CP 0FFh
  JP Z,progmenu
  CP 0Dh
  JR NZ,ov2
  JP start
; fits: Z if the piece at px, py, rot lies on empty squares inside the well
fits: XOR A
  LD (mode),A
; each: visit the piece's four squares. mode 0: test (NZ on a clash); 1: write them into the well; 2: draw them
each: LD A,(pc)
  ADD A,A
  ADD A,A
  LD HL,rot
  ADD A,(HL)
  ADD A,A
  LD L,A
  LD H,0
  LD DE,shapes
  ADD HL,DE
  LD E,(HL)
  INC HL
  LD D,(HL)               ; DE = the 4 x 4 shape, top row in the top four bits
  LD C,0                  ; row
ea1: LD B,0               ; column
ea2: EX DE,HL
  ADD HL,HL
  EX DE,HL
  JR NC,ea5
  LD A,(px)
  ADD A,B
  CP 10
  JR NC,eabad
  LD L,A
  LD A,(py)
  ADD A,C
  CP 20
  JR NC,eabad
  PUSH DE
  LD E,A                  ; E = row, L = column
  ADD A,A
  ADD A,A
  ADD A,E
  ADD A,A                 ; row x 10
  ADD A,L
  LD H,0
  LD L,A
  PUSH BC
  LD BC,WELL
  ADD HL,BC
  POP BC
  POP DE
  LD A,(mode)
  OR A
  JR NZ,ea3
  LD A,(HL)
  OR A
  JR NZ,eabad
  JR ea5
ea3: DEC A
  JR NZ,ea4
  LD (HL),1
  JR ea5
ea4: LD (HL),2            ; drawn by show as the moving piece (never kept: show clears the 2s)
ea5: INC B
  LD A,B
  CP 4
  JR NZ,ea2
  INC C
  LD A,C
  CP 4
  JR NZ,ea1
  XOR A
  RET
eabad: OR 1
  RET
; show: the well and the piece on the screen, two characters a square
show: LD A,2
  LD (mode),A
  CALL each
  LD HL,WELL
  LD DE,0C080h+29
  LD C,20
sh1: LD A,'|'
  LD (DE),A
  INC DE
  LD B,10
sh2: LD A,(HL)
  OR A
  JR Z,sh3
  CP 2
  JR NZ,sh2a
  LD (HL),0
sh2a: LD A,'['
  LD (DE),A
  INC DE
  LD A,']'
  JR sh4
sh3: LD A,' '
  LD (DE),A
  INC DE
sh4: LD (DE),A
  INC DE
  INC HL
  DJNZ sh2
  LD A,'|'
  LD (DE),A
  PUSH HL
  LD HL,107
  ADD HL,DE
  EX DE,HL
  POP HL
  DEC C
  JR NZ,sh1
  LD B,22
sh5: LD A,'='
  LD (DE),A
  INC DE
  DJNZ sh5
  LD HL,(score)
  LD DE,0C000h+56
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
; lines: take out every full row, moving the rows above down
lines: LD C,19            ; row, from the bottom
ln1: LD A,C
  ADD A,A
  ADD A,A
  ADD A,C
  ADD A,A
  LD L,A
  LD H,0
  LD DE,WELL
  ADD HL,DE
  PUSH HL
  LD B,10
ln2: LD A,(HL)
  OR A
  JR Z,ln4
  INC HL
  DJNZ ln2
  POP HL                  ; full: HL = its start. Move everything above down one row
  LD DE,9
  ADD HL,DE
  LD D,H
  LD E,L                  ; DE = last byte of this row
  LD A,C
  OR A
  JR Z,ln3
  PUSH BC
  LD BC,-10
  ADD HL,BC               ; HL = last byte of the row above
  LD A,C
  POP BC
  PUSH BC
  LD A,C
  ADD A,A
  ADD A,A
  ADD A,C
  ADD A,A
  LD C,A
  LD B,0
  LDDR
  POP BC
ln3: LD HL,WELL
  LD B,10
ln3a: LD (HL),0
  INC HL
  DJNZ ln3a
  LD HL,(score)
  INC HL
  LD (score),HL
  LD A,(speed)            ; a little faster each line
  CP 6
  JR C,ln1
  DEC A
  LD (speed),A
  JR ln1                  ; the same row again: it now holds the row from above
ln4: POP HL
  DEC C
  JP P,ln1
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
px: DB 0
py: DB 0
pc: DB 0
rot: DB 0
mode: DB 0
speed: DB 22
shapes: DW 0F00h,2222h,00F0h,4444h
  DW 6600h,6600h,6600h,6600h
  DW 4E00h,4640h,0E40h,4C40h
  DW 6C00h,4620h,06C0h,8C40h
  DW 0C600h,2640h,0C60h,4C80h
  DW 8E00h,6440h,0E20h,44C0h
  DW 2E00h,4460h,0E80h,0C440h
t_top: DB "Blocks   Left Right move, Up turns, Down, Space   lines 000",0
t_over: DB "Game over. Return: again",0
