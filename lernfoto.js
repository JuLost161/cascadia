// Fotos zum Lernen: Von jeder bestätigten Landschaft gibt das Handy den Ausschnitt samt Lösung ab. Auf der Website trainiert damit einmal pro Woche ein Rechner bei GitHub (training/nacht.js), im WLAN bleibt alles auf dem Mac.
// Gefragt wird nicht (so gewünscht, die Seite ist für die eigene Familie). Ein kurzer Satz beim Fotografieren sagt es, und unter „Was wird gespeichert?“ lässt es sich abschalten: Dann geht nichts mehr hinaus, und was dieser Browser schon abgegeben hat, wird gelöscht. Ein früheres „Lieber nicht“ gilt weiter.
// Abgegeben wird erst, was bestätigt ist: der Ausschnitt ohne Aufnahmeort und andere Zusatzdaten, das Raster, die Plättchen, die erste Lesung der App und das Datum. Kein Name, kein Tisch.
// Die Wahrheit steht im localStorage, nicht im Arbeitsspeicher: So gilt ein Nein sofort in allen offenen Tabs, und keiner vergisst die Schlüssel des anderen.
const GIFT='cascadia.lernfotos', gifts={ja:true,list:{}};      // list: Spieler → {slot, keys, sum}. keys: Schlüssel, mit denen sich der Platz ändern lässt
let nope=false;                                           // Der Browser konnte sich das Abschalten nicht merken: Es gilt dann bis zum Neuladen
const freshGifts=()=>{ const d=recall(GIFT,{}); gifts.ja=!nope&&d.ja!==false; gifts.list=d.list&&typeof d.list==='object'?d.list:{}; return gifts; }, keepGifts=()=>retain(GIFT,gifts); freshGifts();
const putGift=(id,x)=>{ freshGifts(); if (x) gifts.list[id]=x; else delete gifts.list[id]; if (!keepGifts()){ canGive=false; throw new Error('Der Browser merkt sich nichts'); } };      // wird vor jedem Senden aufgerufen: Was sich nicht merken lässt, geht nicht hinaus, denn es wäre nie mehr löschbar
let canGive=false, handing=false, halt=null; const giving=()=>gifts.ja===false&&Object.keys(gifts.list).length>0;      // giving: Löschen steht noch aus. canGive: Die Ablage hat geantwortet, vorher geht nichts hinaus.
const seekGift=()=>lan.then(l=>l?.gift?.ready()).then(v=>{ if (!v||canGive) return; canGive=true; window.draw?.(); offer(); }).catch(()=>{}); seekGift();
const mayGive = () => !!S.lan?.gift&&!S.readonly;      // Hinweis, Schalter und das Zurechtschneiden hängen an derselben Bedingung: Kein Foto geht hinaus, ohne dass beides zu sehen war
const firmly = () => navigator.storage?.persist?.().catch?.(()=>{});      // Bitte an den Browser, sich Schalter und Schlüssel auf Dauer zu merken
if (!gifts.ja&&!/Firefox/.test(navigator.userAgent)) firmly();      // auch für ein früheres „Lieber nicht“
function cutout(photo,H,cells){                           // die Landschaft und ein Feld Rand. Was sonst noch auf dem Tisch liegt, bleibt weg
  const p=cells.flatMap(([q,r])=>{ const [x,y]=Vision.pos(q,r); return [0,1,2,3,4,5].map(i=>Vision.apply(H,[x+2.6*Math.cos(i*Math.PI/3),y+2.6*Math.sin(i*Math.PI/3)])); }), lim=(v,top)=>Math.max(0,Math.min(top,Math.round(v))), xs=p.map(v=>v[0]), ys=p.map(v=>v[1]);
  const x=lim(Math.min(...xs),photo.width), y=lim(Math.min(...ys),photo.height), w=lim(Math.max(...xs),photo.width)-x, h=lim(Math.max(...ys),photo.height)-y; return {x,y,w,h,H:[H[0]-x*H[6],H[1]-x*H[7],H[2]-x,H[3]-y*H[6],H[4]-y*H[7],H[5]-y,H[6],H[7]]};
}
async function whole(photo,H,cells){                      // klein genug zum Verschicken. Beim Neuzeichnen fallen Aufnahmeort und Kameradaten weg
  const o=cutout(photo,H,cells); if (!(o.w>=300&&o.h>=300)) return null;
  for (const [side,q] of [[1600,.82],[1400,.75],[1100,.7]]){ const f=Math.min(1,side/Math.max(o.w,o.h)), c=document.createElement('canvas'); c.width=Math.round(o.w*f); c.height=Math.round(o.h*f); const x=c.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(photo,o.x,o.y,o.w,o.h,0,0,c.width,c.height);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q)); if (blob&&blob.size<58e4) return {jpg:await blob.arrayBuffer(),w:c.width,h:c.height,H:zoom(o.H,f).map(v=>+v.toPrecision(8)),tag:day(Date.now()),app:VERSION.slice(3)+(modelNow.nr?'m'+modelNow.nr:'')}; } return null;
}
const base64 = buf => { const b=new Uint8Array(buf); let s=''; for (let i=0;i<b.length;i+=8190) s+=btoa(String.fromCharCode(...b.subarray(i,i+8190))); return s; };      // 8190 ist durch 3 teilbar, darum passen die Stücke aneinander
const solution = (p,l) => JSON.stringify({v:1,app:l.raw.app,tag:l.raw.tag,w:l.raw.w,h:l.raw.h,H:l.raw.H,tiles:p.tiles.map(t=>key(t.q,t.r)+' '+Scan.tag(t)),tip:(l.scan?.proof||[]).filter(x=>x.tip).map(x=>x.k+' '+x.tip)});
const due = p => { const g=S.games.get(p.gid); if (!g||g.demo||g.guest||!p.ready||p.phone&&me(g)!==p) return null;      // wer ein eigenes Handy am Tisch hat, entscheidet dort selbst
  const l=remember(p); return l?.raw?.told&&!l.run&&l.raw.shot===p.shot&&p.tiles.length===23&&!p.tiles.some(t=>t.check||!t.a)?l:null; };      // nur ganze Landschaften: Ein vergessenes Plättchen wäre beim Lernen „Tisch“. told: mit dem Hinweis aufgenommen. Ausschnitte aus der Zeit, als die App noch fragte, bleiben auf dem Handy
const PAUSE=[2,5,15,60], tried=new Map();                 // klappt das Hochladen nicht, wartet die App immer länger (Minuten) und gibt nach dem vierten Mal bis zum nächsten Öffnen auf
async function round(){
  freshGifts(); if (gifts.ja===false){ let gone=0; for (const [id,x] of Object.entries(gifts.list)){ if (!await S.lan.gift.send(x,null,()=>putGift(id,x))) break; putGift(id,null); gone++; } if (gone) window.draw?.(); return; }
  if (canGive) for (const p of [...people.values()]){ freshGifts(); if (!gifts.ja) return; const l=due(p); if (!l) continue;
    const text=solution(p,l), sum=l.raw.shot+text.length+':'+[...text].reduce((h,c)=>(h*31+c.charCodeAt(0))|0,7), x=gifts.list[p.id]||{slot:null,keys:[],sum:''}; const f=tried.get(p.id); if (x.sum===sum||f&&(f.n>PAUSE.length||Date.now()<f.next)) continue;
    if (x.sum&&l.raw.next!==sum){ l.raw.next=sum; setTimeout(offer,8000); continue; }                                               // eine Berichtigung kommt selten allein: erst nachreichen, wenn sie eine Runde lang gilt
    if (!x.slot&&!/Firefox/.test(navigator.userAgent)) firmly();      // Firefox würde mitten im Spiel nachfragen
    const stop=halt=new AbortController(), late=setTimeout(()=>stop.abort(),9e4), ok=await S.lan.gift.send(x,{bild:base64(l.raw.jpg),plan:text,signal:stop.signal},()=>putGift(p.id,x)); clearTimeout(late); freshGifts(); if (!gifts.ja) return; if (!ok){ const n=(f?.n||0)+1; tried.set(p.id,{n,next:Date.now()+(PAUSE[n-1]||0)*6e4}); continue; } tried.delete(p.id); x.sum=sum; putGift(p.id,x); }
}
async function offer(){                                   // nur ein Tab auf einmal
  if (handing||!S.lan?.gift||S.readonly) return; if (!S.loaded){ clearTimeout(offer.soon); offer.soon=setTimeout(offer,1500); return; } handing=true;
  try { if (navigator.locks) await navigator.locks.request(GIFT,{ifAvailable:true},free=>free&&round()); else await round(); } catch(e){ console.error(e); }
  finally { handing=false; if (giving()){ clearTimeout(offer.again); offer.again=setTimeout(offer,halt?.signal.aborted?1500:5000); } halt=null; }
}
function decideGift(ja){
  freshGifts(); gifts.ja=ja; const noted=keepGifts(); if (!noted) gifts.ja=false; nope=!noted; firmly();
  if (!gifts.ja) { halt?.abort(); for (const l of live.values()) l.raw=null; for (const r of kept.values()) r.raw=null; onShelf('readonly',s=>s.getAll()).then(v=>{ for (const r of v||[]) if (r.raw) onShelf('readwrite',s=>s.put({...r,raw:null})); }); }
  say(!noted?'Dieser Browser kann sich das nicht merken. Bis zum Neuladen werden keine Fotos zum Lernen benutzt.':ja?'Danke! Deine Fotos helfen der App.':giving()?'Deine Fotos werden gelöscht. Lass die App noch kurz offen.':'Gut, deine Fotos werden nicht zum Lernen benutzt.'); offer();
}
let minutes=0; setInterval(()=>{ offer(); if (!canGive&&++minutes%10===0) seekGift(); },6e4); addEventListener('online',()=>setTimeout(()=>{ tried.clear(); if (!canGive) seekGift(); offer(); },1500));
addEventListener('storage',e=>{ if (e.key!==GIFT) return; freshGifts(); if (!gifts.ja) halt?.abort(); window.draw?.(); if (giving()) offer(); });
const giftLine = p => { const g=S.games.get(p.gid); return mayGive()&&gifts.ja&&g&&!g.demo&&!g.guest&&!(p.phone&&me(g)!==p)?'<p class="soft">Dein Foto hilft der App beim Lernen.</p>':''; };      // dieselben Ausnahmen wie in due
const giftRow = () => !mayGive()?'':`<p><b>${gifts.ja?'Deine Fotos helfen der App beim Lernen.':giving()?'Deine Fotos werden gerade gelöscht. Lass die App so lange offen.':'Deine Fotos werden nicht zum Lernen benutzt.'}</b></p>${gifts.ja?`<div class="row">${btn('gift','Nicht mehr, und meine Fotos löschen',{v:'nein',cls:'alt'})}</div>`:!giving()?`<div class="row">${btn('gift','Fotos zum Lernen benutzen',{v:'ja',cls:'alt'})}</div>`:''}`;
// Was dazu unter „Was wird gespeichert?“ steht, passend zum Schalter
const giftText = () => `<p>Fotos wertet dein Handy selbst aus. ${gifts.ja?'Damit die App dazulernt, speichert sie zusätzlich den Ausschnitt mit deiner Landschaft, die bestätigte Lösung und das Datum, ohne Namen und ohne euren Tisch. Das gilt auch für Mitspieler ohne eigenes Handy, deren Landschaft du fotografierst. Die Fotos liegen in derselben Datenbank wie eure Partie. Einmal pro Woche holt sie ein Rechner von GitHub, trainiert damit die Erkennung und löscht sie dort spätestens nach zwei Tagen wieder. Ansehen kann sie nur der Betreiber dieser Seite.</p><p>Möchtest du das nicht, schalte es mit dem Knopf oben ab. Dann bleiben neue Fotos auf deinem Handy, und dieser Browser löscht seine bisherigen aus der Datenbank. Das klappt nur, solange er sich an sie erinnert: Räumt er die Daten dieser Seite auf, was iPhones nach einer Woche ohne Besuch tun können, kann nur noch der Betreiber sie löschen.':'Auf diesem Handy ist das Lernen aus Fotos abgeschaltet, neue Fotos bleiben hier. Räumt der Browser die Daten dieser Seite auf, was iPhones nach einer Woche ohne Besuch tun können, ist es wieder eingeschaltet.'} Was die App schon gelernt hat, bleibt, das sind nur Zahlen.</p>`;
