

const rev360 = x => ((x%360)+360)%360;
const sinD = x => Math.sin(x*D2R), cosD = x => Math.cos(x*D2R);

function kepler(M, e){
  let E = M + (180/Math.PI)*e*sinD(M)*(1 + e*cosD(M));
  for (let n=0;n<12;n++){
    const dE = (E - (180/Math.PI)*e*sinD(E) - M)/(1 - e*cosD(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}
/* Солнце в прямоугольных эклиптических относительно ЗЕМЛИ. Отсюда же
   берётся положение самой Земли: вектор Земля→Солнце с обратным знаком
   и есть вектор Солнце→Земля. */
function sunRect(d){
  const w = 282.9404 + 4.70935e-5*d;
  const e = 0.016709 - 1.151e-9*d;
  const M = rev360(356.0470 + 0.9856002585*d);
  const E = M + (180/Math.PI)*e*sinD(M)*(1 + e*cosD(M));
  const x = cosD(E) - e, y = sinD(E)*Math.sqrt(1-e*e);
  const r = Math.hypot(x,y);
  const lon = rev360(Math.atan2(y,x)/D2R + w);
  return {x:r*cosD(lon), y:r*sinD(lon), r};
}

/* ── Где стоит наблюдатель ──────────────────────────────────────────
   Прежде движок считал всё от центра Земли: гелиоцентрические координаты
   планеты складывались с вектором Земля→Солнце, и получалось то, что
   видно с Земли. Теперь начало отсчёта задано явно — гелиоцентрическим
   вектором наблюдателя в астрономических единицах, в эклиптических
   прямоугольных координатах.

   Пока наблюдатель всегда на Земле, и для неё результат обязан
   совпадать с прежним ДО ПОСЛЕДНЕЙ ЦИФРЫ: Земля — это ровно −sunRect,
   и сложение с ним даёт ту же самую формулу, что была. Это проверяет
   стенд. Дальше сюда встанут Луна, Марс и свободная точка в
   пространстве, и весь остальной счёт останется прежним. */
/* Смещение наблюдателя от центра Земли, а.е., в эклиптических
   прямоугольных. Это не постоянные числа, а ФУНКЦИЯ времени: Луна летит
   вокруг Земли, и наблюдатель на ней обязан лететь вместе с ней. Пока
   стояли числа, стоило пустить ход — и он оставался висеть в пустоте
   там, где Луна была час назад.
   at говорит, на чём стоим; offset(d) — где это в пространстве. У Земли
   смещения нет вовсе, и obsHelio возвращает ровно то же, что прежде. */
/* Луна как место: её геоцентрический вектор на нужный миг, переведённый
   в эклиптические прямоугольные. Те же ряды Мееуса, что рисуют её на
   земном небе, — второго источника Луны в карте нет и не будет. */
function moonOffset(d){
  const jd = d + 2451543.5;
  const M = moonPos(jd);
  const eps = (23.439291 - 0.0130042*(jd-2451545)/36525)*D2R;
  const a = M.ra*15*D2R, dc = M.dec*D2R, cd = Math.cos(dc), r = M.dist/AU_KM;
  const xe = r*cd*Math.cos(a), ye = r*cd*Math.sin(a), ze = r*Math.sin(dc);
  return { x: xe, y: ye*Math.cos(eps) + ze*Math.sin(eps),
                  z: -ye*Math.sin(eps) + ze*Math.cos(eps) };
}
/* Земля в гелиоцентрических: вектор Солнце→Земля. У sunRect нет
   составляющей z — эклиптика по построению её плоскость. */
function earthHelio(d){
  const S = sunRect(d);
  return { x:-S.x, y:-S.y, z:0, r:S.r };
}
/* Ядро требует наблюдателя ЯВНО (V5d2): значение по умолчанию из
   state было бы тем же alias — вызов без аргумента молча читал бы
   текущее состояние вместо того, для которого считают. */
function требуетНаблюдателя(обс, кто){
  if (!обс || typeof обс.body !== "string")
    throw new Error(`${кто}: наблюдатель не передан`);
}
function _obsHelio(d, обс){
  требуетНаблюдателя(обс, "_obsHelio");
  const E = earthHelio(d);
  const o = обс.offset ? обс.offset(d) : null;
  const x = E.x + (o ? o.x : 0), y = E.y + (o ? o.y : 0), z = E.z + (o ? o.z : 0);
  /* moved говорит, сместился ли наблюдатель с центра Земли. Пока не
     сместился, Солнце и Луна считаются прежним путём — теми самыми
     рядами Мееуса, — и совпадение с прежним счётом точное, а не
     «в пределах ошибки». */
  return { x, y, z, r: Math.hypot(Math.hypot(x,y), z),
           moved: !!o };
}

function planetPos(P, d, обс){
  требуетНаблюдателя(обс, "planetPos");
  const g = c => c[0] + c[1]*d;
  const N=rev360(g(P[1])), i=g(P[2]), w=rev360(g(P[3])),
        a=g(P[4]), e=g(P[5]), M=rev360(g(P[6]));
  const E = kepler(M,e);
  const xv = a*(cosD(E)-e), yv = a*Math.sqrt(1-e*e)*sinD(E);
  const r = Math.hypot(xv,yv), v = Math.atan2(yv,xv)/D2R, u = v+w;
  let lon = rev360(Math.atan2(sinD(N)*cosD(u)+cosD(N)*sinD(u)*cosD(i),
                              cosD(N)*cosD(u)-sinD(N)*sinD(u)*cosD(i))/D2R);
  let lat = Math.atan2(sinD(u)*sinD(i),
                       Math.hypot(cosD(N)*cosD(u)-sinD(N)*sinD(u)*cosD(i),
                                  sinD(N)*cosD(u)+cosD(N)*sinD(u)*cosD(i)))/D2R;

  // возмущения от больших планет друг на друга
  const Mj=rev360(19.8950+0.0830853001*d), Ms=rev360(316.9670+0.0334442282*d),
        Mu=rev360(142.5905+0.011725806*d);
  if (P[0]==="Юпитер"){
    lon += -0.332*sinD(2*Mj-5*Ms-67.6) - 0.056*sinD(2*Mj-2*Ms+21)
         + 0.042*sinD(3*Mj-5*Ms+21) - 0.036*sinD(Mj-2*Ms)
         + 0.022*cosD(Mj-Ms) + 0.023*sinD(2*Mj-3*Ms+52) - 0.016*sinD(Mj-5*Ms-69);
  } else if (P[0]==="Сатурн"){
    lon += 0.812*sinD(2*Mj-5*Ms-67.6) - 0.229*cosD(2*Mj-4*Ms-2)
         + 0.119*sinD(Mj-2*Ms-3) + 0.046*sinD(2*Mj-6*Ms-69) + 0.014*sinD(Mj-3*Ms+32);
    lat += -0.020*cosD(2*Mj-4*Ms-2) + 0.018*sinD(2*Mj-6*Ms-49);
  } else if (P[0]==="Уран"){
    lon += 0.040*sinD(Ms-2*Mu+6) + 0.035*sinD(Ms-3*Mu+33) - 0.015*sinD(Mj-Mu+20);
  }

  const xh=r*cosD(lon)*cosD(lat), yh=r*sinD(lon)*cosD(lat), zh=r*sinD(lat);
  /* от наблюдателя, а не от центра Земли: вычитаем его гелиоцентрический
     вектор. Для земного наблюдателя это ровно прежнее сложение с sunRect */
  const O = _obsHelio(d, обс);
  const xg=xh-O.x, yg=yh-O.y, zg=zh-O.z;
  const obl = 23.4393 - 3.563e-7*d;
  const xe=xg, ye=yg*cosD(obl)-zg*sinD(obl), ze=yg*sinD(obl)+zg*cosD(obl);
  const dist = Math.sqrt(xg*xg+yg*yg+zg*zg);
  // фазовый угол: у Меркурия и Венеры поправка доходит до нескольких величин
  /* фазовый угол: расстояние наблюдателя от Солнца — третья сторона
     треугольника, и она теперь берётся у наблюдателя, а не у Земли */
  const ci = (r*r + dist*dist - O.r*O.r)/(2*r*dist);
  const ph = Math.acos(Math.max(-1,Math.min(1,ci)))/D2R;
  let dm = 0;
  switch (P[0]){
    case "Меркурий": dm = 0.0380*ph - 0.000273*ph*ph + 2e-6*ph*ph*ph; break;
    case "Венера":   dm = 0.0009*ph + 0.000239*ph*ph - 6.5e-7*ph*ph*ph; break;
    case "Марс":     dm = 0.016*ph; break;
    case "Юпитер":   dm = 0.005*ph; break;
    case "Сатурн": {
      dm = 0.044*ph;
      /* Кольца дают до полутора звёздных величин: раскрытые, они отражают
         больше самой планеты, а ребром почти исчезают. Без поправки блеск
         врал почти на целую величину — 1.1 вместо 0.3 в июне 2029.
         B — сатурноцентрическая широта Земли, то есть угол раскрытия
         колец; наклон плоскости колец i и долгота её узла Om — Meeus,
         «Astronomical Algorithms», гл. 45; поправка блеска — гл. 41. */
      const T  = (d - 1.5)/36525;                       // века от J2000
      const iR = 28.075216 - 0.012998*T + 0.000004*T*T;
      const Om = 169.508470 + 1.394681*T + 0.000412*T*T;
      const lam = Math.atan2(yg, xg)/D2R;               // геоцентрическая долгота
      const bet = Math.atan2(zg, Math.hypot(xg, yg))/D2R;
      const sinB = sinD(iR)*cosD(bet)*sinD(lam - Om) - cosD(iR)*sinD(bet);
      dm += -2.60*Math.abs(sinB) + 1.25*sinB*sinB;
      break;
    }
  }
  return {
    ra: rev360(Math.atan2(ye,xe)/D2R)/15,
    dec: Math.atan2(ze, Math.hypot(xe,ye))/D2R,
    dist,
    mag: P[7] + 5*Math.log10(r*dist) + dm
  };
}

/* ── Физика планет в кадре (P1) ──────────────────────────────────────
   Устойчивые ID — не русские имена: локализация не должна менять
   identity объекта. Только физика видимой даты и величина — ни
   пикселей, ни решений показа. planetPos остаётся чистым ядром: им же
   пользуются поиск станций и явления по произвольным датам. */
const PLANET_IDS = ["mercury","venus","mars","jupiter","saturn","uranus","neptune"];
/* Имена планет парами. В каталоге их только русские, а язык сюда, в
   астрономию, не пускают — и правильно: имя отдаётся парой, переводит
   её тот, кто рисует подпись. */
const PLANET_NAMES = [
  { ru: "Меркурий", en: "Mercury" }, { ru: "Венера",  en: "Venus" },
  { ru: "Марс",     en: "Mars" },    { ru: "Юпитер",  en: "Jupiter" },
  { ru: "Сатурн",   en: "Saturn" },  { ru: "Уран",    en: "Uranus" },
  { ru: "Нептун",   en: "Neptune" },
];
const PLANET_RADIUS_KM = [2439.7, 6051.8, 3389.5, 69911, 58232, 25362, 24622];
function derivePlanetSky(instant, обс){
  const d = julianDay(instant) - 2451543.5;
  return PLANETS.map((кат, i) => {
    const q = planetPos(кат, d, обс);
    return { id: PLANET_IDS[i], name: PLANET_NAMES[i], ra: q.ra, dec: q.dec, mag: q.mag };
  });
}

/* ── Сцена планет (P2): все решения показа — здесь. Границы в порядке:
   cut камеры, экранный запас ±40 px, горизонт в Горизонте.
   hiddenReason называет сработавшую границу — renderer'у он не нужен,
   стендам объясняет всё. Цвет — styleKey (id), не CSS-строка: палитру
   разворачивает красящая сторона. hitRadiusPx — ДОБАВКА к базовому
   радиусу указателя, как extra в старом объектном поиске.

   ПРЕДЕЛА ВЕЛИЧИНЫ ЗДЕСЬ НЕТ (PLANETS-0). Прежде первой границей стояло
   п.mag > frame.sky.mlim, и планета пропадала вместе с подписью и целью
   указателя. Предел величины — договор про ЗВЁЗДЫ: их в каталоге тысячи,
   и ползунок решает, сколько показывать. Планет семь, каждая — предмет
   разговора; Уран и Нептун исчезали от одного движения ползунка, и карта
   молчала о том, что они вообще есть. Планета показывается, если
   геометрически попадает в видимую часть кадра; величина остаётся в
   сцене (magnitude) как физика и правит РАЗМЕР диска, а не его наличие.

   НАЗВАННОЕ ПОСЛЕДСТВИЕ, ПРИНЯТОЕ ВЛАДЕЛЬЦЕМ: frame.sky.mlim смешивал
   три вещи — ползунок, зарю (limitingMag по высоте Солнца) и лунную
   засветку. Планет не касается ни одна из трёх: днём тоже показываются
   все семь, если геометрически видимы. Слой отвечает на вопрос «где
   находится планета», а не «увижу ли я её сейчас невооружённым глазом».
   Приглушение по светимости неба (alpha/faint/daylight) — отдельная
   будущая задача observational visibility, здесь её нет. */
const PLANET_COLOR = Object.fromEntries(PLANETS.map((к, i) => [PLANET_IDS[i], к[8]]));
function derivePlanetScene(frame, planetsSky, display){
  const f = frame.flat;
  const dpr = f.w / Math.max(1, f.cssW || f.w);
  const зазорМетки = frame.xf.px(4.5, 0.2);
  return planetsSky.map(п => {
    const общее = { id: п.id, name: п.name, magnitude: п.mag, styleKey: п.id };
    const спрятана = (why, след) => ({ ...общее, screen: null, glyph: "hidden",
      hiddenReason: why, aboveHorizon: false, alpha: 0, glyphRadiusPx: 0,
      labelOffsetPx: null, hitRadiusPx: 0,
      trailEligible: !!след, trailPoint: след || null });
    const w = frame.xf.ofDateToCamera(п.ra, п.dec);
    if (w.y <= frame.xf.cut) return спрятана("behind-camera");
    const q = {x:0,y:0}; frame.xf.project(w,q);
    if (q.x < -40 || q.x > f.w+40 || q.y < -40 || q.y > f.h+40)
      return спрятана("outside-viewport");
    const up = w.alt >= 0;
    /* Планеты под горизонтом нет на небе — нет и в Горизонте: там она
       рисовалась приглушённой ниже линии, то есть вид с земли показывал
       то, чего в это место неба не увидеть. В Карте небо показано как
       небесная сфера, и подгоризонтному там место есть — тем же правилом,
       что и у светил: вид решает, а не астрономия. */
    /* Планета под горизонтом не рисуется в Горизонте, но СЛЕД её живёт:
       круг — граница видимости, не край пути. Точка следа берётся из той
       же проекции, что и всё остальное. */
    if (!up && frame.xf.dome) return спрятана("below-horizon", {x: q.x, y: q.y});
    /* Размер — по БЛЕСКУ и увеличению, но не по пределу величин: предел
       решает, показывать ли планету, а не какой ей быть. Прежде Венера
       пухла вместе с открытием глубокого неба (радиус 5.5 при пределе 3,
       6.9 при 5, 7.6 при 6.5) — то есть тем сильнее, чем больше вокруг
       слабых звёзд. Отклик на увеличение теперь общий со звёздами. */
    const r = Math.max(1.2, markerRadius(п.mag, ОПОРА_ШКАЛЫ)*markerScale(frame.flat));
    return { ...общее, screen: {x: q.x, y: q.y}, glyph: "disc", hiddenReason: null,
             aboveHorizon: up, alpha: up ? 1 : 0.4, glyphRadiusPx: r,
             labelOffsetPx: { x: 0, y: -(r + зазорМетки) },
             hitRadiusPx: markerRadius(п.mag, ОПОРА_ШКАЛЫ)*dpr,
             trailEligible: true, trailPoint: {x: q.x, y: q.y} };
  });
}

/* Renderer планет (P3): исполняет сцену. Ни эфемерид, ни предела, ни
   cut, ни окна, ни горизонта — всё решено сценой; цвет — по styleKey
   через палитру каталога. */
function drawPlanetLayer(c, planetScene, display){
  if (!display.layers.pl) return;
  const живые = planetScene.filter(п => п.glyph !== "hidden");
  if (!живые.length) return;                 // пустой кадр — ни одной команды
  c.save();
  for (const п of живые){
    c.globalAlpha = п.alpha;
    c.fillStyle = PLANET_COLOR[п.styleKey];
    c.beginPath(); c.arc(п.screen.x, п.screen.y, п.glyphRadiusPx, 0, 7); c.fill();
  }
  c.restore();
}
/* Метки планет (P5a): та же модель, что у сторон света и светил.
   Тексты — имена каталога, отступ — из сцены, action:null — карточка
   планеты открывается объектным указателем (P5b), метка канала
   нажатий не имеет и не имела. */
/* Объектные цели планет (P5b): из сцены, дословно легаси-границы —
   предел и cut уже в glyph, наведение только над горизонтом (легаси
   отсекал alt<0 в самом hit-тесте); display.layers.pl и nam на
   кликабельность НЕ влияют — так вела себя старая голова, невидимая
   планета оставалась кликабельной, поведение сохранено и названо.
   ПРИНЯТАЯ УЗКАЯ ГРАНИЦА (названа @yoda): легаси не резал hit по
   экранному запасу ±40 — планета в полосе ~40–56 px за краем ловилась
   тапом у кромки; цель от сцены живёт только у видимого диска, полоса
   уходит. hitRadiusPx — добавка к базовому радиусу указателя. */
function derivePlanetObjectTargets(planetScene){
  const out = [];
  for (const п of planetScene){
    if (п.glyph !== "disc" || !п.aboveHorizon) continue;
    out.push({ id: п.id, kind: "planet", name: п.name, magnitude: п.magnitude,
               anchor: { ...п.screen }, hitRadiusPx: п.hitRadiusPx });
  }
  return out;
}

function derivePlanetMarks(planetScene, display, fontFor = labelFont){
  const marks = [];
  if (!display.layers.nam || !display.layers.pl) return marks;
  for (const п of planetScene){
    if (п.glyph === "hidden") continue;
    marks.push({ id: "planet-" + п.id, entityId: п.id, kind: "planet-label",
                 text: п.name, anchor: { ...п.screen },
                 offsetPx: { ...п.labelOffsetPx },
                 colorRole: п.aboveHorizon ? "planet-mark" : "planet-mark-dim",
                 font: fontFor(12), priority: 2, action: null });
  }
  return marks;
}


const PLANETS_EN = ["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune"];
