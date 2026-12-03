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
function mwBlob(red){
  return red ? (_blobNight ||= makeBlob("162,0,0"))
             : (_blobDay   ||= makeBlob("150,150,255"));
}

/* Слой Млечного Пути на договоре шага 8: заря — из frame.sky, грубость
   на ходу — из frame.render.quality, красный режим и его яркость — из
   display.lighting/display.redBrightness (пятна кладутся drawImage, и
   перехват цвета на fillStyle их не красит — потому спрайт и множитель
   выбираются здесь, по display). Каталог MW — статические данные. */
/* ── Мишень растеризации Млечного Пути ────────────────────────────────
   Слой рисуется ~2000 мягкими пятнами в режиме «lighter», и на полном
   разрешении устройства это самая дорогая работа кадра. Но детализации
   высокое разрешение ему не даёт: у Млечного Пути размер черт УГЛОВОЙ —
   ячейка 2.5°, пятно около 3.8° поперёк, — поэтому нужное разрешение
   задаётся полем зрения, а не размером экрана. При ширине мишени 1024 на
   обзоре 150° выходит около 7 пикселей на градус, то есть пятно в 26
   пикселей: запас огромный. Оттого 85-дюймовый телевизор и не требует
   3840 пикселей внутреннего растра — он растягивает угловую картину, а
   подробностей в данных от этого не прибавляется.

   Две величины ниже — про РАЗНОЕ, и сводить их в одну формулу нельзя.

   MW_MAX_WIDTH — предел полезного внутреннего разрешения: выше него
   картинка лучше не становится.

   MW_OFFSCREEN_MIN_REDUCTION — наименьшее уменьшение линейного размера,
   при котором отдельный холст и склейка ОКУПАЮТСЯ. Замерено: при
   уменьшении в 1.17 раза (окно 1200 на экране без Retina) кадр
   становился ДОРОЖЕ — 47.2 против 45.3 мс, — а при 1.41 (окно 1440) уже
   дешевле: 48.6 против 60.9. Худший случай — уменьшение ровно в единицу:
   на 4K это давало 160.3 против 137.6, чистый проигрыш на ненужной
   склейке. Поэтому при малом уменьшении холста не заводим вовсе. */
const MW_MAX_WIDTH = 1024;
const MW_OFFSCREEN_MIN_REDUCTION = 1.4;

/* Мишень считается ИЗ КАДРА и на каждый кадр: поворот экрана, смена
   размера окна, переезд на монитор с другим DPR меняют frame.viewport
   сами, а значит и решение здесь. Своего слежения за размерами не
   заводим — второй источник правды о холсте разошёлся бы с первым.
   Высота берётся тем же отношением, что и ширина: считать её отдельно
   значило бы позволить мишени искажать геометрию кадра. */
function mwRasterTarget(frame){
  const в = frame.viewport, л = frame.layout;
  const backingW = в.width, backingH = в.height;
  const cssW = (л && л.cssW) || backingW;
  const targetW = Math.min(cssW, MW_MAX_WIDTH);
  if (!(backingW >= targetW * MW_OFFSCREEN_MIN_REDUCTION)) return null;
  const scale = targetW / backingW;
  return { w: Math.round(targetW), h: Math.round(backingH * scale), scale };
}

let mwБуфер = null;
function mwХолст(w, h){
  if (!mwБуфер) mwБуфер = document.createElement("canvas");
  if (mwБуфер.width !== w || mwБуфер.height !== h){ mwБуфер.width = w; mwБуфер.height = h; }
  return mwБуфер;
}

function drawMilkyWayLayer(c, frame, display){
  /* Отказы стоят ПЕРЕД выбором мишени: с погашенным слоем и днём рисовать
     нечего, и заводить холст ради пустой склейки было бы хуже прежнего. */
  if (!display.layers.mw) return;
  if (1 - frame.sky.level <= 0.02) return;    // днём его не видно
  const цель = mwRasterTarget(frame);
  if (!цель){
    mwБуфер = null;                 // уменьшение мало: холста для этого кадра нет
    return рисоватьМлечныйПуть(c, frame, display);
  }
  const б = mwХолст(цель.w, цель.h);
  const o = б.getContext("2d");
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, цель.w, цель.h);
  o.save();
  o.scale(цель.scale, цель.scale);  // та же геометрия, пикселей меньше
  рисоватьМлечныйПуть(o, frame, display);
  o.restore();
  /* Пятна складываются светом и между собой, и с фоном, поэтому сумму
     можно собрать отдельно и наложить тем же «lighter»: получится то же,
     что при рисовании прямо по небу. */
  c.save();
  c.globalCompositeOperation = "lighter";
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "low";
  c.drawImage(б, 0, 0, frame.viewport.width, frame.viewport.height);
  c.restore();
}

/* Само рисование: пятна, их яркость и прореживание на ходу. Отказы —
   выше, в drawMilkyWayLayer: здесь уже известно, что слой нужен. */
function рисоватьМлечныйПуть(c, frame, display){
  const tw = 1 - frame.sky.level;
  const красный = display.lighting === "red";
  const sprite = mwBlob(красный);
  /* На ходу берём каждую вторую ячейку, а пятно расширяем в корень из
     двух: суммарная светимость сохраняется, рисунок диффузного слоя
     глаз не различает, а вызовов вдвое меньше — это треть всей работы
     кадра. После остановки рисуется полностью. */
  const step = frame.render.quality === "interactive" ? 2 : 1;
  const f = frame.flat;
  const r = Math.max(6, f.K*Math.tan(1.9*D2R)) * (step > 1 ? Math.SQRT2 : 1);
  const p={x:0,y:0}, scratch=createCameraVector();
  c.save();
  c.globalCompositeOperation = "lighter";
  const тускло = красный ? display.redBrightness : 1;
  let prevA=-1;
  for (let i=0;i<MW.n;i+=step){
    const w = frame.xf.j2000ToCamera(MW.ra[i], MW.dec[i], scratch);
    if (w.alt < 0 || w.y <= frame.xf.cut) continue;
    frame.xf.project(w,p);
    if (p.x<-r||p.x>f.w+r||p.y<-r||p.y>f.h+r) continue;
    const al = MW.lvl[i]/255*0.7*tw*тускло*(step>1 ? step/2 : 1);
    if (al !== prevA){ c.globalAlpha = al; prevA = al; }
    c.drawImage(sprite, p.x-r, p.y-r, 2*r, 2*r);
  }
  c.restore();
}

