/* ══════════════════════════════════════════════════════════════════
   Яркость неба. Одна модель на всё: фон, заря, предельная величина.
   В makegrad.c заря постоянна, поэтому горизонт светился одинаково и
   на закате, и в три ночи, а звёзды были видны в полдень. Сознательное
   расхождение с оригиналом; выключается кнопкой «Дневное небо».
   ══════════════════════════════════════════════════════════════════ */

/* предельная величина невооружённого глаза по высоте Солнца:
   0° закат, -6° гражданские сумерки (проступают первые звёзды),
   -12° навигационные, -18° конец астрономических */
function limitingMag(h){
  if (h >=   0) return -1.0 - 0.30*Math.min(h,10);
  if (h >=  -6) return -1.0 + (-h)/6*3.5;
  if (h >= -12) return  2.5 + (-6-h)/6*2.0;
  if (h >= -18) return  4.5 + (-12-h)/6*1.5;
  return 99;
}
function updateSky(){
  updatePM();                    // собственные движения зависят от даты
  const S = sunPos(julianDay(cam.date));
  const v = toCamNow(S.ra, S.dec);
  const alt = Math.asin(Math.max(-1,Math.min(1,v.alt)))/D2R;
  view.sunAlt = alt;
  if (!opt.day){                       // «всегда ночь»: поведение оригинала
    view.level = 0; view.mlim = magLimit; view.glow = 1;
    return;
  }
  view.level = alt>=0 ? 1 : Math.max(0, 1 + alt/18);
  view.mlim  = Math.min(magLimit, limitingMag(alt));
  // заря сильнее всего не в полдень, а на закате: днём фон и так светлый
  view.glow  = alt>=0 ? 1 - 0.65*Math.min(alt,6)/6 : Math.max(0, 1 + alt/18);
}
const lerp = (a,b,t)=>Math.round(a+(b-a)*t);
function drawGradient(){
  const tw = view.glow;
  if (tw <= 0.004) return;
  const lv = Math.pow(view.level, 1.5);
  // цвет у горизонта: ночью синева зари, днём наоборот побледнее фона
  const bg = [lerp(0,84,lv),  lerp(0,132,lv),  lerp(0,197,lv)];
  const hz = [lerp(0,170,lv), lerp(0,196,lv),  lerp(GRAD_MAX,228,lv)];
  /* Во время хода полос вчетверо меньше. Заря — плавная растяжка, её
     ступени и так неразличимы; на ходу тем более, а девяносто шесть
     заливок за кадр карта отдаёт даром. После остановки рисуется
     полностью. */
  const steps = moving() ? GRAD_STEPS/4 : GRAD_STEPS;
  for (let k=0;k<steps;k++){
    const a = GRAD_TOP*k/steps;
    const t = tw*(1 - k/steps);
    const c = `rgb(${lerp(bg[0],hz[0],t)},${lerp(bg[1],hz[1],t)},${lerp(bg[2],hz[2],t)})`;
    fillRegion(a, c, false);
  }
}

/* земля: не пейзаж, а просто «ниже сюда не видно». Чёрное небо и чёрная
   земля неразличимы, поэтому у земли свой тон. */
function drawGround(){
  const lv=Math.pow(view.level,1.2);
  fillRegion(0, `rgb(${lerp(10,58,lv)},${lerp(12,62,lv)},${lerp(14,66,lv)})`, true);
}

let hitSpots = [];      // куда можно нажать: заполняется при отрисовке
/* Точка горизонтальных координат в систему камеры. Та же связка, что в
   хвосте toCamVec, только вход не экваториальный: азимут от юга
   положителен к западу — так же, как sin(H) в toCamVec. */
function altAzCam(azNorthDeg, altDeg){
  const a = (azNorthDeg - 180)*D2R, e = altDeg*D2R;
  const ca = Math.cos(e);
  const x1 = ca*Math.sin(a), y1 = ca*Math.cos(a), z1 = Math.sin(e);
  return { alt:z1,
           x: x1*view.A11 + y1*view.A12,
           y: x1*view.A21 + y1*view.A22 + z1*view.A23,
           z: x1*view.A31 + y1*view.A32 + z1*view.A33 };
}
/* Силуэт площадки: узнаваемая примета места, а не маска горизонта.
   Показываем только в Горизонте и только когда стоим на самой площадке —
   из другой точки эти постройки были бы враньём. Ломаная замыкается вниз
   по краям, чтобы залить землю под ней. */
function skylineHere(){
  const S = window.SKYLINE_KGO;
  if (!S || !cam.dome) return null;
  const dLat = cam.lat - S.place[0], dLon = (-cam.longiWest) - S.place[1];
  return (Math.abs(dLat) < 0.02 && Math.abs(dLon) < 0.02) ? S : null;
}
function drawSkyline(){
  const S = skylineHere();
  if (!S) return;
  const p = {x:0,y:0};
  let started = false;
  ctx.beginPath();
  for (const [az, alt] of S.pts){
    const v = altAzCam(az, alt);
    if (v.y <= view.cut){ started = false; continue; }   // за спиной
    project(v, p);
    if (started) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); started = true; }
  }
  if (!started) return;
  /* низ замыкаем по надиру: земля под силуэтом заливается целиком, как
     бы ни был повёрнут и увеличен вид */
  const back = [...S.pts].reverse();
  for (const [az] of back){
    const v = altAzCam(az, -12);
    if (v.y <= view.cut) continue;
    project(v, p); ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = "#05070a";
  ctx.fill();
  ctx.strokeStyle = "rgba(150,168,182,.30)";
  ctx.lineWidth = hair(0.8);
  ctx.stroke();
}
function drawHorizon(){
  hitSpots.length = 0;
  ctx.save();
  ctx.strokeStyle = "rgba(200,212,220,.55)";
  ctx.lineWidth = hair(0.9);
  strokeAlmucantar(0);
  ctx.restore();

  // метки сторон света — реальные направления, а не подписи по краям картинки
  const marks = [[0,"Ю"],[45,"ЮЗ"],[90,"З"],[135,"СЗ"],[180,"С"],[225,"СВ"],[270,"В"],[315,"ЮВ"]];
  ctx.save();
  ctx.font = labelFont(15);
  ctx.textAlign="center"; ctx.textBaseline="middle";
  const p={x:0,y:0};
  for (const [azFromSouth,lab] of marks){
    const A = azFromSouth*D2R;
    // единичный вектор на горизонте в горизонтальной системе (x=восток-запад, y=юг, z=верх)
    const g = {x:Math.sin(A), y:Math.cos(A), z:0};
    const v = {
      x: g.x*view.A11 + g.y*view.A12,
      y: g.x*view.A21 + g.y*view.A22 + g.z*view.A23,
      z: g.x*view.A31 + g.y*view.A32 + g.z*view.A33
    };
    if (v.y <= -0.985) continue;
    project(v,p);
    // отсев щедрый: метки у самого края менеджер подписей сдвинет внутрь,
    // а потерять сторону света хуже, чем показать её на пару градусов не там
    if (p.x < -0.08*view.w || p.x > 1.08*view.w ||
        p.y < -0.08*view.h || p.y > 1.08*view.h) continue;
    ctx.fillStyle = (lab.length===1) ? "rgba(200,212,220,.92)" : "rgba(200,212,220,.42)";
    label(lab, p.x, p.y+px(4.5, 0.2), ctx.fillStyle, 0);
    // нажатие по метке разворачивает камеру в эту сторону
    hitSpots.push({x:p.x, y:p.y, r:px(22,0.2), az:azFromSouth, lab});
  }
  ctx.restore();
}

function drawPolys(polys, style, width){
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  const p={x:0,y:0};
  for (const poly of polys){
    ctx.beginPath();
    let pen=false, px=0, py=0;
    for (let i=0;i<poly.ra.length;i++){
      const v = toCam(poly.ra[i], poly.dec[i]);
      // рвём линию под горизонтом и за спиной
      if (v.alt < -0.02 || v.y <= view.cut){ pen=false; continue; }
      project(v,p);
      // защита от скачка через полюс проекции
      if (pen && (Math.abs(p.x-px) > view.w*0.6 || Math.abs(p.y-py) > view.h*0.9)) pen=false;
      if (!pen){ ctx.moveTo(p.x,p.y); pen=true; } else ctx.lineTo(p.x,p.y);
      px=p.x; py=p.y;
    }
    ctx.stroke();
  }
}

/* размер звезды — comp_radius() из stmagf.h:211-217 (там это диаметр) */
function starRadius(mag){
  const d = 1 + Math.floor(2.0*(0.5 + Math.floor(magLimit) - mag));
  return Math.max(0.6, d/2);
}

function drawStars(){
  ctx.save();
  // масштаб точки — от фактического K, а не от cam.fov: в режиме купола
  // K вписывается по холсту и с cam.fov не связан вовсе
  const K180 = Math.max(view.w, view.h)/2;     // K при поле 180 градусов
  const zoom  = Math.max(1, view.K/K180);
  const scale = dprNow()*0.60 * Math.pow(zoom, 0.35);
  const p={x:0,y:0};
  for (let i=0;i<STARS.n;i++){
    const m = STARS.mag[i];
    if (m > magLimit) continue;
    // гаснут не разом, а по мере приближения к текущему пределу
    const a = Math.min(1, Math.max(0, (view.mlim + 0.6 - m)/1.2));
    if (a <= 0.02) continue;
    const v = toCam(starRA(i), starDec(i));
    if (v.alt < 0 || v.y <= view.cut) continue;
    project(v,p);
    if (p.x<-20||p.x>view.w+20||p.y<-20||p.y>view.h+20) continue;
    const r = starRadius(m)*scale;
    ctx.globalAlpha = a;
    ctx.fillStyle = opt.col ? SPECTR[Math.min(6, STARS.spec[i])] : "#ffffff";
    ctx.beginPath();
    ctx.arc(p.x,p.y,r,0,7);
    ctx.fill();
  }
  ctx.restore();
}

/* ── названия созвездий. Позиция — центроид видимых вершин фигуры,
   как в skyc.c:519-522,554. Имена из cns_namemap_ru (KOI8-R). ── */
/* куда попадает имя созвездия на холсте: заполняется при отрисовке,
   чтобы по имени можно было нажать и получить карточку */
let figSpots = [];
function drawFigureNames(){
  figSpots.length = 0;
  ctx.save();
  ctx.font = labelFont(13);
  ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillStyle="rgba(232,214,120,.85)";
  const p={x:0,y:0};
  for (const f of FIGS){
    let sx=0, sy=0, k=0;
    let minx=1e9, maxx=-1e9, miny=1e9, maxy=-1e9;
    for (const poly of f.polys){
      for (let i=0;i<poly.ra.length;i++){
        const v=toCam(poly.ra[i],poly.dec[i]);
        if (v.alt<0 || v.y<=view.cut) continue;
        project(v,p);
        if (p.x<0||p.x>view.w||p.y<0||p.y>view.h) continue;
        sx+=p.x; sy+=p.y; k++;
        if (p.x<minx) minx=p.x; if (p.x>maxx) maxx=p.x;
        if (p.y<miny) miny=p.y; if (p.y>maxy) maxy=p.y;
      }
    }
    if (k<2) continue;
    // крупные созвездия выкладываются раньше мелких
    const spread = Math.hypot(maxx-minx, maxy-miny);
    const lx = sx/k, ly = sy/k;
    label(f.ru, lx, ly, "rgba(232,214,120,.85)", 4 - Math.min(0.9, spread/view.w));
    /* область захвата по ширине надписи: подпись рисует раскладчик, но
       место известно уже здесь */
    figSpots.push({x:lx, y:ly, w:ctx.measureText(f.ru).width, h:labelPx(13), fig:f});
  }
  ctx.restore();
}

/* ─── сетки отключены, см. draw() ───────────────────────────────
/ * ── экваториальная сетка: часовые круги через 1ʰ, параллели через 10°
   (skyc.c:1137-1191, там же цвет 0,0.5,1) ── * /
function drawGrid(){
  ctx.save();
  ctx.strokeStyle="rgba(0,128,255,.42)";
  ctx.lineWidth=hair(0.8);
  const p={x:0,y:0};
  const line = pts => {
    ctx.beginPath();
    let pen=false, px=0, py=0;
    for (const [ra,dec] of pts){
      const v=toCam(ra,dec);
      if (v.alt<-0.02 || v.y<=view.cut){ pen=false; continue; }
      project(v,p);
      if (pen && (Math.abs(p.x-px)>view.w*0.6||Math.abs(p.y-py)>view.h*0.9)) pen=false;
      if (!pen){ ctx.moveTo(p.x,p.y); pen=true; } else ctx.lineTo(p.x,p.y);
      px=p.x; py=p.y;
    }
    ctx.stroke();
  };
  for (let h=0;h<24;h++){
    const pts=[]; for(let d=-80;d<=80;d+=2) pts.push([h,d]);
    line(pts);
  }
  for (let d=-80;d<=80;d+=10){
    const pts=[]; for(let h=0;h<=24;h+=0.25) pts.push([h%24,d]);
    line(pts);
  }
  ctx.restore();
}

/ * ── сетка высот: альмукантараты через 15° и вертикалы через 30°.
   Альмукантараты уже умеем рисовать аналитически (те же окружности,
   что у зари), вертикалы — полилинии через зенит. ── * /
function drawGridHoriz(){
  ctx.save();
  ctx.strokeStyle="rgba(150,195,215,.34)";
  ctx.lineWidth=hair(0.8);
  for (const a of [15,30,45,60,75]) strokeAlmucantar(a);
  const v={x:0,y:0,z:0}, p={x:0,y:0};
  for (let A=0; A<360; A+=30){
    const ar=A*D2R;
    ctx.beginPath();
    let pen=false, px=0, py=0;
    for (let alt=0; alt<=89.5; alt+=1.5){
      const c=Math.cos(alt*D2R);
      camFromHoriz({x:Math.sin(ar)*c, y:Math.cos(ar)*c, z:Math.sin(alt*D2R)}, v);
      if (v.y<=view.cut){ pen=false; continue; }
      project(v,p);
      if (pen && (Math.abs(p.x-px)>view.w*0.6||Math.abs(p.y-py)>view.h*0.9)) pen=false;
      if (!pen){ ctx.moveTo(p.x,p.y); pen=true; } else ctx.lineTo(p.x,p.y);
      px=p.x; py=p.y;
    }
    ctx.stroke();
  }
  ctx.restore();
}
─────────────────────────────────────────────────────────────── */


