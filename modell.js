// Neueste Erkennung: Auf der Website trainiert einmal pro Woche ein Rechner bei GitHub mit den Fotos der Spieler (training/nacht.js). Besteht sie dort alle Vergleiche, liegt sie unter modell/aktuell/<Leseweg> in der Datenbank, und jedes Handy holt sie sich beim Öffnen.
// Es sind nur Zahlen, nie Programm. Passt etwas nicht (andere Fassung der App, anderer Aufbau, kein Netz), gilt das eingebaute Modell aus model.js. Auch „zurück zur vorigen“ läuft darüber.
const READER=document.querySelector('meta[name="cascadia-lesen"]')?.content||'', BUILTIN=COLOR_MODEL, MODELL='cascadia.modell'; let modelNow={nr:0,t:0};
function alike(a,b){                                      // gleicher Aufbau wie das eingebaute Modell, lauter brauchbare Zahlen
  if (typeof a!==typeof b||a===null||b===null) return a===b; if (typeof a==='number') return Number.isFinite(a)&&Math.abs(a)<1e6; if (typeof a==='string') return a.length<=b.length*4+64; if (typeof a!=='object') return a===b;
  if (Array.isArray(a)!==Array.isArray(b)) return false; const k=Object.keys(a); return k.length===Object.keys(b).length&&k.every(x=>Object.hasOwn(b,x)&&alike(a[x],b[x]));
}
function useModel(d){                                     // true: gilt jetzt
  let m=null; if (d?.nr>0&&READER&&d.fuer===READER&&typeof d.j==='string') try { const x=JSON.parse(d.j); if (alike(x,BUILTIN)) m=x; } catch {}
  window.COLOR_MODEL=m||BUILTIN; modelNow=m?{nr:d.nr,t:+d.t||0}:{nr:0,t:0}; model.cache=null; return !!m;
}
if (READER){ const d=recall(MODELL,null); if (d) useModel(d); lan.then(async l=>{ if (!l?.modell) return; const at='/'+READER, nr=await l.modell(at+'/nr'), old=recall(MODELL,null); if ((nr||0)===(old?.nr||0)&&(!old||old.fuer===READER)) return;
  const n=nr?await l.modell(at):null; useModel(n); retain(MODELL,{nr:nr||0,fuer:READER,j:modelNow.nr?n.j:'',t:modelNow.t}); }).catch(()=>{}); }      // nr zuerst: Die meisten Aufrufe kosten so nur ein paar Byte
const modelNote=()=>modelNow.nr?`<p>Erkennung Nr. ${modelNow.nr}, gelernt aus Fotos der Spieler, Stand ${new Date(modelNow.t).toLocaleDateString('de-DE')}.</p>`:'';
