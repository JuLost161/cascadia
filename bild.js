// Dateien zum Weitergeben: das Ergebnis als Bild (alle Landschaften und Punkte, nie ein Foto). Auch tagebuch.js gibt seine Datei über give() weiter.
// Vorbereitet wird schon beim Zeichnen der Seite: Teilen erlaubt der Browser nur unmittelbar nach einem Tipp, da ist für langes Rechnen keine Zeit.
const trays={};
function tray(slot,key,make){                             // eine fertige Datei je Fach; bei neuem Inhalt wird sie neu gemacht
  let b=trays[slot]; if (b?.key===key) return b; const old=b?.url; b=trays[slot]={key,file:null,url:'',bad:false};
  Promise.resolve().then(make).then(f=>{ b.file=f; b.url=URL.createObjectURL(f); },e=>{ b.bad=true; console.error(e); }).then(()=>{ if (old) URL.revokeObjectURL(old); if (trays[slot]===b) draw(); }); return b;
}
async function give(b,what,hint){                         // liefert true, wenn die Datei draußen ist
  if (!b.file){ say(b.bad?`${what} ließ sich nicht erstellen.`:`${what} ist gleich fertig. Tippe dann noch einmal.`); return false; }
  let can=false; try { can=!!navigator.canShare?.({files:[b.file]}); } catch {}
  if (can) try { await navigator.share({files:[b.file]}); return true; } catch(e){ if (/^(Abort|InvalidState)Error$/.test(e?.name)) return false; }      // abgebrochen, oder das Teilen-Menü geht gerade schon auf (doppelt getippt). Alles andere: dann eben speichern
  if (!alone){ say(hint); return false; }                 // eingebettet (Claude) sperrt der Rahmen Teilen und Laden
  const a=document.createElement('a'); a.href=b.url; a.download=b.file.name; document.body.append(a); a.click(); a.remove(); say(`${what} ist gespeichert.`); return true;
}
const day = t => { const d=new Date(t); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };

/* ---------- Ergebnisbild ---------- */
const POSTER = {w:1080,edge:56,gap:24,top:236,row:62};
const posterSize = n => { const card=n===1?760:500, rows=n>2?2:1, table=POSTER.top+rows*(card+POSTER.gap)+20; return {card,rows,table,h:table+(n>1?78:24)+7*POSTER.row+198}; };
const plain = g => ({created:g.created,cards:{...g.cards},players:g.players.map(p=>({name:p.name,cones:p.cones,tiles:p.tiles.map(({q,r,a,b,rot,animal})=>({q,r,a,b,rot,animal}))}))});
const poster = g => { const x=plain(g); return tray('bild',JSON.stringify(x),async()=>new File([await paint(x)],`cascadia-${day(x.created)}.jpg`,{type:'image/jpeg'})); };
async function paint(g){
  const n=names(g), N=n.length, r=calc(g), {w:W,edge:M,gap,top,row}=POSTER, {card,table,h:H}=posterSize(N), c=document.createElement('canvas'), x=c.getContext('2d'), INK='#eef5f0', SOFT='#a9bfb2', SUN='#f9c83a', SLAB='"Zilla Slab",Rockwell,Georgia,serif', SANS='Figtree,system-ui,sans-serif';
  await Promise.all(['700 60px "Zilla Slab"','600 30px Figtree','700 30px Figtree'].map(f=>document.fonts.load(f,'Äg1'+n.join('')).catch(()=>{})));
  const defs=$('#defs').innerHTML, picture=(view,body,w,h)=>new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>no(new Error('Zeichnung')); i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${Math.round(w)}" height="${Math.round(h)}">${defs}<style>.rim{fill:none;stroke:#0c1f17;stroke-width:2.5}</style>${body}</svg>`); });
  c.width=W; c.height=H;
  const text=(t,a,b,weight,size,family,col=INK,al='left',max=0)=>{ x.font=`${weight} ${size}px ${family}`; if (max){ while (size>24&&x.measureText(t).width>max) x.font=`${weight} ${--size}px ${family}`; if (x.measureText(t).width>max){ let k=[...t]; while (k.length>1&&x.measureText(k.join('')+'…').width>max) k.pop(); t=k.join('').trimEnd()+'…'; } } x.fillStyle=col; x.textAlign=al; x.fillText(t,a,b); };
  const shape=(a,b,w,h,q)=>{ x.beginPath(); x.moveTo(a+q,b); x.arcTo(a+w,b,a+w,b+h,q); x.arcTo(a+w,b+h,a,b+h,q); x.arcTo(a,b+h,a,b,q); x.arcTo(a,b,a+w,b,q); x.closePath(); };
  const sky=x.createLinearGradient(0,0,0,H); sky.addColorStop(0,'#14382c'); sky.addColorStop(1,'#0c1f17'); x.fillStyle=sky; x.fillRect(0,0,W,H);
  const w=r.winners.map(i=>n[i]), best=many(r.players[r.order[0]].total,'Punkt','Punkte');
  text('Cascadia, '+new Date(g.created).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'})+(w.length===1&&r.players.filter(p=>p.total===r.players[r.winners[0]].total).length>1?' · Bei Gleichstand entscheiden die Zapfen':''),M,92,600,32,SANS,SOFT,'left',W-2*M);
  text(N===1?`${n[0]}: ${best}`:w.length>1?`${list(w)} teilen sich den Sieg`:`${w[0]} gewinnt mit ${best.replace(/e$/,'en')}`,M,168,700,62,SLAB,INK,'left',W-2*M);
  const cw=N===1?W-2*M:(W-2*M-gap)/2;
  for (let k=0;k<N;k++){ const i=r.order[k], p=g.players[i], won=N>1&&r.winners.includes(i), a=M+(k%2)*(cw+gap)+(N===3&&k===2?(cw+gap)/2:0), b=top+(k>>1)*(card+gap);      // drei Spieler: der dritte in der Mitte
    shape(a,b,cw,card,28); x.fillStyle='#1b4536'; x.fill(); if (won){ shape(a+2.5,b+2.5,cw-5,card-5,26); x.strokeStyle=SUN; x.lineWidth=5; x.stroke(); }
    text(n[i],a+28,b+60,700,38,SLAB,INK,'left',cw-170); text(String(r.players[i].total),a+cw-28,b+64,700,52,SLAB,won?SUN:INK,'right');
    if (!p.tiles.length) continue; const s=board(p.tiles,{}), view=/viewBox="([^"]+)"/.exec(s)[1], v=view.split(' ').map(Number), z=Math.min((cw-40)/v[2],(card-110)/v[3]), iw=v[2]*z, ih=v[3]*z;
    x.drawImage(await picture(view,s.replace(/^<svg[^>]*>|<\/svg>$/g,''),iw*2,ih*2),a+(cw-iw)/2,b+86+(card-110-ih)/2,iw,ih); }
  const col=(W-2*M-300)/N, at=k=>M+300+col*(k+.5), y0=table+(N>1?78:24); if (N>1) r.order.forEach((i,k)=>text(n[i],at(k),table+40,600,30,SANS,SOFT,'center',col-14));
  const lines=[...ANIMALS.map(a=>[`${PLURAL[a]} ${g.cards[a]}`,v=>v.animals[a].pts,a]),['Landschaften',v=>v.habitatSum],['Zapfen',v=>v.cones]];
  for (let j=0;j<lines.length;j++){ const [label,val,a]=lines[j], y=y0+j*row, top=Math.max(...r.players.map(val)); if (j%2===0){ shape(M,y-6,W-2*M,row-4,14); x.fillStyle='#ffffff0d'; x.fill(); }
    if (a) x.drawImage(await picture('-44 -44 88 88',`<use href="#t-${a}" x="-44" y="-44" width="88" height="88"/>`,88,88),M+12,y,44,44);
    text(label,M+(a?72:12),y+34,600,30,SANS); r.order.forEach((i,k)=>{ const v=val(r.players[i]), hi=N>1&&v===top&&v>0; text(String(v),at(k),y+34,hi?700:600,32,SANS,hi?SUN:INK,'center'); }); }
  const y=y0+lines.length*row+14; x.fillStyle='#ffffff40'; x.fillRect(M,y,W-2*M,2); text('Gesamt',M+12,y+62,700,40,SLAB); r.order.forEach((i,k)=>text(String(r.players[i].total),at(k),y+62,700,46,SLAB,N>1&&r.winners.includes(i)?SUN:INK,'center'));
  text(SITE.replace(/^https:\/\/|\/$/g,''),W/2,H-36,600,26,SANS,SOFT,'center');
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('Bild')),'image/jpeg',.92));
}
