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

const giveLabel = () => { let can=!alone; try { can||=!!navigator.canShare?.({files:[new File(['x'],'x.jpg',{type:'image/jpeg'})]}); } catch {} return can?'Bild teilen':'Bild speichern'; };

/* ---------- Ergebnisbild ---------- */
// Sieht aus wie der Siegerbildschirm der Auflösung (reveal.js) und benutzt dessen Zeichnungen: Sonne, Berge, Wald, die Siegerlandschaft mit allen Verbindungen, die übrigen auf Karten, unten der Wertungsblock. Hochkant wie ein Handy.
const POSTER = {w:1080,h:1920};
const plain = g => ({created:g.created,cards:{...g.cards},players:g.players.map(p=>({name:p.name,cones:p.cones,tiles:p.tiles.map(({q,r,a,b,rot,animal})=>({q,r,a,b,rot,animal}))}))});
const poster = g => { const x=plain(g); return tray('bild',JSON.stringify(x),async()=>new File([await paint(x)],`cascadia-${day(x.created)}.jpg`,{type:'image/jpeg'})); };
async function paint(g){
  const {lay,allArt,plan,skyline}=Reveal.kit, n=names(g), N=n.length, r=calc(g), {w:W,h:H}=POSTER, M=52, win=N>1?r.winners:[0], rest=r.order.filter(i=>!win.includes(i)), k=rest.length, place=i=>1+r.players.filter(x=>{ const y=r.players[i]; return x.total>y.total||x.total===y.total&&x.cones>y.cones; }).length;
  const INK='#16251d', PAPER='#fff8e7', GOLD='#f8c84c', SOFT='#4b5a50', SHOW='"National Park","Zilla Slab",Georgia,serif', SANS='Figtree,system-ui,sans-serif', c=document.createElement('canvas'), x=c.getContext('2d'); c.width=W; c.height=H;
  await Promise.all(['700 60px "National Park"','800 60px "National Park"','600 30px Figtree','700 30px Figtree'].map(f=>document.fonts.load(f,'Äg1'+n.join('')).catch(()=>{})));
  const defs=$('#defs').innerHTML, image=(s,w,h,dark='#e9ab2c')=>new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>no(new Error('Zeichnung')); i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s.replace(/^<svg([^>]*)>/,(_,a)=>`<svg xmlns="http://www.w3.org/2000/svg"${a} width="${Math.round(w)}" height="${Math.round(h)}">${defs}<style>svg{--dark:${dark}}.rv-w{fill:none;stroke-linecap:round;stroke-linejoin:round}</style>`)); });
  const text=(t,a,b,weight,size,family,col=INK,al='left',max=0,min=size*.6)=>{ x.font=`${weight} ${size}px ${family}`; if (max){ while (size>min&&x.measureText(t).width>max) x.font=`${weight} ${--size}px ${family}`; if (x.measureText(t).width>max){ let z=[...t]; while (z.length>1&&x.measureText(z.join('')+'…').width>max) z.pop(); t=z.join('').trimEnd()+'…'; } } x.fillStyle=col; x.textAlign=al; x.fillText(t,a,b); return [x.measureText(t).width,size]; };
  const shape=(a,b,w,h,q,fill,edge=0)=>{ x.beginPath(); x.roundRect?x.roundRect(a,b,w,h,q):x.rect(a,b,w,h); x.fillStyle=fill; x.fill(); if (edge){ x.strokeStyle=INK; x.lineWidth=edge; x.stroke(); } };
  const ridge=(type,y,h,col,down)=>{ const z=h/80; x.fillStyle=col; for (let a=0;a<W;a+=360*z){ x.save(); x.translate(a,y); x.scale(z*1.001,z); x.fill(new Path2D(skyline(type))); x.restore(); } x.fillRect(0,y+h*.72,W,down-y-h*.72); };
  const turns=g.players.map((p,i)=>[0,1,2].map(q=>lay(p,r.players[i],q))), maps=async(who,[a,b,w,h],gap,dark)=>{ const L=who.filter(i=>g.players[i].tiles.length); if (!L.length) return; for (const m of plan(L.map(i=>turns[i]),w,h,{h:0,w:0,min:0,gap,wide:w}).cells){ const [mx,my,mw,mh]=m.map; const more=10*mw/turns[L[m.i]][m.k].w, art=allArt(turns[L[m.i]][m.k],g.cards).replace(/(viewBox="\S+ \S+ \S+ )([\d.]+)/,(_,v,z)=>v+(+z+10)); x.drawImage(await image(art,mw*1.5,(mh+more)*1.5,dark),a+mx,b+my,mw,mh+more); } };      // more: unten Platz für den Schatten

  // Aufteilung von unten nach oben: Wertungsblock, Karten der übrigen, Siegerlandschaft, Überschrift
  const ROW=70, tab=H-(96+N*ROW+78), ch=k===1?340:k===2?372:k===3?344:0, cy=tab-(k?ch+40:0), pts=r.players[win[0]].total, tie=N>1&&win.length===1&&r.players.filter(p=>p.total===pts).length>1;
  x.font=`800 178px ${SHOW}`; const title=N===1?n[0]:list(win.map(i=>n[i])), size=Math.max(74,Math.min(178,178*(W-2*M)/x.measureText(title).width)), y1=162, up=(x.font=`800 ${size}px ${SHOW}`,x.measureText(title).actualBoundingBoxAscent), y2=y1+Math.max(26+size*.74,22+up), y3=y2+128, top=y3+34, area=[36,top,W-72,cy-top-(k?34:120)], mid=[W/2,top+area[3]/2], R=Math.min(560,Math.max(area[2],area[3])*.5);

  x.fillStyle=GOLD; x.fillRect(0,0,W,H); x.fillStyle='#fbd66f'; for (let i=0;i<24;i++){ const a=i*Math.PI/12; x.beginPath(); x.moveTo(...mid); x.lineTo(mid[0]+2400*Math.cos(a),mid[1]+2400*Math.sin(a)); x.lineTo(mid[0]+2400*Math.cos(a+Math.PI/24),mid[1]+2400*Math.sin(a+Math.PI/24)); x.fill(); }
  x.beginPath(); x.arc(...mid,R,0,7); x.fillStyle=PAPER; x.fill(); const G=k?cy:tab-60; ridge('peaks',G-210,270,'#4f8f86',tab); ridge('spruce',G-80,210,'#1f5a4c',tab);
  text('Cascadia',M,84,700,36,SHOW); text(new Date(g.created).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'}),W-M,84,600,32,SANS,INK,'right');
  text(N===1?'Ergebnis':win.length>1?'Geteilter Sieg':'1. Platz',M,y1,700,52,SHOW); text(title,M-4,y2,800,size,SHOW,INK,'left',W-2*M+4,36); const [pw]=text(String(pts),M-2,y3,800,124,SHOW); text(pts===1?'Punkt':'Punkte',M+pw+20,y3-(tie?38:0),700,50,SHOW); if (tie) text(`Gleichstand, ${many(r.players[win[0]].cones,'Zapfen entscheidet','Zapfen entscheiden')}`,M+pw+22,y3,600,32,SANS);
  await maps(win,area,26);

  const gap=22, cw=k?(W-2*M-(k-1)*gap)/k:0;
  for (let j=0;j<k;j++){ const i=rest[j], a=M+j*(cw+gap), total=String(r.players[i].total); shape(a,cy,cw,ch,18,PAPER,7);
    if (k===1){ await maps([i],[a+24,cy+20,540,ch-40],0,'#d9ccab'); const b=a+604, w=cw-604-32; text(n[i],b-2,cy+162,800,78,SHOW,INK,'left',w,36); text(place(i)+'. Platz',b,cy+Math.min(92,150-x.measureText(n[i]).actualBoundingBoxAscent),700,40,SHOW); const [tw]=text(total,b-2,cy+276,800,104,SHOW); text('Punkte',b+tw+14,cy+276,700,40,SHOW); }
    else { await maps([i],[a+16,cy+16,cw-32,ch-140],0,'#d9ccab'); text(n[i],a+20,cy+ch-74,700,k===2?52:44,SHOW,INK,'left',cw-40,26); text(place(i)+'. Platz',a+20,cy+ch-24,600,32,SANS); text(total,a+cw-20,cy+ch-22,800,60,SHOW,INK,'right'); } }

  // Wertungsblock
  const first=212, sum=128, col=(W-2*M-first-sum)/7, at=j=>M+first+col*(j+.5), cols=[...ANIMALS.map(a=>v=>v.animals[a].pts),v=>v.habitatSum,v=>v.cones], y0=tab+96; x.fillStyle=PAPER; x.fillRect(0,tab,W,H-tab); x.fillStyle=INK; x.fillRect(0,tab-3,W,7);
  const icon=async(body,a,s)=>x.drawImage(await image(`<svg viewBox="0 0 88 88">${body}</svg>`,s*2,s*2),a,tab+50-s/2,s,s);
  for (let j=0;j<5;j++){ const a=ANIMALS[j]; await icon(`<use href="#t-${a}" width="88" height="88"/>`,at(j)-42,54); text(g.cards[a],at(j)+16,tab+62,700,34,SHOW); }
  const hex=(a,b,q)=>`<path d="M${a} ${b-24}l20.8 12v24l-20.8 12-20.8-12v-24z" fill="url(#l${q})" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`; await icon(hex(44,26,'M')+hex(23,62,'F')+hex(65,62,'R'),at(5)-32,64); await icon('<use href="#cone" x="8" width="72" height="88"/>',at(6)-29,58); text('Summe',W-M-sum/2,tab+62,700,32,SHOW,INK,'center');
  r.order.forEach((i,j)=>{ const y=y0+j*ROW, won=N>1&&win.includes(i), v=r.players[i]; cols.forEach((f,q)=>{ if (N>1&&f(v)>0&&f(v)===Math.max(...r.players.map(f))){ x.fillStyle='#f3e2b4'; x.fillRect(M+first+col*q,y,col,ROW); } }); if (won){ x.fillStyle=GOLD; x.fillRect(W-M-sum,y,sum,ROW); } x.fillStyle=won?INK:'#cbbd9b'; x.fillRect(M,y-1,W-2*M,won?3:2);
    text(n[i],M,y+47,700,38,SHOW,INK,'left',first-14,28); cols.forEach((f,q)=>text(String(f(v)),at(q),y+47,N>1&&f(v)>0&&f(v)===Math.max(...r.players.map(f))?700:600,36,SANS,INK,'center')); text(String(v.total),W-M-sum/2,y+50,800,46,SHOW,INK,'center'); });
  text(SITE.replace(/^https:\/\/|\/$/g,''),W/2,H-28,600,28,SANS,SOFT,'center');
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('Bild')),'image/jpeg',.92));
}
