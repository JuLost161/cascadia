// Zeichnet Tiere, Landschaften und Spielpläne als SVG.
(root => {
const {ANIMALS,HABITATS,DIRS,key,edge} = Cascadia, {pos} = Vision, K = 50;      // K = Pixel je Rastereinheit
const NAME = {bear:'Bär',elk:'Hirsch',salmon:'Lachs',hawk:'Bussard',fox:'Fuchs',M:'Gebirge',F:'Wald',P:'Prärie',W:'Feuchtgebiet',R:'Fluss'};
const PLURAL = {bear:'Bären',elk:'Hirsche',salmon:'Lachse',hawk:'Bussarde',fox:'Füchse'};
const DISC = {bear:'#4b3024',elk:'#c9a566',salmon:'#d42f62',hawk:'#4aa7e0',fox:'#ee8526'};
const LAND = {M:'#93a3b5',F:'#2c6a3c',P:'#f2bf2e',W:'#a9cd56',R:'#2878bd'};
const GLYPH = {
 bear:`<g fill="#f6e7d2"><circle cx="-17" cy="-17" r="9"/><circle cx="17" cy="-17" r="9"/><ellipse cy="1" rx="25" ry="23"/></g><g fill="#4b3024"><circle cx="-17" cy="-17" r="4"/><circle cx="17" cy="-17" r="4"/><circle cx="-9" cy="-4" r="3"/><circle cx="9" cy="-4" r="3"/></g><ellipse cy="10" rx="11" ry="9" fill="#cda983"/><path d="M-5 6h10l-5 6z" fill="#4b3024"/>`,
 elk:`<g fill="none" stroke="#46301a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M-6-7C-20-12-24-20-22-32M-15-13-29-17M-20-20-11-31M6-7C20-12 24-20 22-32M15-13 29-17M20-20 11-31"/></g><path d="M-9-8Q0-13 9-8L20-5Q17 3 9 2L7 21Q0 29-7 21L-9 2Q-17 3-20-5Z" fill="#46301a"/><g fill="#f0dcb4"><circle cx="-5" cy="1" r="2"/><circle cx="5" cy="1" r="2"/></g><path d="M-4 19h8l-4 5z" fill="#c9a566"/>`,
 salmon:`<path d="M-31 2C-20-14 4-15 19-2L32-12Q28 1 32 13L19 5C4 16-20 15-31 2Z" fill="#ffe3e6"/><path d="M-6-11 3-19 8-8zM-4 12 4 19 7 9z" fill="#ffe3e6"/><circle cx="-21" cy="-1" r="2.6" fill="#8d1238"/><path d="M-13-8Q-8 1-13 9" fill="none" stroke="#8d1238" stroke-width="2.5"/><g fill="#d42f62"><circle cx="-1" cy="-5" r="1.8"/><circle cx="6" cy="-3" r="1.8"/><circle cx="2" cy="2" r="1.8"/></g>`,
 hawk:`<path d="M0-13C4-13 6-9 6-5C15-13 26-14 35-7C30-6 29-3 25-2C24 1 20 1 18 2C15 5 10 5 7 6L11 24 4 20 0 26-4 20-11 24-7 6C-10 5-15 5-18 2C-20 1-24 1-25-2C-29-3-30-6-35-7C-26-14-15-13-6-5C-6-9-4-13 0-13Z" fill="#123c5c"/><path d="M-2-9h4L0-4z" fill="#f2bf2e"/>`,
 fox:`<path d="M-26-24-9-13H9L26-24 24 0Q13 11 0 26Q-13 11-24 0Z" fill="#fff3e2"/><path d="M-21-16-10-10H10L21-16 18-2Q8-3 4 9L0 17-4 9Q-8-3-18-2Z" fill="#b3500f"/><g fill="#3a1c08"><circle cx="-9" cy="-3" r="2.6"/><circle cx="9" cy="-3" r="2.6"/><path d="M-4 17h8L0 23z"/></g>`};
const f = n => +n.toFixed(1), xy = (q,r) => pos(q,r).map(v=>v*K);
const corner = (x,y,i,R=K) => [f(x+R*Math.cos((60*i-30)*Math.PI/180)), f(y+R*Math.sin((60*i-30)*Math.PI/180))];
const poly = (x,y,from=0,n=6,R=K) => Array.from({length:n},(_,i)=>corner(x,y,from+i,R).join()).join(' ');
const pine = (x,y) => `<path d="M${x} ${y-9}l6 9h-4l5 7h-14l5-7h-4z" fill="#1c4d2a"/>`;
document.getElementById('defs').innerHTML = `<defs>
<pattern id="lM" width="30" height="26" patternUnits="userSpaceOnUse"><rect width="30" height="26" fill="${LAND.M}"/><path d="M2 21 11 6l9 15z" fill="#66788d"/><path d="M11 6l4 6.5-4-1.500-4 1.500z" fill="#fff"/><path d="M18 25 24 15l6 10z" fill="#75879b"/></pattern>
<pattern id="lF" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="${LAND.F}"/>${pine(6,10)}${pine(18,20)}</pattern>
<pattern id="lP" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="22" height="18" fill="${LAND.P}"/><path d="M4 9q1-5 0-7M4 9q4-3 5-6M15 17q1-5 0-7M15 17q-3-3-5-5" stroke="#c98d12" stroke-width="1.6" fill="none" stroke-linecap="round"/></pattern>
<pattern id="lW" width="26" height="22" patternUnits="userSpaceOnUse"><rect width="26" height="22" fill="${LAND.W}"/><ellipse cx="7" cy="6" rx="5" ry="2.6" fill="#4fb5ad"/><ellipse cx="19" cy="17" rx="5" ry="2.6" fill="#4fb5ad"/><path d="M18 9V3M21 9V5" stroke="#5c8420" stroke-width="1.700" stroke-linecap="round"/></pattern>
<pattern id="lR" width="28" height="18" patternUnits="userSpaceOnUse"><rect width="28" height="18" fill="${LAND.R}"/><path d="M0 6q7-6 14 0t14 0M0 15q7-6 14 0t14 0" stroke="#6db4e6" stroke-width="1.800" fill="none"/></pattern>
<pattern id="lX" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#d9d4cb"/><path d="M0 10 10 0" stroke="#b5aea2" stroke-width="1.500"/></pattern>
${ANIMALS.map(a=>`<symbol id="t-${a}" viewBox="-44 -44 88 88"><circle r="42" fill="${DISC[a]}"/><circle r="38" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>${GLYPH[a]}</symbol>`).join('')}
<symbol id="cone" viewBox="0 0 40 48"><path d="M20 2C32 8 37 20 34 32Q30 45 20 47Q10 45 6 32C3 20 8 8 20 2Z" fill="#7a4b2a"/><g fill="none" stroke="#e3b98d" stroke-width="2.6" stroke-linecap="round"><path d="M12 13q8 7 16 0M8 22q6 6 12 1 6 5 12-1M7 31q6 6 13 1 7 5 13-1M12 40q8 5 16 0"/></g></symbol>
</defs>`;
const token = (a,size=28) => `<svg class="tok" width="${size}" height="${size}" aria-hidden="true"><use href="#t-${a}"/></svg>`;
const land = (h,size=28) => `<svg class="tok" width="${size}" height="${size}" viewBox="-52 -52 104 104" aria-hidden="true"><polygon points="${poly(0,0)}" fill="url(#l${h})"/></svg>`;

function tileArt(t,x,y,disc=true){
  const s=[t.a,t.b].map(h=>h?`url(#l${h})`:'url(#lX)');
  return (t.a===t.b?`<polygon points="${poly(x,y)}" fill="${s[0]}"/>`:`<polygon points="${poly(x,y,t.rot,4)}" fill="${s[0]}"/><polygon points="${poly(x,y,t.rot+3,4)}" fill="${s[1]}"/>`)
    +(disc&&t.animal?`<use href="#t-${t.animal}" x="${f(x-23)}" y="${f(y-23)}" width="46" height="46"/>`:'');
}
// o: {items, color, photo:{url,box}, mode:'photo'|'draw', edit, sel, only, label}
function board(tiles,o={}){
  const ghosts=[], map=new Map(tiles.map(t=>[key(t.q,t.r),t]));
  if (o.edit&&o.ghosts!==false){ const g=new Set(); for (const t of tiles) for (const [q,r] of DIRS){ const k=key(t.q+q,t.r+r); if (!map.has(k)) g.add(k); } if (!tiles.length) g.add('0,0'); ghosts.push(...g); }
  const all=[...tiles.map(t=>[t.q,t.r]),...ghosts.map(k=>k.split(',').map(Number))].map(c=>xy(...c)); if (!all.length) return '';
  const pad=K+6, x0=Math.min(...all.map(c=>c[0]))-pad, y0=Math.min(...all.map(c=>c[1]))-pad, w=Math.max(...all.map(c=>c[0]))+pad-x0, h=Math.max(...all.map(c=>c[1]))+pad-y0;
  const items=o.items?(o.only!=null?[o.items[o.only]].filter(Boolean):o.items):null;
  const counts=i=>i.pts||i.first, main=new Set(items?items.filter(i=>counts(i)||o.only!=null).flatMap(i=>i.cells):[]), near=new Set(items?items.flatMap(i=>i.near||[]):[]), photo=o.photo&&o.mode==='photo';
  let s='';
  if (o.photo&&(photo)) s+=`<image href="${o.photo.url}" x="${f(o.photo.box.x*K)}" y="${f(o.photo.box.y*K)}" width="${f(o.photo.box.w*K)}" height="${f(o.photo.box.h*K)}" preserveAspectRatio="none"/>`;
  for (const k of ghosts){ const [x,y]=xy(...k.split(',').map(Number)); s+=`<g class="ghost" data-act="add" data-v="${k}" role="button" tabindex="0" aria-label="Plättchen ergänzen"><polygon points="${poly(x,y,0,6,K-4)}"/><path d="M${f(x-9)} ${f(y)}h18M${f(x)} ${f(y-9)}v18"/></g>`; }
  for (const t of tiles){ const k=key(t.q,t.r), [x,y]=xy(t.q,t.r), dim=items&&!main.has(k)&&!near.has(k);
    s+=`<g class="tile${dim?' dim':''}${o.edit?' hit':''}"${o.edit?` data-act="sel" data-v="${k}" role="button" tabindex="0" aria-label="${[t.animal?NAME[t.animal]:'ohne Tier',NAME[t.a]||'?',t.b!==t.a?NAME[t.b]||'?':''].filter(Boolean).join(', ')}"`:''}>`
      +(photo?`<polygon points="${poly(x,y)}" fill="transparent"/>${t.animal&&!o.marks?`<use href="#t-${t.animal}" x="${f(x+10)}" y="${f(y+8)}" width="26" height="26"/>`:''}`:tileArt(t,x,y))
      +`<polygon class="rim" points="${poly(x,y)}"/>`
      +(t.check&&o.marks?`<polygon class="doubt" points="${poly(x,y,0,6,K-3)}"/>`:'')+(t.check&&(o.edit||o.marks)?`<g class="ask"><circle cx="${f(x)}" cy="${f(y-34)}" r="12"/><text x="${f(x)}" y="${f(y-28.5)}">?</text></g>`:'')+'</g>'; }
  if (items){
    const lines=items.filter(i=>i.line&&counts(i));
    for (const k of near) if (!main.has(k)){ const t=k.split(',').map(Number),[x,y]=xy(...t); s+=`<circle class="near" cx="${f(x)}" cy="${f(y)}" r="27"/>`; }
    for (const i of items){ if (!counts(i)&&o.only==null) continue; const set=new Set(i.cells); let d='';
      for (const k of i.cells){ const t=map.get(k); if (!t) continue; const [x,y]=xy(t.q,t.r);
        for (let e=0;e<6;e++) if (!set.has(key(t.q+DIRS[e][0],t.r+DIRS[e][1]))) d+=`M${corner(x,y,e,K-2)}L${corner(x,y,e+1,K-2)}`; }
      if (d) s+=`<path class="halo" d="${d}"/><path class="ring" d="${d}"/>`; }
    for (const i of lines){ const [a,b]=i.line.map(k=>xy(...k.split(',').map(Number))), l=Math.hypot(b[0]-a[0],b[1]-a[1]), u=[(b[0]-a[0])/l*25,(b[1]-a[1])/l*25];
      const p=`x1="${f(a[0]+u[0])}" y1="${f(a[1]+u[1])}" x2="${f(b[0]-u[0])}" y2="${f(b[1]-u[1])}"`; s+=`<line class="halo" ${p}/><line class="sight" ${p}/>`; }
    const spots=[];
    for (const i of items) if (i.cells.length&&(i.pts||o.only!=null)){ let c=i.cells.map(k=>xy(...k.split(',').map(Number)));
      let x=c.reduce((v,p)=>v+p[0],0)/c.length, y=c.reduce((v,p)=>v+p[1],0)/c.length;
      if (!i.line){ const m=c.reduce((b,p)=>Math.hypot(p[0]-x,p[1]-y)<Math.hypot(b[0]-x,b[1]-y)?p:b); x=m[0]; y=m[1]+(o.big?0:33); } else if (i.cells.length===1){ y+=33; }
      while (spots.some(p=>Math.hypot(p[0]-x,p[1]-y)<26)) y-=26; spots.push([x,y]);
      s+=`<g class="pts"><rect x="${f(x-19)}" y="${f(y-14)}" width="38" height="28" rx="14"/><text x="${f(x)}" y="${f(y+6.5)}">${o.big?i.pts:'+'+i.pts}</text></g>`; }
  }
  if (o.sel&&map.has(o.sel)){ const [x,y]=xy(...o.sel.split(',').map(Number)); s+=`<polygon class="sel" points="${poly(x,y,0,6,K+1)}"/>`; }
  return `<svg class="board" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" style="--w:${f(w)}" ${o.edit?'':`role="img" aria-label="${o.label||'Spielplan'}"`}>${s}</svg>`;
}
const photoTile = (photo,t) => { const [x,y]=xy(t.q,t.r), R=K+3, id='cut-'+(photo.url.slice(-12)+'_'+t.q+'_'+t.r).replace(/[^\w-]/g,''); return `<svg class="cut" viewBox="${f(x-R)} ${f(y-R)} ${2*R} ${2*R}" role="img" aria-label="Fotoausschnitt"><clipPath id="${id}"><polygon points="${poly(x,y,0,6,K+2)}"/></clipPath><image clip-path="url(#${id})" href="${photo.url}" x="${f(photo.box.x*K)}" y="${f(photo.box.y*K)}" width="${f(photo.box.w*K)}" height="${f(photo.box.h*K)}" preserveAspectRatio="none"/></svg>`; };
const oneTile = t => `<svg class="cut" viewBox="-53 -53 106 106" aria-hidden="true">${tileArt(t,0,0)}</svg>`;
// Bühne der Auflösung: schlafende Landschaft, in der die Verbindungen einer Wertung nacheinander aufleuchten
const GLOW = {bear:'#f0ae7c',elk:'#ffe28a',salmon:'#ff6a9d',hawk:'#74d3ff',fox:'#ffa04a',M:'#e6edf7',F:'#63d680',P:'#ffd644',W:'#cdf36d',R:'#55b8ff'};
function glow(tiles,layers,o={}){                         // layers: [{kind, items}]; o.all = Schlussbild mit allen Verbindungen
  if (!tiles.length) return '';
  const map=new Map(tiles.map(t=>[key(t.q,t.r),t])), at=k=>{ const t=map.get(k); return xy(t.q,t.r); }, P=tiles.map(t=>xy(t.q,t.r)), pad=K+8;
  const x0=Math.min(...P.map(p=>p[0]))-pad, y0=Math.min(...P.map(p=>p[1]))-pad, w=Math.max(...P.map(p=>p[0]))+pad-x0, h=Math.max(...P.map(p=>p[1]))+pad-y0;
  let lit='', soft='', wires='', tops='', tags=''; const done=new Set(), d=v=>`style="--d:${v.toFixed(2)}s"`;
  for (const {kind,items} of layers){ const c=GLOW[kind], good=items.filter(i=>(i.pts||i.first)&&i.cells.length), gap=Math.min(.6,3/good.length), land=HABITATS.includes(kind);
    good.forEach((it,n)=>{ const t0=o.all?0:.35+n*gap, set=new Set(it.cells);
      const wire=(a,b,t,cls='')=>{ const p=`x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" pathLength="1" stroke="${c}" ${d(t)}`; wires+=`<line class="aura" ${p}/><line class="wire ${cls}" ${p}/>`; };
      const joins=(k,e)=>{ const t=map.get(k), nk=key(t.q+DIRS[e][0],t.r+DIRS[e][1]); return set.has(nk)&&(!land||(edge(t,e)===kind&&edge(map.get(nk),(e+3)%6)===kind))?nk:null; };
      const depth=new Map([[it.cells[0],0]]), queue=[it.cells[0]]; for (const k of queue) for (let e=0;e<6;e++){ const nk=joins(k,e); if (nk&&!depth.has(nk)){ depth.set(nk,depth.get(k)+1); queue.push(nk); } }
      const when=k=>t0+(depth.get(k)||0)*(land?.16:.12);
      const top=(k,t)=>{ const m=map.get(k), [x,y]=at(k); if (m.animal&&!land) tops+=`<use href="#t-${m.animal}" x="${f(x-23)}" y="${f(y-23)}" width="46" height="46" class="lit" ${d(t)}/>`; };
      for (const k of [...it.cells,...(it.near||[])]) if (!o.all) top(k,it.cells.includes(k)?when(k):t0+.35);
      for (const k of it.cells){ const [x,y]=at(k), t=map.get(k); if (o.all) continue;
        lit+=land?`<g class="lit" ${d(when(k))}><polygon points="${t.a===t.b?poly(x,y):poly(x,y,t.a===kind?t.rot:t.rot+3,4)}" fill="url(#l${kind})" stroke="${c}" stroke-width="3" stroke-linejoin="round"/></g>`:`<g class="lit" ${d(when(k))}>${tileArt(t,x,y)}<polygon points="${poly(x,y,0,6,K-2)}" fill="none" stroke="${c}" stroke-width="4"/></g>`; }
      if (!o.all) for (const k of it.near||[]) if (!done.has(k)&&!set.has(k)){ done.add(k); const [x,y]=at(k); soft+=`<g class="lit" ${d(t0+.35)}>${tileArt(map.get(k),x,y)}<circle cx="${f(x)}" cy="${f(y)}" r="27" fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="5 5"/></g>`; }
      if (it.line) wire(at(it.line[0]),at(it.line[1]),t0+.15,'beam');
      else if (!land){ for (const k of it.cells) for (let e=0;e<3;e++){ const nk=joins(k,e); if (nk) wire(at(k),at(nk),Math.max(when(k),when(nk))); }
        if (kind==='fox'||(kind==='salmon'&&it.near)) for (const k of it.near||[]){ const [q,r]=k.split(',').map(Number), src=it.cells.find(c=>{ const [a,b]=c.split(',').map(Number); return DIRS.some(v=>a+v[0]===q&&b+v[1]===r); }); if (src) wire(at(src),at(k),t0+.4,'ray'); } }
      if (o.all) return;
      const cx=it.cells.reduce((s,k)=>s+at(k)[0],0)/it.cells.length, cy=it.cells.reduce((s,k)=>s+at(k)[1],0)/it.cells.length;
      let m=[cx,cy]; if (!(it.line&&it.cells.length>1)) m=it.cells.map(at).reduce((b,p)=>Math.hypot(p[0]-cx,p[1]-cy)<Math.hypot(b[0]-cx,b[1]-cy)?p:b);
      const big=land?26:19; tags+=`<g transform="translate(${f(m[0])} ${f(m[1]+(land||it.line?0:32))})"><g class="tag" ${d(t0+.45+(land?Math.max(...depth.values())*.16:0))}><rect x="${-big*1.25}" y="${-big*.82}" width="${big*2.5}" height="${big*1.64}" rx="${big*.82}" fill="${c}"/><text y="${big*.36}" font-size="${big*1.05}">+${it.pts}</text></g></g>`; }); }
  const base=tiles.map(t=>{ const [x,y]=xy(t.q,t.r); return tileArt(t,x,y)+`<polygon class="rim" points="${poly(x,y)}"/>`; }).join('');
  return `<svg class="board show" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" role="img" aria-label="${o.label||'Landschaft'}"><g class="${o.all?'':'sleep'}">${base}</g>${soft}${lit}${wires}${o.all?tiles.filter(t=>t.animal).map(t=>{ const [x,y]=xy(t.q,t.r); return `<use href="#t-${t.animal}" x="${f(x-23)}" y="${f(y-23)}" width="46" height="46"/>`; }).join(''):tops}${tags}</svg>`;
}
root.Board={NAME,PLURAL,DISC,LAND,token,land,board,photoTile,oneTile,glow,GLOW};
})(window);
