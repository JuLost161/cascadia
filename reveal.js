// Auflösung als helles Naturkunde-Plakat: je Wertung ein Farbblatt, Landschaften als Druckbogen, der ausgemalt wird,
// Verbindungen als Tuschelinien, Gesamtstand als Kanus auf dem Fluss. Braucht score.js, vision.js und board.js (Muster, Tiere).
// Reveal.mount(root,{game,step,auto,onStep,onAuto,onClose}); Reveal.update({step,auto,game}); Reveal.unmount()
(root => {
const {ANIMALS,HABITATS,DIRS,key,edge} = Cascadia, {NAME,PLURAL,token,land} = Board, K = 50, S3 = Math.sqrt(3);
const STEPS = [...ANIMALS,...HABITATS,'cones','end'], INK = '#16251d', PAPER = '#fff8e7';
const f = n => +n.toFixed(1), clamp = (a,v,b) => Math.max(a,Math.min(b,v)), sumOf = a => a.reduce((s,v)=>s+v,0);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`), el = (cls,html='') => { const e=document.createElement('div'); e.className=cls; e.innerHTML=html; return e; };
const list = a => a.length<2?a.join(''):a.slice(0,-1).join(', ')+' und '+a[a.length-1];
// Farbfelder: [Feld, dunkler, heller]
const FIELD = {bear:['#dc9468','#c67a4e','#f1c3a2'],elk:['#ebc770','#d6ab4b','#f7e3ad'],salmon:['#f3879f','#df6480','#fbbfca'],hawk:['#8ccfef','#62b1da','#c8e8f7'],fox:['#f7a552','#e08736','#fdd3a5'],
 M:['#b9c4d3','#98a6bb','#dfe5ec'],F:['#68b07b','#4a9161','#afd9bb'],P:['#fbdc76','#eac04a','#fef0be'],W:['#d8e99b','#b7d16c','#eef6cf'],R:['#6bb9ea','#4499d2','#b9dff6'],cones:['#ead5ae','#d1b586','#f6ebd2'],
 race:['#f8dca0','#e9bf72','#fdefd0'],pic:['#1f5a4c','#174a3e','#4f8f86'],end:['#f8c84c','#e9ab2c','#fde6a0'],sheet:['#fff8e7','#eadfc4','#f8c84c']};
// Linienfarbe je Tier im Schlussbild
const LINE = {bear:'#e7b592',elk:'#ffd76a',salmon:'#f2477c',hawk:'#39aee8',fox:'#ff8d24'};
// Kartentexte: [Regel, Wort vor der Leiste, Leiste]
const row = (...p) => p.map((v,i)=>[i+1+(i===p.length-1?'+':''),v]);
const RULE = {
 bear:{A:['Paare aus genau 2 Bären','Paare',row(4,11,19,27)],B:['Gruppen aus genau 3 Bären','Gruppe',[['3',10]]],C:['Gruppen aus 1, 2 oder 3 Bären, alle drei: +3','Größe',[['1',2],['2',5],['3',8]]],D:['Gruppen aus 2, 3 oder 4 Bären','Größe',[['2',5],['3',8],['4',13]]]},
 elk:{A:['Hirsche in gerader Linie','Länge',[['1',2],['2',5],['3',9],['4',13]]],B:['Einzeln, Paar, Dreieck oder Raute','Hirsche',[['1',2],['2',5],['3',9],['4',13]]],C:['Gruppen in beliebiger Form','Größe',row(2,4,7,10,14,18,23,28)],D:['Hirsche im Kreis um ein Feld','Hirsche',[['1',2],['2',5],['3',8],['4',12],['5',16],['6',21]]]},
 salmon:{A:['Ketten, gezählt bis 7 Lachse','Länge',row(2,5,8,12,16,20,25)],B:['Ketten, gezählt bis 5 Lachse','Länge',row(2,4,9,11,17)],C:['Ketten ab 3 Lachsen','Länge',[['3',10],['4',12],['5+',15]]],D:['Ketten ab 3: 1 je Lachs und je Tier daneben','',[]]},
 hawk:{A:['Bussarde ohne Bussard daneben','Anzahl',row(2,5,8,11,14,18,22,26)],B:['Einzelne Bussarde, die einen anderen sehen','Anzahl',[['2',5],['3',9],['4',12],['5',16],['6',20],['7',24],['8+',28]]],C:['Jede Sichtlinie zwischen zwei Bussarden','Linie',[['1',3]]],D:['Paare mit Sicht, je nach Tierarten dazwischen','Arten',[['1',4],['2',7],['3+',9]]]},
 fox:{A:['Tierarten rund um jeden Fuchs','Arten',[['1',1],['2',2],['3',3],['4',4],['5',5]]],B:['Tier-Paare rund um jeden Fuchs','Paare',[['1',3],['2',5],['3',7]]],C:['Gleiche Tiere rund um jeden Fuchs','Tiere',[['1',1],['2',2],['3',3],['4',4],['5',5],['6',6]]],D:['Tier-Paare rund um jedes Fuchs-Paar','Paare',[['1',5],['2',7],['3',9],['4',11]]]}};

/* ---------- Landschaft: Geometrie ---------- */
const xy = (q,r) => [S3*(q+r/2)*K,1.5*r*K];
const corner = (x,y,i,R=K) => [f(x+R*Math.cos((60*i-30)*Math.PI/180)),f(y+R*Math.sin((60*i-30)*Math.PI/180))];
const poly = (x,y,from=0,n=6,R=K) => Array.from({length:n},(_,i)=>corner(x,y,from+i,R).join()).join(' ');
const turnCell = (k,n) => { let [q,r]=k.split(',').map(Number); for (;n>0;n--) [q,r]=[-r,q+r]; return key(q,r); };
// Landschaft samt Wertung um n·60° drehen; Tiere bleiben aufrecht, weil nur die Rasterplätze wandern
function lay(p,res,n){
  const tiles=p.tiles.map(t=>{ const [q,r]=turnCell(key(t.q,t.r),n).split(',').map(Number); return {...t,q,r,rot:(t.rot+n)%6}; }), map=new Map(tiles.map(t=>[key(t.q,t.r),t]));
  const c=k=>turnCell(k,n), item=i=>({...i,cells:i.cells.map(c),...(i.near?{near:i.near.map(c)}:{}),...(i.line?{line:i.line.map(c)}:{})});
  const animals=Object.fromEntries(ANIMALS.map(a=>[a,{pts:res.animals[a].pts,items:res.animals[a].items.map(item)}])), habitats=Object.fromEntries(HABITATS.map(h=>[h,{...res.habitats[h],cells:res.habitats[h].cells.map(c)}]));
  const P=tiles.map(t=>xy(t.q,t.r)), mx=S3/2*K+4, my=K+4, x0=P.length?Math.min(...P.map(v=>v[0]))-mx:-150, y0=P.length?Math.min(...P.map(v=>v[1]))-my:-120;
  return {tiles,map,animals,habitats,x0,y0,w:P.length?Math.max(...P.map(v=>v[0]))+mx-x0:300,h:P.length?Math.max(...P.map(v=>v[1]))+my-y0:240,at:k=>xy(...k.split(',').map(Number))};
}
const near = k => { const [q,r]=k.split(',').map(Number); return DIRS.map(d=>key(q+d[0],r+d[1])); };
const touch = (a,b) => near(a).includes(b);
const pairs = cells => cells.flatMap((a,i)=>cells.slice(i+1).filter(b=>touch(a,b)).map(b=>[a,b]));
function rim(cells,R=K){ const set=new Set(cells); let d=''; for (const k of cells){ const [x,y]=xy(...k.split(',').map(Number)); near(k).forEach((n,e)=>{ if (!set.has(n)) d+=`M${corner(x,y,e,R)}L${corner(x,y,e+1,R)}`; }); } return d; }
const half = (t,h) => t.a===t.b?null:h===t.a?t.rot:(t.rot+3)%6;                       // erste Kante der Hälfte mit Landschaft h
const joined = (B,a,e,h) => { const n=near(a)[e], t=B.map.get(a), o=B.map.get(n); return o&&edge(t,e)===h&&edge(o,(e+3)%6)===h?n:null; };

/* ---------- Druckbogen: blasse Landschaft ---------- */
const pat = (id,w,h,body) => `<pattern id="rv-${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
const DEFS = `<svg class="rv-defs" width="0" height="0" aria-hidden="true"><defs>`
 +pat('M',30,26,`<rect width="30" height="26" fill="#f3f3ef"/><path d="M2 21 11 6l9 15M18 25l6-10 6 10" fill="none" stroke="#cbd1d6" stroke-width="1.8" stroke-linejoin="round"/>`)
 +pat('F',24,24,`<rect width="24" height="24" fill="#e9efe0"/><path d="M6 1l5 9H1zM18 11l5 9H13z" fill="#cfdfc9"/>`)
 +pat('P',22,18,`<rect width="22" height="18" fill="#fdf2cf"/><path d="M4 9q1-5 0-7M4 9q4-3 5-6M15 17q1-5 0-7M15 17q-3-3-5-5" stroke="#ecd48e" stroke-width="1.6" fill="none" stroke-linecap="round"/>`)
 +pat('W',26,22,`<rect width="26" height="22" fill="#f2f5dc"/><ellipse cx="7" cy="6" rx="5" ry="2.6" fill="#d9e6cf"/><ellipse cx="19" cy="17" rx="5" ry="2.6" fill="#d9e6cf"/><path d="M18 9V3M21 9V5" stroke="#cbd9a4" stroke-width="1.7" stroke-linecap="round"/>`)
 +pat('R',28,18,`<rect width="28" height="18" fill="#e6f0f3"/><path d="M0 6q7-6 14 0t14 0M0 15q7-6 14 0t14 0" stroke="#c2d9e4" stroke-width="1.8" fill="none"/>`)
 +pat('X',10,10,`<rect width="10" height="10" fill="#f4eedf"/><path d="M0 10 10 0" stroke="#ddd5c2" stroke-width="1.5"/>`)+`</defs></svg>`;
const fill = (h,full) => h?`url(#${full?'l':'rv-'}${h})`:`url(#${full?'lX':'rv-X'})`;
const tile = (t,full,x,y) => t.a===t.b?`<polygon points="${poly(x,y)}" fill="${fill(t.a,full)}"/>`:`<polygon points="${poly(x,y,t.rot,4)}" fill="${fill(t.a,full)}"/><polygon points="${poly(x,y,t.rot+3,4)}" fill="${fill(t.b,full)}"/>`;
const disc = (a,x,y,r=23,more='') => `<use href="#t-${a}" x="${f(x-r)}" y="${f(y-r)}" width="${2*r}" height="${2*r}" ${more}/>`;
const svg = (B,cls,body,label) => `<svg class="${cls}" viewBox="${f(B.x0)} ${f(B.y0)} ${f(B.w)} ${f(B.h)}" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'}>${body}</svg>`;
const hexes = (B,dy=0) => B.tiles.map(t=>{ const [x,y]=xy(t.q,t.r); return 'M'+poly(x,y+dy,0,6,K+1).replace(/ /g,'L')+'Z'; }).join('');
function sheetBoard(B,kind,label){                       // kind: Tiere dieser Art bleiben farbig stehen, die übrigen treten zurück
  if (!B.tiles.length) return '';
  const hab=HABITATS.includes(kind), P=B.tiles.map(t=>[t,...xy(t.q,t.r)]), moved=new Set(kind==='bear'?B.animals.bear.items.filter(i=>i.pts&&i.cells.length>1).flatMap(i=>i.cells):[]);   // rückende Bären zeichnet nur die obere Lage
  return svg(B,'rv-base',`<path d="${hexes(B,9)}" fill="var(--dark)"/>`+P.map(([t,x,y])=>tile(t,false,x,y)).join('')
    +`<path d="${P.map(([,x,y])=>'M'+poly(x,y).replace(/ /g,'L')+'Z').join('')}" fill="none" stroke="${INK}" stroke-opacity=".22" stroke-width="1.6"/>`
    +(hab?'':P.filter(p=>p[0].animal&&!moved.has(key(p[0].q,p[0].r))).map(([t,x,y])=>t.animal===kind?disc(t.animal,x,y):`<circle cx="${f(x)}" cy="${f(y)}" r="22" fill="${PAPER}"/>`+disc(t.animal,x,y,22,'opacity=".26"')).join(''))
    +`<path d="${rim([...B.map.keys()])}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,label);
}

/* ---------- Verbindungen ---------- */
const at = (d,t) => `style="--d:${d.toFixed(2)}s${t?`;--t:${t.toFixed(2)}s`:''}"`;
const wire = (d,color,w,t,dur,cls='') => `<path class="rv-w ${cls}" d="${d}" pathLength="1" stroke="${color}" stroke-width="${f(w)}" ${at(t,dur)}/>`;
const line = (a,b) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
const mid = (a,b,k=.5) => [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k], dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const middle = P => [sumOf(P.map(p=>p[0]))/P.length,sumOf(P.map(p=>p[1]))/P.length];
function chain(cells){                                   // Kette der Reihe nach, von einem Ende zum anderen
  const left=new Set(cells), links=k=>near(k).filter(n=>left.has(n)); let k=cells.find(c=>links(c).length<2)||cells[0]; const out=[];
  while (k){ out.push(k); left.delete(k); k=links(k)[0]; } return out.length===cells.length?out:cells;
}
function river(P,closed){                                // weiche Linie durch eine Kette
  if (P.length<2) return `M${f(P[0][0])} ${f(P[0][1])}h.1`;
  const Q=closed?[...P,P[0],P[1]]:P, p=v=>v.map(f).join(' '); let d=closed?'M'+p(mid(Q[0],Q[1])):`M${p(Q[0])}L${p(mid(Q[0],Q[1],.62))}`;
  for (let i=1;i<Q.length-1;i++) d+=closed?`Q${p(Q[i])} ${p(mid(Q[i],Q[i+1]))}`:`L${p(mid(Q[i-1],Q[i],.62))}Q${p(Q[i])} ${p(mid(Q[i],Q[i+1],.38))}`;
  return closed?d:d+'L'+p(Q[Q.length-1]);
}
// Fuchs: welche Nachbarn wirklich zählen (je Art der erste, bei Paaren die ersten zwei)
function counted(card,it,B){ if (card==='C') return new Set(it.near); const n={}, max=card==='A'?1:2; return new Set((it.near||[]).filter(k=>{ const a=B.map.get(k).animal; n[a]=(n[a]||0)+1; return n[a]<=max; })); }
// Formen eines Belegs: [{c:Art, d:Pfad, n:Länge}]
function forms(kind,card,it,B){
  const P=it.cells.map(B.at), n=P.length, dot=`M${f(P[0][0])} ${f(P[0][1])}h.1`;
  if (kind==='bear') return n===1?[{c:'den',d:dot,n:1}]:pairs(it.cells).map(([a,b])=>({c:'den',d:line(B.at(a),B.at(b)),n:1}));
  if (kind==='elk'){
    if (n===1) return [{c:'solo',d:dot,n:1}];
    if (card==='A'||n===2&&card!=='D') return [{c:'bar',d:line(P[0],P[n-1]),n:n-1}];
    if (card==='B') return [{c:'shape',d:'M'+P.map(p=>p.map(f).join(' ')).join('L')+'Z',n}];
    if (card==='C') return pairs(it.cells).map(([a,b])=>({c:'bar',d:line(B.at(a),B.at(b)),n:1}));
    const c=near(it.cells[0]).findIndex((m,i)=>it.cells.every((k,j)=>near(m)[(i+3+j)%6]===k)), R=f(S3*K);
    if (c<0) return pairs(it.cells).map(([a,b])=>({c:'bar',d:line(B.at(a),B.at(b)),n:1}));
    return [{c:'bar',d:`M${P[0].map(f).join(' ')}`+[...P.slice(1),...(n===6?[P[0]]:[])].map(p=>`A${R} ${R} 0 0 1 ${p.map(f).join(' ')}`).join(''),n}];
  }
  if (kind==='salmon'){ const c=chain(it.cells), ring=n>2&&touch(c[0],c[n-1]); return [{c:'run',d:river(c.map(B.at),ring),n},...(it.near||[]).map(k=>({c:'ray',d:line(B.at(k),B.at(c.find(m=>touch(m,k)))),n:1,k}))]; }
  if (kind==='hawk') return it.line?[{c:'sight',d:line(...it.line.map(B.at)),n:2,ends:it.line.map(B.at)}]:[{c:'realm',d:dot,n:1}];
  const yes=counted(card,it,B), src=k=>it.cells.find(c=>touch(c,k));
  return [...(n>1?[{c:'den',d:line(P[0],P[1]),n:1}]:[]),...(it.near||[]).map(k=>({c:yes.has(k)?'ray':'thin',d:line(B.at(k),B.at(src(k))),n:1,k}))];
}
const plateW = (text,h) => Math.max(h*1.35,h*.62*(String(text).length+.8));
// Freier Platz für ein Schild (w×h) neben seiner Gruppe: nichts Wichtiges verdecken, im Blatt bleiben
function spot(P,c,B,busy,tags,segs,w,h,far=[56,70,84,100]){
  const cand=[], gap=(p,q)=>Math.hypot(Math.max(0,Math.abs(p[0]-q[0])-w/2),Math.max(0,Math.abs(p[1]-q[1])-h/2)), dots=segs.flatMap(([a,b])=>[.12,.25,.38,.5,.62,.75,.88].map(k=>mid(a,b,k)));
  for (const p of P) for (let i=0;i<24;i++) for (const R of far) cand.push([p[0]+R*Math.cos(i*Math.PI/12),p[1]+R*Math.sin(i*Math.PI/12)]);
  const cost=p=>{ let s=Math.min(...P.map(q=>dist(p,q)))*.5+dist(p,c)*.35; for (const b of busy){ const g=gap(p,b); if (g<25) s+=90+(25-g)*14; } for (const d of dots) if (gap(p,d)<9) s+=60;
    for (const t of tags) if (Math.abs(p[0]-t[0])<(w+t[2])/2+5&&Math.abs(p[1]-t[1])<(h+t[3])/2+5) s+=700; const ox=Math.max(0,B.x0-p[0]+w/2-14,p[0]+w/2-B.x0-B.w-14), oy=Math.max(0,B.y0-p[1]+h/2-14,p[1]+h/2-B.y0-B.h-14); return s+(ox+oy)*9; };
  return cand.reduce((b,p)=>{ const s=cost(p); return s<b[1]?[p,s]:b; },[c,Infinity])[0];
}
const plate = (x,y,text,h,t,cls='') => { const w=plateW(text,h); return `<g transform="translate(${f(x)} ${f(y)})"><g class="rv-p ${cls}" ${at(t)}><rect x="${f(-w/2)}" y="${f(-h/2)}" width="${f(w)}" height="${f(h)}" rx="${f(h*.3)}"/><text y="${f(h*.27)}" font-size="${f(h*.76)}">${text}</text></g></g>`; };
const badge = (x,y,n,r,t) => `<g transform="translate(${f(x)} ${f(y)})"><g class="rv-p rv-st" ${at(t)}><circle r="${f(r)}"/><text y="${f(r*.5)}" font-size="${f(r*1.4)}">${n}</text></g></g>`;

// Eine Tierwertung zeichnen. Ergebnis: {svg, marks:[[Zeit,Punkte]], end}
function animalArt(kind,card,B,s,t0,u){
  const items=B.animals[kind].items, good=items.filter(i=>(i.pts||i.first)&&i.cells.length), marks=[], big=s>=.42, tagH=clamp(24,u*1.15/s,48), r0=clamp(13,u*.55/s,18);
  const F=good.map(i=>forms(kind,card,i,B)), dur=good.map((it,i)=>kind==='salmon'?.35+it.cells.length*.26:kind==='hawk'?(it.line?1:.6):kind==='fox'?.5+Math.min(6,it.near?.length||0)*.12:kind==='elk'?.45+it.cells.length*.2:.4+it.cells.length*.16);
  const q=Math.min(1,4.2/(sumOf(dur)+good.length*.2)), layer={lit:'',ink:'',top:'',disc:'',tag:''}, seen=new Set(), busy=good.flatMap(i=>[...i.cells,...(i.near||[])]).map(B.at), segs=F.flat().flatMap(o=>o.ends?[o.ends]:[]), tags=[];
  good.forEach(it=>pairs(it.cells).forEach(([a,b])=>segs.push([B.at(a),B.at(b)])));
  const stations=good.map(it=>{ const order=kind==='salmon'?chain(it.cells):it.cells; if (!big||order.length<2||!(kind==='salmon'||kind==='elk'&&card!=='B')) return [];   // Stationen durchzählen, abseits der Linie
    return order.map(k=>{ const [x,y]=B.at(k), dirs=near(k).map((n,e)=>it.cells.includes(n)?e*60:null).filter(v=>v!=null), a=[270,300,240,330,210,0,180,30,150,60,120,90].map((v,i)=>[v,Math.min(180,...dirs.map(d=>Math.abs((v-d+540)%360-180)))-i*4]).sort((a,b)=>b[1]-a[1])[0][0]*Math.PI/180; return [x+Math.cos(a)*27,y+Math.sin(a)*27]; }); });
  busy.push(...stations.flat()); let t=t0;
  const lit=(k,d,full=true)=>{ if (seen.has(k)) return; seen.add(k); const m=B.map.get(k), [x,y]=B.at(k); layer.lit+=`<g class="rv-l" ${at(d)}>${tile(m,full,x,y)}<polygon points="${poly(x,y)}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>`; };
  const animal=(k,d,cls='rv-l',r=23,more='')=>{ const m=B.map.get(k), [x,y]=B.at(k); if (m?.animal) layer.disc+=`<g class="${cls}" style="--d:${d.toFixed(2)}s${more}">${disc(m.animal,x,y,r)}</g>`; };
  good.forEach((it,i)=>{ const D=dur[i]*q, order=kind==='salmon'?chain(it.cells):it.cells, stepT=D/(order.length+(it.near?.length||0)*.5+.6), when=new Map(order.map((k,j)=>[k,t+j*stepT])), endT=t+D, c=middle(it.cells.map(B.at));
    for (const k of it.cells){ lit(k,when.get(k)); const p=B.at(k), l=dist(p,c)||1; animal(k,when.get(k),kind==='bear'&&it.cells.length>1?'rv-hug':'rv-l',it.cells.length===1&&kind==='fox'?27:24,`;--x:${f((p[0]-c[0])/l*16)}px;--y:${f((p[1]-c[1])/l*16)}px`); }
    F[i].forEach((o,j)=>{ const a=t+(o.k?.18+j*stepT*.5:0), len=Math.max(.25,o.k?.4:D*.8);
      if (o.c==='den'){ layer.ink+=wire(o.d,INK,72,a,len,'z1')+wire(o.d,PAPER,62,a,len,'z2'); }
      else if (o.c==='solo') layer.top+=`<circle class="rv-l" cx="${f(c[0])}" cy="${f(c[1])}" r="32" fill="none" stroke="${INK}" stroke-width="6" ${at(a)}/>`;
      else if (o.c==='realm') layer.top+=`<g class="rv-ring" ${at(a)}><circle cx="${f(c[0])}" cy="${f(c[1])}" r="66" fill="${PAPER}" fill-opacity=".45" stroke="${INK}" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round"/></g>`;
      else if (o.c==='shape') layer.top+=`<path class="rv-l" d="${o.d}" fill="${PAPER}" fill-opacity=".55" ${at(endT-.2)}/>`+wire(o.d,PAPER,24,a,len)+wire(o.d,INK,13,a,len);
      else if (o.c==='sight'){ const [p,z]=o.ends, l=dist(p,z), u=[(z[0]-p[0])/l,(z[1]-p[1])/l], a1=[p[0]+u[0]*27,p[1]+u[1]*27], z1=[z[0]-u[0]*27,z[1]-u[1]*27], tip=(e,s)=>`M${f(e[0]+s*u[0]*15-u[1]*11)} ${f(e[1]+s*u[1]*15+u[0]*11)}L${f(e[0])} ${f(e[1])}L${f(e[0]+s*u[0]*15+u[1]*11)} ${f(e[1]+s*u[1]*15-u[0]*11)}`;
        layer.top+=wire(line(a1,z1),PAPER,24,a,D*.7)+wire(line(a1,z1),INK,11,a,D*.7)+`<path class="rv-l" d="${tip(a1,1)}${tip(z1,-1)}" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" ${at(a+D*.62)}/>`;
        layer.tag+=`<g class="rv-fly" style="--d:${a.toFixed(2)}s;--t:${(D*.7).toFixed(2)}s;--x:${f(z[0]-p[0])}px;--y:${f(z[1]-p[1])}px">${disc('hawk',p[0],p[1],30)}</g>`; }
      else if (o.c==='ray'||o.c==='thin'){ const y=o.c==='ray'; layer.top+=wire(o.d,PAPER,y?19:9,a,len)+wire(o.d,INK,y?9:3.5,a,len); }
      else layer.top+=wire(o.d,PAPER,26,a,len)+wire(o.d,INK,14,a,len);
      if (o.k){ lit(o.k,a); const p=B.at(o.k), g=B.at(it.cells.find(m=>touch(m,o.k))); if (!seen.has('d'+o.k)){ seen.add('d'+o.k); animal(o.k,a,B.map.get(o.k).animal===kind?'rv-l':'rv-lean',23,`;--x:${f((g[0]-p[0])*.16)}px;--y:${f((g[1]-p[1])*.16)}px`); } } });
    if (kind==='hawk'&&it.near) it.near.forEach((k,j)=>{ lit(k,t+.4+j*.12); animal(k,t+.4+j*.12); });
    stations[i].forEach((p,j)=>layer.tag+=badge(p[0],p[1],j+1,r0,when.get(order[j])+.12));
    if (kind==='fox'&&it.cells.length===1){ const [x,y]=B.at(it.cells[0]); layer.tag+=big?plate(x,y+27,'+'+it.pts,tagH*.9,endT):`<g transform="translate(${f(x)} ${f(y)})"><g class="rv-p rv-coin" ${at(endT)}><circle r="30"/><text y="15" font-size="42">${it.pts}</text></g></g>`; }
    else if (it.pts){ const w=plateW('+'+it.pts,tagH), P=it.line?[c]:it.cells.map(B.at), p=spot(P,c,B,busy,tags,segs,w,tagH,it.line?[tagH*.6,tagH*.85,tagH*1.2]:undefined); tags.push([...p,w,tagH]); layer.tag+=plate(p[0],p[1],'+'+it.pts,tagH,endT); }
    marks.push([endT,it.pts]); t=endT+.2*q; });
  for (const i of items) if (i.pts&&!i.cells.length){ marks.push([t+.2,i.pts]); t+=.5; }
  const ink=layer.ink.match(/<path[^>]*>/g)||[];
  return {svg:B.tiles.length?svg(B,'rv-over',layer.lit+ink.filter(p=>p.includes('z1')).join('')+ink.filter(p=>p.includes('z2')).join('')+layer.top+layer.disc+layer.tag):'',marks,end:marks.length?marks[marks.length-1][0]:t0+.5};
}
// Gebiet fluten: von einem Ende her Plättchen für Plättchen, jedes bekommt seine Nummer
function habitatArt(h,B,s,t0,beat,u){
  const cells=B.habitats[h].cells; if (!cells.length) return {draw:()=>'',marks:[],end:t0};
  const walk=from=>{ const seen=new Map([[from,null]]), out=[from]; for (const k of out) for (let e=0;e<6;e++){ const n=joined(B,k,e,h); if (n&&!seen.has(n)){ seen.set(n,[k,e]); out.push(n); } } return {out,seen}; };
  const {out,seen}=walk(walk(cells[0]).out.slice(-1)[0]), r=clamp(15,7/s,22), from=new Map();
  const spotOf=k=>{ const t=B.map.get(k), [x,y]=B.at(k), a=half(t,h); if (a==null) return [x,y]; const w=(a+1)*Math.PI/3; return [x+21*Math.cos(w),y+21*Math.sin(w)]; };
  let lit='', lines='', nums=''; const marks=[];
  out.forEach((k,i)=>{ const t=B.map.get(k), [x,y]=B.at(k), a=half(t,h), d=t0+i*beat, p=spotOf(k); marks.push([d,1]);
    let rimD=''; for (let e=0;e<6;e++) if (edge(t,e)===h&&!joined(B,k,e,h)) rimD+=`M${corner(x,y,e)}L${corner(x,y,e+1)}`; if (a!=null) rimD+=`M${corner(x,y,a)}L${corner(x,y,a+3)}`;
    lit+=`<g class="rv-l" ${at(d)}><polygon points="${a==null?poly(x,y):poly(x,y,a,4)}" fill="${fill(h,true)}"/><path d="${rimD}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></g>`;
    const up=seen.get(k); if (up){ const [b,e]=up, [bx,by]=B.at(b), w=e*Math.PI/3, m=[bx+S3/2*K*Math.cos(w),by+S3/2*K*Math.sin(w)], q=spotOf(b), D=`M${f(q[0])} ${f(q[1])}Q${f(m[0])} ${f(m[1])} ${f(p[0])} ${f(p[1])}`; lines+=wire(D,INK,13,d-beat*.6,beat*1.2)+wire(D,PAPER,6,d-beat*.6,beat*1.2); }
    nums+=`<g transform="translate(${f(p[0])} ${f(p[1])})"><g class="rv-p rv-nr" ${at(d+.05)}><circle r="${f(r)}"/><text y="${f(r*.49)}" font-size="${f(r*(i>8?1.2:1.4))}">${i+1}</text></g></g>`; });
  const seal=(bon,first,t)=>{ const R=clamp(36,u*1.75/s,66), P=out.map(B.at), nums=out.map(spotOf), p=spot(P,middle(P),B,nums,[],[],R*1.75,R*1.9,[60,76,92,110]); return `<g transform="translate(${f(p[0])} ${f(p[1])})"><g class="rv-seal ${first?'':'two'}" ${at(t)}><polygon points="${poly(0,0,0,6,f(R))}"/><text y="${f(R*.3)}" font-size="${f(R*.86)}">+${bon}</text></g></g>`; };
  return {svg:'',draw:more=>svg(B,'rv-over',lit+lines+nums+more),seal,marks,end:t0+(out.length-1)*beat+.3};
}
// Schlussbild: alle Verbindungen aller Tiere, jede Art mit eigener Farbe und eigenem Strich
function allArt(B,cards,o={}){
  if (!B.tiles.length) return '';
  const {t0=0,label='',build=false}=o, P=B.tiles.map(t=>[t,...xy(t.q,t.r)]), c=[B.x0+B.w/2,B.y0+B.h/2]; if (build) P.sort((a,b)=>dist([a[1],a[2]],c)-dist([b[1],b[2]],c));
  const under=['',''], top=['',''], dots=[]; let t=t0+(build?P.length*.05+.3:0);
  for (const a of ANIMALS) for (const it of B.animals[a].items) if ((it.pts||it.first)&&it.cells.length){ for (const w of forms(a,cards[a],it,B)){ const col=LINE[a], d=build?.5:.01;
      if (w.c==='den'&&a==='bear'){ under[0]+=wire(w.d,INK,66,t,d); under[1]+=wire(w.d,col,56,t,d); }
      else if (w.c==='den'){ top[0]+=wire(w.d,INK,20,t,d); top[1]+=wire(w.d,col,12,t,d); }
      else if (w.c==='solo') top[1]+=`<circle class="rv-l" cx="${w.d.slice(1).split(/[ h]/)[0]}" cy="${w.d.split(/[ h]/)[1]}" r="28" fill="none" stroke="${INK}" stroke-width="10" ${at(t)}/><circle class="rv-l" cx="${w.d.slice(1).split(/[ h]/)[0]}" cy="${w.d.split(/[ h]/)[1]}" r="28" fill="none" stroke="${col}" stroke-width="5" ${at(t)}/>`;
      else if (w.c==='realm') top[0]+=`<circle class="rv-l" cx="${w.d.slice(1).split(/[ h]/)[0]}" cy="${w.d.split(/[ h]/)[1]}" r="34" fill="none" stroke="${INK}" stroke-width="5" stroke-dasharray="1 9" stroke-linecap="round" ${at(t)}/>`;
      else if (w.c==='sight'){ const [p,z]=w.ends; top[0]+=wire(line(p,z),INK,15,t,d); const n=Math.round(dist(p,z)/17); for (let i=1;i<n;i++){ const m=mid(p,z,i/n); dots.push(`<circle class="rv-l" cx="${f(m[0])}" cy="${f(m[1])}" r="4.6" fill="#8fe0ff" ${at(t+d*i/n)}/>`); } }
      else if (w.c==='thin') continue;
      else { const ray=w.c==='ray'; top[0]+=wire(w.d,INK,ray?11:22,t,d); top[1]+=wire(w.d,col,ray?5.5:13,t,d); } } if (build) t+=.12; }
  return svg(B,'rv-all',`<path d="${hexes(B,9)}" fill="var(--dark)"/>`+P.map(([m,x,y],i)=>`<g class="${build?'rv-l':''}" ${build?at(t0+i*.05):''}>${tile(m,true,x,y)}<polygon points="${poly(x,y)}" fill="${o.wash?PAPER:'none'}" fill-opacity="${o.wash||0}" stroke="${INK}" stroke-opacity=".55" stroke-width="2"/></g>`).join('')
    +`<path class="${build?'rv-l':''}" ${build?at(t0+P.length*.05):''} d="${rim([...B.map.keys()])}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    +under.join('')+top.join('')+dots.join('')+P.filter(p=>p[0].animal).map(([m,x,y],i)=>`<g class="${build?'rv-l':''}" ${build?at(t0+.2+i*.05):''}>${disc(m.animal,x,y)}</g>`).join(''),label);
}

/* ---------- Kurze Begründungen ---------- */
const num = i => +(i.text.match(/\d+/)||[0])[0];
function reason(kind,card,r,n,sizes,i){
  if (kind==='cones') return r.cones?'1 Punkt je Zapfen':'keiner übrig';
  if (HABITATS.includes(kind)){ const {pts,bonus}=r.habitats[kind]; if (!pts) return 'kein Gebiet'; if (!bonus) return pts+' Plättchen'; const max=Math.max(...sizes), tie=sizes.filter(v=>v===pts).length>1;
    return `${pts} + ${bonus} `+(n===1?'Bonus ab 7':tie?'bei Gleichstand':pts===max?'fürs größte Gebiet':'fürs zweitgrößte'); }
  const all=r.animals[kind].items, good=all.filter(x=>(x.pts||x.first)&&x.cells.length), z=good.map(x=>x.cells.length).sort((a,b)=>b-a), g=good.length, singles=z.filter(v=>v===1).length, more=z.filter(v=>v>1), own=all.filter(x=>x.cells.length).length;
  const one=singles?[singles+' einzeln']:[], pl=(k,a,b)=>k===1?a:k+' '+b;
  if (!own) return 'keine '+PLURAL[kind];
  if (kind==='bear'){ if (!g) return card==='A'?'kein Paar':card==='B'?'keine Dreiergruppe':'keine passende Gruppe'; if (card==='A') return pl(g,'1 Paar','Paare'); if (card==='B') return pl(g,'1 Dreiergruppe','Dreiergruppen'); if (all.some(x=>!x.cells.length&&x.pts)) return g+' Gruppen + 3 für alle Größen'; return [...(more.length?[(more.length>1?'Gruppen aus ':'Gruppe aus ')+list(more)]:[]),...one].join(', '); }
  if (kind==='elk'){ if (card==='B'){ const c=v=>z.filter(q=>q===v).length; return [[4,'Raute','Rauten'],[3,'Dreieck','Dreiecke'],[2,'Paar','Paare']].filter(([v])=>c(v)).map(([v,a,b])=>c(v)===1?(v===2?'1 ':'')+a:c(v)+' '+b).concat(one).join(', '); }
    const w=card==='A'?['Linie aus ','Linien aus ']:card==='C'?['Gruppe aus ','Gruppen aus ']:['Kreis aus ','Kreise aus ']; return [...(more.length?[w[+(more.length>1)]+list(more)]:[]),...one].join(', '); }
  if (kind==='salmon'){ if (!g) return 'keine gültige Kette'; if (card==='D') return `${g>1?'Ketten':'Kette'} aus ${list(z)}, ${sumOf(good.map(x=>x.near?.length||0))} Tiere daneben`; return [...(more.length?[(more.length>1?'Ketten aus ':'Kette aus ')+list(more)]:[]),...(singles?[singles+' einzeln']:[])].join(', '); }
  if (kind==='hawk'){ if (!g) return card==='A'?'keiner allein':'keine Sichtlinie'; return card==='A'?pl(g,'1 Bussard','Bussarde')+' für sich':card==='B'?pl(g,'1 Bussard','Bussarde')+' mit Sicht':card==='C'?pl(g,'1 Sichtlinie','Sichtlinien'):g===1?num(good[0])+(num(good[0])===1?' Tierart':' Tierarten')+' dazwischen':g+' Paare mit Sicht'; }
  if (!g) return card==='A'||card==='C'?'keine Tiere daneben':'keine Tier-Paare';
  const p=good.map(x=>x.pts).sort((a,b)=>b-a); return card==='A'?p.join(' + ')+(p.length===1&&p[0]===1?' Tierart':' Tierarten'):card==='C'?p.join(' + ')+' gleiche Tiere':card==='D'?(g===1?`Fuchs-Paar mit ${num(good[0])} Tier-Paar`+(num(good[0])===1?'':'en'):g+' Fuchs-Paare'):good.map(num).sort((a,b)=>b-a).join(' + ')+(g===1&&num(good[0])===1?' Tier-Paar':' Tier-Paare');
}
const part = (r,k) => k==='cones'?r.cones:k==='end'?0:ANIMALS.includes(k)?r.animals[k].pts:r.habitats[k].pts+r.habitats[k].bonus;
const upTo = (r,n) => sumOf(STEPS.slice(0,n).map(k=>part(r,k)));

/* ---------- Bogenaufteilung: größte gemeinsame Plättchengröße suchen ---------- */
const splits = n => n?Array.from({length:n},(_,i)=>i+1).flatMap(a=>splits(n-a).map(r=>[a,...r])):[[]];
function plan(turns,W,H,L){                             // turns: je Landschaft drei Drehungen {w,h}; L: {h Schild unten, w Schild daneben, min, gap}
  const n=turns.length; let best=null; const combos=turns.reduce((a,_)=>a.flatMap(c=>[0,1,2].map(k=>[...c,k])),[[]]);
  for (const parts of splits(n)) for (let m=0;m<1<<parts.length;m++) for (const rot of combos){
    let s=9, i=0, sumH=0, fixH=(parts.length-1)*L.gap, ok=true;
    parts.forEach((c,r)=>{ const side=m>>r&1, b=rot.slice(i,i+c).map((k,j)=>turns[i+j][k]); i+=c; const room=W-(c-1)*L.gap-(side?c*L.w:0); if (room<=0||!side&&c*L.min+(c-1)*L.gap>W) ok=false; s=Math.min(s,room/sumOf(b.map(x=>x.w))); sumH+=Math.max(...b.map(x=>x.h)); fixH+=side?0:L.h; });
    s=Math.min(s,(H-fixH)/sumH,L.max||9); if (!ok||s<=0) continue;
    const score=s*.955**rot.filter(Boolean).length*(1-.03*(Math.max(...parts)-Math.min(...parts)))*(n>3&&parts.length>2?.93:1)*(m&&m<(1<<parts.length)-1?.95:1); if (!best||score>best.score*1.0001) best={score,s,parts,m,rot};
  }
  if (!best) best={s:.1,parts:[n],m:0,rot:turns.map(()=>0)};
  const {s,parts,m,rot}=best, cells=[]; let i=0; const hs=parts.map((c,r)=>{ const b=Array.from({length:c},(_,j)=>turns[i+j][rot[i+j]]); i+=c; return Math.max(...b.map(x=>x.h))*s+(m>>r&1?0:L.h); }), slack=Math.max(0,(H-sumOf(hs)-(parts.length-1)*L.gap)/(parts.length+1)); let y=slack; i=0;
  parts.forEach((c,r)=>{ const side=m>>r&1, b=Array.from({length:c},(_,j)=>({i:i+j,k:rot[i+j],...turns[i+j][rot[i+j]]})); i+=c; const ws=b.map(x=>side?x.w*s+L.w:Math.max(x.w*s,L.min)), free=Math.max(0,(W-sumOf(ws)-(c-1)*L.gap)/c); let x=0;
    b.forEach((o,j)=>{ const w=ws[j]+free, bw=o.w*s, bh=o.h*s, h=hs[r], mh=side?h:h-L.h, lw=side?L.w-L.gap*.6:w; const left=side?x+free/2:x+(w-bw)/2;
      cells.push({i:o.i,k:o.k,s,side:!!side,map:[left,y+(mh-bh)/2,bw,bh],lab:side?[left+bw+L.gap*.6,y,lw,h]:[x+(w-lw)/2,y+mh,lw,L.h],cell:[x,y,w,h]}); x+=w+L.gap; }); y+=hs[r]+L.gap+slack; });
  return {s,cells};
}
const box = b => `left:${f(b[0])}px;top:${f(b[1])}px;width:${f(b[2])}px;height:${f(b[3])}px`;

/* ---------- Druckformen: Höhenzüge als wiederholte Kante ---------- */
const seed = n => { let x=n; return ()=>(x=(x*16807)%2147483647)/2147483647; };
function skyline(type){ const r=seed({spruce:7,grass:23,reed:41}[type]||3);
  if (type==='peaks') return 'M0 80V52L34 24 50 38 92 4 126 44 150 30 186 60 214 34 236 46 276 10 318 54 338 42 360 52V80Z';
  if (type==='wave') return 'M0 80V34Q30 10 60 34T120 34T180 34T240 34T300 34T360 34V80Z';
  if (type==='hill') return 'M0 80V46C50 46 70 20 130 22S220 58 270 50 330 46 360 46V80Z';
  let d='M0 80V56', x=0;
  if (type==='spruce'){ while (x<352){ const w=Math.min(360-x,20+r()*16), h=26+r()*40, b=56, c=x+w/2; d+=`L${f(x+w*.12)} ${b}L${f(x)} ${b}L${f(c-w*.2)} ${f(b-h*.38)}H${f(c-w*.34)}L${f(c-w*.1)} ${f(b-h*.7)}H${f(c-w*.2)}L${f(c)} ${f(b-h)}L${f(c+w*.2)} ${f(b-h*.7)}H${f(c+w*.1)}L${f(c+w*.34)} ${f(b-h*.38)}H${f(c+w*.2)}L${f(x+w)} ${b}`; x+=w; } return d+'L360 56V80Z'; }
  while (x<350){ const w=9+r()*13, h=type==='reed'?22+r()*28:10+r()*18, l=(r()-.5)*10; d+=type==='reed'?`L${f(x)} 56L${f(x+w*.35+l*.4)} ${f(56-h)}q1.6 -14 3.2 0L${f(x+w*.6)} 56`:`L${f(x)} 56Q${f(x+w*.4)} ${f(56-h*.4)} ${f(x+w*.5+l)} ${f(56-h)}Q${f(x+w*.7)} ${f(56-h*.4)} ${f(x+w)} 56`; x+=w; }
  return d+'L360 56V80Z'; }
const EDGE = {bear:'spruce',elk:'grass',salmon:'wave',hawk:'peaks',fox:'spruce',M:'peaks',F:'spruce',P:'grass',W:'reed',R:'wave',cones:'spruce',race:'peaks',end:'peaks',pic:'spruce',sheet:'hill'};
const band = (type,color) => `background-image:url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 80" width="1440" height="80"><g fill="${color}"><path id="k" d="${skyline(type)}"/><use href="#k" x="360"/><use href="#k" x="720"/><use href="#k" x="1080"/><path d="M0 57H1440V80H0z"/></g></svg>`).replace(/'/g,'%27')}&quot;)`;
const CONE = '<svg viewBox="0 0 40 48" aria-hidden="true"><use href="#cone"/></svg>';
const icon = (k,size) => ANIMALS.includes(k)?token(k,size):HABITATS.includes(k)?land(k,size):k==='cones'?`<svg class="tok" width="${size}" height="${size}" viewBox="-4 0 48 48" aria-hidden="true"><use href="#cone" width="40" height="48"/></svg>`:`<svg class="tok" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M11 37V4M11 6C19 1 25 11 35 6V22C25 27 19 17 11 22" fill="#f8c84c" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const SHIRT = ['#d9513c','#2f8f6b','#e58a1f','#7a5ba6'];
const canoe = (n,man,i=0) => `<svg class="rv-hull" viewBox="0 ${man?-42:0} 100 ${man?90:44}" aria-hidden="true">${man?`<g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M33 16C33-4 39-13 50-13S67-4 67 16Z" fill="${SHIRT[i%4]}"/><path d="M44-14 50-6 56-14" fill="#f8c84c"/><circle cx="50" cy="-20" r="8.500" fill="${PAPER}"/><path d="M47-19v.1M53-19v.1" stroke-width="3" stroke-linecap="round"/><path d="M41-28C40-39 45-42 50-38C55-42 60-39 59-28Z" fill="#a8713a"/><path d="M31-27Q50-32 69-27Q50-22 31-27Z" fill="#a8713a"/></g>`:''}<path d="M2 4C12 11 22 12 50 12S88 11 98 4C102 24 90 40 50 40S-2 24 2 4Z" fill="var(--boat)" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><text x="${man?45:50}" y="34" data-n>${n}</text>${man?`<g class="rv-paddle"><path d="M62-8 80 32" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M62-8 80 32" stroke="#f8c84c" stroke-width="4" stroke-linecap="round"/><path d="M76 27l10 13q3 7-3 8t-7-5l-3-13z" fill="#f8c84c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g>`:''}</svg>`;

/* ---------- Zustand ---------- */
let S = null; const same = (a,b) => a===b||JSON.stringify(a)===JSON.stringify(b);
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const later = (fn,s) => S.T.push(setTimeout(fn,s*1000));
const stop = () => { S.T.forEach(clearTimeout); S.T=[]; cancelAnimationFrame(S.raf); };
const nm = i => esc(S.game.players[i].name||'Spieler '+(i+1));
const rankOf = i => 1+S.res.players.filter(x=>{ const y=S.res.players[i]; return x.total>y.total||x.total===y.total&&x.cones>y.cones; }).length;

function prepare(game){ S.game=game; S.res=Cascadia.game(game.cards,game.players); S.turns=game.players.map((p,i)=>[0,1,2].map(k=>lay(p,S.res.players[i],k))); S.sum=null;
  const top=Math.max(10,...S.res.players.map(r=>r.total)); S.goal=Math.ceil((top+4)/10)*10; }
function measure(){ const W=S.el.clientWidth, H=S.el.clientHeight, u=clamp(12.4,Math.sqrt(W*H)/50,29), n=S.game.players.length, tall=W<H*1.1, slim=W<600||W<960&&H>W;
  Object.assign(S,{W,H,u,tall,slim,head:u*(tall?6.9:4.9),bar:0,lane:u*(tall&&H>700?1.6:1.4),stream:0}); S.stream=S.lane*n+u*1.55; S.el.style.setProperty('--bar0',f(slim?Math.max(96+Math.min(20,H*.022),u*7.5):Math.max(56,u*3.4)+u*.9)+'px'); S.bar=S.nav.offsetHeight; S.el.style.setProperty('--u',f(u)+'px'); S.el.classList.toggle('tall',tall); S.el.classList.toggle('slim',slim);
  S.el.style.setProperty('--bar',f(S.bar)+'px'); S.el.style.setProperty('--stream',f(S.stream)+'px'); S.el.style.setProperty('--lane',f(S.lane)+'px'); S.el.style.setProperty('--head',f(S.head)+'px');
  S.plan=plan(S.turns,W-u*1.6,H-S.bar-S.stream-S.head-u*.6,{h:u*3.75,w:u*9.4,min:u*11.6,gap:u*.9,wide:u*17}); }

/* ---------- Blätter ---------- */
function sheet(k,cls,html){ const [c,dark,light]=FIELD[k], e=el(`rv-sheet ${cls}`,`<i class="rv-edge" style="${band(EDGE[k],c)}"></i><i class="rv-hill far" style="${band(k==='end'?'peaks':EDGE[k]==='wave'?'hill':EDGE[k]==='peaks'?'hill':'peaks',dark)}"></i><i class="rv-hill" style="${band(EDGE[k],dark)}"></i>${html}`);
  e.style.cssText=`--c:${c};--dark:${dark};--light:${light}`; return e; }
function lift(e,dir,still){                              // neues Blatt schiebt sich herauf; zurück: das alte sinkt weg
  const old=[...S.sheets.children].filter(x=>!x.classList.contains('rv-pre')), top=old[old.length-1]; [...S.sheets.children].forEach(x=>x!==top&&x.remove()); if (top) top.classList.remove('rv-in');
  if (still){ e.classList.add('rv-still'); S.sheets.replaceChildren(e); return 0; }
  if (dir<0&&top){ S.sheets.prepend(e); top.classList.add('rv-out'); setTimeout(()=>top.remove(),760); return .55; }
  const pre=el('rv-sheet rv-pre rv-in',e.querySelector('.rv-edge').outerHTML); pre.firstChild.setAttribute('style',band(EDGE[e.dataset.k]||'hill',e.style.getPropertyValue('--light')).replace(/&quot;/g,'"')); pre.style.cssText=`--c:${e.style.getPropertyValue('--light')}`;
  e.classList.add('rv-in'); S.sheets.append(pre,e); setTimeout(()=>{ pre.remove(); top?.remove(); },1000); return .85; }

function head(k,end){ const card=S.game.cards[k], an=ANIMALS.includes(k), n=S.game.players.length, [rule,word,scale]=an?RULE[k][card]:k==='cones'?['1 Punkt für jeden übrigen Zapfen','',[]]:['Größtes Gebiet, 1 Punkt je Plättchen','Bonus',n===1?[['ab 7','+2']]:n===2?[['1.','+2']]:[['1.','+3'],['2.','+1']]], sum=an&&(k==='bear'&&card==='A'||k==='hawk'&&'AB'.includes(card)), got=new Set(an?S.res.players.flatMap(r=>sum?[r.animals[k].pts]:r.animals[k].items.filter(i=>i.cells.length).map(i=>i.pts)):[]);
  return `<header class="rv-head"><span class="rv-ico">${icon(k,100)}</span><h2>${an?PLURAL[k]:NAME[k]||'Zapfen'}</h2><p>${an?`<b>Karte ${card}</b> `:''}${rule}</p>${scale.length?`<div class="rv-scale"><span>${word}</span>${scale.map(([a,b])=>`<span><i>${a}${got.has(b)?`<u ${at(end)}>${a}</u>`:''}</i>${b}</span>`).join('')}<span>${an?'Punkte':''}</span></div>`:''}</header>`; }
function label(c,i,k,why){ return `<div class="rv-lab ${c.side?'side':''}" style="${box(c.lab)}"><b>${nm(i)}</b><strong data-i="${i}">${part(S.res.players[i],k)?'+'+part(S.res.players[i],k):'0'}</strong><small>${why}</small></div>`; }

const room = c => c.side?c.map[2]:c.cell[2]*.94;                       // Breite für die Zapfen
function scene(k){                                       // ein Wertungsblatt; liefert {node, t:Ende, marks je Spieler}
  const an=ANIMALS.includes(k), hab=HABITATS.includes(k), n=S.game.players.length, sizes=hab?S.res.players.map(r=>r.habitats[k].pts):[], t0=.35, max=Math.max(1,...sizes), beat=Math.min(.24,3.4/max), arts=[], cone=k==='cones'?Math.min(...S.plan.cells.map(c=>{ const m=S.res.players[c.i].cones, w=room(c), h=c.map[3]; return m?Math.max(...[1,2,3,4,5,6,7,8,9,10,11,12].map(q=>Math.min(w/q,h/Math.ceil(m/q)/1.2,h*.5))):1e4; })):0;
  const cells=S.plan.cells.map(c=>{ const i=c.i, r=S.res.players[i], B=S.turns[i][c.k]; let body='';
    if (k==='cones'){ const m=r.cones, cols=[Math.min(m,Math.max(1,Math.floor((room(c)+1)/cone))),cone]; arts[i]={marks:Array.from({length:m},(_,j)=>[t0+.3+j*.22,1]),end:t0+.4+m*.22};
      body=`<div class="rv-cones" style="--s:${f(cols[1])}px;width:${f(cols[0]*cols[1]+1)}px">${Array.from({length:m},(_,j)=>`<span ${at(t0+j*.22)}>${CONE}</span>`).join('')}</div>`; }
    else { const a=arts[i]=an?animalArt(k,S.game.cards[k],B,c.s,t0,S.u):habitatArt(k,B,c.s,t0,beat,S.u); body=sheetBoard(B,k,`Landschaft von ${nm(i)}`)+(a.svg||''); }
    return {c,i,r,B,body}; });
  let end=Math.max(...arts.map(a=>a.end)); if (hab) end+=.35;
  const html=cells.map(({c,i,r,body})=>{ if (hab){ const bon=r.habitats[k].bonus, a=arts[i]; body+=a.draw(bon&&a.seal?a.seal(bon,r.habitats[k].pts===max,end):''); if (bon) a.marks.push([end+.1,bon]); }
    return `<div class="rv-map ${k==='cones'?'heap':''}" style="${box(c.map)}">${body}</div>${label(c,i,k,reason(k,S.game.cards[k],r,n,sizes,i))}`; }).join('');
  const node=sheet(k,'rv-step rv-k-'+k,`${head(k,end)}<div class="rv-stage">${html}</div>`); node.dataset.k=k; return {node,end:end+(hab?.5:.25),marks:arts.map(a=>a.marks)};
}
function count(node,marks,shift,still){                  // Punkte zählen mit jedem Beleg hoch
  S.res.players.forEach((_,i)=>{ const b=node.querySelector(`strong[data-i="${i}"]`); if (!b) return; const total=sumOf(marks[i].map(m=>m[1])), set=(v,done)=>{ b.textContent=v?'+'+v:'0'; b.classList.toggle('nil',!v); b.parentNode.classList.add('on'); if (!still) b.animate([{transform:'scale(1.28)'},{transform:'none'}],{duration:260,easing:'cubic-bezier(.2,.8,.3,1)'}); };
    const why=()=>b.parentNode.classList.add('all'); if (still){ why(); return set(total); } let v=0; for (const [t,p] of marks[i]) later(()=>set(v+=p),shift+t); later(()=>{ if (!marks[i].length) set(0); why(); },shift+(marks[i].length?marks[i][marks[i].length-1][0]+.25:1.1)); });
}

/* ---------- Fluss mit Kanus ---------- */
function stream(){ const n=S.game.players.length; return `<i class="rv-bank"></i><i class="rv-waves"></i>${Array.from({length:Math.floor(S.goal/10)-1},(_,i)=>`<i class="rv-buoy ${(i+1)%2?'odd':''}" style="left:${f(xAt((i+1)*10))}px">${(i+1)*10}</i>`).join('')}${S.game.players.map((p,i)=>`<div class="rv-boat" data-b="${i}" style="top:${f(S.u*.5+i*S.lane)}px">${canoe(0)}<span class="fore">${nm(i)}</span><span class="aft">${nm(i)}</span></div>`).join('')}<div class="rv-fog">${['#c9dbe0','#dfe8e6','#f4f3ea'].map(c=>`<i style="--c:${c}"><i style="${band('hill',c)}"></i></i>`).join('')}<p>Nebel über dem Fluss. Wer liegt vorn?</p></div>`; }
// Echte Breite eines Textes, auch wenn sein Kasten ihn gerade abschneidet. scrollWidth rundet, die drei Punkte kommen aber schon ab einem Bruchteil eines Pixels.
const wide = e => { const g=document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().width; }, cut = e => wide(e)>e.getBoundingClientRect().width+.01;
const boatW = () => S.u*3.7, xAt = v => S.u*.7+boatW()/2+(S.W-S.u*1.4-boatW())*v/S.goal;
// Namen neben den Booten: rechts, und wo dort kein Platz ist, links
function berths(){ S.river.querySelectorAll('.rv-boat').forEach((b,i)=>{ const x=xAt(S.sum[i])-boatW()/2, right=S.W-x-boatW()-S.u, left=x-S.u, back=wide(b.querySelector('.fore'))+1>right&&left>right; b.classList.toggle('back',back); b.style.setProperty('--room',f(Math.max(back?left:right,S.u*4))+'px'); }); }
function sail(vals,dur=1.3){                             // Kanus zum neuen Stand fahren, Zahl zählt mit
  const from=S.sum||vals, best=Math.max(...vals); S.sum=vals; cancelAnimationFrame(S.raf2); berths();
  S.river.querySelectorAll('.rv-boat').forEach((b,i)=>{ const x=xAt(vals[i])-boatW()/2; b.style.transition=dur?`transform ${dur}s cubic-bezier(.45,.05,.25,1)`:'none'; b.style.transform=`translateX(${f(x)}px)`; b.classList.toggle('lead',best>0&&vals[i]===best&&vals.length>1); });
  const T=[...S.river.querySelectorAll('.rv-boat [data-n]')], t1=performance.now(); if (!dur) return T.forEach((t,i)=>t.textContent=vals[i]);
  const run=t=>{ const k=clamp(0,(t-t1)/dur/1000,1), e=1-(1-k)**3; T.forEach((n,i)=>n.textContent=Math.round(from[i]+(vals[i]-from[i])*e)); if (k<1) S.raf2=requestAnimationFrame(run); }; S.raf2=requestAnimationFrame(run); }

/* ---------- Schluss: Rennen, Plakat, Andenken ---------- */
function race(){ const n=S.game.players.length, H=S.H-S.bar, u=S.u, top=u*(S.tall?8.4:7.6), h=(H-top-u*1.7)/n, max=Math.max(1,...S.res.players.map(r=>r.total)), wb=raceW(), at=v=>u+wb/2+(S.W-u*2-wb)*v/max;
  const e=sheet('race','rv-race',`<i class="rv-ridge" style="${band('peaks','#4f8f86')};bottom:${f(H-top-1)}px;height:${f(u*(S.tall?4.6:3.3))}px"></i><i class="rv-ridge" style="${band('spruce','#1f5a4c')};bottom:${f(H-top-1)}px;height:${f(u*(S.tall?3.4:2.4))}px"></i><header class="rv-head plain"><h2 data-fit="2.500">${n>1?'Wer kommt am weitesten?':'Die letzte Fahrt'}</h2><p data-say>${n>1?'Der Nebel lichtet sich, alle starten an der Quelle.':'Der Nebel lichtet sich.'}</p></header>
   <div class="rv-water" style="top:${f(top)}px"><i class="rv-bank"></i>${Array.from({length:Math.floor(max/10)},(_,i)=>`<i class="rv-buoy ${(i+1)%2?'odd':''}" style="left:${f(at((i+1)*10))}px">${(i+1)*10}</i>`).join('')}${S.game.players.map((p,i)=>`<div class="rv-lane" style="top:${f(u*1.7+i*h)}px;height:${f(h)}px"><i class="rv-waves"></i><b>${nm(i)}</b><div class="rv-big" style="width:${f(wb)}px" data-l="${i}">${canoe(0,true,i)}<em></em></div></div>`).join('')}<div class="rv-mist">${['#c9dbe0','#dfe8e6','#f4f3ea'].map(c=>`<i style="--c:${c}"><i style="${band('hill',c)}"></i></i>`).join('')}</div></div>`); e.dataset.k='race'; return e; }
const raceW = () => { const n=S.game.players.length, h=(S.H-S.bar-S.u*(S.tall?10.1:9.3))/n; return Math.min(S.u*(S.tall?8:9)*(n<3?1.6:1),S.W*.4,h*.7/.9); };
function runRace(node,shift){ const R=S.res.players, tot=R.map(r=>r.total), stops=[...new Set(tot)].sort((a,b)=>a-b), max=stops[stops.length-1]||1, seg=[]; let t=shift+1.5, prev=0;
  stops.forEach((v,j)=>{ const left=stops.length-j, d=clamp(.7,3.4*(v-prev)/max,2.6)*(left===2?1.35:1)+(left===2?.5:0); seg.push([t,t+d,prev,v]); t+=d+(left===1?0:.35); prev=v; });
  const B=node.querySelectorAll('.rv-big'), T=[...B].map(b=>b.querySelector('[data-n]')), sayE=node.querySelector('[data-say]'), wb=raceW(), span=S.W-S.u*2-wb, done=new Set(), t1=performance.now(); let lastV=-1;
  const run=now=>{ const c=(now-t1)/1000; let v=0; for (const [a,b,p,q] of seg) if (c>=a) v=p+(q-p)*(k=>k<.5?2*k*k:1-(2-2*k)**2/2)(clamp(0,(c-a)/(b-a),1));
    B.forEach((b,i)=>{ const x=Math.min(v,tot[i]); b.style.transform=`translateX(${f(S.u+span*x/max)}px)`; const r=Math.round(x); if (r!==lastV||x===tot[i]) T[i].textContent=r;
      if (v>=tot[i]&&!done.has(i)){ done.add(i); const place=rankOf(i), tie=tot.filter(q=>q===tot[i]).length>1; b.classList.add('halt'); if (S.game.players.length>1&&(tot[i]<max||tie)){ const m=b.querySelector('em'); m.textContent=tot[i]===max?R[i].cones+' Zapfen':place+'. Platz'+(tie&&!S.slim?`, ${R[i].cones} Zapfen`:''); m.classList.add('on'); if (span*tot[i]/max>S.W*.5) m.classList.add('left'); }
        const rest=stops.filter(q=>q>tot[i]).length, ahead=R.map((_,q)=>q).filter(q=>tot[q]>tot[i]); if (ahead.length>1) sayE.innerHTML=`Noch im Rennen: ${list(ahead.map(q=>nm(q).split(' ')[0]))}`; else if (rest) sayE.innerHTML='&nbsp;'; } });
    lastV=Math.round(v); if (c<t) return void (S.raf=requestAnimationFrame(run));
    const w=S.res.winners; B.forEach((b,i)=>b.classList.toggle('won',w.includes(i))); const tied=tot.filter(q=>q===max).length>1; if (tied) sayE.textContent=w.length>1?'Gleich viele Punkte, gleich viele Zapfen.':'Gleichstand. Die Zapfen entscheiden.';
    later(()=>phase('poster'),tied?2.6:1.1); }; S.raf=requestAnimationFrame(run); }

const pen=document.createElement('canvas').getContext('2d'), long=(t,px)=>{ pen.font=`700 ${px}px "National Park","Zilla Slab",Georgia,serif`; return pen.measureText(t).width; };
const small = (i,W,H) => { const p=plan([S.turns[i]],W,H,{h:0,w:0,min:0,gap:0,wide:W}).cells[0]; return {B:S.turns[i][p.k],c:p}; };
function poster(still){ const R=S.res, w=R.winners, n=S.game.players.length, u=S.u, H=S.H-S.bar, rest=R.order.filter(i=>!w.includes(i)), tall=S.tall, foot=rest.length?(tall?u*10.3:u*10.9):u*1.5, solo=n===1, pts=R.players[w[0]].total;
  const tie=n>1&&w.length===1&&R.players.filter(x=>x.total===pts).length>1, txtH=u*(tall?12.2:0), area=tall?[u*.7,txtH,S.W-u*1.4,H-txtH-foot-u*1.2]:[S.W*.42,u*1.4,S.W*.58-u*1.6,H-u*2.6-(rest.length?foot*.35:0)];
  const P=plan(w.map(i=>S.turns[i]),area[2],area[3],{h:0,w:0,min:0,gap:u,wide:area[2]}), sun=Math.max(area[2],area[3])*(tall?.98:.96), d0=still?0:.7;
  const maps=P.cells.map(c=>`<div class="rv-map" style="${box(c.map)}">${allArt(S.turns[w[c.i]][c.k],S.game.cards,{t0:d0,build:!still,label:'Landschaft von '+nm(w[c.i])})}</div>`).join('');
  const cw=rest.length?Math.min(Math.max(tall?u*13:u*8.6,...rest.map(i=>long(S.game.players[i].name,u*1.35)+u*.8+10)),((tall?S.W:S.W*.62)-u*1.6-(rest.length-1)*u*.6)/rest.length):0,      // Namen stehen auf eigener Zeile und immer ganz da, solange sie irgendwie hineinpassen
    cards=rest.map((i,j)=>{ const mh=foot-u*4.8, {B,c}=small(i,cw-u*.8,mh); return `<div class="rv-card" style="width:${f(cw)}px;height:${f(foot-u*.7)}px;--d:${(d0+1.5+j*.15).toFixed(2)}s"><div class="rv-pic" style="height:${f(mh)}px"><div class="rv-map" style="${box(c.map)}">${allArt(B,S.game.cards,{label:'Landschaft von '+nm(i)})}</div></div><b>${nm(i)}</b><small>${rankOf(i)}. Platz</small><strong>${R.players[i].total}</strong></div>`; }).join('');
  const e=sheet('end','rv-poster',`<div class="rv-rays"></div><div class="rv-sun" style="width:${f(sun)}px;height:${f(sun)}px;left:${f(area[0]+area[2]/2-sun/2)}px;top:${f(area[1]+area[3]/2-sun/2)}px"></div><i class="rv-ridge" style="${band('peaks','#4f8f86')}"></i><i class="rv-ridge low" style="${band('spruce','#1f5a4c')}"></i>
   <div class="rv-shout" style="${tall?`height:${f(txtH)}px`:`width:${f(S.W*.42)}px;bottom:${f(foot+u)}px`}"><p>${solo?'Ergebnis':w.length>1?'Geteilter Sieg':'1. Platz'}</p><h2 data-fit=""${w.some(i=>/(^|\s)\p{Lu}\p{M}/u.test(S.game.players[i].name.normalize('NFD')))?' class="dots"':''}>${solo?nm(0):list(w.map(nm))}</h2><div><strong>${pts}</strong><span>Punkte${tie?`<small>Gleichstand, ${R.players[w[0]].cones} Zapfen entscheiden</small>`:''}</span></div></div>
   <div class="rv-hero" style="${box(area)}">${maps}</div><div class="rv-rest">${cards}</div>`); e.dataset.k='end'; return e; }

// Das Bild zum Teilen: S.on.picture() liefert die Datei aus bild.js ({url,bad}). Ohne sie (Beispielpartie, kaputt) entfällt die Seite.
const shot = () => { const b=S.on.picture?.(), bad=!!b?.bad, was=!!S.noPic; S.asked=true; S.noPic=bad; if (bad!==was&&S.phase==='poster') bar(); return b&&!bad?b:null; };
const frame = b => b?.url?`<img src="${b.url}" alt="Euer Ergebnisbild" draggable="false">`:`<p>${b?'Das Bild wird gezeichnet …':'Das Bild ließ sich nicht erstellen.'}</p>`;
function picture(){ const b=shot(), u=S.u, H=S.H-S.bar, tall=S.tall, top=tall?Math.max(56,u*3.8):u*1.3, foot=tall?Math.max(48,u*3)+u*2.6:u*1.3, h=Math.min(H-top-foot,(tall?S.W-u*2:S.W*.5)*16/9), w=h*9/16, gap=u*3, text=tall?S.W-u*2:Math.min(u*22,S.W-w-gap-u*5), left=tall?(S.W-w)/2:(S.W-w-gap-text)/2;
  const e=sheet('pic','rv-shot',`<div class="rv-frame" style="${box([left,top+(H-top-foot-h)/2,w,h])}">${frame(b)}</div><div class="rv-give" style="${tall?'':`left:${f(left+w+gap)}px;width:${f(text)}px`}"><h2>${tall?'Euer Ergebnisbild':'Euer Ergebnis als Bild'}</h2>${tall?'':'<p>Mit Namen, Landschaften und Punkten, ohne Fotos.</p>'}${b?`<button data-rv="share" class="rv-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8"/></svg><span>${S.on.shareLabel?.()||'Bild teilen'}</span></button>`:''}</div>`); e.dataset.k='pic'; return e; }
function keepsake(){ const R=S.res, u=S.u, n=S.game.players.length, H=S.H-S.bar, zoom=S.zoom, ids=zoom==null?R.order:[zoom], cols=[...ANIMALS,...HABITATS,'cones'], rowH=u*(S.slim?1.85:1.95), padH=rowH*(n+1)+u*1.7, headH=u*(S.slim?4.7:4.4), bonus=(i,k)=>HABITATS.includes(k)&&R.players[i].habitats[k].bonus;
  const P=plan(ids.map(i=>S.turns[i]),S.W-u*1.6,H-headH-padH-u*.6,{h:u*2,w:u*8,min:u*10,gap:u*.9,wide:u*18}), best=cols.map(k=>Math.max(...R.players.map(r=>part(r,k))));
  const maps=P.cells.map(c=>{ const i=ids[c.i]; return `<button class="rv-map rv-zoom" data-rv="zoom" data-v="${i}" style="${box(c.map)}" aria-label="Landschaft von ${nm(i)} ${zoom==null?'vergrößern':'verkleinern'}">${allArt(S.turns[i][c.k],S.game.cards,{wash:.38})}</button><div class="rv-lab ${c.side?'side':''} mini on" style="${box(c.lab)}"><b>${n>1?rankOf(i)+'. ':''}${nm(i)}</b><strong>${R.players[i].total}</strong></div>`; }).join('');
  const table=`<table class="rv-pad" style="--row:${f(rowH)}px"><thead><tr><th></th>${cols.map(k=>`<th scope="col">${icon(k,40)}<span class="rv-sr">${PLURAL[k]||NAME[k]||'Zapfen'}</span></th>`).join('')}<th scope="col">Summe</th></tr></thead><tbody>${R.order.map(i=>`<tr class="${R.winners.includes(i)&&n>1?'win':''}"><th scope="row">${nm(i)}</th>${cols.map((k,j)=>{ const v=part(R.players[i],k); return `<td class="${n>1&&v&&v===best[j]?'top':''}">${v}${bonus(i,k)?'<sup>+</sup>':''}</td>`; }).join('')}<td class="all">${R.players[i].total}</td></tr>`).join('')}</tbody></table>`;
  const e=sheet('sheet','rv-keep',`<header class="rv-head plain"><h2>${zoom==null?'Alle Verbindungen':nm(zoom)}</h2><p>${n<2?'Dein Ergebnis auf einen Blick':zoom==null?'Landschaft antippen zum Vergrößern':'Antippen zeigt wieder alle'}</p></header><div class="rv-stage" style="top:${f(headH)}px">${maps}</div><div class="rv-block" style="height:${f(padH)}px">${table}<p>${n>1?'Unterlegt: bester Wert. ':''}<sup>+</sup> enthält Bonus für die Gebietsgröße.</p></div>`); e.dataset.k='sheet'; return e; }

function phase(p,still=S.still,dir=1){ stop(); if (S.next&&p!=='race'){ const g=S.next; S.next=null; prepare(g); measure(); sail(S.res.players.map(r=>r.total),0); } S.phase=p; S.el.dataset.phase=p;
  const e=p==='race'?race():p==='poster'?poster(still):p==='pic'?picture():keepsake(), shift=lift(e,dir,still); fitHeads(e); if (p!=='race') fitLabels(e);
  if (p==='race') runRace(e,shift); S.until=0; if (p==='poster'){ S.until=performance.now()+13000; e.style.setProperty('--shift',shift+'s'); if (S.auto) autoRun(13); later(shot,still?.1:shift+4); } if ((p==='sheet'||p==='pic')&&S.auto){ S.auto=false; S.on.onAuto?.(false); } speak(); bar(); }

/* ---------- Ablauf ---------- */
function go(step,{still=false,dir=1}={}){
  stop(); S.step=step=clamp(0,step,STEPS.length-1); S.max=Math.max(S.max||0,step); S.zoom=null; const k=STEPS[step], R=S.res.players; still=still||S.still; S.el.dataset.step=k; S.el.classList.toggle('misty',k==='cones'); S.el.classList.toggle('final',k==='end');
  if (k==='end') return phase(still||S.toSheet?'poster':'race',still,dir);
  S.phase=null; delete S.el.dataset.phase; const {node,end,marks}=scene(k), shift=lift(node,dir,still); node.style.setProperty('--shift',shift+'s'); fitLabels(node); count(node,marks,shift,still);
  const before=R.map(r=>upTo(r,step)), after=R.map(r=>upTo(r,step+1)); if (still) sail(after,0); else { if (S.sum) { if (!same(S.sum,before)) sail(before,.8); } else sail(before,0); later(()=>sail(after),shift+end); }
  S.until=performance.now()+(shift+end+3.6)*1000; if (S.auto) autoRun(shift+end+3.6); speak(); bar(); }
const fitHeads = e => e.querySelectorAll('[data-fit]').forEach(h=>{ let z=S.u*(+h.dataset.fit||(S.tall?5.6:6.4)); const box=h.parentNode, st=getComputedStyle(box), max=box.clientWidth-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight)-(h.dataset.fit?44:0), rows=S.tall||h.dataset.fit?1:2, high=()=>!S.tall&&!h.dataset.fit&&[...box.children].reduce((v,c)=>v+c.offsetHeight,0)+S.u*.8>box.clientHeight; h.style.fontSize=z+'px'; while (z>S.u*1.2&&(h.scrollWidth>max+1||h.offsetHeight>z*(rows+.4)||high())) h.style.fontSize=(z*=.95)+'px'; });
const fitLabels = node => { node.querySelectorAll('.rv-card b').forEach(e=>{ let z=S.u*1.35; e.style.fontSize=z+'px'; while (cut(e)&&z>S.u*.95) e.style.fontSize=(z-=.5)+'px'; }); node.querySelectorAll('.rv-lab:not(.side) strong').forEach(e=>e.parentNode.style.setProperty('--half',f(e.offsetWidth/2+S.u*.28)+'px')); node.querySelectorAll('.rv-lab small,.rv-lab b,.rv-pad tbody th,.rv-block>p,.rv-step .rv-head p').forEach(e=>{ let z=parseFloat(getComputedStyle(e).fontSize); const min=z*.72; while (cut(e)&&z>min) e.style.fontSize=(z-=.5)+'px'; }); };
function autoRun(sec){ clearTimeout(S.autoT); S.autoT=null; if (!S.auto) return; S.span=sec; S.autoT=setTimeout(()=>S&&S.auto&&next(true),sec*1000); }
function speak(){ const k=STEPS[S.step], R=S.res.players, c=S.game.cards[k]; S.live.textContent=k==='end'?(S.phase==='race'?'':S.res.order.map(i=>`${rankOf(i)}. ${S.game.players[i].name}: ${R[i].total} Punkte`).join(', ')):`${PLURAL[k]||NAME[k]||'Zapfen'}: `+R.map((r,i)=>`${S.game.players[i].name} ${part(r,k)}, ${reason(k,c,r,R.length,HABITATS.includes(k)?R.map(x=>x.habitats[k].pts):[],i)}`).join('; '); }
// Wanderpfad hinter den Stationen: steigt bis zur Fahne an, das gegangene Stück ist gelb. Wird neu gezeichnet, sobald die Stationen woanders liegen, etwa weil der Knopf daneben breiter wird.
function trail(){ const nav=S.nav, land=nav.querySelector('.rv-land'), chips=nav.querySelector('.rv-chips'), bs=[...chips.children], W=nav.clientWidth, H=nav.clientHeight, slim=S.slim, xs=bs.map(b=>chips.offsetLeft+b.offsetLeft+b.offsetWidth/2), end=xs.length-1, key=[W,H,slim,...xs].join();
  if (S.land!==key&&W){ S.land=key; const u=S.u, z=slim?Math.max(1,u/14.5):clamp(.75,u/20,1.5), a=(slim?7:9)*z, rise=(slim?17:22)*z, mid=chips.offsetTop+chips.offsetHeight/2, at=slim?nav.querySelector('.rv-go').offsetTop-u*1.2-4.5-a*1.4:mid-a*.35, ys=xs.map((_,j)=>at+(j===end?-a-1:a-j/end*a*1.5+Math.sin(j*1.35)*a*.55)); bs.forEach((b,j)=>{ b.style.transform=`translateY(${f(ys[j]-mid)}px)`; });
    let way=`M-20 ${f(ys[0]+4)}`, x0=-20, y0=ys[0]+4; xs.forEach((x,j)=>{ const m=f((x0+x)/2); way+=`C${m} ${f(y0)} ${m} ${f(ys[j])} ${f(x)} ${f(ys[j])}`; x0=x; y0=ys[j]; });
    const fir=(x,y,h)=>`M${f(x)} ${f(y-h)}l${f(h*.3)} ${f(h*.5)}h${f(-h*.12)}l${f(h*.2)} ${f(h*.5)}h${f(-h*.76)}l${f(h*.2)} ${f(-h*.5)}h${f(-h*.12)}z`; let firs=''; for (let j=0;j<end;j++) for (const q of [.32,.62]) firs+=fir(xs[j]+(xs[j+1]-xs[j])*q,ys[j]+(ys[j+1]-ys[j])*q-rise+9*z,((slim?11:15)+(j*7+q*10)%5)*z); if (!slim) for (let x=xs[end]+u*2.4,i=0;x<W+10;x+=u*1.3,i++) firs+=fir(x,ys[end]-rise+12*z,(14+i*5%7)*z);
    const hill=`M-10 ${f(ys[0]-rise+8*z)}`+xs.map((x,j)=>`L${f(x)} ${f(ys[j]-rise+(j%3*3+4)*z)}`).join('')+`L${W+10} ${f(ys[end]-rise+10*z)}V${H+9}H-10Z`, line=(c,w,more='')=>`<path d="${way}" fill="none" stroke="${c}" stroke-width="${f(w*z)}" stroke-linecap="round" ${more}/>`;
    land.innerHTML=`<svg width="${W}" height="${H}"><path d="${firs}" fill="#1f5a4c"/><path d="${hill}" fill="#2f7563"/>${line('#174a3e',slim?9:11)}${line('#8fb79c',slim?3:4,`stroke-dasharray="1 ${f((slim?7:9)*z)}"`)}</svg><svg class="rv-went" width="${W}" height="${H}">${line('#f8c84c',slim?5:6)}</svg>`; }
  const went=land.querySelector('.rv-went'); if (went) went.style.clipPath=`inset(0 ${f(W-xs[S.step])}px 0 0)`; }
function bar(){ const at=S.step, last=S.phase==='sheet';
  S.nav.querySelectorAll('[data-v]').forEach((b,j)=>{ b.classList.toggle('done',j<at); b.disabled=!S.free&&j>S.max; j===at?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'); });
  S.nav.querySelector('[data-rv=prev]').disabled=!at; const a=S.nav.querySelector('[data-rv=auto]'), n=S.nav.querySelector('[data-rv=next]'); a.setAttribute('aria-pressed',S.auto); a.disabled=last||S.phase==='pic'; a.querySelector('span').textContent=S.auto?'Anhalten':'Automatisch'; const run=a.querySelector('i'); run.getAnimations?.().forEach(x=>x.cancel()); if (S.auto&&S.autoT&&S.span) run.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:S.span*1000,fill:'both'});
  n.querySelector('span').textContent=last?'Fertig':S.phase==='poster'&&S.on.picture&&!S.noPic?'Bild zum Teilen':S.phase==='poster'||S.phase==='pic'?'Alle Verbindungen':S.phase==='race'?'Zum Sieger':'Weiter'; trail(); }
function user(step,dir){ clearTimeout(S.autoT); S.autoT=null; go(step,{dir}); S?.on.onStep?.(step); }
function next(auto){ clearTimeout(S.autoT); S.autoT=null; if (S.phase==='race') return phase('poster'); if (S.phase==='poster'&&shot()) return phase('pic'); if (S.phase==='poster'||S.phase==='pic') return phase('sheet'); if (S.phase==='sheet') return auto===true?null:S.on.onClose?.(); user(S.step+1,1); }
function prev(){ if (S.phase==='sheet'||S.phase==='pic') return phase(S.phase==='sheet'&&shot()?'pic':'poster',true,-1); if (S.step) user(S.step-1,-1); }
function setAuto(v,tell){ if (S.auto===v) return; S.auto=v; clearTimeout(S.autoT); S.autoT=null; if (v) autoRun(S.phase==='race'?60:Math.max(1.6,(S.until-performance.now())/1000)); bar(); if (tell) S.on.onAuto?.(v); }
const early = () => performance.now()<(S.hold||0);          // eben hat schon jemand anderes weitergetippt: nicht gleich noch einen Schritt
function act(e){ const b=e.target.closest('[data-rv]'); if (S.swiped) return void (S.swiped=false); if (!b||b.disabled) return;      // weiter geht es nur mit „Weiter“, Wischen und Pfeiltasten: Es gilt ja für alle Handys
  const a=b.dataset.rv; if ((a==='next'||a==='prev')&&early()) return; if (a==='next') next(); if (a==='prev') prev(); if (a==='auto') setAuto(!S.auto,true); if (a==='close') S.on.onClose?.(); if (a==='share') S.on.onShare?.(); if (a==='goto'){ const v=+b.dataset.v; if (v!==S.step||S.phase&&S.phase!=='race') user(v,v<S.step?-1:1); }
  if (a==='zoom'&&S.game.players.length>1){ S.zoom=S.zoom==null?+b.dataset.v:null; phase('sheet',true); } }
function keys(e){ if (e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const g={ArrowRight:()=>early()||next(),ArrowLeft:()=>early()||prev(),Escape:()=>S.zoom!=null?(S.zoom=null,phase('sheet',true)):S.on.onClose?.()}[e.key]; if (g){ e.preventDefault(); g(); } }
function redraw(){ if (!S||S.el.clientWidth===S.W&&S.el.clientHeight===S.H) return; const u=S.phase; measure(); S.river.innerHTML=stream(); trail(); S.sum=null; if (u==='race'){ sail(S.res.players.map(r=>r.total),0); return; } if (u) { sail(S.res.players.map(r=>r.total),0); return phase(u,true); } const a=S.auto; go(S.step,{still:true}); if (a&&!S.autoT) autoRun(4); }

function mount(rootEl,o){
  if (S&&S.root===rootEl&&rootEl.contains(S.el)&&same(S.game,o.game)){ S.on=o; return update(o); }
  const cont=S&&same(S.game,o.game)&&S.step===(o.step||0); unmount();   // Container neu gebaut, gleicher Schritt: Endzustand zeigen, nicht neu abspielen
  const e=el('rv'); e.setAttribute('role','region'); e.setAttribute('aria-label','Auflösung'); S={root:rootEl,el:e,on:o,T:[],free:!!o.free,auto:!!o.auto,still:calm(),step:0,zoom:null};
  e.innerHTML=`${DEFS}<div class="rv-sheets"></div><div class="rv-bed" aria-hidden="true"><div class="rv-river"></div></div><button class="rv-x" data-rv="close" aria-label="Auflösung schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
  <nav class="rv-bar" aria-label="Schritte"><div class="rv-land" aria-hidden="true"></div><div class="rv-chips">${STEPS.map((k,j)=>`<button data-rv="goto" data-v="${j}" aria-label="${k==='end'?'Ergebnis':PLURAL[k]||NAME[k]||'Zapfen'}">${icon(k,40)}</button>`).join('')}</div>
  <div class="rv-go"><button data-rv="prev" class="rv-btn" aria-label="Zurück"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button><button data-rv="auto" class="rv-btn" aria-pressed="false"><i></i><span>Automatisch</span></button><button data-rv="next" class="rv-btn main"><span>Weiter</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8"/></svg></button></div></nav><p class="rv-sr" aria-live="polite"></p>`;
  rootEl.replaceChildren(e); S.scroll=document.documentElement.style.overflow; document.documentElement.style.overflow='hidden'; S.sheets=e.querySelector('.rv-sheets'); S.river=e.querySelector('.rv-river'); S.nav=e.querySelector('.rv-bar'); S.live=e.querySelector('p.rv-sr');
  prepare(o.game); measure(); S.river.innerHTML=stream(); e.addEventListener('click',act); addEventListener('keydown',keys);
  let p0=null; e.addEventListener('pointerdown',v=>{ p0=[v.clientX,v.clientY]; S.swiped=false; }); e.addEventListener('pointerup',v=>{ if (!p0) return; const dx=v.clientX-p0[0], dy=v.clientY-p0[1]; p0=null; if (Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.6){ S.swiped=true; setTimeout(()=>S&&(S.swiped=false),60); if (early()) return; dx<0?S.phase!=='sheet'&&next():prev(); } });
  S.ro=new ResizeObserver(()=>{ clearTimeout(S?.rt); if (S) S.rt=setTimeout(redraw,140); }); S.ro.observe(e);
  S.refit=()=>{ if (S?.el!==e) return; fitLabels(e); fitHeads(e); trail(); if (S.sum) berths(); }; document.fonts?.ready.then(S.refit); document.fonts?.addEventListener?.('loadingdone',S.refit); go(o.step||0,{still:cont}); }      // eine Schrift kommt manchmal erst mittendrin an
function update(o={}){ if (!S) return; if (S.phase==='pic'){ const a=S.sheets.querySelector('.rv-frame'), b=shot(); if (a&&b?.url&&a.querySelector('img')?.src!==b.url) a.innerHTML=frame(b); if (!b===!!S.sheets.querySelector('[data-rv=share]')) phase('pic',true); } else if (S.phase==='poster'&&S.asked) shot();      // Bild fertig oder nach einer Korrektur neu
  if (o.free!=null&&!!o.free!==S.free){ S.free=!!o.free; bar(); }
  if (o.game&&!same(S.next||S.game,o.game)){ const u=(o.step??S.step)===S.step&&S.phase; if (u==='race') return void (S.next=o.game);      // Korrektur mitten im Rennen: erst nach dem Zieleinlauf übernehmen
    prepare(o.game); measure(); S.river.innerHTML=stream(); if (o.auto!=null) S.auto=!!o.auto; if (!u) return go(o.step??S.step,{still:true}); S.sum=null; sail(S.res.players.map(r=>r.total),0); return phase(u,true); }
  if (o.step!=null&&o.step!==S.step){ S.hold=performance.now()+1200; clearTimeout(S.autoT); S.autoT=null; if (o.auto!=null) S.auto=!!o.auto; return go(o.step,{dir:o.step<S.step?-1:1}); } if (o.auto!=null) setAuto(!!o.auto,false); }
function unmount(){ if (!S) return; stop(); clearTimeout(S.autoT); clearTimeout(S.rt); cancelAnimationFrame(S.raf2); S.ro.disconnect(); document.fonts?.removeEventListener?.('loadingdone',S.refit); removeEventListener('keydown',keys); document.documentElement.style.overflow=S.scroll; S.el.remove(); S=null; }
root.Reveal = {STEPS,kit:{lay,allArt,plan,skyline},mount,update,unmount,get step(){ return S?.step; },get phase(){ return S?.phase||null; }};
})(window);
