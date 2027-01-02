// Zeichnen und Bedienen. Daten: store.js, Foto: photo.js, Ansichten: views.js, Auflösung: reveal.js
const stamp = window.claude?.hot;
let shown='', last='', stage=null; const glide=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
function draw(){
  let g=G(); if (S.view==='game'&&!g) S.view='home';
  if (S.view==='game'&&S.tab==='person'&&!(P()&&P().gid===g.id)) S.tab='lands';
  if (S.view==='game'&&S.tab==='show'&&!played(g)) S.tab='lands';
  if (S.view==='game'&&S.loaded&&S.tab!=='show'&&S.gate!==g.gate&&checking(g)&&!(S.tab==='person'&&(busy(P())||S.gate&&P()===me(g)))){ go('gate'); S.gate=g.gate; }      // jemand will auflösen: Alle sehen dieselbe Prüfseite, nur wer noch an seiner Landschaft sitzt oder von dort dorthin zurückging, macht erst fertig
  if (S.view==='game'&&S.tab==='gate'&&!checking(g)) S.tab=g.done?'result':'lands';
  light(S.view==='game'&&(S.tab==='show'||S.tab==='gate'));
  if (S.view==='game'&&S.loaded&&!S.readonly&&!g.demo&&!g.guest&&!g.done){ const my=me(g); if (my&&!my.phone){ my.phone=true; saveP(my); } }      // auch wer vor einer neuen Fassung beigetreten ist oder über die letzte Partie hierher kam
  kickoff(g);
  if (S.view==='game'&&!played(g)) warmUp();
  if (S.lan?.table&&S.loaded&&!S.klaeren){ const now=current()||lastDone('any'); if (now) S.lan.table.note(names(now),zeigbar(now)||!recall('cascadia.tische',{})[S.lan.table.code]); festhalten(); }
  $('#net').hidden=S.online||S.view!=='game'||S.tab!=='show'||!!g.guest;
  if (S.view==='game'&&S.tab==='show') return showStage(g);
  if (align.grab) return;                                 // jemand zieht gerade am Raster: danach neu zeichnen
  if (stage){ Reveal.unmount(); stage=null; last=''; }
  document.body.classList.toggle('fixed',S.invite);
  const html = (S.view==='home'?home()+(S.invite?inviteBox():''):S.tab==='join'?bar(g)+joinPage(g):bar(g)+({cards:setup,lands,gate,result}[S.tab]||(g=>personPage(g,P())))(g)+(S.invite?inviteBox():''))+Lobby.box(); Lobby.turn(); Tour.turn();
  if (html===last&&!($('#align')&&align.grid!==L(S.pid).grid)) return; last=html;
  const el=document.activeElement, at=el?.id, aim=el&&!at&&el.dataset?.act&&$('#app').contains(el)?`[data-act="${el.dataset.act}"][data-v="${CSS.escape(el.dataset.v||'')}"]`:'', win=$('#edit,.sheet')?.className, sel=el?.type==='text'?[el.selectionStart,el.selectionEnd]:null, typed=[...document.querySelectorAll('#app input[type=text]')].filter(e=>e.value!==e.defaultValue).map(e=>[e.id,e.value]), fold=(d,i)=>d.dataset.k||i, open=new Set([...document.querySelectorAll('#app details')].flatMap((d,i)=>d.open?[fold(d,i)]:[])), down=$('#edit')?.scrollTop;
  $('#app').innerHTML=html; if (S.invite) for (const e of $('#app').children) e.inert=!e.matches('.veil,.klopf'); const asked=$('[data-act=gone]')?.dataset.v; if (asked!==draw.asked){ draw.asked=asked; if (asked) S.askAt=Date.now(); else S.doneAt=Date.now(); scrollTo(0,0); }      // neue Nachfrage oder gerade die letzte beantwortet: Der zweite Tipp eines Doppeltipps trifft nichts, was noch niemand gesehen hat
  const page=S.view+S.gid+S.tab+(S.tab==='person'?S.pid:'');
  if (page!==shown){ scrollTo(0,0); shown=page; }
  else { for (const [id,v] of typed){ const e=id&&document.getElementById(id); if (e&&(v||id===at)) e.value=v; } document.querySelectorAll('#app details').forEach((d,i)=>{ if (open.has(fold(d,i))) d.open=true; }); if (at){ const e=document.getElementById(at); e?.focus({preventScroll:true}); if (sel&&e?.setSelectionRange) try { e.setSelectionRange(...sel); } catch {} } else if (aim) $('#app '+aim)?.focus({preventScroll:true}); }
  const box=$('#edit,.sheet'); if (box&&(!win||!box.contains(document.activeElement))&&!document.activeElement?.closest('.klopf')&&!/^(INPUT)$/.test(document.activeElement?.tagName)) box.focus({preventScroll:true});   // geöffnetes Fenster bekommt den Fokus, auch für Tastatur und Vorlesen
  else if (!box&&win&&draw.from) $('#app '+draw.from)?.focus({preventScroll:true}); if (!box) draw.from=''; else if (!win) draw.from=aim||(at?'#'+CSS.escape(at):'');
  if (down!=null&&$('#edit')){ $('#edit').classList.add('still'); $('#edit').scrollTop=down; }
  if ($('#align')) align(P());
}
function showStage(g){                                    // Auflösung läuft in eigener Bühne; gleicher Schritt startet nichts neu
  const now={game:{cards:g.cards,players:g.players.map(p=>({id:p.id,name:nameOf(p),cones:p.cones,tiles:boardOf(p).tiles}))},step:S.step,auto:S.auto,free:g.done||g.guest||g.demo};
  if (stage===g.id) return Reveal.update(now);            // kleine Korrekturen am Tisch starten das Rennen nicht neu
  if (S.sel) closeEdit(); S.invite=false; if (stage) Reveal.unmount(); stage=g.id; last=''; shown='show'; document.body.classList.remove('fixed'); scrollTo(0,0);
  Reveal.mount($('#app'),{...now,
    onStep:n=>{ S.step=n; tell(g); if (n>=Reveal.STEPS.length-1){ S.auto=false; finish(g); } draw(); }, onAuto:v=>{ S.auto=v; draw(); },
    onClose:()=>{ leaveStage(); draw(); },
    ...(g.demo?{}:{picture:()=>poster(G()),shareLabel:()=>giveLabel(),onShare:()=>A.image()})});
}
function leaveStage(){ const g=G(); S.auto=false; if (!g.done&&g.reveal>=Reveal.STEPS.length-1) finish(g); S.away=!g.done; S.focus=null; S.tab='result'; S.peek=g.done; }   // wer vorher aussteigt, sieht den Sieger noch nicht
function finish(g){ if (g.done||g.demo) return; g.done=true; g.reveal=S.step; save(g); }
// Haben alle zugesagt, startet das erste Handy in der Sitzreihe für alle. Die anderen springen nacheinander ein, falls sich dort nichts tut.
let kick=0;
function kickoff(g){ const due=()=>S.view==='game'&&S.tab==='gate'&&!!G()&&checking(G())&&agreed(G()); if (!due()){ clearTimeout(kick); kick=0; return; } if (kick) return;
  const i=g.players.filter(p=>p.phone).indexOf(me(g)); kick=setTimeout(()=>{ kick=0; if (due()){ begin(G()); draw(); } },i<0?4000:300+i*1000); }
function begin(g){ const on=running(g); S.step=on?g.reveal:0; S.auto=false; S.away=false; S.ask=null; S.tab='show'; if (!on) tell(g); }
const backOut = () => { const g=S.tab==='gate'&&G(), p=g&&me(g); if (p?.go){ p.go=null; saveP(p); } };      // wer die Prüfseite verlässt, will noch etwas ändern: Bis zum nächsten Tipp warten alle
const busy = p => !!live.get(p.id)?.run||!p.ready||!!S.sel||p.tiles.some(t=>t.check);
// Bildschirm anlassen, solange aufgelöst wird. Browser erlauben das nur über https, also auf der Website. Nach einer Viertelstunde ohne Änderung darf das Handy wieder schlafen.
let lamp=null, wish=false, dusk=0;
async function light(on){ wish=on; clearTimeout(dusk); if (!on){ lamp?.release?.().catch(()=>{}); lamp=null; return; } dusk=setTimeout(()=>light(false),9e5);
  if (lamp||!navigator.wakeLock||document.visibilityState!=='visible') return; const mine=lamp={}; try { const l=await navigator.wakeLock.request('screen'); if (lamp!==mine) return void l.release().catch(()=>{}); lamp=l; l.addEventListener('release',()=>{ if (lamp===l) lamp=null; }); } catch { if (lamp===mine) lamp=null; } }
function copyText(t){ if (navigator.clipboard) return navigator.clipboard.writeText(t); const e=document.createElement('textarea'); e.value=t; e.style.cssText='position:fixed;opacity:0'; document.body.append(e); e.select(); const ok=document.execCommand('copy'); e.remove(); return ok?Promise.resolve():Promise.reject(); }      // im WLAN (http) gibt es keine Zwischenablage-Schnittstelle

/* ---------- Bedienung ---------- */
function edit(fn){ const p=P(), l=L(p.id); l.undo.push(copy(p.tiles)); if (l.undo.length>60) l.undo.shift(); fn(p,p.tiles.find(t=>key(t.q,t.r)===S.sel)); saveP(p); }
const go = tab => { S.card=null; if (S.sel) closeEdit(); if (tab!=='gate') backOut(); if (tab==='gate'){ S.askAt=S.waitAt=Date.now(); setTimeout(draw,PATIENCE+100); } Object.assign(S,{tab,sel:null,ask:null,invite:false}); };
function closeEdit(){ const p=P(), t=p?.tiles.find(t=>key(t.q,t.r)===S.sel); if (t&&!t.a){ p.tiles=p.tiles.filter(x=>x!==t); saveP(p); } else if (t?.hand&&t.check){ t.check=false; saveP(p); } S.sel=null; }   // versehentlich gesetztes, leeres Plättchen verschwindet wieder
const twin = (g,name,not) => g.players.find(p=>p!==not&&p.name.trim().toLowerCase()===name.trim().toLowerCase());
const several = v => v.split(/\s*[,;&+]\s*|\s+und\s+/i).map(x=>x.trim()).filter(Boolean);
function seatAll(g,all){                                   // „Anna, Ben, Cem“ in einem Feld: alle dazusetzen
  const fresh=all.filter((x,i)=>!twin(g,x)&&all.findIndex(y=>y.toLowerCase()===x.toLowerCase())===i), fit=fresh.slice(0,4-g.players.length); fit.forEach((x,i)=>{ addPlayer(g,x).seat+=i; }); if (fit.length<fresh.length) say('Es passen nur vier Spieler an den Tisch.'); return fit.length>0; }
function joinAs(name){                                    // liefert true, wenn der Name angenommen ist
  const all=several(name); if (all.length>1){ let g=S.view==='home'?current():G()||current(); if (g&&running(g)){ say('Die Auflösung läuft schon. Neue Spieler gehen in der nächsten Partie.'); return false; } const neu=!g?.players.length; g=g||newGame(); seatAll(g,all); enter(g); if (!g.players.some(p=>p.tiles.length)) S.tab='cards'; if (neu&&S.lan?.table) S.invite=!Lobby.near; return true; }
  let g=G()||current(); if (S.view==='home') g=current(); const same=g&&twin(g,name); if (same){ say(`${same.name} sitzt schon am Tisch. Bist du das? Dann tippe auf den Namen. Sonst nimm bitte einen anderen.`); return false; }
  if (g&&running(g)){ enter(g); say('Die Auflösung läuft schon, du schaust zu.'); return true; }
  if (g?.players.length>=4){ say('Es sind schon vier Spieler am Tisch.'); return false; } const d=!g&&S.ask!=='other'&&lastDone('any'), old=d&&twin(d,name); if (old){ g=again(d); iAm(g,twin(g,name)); } else { g=g||newGame(); iAm(g,addPlayer(g,name)); } enter(g); if (S.tab==='lands'&&!g.players.some(p=>p.tiles.length)&&g.players.length===1) S.tab='cards'; if (S.lan?.table&&g.players.length===1) S.invite=!Lobby.near; return true; }      // übers Internet zuerst den Code zeigen, sonst fängt jeder für sich an. Sehen die anderen die Partie schon im WLAN, geht es gleich zu den Karten
// Kartenauswahl: Die Erklärung wandert zum angetippten Tier. Die Ansicht wird neu gezeichnet, darum gleiten die Reihen von ihrem alten Platz an den neuen (erst nach dem Zeichnen, siehe Klick).
function unfold(a){
  const was=S.card, rows=()=>[...document.querySelectorAll('.zeile,.abc')], y=rows().map(e=>e.getBoundingClientRect().top), old=was&&$('#tier-'+was)?.closest('.zeile'), panel=old?.querySelector('.mehr')?.cloneNode(true); S.card=a;
  if (was===a||!y.length||matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  queueMicrotask(()=>{ const ease={duration:240,easing:'cubic-bezier(.23,1,.32,1)'}; rows().forEach((e,i)=>{ const d=y[i]-e.getBoundingClientRect().top; if (Math.abs(d)>1) e.animate([{transform:`translateY(${d}px)`},{transform:'none'}],ease); });
    const open=a&&$('#tier-'+a)?.closest('.zeile'), shut=was&&$('#tier-'+was)?.closest('.zeile'); const more=open&&open.querySelector('.mehr'); if (more){ const h=more.offsetHeight+6; open.animate([{clipPath:`inset(0 0 ${h}px 0 round 16px)`},{clipPath:'inset(0 0 0 0 round 16px)'}],ease); }
    if (shut&&panel){ const e=document.createElement('div'); e.className='geist'; e.append(panel); e.inert=true; shut.append(e); e.animate([{clipPath:'inset(0 0 0 0 round 16px)'},{clipPath:'inset(0 0 100% 0 round 16px)'}],ease).finished.catch(()=>{}).then(()=>e.remove()); } }); }
const PATIENCE=2e4;                                         // so lange warten, bis man für ein stummes Handy einspringen darf
const early = () => Date.now()-S.doneAt<600;
const calm = () => Date.now()-S.askAt<600;                // zweimal schnell an dieselbe Stelle getippt löscht nichts
function pickFile(id,pid){ const f=$('#'+id); f.dataset.photo=pid||''; f.value=''; f.click(); }
const A = {
  tour(){ Tour.open(true); }, home(){ if (S.sel) closeEdit(); backOut(); S.view='home'; S.ask=null; S.invite=false; zurueck(true); }, open(id){ const g=S.games.get(id); if (g.kopie&&!g.done&&g.tisch&&g.tisch!==S.lan.table.code&&S.online) { try { sessionStorage.setItem('cascadia.oeffnen',g.id); return S.lan.table.go(g.tisch,true); } catch {} } enter(g); }, watch(){ const g=current()||newGame(); enter(g); if (!g.players.some(p=>p.tiles.length)) S.tab='cards'; },
  fresh(){ if (current()?.players.length){ if (S.ask!=='fresh') return A.ask('fresh'); if (calm()) return; } S.ask=null; const g=newGame(); enter(g); S.view='home'; },
  again(id){ const von=S.games.get(id)||G(); if (vorbei(von)) return A.home(); const n0=S.games.size, n=again(S.games.get(id)||G()); enter(n); if (S.games.size>n0) S.tab='cards'; S.peek=false; },
  notme(){ const g=current(), p=me(g); if (p) release(p); mine[g.id]=''; retain('cascadia.me',mine); retain('cascadia.name',''); S.ask=null; S.askAt=Date.now(); }, cam(id){ pickFile('cam',id); }, pic(id){ pickFile('pic',id); }, codefoto(){ pickFile('codefoto'); }, table(c){ S.lan.table.go(c); }, newtable(){ S.lan.table.make(); },
  send(){ const g=G(), url=resultUrl(g), r=calc(g), n=names(g), w=r.winners.map(i=>n[i]), top=r.players[r.winners[0]].total, text=n.length===1?`${top} Punkte bei Cascadia. Hier ist die Auflösung:`:`${list(w)} ${w.length>1?'gewinnen':'gewinnt'} mit ${top} Punkten bei Cascadia. Hier ist die Auflösung:`;
    if (navigator.share) navigator.share({title:'Cascadia-Ergebnis',text,url}).catch(()=>{}); else copyText(url).then(()=>say('Link kopiert. Wer ihn öffnet, kann nur zuschauen.'),()=>say('Der Link ließ sich nicht kopieren.')); },
  report(){ if (trays.fehler) give(trays.fehler,'Die Datei','Hier lässt sich die Datei nicht weitergeben. Auf der Website geht es.'); },
  image(){ give(poster(G()),'Das Bild','Halte das Bild gedrückt, um es zu sichern oder zu teilen.'); },
  link(v){ const url=v||joinUrl(), tisch=v&&v===S.lan?.table?.link, done=()=>say(v?'Link kopiert.':'Link kopiert. Schick ihn deinen Mitspielern.'); if (navigator.share) navigator.share({title:'Cascadia-Zähler',text:tisch?'Unsere Partie Cascadia:':v?'Punkte zählen bei Cascadia, einfach per Foto:':'Setz dich an unseren Cascadia-Tisch:',url}).catch(()=>{}); else navigator.clipboard?.writeText(url).then(done,()=>say(url)); }, nohand(id){ L(id).hand=false; },
  iam(id){ if (calm()) return; const p=people.get(id), g=S.games.get(p.gid); iAm(g,p); retain('cascadia.name',p.name); enter(g); },
  demo(){ const g=makeGame({id:'demo',created:Date.now(),demo:true,done:true,cards:Object.fromEntries(ANIMALS.map(a=>[a,'A']))}); S.games.set('demo',g); people.set('demo1',makePerson('demo','Veronika',{id:'demo1',cones:2,tiles:copy(EXAMPLE),ready:true})); Object.assign(S,{view:'game',gid:'demo',tab:'result',focus:{i:0,k:'elk'},only:null,mode:'draw',pid:null}); },
  ask(id){ S.ask=id; S.askAt=Date.now(); if (id==='own') Lobby.ignore(true); }, unask(){ S.ask=null; }, kill(id){ if (calm()) return; const g=S.games.get(id); S.ask=null; for (const p of g.players) removePlayer(p); S.games.delete(id); killed.add(id); vergessen(id); if (!g.kopie) mark(g.guest?'guest':'games/'+id,g.guest?()=>0:null); if (S.local) mark('games/'+id,null); },
  tab(id){ go(id); if (id==='result') S.peek=S.peek||false; }, invite(){ if (!S.invite&&S.view==='game'&&vorbei(G())) return A.home(); S.invite=!S.invite; if (!S.invite&&S.view==='home'&&alone&&spot) history.back(); }, stay(){},
  card(k){ if (calm()) return; const g=G(), a=k.slice(0,-1), v=k.slice(-1); g.cards[a]=v; g.own={...g.own,[a]:v}; save(g); unfold(a); },
  person(id){ go('person'); S.pid=id; S.mode='draw'; if (running(G())) L(id).skip=true; }, unplayer(id){ if (calm()) return; removePlayer(people.get(id)); go('lands'); },
  cone(v){ if (early()) return; const [d,id]=v.split(':'), p=id?people.get(id):P(); if (!p) return; p.cones=Math.min(31,Math.max(0,p.cones+Number(d))); p.counted=true; if (S.ask==='cones') S.ask=null; saveP(p); }, nocones(){ if (calm()) return; if (S.tab==='gate'){ me(G()).counted=true; S.ask=null; return A.begin(); } P().counted=true; A.ready(); },
  hand(id){ go('person'); S.pid=id; const l=L(id); l.hand=true; l.align=false; l.error=''; }, stop(id){ const l=L(id); l.run?.ctl.abort(); l.run=null; catchUp(id,l); },
  regrid(){ const l=L(S.pid); l.grid=l.grid||Vision.defaultGrid(l.photo.width,l.photo.height); l.align=true; l.error=''; }, gridno(){ const l=L(S.pid); l.align=false; l.error=''; }, gridok(){ const p=P(); if (!L(p.id).grid.cells.length) return say('Tippe zuerst die Felder an, auf denen Plättchen liegen.'); reread(p); },
  claude(){ askClaude(P()); }, claudeGrid(){ const p=P(); L(p.id).align=false; job(p,(l,run,step)=>byClaude(p,l,run,step)); },
  mode(v){ S.mode=v; }, sel(k){ const off=S.sel===k; closeEdit(); S.sel=off?null:k||null; }, more(){ L(S.pid).more=true; }, guide(){ const t=P().tiles.find(t=>t.check); L(S.pid).skip=false; S.sel=t&&!t.a?key(t.q,t.r):null; }, skip(){ L(S.pid).skip=true; }, anyway(){ const l=L(S.pid); l.anyway=true; l.error=''; },
  take(v){ if (calm()) return; const t=P().tiles.find(t=>t.check), k=key(t.q,t.r), x=L(S.pid).alts[+v]; edit(p=>{ Object.assign(p.tiles.find(t=>key(t.q,t.r)===k),x,{check:false}); }); },
  gone(k){ if (calm()) return; edit(p=>{ p.tiles=p.tiles.filter(t=>key(t.q,t.r)!==k); }); },
  add(k){ closeEdit(); const [q,r]=k.split(',').map(Number); edit(p=>p.tiles.push({q,r,a:null,b:null,rot:0,animal:null,check:true,hand:true})); S.sel=k; },
  animal(v){ edit((p,t)=>{ t.animal=v||null; }); }, rot(v){ edit((p,t)=>{ t.rot=+v; }); },
  land(h){ edit((p,t)=>{ if (!t.a) t.a=t.b=h; else if (t.a===t.b){ if (t.a!==h) t.b=h; } else if (t.a===h) t.a=t.b; else if (t.b===h) t.b=t.a; else t.b=h; }); },
  del(){ edit(p=>{ p.tiles=p.tiles.filter(t=>key(t.q,t.r)!==S.sel); }); S.sel=null; },
  ok(){ const t=P().tiles.find(t=>key(t.q,t.r)===S.sel); if (!t.a||!t.b) return say('Wähle noch die Landschaft aus.'); if (t.check) edit((p,t)=>{ t.check=false; }); S.sel=null; },
  undo(){ const p=P(), l=L(p.id); if (l.undo.length){ p.tiles=l.undo.pop(); if (!p.tiles.some(t=>key(t.q,t.r)===S.sel)) S.sel=null; saveP(p); } },
  ready(){ if (early()) return; const p=P(), g=G(); if (!p.cones&&!p.counted) return A.ask('cones'); L(p.id).error=''; p.ready=true; saveP(p); learnFrom(p); setTimeout(offer,1600); go(g.done||running(g)?'result':checking(g)?'gate':'lands'); S.focus=null; },
  show(){ const g=G(); if (running(g)||g.done||g.demo||g.guest||S.readonly) return A.begin(); if (!(checking(g)&&g.players.some(p=>p.go===pass(g)))){ g.reveal=null; g.gate=S.gateMine=Date.now(); save(g); } go('gate'); S.gate=g.gate; },      // jedes Mal neu: So geht die Prüfseite auch beim zweiten Anlauf wieder überall auf. Hat dort schon jemand zugesagt, bleibt sie, sonst wäre die Zusage hinfällig
  suit(a){ if (S.tab==='cards') return unfold(S.card===a?null:a); go('cards'); S.card=a; S.askAt=Date.now(); setTimeout(()=>$('#tier-'+a)?.closest('.zeile').scrollIntoView({block:'center'})); },
  fix(id){ go('person'); S.pid=id; S.mode='draw'; L(id).skip=false; },
  begin(){ const g=G(), my=me(g); if (S.tab!=='gate'||running(g)) return begin(g); if (calm()) return;
    if (my){ if (!my.cones&&!my.counted){ setTimeout(()=>$('.note.ask')?.scrollIntoView({block:'center',behavior:glide()})); return A.ask('cones'); } my.phone=true; my.go=pass(g); saveP(my); S.waitAt=Date.now(); setTimeout(draw,PATIENCE+100); } if (!pending(g).length&&(my||!agreed(g))) begin(g); },
  unready(){ const p=me(G()); p.go=null; saveP(p); }, vouch(id){ const g=G(); if (calm()||!people.has(id)) return; vouched.add(id+pass(g)); if (agreed(g)) begin(g); },      // springt für ein Handy ein, das leer oder verschwunden ist
  pick(id){ S.pick=id; }, leave(){ if (Lobby.tooSoon()) return; Lobby.leave(); }, admit(){ if (Lobby.tooSoon()) return; Lobby.answer(true); }, refuse(){ if (Lobby.tooSoon()) return; Lobby.answer(false); }, single(){ S.single=true; }, rival(id){ if (Lobby.tooSoon()) return; Lobby.knock(id,me(current()).name); }, mine(){ if (Lobby.tooSoon()) return; Lobby.ignore(); },      // Die Anfrage schiebt sich über die Seite: Wer gerade dort tippen wollte, antwortet nicht aus Versehen
  peek(){ S.peek=true; }, gift(v){ decideGift(v==='ja'); },
  focus(v){ const [i,k]=v.split(':'); S.focus={i:+i,k}; S.only=null; if (innerWidth<900&&k!=='all') setTimeout(()=>$('#proof')?.scrollIntoView({block:'start',behavior:glide()})); }, only(v){ S.only=S.only===+v?null:+v; }
};
const app=$('#app');
app.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if (!b||b.disabled||!A[b.dataset.act]||Lobby.justGone(e)&&!b.closest('.klopf')) return;      // Die Anfrage ist gerade verschwunden: Der zweite Tipp eines Doppeltipps trifft nicht den Knopf, der darunter lag
  $('#say').textContent=''; A[b.dataset.act](b.dataset.v); draw(); trail();
  if (b.dataset.act==='ask'&&S.ask==='rename') $('#rename')?.select();
  if (['sel','add'].includes(b.dataset.act)&&S.sel){ const t=$('.board .sel')?.getBoundingClientRect(); if (t) scrollBy({top:innerWidth>900?t.top+t.height/2-innerHeight/2:t.top-72,behavior:glide()}); } });      // am Handy liegt das Fenster unten: Plättchen nach oben holen
app.addEventListener('keydown',e=>{ const b=e.target.closest?.('g[data-act]'); if (b&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); b.dispatchEvent(new MouseEvent('click',{bubbles:true})); } });
app.addEventListener('submit',e=>{ e.preventDefault(); const f=e.target.dataset.form, i=e.target.querySelector('input'), v=i.value.trim(); if (!v){ i.focus(); return say('Tippe zuerst einen Namen ein.'); }
  const g=S.view==='home'?current():G(); let ok=true;
  if (S.view==='home'&&(f==='knock'||f==='join')&&Date.now()-S.swapAt<600) return;      // in diesem Augenblick ist hier eine andere Partie erschienen oder verschwunden
  if (f==='knock'){ Lobby.knock(Lobby.door,v.slice(0,24)); $('#warte')?.focus({preventScroll:true}); return trail(); }
  if (f==='join'){ ok=joinAs(v); if (ok&&several(v).length<2) retain('cascadia.name',v.slice(0,24)); }
  else if (f==='rename'){ const p=me(g); if (twin(g,v,p)){ ok=false; say('Diesen Namen gibt es am Tisch schon.'); } else { p.name=v.slice(0,24); retain('cascadia.name',p.name); saveP(p); S.ask=null; } }
  else if (running(g)) say('Die Auflösung läuft schon. Neue Spieler gehen in der nächsten Partie.'); else if (!seatAll(g,several(v))){ ok=false; say('Dieser Name sitzt schon am Tisch.'); }
  if (ok) i.value=''; draw(); trail(); if (f==='add') $('#newname')?.focus(); });
app.addEventListener('focusin',e=>{ const i=e.target; if (i.id==='myname'&&i.value&&i.value===i.defaultValue) i.select(); });      // vorgeschlagener Name: Lostippen ersetzt ihn
// Die Dateifelder liegen fest außerhalb der Ansicht: So geht kein Foto verloren, wenn sich am Tisch etwas ändert, während die Kamera offen ist.
for (const f of document.querySelectorAll('#files input')) f.addEventListener('change',()=>{ const file=f.files?.[0]; if (!file) return; if (f.id==='codefoto') return readCode(file);
  const p=people.get(f.dataset.photo); if (!p||!S.games.has(p.gid)) return say('Dieser Platz am Tisch wurde inzwischen entfernt.'); Object.assign(S,{view:'game',gid:p.gid,tab:'person',pid:p.id,sel:null,ask:null}); takePhoto(p,file); });
function closeTop(){ if (Tour.close()); else if (S.invite) S.invite=false; else if (S.sel) closeEdit(); else return false; return true; }
addEventListener('keydown',e=>{ if (e.key==='Escape'&&S.tab!=='show'&&closeTop()) draw(); });
document.addEventListener('visibilitychange',()=>{ if (document.visibilityState==='hidden'&&S.auto){ S.auto=false; draw(); } else if (document.visibilityState==='visible'&&wish) light(true); });   // ein schlafendes Handy blättert nicht für alle weiter
// Zurück-Geste des Handys: schließt Fenster und geht eine Ansicht zurück, statt die App zu verlassen
let hash=location.hash, spot=history.state?.casc||0; const alone=window===window.top; if (alone) try { history.scrollRestoration='manual'; } catch {}      // die App scrollt selbst, sonst springt die Seite beim Schließen eines Fensters
const depth = () => Tour.on+(S.view==='home'?+S.invite:1+(S.tab==='person'||S.tab==='show'||S.tab==='gate')+2*(S.tab==='cards'&&checking(G()))+!!(S.sel||S.invite));
function up(){ if (closeTop()) return; if (S.tab==='show') leaveStage(); else if (S.tab==='person'||S.tab==='gate') go('lands'); else if (S.tab==='cards'&&checking(G())) go('gate'); else A.home(); }
function trail(){ if (!alone) return; for (let d=(history.state?.casc||0)+1;d<=depth();d++) try { history.pushState({casc:d},''); spot=d; } catch { return; } }      // nur nach einem Tipp: Einträge ohne Zutun überspringt der Browser
addEventListener('popstate',e=>{ if (location.hash!==hash){ hash=location.hash; return; } if (!alone) return; const to=e.state?.casc||0, back=to<spot; spot=to; if (depth()<=to){ if (back&&to) history.back(); return; } up();      // Fenster schon per Knopf geschlossen: Dessen Eintrag überspringen, sonst täte die erste Geste nichts
  draw(); trail(); });
stamp?.snapshot?.(()=>({view:S.view,gid:S.gid,tab:S.tab,pid:S.pid,focus:S.focus,step:S.step,data:pack(g=>g.id===S.gid)}));
const start=d=>{ if (d?.data) unpack(d.data); if (d?.view&&S.games.has(d.gid)) Object.assign(S,{view:d.view,gid:d.gid,tab:d.tab,pid:d.pid,focus:d.focus,step:d.step||0}); draw(); boot(); Lobby.start(); };
if (stamp?.ready) stamp.ready(start); else start(stamp?.data);
