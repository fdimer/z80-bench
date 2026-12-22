const { m, run, show, tap, type, rows } = require('./h.js');
const sym = require('../build/chess.sym.json'); const R = m.dram[0];
run(1.5); tap('6'); run(1); tap('4'); run(1);
const P = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6 };
const setfen = fen => { const [b, s, c, e] = fen.split(' '); for (let i = 0; i < 128; i++) R[0xA000 + i] = 0;
  b.split('/').forEach((row, ri) => { let f = 0; for (const ch of row) { if (ch >= '1' && ch <= '8') f += +ch; else { const sq = (7 - ri) * 16 + f; const v = P[ch.toUpperCase()] | (ch === ch.toLowerCase() ? 8 : 0); R[0xA000 + sq] = v; if (v === 6) R[sym.WK] = sq; if (v === 14) R[sym.BK] = sq; f++; } } });
  R[sym.SIDE] = s === 'w' ? 0 : 8; R[sym.CASTLE] = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
  R[sym.EP] = e === '-' ? 0x80 : (e.charCodeAt(1) - 49) * 16 + (e.charCodeAt(0) - 97); };
const perft = (n, secs) => { type('p' + n + '\n'); run(secs); const r = parseInt(rows()[21], 16); tap('Return'); run(0.3); return r; };
const T = [['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812]], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467]], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379]]];
for (const [fen, exp] of T) { setfen(fen); const got = [perft(1, 3), perft(2, 12), perft(3, exp[2] > 20000 ? 500 : 80)]; console.log(JSON.stringify(got) === JSON.stringify(exp) ? 'ok  ' : 'FAIL', fen, got, exp); }
