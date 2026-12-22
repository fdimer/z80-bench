const { m, run, show, tap, type, leave } = require('./h.js');
const ctrl = k => { m.key('Ctrl', true); tap(k); m.key('Ctrl', false); run(0.03); };
run(1.5); tap('6'); run(1); tap('3'); run(0.3);
type('Hello from the ROM editor.\nSecond line, with Numbers 123 and (brackets)!\n\nLine four\n'); 
for (let i = 5; i < 30; i++) type('row ' + i + '\n');
tap('Up'); tap('Up'); type('INS '); tap('Left'); tap('Left'); m.key('Shift', true); tap('Left'); m.key('Shift', false); ctrl('G');
show('typed');
ctrl('S'); run(0.3); show('save prompt'); type('hello.txt\n'); run(12); show('after save');
ctrl('N'); run(0.2); tap('Y'); run(0.3); show('new');
ctrl('O'); run(0.2); type('hello.txt\n'); run(8); show('reopened'); m.key('Ctrl', true); tap('R'); tap('R'); m.key('Ctrl', false); run(0.3); show('top');
// look at the disk directly
const d = m.drives[0].disk; const sec = (t, s) => d.tracks[t][0].sectors.find(x => x.r === s).data;
for (const s of [1, 2]) { const x = sec(3, s); for (let i = 0; i < 1024; i += 32) if (x[i] !== 0xE5) { const nm = String.fromCharCode(...[...x.slice(i + 1, i + 12)].map(c => c & 0x7F)); if (/HELLO|EXECST/.test(nm)) console.log(x[i], nm, 'ex', x[i + 12], 'rc', x[i + 15], [...x.slice(i + 16, i + 32)].join(' ')); } }
leave(); tap('0'); run(1); tap('2'); run(3); type('\n'); run(1); type('\n'); for (let i = 0; i < 12; i++) { run(3); if (m.textRows().some(x => /A>/.test(x))) break; }
type('DIR\n'); run(5); type('TYPE HELLO.TXT\n'); run(6); show('CP/M');
