const { m, run, show, tap, type, leave } = require('./h.js');
const ctrl = k => { m.key('Ctrl', true); tap(k); m.key('Ctrl', false); run(0.03); };
run(1.5); tap('6'); run(1); tap('A'); run(1);
const L = s => { type(s + '\n'); run(0.25); };
L('PRINT 2+3*4, (2+3)*4; -7/2; " ok"');
L('10 REM squares'); L('20 FOR I=1 TO 5'); L('30 PRINT I;" squared is ";I*I'); L('40 NEXT I'); L('50 GOSUB 200'); L('60 IF A>10 THEN PRINT "big": GOTO 80'); L('70 PRINT "small"'); L('80 FOR J=10 TO 0 STEP -5: PRINT J;" ";: NEXT: PRINT'); L('90 END'); L('200 A=RND(6)+10: PRINT "A=";A;" abs ";ABS(0-9)'); L('210 RETURN');
L('25 REM inserted'); L('LIST'); run(1); L('RUN'); run(2); show('basic');
L('PRINT 1/0'); L('GOTO 999'); L('X=='); L('save'); run(0.3); type('demo.bas\n'); run(12); L('NEW'); L('LIST'); L('load'); run(0.3); type('demo.bas\n'); run(10); L('LIST 50'); run(1); show('after load');
