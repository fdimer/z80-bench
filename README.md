# Z80 Bench

> **This branch: Radio Shack TRS-80 Model I.** See [the section below](#radio-shack-trs-80-model-i-this-branch).

A Z80 CPU emulator for debugging programs and designing hardware around the chip. It runs in a web browser and shows the state of all 40 pins on every T-state.

**Try it online:** <https://fdimer.github.io/z80-bench/app/>

Open `z80-bench.html` in any web browser, from this folder on your computer (it loads the CPU core and assembler from `src/`). It needs no installation or internet connection; the web fonts fall back to system fonts offline.

To get a single self-contained file instead, run `python build.py`, which writes `z80-bench-standalone.html`.

## Radio Shack TRS-80 Model I (this branch)

`src/trs80.js` emulates the TRS-80 Model I as described in the TRS-80 Micro Computer Technical Reference Handbook
(26-2103): a Z80 at 10.6445 MHz / 6 = 1.774 MHz with no wait states, the ROM at 0000h (Level I 4K or Level II 12K),
the keyboard matrix at 3800h, 1K of video RAM at 3C00h and 4K, 16K or 48K of RAM from 4000h. `z80-bench.html` on
this branch adds:

- **Screen**: 64 × 16 characters (or 32 wide characters, bit 3 of port FFh), 6 × 12 dots per cell, 2 × 3 block
  graphics when bit 7 is set. Video RAM keeps 7 bits: bit 6 reads back as the NOR of bits 5 and 7, as on the real
  board, so there is no lowercase. The 5 × 7 characters are read from the dot chart in Motorola's data sheet (the MCM6674, the preprogrammed version of the Model I's MCM6670), with the Model I's arrows at 5Bh–5Eh.
- **Keyboard**: click the screen and type; Esc is BREAK, Home is CLEAR, the arrow keys are the arrows. Buttons hold
  the special keys, and **Type it** types a text into the machine at typing speed.
- **TRS-80 panel**: load your own ROM (a 4K or 12K image, two 2K Level I chips one after the other, or a dump padded
  to a larger chip). It is kept in the browser only. RAM 4K, 16K or 48K.
- **RESET switch** (/NMI: the ROM restarts at 0066h) and **Power off and on**.
- **Real speed**: runs at 1.774 MHz; the other speeds of the bench still work.
- **Video circuit**: the divider chain at the current T-state (beam line and clock, C1 and Z65, Z50, the scan line
  from Z12, the row from Z32, the video RAM address V9-V0, BLANK*, and VID* when the CPU has the video RAM), the
  byte in the Z28/Z27 latches, which chip gives each bit, and the dots from the character generator (Z29) or the
  graphics multiplexer (Z8). Shift-click a character on the screen to look at that cell. **Snow**: when the CPU
  takes the video RAM during the picture, Z7 clears the latches and about three characters on that scan line go
  black, as on the real machine.
- **Memory chips**: the seven 2102 video RAMs (Z48 bit 0 ... Z61 bit 4, Z62 bit 5, Z63 bit 7; bit 6 is Z30) and the
  eight dynamic RAMs Z13-Z20 (4096s on a 4K board, 4116s on 16K; Z17 is D0, Z16 D1, Z18 D2, Z19 D3, Z15 D4, Z20 D5,
  Z14 D6, Z13 D7), each as a live bit map, with pin faults (open, held low, held high) that change what the CPU
  reads and what the screen shows. Board numbers and bit order are from the 1978 Technical Reference Handbook.
- **Cassette**: Play, Record, Stop and Rewind like the recorder; the tape moves only while the motor relay (port FFh
  bit 2) is on, timed by the T-states. CSAVE's pulses (D0-D1: 0.85 V, 0 V, back to 0.46 V) are recorded as audio;
  on playback Z4's input chain (high pass, rectifier, level detector) sets flip-flop Z24, read on D7 and reset by
  writing the port. Tapes load and save as WAV files (to and from a real recorder) or CAS files (the bytes, from the
  leader to the checksum). A scope shows the last 25 ms at the head.

Without a ROM the sample program runs on the bare board from 0000h and shows the keyboard matrix.

The ROMs are Tandy / Microsoft copyright: none is included, and `.gitignore` keeps ROM images out of the repository.
`tests/trs80-test.js` checks the machine with a small synthetic program.

| File | What it is |
|---|---|
| `src/trs80.js` | The TRS-80 Model I machine: memory map, video timing and snow, keyboard matrix, port FFh, memory chips |
| `src/memchips.js` | Memory chips with pins and faults (shared with the ZX80 branch; adds the 2102 and 4096) |
| `src/trs80cass.js` | The cassette: the tape, the input circuit's level detector, WAV and CAS files |
| `tests/trs80-test.js` | Checks with a synthetic ROM (no Tandy code) |
| `tools/make_trs80_page.py` | Builds this branch's `z80-bench.html` from main's: `git show main:z80-bench.html > /tmp/main.html && python3 tools/make_trs80_page.py /tmp/main.html` |

## Features

- **Pinout**: 40-pin DIP view that updates every T-state (high, low, or floating). Click the input pins to drive them:
  - CLK pulses one clock
  - /INT is level-sensitive and honours EI/DI and IM 0/1/2
  - /NMI triggers on a falling edge
  - /WAIT inserts wait states at the correct sampling point
  - /BUSREQ floats the buses at the end of the machine cycle and asserts /BUSACK
  - /RESET holds the CPU in reset and restarts at 0000h
- **Program input**: switch between Assembly and Hex.
  - Assembly: standard Zilog syntax, labels, ORG, EQU, DB, DW, DS, END, expressions, and the undocumented instructions.
  - Hex: bytes with optional `ADDR:` jumps, or Intel HEX.
  - **Import file…** (or drop a file on the editor): `.asm`/`.z80`/`.s` go to Assembly; `.hex`/`.ihx` and plain hex text go to Hex; raw `.bin`/`.rom` images are converted to hex.
  - **Load at** sets where code goes in memory, e.g. the start of ROM in your memory map. In Assembly it applies until the first `ORG`; Intel HEX keeps its own addresses.
  - "Copy bytes to Hex tab" turns assembled code into an annotated hex listing.
- **Memory**: 1–64 KB installed. Above the top, reads return FFh or mirror the installed memory. Bytes are editable in the memory view.
- **Stepping**: one T-state, one instruction, or run at 5 Hz, 50 Hz, 1 kHz, 5 kHz, 10 kHz or full speed.
- **Breakpoints**: click a line in the disassembly to cycle between *break at* (filled dot: stops before the instruction runs), *break after* (ring: stops when the PC leaves that address, so an instruction that repeats in place, such as LDIR or a jump to itself, runs to completion first) and off.
- **Register stops**: click **stop** beside any register and give a hex value; the run halts at the end of the instruction that changes the register to that value, in every run mode.
- **Debug pane**: lists every breakpoint and stop, with a × to remove each and a click to jump to it. From it you can also add:
  - *memory stops*: halt after the instruction that changes the byte at an address, or changes it to a given value
  - *pin stops*: halt on the clock where a pin changes, goes high or goes low (while one is set, full speed runs clock by clock, so it is slower)
  - *bus stops*: halt on the clock where the address bus or data bus takes a given value (like pin stops, these slow full speed while set)
- **Bus timing**: waveform of /M1 /MREQ /IORQ /RD /WR /RFSH, plus address and data, for the current instruction.
- **I/O**: OUT writes are shown as 8-LED latches with a log. You can set the value IN returns for each port.

## Files

| Path | What it is |
|---|---|
| `z80-bench.html` | The application: layout, pin model, T-state engine and panels; loads the two files in `src/` |
| `src/z80core.js` | CPU core: all instructions incl. CB/ED/DD/FD/DDCB, interrupts, HALT, per-machine-cycle bus log; disassembler |
| `src/z80asm.js` | Two-pass assembler; its opcode table is generated from the disassembler |
| `build.py` | Writes `z80-bench-standalone.html`, one file with everything inlined (`python build.py`) |
| `tests/zexdoc-run.js` | Runs the zexdoc exerciser (`node tests/zexdoc-run.js zexdoc.com`); `zexdoc.com` is not included, get it from the original ZEXALL distribution |
| `tests/timing-test.js` | Checks instruction T-state counts against the datasheet |
| `tests/asm-test.js` | Round-trips all 1,136 instruction forms through the assembler |

## Verification

- **zexdoc**: all 67 groups pass, so documented flags are correct.
- **T-states**: 49 representative instructions and interrupt responses match the Zilog datasheet.
- **Assembler**: all 1,136 instruction forms assemble to the expected bytes.

## Known limitations

- During clock stepping, registers and memory update together at the end of each instruction, not partway through it.
- In IM 0, the interrupting device can only supply an RST opcode.
- Undocumented flag bits 3 and 5 are approximate for BIT n,(HL) and the block I/O instructions.
- Peripherals (memory-mapped devices, UART, PIO, etc.) are planned next.

## Running the tests

The tests need [Node.js](https://nodejs.org/):

```
node tests/timing-test.js
node tests/asm-test.js
node tests/zexdoc-run.js path/to/zexdoc.com
```

## Licence

Z80 Bench is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, copy, modify and share it for any noncommercial purpose, including personal projects, education and research. Commercial use needs separate permission from the copyright holder. See [NOTICE](NOTICE).
