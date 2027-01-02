// Die 20 Wertungskarten: Regel in einem Satz, Punkteleiste und ein kleines Musterbild.
const stufen = (...p) => p.map((v,i)=>[i+1+(i===p.length-1?'+':''),v]);
const RULES = {
 bear:{A:['Paare aus genau 2 Bären.',stufen(4,11,19,27)],B:['Gruppen aus genau 3 Bären, je 10 Punkte.',[['3',10]]],C:['Gruppen aus 1, 2 oder 3 Bären. 3 Punkte extra, wenn alle drei Größen da sind.',[['1',2],['2',5],['3',8]]],D:['Gruppen aus 2, 3 oder 4 Bären.',[['2',5],['3',8],['4',13]]]},
 elk:{A:['Hirsche in gerader Linie, jede Richtung.',[['1',2],['2',5],['3',9],['4',13]]],B:['Genaue Formen: einzeln, Paar, Dreieck, Raute.',[['1',2],['2',5],['3',9],['4',13]]],C:['Zusammenhängende Gruppen, beliebige Form.',stufen(2,4,7,10,14,18,23,28)],D:['Hirsche im Kreis um ein Feld.',[['1',2],['2',5],['3',8],['4',12],['5',16],['6',21]]]},
 salmon:{A:['Ketten bis Länge 7.',stufen(2,5,8,12,16,20,25)],B:['Ketten bis Länge 5.',stufen(2,4,9,11,17)],C:['Ketten ab Länge 3.',[['3',10],['4',12],['5+',15]]],D:['Ketten ab Länge 3: 1 Punkt je Lachs und je Tier daneben.',[]]},
 hawk:{A:['Bussarde ohne Bussard direkt daneben.',stufen(2,5,8,11,14,18,22,26)],B:['Bussarde ohne Bussard daneben, die einen anderen sehen.',[['2',5],['3',9],['4',12],['5',16],['6',20],['7',24],['8+',28]]],C:['3 Punkte je Sichtlinie zwischen zwei Bussarden.',[['Linie',3]]],D:['Bussard-Paare mit Sichtlinie, nach Zahl der Tierarten dazwischen.',[['1',4],['2',7],['3+',9]]]},
 fox:{A:['Je Fuchs: verschiedene Tierarten daneben, auch Füchse.',[['1',1],['2',2],['3',3],['4',4],['5',5]]],B:['Je Fuchs: Tierarten, die daneben doppelt vorkommen, keine Füchse.',[['1',3],['2',5],['3',7]]],C:['Je Fuchs: die häufigste Tierart daneben, keine Füchse.',[['1',1],['2',2],['3',3],['4',4],['5',5],['6',6]]],D:['Je Fuchs-Paar: Tierarten, die daneben doppelt vorkommen.',[['1',5],['2',7],['3',9],['4',11]]]}};
// Was die kleinen Zahlen unter den Punkten zählen
const WAS = {bear:{A:'Paare',B:'Bären',C:'Bären',D:'Bären'},elk:{A:'Hirsche',B:'Hirsche',C:'Hirsche',D:'Hirsche'},salmon:{A:'Lachse',B:'Lachse',C:'Lachse',D:''},hawk:{A:'Bussarde',B:'Bussarde',C:'je',D:'Tierarten'},fox:{A:'Tierarten',B:'Tierarten',C:'Tiere',D:'Tierarten'}};
const NOTE = {hawk:'Direkt benachbarte Bussarde haben keine Sichtlinie.',salmon:'Berührt ein Lachs mehr als zwei andere, zählt die Gruppe nicht.',elk:'Größere Gruppen werden so aufgeteilt, dass sie am meisten bringen.'};

// Musterbilder: Felder als "q,r" mit Tier; x = das Tier der Karte, b/e/s/h/f = andere Tiere, . = freies Feld; lines = Sichtlinien
const MUSTER = {
 bear:{A:['0,0x 1,0x'],B:['0,0x 1,0x 0,1x'],C:['0,0x','2,0x 3,0x','0,2x 1,2x 0,3x'],D:['0,0x 1,0x','3,0x 4,0x 3,1x','0,3x 1,3x -1,4x 0,4x']},
 elk:{A:['0,0x 1,0x 2,0x 3,0x'],B:['1,0x 2,0x 0,1x 1,1x'],C:['1,0x 2,0x 0,1x 1,1x 2,1x 0,2x'],D:['1,0x 2,0x 0,1x 1,1. 2,1x 0,2x 1,2x']},
 salmon:{A:['0,1x 1,0x 2,0x 2,1x 3,1x 4,0x 5,0x'],B:['0,1x 1,0x 2,0x 2,1x 3,1x'],C:['0,1x 1,0x 2,0x'],D:['0,1x 1,0x 2,0x 1,1b 0,0e 2,1h']},
 hawk:{A:['0,0x 2,0x 1,0. 0,1. 1,1.'],B:['0,0x 1,0. 2,0. 3,0x'],C:['1,0x 3,0x 2,0. 1,1. 2,1. 1,2x'],D:['0,0x 1,0b 2,0s 3,0x']},
 fox:{A:['1,1x 1,0b 2,0e 0,1s 2,1h 0,2f'],B:['1,1x 1,0b 2,0b 0,2s 1,2s'],C:['1,1x 1,0s 2,0s 2,1s 1,2s'],D:['1,1x 2,1x 1,0b 2,0b 0,2h 1,2h 3,0s 2,2s']}};
const LINIEN = {hawk:{B:[['0,0','3,0']],C:[['1,0','3,0'],['3,0','1,2'],['1,0','1,2']],D:[['0,0','3,0']]}};
function muster(a,c){
  const R=10, col={x:Board.DISC[a],b:Board.DISC.bear,e:Board.DISC.elk,s:Board.DISC.salmon,h:Board.DISC.hawk,f:Board.DISC.fox}, xy=k=>Vision.pos(...k.split(',').map(Number)).map(v=>v*R);
  const cells=MUSTER[a][c].flatMap(g=>g.split(' ')).map(s=>({k:s.slice(0,-1),t:s.slice(-1)})).map(o=>({...o,p:xy(o.k)}));
  const xs=cells.map(o=>o.p[0]), ys=cells.map(o=>o.p[1]), x0=Math.min(...xs)-R, y0=Math.min(...ys)-R-1, w=Math.max(...xs)+R-x0, h=Math.max(...ys)+R+1-y0, f=v=>v.toFixed(1);
  const hex=([x,y])=>Array.from({length:6},(_,i)=>{ const t=(60*i-30)*Math.PI/180; return f(x+(R-.7)*Math.cos(t))+','+f(y+(R-.7)*Math.sin(t)); }).join(' ');
  const lines=(LINIEN[a]?.[c]||[]).map(([p,q])=>{ const A=xy(p), B=xy(q); return `<line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}"/>`; }).join('');
  return `<svg class="muster" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" style="--w:${f(w)};--h:${f(h)}" aria-hidden="true">${cells.map(o=>`<polygon points="${hex(o.p)}"/>`).join('')}${lines}${cells.filter(o=>o.t!=='.').map(o=>`<circle cx="${f(o.p[0])}" cy="${f(o.p[1])}" r="${o.t==='x'?6.4:4.4}" fill="${col[o.t]}"/>`).join('')}</svg>`;
}
