const { m, run, show, tap, type, leave } = require('./h.js');
run(1.5); tap('6'); run(1); tap('9'); run(1.5); show('blocks start'); tap('Left'); tap('Left'); tap('Up'); run(0.3); show('moved'); tap('Space'); run(0.5);
for (let i = 0; i < 9; i++) { for (let k = 0; k < (i * 3) % 7; k++) tap(i % 2 ? 'Right' : 'Left'); tap('Space'); run(0.4); } show('several dropped');
leave(); tap('8'); run(2); leave(); show('left life?');
