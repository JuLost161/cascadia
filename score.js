// Cascadia-Wertung nach der deutschen Anleitung (Kosmos), S. 8, 9 und 11.
// Plättchen: {q,r,a,b,rot,animal}. Spitze oben; Kanten im Uhrzeigersinn: 0=O 1=SO 2=SW 3=W 4=NW 5=NO.
// Landschaft a belegt die Kanten rot, rot+1, rot+2; b die übrigen drei.
(root => {
const DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const ANIMALS = ['bear','elk','salmon','hawk','fox'];
const HABITATS = ['M','F','P','W','R'];
const key = (q,r) => q+','+r;
const edge = (t,d) => ((d - t.rot + 6) % 6) < 3 ? t.a : t.b;
const table = (tab,n) => tab[Math.min(n,tab.length-1)] || 0;

function index(tiles){ const m = new Map(); for (const t of tiles) m.set(key(t.q,t.r),t); return m; }
function around(t,d,n=1){ return key(t.q+DIRS[d][0]*n, t.r+DIRS[d][1]*n); }
function groups(keys, linked){
  const left = new Set(keys), out = [];
  while (left.size){
    const first = left.values().next().value, g = [first]; left.delete(first);
    for (let i=0;i<g.length;i++) for (const n of linked(g[i])) if (left.delete(n)) g.push(n);
    out.push(g);
  }
  return out;
}
// Beste Auswahl überschneidungsfreier Gruppen (jedes Tier höchstens in einer Gruppe).
function best(cells, options){
  cells = [...cells].sort((x,y)=>{ const [a,b]=x.split(',').map(Number), [c,d]=y.split(',').map(Number); return b-d||a-c; });   // zeilenweise: hält die Zahl der Zwischenstände klein
  const pos = new Map(cells.map((c,i)=>[c,i])), by = cells.map(()=>[]);
  for (const o of options){
    const bits = o.cells.map(c=>pos.get(c));
    by[Math.min(...bits)].push({o, mask: bits.reduce((m,b)=>m | 1<<b, 0)});
  }
  const memo = new Map();
  const go = (i,used) => {
    while (i<cells.length && used>>i & 1) i++;
    if (i>=cells.length) return {pts:0, pick:null};
    const id = i+':'+(used>>>i);
    if (memo.has(id)) return memo.get(id);
    const skip = go(i+1,used); let top = {pts:skip.pts, pick:null, next:skip};
    for (const {o,mask} of by[i]) if (!(mask & used)){
      const n = go(i+1, used|mask);
      if (o.pts+n.pts > top.pts) top = {pts:o.pts+n.pts, pick:o, next:n};
    }
    memo.set(id,top); return top;
  };
  const res = []; for (let n=go(0,0); n; n=n.next) if (n.pick) res.push(n.pick);
  return res;
}
const uniqueOptions = list => { const s = new Map(); for (const o of list){ const k=[...o.cells].sort().join(); if(!s.has(k)||s.get(k).pts<o.pts) s.set(k,o); } return [...s.values()]; };

// Ergebnis: {pts, items:[{cells,pts,text,line?,near?}]} – items sind die gezeichneten Belege.
function animal(kind, card, tiles){
  const map = index(tiles), at = k => map.get(k)?.animal || null;
  const mine = tiles.filter(t=>t.animal===kind).map(t=>key(t.q,t.r));
  const T = k => map.get(k), set = new Set(mine);
  const near = k => DIRS.map((_,d)=>around(T(k),d));
  const same = k => near(k).filter(n=>set.has(n));
  const items = []; const add = (cells,pts,text,more) => items.push({cells,pts,text,...more});
  let pts = null;

  if (kind==='bear'){
    const gs = groups(mine,same), pl = n => n===1?'Einzelner Bär':n+' Bären';
    if (card==='A'){
      const pairs = gs.filter(g=>g.length===2), tab=[0,4,11,19,27]; pts = table(tab,pairs.length);
      let n=0; for (const g of gs) if (g.length===2){ n++; add(g, table(tab,n)-table(tab,n-1), n+'. Bären-Paar'); } else add(g,0,pl(g.length)+': kein Paar');
    } else {
      const tab = {B:{3:10},C:{1:2,2:5,3:8},D:{2:5,3:8,4:13}}[card];
      for (const g of gs) add(g, tab[g.length]||0, pl(g.length)+(tab[g.length]?'':': passt nicht zur Karte'));
      if (card==='C' && [1,2,3].every(n=>gs.some(g=>g.length===n))) add([],3,'Bonus: Gruppen aus 1, 2 und 3 Bären');
    }
  }
  if (kind==='elk'){
    const pl = n => n===1?'Einzelner Hirsch':n+' Hirsche';
    if (card==='C') for (const g of groups(mine,same)) add(g, table([0,2,4,7,10,14,18,23,28],g.length), pl(g.length)+(g.length>1?' verbunden':''));
    else for (const g of groups(mine,same)){
      const has = new Set(g), opt = [];
      const push = (cells,p,text) => cells.every(c=>has.has(c)) && opt.push({cells,pts:p,text});
      for (const k of g){
        const t = T(k), s = (d,n=1)=>around(t,d,n); push([k],2,pl(1));
        if (card==='A') for (const d of [0,1,2]) for (let n=2;n<=4;n++) push(Array.from({length:n},(_,i)=>i?s(d,i):k), [0,2,5,9,13][n], n+' Hirsche in einer Linie');
        if (card==='B') for (let d=0;d<6;d++){
          push([k,s(d)],5,'2 Hirsche nebeneinander');
          push([k,s(d),s((d+1)%6)],9,'3 Hirsche im Dreieck');
          push([k,s(d),s((d+1)%6),s((d+2)%6)].filter((_,i)=>i<4),13,'4 Hirsche als Raute');
        }
        if (card==='D') for (let c=0;c<6;c++){          // Ringmitte liegt in Richtung c
          const m = {q:t.q+DIRS[c][0], r:t.r+DIRS[c][1]}, start=(c+3)%6;
          for (let n=2;n<=6;n++) push(Array.from({length:n},(_,i)=>around(m,(start+i)%6)), [0,2,5,8,12,16,21][n], n+' Hirsche im Kreis');
        }
      }
      for (const o of best(g, uniqueOptions(opt))) add(o.cells,o.pts,o.text);
    }
  }
  if (kind==='salmon') for (const g of groups(mine,same)){
    const name = g.length===1?'Einzelner Lachs':'Kette aus '+g.length+' Lachsen';
    if (g.some(k=>same(k).length>2)){ add(g,0,g.length+' Lachse: keine Kette, ein Lachs hat mehr als zwei Lachs-Nachbarn'); continue; }
    if (card==='D'){
      if (g.length<3){ add(g,0,name+': zählt erst ab 3'); continue; }
      const nb = [...new Set(g.flatMap(near))].filter(k=>at(k) && !set.has(k));
      add(g,g.length+nb.length,name+' + '+nb.length+(nb.length===1?' benachbartes Tier':' benachbarte Tiere'),{near:nb});
    } else {
      const p = table({A:[0,2,5,8,12,16,20,25],B:[0,2,4,9,11,17],C:[0,0,0,10,12,15]}[card],g.length);
      add(g,p,name+(p?'':': zählt erst ab 3'));
    }
  }
  if (kind==='hawk'){
    const lines = [], q = tiles.map(t=>t.q), r = tiles.map(t=>t.r);
    const far = tiles.length ? Math.max(Math.max(...q)-Math.min(...q), Math.max(...r)-Math.min(...r))+1 : 0;
    for (const k of mine) for (const d of [0,1,2]) for (let n=1;n<=far;n++){
      const o = around(T(k),d,n);
      if (!set.has(o)) continue;
      // Direkt benachbarte Bussarde: keine Sichtlinie (siehe Abbildung auf Karte C)
      if (n>1) lines.push({cells:[k,o], between:Array.from({length:n-1},(_,i)=>around(T(k),d,i+1))});
      break;
    }
    if (card==='A'||card==='B'){
      const tab = card==='A'?[0,2,5,8,11,14,18,22,26]:[0,0,5,9,12,16,20,24,28];
      let n=0;
      for (const k of mine){
        const alone = !same(k).length, l = lines.find(l=>l.cells.includes(k));
        const ok = alone && (card==='A'||l);
        if (ok){ n++; add([k], table(tab,n)-table(tab,n-1), n+'. Bussard '+(card==='A'?'ohne Bussard-Nachbarn':'allein, mit Sichtlinie'), card==='B'?{line:l.cells}:{}); }
        else add([k],0,alone?'Bussard ohne Sichtlinie':'Bussard mit Bussard-Nachbarn');
      }
      if (card==='B'&&n>1) items.find(i=>i.line).first=true;      // zählt mit, obwohl die Karte für den ersten allein noch nichts gibt: Pläne zeigen ihn trotzdem
      pts = table(tab,n);
    }
    if (card==='C'){
      for (const l of lines) add(l.cells,3,'Sichtlinie',{line:l.cells});
      for (const k of mine) if (!lines.some(l=>l.cells.includes(k))) add([k],0,'Bussard ohne Sichtlinie');
    }
    if (card==='D'){
      const opt = lines.map(l=>{ const n=new Set(l.between.map(at).filter(Boolean)).size;
        return {cells:l.cells,line:l.cells,near:l.between.filter(at),pts:table([0,4,7,9],n),text:'Bussard-Paar, '+n+(n===1?' Tierart':' Tierarten')+' dazwischen'}; }).filter(o=>o.pts);
      const pick = best(mine,opt); for (const o of pick) add(o.cells,o.pts,o.text,{line:o.line,near:o.near});
      for (const k of mine) if (!pick.some(o=>o.cells.includes(k))) add([k],0,'Bussard ohne gewertetes Paar');
    }
  }
  if (kind==='fox'){
    const count = cells => { const c={}; for (const k of cells){ const a=at(k); if (a) c[a]=(c[a]||0)+1; } return c; };
    const pairs = c => Object.keys(c).filter(a=>a!=='fox' && c[a]>1);
    if (card==='D'){
      const opt = [];
      for (const k of mine) for (const d of [0,1,2]){ const o=around(T(k),d); if (!set.has(o)) continue;
        const nb=[...new Set([...near(k),...near(o)])].filter(x=>x!==k&&x!==o), p=pairs(count(nb));
        if (p.length) opt.push({cells:[k,o],near:nb.filter(x=>p.includes(at(x))),pts:table([0,5,7,9,11],p.length),text:'Fuchs-Paar, '+p.length+(p.length===1?' Tier-Paar':' Tier-Paare')+' daneben'}); }
      const pick = best(mine,opt); for (const o of pick) add(o.cells,o.pts,o.text,{near:o.near});
      for (const k of mine) if (!pick.some(o=>o.cells.includes(k))) add([k],0,'Fuchs ohne gewertetes Paar');
    } else for (const k of mine){
      const nb = near(k), c = count(nb);
      if (card==='A'){ const n=Object.keys(c).length; add([k],n,'Fuchs neben '+n+(n===1?' Tierart':' Tierarten'),{near:nb.filter(at)}); }
      if (card==='B'){ const p=pairs(c); add([k],table([0,3,5,7],p.length),'Fuchs neben '+p.length+(p.length===1?' Tier-Paar':' Tier-Paaren'),{near:nb.filter(x=>p.includes(at(x)))}); }
      if (card==='C'){ const top=Object.keys(c).filter(a=>a!=='fox').sort((x,y)=>c[y]-c[x])[0], n=top?c[top]:0; add([k],n,'Fuchs neben '+n+' gleichen Tieren',{near:nb.filter(x=>top&&at(x)===top)}); }
    }
  }
  if (pts===null) pts = items.reduce((s,i)=>s+i.pts,0);
  return {pts,items};
}
// Größtes zusammenhängendes Gebiet einer Landschaft
function habitat(h, tiles){
  const map = index(tiles), mine = tiles.filter(t=>t.a===h||t.b===h).map(t=>key(t.q,t.r));
  const gs = groups(mine, k => DIRS.map((_,d)=>d).filter(d=>{ const n=map.get(around(map.get(k),d)); return n && edge(map.get(k),d)===h && edge(n,(d+3)%6)===h; }).map(d=>around(map.get(k),d)));
  const cells = gs.sort((x,y)=>y.length-x.length)[0] || [];
  return {pts:cells.length, cells};
}
function bonus(sizes){
  const n = sizes.length, max = Math.max(...sizes), out = sizes.map(()=>0);
  if (n===1) return [sizes[0]>=7?2:0];
  if (!max) return out;
  const first = sizes.filter(s=>s===max).length;
  if (n===2) return sizes.map(s=>s===max?(first===1?2:1):0);
  if (first>1) return sizes.map(s=>s===max?(first===2?2:1):0);
  const second = Math.max(...sizes.filter(s=>s!==max)), sole = second>0 && sizes.filter(s=>s===second).length===1;
  return sizes.map(s=>s===max?3:(sole&&s===second?1:0));
}
function game(cards, players){
  const res = players.map(p=>({
    animals:Object.fromEntries(ANIMALS.map(a=>[a,animal(a,cards[a],p.tiles)])),
    habitats:Object.fromEntries(HABITATS.map(h=>[h,habitat(h,p.tiles)])), cones:p.cones||0 }));
  for (const h of HABITATS) bonus(res.map(r=>r.habitats[h].pts)).forEach((b,i)=>res[i].habitats[h].bonus=b);
  for (const r of res){
    r.animalSum = ANIMALS.reduce((s,a)=>s+r.animals[a].pts,0);
    r.habitatSum = HABITATS.reduce((s,h)=>s+r.habitats[h].pts+r.habitats[h].bonus,0);
    r.total = r.animalSum+r.habitatSum+r.cones;
  }
  const order = res.map((_,i)=>i).sort((x,y)=>res[y].total-res[x].total||res[y].cones-res[x].cones);
  const top = res[order[0]], winners = order.filter(i=>res[i].total===top?.total && res[i].cones===top.cones);
  return {players:res, order, winners};
}
root.Cascadia = {DIRS,ANIMALS,HABITATS,key,edge,animal,habitat,bonus,game};
})(typeof window==='undefined'?globalThis:window);
