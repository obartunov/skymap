/* ══════════════════════════════════════════════════════════════════
   Солнце и Луна.
   Положение Луны — Meeus, Astronomical Algorithms, гл. 47 (усечение
   ELP 2000-82); освещённая доля и позиционный угол светлого края —
   гл. 48. Те же две главы, по которым считает таблица Astronet.
   ══════════════════════════════════════════════════════════════════ */
const AU_KM = 149597870.7;
function obliq(T){ return (23.439291 - 0.0130042*T - 1.64e-7*T*T)*D2R; }

function sunLambda(jd){ return sunPos(jd).lam; }
function sunPos(jd){
  const T=(jd-2451545)/36525;
  const L0=280.46646+36000.76983*T+0.0003032*T*T;
  const M=(357.52911+35999.05029*T-0.0001537*T*T)*D2R;
  const C=(1.914602-0.004817*T-1.4e-5*T*T)*Math.sin(M)
        +(0.019993-0.000101*T)*Math.sin(2*M)+0.000289*Math.sin(3*M);
  const lam=((L0+C)%360)*D2R;
  const e=0.016708634-0.000042037*T, v=M+C*D2R;
  const R=1.000001018*(1-e*e)/(1+e*Math.cos(v));
  const eps=obliq(T);
  const ra=Math.atan2(Math.cos(eps)*Math.sin(lam), Math.cos(lam));
  const dec=Math.asin(Math.sin(eps)*Math.sin(lam));
  return {ra:((ra/D2R/15)%24+24)%24, dec:dec/D2R, R, lam:lam/D2R};
}

/* ── Солнце и Луна от наблюдателя ───────────────────────────────────
   sunPos и moonPos считают то, что видно из центра Земли: так написаны
   обе главы Мееуса. Пока наблюдатель на Земле, этого довольно; стоит
   ему сдвинуться — направления надо пересчитывать от его точки.

   Приём один и тот же: берём вектор от Солнца к объекту, вычитаем
   вектор от Солнца к наблюдателю, получаем вектор от наблюдателя к
   объекту. Для Земли смещение равно нулю, и вычитание возвращает
   исходные числа до последней цифры — это проверяет стенд. */
function eclRect(raH, decDeg, distAU, jd){        // экваториальные → эклиптические прямоугольные
  const eps = obliq((jd-2451545)/36525);
  const a = raH*15*D2R, d = decDeg*D2R, cd = Math.cos(d);
  const x = distAU*cd*Math.cos(a), y = distAU*cd*Math.sin(a), z = distAU*Math.sin(d);
  return { x, y: y*Math.cos(eps) + z*Math.sin(eps), z: -y*Math.sin(eps) + z*Math.cos(eps) };
}
function fromRect(v, jd){                          // и обратно
  const eps = obliq((jd-2451545)/36525);
  const y = v.y*Math.cos(eps) - v.z*Math.sin(eps);
  const z = v.y*Math.sin(eps) + v.z*Math.cos(eps);
  const n = Math.hypot(Math.hypot(v.x,y), z);
  return { ra: ((Math.atan2(y,v.x)/D2R/15)%24+24)%24, dec: Math.asin(z/n)/D2R, dist: n };
}
/* Солнце глазами наблюдателя: вектор на него — это минус вектор
   наблюдателя от Солнца. Расстояние R тоже становится его собственным. */
function sunSeen(jd){
  const O = obsHelio(jd - 2451543.5);
  if (!O.moved) return sunPos(jd);                 // Земля: прежний путь без изменений
  const s = fromRect({x:-O.x, y:-O.y, z:-O.z}, jd);
  return { ra:s.ra, dec:s.dec, R:s.dist, lam:sunPos(jd).lam };
}
/* Луна глазами наблюдателя: от Солнца к Луне минус от Солнца к нему.
   Луна в гелиоцентрических — это Земля плюс геоцентрический вектор Луны. */
function moonSeen(jd){
  const O = obsHelio(jd - 2451543.5);
  const M = moonPos(jd);
  if (!O.moved) return M;
  const g = eclRect(M.ra, M.dec, M.dist/AU_KM, jd);      // Земля → Луна
  const E = earthHelio(jd - 2451543.5);                  // Солнце → Земля
  const v = fromRect({x:E.x+g.x-O.x, y:E.y+g.y-O.y, z:E.z+g.z-O.z}, jd);
  return { ra:v.ra, dec:v.dec, dist:v.dist*AU_KM };
}
function moonPos(jd){
  const T=(jd-2451545)/36525;
  const Lp=218.3164477+481267.88123421*T-0.0015786*T*T;
  const D=(297.8501921+445267.1114034*T-0.0018819*T*T)*D2R;
  const M=(357.5291092+35999.0502909*T-0.0001536*T*T)*D2R;
  const Mp=(134.9633964+477198.8675055*T+0.0087414*T*T)*D2R;
  const F=(93.2720950+483202.0175233*T-0.0036539*T*T)*D2R;
  const S=Math.sin, C=Math.cos;
  const lon=Lp
    +6.288774*S(Mp)      +1.274027*S(2*D-Mp)   +0.658314*S(2*D)
    +0.213618*S(2*Mp)    -0.185116*S(M)        -0.114332*S(2*F)
    +0.058793*S(2*D-2*Mp)+0.057066*S(2*D-M-Mp) +0.053322*S(2*D+Mp)
    +0.045758*S(2*D-M)   -0.040923*S(M-Mp)     -0.034720*S(D)
    -0.030383*S(M+Mp)    +0.015327*S(2*D-2*F)  -0.012528*S(Mp+2*F)
    +0.010980*S(Mp-2*F)  +0.010675*S(4*D-Mp)   +0.010034*S(3*Mp)
    +0.008548*S(4*D-2*Mp);
  const lat=
     5.128122*S(F)       +0.280602*S(Mp+F)     +0.277693*S(Mp-F)
    +0.173237*S(2*D-F)   +0.055413*S(2*D-Mp+F) +0.046271*S(2*D-Mp-F)
    +0.032573*S(2*D+F)   +0.017198*S(2*Mp+F)   +0.009266*S(2*D+Mp-F)
    +0.008822*S(2*Mp-F)  +0.008216*S(2*D-M-F)  +0.004324*S(2*D-2*Mp-F);
  const dist=385000.56
    -20905.355*C(Mp)     -3699.111*C(2*D-Mp)   -2955.968*C(2*D)
    -569.925*C(2*Mp)     +246.158*C(2*D-2*Mp)  -152.138*C(2*D-M-Mp)
    -170.733*C(2*D+Mp)   -204.586*C(2*D-M)     -129.620*C(M)
    +108.743*C(D)        +104.755*C(M+Mp);
  const eps=obliq(T), lr=((lon%360)+360)%360*D2R, br=lat*D2R;
  const ra=Math.atan2(S(lr)*C(eps)-Math.tan(br)*S(eps), C(lr));
  const dec=Math.asin(S(br)*C(eps)+C(br)*S(eps)*S(lr));
  return {ra:((ra/D2R/15)%24+24)%24, dec:dec/D2R, dist};
}

/* ── Топоцентрическая Луна ──
   moonPos даёт геоцентрические координаты, а наблюдатель смещён от центра
   Земли на её радиус. При расстоянии до Луны около 60 радиусов сдвиг
   доходит до градуса: для Москвы за июль 2026 в среднем 49.5', в максимуме
   60.9'. Это больше любой ошибки самих формул, поэтому обязательно.
   Для планет тот же параллакс не превышает 18" — им можно пренебречь. */
const RE_KM = 6378.14;
/* Смещение наблюдателя от центра Земли — по явным параметрам: широта и
   косинус/синус звёздного времени приходят снаружи (из кадра), глобалей
   здесь нет. Обёртки над view/cam остаются у нижних непереведённых
   вызовов — тот же идиом, что _j2000ToCamera / drawPolysWith. */
function observerVec(latDeg, cth, sth){
  const phi = latDeg*D2R;
  const u = Math.atan(0.99664719*Math.tan(phi));
  const rsp = 0.99664719*Math.sin(u);      // высотой над уровнем моря пренебрегаем
  const rcp = Math.cos(u);
  return { x: rcp*cth, y: rcp*sth, z: rsp };
}
function _moonTopo(M, o){
  const a = M.ra*15*D2R, d = M.dec*D2R, cd = Math.cos(d);
  const r = M.dist/RE_KM;
  const x = cd*Math.cos(a)*r - o.x;
  const y = cd*Math.sin(a)*r - o.y;
  const z = Math.sin(d)*r    - o.z;
  const n = Math.hypot(Math.hypot(x,y), z);
  return { ra: ((Math.atan2(y,x)/D2R/15)%24+24)%24,
           dec: Math.asin(z/n)/D2R,
           dist: n*RE_KM };
}
function moonTopo(M){
  return _moonTopo(M, observerVec(cam.lat, view.cth, view.sth));
}

/* гл. 48: освещённая доля k и позиционный угол светлого края chi */
function moonPhase(sun, moon){
  const sa=sun.ra*15*D2R, sd=sun.dec*D2R, ma=moon.ra*15*D2R, md=moon.dec*D2R;
  const cpsi=Math.sin(sd)*Math.sin(md)+Math.cos(sd)*Math.cos(md)*Math.cos(sa-ma);
  const psi=Math.acos(Math.max(-1,Math.min(1,cpsi_(cpsi))));
  const Rk=sun.R*AU_KM;
  const i=Math.atan2(Rk*Math.sin(psi), moon.dist-Rk*cpsi);
  const chi=Math.atan2(Math.cos(sd)*Math.sin(sa-ma),
                       Math.sin(sd)*Math.cos(md)-Math.cos(sd)*Math.sin(md)*Math.cos(sa-ma));
  return {k:(1+Math.cos(i))/2, chi};
}
function cpsi_(x){ return x; }

/* Экранный угол светлого края — по преобразованиям КАДРА (C2): модель
   светил хранит готовый поворот, renderer ничего не проецирует сам.
   Позиционный угол chi отсчитывается от
   севера к востоку; экранные направления на север и восток берём из
   самой проекции — она конформна, углы переносятся без искажения. */
function _brightLimbAngle(xf, M, chi, p){
  const d=0.02, pn={x:0,y:0}, pe={x:0,y:0};
  const vN=xf.ofDateToCamera(M.ra, Math.min(89.5, M.dec+d)); xf.project(vN,pn);
  const vE=xf.ofDateToCamera(M.ra + d/15/Math.cos(M.dec*D2R), M.dec); xf.project(vE,pe);
  const nx=pn.x-p.x, ny=pn.y-p.y, ex=pe.x-p.x, ey=pe.y-p.y;
  const ln=Math.hypot(nx,ny)||1, le=Math.hypot(ex,ey)||1;
  return Math.atan2(Math.cos(chi)*ny/ln + Math.sin(chi)*ey/le,
                    Math.cos(chi)*nx/ln + Math.sin(chi)*ex/le);
}

/* Экранный угол светлого края Луны — чистая функция кадра: только
   frame.xf и физика Луны из frame.sky.moon (ra/dec/chi). */
function limbAngleOnScreen(frame, moon){
  const p = {x:0,y:0};
  frame.xf.project(frame.xf.ofDateToCamera(moon.ra, moon.dec), p);
  return _brightLimbAngle(frame.xf, moon, moon.chi, p);
}

/* ── Сцена светил (C2): проекция и решение показа ─────────────────────
   frame.sky.sun/moon — физика; здесь из неё строится screen-space
   модель: за cut камеры → hidden; Солнце под горизонтом — не диск, а
   кольцо-призрак (видно, откуда заря); Луна под горизонтом гасится до
   0.42, но не прячется. Ореол — источник потери предела: только в
   режиме «как видно» (display.lighting === "realistic" — канон, не
   opt.day), над горизонтом и при ощутимой потере; сила — из той же
   moon.loss, что и в mlim, иначе картинка разошлась бы с расчётом.
   Размер дисков — прежний условный px(9, 0.3): физический angRadiusDeg
   лежит в sky, но менять внешний вид — не дело рефакторинга.
   trailEligible — свойство ТЕКУЩЕЙ проекции (объект может дать точку
   следа); накопление истории — дело движка следа (C4). */
/* Пепельный свет: тёмная часть Луны не черна, её освещает Земля.
   Земля светит тем ярче, чем меньше освещена сама Луна (фазы
   противоположны, у новолуния Земля почти полная) — отсюда (1 − k);
   гасим на широком серпе, где рядом с ним глаз пепел уже не различает.
   Чистая функция своих аргументов, геометрия прежняя. */
function earthshineIntensity(k){
  return Math.max(0, 1 - k) * Math.max(0, 1 - k*3.2);
}
/* Полуось эллипса терминатора со знаком: −r у новолуния, 0 в четверть,
   +r в полнолуние. Чистая функция, геометрия прежняя. */
function terminatorOffset(radiusPx, k){
  return radiusPx*(2*k - 1);
}

/* Renderer Солнца (C3a): исполняет решение сцены, не принимает новых.
   Получает ТОЛЬКО сцену и display — полный кадр renderer'у не даётся,
   чтобы у него не было власти читать физику и проекцию. hidden — ни
   одной команды; disc — заполненный диск и наружное кольцо;
   below-horizon-ring — только кольцо с прозрачностью сцены. */
function drawSunLayer(c, sunScene, display){
  if (!display.layers.sun) return;
  if (sunScene.glyph === "hidden") return;
  const r = sunScene.glyphRadiusPx, p = sunScene.screen;
  c.save();
  if (sunScene.glyph === "disc"){
    c.globalAlpha = sunScene.alpha;
    c.fillStyle="#ffd85e";
    c.beginPath(); c.arc(p.x,p.y,r,0,7); c.fill();
    c.strokeStyle="rgba(255,216,94,.35)"; c.lineWidth=r*0.5;
    c.beginPath(); c.arc(p.x,p.y,r*1.45,0,7); c.stroke();
  } else {                                   // below-horizon-ring
    c.globalAlpha = sunScene.alpha;
    c.strokeStyle="rgb(255,216,94)"; c.lineWidth=sunScene.hairPx*1.1;
    c.beginPath(); c.arc(p.x,p.y,r*0.8,0,7); c.stroke();
  }
  c.restore();
}

/* Renderer Луны (C3b): исполняет решение сцены, новых не принимает —
   lighting, loss, высоту и moonUp здесь проверять нельзя, всё уже
   решено в C2. Порядок команд прибит гейтом:
   save → translate → ореол → rotate(лимб) → тёмный диск (пепел) →
   освещённая часть → контур → restore. Ореол круглый, поворот ему
   безразличен; его сила и радиус берутся дословно из сцены. */
function drawMoonLayer(c, moonScene, display){
  if (!display.layers.moon) return;
  if (moonScene.glyph === "hidden") return;
  const r = moonScene.glyphRadiusPx, k = moonScene.phaseFraction;
  c.save();
  c.translate(moonScene.screen.x, moonScene.screen.y);
  if (moonScene.halo.visible){
    const R = moonScene.halo.radiusPx, a = moonScene.halo.alpha;
    const g = c.createRadialGradient(0,0,r*0.9, 0,0,R);
    g.addColorStop(0,   `rgba(150,170,210,${a.toFixed(3)})`);
    g.addColorStop(0.45,`rgba(140,160,200,${(a*0.35).toFixed(3)})`);
    g.addColorStop(1,   "rgba(130,150,190,0)");
    c.fillStyle = g;
    c.beginPath(); c.arc(0,0,R,0,7); c.fill();
  }
  c.rotate(moonScene.limbAngleScreenRad);
  c.globalAlpha = moonScene.alpha;
  /* Пепельный свет: цвет голубоватый, и это не украшение. Тихов в
     Пулкове снимал пепельный свет через светофильтры и нашёл избыток
     фиолетовых лучей: рассеянный земной атмосферой свет синее прямого
     солнечного — отсюда он заключил, что Земля из космоса голубоватая,
     за полвека до того, как это увидели своими глазами. Поэтому синяя
     составляющая растёт вдвое быстрее красной. */
  const пепел = earthshineIntensity(k);
  const t0 = 40 + 34*пепел, t1 = 44 + 48*пепел, t2 = 50 + 76*пепел;
  c.fillStyle=`rgba(${t0.toFixed(0)},${t1.toFixed(0)},${t2.toFixed(0)},.9)`;
  c.beginPath(); c.arc(0,0,r,0,7); c.fill();
  // освещённая часть: полукруг лимба + полуэллипс терминатора
  const a=terminatorOffset(r, k);
  c.fillStyle="#f2f1e8";
  c.beginPath();
  for (let i=0;i<=48;i++){
    const t=-Math.PI/2+Math.PI*i/48, x=r*Math.cos(t), y=r*Math.sin(t);
    i?c.lineTo(x,y):c.moveTo(x,y);
  }
  for (let i=0;i<=48;i++){
    const t=Math.PI/2-Math.PI*i/48;
    c.lineTo(-a*Math.cos(t), r*Math.sin(t));
  }
  c.closePath(); c.fill();
  c.strokeStyle="rgba(200,205,215,.45)"; c.lineWidth=moonScene.hairPx*0.6;
  c.beginPath(); c.arc(0,0,r,0,7); c.stroke();
  c.restore();
}

function deriveLuminaryScene(frame, display){
  const r = frame.xf.px(9, 0.3);
  const волос = frame.xf.hair(1);   // толщина линий — тоже решение сцены
  const посадка = (b) => {
    const w = frame.xf.ofDateToCamera(b.ra, b.dec);
    if (w.y <= frame.xf.cut)
      return { screen: null, inProjection: false,
               aboveHorizon: b.up, altitudeDeg: b.alt,
               glyph: "hidden", alpha: 0, glyphRadiusPx: r, hairPx: волос,
               trailEligible: false };
    const q = {x:0,y:0}; frame.xf.project(w,q);
    return { screen: {x:q.x, y:q.y}, inProjection: true,
             aboveHorizon: b.up, altitudeDeg: b.alt,
             glyphRadiusPx: r, hairPx: волос, trailEligible: b.up };
  };
  const ф = frame.sky;
  const sun = { id:"sun", ...посадка(ф.sun) };
  if (sun.inProjection){
    sun.glyph = sun.aboveHorizon ? "disc" : "below-horizon-ring";
    sun.alpha = sun.aboveHorizon ? 1 : 0.42;
  }
  const moon = { id:"moon", ...посадка(ф.moon),
                 phaseFraction: ф.moon.k };
  if (moon.inProjection){
    moon.glyph = "disc";
    moon.alpha = moon.aboveHorizon ? 1 : 0.42;
    moon.limbAngleScreenRad = limbAngleOnScreen(frame, ф.moon);
  }
  const ореол = display.lighting === "realistic" &&
                moon.inProjection && moon.aboveHorizon && ф.moon.loss > 0.05;
  moon.halo = { visible: ореол,
                radiusPx: ореол ? moon.glyphRadiusPx*(6 + 10*ф.moon.loss) : 0,
                alpha:    ореол ? Math.min(0.20, 0.10*ф.moon.loss) : 0 };
  return { sun, moon };
}

/* ── рисование светил ── */
/* точка светила. Под горизонтом не выбрасываем — гасим: где Солнце,
   надо видеть всегда, иначе непонятно, откуда заря и когда рассвет.
   out.up сообщает, над горизонтом оно или под. */
function skyPoint(ra,dec,out){
  const v=ofDateToCamera(ra,dec);   // светила и планеты уже в координатах даты
  if (v.y<=view.cut) return null;
  out.up  = v.alt>=0;
  out.alt = Math.asin(Math.max(-1,Math.min(1,v.alt)))/D2R;
  return project(v,out);
}
function drawLuminaries(){
  const jd=julianDay(cam.date);
  const S=sunSeen(jd);
  const Mg=moonSeen(jd), M=moonTopo(Mg), ph=moonPhase(S,Mg);   // фаза от геоцентра
  const r = px(9, 0.3);
  const p={x:0,y:0}, pn={x:0,y:0}, pe={x:0,y:0};
  ctx.save();
  ctx.font = labelFont(13);
  ctx.textAlign="center";

  // Солнце
  if (opt.sun && skyPoint(S.ra,S.dec,p)){
    /* точка в буфер следа — только над горизонтом: дуга дня обязана
       начинаться восходом и кончаться заходом */
    if (opt.trail && p.up) trailDot(p.x, p.y, "#ffd85e");
    if (p.up){
      ctx.fillStyle="#ffd85e";
      ctx.beginPath(); ctx.arc(p.x,p.y,r,0,7); ctx.fill();
      ctx.strokeStyle="rgba(255,216,94,.35)"; ctx.lineWidth=r*0.5;
      ctx.beginPath(); ctx.arc(p.x,p.y,r*1.45,0,7); ctx.stroke();
    } else {
      ctx.strokeStyle="rgba(255,216,94,.42)"; ctx.lineWidth=hair(1.1);
      ctx.beginPath(); ctx.arc(p.x,p.y,r*0.8,0,7); ctx.stroke();
    }
    if (opt.nam){
      ctx.fillStyle = p.up ? "rgba(255,216,94,.9)" : "rgba(255,216,94,.5)";
      label(p.up ? "Солнце" : `Солнце ${p.alt.toFixed(0)}°`, p.x, p.y-r*2.1, ctx.fillStyle, 1);
    }
  }

  // Луна: тёмный диск, поверх — освещённая часть
  if (opt.moon && skyPoint(M.ra,M.dec,p)){
    if (opt.trail && p.up) trailDot(p.x, p.y, "#cfd3da");
    /* Ореол засветки. Полная Луна высоко в небе съедает около двух
       звёздных величин — это уже учтено в пределе видимости, но небо
       вокруг неё при этом оставалось таким же чёрным, как вдали. Мягкое
       пятно показывает, откуда взялась потеря. Сила берётся из той же
       величины, что и потеря звёзд, — иначе картинка разошлась бы с
       расчётом. Только в режиме «как видно» и только ночью. */
    const mg = view.moonUp;
    if (opt.day && mg && mg.loss > 0.05 && p.up){
      const R = r*(6 + 10*mg.loss);
      const g = ctx.createRadialGradient(p.x,p.y,r*0.9, p.x,p.y,R);
      const a = Math.min(0.20, 0.10*mg.loss);
      g.addColorStop(0,   `rgba(150,170,210,${a.toFixed(3)})`);
      g.addColorStop(0.45,`rgba(140,160,200,${(a*0.35).toFixed(3)})`);
      g.addColorStop(1,   "rgba(130,150,190,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x,p.y,R,0,7); ctx.fill();
    }
    // экранное направление на север и восток берём из самой проекции:
    // она конформна, поэтому углы переносятся без искажения
    // шим глобалей до C3: старый renderer умрёт вместе с ним
    const ang = _brightLimbAngle({ofDateToCamera, project}, M, ph.chi, p);
    ctx.save();
    ctx.globalAlpha = p.up ? 1 : 0.42;
    ctx.translate(p.x,p.y); ctx.rotate(ang);
    /* Пепельный свет: тёмная часть Луны не черна, её освещает Земля.
       Виден он только у тонкого серпа — не потому, что Земля меняет
       яркость, а потому, что рядом с широким серпом глаз его уже не
       различает, да и сама Луна тогда далеко от Солнца и наблюдается на
       светлом небе. Отсюда и русское «старая Луна в объятиях молодой».

       Земля светит на Луну тем ярче, чем меньше освещена сама Луна:
       фазы противоположны, у новолуния Земля для лунного неба почти
       полная. Поэтому берём долю (1 − k) — и гасим на широком серпе,
       где он всё равно не читается. */
    const пепел = Math.max(0, 1 - ph.k) * Math.max(0, 1 - ph.k*3.2);
    /* Цвет — голубоватый, и это не украшение. Тихов в Пулкове снимал
       пепельный свет через разные светофильтры и нашёл в нём избыток
       фиолетовых лучей: рассеянный земной атмосферой свет синее прямого
       солнечного. Отсюда он заключил, что Земля из космоса должна
       выглядеть голубоватым диском — за полвека до того, как это увидели
       своими глазами. Поэтому синяя составляющая растёт вдвое быстрее
       красной. */
    const t0 = 40 + 34*пепел, t1 = 44 + 48*пепел, t2 = 50 + 76*пепел;
    ctx.fillStyle=`rgba(${t0.toFixed(0)},${t1.toFixed(0)},${t2.toFixed(0)},.9)`;
    ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.fill();
    // освещённая часть: полукруг лимба + полуэллипс терминатора
    const a=r*(2*ph.k-1);
    ctx.fillStyle="#f2f1e8";
    ctx.beginPath();
    for (let i=0;i<=48;i++){
      const t=-Math.PI/2+Math.PI*i/48, x=r*Math.cos(t), y=r*Math.sin(t);
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    for (let i=0;i<=48;i++){
      const t=Math.PI/2-Math.PI*i/48;
      ctx.lineTo(-a*Math.cos(t), r*Math.sin(t));
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle="rgba(200,205,215,.45)"; ctx.lineWidth=hair(0.6);
    ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.stroke();
    ctx.restore();
    if (opt.nam){
      ctx.fillStyle = p.up ? "rgba(230,232,238,.9)" : "rgba(230,232,238,.5)";
      label(p.up ? `Луна ${Math.round(ph.k*100)}%`
                 : `Луна ${p.alt.toFixed(0)}°`, p.x, p.y-r*2.1, ctx.fillStyle, 1);
    }
  }

  /* Земля. С Земли её, разумеется, не видно, а вот с Луны она главное,
     что есть на небе: вчетверо шире нашей Луны, висит почти неподвижно и
     проходит фазы, обратные лунным, — когда у нас новолуние, там полная
     Земля. Рисуем тем же приёмом, что Луну: тёмный диск, поверх —
     освещённая часть. Цвет голубоватый, по Тихову. */
  if (body.at !== "earth" && opt.pl){
    const O = obsHelio(jd - 2451543.5), E = earthHelio(jd - 2451543.5);
    const seen = fromRect({x:E.x-O.x, y:E.y-O.y, z:E.z-O.z}, jd);
    if (skyPoint(seen.ra, seen.dec, p)){
      if (opt.trail && p.up) trailDot(p.x, p.y, "#7fa8dc");
      /* Угловой радиус: земной радиус, делённый на расстояние. С Луны
         выходит около 57′ — вчетверо больше лунного диска у нас. */
      const rad = Math.atan(RE_KM/(seen.dist*AU_KM))/D2R;
      const rE = Math.max(r*0.6, rad*view.K*2*D2R);
      /* Фаза Земли обратна лунной: считаем её тем же путём, поменяв
         местами роли — освещённая доля со стороны наблюдателя. */
      const S = sunSeen(jd);
      const ph = moonPhase(S, {ra:seen.ra, dec:seen.dec, dist:seen.dist*AU_KM});
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = "rgba(24,32,46,.92)";
      ctx.beginPath(); ctx.arc(0,0,rE,0,7); ctx.fill();
      const a = rE*(2*ph.k-1);
      ctx.rotate(-ph.chi);
      ctx.fillStyle = "#7fa8dc";                       // голубая, как и есть
      ctx.beginPath();
      for (let i=0;i<=48;i++){
        const t=-Math.PI/2+Math.PI*i/48, x=rE*Math.cos(t), y=rE*Math.sin(t);
        i?ctx.lineTo(x,y):ctx.moveTo(x,y);
      }
      for (let i=0;i<=48;i++){
        const t=Math.PI/2-Math.PI*i/48;
        ctx.lineTo(-a*Math.cos(t), rE*Math.sin(t));
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
      if (opt.nam){
        ctx.fillStyle = p.up ? "rgba(160,196,240,.95)" : "rgba(160,196,240,.5)";
        label(p.up ? `Земля ${Math.round(ph.k*100)}%` : `Земля ${p.alt.toFixed(0)}°`,
              p.x, p.y - rE - px(5,0.2), ctx.fillStyle, 1);
      }
    }
  }
  ctx.restore();
}


