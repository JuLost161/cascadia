// Nur eigene Partien. An einem Tisch im Internet (netz.js) stehen alle Partien, die dort je gespielt wurden, und wer einmal den Code hatte, kann dort weiterspielen. Darum gilt:
// 1. Jede Runde bekommt ihren eigenen Tisch: Zwei Stunden nach der letzten eigenen Partie nimmt das Handy still einen neuen (weiterziehen). So erscheint hier nicht, was die anderen später woanders spielen.
// 2. Eigene Partien liegen als Kopie auf diesem Handy (cascadia.meine) und stehen unter „Frühere Partien“, egal an welchem Tisch sie gespielt wurden. Fremde stehen dort nie.
// Am WLAN-Server und in der Claude-Version gibt es keinen Tisch, dort bleibt alles wie es ist.
const RUHE=72e5, VORRAT='cascadia.meine', amTisch=()=>!!S.lan?.table, geliehen=g=>g.guest&&!g.kopie;      // geliehen: das verschickte Ergebnis einer anderen Runde

/* ---------- Welche Partie ist meine? ---------- */
const dabei=new Set(recall('cascadia.dabei',[]));          // geöffnet, ohne selbst einen Platz zu haben: ein Handy zählt für alle, oder jemand schaut zu
function merke(...ids){ for (const x of recall('cascadia.dabei',[])) dabei.add(x); for (const id of ids) dabei.add(id); retain('cascadia.dabei',[...dabei].slice(-200)); }
const meine=g=>!amTisch()||!!g.kopie||!!me(g)||dabei.has(g.id);
const genannt=g=>{ const n=recall('cascadia.name',''); return !g.guest&&typeof n==='string'&&!!n.trim()&&!!twin(g,n); };      // jemand anders hat für mich mitgezählt
const zeigbar=g=>!g.demo&&(meine(g)||genannt(g))&&!(amTisch()&&geliehen(g)), belegt=g=>g.players.some(p=>p.tiles.length), echte=()=>[...S.games.values()].filter(g=>!g.demo&&!g.guest);

/* ---------- Kopien auf diesem Handy ---------- */
function vorrat(f){ const v=recall(VORRAT,{}); f(v); let k=Object.keys(v).filter(x=>v[x]?.g).sort((a,b)=>v[b].g.created-v[a].g.created).slice(0,40);      // jedes Mal frisch lesen: Ein zweiter Tab schreibt vielleicht auch gerade
  while (!retain(VORRAT,Object.fromEntries(k.map(x=>[x,v[x]])))&&k.length>1) k=k.slice(0,-1); }
const sichern=gs=>{ if (gs.length) vorrat(v=>{ for (const g of gs) v[g.id]={g:{...metaOf(g),tisch:g.tisch||S.lan.table.code},p:g.players.map(boardOf)}; }); }, vergessen=id=>{ if (amTisch()&&recall(VORRAT,{})[id]) vorrat(v=>{ delete v[id]; }); };
const neueste=(g,ps)=>Math.max(+g.updated||0,...ps.map(p=>+p.updated||0));
function kopie(e){                                         // aus dem Vorrat auf die Startseite. Eine echte Partie am Tisch geht immer vor
  if (!okMeta(e?.g)||!Array.isArray(e.p)) return null; const id=cleanId(e.g.id), old=S.games.get(id); if (old&&!old.kopie) return null; if (old) for (const p of old.players) people.delete(p.id);
  const g=Object.assign(makeGame({...e.g,guest:true}),{kopie:true,tisch:String(e.g.tisch||'')}); S.games.set(id,g); for (const b of e.p) takePerson({...b,gid:id}); return g; }
let zuletzt=''; function festhalten(alle,laden){                 // fertige Partien sofort, angefangene beim Weggehen
  if (!amTisch()||!S.loaded&&!laden) return; const gs=echte().filter(g=>zeigbar(g)&&belegt(g)&&(alle||g.done)), k=gs.map(g=>g.id+neueste(g,g.players)).join(); if (k!==zuletzt){ zuletzt=k; const v=recall(VORRAT,{}); sichern(gs.filter(g=>!v[g.id]||neueste(v[g.id].g,v[g.id].p)<=neueste(g,g.players))); } }      // wer an der Kopie etwas berichtigt hat, behält das
const hierher=e=>e?.g?.tisch===S.lan.table.code, auspacken=()=>{ if (amTisch()) for (const e of Object.values(recall(VORRAT,{}))) if (!hierher(e)) kopie(e); };      // die vom eigenen Tisch kommen gleich echt: An einer Kopie ginge verloren, was man bis dahin einträgt
function abgleichen(){                                     // der Tisch ist geladen: Was dort gelöscht wurde oder gar nicht mehr meins ist, verschwindet auch aus dem Vorrat. Ist er ganz leer, bleibt die Kopie
  const leer=!echte().length; for (const [id,e] of Object.entries(recall(VORRAT,{}))) if (hierher(e)){ const g=S.games.get(id); if (leer) kopie(e); else if (!g&&id===ziel) kopie(e); else if (!g||!zeigbar(g)) vergessen(id); } }

/* ---------- Umstieg und früherer Tisch ---------- */
// Wer mit der Handykamera scannt, landet gleich am neuen Tisch. Seine Partien vom alten holt sich das Handy danach (netz.js merkt ihn sich in cascadia.holen), ohne Netz beim nächsten Mal.
const platz=(id,ps)=>{ const v=new Set(Object.values(mine).filter(Boolean)); return ps.some(p=>p.id===mine[id]||p.from&&v.has(p.from)); };
const umzug=c=>recall('cascadia.umstieg',[]).includes(c), erledigt=c=>{ if (umzug(c)) retain('cascadia.umstieg',recall('cascadia.umstieg',[]).filter(x=>x!==c)); };      // Tische aus der Zeit vor dieser Fassung, jeder wird einmal durchgesehen
function umstieg(list){ const last=recall('cascadia.last',''), ids=list.filter(({g})=>g.id===last).map(({g})=>g.id);      // vor dieser Fassung hat sich das Handy Partien ohne eigenen Platz nicht gemerkt: die letzte geöffnete, und wenn es nie einen Platz hatte, alle ganz ohne Handys
  if (!list.some(({g,p})=>platz(g.id,p))) ids.push(...list.filter(({p})=>!p.some(x=>x.phone)).map(({g})=>g.id)); merke(...ids); }
async function holen(){ for (const h of recall('cascadia.holen',[])) try { if (h.c===S.lan.table.code){ retain('cascadia.holen',recall('cascadia.holen',[]).filter(x=>x.c!==h.c)); continue; } const d=await S.lan.table.lies(h.c), list=d.games.filter(okMeta).map(g=>({g:{...g,tisch:h.c},p:d.boards.filter(b=>b?.gid===g.id)})), n=recall('cascadia.name',''), ich=typeof n==='string'&&n.trim().toLowerCase(); if (umzug(h.c)){ umstieg(list); erledigt(h.c); }
      const neu=list.filter(({g,p})=>p.some(x=>x.tiles?.length)&&(platz(g.id,p)||dabei.has(g.id)||ich&&p.some(x=>String(x.name||'').trim().toLowerCase()===ich))).filter(({g,p})=>{ const e=recall(VORRAT,{})[g.id]; return !e||neueste(e.g,e.p)<neueste(g,p); }).map(kopie).filter(Boolean);
      sichern(neu); retain('cascadia.holen',recall('cascadia.holen',[]).filter(x=>x.c!==h.c)); if (neu.length) draw(); } catch { continue; } }

/* ---------- Weiterziehen ---------- */
// Die offene Partie hier gehört nicht mir. Eingeladen bin ich trotzdem, wenn ich dafür gekommen bin (Code gescannt, reingelassen) oder wenn sie jemand an meinem frischen Tisch eröffnet hat.
function eingeladen(c){ const t=S.lan.table, h=t.hier(); if (h.g===c.id) return true; if (!h.w||c.created-h.at>RUHE||echte().some(g=>g!==c&&meine(g)&&g.updated>h.at)) return false; t.setz({g:c.id,w:0}); return true; }
// Die nächste Partie derselben Runde: bald nach meiner letzten begonnen und noch im Gang. Bin ich dort noch dabei oder spielen die anderen ohne mich weiter? Das entscheidet das WLAN: Wird sie gerade in meinem gespielt, bleibe ich am Tisch.
const regung=c=>Math.max(c.created,neueste(c,c.players)), zuletztHier=(gs=echte())=>Math.max(S.lan.table.hier().at,...gs.filter(meine).map(g=>g.updated));
const runde=(c,gs)=>c.created-Math.max(zuletztHier(gs.filter(g=>g!==c)),S.games.get(S.lan.table.hier().g)?.updated||0)<RUHE&&Date.now()-regung(c)<108e5;
async function suche(c,alt){ for (let i=0;i<2;i++){ if (i) await new Promise(r=>setTimeout(r,1500)); if (await Lobby.hier(c,i?0:alt)!==false) return false; } return true; }      // zweimal fragen: Direkt nach dem Entsperren läuft manches Handy noch kurz über mobile Daten. Unbekannt heißt bleiben
const woanders=(c,alt=0)=>Promise.race([suche(c,alt).catch(()=>false),new Promise(r=>setTimeout(r,1e4,false))]);
const ziel=(()=>{ try { const z=sessionStorage.getItem('cascadia.oeffnen'); sessionStorage.removeItem('cascadia.oeffnen'); return z; } catch { return null; } })();      // wegen dieser Partie aus der Liste sind wir an ihren Tisch zurückgekehrt (A.open)
// true: unterwegs zum nächsten Tisch. 'unklar': erst das WLAN ansehen (woanders), dann mit weg=true noch einmal fragen
function weiterziehen(laden,weg){ const t=S.lan?.table; if (!t||S.readonly||!retain('cascadia.probe',1)) return false; const gs=echte(), c=current();      // probe: Ein Browser, der sich nichts merken darf, wüsste am neuen Tisch nicht mehr, woher er kommt
  if (!gs.length){ t.da(); if (laden) erledigt(t.code); return false; }
  if (laden){ if (umzug(t.code)){ umstieg(gs.map(g=>({g,p:g.players}))); erledigt(t.code); } if (t.alle){ merke(...gs.filter(g=>g!==c).map(g=>g.id)); t.alle=false; } }      // mit dem Tisch-Link gekommen: Seine Partien sind gewollt
  const bleibt=!!c&&(meine(c)||genannt(c)||eingeladen(c)), feld=document.activeElement;
  if (bleibt||Date.now()-zuletztHier(gs)<RUHE||S.view!=='home'||S.invite||Lobby.waiting||S.lan.waiting||Tour.on||laden&&/^#[ebr]-/.test(location.hash)||feld?.matches?.('input')&&feld.value!==feld.defaultValue) return false;
  if (c&&runde(c,gs)){ if (!weg) return 'unklar'; retain('cascadia.vorhin',{c:t.code,at:Date.now()}); }      // ganz sicher ist das nie, darum bietet die Startseite danach den Rückweg an
  const e=gs.filter(zeigbar).sort((a,b)=>b.updated-a.updated)[0]; if (e) t.note(names(e),true,e.updated);      // im Menü heißt der Tisch nach meiner letzten Partie dort
  festhalten(true,true); S.loaded=false; t.weiter(); return true; }
function ankommen(los){                                    // der Tisch ist geladen: weiterziehen oder los(). Solange das WLAN zu klären ist, bleibt „Einen Moment“ stehen
  if (ankommen.an) return; if (ziel&&S.games.has(ziel)){ los(); return enter(S.games.get(ziel),true); } const w=weiterziehen(true); if (w===true) return; if (w!=='unklar') return los(); ankommen.an=true;
  woanders(current()).then(weg=>{ ankommen.an=false; if (S.loaded) return; if (!weg||weiterziehen(true,true)!==true) los(); draw(); }); }
const vorbei=g=>amTisch()&&!!g?.done&&!nextGame(g)&&Date.now()-g.updated>RUHE;      // diese Runde ist um, das Handy nimmt auf der Startseite einen neuen Tisch: hier also niemanden mehr einladen und nichts mehr eröffnen
const heikel=()=>{ const c=current(); return S.view==='home'&&!!echte().length&&Date.now()-zuletztHier()>RUHE&&!(c&&(meine(c)||genannt(c))); };      // gleich geht es wohl weiter: bis dahin nichts zeigen, was fremd sein könnte
async function zurueck(wach){                              // nach dem Aufwachen und jede Minute: erst entscheiden, wenn der gemeinsame Stand wieder da ist. Ohne Verbindung nie, sonst stünde man vor einer Fehlerseite
  const da=()=>navigator.onLine!==false&&document.visibilityState==='visible'&&S.loaded; if (!amTisch()||!S.loaded||document.visibilityState!=='visible') return; const still=wach===true&&heikel(); let w=false; if (still){ S.klaeren=true; draw(); }
  try { await new Promise(r=>setTimeout(r,0)); if (!await S.lan.fresh(8000)||!da()) return; if (S.view==='game'&&S.invite&&vorbei(G())){ S.invite=false; draw(); } w=weiterziehen(); if (w==='unklar') w=await woanders(current(),wach===true?0:6e5)&&da()&&weiterziehen(false,true); }
  finally { if (still) S.klaeren=false; if (still||w===true||wach===true&&S.view==='game'&&G()?.done) draw(); } }      // auch eine Ergebnisseite neu zeichnen, „Noch eine Partie“ gilt nach Stunden nicht mehr
setInterval(()=>zurueck(),6e4);
document.addEventListener('visibilitychange',()=>{ if (document.visibilityState==='hidden'){ if (amTisch()&&S.loaded){ festhalten(true); vormerken(); } } else zurueck(true); });
function vormerken(){ const c=current(); if (c){ if (!meine(c)) eingeladen(c); } else if (!echte().length) S.lan.table.da(); }      // die Partie, die gerade an meinem Tisch aufgemacht hat, auch nach dem Essen noch kennen
