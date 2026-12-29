// Fehlertagebuch: Was hatte die App zuerst gelesen, und was war richtig? Das Protokoll je Plättchen steckt in den Lernproben (scan.js, log), nur als Zahlen.
// „Fehler einschicken“ packt daraus eine Datei mit Ausschnitten der berichtigten Plättchen. Sie entsteht auf dem Handy und verlässt es nur, wenn jemand sie selbst weitergibt.
const tipLands = tip => [...new Set(tip.slice(0,6))].sort(), tipBeast = tip => ANIMALS[tip[6]-1]||null;
function faults(p){                                       // nur auf dem Handy, das fotografiert hat: Dort liegen Foto und erster Tipp höchstens einen Tag
  const l=remember(p), out={wrong:[],missed:[],extra:[]}; if (!l?.scan?.proof?.some(x=>x.tip)||!l.shot||l.shot!==p.shot||p.tiles.some(t=>t.check||!t.a)||!photoOf(p)) return out;
  const by=new Map(l.scan.proof.map(x=>[x.k,x])); for (const t of p.tiles){ const x=by.get(key(t.q,t.r)); by.delete(key(t.q,t.r)); if (!x) out.missed.push(t); else if (x.tip&&x.tip!==Scan.tag(t)) out.wrong.push({t,tip:x.tip}); }
  out.extra=[...by.values()].filter(x=>x.tip); return out;
}
function tally(){                                         // das Tagebuch des Tischs in drei Zahlen
  const n={all:0,fixed:0,silent:0}; for (const d of learned.values()) for (const s of d?.samples||[]){ const g=Scan.readLog(s?.log); if (!g) continue; n.all++; if (g.edges!==s.edges||(ANIMALS[g.animal-1]||null)!==(s.animal||null)){ n.fixed++; if (!g.ask) n.silent++; } } return n;
}
const readAs = (tip,t) => { const beast=tipBeast(tip), lands=tipLands(tip), now=tipLands(Scan.tag(t)), out=[]; if (beast!==(t.animal||null)) out.push([beast?NAME[beast]:'kein Tier',t.animal?NAME[t.animal]:'kein Tier']);
  if (lands.join()!==now.join()) out.push([lands,now].map(a=>a.map(h=>NAME[h]).join(' und '))); else if (tip.slice(0,6)!==Scan.tag(t).slice(0,6)) out.push(['falsch gedreht','gedreht wie im Plan']); return [out.map(x=>x[0]).join(', '),out.map(x=>x[1]).join(', ')]; };
function helpBox(g){
  if (g.guest||S.readonly) return ''; const list=g.players.map(p=>({p,...faults(p)})).filter(x=>x.wrong.length); if (!list.length) return '';
  const b=report(list), n=tally(), count=list.reduce((s,x)=>s+x.wrong.length,0); if (b.bad) return '';
  return `<section class="note"><h2>Fehler einschicken</h2><p>${count===1?'Dieses Plättchen':'Diese Plättchen'} hat die App falsch gelesen. Mit ${count===1?'dem Ausschnitt':'den Ausschnitten'} kann sie für alle besser werden.</p>
  <ul class="fehler">${list.flatMap(({p,wrong})=>{ const ph=photoOf(p); return wrong.map(({t,tip})=>{ const [was,is]=readAs(tip,t); return `<li>${photoTile(ph,t)}<span>Gelesen: ${was}<br><b>Richtig: ${is}</b></span></li>`; }); }).join('')}</ul>
  ${btn('report','Datei weitergeben',{ic:'send',cls:'alt'})}
  <p class="soft">Schick die Datei an die Person, die eure App betreut. Darin sind nur diese Ausschnitte und Messwerte, keine Namen und kein ganzes Foto.${n.fixed?` Bisher an eurem Tisch: ${many(n.all,'Plättchen','Plättchen')} gelesen, ${n.fixed} berichtigt.`:''}</p></section>`;
}
const report = list => tray('fehler',JSON.stringify([list.map(({p,wrong,missed,extra})=>[p.id,p.shot,wrong.map(x=>[x.t,x.tip]),missed,extra.length]),tally()]),async()=>{
  const boards=[]; for (const {p,wrong,missed,extra} of list){ const l=remember(p), ph=photoOf(p), img=await picture(ph.url), samples=Scan.samples(l.scan,p.tiles), at=p.tiles.filter(t=>l.scan.proof.some(x=>x.k===key(t.q,t.r)));      // gleiche Reihenfolge wie samples
    boards.push({samples,missed:missed.map(Scan.tag),extra:extra.map(x=>x.tip),crops:wrong.map(({t})=>({n:at.indexOf(t),jpg:crop(img,ph.box,t)}))}); }
  const text=JSON.stringify({format:'cascadia-fehler',version:1,app:VERSION.slice(3),day:day(Date.now()),boards,diary:[...learned.values()].map(d=>({app:d.v||'',day:day(d.created||0),rows:(d.samples||[]).filter(s=>Scan.readLog(s?.log)).map(s=>s.log+'>'+s.edges+(1+ANIMALS.indexOf(s.animal)))})).filter(d=>d.rows.length)});
  return new File([text],`cascadia-fehler-${day(Date.now())}.txt`,{type:'text/plain'});                                                        // .txt, weil sich .json am Handy nicht überall teilen lässt
});
const picture = url => new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>no(new Error('Foto')); i.src=url; });
function crop(img,box,t){                                 // genau das Sechseck, das auch auf der Seite zu sehen ist, sonst nichts vom Foto
  const [x,y]=Vision.pos(t.q,t.r), z=img.naturalWidth/box.w, R=1.04, n=Math.round(2*R*z), c=document.createElement('canvas'), k=c.getContext('2d'); c.width=c.height=n; k.fillStyle='#fff'; k.fillRect(0,0,n,n);
  k.beginPath(); for (let i=0;i<6;i++){ const a=(60*i-30)*Math.PI/180; k.lineTo(n/2+Math.cos(a)*1.03*z,n/2+Math.sin(a)*1.03*z); } k.closePath(); k.clip(); k.drawImage(img,-(x-R-box.x)*z,-(y-R-box.y)*z,box.w*z,box.h*z); return c.toDataURL('image/jpeg',.9).split(',')[1];
}
