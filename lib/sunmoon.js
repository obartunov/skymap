/* ══════════════════════════════════════════════════════════════════
   Солнце и Луна.
   Положение Луны — Meeus, Astronomical Algorithms, гл. 47 (усечение
   ELP 2000-82); освещённая доля и позиционный угол светлого края —
   гл. 48. Те же две главы, по которым считает таблица Astronet.
   ══════════════════════════════════════════════════════════════════ */
const AU_KM = 149597870.7;
function obliq(T){ return (23.439291 - 0.0130042*T - 1.64e-7*T*T)*D2R; }

function sunLambda(jd){ return sunPos(jd).lam; }
function solarLon(date){
  return sunLambda(julianDay(date));
}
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
function sunSeen(jd, обс){
  требуетНаблюдателя(обс, "sunSeen");
  const O = _obsHelio(jd - 2451543.5, обс);
  if (!O.moved) return sunPos(jd);                 // Земля: прежний путь без изменений
  const s = fromRect({x:-O.x, y:-O.y, z:-O.z}, jd);
  return { ra:s.ra, dec:s.dec, R:s.dist, lam:sunPos(jd).lam };
}
/* Луна глазами наблюдателя: от Солнца к Луне минус от Солнца к нему.
   Луна в гелиоцентрических — это Земля плюс геоцентрический вектор Луны. */
function moonSeen(jd, обс){
  требуетНаблюдателя(обс, "moonSeen");
  const O = _obsHelio(jd - 2451543.5, обс);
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
/* V5c5: рамка наблюдателя приходит явно. Раньше бралась из зеркала
   view — то есть от последнего нарисованного кадра, каким бы он ни был.
   P1a: широта берётся ИЗ ТОЙ ЖЕ рамки, а не из общего состояния. Пока
   она читалась из cam.lat, расчёт для чужого наблюдателя молча смешивал
   его звёздное время с широтой текущего — и вычислить небо другого
   места как обычную функцию было нельзя.
   Запасного пути на глобаль нет намеренно: две семантики вызова у одной
   функции через месяц снова позволят случайно взять текущего
   наблюдателя. */
function moonTopo(M, obsFrame){
  if (!obsFrame) throw new Error("moonTopo: рамка наблюдателя не передана");
  if (!Number.isFinite(obsFrame.latitudeDeg))
    throw new Error("moonTopo: в рамке наблюдателя нет широты");
  return _moonTopo(M, observerVec(obsFrame.latitudeDeg, obsFrame.cth, obsFrame.sth));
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
   одной команды; disc — заполненный диск и наружное кольцо. Кольца-
   призрака под горизонтом больше нет: сцена его не производит, а
   renderer, умеющий то, чего никто не просит, — обещание, за которым
   ничего не стоит. */
function drawSunLayer(c, sunScene, display){
  if (!display.layers.sun) return;
  if (sunScene.glyph === "hidden") return;
  /* ТЕЛО, и только тело: настоящий поперечник, посчитанный сценой. Знак
     ушёл в отдельный слой поверх земли — он не Солнце, а помощь глазу,
     и землёй ему закрываться незачем. */
  const r = sunScene.bodyRadiusPx, p = sunScene.screen;
  if (!(r > 0)) return;
  /* Сжат ли диск — решила сцена; здесь только «1 или не 1». */
  const сжатие = sunScene.verticalScaleView;
  const овал = сжатие < 1;
  const φ = овал ? sunScene.upScreenRad : 0;
  const x = овал ? p.x + Math.cos(φ)*sunScene.centerOffsetView*r : p.x;
  const y = овал ? p.y + Math.sin(φ)*sunScene.centerOffsetView*r : p.y;
  c.save();
  c.globalAlpha = sunScene.alpha;
  c.fillStyle="#ffd85e";
  if (!овал){
    c.beginPath(); c.arc(p.x,p.y,r,0,7); c.fill();
  } else {
    /* Поворот у ctx.ellipse задаёт направление оси radiusX. Нам нужна
       вдоль вертикали ВТОРАЯ ось, поэтому к направлению «вверх»
       прибавляется прямой угол: radiusX ложится поперёк вертикали и
       остаётся прежним, сжимается только radiusY. */
    c.beginPath(); c.ellipse(x,y,r,r*сжатие,φ + Math.PI/2,0,7); c.fill();
  }
  c.restore();
}

/* Знак Солнца (SUN-SCALE): прежнее кольцо, получившее наконец честное
   имя. Он не фотосфера и не ореол — он показывает, ГДЕ Солнце, когда
   настоящий диск слишком мал, чтобы его заметить. Отсюда три свойства,
   и все три — следствия одного смысла:

     всегда круглый — рефракция деформирует тело, а не указатель;
     поверх земли  — землёй закрывается Солнце, а не знак, иначе доля
                     видимого снова зависела бы от нефизического размера;
     гаснет сам    — сила из сцены: сравнялся с телом, значит не нужен.

   Порядок вызова важен: этот слой идёт ПОСЛЕ земли и линии горизонта,
   а drawSunLayer — до них. */
function drawSunMarkerLayer(c, sunScene, display){
  if (!display.layers.sun) return;
  if (!sunScene || sunScene.glyph === "hidden") return;
  const сила = sunScene.markerAlpha;
  if (!(сила > 0.004)) return;                 // ниже этого он невидим и на глаз
  const r = sunScene.markerScalePx, p = sunScene.screen;
  c.save();
  c.globalAlpha = sunScene.alpha*сила;
  c.strokeStyle = "rgba(255,216,94,.35)";
  c.lineWidth = r*0.5;
  c.beginPath(); c.arc(p.x, p.y, r*1.45, 0, 7); c.stroke();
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
  /* СНАЧАЛА НЕПРОЗРАЧНЫЙ СИЛУЭТ. Освещённость — не прозрачность: тело
     твёрдое и закрывает собой всё, что за ним, при любой фазе. Прежде
     тёмная сторона рисовалась с alpha .9, и сквозь неё просвечивали
     звёзды — картинка физически невозможная. Маска кладётся первой, а
     вид (пепельный свет, освещённая часть, волосок лимба) ложится
     поверх неё и остаётся прежним. */
  c.fillStyle = "#0a0d14";
  c.beginPath(); c.arc(0,0,r,0,7); c.fill();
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

/* Сцена Земли на чужом небе (E2): решения показа дословно легаси —
   отсев только по cut (границ экрана легаси не резал), диск БЕЗ
   гашения под горизонтом (легаси alpha не трогал), радиус
   max(0.6·r, угловой·2K), поворот — сырое −chi без экранной поправки
   (легаси так и вращал; поправка по экрану — отдельное изменение
   поведения, не рефакторинг). */
function deriveEarthFromMoonScene(frame, earthSky, display){
  if (!earthSky) return null;
  const r = frame.xf.px(9, 0.3);
  const w = frame.xf.ofDateToCamera(earthSky.ra, earthSky.dec);
  if (!earthSky.up || w.y <= frame.xf.cut)
    return { id: "earth", screen: null, inProjection: false,
             aboveHorizon: earthSky.up, altitudeDeg: earthSky.alt,
             glyph: "hidden", alpha: 0, glyphRadiusPx: r,
             markGapPx: frame.xf.px(5, 0.2),
             phaseFraction: earthSky.k, trailEligible: false };
  const q = {x:0,y:0}; frame.xf.project(w,q);
  return { id: "earth", screen: {x: q.x, y: q.y}, inProjection: true,
           aboveHorizon: earthSky.up, altitudeDeg: earthSky.alt,
           glyph: "disc", alpha: 1,
           glyphRadiusPx: Math.max(r*0.6, earthSky.angRadiusDeg*frame.flat.K*2*D2R),
           markGapPx: frame.xf.px(5, 0.2),
           phaseFraction: earthSky.k,
           limbAngleScreenRad: -earthSky.chi,
           trailEligible: earthSky.up };
}

/* Renderer Земли (E2): исполняет сцену. Порядок дословно легаси:
   save → translate → тёмный диск → rotate → освещённая часть →
   restore; контура и пепла у Земли не было. */
function drawEarthLayer(c, earthScene, display){
  if (!display.layers.pl) return;
  if (!earthScene || earthScene.glyph === "hidden") return;
  const rE = earthScene.glyphRadiusPx;
  c.save();
  c.translate(earthScene.screen.x, earthScene.screen.y);
  /* Тот же договор, что у Луны: сперва непрозрачный силуэт, и только
     потом — вид. С Луны тёмная часть Земли просвечивала звёздами. */
  c.fillStyle = "#0a0d14";
  c.beginPath(); c.arc(0,0,rE,0,7); c.fill();
  c.fillStyle = "rgba(24,32,46,.92)";
  c.beginPath(); c.arc(0,0,rE,0,7); c.fill();
  const a = terminatorOffset(rE, earthScene.phaseFraction);
  c.rotate(earthScene.limbAngleScreenRad);
  c.fillStyle = "#7fa8dc";                       // голубая, как и есть
  c.beginPath();
  for (let i=0;i<=48;i++){
    const t=-Math.PI/2+Math.PI*i/48, x=rE*Math.cos(t), y=rE*Math.sin(t);
    i?c.lineTo(x,y):c.moveTo(x,y);
  }
  for (let i=0;i<=48;i++){
    const t=Math.PI/2-Math.PI*i/48;
    c.lineTo(-a*Math.cos(t), rE*Math.sin(t));
  }
  c.closePath(); c.fill();
  c.restore();
}

/* ── Форма видимого диска (REFRACTION-3) ─────────────────────────────
   Круглое тело у горизонта видно овальным: нижний край поднят воздухом
   сильнее верхнего. Это не новая физика — это тот же подъём, что уже
   двигает центр, применённый к РАЗНЫМ точкам одного диска. Своей
   формулы рефракции здесь нет и быть не должно: обе точки идут в ту же
   дверь показа, что и всё прочее.

   Отдаётся не геометрия, а три числа показа. Размер знака не меняется
   (это отдельная задача): поперёк остаётся прежний радиус, вдоль
   вертикали он умножается на verticalScaleView.

   Область применимости названа в самой модели (РЕФРАКЦИЯ_МОДЕЛЬ_ДО).
   Считать форму можно, только если В ОБЛАСТИ ВЕСЬ ДИСК, а не его
   центр: ниже −1° поправка живёт продолжением показа, и продолжение
   даёт качественно неверную форму — на стандартном восходе почти
   круглый диск вместо приплюснутого. Поэтому вне области — прежний
   круг, а не сглаженная неправда. Переход резкий; это принято. */
const КРУГЛЫЙ_ДИСК = { verticalScaleView: 1, upScreenRad: 0, centerOffsetView: 0 };

/* ── Есть ли над горизонтом видимая часть диска ───────────────────────
   Вопрос показа, а не астрономии, и вопрос именно о ПРОТЯЖЁННОМ теле.
   У точки он звучал просто: место, по которому рисуют, выше нуля или
   нет. У диска ответов три — весь под горизонтом, пересекает его,
   весь над ним, — и «видно ли что-нибудь» решает ВЕРХНИЙ край.

   Почему край, а не видимый центр: по центру Солнце появлялось бы на
   четыре минуты позже, чем взошло. Порог восхода −0.8333°, принятый в
   REFRACTION-1 отдельной константой, и есть «видимый верхний край на
   нуле», посчитанный этой же моделью: расхождение 1–10 секунд на
   широтах от Кито до Мурманска. Событие и показ сходятся не по общему
   числу, а по общей физике — и двойного учёта не возникает: событие
   по-прежнему считает истинную высоту центра, показ — видимый край.

   Продолжение показа (−2…−1°) здесь не нужно НИКОГДА: верхний край
   лежит в физической области модели всюду, где ответ может быть «да»
   (h_центра >= −1.2667° при радиусе 16′), а видно уже с −0.8406°.
   Формы это не касается — ей нужен ВЕСЬ диск, и её область начинается
   с −0.7333°. Полоса между ними законна: видно, но круглым.

   Астрономия не сдвинулась ни на бит: b.up и aboveHorizon остаются
   истинным полушарием. «Тело под горизонтом, а изображение видно» —
   это и есть рефракция, а не противоречие. */
const _крайГ = {x:0,y:0,z:0}, _крайК = {x:0,y:0,z:0};
function естьВидимаяЧасть(frame, b){
  const r = b.angRadiusDeg;
  if (!(r > 0)) return b.up;                    // без диска вопрос прежний
  const xf = frame.xf;
  xf.cameraToHorizontal(xf.ofDateToCamera(b.ra, b.dec), _крайГ);
  const ρ = Math.hypot(_крайГ.x, _крайГ.y);
  if (!(ρ > 1e-12)) return b.up;                // в зените края не выбрать
  const h = (b.alt + r)*D2R, c = Math.cos(h);
  _крайГ.x = _крайГ.x/ρ*c; _крайГ.y = _крайГ.y/ρ*c; _крайГ.z = Math.sin(h);
  xf.horizontalViewToCamera(_крайГ, _крайК);    // та же дверь показа
  return _крайК.altView > 0;
}
const _гор = {x:0,y:0,z:0}, _кр = {x:0,y:0,z:0}, _кам = {x:0,y:0,z:0}, _точка = {x:0,y:0};
const _точка2 = {x:0,y:0};

/* ── Настоящий поперечный радиус тела на экране ───────────────────────
   Сколько пикселей занимает НАСТОЯЩЕЕ Солнце там, где оно показано.

   Считается не «пикселей на градус × радиус», а той же проекцией, что
   рисует: берём показанный центр и точку лимба в стороне от него на
   угловой радиус, и меряем расстояние между ними на экране. Масштаб
   стереографики зависит от места в кадре — слабо (замерено 0.2% от
   центра до края), но зависит, и выводить размер из одного поля
   зрения значило бы считать его в другой точке, чем рисовать.

   Поперечный — вдоль альмукантарата, а не по вертикали: рефракция
   сжимает только вертикаль, и поперечник остаётся настоящим. Форму
   поверх него кладёт REFRACTION-3, ей этот радиус и есть основание:
       rx = поперечный,  ry = поперечный × verticalScaleView.

   Возвращает null, если мерить нечего (нет радиуса, зенит, за спиной). */
function поперечныйРадиусPx(frame, b){
  const xf = frame.xf, r = b.angRadiusDeg;
  if (!(r > 0)) return null;
  xf.cameraToHorizontal(xf.ofDateToCamera(b.ra, b.dec), _гор);
  const ρ = Math.hypot(_гор.x, _гор.y);
  if (!(ρ > 1e-12)) return null;                 // в зените «в стороне» не выбрать
  const z = Math.max(-1, Math.min(1, _гор.z)), c = Math.sqrt(1 - z*z);
  if (!(c > 1e-9)) return null;
  const ux = _гор.x/ρ, uy = _гор.y/ρ;
  const A = Math.atan2(ux, uy), dA = (r/c)*D2R;  // r по дуге → приращение азимута
  const точка = (угол, из) => {
    _кр.x = Math.sin(угол)*c; _кр.y = Math.cos(угол)*c; _кр.z = z;
    xf.horizontalViewToCamera(_кр, _кам);        // та же дверь показа
    if (_кам.y <= xf.cut) return null;
    xf.project(_кам, из);
    return из;
  };
  const ц = точка(A, _точка);
  if (!ц) return null;
  const цx = ц.x, цy = ц.y;                      // сняли сразу: черновик общий
  const л = точка(A + dA, _точка2);
  if (!л) return null;
  return Math.hypot(л.x - цx, л.y - цy);
}

function деформацияДиска(frame, b){
  const xf = frame.xf, f = frame.flat;
  if (!f.refract) return КРУГЛЫЙ_ДИСК;
  const rГрад = b.angRadiusDeg;
  if (!(rГрад > 0)) return КРУГЛЫЙ_ДИСК;
  const hЦентра = b.alt;                       // ИСТИННАЯ высота центра, градусы
  if (!(hЦентра - rГрад >= РЕФРАКЦИЯ_МОДЕЛЬ_ДО)) return КРУГЛЫЙ_ДИСК;
  /* Куда у этой точки «вверх». Азимут берём у ВИДИМОГО направления —
     он тот же, что у истинного: подъём азимут не меняет (это свойство
     видимоеНаправление, и оно проверено стендом). */
  xf.cameraToHorizontal(xf.ofDateToCamera(b.ra, b.dec), _гор);
  const ρ = Math.hypot(_гор.x, _гор.y);
  if (!(ρ > 1e-12)) return КРУГЛЫЙ_ДИСК;       // в зените вертикали нет
  const ux = _гор.x/ρ, uy = _гор.y/ρ;          // сняли сразу: _гор дальше переиспользуется
  /* Точка вертикального диаметра на экране. Черновики общие, поэтому
     числа снимаются НЕМЕДЛЕННО: держать три «результата» ссылками на
     один объект — это три одинаковых третьих точки и зелёный стенд. */
  const наЭкране = (hГрад, дверь) => {
    const c = Math.cos(hГрад*D2R);
    _кр.x = ux*c; _кр.y = uy*c; _кр.z = Math.sin(hГрад*D2R);
    дверь(_кр, _кам);
    if (_кам.y <= xf.cut) return null;
    xf.project(_кам, _точка);
    return [_точка.x, _точка.y];
  };
  const ВИД = (g, out) => xf.horizontalViewToCamera(g, out);
  const ГЕО = (g, out) => xf.horizontalToCamera(g, out);
  const вВид = наЭкране(hЦентра + rГрад, ВИД), нВид = наЭкране(hЦентра - rГрад, ВИД);
  const цВид = наЭкране(hЦентра, ВИД);
  /* Тот же диаметр БЕЗ подъёма — мерка, относительно которой сжатие и
     считается. Она берётся из той же проекции, а не из формулы: тогда
     отношение не зависит ни от поля, ни от места диска в кадре. */
  const вГео = наЭкране(hЦентра + rГрад, ГЕО), нГео = наЭкране(hЦентра - rГрад, ГЕО);
  if (!вВид || !нВид || !цВид || !вГео || !нГео) return КРУГЛЫЙ_ДИСК;
  const dx = вВид[0] - нВид[0], dy = вВид[1] - нВид[1];
  const вдоль = Math.hypot(dx, dy);
  const мерка = Math.hypot(вГео[0] - нГео[0], вГео[1] - нГео[1]);
  if (!(мерка > 0) || !(вдоль > 0)) return КРУГЛЫЙ_ДИСК;
  const upx = dx/вдоль, upy = dy/вдоль;
  /* Середина видимых краёв — НЕ видимый центр: верхний край поднят
     чуть слабее нижнего, и эллипс сдвинут относительно центра. Мелочь
     (доли процента радиуса), но она получается даром и врать незачем. */
  const смещение = (((вВид[0] + нВид[0])/2 - цВид[0])*upx
                  + ((вВид[1] + нВид[1])/2 - цВид[1])*upy) / (мерка/2);
  return { verticalScaleView: вдоль/мерка,
           upScreenRad: Math.atan2(dy, dx),
           centerOffsetView: смещение };
}

function deriveLuminaryScene(frame, display){
  const r = frame.xf.px(9, 0.3);
  const волос = frame.xf.hair(1);   // толщина линий — тоже решение сцены
  const посадка = (b, естьЧасть) => {
    const w = frame.xf.ofDateToCamera(b.ra, b.dec);
    /* Под горизонтом светила нет НА НЕБЕ — значит нет и в Горизонте.
       Прежде оно рисовалось приглушённым (кольцо у Солнца, тусклый диск у
       Луны) и подписывалось «-mark-dim»: вид с земли показывал то, чего в
       это место неба не увидеть, а на снимке со следом это выглядело как
       вторая Луна под линией горизонта. Отсутствие — тоже показание:
       пусто значит зашло.

       Но правило это про ВИД С ЗЕМЛИ. В Карте небо показано как небесная
       сфера, там место под горизонтом на экране есть, и объекту там место
       тоже: иначе миг равноденствия — один на всю Землю — нельзя было бы
       показать никому, у кого в этот час ночь. Разведено по frame.xf.dome:
       вид решает, а не астрономия. Поиск и наведение не менялись никогда. */
    /* За камерой точки нет вовсе: проекции там не существует, и никакой
       след через этот разрыв тянуть нельзя. */
    if (w.y <= frame.xf.cut)
      return { screen: null, inProjection: false,
               aboveHorizon: b.up, altitudeDeg: b.alt,
               glyph: "hidden", hiddenReason: "behind-camera",
               alpha: 0, glyphRadiusPx: r, hairPx: волос,
               trailEligible: false, trailPoint: null };
    const q = {x:0,y:0}; frame.xf.project(w,q);
    /* Кого показывать — решает переданный признак, а не b.up. У Солнца
       это видимый верхний край диска, у прочих тел — прежнее истинное
       полушарие: Луна мигрирует отдельной главой, у неё свои вопросы
       (меняющийся радиус, фазовый лимб, limbAngleOnScreen), и делать
       её заодно только потому, что посадка общая, нельзя. */
    const прячемПодГоризонтом = frame.xf.dome && !естьЧасть;
    /* СЛЕД ЖИВЁТ И ПОД ГОРИЗОНТОМ. Круг в Горизонте — граница ВИДИМОСТИ,
       а не край пространства: снаружи него тело не «за сферой», оно
       закрыто Землёй. Само тело там не рисуется (вид с земли не должен
       показывать то, чего не увидеть), но его путь никуда не делся —
       и точка следа считается ТОЙ ЖЕ проекцией, что и всё прочее.
       Второй геометрии «за кругом» нет и быть не может. */
    if (прячемПодГоризонтом)
      return { screen: null, inProjection: false,
               aboveHorizon: b.up, altitudeDeg: b.alt,
               glyph: "hidden", hiddenReason: "below-horizon",
               alpha: 0, glyphRadiusPx: r, hairPx: волос,
               trailEligible: true, trailPoint: {x:q.x, y:q.y} };
    return { screen: {x:q.x, y:q.y}, inProjection: true,
             aboveHorizon: b.up, altitudeDeg: b.alt, hiddenReason: null,
             glyphRadiusPx: r, hairPx: волос,
             trailEligible: true, trailPoint: {x:q.x, y:q.y} };
  };
  const ф = frame.sky;
  const sun = { id:"sun", ...посадка(ф.sun, естьВидимаяЧасть(frame, ф.sun)) };
  if (sun.inProjection){ sun.glyph = "disc"; sun.alpha = 1; }
  /* Форма диска — решение СЦЕНЫ, как и всё прочее: renderer не должен
     знать ни про высоту, ни про воздух, ни про предел модели. */
  const форма = sun.inProjection ? деформацияДиска(frame, ф.sun) : КРУГЛЫЙ_ДИСК;
  sun.verticalScaleView = форма.verticalScaleView;
  sun.upScreenRad       = форма.upScreenRad;
  sun.centerOffsetView  = форма.centerOffsetView;
  /* ТЕЛО и ЗНАК — две разные величины, и до SUN-SCALE они были одной.
     px(9, 0.3) никогда не был размером Солнца: это размер значка,
     который слегка подрастал при увеличении, чтобы не теряться. На
     широком поле он был крупнее настоящего диска в семь с лишним раз,
     на узком — вчетверо мельче. Пока мы спрашивали у него только «где
     Солнце», это сходило; но CULL и форма спрашивают «какая часть
     Солнца видна», и на этот вопрос значок отвечать не вправе.

     Тело — настоящий поперечник, посчитанный проекцией.
     Знак — прежний px(9, 0.3), теперь названный своим именем.
     Гаснет знак сам: пока тело мельче знака, знак нужен; сравнялись —
     он не нужен. Порог не выбран, он получается из отношения. */
  const тело = sun.inProjection ? поперечныйРадиусPx(frame, ф.sun) : null;
  sun.bodyRadiusPx  = тело;
  sun.markerScalePx = r;
  sun.markerAlpha   = тело === null ? 1
                    : Math.max(0, Math.min(1, 1 - тело/r));
  /* Чем крупнее нарисовано, от того и отступает подпись. */
  sun.glyphRadiusPx = Math.max(r, тело || 0);
  const moon = { id:"moon", ...посадка(ф.moon, ф.moon.up),   // Луна — прежним правилом
                 phaseFraction: ф.moon.k };
  if (moon.inProjection){
    moon.glyph = "disc"; moon.alpha = 1;
    moon.limbAngleScreenRad = limbAngleOnScreen(frame, ф.moon);
  }
  const ореол = display.lighting === "realistic" &&
                moon.inProjection && moon.aboveHorizon && ф.moon.loss > 0.05;
  moon.halo = { visible: ореол,
                radiusPx: ореол ? moon.glyphRadiusPx*(6 + 10*ф.moon.loss) : 0,
                alpha:    ореол ? Math.min(0.20, 0.10*ф.moon.loss) : 0 };
  const earth = deriveEarthFromMoonScene(frame, ф.earthFromMoon, display);
  return { sun, moon, earth };
}

/* ── рисование светил ── */
/* ── Legacy-мосты до C4/C5: след и подписи светил от СЦЕНЫ, Земля на
   лунном небе — отдельным явно названным вызовом (она отдельное
   светило сцены, не часть изображения Луны; полный перенос — C3E).
   Диски Солнца и Луны рисуют только drawSunLayer/drawMoonLayer. ── */
/* ── Модель точки следа (C4a): чистая функция кадра, сцены и display.
   Историю НЕ хранит, не рисует, ничего не чистит. Точка — только над
   горизонтом (trailEligible): дуга дня обязана начинаться восходом и
   кончаться заходом. Ключ id = entity:instantMs — повторная отрисовка
   одного физического момента не рождает второй точки (дедупликацию
   делает владелец истории). Цвет — семантической ролью, не CSS-строкой:
   красный режим и будущие стили красят ту же историю по-своему.
   dotPx — экранное свойство точки, как её screen: снято с кадра. */
/* P4: одна модель точек следа на всю солнечную систему — светила,
   Земля с Луны и семь планет одним механизмом; второй trail-движок не
   заводится. Планетная точка несёт styleKey: цвет разворачивает
   красящая сторона. */
/* Кому вести след. Прежде это решали слои: включён слой планет — идут
   все планеты сразу, и карта превращалась в лапшу. Теперь тела названы
   поимённо, а слои к следу отношения не имеют вовсе: видимость тела и
   существование его пути — разные вещи (Солнце ночью не исчезло, оно
   под горизонтом). Особый случай один: «след выбранного» — тогда ведём
   ровно то, что человек тронул на карте. */
function trailBodyWanted(entityId, display){
  const н = display.trail || {};
  /* Выбрано тело на карте — ведём его одно. */
  if (н.selected && н.selectedId) return н.selectedId === entityId;
  /* Названы тела руками — ведём названных. */
  const названы = н.bodies && Object.values(н.bodies).some(Boolean);
  if (названы) return !!н.bodies[entityId];
  /* НЕ НАЗВАН НИКТО — ведём как прежде, по слоям.

     Здесь была моя ошибка, и дорогая: пустой выбор означал «никого», и
     выключатель следа молча переставал работать. Человек включает
     «След» — и не происходит НИЧЕГО, без всякого объяснения; аналемма,
     дуги Солнца и петля Марса, которые след и показывают, тоже
     опустели. Выключатель, который иногда ничего не делает, хуже
     отсутствующего: он врёт.

     Поэтому пустой выбор — это «как было»: ведутся показанные тела.
     Стоит назвать хоть одно или тронуть тело на карте — правило сужается
     до названного. */
  if (entityId === "sun")  return !!display.layers.sun;
  if (entityId === "moon") return !!display.layers.moon;
  return !!display.layers.pl;
}
/* Знак узлового дня для мига следа: если этот местный день совпал с
   равноденствием или солнцестоянием, точка получает знак эклиптики
   вместо обычной крапинки. Дни года считаются один раз (узловыеДни их
   кэширует), а сравнение идёт по МЕСТНЫМ суткам: снимок привязан к
   местному часу, а не к UTC. */
const ЗНАКИ_УЗЛОВ = ["\u2648", "\u264B", "\u264E", "\u2651"];
function узловойЗнак(мс, frame){
  return узловойЗнакПоДолготе(мс, frame.observerFrame.longitudeEastDeg);
}
/* Та же мерка, но от одной долготы: врезке-календарю кадр не нужен, а
   заводить ей второй список узловых дней было бы ложью о том, что их
   два. Дни считает и кэширует узловыеДни — один владелец на всех. */
function узловойЗнакПоДолготе(мс, долготаВост){
  const сдвиг = (долготаВост/360)*86400000;
  const сутки = (t) => Math.floor((t + сдвиг)/86400000);
  const год = new Date(мс + сдвиг).getUTCFullYear();
  const дни = узловыеДни(год);
  const мой = сутки(мс);
  for (let i = 0; i < дни.length; i++)
    if (сутки(дни[i]) === мой) return { знак: ЗНАКИ_УЗЛОВ[i], узел: дни[i] };
  return null;
}

const _следВ = {x:0, y:0, z:0};
function deriveSolarSystemTrailSamples(frame, scene, display){
  const samples = [];
  if (!display.layers.trail) return samples;
  const мс = frame.time.instant.getTime();
  const небо = frame.sky;
  /* Точка следа хранится НАПРАВЛЕНИЕМ НА НЕБЕ, а не местом на экране.

     Прежде хранилось экранное место, и потому весь накопленный рисунок
     приходилось стирать при малейшем движении взгляда: повернул,
     приблизил, повернул телефон — и точки оказались бы не там, где
     надо. Человек видел это так: «след исчезает от любого касания».

     Направление берётся в горизонтальной системе и ТАКОЕ, КАКИМ ТЕЛО
     БЫЛО ПОКАЗАНО: cameraToHorizontal от того же вектора, что дал
     экранную точку, — то есть с поправкой за воздух, если показ её
     учитывал. След — запись показанного, и задним числом он не
     переписывается: переключение значка луча меняет то, что рисуется
     сейчас, а не то, что уже нарисовано.

     Место наблюдателя в направление входит: сменил город — прежние
     точки уже не про это небо, и буфер чистится (deriveTrailContextKey).
     А поворот, зум и размер окна теперь ни при чём. */
  const точка = (сц, entityId, colorRole, styleKey, тело) => {
    if (!trailBodyWanted(entityId, display)) return;
    if (!сц.trailEligible) return;                    // за камерой проекции нет
    if (!тело || !Number.isFinite(тело.ra) || !Number.isFinite(тело.dec)) return;
    frame.xf.cameraToHorizontal(frame.xf.ofDateToCamera(тело.ra, тело.dec), _следВ);
    if (!Number.isFinite(_следВ.x)) return;
    /* Точка помечается ЗНАЧЕНИЕМ ПАРАМЕТРА, по которому идёт след, и им
       же различается. Раньше ключом был миг: для следа во времени это
       верно, но в опыте с широтой миг заморожен, и все точки имели один
       ключ — каждая новая затирала предыдущую, и следа не возникало
       вовсе. Теперь ключ — параметр: время у временного следа, широта
       кадра у широтного. */
    const тр = frame.trace || { kind: "time", value: мс };
    const ключ = тр.kind === "time" ? String(мс)
               : тр.kind + ":" + (Number.isFinite(тр.value) ? тр.value.toFixed(4) : тр.value);
    samples.push({
      id: entityId + ":" + ключ, entityId, instantMs: мс,
      parameter: { kind: тр.kind, value: тр.value },
      sky: { x: _следВ.x, y: _следВ.y, z: _следВ.z },
      /* Узловой день — не точка, а знак: равноденствия и солнцестояния
         это концы и перекрестье восьмёрки, и на аналемме они обязаны
         читаться сразу, без пересчёта дат в уме. Знак берётся тот же,
         что стоит на самой эклиптике, — карта говорит об одном одним
         значком. */
      ...(entityId === "sun" ? узловойЗнак(мс, frame) : null),
      /* Над горизонтом или под ним — решает АСТРОНОМИЯ, а не расстояние
         от середины экрана: экранная геометрия отвечает за то, куда
         рисовать точку, и только за это. */
      aboveHorizon: !!сц.aboveHorizon,
      colorRole, ...(styleKey ? { styleKey } : {}) });
  };
  const л = scene.luminaries;
  точка(л.sun,  "sun",  "sun-trail",  null, небо.sun);
  точка(л.moon, "moon", "moon-trail", null, небо.moon);
  if (л.earth) точка(л.earth, "earth", "earth-trail", null, небо.earthFromMoon);
  const планетыНеба = new Map((небо.planets || []).map(п => [п.id, п]));
  for (const п of scene.planets)
    точка(п, п.id, "planet-trail", п.styleKey, планетыНеба.get(п.id));
  return samples;
}
const TRAIL_COLOR = { "sun-trail": "#ffd85e", "moon-trail": "#cfd3da", "earth-trail": "#7fa8dc" };
/* ── Renderer следа (C4c): рисует снимок истории, и только его.
   Не читает кадр, сцену, view и движок изнутри; не добавляет и не
   чистит точки. Цвет — по роли: красный режим красит историю через
   перехват fillStyle главного холста, как любой слой; в пиксельном
   буфере точки застывали тем цветом, каким легли. */
/* Под горизонтом — та же траектория, другая видимость: цвет прежний,
   яркость меньше. Пунктира не заводим: приглушение уже говорит всё, а
   вторая система обозначений просит объяснений, которых у неё нет. */
const TRAIL_DIM = 0.35;
const _следК = {x:0, y:0, z:0}, _следЭ = {x:0, y:0};
function drawTrailLayer(c, trailSnapshot, display, xf){
  if (!display.layers.trail) return;
  c.save();
  const было = c.globalAlpha;
  /* Толщина точки считается СЕЙЧАС, по нынешнему кадру: она про экран, а
     не про историю, и на другом увеличении должна быть другой. */
  const r = Math.max(1, xf.hair(1.3));
  for (const s of trailSnapshot){
    /* Точка хранится направлением, поэтому проецируется заново каждый
       кадр: поворот и зум её переносят, а не стирают. */
    xf.horizontalToCamera(s.sky, _следК);
    if (_следК.y <= xf.cut) continue;              // за спиной — не рисуем
    xf.project(_следК, _следЭ);
    c.fillStyle = s.colorRole === "planet-trail"
      ? PLANET_COLOR[s.styleKey] : (TRAIL_COLOR[s.colorRole] || "#cfd3da");
    c.globalAlpha = было*(s.aboveHorizon === false ? TRAIL_DIM : 1);
    if (s.знак){
      /* Узловой день — знаком, а не точкой. Кегль берём от той же
         толщины волоса, что и крапинки: знак обязан быть заметнее, но
         соразмерным следу, а не жить своей жизнью. */
      const кегль = Math.max(10, Math.round(r*8));
      c.save();
      c.font = `${кегль}px zodiac, serif`;      // тот же шрифт, что у эклиптики
      c.textAlign = "center"; c.textBaseline = "alphabetic";
      c.fillText(s.знак, _следЭ.x, _следЭ.y + кегль*0.36);
      c.restore();
      continue;
    }
    c.beginPath(); c.arc(_следЭ.x, _следЭ.y, r, 0, 7); c.fill();
  }
  c.globalAlpha = было;
  c.restore();
}
/* ── Метки светил (C5a): чистая модель по образцу сторон света.
   Формат текста — дословно легаси, заморожен эталонами в стенде:
   «Солнце», «Солнце −12°», «Луна 73%», «Луна −5°». action:null —
   у светил кликов не было, невидимых активных областей не создаём.
   Положение — ТОЛЬКО готовая точка сцены, повторной проекции нет;
   отступ — прежний, от радиуса глифа. */
/* Текст отдаётся ПАРОЙ языков, а не готовой строкой: язык в астрономию
   не пускают, и правильно — здесь считают положение, а не разговаривают.
   Переводит пару тот, кто ставит подпись (нормализатор марки). Форма
   строки прежняя, дословно: «Солнце», «Солнце −12°», «Луна 73%». */
const ИМЕНА_СВЕТИЛ = {
  sun:   { ru: "Солнце", en: "Sun" },
  moon:  { ru: "Луна",   en: "Moon" },
  earth: { ru: "Земля",  en: "Earth" },
};
function меткаСветила(имя, хвост){
  return { ru: `${имя.ru}${хвост}`, en: `${имя.en}${хвост}` };
}
/* ── Где кончается день ───────────────────────────────────────────────
   Стандартный порог восхода и захода Солнца: ИСТИННАЯ высота центра
   диска −0°50′. В нём сложены две разные величины:

       16′  видимый радиус диска — восходом считают появление
            ВЕРХНЕГО края, а не центра;
       34′  средняя рефракция у горизонта — атмосфера поднимает
            изображение почти на диаметр Солнца.

   Порог этот — на ИСТИННУЮ высоту, и рефракции в координатах карты от
   него не появляется: положение светила остаётся геометрическим. Так и
   надо: затмение не должно менять свою геометрию из-за атмосферы, а вот
   виден ли восход — должно.

   Что он меняет, измерено: заход в Москве отодвигается на 6–8 минут, в
   Петербурге до 11, а около 67° северной широты 22 расчётных дня
   полярной ночи превращаются в ноль. Маленький угол меняет не время
   события, а сам ответ.

   Чего он НЕ учитывает и не должен: высоту места наблюдения и настоящий
   горизонт с горами. Стандарт считает горизонт плоским и открытым; для
   КГО на 2100 метрах правда будет другой, и это отдельная работа —
   горизонт бывает математический, видимый, морской и горный.

   Сумерек это не касается: −6°, −12° и −18° — геометрические
   определения центра, и они остаются как были. */
const SUN_RISE_ALT_DEG = -0.8333;

function formatSunMark(sunScene){
  return меткаСветила(ИМЕНА_СВЕТИЛ.sun,
    sunScene.aboveHorizon ? "" : ` ${sunScene.altitudeDeg.toFixed(0)}°`);
}
function formatEarthMark(earthScene){
  return меткаСветила(ИМЕНА_СВЕТИЛ.earth,
    earthScene.aboveHorizon ? ` ${Math.round(earthScene.phaseFraction*100)}%`
                            : ` ${earthScene.altitudeDeg.toFixed(0)}°`);
}
function formatMoonMark(moonScene){
  return меткаСветила(ИМЕНА_СВЕТИЛ.moon,
    moonScene.aboveHorizon ? ` ${Math.round(moonScene.phaseFraction*100)}%`
                           : ` ${moonScene.altitudeDeg.toFixed(0)}°`);
}
function deriveLuminaryMarks(scene, display, fontFor = labelFont){
  const marks = [];
  if (!display.layers.nam) return marks;
  const метка = (сц, entityId, text) => marks.push({
    id: "luminary-" + entityId, entityId, kind: "luminary", text,
    anchor: { ...сц.screen },
    offsetPx: { x: 0, y: -сц.glyphRadiusPx*2.1 },
    colorRole: entityId + (сц.aboveHorizon ? "-mark" : "-mark-dim"),
    /* L1a: шрифт и приоритет назначает производитель — прежде их
       выдавала таблица рода внутри движка. Числа дословно её: 13 и 1. */
    font: fontFor(13), priority: 1, action: null });
  if (display.layers.sun && scene.sun.glyph !== "hidden" &&
      scene.sun.screen && Number.isFinite(scene.sun.screen.x))
    метка(scene.sun, "sun", formatSunMark(scene.sun));
  if (display.layers.moon && scene.moon.glyph !== "hidden" &&
      scene.moon.screen && Number.isFinite(scene.moon.screen.x))
    метка(scene.moon, "moon", formatMoonMark(scene.moon));
  if (display.layers.pl && scene.earth && scene.earth.glyph !== "hidden" &&
      scene.earth.screen && Number.isFinite(scene.earth.screen.x)){
    метка(scene.earth, "earth", formatEarthMark(scene.earth));
    // отступ Земли — легаси: над диском на радиус и зазор, не 2.1r
    marks[marks.length-1].offsetPx = { x: 0, y: -(scene.earth.glyphRadiusPx + scene.earth.markGapPx) };
  }
  return marks;
}

/* Renderer меток светил (C5b): передаёт адаптеру каждую метку ровно
   один раз, во входном порядке (порядок прибит стендом). Не форматирует,
   не проецирует, не решает существование, не мутирует, целей попадания
   не создаёт. */
/* ── Суточный путь Солнца (S1a) ───────────────────────────────────────
   Чистая астрономия: дата и наблюдатель на входе, высоты и азимуты на
   выходе. Ни камеры, ни холста, ни экранных координат — сцена и
   проекция разбираются с ними сами. Расчёт положения не новый: те же
   sunPos и sunSeen, что и у остального неба.

   Сутки отсчитываются от МЕСТНОЙ полуночи наблюдателя — от его долготы,
   а не от пояса устройства. Иначе для наблюдателя, чья долгота с поясом
   не совпадает, дуга начиналась бы не в полночь, а посреди ночи, и
   кульминация уезжала бы из середины (разведка, docs/solar-path-audit.md).
   Местная полночь берётся по среднему солнечному времени: гражданские
   пояса с их переводом стрелок разрывали бы годовую картину.

   Высота геометрическая, без рефракции: карта рисует истинное
   положение светила, и «касание горизонта» здесь — миг, когда центр
   диска геометрически на нуле. В жизни рефракция поднимает диск
   примерно на полградуса, и настоящий восход случается парой минут
   раньше. Это разница модели, названная вслух; поправка — отдельное
   решение, одно на все события карты.

   status различает три случая, которые нельзя путать: обычные сутки с
   восходом и заходом, полярный день (Солнце не заходит) и полярную ночь
   (не восходит). Без него дуга у высоких широт молча оставалась бы без
   событий, и стенд не отличил бы это от ошибки. */


/* L1a: renderLuminaryMarks и адаптер под старый label() сняты — марки
   идут в движок общим входом enqueueMarks, а форму держит normalizeMark. */

/* ── Узловые дни года ─────────────────────────────────────────────────
   Равноденствия и солнцестояния — не просто красивые даты: это концы и
   перекрестье восьмёрки. Шаг, подобранный по движению, легко
   перепрыгивает через них, и тогда у аналеммы нет ни верхней точки, ни
   нижней, ни середины — а именно они и есть то, ради чего смотрят.

   Поэтому выборка обязана В НИХ ПОПАДАТЬ: если очередной шаг
   перешагивает узловой день, он укорачивается ровно до него.

   Попадаем в ДЕНЬ, а не в мгновение: снимки идут в один и тот же час, и
   прыжок на точное мгновение равноденствия сдвинул бы час — восьмёрка
   бы дрогнула. Разница между «в этот день в 12:00» и самим мгновением
   не больше полусуток пути, то есть двух десятых градуса.

   Считаются четыре пересечения солнечной долготы (0, 90, 180, 270) один
   раз на год: искать их на каждый снимок значило бы гонять решатель по
   сотне раз за минуту хода. */
let _узлыГода = { год: null, дни: [] };
function узловыеДни(год){
  if (_узлыГода.год === год) return _узлыГода.дни;
  const дни = [0, 90, 180, 270].map((град) => {
    const срок = findCrossing({
      from: utcDateMs(год, 0, 1), to: utcDateMs(год + 1, 0, 2), step: 86400000,
      evaluate: (мс) => {
        let р = solarLon(new Date(мс)) - град;
        while (р > 180) р -= 360;
        while (р < -180) р += 360;
        return р;
      },
      level: 0, direction: "rising" });
    return срок.found ? срок.parameter : null;
  }).filter(Boolean);
  _узлыГода = { год, дни };
  return дни;
}

