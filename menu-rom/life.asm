; ---------------- life ----------------
; Conway's game of Life on rows 1-22 of the screen. R: a new random field. Space: stop and go.
BUF EQU 7000h           ; a copy of the screen, 24 rows of 128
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
  LD H,5Ah
  LD (seed),HL
fill: LD HL,0C080h
  LD C,22
fl1: LD B,80
fl2: CALL rand
  AND 3
  LD A,' '
  JR NZ,fl3
  LD A,'@'
fl3: LD (HL),A
  INC HL
  DJNZ fl2
  LD DE,48
  ADD HL,DE
  DEC C
  JR NZ,fl1
gen: LD A,(key)
  OR A
  JR Z,gn0
  LD B,A
  XOR A
  LD (key),A
  LD A,B
  CP 0FFh
  JP Z,progmenu
  CALL upc
  CP 'R'
  JR Z,fill
  CP ' '
  JR NZ,gn0
gp: CALL conin            ; stopped: any key goes on
  CP 0FFh
  JP Z,progmenu
gn0: LD HL,0C000h
  LD DE,BUF
  LD BC,0C00h
  LDIR
  LD IX,BUF               ; IX walks the row above in the copy, IY the row below, HL the screen
  LD IY,BUF+256
  LD HL,0C080h
  LD C,22
gn1: LD B,80
gn2: LD D,0               ; count the eight neighbours (beyond the edges the copy is blank)
  LD A,'@'
  CP (IX-1)
  JR NZ,n1
  INC D
n1: CP (IX+0)
  JR NZ,n2
  INC D
n2: CP (IX+1)
  JR NZ,n3
  INC D
n3: CP (IX+127)
  JR NZ,n4
  INC D
n4: CP (IY-127)
  JR NZ,n5
  INC D
n5: CP (IY-1)
  JR NZ,n6
  INC D
n6: CP (IY+0)
  JR NZ,n7
  INC D
n7: CP (IY+1)
  JR NZ,n8
  INC D
n8: LD A,D                ; 3 neighbours: alive. 2: stays as it is. Otherwise empty
  CP 3
  JR Z,alive
  CP 2
  JR Z,same
  LD (HL),' '
  JR same
alive: LD (HL),'@'
same: INC HL
  INC IX
  INC IY
  DJNZ gn2
  LD DE,48
  ADD HL,DE
  ADD IX,DE
  ADD IY,DE
  PUSH BC                 ; look at the keyboard after every row
  PUSH HL
  CALL kget
  POP HL
  POP BC
  JR Z,nk
  LD (key),A
nk: DEC C
  JP NZ,gn1
  JP gen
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
key: DB 0
t_top: DB "LIFE     R: NEW FIELD     SPACE: STOP AND GO",0
