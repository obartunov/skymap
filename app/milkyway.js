/* ══════════════════════════════════════════════════════════════════
   Млечный Путь.
   milkyway.h содержит 129664 точки — рисовать их поштучно на кадр
   нельзя, да и не нужно: невооружённым глазом видна размытая полоса,
   а не снимок. Точки сведены в равноплощадные ячейки 2.5°, слабое
   отсечено. Каждая ячейка рисуется мягким пятном; пятна складываются
   в режиме "lighter", как складывается настоящее свечение.
   ══════════════════════════════════════════════════════════════════ */
const MW = (()=>{
  const bin = atob(MWDATA), n = bin.length/5;
  const a = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i);
  const dv = new DataView(a.buffer);
  const ra=new Float32Array(n), dec=new Float32Array(n), lvl=new Uint8Array(n);
  for (let i=0;i<n;i++){
    ra[i]  = dv.getInt16(i*5,   true)/1000;
    dec[i] = dv.getInt16(i*5+2, true)/100;
    lvl[i] = dv.getUint8(i*5+4);
  }
  return {n, ra, dec, lvl};
})();

/* мягкое пятно рисуем один раз в спрайт: создавать градиент на каждое
   пятно каждый кадр слишком дорого */
function makeBlob(rgb){
  const S=64, c=document.createElement("canvas");
  c.width=c.height=S;
  const g=c.getContext("2d");
  const grd=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);
  grd.addColorStop(0,   `rgba(${rgb},1)`);
  grd.addColorStop(0.45,`rgba(${rgb},0.42)`);
  grd.addColorStop(1,   `rgba(${rgb},0)`);
  g.fillStyle=grd; g.fillRect(0,0,S,S);
  return c;
}
/* Пятна кладутся через drawImage, а перехват цвета стоит на fillStyle —
   значит ночной спрайт нужен отдельный. Красный уровень берём как
   яркость исходного цвета: 0.299·150 + 0.587·150 + 0.114·255 = 162. */
let _blobDay=null, _blobNight=null;
function mwBlob(){
  return night ? (_blobNight ||= makeBlob("162,0,0"))
               : (_blobDay   ||= makeBlob("150,150,255"));
}

function drawMilkyWay(){
  const tw = 1 - view.level;                 // днём его не видно
  if (tw <= 0.02) return;
  const sprite = mwBlob();
  /* На ходу берём каждую вторую ячейку, а пятно расширяем в корень из
     двух: суммарная светимость сохраняется, рисунок диффузного слоя
     глаз не различает, а вызовов вдвое меньше — это треть всей работы
     кадра. После остановки рисуется полностью. */
  const step = moving() ? 2 : 1;
  const r = Math.max(6, view.K*Math.tan(1.9*D2R)) * (step > 1 ? Math.SQRT2 : 1);
  const p={x:0,y:0};
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  let prevA=-1;
  for (let i=0;i<MW.n;i+=step){
    const w = j2000ToCamera(MW.ra[i], MW.dec[i]);
    if (w.alt < 0 || w.y <= view.cut) continue;
    project(w,p);
    if (p.x<-r||p.x>view.w+r||p.y<-r||p.y>view.h+r) continue;
    const al = MW.lvl[i]/255*0.7*tw*(night ? nightLevel : 1)*(step>1 ? step/2 : 1);
    if (al !== prevA){ ctx.globalAlpha = al; prevA = al; }
    ctx.drawImage(sprite, p.x-r, p.y-r, 2*r, 2*r);
  }
  ctx.restore();
}

