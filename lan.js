// Verbindung zum kleinen Server im eigenen WLAN (server.js). Anderswo, etwa auf claude.ai, ist window.LAN einfach ein Promise auf null.
// (await LAN) → null oder {info, refreshInfo(), db, assets, onStatus(cb), status, waiting}. onStatus meldet 'online' und 'offline', und noch einmal
// dasselbe, wenn sich info.urls geändert hat. db und assets lassen sich bedienen wie die von claude.ai.
// connect kennt nur Warteschlange, Anzeige und Wiederverbinden. Den Weg nach draußen (line) stellt server() oder, übers Internet, netz.js.
(root => {
const PATH=/^(games|boards|learn|table)\/[\w-]{1,40}$/, DAY=864e5, FIRST=8000;
const error=(code,text)=>Object.assign(new Error(text||code),{code}), wait=ms=>new Promise(r=>setTimeout(r,ms)), random=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
const okInfo=i=>i&&i.lan===true&&Array.isArray(i.urls)?i:null;

async function call(method,url,{body,headers,ms=8000,quick=false}={}){                     // wirft code 'network', wenn keine brauchbare Antwort kam
  const c=new AbortController(), t=setTimeout(()=>c.abort(),ms); let r, v;
  try { r=await fetch(url,{method,headers,body,cache:'no-store',signal:c.signal,...(quick?{keepalive:true}:{})}); v=await r.json(); } catch { throw error('network','Keine Verbindung'); } finally { clearTimeout(t); }
  if (r.ok) return v; throw error(r.status>=500&&r.status!==507||r.status===429||r.status===408?'busy':({403:'forbidden',413:'too_large',507:'full'})[r.status]||'refused',v?.error);
}
async function probe(){
  if (location.protocol!=='http:') return null;
  try { const i=okInfo(JSON.parse(document.querySelector('meta[name="cascadia-lan"]').content)); if (i) return i; } catch {}      // server.js schreibt es gleich in die Seite
  try { return okInfo(await call('GET','/api/info',{ms:1400})); } catch { return null; }
}

// Der Server auf dem Mac. send liefert {rev, boot, skipped?, data?}; stream ruft all, set, del, ping und lost.
const server=()=>({ store:'cascadia.lan.queue', silent:35000,
  send:(p,w,quick)=>call(w.json===null?'DELETE':'PUT','/api/doc/'+p,{body:w.json===null?undefined:w.json,headers:{'content-type':'application/json','x-cascadia-client':w.by,...(w.on?{'x-cascadia-base':w.on}:{}),...(w.late?{'x-cascadia-age':String(Date.now()-w.made)}:{})},quick}),
  stream(me,on){ const s=new EventSource('/api/live?c='+me); for (const n of ['all','set','del','ping']) s.addEventListener(n,e=>{ let m; try { m=JSON.parse(e.data); } catch { return; } on[n](m); }); s.onerror=()=>on.lost(); return s; },
  gift:{ ready:()=>call('GET','/api/lernfoto',{ms:4000}).then(()=>true,()=>false), async send(x,d,save){ x.slot||=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join(''); save(); try { await call('POST','/api/lernfoto/'+x.slot,{body:JSON.stringify(d?{bild:d.bild,plan:d.plan}:{}),ms:60000,headers:{'content-type':'application/json'}}); return true; } catch { return false; } } },      // Fotos zum Lernen, siehe lernfoto.js
  refresh:async()=>okInfo(await call('GET','/api/info',{ms:3000})),
  assets:{ url:id=>'/blob/'+encodeURIComponent(id), delete:async id=>{ await stubborn(()=>call('DELETE','/api/blob/'+encodeURIComponent(id))); },
    upload:async b=>({id:(await stubborn(()=>call('POST','/api/blob',{body:b,ms:60000,headers:{'content-type':/^image\/(jpeg|png|webp)$/.test(b.type)?b.type:'image/jpeg'}}))).id}) } });
const stubborn=async fn=>{ for (let i=0;;i++) try { return await fn(); } catch(e){ if (i>2||!['network','busy'].includes(e.code)) throw e; await wait(1000*3**i); } };

function connect(info,line){
  const STORE=line.store, SILENT=line.silent, me=random(), base=new Map(), queue=new Map(), sending=new Set(), subs=new Map(), told=new Set(), watchers=new Set();
  // base: Stand des Servers, Pfad → {json|null, rev, boot}. queue: eigene, noch nicht bestätigte Änderungen; sie liegen in der Anzeige obenauf.
  let boot=null, synced=false, es=null, since=0, first=FIRST, heard=0, got=false, tries=0, timer=null, gloom=null, state=null, hid=0, leaving=false, again=null, fails=0, rest=null;

  /* ---------- Anzeige ---------- */
  const text=p=>{ const w=queue.get(p); return w?w.json:base.get(p)?.json??null; };
  function snap(c){ const out=[], seen=new Set([...base.keys(),...queue.keys()]); for (const p of seen){ const j=p.startsWith(c+'/')?text(p):null; if (j!==null) out.push({id:p.slice(c.length+1),data:()=>JSON.parse(j)}); } return {docs:out,metadata:{fromCache:!synced}}; }
  function tell(c){ if (told.has(c)) return; told.add(c); Promise.resolve().then(()=>{ told.delete(c); for (const f of [...(subs.get(c)||[])]) show(c,f); }); }
  function show(c,f){ try { f(snap(c)); } catch(e){ console.error(e); } }
  function change(paths,fn){ const was=paths.map(text); fn(); paths.forEach((p,i)=>{ if (text(p)!==was[i]) tell(p.split('/')[0]); }); }       // nur melden, was man auch sieht
  const newer=(p,v)=>{ const b=base.get(p); if (!b||b.boot!==v.boot||b.rev<v.rev) base.set(p,v); };                                   // das Echo der eigenen Änderung kommt oft nach der Antwort

  /* ---------- Schreiben ---------- */
  const stash=()=>{ try { if (queue.size) localStorage.setItem(STORE,JSON.stringify([...queue].map(([p,w])=>[p,w.json,w.made,w.by,w.on]))); else localStorage.removeItem(STORE); } catch {} };
  try { for (const [p,json,made,by,on] of JSON.parse(localStorage.getItem(STORE)||'[]')) if (PATH.test(p)&&Date.now()-made<(line.keep||DAY/2)) queue.set(p,{json,made,by,on:on||null,late:true,done:[]}); } catch {}   // beim letzten Mal nicht mehr losgeworden
  const settle=(w,e)=>{ for (const [ok,no] of w.done.splice(0)) e?no(e):ok(); };
  // Worauf beruht die Änderung? Karten und Auflösung teilen sich alle, darum erfährt der Server den Stand, den dieses Handy kannte. „new“: Hier war der Eintrag noch unbekannt.
  // Eine leere Landschaft überschreibt so nie eine, die es schon gibt; eine ausgefüllte kommt immer an.
  function basis(p,json,old){ const b=base.get(p); if (p.startsWith('games/')) return old?old.on:b?b.boot+':'+b.rev:'new'; if (!p.startsWith('boards/')||json===null||b&&b.json!==null) return null; const v=JSON.parse(json); return v.tiles?.length||v.cones||v.ready?null:'new'; }
  function write(p,json){ if (!PATH.test(p)) return Promise.reject(error('bad_path','Unbekannter Pfad: '+p));
    return new Promise((ok,no)=>{ const old=queue.get(p), w={json,made:Date.now(),by:me,on:basis(p,json,old),late:false,done:[...(old?.done||[]),[ok,no]]}; if (old) old.done=[]; change([p],()=>queue.set(p,w)); stash(); if (state==='offline') settle(w); send(p); }); }
  async function send(p){ const w=queue.get(p); if (!w||sending.has(p)) return; sending.add(p); let r=null, bad=null;           // je Eintrag eine Anfrage zur Zeit, danach gleich der neueste Stand
    try { r=await line.send(p,w,leaving&&(w.json||'').length<30000); } catch(e){ bad=e; }
    sending.delete(p); const last=queue.get(p)===w;
    if (r){ fails=0; settle(w); change([p],()=>{ newer(p,{json:r.skipped?(r.data?JSON.stringify(r.data):null):w.json,rev:r.rev,boot:r.boot}); if (last) queue.delete(p); }); stash(); if (!last) send(p); else if (!r.skipped) lan.onSaved?.(p); return; }
    if (bad.code==='network'||bad.code==='busy'){ w.late=true; settle(w); if (!last){ queue.get(p).late=true; return send(p); } clearTimeout(again); again=setTimeout(flush,Math.min(15000,1000*2**fails++)); if (bad.code==='network'&&got&&!leaving) open(); return; }   // liegt sicher in der Warteschlange
    if (!w.done.length) console.warn('Nicht angenommen: '+p+' ('+bad.message+')'); settle(w,bad); if (last){ change([p],()=>queue.delete(p)); stash(); } else send(p); }
  function flush(){ clearTimeout(again); for (const p of [...queue.keys()]) send(p); }

  /* ---------- Ereignisstrom ---------- */
  const ring=()=>{ for (const f of [...watchers]) try { f(state); } catch(e){ console.error(e); } }, status=s=>{ if (s!==state){ state=s; ring(); } };
  const lost=()=>{ es?.close(); es=null; got=false; if (!gloom&&state!=='offline') gloom=setTimeout(()=>{ gloom=null; status('offline'); },2500); clearTimeout(timer); timer=setTimeout(open,Math.min(10000,500*2**tries++)*(.8+Math.random()*.4)); };   // kurze Aussetzer bleiben unsichtbar
  const asleep=()=>document.visibilityState==='hidden'&&Date.now()-hid>9000;
  function open(){ clearTimeout(timer); es?.close(); es=null; if (leaving||asleep()) return; got=false; first=FIRST; since=heard=Date.now(); const on={open:()=>{ if (s===es&&line.first&&!got){ first=line.first; since=Date.now(); } }, lost:()=>{ if (s===es) lost(); }}, hear=(n,f)=>{ on[n]=m=>{ if (s!==es) return; heard=Date.now(); f(m); }; }; let s=null;
    hear('all',m=>{ const next=new Map(m.docs.map(d=>[d.c+'/'+d.id,{json:d.data===null?null:JSON.stringify(d.data),rev:d.rev,boot:m.boot}])); for (const [p,b] of base) if (b.boot===m.boot&&b.rev>(m.rev??next.get(p)?.rev??0)) next.set(p,b);   // ohne gemeinsame Nummer zählt jeder Eintrag für sich
      change([...new Set([...base.keys(),...next.keys()])],()=>{ base.clear(); for (const [p,b] of next) base.set(p,b); }); boot=m.boot; if (!synced){ synced=true; for (const c of subs.keys()) tell(c); }
      got=true; tries=0; fails=0; clearTimeout(gloom); gloom=null; status('online'); flush(); });
    hear('set',m=>{ const p=m.c+'/'+m.id; change([p],()=>newer(p,{json:JSON.stringify(m.data),rev:m.rev,boot})); });
    hear('del',m=>{ const p=m.c+'/'+m.id; change([p],()=>newer(p,{json:null,rev:m.rev,boot})); }); hear('ping',m=>{ if (lan.unsaved!==(m===2)){ lan.unsaved=m===2; ring(); } });   // 2: Der Mac kann gerade nicht auf die Platte schreiben
    try { s=es=line.stream(me,on); } catch { lost(); } }
  setInterval(()=>{ if (es&&Date.now()-(got?heard:since)>(got?SILENT:first)) lost(); },4000);                               // tote Leitung: Das WLAN ist weg, ohne dass es jemand gemeldet hat
  // Verdeckte Tabs geben ihre Leitung nach 10 Sekunden frei: Browser erlauben nur sechs je Adresse, sonst lädt irgendwann nichts mehr.
  // Handy aufgewacht oder WLAN wieder da: sofort neu verbinden, die alte Leitung ist oft tot, ohne es zu wissen.
  const wake=()=>{ leaving=false; if (es&&Date.now()-since<1000) return; tries=0; fails=0; open(); flush(); renew(); };
  const doze=()=>{ clearTimeout(rest); hid=Date.now(); rest=setTimeout(()=>{ if (document.visibilityState!=='hidden') return; clearTimeout(timer); es?.close(); es=null; got=false; },10000); };
  document.addEventListener('visibilitychange',()=>{ clearTimeout(rest); if (document.visibilityState==='hidden') doze(); else if (!es||!got||Date.now()-hid>3000) wake(); });
  const awake=()=>document.visibilityState!=='hidden'; addEventListener('online',()=>{ if (awake()) wake(); }); addEventListener('pageshow',e=>{ if (e.persisted||leaving){ leaving=false; if (awake()) wake(); } }); addEventListener('offline',()=>{ if (es) lost(); });
  addEventListener('pagehide',()=>{ leaving=true; clearTimeout(timer); es?.close(); es=null; });                            // läuft vor dem letzten Speichern der App, das dann mit keepalive hinausgeht
  // Wechselt der Computer das WLAN, stimmt der QR-Code nicht mehr: Adresse auffrischen und die Beobachter noch einmal rufen.
  async function renew(){ const was=lan.info.urls.join(); await lan.refreshInfo(); if (lan.info.urls.join()!==was&&state) ring(); }
  if (line.refresh) setInterval(()=>{ if (document.visibilityState!=='hidden'&&got) renew(); },10000);
  if (!awake()) doze(); open(); flush();

  const db={ doc:p=>({id:p.split('/')[1],path:p,set:v=>{ let j; try { j=JSON.stringify(v); } catch(e){ return Promise.reject(e); } return v&&typeof v==='object'&&!Array.isArray(v)?write(p,j):Promise.reject(error('refused','Kein Objekt')); },delete:()=>write(p,null)}),
    collection:c=>({ onSnapshot(cb){ let f=s=>cb(s); if (!subs.has(c)) subs.set(c,new Set()); subs.get(c).add(f); if (synced||queue.size) Promise.resolve().then(()=>{ if (subs.get(c).has(f)) show(c,f); }); return ()=>{ subs.get(c).delete(f); }; } }) };
  const lan={ info, db, assets:line.assets||null, gift:line.gift||null, modell:line.modell||null, unsaved:false, get status(){ return state; }, get waiting(){ return queue.size; },
    async fresh(ms=2000){ for (const t=Date.now();!got&&Date.now()-t<ms;) await wait(50); return got; },                             // nach dem Aufwachen kurz warten, bis der gemeinsame Stand wieder da ist
    async refreshInfo(){ try { lan.info=await line.refresh?.()||lan.info; } catch {} return lan.info; },
    onStatus(cb){ watchers.add(cb); if (state) cb(state); return ()=>{ watchers.delete(cb); }; } };
  return lan;
}
root.LAN = probe().then(i=>i?connect(i,server()):root.Netz?.start({connect,error})||null).catch(()=>null);
})(window);
