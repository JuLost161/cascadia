// Partien und Landschaften als kurzer Text (nur a-z und 2-7), damit sie in einen QR-Code passen.
(root => {
const {ANIMALS,HABITATS} = Cascadia, ABC='abcdefghijklmnopqrstuvwxyz234567';
function writer(){ const bits=[]; return {put(v,n){ for (let i=n-1;i>=0;i--) bits.push(v>>>i&1); }, text(s,max){ const c=[...s]; let b; do b=new TextEncoder().encode(c.join('')); while (b.length>max&&c.pop()); this.put(b.length,6); for (const x of b) this.put(x,8); },
  end(){ while (bits.length%5) bits.push(0); let s=''; for (let i=0;i<bits.length;i+=5) s+=ABC[bits[i]<<4|bits[i+1]<<3|bits[i+2]<<2|bits[i+3]<<1|bits[i+4]]; return s; }}; }
function reader(s){ const bits=[]; for (const c of s){ const v=ABC.indexOf(c); if (v<0) throw new Error('code'); for (let i=4;i>=0;i--) bits.push(v>>i&1); } let at=0;
  return {get(n){ if (at+n>bits.length) throw new Error('code'); let v=0; while (n--) v=v*2+bits[at++]; return v; }, text(){ const n=this.get(6), b=new Uint8Array(n); for (let i=0;i<n;i++) b[i]=this.get(8); return new TextDecoder().decode(b); }}; }
function putBoard(w,p){ w.put(Math.min(31,p.cones||0),5); const t=[...p.tiles].sort((a,b)=>a.r-b.r||a.q-b.q); w.put(t.length?1:0,1); if (!t.length) return;
  const q0=Math.min(...t.map(x=>x.q)), r0=Math.min(...t.map(x=>x.r)), W=Math.max(...t.map(x=>x.q))-q0+1, H=Math.max(...t.map(x=>x.r))-r0+1, m=new Map(t.map(x=>[Cascadia.key(x.q-q0,x.r-r0),x])); w.put(W,6); w.put(H,6);
  for (let r=0;r<H;r++) for (let q=0;q<W;q++){ const x=m.get(Cascadia.key(q,r)); w.put(x?1:0,1); if (!x) continue; const a=HABITATS.indexOf(x.a), b=HABITATS.indexOf(x.b); w.put(ANIMALS.indexOf(x.animal)+1,3); w.put(a<0?7:a,3); w.put(b<0?7:b,3); if (a!==b) w.put(x.rot,3); } }
function getBoard(r){ const cones=r.get(5), tiles=[]; if (r.get(1)){ const W=r.get(6), H=r.get(6); for (let y=0;y<H;y++) for (let x=0;x<W;x++) if (r.get(1)){ const an=r.get(3), a=r.get(3), b=r.get(3); tiles.push({q:x,r:y,animal:ANIMALS[an-1]||null,a:HABITATS[a]||null,b:HABITATS[b]||null,rot:a!==b?r.get(3)%6:0,check:false}); } } return {cones,tiles}; }
function head(w,g){ w.put(1,3); w.text(g.id,24); w.put(Math.floor(g.created/1000),32); for (const a of ANIMALS) w.put('ABCD'.indexOf(g.cards[a]),2); w.put(g.players.length,3); }
// e = Einladung, r = fertige Partie, b = eine Landschaft
function encode(kind,g,i){ const w=writer(); head(w,g); if (kind==='b'){ w.put(i,2); w.text(g.players[i].name,63); putBoard(w,g.players[i]); } else for (const p of g.players){ w.text(p.name,63); if (kind==='r') putBoard(w,p); } return kind+'-'+w.end(); }
function decode(s){ const m=/^#?([ebr])-([a-z2-7]+)$/.exec(s||''); if (!m) return null;
  try { const r=reader(m[2]); if (r.get(3)!==1) return null; const g={id:r.text(),created:0,cards:{},players:[]}; if (!/^[\w-]{1,24}$/.test(g.id)) return null; g.created=(r.get(32)>>>0)*1000; for (const a of ANIMALS) g.cards[a]='ABCD'[r.get(2)]; const n=r.get(3); if (n<1||n>4) return null;
    if (m[1]==='b'){ const i=r.get(2); return {kind:'b',game:g,count:n,index:i,player:{name:r.text(),...getBoard(r)}}; }
    for (let i=0;i<n;i++){ const p={id:g.id+'-'+i,name:r.text(),cones:0,tiles:[],photo:null}; if (m[1]==='r') Object.assign(p,getBoard(r)); g.players.push(p); }
    return {kind:m[1],game:g}; } catch { return null; } }
root.Share={encode,decode};
})(typeof window==='undefined'?globalThis:window);
