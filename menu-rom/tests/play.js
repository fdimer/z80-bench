const { m, run, show, tap, type, rows } = require('./h.js');
const OSB = require('./h.js').ctx.OSB;
run(1.5); tap('6'); run(1); tap(process.argv[2] || '4'); run(1);
const moves = (process.argv[3] || 'e2e4,d2d4,g1f3').split(',');
for (const mv of moves) { type(mv + '\n'); let t = 0; while (t < 300) { run(1); t++; if (rows().some(r => /^Move \(/.test(r)) && !rows().some(r => /Thinking/.test(r))) break; } console.log(mv, '-> reply after about', t, 's:', rows()[21]); }
show('position');
