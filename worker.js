// Liest das Foto neben der Oberfläche, damit am Handy nichts ruckelt.
const VERSION=(/^\?v=\w+$/.exec(self.location?.search||'')||[''])[0];                  // auf der Website hängt die Fassung an der Adresse
importScripts(...['score.js','vision.js','scan.js'].map(f=>f+VERSION));
// Aufwärmen: eine gezeichnete Landschaft lesen, damit der Browser den Rechenweg schon übersetzt hat, wenn das echte Foto kommt
function sample(model){
  const W=900, H=760, S=58, d=new Uint8ClampedArray(W*H*4), rgb=i=>{ const [a,b,c]=model.gauss[i][0], l=255*Math.exp(c), s=b*l, q=l+s/3; return [q+a*l/2,q-a*l/2,l-2*s/3]; }, C=Array.from({length:10},(_,i)=>rgb(i)), RIM=[40,36,32], WOOD=[150,104,66]; let z=7;
  for (let y=0,k=0;y<H;y++) for (let x=0;x<W;x++,k+=4){ const u=(x-190)/S, v=(y-150)/S, [q,r]=Vision.cellAt(u,v), [a,b]=Vision.pos(q,r), dx=u-a, dy=v-b, i=q+2*r, far=Math.hypot(dx,dy), edge=Math.max(...[0,1,2].map(n=>Math.abs(dx*Math.cos(n*Math.PI/3)+dy*Math.sin(n*Math.PI/3)))); z=z*48271%2147483647;
    const on=r>=0&&r<5&&q+(r>>1)>=0&&q+(r>>1)<5, c=!on?WOOD:edge>.835?RIM:far<.52&&i%4?C[5+(i+20)%5]:C[(dx>0?i+20:i+22)%5], n=z/2147483647*20-10; d[k]=c[0]+n; d[k+1]=c[1]+n; d[k+2]=c[2]+n; d[k+3]=255; }
  return {width:W,height:H,data:d};
}
onmessage=e=>{ const {id,img,model,start,warm}=e.data; if (warm){ try { postMessage({warm:!!Scan.read(sample(model),model)}); } catch {} return; }
  try { postMessage({id,result:Scan.read(img,model,start,undefined,at=>postMessage({id,at}))}); } catch(err){ postMessage({id,error:String(err?.message||err)}); } };
