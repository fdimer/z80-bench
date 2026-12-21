# Osborne Executive timing bench

A stand-alone simulation of sheet 2 of the Executive's main board (schematic 1K00035 rev 10): the oscillator and
clock divider, the memory decoding, the dynamic RAM timing chain and the I/O timing chain, driven by a pin-level
Z80A that runs a real program. Every chip output is a trace in a logic analyser view.

It is separate from the emulator: nothing in `src/osborne.js` uses it.

- `sim.js`: the event-driven simulator, the chips of sheet 2 with their pin numbers, the Z80 pin model and one
  4164's view of RAS and CAS*.
- `page.html` + `build.py`: `python3 timing/build.py` writes `timing/osborne-timing.html`, one file to open in a browser.
- `test.js`: `node timing/test.js` checks the simulated timing against figures measured on a real board.

## What it shows

- 23.9616 MHz / 6 = 4 MHz (UB25 as a twisted-ring counter), the 12 MHz dot clock, 2 MHz and 1 MHz.
- ROMDEC* and VRAMDEC*, the request signal (a RAM board access or a refresh), RAS, RAE*, CAE*, CAS*.
- IOREQ, the wait states (UC22 and half of UF25), IOCS*, the 6821 enable and the disk strobes.
- The fault found on a real board in December 2026: the first half of UB24 (74S74) let its output fall
  as soon as its set input was released, not on the clock edge. RAS shrank from about 320 ns to about 75 ns and
  the RAM board could not be read, written or refreshed. Choose it under "Fault".
- Any chip output can be stuck low or high to see what follows.

## Simulated against measured

| | Measured | Simulated |
|---|---|---|
| RAS, healthy | about 320 ns | 319 ns |
| RAS still active after CAS* falls, healthy | about 230 ns | 218 ns |
| CAS* low, healthy | about 412 ns | 406 ns |
| Second stage (UB24 pin 5) low | about 180 ns | 188 ns |
| RAS on a refresh cycle | 230 to 240 ns | 250 ns |
| RAS with the UB24 fault | about 80 ns | 68 ns |
| CAS* low with the UB24 fault | about 470 ns | 489 ns |

## Limits

- Chip delays are typical datasheet figures, the same for every chip of a family.
- The video RAM wait line (sheet 6) is held high, so video RAM accesses show no wait states.
- The RAM board's own logic is not simulated: its RAS* is P11's RAS inverted.
- Two points on the drawing are unclear and were resolved by what makes the circuit work: UB22 pin 13 is taken
  as the third divider stage's Q (the drawing also ties the first stage's Q* to that line), and UC20 pin 10
  (the 6821 enable gate) is taken as REFRESH*.
- UF25's outputs are named by what they do: pin 9 is the active-low column strobe. The drawing labels pin 9 CAS
  and pin 8 CAS*.
