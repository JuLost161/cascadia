// Vom Foto zur Landschaft: laden, auf dem Gerät lesen, notfalls Raster von Hand oder Claude fragen.
const WHY={not_granted:'Du hast die Erkennung nicht erlaubt. Du kannst die Plättchen von Hand eintragen.',rate_limited:'Dein Claude-Kontingent ist gerade ausgeschöpft. Versuch es später noch einmal.',session_expired:'Bitte melde dich neu bei Claude an.',sampling_disabled:'Claude ist für dieses Konto nicht verfügbar.',photo:'Dieses Bild lässt sich nicht öffnen. Nimm bitte ein JPEG- oder PNG-Foto.',image_rejected:'Dieses Bild lässt sich nicht verwenden. Nimm bitte ein anderes Foto.'};
const why = e => WHY[e?.code]||'Die Erkennung hat diesmal nicht geklappt. Versuch es noch einmal oder trag die Plättchen von Hand ein.';
const VERSION = (document.currentScript?.src.match(/\?v=\w+$/)||[''])[0];
const nap = () => new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));
const S3 = Math.sqrt(3), zoom = (H,f) => H.map((v,i)=>i<6?v*f:v);
function small(photo){ const f=Math.min(1,1100/Math.max(photo.width,photo.height)), c=document.createElement('canvas'); c.width=Math.round(photo.width*f); c.height=Math.round(photo.height*f); const x=c.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(photo,0,0,c.width,c.height); return {img:x.getImageData(0,0,c.width,c.height),f}; }

let reader=null, turn=0; const waiting=new Map();
function helper(){                                       // der Leser im Hintergrund; gibt es ihn nicht, liest die Seite selbst
  if (reader==null) try { reader=new Worker('worker.js'+VERSION); reader.onmessage=e=>{ const w=waiting.get(e.data.id); if (e.data.at!=null){ w?.onstep?.(e.data.at); return; } waiting.delete(e.data.id); w&&(e.data.error?w.no(new Error(e.data.error)):w.ok(e.data.result)); }; reader.onerror=()=>{ reader=false; for (const w of waiting.values()) w.ok(w.here()); waiting.clear(); }; } catch { reader=false; }
  return reader;
}
let warmed=false; function warmUp(){ if (warmed) return; warmed=true; setTimeout(()=>helper()?.postMessage?.({warm:true,model:model()}),400); }   // schon vor dem ersten Foto starten
function scan(img,start,onstep){                          // onstep(0 bis 1): wie weit das gründliche Nachlesen ist
  const here=()=>Scan.read(img,model(),start); if (!helper()) return here();
  return new Promise((ok,no)=>{ const id=++turn; waiting.set(id,{ok,no,here,onstep}); reader.postMessage({id,img:{width:img.width,height:img.height,data:img.data},model:model(),start}); });
}
async function job(p,fn){                                 // ein Leseauftrag je Spieler, mit Fortschritt, Abbruch und Fehlertext
  const l=L(p.id); l.run?.ctl.abort(); const run=l.run={text:'Landschaft wird gelesen',step:1,ctl:new AbortController()}; l.error=''; draw(); await nap();
  if (p.ready&&!S.games.get(p.gid)?.done){ await S.lan?.fresh?.(); if (l.run!==run) return; if (l.missed){ l.run=null; catchUp(p.id,l); l.run=run; } p.ready=false; saveP(p); }      // wer neu fotografiert, hat noch nicht bestätigt, das sehen auch die anderen. Vorher nachholen, was sie eingetragen haben, während hier die Kamera offen war
  const step=(text,n,slow)=>{ run.text=text; run.step=n; run.slow=slow; if (l.run===run) draw(); };
  try { await fn(l,run,step); }
  catch(e){ if (e?.code!=='cancelled'&&l.run===run){ l.error=why(e); if (!e?.code) console.error(e); if (l.photo&&!p.tiles.length&&e?.code!=='photo'){ l.grid=l.grid||Vision.defaultGrid(l.photo.width,l.photo.height); l.align=true; } } }
  finally { if (l.run===run){ l.run=null; catchUp(p.id,l); draw(); } }
}
function careful(p,l,run,at){                             // die Landschaft ist gefunden, jetzt sieht die App jedes Plättchen mehrmals an. Nur der Balken rückt vor, die Seite wird einmal neu gezeichnet
  if (l.run!==run) return; const first=run.at==null; run.at=at; if (first){ run.text='Jedes Plättchen wird noch einmal genau geprüft'; draw(); } else { const bar=document.querySelector('#rb-'+p.id); if (bar) bar.value=at; }
}
const takePhoto = (p,file) => job(p,async(l,run,step)=>{
  l.align=false; l.grid=null; l.trouble=null; const photo=await Vision.load(file); if (l.run!==run) return; l.photo=photo;
  if (l.shown) URL.revokeObjectURL(l.shown); l.shown=URL.createObjectURL(file); draw();
  const {img,f}=small(photo), r=await scan(img,undefined,at=>careful(p,l,run,at)); if (l.run!==run) return;
  if (r&&r.tiles.length>=8){ l.grid={H:zoom(r.H,1/f),cells:r.cells}; return accept(p,run,r.tiles,r); }
  if (sampleOk) return byClaude(p,l,run,step);
  l.grid=Vision.defaultGrid(photo.width,photo.height); l.align=true; l.error='Auf diesem Foto konnte die App keine Plättchen finden.'; l.trouble=Scan.glance(img).hints;
});
async function byClaude(p,l,run,step){                    // Ausweichweg, wenn das Gerät allein nicht weiterkommt
  const sample=await caps.sample; step('Claude sucht die Plättchen',1,true);
  const grid=await Vision.find(sample,l.photo,run.ctl.signal); if (l.run!==run) return;
  if (!grid||grid.cells.length<8||grid.err>.24){ l.grid=grid||Vision.defaultGrid(l.photo.width,l.photo.height); l.align=true; l.error='Ich bin nicht sicher, wo die Plättchen liegen. Schieb die Sechsecke bitte kurz zurecht.'; return; }
  l.grid=grid; step('Tiere und Landschaften werden gelesen',2,true);
  const tiles=await Vision.read(sample,l.photo,grid.H,grid.cells,run.ctl.signal); await accept(p,run,tiles);
}
async function accept(p,run,tiles,read){                  // read: die Lesung zu genau diesem Foto. Erst hier löst sie die alte ab, zusammen mit Plättchen und Bild: Wer vorher abbricht, behält alles Alte
  const l=L(p.id); if (l.run!==run) return; if (!tiles.length) throw {code:'none'};
  const flat=await Vision.flat(l.photo,l.grid.H,tiles.map(t=>[t.q,t.r])); if (l.run!==run) return;
  const now=people.get(p.id); if (!now) return; l.missed=null; l.undo=[]; l.align=false; l.hand=false; l.quality=read?.quality||null; l.scan=read||null; l.anyway=l.skip=false; l.first=tiles.filter(t=>t.check).length; l.help=Object.fromEntries(tiles.filter(t=>t.check).map(t=>[key(t.q,t.r),{why:t.why,alt:t.alt}]));
  l.shot=now.shot=uid(); now.tiles=tiles; now.ready=false; l.flat={url:URL.createObjectURL(flat.blob),box:flat.box}; if (S.pid===p.id){ S.sel=null; S.mode='draw'; S.fresh=p.id; setTimeout(()=>{ S.fresh=null; },2500); if (!tiles.some(t=>t.check)) l.look=true; }
  l.raw=null; saveP(now); store(now.id,flat); keep(now.id,flat.blob); if (gifts.ja&&S.lan?.gift&&!S.readonly){ const shot=l.shot; whole(l.photo,l.grid.H,tiles.map(t=>[t.q,t.r])).then(raw=>{ if (raw&&l.shot===shot&&gifts.ja){ l.raw={...raw,shot,told:true}; keep(now.id,flat.blob); } }).catch(()=>{}); }      // zum Lernen, siehe lernfoto.js
}
const reread = p => job(p,async(l,run)=>{                 // nach dem Anpassen des Rasters
  const {img,f}=small(l.photo), known=l.grid.cells.length>=5?l.grid.cells:null, H=zoom(l.grid.H,f), same=Scan.sameSize(Scan.discs(img));
  const r=await scan(img,{H,cells:known||[[0,0]],discs:same?.inl||[],exact:true}); if (l.run!==run) return; await accept(p,run,r.tiles,r);
});
const askClaude = p => job(p,async(l,run,step)=>{         // nur die unsicheren Plättchen nachlesen lassen
  step('Claude sieht sich die unsicheren Plättchen an',2,true); const open=p.tiles.filter(t=>t.check), got=await Vision.read(await caps.sample,l.photo,l.grid.H,open.map(t=>[t.q,t.r]),run.ctl.signal,true); if (l.run!==run) return;
  const by=new Map(got.map(t=>[key(t.q,t.r),t])); for (const [k,n] of by) if (n.a&&l.help) delete l.help[k]; l.undo.push(copy(p.tiles)); p.tiles=p.tiles.map(t=>{ if (!t.check) return t; const n=by.get(key(t.q,t.r)); return n&&n.a?n:t; }); saveP(p);
});
async function store(pid,flat){                           // entzerrtes Foto dauerhaft ablegen
  const p0=people.get(pid), g=p0&&S.games.get(p0.gid); if (!g||g.demo||g.guest||S.readonly) return; const as=await caps.assets, l=L(pid); if (!as) return;
  try { const a=await as.upload(flat.blob), p=people.get(pid); if (!p) return as.delete(a.id)?.catch?.(()=>{}); const old=p.photo?.asset; l.asset=a.id; p.photo={asset:a.id,box:flat.box}; saveP(p); if (old) as.delete(old)?.catch?.(()=>{}); }
  catch { say('Das Foto konnte nicht gespeichert werden. Der gelesene Plan ist gesichert.'); }
}
function learnFrom(p){                                    // bestätigte Landschaft als Farbprobe merken. Wird sie später berichtigt, auch auf einem anderen Handy, ersetzt die neue Fassung die alte
  const l=remember(p); if (!l?.scan||!l.shot||l.shot!==p.shot||l.run||p.tiles.some(t=>t.check)) return;
  try { const samples=Scan.samples(l.scan,p.tiles), old=learned.get(p.id); if (!samples?.length||JSON.stringify(samples)===JSON.stringify(old?.samples)) return; const doc={id:p.id,created:old?.created||Date.now(),v:VERSION.slice(3),samples}; learned.set(p.id,doc); model.cache=null; if (!S.games.get(p.gid)?.guest&&!S.readonly) mark('learn/'+p.id,()=>doc); } catch(e){ console.error(e); }
}
function learnLater(p){ if (!p.ready||!(live.get(p.id)?.scan||kept.has(p.id))) return; clearTimeout(learnLater[p.id]); learnLater[p.id]=setTimeout(()=>{ const x=people.get(p.id); if (x?.ready) learnFrom(x); },1500); }
const photoOf = p => { const l=remember(p); if (l?.flat) return {url:l.flat.url,box:l.flat.box}; return p.photo&&(!S.lan||S.lan.assets)?{url:S.lan?S.lan.assets.url(p.photo.asset):'/_blob/'+encodeURIComponent(p.photo.asset),box:p.photo.box}:null; };

/* ---------- Foto und Vorschläge über ein Neuladen hinweg merken ---------- */
// Auf der Website liegt das ganze Foto nur auf diesem Handy (zum Lernen geht der Ausschnitt hinaus, siehe lernfoto.js). Damit nach einem Neuladen beim Nachfragen nichts fehlt, hebt der Browser es mit den Vorschlägen höchstens einen Tag auf.
// Weg ist es früher, wenn ein neues Foto kommt oder wenn die Partie oder der Spieler gelöscht wird, während die Seite hier offen ist. Speichert ein Server die Fotos (WLAN, Claude), bleiben hier nur die Vorschläge.
const KEEP=864e5, kept=new Map(); let shelf=null;
const openShelf=()=>shelf||=new Promise((ok,no)=>{ const r=indexedDB.open('cascadia',1); r.onupgradeneeded=()=>r.result.createObjectStore('fotos',{keyPath:'id'}); r.onsuccess=()=>{ r.result.onclose=()=>{ shelf=null; }; ok(r.result); }; r.onerror=r.onblocked=()=>no(r.error); });
async function onShelf(mode,fn){ for (let i=0;i<2;i++) try { const db=await openShelf(); return await new Promise((ok,no)=>{ const t=db.transaction('fotos',mode), q=fn(t.objectStore('fotos')); t.oncomplete=()=>ok(q?.result); t.onerror=t.onabort=()=>no(t.error); }); } catch { shelf=null; } return null; }      // ohne Ablage geht es weiter wie bisher
async function keep(pid,blob){ const l=L(pid), p=people.get(pid); if (!p||S.games.get(p.gid)?.demo) return;
  const rec={id:pid,shot:l.shot,at:Date.now(),box:l.flat.box,help:l.help,first:l.first,quality:l.quality,scan:l.scan?{proof:l.scan.proof,offset:l.scan.offset}:null,photo:null,raw:l.raw||null}; if (!await caps.assets) rec.photo=await blob.arrayBuffer(); if (l.shot===rec.shot&&people.has(pid)) await onShelf('readwrite',s=>s.put(rec)); }
function forget(pid){ kept.delete(pid); onShelf('readwrite',s=>s.delete(pid)); }
async function sweep(){ const now=Date.now(); for (const r of await onShelf('readonly',s=>s.getAll())||[]) if (!(Math.abs(now-r.at)<KEEP)) forget(r.id); else if (!kept.has(r.id)) kept.set(r.id,r); }
sweep().then(()=>{ if (kept.size) window.draw?.(); }); setInterval(sweep,18e5);
function remember(p){ const l=live.get(p.id), r=kept.get(p.id); if (!r||!p.shot||r.shot!==p.shot||l?.shot===p.shot||l?.run) return l; const k=L(p.id);
  return Object.assign(k,{shot:r.shot,help:r.help,first:r.first,quality:r.quality,scan:r.scan,raw:r.raw||null,flat:r.photo?{url:URL.createObjectURL(new Blob([r.photo],{type:'image/jpeg'})),box:r.box}:null}); }

/* ---------- Raster von Hand auf das Foto legen ---------- */
function align(p){
  const l=L(p.id), box=$('#align'), W=l.photo.width, Hh=l.photo.height, c=document.createElement('canvas'), f=Math.min(1,1400/Math.max(W,Hh));
  c.width=W*f; c.height=Hh*f; c.getContext('2d').drawImage(l.photo,0,0,c.width,c.height);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('viewBox',`0 0 ${W} ${Hh}`); box.append(c,svg);
  const base=l.grid.cells.length?l.grid.cells.map(x=>Vision.pos(...x)):[[0,0],[S3*5,0],[S3*5,6]], xs=base.map(b=>b[0]), ys=base.map(b=>b[1]);
  const corners=[[Math.min(...xs),Math.min(...ys)],[Math.max(...xs),Math.min(...ys)],[Math.max(...xs),Math.max(...ys)],[Math.min(...xs),Math.max(...ys)]];
  const paint=()=>{ const H=l.grid.H, on=new Set(l.grid.cells.map(x=>key(...x))), I=Vision.invert(H), seen=[[0,0],[W,0],[W,Hh],[0,Hh],[W/2,Hh/2]].map(q=>Vision.cellAt(...Vision.apply(I,q))), qs=seen.map(s=>s[0]), rs=seen.map(s=>s[1]); let s='';
    const lim=(v,m)=>Math.max(-40,Math.min(40,m(...v)));
    for (let r=lim(rs,Math.min);r<=lim(rs,Math.max);r++) for (let q=lim(qs,Math.min)-1;q<=lim(qs,Math.max)+1;q++){ const [x,y]=Vision.pos(q,r), o=Vision.apply(H,[x,y]); if (o[0]<0||o[1]<0||o[0]>W||o[1]>Hh) continue;
      const pts=Array.from({length:6},(_,i)=>{ const a=(60*i-30)*Math.PI/180; return Vision.apply(H,[x+Math.cos(a),y+Math.sin(a)]).map(v=>v.toFixed(1)).join(); }).join(' '); s+=`<polygon class="cell ${on.has(key(q,r))?'on':''}" data-c="${key(q,r)}" points="${pts}"/>`; }
    svg.innerHTML=s+corners.map((k,i)=>{ const o=Vision.apply(H,k), x=Math.max(0,Math.min(W,o[0])), y=Math.max(0,Math.min(Hh,o[1])); return `<circle class="grip" data-g="${i}" cx="${x}" cy="${y}" r="${Math.max(W/32,W/box.clientWidth*17)}"/>`; }).join(''); $('#count').textContent=l.grid.cells.length; };
  const at=e=>{ const b=svg.getBoundingClientRect(); return [(e.clientX-b.left)/b.width*W,(e.clientY-b.top)/b.height*Hh]; }; let grab=null; align.grid=l.grid;
  svg.onpointerdown=e=>{ const g=e.target.dataset?.g; if (g!=null){ align.grab=grab={i:+g,pts:corners.map(k=>Vision.apply(l.grid.H,k))}; svg.setPointerCapture(e.pointerId); e.preventDefault(); } };
  svg.onpointermove=e=>{ if (!grab) return; grab.pts[grab.i]=at(e); const H=Vision.fit(corners.map((k,i)=>[k,grab.pts[i]])); if (H&&H.every(Number.isFinite)){ l.grid.H=H; paint(); } };
  svg.onpointerup=svg.onpointercancel=()=>{ if (!grab) return; align.grab=grab=null; draw(); };
  svg.onclick=e=>{ const k=e.target.dataset?.c; if (!k) return; const i=l.grid.cells.findIndex(x=>key(...x)===k); if (i<0) l.grid.cells.push(k.split(',').map(Number)); else l.grid.cells.splice(i,1); paint(); };
  paint();
}
