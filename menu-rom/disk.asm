; ---------------- disk: drive A through the FD1793, and CP/M files ----------------
; The Executive's double-density format: 40 tracks, 5 sectors of 1,024 bytes; 3 system tracks; one sector is one
; CP/M block; blocks 0 and 1 hold the 64 directory entries.
dselv   EQU VARS+16     ; drive A is selected and up to speed
dtrk    EQU VARS+17     ; track the head is on
dbufp   EQU VARS+18
dblkn   EQU VARS+20
dretry  EQU VARS+21
fext    EQU VARS+22     ; extent being read or written
frc     EQU VARS+23
fptr    EQU VARS+24
frecs   EQU VARS+26
fname   EQU VARS+28     ; 11 bytes: name and type, space filled
DIRBUF  EQU 0B000h      ; the directory (2K)
ALLOC   EQU 0BD10h      ; one byte per block: 1 = in use
NBLK    EQU 185

dlyms: LD B,0             ; DE x about 0.8 ms
dm1: DJNZ dm1
  DEC DE
  LD A,D
  OR E
  JR NZ,dlyms
  RET
; fcmd: a seek-type command to the 1793; waits until it is done. Carry set if it never finishes
fcmd: OUT (8),A
  LD B,20
fc0: DJNZ fc0
  LD E,4
  LD BC,0
fc1: IN A,(8)
  RRA
  JR NC,fc2
  DEC BC
  LD A,B
  OR C
  JR NZ,fc1
  DEC E
  JR NZ,fc1
  LD A,0D0h
  OUT (8),A
  SCF
  RET
fc2: IN A,(8)
  OR A
  RET
dopen: LD A,(dselv)
  OR A
  RET NZ
  XOR A
  OUT (3),A
  LD A,3Fh
  OUT (2),A
  LD A,04h
  OUT (3),A
  LD A,(pbsh)
  AND 38h
  OR 04h                  ; PB1 low: drive A and the motors; PB0 low: double density
  LD (pbsh),A
  OUT (2),A
  LD A,1
  LD (dselv),A
  LD DE,1200
  CALL dlyms
  LD A,0D0h
  OUT (8),A
  CALL dly4
  LD A,02h
  CALL fcmd
  XOR A
  LD (dtrk),A
  RET
dclose: LD A,(pbsh)
  AND 38h
  OR 06h
  LD (pbsh),A
  OUT (2),A
  XOR A
  LD (dselv),A
  RET
; dblk: seek to block A's track and set the sector register
dblk: LD C,0
db1: CP 5
  JR C,db2
  SUB 5
  INC C
  JR db1
db2: INC A
  OUT (0Ah),A
  LD A,C
  ADD A,3
  LD HL,dtrk
  CP (HL)
  RET Z
  LD (HL),A
  OUT (0Bh),A
  LD A,12h
  JP fcmd
; dread: block A into the 1,024 bytes at HL. Carry set if it fails three times
dread: LD (dbufp),HL
  LD (dblkn),A
  LD A,3
  LD (dretry),A
dr0: CALL dopen
  LD A,(dblkn)
  CALL dblk
  LD HL,(dbufp)
  LD DE,0
  LD A,4
  EX AF,AF'
  LD BC,0
  LD A,88h
  OUT (8),A
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
dr1: IN A,(8)
  RRA
  JR NC,dr3
  RRA
  JR C,dr2
  DEC BC
  LD A,B
  OR C
  JR NZ,dr1
  EX AF,AF'
  DEC A
  JR Z,drto
  EX AF,AF'
  JR dr1
drto: LD A,0D0h
  OUT (8),A
  JR drerr
dr2: IN A,(0Bh)
  LD (HL),A
  INC HL
  INC DE
  JR dr1
dr3: IN A,(8)
  AND 9Ch
  JR NZ,drerr
  LD A,D
  CP 4
  JR NZ,drerr
  OR A
  RET
drerr: LD A,02h           ; back to track 0 and try again
  CALL fcmd
  XOR A
  LD (dtrk),A
  LD HL,dretry
  DEC (HL)
  JR NZ,dr0
  SCF
  RET
; dwrite: the 1,024 bytes at HL to block A. Carry set if it fails
dwrite: LD (dbufp),HL
  LD (dblkn),A
  LD A,3
  LD (dretry),A
dw0: CALL dopen
  LD A,(dblkn)
  CALL dblk
  LD HL,(dbufp)
  LD A,4
  EX AF,AF'
  LD BC,0
  LD A,0A8h
  OUT (8),A
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
  EX (SP),HL
dw1: IN A,(8)
  RRA
  JR NC,dw3
  RRA
  JR C,dw2
  DEC BC
  LD A,B
  OR C
  JR NZ,dw1
  EX AF,AF'
  DEC A
  JR Z,dwto
  EX AF,AF'
  JR dw1
dwto: LD A,0D0h
  OUT (8),A
  JR dwerr
dw2: LD A,(HL)
  OUT (0Bh),A
  INC HL
  JR dw1
dw3: IN A,(8)
  AND 0FCh
  JR NZ,dwerr
  OR A
  RET
dwerr: LD A,02h
  CALL fcmd
  XOR A
  LD (dtrk),A
  LD HL,dretry
  DEC (HL)
  JR NZ,dw0
  SCF
  RET
dirrd: XOR A
  LD HL,DIRBUF
  CALL dread
  RET C
  LD A,1
  LD HL,DIRBUF+1024
  JP dread
dirwr: XOR A
  LD HL,DIRBUF
  CALL dwrite
  RET C
  LD A,1
  LD HL,DIRBUF+1024
  JP dwrite
; dmatch: Z if the directory entry at IX is a user 0 entry for fname
dmatch: LD A,(IX+0)
  OR A
  RET NZ
  PUSH IX
  POP HL
  INC HL
  LD DE,fname
  PUSH BC
  LD B,11
dmt1: LD A,(DE)
  XOR (HL)
  AND 7Fh
  JR NZ,dmt2
  INC HL
  INC DE
  DJNZ dmt1
dmt2: POP BC
  RET
; dfind: IX = the entry for fname with extent number C. Carry set if there is none
dfind: LD IX,DIRBUF
  LD B,64
df1: CALL dmatch
  JR NZ,df3
  LD A,(IX+12)
  AND 1Fh
  CP C
  JR NZ,df3
  OR A
  RET
df3: LD DE,32
  ADD IX,DE
  DJNZ df1
  SCF
  RET
; fload: the file fname into memory at HL. HL = one past its last byte. Carry set if it is not there or cannot be read
fload: LD (fptr),HL
  CALL dirrd
  JR C,flbad
  XOR A
  LD (fext),A
fl1: LD A,(fext)
  LD C,A
  CALL dfind
  JR C,flend
  LD A,(IX+15)
  LD (frc),A
  ADD A,7
  RRCA
  RRCA
  RRCA
  AND 1Fh
  JR Z,fldone
  LD B,A
  PUSH IX
  POP HL
  LD DE,16
  ADD HL,DE
fl2: PUSH BC
  PUSH HL
  LD A,(fptr+1)           ; room for another block?
  CP 0ACh
  JR NC,flerr
  LD A,(HL)
  LD HL,(fptr)
  CALL dread
  JR C,flerr
  LD HL,(fptr)
  LD DE,1024
  ADD HL,DE
  LD (fptr),HL
  POP HL
  INC HL
  POP BC
  DJNZ fl2
  LD A,(frc)              ; a last block that is not full: take the unused records off the end
  AND 07h
  JR Z,fl3
  LD B,A
  LD A,8
  SUB B
  LD B,A
  LD HL,(fptr)
  LD DE,0FF80h
fl2a: ADD HL,DE
  DJNZ fl2a
  LD (fptr),HL
fl3: LD A,(frc)
  CP 80h
  JR NZ,fldone
  LD HL,fext
  INC (HL)
  LD A,(HL)
  CP 32
  JR C,fl1
fldone: CALL dclose
  LD HL,(fptr)
  OR A
  RET
flend: LD A,(fext)
  OR A
  JR NZ,fldone
flbad: CALL dclose
  SCF
  RET
flerr: POP HL
  POP BC
  JR flbad
; fsave: memory from HL up to DE (not included) as the file fname, replacing any file of that name.
; Carry set if it fails: A = 1 disk or directory full, 2 disk error. The directory is only rewritten at the end.
fsave: LD (fptr),HL
  EX DE,HL
  PUSH HL
  LD BC,1024              ; ^Z after the text, so the last record and block are padded
fsp: LD (HL),1Ah
  INC HL
  DEC BC
  LD A,B
  OR C
  JR NZ,fsp
  POP HL
  LD DE,(fptr)
  OR A
  SBC HL,DE               ; length
  LD DE,127
  ADD HL,DE
  ADD HL,HL               ; records = (length + 127) / 128
  LD L,H
  LD H,0
  JR NC,fsq
  INC H
fsq: LD (frecs),HL
  CALL dirrd
  JP C,fserr
  LD IX,DIRBUF            ; take the old file out, and work out which blocks are free
  LD B,64
fs1: CALL dmatch
  JR NZ,fs1a
  LD (IX+0),0E5h
fs1a: LD DE,32
  ADD IX,DE
  DJNZ fs1
  LD HL,ALLOC
  LD B,NBLK
fs1b: LD (HL),0
  INC HL
  DJNZ fs1b
  LD A,1
  LD (ALLOC),A
  LD (ALLOC+1),A
  LD IX,DIRBUF
  LD B,64
fs2: LD A,(IX+0)
  CP 10h
  JR NC,fs4
  PUSH IX
  POP HL
  LD DE,16
  ADD HL,DE
  LD C,16
fs3: LD A,(HL)
  OR A
  JR Z,fs3n
  CP NBLK
  JR NC,fs3n
  LD E,A
  LD D,0
  PUSH HL
  LD HL,ALLOC
  ADD HL,DE
  LD (HL),1
  POP HL
fs3n: INC HL
  DEC C
  JR NZ,fs3
fs4: LD DE,32
  ADD IX,DE
  DJNZ fs2
  XOR A
  LD (fext),A
fs5: LD IX,DIRBUF         ; a free directory entry for this extent
  LD B,64
fs6: LD A,(IX+0)
  CP 0E5h
  JR Z,fs7
  LD DE,32
  ADD IX,DE
  DJNZ fs6
  JP fsfull
fs7: PUSH IX
  POP HL
  LD (HL),0
  INC HL
  LD DE,fname
  LD B,11
fs7a: LD A,(DE)
  LD (HL),A
  INC HL
  INC DE
  DJNZ fs7a
  LD A,(fext)
  LD (HL),A
  LD B,19
fs7b: INC HL
  LD (HL),0
  DJNZ fs7b
  LD HL,(frecs)
  LD A,H
  OR A
  JR NZ,fs7c
  LD A,L
  CP 81h
  JR C,fs7d
fs7c: LD A,80h
fs7d: LD (IX+15),A
  LD (frc),A
  LD E,A
  LD D,0
  OR A
  SBC HL,DE
  LD (frecs),HL
  LD A,(frc)
  ADD A,7
  RRCA
  RRCA
  RRCA
  AND 1Fh
  JR Z,fsdir
  LD B,A
  PUSH IX
  POP HL
  LD DE,16
  ADD HL,DE
fs8: PUSH BC
  PUSH HL
  LD HL,ALLOC+2
  LD B,NBLK-2
  LD C,2
fs9: LD A,(HL)
  OR A
  JR Z,fs10
  INC HL
  INC C
  DJNZ fs9
  POP HL
  POP BC
  JR fsfull
fs10: LD (HL),1
  POP HL
  LD (HL),C
  PUSH HL
  LD A,C
  LD HL,(fptr)
  CALL dwrite
  JR C,fserr2
  LD HL,(fptr)
  LD DE,1024
  ADD HL,DE
  LD (fptr),HL
  POP HL
  INC HL
  POP BC
  DJNZ fs8
  LD HL,(frecs)
  LD A,H
  OR L
  JR Z,fsdir
  LD HL,fext
  INC (HL)
  JP fs5
fsdir: CALL dirwr
  JR C,fserr
  CALL dclose
  OR A
  RET
fsfull: CALL dclose
  LD A,1
  SCF
  RET
fserr2: POP HL
  POP BC
fserr: CALL dclose
  LD A,2
  SCF
  RET
