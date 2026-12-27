// Das Plakat auf der Startseite: Berg, Wald und Fluss in Farbflächen. Farben kommen aus style.css (Tag und Nacht).
const scene = (() => {
  let seed=11; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647, f=v=>v.toFixed(0);
  const pine=(x,y,h)=>{ const w=h*.36; return `M${f(x)} ${f(y-h)}L${f(x+w*.5)} ${f(y-h*.6)}h${f(-w*.18)}L${f(x+w*.8)} ${f(y-h*.3)}h${f(-w*.22)}L${f(x+w)} ${f(y)}H${f(x-w)}L${f(x-w*.58)} ${f(y-h*.3)}h${f(-w*.22)}L${f(x-w*.32)} ${f(y-h*.6)}h${f(-w*.18)}z`; };
  const row=(y,h,step,from=-20,to=1620,skip=()=>false)=>{ let d=''; for (let x=from;x<to;x+=step*(.55+rnd()*.8)) if (!skip(x)) d+=pine(x,y+rnd()*h*.18,h*(.7+rnd()*.55)); return d; };
  const river=x=>x>640&&x<1010;
  const svg=`<svg class="scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <rect class="s-sky" width="1600" height="900"/><circle class="s-ray2" cx="1250" cy="470" r="330"/><circle class="s-ray1" cx="1250" cy="470" r="225"/><circle class="s-sun" cx="1250" cy="470" r="118"/>
  <g class="s-stars">${Array.from({length:60},()=>`<circle cx="${f(rnd()*1600)}" cy="${f(rnd()*520)}" r="${(1+rnd()*2.2).toFixed(1)}"/>`).join('')}</g>
  <path class="s-far" d="M0 610 150 560 290 590 420 545 560 590 720 560 860 590 1240 540 1390 470 1480 520 1600 470V900H0z"/>
  <path class="s-peak" d="M560 690 700 590 770 596 960 352 1000 336 1042 362 1160 510 1204 504 1420 690z"/>
  <path class="s-shade" d="M1000 336 1042 362 1160 510 1204 504 1420 690H1110L1056 590 1088 520 1024 440z"/>
  <path class="s-snow" d="M960 352 1000 336 1042 362 1112 450 1080 482 1056 452 1028 498 1000 454 958 520 930 466 892 506 872 466z"/>
  <path class="s-hill" d="M0 672Q240 610 520 662T1020 660T1600 628V900H0z"/><path class="s-wood1" d="${row(694,64,28)}M0 690H1600V900H0z"/>
  <path class="s-river" d="M430 716Q600 690 830 696T1240 712Q1130 742 860 740T430 716z"/><path class="s-wave" d="M600 712h70M700 724h120M880 708h90M980 722h60"/>
  <path class="s-wood2" d="${row(772,104,42,-20,1620,x=>x>500&&x<1130)}M0 748Q420 742 620 742T1130 744 1600 748V900H0z"/>
  <path class="s-wood3" d="${row(905,235,78,-30,400)}${row(905,235,78,1240,1640)}"/>
  <g class="s-bird">${[[1465,345,1.5,"far"],[700,430,1.7,"near"]].map(([x,y,k,c])=>`<path class="b-${c}" transform="translate(${x} ${y}) rotate(-8) scale(${k})" d="M0-6C3-6 4-3 4 0 12-8 24-9 36-2 30-1 28 2 24 2 22 6 17 5 15 7 11 9 8 8 5 9L8 20 0 16-8 20-5 9C-8 8-11 9-15 7-17 5-22 6-24 2-28 2-30-1-36-2-24-9-12-8-4 0-4-3-3-6 0-6z"/>`).join('')}</g></svg>`;
  return () => svg;
})();
