# Menu ROM for the Osborne Executive

A 27512 for the boot ROM socket (UD18) that shows a menu at reset: board tests, a set of programs kept in the ROM,
or the original ROM, which then boots CP/M as before. Everything here is written from scratch in Z80 assembly and
built with the bench's own assembler.

**Status: runs in the emulator; not yet tried on a real machine.** The serial and disk routines are the parts most
likely to need adjusting on real hardware.

## What a reset shows

| Key | |
|---|---|
| 1 | Board test: needs no RAM and no stack. Character RAMs, attribute RAMs, scratch RAM, both banks of the RAM board, SIO, vertical blanking, with scope loops |
| 2 | Boot disk with the original ROM |
| 3 | Keyboard test: each matrix row, and the name of every key held |
| 4 | Serial port test (loopback plug) |
| 5 | Disk drive test (reads only) |
| 6 | Programs |

Programs: hex monitor, serial terminal (300 to 19,200 baud, interrupt-buffered), text editor, chess, checkers,
spreadsheet, Snake, Life, Blocks, a small BASIC, and a Z80 assembler and disassembler. The editor, the spreadsheet
and BASIC save ordinary CP/M files on drive A.

## Why it needs an add-on

The board sees only 8K of the chip, CP/M Plus needs the original ROM in view all the time, and the original ROM
tests the system PIA at start-up, flipping every spare line. So the chip is switched in 8K slices by three spare
PIA lines, behind a latch that takes them away once the original ROM has been chosen.

A 74LS74 and a 74LS08; the 27512 sits in a stacked socket with pins 1, 26 and 27 bent out, so the board is not
altered. All four signals are on the system PIA.

| From | To |
|---|---|
| PIA pin 34 (RESET*) | 74LS74 pin 4 (set) |
| PIA pin 3 (PA1) | 74LS74 pin 3 (clock) |
| Ground | 74LS74 pins 2 and 7, 74LS08 pin 7 |
| +5 V | 74LS74 pins 14, 1, 10, 11, 12, 13; 74LS08 pins 14, 12, 13 |
| 74LS74 pin 5 | 74LS08 pins 2, 5 and 10 |
| PIA pin 4 (PA2) | 74LS08 pin 1 |
| PIA pin 5 (PA3) | 74LS08 pin 4 |
| PIA pin 6 (PA4) | 74LS08 pin 9 |
| 74LS08 pin 3 | EPROM pin 26 (A13) |
| 74LS08 pin 6 | EPROM pin 27 (A14) |
| 74LS08 pin 8 | EPROM pin 1 (A15) |

A 10k pull-up to +5 V on each of the three PA wires.

A reset sets the latch and the PA lines float high: slice 7, the menu. While the latch is set, PA2 to PA4 choose a
slice. The first rising edge on PA1 clears the latch, which holds the three address lines low: slice 0, the original
ROM, until the next reset.

Without the add-on the chip still shows the menu and the tests work; option 2 and the programs need it.

## The chip

| Slice | Contents |
|---|---|
| 0 | The original ROM. **Not included: it is copyrighted. The build takes it from your own copy.** |
| 1 to 3 | Empty |
| 4, 5 | Programs, copied to RAM at 6000h to run |
| 6 | System block (screen, keyboard, disk, files, programs menu, monitor, terminal, editor), copied to RAM at 4000h |
| 7 | Menu and tests, run from the ROM |

## Building

    OSB_ROM=/path/to/your/original-rom.bin python3 build.py

writes `build/full.bin` (the 64K image), `build/custom.bin` (the same with slice 0 empty) and `build/menu-slice.bin`
(slice 7 alone, for a 2764 or 28C64: menu and tests only). Needs Python 3 and Node.

The emulator runs the 64K image: Load ROM takes it and models the latch.

## Files

- `boardtest.py`, `menu.py`: slice 7. The board test is generated, because it calls its routines without a stack.
- `kernel.asm`, `disk.asm`, `editor.asm`, `font.py`: the system block.
- `chess.asm`, `checkers.asm`, `sheet.asm`, `snake.asm`, `life.asm`, `blocks.asm`, `basic.asm`, `zasm.asm`: the
  programs, listed in `progs.json` in menu order. They reach the system block through its jump table at 4003h.
- `fixjr.py`: turns out-of-range `JR` into `JP` in a source file.
- `tests/`: scripts that drive the image in the emulator. They need `build/full.bin`, and `OSB_DISK` set to a
  CP/M Plus boot disk image for the tests that use the disk.

## Limits

Keyboard tables follow the emulator's matrix. Chess promotes to queens only. BASIC has whole numbers, no arrays or
strings. The assembler has no labels. The disk routines use drive A and user area 0.
