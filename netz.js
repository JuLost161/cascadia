// Verbindung übers Internet, wenn kein Mac als Server da ist: Die Handys treffen sich an einem „Tisch“ in einer Firebase-Datenbank, ohne deren Bibliothek.
// Eingeschaltet nur durch <meta name="cascadia-netz" content="https://….firebasedatabase.app"> in der Seite (siehe website.js). Fotos bleiben auf dem Gerät, bis auf den Ausschnitt zum Lernen (lernfoto.js, abschaltbar).
// Ablage: tische/<Code>/<games|boards>/<id> = {j: Eintrag als Text, '' heißt gelöscht, v: Fassung, b: Gerät, t: Ankunft nach der Uhr der Datenbank, a: Alter bei der Ankunft in ms}.
// Die Regeln (firebase.rules.json) nehmen nur v = bisherige Fassung + 1 an. So merkt ein Handy, wenn ihm jemand zuvorgekommen ist, statt dessen Änderung zu überschreiben.
(root => {
const conf=document.querySelector('meta[name="cascadia-netz"]'), DB=conf?.content.replace(/\/+$/,''), ABC='abcdefghijkmnpqrstuvwxyz23456789', CODE=/^[a-km-z2-9]{20}$/, PATH=/^(games|boards)\/[\w-]{1,40}$/, MAX=9000;
if (!DB||!/^https?:\/\//.test(DB)) return;
const recall=(k,d)=>{ try { return JSON.parse(localStorage.getItem(k))??d; } catch { return d; } }, retain=(k,v)=>{ try { localStorage.setItem(k,JSON.stringify(v)); } catch {} };
const fresh=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(b=>ABC[b&31]).join(''), read=text=>{ const c=/#t-([^&#\s]+)/.exec(text||'')?.[1]; return CODE.test(c||'')?c:null; };

/* ---------- Tisch: steht in der Adresse, damit Lesezeichen und Startbildschirm ihn behalten ---------- */
// Welcher Tisch gilt? Ein Verlaufseintrag dieser Seite (history.state) bleibt am Tisch dieses Tabs, auch wenn er noch den alten Code trägt. Das Symbol auf dem Startbildschirm
// trägt immer den Code vom Hinzufügen, dort gilt der zuletzt benutzte Tisch. Sonst gewinnt eine Einladung: ein Code mit „&komm“ (QR-Code, verschickter Link) oder einer, den dieses Gerät noch nie gesehen hat.
// Ein alter, schon bekannter Code in der Adresse (Lesezeichen, Vorschlag des Browsers) führt dagegen zum zuletzt benutzten Tisch. Ein leerer Tisch verdrängt nie einen gemerkten, an dem schon jemand saß.
// Jede Runde hat ihren eigenen Tisch: Nach zwei Stunden ohne eigene Partie nimmt eigene.js einen neuen, sonst stünden hier die Partien aller, die je einen Code gescannt haben.
const tab=c=>{ try { if (c) sessionStorage.setItem('cascadia.tisch',c); return sessionStorage.getItem('cascadia.tisch'); } catch { return null; } }, seen=recall('cascadia.tisch','');
const icon=(navigator.standalone||matchMedia('(display-mode:standalone)').matches)&&performance.getEntriesByType('navigation')[0]?.type==='navigate';
const ART=h=>/#t-[^&#\s]+&(komm|tisch)\b/.exec(h)?.[1], here=read(location.hash), art=ART(location.hash), erst=!recall('cascadia.orte',null), orte=()=>recall('cascadia.orte',null)||[seen,...Object.keys(recall('cascadia.tische',{}))], neu=!!here&&!orte().includes(here), gast=!history.state&&(neu||!!art);      // „&tisch“: der Link zum Tisch auf der Ergebnisseite, zeigt auch die früheren Partien dort
let fort=false;      // schon auf dem Weg zu einem anderen Tisch
const old=[history.state&&tab(),icon&&seen,gast&&here,seen,here,conf.dataset.tisch].find(c=>CODE.test(c||'')), code=old||fresh(), come=gast&&code===here, alle=come&&art!=='komm', anders=here&&!history.state&&!icon&&here!==code?here:null, hier=(c=code)=>{ const x=recall('cascadia.hier',{})[c]; return {at:+x?.at||0,w:x?.w||0,g:x?.g||null}; }, 
  setz=(x,c=code)=>{ if (fort&&c===code) return; const all=recall('cascadia.hier',{}); all[c]={...hier(c),...x}; retain('cascadia.hier',Object.fromEntries(Object.entries(all).sort((a,b)=>(b[0]===c)-(a[0]===c)||b[1].at-a[1].at).slice(0,8))); }, da=(c=code)=>setz({at:Date.now(),w:1},c), link=c=>location.origin+location.pathname+'#t-'+c;
const mark=(c,state)=>{ try { history.replaceState(state,'','#t-'+c); return true; } catch { return false; } };
tab(code); retain('cascadia.orte',[...orte().filter(c=>c!==code&&CODE.test(c)),code].slice(-60)); if (come||!old) da();
// Partien von früheren Tischen holt eigene.js nach: beim Scannen die vom letzten, beim Umstieg auf diese Fassung die von allen bekannten
{ const weg=[...(come||erst?[seen]:[]),...(erst?Object.keys(recall('cascadia.tische',{})):[])].filter(c=>CODE.test(c)&&c!==code), h=recall('cascadia.holen',[]); for (const c of weg) if (!h.some(x=>x.c===c)) h.push({c}); if (weg.length) retain('cascadia.holen',h.slice(-12)); if (erst){ const u=[...new Set([seen,...Object.keys(recall('cascadia.tische',{}))])].filter(c=>CODE.test(c)); if (u.length) retain('cascadia.umstieg',u); } }
if (art==='komm'&&come||!recall('cascadia.tische',{})[seen]) retain('cascadia.tisch',code); if (!/^#[ebr]-/.test(location.hash)) mark(code,{...history.state,tisch:code}); document.querySelector('#codefoto')?.setAttribute('capture','environment');
const go=(c,still)=>{ table.vorher?.(); fort=c!==code; if (!still) da(c); retain('cascadia.tisch',c); tab(c); if (!mark(c,{tisch:c})) location.replace(link(c)); location.reload(); };
addEventListener('popstate',()=>{ const c=read(location.hash); if (c&&c!==code&&history.state) mark(code,{...history.state,tisch:code}); });        // Zurück-Geste nach einem Tischwechsel
addEventListener('hashchange',()=>{ const c=read(location.hash); if (!c||history.state) return; if (c!==code&&(ART(location.hash)||!orte().includes(c))) return go(c); if (c===code) da(); mark(code,{tisch:code}); });      // neuer Link im selben Tab
const table={ code, from:read, go, da, alle, hier, setz, link:link(code)+'&tisch', anders,      // anders: der Code aus einem alten Link oder Lesezeichen, dem dieses Handy nicht gefolgt ist
  async lies(c){ const r=await fetch(`${DB}/tische/${c}.json`,{cache:'no-store',signal:AbortSignal.timeout(8000)}); if (!r.ok) throw new Error('nicht erreichbar'); const d=await r.json()||{}, all=k=>Object.values(d[k]||{}).map(x=>{ try { return x?.j?JSON.parse(x.j):null; } catch { return null; } }).filter(x=>x&&typeof x==='object'&&x.id); return {games:all('games'),boards:all('boards')}; }, make:()=>go(fresh()),
  weiter(){ const z=Object.entries(recall('cascadia.hier',{})).filter(([c])=>c!==code&&CODE.test(c)).sort((a,b)=>b[1].at-a[1].at)[0]; z&&z[1].at>hier().at?go(z[0],true):go(fresh()); },      // ein liegen gebliebener Tab folgt an den Tisch, an dem dieses Handy inzwischen sitzt, statt einen neuen aufzumachen. Dort entscheidet sich, ob er noch gilt
   others:()=>Object.entries(recall('cascadia.tische',{})).filter(([c,t])=>c!==code&&CODE.test(c)&&t?.names?.length).sort((a,b)=>b[1].at-a[1].at).slice(0,4).map(([c,t])=>({code:c,names:t.names.map(String),at:+t.at||0})),
  note(names,eigen=true,at=Date.now()){ if (!names.length) return; const all=recall('cascadia.tische',{}); if (recall('cascadia.tisch','')!==code) retain('cascadia.tisch',code); if (!eigen||all[code]?.names?.join()===names.join()) return; all[code]={names,at}; retain('cascadia.tische',Object.fromEntries(Object.entries(all).sort((a,b)=>b[1].at-a[1].at).slice(0,8))); } };

function line(error){
  const raw=new Map(), at=p=>`${DB}/tische/${code}/${p}.json`; let skew=0, epoch=0;              // raw: Pfad → {j,v,b,at,t}, at: angekommen, t: getippt. skew: Uhr der Datenbank minus Uhr hier
  const good=d=>d&&typeof d.j==='string'&&Number.isInteger(d.v)&&d.v>0?{j:d.j,v:d.v,b:String(d.b),at:+d.t||0,t:(+d.t||0)-(+d.a||0)}:null, value=d=>{ if (!d?.j) return null; try { const v=JSON.parse(d.j); return v&&typeof v==='object'&&!Array.isArray(v)?v:null; } catch { return null; } };
  const learn=(p,d)=>{ const old=raw.get(p); if (!d||old&&old.v>d.v) return false; raw.set(p,d); skew=Math.max(skew,d.at-Date.now()); return true; };      // kommt etwas „aus der Zukunft“, geht die Uhr hier nach
  // Eine kleinere Fassung mit späterer Zeit gibt es nur, wenn die Datenbank zwischendurch geleert wurde: dann alles Gemerkte vergessen.
  const reborn=(p,x)=>{ const old=raw.get(p), d=good(x); return !!old&&!!d&&d.v<old.v&&d.at>old.at; }, forget=()=>{ epoch++; raw.clear(); };
  async function ask(p,body){ const c=new AbortController(), t=setTimeout(()=>c.abort(),8000); let r, v=null;     // null als Antwort auf eine Änderung: abgelehnt. POST mit text/plain spart die Vorabfrage des Browsers, sonst ginge beim Schließen der Seite nichts mehr hinaus
    try { r=await fetch(at(p)+(body?'?x-http-method-override=PUT':''),body?{method:'POST',body:JSON.stringify(body),headers:{'content-type':'text/plain'},signal:c.signal,keepalive:true}:{cache:'no-store',signal:c.signal}); v=await r.json(); } catch { throw error('network','Keine Verbindung'); } finally { clearTimeout(t); }
    if (r.ok) return v; if (body&&(r.status===401||r.status===403)) return null; throw error(r.status===400?'refused':'busy',v?.error); }     // Lesen gesperrt: nur gerade nicht erreichbar, die Änderung bleibt in der Warteschlange
  const filled=(p,j)=>{ if (!j||!p.startsWith('boards/')) return false; try { const v=JSON.parse(j); return !!(v.tiles?.length||v.cones||v.ready); } catch { return false; } };      // eine ausgefüllte Landschaft weicht nie einem leeren Platz
  const rest=()=>new Promise(r=>setTimeout(r,4000));
  async function send(p,w){
    if (!PATH.test(p)) throw error('refused','Unbekannter Pfad'); if ((w.json||'').length>MAX) throw error('refused','Eintrag zu groß'); const seen=/^netz(\d+):(\d+)$/.exec(w.on||''), known=seen&&+seen[1]===epoch?+seen[2]:null;
    for (let i=0;i<8;i++){ const old=raw.get(p), v=old?.v||0, other=old&&old.b!==w.by, skip=()=>({skipped:true,rev:v,boot:'netz'+epoch,data:value(old)});
      // Dieselben Regeln wie in server.js: Nachgereichtes wirft nichts Neueres um, und auf einem alten Stand Getipptes auch nicht.
      if (w.late&&other&&known!==v&&old.t>w.made+skew&&!(filled(p,w.json)&&old.j&&!filled(p,old.j))) return skip(); if (w.json!==null&&old&&(w.on==='new'?other&&old.j:known!==null&&v>known&&(other||!old.j))) return skip();
      if (w.json===null&&!old?.j&&old) return {rev:v,boot:'netz'+epoch};
      const sent=Date.now(), r=good(await ask(p,{j:w.json??'',v:v+1,b:w.by,t:{'.sv':'timestamp'},a:w.late?Math.min(2592e6,Math.max(0,Date.now()-w.made)):0})); if (r){ if (r.at) skew=r.at-(sent+Date.now())/2; learn(p,r); return {rev:r.v,boot:'netz'+epoch}; }
      const now=good(await ask(p)); if ((now?.v||0)===v){ await rest(); throw error('refused','Die Datenbank nimmt den Eintrag nicht an'); } if ((now?.v||0)<v) forget(); learn(p,now); }           // jemand war schneller: neu entscheiden
    throw error('busy','Zu viel Betrieb'); }
  function stream(me,on){ const s=new EventSource(`${DB}/tische/${code}.json`), hear=(n,f)=>s.addEventListener(n,e=>{ let m=null; try { m=JSON.parse(e.data); } catch {} f(m); });
    s.onopen=()=>on.open?.();
    hear('put',m=>{ const k=String(m?.path||'').split('/').filter(Boolean);
      if (!k.length){ const docs=[]; if (raw.size&&m&&(m.data===null||[...raw.keys()].some(p=>{ const [c,id]=p.split('/'); return reborn(p,m.data?.[c]?.[id]); }))) forget(); for (const c of ['games','boards']) for (const [id,x] of Object.entries(m?.data?.[c]||{})){ const d=good(x); if (!d||!PATH.test(c+'/'+id)) continue; learn(c+'/'+id,d); docs.push({c,id,data:value(d),rev:d.v}); } return on.all({boot:'netz'+epoch,docs}); }
      const p=k.join('/'), d=good(m.data); if (k.length!==2||!PATH.test(p)||!d) return on.lost(); if (reborn(p,m.data)){ forget(); return on.lost(); } if (!learn(p,d)) return on.ping(0); const v=value(d); v?on.set({c:k[0],id:k[1],data:v,rev:d.v}):on.del({c:k[0],id:k[1],rev:d.v}); });
    hear('patch',()=>on.lost()); hear('keep-alive',()=>on.ping(0)); hear('cancel',()=>on.lost()); hear('auth_revoked',()=>on.lost()); s.onerror=()=>on.lost(); return s; }
  // Fotos zum Lernen: lernfotos/<000 bis 398> = {k,z,bild,plan,t}. Lesen kann sie niemand über die Seite, nur t verrät, ob ein Platz belegt ist (0: wieder frei). Die feste Zahl der Plätze hält den Speicher für die Partien frei.
  // Ändern darf einen belegten Platz nur, wer seinen bisherigen Schlüssel als z mitschickt. Jeder neue Schlüssel wird vor dem Senden gemerkt: Geht nur die Antwort verloren, lässt sich das Foto trotzdem noch löschen.
  const spot=n=>`${DB}/lernfotos/${n}`, taken=async n=>{ const r=await fetch(spot(n)+'/t.json',{cache:'no-store',signal:AbortSignal.timeout(8000)}); if (!r.ok) throw error('refused','Keine Ablage für Fotos'); return !!await r.json(); };
  const lay=async(x,z,d)=>{ const r=await fetch(spot(x.slot)+'.json?x-http-method-override=PUT&print=silent',{method:'POST',headers:{'content-type':'text/plain'},signal:d?.signal||AbortSignal.timeout(2e4),body:JSON.stringify({k:x.keys[0],z:z||'',bild:d?.bild||'',plan:d?.plan||'',t:d?{'.sv':'timestamp'}:0})}); if (!r.ok&&r.status!==401&&r.status!==403) throw error('busy','Später noch einmal'); return r.ok; };
  const gift={ ready:()=>taken('399').then(()=>true,()=>false),
    async send(x,d,save){ try {                           // d fehlt: Platz leeren. true: erledigt, false: später noch einmal
      if (x.slot!==null){ if (x.keys.length<2) x.keys=[fresh(),...x.keys]; for (let i=0;i<2;i++){ save(); if (await lay(x,x.keys[1],d)){ x.keys=[x.keys[0]]; save(); return true; } if (!i) await taken(x.slot); x.keys=[fresh(),x.keys[0]]; } x.slot=null; x.keys=[]; save(); }      // abgelehnt: Lehnt die Datenbank gerade alles ab, bricht taken hier ab und die Schlüssel bleiben, sonst wäre das Foto nie mehr löschbar. Antwortet sie, kam vielleicht der letzte Versuch doch an, dann gilt schon dessen Schlüssel. Sonst ist der Platz geleert und neu vergeben, das Foto also weg
      if (!d) return true;
      for (let i=0;i<12;i++){ const n=String(Math.floor(Math.random()*399)).padStart(3,'0'); if (await taken(n)) continue; x.slot=n; x.keys=[fresh()]; save(); if (await lay(x,'',d)) return true; x.slot=null; x.keys=[]; save(); } return false;
    } catch { return false; } } };
  return {store:'cascadia.netz.'+code,silent:50000,first:60000,keep:2592e6,send,stream,assets:null,gift,modell:async p=>{ const r=await fetch(DB+'/modell/aktuell'+p+'.json',{cache:'no-store',signal:AbortSignal.timeout(2e4)}); if (!r.ok) throw error('refused','Kein Modell'); return r.json(); }};      // siehe modell.js
}
function start({connect,error}){
  const lan=connect({lan:false,urls:[link(code)+'&komm'],name:'Internet'},line(error)), db=lan.db, KEY='cascadia.learn', ears=new Set(), theirs=new Map();
  // Mitlernen: Jede bestätigte Landschaft hinterlässt Farbwerte mit der richtigen Antwort (nur Zahlen, nie das Foto). Sie bleiben auf dem Gerät und gehen an den Tisch, damit
  // die Fotoerkennung auf allen Handys der Runde besser wird. Ablage: proben/<Code>/<Zeit>-<Spieler>, getrennt von den Partien, geladen werden nur die neuesten.
  const own=()=>recall(KEY,{}), at=k=>`${DB}/proben/${code}${k?'/'+k:''}.json`, ring=()=>{ for (const f of ears) f(shots()); };
  const shots=()=>{ const all=new Map(theirs); for (const [id,v] of Object.entries(own())) if (v?.samples) all.set(v.key||id,{...v,id}); return {docs:[...all.values()].sort((a,b)=>a.created-b.created).map(v=>({id:v.id,data:()=>v})),metadata:{fromCache:false}}; };
  const pack=d=>{ let s=JSON.stringify(d); while (s.length>8900&&d.samples.length){ d={...d,samples:d.samples.slice(0,-1)}; s=JSON.stringify(d); } return s; };      // die Datenbank nimmt höchstens 9000 Zeichen
  async function push(){ for (const [id,v] of Object.entries(own())) if (v?.key&&v.at!==code) try { const r=await fetch(at(v.key)+'?x-http-method-override=PUT',{method:'POST',headers:{'content-type':'text/plain'},body:JSON.stringify(pack({id,created:v.created,v:v.v,samples:v.samples}))});
      const all=own(); if ((r.ok||r.status===401)&&JSON.stringify(all[id]?.samples)===JSON.stringify(v.samples)){ all[id].at=code; retain(KEY,all); } } catch { return; } }       // ohne Netz: beim nächsten Mal
  async function pull(){ try { const v=await (await fetch(at()+'?orderBy=%22%24key%22&limitToLast=16',{cache:'no-store'})).json(); theirs.clear();
      for (const [key,j] of Object.entries(v||{})) try { const d=JSON.parse(j); if (Array.isArray(d.samples)) theirs.set(key,{id:String(d.id),key,created:+d.created||0,v:String(d.v||'').slice(0,12),samples:d.samples.slice(0,40)}); } catch {} ring(); } catch {} }
  const put=(id,v)=>{ const all=own(), key=all[id]?.key||(+v?.created||Date.now()).toString(36)+'-'+id; delete all[id]; if (v) all[id]={...v,key}; retain(KEY,Object.fromEntries(Object.entries(all).slice(-24))); push(); return Promise.resolve(); };
  let ready=null, soon=0; db.collection('boards').onSnapshot(s=>{ if (s.metadata.fromCache) return; const now=s.docs.filter(d=>d.data().ready).map(d=>d.id).sort().join(); if (now===ready) return; clearTimeout(soon); soon=setTimeout(pull,ready===null?200:2500); ready=now; });   // jemand hat bestätigt: gleich mitlernen
  lan.db={ doc:p=>p.startsWith('learn/')?{id:p.slice(6),path:p,set:v=>put(p.slice(6),v),delete:()=>put(p.slice(6),null)}:db.doc(p), collection:c=>c==='learn'?{onSnapshot(f){ ears.add(f); Promise.resolve().then(()=>f(shots())); return ()=>ears.delete(f); }}:db.collection(c) };
  lan.table=table; return lan;
}
root.Netz={start};
})(window);
