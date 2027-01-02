// Zustand der App, Speichern und Abgleich zwischen den Geräten.
// Betriebsarten: am WLAN-Server auf dem Mac (lan.js), übers Internet an einem gemeinsamen Tisch (netz.js), als Claude-Seite (claude.use) oder nur in diesem Browser.
const {ANIMALS,HABITATS,DIRS,key} = Cascadia, {NAME,PLURAL,token,land,board,photoTile,oneTile,GLOW} = Board;
const APP_URL = 'https://claude.ai/artifact/2Mk8GqxfJcHUf2SyaReAz7';           // Adresse der Claude-Seite, für die Einladung ohne WLAN-Server
const SITE = 'https://julost161.github.io/cascadia/';                         // öffentliche Website: öffnet verschickte Ergebnisse, auch die aus dem WLAN
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const copy = v => JSON.parse(JSON.stringify(v));
const recall = (k,d) => { try { return JSON.parse(localStorage.getItem(k))??d; } catch { return d; } };
const retain = (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)); return true; } catch { return false; } };
const say = t => { const e=$('#say'); e.textContent=t; clearTimeout(say.t); say.t=setTimeout(()=>e.textContent='',Math.max(4800,t.length*75)); };

const S = {view:'home',gid:null,tab:'cards',pid:null,games:new Map(),loaded:false,local:false,lan:null,online:true,readonly:false,
  mode:'draw',sel:null,card:null,focus:null,only:null,ask:null,askAt:0,invite:false,pick:null,single:false,boxAt:0,swapAt:0,step:0,auto:false,away:false,fresh:null,gate:null,gateMine:null};
const people = new Map();                 // Spieler-id -> Spieler, über alle Partien
const live = new Map();                   // je Spieler, nur auf diesem Gerät: Foto, Raster, Fortschritt, Rückgängig
const L = id => { if (!live.has(id)) live.set(id,{undo:[]}); return live.get(id); };
const G = () => S.games.get(S.gid), P = () => people.get(S.pid);

/* ---------- Dienste ---------- */
const cap = name => window.claude?.use ? window.claude.use(name).catch(()=>null) : Promise.resolve(null);
const lan = (window.LAN||Promise.resolve(null)).then(l=>(S.lan=l,l)).catch(()=>null);
const caps = {db:lan.then(l=>l?l.db:cap('db')), assets:lan.then(l=>l?l.assets:cap('assets')), sample:lan.then(l=>l?null:cap('sample'))};
let sampleOk = null; caps.sample.then(async s => { sampleOk = !!s && !!(await s.limits().catch(()=>null))?.images; window.draw?.(); });

/* ---------- Daten ----------
   games/<id>: Karten und Stand der Auflösung. boards/<Spieler-id>: Name, Landschaft, Zapfen.
   Jedes Handy schreibt nur seinen eigenen Spieler, darum überschreibt niemand den anderen und alle können gleichzeitig beitreten. */
const okMeta = g => g&&typeof g.id==='string'&&g.cards&&ANIMALS.every(a=>/^[ABCD]$/.test(g.cards[a]))&&(g.reveal==null||Number.isInteger(g.reveal));
const okTiles = t => Array.isArray(t)?t.filter(x=>Number.isInteger(x?.q)&&Number.isInteger(x?.r)&&Math.abs(x.q)<99&&Math.abs(x.r)<99).slice(0,60).map(x=>({q:x.q,r:x.r,a:HABITATS.includes(x.a)?x.a:null,b:HABITATS.includes(x.b)?x.b:null,rot:(x.rot|0)%6,animal:ANIMALS.includes(x.animal)?x.animal:null,check:!!x.check})):[];
const okPhoto = p => p&&/^[\w.-]+$/.test(p.asset||'')&&['x','y','w','h'].every(k=>Number.isFinite(p.box?.[k]))?{asset:p.asset,box:p.box}:null;
const cleanId = v => String(v).replace(/[^\w-]/g,'').slice(0,40);
function makeGame(m){
  const g={id:cleanId(m.id),created:+m.created||Date.now(),updated:+m.updated||0,cards:Object.fromEntries(ANIMALS.map(a=>[a,m.cards[a]])),reveal:m.reveal??null,gate:+m.gate||null,done:!!m.done,guest:!!m.guest,demo:!!m.demo};
  return Object.defineProperty(g,'players',{get:()=>[...people.values()].filter(p=>p.gid===g.id).sort((a,b)=>a.seat-b.seat||(a.id<b.id?-1:1))});
}
const makePerson = (gid,name='',more={}) => ({id:uid(),gid,name,seat:Date.now(),cones:0,counted:false,tiles:[],photo:null,shot:null,ready:false,phone:false,go:null,from:null,updated:0,...more});      // counted: Zapfen angefasst oder „keine“ bestätigt. shot: Kennung des Fotos, aus dem die Plättchen stammen. phone: spielt mit eigenem Handy. go: hat „Auflösung starten“ getippt (siehe pass)
const metaOf = g => ({id:g.id,created:g.created,updated:g.updated,cards:g.cards,reveal:g.reveal,gate:g.gate,done:g.done});
const boardOf = p => ({id:p.id,gid:p.gid,name:p.name,seat:p.seat,from:p.from,updated:p.updated,cones:p.cones,counted:p.counted,tiles:p.tiles.map(({q,r,a,b,rot,animal,check})=>({q,r,a,b,rot,animal,check})),photo:p.photo,shot:p.shot,ready:p.ready,phone:p.phone,go:p.go});
function takeGame(m){                                    // Stand eines anderen Geräts übernehmen
  if (!okMeta(m)||dirty.has('games/'+m.id)) return;
  const old=S.games.get(m.id), was=old?.reveal??null, gate=old?.gate;
  if (!old||old.guest){ const g=makeGame({...m,guest:false}); g.stored=true; S.games.set(g.id,g); }
  else { old.stored=true; if (old.done&&!m.done) return save(old);      // ein aufgewachtes Handy macht eine fertige Partie nicht wieder auf
    if (S.lan||(m.updated||0)>old.updated){ Object.assign(old,{updated:m.updated,cards:m.cards,reveal:m.reveal??null,gate:m.gate===undefined?old.gate:+m.gate||null,done:!!m.done});   // am WLAN-Server gilt immer dessen Stand
      const own=old.own||{}; if (Object.keys(own).some(a=>m.cards[a]!==own[a])){ old.cards={...m.cards,...own}; save(old); }               // eigene Kartenwahl, die der Server noch nicht hat, gilt weiter
      if (was!=null&&old.reveal==null&&!old.done&&S.view==='game'&&S.gid===old.id&&S.tab==='show') tell(old);                       // hier schon gestartet, dort noch nicht angekommen
      else if (gate&&gate===S.gateMine&&!old.gate&&old.reveal==null&&!old.done&&S.gid===old.id&&S.tab==='gate'){ S.gateMine=null; old.gate=gate; save(old); } } }        // Prüfseite gerade geöffnet, jemand tippte im selben Augenblick auf eine Karte: noch einmal sagen, aber nur einmal
  (m.players||[]).forEach((x,i)=>{ const id=cleanId(x.id), p=people.get(id); if (p){ p.name=p.name||String(x.name||''); } else people.set(id,makePerson(m.id,String(x.name||''),{id,seat:i})); });   // ältere Partien
  const g=S.games.get(m.id);
  if (S.loaded&&S.view==='game'&&S.gid===g.id&&g.reveal!=null&&g.reveal!==was&&!(S.away&&was!=null)){ S.tab='show'; S.step=g.reveal; S.auto=false; S.away=false; }   // die Auflösung läuft auf allen Handys mit
}
function takePerson(b){
  if (!b?.id||!b.gid||dirty.has('boards/'+b.id)) return; const id=cleanId(b.id), p=people.get(id), l=live.get(id), n=p||makePerson(cleanId(b.gid),'',{id,seat:0}); n.stored=true;
  const v={gid:cleanId(b.gid),name:b.name!=null?String(b.name).slice(0,24):n.name,seat:b.seat??n.seat,from:b.from||null,updated:b.updated||0,cones:Math.max(0,Math.min(31,b.cones|0)),tiles:okTiles(b.tiles),photo:okPhoto(b.photo),counted:b.counted===undefined?n.counted:!!b.counted,shot:/^\w{1,20}$/.test(b.shot||'')?String(b.shot):null,ready:b.ready??(b.tiles?.length>0),phone:b.phone===undefined?n.phone:!!b.phone,go:/^[A-D]{5}\d{1,3}-\w{1,10}$/.test(b.go||'')?b.go:null};
  if (p&&(S.lan?JSON.stringify(boardOf({...p,...v}))===JSON.stringify(boardOf(p)):v.updated<=p.updated)) return;
  if (l?.run){ l.missed=b; for (const k of ['tiles','photo','shot','ready']) delete v[k]; }     // hier wird gerade ein neues Foto gelesen: Name und Zapfen trotzdem übernehmen
  else if (l&&(v.photo&&v.photo.asset!==p?.photo?.asset&&v.photo.asset!==l.asset||v.shot&&l.shot&&v.shot!==l.shot)) Object.assign(l,{flat:null,photo:null,grid:null,scan:null,help:null,quality:null,shot:null,first:0,align:false,error:'',undo:[]});   // jemand anderes hat ein neues Foto geladen
  people.set(id,Object.assign(n,v)); window.learnLater?.(n);
}

/* ---------- Schreiben ---------- */
const dirty = new Map(); let writing=false;
const mark = (path,make) => { dirty.set(path,make); clearTimeout(mark.t); if (S.lan&&path.startsWith('games/')) flush(); else mark.t=setTimeout(flush,250); };
function save(g=G()){ if (!g||g.demo) return; g.updated=Math.max(Date.now(),g.updated+1); if (g.kopie) return sichern([g]); mark(g.guest?'guest':'games/'+g.id,()=>metaOf(g)); }
function saveP(p=P()){ const g=p&&S.games.get(p.gid); if (!g||g.demo) return; p.updated=Math.max(Date.now(),p.updated+1); learnLater(p); if (g.kopie) return sichern([g]); mark(g.guest?'guest':'boards/'+p.id,()=>boardOf(p)); }
const pack = test => { const gs=[...S.games.values()].filter(g=>!g.demo&&test(g)), ids=new Set(gs.map(g=>g.id)); return {games:gs.map(g=>({...metaOf(g),guest:g.guest})),people:[...people.values()].filter(p=>ids.has(p.gid)).map(boardOf)}; };
function catchUp(id,l){ const b=l.missed, p=people.get(id); l.missed=null; if (b&&p){ p.updated=0; takePerson(b); } }              // Lesen abgebrochen: nachholen, was andere inzwischen eingetragen haben
const unpack = d => { for (const m of d?.games||[]) if (okMeta(m)&&!S.games.has(m.id)) S.games.set(m.id,makeGame(m)); for (const b of d?.people||[]) takePerson(b); };
const saved = path => { const g=path.startsWith('games/')&&S.games.get(path.slice(6)); if (g) g.own={}; };
const FULL='Der Speicher ist voll. Lösche alte Partien auf der Startseite.';
function flush(){                                         // am WLAN-Server sofort alles übergeben: lan.js hebt es auf, bis es angekommen ist, auch wenn die Seite zugeht
  if (!S.lan) return flushSlow();
  for (const [path,make] of [...dirty]){ dirty.delete(path); if (path==='guest'){ retain('cascadia.guest',pack(g=>g.guest&&!g.kopie)); continue; }
    const d=S.lan.db.doc(path); (make?d.set(copy(make())):d.delete()).catch(e=>say(e?.code==='full'?FULL:'Speichern hat nicht geklappt. Die nächste Änderung versucht es erneut.')); }
}
async function flushSlow(){
  if (writing||!dirty.size) return; writing=true; const db=await caps.db; let bad=false;
  for (const [path,make] of [...dirty]){ dirty.delete(path);
    if (path==='guest'){ retain('cascadia.guest',pack(g=>g.guest&&!g.kopie)); continue; }
    if (!db){ if (!path.startsWith('learn/')&&!retain('cascadia.v2',pack(g=>!g.guest))) bad=true; else if (path.startsWith('learn/')&&make) retain('cascadia.learn',{...recall('cascadia.learn',{}),[path.slice(6)]:make()}); continue; }
    try { if (make) await db.doc(path).set(copy(make())); else await db.doc(path).delete(); if (!dirty.has(path)) saved(path); }
    catch(e){ if (e?.code==='invalid_argument'&&!S.lan){ if (!S.readonly){ S.readonly=true; say('Du kannst hier nur zuschauen. Zeig deine Landschaft per Code.'); draw(); } } else { bad=true; if (!dirty.has(path)) dirty.set(path,make); } } }
  writing=false;
  if (bad) say('Speichern hat nicht geklappt. Die nächste Änderung versucht es erneut.'); else if (dirty.size) flush();
}
addEventListener('pagehide',flush);

/* ---------- Start und Abgleich ---------- */
const learned = new Map();                // bestätigte Farbproben aus euren eigenen Fotos
async function boot(){
  unpack(recall('cascadia.guest',null)); const db=await caps.db;
  if (S.lan?.table) $('#net').textContent='Kein Internet. Gleich geht es gemeinsam weiter.';
  if (S.lan?.table){ auspacken(); S.lan.table.vorher=()=>festhalten(true); setTimeout(holen,300); } if (S.lan){ S.lan.onSaved=saved; S.lan.onStatus?.(s=>{ S.online=s==='online'; S.unsaved=!!S.lan.unsaved; draw(); }); }
  if (S.lan?.table&&/^#r-/.test(location.hash)&&!recall('cascadia.tische',{})[S.lan.table.code]) openCode();          // verschicktes Ergebnis auf einem fremden Handy: gleich zeigen, da gibt es keinen eigenen Tisch abzuwarten
  if (!db){ S.local=true; unpack(recall('cascadia.v2',null)); for (const [k,v] of Object.entries(recall('cascadia.learn',{}))) if (Array.isArray(v?.samples)) learned.set(k,v);
    for (const g of recall('cascadia.games',[])) if (okMeta(g)&&!S.games.has(g.id)){ S.games.set(g.id,makeGame({...g,done:true})); (g.players||[]).forEach((p,i)=>takePerson({...p,gid:g.id,seat:i,updated:1})); }   // Partien aus der ersten Fassung
    S.loaded=true; arrive(); return draw(); }
  const late=setTimeout(()=>{ if (!S.loaded){ S.slow=true; arrive(); draw(); } },9000), got={games:0,boards:0};
  const err=()=>{ clearTimeout(late); S.slow=true; S.loaded=true; arrive(); draw(); };
  const listen=(col,take,all,path)=>db.collection(col).onSnapshot(snap=>{ const ids=new Set();
    for (const d of snap.docs){ const v=copy(d.data()); if (v?.id) ids.add(cleanId(v.id)); try { take(v); } catch(e){ console.error(e); } }      // ein kaputter Eintrag hält die anderen nicht auf
    if (!snap.metadata?.fromCache){ got[col]=1; for (const [id,o] of all) if (o.stored&&!ids.has(id)&&!dirty.has(path+id)&&!S.games.get(o.gid)?.guest){ all.delete(id); if (col==='games'){ killed.add(id); if (ids.size) vergessen(id); } else forget(id); }
      if (got.games&&got.boards&&!S.loaded){ clearTimeout(late); S.slow=false; const los=()=>{ S.loaded=true; arrive(); }; if (amTisch()){ abgleichen(); ankommen(los); if (!S.loaded) return; } else los(); } }
    if (S.gid&&!G()) S.view='home'; draw(); },err);
  listen('games',takeGame,S.games,'games/'); listen('boards',takePerson,people,'boards/');
  db.collection('learn').onSnapshot(snap=>{ learned.clear(); for (const d of snap.docs) if (Array.isArray(d.data()?.samples)) learned.set(d.id||d.data().id,d.data()); model.cache=null; },()=>{});
}
function arrive(){                                        // beim ersten Laden dort weitermachen, wo dieses Handy hingehört
  openCode(); if (S.view!=='home'||Lobby.arrived()) return; const g=current(), p=g&&me(g);
  if (p||g&&running(g)&&recall('cascadia.last','')===g.id) return enter(g,true); if (g) return;
  const d=lastDone(true); if (d) enter(d,true);                // nach dem Finale neu geladen: zurück zum Ergebnis
}
function model(){                                         // Farbmodell, vorsichtig angepasst an eure eigenen Fotos
  if (model.cache) return model.cache; const s=[...learned.values()].flatMap(v=>v?.samples||[]).slice(-400);
  try { return model.cache=s.length&&Scan.learn?Scan.learn(COLOR_MODEL,s):COLOR_MODEL; } catch(e){ console.error(e); return COLOR_MODEL; }
}

/* ---------- Partie und Spieler ---------- */
const mine = recall('cascadia.me',{});
function me(g){ if (!g||mine[g.id]==='') return null; let p=people.get(mine[g.id]); if (p&&p.gid===g.id) return p;
  const old=new Set(Object.values(mine)); p=g.players.find(x=>x.from&&old.has(x.from)); if (p){ mine[g.id]=p.id; retain('cascadia.me',mine); } return p||null; }   // nächste Partie: gleiches Handy, gleicher Spieler
const iAm = (g,p) => { const old=me(g); if (old&&old!==p) release(old); if (!p.phone&&!g.demo){ p.phone=true; if (S.games.has(g.id)) saveP(p); } mine[g.id]=p.id; const k=Object.keys(mine); if (k.length>200) delete mine[k[0]]; retain('cascadia.me',mine); };
const release = p => { if (p.phone||p.go){ p.phone=false; p.go=null; saveP(p); } };      // dieses Handy gehört nicht mehr zu diesem Platz: Auf ihn wartet dann niemand
const current = () => [...S.games.values()].filter(g=>!g.demo&&!g.done&&!(g.guest&&S.lan?.table)&&Date.now()-g.created<72e6).sort((a,b)=>b.created-a.created)[0]||null;
const lastDone = seen => [...S.games.values()].filter(x=>x.done&&!x.demo&&!x.guest&&Date.now()-x.updated<72e5&&(seen==='any'||me(x)||seen&&recall('cascadia.last','')===x.id)).sort((a,b)=>b.updated-a.updated)[0]||null;   // eben gespielt
const killed = new Set();                 // gelöschte Partien: ihre Kennung wird nicht noch einmal vergeben
const taken = id => S.games.has(id)||killed.has(id);
function newGame(){                                       // wer fast gleichzeitig beitritt, landet durch die gleiche Kennung in derselben Partie
  let id='t'+Math.floor(Date.now()/6e5).toString(36); if (!S.lan) id=uid(); else if (S.lan.table) id+=S.lan.table.code.slice(0,4); while (taken(id)) id+='b';
  const last=[...S.games.values()].filter(g=>!g.demo&&(amTisch()?zeigbar(g):!g.guest)).sort((a,b)=>b.created-a.created)[0], g=makeGame({id,created:Math.max(Date.now(),(current()?.created||0)+1),cards:last?.cards||Object.fromEntries(ANIMALS.map(a=>[a,'A']))}); S.games.set(id,g); save(g); retain('cascadia.angelegt',[...recall('cascadia.angelegt',[]).slice(-19),id]); return g;      // angelegt: gastLeer in views.js
}
// Sitzt der Tisch schon an einer neueren Partie als dieser?
const nextGame = g => { const c=current(); return c&&c!==g&&c.created>g.created&&!g.demo&&!g.guest&&Date.now()-g.created<72e6&&(!amTisch()||!!me(c)||c.created-g.updated<RUHE)?c:null; };      // viel später begonnen und ohne mich: eine andere Runde
function moveOn(g,n){                                     // mit demselben Namen in die neue Partie wechseln
  const old=me(g); if (old&&!me(n)&&mine[n.id]!==''&&!running(n)){ const same=twin(n,old.name); if (same) iAm(n,same); else if (n.players.length<4){ const p=addPlayer(n,old.name); p.from=old.id; iAm(n,p); } } return n; }
function again(g){                                        // feste Kennungen: Tippen zwei gleichzeitig, entsteht trotzdem nur eine Partie
  const on=nextGame(g); if (on) return moveOn(g,on);
  const m=/^(.*)-n(\d+)$/.exec(g.id), stem=(m?m[1]:g.id).slice(0,30); let k=2; while (taken(stem+'-n'+k)) k++;
  const id=stem+'-n'+k, n=makeGame({id,created:Math.max(Date.now(),g.created+1),cards:{...g.cards}}); S.games.set(id,n); g.players.forEach((p,i)=>{ const x=makePerson(id,p.name,{id:id+'-'+i,seat:i,from:p.id}); people.set(x.id,x); saveP(x); }); save(n); return n;   // die Partie zuletzt: Mit ihr gehen die Plätze gleich mit hinaus, sonst setzt sich ein zweites Handy doppelt dazu
}
function addPlayer(g,name){ const p=makePerson(g.id,name.trim().slice(0,24)); people.set(p.id,p); saveP(p); if (g.gate&&g.reveal==null){ g.gate=1; save(g); } return p; }      // wer dazukommt, beendet eine offene Prüfung (1 = längst abgelaufen): Danach geht sie für alle neu auf
function removePlayer(p){ dropPhoto(p); forget(p.id); people.delete(p.id); live.delete(p.id); const g=S.games.get(p.gid); if (g?.kopie) return sichern([g]); if (g&&!g.demo) mark(g.guest?'guest':'boards/'+p.id,null); if (g?.guest) mark('guest',()=>0); }
async function dropPhoto(p){ if (!p.photo) return; const as=await caps.assets; as?.delete(p.photo.asset)?.catch?.(()=>{}); }
function enter(g,auto){ const p=me(g); if (!p&&!auto&&!g.guest&&!g.demo&&!dabei.has(g.id)) merke(g.id); if (!g.guest&&!g.demo&&/^#r-/.test(location.hash)) try { sessionStorage.setItem('cascadia.gesehen',location.hash); } catch {}       // kam über ein verschicktes Ergebnis und spielt jetzt selbst: Neuladen führt nicht zurück in die fremde Auflösung
  Object.assign(S,{view:'game',gid:g.id,focus:null,only:null,sel:null,card:null,ask:null,invite:false,mode:'draw',away:false,peek:false,gate:null,pid:p?.id||null,
  tab:running(g)?'show':g.done||g.reveal!=null?'result':p||g.players.some(x=>x.tiles.length)?'lands':'cards'}); if (S.tab==='show') S.step=g.reveal; if (!g.demo) retain('cascadia.last',g.id); }
const names = g => g.players.map((p,i)=>p.name.trim()||'Spieler '+(i+1));
const nameOf = p => names(S.games.get(p.gid))[S.games.get(p.gid).players.indexOf(p)];
const calc = g => Cascadia.game(g.cards,g.players);
const played = g => g.players.length>0&&g.players.every(p=>p.tiles.length);
const running = g => played(g)&&!g.done&&g.reveal!=null&&Date.now()-g.updated<36e5;   // die Auflösung läuft gerade, Neue steigen beim gleichen Schritt ein
const checking = g => played(g)&&!g.done&&!g.guest&&g.reveal==null&&!!g.gate&&Math.abs(Date.now()-g.gate)<432e5;   // die Prüfseite vor der Auflösung ist auf allen Handys offen
// Die Auflösung beginnt erst, wenn alle auf „Auflösung starten“ getippt haben. Jedes Handy sagt das nur für seinen eigenen Spieler (go), darum überschreibt keins das andere.
// Die Zusage gilt für genau diese Prüfseite, diese Karten, so viele Mitspieler und Handys: Ändert sich daran etwas, tippen alle noch einmal. Wer ohne Handy mitspielt, hält niemanden auf.
// Springt jemand für ein verschwundenes Handy ein, merkt sich das nur das eigene Gerät (vouched). Den Eintrag des anderen fasst es nicht an, sonst gingen dort im Funkloch eingetragene Zapfen verloren.
const pass = g => ANIMALS.map(a=>g.cards[a]).join('')+g.players.length+g.players.filter(p=>p.phone).length+'-'+(g.gate||0).toString(36);
const vouched = new Set();
const pending = g => g.players.filter(p=>p.phone&&p.go!==pass(g)&&!vouched.has(p.id+pass(g)));
const agreed = g => g.players.some(p=>p.phone)&&!pending(g).length;
const allReady = g => played(g)&&g.players.every(p=>p.ready);
const tell = g => { if (!g||g.demo||g.guest||S.readonly||g.done) return; g.reveal=S.step; save(g); };   // Schritt der Auflösung an alle

/* ---------- Einladung und Codes ---------- */
const qrCache = new Map();
const qr = text => { if (qrCache.has(text)) return qrCache.get(text); let out; try { const q=QR.make(text), n=q.length; let d=''; for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (q[y][x]) d+=`M${x} ${y}h1v1h-1z`; out=`<svg class="qr" viewBox="-3 -3 ${n+6} ${n+6}" role="img" aria-label="QR-Code"><rect x="-3" y="-3" width="${n+6}" height="${n+6}" fill="#fff"/><path d="${d}" fill="#0d2b20" shape-rendering="crispEdges"/></svg>`; } catch { return ''; } qrCache.set(text,out); return out; };
const code = (kind,g,i) => APP_URL+'#'+Share.encode(kind,g,i);
const resultUrl = g => (S.lan?.table?location.origin+location.pathname:SITE)+'#'+Share.encode('r',g);            // nur zum Ansehen: Die ganze Partie steckt im Link, der Tisch kommt darin nicht vor
const joinUrl = () => S.lan?S.lan.info.urls[0]||location.origin+'/':current()?code('e',current()):APP_URL;
let codeDone=''; try { codeDone=sessionStorage.getItem('cascadia.gesehen')||''; } catch {}
function openCode(){ const h=location.hash; if (h===codeDone||h.length<4) return; const c=Share.decode(h); if (!c) return; if (c.kind==='b'&&!S.loaded) return; codeDone=h; useCode(c); }
function useCode(c){
  let g=S.games.get(c.game.id);
  if (c.kind==='b'){ if (!g) return say('Diese Partie gibt es auf diesem Gerät nicht. Öffne sie zuerst dort, wo sie angelegt wurde.');
    const nm=c.player.name.trim().toLowerCase(), p=g.players.find(p=>p.name.trim().toLowerCase()===nm)||(g.players.length<4?addPlayer(g,c.player.name):null); if (!p) return say('Es sind schon vier Spieler eingetragen.');
    Object.assign(p,{cones:c.player.cones,counted:true,tiles:c.player.tiles,photo:null,shot:null,ready:true}); saveP(p); Object.assign(S,{view:'game',gid:g.id,tab:'lands',focus:null}); say(`Landschaft von ${nameOf(p)} übernommen.`); return draw(); }
  if (c.kind==='r'&&S.lan?.table&&(!g||geliehen(g))){ const id='schau-'+c.game.id; c={...c,game:{...c.game,id,players:c.game.players.map((p,i)=>({...p,id:id+'-'+i}))}}; g=S.games.get(id); }      // eigene Kennung: kommt nie einer echten Partie am Tisch in die Quere
  if (!g||(geliehen(g)&&c.kind==='r')){ g=makeGame({...c.game,guest:true,updated:Date.now(),done:c.kind==='r'}); S.games.set(g.id,g); c.game.players.forEach((x,i)=>people.set(x.id,makePerson(g.id,x.name,{...x,gid:g.id,seat:i,ready:x.tiles.length>0}))); mark('guest',()=>0); }
  Object.assign(S,{view:'game',gid:g.id,focus:null,sel:null,step:0,tab:c.kind==='r'?'show':me(g)?'lands':'join'}); draw();
}
addEventListener('hashchange',()=>{ codeDone=''; openCode(); });
const script = (src,sum) => new Promise((ok,no)=>{ const e=document.createElement('script'); e.src=src; e.integrity=sum; e.crossOrigin='anonymous'; e.onload=ok; e.onerror=no; document.head.append(e); });
async function readCode(file){                            // QR-Code vom Handy eines Mitspielers abfotografieren
  try { if (!window.jsQR) await script('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js','sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx'); const c=await Vision.load(file);
    for (const m of [700,1100,1600]){ const f=Math.min(1,m/Math.max(c.width,c.height)), o=document.createElement('canvas'); o.width=c.width*f; o.height=c.height*f; const x=o.getContext('2d'); x.drawImage(c,0,0,o.width,o.height); const q=jsQR(x.getImageData(0,0,o.width,o.height).data,o.width,o.height), t=q&&S.lan?.table?.from(q.data), v=q&&Share.decode(q.data.split('#')[1]); if (t) return t===S.lan.table.code?(S.lan.table.da(),say('An diesem Tisch sitzt du schon.')):S.lan.table.go(t); if (v) return useCode(v); }
    say('Auf dem Foto ist kein lesbarer Code. Geh etwas näher ran.'); } catch { say('Der Code ließ sich nicht lesen.'); }
}
