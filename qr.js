// QR-Codes ohne fremde Bibliothek, damit die Einladung auch in einem WLAN ohne Internet erscheint.
// QR.make(text) → Feld aus Zeilen mit true (dunkel) und false. Immer Byte-Modus, Fehlerkorrektur L, kleinste passende Größe, beste Maske.
(root => {
const EC=[7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30];   // Prüfbytes je Block, Version 1 bis 40
const BLOCKS=[1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25];
const room=v=>{ let n=(16*v+128)*v+64; if (v>1){ const a=Math.floor(v/7)+2; n-=(25*a-10)*a-55; if (v>6) n-=36; } return n; };                      // Platz für Daten in Modulen
const mul=(a,b)=>{ let z=0; for (let i=7;i>=0;i--){ z=(z<<1)^((z>>>7)*0x11d); if (b>>>i&1) z^=a; } return z; };
function divisor(n){ const r=Array(n).fill(0); r[n-1]=1; let root=1; for (let i=0;i<n;i++){ for (let j=0;j<n;j++){ r[j]=mul(r[j],root); if (j+1<n) r[j]^=r[j+1]; } root=mul(root,2); } return r; }
function rest(data,div){ const r=Array(div.length).fill(0); for (const b of data){ const f=b^r.shift(); r.push(0); div.forEach((c,i)=>{ r[i]^=mul(c,f); }); } return r; }
const MASK=[(x,y)=>(x+y)%2,(x,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];

function make(text){
  const bytes=[...new TextEncoder().encode(text)]; let v=1, cap;
  for (;;v++){ if (v>40) throw new Error('Zu lang für einen QR-Code'); cap=Math.floor(room(v)/8)-EC[v-1]*BLOCKS[v-1]; if (4+(v<10?8:16)+bytes.length*8<=cap*8) break; }
  const bits=[], put=(n,len)=>{ for (let i=len-1;i>=0;i--) bits.push(n>>>i&1); }; put(4,4); put(bytes.length,v<10?8:16); bytes.forEach(b=>put(b,8)); put(0,Math.min(4,cap*8-bits.length)); put(0,(8-bits.length%8)%8);
  const data=[]; for (let i=0;i<bits.length;i+=8) data.push(parseInt(bits.slice(i,i+8).join(''),2)); for (let p=0xec;data.length<cap;p^=0xec^0x11) data.push(p);
  // In Blöcke teilen, Prüfbytes anhängen, verschränken
  const nb=BLOCKS[v-1], ne=EC[v-1], raw=Math.floor(room(v)/8), short=nb-raw%nb, len=Math.floor(raw/nb), div=divisor(ne), parts=[]; for (let i=0,k=0;i<nb;i++){ const d=data.slice(k,k+=len-ne+(i<short?0:1)); parts.push([d,rest(d,div)]); }
  const all=[]; for (let i=0;i<=len-ne;i++) for (const [d] of parts) if (i<d.length) all.push(d[i]); for (let i=0;i<ne;i++) for (const [,e] of parts) all.push(e[i]);
  // Feste Muster
  const n=17+4*v, m=Array.from({length:n},()=>Array(n).fill(false)), fix=Array.from({length:n},()=>Array(n).fill(false)), set=(x,y,d)=>{ if (x>=0&&y>=0&&x<n&&y<n){ m[y][x]=!!d; fix[y][x]=true; } };
  for (let i=0;i<n;i++){ set(6,i,i%2===0); set(i,6,i%2===0); }
  for (const [cx,cy] of [[3,3],[n-4,3],[3,n-4]]) for (let y=-4;y<=4;y++) for (let x=-4;x<=4;x++){ const d=Math.max(Math.abs(x),Math.abs(y)); set(cx+x,cy+y,d!==2&&d!==4); }
  const at=[]; if (v>1){ const c=Math.floor(v/7)+2, step=v===32?26:Math.ceil((v*4+4)/(c*2-2))*2; for (let p=n-7;at.length<c-1;p-=step) at.unshift(p); at.unshift(6); }
  at.forEach((cx,i)=>at.forEach((cy,j)=>{ if (i===0&&j===0||i===0&&j===at.length-1||i===at.length-1&&j===0) return; for (let y=-2;y<=2;y++) for (let x=-2;x<=2;x++) set(cx+x,cy+y,Math.max(Math.abs(x),Math.abs(y))!==1); }));
  const format=k=>{ let r=8|k; const d=r; for (let i=0;i<10;i++) r=r<<1^(r>>>9)*0x537; const b=(d<<10|r)^0x5412, g=i=>b>>>i&1; for (let i=0;i<6;i++) set(8,i,g(i)); set(8,7,g(6)); set(8,8,g(7)); set(7,8,g(8)); for (let i=9;i<15;i++) set(14-i,8,g(i)); for (let i=0;i<8;i++) set(n-1-i,8,g(i)); for (let i=8;i<15;i++) set(8,n-15+i,g(i)); set(8,n-8,1); };
  format(0); if (v>6){ let r=v; for (let i=0;i<12;i++) r=r<<1^(r>>>11)*0x1f25; const b=v<<12|r; for (let i=0;i<18;i++){ const a=n-11+i%3, c=Math.floor(i/3); set(a,c,b>>>i&1); set(c,a,b>>>i&1); } }
  let i=0; for (let right=n-1;right>=1;right-=2){ if (right===6) right=5; for (let k=0;k<n;k++) for (let j=0;j<2;j++){ const x=right-j, y=(right+1&2)===0?n-1-k:k; if (!fix[y][x]&&i<all.length*8){ m[y][x]=!!(all[i>>>3]>>>7-(i&7)&1); i++; } } }
  // Maske mit den wenigsten störenden Mustern
  const flip=k=>{ for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (!fix[y][x]&&MASK[k](x,y)===0) m[y][x]=!m[y][x]; };
  const cost=()=>{ let s=0, dark=0; const line=g=>{ let run=0, last=null, t=''; for (let k=0;k<n;k++){ const c=g(k); t+=c?1:0; if (c===last){ if (++run===5) s+=3; else if (run>5) s++; } else { last=c; run=1; } } for (const p of ['10111010000','00001011101']) for (let q=t.indexOf(p);q>=0;q=t.indexOf(p,q+1)) s+=40; };
    for (let y=0;y<n;y++){ line(k=>m[y][k]); line(k=>m[k][y]); for (let x=0;x<n;x++){ if (m[y][x]) dark++; if (x&&y&&m[y][x]===m[y-1][x]&&m[y][x]===m[y][x-1]&&m[y][x]===m[y-1][x-1]) s+=3; } } return s+Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10; };
  let best=0, low=Infinity; for (let k=0;k<8;k++){ flip(k); format(k); const c=cost(); if (c<low){ low=c; best=k; } flip(k); } flip(best); format(best); return m;
}
root.QR={make};
})(typeof window==='undefined'?globalThis:window);
