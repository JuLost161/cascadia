// Vom Foto zum Spielplan: 1. Claude nennt die Plättchen-Mitten, 2. daraus wird ein (perspektivisches)
// Sechseckraster gerechnet, 3. jedes Feld wird entzerrt ausgeschnitten und einzeln von Claude gelesen.
(root => {
const S3 = Math.sqrt(3), DIRS = Cascadia.DIRS, key = Cascadia.key;
const pos = (q,r) => [S3*(q+r/2), 1.5*r];                         // Rasterkoordinaten, Sechseck-Radius 1
const cellAt = (x,y) => { let r=y/1.5, q=x/S3-r/2, s=-q-r, Q=Math.round(q), R=Math.round(r), S=Math.round(s);
  const a=Math.abs(Q-q), b=Math.abs(R-r), c=Math.abs(S-s); if (a>b&&a>c) Q=-R-S; else if (b>c) R=-Q-S; return [Q,R]; };
const apply = (H,[x,y]) => { const w=H[6]*x+H[7]*y+1; return [(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w]; };
function invert(H){ const [a,b,c,d,e,f,g,h]=H, i=1;
  const m=[e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d]; return m.slice(0,8).map(v=>v/m[8]); }
function solve(M,n){ const w=n+1, o=[];                             // M: n Zeilen mit je n+1 Zahlen am Stück
  for (let c=0;c<n;c++){ let p=c; for (let i=c+1;i<n;i++) if (Math.abs(M[i*w+c])>Math.abs(M[p*w+c])) p=i;
    if (Math.abs(M[p*w+c])<1e-12) return null; if (p!==c) for (let j=0;j<w;j++){ const t=M[c*w+j]; M[c*w+j]=M[p*w+j]; M[p*w+j]=t; }
    for (let i=0;i<n;i++) if (i!==c){ const f=M[i*w+c]/M[c*w+c]; if (f) for (let j=c;j<=n;j++) M[i*w+j]-=f*M[c*w+j]; } }
  for (let i=0;i<n;i++) o.push(M[i*w+n]/M[i*w+i]); return o; }
// Kleinste Quadrate; board→foto. Bei wenigen Punkten ohne Perspektive.
function fit(pairs, persp=true){
  const s = 1000, n = persp?8:6, w=n+1, M=new Float64Array(n*w);
  const add=(row,t)=>{ for (let i=0;i<n;i++){ const a=row[i]; if (a){ M[i*w+n]+=a*t; for (let j=0;j<n;j++) M[i*w+j]+=a*row[j]; } } };
  for (const [[x,y],[U,V]] of pairs){ const u=U/s, v=V/s; add([x,y,1,0,0,0,-u*x,-u*y],u); add([0,0,0,x,y,1,-v*x,-v*y],v); }
  const h = solve(M,n); if (!h) return null;
  return [h[0]*s,h[1]*s,h[2]*s,h[3]*s,h[4]*s,h[5]*s,persp?h[6]:0,persp?h[7]:0];
}
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
// Raster aus ungenauen Mittelpunkten schätzen: viele kleine Dreiecke als Keim, jeder wächst Feld für Feld
// zum Gesamtraster (erst ohne, dann mit Perspektive); das stimmigste und gleichmäßigste gewinnt.
const ang = (a,b) => Math.atan2(b[1]-a[1],b[0]-a[0]);
function axes(H,c){ const o=apply(H,c), v=[[S3,0],[S3/2,1.5],[-S3/2,1.5]].map(([x,y])=>[apply(H,[c[0]+x/2,c[1]+y/2]),apply(H,[c[0]-x/2,c[1]-y/2])]);
  return {len:v.map(([p,m])=>dist(p,m)), east:ang(v[0][1],v[0][0]), o}; }
function grow(points,seed,width){
  let pairs=seed, H=null, size=0;
  for (let round=0;round<14;round++){
    H=fit(pairs.map(p=>[pos(...p[0]),p[1]]), pairs.length>=9); if (!H) return null;
    const I=invert(H), have=new Set(pairs.map(p=>key(...p[0]))), used=new Map();
    for (const p of points){ const b=apply(I,p); if (!b.every(Number.isFinite)) continue; const c=cellAt(...b), k=key(...c), e=dist(b,pos(...c));
      if (e<.55 && (have.has(k)||DIRS.some(([q,r])=>have.has(key(c[0]+q,c[1]+r)))) && (!used.has(k)||used.get(k)[2]>e)) used.set(k,[c,p,e]); }
    pairs=[...used.values()]; if (pairs.length<3) return null;
    if (pairs.length===size && round>5) break; size=pairs.length;
  }
  const mid=[0,1].map(i=>pairs.reduce((s,p)=>s+pos(...p[0])[i],0)/pairs.length), ax=axes(H,mid);
  const err=pairs.reduce((s,p)=>s+p[2],0)/pairs.length, lost=points.length-pairs.length;
  return {H, cells:pairs.map(p=>p[0]), pairs, err, lost, mid, bad:err+lost*.06+.25*(Math.max(...ax.len)/Math.min(...ax.len)-1)+(width?.6*Math.max(0,Math.abs(Math.log(ax.len[0]*ax.len[1]*ax.len[2]/width**3)/3)-.12):0)};
}
function lattice(points,size){          // size: erwartete Feldbreite, falls bekannt
  if (points.length<4) return null;
  const mid=[0,1].map(k=>points.reduce((s,p)=>s+p[k],0)/points.length); let top=null;
  for (const p of [...points].sort((a,b)=>dist(a,mid)-dist(b,mid)).slice(0,9)){
    const near=points.filter(o=>o!==p).sort((a,b)=>dist(a,p)-dist(b,p)).slice(0,6);
    for (const u of near) for (const v of near){
      const turn=((ang(p,v)-ang(p,u))*180/Math.PI+720)%360, l=dist(p,u)/dist(p,v);
      if (turn<35||turn>88||l<.62||l>1.6) continue;
      const g=grow(points,[[[0,0],p],[[1,0],u],[[0,1],v]],size); if (g&&(!top||g.bad<top.bad)) top=g;
    }
  }
  if (!top||top.cells.length<4) return null;
  // so drehen, dass die Reihen im Foto möglichst waagerecht laufen
  const turn=((Math.round(-axes(top.H,top.mid).east/(Math.PI/3))%6)+6)%6;
  let cells=top.cells; for (let i=0;i<turn;i++) cells=cells.map(([q,r])=>[q+r,-q]);
  const H=fit(cells.map((c,i)=>[pos(...c),top.pairs[i][1]]), cells.length>=9);
  return {H, cells, err:top.err, lost:top.lost};
}
// Startraster ohne Erkennung
function defaultGrid(w,h){ const R=Math.min(w/12,h/9.5); const c=[w/2-R*S3*2.5,h/2-R*3];
  return {H:[R,0,c[0],0,R,c[1],0,0], cells:[]}; }

async function load(blob){
  let img; try { img = await createImageBitmap(blob,{imageOrientation:'from-image'}); }
  catch { img = await new Promise((ok,no)=>{ const i=new Image(), u=URL.createObjectURL(blob); i.onload=()=>ok(i); i.onerror=()=>no({code:'photo'}); i.src=u; }); }
  const f=Math.min(1,2800/Math.max(img.width,img.height)), c=document.createElement('canvas');
  c.width=Math.round(img.width*f); c.height=Math.round(img.height*f); c.getContext('2d').drawImage(img,0,0,c.width,c.height); return c;
}
const jpeg = (c,q=.9) => new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no({code:'photo'}),'image/jpeg',q));
function shrink(c,mp=1.15e6){ const f=Math.min(1,Math.sqrt(mp/(c.width*c.height)),1560/Math.max(c.width,c.height)), o=document.createElement('canvas');
  o.width=Math.round(c.width*f); o.height=Math.round(c.height*f); const x=o.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(c,0,0,o.width,o.height); return {canvas:o,f}; }
// Rechteck des Rasters entzerrt abbilden
function warp(src,H,x0,y0,w,h,scale,pixels){
  const W=Math.round(w*scale), G=Math.round(h*scale), out=new ImageData(W,G), o=out.data;
  const s=pixels||src.getContext('2d').getImageData(0,0,src.width,src.height), d=s.data;
  const [A,B,C,D,E,F,I,J]=H, w1=s.width, h1=s.height-1, row=w1*4; for (let i=3;i<o.length;i+=4) o[i]=255;
  for (let j=0,k=0;j<G;j++){ const Y=y0+j/scale; for (let i=0;i<W;i++,k+=4){
    const X=x0+i/scale, z=I*X+J*Y+1, u=(A*X+B*Y+C)/z, v=(D*X+E*Y+F)/z, x=Math.floor(u), y=Math.floor(v);
    if (!(x>=0&&y>=0&&x<w1-1&&y<h1)){ o[k]=o[k+1]=o[k+2]=60; continue; }
    const a=u-x, b=v-y, a1=1-a, b1=1-b, p=(y*w1+x)*4, n=p+row;
    o[k]=(d[p]*a1+d[p+4]*a)*b1+(d[n]*a1+d[n+4]*a)*b; o[k+1]=(d[p+1]*a1+d[p+5]*a)*b1+(d[n+1]*a1+d[n+5]*a)*b; o[k+2]=(d[p+2]*a1+d[p+6]*a)*b1+(d[n+2]*a1+d[n+6]*a)*b; } }
  const c=document.createElement('canvas'); c.width=W; c.height=G; c.getContext('2d').putImageData(out,0,0); return c;
}
function hexPath(x,cx,cy,R){ x.beginPath(); for (let i=0;i<6;i++){ const a=(60*i-30)*Math.PI/180; x.lineTo(cx+R*Math.cos(a),cy+R*Math.sin(a)); } x.closePath(); }
// Bögen mit je zwölf einzeln freigestellten Feldern
function sheets(src,H,cells){
  const pixels=src.getContext('2d').getImageData(0,0,src.width,src.height), out=[], C=300, R=116;
  for (let s=0;s<cells.length;s+=12){
    const part=cells.slice(s,s+12), c=document.createElement('canvas'); c.width=C*4; c.height=C*Math.ceil(part.length/4);
    const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
    part.forEach(([q,r],i)=>{ const [bx,by]=pos(q,r), cx=C*(i%4)+C/2+8, cy=C*Math.floor(i/4)+C/2+10, m=1.02, t=warp(src,H,bx-m,by-m,2*m,2*m,R/m*1.0,pixels);
      x.save(); hexPath(x,cx,cy,R); x.clip(); x.drawImage(t,cx-t.width/2,cy-t.height/2); x.restore();
      x.fillStyle='#000'; x.textAlign='center'; x.textBaseline='middle'; x.font='bold 24px sans-serif';
      for (let d=0;d<6;d++){ const a=60*d*Math.PI/180; x.fillText(d+1,cx+(R*.866+15)*Math.cos(a),cy+(R*.866+15)*Math.sin(a)); }
      x.fillStyle='#c00'; x.font='bold 30px sans-serif'; x.textAlign='left'; x.fillText('#'+(s+i+1),C*(i%4)+6,C*Math.floor(i/4)+22); });
    out.push(c);
  }
  return out;
}
const FIND = (w,h) => `This photo (${w} x ${h} pixels) shows one player's finished landscape in the board game Cascadia: about 23 equally sized hexagonal tiles lying edge to edge in one connected honeycomb. The starting piece is three hexagons joined together; count each of its three hexagons separately. Many hexagons have a round wooden animal disc on them, a few have none.
Find the exact centre of every hexagon of this landscape, including the ones without a disc. Go row by row and do not skip hexagons at the border. Ignore scoring cards, loose tiles or discs beside the landscape, pine cone tokens and other players' landscapes.
Reply with only JSON: {"tiles":[[x,y],...]} where x runs from 0 (left) to ${w} and y from 0 (top) to ${h}, in pixels of this image.`;
const READ = n => `The image${n>12?'s show':' shows'} ${n} numbered cut-outs (#1 to #${n}, red numbers at the top left of each cut-out) from a photo of a Cascadia board game landscape. Each cut-out is one hexagon, point up. The small black digits 1 to 6 name its six edges: 1 = right, 2 = lower right, 3 = lower left, 4 = left, 5 = upper left, 6 = upper right.
For each cut-out report:
- "tile": true if a landscape tile fills the hexagon, false if it is table, background or something else.
- "edges": six letters, the terrain touching edges 1,2,3,4,5,6 in that order. M = mountain (grey/white rock and snow), F = forest (dark green trees), P = prairie (golden yellow), W = wetland (light yellow-green with small turquoise ponds), R = river (blue water). A tile shows either one terrain on all six edges, or exactly two terrains that each cover three neighbouring edges, split by a line from corner to corner. A narrow strip of a different colour right at the rim is only the neighbouring tile; ignore it.
- "animal": the animal on the round WOODEN DISC lying on the tile. The disc is large, about half as wide as the hexagon: bear (dark brown disc), elk (tan/beige disc), salmon (pink/red disc), hawk (light blue disc), fox (orange disc). Use "none" if there is no wooden disc. Tiles have small printed animal icons (one, two or three little circles, each clearly smaller than a disc, sometimes with a small white pine cone); these are not discs, so a tile that shows only printed icons is "none".
- "sure": false if you are in doubt about any of this, else true.
Reply with only a JSON array with exactly ${n} objects in order: [{"n":1,"tile":true,"edges":"FFFPPP","animal":"bear","sure":true},...]`;

function asTile(edges){
  const e=String(edges||'').toUpperCase(); if (!/^[MFPWR]{6}$/.test(e)) return {a:null,b:null,rot:0,miss:6};
  let top={miss:9}; const set=[...new Set(e)];
  for (const a of set) for (const b of set) for (let rot=0;rot<3;rot++){
    let miss=0; for (let d=0;d<6;d++) if (Cascadia.edge({a,b,rot},d)!==e[d]) miss++;
    if (miss<top.miss) top={a,b,rot,miss}; }
  return top;
}
async function find(sample,photo,signal){
  const {canvas,f}=shrink(photo);
  const r=await sample.json(FIND(canvas.width,canvas.height),{images:[await jpeg(canvas)],signal,cache:false});
  const pts=(r&&Array.isArray(r.tiles)?r.tiles:[]).map(p=>[Number(p?.[0])/f,Number(p?.[1])/f]).filter(p=>p.every(Number.isFinite));
  return lattice(pts);
}
// Auch Lücken und Randfelder prüfen, die an mindestens zwei erkannte Felder grenzen
function candidates(cells){ const has=new Set(cells.map(c=>key(...c))), n=new Map();
  for (const [q,r] of cells) for (const [a,b] of DIRS){ const k=key(q+a,r+b); if (!has.has(k)) n.set(k,(n.get(k)||0)+1); }
  return [...cells,...[...n].filter(([,c])=>c>1).map(([k])=>k.split(',').map(Number))].sort((a,b)=>a[1]-b[1]||a[0]-b[0]); }
async function read(sample,photo,H,cells,signal,exact){
  const list=exact?cells:candidates(cells), found=new Set(cells.map(c=>key(...c))), max=(await sample.limits().catch(()=>null))?.images?.maxCount||1, tiles=[];
  for (let i=0;i<list.length;i+=12*max){
    const part=list.slice(i,i+12*max), imgs=await Promise.all(sheets(photo,H,part).map(c=>jpeg(c,.92)));
    const ans=await sample.json(READ(part.length),{images:imgs,signal,cache:false});
    const byN=new Map((Array.isArray(ans)?ans:[]).map(a=>[Number(a?.n),a]));
    part.forEach(([q,r],j)=>{ const a=byN.get(j+1), was=found.has(key(q,r));
      if (!a){ if (was) tiles.push({q,r,a:null,b:null,rot:0,animal:null,check:true}); return; }
      if (a.tile===false||a.tile==='false') return;
      const t=asTile(a.edges), animal=Cascadia.ANIMALS.includes(a.animal)?a.animal:null;
      tiles.push({q,r,a:t.a,b:t.b,rot:t.rot,animal,check:a.sure===false||t.miss>0||!was||(!animal&&a.animal!=='none')}); });
  }
  return tiles;
}
// Entzerrtes Foto des Spielfelds, passend zum Raster
async function flat(photo,H,cells){
  const p=cells.map(c=>pos(...c)), x=p.map(v=>v[0]), y=p.map(v=>v[1]), m=1.7;
  const box={x:Math.min(...x)-m,y:Math.min(...y)-m}; box.w=Math.max(...x)+m-box.x; box.h=Math.max(...y)+m-box.y;
  return {box, blob:await jpeg(warp(photo,H,box.x,box.y,box.w,box.h,Math.min(90,1500/box.w)),.82)};
}
root.Vision={pos,cellAt,apply,invert,fit,lattice,axes,defaultGrid,load,sheets,asTile,candidates,find,read,flat,warp,jpeg};
})(typeof window==='undefined'?globalThis:window);
