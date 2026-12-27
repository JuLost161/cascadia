// Veronikas Landschaft aus dem Wertungsbeispiel der Anleitung (S. 9): 59 Tierpunkte, Gebiete 6/4/7/8/5.
(typeof window==='undefined'?globalThis:window).EXAMPLE = [
[2,-2,'P','R',3,null],[3,-2,'F','P',2,'bear'],
[1,-1,'R','P',3,'hawk'],[2,-1,'R','P',4,'bear'],[3,-1,'R','R',0,'salmon'],[4,-1,'R','M',2,'salmon'],[5,-1,'R','M',3,'elk'],[6,-1,'M','R',2,'hawk'],
[0,0,'W','P',2,'fox'],[1,0,'M','P',1,'fox'],[2,0,'P','F',3,'salmon'],[3,0,'M','W',4,'hawk'],[4,0,'M','W',3,'elk'],[5,0,'M','W',4,'bear'],
[0,1,'P','P',0,'elk'],[1,1,'P','F',2,'elk'],[2,1,'F','W',2,'salmon'],[3,1,'W','F',3,'elk'],[4,1,'F','W',2,'bear'],[5,1,'W','W',0,null],
[1,2,'P','F',2,null],[2,2,'W','F',2,'hawk'],[3,2,'F','F',0,'fox']
].map(([q,r,a,b,rot,animal])=>({q,r,a,b,rot,animal}));
