// Fotoerkennung direkt auf dem Gerät, läuft auch im Worker (kein window, kein document).
// Ablauf: Tierscheiben finden -> Startraster aus ihrer Lage -> an den Plättchenkanten ausrichten -> Brett entzerren
//         -> Feld für Feld wachsen (Plättchen oder Tisch?) -> Landschaft und Tier lesen -> Zweifel kennzeichnen
(root => {
const {DIRS,ANIMALS,HABITATS,key} = Cascadia, {pos,cellAt,apply,invert,fit,lattice,axes} = Vision;
// 1 Bär, 2 Hirsch, 3 Lachs, 4 Bussard, 5 Fuchs, 0 nichts
function discClass(r,g,b){
  const M=r>g?(r>b?r:b):g>b?g:b, m=r<g?(r<b?r:b):g<b?g:b, d=M-m, s=M?d/M:0, v=M/255;
  if (v<.36) return s<.55?1:0; if (v<=.4||s<=.28) return 0;
  const h=(M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4)*60;
  if (s>.5&&h>322&&h<355) return 3;
  if (s>.55&&v>.45&&h>=8&&h<33) return 5;
  if (s>.3&&s<.78&&v>.55&&h>193&&h<213) return 4;
  if (s<.68&&v>.42&&h>=33&&h<52) return 2;
  return 0;
}
// Zusammenhängende Flächen gleicher Klasse, die (Tierbild im Inneren aufgefüllt) eine Ellipse ergeben
// Schnell: erst je Zeile gleichfarbige Strecken, dann die Strecken benachbarter Zeilen verbinden (Wurzel ist immer die oberste)
let ROOM=null; const room=n=>ROOM&&ROOM[0].length>=n?ROOM:ROOM=Array.from({length:7},()=>new Int32Array(n));
function blobs(img,cls,min=1/2500){
  const {width:W,height:H}=img, n=W*H, out=[], [from,to,up,cnt,left,right,low]=room(n), row=new Int32Array(H+1); let k=0;
  const top=i=>{ while (up[i]!==i) i=up[i]=up[up[i]]; return i; };
  for (let y=0;y<H;y++){ const old=y?row[y-1]:0, a=row[y]=k, end=(y+1)*W;
    for (let p=y*W;p<end;){ const c=cls[p], s=p; do p++; while (p<end&&cls[p]===c); if (c){ from[k]=s; to[k]=p-1; up[k]=k; k++; } }
    for (let i=old,j=a;i<a&&j<k;){ if (to[i]+W<from[j]){ i++; continue; } if (to[j]<from[i]+W){ j++; continue; } if (cls[from[i]]===cls[from[j]]){ const u=top(i), v=top(j); if (u<v) up[v]=u; else up[u]=v; } if (to[i]+W<to[j]) i++; else j++; } }
  row[H]=k; for (let y=0,i=0;y<H;y++) for (;i<row[y+1];i++){ const r=up[i]=up[up[i]], a=from[i]-y*W, b=to[i]-y*W; if (r===i){ cnt[i]=b-a+1; left[i]=a; right[i]=b; } else { cnt[r]+=b-a+1; if (a<left[r]) left[r]=a; if (b>right[r]) right[r]=b; } low[r]=y; }
  const lo=new Int32Array(H), hi=new Int32Array(H), lx=new Int32Array(W), hx=new Int32Array(W);
  for (let y0=0,i=0;y0<H;y0++) for (;i<row[y0+1];i++){ if (up[i]!==i) continue; const b=cnt[i], x0=left[i], x1=right[i], y1=low[i], w=x1-x0+1, h=y1-y0+1;
    if (b<n*min||w>W/3||h>H/3||w<8||h<8||x0===0||y0===0||x1===W-1||y1===H-1) continue;
    for (let y=y0;y<=y1;y++){ lo[y]=W; hi[y]=-1; } for (let x=x0;x<=x1;x++){ lx[x]=H; hx[x]=-1; }
    for (let y=y0;y<=y1;y++) for (let j=row[y];j<row[y+1];j++){ if (up[j]!==i) continue; const a=from[j]-y*W, z=to[j]-y*W; if (a<lo[y]) lo[y]=a; if (z>hi[y]) hi[y]=z; for (let x=a;x<=z;x++){ if (y<lx[x]) lx[x]=y; if (y>hx[x]) hx[x]=y; } }
    let m=0, sx=0, sy=0, xx=0, yy=0, xy=0;
    for (let y=y0;y<=y1;y++) for (let x=lo[y];x<=hi[y];x++) if (y>=lx[x]&&y<=hx[x]){ m++; sx+=x; sy+=y; xx+=x*x; yy+=y*y; xy+=x*y; }
    const mx=sx/m, my=sy/m, cx=xx/m-mx*mx+.08, cy=yy/m-my*my+.08, cc=xy/m-mx*my, det=cx*cy-cc*cc; if (det<=0) continue;  // Ellipse aus den Trägheitsmomenten, auch schräg liegend
    const t=Math.sqrt((cx-cy)**2/4+cc*cc), L=2*Math.sqrt((cx+cy)/2+t), l=2*Math.sqrt(Math.max(.1,(cx+cy)/2-t)), dens=b/(Math.PI*L*l); if (!(dens>.42&&L/l<2.6)) continue; let both=0, any=0;
    for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++){ const u=x-mx, v=y-my, e=(cy*u*u-2*cc*u*v+cx*v*v)/det<=4, f=x>=lo[y]&&x<=hi[y]&&y>=lx[x]&&y<=hx[x]; if (e&&f) both++; if (e||f) any++; }
    if (both/any>.86) out.push({c:cls[from[i]],n:b,w,h,x:mx,y:my,z:2*Math.sqrt(L*l),long:L/l,iou:both/any,dens,cov:[cx,cc,cy]}); }
  return out;
}
// Farbgruppen aus dem Foto selbst (k-Means auf einem groben Farbhistogramm, Farbton stärker gewichtet)
const feat = (r,g,b) => { const l=(r+g+b)/3; return [l*.55,(r-g)*.9,(g*.5+r*.5-b)*.75]; };
function histogram(img){ const d=img.data, q=new Uint16Array(img.width*img.height), much=new Int32Array(32768), bins=[];
  for (let i=0,p=0;i<q.length;i++,p+=4){ const k=(d[p]>>3)<<10|(d[p+1]>>3)<<5|d[p+2]>>3; q[i]=k; if (!much[k]++) bins.push(k); }
  return {q, bins:bins.map(k=>({k,n:much[k],f:feat((k>>10)*8+4,(k>>5&31)*8+4,(k&31)*8+4)}))}; }
function clusters({q,bins},sizes){                        // die Startfarben sind für jede Gruppenzahl dieselben, nur unterschiedlich viele
  const n=bins.length, K=Math.max(...sizes), [X,Y,Z]=[0,1,2].map(i=>Float64Array.from(bins,b=>b.f[i])), N=Float64Array.from(bins,b=>b.n), root=N.map(Math.sqrt), far=new Float64Array(n).fill(Infinity), first=[]; let at=0; for (let i=1;i<n;i++) if (N[i]>=N[at]) at=i;
  while (first.length<K){ const x=X[at], y=Y[at], z=Z[at]; first.push([x,y,z]); let top=0; at=0; for (let i=0;i<n;i++){ const a=X[i]-x, b=Y[i]-y, c=Z[i]-z, d=a*a+b*b+c*c; if (d<far[i]) far[i]=d; const v=far[i]*root[i]; if (v>top){ top=v; at=i; } } }
  return sizes.map(K=>{ const [A,B,C]=[0,1,2].map(i=>Float64Array.from({length:K},(_,k)=>first[k][i])), own=new Uint8Array(n), s=new Float64Array(K*4);
    for (let r=0;r<9;r++){ let same=true; s.fill(0);
      for (let i=0;i<n;i++){ const x=X[i], y=Y[i], z=Z[i], w=N[i]; let m=1e9, j=0; const o=own[i]-1, near=o<0?1e9:(x-A[o])*(x-A[o])+(y-B[o])*(y-B[o])+(z-C[o])*(z-C[o]); for (let k=0;k<K;k++){ const a=x-A[k], q=a*a; if (q>near) continue; const b=y-B[k], c=z-C[k], v=q+b*b+c*c; if (v<m){ m=v; j=k; } } if (own[i]!==j+1){ own[i]=j+1; same=false; } j*=4; s[j]+=x*w; s[j+1]+=y*w; s[j+2]+=z*w; s[j+3]+=w; }
      if (same) break; for (let k=0;k<K;k++){ const t=s[k*4+3]; if (t){ A[k]=s[k*4]/t; B[k]=s[k*4+1]/t; C[k]=s[k*4+2]/t; } } }
    const map=new Uint8Array(32768), out=new Uint8Array(q.length); bins.forEach((b,i)=>{ map[b.k]=own[i]; }); for (let i=0;i<out.length;i++) out[i]=map[q[i]]; return out; });
}
// leicht glätten (3x3), damit Bildrauschen keine Flächen zerreißt
function smooth(img){
  const {width:W,height:H,data:d}=img, o={width:W,height:H,data:new Uint8ClampedArray(W*H*4)}, t=new Uint16Array(W*H*3), q=o.data;
  for (let y=0,k=0;y<H;y++) for (let x=0;x<W;x++,k+=3){ const a=(y*W+(x?x-1:0))*4, b=(y*W+x)*4, c=(y*W+(x<W-1?x+1:x))*4; t[k]=d[a]+d[b]+d[c]; t[k+1]=d[a+1]+d[b+1]+d[c+1]; t[k+2]=d[a+2]+d[b+2]+d[c+2]; }
  for (let y=0;y<H;y++) for (let x=0;x<W;x++){ const a=((y?y-1:0)*W+x)*3, b=(y*W+x)*3, c=((y<H-1?y+1:y)*W+x)*3, k=(y*W+x)*4; for (let i=0;i<3;i++) q[k+i]=(t[a+i]+t[b+i]+t[c+i])/9; q[k+3]=255; }
  return o;
}
function grain({width:W,height:H,data:d}){ const v=[]; for (let y=5;y<H-5;y+=11) for (let x=5;x<W-5;x+=11){ const k=(y*W+x)*4+1; v.push(Math.abs(4*d[k]-d[k-4]-d[k+4]-d[k-W*4]-d[k+W*4])/4); } return v.sort((a,b)=>a-b)[v.length>>1]; }
function discs(photo){
  const img=grain(photo)>6?smooth(photo):photo, all=[], fixed=new Uint8Array(img.width*img.height), d=img.data;
  for (let i=0,p=0;i<fixed.length;i++,p+=4) fixed[i]=discClass(d[p],d[p+1],d[p+2]);
  for (const c of [fixed,...clusters(histogram(img),[8,12,17,24])]) all.push(...blobs(img,c));
  all.sort((a,b)=>b.iou*Math.sqrt(b.dens)-a.iou*Math.sqrt(a.dens)); const out=[];
  for (const b of all) if (!out.some(o=>Math.hypot((o.x-b.x)/o.w,(o.y-b.y)/o.h)<.3)) out.push(b);
  return out;
}
// Holzscheiben sind alle gleich groß; aufgedruckte Tiere sind deutlich kleiner. Größe darf perspektivisch wachsen.
function sameSize(list){
  const n=list.length, Z=Float64Array.from(list,b=>b.z), Y=Float64Array.from(list,b=>b.y), root=Z.map(Math.sqrt); let top=null;
  for (let i=0;i<n;i++) for (let j=0;j<n;j++){ const dy=Y[j]-Y[i]; let m=0, score=0; if (i!==j){ if (Math.abs(dy)<40) continue; m=(Z[j]-Z[i])/dy; if (m<-.01||m>.14) continue; }
    for (let k=0;k<n;k++){ const at=Z[i]+m*(Y[k]-Y[i]); if (at>8&&Math.abs(Z[k]/at-1)<.17) score+=root[k]; }
    if (!top||score>top.score) top={score,i,m}; }
  if (!top) return null; const at=y=>Z[top.i]+top.m*(y-Y[top.i]); return {score:top.score,at,inl:list.filter(o=>at(o.y)>8&&Math.abs(o.z/at(o.y)-1)<.17)};
}
// Raster verschieben, bis die Feldkanten auf den dunklen Fugen und Außenkanten liegen
function edges(img){
  const {width:W,height:H,data:d}=img, n=W*H, g=new Float32Array(n);
  const blur=(src,r)=>{ const t=new Float32Array(n), o=new Float32Array(n), k=2*r+1, s=new Float64Array(W);
    for (let y=0;y<H;y++){ const q=y*W; let s=0; for (let x=-r;x<=r;x++) s+=src[q+Math.min(W-1,Math.max(0,x))]; for (let x=0;x<W;x++){ t[q+x]=s/k; s+=src[q+(x+r+1<W?x+r+1:W-1)]-src[q+(x>r?x-r:0)]; } }
    for (let y=-r;y<=r;y++){ const q=Math.min(H-1,Math.max(0,y))*W; for (let x=0;x<W;x++) s[x]+=t[q+x]; }
    for (let y=0;y<H;y++){ const q=y*W, a=Math.min(H-1,y+r+1)*W, b=Math.max(0,y-r)*W; for (let x=0;x<W;x++){ o[q+x]=s[x]/k; s[x]+=t[a+x]-t[b+x]; } } return o; };
  const bright=Float32Array.from({length:766},(_,i)=>Math.sqrt(i/765)); for (let i=0,p=0;i<n;i++,p+=4) g[i]=bright[d[p]+d[p+1]+d[p+2]];
  const a=blur(g,1), b=blur(g,Math.max(4,Math.round(W/160))), e=new Float32Array(n);
  for (let i=0;i<n;i++) e[i]=Math.min(.12,Math.max(0,b[i]-a[i]));
  return {fine:blur(e,1), coarse:blur(e,Math.max(3,Math.round(W/220))), W, H};
}
function refine(map,H,cells){
  const cs=cells.map(c=>pos(...c)), seg=new Map();
  for (const [x,y] of cs) for (let e=0;e<6;e++){ const p=[-30,30].map(a=>{ const t=(60*e+a)*Math.PI/180; return [x+Math.cos(t),y+Math.sin(t)]; }); const k=[(p[0][0]+p[1][0]).toFixed(1),(p[0][1]+p[1][1]).toFixed(1)].join(); seg.set(k,[...p,(seg.get(k)?.[2]||0)+1]); }
  const pts=[]; for (const [a,b,n] of seg.values()) for (let i=0;i<=8;i++){ const t=.04+.92*i/8; pts.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,n]); }
  const xs=cs.map(c=>c[0]), ys=cs.map(c=>c[1]), x0=Math.min(...xs)-1,x1=Math.max(...xs)+1,y0=Math.min(...ys)-1,y1=Math.max(...ys)+1, K=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const n=pts.length, X=Float64Array.from(pts,p=>p[0]), Y=Float64Array.from(pts,p=>p[1]), {W:mw,H:mh}=map;
  const start=K.map(k=>apply(H,k)), unit=Vision.axes(H,[(x0+x1)/2,(y0+y1)/2]).len.reduce((a,b)=>a+b)/3;
  const val=(P,m)=>{ const G=fit(K.map((k,i)=>[k,P[i]])); if (!G) return [-1]; let s=0; const [a,b,c,d,e,f,g,h]=G; for (let k=0;k<n;k++){ const x=X[k], y=Y[k], w=g*x+h*y+1, i=Math.round((a*x+b*y+c)/w), j=Math.round((d*x+e*y+f)/w); if (i>=0&&j>=0&&i<mw&&j<mh) s+=m[j*mw+i]; }
    return [s/n-P.reduce((t,p,i)=>t+((p[0]-start[i][0])**2+(p[1]-start[i][1])**2),0)/unit**2*.0025,G]; };
  let P=start.map(p=>p.slice()), best=val(P,map.coarse);
  const sweep=(steps,m)=>{ best=val(P,m); for (const f of steps) for (let r=0;r<3;r++){ let any=false;
    const moves=[]; for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const s=f*unit; moves.push([0,1,2,3].map(()=>[dx*s,dy*s])); for (const g of [[0,1],[1,2],[2,3],[3,0],[0],[1],[2],[3]]) moves.push([0,1,2,3].map(i=>g.includes(i)?[dx*s,dy*s]:[0,0])); }
    for (const mv of moves){ const Q=P.map((p,i)=>[p[0]+mv[i][0],p[1]+mv[i][1]]), v=val(Q,m); if (v[0]>best[0]){ best=v; P=Q; any=true; } } if (!any) break; } };
  sweep([.16,.1,.06,.03],map.coarse); sweep([.04,.02,.01],map.fine);
  return {H:best[1]||H, score:best[0]};
}
// ---- Entzerrtes Brett: ab hier wird nur noch in Feldkoordinaten gerechnet (S Punkte je Sechseck-Radius)
const S=44, median=v=>{ const s=v.slice().sort((a,b)=>a-b); return s[s.length>>1]; }, sum=v=>v.reduce((a,b)=>a+b,0), mean=v=>v.length?sum(v)/v.length:0;
function shrink(im,f){                                    // verkleinern mit Mittelwert über Kästchen
  const W=Math.max(2,Math.round(im.width*f)), H=Math.max(2,Math.round(im.height*f)), o={width:W,height:H,data:new Uint8ClampedArray(W*H*4)}, w=im.width, d=im.data, kx=w/W, ky=im.height/H;
  const most=Math.ceil(kx)+1, from=new Int32Array(W), many=new Int32Array(W), part=new Float64Array(W*most), q=o.data;   // Anteile je Spalte nur einmal ausrechnen
  for (let x=0;x<W;x++){ const x0=x*kx, x1=Math.min(w,x0+kx); from[x]=x0|0; for (let u=x0|0;u<x1;u++) part[x*most+many[x]++]=Math.min(u+1,x1)-Math.max(u,x0); }
  for (let y=0,k=0;y<H;y++){ const y0=y*ky, y1=Math.min(im.height,y0+ky), v0=y0|0; for (let x=0;x<W;x++,k+=4){ const c=many[x], e=x*most; let r=0,g=0,b=0,n=0;
    for (let v=v0,p0=(v0*w+from[x])*4;v<y1;v++,p0+=w*4){ const t=(v+1<y1?v+1:y1)-(v>y0?v:y0); for (let i=0,p=p0;i<c;i++,p+=4){ const a=part[e+i]*t; r+=d[p]*a; g+=d[p+1]*a; b+=d[p+2]*a; n+=a; } }
    q[k]=r/n; q[k+1]=g/n; q[k+2]=b/n; q[k+3]=255; } }
  return {img:o,fx:W/w,fy:H/im.height};
}
const unitAt=(H,c)=>sum(axes(H,c).len)/3/Math.sqrt(3);
function flatten(img,H,cells,rim=1.9,S=44){
  const p=cells.map(c=>pos(...c)), x0=Math.min(...p.map(v=>v[0]))-rim, y0=Math.min(...p.map(v=>v[1]))-rim, w=Math.ceil((Math.max(...p.map(v=>v[0]))+rim-x0)*S), h=Math.ceil((Math.max(...p.map(v=>v[1]))+rim-y0)*S);
  const unit=median(p.map(c=>unitAt(H,c))); let im=img, G=H; if (unit>S*1.35){ const s=shrink(img,S*1.15/unit); im=s.img; G=H.map((v,i)=>i<3?v*s.fx:i<6?v*s.fy:v); }
  const d=new Uint8ClampedArray(w*h*3), on=new Uint8Array(w*h), W=im.width, Hh=im.height, src=im.data, [a,b,c,e,f,g,i,j]=G;
  for (let y=0,k=0;y<h;y++) for (let x=0;x<w;x++,k++){ const X=x0+(x+.5)/S, Y=y0+(y+.5)/S, z=i*X+j*Y+1; if (z<.05) continue; const u=(a*X+b*Y+c)/z-.5, v=(e*X+f*Y+g)/z-.5; if (!(u>=0&&v>=0&&u<W-1&&v<Hh-1)) continue;
    const m=u|0, n=v|0, s=u-m, t=v-n, q=(n*W+m)*4, r=q+W*4, S1=1-s, T1=1-t; on[k]=1; d[k*3]=(src[q]*S1+src[q+4]*s)*T1+(src[r]*S1+src[r+4]*s)*t; d[k*3+1]=(src[q+1]*S1+src[q+5]*s)*T1+(src[r+1]*S1+src[r+5]*s)*t; d[k*3+2]=(src[q+2]*S1+src[q+6]*s)*T1+(src[r+2]*S1+src[r+6]*s)*t; }
  return {d,on,w,h,x0,y0,unit,S,at:(x,y)=>[Math.floor((x-x0)*S),Math.floor((y-y0)*S)]};
}
// ---- Farbe: Verstärkung je Kanal (Licht und Weißabgleich des Fotos), dann Rot-Grün, Gelb-Blau, Helligkeit
const CLASSES=[...HABITATS,...ANIMALS];
// ---- Übersteuertes Rot: In warmem oder hellem Licht läuft beim Gelb der Prärie zuerst der rote Kanal über. Er bleibt bei 255 stehen, während Grün weiter steigt, und die Prärie sieht aus wie Feuchtgebiet.
// Sicher ist dann nur: Rot war mindestens so hell. Wie viel wirklich, zeigen die noch nicht übergelaufenen Punkte desselben Fotos mit gleichem Verhältnis von Blau zu Grün: das Mittel derer, die über dieser Schranke liegen.
const EDGE1=.98, EDGES=36;                                 // Schranke Rot/Grün in Schritten von 0,02
function redder(list,o,G){
  const bins=Array.from({length:14},()=>[]); for (const {t:{s:{p,ok}}} of list) for (let i=0;i<240;i++) if (ok[i]){ const r=p[i*3], g=p[i*3+1], b=p[i*3+2]; if (r<246&&g<246&&g>70&&r>90) bins[Math.min(13,Math.round(b/g*10))].push(r/g); }
  const [u,v]=G[2][0], B=1-v/1.5, R=(3-B+u)/2, Q=(3-B-u)/2, plain=R/Q*Math.exp(-o[0]), most=B/Q*Math.exp(-o[1])+.1;      // sind alle hellen Punkte übergelaufen, muss das Modell sagen, wie Prärie in diesem Licht aussähe
  return bins.map((l,i)=>{ l.sort((a,b)=>a-b); return Float64Array.from({length:EDGES},(_,k)=>{ const e=EDGE1+k*.02; let a=0; while (a<l.length&&l[a]<e) a++; const n=l.length-a; return n>14?l[a+(n>>1)]:i/10<most&&plain>e?plain:0; }); });
}
const rise=(r,g,b,t)=>t&&r>=250&&b<235?Math.max(r,g*t[Math.min(13,Math.round(b/g*10))][Math.min(EDGES-1,Math.max(0,Math.round((r/g-EDGE1)*50)))]):r;
// o: Rot, Blau, Helligkeit, ihr Verlauf nach x und y. Beim zweiten Hinsehen (daylight) dazu hue: Farbverlauf, shade: Helligkeit je Plättchen, chroma: Sättigung, red: Tabelle aus redder
const gain=(o,x=0,y=0)=>{ let e=o[2]+(o[3]||0)*x+(o[4]||0)*y; if (o.shade){ let b=0, m=1e9; o.at.forEach((t,i)=>{ const d=(t.x-x)**2+(t.y-y)**2; if (d<m){ m=d; b=o.shade[i]; } }); e+=b; } const [ax,ay,bx,by]=o.hue||[0,0,0,0]; return [Math.exp(e+o[0]+ax*x+ay*y),Math.exp(e),Math.exp(e+o[1]+bx*x+by*y),o.chroma||1,o.red]; };
const color=(p,g)=>{ const r=rise(p[0],p[1],p[2],g[4])*g[0]+3, q=p[1]*g[1]+3, b=p[2]*g[2]+3, l=(r+q+b)/3, c=g[3]||1; return [(r-q)/l*c,((r+q)/2-b)/l*c,Math.log(l/255)]; };
const like=(f,m)=>{ let s=0; for (let i=0;i<3;i++){ const d=(f[i]-m[0][i])/m[1][i]; s-=Math.min(9,.5*d*d)+Math.log(m[1][i]); } return s; };
// ---- Holzscheiben: ein Ring aus einer einzigen Farbe, außen herum etwas anderes. Aufgedruckte Tiere sind nur halb so groß.
const circle=l=>l.flatMap(([r,n],k)=>Array.from({length:n},(_,i)=>{ const a=(i+k/2)/n*2*Math.PI; return [Math.round(r*S*Math.cos(a)),Math.round(r*S*Math.sin(a))]; }));
const INNER=circle([[.38,12],[.43,14],[.48,16]]), OUTER=circle([[.62,14],[.70,16]]);
const PEEK=[0,3,6,9,12,16,20,24,28,32,36,40];
const SIXTEEN=new Uint8Array(16), byte=(d,a,n,c)=>{         // mittlerer von n Bytes d[a[i]+c] ohne Sortieren: erst die obere, dann die untere Hälfte der Ziffern abzählen
  let left=n>>1, h=0, l=0; SIXTEEN.fill(0); for (let i=0;i<n;i++) SIXTEEN[d[a[i]+c]>>4]++; while (left>=SIXTEEN[h]) left-=SIXTEEN[h++];
  SIXTEEN.fill(0); for (let i=0;i<n;i++){ const v=d[a[i]+c]; if (v>>4===h) SIXTEEN[v&15]++; } while (left>=SIXTEEN[l]) left-=SIXTEEN[l++]; return h<<4|l; };
const flat2=(l,k)=>Int32Array.from(l,p=>p[k]), IU=flat2(INNER,0), IV=flat2(INNER,1), OU=flat2(OUTER,0), OV=flat2(OUTER,1), PU=flat2(PEEK.map(n=>INNER[n]),0), PV=flat2(PEEK.map(n=>INNER[n]),1), RING=new Int32Array(INNER.length), GAP=new Float32Array(INNER.length);
function hopeful({d,on,w,h},i,j){                        // billige Vorauswahl: stimmen genug Punkte des Rings überein?
  let m=0; for (let n=0;n<PU.length;n++){ const x=i+PU[n], y=j+PV[n]; if (x<0||y<0||x>=w||y>=h) continue; const k=y*w+x; if (on[k]) RING[m++]=k*3; } if (m<8) return false;
  for (let r=0;r<8;r=r?r+2:3){ const k=RING[r], R=d[k], G=d[k+1], B=d[k+2], t=((R+G+B)/3+45)*.33; let n=0; for (let a=0;a<m;a++){ const q=RING[a], x=d[q]-R, y=d[q+1]-G, z=d[q+2]-B; if (x*x+y*y+z*z<t*t) n++; } if (n>=m*.58) return true; }
  return false;
}
function probe(B,i,j,quick){                              // i,j: Bildpunkt im entzerrten Brett
  if (quick&&!hopeful(B,i,j)) return null; const {d,on,w,h}=B; if (i<0||j<0||i>=w||j>=h) return null; let c=0;
  for (let a=0;a<IU.length;a++){ const x=i+IU[a], y=j+IV[a]; if (x<0||y<0||x>=w||y>=h) continue; const k=y*w+x; if (on[k]) RING[c++]=k*3; }
  if (c<26) return null; const r=byte(d,RING,c,0), g=byte(d,RING,c,1), b=byte(d,RING,c,2), l=((r+g+b)/3+45)/1.15; let same=0;
  for (let a=0;a<c;a++){ const k=RING[a], x=d[k]-r, y=d[k+1]-g, z=d[k+2]-b; GAP[a]=Math.sqrt(x*x+y*y+z*z)/l; if (GAP[a]<.3) same++; }
  const part=same/c; if (quick&&part<.52) return null; for (let a=1;a<c;a++){ const v=GAP[a]; let q=a-1; while (q>=0&&GAP[q]>v){ GAP[q+1]=GAP[q]; q--; } GAP[q+1]=v; } const dev=GAP[c>>1]; let n=0, o=0;
  for (let a=0;a<OU.length;a++){ const u=i+OU[a], v=j+OV[a]; if (u<0||v<0||u>=w||v>=h) continue; const k=v*w+u; if (!on[k]) continue; n++; const x=d[k*3]-r, y=d[k*3+1]-g, z=d[k*3+2]-b; if (Math.sqrt(x*x+y*y+z*z)/l>.3) o++; }
  const out=n>8?o/n:.7; return {m:[r,g,b],same:part,dev,out,v:part+.35*out-.6*dev,i,j,x:B.x0+(i+.5)/S,y:B.y0+(j+.5)/S};
}
// Eine echte Scheibe hat ringsum eine Kante, und ihre Farbe geht hinter dem Tierbild weiter
const HEART=circle([[.06,4],[.13,8],[.2,12],[.27,16]]), SPOKES=Array.from({length:16},(_,i)=>[.42,.47,.6,.66].map(r=>{ const a=i/8*Math.PI; return [Math.round(r*S*Math.cos(a)),Math.round(r*S*Math.sin(a))]; }));
function detail(B,p){
  const {d,on,w,h}=B, at=([u,v])=>{ const x=p.i+u, y=p.j+v, k=y*w+x; return x<0||y<0||x>=w||y>=h||!on[k]?-1:k*3; }, l=(p.m[0]+p.m[1]+p.m[2])/3+45, far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/l, px=k=>[d[k],d[k+1],d[k+2]];
  const heart=HEART.map(at).filter(k=>k>=0), fill=heart.length?heart.filter(k=>far(px(k),p.m)<.26).length/heart.length:0;
  const step=SPOKES.map(q=>q.map(at)).filter(q=>q.every(k=>k>=0)).map(([a,b,c,e])=>{ const m=(p,q)=>[0,1,2].map(i=>(d[p+i]+d[q+i])/2); return far(m(a,b),m(c,e)); }).sort((a,b)=>a-b), n=step.length;
  return Object.assign(p,{fill,rim:n>5?[step[n>>3],step[n>>1]]:[.2,.35]});
}
// Unabhängig davon: sieht die Mitte des Feldes anders aus als weiter außen in derselben Richtung? Ohne Scheibe nicht.
const RAYS=Array.from({length:24},(_,i)=>[.35,.42,.68,.73].map(r=>{ const a=i/12*Math.PI; return [Math.round(r*S*Math.cos(a)),Math.round(r*S*Math.sin(a))]; }));
function core(B,c){
  const {d,on,w,h}=B, [i,j]=B.at(...pos(...c)), at=([u,v])=>{ const x=i+u, y=j+v, k=y*w+x; return x<0||y<0||x>=w||y>=h||!on[k]?-1:k*3; };
  const f=RAYS.map(q=>q.map(at)).filter(q=>q.every(k=>k>=0)).map(([a,b,p,q])=>{ let s=0, l=0; for (let i=0;i<3;i++){ const u=d[a+i]+d[b+i], v=d[p+i]+d[q+i]; s+=(u-v)**2; l+=Math.min(u,v); } return Math.sqrt(s)/(l/3+90); }).sort((a,b)=>a-b);
  return f.length>9?[f[f.length>>1],f[f.length>>2],f.filter(v=>v>.25).length/f.length].map(v=>Math.min(1.5,v)):[.3,.2,.5];
}
const nudge=(B,p,n=3)=>{ let top=p; for (let t=0;t<n;t++){ let any=false; for (const [u,v] of [[2,0],[-2,0],[0,2],[0,-2]]){ const q=probe(B,top.i+u,top.j+v); if (q&&q.v>top.v){ top=q; any=true; } } if (!any) break; } return detail(B,top); };
// alle Stellen des Bretts, die eine Scheibe sein könnten (örtlich beste, ohne Überlappung)
const cellNo=(x,y)=>{ const [q,r]=cellAt(x,y); return (q+512)*1024+r+512; };
function rounds(B,cells,T=5){
  const some=cells&&new Set(cells.map(c=>(c[0]+512)*1024+c[1]+512)), list=[];
  for (let j=T;j<B.h;j+=T) for (let i=T;i<B.w;i+=T){ if (some&&!some.has(cellNo(B.x0+i/S,B.y0+j/S))) continue; const p=probe(B,i,j,true); if (p&&p.v>.72) list.push(p); }
  list.sort((a,b)=>b.v-a.v); const out=[]; for (const p of list) if (!out.some(o=>(o.x-p.x)**2+(o.y-p.y)**2<.384)) out.push(nudge(B,p)); return out;
}
// Felder ohne deutliche Scheibe noch einmal engmaschig absuchen
function seek(B,cells,R){
  for (const c of cells){ const [x,y]=pos(...c); if (R.some(r=>r.v>1.05&&Math.hypot(r.x-x,r.y-y)<.6)) continue; let top=null;
    for (let b=-.48;b<=.49;b+=.08) for (let a=-.48;a<=.49;a+=.08){ if (Math.hypot(a,b)>.52) continue; const p=probe(B,...B.at(x+a,y+b)); if (p&&(!top||p.v>top.v)) top=p; }
    if (!top||top.v<.72) continue; top=nudge(B,top); const near=R.filter(r=>Math.hypot(r.x-top.x,r.y-top.y)<.3); if (near.some(r=>r.v>=top.v-.03)) continue; R=R.filter(r=>!near.includes(r)); R.push(top); }
  return R;
}
const again=(B,R,f)=>R.map(r=>{ const [i,j]=B.at(...f(r.x,r.y)), p=probe(B,i,j); return p&&nudge(B,p); }).filter(Boolean);   // dieselben Stellen nach kleinem Rücken des Rasters
// ---- Kleine Netze (model.js, gelernt in test/train.js): eine verdeckte Schicht, Ausgabe log-Wahrscheinlichkeiten
const TYPED=new WeakMap(), typed=net=>{ let t=TYPED.get(net); if (!t) TYPED.set(net,t={a:Float64Array.from(net.a),b:Float64Array.from(net.b),u:new Float64Array(net.n),y:new Float64Array(net.h)}); return t; };
function run(net,x){ const {n,h,c,mu,sd}=net, {a,b,u,y}=typed(net), o=[]; for (let i=0;i<n;i++) u[i]=x[i]-mu[i];
  for (let j=0,q=0;j<h;j++,q+=n+1){ let s=a[q+n]; for (let i=0;i<n;i++) s+=a[q+i]*u[i]/sd[i]; y[j]=Math.tanh(s); }
  let top=-1e9; for (let k=0,q=0;k<c;k++,q+=h+1){ let s=b[q+h]; for (let j=0;j<h;j++) s+=b[q+j]*y[j]; o.push(s); if (s>top) top=s; } let z=0; for (let k=0;k<c;k++) z+=Math.exp(o[k]-top); z=top+Math.log(z); for (let k=0;k<c;k++) o[k]-=z; return o; }
// ---- Plättchen: je Seite 40 Messpunkte am Rand, dort liegt weder Scheibe noch Aufdruck
const ROWS=5, COLS=8, EDGE=[]; for (let e=0;e<6;e++){ const l=[]; for (let i=0;i<ROWS;i++) for (let j=0;j<COLS;j++){ const h=.60+.34*i/(ROWS-1), x=h*.866, y=(-.86+1.72*j/(COLS-1))*h*.5, a=e*Math.PI/3; l.push([Math.round((x*Math.cos(a)-y*Math.sin(a))*S),Math.round((x*Math.sin(a)+y*Math.cos(a))*S)]); } EDGE.push(l); }
const SETUPS=[]; HABITATS.forEach((_,i)=>{ SETUPS.push([i,i,0]); HABITATS.forEach((_,j)=>{ if (j>i) for (let r=0;r<6;r++) SETUPS.push([i,j,r]); }); });
const SIDES=SETUPS.map(([i,j,r])=>[0,1,2,3,4,5].map(e=>(e-r+6)%6<3?i:j)), QUANT=[.1,.3,.5,.7,.9];
const N1=ROWS*COLS, GRID=EDGE.flat(), GU=flat2(GRID,0), GV=flat2(GRID,1), PICK=new Int32Array(N1);
function sides(B,c,cover=[],[U,V]=[GU,GV],seat){               // Farbpunkte je Seite, ohne Scheiben (cover: Mitte und Radius in Feldkoordinaten); U,V: andere Messpunkte
  if (seat&&seat.a){ const a=seat.a*Math.PI/180, C=Math.cos(a), D=Math.sin(a), u=U, v=V; U=u.map((x,i)=>Math.round(x*C-v[i]*D)); V=v.map((y,i)=>Math.round(u[i]*D+y*C)); }
  const [x,y]=pos(...c), [ci,cj]=B.at(x+(seat?.dx||0),y+(seat?.dy||0)), p=new Uint8Array(N1*18), ok=new Uint8Array(N1*6), near=cover.filter(d=>Math.hypot(d[0]-x,d[1]-y)<1.7).map(d=>[(d[0]-B.x0)*S,(d[1]-B.y0)*S,(d[2]*S)**2]);
  for (let n=0;n<U.length;n++){ const i=ci+U[n], j=cj+V[n], k=j*B.w+i; if (i<0||j<0||i>=B.w||j>=B.h||!B.on[k]) continue; let free=true; for (const d of near){ const x=d[0]-i, y=d[1]-j; if (x*x+y*y<d[2]){ free=false; break; } } if (!free) continue; ok[n]=1; p[n*3]=B.d[k*3]; p[n*3+1]=B.d[k*3+1]; p[n*3+2]=B.d[k*3+2]; }
  return {p,ok};
}
function middle({p,ok},e){ let m=0; for (let n=e*N1;n<(e+1)*N1;n++) if (ok[n]) PICK[m++]=n*3; return m>9?[0,1,2].map(c=>byte(p,PICK,m,c)):null; }
const MIDS=s=>[0,1,2,3,4,5].map(e=>middle(s,e));
const F3=[0,1,2].map(()=>new Float64Array(N1)), LINE=new Float64Array(N1);
function sideFeat({p,ok},e,g){                            // Verteilung der drei Farbmerkmale und wie unruhig der Aufdruck ist
  let m=0; const at=e*N1, o=[], c=g[3]||1; for (let n=0;n<N1;n++){ const k=at+n; if (!ok[k]) continue; m++; const r=rise(p[k*3],p[k*3+1],p[k*3+2],g[4])*g[0]+3, q=p[k*3+1]*g[1]+3, b=p[k*3+2]*g[2]+3, l=(r+q+b)/3; F3[0][n]=(r-q)/l*c; F3[1][n]=((r+q)/2-b)/l*c; F3[2][n]=Math.log(l/255); }
  if (m<10) return null; for (const f of F3){ let c=0; for (let n=0;n<N1;n++){ if (!ok[at+n]) continue; const v=f[n]; let i=c++-1; while (i>=0&&LINE[i]>v){ LINE[i+1]=LINE[i]; i--; } LINE[i+1]=v; } for (const q of QUANT) o.push(LINE[Math.min(m-1,Math.floor(q*m))]); }
  let a=0,b=0,u=0,n=0,z=0; const [,Y,L]=F3; for (let i=0;i<ROWS;i++) for (let j=0;j<COLS;j++){ const k=i*COLS+j; if (!ok[at+k]) continue; if (j<COLS-1&&ok[at+k+1]){ a+=Math.abs(L[k]-L[k+1]); u+=Math.abs(Y[k]-Y[k+1]); n++; } if (i<ROWS-1&&ok[at+k+COLS]){ b+=Math.abs(L[k]-L[k+COLS]); z++; } }
  o.push(a/(n||1),b/(z||1),u/(n||1)); return o;
}
// ---- Licht: gemeinsame Verstärkung (und ihr Verlauf über das Brett), bei der Seiten und Scheiben am besten zum Modell passen
function light(tiles,discs,G){                            // tiles: [{m:[6 Farben|null],x,y}], discs: [{m,x,y}]; x,y im Brett auf -1..1
  const mu=Float64Array.from(G.flatMap(m=>m[0])), sd=Float64Array.from(G.flatMap(m=>m[1])), ln=sd.map(Math.log), L=new Float64Array(30), f=new Float64Array(3);
  const see=(p,g)=>{ const r=p[0]*g[0]+3, q=p[1]*g[1]+3, b=p[2]*g[2]+3, l=(r+q+b)/3; f[0]=(r-q)/l; f[1]=((r+q)/2-b)/l; f[2]=Math.log(l/255); }, fits=c=>{ let s=0; for (let i=0,k=c*3;i<3;i++,k++){ const d=(f[i]-mu[k])/sd[k]; s-=Math.min(9,.5*d*d)+ln[k]; } return s; };   // color und like ohne Zwischenlisten
  const score=o=>{ let s=0; for (const t of tiles){ const g=gain(o,t.x,t.y); for (let e=0;e<6;e++) if (t.m[e]){ see(t.m[e],g); for (let c=0;c<5;c++) L[e*5+c]=fits(c); } let top=-1e9; for (const S of SIDES){ let v=S[0]===S[1]&&S[1]===S[2]&&S[2]===S[3]?.6:0; for (let e=0;e<6;e++) if (t.m[e]) v+=L[e*5+S[e]]; if (v>top) top=v; } s+=top/6; }
    for (const d of discs){ see(d.m,gain(o,d.x,d.y)); let top=-6; for (let c=5;c<10;c++) top=Math.max(top,fits(c)); s+=top*.6; }
    return s/(tiles.length+.6*discs.length)-.08*((o[0]/.12)**2+(o[1]/.25)**2+(o[2]/.5)**2+((o[3]||0)/.25)**2+((o[4]||0)/.25)**2); };
  let best=[-1e9]; for (const a of [-.15,0,.15]) for (const b of [-.4,-.2,0,.2,.4]) for (const e of [-.5,-.2,.1,.4,.8]){ const v=score([a,b,e]); if (v>best[0]) best=[v,[a,b,e,0,0]]; }
  for (const f of [.5,.25,.1]) for (let t=0;t<4;t++){ let any=false; for (let i=0;i<5;i++) for (const d of [-1,1]){ const o=best[1].slice(); o[i]+=d*f*[.15,.2,.3,.25,.25][i]; const v=score(o); if (v>best[0]){ best=[v,o]; any=true; } } if (!any) break; }
  return best[1];
}
// ---- Raster an den Plättchenkanten ausrichten: je Kantenrichtung eine Karte, wie deutlich dort eine Fuge oder ein Farbwechsel liegt
const TURN=[[1,0],[.5,Math.sqrt(3)/2],[-.5,Math.sqrt(3)/2]];   // Normalen der drei Kantenrichtungen
function evidence(img,H,cells,s=22,rim=1.9){
  const B=flatten(img,H,cells,rim,s), {w,h,d,on}=B, n=w*h, pad=Math.ceil(.36*s), wide=Math.ceil(.22*s)+pad;
  const maps=TURN.map(([nx,ny])=>{ const m=new Float32Array(n*3), ok=new Uint8Array(n), e=new Float32Array(n), off=Int32Array.from([-.33,-.22,-.11,0,.11,.22,.33],t=>Math.round(t*s*nx)*w+Math.round(-t*s*ny)), L=off.length;
    for (let y=pad;y<h-pad;y++) for (let x=pad,i=y*w+pad;x<w-pad;x++,i++){ if (!on[i]&&!on[i+off[0]]&&!on[i+off[L-1]]) continue; let r=0,g=0,b=0,c=0; for (let o=0;o<L;o++){ const k=i+off[o]; if (!on[k]) continue; const q=k*3; r+=d[q]; g+=d[q+1]; b+=d[q+2]; c++; } if (c<5) continue; ok[i]=1; m[i*3]=r/c; m[i*3+1]=g/c; m[i*3+2]=b/c; }
    const [o1,o2]=[.12,.2].map(v=>Math.round(v*s*ny)*w+Math.round(v*s*nx));
    for (let y=wide;y<h-wide;y++) for (let x=wide,i=y*w+wide;x<w-wide;x++,i++){ if (!ok[i]) continue; let step=0, dark=1e9;
      for (let q=0;q<2;q++){ const o=q?o2:o1, a=(i-o)*3, z=(i+o)*3; if (!ok[i-o]||!ok[i+o]) continue; const la=m[a]+m[a+1]+m[a+2], lz=m[z]+m[z+1]+m[z+2], u=m[a]-m[z], v=m[a+1]-m[z+1], t=m[a+2]-m[z+2]; step+=Math.sqrt(u*u+v*v+t*t)/(Math.min(la,lz)/3+45)/2; dark=Math.min(dark,la,lz); }
      const c=m[i*3]+m[i*3+1]+m[i*3+2]; e[i]=Math.min(.8,step)+(dark<1e9&&dark>c?Math.min(.8,2.5*Math.log((dark+40)/(c+40))):0); }
    return e; });
  return {...B,maps,s};
}
// alle Kanten der Felder, jede einmal: Mitte, Richtung, Zahl der angrenzenden Felder
function rimsOf(cells){ const m=new Map(); for (const c of cells){ const [x,y]=pos(...c); for (let e=0;e<6;e++){ const a=e*Math.PI/3, u=x+.866*Math.cos(a), v=y+.866*Math.sin(a), k=u.toFixed(1)+','+v.toFixed(1); if (!m.has(k)) m.set(k,[u,v,e%3]); } }
  return [...m.values()].flatMap(([u,v,k])=>[-.22,.22].map(t=>[u-t*TURN[k][1],v+t*TURN[k][0],k])); }
function align(img,H0,cells,wide=true){
  const pts=rimsOf(cells), cs=cells.map(c=>pos(...c)), xs=cs.map(c=>c[0]), ys=cs.map(c=>c[1]), x0=Math.min(...xs)-1, x1=Math.max(...xs)+1, y0=Math.min(...ys)-1, y1=Math.max(...ys)+1, K=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]], mx=(x0+x1)/2, my=(y0+y1)/2;
  const E=evidence(img,H0,cells,wide?18:22,wide?1.9:1.3), n=pts.length, X=Float64Array.from(pts,p=>p[0]), Y=Float64Array.from(pts,p=>p[1]), Z=pts.map(p=>E.maps[p[2]]), {x0:ex,y0:ey,s:es,w:ew,h:eh}=E;
  const total=([a,b,c,d,e,f,g,h])=>{ let s=0; for (let k=0;k<n;k++){ const x=X[k], y=Y[k], w=g*x+h*y+1, i=Math.floor(((a*x+b*y+c)/w-ex)*es), j=Math.floor(((d*x+e*y+f)/w-ey)*es); if (i>=0&&j>=0&&i<ew&&j<eh) s+=Z[k][j*ew+i]; } return s/n; };
  // erst grob über eine ganze Feldbreite (die Scheiben liegen oft schief oder wirken von der Seite verschoben), dann die besten Stellen fein
  const from=[[0,0,1,0]]; if (wide){ const list=[]; for (const z of [.88,.94,1,1.06,1.12]) for (const t of [-8,-4,0,4,8]){ const c=Math.cos(t*Math.PI/180)*z, s=Math.sin(t*Math.PI/180)*z, U=X.map((u,i)=>mx+(u-mx)*c-(Y[i]-my)*s), V=X.map((u,i)=>my+(u-mx)*s+(Y[i]-my)*c);
      for (let dy=-.96;dy<=.97;dy+=.12) for (let dx=-.84;dx<=.85;dx+=.12){ if (Math.hypot(dx,dy)>1.02) continue; let v=0; for (let k=0;k<n;k++){ const i=Math.floor((U[k]+dx-ex)*es), j=Math.floor((V[k]+dy-ey)*es); if (i>=0&&j>=0&&i<ew&&j<eh) v+=Z[k][j*ew+i]; } list.push([v/n-.05*Math.hypot(dx,dy)-.25*Math.abs(Math.log(z))-.002*Math.abs(t),dx,dy,c,s]); } }
    list.sort((a,b)=>b[0]-a[0]); for (const l of list){ if (from.length>3) break; if (from.every(f=>Math.hypot(f[0]-l[1],f[1]-l[2])>.2)) from.push(l.slice(1)); } }
  const val=(P,base)=>{ const G=fit(K.map((k,i)=>[k,P[i]])); return G?total(G)-.004*sum(P.map((p,i)=>(p[0]-base[i][0])**2+(p[1]-base[i][1])**2)):-1; };
  const settle=(P,steps)=>{ const base=P; let score=val(P,base); for (const f of steps) for (let r=0;r<4;r++){ let any=false; for (const g of [[0,1,2,3],[0,1],[1,2],[2,3],[3,0],[0],[1],[2],[3]]) for (const [a,b] of [[f,0],[-f,0],[0,f],[0,-f]]){ const Q=P.map((p,i)=>g.includes(i)?[p[0]+a,p[1]+b]:p), v=val(Q,base); if (v>score+1e-5){ score=v; P=Q; any=true; } } if (!any) break; } return {P,score}; };
  let best=null; for (const [dx,dy,c,s] of from){ const r=settle(K.map(([u,v])=>[mx+(u-mx)*c-(v-my)*s+dx,my+(u-mx)*s+(v-my)*c+dy]),[.12,.06]); r.score-=.04*Math.hypot(dx,dy); if (!best||r.score>best.score) best=r; }
  const G=fit(K.map((k,i)=>[k,best.P[i]])), H=G&&fit(K.map(k=>[k,apply(H0,apply(G,k))])); return H?{H,score:best.score}:{H:H0,score:0};
}
// ---- Startraster: Die Scheiben sind rund. Ihre Ellipsen verraten die Neigung, ihr Größenverlauf die Perspektive.
// Danach fehlen nur noch Drehung und Verschiebung: gesucht wird die Drehung, bei der alle Scheiben im gleichen Takt liegen.
const DISC=.54, times=(...m)=>m.reduce((A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])));
function solve3(A,b){
  const m=A.map((r,i)=>[...r,b[i]]);
  for (let c=0;c<3;c++){ let p=c; for (let i=c+1;i<3;i++) if (Math.abs(m[i][c])>Math.abs(m[p][c])) p=i; if (Math.abs(m[p][c])<1e-12) return null; [m[c],m[p]]=[m[p],m[c]];
    for (let i=0;i<3;i++) if (i!==c){ const f=m[i][c]/m[c][c]; for (let j=c;j<4;j++) m[i][j]-=f*m[c][j]; } }
  return m.map((r,i)=>r[3]/r[i]);
}
const inv3=m=>{ const c=[0,1,2].map(j=>solve3(m,[0,1,2].map(i=>+(i===j)))); return [0,1,2].map(i=>[0,1,2].map(j=>c[j][i])); };
function horizon(P){                                      // Scheiben werden nach hinten kleiner: Fläche^(1/3) ist linear im Bildort. Robust gegen Ausreißer.
  let l=[0,0], w=P.map(()=>1); const y=P.map(p=>p[2]**(2/3));
  for (let r=0;r<5;r++){ const A=[[.02*P.length,0,0],[0,.02*P.length,0],[0,0,0]], v=[0,0,0];
    P.forEach((p,i)=>{ const f=[p[0]/100,p[1]/100,1]; for (let a=0;a<3;a++){ v[a]+=w[i]*f[a]*y[i]; for (let c=0;c<3;c++) A[a][c]+=w[i]*f[a]*f[c]; } });
    const q=solve3(A,v); if (!q) break; l=[q[0]/100/q[2],q[1]/100/q[2]]; w=P.map((p,i)=>1/(1+((l[0]*p[0]+l[1]*p[1]+1-y[i]/q[2])/.04)**2)); }
  return l;
}
function upright(list,P,[g,h]){                           // Perspektive g,h herausrechnen, dann die mittlere Ellipse zum Kreis machen
  const C=[[],[],[]], Q=[];
  for (let i=0;i<P.length;i++){ const [x,y]=P[i], d=g*x+h*y+1; if (d<.25) return null; Q.push([x/d,y/d]);
    const J=[[(1-x*g/d)/d,-x*h/d/d],[-y*g/d/d,(1-y*h/d)/d]], [a,c,e]=list[i].cov, m=(i,j)=>J[i][0]*(a*J[j][0]+c*J[j][1])+J[i][1]*(c*J[j][0]+e*J[j][1]); C[0].push(m(0,0)); C[1].push(m(0,1)); C[2].push(m(1,1)); }
  const [a,c,e]=C.map(median), k=4/DISC**2, s=Math.sqrt(Math.max(1e-9,a*e-c*c))*k, t=Math.sqrt((a+e)*k+2*s), R=[[(a*k+s)/t,c*k/t,0],[c*k/t,(e*k+s)/t,0],[0,0,1]], M=inv3(R);   // R: Wurzel der Ellipse
  return {R,Q:Q.map(p=>[M[0][0]*p[0]+M[0][1]*p[1],M[1][0]*p[0]+M[1][1]*p[1]])};
}
function beats(Q){                                        // Drehung und Maßstab, bei denen alle Scheiben in den drei Gitterrichtungen im Takt liegen
  const G=4*Math.PI/3, n=Q.length, all=[];
  for (let z=.84;z<=1.2;z*=1.035) for (let deg=0;deg<60;deg+=2){ let v=0; const ph=[];
    for (let q=0;q<3;q++){ const w=(deg+60*q)*Math.PI/180, kx=G/z*Math.cos(w), ky=G/z*Math.sin(w); let c=0, s=0; for (const p of Q){ const o=kx*p[0]+ky*p[1]; c+=Math.cos(o); s+=Math.sin(o); } v+=(c*c+s*s)/n/n; ph.push(Math.atan2(s,c)/G*z); }
    all.push({v:v/3-.4*Math.abs(Math.log(z/1.02)),z,deg,ph}); }
  all.sort((a,b)=>b.v-a.v); const turn=(a,b)=>Math.min(Math.abs(a-b),60-Math.abs(a-b)), next=all.find(p=>Math.abs(Math.log(all[0].z/p.z))>=.08||turn(all[0].deg,p.deg)>=7); return next?[all[0],next]:[all[0]];
}
function seeds(list){
  const n=list.length; if (n<4) return []; const cx=mean(list.map(b=>b.x)), cy=mean(list.map(b=>b.y)), P=list.map(b=>[b.x-cx,b.y-cy,b.z]), l=n>5?horizon(P):[0,0], out=[];
  for (const tilt of Math.hypot(...l)*Math.max(...P.map(p=>Math.hypot(p[0],p[1])))>.04?[l,[0,0]]:[[0,0]]){
    const flat=upright(list,P,tilt); if (!flat) continue;
    for (const {v,z,deg,ph} of beats(flat.Q)){ const w=deg*Math.PI/180, a=w+Math.PI/6, c=Math.cos(a)*z, s=Math.sin(a)*z, u=[Math.cos(w),Math.sin(w)], q=[Math.cos(w+Math.PI/3),Math.sin(w+Math.PI/3)], det=u[0]*q[1]-u[1]*q[0];
      const m=times([[1,0,cx],[0,1,cy],[0,0,1]],inv3([[1,0,0],[0,1,0],[...tilt,1]]),flat.R,[[c,-s,(ph[0]*q[1]-ph[1]*u[1])/det],[s,c,(ph[1]*u[0]-ph[0]*q[0])/det],[0,0,1]]), H=m.flat().map(v=>v/m[2][2]).slice(0,8), I=invert(H);
      const cells=new Map(list.map(b=>{ const p=apply(I,[b.x,b.y]), c=cellAt(...p), e=pos(...c); return Math.hypot(p[0]-e[0],p[1]-e[1])<.62?[key(...c),c]:null; }).filter(Boolean)); out.push({H,cells:[...cells.values()],v}); } }
  return out;
}
// ---- Lesen: Scheiben und Seiten bewerten, danebenliegende Felder aussortieren, Zweifel kennzeichnen
const vote=(nets,x)=>{ const l=nets.map(n=>run(n,x)); return l[0].map((_,i)=>mean(l.map(v=>v[i]))); };
function discFeat(r,g,mids,G){                              // Farbe, Gleichmäßigkeit und Abstand zu den Farben des Feldes, auf dem sie liegt
  const f=color(r.m,g), d=mids.filter(Boolean).map(p=>{ const q=color(p,g); return Math.hypot(f[0]-q[0],f[1]-q[1],.6*(f[2]-q[2])); }).sort((a,b)=>a-b);
  return [...f,r.same,r.dev,r.out,r.fill,Math.min(1,r.rim[0]),Math.min(1,r.rim[1]),d.length?Math.min(1.2,d[0]):.5,d.length?Math.min(1.2,d[d.length>>1]):.6,...G.slice(5).map(m=>Math.max(-9,like(f,m)))];
}
// Gleiche Tiere haben auf einem Foto die gleiche Farbe: Klassenmittel an die Scheiben dieses Fotos heranziehen, dann neu bewerten
function kin(R,G){
  const D=R.filter(r=>r.p&&r.p[0]<.98); let Q=D.map(r=>r.p.slice(1).map(v=>v/(1-r.p[0]))); D.forEach(r=>{ r.raw=r.p; });
  for (let t=0;t<5;t++){ const mu=[0,1,2,3,4].map(c=>{ let w=1; const q=G[5+c][0].slice(); D.forEach((r,i)=>{ const p=Q[i][c]*(1-r.raw[0]); w+=p; for (let j=0;j<3;j++) q[j]+=p*r.f[j]; }); return q.map(v=>v/w); });
    Q=D.map(r=>{ const z=mu.map((m,c)=>Math.log(r.raw[c+1]+1e-6)-sum(m.map((v,j)=>Math.min(6,.5*((r.f[j]-v)/(G[5+c][1][j]*.5+.03))**2)))), top=Math.max(...z), q=z.map(v=>Math.exp(v-top)), s=sum(q); return q.map(v=>v/s); }); }
  D.forEach((r,i)=>{ r.p=[r.raw[0],...Q[i].map(v=>v*(1-r.raw[0]))]; });
}
const away=(r,c)=>{ const [x,y]=pos(...c); return Math.hypot(r.x-x,r.y-y); };
const spot=B=>(x,y)=>[(x-B.x0)/(B.w/S)*2-1,(y-B.y0)/(B.h/S)*2-1], clear=R=>R.filter(r=>r.v>1.02), cover=l=>l.map(r=>[r.x,r.y,.62]);
const first=(B,cells,strong,seen)=>{ const at=spot(B), cov=cover(strong); return cells.map(c=>{ const k=key(...c); let t=seen?.get(k); if (!t){ const [x,y]=at(...pos(...c)); t={c,x,y,m:MIDS(sides(B,c,cov))}; seen?.set(k,t); } return t; }); };
function lamp(B,R,cells,M,seen){                          // nur das gemeinsame Licht bestimmen
  const at=spot(B), strong=clear(R); return light(first(B,cells,strong,seen),strong.filter(r=>cells.some(c=>away(r,c)<.45)).map(r=>{ const [x,y]=at(r.x,r.y); return {m:r.m,x,y}; }),M.gauss);
}
function look(B,R,cells,M,o0,seen=new Map()){             // alle Felder unter einem gemeinsamen Licht ansehen
  const at=spot(B), o=o0||lamp(B,R,cells,M,seen); let T=first(B,cells,clear(R),seen);
  const by=new Map(T.map(t=>[key(...t.c),t])); for (const r of R){ const t=by.get(key(...cellAt(r.x,r.y))); r.p=null; if (t){ const x=discFeat(r,gain(o,...at(r.x,r.y)),t.m,M.gauss); r.f16=x; r.f=x.slice(0,3); r.p=vote(M.disc,x).map(Math.exp); } }
  kin(R,M.gauss);
  const sure=R.filter(r=>r.p&&1-r.p[0]>.5), off=sure.map(r=>{ const [x,y]=pos(...cellAt(r.x,r.y)); return [r.x-x,r.y-y]; }), bias=off.length>4?[0,1].map(i=>median(off.map(v=>v[i]))):[0,0];
  return {o,T:faces(B,T,sure,bias,o,M),bias,sure,at};
}
const lids=(sure,bias)=>[...sure.map(r=>[r.x,r.y,r.r?r.r+.12:.62]),...sure.map(r=>[r.x-.7*bias[0],r.y-.7*bias[1],r.r?r.r+.1:.6])];
function faces(B,T,sure,bias,o,M){                        // die sechs Seiten jedes Feldes messen, ohne die Scheiben
  const cov=lids(sure,bias);
  return T.map(({c,x,y})=>{ const t={c,s:sides(B,c,cov),x,y}, g=gain(o,x,y); t.f=[0,1,2,3,4,5].map(e=>sideFeat(t.s,e,g)); t.l=t.f.map(f=>f&&vote(M.side,f)); t.n=t.l.filter(Boolean).length; t.val=SIDES.map(s=>{ let v=0; for (let e=0;e<6;e++) if (t.l[e]) v+=t.l[e][s[e]]; return v; }); return t; });
}
// Kante für Kante: liegt am Feldrand eine Fuge oder ein Farbwechsel? Auf dem Tisch fehlt das nach außen hin.
const RIM=[]; for (let e=0;e<6;e++){ const a=e*Math.PI/3, l=[]; for (const t of [-.4,-.29,-.18,-.06,.06,.18,.29,.4]) l.push([.76,.82,.88,.93,.97,1.01,1.05,1.1,1.16,1.22].map(h=>{ const x=h*.866; return [Math.round((x*Math.cos(a)-t*Math.sin(a))*S),Math.round((x*Math.sin(a)+t*Math.cos(a))*S)]; })); RIM.push(l); }
const RIMU=RIM.map(rows=>rows.map(r=>flat2(r,0))), RIMV=RIM.map(rows=>rows.map(r=>flat2(r,1))), RA=new Int32Array(24), RZ=new Int32Array(24), ROW=new Int32Array(10);
function rims(B,c){
  const [ci,cj]=B.at(...pos(...c)), {d,on,w,h}=B, lum=k=>d[k]+d[k+1]+d[k+2]+60, out=[];
  for (let e=0;e<6;e++){ const seam=[]; let m=0; for (let q=0;q<8;q++){ const U=RIMU[e][q], V=RIMV[e][q]; let n=0; for (;n<10;n++){ const i=ci+U[n], j=cj+V[n], k=j*w+i; if (i<0||j<0||i>=w||j>=h||!on[k]) break; ROW[n]=k*3; } if (n<10) continue;
      for (let i=0;i<3;i++){ RA[m]=ROW[i]; RZ[m++]=ROW[i+7]; } seam.push(Math.log(Math.min(lum(ROW[1])+lum(ROW[2]),lum(ROW[7])+lum(ROW[8]))/2/Math.min(lum(ROW[3]),lum(ROW[4]),lum(ROW[5]),lum(ROW[6])))); }
    if (seam.length<4) continue; const a=[0,1,2].map(i=>byte(d,RA,m,i)), z=[0,1,2].map(i=>byte(d,RZ,m,i)), l=Math.min(sum(a),sum(z))/3+45; out.push(Math.min(1,Math.hypot(a[0]-z[0],a[1]-z[1],a[2]-z[2])/l)+Math.max(0,Math.min(.6,2*median(seam)))); }
  return out.sort((a,b)=>a-b);
}
// Tischfarben aus dem Foto selbst: Häufigkeit auf sicheren Plättchen gegen Häufigkeit daneben (das geprüfte Feld zählt nicht mit)
const bin=(p,n)=>(p[n*3]>>4)<<8|(p[n*3+1]>>4)<<4|p[n*3+2]>>4;
function table(T,has){
  const tile=new Float32Array(4096), rest=new Float32Array(4096); let nt=1, nr=1; for (const t of T){ const on=has.has(key(...t.c)), h=on?tile:rest; for (let n=0;n<240;n++) if (t.s.ok[n]){ h[bin(t.s.p,n)]++; on?nt++:nr++; } }
  return t=>{ const on=has.has(key(...t.c)), own=new Map(); let n=0; for (let i=0;i<240;i++) if (t.s.ok[i]){ const b=bin(t.s.p,i); own.set(b,(own.get(b)||0)+1); n++; } let s=0; if (n<40) return .5;
    for (const [b,k] of own){ const a=(tile[b]-(on?k:0)+.3)/(nt-(on?n:0)+200), r=(rest[b]-(on?0:k)+.3)/(nr-(on?0:n)+200); s+=k*r/(r+a); } return s/n; };
}
function tileFeat(t,R,B,tab){                             // spricht das Feld für ein Plättchen oder für den Tisch?
  const no=t.l.filter(Boolean).map(l=>l[5]).sort((a,b)=>a-b), top=Math.max(...t.val), d=R.filter(r=>r.p&&away(r,t.c)<.62).map(r=>1-r.p[0]), n=t.n||1, e=t.rim||=rims(B,t.c), q=v=>Math.max(-7,v);
  return [no.length?q(mean(no)):-1,no.length?q(no[0]):-1,no.length?q(no.at(-1)):-1,q(top/n),Math.max(0,...d),t.n/6,tab(t),e.length?e[0]:.3,e.length>1?e[1]:.3,e.length?median(e):.3];
}
// ---- Startraster aus dem Foto: mehrere Vermutungen; je besser eine auf den Plättchenkanten liegt, desto weiter vorn
function starts(img){
  const list=sameSize(discs(img))?.inl||[]; if (list.length<4) return [];
  const g=list.length>4&&lattice(list.map(b=>[b.x,b.y]),median(list.map(b=>b.z))*1.3), all=[...(g?[g]:[]),...seeds(list)].filter(s=>s.cells.length>3);
  return all.map(s=>{ const a=align(img,s.H,s.cells); return {...a,v:a.score*(s.cells.length/list.length)**.3,cells:s.cells,discs:list}; }).sort((a,b)=>b.v-a.v);
}
function grid(img){ const g=starts(img)[0]; return g?{...g,H:refine(edges(img),g.H,g.cells).H}:null; }
const around=(cells,n=2)=>{ const has=new Set(cells.map(c=>key(...c))), out=[]; let ring=cells; for (let k=0;k<n;k++){ const next=[]; for (const c of ring) for (const [a,b] of DIRS){ const m=[c[0]+a,c[1]+b], q=key(...m); if (!has.has(q)){ has.add(q); next.push(m); out.push(m); } } ring=next; } return out; };
function joined(T){                                       // die zusammenhängende Fläche mit der meisten Gewissheit
  const map=new Map(T.map(t=>[key(...t.c),t])), seen=new Set(); let best=[], top=-1;
  for (const t of T){ if (seen.has(key(...t.c))) continue; const part=[t]; seen.add(key(...t.c)); for (let i=0;i<part.length;i++) for (const [a,b] of DIRS){ const k=key(part[i].c[0]+a,part[i].c[1]+b); if (map.has(k)&&!seen.has(k)){ seen.add(k); part.push(map.get(k)); } } const v=sum(part.map(p=>p.pt)); if (v>top){ top=v; best=part; } }
  return best;
}
const back=(A,H)=>{ const I=invert(H); return (x,y)=>apply(I,apply(A,[x,y])); };           // Feldkoordinaten von Raster A nach Raster H
const moved=(A,H,cells)=>{ const f=back(A,H); return Math.max(...cells.map(c=>{ const [x,y]=pos(...c), p=f(x,y); return Math.hypot(p[0]-x,p[1]-y); })); };
// Zu jedem Feld die Scheibe: die nächste gewinnt, jede nur einmal. Schräg von der Seite wirken alle Scheiben verschoben (bias).
function assign(R,L){
  const out=new Map(), used=new Set(), all=R.filter(r=>r.p&&1-r.p[0]>.15).flatMap(r=>L.T.map(t=>{ const [x,y]=pos(...t.c); return [Math.hypot(r.x-.8*L.bias[0]-x,r.y-.8*L.bias[1]-y),r,t]; }));
  for (const [d,r,t] of all.filter(v=>v[0]<.9).sort((a,b)=>a[0]+.3*a[1].p[0]-b[0]-.3*b[1].p[0])){ const k=key(...t.c); if (out.has(k)||used.has(r)) continue; used.add(r); out.set(k,{r,d}); }
  return out;
}
const clip=(v,a,b)=>Math.min(b,Math.max(a,v)), odds=p=>Math.log(clip(p,.002,.998)/(1-clip(p,.002,.998)));
const blown=(p,n)=>p[n*3]>250&&p[n*3+1]>250||p[n*3+1]>250&&p[n*3+2]>250||p[n*3]+p[n*3+1]+p[n*3+2]>735;
// Das am Tisch gelernte Modell wird sich leicht zu sicher. Darum sagt das mitgelieferte Grundmodell zu jeder Landschaft auch noch, was es liest und wie sicher es ist: Zweifelt eins von beiden, wird nachgefragt.
function second(M,list){
  const all=list.map(x=>{ const l=x.t.f.map(f=>f&&vote(M.base,f)), v=SIDES.map(s=>{ let a=0; for (let e=0;e<6;e++) if (l[e]) a+=l[e][s[e]]; return a; }), top=Math.max(...v), best=v.indexOf(top); return {x,v,top,best,per:top/(x.t.n||1)}; }), sure=mean(all.map(a=>a.per));
  for (const {x,v,top,best,per} of all){ const first=1/sum(v.map(a=>Math.exp((a-top)*.6))); x.old={best,good:M.land?Math.exp(vote(M.land,[clip(top-Math.max(...v.filter((_,i)=>i!==best)),0,14),per,x.fl[2],x.fl[3],first,x.hot,sure])[1]):first}; }
}
function attempt(img,M,g,E,given){                        // von einem Startraster aus Feld für Feld wachsen, Raster nachziehen, lesen
  let H=g.H, cells=g.cells.map(c=>[...c]), B, R, T, pt=new Map(), old=null; const fixed=given?.exact, known=fixed&&given.cells.length>4;
  for (let round=0;round<6;round++){
    const more=known?[]:around(cells), all=[...cells,...more]; B=flatten(img,H,cells,known?1.9:3.6); R=old&&moved(old,H,cells)<.12?again(B,R,back(old,H)):rounds(B,all); old=H; if (known) break;
    const seen=new Map(), o=lamp(B,R,cells,M,seen); T=look(B,R,all,M,o,seen).T; const tab=table(T,new Set(cells.filter(c=>!pt.size||pt.get(key(...c))>.9||g.cells.length<9).map(c=>key(...c)))), has=new Set(cells.map(c=>key(...c)));
    for (const t of T) t.pt=t.n<3?0:Math.exp(run(M.tile,tileFeat(t,R,B,tab))[1]); pt=new Map(T.map(t=>[key(...t.c),t.pt]));
    const now=joined(T.filter(t=>t.pt>.5)).map(t=>t.c), same=now.length===cells.length&&now.every(c=>has.has(key(...c))); if (now.length<4||now.length>36) return null;  // ein Spielfeld hat 23 Plättchen
    cells=now; if (same&&round) break; if (fixed) continue; if (!round) H=align(img,H,cells,false).H; H=refine(E,H,cells).H;
  }
  // von Plättchen umschlossene Lücken sind meist überblendete Plättchen: mitnehmen, aber zum Prüfen
  if (!known&&cells.length<23){ const has=new Set(cells.map(c=>key(...c))), hole=around(cells,1).filter(c=>DIRS.filter(d=>has.has(key(c[0]+d[0],c[1]+d[1]))).length>4); cells=[...cells,...hole.slice(0,23-cells.length)]; }
  return judge(img,M,{H,cells,B,R,pt,fixed,known});
}
function judge(img,M,{H,cells,B,R,pt,fixed,known}){      // die gefundenen Felder lesen und bewerten
  R=seek(B,cells,R); const L=look(B,R,cells,M), D=assign(R,L), sure=mean(L.T.map(t=>Math.max(...t.val)/(t.n||1)));
  const edge=c=>{ const [x,y]=pos(...c); return Array.from({length:6},(_,i)=>apply(H,[x+Math.cos((60*i-30)*Math.PI/180),y+Math.sin((60*i-30)*Math.PI/180)])).filter(([u,v])=>u<1||v<1||u>img.width-2||v>img.height-2).length; };
  const list=L.T.map(t=>{ const k=key(...t.c), top=Math.max(...t.val), best=t.val.indexOf(top), d=D.get(k), p=d?d.r.p:[1,0,0,0,0,0], round=d?.r||R.filter(r=>r.p&&r.v>.7&&away(r,t.c)<.5).sort((a,b)=>b.v-a.v)[0], raw=round?.raw||round?.p||p, beast=d&&p[0]<.5?p.indexOf(Math.max(...p.slice(1))):0, own=known?1:pt.get(k)??0;
    const w=t.val.map(v=>Math.exp((v-top)*.6)), z=sum(w), land=w.map((v,i)=>[v/z,i]).sort((a,b)=>b[0]-a[0]).slice(0,3), gap=top-Math.max(...t.val.filter((_,i)=>i!==best)); let hot=0, n=0; for (let i=0;i<240;i++) if (t.s.ok[i]){ n++; if (blown(t.s.p,i)) hot++; } hot/=n||1;
    return {c:t.c,k,best,land,p,beast,d,own,hot,t,cut:edge(t.c),fl:[clip(gap,0,14),top/(t.n||1),t.n/6,odds(own),land[0][0],hot,sure],fa:[beast?1:0,odds(p[beast]),odds(raw[beast]),d?d.d:0,round?round.v:0,round?round.fill:0,round?Math.min(1,round.rim[0]):0,odds(own),hot,sure,...core(B,t.c)]}; });
  for (const x of list){ x.good=[M.land,M.beast].map((n,i)=>n?Math.exp(vote(n,i?x.fa:x.fl)[1]):i?x.p[x.beast]:x.land[0][0]);
    if (!x.beast&&x.fa[11]>.8) x.good[1]=0; }  // in der Mitte liegt etwas Fremdes, aber kein bekanntes Tier
  if (M.base) second(M,list);
  return {H,cells,B,R,L,list,pt,sure,fixed,known,worth:sum(list.map(x=>x.good[0]*x.own))*Math.exp(sure)};
}
// ---- Zweite, von der Farbe unabhängige Meinung: das aufgedruckte Tier. Jede Scheibe trägt denselben Aufdruck, nur gedreht. Verglichen wird das Muster aus hell und dunkel
// (gegen die Scheibe gemessen, darum stört Schatten nicht) mit einer gemittelten Vorlage je Tier, in jeder Drehung und leicht verschoben. MOTIV: Zahlen aus test/motiv.js, 432 je Tier.
const ABC='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MOTIV='AAABDGIJKLNOQSUWXYXWUSPMJGEDCBBBBBBAAAAAAAAAAAAAAAACHMPQQRUZehiheaVPKGECAAAAAAAAAAAAAAAAAAAAAAAAAAAAHPSVh5_______2noy1tiTAAAAAAAAAAAAAAAAAAAAAAAAAAAIVev______________sUCAAAYw__4pLAAAAAb__bAAAAAAABWk9___rTSUQf_____XNBAA2__8sgl2_2AAAW_7_bAAAAAAMgv____TRPRRPQQU___pkTKQ_5YXbebu__AAp____AAAAAAFl____dPVUTPSPQSRWt__6ns__gXXZcf4_-o__5_fAAAAAA_____eNSUWVSNQQPUSYad_6__0gdURZads__0jbi__AAAj__gnfWTRRUUSSSPRRUXXZVW4_2fXUUYYWZXgleaaVYp_____rlAAAAAAAAAAAAABDFHJMOPRRSSRRPOLJFBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACJORSRSXfpw12ztkYLAAAAAAAAAAAAAAAAAAAAAAANVBAAAAAAHQUZl4____-668______sAAAAAAAAVx2z03YAAU_8xtiKAAABPWg0__8ytsttvtru08_3AAAAAAA0vwwut08AAj7ywux0OAAAJUh-_6vtspot-_7219sAAAAABozspvvutw9bAi2vwtw1AAAAFc__2ttrplns5__24__xAAAS70wstxztrt4nA3xwxv5HAS569__wtqqsqorsv______xa865vrrtuzzstrvu08uvt2AAT5rt12vspnoswtsqu1_______5yxtqtwwwwuuuws1y0xxzAl0snoturtqlpvvtwqsywyu___6vuvupvMGAAAAAAAAAAAAAAAAAAAHORPJAAAAAAAAAAAAAAAAHMQTTQ_____4VAAAAAAASXafiihgedefhknqhAAAAAAAUr________________AAAAakcYbccbZYYXWUSSRSZhAAAAOp__________6________AAAzicacaXXZaaabaZXUUTYfAAANr_______2tvTTSPX4___6AA6haXYZabbcbYVWVTSVWThAA4_____lYVWVVUXXWXUWs___UA__jVZbZUUVWUTTWababYdXA____eSVaYYXYXYYXWVWYbe5wAAt5YbcYSTVTSRUYYabcZWpA___SUXYaVUVVVYbaYbVVWWd0AAPibbbVPRSSVVZaaddfXUz___TSVWWYXWVWXYXWXWVVXbXtsffbYZYTSTWZYUbdaYadZVi_-TUTXWYYXVXZZstvx048__5teMAAAAAAAAAAAAAAAAAAAAAAAAFXlw1320wushgfeehny5yaAAAAAAAAAAAAAAAAAAAAAAAAAAAKlz1xtnkiikjiiklow7wGAAAAAAAAFPYOAAAAAAAAAAAAAAA3_2tokihijilmlllkn04OAAAAFVw____vAAAAAF67WAAAAAAq-yutohdgijikklllmq0RAAASt______UAAAAd____-fAAAAX4osxtmhjkmnqoopppq1aAAV1___6_79bAHp____89__1AAAM1osvxvopoz00unklnm13UPs-t4735usuy3__8zxtst0_wAACzmnouut41__4rnigmkr_tn_sdr57842uv__741ytppvzztAdzllmtqqy__82urptxrk9__2kir3885_56_7442vtqlnwk1__yiijoji0_AAAAAAEHJLNOPQQQQQQQQQRSSTTROJDAAAAIQXcecYRGAAAADILOPPPPQUZis2-___2qfWRRSTRKAAAAb7___________pLAAHJJMTew______________lLAAAAAAAA__9iXTSWdv___AAAuAAAAA_____xjcaaaZgz___FAAAAAAAA0_8bUTQRXr__nAAXQAAAc_8kZWVUUWWWWVTSc___AAVw__4AA__jTTUUl__AAD__AAF_-fSTUVVUVWYXXVTQU7_________kAA_eTVYWYz______AA_lUPRUUXXYZZYXVVUTSw_Tw___7eg__n_bXXXXWZbebZtdAn3XUTWWXYZYYZXWVVWWXo_3Zz_hWTUd__oYYYWXYaddYVmJK_cWXWXXXYYZWYWWWXYXXZ_____ZVUUWefWYYXWbbddcdXcw';
const NR=9, NT=48, FAR=Array.from({length:NR},(_,i)=>.04+.04*i), SLIDE=[]; for (let y=-2;y<=2;y++) for (let x=-2;x<=2;x++) SLIDE.push([x*.03,y*.03]);
const PX=SLIDE.map(([a,b])=>{ const o=new Float32Array(NR*NT*2); for (let i=0,k=0;i<NR;i++) for (let t=0;t<NT;t++,k+=2){ const w=t/NT*2*Math.PI; o[k]=(a+FAR[i]*Math.cos(w))*S; o[k+1]=(b+FAR[i]*Math.sin(w))*S; } return o; });
function norm(o){ let s=0, z=0, q=0; for (let k=0;k<o.length;k++){ const w=FAR[k/NT|0]; s+=o[k]*w; z+=w; } s/=z; for (let k=0;k<o.length;k++){ const v=o[k]-=s; q+=v*v*FAR[k/NT|0]; } q=Math.sqrt(q)||1; for (let k=0;k<o.length;k++) o[k]/=q; return o; }
function views({d,w,h},c){                               // fall: Liegt Licht schräg auf der Scheibe, wird sie zu einer Seite hin heller. Das gehört nicht zum Aufdruck
  const m=c.m[0]+c.m[1]+c.m[2]+40; const [p,q]=c.fall?.map(v=>v*3/S)||[0,0]; return PX.map(P=>{ const o=new Float32Array(NR*NT); for (let k=0;k<o.length;k++){ const x=clip(c.i+P[k*2],0,w-2), y=clip(c.j+P[k*2+1],0,h-2), i=x|0, j=y|0, u=x-i, v=y-j, a=(j*w+i)*3, b=a+w*3, L=(q,r)=>(d[q]+d[q+1]+d[q+2])*(1-r)+(d[q+3]+d[q+4]+d[q+5])*r;
  o[k]=clip(Math.log((L(a,u)*(1-v)+L(b,u)*v+40)/Math.max(40,m+p*P[k*2]+q*P[k*2+1])),-.9,.9); } return norm(o); }); }
const PLATES=[]; for (let a=0;a<MOTIV.length;a+=NR*NT) PLATES.push(norm(Float32Array.from(MOTIV.slice(a,a+NR*NT),c=>ABC.indexOf(c)/63-.5)));
const packMotif=T=>[...T].map(v=>ABC[Math.round(clip(v/.16+.5,0,1)*63)]).join('');
function match(P,T,full){ let top=-2, k=12, r=0; const tryIt=(a,b)=>{ const p=P[a]; let s=0; b=(b+NT)%NT; for (let i=0;i<NR;i++){ const n=i*NT; let q=0; for (let t=0,u=b;t<NT;t++){ q+=p[n+u]*T[n+t]; if (++u===NT) u=0; } s+=q*FAR[i]; } if (s>top){ top=s; k=a; r=b; } };
  if (full){ for (let a=0;a<25;a++) for (let b=0;b<NT;b++) tryIt(a,b); return [top,k,r]; }
  for (let a=0;a<25;a+=a%5===4?6:2) for (let b=0;b<NT;b+=2) tryIt(a,b); for (let n=0;n<2;n++){ const [a,b]=[k,r]; for (let y=-1;y<=1;y++) for (let x=-1;x<=1;x++){ const u=a%5+x, v=(a/5|0)+y; if (u<0||v<0||u>4||v>4) continue; for (let c=-1;c<=1;c++) tryIt(v*5+u,b+c); } } return [top,k,r]; }
const motif={NR,NT,plates:PLATES,views,match,norm,pack:packMotif,see:(B,c)=>{ const P=views(B,c); return PLATES.map(T=>match(P,T)[0]); }};
// ---- Der Aufdruck der Plättchen. Es gibt nur 15 gedruckte Bilder: fünf mit einer Landschaft, zehn mit zweien, und jedes Exemplar des Spiels zeigt dieselben Schneefelder, Baumgrenzen und Inseln an derselben Stelle.
// Darum lässt sich jedes Plättchen mit allen 15 Bildern in allen sechs Drehungen vergleichen, Punkt für Punkt. Dieser Zeuge kennt keine Farbgrenzen zwischen Landschaften und irrt deshalb auf anderen Plättchen als die Netze.
// Für alle Plättchen eines Fotos gemeinsam geschätzt: Farbkurve (Versatz und Kontrast je Merkmal), Rauschen und kleiner Rasterfehler. Je Plättchen frei: ein kleiner eigener Farbversatz und eine kleine Verschiebung.
// tau: übliche Streuung je Merkmal; own/first: wie weit ein Plättchen vom Licht des Fotos abweichen darf (danach/im ersten Durchgang); gain: ebenso beim Kontrast; cap: So viel zählt ein Punkt höchstens (Schatten, fremde Scheibe, Kratzer);
// eff: So viele unabhängige Punkte sind es in Wahrheit, Nachbarn irren gemeinsam; sdk: Gewicht der Streuung in der Vorlage; near: Umkreis für die feine Helligkeit; keep/field: wie viele Vermutungen verschoben/weiter verfolgt werden; veils: probierte Stärken einer Spiegelung, vcost: was ein Schleier der Stärke 100 kostet, wenn Punkte am Anschlag sind und wenn nicht; reach: Wer ohne Schleier weiter zurückliegt, holt das auch mit ihm nicht auf
const art=(()=>{
  const Q=4, MAX=10, O={tau:[.09,.12,.16,.1],own:[.05,.07,.16,.001],first:[.13,.2,.4,.001],gain:.2,cap:12,eff:45,sdk:.2,near:.2,keep:6,field:24,pull:.03,loose:.35,veils:[30,60,100,150],vcost:[2,18],reach:30}, RANGE=[[-.8,1.6],[-.9,1.5],[-2.6,.2],[-1.2,.6]];
  // Dreiecksgitter: Eine Drehung um 60° bildet es auf sich selbst ab, gedreht wird also nur die Reihenfolge
  const IJ=[], at=new Map(); for (let j=-30;j<=30;j++) for (let i=-40;i<=40;i++){ const x=.06*(i+j/2), y=.06*j*Math.sqrt(3)/2; if (Math.max(...[0,1,2].map(e=>Math.abs(x*Math.cos(e*Math.PI/3)+y*Math.sin(e*Math.PI/3))))<=.8){ at.set(i+','+j,IJ.length); IJ.push([i,j,x,y]); } }
  const N=IJ.length, X=Float64Array.from(IJ,p=>p[2]), Y=Float64Array.from(IJ,p=>p[3]), TURNS=[Int32Array.from({length:N},(_,n)=>n)]; for (let k=1;k<6;k++) TURNS.push(TURNS[k-1].map(n=>at.get(-IJ[n][1]+','+(IJ[n][0]+IJ[n][1]))));
  const BACK=TURNS.map(t=>{ const b=new Int32Array(N); t.forEach((k,n)=>{ b[k]=n; }); return b; }), GUESS=[]; { let p=0; for (let i=0;i<5;i++) for (let j=i;j<5;j++,p++) for (let r=0;r<6;r++) GUESS.push([p,r,SETUPS.findIndex(s=>s[0]===i&&s[1]===j&&s[2]===(i===j?0:r))]); } const G=GUESS.length;
  const close=pts=>pts.map(n=>Int16Array.from(pts.flatMap((m,j)=>(X[m]-X[n])**2+(Y[m]-Y[n])**2<O.near**2?[j]:[]))), field=pts=>({P:pts.length,U:Float64Array.from(pts,n=>X[n]*S),V:Float64Array.from(pts,n=>Y[n]*S),near:close(pts)}), OPEN=new Map();
  function open(text){                                    // Vorlagen auspacken, einmal je Modell
    let M=OPEN.get(text.m[0]); if (M) return M; if (text.m.length!==15||text.m.some((s,i)=>s.length!==N*Q||text.sd[i]?.length!==N*Q)) return null; const V=new Map([...ABC].map((c,i)=>[c,i/63]));
    const T=text.m.map((s,p)=>({m:Float64Array.from(s,(c,k)=>RANGE[k%Q][0]+V.get(c)*(RANGE[k%Q][1]-RANGE[k%Q][0])),v:Float64Array.from(text.sd[p],c=>c==='.'?.1:(V.get(c)*.32)**2),on:Uint8Array.from({length:N},(_,n)=>+(text.sd[p][n*Q]!=='.'))}));
    // Alle Vermutungen müssen auf denselben Punkten verglichen werden: nur solche, die jede Vorlage in jeder Drehung kennt (die Mitte liegt fast immer unter einer Scheibe)
    const use=new Uint8Array(N).fill(1); for (const t of T) for (const b of TURNS) for (let n=0;n<N;n++) if (!t.on[n]) use[b[n]]=0; const pts=[]; for (let n=0;n<N;n++) if (use[n]) pts.push(n);
    M={...field(pts),T,h:GUESS.map(([p,r])=>{ const m=new Float64Array(pts.length*Q), v=new Float64Array(pts.length*Q); pts.forEach((k,i)=>{ for (let q=0;q<Q;q++){ m[i*Q+q]=T[p].m[BACK[r][k]*Q+q]; v[i*Q+q]=T[p].v[BACK[r][k]*Q+q]; } }); return {m,v}; })}; if (OPEN.size>2) OPEN.clear(); OPEN.set(text.m[0],M); return M; }
  const ALL=field(Array.from({length:N},(_,n)=>n));
  // Farbmerkmale eines Plättchens (3x3 Punkte gemittelt), einmal ausgerechnet; blind sind Scheiben und Bildrand, hot ist am Anschlag
  const R0=Math.ceil(.93*S)+MAX, W0=2*R0+1;
  function chart({d,on,w,h},{i:ci,j:cj,g,cov}){ const f=new Float32Array(W0*W0*3), ok=new Uint8Array(W0*W0), hot=new Uint8Array(W0*W0), c2=cov.map(c=>[c[0]*S,c[1]*S,(c[2]*S)**2]);
    for (let y=-R0,k=0;y<=R0;y++) for (let x=-R0;x<=R0;x++,k++){ const i=ci+x, j=cj+y, a=j*w+i; if (i<1||j<1||i>w-2||j>h-2||!on[a]||!on[a-w-1]||!on[a-w+1]||!on[a+w-1]||!on[a+w+1]) continue; let free=true; for (const c of c2){ const u=c[0]-x, v=c[1]-y; if (u*u+v*v<c[2]){ free=false; break; } } if (!free) continue;
      let r=0,q=0,b=0; for (let e=0,z=(a-w-1)*3;e<3;e++,z+=w*3){ r+=d[z]+d[z+3]+d[z+6]; q+=d[z+1]+d[z+4]+d[z+7]; b+=d[z+2]+d[z+5]+d[z+8]; } if (r>2205||q>2205||b>2205) hot[k]=1; r=r/9*g[0]+3; q=q/9*g[1]+3; b=b/9*g[2]+3; const l=(r+q+b)/3; f[k*3]=(r-q)/l; f[k*3+1]=((r+q)/2-b)/l; f[k*3+2]=Math.log(l/255); ok[k]=1; }
    return {f,ok,hot}; }
  const LUM=new Float64Array(N), SEEN=new Uint8Array(N);
  function view(C,{P,U,V,near},dx,dy,skip=1){             // die Gitterpunkte bei dieser Verschiebung; viertes Merkmal: Helligkeit gegen die nähere Umgebung, daran ändert Schatten nichts
    const f=new Float64Array(P*Q), id=new Int32Array(P), hot=new Uint8Array(P); let n=0, h=0; SEEN.fill(0); for (let i=0;i<P;i++){ const k=(Math.round(V[i]+dy)+R0)*W0+Math.round(U[i]+dx)+R0; if (!C.ok[k]) continue; SEEN[i]=1; LUM[i]=C.f[k*3+2]; if (i%skip) continue; f[n*Q]=C.f[k*3]; f[n*Q+1]=C.f[k*3+1]; f[n*Q+2]=LUM[i]; if (C.hot[k]){ hot[n]=1; h++; } id[n++]=i; }
    for (let a=0;a<n;a++){ const l=near[id[a]]; let s=0, c=0; for (let z=0;z<l.length;z+=2) if (SEEN[l[z]]){ s+=LUM[l[z]]; c++; } f[a*Q+3]=c?f[a*Q+2]-s/c:0; } return {f,id,n,hot,h}; }
  // Vorlage unter dem Licht des Fotos: erwartete Farbe, 1/Streuung², Zuschlag für unsichere Punkte
  const dress=({m,v},ph)=>{ const P=m.length/Q, y=new Float64Array(P*Q), iv=new Float64Array(P*Q), pen=new Float64Array(P); for (let i=0,k=0;i<P;i++) for (let q=0;q<Q;q++,k++){ const s=ph.tau[q]**2, a=s+O.sdk*v[k]; y[k]=ph.A[q]+ph.G[q]*m[k]; iv[k]=1/a; pen[i]+=Math.log(a/s); } return {y,iv,pen}; };
  // Am Anschlag (255) oder unter einer Spiegelung ist die Farbe verfälscht. Statt ihr zu glauben, wird die erwartete Farbe genauso verfälscht: weißes Licht dazu (veil), dann gekappt
  const burn=(h,g,veil)=>{ const P=h.pen.length, y=new Float64Array(h.y); for (let i=0,k=0;i<P;i++,k+=Q){ const l=255*Math.exp(y[k+2]), b=l*(1-y[k+1]*2/3), s=3*l-b, r=(s+y[k]*l)/2, q=(s-y[k]*l)/2, R=(r-3)/g[0]+veil, E=(q-3)/g[1]+veil, B=(b-3)/g[2]+veil*.95; if (!veil&&R<=250&&E<=250&&B<=250) continue;
      const r1=Math.min(253,R)*g[0]+3, q1=Math.min(253,E)*g[1]+3, b1=Math.min(253,B)*g[2]+3, l1=(r1+q1+b1)/3; y[k]=(r1-q1)/l1; y[k+1]=((r1+q1)/2-b1)/l1; y[k+2]=Math.log(l1/255); y[k+3]*=l1>l?.5:l1/l; } return {y,iv:h.iv,pen:h.pen}; };
  const D=new Float64Array(Q), B4=new Float64Array(Q), M4=new Float64Array(Q), SUMS=new Float64Array(Q*4);
  function fit({f,id,n},{y,iv,pen},own,s2,least){         // log-Wahrscheinlichkeit (bis auf eine Konstante). Zweimal Versatz und Kontrast schätzen, das zweite Mal ohne Ausreißer; danach zählt jeder Punkt höchstens cap
    if (n<least) return -1e6; const cap=O.cap, gg=O.gain**2; let prior=0; D.fill(0); B4.fill(0); M4.fill(0);
    for (let turn=0;turn<2;turn++){ const u=SUMS, d0=D[0],d1=D[1],d2=D[2],d3=D[3],b0=B4[0],b1=B4[1],b2=B4[2],b3=B4[3],m0=M4[0],m1=M4[1],m2=M4[2],m3=M4[3]; let a=0,x0=0,x1=0,x2=0,x3=0,e0=0,e1=0,e2=0,e3=0,p0=0,p1=0,p2=0,p3=0,q0=0,q1=0,q2=0,q3=0;
      for (let i=0,z=0;i<n;i++,z+=4){ const k=id[i]*4, t0=y[k],t1=y[k+1],t2=y[k+2],t3=y[k+3], r0=f[z]-t0,r1=f[z+1]-t1,r2=f[z+2]-t2,r3=f[z+3]-t3; let w=1; if (turn){ const g0=r0-d0-b0*(t0-m0), g1=r1-d1-b1*(t1-m1), g2=r2-d2-b2*(t2-m2), g3=r3-d3-b3*(t3-m3), q=g0*g0*iv[k]+g1*g1*iv[k+1]+g2*g2*iv[k+2]+g3*g3*iv[k+3]; w=q<cap?1:q<4*cap?cap/q:.05; }
        a+=w; x0+=w*t0; x1+=w*t1; x2+=w*t2; x3+=w*t3; e0+=w*r0; e1+=w*r1; e2+=w*r2; e3+=w*r3; p0+=w*t0*t0; p1+=w*t1*t1; p2+=w*t2*t2; p3+=w*t3*t3; q0+=w*t0*r0; q1+=w*t1*r1; q2+=w*t2*r2; q3+=w*t3*r3; }
      u[0]=x0; u[1]=x1; u[2]=x2; u[3]=x3; u[4]=e0; u[5]=e1; u[6]=e2; u[7]=e3; u[8]=p0; u[9]=p1; u[10]=p2; u[11]=p3; u[12]=q0; u[13]=q1; u[14]=q2; u[15]=q3;
      for (let q=0;q<Q;q++){ const mx=u[q]/a, me=u[4+q]/a, r=s2[q]*2/O.eff, v=own[q]**2; B4[q]=(u[12+q]/a-mx*me)/(u[8+q]/a-mx*mx+r/gg); D[q]=me*v/(v+r); M4[q]=mx; if (turn) prior+=D[q]**2/v+B4[q]**2/gg; } }
    const d0=D[0],d1=D[1],d2=D[2],d3=D[3],b0=B4[0],b1=B4[1],b2=B4[2],b3=B4[3],m0=M4[0],m1=M4[1],m2=M4[2],m3=M4[3]; let s=0;
    for (let i=0,z=0;i<n;i++,z+=4){ const p=id[i], k=p*4, t0=y[k],t1=y[k+1],t2=y[k+2],t3=y[k+3], g0=f[z]-t0-d0-b0*(t0-m0), g1=f[z+1]-t1-d1-b1*(t1-m1), g2=f[z+2]-t2-d2-b2*(t2-m2), g3=f[z+3]-t3-d3-b3*(t3-m3), q=g0*g0*iv[k]+g1*g1*iv[k+1]+g2*g2*iv[k+2]+g3*g3*iv[k+3]+pen[p]; s+=q<cap?q:cap; }
    return -.5*O.eff*s/n-.5*prior; }
  const STEPS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]], bound=v=>clip(Math.round(v),-MAX,MAX);
  // tiles: [{i,j: Mitte im entzerrten Brett, g: Verstärkung, cov: Scheiben, c: Feld}]. Drei Durchgänge, die ersten beiden auf jedem zweiten Punkt; dazwischen lernen Farbkurve, Rauschen und Rasterfehler aus den klar erkannten Plättchen
  function see(B,tiles,text,only,tell){                       // only: beim Lernen der Vorlagen ist je Plättchen bekannt, was es zeigt (test/aufdruck.js)
    const M=open(text); if (!M) return null; const E=tiles.map(t=>({t,C:chart(B,t),x:0,y:0,v:null})), ph={A:[0,0,0,0],G:[1,1,1,1],tau:O.tau.slice()}; let R;
    for (let r=0;r<3;r++){ const own=r?O.own:O.first, s2=ph.tau.map(t=>t*t), skip=r<2?2:1, least=60/skip, H=M.h.map(h=>dress(h,ph)), steps=[[4,2],[2],[2,1]][r], pull=O.pull*(r?1:O.loose);
      R=E.map((e,n)=>{ if (n%6===0) tell?.((r+n/E.length)/3); const seen=new Map(), look=(x,y)=>{ const k=x*100+y; let c=seen.get(k); if (!c) seen.set(k,c=view(e.C,M,x,y,skip)); return c; }, c0=look(e.x,e.y); if (c0.n<least) return null;
        const hot=c0.h/c0.n>.02, burnt=[], T=i=>hot?burnt[i]||=burn(H[i],e.t.g,0):H[i], v=new Float64Array(G), ax=new Int8Array(G).fill(e.x), ay=new Int8Array(G).fill(e.y), line=e.v?Float64Array.from(e.v).sort()[G-O.field]:-1e9, out=new Uint8Array(G);
        for (let i=0;i<G;i++) if (only&&GUESS[i][2]!==only[n]) v[i]=-1e6; else if (e.v&&e.v[i]<line){ out[i]=1; v[i]=-1e5; } else v[i]=fit(c0,T(i),own,s2,least);
        for (const i of [...v.keys()].sort((a,b)=>v[b]-v[a]).slice(0,O.keep)) if (v[i]>-1e5) for (const st of steps) for (let g=0;g<2;g++){ const bx=ax[i], by=ay[i]; let any=false; for (const [dx,dy] of STEPS){ const x=bx+dx*st, y=by+dy*st; if (Math.abs(x)>MAX||Math.abs(y)>MAX) continue; const z=fit(look(x,y),T(i),own,s2,least)-pull*((x-e.x)**2+(y-e.y)**2); if (z>v[i]){ v[i]=z; ax[i]=x; ay[i]=y; any=true; } } if (!any) break; }
        // Ein Plättchen liegt nur an einer Stelle: Dorthin, wohin die beste Vermutung es rückt, dürfen alle anderen auch. Sonst vergleicht man bei schief gelegten Plättchen eine zurechtgerückte mit lauter danebenliegenden, und ihr Vorsprung ist nur vorgetäuscht
        const first=v.indexOf(Math.max(...v)), X1=ax[first], Y1=ay[first], c1=look(X1,Y1), far1=pull*((X1-e.x)**2+(Y1-e.y)**2); for (let i=0;i<G;i++) if (!out[i]&&v[i]>-1e5){ const z=fit(c1,T(i),own,s2,least)-far1; if (z>v[i]){ v[i]=z; ax[i]=X1; ay[i]=Y1; } }
        // Ohne Anschlag ist ein Schleier nur eine Vermutung (auf geprägten Karten besteht die Spiegelung aus Pünktchen, das Mittel wird blass, aber kein Punkt läuft über): Er kostet dann viel mehr, sonst wäre bald jeder Berg ein blasser Wald. Probiert wird er erst im letzten Durchgang, nur bei Vermutungen, die ihn noch brauchen können (reach), und nur, solange er etwas erklärt
        const haze=new Uint8Array(G), near=hot?-1e5:Math.max(...v)-O.reach; if (hot?r:r===2) for (let i=0;i<G;i++) if (!out[i]&&v[i]>near){ const c=look(ax[i],ay[i]), far=pull*((ax[i]-e.x)**2+(ay[i]-e.y)**2); for (const veil of O.veils){ const z=fit(c,burn(H[i],e.t.g,veil),own,s2,least)-far-O.vcost[+!hot]*veil/100; if (z>v[i]){ v[i]=z; if (!hot) haze[i]=veil; } else if (!hot) break; } }
        let b=0, low=1e9, two=-1e9; for (let i=0;i<G;i++){ if (v[i]>v[b]) b=i; if (!out[i]&&v[i]<low) low=v[i]; } for (let i=0;i<G;i++) if (out[i]) v[i]=low; for (let i=0;i<G;i++) if (GUESS[i][2]!==GUESS[b][2]&&v[i]>two) two=v[i]; e.v=v;
        const c=look(ax[b],ay[b]); fit(c,T(b),own,s2,least); return {v,b,haze,ax,ay,c,d:[...D],w:Math.min(1,(v[b]-two)/8)}; });
      const L=R.filter(Boolean); if (r===2||L.length<4) break;
      for (let q=0;q<3;q++){ let sw=0,sx=0,sy=0,xx=0,xy=0; for (const {b,w,c} of L){ const m=M.h[b].m; for (let i=0;i<c.n;i+=2){ if (c.hot[i]) continue; const t=m[c.id[i]*Q+q], f=c.f[i*Q+q], u=w*(Math.abs(f-ph.A[q]-ph.G[q]*t)<3.5*ph.tau[q]+(r?0:.3)?1:.1); sw+=u; sx+=u*t; sy+=u*f; xx+=u*t*t; xy+=u*t*f; } } if (sw<100) continue; const mx=sx/sw, my=sy/sw; ph.G[q]=clip((xy/sw-mx*my+.02)/(xx/sw-mx*mx+.02),.4,1.9); ph.A[q]=my-ph.G[q]*mx; } ph.G[3]=ph.G[2];
      for (let q=0;q<Q;q++){ const a=[]; for (const {b,w,c,d} of L){ if (w<.4) continue; const m=M.h[b].m; for (let i=q%3;i<c.n;i+=5) a.push(Math.abs(c.f[i*Q+q]-ph.A[q]-ph.G[q]*m[c.id[i]*Q+q]-(r?d[q]:0))); } if (a.length>60) ph.tau[q]=clip(1.48*median(a),.5*O.tau[q],2*O.tau[q]); }
      const pts=E.flatMap((e,i)=>R[i]?[{p:[1,...pos(...e.t.c)],x:R[i].ax[R[i].b],y:R[i].ay[R[i].b],w:R[i].w}]:[]), plane=k=>{ let c=[0,0,0], u=pts.map(z=>z.w); for (let n=0;n<4;n++){ const A=[[2,0,0],[0,8,0],[0,0,8]], b=[0,0,0]; pts.forEach((z,i)=>{ for (let a=0;a<3;a++){ b[a]+=u[i]*z.p[a]*z[k]; for (let s=0;s<3;s++) A[a][s]+=u[i]*z.p[a]*z.p[s]; } }); c=solve3(A,b)||c; u=pts.map(z=>z.w/(1+((sum(z.p.map((v,a)=>v*c[a]))-z[k])/2)**2)); } return p=>bound(c[0]+c[1]*p[0]+c[2]*p[1]); }, fx=plane('x'), fy=plane('y');
      for (const e of E){ const p=pos(...e.t.c); e.x=fx(p); e.y=fy(p); } }
    const haze=R.map(()=>new Uint8Array(SETUPS.length));      // der Schleier, mit dem jede Lesung am besten passt (nur der teuer bezahlte ohne Anschlag)
    return {ph,M,R,tiles,haze,V:R.map((x,n)=>{ if (!x) return null; const s=new Float64Array(SETUPS.length).fill(-1e9); for (let i=0;i<G;i++){ const k=GUESS[i][2]; if (x.v[i]>s[k]){ s[k]=x.v[i]; haze[n][k]=x.haze[i]; } } const top=Math.max(...s); return s.map(v=>Math.max(-60,v-top)); })};
  }
  return {see,chart,view,ALL,O,N,Q,X,Y,TURNS,BACK,GUESS,RANGE};
})();
// ---- Genauer hinsehen: Ist das Raster gefunden, wird jede Landschaft noch einmal in Ruhe beurteilt. Fünf Zeugen, die auf verschiedene Weise irren:
// Netz: die Seitennetze, gemittelt über sieben Blicke auf leicht verschobene Messpunkte (gedreht, weiter außen, breiter). Das darf nichts ausmachen, und ein einzelner Ausrutscher mittelt sich weg. Anderes Licht, Weich- und Scharfzeichnen brachten nichts dazu.
// Foto: Licht, Kamera und Druck sind für alle Plättchen eines Fotos gleich. Die sicher gelesenen zeigen, wie Wald oder Fluss auf genau diesem Foto aussehen. Jedes Plättchen wird nur mit den anderen verglichen, damit sich kein Irrtum selbst bestätigt.
// Teilung: Seiten derselben Hälfte sehen einander ähnlicher als die der anderen Hälfte. Das lässt sich messen, ohne zu wissen, was sie zeigen.
// Struktur (weave) und Druck (art): siehe dort. Den Druck gibt es nur, wenn das Modell Vorlagen mitbringt (test/aufdruck.js).
// net, dots, weave, art, split, pure: Gewichte der Zeugen (split für den Kontrast der Hälften, pure für „nur eine Landschaft“), angepasst an 9 Fotos in 23 Abwandlungen und geprüft an der jeweils ausgelassenen Runde. few: Ab etwa so vielen Seiten einer Landschaft weiß das Foto, wie sie aussieht. rounds: wie oft neu gelesen und neu gelernt wird. same: Bei so vielen klar gelesenen Plättchen muss der Druck dasselbe sagen, sonst zeigt das Foto ein anders gedrucktes Spiel, und er schweigt.
const CARE={net:.45,dots:.8,weave:.25,art:.25,split:3,pure:2.3,few:6,rounds:4,same:.6};
// Wie sicher ist eine Lesung? Vorsprung laut jedem Zeugen, gedeckelt, gewichtet und addiert. Null heißt: genau an der Grenze des Modells (limit), darunter wird gefragt.
// clear: Gewichte im normalen Licht: Grundwert, Netz und Foto, Druck, Teilung und Struktur, Abzug je verdeckter Seite, wenn nur eine Landschaft gelesen wurde. dim: Gewichte, wo es glänzt oder ein Schleier liegt (ab bright): Grundwert, Netz und Foto, Teilung, Struktur, Abzüge für Glanz, Schleier, eine Landschaft; dazu eins weniger, wenn schon die erste Lesung unsicher war. Der Druck half dort nicht und zählt nur als Gegenstimme. Beides sind logistische Regressionen, geprüft an der jeweils ausgelassenen Runde.
// Immer gefragt wird, wenn zwei Zeugen dagegen sind (rough: so deutlich muss es bei der Struktur sein); wenn einer dagegen ist und schon die erste Lesung unsicher war (early); wenn Netz, Foto und Druck zusammen weniger als least aufbringen; und bei einer einzigen Landschaft, wenn Seiten verdeckt sind und Teilung oder Struktur widersprechen: Die zweite Hälfte kann unter der Scheibe liegen.
// Am Tisch gelernt spricht das mitgelieferte Grundmodell mit: Läse es etwas anderes, wird immer gefragt, denn das Gelernte könnte verdorben sein.
const TRUST={clear:[-1.05,1.45,1.1,2,1.6],dim:[-1.58,1.25,.25,1.2,2,1.5,1.25],bright:.5,rough:2.5,early:.25,least:1.5};
const PEEKS=[[-4],[-2],[2],[4],[0,.72,.97],[0,.6,.94,1.1]].map(([turn,from=.6,to=.94,wide=1])=>{ const U=[], V=[]; for (let e=0;e<6;e++) for (let i=0;i<ROWS;i++) for (let j=0;j<COLS;j++){ const h=from+(to-from)*i/(ROWS-1), x=h*.866, y=(-.86+1.72*j/(COLS-1))*wide*h*.5, a=e*Math.PI/3+turn*Math.PI/180; U.push(Math.round((x*Math.cos(a)-y*Math.sin(a))*S)); V.push(Math.round((x*Math.sin(a)+y*Math.cos(a))*S)); } return [Int32Array.from(U),Int32Array.from(V)]; });
const below=(v,cap)=>{ const m=Math.max(...v); return v.map(x=>Math.max(-cap,x-m)); }, setups=l=>SIDES.map(s=>{ let a=0; for (let e=0;e<6;e++) if (l[e]) a+=l[e][s[e]]; return a; });      // Rückstand auf die beste Landschaft einer Seite, gedeckelt; dann die Summe je Möglichkeit
const chance=v=>{ const m=Math.max(...v), w=v.map(x=>Math.exp(x-m)), z=sum(w); return w.map(x=>x/z); }, lead=(v,b)=>{ let r=-1e9; for (let i=0;i<v.length;i++) if (i!==b&&v[i]>r) r=v[i]; return v[b]-r; };
const HALVES=[0,1,2].map(r=>[0,1,2,3,4,5].flatMap(i=>[0,1,2,3,4,5].slice(i+1).map(j=>[i,j,+((i-r+6)%6<3===(j-r+6)%6<3)]))), PLAIN=[1,2,3,6,7,8,11,12,13];       // PLAIN: die mittleren Farbwerte einer Seite
function contrast(f,sd){                                 // je Teilung: Unterschied zwischen den Hälften, gemessen am Unterschied innerhalb
  const far=(a,b)=>Math.sqrt(mean(PLAIN.map(k=>((a[k]-b[k])/sd[k])**2))); return HALVES.map(P=>{ const s=[0,0], n=[0,0]; for (const [i,j,same] of P) if (f[i]&&f[j]){ s[same]+=far(f[i],f[j]); n[same]++; } return Math.min(3,s[0]/(n[0]||1)/(s[1]/(n[1]||1)+.3)); });
}
// Farbwürfel (zwei Farbtöne, Helligkeit): jeder Farbpunkt verteilt sich weich auf die acht nächsten Zellen
const CUBE=[[1.3,.05,52],[1.3,.05,52],[2.8,.1,32]], CELLS=CUBE[0][2]*CUBE[1][2]*CUBE[2][2];
function heap(l,g){ const m=new Map(); for (const p of l){ const f=color(p,g).map((v,k)=>clip((v+CUBE[k][0])/CUBE[k][1],0,CUBE[k][2]-1.001)), c=f.map(Math.floor), d=f.map((v,k)=>v-c[k]);
  for (let k=0;k<8;k++){ const [a,b,z]=[k&1,k>>1&1,k>>2], w=(a?d[0]:1-d[0])*(b?d[1]:1-d[1])*(z?d[2]:1-d[2]), j=((c[0]+a)*CUBE[1][2]+c[1]+b)*CUBE[2][2]+c[2]+z; if (w>0) m.set(j,(m.get(j)||0)+w); } } return {j:Int32Array.from(m.keys()),w:Float64Array.from(m.values()),n:l.length}; }
const pour=(to,h,sign=1)=>{ for (let q=0;q<h.j.length;q++) to[h.j[q]]+=sign*h.w[q]; };
const cubes=({s:{p,ok},x,y},o)=>[0,1,2,3,4,5].map(e=>{ const l=[]; for (let i=e*N1;i<(e+1)*N1;i++) if (ok[i]) l.push(p.subarray(i*3,i*3+3)); return heap(l,gain(o,x,y)); });
function mates(H,Q){                                      // Q: je Plättchen, wie wahrscheinlich jede Seite welche Landschaft ist. Summen über alle Plättchen, für das eigene Urteil wird jedes herausgerechnet
  const D=[0,1,2,3,4].map(()=>new Float64Array(CELLS)), many=new Float64Array(5), n=new Float64Array(5), put=(i,sign)=>{ for (let e=0;e<6;e++){ const h=H[i][e]; if (h.n) for (let c=0;c<5;c++){ const w=Q[i][e*5+c]*sign; if (!w) continue; many[c]+=w*h.n; n[c]+=w; pour(D[c],h,w); } } }; for (let i=0;i<H.length;i++) put(i,1);
  return H.map((l,i)=>{ put(i,-1); const all=sum([...many]), know=[...n].map(v=>Math.max(0,v)/(Math.max(0,v)+CARE.few));      // von einer Landschaft, die das Foto kaum zeigt, weiß es auch nichts: dann schweigt dieser Zeuge
    const v=setups(l.map(h=>{ if (h.n<4) return null; const l=[0,0,0,0,0]; for (let q=0;q<h.j.length;q++){ const j=h.j[q]; let b=.5; for (let c=0;c<5;c++) b+=Math.max(0,D[c][j]); b*=30/(all+200); for (let c=0;c<5;c++) l[c]+=h.w[q]/h.n*Math.log((Math.max(0,D[c][j])+b)/(Math.max(0,many[c])+30)); } return below(l,3).map((v,c)=>v*know[c]*Math.min(1,h.n/16)); })); put(i,1); return v; });
}
// ---- Licht, zweiter Anlauf: Ist das Raster gefunden, wird das Licht noch einmal genauer bestimmt, mit vier Dingen, die der schnelle erste Anlauf nicht kennt.
// 1. Der Aufdruck nennt das Tier ohne Farbe. Jede klar bedruckte Scheibe ist damit eine Farbtafel: So muss sie auf jedem Foto aussehen. (Nicht, wenn aus ihr ein Schatten herausgerechnet wurde: Die Seiten daneben sind noch dunkel.)
// 2. Sättigung: Manche Handys machen Farben kräftiger. Das ist kein Lichtstich, verschiebt aber alle Farbtöne nach außen.
// 3. Örtliches Licht: Schatten und Lichtkegel haben Ränder, ein gleichmäßiger Verlauf über das Brett fängt sie nicht ein. Je Plättchen eine eigene Helligkeit; Nachbarn haben meist dieselbe, dürfen aber springen (ein Sprung kostet immer gleich viel).
// 4. Farbverlauf: Fenster links, Lampe rechts. Ohne ihn wurde bei Mischlicht auf der einen Seite des Bretts Prärie zu Feuchtgebiet.
// from, to, step: probierte Helligkeiten je Plättchen; cap, disc, near, reach, far: was eine unpassende Farbe, eine Scheibe, ein Sprung zum Nachbarn und ein Abstand vom Mittel kosten; tile, wood: Gewicht von Seiten und Scheiben beim gemeinsamen Licht; sd: übliche Streuung der elf Werte
const SHADE={from:-.9,to:1.2,step:.1,land:.4,cap:2,disc:1,near:2.5,reach:.35,far:1,turns:20,loops:2,tile:.33,sd:[.15,.35,.8,.3,.3,.12,.12,.15,.15,.25,.25],wood:.6};
function daylight({B,L,list},G){
  const E=[0,1,2,3,4,5], seen=list.map(x=>{ const m=MIDS(x.t.s), d=x.d&&!x.d.lit&&x.p[0]<.5?x.d.r.m:null, art=d?x.v||motif.see(B,x.d.r):[], who=art.indexOf(Math.max(...art)), clear=!!d&&art[who]>=CLEAR[0]&&art[who]-Math.max(...art.filter((_,j)=>j!==who))>=CLEAR[1]; return {m,d,who:clear?who:-1,x:x.t.x,y:x.t.y}; });
  const mu=Float64Array.from(G.flatMap(m=>m[0])), sd=Float64Array.from(G.flatMap(m=>m[1])), ln=sd.map(Math.log), f=new Float64Array(3), T=new Float64Array(30);
  const see=(p,g)=>{ const r=rise(p[0],p[1],p[2],L.o.red)*g[0]+3, q=p[1]*g[1]+3, b=p[2]*g[2]+3, l=(r+q+b)/3, c=g[3]; f[0]=(r-q)/l*c; f[1]=((r+q)/2-b)/l*c; f[2]=Math.log(l/255); }, fits=c=>{ let s=0; for (let i=0,k=c*3;i<3;i++,k++){ const d=(f[i]-mu[k])/sd[k]; s-=Math.min(9,.5*d*d)+ln[k]; } return s; };
  const landOf=(t,g)=>{ let any=false; for (let e=0;e<6;e++) if (t.m[e]){ any=true; see(t.m[e],g); for (let c=0;c<5;c++) T[e*5+c]=fits(c); } if (!any) return 0; let top=-1e9; for (const S of SIDES){ let v=S[0]===S[1]&&S[1]===S[2]&&S[2]===S[3]?.6:0; for (let e=0;e<6;e++) if (t.m[e]) v+=T[e*5+S[e]]; if (v>top) top=v; } return top; };
  const discOf=(t,g)=>{ if (!t.d) return 0; see(t.d,g); if (t.who>=0) return Math.max(-14,fits(5+t.who)); let top=-9; for (let c=5;c<10;c++) top=Math.max(top,fits(c)); return top; };
  const D=[]; for (let v=SHADE.from;v<=SHADE.to+1e-9;v+=SHADE.step) D.push(v); const N=D.length, at=new Map(list.map((x,i)=>[x.k,i])), near=list.map(x=>DIRS.map(([q,r])=>at.get(key(x.c[0]+q,x.c[1]+r))).filter(i=>i!==undefined)), pair=D.map(a=>D.map(b=>SHADE.near*Math.min(1,Math.abs(a-b)/SHADE.reach)));
  const lit=(o,t,e,wood)=>{ const v=o[2]+o[3]*t.x+o[4]*t.y+e; return [Math.exp(v+o[0]+o[7]*t.x+o[8]*t.y),Math.exp(v),Math.exp(v+o[1]+o[9]*t.x+o[10]*t.y),Math.exp(o[wood?6:5])]; };
  const field=o=>{ const cost=seen.map(t=>{ const land=D.map(e=>-SHADE.land*landOf(t,lit(o,t,e))), disc=D.map(e=>-SHADE.disc*discOf(t,lit(o,t,e,1))), a=Math.min(...land), b=Math.min(...disc); return D.map((e,i)=>Math.min(SHADE.cap,land[i]-a)+Math.min(8,disc[i]-b)+SHADE.far*Math.abs(e)); });
    let msg=near.map(n=>n.map(()=>new Float64Array(N)));
    for (let t=0;t<SHADE.turns;t++) msg=near.map((n,i)=>n.map((j,k)=>{ const h=new Float64Array(N), o=new Float64Array(N); for (let a=0;a<N;a++){ h[a]=cost[j][a]; near[j].forEach((u,q)=>{ if (u!==i) h[a]+=msg[j][q][a]; }); } let low=1e9; for (let a=0;a<N;a++){ let m=1e9; for (let b=0;b<N;b++){ const v=h[b]+pair[a][b]; if (v<m) m=v; } o[a]=m; if (m<low) low=m; } for (let a=0;a<N;a++) o[a]=.5*(o[a]-low)+.5*msg[i][k][a]; return o; }));
    return seen.map((_,i)=>{ const v=D.map((_,a)=>cost[i][a]+msg[i].reduce((s,m)=>s+m[a],0)), low=Math.min(...v), w=v.map(a=>Math.exp(low-a)), z=sum(w); return sum(w.map((a,k)=>a*D[k]))/z; }); };
  let shade=list.map(()=>0), o=[...L.o.slice(0,5),0,0,...(L.o.hue||[0,0,0,0])];
  const many=[sum(seen.map(t=>t.m.filter(Boolean).length)),seen.filter(t=>t.d).length];      // zusammengestauchte Farbtöne passen immer besser, das wird hier verrechnet
  const score=o=>{ let s=0; seen.forEach((t,i)=>{ s+=SHADE.tile*landOf(t,lit(o,t,shade[i]))+SHADE.wood*discOf(t,lit(o,t,shade[i],1)); }); for (let i=0;i<11;i++) s-=.5*(o[i]/SHADE.sd[i])**2; return s+2*(SHADE.tile*many[0]*o[5]+SHADE.wood*many[1]*o[6]); };
  const refit=()=>{ let best=[score(o),o]; for (const a of [-.15,0,.15]) for (const b of [-.5,-.25,0,.25,.5,.75]) for (const c of [-.35,0]){ const p=[a,b,o[2],o[3],o[4],c,c,...o.slice(7)], v=score(p); if (v>best[0]) best=[v,p]; }
    for (const f of [.5,.25,.12,.06]) for (let t=0;t<6;t++){ let any=false; for (let i=0;i<11;i++) for (const d of [-1,1]){ const p=best[1].slice(); p[i]+=d*f*[.2,.3,.4,.3,.3,.3,.3,.2,.2,.3,.3][i]; const v=score(p); if (v>best[0]+1e-9){ best=[v,p]; any=true; } } if (!any) break; } o=best[1]; };
  for (let r=0;r<SHADE.loops;r++){ refit(); shade=field(o); }
  const out=o.slice(0,5); out.chroma=Math.exp(o[5]); out.hue=o.slice(7); out.shade=shade; out.at=seen; return out;
}
// ---- Jedes Plättchen einzeln ausrichten: Von Hand gelegt liegen sie nie genau im Raster, zwischen manchen ist Luft. Gesucht wird die kleine Verschiebung und Drehung, bei der alle sechs Kanten am besten auf Fugen und Farbwechseln liegen.
// far, turn: so weit und so viele Grad höchstens; stiff, twist: Kosten je Abstand von der Ruhelage und je Grad²; gain: Darunter lohnt die Verschiebung nicht
const SEAT={far:.26,turn:6,stiff:.6,twist:.002,gain:.03};
function seams({w,h,d,on}){                       // wie evidence(), aber auf dem schon entzerrten Brett und nur nahe an Kanten
  const s=S, n=w*h, along=[-.27,-.18,-.09,0,.09,.18,.27], maps=TURN.map(([nx,ny])=>{ const off=Int32Array.from(along,t=>Math.round(t*s*nx)*w+Math.round(-t*s*ny)), mid=new Float32Array(n*3), ok=new Uint8Array(n), pad=Math.ceil(.3*s)+2, out=new Float32Array(n);
    for (let y=pad;y<h-pad;y++) for (let x=pad,i=y*w+pad;x<w-pad;x++,i++){ let r=0,g=0,b=0,c=0; for (let o=0;o<7;o++){ const k=i+off[o]; if (!on[k]) continue; r+=d[k*3]; g+=d[k*3+1]; b+=d[k*3+2]; c++; } if (c>4){ ok[i]=1; mid[i*3]=r/c; mid[i*3+1]=g/c; mid[i*3+2]=b/c; } }
    const steps=[.08,.14].map(v=>Math.round(v*s*ny)*w+Math.round(v*s*nx)), wide=pad+Math.ceil(.15*s);
    for (let y=wide;y<h-wide;y++) for (let x=wide,i=y*w+wide;x<w-wide;x++,i++){ if (!ok[i]) continue; let step=0, dark=1e9; for (const o of steps){ if (!ok[i-o]||!ok[i+o]) continue; const a=(i-o)*3, z=(i+o)*3, la=mid[a]+mid[a+1]+mid[a+2], lz=mid[z]+mid[z+1]+mid[z+2]; step+=Math.hypot(mid[a]-mid[z],mid[a+1]-mid[z+1],mid[a+2]-mid[z+2])/(Math.min(la,lz)/3+45)/2; dark=Math.min(dark,la,lz); }
      const c=mid[i*3]+mid[i*3+1]+mid[i*3+2]; out[i]=Math.min(.8,step)+(dark<1e9&&dark>c?Math.min(.8,2.5*Math.log((dark+40)/(c+40))):0); } return out; });
  return maps;
}
function seats({B,list},tell){
  const maps=seams(B), {w,h}=B, at=new Map(list.map((x,i)=>[x.k,i])), round=home=>list.map((x,n)=>{ const [hx,hy]=home[n]; const [cx,cy]=pos(...x.c);
    const score=(dx,dy,a)=>{ const t=a*Math.PI/180, ca=Math.cos(t), sa=Math.sin(t); let s=0, n=0; for (let e=0;e<6;e++){ const w0=e*Math.PI/3, ux=Math.cos(w0)*.866, uy=Math.sin(w0)*.866, k=e%3, tx=-Math.sin(w0), ty=Math.cos(w0); for (const q of [-.3,-.1,.1,.3]){ const px=ux+q*tx, py=uy+q*ty, X=cx+dx+px*ca-py*sa, Y=cy+dy+px*sa+py*ca, i=Math.floor((X-B.x0)*S), j=Math.floor((Y-B.y0)*S); if (i>=0&&j>=0&&i<w&&j<h){ s+=maps[k][j*w+i]; n++; } } } return (n>11?s/n:0)-SEAT.stiff*Math.hypot(dx-hx,dy-hy)-SEAT.twist*a*a; };
    const zero=score(0,0,0); let best=[zero,0,0,0]; for (let dx=-SEAT.far;dx<=SEAT.far+.001;dx+=.052) for (let dy=-SEAT.far;dy<=SEAT.far+.001;dy+=.052){ if (Math.hypot(dx,dy)>SEAT.far+.01) continue; for (let a=-SEAT.turn;a<=SEAT.turn;a+=2){ const v=score(dx,dy,a); if (v>best[0]) best=[v,dx,dy,a]; } }
    for (const f of [.026,.013]) for (let t=0;t<3;t++){ const [,x0,y0,a0]=best; for (const [i,j,k] of [[f,0,0],[-f,0,0],[0,f,0],[0,-f,0],[0,0,f*40],[0,0,-f*40]]){ const v=score(x0+i,y0+j,a0+k); if (v>best[0]) best=[v,x0+i,y0+j,a0+k]; } }
    return best[0]>zero+SEAT.gain?{dx:best[1],dy:best[2],a:best[3],v:best[0],zero}:{dx:0,dy:0,a:0,v:best[0],zero}; });
  // zweiter Durchgang: Verschoben sind oft ganze Gegenden (das Brett ist etwas gewölbt oder verrutscht). Darum gilt dann als Ruhelage, wohin auch die Nachbarn verschoben sind
  tell?.(.4); const one=round(list.map(()=>[0,0])); tell?.(.7); return round(list.map(x=>{ const l=DIRS.map(([q,r])=>one[at.get(key(x.c[0]+q,x.c[1]+r))]).filter(Boolean); return l.length?[sum(l.map(s=>s.dx))/(l.length+1),sum(l.map(s=>s.dy))/(l.length+1)]:[0,0]; })); }
// ---- Schleier: Eine Spiegelung legt weißes Licht über alles, auch über das Dunkelste. In jedem Seitenfeld gibt es Dunkles (Fuge, Umriss, Schatten im Druck). Ist selbst das deutlich heller als sonst auf diesem Foto, wird der Überschuss abgezogen.
// part: welcher Anteil der Punkte als „das Dunkelste“ gilt; from, times: so viel heller als üblich muss es sein; most: mehr wird nie abgezogen
const HAZE={part:.05,from:35,times:1.6,most:170};
const DEEP=[0,1,2,3,4,5].map(e=>{ const l=[]; for (let h=.58;h<=1.03;h+=.045) for (let j=-9;j<=9;j++){ const x=h*.866, y=j/9*h*.5, a=e*Math.PI/3; l.push([Math.round((x*Math.cos(a)-y*Math.sin(a))*S),Math.round((x*Math.sin(a)+y*Math.cos(a))*S)]); } return l; });
function veils({B,list},cov,seat){
  const raw=list.map((x,i)=>{ const [u,v]=pos(...x.c), [ci,cj]=B.at(u+(seat?.[i].dx||0),v+(seat?.[i].dy||0)), near=cov.filter(d=>Math.hypot(d[0]-u,d[1]-v)<1.7).map(d=>[(d[0]-B.x0)*S,(d[1]-B.y0)*S,(d[2]*S)**2]);
    return DEEP.map(l=>{ const m=[]; for (const [a,b] of l){ const i=ci+a, j=cj+b, k=j*B.w+i; if (i<0||j<0||i>=B.w||j>=B.h||!B.on[k]||near.some(d=>(d[0]-i)**2+(d[1]-j)**2<d[2])) continue; m.push(Math.min(B.d[k*3],B.d[k*3+1],B.d[k*3+2])); } return m.length<30?null:m.sort((a,b)=>a-b)[Math.floor(m.length*HAZE.part)]; }); });
  const all=raw.flat().filter(v=>v!==null).sort((a,b)=>a-b), base=all[all.length>>1]||0, free=Math.max(base*HAZE.times,base+HAZE.from);
  return raw.map(l=>l.map(v=>v===null?0:Math.min(HAZE.most,Math.max(0,v-free))));
}
const unveil=(s,v)=>{ if (v?.some(a=>a>0)) for (let e=0;e<6;e++) if (v[e]) for (let i=e*N1*3;i<(e+1)*N1*3;i++) s.p[i]=clip((s.p[i]-v[e])*255/(255-v[e]),0,255); return s; };
// ---- Struktur: Wald ist körnig, Berge haben Grate, Prärie ist glatt. Das hängt weder am Licht noch an der Farbe. Je Seite ein feines Gitter; verglichen wird wieder nur mit den anderen Plättchen desselben Fotos.
// few: ab etwa so vielen Seiten einer Landschaft zählt der Vergleich ganz; rare: Zeigt das übrige Foto von einer Landschaft weniger Seiten, sagt der Vergleich über sie fast nichts. Ihr Abstand wird dann erst nach dem Vergleichen gedämpft, sonst bekäme die fehlende Landschaft immer die beste Note, und die App fragte fast überall nach; shrink: Dämpfung der Zusammenhänge zwischen den Merkmalen
const WEAVE={rows:9,cols:15,few:5,rare:4,shrink:.35};
const FINE=[0,1,2,3,4,5].map(e=>{ const l=[]; for (let i=0;i<WEAVE.rows;i++) for (let j=0;j<WEAVE.cols;j++){ const h=.57+.38*i/(WEAVE.rows-1), x=h*.866, y=(-.92+1.84*j/(WEAVE.cols-1))*h*.5, a=e*Math.PI/3; l.push([x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]); } return l; });
function weave({B,L,list},cov,seat,veil){                     // je Seite: Unruhe der Helligkeit und der Farbe auf drei Weiten, Streuung und Schiefe
  const n=WEAVE.rows*WEAVE.cols, W=WEAVE.cols; return list.map((x,i)=>{ const [u,v]=pos(...x.c), s=seat?.[i]||{dx:0,dy:0,a:0}, w=(s.a||0)*Math.PI/180, C=Math.cos(w), D=Math.sin(w), near=cov.filter(d=>Math.hypot(d[0]-u,d[1]-v)<1.7), g=gain(L.o,x.t.x,x.t.y);
    return FINE.map((l,e)=>{ const F=[new Float64Array(n),new Float64Array(n),new Float64Array(n)], ok=new Uint8Array(n); let m=0; const back=veil?.[i]?.[e]||0;
      l.forEach(([a,b],k)=>{ const X=u+s.dx+a*C-b*D, Y=v+s.dy+a*D+b*C, i=Math.floor((X-B.x0)*S), j=Math.floor((Y-B.y0)*S), q=j*B.w+i; if (i<0||j<0||i>=B.w||j>=B.h||!B.on[q]||near.some(d=>(d[0]-X)**2+(d[1]-Y)**2<d[2]*d[2])) return; const f=color([0,1,2].map(c=>back?clip((B.d[q*3+c]-back)*255/(255-back),0,255):B.d[q*3+c]),g); ok[k]=1; m++; for (let c=0;c<3;c++) F[c][k]=f[c]; });
      if (m<n*.3) return null; const o=[]; const step=(c,a,b)=>{ let s=0, z=0; for (let i=0;i+a<WEAVE.rows;i++) for (let j=0;j+b<W;j++){ const k=i*W+j, q=k+a*W+b; if (ok[k]&&ok[q]){ s+=Math.min(.6,Math.abs(F[c][k]-F[c][q])); z++; } } return z>8?Math.log(s/z+.01):null; };
      for (const [c,a,b] of [[2,0,1],[2,1,0],[2,0,3],[2,3,0],[1,0,1],[1,0,3],[0,0,3]]) o.push(step(c,a,b)); const h=[]; for (let k=0;k<n;k++) if (ok[k]) h.push(F[2][k]); h.sort((a,b)=>a-b); const q=p=>h[Math.min(h.length-1,Math.floor(p*h.length))]; o.push(q(.9)-q(.5),q(.5)-q(.1)); return o.some(v=>v===null)?null:o; }); });
}
function woven(F,Q){                                     // Gaußsches Urteil je Seite aus den anderen Plättchen, Streuung über alle Landschaften gemeinsam
  const K=F.flat().find(Boolean)?.length; if (!K) return F.map(()=>new Float64Array(65)); const E=[0,1,2,3,4,5]; return F.map((own,i)=>{ const n=[0,0,0,0,0], mu=n.map(()=>new Float64Array(K)), all=new Float64Array(K); let N=0; F.forEach((t,j)=>{ if (j!==i) t.forEach((f,e)=>{ if (!f) return; for (let c=0;c<5;c++){ const w=Q[j][e*5+c]; n[c]+=w; for (let k=0;k<K;k++) mu[c][k]+=w*f[k]; } N++; for (let k=0;k<K;k++) all[k]+=f[k]; }); }); for (let c=0;c<5;c++) for (let k=0;k<K;k++) mu[c][k]=(mu[c][k]+2*all[k]/N)/(n[c]+2);
    const V=Array.from({length:K},()=>new Float64Array(K)); let z=1e-6; F.forEach((t,j)=>{ if (j!==i) t.forEach((f,e)=>{ if (f) for (let c=0;c<5;c++){ const w=Q[j][e*5+c]; if (w<.02) continue; z+=w; for (let a=0;a<K;a++){ const da=(f[a]-mu[c][a])*w; for (let b=0;b<=a;b++) V[a][b]+=da*(f[b]-mu[c][b]); } } }); }); for (let a=0;a<K;a++) for (let b=0;b<=a;b++) V[a][b]=V[b][a]=V[a][b]/z*(a===b?1:1-WEAVE.shrink); for (let a=0;a<K;a++) V[a][a]+=.004;
    const inv=inverse(V), part=n.map(v=>v/(v+WEAVE.few)), rare=n.some(v=>v<WEAVE.rare); return setups(own.map(f=>{ if (!f) return null; const l=mu.map((m,c)=>{ let s=0; for (let a=0;a<K;a++) for (let b=0;b<K;b++) s+=(f[a]-m[a])*inv[a][b]*(f[b]-m[b]); return rare?-.5*s:-.5*s*n[c]/(n[c]+WEAVE.few); }); return rare?below(l,4).map((v,c)=>v*part[c]):below(l,4); })); });
}
function inverse(M){ const n=M.length, A=M.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>+(i===j))]); for (let c=0;c<n;c++){ let p=c; for (let i=c+1;i<n;i++) if (Math.abs(A[i][c])>Math.abs(A[p][c])) p=i; [A[c],A[p]]=[A[p],A[c]]; const d=A[c][c]; for (let j=c;j<2*n;j++) A[c][j]/=d; for (let i=0;i<n;i++) if (i!==c){ const f=A[i][c]; if (f) for (let j=c;j<2*n;j++) A[i][j]-=f*A[c][j]; } } return A.map(r=>r.slice(n)); }
function paper(M,{B,L,list},cov,rest,tell){              // der Aufdruck als Zeuge; null, wenn er zu diesem Foto nichts taugt
  const see=art.see(B,list.map(x=>{ const [px,py]=pos(...x.c), [i,j]=B.at(px,py); return {c:x.c,i,j,g:gain(L.o,x.t.x,x.t.y),cov:cov.map(r=>[r[0]-px,r[1]-py,r[2]]).filter(c=>Math.hypot(c[0],c[1])<1.7)}; }),M.print,null,tell), V=see?.V; if (!V) return null; V.haze=see.haze;
  let yes=0, all=0; rest.forEach((z,i)=>{ const v=V[i], b=z.indexOf(Math.max(...z)); if (!v||lead(z,b)<2) return; all++; if (v[b]===0) yes++; }); return all>4&&yes>=all*CARE.same?V:null;
}
function careful(M,{B,L,list},tell=()=>{}){                // setzt best, land und good[0] jedes Plättchens neu; tell meldet den Fortschritt (0 bis 1)
  const cov=lids(L.sure,L.bias), nets=[M.side,M.base].filter(Boolean), E=[0,1,2,3,4,5]; L.first=L.o;
  // Erst alles, was am Foto stört, je Plättchen herausrechnen: schief gelegt, Schleier einer Spiegelung, Farbe und Verlauf des Lichts, Schatten, übergelaufenes Rot. L.first und x.raw behalten den alten Stand: für die Fotohinweise und für das Lernen, denn die gelernten Netze lesen auch im ersten Anlauf
  const seat=seats({B,list},f=>tell(.3*f)), veil=veils({B,list},cov,seat), look=(x,i,p)=>unveil(sides(B,x.c,cov,p,seat[i]),veil[i]); list.forEach((x,i)=>{ x.raw=x.t; x.t={...x.t,s:look(x,i)}; });
  L.o=daylight({B,L,list},M.gauss); const red=redder(list,L.o,M.gauss); tell(.38); L.o.red=red; L.o=daylight({B,L,list},M.gauss); L.o.red=red; tell(.46); for (const x of list){ const g=gain(L.o,x.t.x,x.t.y); x.t.f=E.map(e=>sideFeat(x.t.s,e,g)); x.t.n=x.t.f.filter(Boolean).length; }
  const seen=list.map((x,i)=>{ const g=gain(L.o,x.t.x,x.t.y), F=[x.t.f,...PEEKS.map(p=>{ const s=look(x,i,p); return E.map(e=>sideFeat(s,e,g)); })], mix=(e,f)=>{ const l=F.map(v=>v[e]).filter(Boolean); if (l.length<2) return null; const v=l.map(f); return v[0].map((_,i)=>mean(v.map(a=>a[i]))); };
    return {gap:contrast(E.map(e=>mix(e,v=>v)),M.side[0].sd),net:nets.map(N=>setups(E.map(e=>{ const l=mix(e,v=>vote(N,v)); return l&&below(l.slice(0,5),5); })))}; }); tell(.5);
  const H=list.map(x=>cubes(x.t,L.o)), line=seen.map(s=>SETUPS.map(([a,b,r])=>a===b?CARE.pure:CARE.split*s.gap[r%3])), base=seen.map((s,i)=>line[i].map((v,k)=>v+CARE.net*mean(s.net.map(n=>n[k])))), A=M.print?paper(M,{B,L,list},cov,base,f=>tell(.5+.42*f)):null, rest=base.map((z,i)=>A?.[i]?z.map((v,s)=>v+CARE.art*A[i][s]):z);
  let Z=rest, W; const post=()=>Z.map((z,i)=>{ const q=new Float64Array(30); chance(z).forEach((w,s)=>{ if (w>1e-3) for (const e of E) q[e*5+SIDES[s][e]]+=w*list[i].own; }); return q; });
  for (let r=0;r<CARE.rounds;r++){ W=mates(H,post()); Z=rest.map((z,i)=>z.map((v,s)=>v+CARE.dots*W[i][s])); tell(.92+.01*(r+1)); }      // lesen, daraus die Farben des Fotos lernen, neu lesen
  // Liegt nach dem Druck auf der führenden Lesung ein Schleier, muss er auch vor dem Vergleich der Struktur weg: Weißes Licht dämpft die Körnung, und blasser Wald sieht dann so ruhig aus wie Gebirge. Wer so gelesen wurde, gilt unten auch als Plättchen im Schleier (fog)
  const haze=Z.map((z,i)=>A?.haze[i][z.indexOf(Math.max(...z))]||0), T=woven(weave({B,L,list},cov,seat,veil.map((v,i)=>v.map(a=>Math.max(a,haze[i])))),post()); Z=Z.map((z,i)=>z.map((v,s)=>v+CARE.weave*T[i][s]));
  // Eine Spiegelung hört nicht an der Plättchenkante auf, darum zählen überstrahlte Nachbarn halb mit
  const hot=new Map(list.map(x=>[x.k,x.hot])), glare=list.map(x=>Math.min(1,3*Math.max(x.hot,...DIRS.map(([q,r])=>(hot.get(key(x.c[0]+q,x.c[1]+r))||0)/2)))), limit=(M.limit||[.9])[0], cap=(v,m=2)=>m*Math.tanh(v/m), {clear:c,dim:d}=TRUST;
  list.forEach((x,i)=>{ const z=Z[i], b=z.indexOf(Math.max(...z)), nets=seen[i].net.map(n=>CARE.net*lead(n,b)), net=mean(nets), photo=CARE.dots*lead(W[i],b), half=lead(line[i],b), print=A?.[i]?CARE.art*lead(A[i],b):0, grain=CARE.weave*lead(T[i],b), fog=Math.min(1,Math.max(A?.haze[i][b]||0,...veil[i])/60), hid=6-x.t.n, one=+(SETUPS[b][0]===SETUPS[b][1]), was=x.good[0], early=was<TRUST.early;
    const both=cap(net)+cap(photo), ink=Math.max(-3,cap(print,3)), against=[nets[0],photo,print,grain+TRUST.rough].filter(v=>v<=0).length, dull=Math.max(glare[i],fog)<TRUST.bright;
    const sure=dull?c[0]+c[1]*both+c[2]*ink+c[3]*(cap(half)+Math.max(-1,cap(grain,1.5)))-c[4]*one*hid:d[0]+d[1]*both+d[2]*cap(half)+(grain>0?cap(d[3]*grain):Math.max(-4,d[3]*grain))-d[4]*glare[i]-d[5]*fog-d[6]*one-early;
    const doubt=against>1||against&&early||nets[1]<=0||both+ink<TRUST.least||one&&hid&&(half<-.3||grain<-.8);
    x.best=b; x.land=chance(z.map(v=>v*.4)).map((v,s)=>[v,s]).sort((a,b)=>b[0]-a[0]).slice(0,3); x.good[0]=Math.min(1/(1+Math.exp(-sure)*(1/limit-1)),doubt?.5:1); x.old=null; });
  tell(1);
}
// ---- Scheibe oder nur Aufdruck? Zwei Formen, die einander ausschließen und beide nichts über Tierfarben wissen müssen (danach fragt erst alien, weiter unten).
// Holzscheibe: ein Kreis aus einer Farbe, die sich höchstens gleichmäßig ändert (Licht, Spiegelung: eine schiefe Ebene je Farbkanal), und ringsum hört diese Farbe auf. Aufgedrucktes Tier und Maserung sind Ausreißer.
// Drucksymbole: Auf jedem Plättchen sind ein, zwei oder drei kleine Kreise an festen Stellen aufgedruckt. Sind sie zu sehen, liegt keine Scheibe darauf.
const calm=B=>{ const {w,h}=B; let s=B.d; const q=new Uint16Array(w*h*3); for (let t=0;t<2;t++){ const o=new Uint8Array(w*h*3);      // zweimal 3x3 gemittelt: Rauschen und Maserung weg, Kanten bleiben
    for (let y=0,k=0;y<h;y++) for (let x=0;x<w;x++,k+=3){ const a=x?k-3:k, b=x<w-1?k+3:k; q[k]=s[a]+s[k]+s[b]; q[k+1]=s[a+1]+s[k+1]+s[b+1]; q[k+2]=s[a+2]+s[k+2]+s[b+2]; }
    for (let y=0,k=0;y<h;y++){ const u=y?-w*3:0, v=y<h-1?w*3:0; for (let x=0;x<w*3;x++,k++) o[k]=(q[k+u]+q[k]+q[k+v]+4)/9; } s=o; } return {...B,d:s}; };
const turnRing=(f,n,z=0)=>Array.from({length:n},(_,i)=>{ const a=(i+z)/n*2*Math.PI; return [f*Math.cos(a),f*Math.sin(a)]; }), RIMS=24, WOOD=[...turnRing(.9,RIMS),...turnRing(.76,RIMS),...turnRing(.55,16,.5),...turnRing(1.17,RIMS),...turnRing(1.3,RIMS)], WN=RIMS*2, WH=WN+16, WX=Float64Array.from(WOOD,p=>p[0]), WY=Float64Array.from(WOOD,p=>p[1]);
const SIZES=[.46,.5,.54].map(r=>({r,U:Int32Array.from(WOOD,p=>Math.round(p[0]*r*S)),V:Int32Array.from(WOOD,p=>Math.round(p[1]*r*S))}));
const WK=new Int32Array(WOOD.length), WR=new Int32Array(WN), WE=new Float64Array(WN), PLANE=new Float64Array(9), OUTS=new Float64Array(RIMS);
const offPlane=(d,n)=>{ const k=WK[n], x=WX[n], y=WY[n], a=d[k]-PLANE[0]-PLANE[1]*x-PLANE[2]*y, b=d[k+1]-PLANE[3]-PLANE[4]*x-PLANE[5]*y, c=d[k+2]-PLANE[6]-PLANE[7]*x-PLANE[8]*y; return a*a+b*b+c*c; };
function wood({d,on,w,h},i,j,D,full){                     // wie gut passt eine Scheibe der Größe D genau hierher? 0 bis 1
  let c=0; for (let n=0;n<WK.length;n++){ const x=i+D.U[n], y=j+D.V[n], k=y*w+x; if (x>=0&&y>=0&&x<w&&y<h&&on[k]){ WK[n]=k*3; if (n<WN) WR[c++]=k*3; } else WK[n]=-1; } if (c<34) return full?null:-1;
  PLANE.fill(0); for (let q=0;q<3;q++) PLANE[q*3]=byte(d,WR,c,q); let L=(PLANE[0]+PLANE[3]+PLANE[6])/3+60, sig=.16*L, hold=0;
  for (let t=0;t<4;t++){ let a=1e-6,b=0,e=0,f=.6,g=0,z=.6,m=0, r0=0,r1=0,r2=0,g0=0,g1=0,g2=0,b0=0,b1=0,b2=0; for (let n=0;n<WN;n++){ const k=WK[n]; if (k<0) continue; const q=offPlane(d,n), x=WX[n], y=WY[n]; let u=1/(1+q/(sig*sig)); u*=u; WE[m++]=q; a+=u; b+=u*x; e+=u*y; f+=u*x*x; g+=u*x*y; z+=u*y*y; const R=u*d[k], G=u*d[k+1], V=u*d[k+2]; r0+=R; r1+=R*x; r2+=R*y; g0+=G; g1+=G*x; g2+=G*y; b0+=V; b1+=V*x; b2+=V*y; }
    hold=Math.sqrt(WE.subarray(0,m).sort()[m>>1]); sig=clip(1.6*hold,.05*L,.16*L); const A=f*z-g*g, C=g*e-b*z, E=b*g-f*e, T=a*A+b*C+e*E, F=a*z-e*e, H=b*e-a*g, I=a*f-b*b; if (Math.abs(T)<1e-9) break;
    [[r0,r1,r2],[g0,g1,g2],[b0,b1,b2]].forEach(([p,q,u],n)=>{ PLANE[n*3]=(A*p+C*q+E*u)/T; PLANE[n*3+1]=(C*p+F*q+H*u)/T; PLANE[n*3+2]=(E*p+H*q+I*u)/T; }); L=(PLANE[0]+PLANE[3]+PLANE[6])/3+60; }
  const slope=Math.hypot(PLANE[1],PLANE[2],PLANE[4],PLANE[5],PLANE[7],PLANE[8])/L, tol=clip(2.2*hold,.06*L,.2*L)**4, near=q=>1/(1+q*q/tol);
  let rim=0, m=0, same=0, heart=0, o=0; for (let n=0;n<WN;n++) if (WK[n]>=0) same+=near(offPlane(d,n)); same/=c; for (let n=0;n<RIMS;n++){ if (WK[n]<0) continue; const a=WK[WH+n]<0?-1:offPlane(d,WH+n), b=WK[WH+RIMS+n]<0?-1:offPlane(d,WH+RIMS+n), v=Math.max(a,b); if (v<0) continue; OUTS[m++]=Math.sqrt(v)/L; rim+=near(offPlane(d,n))*(1-near(v/1.96)); } rim/=m||1;
  const v=.6*rim+.4*same-.5*Math.max(0,slope-.12); if (!full) return v; for (let n=WN;n<WH;n++) if (WK[n]>=0){ heart+=near(offPlane(d,n)); o++; }
  return {v,rim,same,heart:heart/(o||1),slope,hold:hold/L,step:m?OUTS.subarray(0,m).sort()[m>>2]:0,m:[PLANE[0],PLANE[3],PLANE[6]],fall:[(PLANE[1]+PLANE[4]+PLANE[7])/3/D.r,(PLANE[2]+PLANE[5]+PLANE[8])/3/D.r],full:c===WN,i,j,r:D.r}; }
function plates(B,x,y,R=[]){                              // mögliche Scheiben auf dem Feld mit der Mitte x,y: grob überall, dann die vier besten Stellen fein und in drei Größen. R: was die Farbsuche schon gefunden hat, dort wird immer nachgesehen
  const [ci,cj]=B.at(x,y), l=[]; for (let b=-6;b<=6;b++) for (let a=-6;a<=6;a++) if (a*a+b*b<47) l.push([wood(B,ci+a*4,cj+b*4,SIZES[1]),ci+a*4,cj+b*4]); l.sort((a,b)=>b[0]-a[0]); const from=[]; for (const p of l) if (from.length<4&&!from.some(q=>Math.hypot(q[1]-p[1],q[2]-p[2])<9)) from.push(p);
  for (const r of R) if (Math.hypot(r.x-x,r.y-y)<.7&&!from.some(q=>q[1]===r.i&&q[2]===r.j)) from.push([0,r.i,r.j]);
  const best=from.map(p=>{ let top=[-1]; for (const D of SIZES){ let b=[wood(B,p[1],p[2],D),p[1],p[2],D]; for (const f of [3,2,1]) for (let t=0;t<2;t++){ const o=b; for (const [u,v] of [[f,0],[-f,0],[0,f],[0,-f]]){ const q=wood(B,o[1]+u,o[2]+v,D); if (q>b[0]) b=[q,o[1]+u,o[2]+v,D]; } if (b===o) break; } if (b[0]>top[0]) top=b; }
    return top[0]<0?null:{...wood(B,top[1],top[2],top[3],true),x:B.x0+(top[1]+.5)/S,y:B.y0+(top[2]+.5)/S,off:Math.hypot(top[1]-ci,top[2]-cj)/S}; }).filter(Boolean).sort((a,b)=>b.rim-a.rim); return best.filter((d,i)=>!best.slice(0,i).some(q=>Math.hypot(q.i-d.i,q.j-d.j)<5)); }
const LAYOUT=[[[0,0]],...[30,90,150].map(a=>[a,a+180].map(b=>[.225,b])),...[30,90].map(a=>[a,a+120,a+240].map(b=>[.265,b]))].map((l,n)=>n?l.map(([r,a])=>[r*Math.cos(a*Math.PI/180),r*Math.sin(a*Math.PI/180)]):l), DOT=.285;
const SPOTS=LAYOUT.map(l=>l.map(([x,y],n)=>{ const o=[]; for (let k=0;k<20;k++){ const a=(k+.5)/10*Math.PI, c=Math.cos(a)*DOT, s=Math.sin(a)*DOT; if (l.every(([u,v],m)=>m===n||Math.hypot(x+c-u,y+s-v)>DOT*1.12)) for (const f of [.84,.68,1.17,1.3]) o.push(Math.round((x+c*f)*S),Math.round((y+s*f)*S)); } return Int32Array.from(o); })), SK=new Int32Array(80), SR=new Int32Array(40);
function dot({d,on,w,h},i,j,P){                           // ein kleiner Kreis: innen einfarbig, gleich daneben anders
  const n=P.length/8; for (let k=0;k<n*4;k++){ const x=i+P[k*2], y=j+P[k*2+1], q=y*w+x; if (x<0||y<0||x>=w||y>=h||!on[q]) return -1; SK[k]=q*3; } for (let k=0;k<n;k++){ SR[k*2]=SK[k*4]; SR[k*2+1]=SK[k*4+1]; }
  const r=byte(d,SR,n*2,0), g=byte(d,SR,n*2,1), b=byte(d,SR,n*2,2), L=(r+g+b)/3+40, far=k=>Math.sqrt((d[k]-r)**2+(d[k+1]-g)**2+(d[k+2]-b)**2)/L; let s=0; for (let k=0;k<n;k++) s+=clip((.3-far(SK[k*4]))/.2,0,1)*Math.min(1,Math.min(far(SK[k*4+2]),far(SK[k*4+3]))/.3); return s/n; }
function icons(B,x,y){                                    // beste Anordnung der aufgedruckten Kreise: {v: 0 bis 1}
  const [ci,cj]=B.at(x,y); let v=-1; SPOTS.forEach(l=>{ for (let b=-5;b<=5;b++) for (let a=-5;a<=5;a++){ if (a*a+b*b>27) continue; let s=0, n=0; for (const P of l){ const k=dot(B,ci+a*2,cj+b*2,P); if (k<0){ n=0; break; } s+=k*P.length; n+=P.length; } if (!n) continue; s=s/n-.3*Math.hypot(a,b)/S; if (s>v) v=s; } }); return {v}; }
// ---- Harte Schattenkante quer über ein Feld: Der Schatten von Hand, Handy oder Lampe teilt es in hell und dunkel, und aus der einfarbigen Scheibe werden zwei Hälften. wood(), der Aufdruckvergleich und das Farbnetz erkennen sie dann nicht mehr.
// Ein Schatten macht aber vor nichts halt: Entlang einer Geraden springt die Helligkeit überall um denselben Faktor, auf der Scheibe, auf dem Plättchen und daneben, und der Farbton bleibt. Was gedruckt ist, tut das nicht, dort wechselt an jeder Stelle etwas anderes.
// cast sucht diese Gerade, relight rechnet den Sprung heraus. Danach wird das Feld noch einmal ganz normal gelesen, und jede Deutung (Scheibe oder Drucksymbole) darf die Lesart nehmen, die besser zu ihr passt.
// ways, far: so viele Richtungen, so weit neben der Mitte (Bildpunkte); gap: halber Abstand der verglichenen Punkte, der Halbschatten liegt dazwischen; soft: halbe Breite des Halbschattens; tol: erlaubte Abweichung durch Maserung; least: kleinster Sprung (log); tint: so weit darf der Farbton abweichen;
// need: Anteil der Punktpaare, die der Sprung erklärt und gleiches Licht nicht (ohne Schatten bei 99 von 100 Feldern unter .41; ein Fehlalarm kostet nur eine zweite Lesart); cost: Abzug für die zusätzliche Freiheit, in derselben Währung wie BEAST
const CAST={ways:24,far:18,gap:5,soft:3,tol:.25,least:.2,tint:1.18,need:.38,cost:1};
const ALONG=Array.from({length:29},(_,i)=>3*i-42), CASTS=Array.from({length:CAST.ways},(_,a)=>{ const w=a*Math.PI/CAST.ways, nx=Math.cos(w), ny=Math.sin(w); return Array.from({length:CAST.far+1},(_,i)=>{ const o=2*i-CAST.far; return {nx,ny,o,P:Int32Array.from(ALONG.flatMap(t=>[-CAST.gap,CAST.gap].flatMap(g=>[Math.round((o+g)*nx-t*ny),Math.round((o+g)*ny+t*nx)])))}; }); }).flat();
const jump=(d,a,b,k)=>{ let e=0, f=0, l=0; for (let c=0;c<3;c++){ const p=d[a+c], q=d[b+c]; e+=(p*k-q)**2; f+=(p-q)**2; l+=p+q; } l=(l/6+15)*CAST.tol; l*=l; return 1/(1+(e/l)**2)-1/(1+(f/l)**2); };      // a hell, b dunkel: wie viel besser erklärt der Faktor k das Paar als gleiches Licht?
function cast({d,on,w,h},i,j){                            // deutlichste Schattenkante nahe dem Bildpunkt i,j oder null
  let best=null; const N=ALONG.length, A=new Int32Array(N), Z=new Int32Array(N), q=new Float64Array(N), lum=k=>d[k]+d[k+1]+d[k+2]+30;
  for (const {nx,ny,o,P} of CASTS){ let m=0; for (let k=0;k<N*4;k+=4){ const x=i+P[k], y=j+P[k+1], u=i+P[k+2], v=j+P[k+3], a=y*w+x, b=v*w+u; if (x<0||y<0||u<0||v<0||x>=w||u>=w||y>=h||v>=h||!on[a]||!on[b]) continue; A[m]=a*3; Z[m]=b*3; q[m++]=Math.log(lum(a*3)/lum(b*3)); }
    if (m<N*.6) continue; const s=q.slice(0,m).sort();
    for (const g of [s[m>>2],s[m>>1],s[3*m>>2]]){ if (Math.abs(g)<CAST.least) continue; const k=Math.exp(-Math.abs(g)), [H,L]=g>0?[A,Z]:[Z,A]; let v=0; for (let n=0;n<m;n++) v+=jump(d,H[n],L[n],k); v/=m; if (v>CAST.need&&(!best||v>best.v)) best={v,k,nx:g>0?nx:-nx,ny:g>0?ny:-ny,o:g>0?o:-o,i,j}; } }
  return best;                                            // nx, ny zeigt ins Dunkle, o: Abstand der Kante von i,j in dieser Richtung
}
function relight(B,{k,nx,ny,o,i,j}){                      // dasselbe Brett, aber rund um das Feld die dunkle Seite so hell wie die helle. Wie viel jeder Farbkanal verliert, zeigen die Punktpaare selbst: Im Schatten bleibt oft das Licht einer zweiten, anders gefärbten Lampe
  const {d,on,w,h}=B, D=d.slice(), H=[1,1,1], L=[1,1,1], at=(n,t)=>{ const x=Math.round(i+n*nx-t*ny), y=Math.round(j+n*ny+t*nx), q=y*w+x; return x<0||y<0||x>=w||y>=h||!on[q]?-1:q*3; };
  for (const t of ALONG){ const a=at(o-CAST.gap,t), b=at(o+CAST.gap,t), u=a<0||b<0?0:jump(d,a,b,k); if (u>0) for (let c=0;c<3;c++){ H[c]+=u*d[a+c]; L[c]+=u*d[b+c]; } }
  const all=sum(L)/sum(H), lose=L.map((v,c)=>1-clip(v/H[c],all/CAST.tint,all*CAST.tint)), R=Math.round(1.3*S);
  for (let y=Math.max(0,j-R);y<=Math.min(h-1,j+R);y++) for (let x=Math.max(0,i-R);x<=Math.min(w-1,i+R);x++){ const s=clip(.5+((x-i)*nx+(y-j)*ny-o)/2/CAST.soft,0,1), q=(y*w+x)*3; if (s) for (let c=0;c<3;c++) D[q+c]=Math.min(255,d[q+c]/(1-s*lose[c])); }
  return {...B,d:D};
}
// Zu jedem Feld und seinen Nachbarn: Liegt eine Scheibe darauf, wo genau, und welches Tier ist es? Vier Zeugen: der Rand der Scheibe, die Drucksymbole des leeren Plättchens, der Aufdruck der Scheibe und zuletzt die Farbe.
// edge, icon, off, art, zero: Gewichte für „Scheibe“ (über null) gegen „leer“, angepasst an 9 Fotos in 23 Abwandlungen, geprüft an der jeweils ausgelassenen Runde. hue, odd: Gewicht für einen Farbton, den kein Tier hat (alien), ab wann er zählt und wie viel er höchstens kostet; gewählt an denselben 9 Fotos, bestätigt an 11 anderen. print, tint: wie viel Aufdruck und Farbnetz beim Tier zählen. sure, alone: So deutlich muss es sein, wenn das Farbnetz dasselbe sagt und wenn nicht. mute: und so deutlich, wenn weder Scheibe noch Drucksymbole gut zu sehen sind. deny: … und das Farbnetz sogar eine Scheibe meldet, dann wird praktisch immer gefragt. poor: Passt das Raster schlechter, wird es noch einmal neu gelegt.
const BEAST={edge:15.3,icon:16.6,off:5.9,art:6.4,zero:8.6,hue:5,odd:1.2,most:6,print:25,tint:.75,sure:1,alone:2,mute:3,deny:7,poor:-.45};
const over=(v,a)=>Math.max(0,v-a), best2=v=>{ const a=v.indexOf(Math.max(...v)); return [a,v[a],v[a]-Math.max(...v.filter((_,j)=>j!==a))]; };
const rate=(B,d,u,v,none)=>{ const V=motif.see(B,d), [,top,gap]=best2(V); return {...d,V,clear:top>.45&&gap>.12,at:[d.x-u,d.y-v],z:BEAST.edge*d.rim-BEAST.icon*over(none,.6)+BEAST.art*(over(top,.5)+over(gap,.1))-BEAST.zero}; };
const aside=(d,lean)=>{ d.off=Math.hypot(d.at[0]-lean[0],d.at[1]-lean[1]); d.z-=BEAST.off*d.off; return d; }, ranked=s=>{ for (const d of s.disks) d.clear=d.clear&&d.z>0; s.disks.sort((a,b)=>b.z-a.z); };
function survey({B,cells,list,sure,R},tell){        // je Feld: mögliche Scheiben (beste zuerst) und die Drucksymbole. Stimmt die Zahl der Plättchen nicht oder passt das Raster schlecht, auch auf den Nachbarfeldern
  const soft=calm(B), out=new Map(), all=[], field=[...cells,...(list.length===23&&sure>BEAST.poor?[]:around(cells,1))]; for (const [n,c] of field.entries()){ if (n%4===0) tell?.(n/field.length); const [u,v]=pos(...c), {v:none}=icons(soft,u,v), disks=[];
    for (const p of plates(soft,u,v,R)){ const d=rate(B,p,u,v,none); disks.push(d); if (d.z>4&&Math.hypot(...d.at)<.35) break; }      // eine deutliche Scheibe mitten auf dem Feld genügt
    out.set(key(...c),{c,none,disks}); }
  // von der Seite gesehen wirken alle Scheiben in dieselbe Richtung verschoben: das zählt nicht als „liegt nicht in der Mitte“
  for (const s of out.values()) for (const d of s.disks) if (d.clear&&d.z>3) all.push(d.at); const lean=all.length>4?[0,1].map(i=>.8*median(all.map(a=>a[i]))):[0,0];
  for (const s of out.values()){ s.lean=lean; for (const d of s.disks) aside(d,lean); ranked(s); } return out;
}
// ---- Grelles Licht: Steht das Raster fest, wird jedes Feld noch einmal mit zwei Fragen angesehen, die auch unter einer Spiegelung etwas taugen. Erst hier, damit sich am Raster nichts ändert: Dafür ist ein überstrahlter Aufdruck ein ebenso guter Anker wie eine Scheibe.
// 1. Eine Spiegelung legt Licht über alles, und die Drucksymbole heben sich kaum noch ab. Auf jedem Fleck von der Größe eines Symbols gibt es aber etwas Dunkles (Tierbild, Umriss, Schatten im Druck). Wie hell selbst das noch ist, verrät die Stärke des Schleiers genau dort.
//    Abgezogen und gestreckt sind die Symbole wieder so deutlich wie ohne. Maßstab sind die Mitten aller Plättchen; on: liegt dort so viel mehr Licht als üblich (HAZE), dass der Blick lohnt?
function unglare(B,cells){
  const {d,on,w,h}=B, W=w+3>>2, H=h+3>>2, N=W*H, low=new Float32Array(N).fill(256), deep=new Float32Array(N).fill(256), map=new Float32Array(N), n=new Uint8Array(N);      // in Kästchen zu 4x4: das Dunkelste, dann das Dunkelste im Umkreis von 3 Kästchen, dann geglättet
  const near=(r,f)=>{ for (let y=0,k=0;y<H;y++) for (let x=0;x<W;x++,k++) for (let b=Math.max(0,y-r);b<=Math.min(H-1,y+r);b++) for (let a=Math.max(0,x-r);a<=Math.min(W-1,x+r);a++) if ((a-x)**2+(b-y)**2<=r*r+1) f(k,b*W+a); };
  for (let y=0,k=0;y<h;y++) for (let x=0;x<w;x++,k++) if (on[k]){ const v=Math.min(d[k*3],d[k*3+1],d[k*3+2]), q=(y>>2)*W+(x>>2); if (v<low[q]) low[q]=v; }
  near(3,(k,q)=>{ if (low[q]<deep[k]) deep[k]=low[q]; }); near(2,(k,q)=>{ if (deep[q]<256){ map[k]+=deep[q]; n[k]++; } }); for (let k=0;k<N;k++) map[k]/=n[k]||1;
  const at=c=>{ const [i,j]=B.at(...pos(...c)); return i<0||j<0||i>=w||j>=h?0:map[(j>>2)*W+(i>>2)]; }, base=median(cells.map(at)), free=Math.max(base*HAZE.times,base+HAZE.from); let o=null;
  return {on:c=>at(c)>free,get B(){ if (!o){ o=new Uint8ClampedArray(d.length); for (let y=0,k=0;y<h;y++) for (let x=0;x<w;x++) for (let v=clip(map[(y>>2)*W+(x>>2)]-base,0,HAZE.most), f=255/(255-v), e=k+3;k<e;k++) o[k]=(d[k]-v)*f; } return {...B,d:o}; }};
}
// 2. Hat überhaupt ein Tier diesen Farbton? Ein Schleier macht eine Farbe blasser, Schatten dunkler, manches Handy kräftiger. Das alles ändert nur, wie weit sie vom Grau weg ist, nie die Richtung. Zeigt sie in keine Richtung, in der ein Tier liegt (gelbgrün etwa), ist es Aufdruck und keine Scheibe.
//    Ergebnis: Winkelabstand zum nächsten Tier in üblichen Streuungen. Fast weiße Farben haben keine Richtung (18: auf sechs Stufen je Kanal ist die Farbe ungewiss), und ein übergelaufener Kanal war vielleicht viel heller: Dann gilt, was am ehesten für eine Scheibe spricht
const MORE=[1,1.25,1.6], rays=G=>G.slice(5).map(([[a,b],[s,t]])=>{ const l=Math.hypot(a,b); return [a/l,b/l,Math.hypot(s*b,t*a)/l/l]; });
function alien(m,g,R){
  let best=9; const up=v=>v<245?[1]:MORE, blur=18/sum(m); for (const r of up(m[0])) for (const q of up(m[1])) for (const b of up(m[2])){ const [x,y]=color([m[0]*r,m[1]*q,m[2]*b],g), c=Math.hypot(x,y); for (const [u,v,s] of R) best=Math.min(best,(x*u+y*v>0?Math.abs(x*v-y*u):c)/Math.hypot(blur,s*c)); }
  return best;
}
// strange: Abzug für eine Scheibe, deren Farbton zu keinem Tier passt. Das Licht ist hier erst grob bekannt, darum entscheidet er nie allein: Wäre es ohne ihn eine Scheibe, fragt settle nach (d.odd)
const strange=(M,{B,L})=>{ const at=spot(B), R=rays(M.gauss); return d=>{ d.odd=Math.min(BEAST.most,BEAST.hue*over(alien(d.m,gain(L.o,...at(d.x,d.y)),R),BEAST.odd)); d.z-=d.odd; return d; }; };
// under: die Drucksymbole im besseren der beiden Blicke. Wie deutlich es ohne Nachfrage sein muss, richtet sich immer nach dem ersten (none), auch wenn unshade später noch deutlichere findet
function inspect(M,top,seen){
  const o=unglare(calm(top.B),top.cells), odd=strange(M,top); for (const s of seen.values()){ s.under=Math.max(s.none,o.on(s.c)?icons(o.B,...pos(...s.c)).v:-1); for (const d of s.disks) odd(d).z-=BEAST.icon*(over(s.under,.6)-over(s.none,.6)); ranked(s); } return seen;
}
// Danach: Wo ein Feld noch nicht klar ist, nach einer Schattenkante suchen (höchstens zwei, Hand und Lampe werfen gern doppelte) und es ohne sie noch einmal lesen. lit: die Kanten, ohne die diese Scheibe gelesen wurde (nicht das ganze Brett, auf einem Handy wäre das zu viel Speicher)
function unshade(M,top,seen,tell){
  const {B,R,list}=top, soft=calm(B), odd=strange(M,top); for (const [n,{k}] of list.entries()){ tell?.(n/list.length); const s=seen.get(k), [u,v]=pos(...s.c), lit=[]; let even=soft;
    for (let t=1;t<3&&s.under<.75&&!s.disks.some(d=>d.clear&&d.z>4);t++){ const edge=cast(even,...B.at(u,v)); if (!edge) break; lit.push(edge); even=relight(even,edge);
      const C=lit.reduce((B,e)=>relight(B,e),B), under=Math.max(s.under,icons(even,u,v).v-t*CAST.cost/BEAST.icon); for (const d of s.disks) d.z-=BEAST.icon*(over(under,.6)-over(s.under,.6)); s.under=under;
      for (const p of plates(even,u,v,R)){ const d=odd(aside(rate(C,p,u,v,under),s.lean)); s.disks.push({...d,z:d.z-t*CAST.cost,lit:lit.slice()}); } ranked(s); } }
}
const held=s=>!!s.disks[0]?.clear||s.none>.75;            // hier liegt sicher ein Plättchen
const pale=(B,c)=>{ const [i,j]=B.at(...pos(...c)); let n=0, w=0; for (let a=0;a<GU.length;a++){ const x=i+GU[a], y=j+GV[a], k=y*B.w+x; if (x<0||y<0||x>=B.w||y>=B.h||!B.on[k]) continue; n++; if (blown(B.d,k)) w++; } return n>120?w/n:0; };      // so viel vom Feld ist überstrahlt
// Übersehene Plättchen: Eine Scheibe mit deutlichem Tierbild oder gut sichtbare Drucksymbole gibt es nur auf einem Plättchen (auf 4800 Tischfeldern der Prüffotos kein einziges Mal; im zweiten Blick, under, kommt Tisch nie über .65, ein leeres Plättchen unter grellem Licht meist über .7). Liegt so etwas genau neben dem Brett, gehört das Feld dazu. Es wird trotzdem nachgefragt.
// Und was so überstrahlt ist, dass man Tisch und Plättchen nicht unterscheiden kann, wird lieber gefragt als verschwiegen, solange Plättchen fehlen.
function strays({B,cells},seen){
  const has=new Set(cells.map(c=>key(...c))), next=c=>DIRS.filter(d=>has.has(key(c[0]+d[0],c[1]+d[1]))).length, out=[];
  const spot=[...seen.values()].filter(s=>!has.has(key(...s.c))&&pale(B,s.c)>.4), few=spot.length<6;      // eine Spiegelung ist ein Fleck. Ist der halbe Tisch überstrahlt, sagt das nichts
  for (;has.size<23;){ let top=null; for (const {c,none,under,disks} of seen.values()){ if (has.has(key(...c))) continue; const n=next(c); if (!n) continue; const v=(held({none,disks})||under>.7?3:0)+(few&&n>2&&spot.some(s=>s.c===c)?1:0)+n*.01; if (v>1&&(!top||v>top.v)) top={v,c}; } if (!top) break; has.add(key(...top.c)); out.push(top.c); }
  return out;
}
// Stimmt die Zahl der Plättchen nicht, liegt das Raster vielleicht schief (bei starker Schräge passt es nur auf einer Seite). Dann aus allen Scheiben, die jetzt zu sehen sind, ein neues Startraster legen
function regrid(top,seen){
  const P=[]; for (const {disks} of seen.values()) for (const d of disks) if (d.z+BEAST.off*d.off>1.5){ const p=apply(top.H,[d.x,d.y]); if (!P.some(q=>Math.hypot(q[2]-d.x,q[3]-d.y)<.7)) P.push([...p,d.x,d.y]); }
  if (P.length<6) return null; const mid=pos(...top.cells[top.cells.length>>1]), g=lattice(P.map(p=>[p[0],p[1]]),sum(axes(top.H,mid).len)/3); return g&&g.cells.length>5?{H:g.H,cells:g.cells}:null;
}
function settle(M,{B,R,L,list},seen){
  const at=spot(B); for (const x of list){ const s=seen.get(x.k); x.none=s.none; x.under=s.under; x.disks=s.disks; const d=s.disks[0]; x.disk=d&&(!x.cut||d.full&&d.clear||s.under>.75)?d:null; if (held(s)) x.own=Math.max(x.own,.99); }
  // dieselbe Scheibe kann nur auf einem Feld liegen: Sie gehört dem, dessen Mitte näher ist
  for (let t=0;t<2;t++) for (const x of list) for (const y of list) if (x!==y&&x.disk&&y.disk&&x.disk.z>0&&Math.hypot(x.disk.x-y.disk.x,x.disk.y-y.disk.y)<.5&&x.disk.off>y.disk.off) x.disk=x.disks.find(d=>Math.hypot(d.x-y.disk.x,d.y-y.disk.y)>=.5)||null;
  const lie=[]; for (const x of list){ const s=x.disk; if (!s){ if (x.d&&x.p[0]<.5) lie.push(x.d.r); continue; }      // angeschnittene Felder: wie bisher
    const old=x.p, was=x.beast; let r=null; if (s.z>0){ r=s.lit?null:x.d&&Math.hypot(x.d.r.x-s.x,x.d.r.y-s.y)<.25?x.d.r:R.find(r=>r.p&&Math.hypot(r.x-s.x,r.y-s.y)<.25);
      if (!r){ const C=(s.lit||[]).reduce((B,e)=>relight(B,e),B), p=probe(C,s.i,s.j); if (!p) continue; r=detail(C,p); const f=discFeat(r,gain(L.o,...at(r.x,r.y)),MIDS(x.t.s),M.gauss); r.f16=f; r.f=f.slice(0,3); r.p=r.raw=vote(M.disc,f).map(Math.exp); } }
    const net=r?.p||old, w=r?1-net[0]:0, l=s.V.map((v,i)=>BEAST.print*v+BEAST.tint*Math.log((w>1e-6?net[i+1]/w:.2)*w*.96+(1-w*.96)/5)), q=chance(l), yes=1/(1+Math.exp(-s.z)), a=q.indexOf(Math.max(...q));
    x.v=s.V; x.sure=q[a]; x.p=[1-yes,...q.map(v=>v*yes)]; x.beast=s.z>0?a+1:0; x.d=r?{r,d:s.off,lit:!!s.lit}:null; const same=x.beast?net[a+1]>.8:was===0&&old[0]>.8,  need=x.beast?same?BEAST.sure:BEAST.alone:Math.max(same?BEAST.sure:BEAST.alone,(same?BEAST.mute:BEAST.deny)*clip((.65-x.none)*10,0,1));
    x.good[1]=Math.min(1/(1+Math.exp(-2.5*(Math.abs(s.z)-need+1))),x.beast?q[a]:x.disks.some(d=>d.z+d.odd>0)?.5:1); if (r) lie.push({x:s.x,y:s.y,r:s.r}); }
  const hotness=s=>{ let n=0, m=0; for (let i=0;i<240;i++) if (s.ok[i]){ n++; if (blown(s.p,i)) m++; } return m/(n||1); }, own=faces(B,list.map(x=>x.t),lie,L.bias,L.o,M);
  L.sure=lie; list.forEach((x,i)=>{ x.photo={t:x.t,hot:x.hot}; x.t=own[i]; x.hot=hotness(own[i].s); });      // photo: Das Urteil über das Foto bleibt beim ersten Blick
}
// Ist das beste Raster gefunden: Scheiben und Drucksymbole suchen, wenn nötig das Raster neu legen, übersehene Plättchen ergänzen, Tiere bestimmen und zuletzt die Landschaft in Ruhe lesen
function finish(img,M,top,E,step){
  let at=0; const tell=f=>{ if (f>at+.004){ at=f; step?.(f); } }; step?.(0); const again=top.list.length!==23||top.sure<=BEAST.poor, a=again?.16:.28, b=again?.4:.28, merit=(r,s)=>r.worth+r.list.filter(x=>held(s.get(x.k))).length; let seen=survey(top,f=>tell(a*f));
  // Passt das Raster nicht recht, bis zu dreimal neu legen. Auch über ein etwas schlechteres hinweg, oft hilft erst der übernächste Schritt; aber nicht, wenn es dabei ganz auseinanderfällt oder sich nichts mehr bewegt
  if (again) for (let t=0, r=top, s=seen;t<3&&(top.list.length!==23||top.sure<=BEAST.poor);t++){ const was=r, g=regrid(r,s), p=a+(b-a)*t/3; r=g&&attempt(img,M,g,E); if (!r) break; tell(p+.03); s=survey(r,f=>tell(p+.03+.05*f)); const gain=merit(r,s)-merit(top,seen); if (gain>1){ top=r; seen=s; } if (gain<-8||r.list.length===was.list.length&&twin(r,was)) break; }
  const more=strays(top,inspect(M,top,seen)); if (more.length){ top=judge(img,M,{...top,cells:[...top.cells,...more]}); seen=inspect(M,top,survey(top)); const late=new Set(more.map(c=>key(...c))); for (const x of top.list) x.late=late.has(x.k); }      // late: nachträglich ergänzt, danach wird immer gefragt. Auch eine lose Scheibe auf dem Tisch sieht so aus
  tell(b); unshade(M,top,seen,f=>tell(b+.04*f)); settle(M,top,seen); careful(M,top,f=>tell(b+(1-b)*f)); return top;
}
// Tischplatte weglassen: Helles, verwittertes Holz hat die Farben von Gebirge, und dann wirken Tischstücke am Rand wie Plättchen. Eine Landschaft hat aber nie mehr als 23, und auf jedem Plättchen liegt eine Scheibe oder es sind aufgedruckte Tiere zu sehen.
// Darum erst ganz zum Schluss, wenn alles gelesen ist (so ändert sich an den übrigen Plättchen nichts): Was über 23 hinausgeht, als Gebirge gelesen wurde und weder Scheibe noch Aufdruck hat, fällt weg, das unsicherste zuerst und nur, solange die Landschaft in einem Stück bleibt.
// Im Zweifel bleibt ein Feld: wenn es am Bildrand abgeschnitten oder überstrahlt ist oder etwas darauf liegen könnte. doubt: Was ohne Beleg übrig ist, könnte statt eines weggefallenen Felds der Tisch sein, dort wird gefragt.
function tabletop({B,list,pt}){
  const sure=x=>pt.get(x.k)??0, bare=x=>!held(x)&&x.none>=0&&x.none<.55&&!(x.under>.75)&&!(x.disks[0]?.z>1.3)&&SIDES[x.best].filter(i=>HABITATS[i]==='M').length>2&&pale(B,x.c)<=.4, whole=l=>joined(l.map(x=>({c:x.c,pt:1}))).length===l.length, weak=list.filter(bare).sort((a,b)=>sure(a)-sure(b)), gone=new Set();
  for (let x;list.length>23&&(x=weak.find(x=>!gone.has(x)&&whole(list.filter(y=>y!==x))));){ list=list.filter(y=>y!==x); gone.add(x); }
  const top=Math.max(0,...[...gone].map(sure)); return {list,gone,doubt:new Set(gone.size?list.filter(x=>bare(x)||!held(x)&&sure(x)<top).map(x=>x.k):[])};
}
// Beschreiben zwei Startraster dieselben Felder?
const twin=(A,b)=>{ const f=back(b.H,A.H); return mean(b.cells.map(c=>{ const p=f(...pos(...c)), q=pos(...cellAt(...p)); return Math.hypot(p[0]-q[0],p[1]-q[1]); }))<.13; };
function read(img,model,given,spy,step){
  const E=given?.exact?null:edges(img), M=model; let list=given?[given]:starts(img), top=null;
  if (given&&given.cells.length<5){ const I=invert(given.H), c=new Map((given.discs||[]).map(d=>cellAt(...apply(I,[d.x,d.y]))).map(c=>[key(...c),c])); list=c.size>3?[{...given,cells:[...c.values()]}]:[]; }
  const tried=[]; for (const g of list){ if (tried.length>4||g.v<(list[0].v||0)*.62) break; if (tried.some(t=>twin(t,g))) continue; tried.push(g);
    const r=attempt(img,M,g,E,given); if (r&&(!top||r.worth>top.worth)) top=r; if (r&&r.list.length===23&&r.sure>-.3&&r.worth>r.list.length*.65) break; }      // eine Landschaft hat 23 Plättchen: Findet ein Raster mehr oder weniger, liegt es vielleicht schief, dann lohnen sich auch die übrigen Vermutungen
  if (!top) return null; if (!top.fixed&&M.land) top=finish(img,M,top,E,step);      // von Hand gelegte Raster können schief liegen, dort bleibt es bei den strengeren Nachfragen; ohne M.land lernt test/train.js gerade erst, wie weit der ersten Lesung zu trauen ist
  let doubt=null; if (!top.fixed&&M.land&&top.list.length>23){ const t=tabletop(top); doubt=t.doubt; if (t.gone.size){ for (const x of t.gone) top.pt.set(x.k,0); top={...top,list:t.list,cells:t.list.map(x=>x.c)}; } }
  spy?.(top.B,top.list); const {H,cells,list:X,pt,L}=top, limit=M.limit||[.9,.9,.9];
  // mehr als 23 Plättchen gibt es nicht: dann sind die schwächsten verdächtig
  const spare=X.length>23&&!top.fixed?new Set([...X].sort((a,b)=>a.own-b.own).slice(0,X.length-23)):new Set();
  const weak=new Set(X.filter(x=>x.own<limit[2]).map(x=>x.k)), shaky=x=>!top.fixed&&DIRS.filter(([a,b])=>weak.has(key(x.c[0]+a,x.c[1]+b))).length>1;      // Wo gleich zwei Nachbarn kaum als Plättchen zu erkennen sind, liegt das Raster dort vielleicht schief: fragen
  const tiles=X.map(x=>{ const [i,j,rot]=SETUPS[x.best], land=x.good[0]<limit[0]||!!x.old&&(x.old.best!==x.best||x.old.good<LEARN.check), beast=x.good[1]<limit[1], edge=x.own<limit[2]||!!x.late||!!doubt?.has(x.k)||spare.has(x)||shaky(x), check=land||beast||edge;
    const alt=x.land.flatMap(([p,i])=>x.p.map((q,m)=>({i,m,p:p*q}))).sort((a,b)=>(b.i===x.best&&b.m===x.beast)-(a.i===x.best&&a.m===x.beast)||b.p-a.p).filter((v,n)=>n===0||v.p>.004).slice(0,3).map(({i,m,p})=>({a:HABITATS[SETUPS[i][0]],b:HABITATS[SETUPS[i][1]],rot:SETUPS[i][2],animal:m?ANIMALS[m-1]:null,p:+p.toFixed(3)}));
    return {q:x.c[0],r:x.c[1],a:HABITATS[i],b:HABITATS[j],rot,animal:x.beast?ANIMALS[x.beast-1]:null,check,why:!check?null:edge?'edge':land&&x.hot>.25?'glare':land&&beast?'both':land?'land':'animal',alt}; });
  // Im Schatten wird ein Hirsch so dunkel wie ein Bär, sein Farbton bleibt aber der eines Hirschs. Ist er weniger rot als die anderen Bären dieses Fotos und klar näher an dessen Hirschen: nachfragen, Hirsch als zweiter Vorschlag.
  const tone=(a,not)=>{ const l=X.filter(x=>x!==not&&x.d&&x.beast===a).map(x=>x.d.r.f); return l.length>1?[0,1].map(i=>median(l.map(f=>f[i]))):null; }, gapTo=(f,m)=>Math.hypot(f[0]-m[0],f[1]-m[1]);
  if (top.fixed||!M.land) X.forEach((x,i)=>{ if (x.beast!==1||!x.d) return; const t=tiles[i], f=x.d.r.f, e=tone(2), b=tone(1,x)||M.gauss[5][0]; if (!e||gapTo(e,b)<.15||f[0]>b[0]-.05||gapTo(f,e)>.65*gapTo(f,b)) return;
    if (!t.check||t.why==='land'||t.why==='glare') t.why=t.check&&t.why!=='edge'?'both':'animal'; t.check=true; if (!t.alt.some(a=>a.animal==='elk')) { const [one,two]=t.alt, p=two?two.p/2:0; t.alt=[one,{...one,animal:'elk',p},...(two?[{...two,p}]:[])]; } });
  // Nennt der Aufdruck klar dasselbe Tier wie die Farbe, sind sich zwei unabhängige Zeugen einig: Nach dem Tier fragt dann niemand. Nennt er klar ein anderes, gilt der Aufdruck als Vermutung, und es wird nachgefragt.
  if (PLATES.length&&(top.fixed||!M.land)) X.forEach((x,i)=>{ if (!x.beast||!x.d) return; const t=tiles[i], v=motif.see(top.B,x.d.r), a=v.indexOf(Math.max(...v)), rest=Math.max(...v.filter((_,j)=>j!==a)); x.v=v; if (v[a]<CLEAR[0]||v[a]-rest<CLEAR[1]) return;
    if (a+1===x.beast){ if (t.why==='animal'){ t.check=false; t.why=null; } else if (t.why==='both') t.why=x.hot>.25?'glare':'land'; return; }
    t.animal=ANIMALS[a]; const one=t.alt[0], p=one.p/2, f=x.d.r.f, e=tone(a+1,x), b=tone(x.beast,x); t.alt=[{...one,animal:t.animal,p},{...one,p}];
    // Ist der Aufdruck sehr deutlich und liegt auch der Farbton klar näher bei den anderen Scheiben dieses Tiers, steht es zwei gegen einen: Dann war es nur Schatten
    if (!top.fixed&&v[a]>=.6&&v[a]-rest>=.2&&e&&b&&gapTo(f,e)<.75*gapTo(f,b)){ if (t.why==='animal'){ t.check=false; t.why=null; } else if (t.why==='both') t.why=x.hot>.25?'glare':'land'; return; }
    if (!t.check||t.why==='land'||t.why==='glare') t.why=t.check?'both':'animal'; t.check=true; });
  const near=[...pt].filter(([k,p])=>p>.15&&!X.some(x=>x.k===k)).length;
  return {H,cells,tiles,offset:L.first||L.o,found:X.filter(x=>x.beast).length,quality:quality(img,{...top,L:{...L,o:L.first||L.o},list:X.map(x=>x.photo?{...x,...x.photo}:x)},tiles,near,M.gauss),proof:X.map((x,i)=>({k:x.k,sides:(x.raw||x.t).f.map(f=>f&&pack(f,SIDE_RANGE)),disc:x.d?pack(x.d.r.f16,DISC_RANGE):null,trust:[x.fl,x.fa,x.own],tip:tag(tiles[i]),ask:tiles[i].check,sure:x.good.slice(0,2).map(v=>clip(Math.round(v*100),0,100)),art:x.v?print(x.v):null}))};
}
// ---- Wie gut ist das Foto? Billige Messungen auf den gefundenen Feldern
// Schatten: Wie hell ein Plättchen ist, hängt von seiner Landschaft ab, und die ist schon am Farbton grob zu erkennen. Weichen viele Plättchen in der Helligkeit stark davon ab, liegt ein Teil im Schatten.
function shadow(list,o,G){ const g=gain(o.slice(0,3)), v=list.map(x=>{ const l=MIDS(x.t.s).filter(Boolean).map(p=>{ const f=color(p,g), w=G.slice(0,5).map(m=>Math.exp(-.5*(((f[0]-m[0][0])/m[1][0])**2+((f[1]-m[0][1])/m[1][1])**2))+1e-6); return f[2]-sum(w.map((a,i)=>a*G[i][0][2]))/sum(w); }); return l.length?median(l):null; }).filter(a=>a!==null).sort((a,b)=>a-b), n=v.length; return n>7?v[Math.floor(n*.88)]-v[Math.floor(n*.12)]:0; }
function quality(img,{H,L,B,list,pt,fixed},tiles,near,G){
  const {width:W,height:Hh,data:d}=img, mid=pos(...list[list.length>>1].c), o=apply(H,mid), J=[[1,0],[0,1]].map(v=>{ const p=apply(H,[mid[0]+v[0]*.1,mid[1]+v[1]*.1]); return [(p[0]-o[0])*10,(p[1]-o[1])*10]; });
  const a=J[0][0]**2+J[0][1]**2, b=J[1][0]**2+J[1][1]**2, c=J[0][0]*J[1][0]+J[0][1]*J[1][1], t=Math.sqrt((a-b)**2/4+c*c), long=Math.sqrt((a+b)/2+t), flat=Math.sqrt(Math.max(1,(a+b)/2-t))/long;
  const lum=[], all=[0,0,0]; let hot=0, pale=0, n=0, fine=0, wide=0; for (const x of list){ const {p,ok}=x.t.s; let a=0, b=0; for (let i=0;i<240;i+=3) if (ok[i]){ lum.push((p[i*3]+p[i*3+1]+p[i*3+2])/3); for (let k=0;k<3;k++) all[k]+=p[i*3+k]; a++; if (Math.min(p[i*3],p[i*3+1],p[i*3+2])>205) b++; } if (x.hot>.3) hot++; if (b>a*.25) pale++;
    const q=apply(H,pos(...x.c)), r=long*.8; for (let k=0;k<60;k++){ const u=Math.round(q[0]+r*((k*37%60)/30-1)), v=Math.round(q[1]+r*flat*((k*23%60)/30-1)); if (u<5||v<5||u>W-6||v>Hh-6) continue; const g=(x,y)=>{ const k=(y*W+x)*4; return d[k]+d[k+1]+d[k+2]; }; fine+=Math.abs(g(u,v)-g(u+1,v))+Math.abs(g(u,v)-g(u,v+1)); wide+=Math.abs(g(u,v)-g(u+4,v))+Math.abs(g(u,v)-g(u,v+4)); n++; } }
  const m={hell:median(lum),scharf:fine/(wide||1),flach:flat,groesse:long,spiegel:hot,rand:list.filter(x=>x.cut).length,blau:all[2]/(all[1]||1),schatten:shadow(list,L.o,G)}, h=[];      // Reihenfolge der Hinweise: das Wichtigste zuerst, die Oberfläche nennt die ersten beiden
  if (m.rand>2) h.push('angeschnitten'); if (m.hell<LIMITS.dark) h.push('dunkel'); if (m.schatten>LIMITS.shade) h.push('schatten'); if (m.blau<LIMITS.warm) h.push('farbstich'); if (hot>1||hot&&pale) h.push('spiegelung'); if (m.scharf<LIMITS.blur) h.push('unscharf'); if (long<LIMITS.far) h.push('zu weit weg'); if (flat<LIMITS.tilt) h.push('schräg'); if (m.rand>0&&m.rand<3) h.push('angeschnitten'); if (tiles.length<23||near) h.push('unvollständig');
  const open=tiles.filter(t=>t.check).length/tiles.length; return {level:open>.45||tiles.length<10?'bad':open>.2||h.some(x=>x!=='unvollständig'&&x!=='schräg')?'ok':'good',hints:h,m};
}
const CLEAR=[.5,.12];                                       // so gut muss der Aufdruck passen und so weit vor dem nächsten Tier liegen
// Wurde gar keine Landschaft gefunden, bleibt nur ein Blick auf das ganze Bild: Ist es dunkel oder verwackelt? (Auf einer leeren Fläche sagt die Schärfe nichts.)
function glance({width:W,height:H,data:d}){ const lum=[], g=(x,y)=>{ const k=(y*W+x)*4; return d[k]+d[k+1]+d[k+2]; }; let fine=0, wide=0; for (let y=6;y<H-6;y+=9) for (let x=6;x<W-6;x+=9){ const v=g(x,y); lum.push(v/3); fine+=Math.abs(v-g(x+1,y))+Math.abs(v-g(x,y+1)); wide+=Math.abs(v-g(x+4,y))+Math.abs(v-g(x,y+4)); }
  const m={hell:median(lum),scharf:wide>lum.length*4?fine/wide:1}; return {level:'bad',hints:[...(m.hell<LIMITS.dark?['dunkel']:[]),...(m.scharf<LIMITS.blur?['unscharf']:[])],m}; }
const LIMITS={dark:52,blur:.275,far:32,tilt:.55,shade:.8,warm:.5};      // gemessen an absichtlich verdorbenen Prüffotos: Gute liegen bei Schatten unter .61 und beim Blau über .63
// ---- Aus bestätigten Plättchen der eigenen Fotos lernen. Merkmale als kurze Zeichenkette, ein Zeichen je Wert.
const SIDE_RANGE=[...Array(5).fill([-.8,1.4]),...Array(5).fill([-1,1.3]),...Array(5).fill([-3.6,.3]),...Array(3).fill([0,1])];
const DISC_RANGE=[[-.8,1.4],[-1,1.3],[-3.6,.3],[0,1],[0,.6],[0,1],[0,1],[0,1],[0,1],[0,1.2],[0,1.2],...Array(5).fill([-9,6])];
const pack=(f,R)=>f.map((v,i)=>ABC[Math.round(clip((v-R[i][0])/(R[i][1]-R[i][0]),0,1)*63)]).join(''), unpack=(s,R)=>[...s].map((c,i)=>R[i][0]+ABC.indexOf(c)/63*(R[i][1]-R[i][0]));
// tip: was die App zuerst gelesen hatte, als Kürzel: Landschaft an den sechs Kanten und Tier (0 = keins). log hält es für das Fehlertagebuch fest:
// Tipp, ob gefragt wurde, wie sicher Landschaft und Tier waren, und welches Tier der Aufdruck nennt (Nummer, Ähnlichkeit, Vorsprung), alles in Prozent.
const tag=t=>[0,1,2,3,4,5].map(d=>Cascadia.edge(t,d)).join('')+(1+ANIMALS.indexOf(t.animal)), print=v=>{ const a=v.indexOf(Math.max(...v)); return [a+1,Math.round(v[a]*100),Math.round((v[a]-Math.max(...v.filter((_,i)=>i!==a)))*100)]; };
const LOG=/^([MFPWR]{6})([0-5]):([01]):(\d{1,3}):(\d{1,3})(?::([1-5]):(-?\d{1,3}):(\d{1,3}))?$/, readLog=s=>{ const m=typeof s==='string'&&LOG.exec(s); return m?{edges:m[1],animal:+m[2],ask:m[3]==='1',sure:[+m[4],+m[5]],art:m[6]?[+m[6],+m[7],+m[8]]:null}:null; };
const plainPrint=a=>!!a&&a[1]>=CLEAR[0]*100&&a[2]>=CLEAR[1]*100;      // der Aufdruck war deutlich
function samples(result,tiles){                           // nach dem Bestätigen: je Plättchen Merkmale und richtige Antwort
  const by=new Map((result?.proof||[]).map(p=>[p.k,p])), o=(result?.offset||[]).slice(0,3).map(v=>+v.toFixed(2));
  return tiles.flatMap(t=>{ const p=by.get(key(t.q,t.r)); return p&&t.a?[{sides:p.sides,disc:p.disc,edges:[0,1,2,3,4,5].map(d=>Cascadia.edge(t,d)).join(''),animal:t.animal||null,offset:o,...(p.tip?{log:[p.tip,+!!p.ask,...p.sure,...(p.art||[])].join(':')}:{})}]:[]; });
}
function tune(net,X,Y,W,rounds,rate){                    // wenige kleine Schritte, die das Netz nie weit von der Grundfassung wegziehen
  const {n,h,c,mu,sd}=net, a=Float64Array.from(net.a), b=Float64Array.from(net.b), y=new Float64Array(h+1), o=new Float64Array(c), dy=new Float64Array(h); y[h]=1; let seed=17;
  for (let r=0;r<rounds;r++){ for (let s=0;s<X.length;s++){ seed=(seed*48271)%2147483647; const i=seed%X.length, w=W[i]; if (!w) continue; const x=X[i].map((v,j)=>clip((v-mu[j])/sd[j],-6,6));
      for (let j=0;j<h;j++){ let v=a[j*(n+1)+n]; for (let k=0;k<n;k++) v+=a[j*(n+1)+k]*x[k]; y[j]=Math.tanh(v); } let top=-1e9; for (let q=0;q<c;q++){ let v=0; for (let j=0;j<=h;j++) v+=b[q*(h+1)+j]*y[j]; o[q]=v; top=Math.max(top,v); } let z=0; for (let q=0;q<c;q++) z+=o[q]=Math.exp(o[q]-top);
      dy.fill(0); for (let q=0;q<c;q++){ const g=(o[q]/z-(q===Y[i]?.97:.03/(c-1)))*w*rate; for (let j=0;j<h;j++) dy[j]+=g*b[q*(h+1)+j]; for (let j=0;j<=h;j++) b[q*(h+1)+j]-=g*y[j]; }
      for (let j=0;j<h;j++){ const g=dy[j]*(1-y[j]*y[j]); for (let k=0;k<n;k++) a[j*(n+1)+k]-=g*x[k]; a[j*(n+1)+n]-=g; } }
    for (let i=0;i<a.length;i++) a[i]+=.15*(net.a[i]-a[i]); for (let i=0;i<b.length;i++) b[i]+=.15*(net.b[i]-b[i]); }
  return {...net,a:[...a],b:[...b]};
}
// Was das Lernen am Tisch bewegen darf, gemessen an Fotos derselben und fremder Runden (test/vergleich.js): Der volle Schritt machte die App zu selbstsicher, der halbe trifft am besten.
// Berichtigungen wiegen mehr als bloß Bestätigtes. Beim Tier entscheidet der Aufdruck, ob die Berichtigung stimmen kann: Widerspricht er klar, war es ein Vertipper und zählt nicht.
const SIDE_TEXT=/^[\w-]{18}$/, DISC_TEXT=/^[\w-]{16}$/;      // was von anderen Handys kommt, wird nach Inhalt geprüft: Ein einziger kaputter Wert verdürbe sonst das ganze Netz
const LEARN={check:.92,step:.5,land:.35,beast:2};
function learn(model,list,weight=1){                     // angepasstes Modell; Ausreißer (Vertipper, falsch gelegtes Raster) zählen kaum
  const X=[[],[]], Y=[[],[]], W=[[],[]], trust=(nets,x,y)=>clip(1.5+vote(nets,x)[y]/5,0,1);
  for (const s of list||[]){ if (!/^[MFPWR]{6}$/.test(s?.edges||'')||!Array.isArray(s.sides)) continue; const log=readLog(s.log), fixed=!!log&&log.edges!==s.edges, f=s.sides.slice(0,6).map(v=>typeof v==='string'&&SIDE_TEXT.test(v)?unpack(v,SIDE_RANGE):null), y=[...s.edges].map(c=>HABITATS.indexOf(c));
    const w=f.map((x,e)=>x?Math.max(trust(model.side,x,y[e]),fixed?LEARN.land:0):0), all=mean(w.filter((_,e)=>f[e]));
    if (all>.25) f.forEach((x,e)=>{ if (x){ X[0].push(x); Y[0].push(y[e]); W[0].push(w[e]*all); } });
    if (typeof s.disc==='string'&&DISC_TEXT.test(s.disc)){ const x=unpack(s.disc,DISC_RANGE), y=s.animal?1+ANIMALS.indexOf(s.animal):0; if (!(y>0||y===0&&!s.animal&&x[3]<2)) continue;
      const sure=trust(model.disc,x,y), w=plainPrint(log?.art)?log.art[0]!==y?0:sure<1||log.animal!==y?LEARN.beast:1:sure; if (w>0){ X[1].push(x); Y[1].push(y); W[1].push(w); } } }
  const n=X[0].length/6, much=clip(weight,0,1)*LEARN.step*n/(n+8), mix=(old,neu)=>({...old,a:old.a.map((v,i)=>v+much*(neu.a[i]-v)),b:old.b.map((v,i)=>v+much*(neu.b[i]-v))}); if (n<4) return model;
  const go=(nets,k,rounds)=>X[k].length>9?nets.map(net=>mix(net,tune(net,X[k],Y[k],W[k],rounds,.006))):nets; const r=Math.round(clip(2400/X[0].length,2,8));
  return {...model,base:model.base||model.side,side:go(model.side,0,r),disc:go(model.disc,1,r+4),learned:Math.round(n)};
}
root.Scan={LEARN,CARE,TRUST,careful,art,glance,tag,readLog,open:(s,k)=>unpack(s,k==='disc'?DISC_RANGE:SIDE_RANGE),motif,blobs,histogram,clusters,discs,sameSize,edges,refine,align,seeds,starts,attempt,grid,CLASSES,S,flatten,probe,rounds,again,seek,nudge,core,unitAt,shrink,median,sides,MIDS,sideFeat,discFeat,tileFeat,table,rims,run,vote,light,gain,color,like,kin,look,around,joined,read,samples,learn,SIDES,SETUPS,start:img=>starts(img)[0]||null};
})(typeof window==='undefined'?globalThis:window);
