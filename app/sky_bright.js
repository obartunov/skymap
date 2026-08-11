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
/* Sky-часть кадра (шаг 8): чистая функция — момент, наблюдатель, режим
   дневного неба, ручной предел величин и преобразования кадра входят
   параметрами, глобалей нет. Возвращает { sunAlt, level, mlim, glow,
   moonUp }; deriveFrame кладёт это в frame.sky, слои звёзд/МП/светил
   будут читать оттуда. */
function computeSkyState(instant, observer, dayOn, magnitudeLimit, xf, obsFrame){
  const jd = julianDay(instant);
  const S = sunPos(jd);
  const v = xf.ofDateToCamera(S.ra, S.dec);
  const sunAlt = Math.asin(Math.max(-1,Math.min(1,v.alt)))/D2R;
  /* ── Данные светил (C1): renderer не должен знать, откуда они
     взялись. Считаются ВСЕГДА — диски рисуются и при выключенном
     дневном небе; Луна — топоцентрическая, по вектору наблюдателя
     кадра; фаза — от геоцентра, как и прежде (для фазы параллакс
     ничтожен). chi — позиционный угол яркого лимба от небесного
     севера; его экранный поворот — дело проекции, то есть C2/C3. */
  const Ss = sunSeen(jd, observer);
  const альт = (ra, dec) => {
    const w = xf.ofDateToCamera(ra, dec);
    return Math.asin(Math.max(-1,Math.min(1,w.alt)))/D2R;
  };
  const sAlt = альт(Ss.ra, Ss.dec);
  const sun = { ra: Ss.ra, dec: Ss.dec, alt: sAlt, up: sAlt >= 0,
                angRadiusDeg: 0.26667/Ss.R };
  const Mg = moonSeen(jd, observer);
  const M  = _moonTopo(Mg, observerVec(observer.latitudeDeg, obsFrame.cth, obsFrame.sth));
  const ph = moonPhase(Ss, Mg);
  const mAlt = альт(M.ra, M.dec);
  const moon = { ra: M.ra, dec: M.dec, alt: mAlt, up: mAlt >= 0,
                 k: ph.k, chi: ph.chi,
                 angRadiusDeg: Math.atan(1737.4/M.dist)/D2R, distKm: M.dist, loss: 0 };
  /* ── Земля на чужом небе (E1): физика — в кадре, renderer ничего не
     считает. Ворота дословно легаси: любой не-земной наблюдатель
     (body.at !== "earth"), не только Луна. Наблюдатель — этого кадра,
     через _obsHelio с явным параметром. Фаза Земли обратна лунной:
     тот же moonPhase с переставленными ролями. */
  const earthFromMoon = observer.body !== "earth" ? (() => {
    const d = jd - 2451543.5;
    const O = _obsHelio(d, observer), E = earthHelio(d);
    const seen = fromRect({x: E.x - O.x, y: E.y - O.y, z: E.z - O.z}, jd);
    const фаза = moonPhase(Ss, {ra: seen.ra, dec: seen.dec, dist: seen.dist*AU_KM});
    const alt = альт(seen.ra, seen.dec);
    return { ra: seen.ra, dec: seen.dec, alt, up: alt >= 0,
             k: фаза.k, chi: фаза.chi, distAu: seen.dist,
             angRadiusDeg: Math.atan(RE_KM/(seen.dist*AU_KM))/D2R };
  })() : null;
  const planets = derivePlanetSky(instant, observer);   // P1: семь тел, физика даты
  /* Без воздуха рассеивать свет нечему: небо чёрное при любом Солнце,
     звёзды видны днём, зари не бывает. Поэтому на теле без атмосферы
     режим «как видно на небе» совпадает со «всегда ночь» — и это не
     упрощение, а то, что там и увидишь. */
  if (!dayOn || !observer.air)
    return { sunAlt, level: 0, mlim: magnitudeLimit, glow: 1,
             sun, moon, earthFromMoon, planets, moonUp: { alt:-90, k:0, loss:0 } };
  const level = sunAlt>=0 ? 1 : Math.max(0, 1 + sunAlt/18);
  let mlim = Math.min(magnitudeLimit, limitingMag(sunAlt));
  // заря сильнее всего не в полдень, а на закате: днём фон и так светлый
  const glow = sunAlt>=0 ? 1 - 0.65*Math.min(sunAlt,6)/6 : Math.max(0, 1 + sunAlt/18);
  moon.loss = _moonLoss(mAlt, ph.k, sunAlt);
  const moonUp = { alt: mAlt, k: ph.k, loss: moon.loss };
  mlim = Math.min(mlim, magnitudeLimit - moon.loss);
  return { sunAlt, level, mlim, glow, sun, moon, earthFromMoon, planets, moonUp };
}
/* Адаптер прежнего имени: собственные движения (каталожный кэш по дате,
   не кадр) — и переписывание frame.sky в view для непереведённых
   читателей. Небо приходит в кадре, отдельного вызова больше нет —
   кадр к этому моменту свежий; сам он ничего не считает. */
/* Засветка от Луны. Полная Луна высоко в небе съедает около двух звёздных
   величин: слабые звёзды тонут, и настоящее тёмное небо бывает только в
   новолуние или пока Луна под горизонтом. Прежде карта этого не знала
   вовсе — в полнолуние показывала те же 5.0 величины, что и в безлунную
   ночь.

   Считаем грубо, но по делу: потеря растёт с освещённой долей и с высотой
   Луны над горизонтом. Полная Луна в зените — минус два, у горизонта
   почти ничего: свет идёт через толщу воздуха и рассеивается в стороне.
   Днём поправки нет — там солнечный фон на порядки сильнее.
   Точная модель (Krisciunas & Schaefer, 1991) требует прозрачности
   атмосферы и углового расстояния до каждой звезды; для карты это
   излишне, а вот исчезновение слабых звёзд в полнолуние — то, что видно
   глазом. */
/* Потеря предела от Луны — из уже посчитанных кадром высоты, фазы и
   Солнца; эфемериды здесь не пересчитываются (C1: один расчёт на кадр). */
function _moonLoss(mAlt, k, sunAlt){
  if (mAlt <= 0 || sunAlt > -6) return 0;
  /* высотный множитель: у горизонта свет ослаблен и рассеивается в
     стороне, к зениту действует в полную силу */
  const byAlt = Math.min(1, Math.sin(mAlt*D2R)/Math.sin(40*D2R));
  /* по фазе — не линейно: у полной Луны блеск резко выше, чем у
     половины (оппозиционный эффект), потому берём степень.
     Потерю в предел величин вписывает computeSkyState. */
  return 2.0 * Math.pow(k, 2.2) * byAlt;
}
const lerp = (a,b,t)=>Math.round(a+(b-a)*t);
/* Слой зари на договоре шага 8: яркость и уровень — из frame.sky,
   геометрия заливки — по плоскому срезу кадра, грубость — по профилю
   frame.render.quality, а не по прямому moving(): слой не знает ни про
   пальцы, ни про ход времени. Гашение — display.layers.day: заря есть
   только в режиме дневного неба, как и прежний вызов if (opt.day). */
function drawGradientLayer(c, frame, display){
  if (!display.layers.day) return;
  const tw = frame.sky.glow;
  if (tw <= 0.004) return;
  const lv = Math.pow(frame.sky.level, 1.5);
  // цвет у горизонта: ночью синева зари, днём наоборот побледнее фона
  const bg = [lerp(0,84,lv),  lerp(0,132,lv),  lerp(0,197,lv)];
  const hz = [lerp(0,170,lv), lerp(0,196,lv),  lerp(GRAD_MAX,228,lv)];
  /* На ходу полос вчетверо меньше. Заря — плавная растяжка, её ступени
     и так неразличимы; на ходу тем более, а девяносто шесть заливок за
     кадр карта отдаёт даром. После остановки рисуется полностью. */
  const steps = frame.render.quality === "interactive" ? GRAD_STEPS/4 : GRAD_STEPS;
  for (let k=0;k<steps;k++){
    const a = GRAD_TOP*k/steps;
    const t = tw*(1 - k/steps);
    const цвет = `rgb(${lerp(bg[0],hz[0],t)},${lerp(bg[1],hz[1],t)},${lerp(bg[2],hz[2],t)})`;
    _fillRegion(c, a, цвет, false, frame.flat);
  }
}

/* земля: не пейзаж, а просто «ниже сюда не видно». Чёрное небо и чёрная
   земля неразличимы, поэтому у земли свой тон. Слой на договоре шага 8:
   яркость — из frame.sky.level, заливка — frame.xf.fillRegion. Гашения
   по display нет сознательно: горизонт — единственная привязка к месту,
   рисуется всегда (см. draw()). */
/* Земля — вид С ЗЕМЛИ и только он. В Горизонте всё ниже кромки закрыто
   почвой, и это правда: там её и видно. В Карте небо показано как небесная
   сфера, и заливка закрашивала подгоризонтную половину НЕПРОЗРАЧНО —
   поверх уже нарисованных эклиптики, экватора и следов.

   Стоило это дорого и молча: сюжет про равноденствие показывал подписанное
   Солнце в пустоте, потому что обе линии, пересечение которых он и
   объясняет, были закрашены землёй ровно в точке пересечения. Пиксельная
   проверка при этом честно давала «разницы нет» — линии рисовались и тут
   же скрывались.

   Линия горизонта остаётся в обоих видах: она ориентир, а не поверхность. */
function drawGroundLayer(c, frame, display){
  if (!frame.xf.dome) return;
  const lv=Math.pow(frame.sky.level,1.2);
  frame.xf.fillRegion(c, 0, `rgb(${lerp(10,58,lv)},${lerp(12,62,lv)},${lerp(14,66,lv)})`, true);
}

/* линия горизонта: тот же альмукантарат 0°, что у края земли, — оба из
   одного среза кадра, расходиться им не из чего */
function drawHorizonLineLayer(c, frame, display){
  c.save();
  c.strokeStyle = "rgba(200,212,220,.55)";
  c.lineWidth = frame.xf.hair(0.9);
  frame.xf.strokeAlmucantar(c, 0);
  c.restore();
}


/* ── Стороны света: модель меток (шаг B2 по @yoda) ──────────────────
   Вычисление положения отделено от рисования, действие — от проверки
   попаданий; метки и нажатия питаются ОДНИМ массивом. Азимут наружу —
   компасный, от севера: таблица держит azN, а вектор в горизонтальной
   системе (x=восток-запад, y=юг) строится по углу от юга azN+180.
   Прежний код хранил в hitSpots угол от юга и писал его в компасный
   cam.azimuthNorthDeg — нажатие на «С» поворачивало на юг; модель с
   декларативным действием этот перевёртыш закрывает, стенд держит
   семантику: наведение по action ставит метку в центр экрана. */
function deriveHorizonMarks(frame, display){
  if (!display.layers.nam) return [];
  const f = frame.flat, out = [], p = {x:0,y:0};
  const ИМЕНА = [[0,"С"],[45,"СВ"],[90,"В"],[135,"ЮВ"],[180,"Ю"],[225,"ЮЗ"],[270,"З"],[315,"СЗ"]];
  for (const [azN, text] of ИМЕНА){
    const A = (azN + 180)*D2R;
    const g = {x:Math.sin(A), y:Math.cos(A)};              // z=0: горизонт
    const v = { x: g.x*f.A11 + g.y*f.A12,
                y: g.x*f.A21 + g.y*f.A22,
                z: g.x*f.A31 + g.y*f.A32 };
    if (v.y <= -0.985) continue;
    frame.xf.project(v,p);
    // отсев щедрый: метки у самого края менеджер подписей сдвинет внутрь,
    // а потерять сторону света хуже, чем показать её на пару градусов не там
    if (p.x < -0.08*f.w || p.x > 1.08*f.w ||
        p.y < -0.08*f.h || p.y > 1.08*f.h) continue;
    out.push({ id: "horizon-" + azN, kind: "horizon-label", text, azimuthNorthDeg: azN,
               anchor: { x: p.x, y: p.y },                 // M0: единое поле якоря
               /* L1a: сдвиг подписи под точку — свойство марки, прежде его
                  добавлял renderer при вызове движка */
               offsetPx: { x: 0, y: frame.xf.px(4.5, 0.2) },
               hitRadiusPx: frame.xf.px(22, 0.2),          // радиус цели — свойство метки
               font: labelFont(15),
               /* L1a: главные стороны ярче — это РОЛЬ, а не число в
                  priority; priority теперь значит только ключ раскладки */
               colorRole: text.length === 1 ? "horizon-mark" : "horizon-mark-dim",
               priority: 0,
               action: { type: "SET_CAMERA_AZIMUTH", azimuthNorthDeg: azN } });
  }
  return out;
}

/* L1a: отдельного renderer'а меток сторон света больше нет — марка
   несёт всё, что ему требовалось (шрифт, роль, сдвиг), и уходит в
   движок общим входом enqueueMarks. */

/* Индекс попаданий строится из той же модели: только добавляет, чистит
   владелец кадра. */
/* M0: единый договор — цель строится из anchor любой метки; кадр
   больше не нужен, радиус цели несёт сама метка. */
function appendHitTargets(hitIndex, marks){
  for (const m of marks){
    /* action:null — метка без действия: цели не создаём, иначе пустая
       область перехватывала бы тап и путала ближайший hit */
    if (!m.action) continue;
    hitIndex.push({ id: m.id, x: m.anchor.x, y: m.anchor.y,
                    r: m.hitRadiusPx, text: m.text, action: m.action });
  }
}

/* Эклиптика — путь Солнца по небу, то есть плоскость земной орбиты,
   продолженная на сферу. По ней же ходят Луна и планеты, отклоняясь на
   единицы градусов: без этой линии видно, что светила идут цепочкой, но
   не видно, по чему именно. Оттого она и нужна библиотеке явлений.

   Строим прямо из определения: точки с эклиптической широтой ноль,
   долгота от 0 до 360°. Наклон берём на дату — он медленно убывает, и на
   тысячелетних промежутках это заметно. Координаты получаются на ту же
   дату, что и у Солнца с планетами, иначе линия разошлась бы с ними.
   Точки равноденствий отмечаем: в них эклиптика пересекает экватор, и
   именно от весенней ведётся счёт прямых восхождений. */
/* Эклиптика строится в координатах ДАТЫ — она в них и определена
   (широта ноль, наклон на jd). Рисуется поэтому через ofDateToCamera:
   прогон через j2000ToCamera применял бы прецессию J2000→дата ВТОРОЙ раз.
   Линию это почти прощало — плоскость эклиптики к прецессии
   инвариантна, точки лишь скользили вдоль неё, — а вот метки
   равноденствий уезжали на всю лишнюю прецессию: 0.36° к 2026 году.
   Стенд h13 сторожит и линию на экране, и метку. */
/* Слой эклиптики на договоре шага 8. Дата — из кадра (frame.precession.jd),
   а не из cam; преобразование — ofDateToCamera кадра, и выбор системы
   держится одним символом ECLIPTIC_SYSTEM: стенд h13 крепится к нему и
   краснеет при подмене на J2000 (та самая двойная прецессия меток).
   Метчик приходит параметром: движок меток — шаг 9, но глобалей слой не
   читает уже сейчас. */
const ECLIPTIC_SYSTEM = "ofDateToCamera";   // координаты ДАТЫ; эклиптика в них определена
/* Опорные точки эклиптики и их знаки. Имена исторические: две тысячи
   лет назад точки лежали в этих созвездиях. */
/* Знак, и высота его СОБСТВЕННОГО центра над базовой линией в долях
   кегля — из метрик встроенного шрифта. Знаки нарисованы над базовой
   линией и занимают лишь около 0.7 кегля, а холст при textBaseline
   "middle" целится в середину между ascent и descent (у этого шрифта
   0.455 кегля). Без поправки знак садится ниже своей точки почти на
   десятую кегля, а у Козерога — вдвое сильнее: у него есть хвост ниже
   базовой линии, и центр глифа лежит заметно ниже прочих. */
const ЗНАКИ_ЭКЛИПТИКИ = [[0, "\u2648", 0.3625], [90, "\u264B", 0.357],
                         [180, "\u264E", 0.348], [270, "\u2651", 0.261]];
const СЕРЕДИНА_ШРИФТА = 0.455;

function drawEclipticLayer(c, frame, display){
  if (!display.layers.ecl) return;
  const jd = frame.precession.jd;
  const eps = obliq((jd - 2451545)/36525);
  const se = Math.sin(eps), ce = Math.cos(eps);
  const точка = (lamDeg) => {
    const l = lamDeg*D2R, sl = Math.sin(l), cl = Math.cos(l);
    return { ra: ((Math.atan2(cl*0 + sl*ce, cl)/D2R/15)%24+24)%24,
             dec: Math.asin(sl*se)/D2R };
  };
  const xfT = frame.xf[ECLIPTIC_SYSTEM];
  const poly = { ra: [], dec: [] };
  for (let l = 0; l <= 360; l += 2){ const t = точка(l); poly.ra.push(t.ra); poly.dec.push(t.dec); }
  drawPolysWith(c, frame.xf, [poly],
                цветРазметки([232,196,110,.55], [92,48,0,1], frame),
                frame.xf.hair(0.9), xfT);
  /* Отметки опорных точек — их знаки. Прежде подпись висела над линией,
     которая в этом месте ничем не отличается от любого другого, и где
     именно стоит точка, приходилось угадывать. Знак ставится прямо на
     линию: он говорит то же, что подпись, но без слов — и потому
     понятен независимо от языка.
     Шрифт свой, встроенный (см. style.css): системные шрифты на части
     устройств этих знаков не содержат вовсе и рисуют пустой
     прямоугольник. */
  const p = {x:0, y:0};
  c.save();
  c.fillStyle = цветРазметки([232,196,110,.95], [92,48,0,1], frame);
  c.textAlign = "center"; c.textBaseline = "middle";
  /* Размер знака идёт за ползунком подписей, как и сами подписи: знак
     здесь такая же надпись, только без слов. */
  /* Кегль крупнее подписи: знаки занимают около 0.7 своего кегля, и при
     одинаковом числе выглядели бы вдвое мельче слов рядом. */
  const кегль = Math.round(labelPx(14));
  c.font = `${кегль}px zodiac, serif`;
  for (const [l, знак, центр] of ЗНАКИ_ЭКЛИПТИКИ){
    const t = точка(l), v = xfT(t.ra, t.dec);
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v, p);
    c.fillText(знак, p.x, p.y - (СЕРЕДИНА_ШРИФТА - центр)*кегль);
  }
  c.restore();
}

/* L1b: подписи точек равноденствий — обычные марки. Раньше слой звал
   движок подписей напрямую, минуя договор; геометрия та же, ни одной
   точки заново не проецируется — та же формула, что у линии выше.
   Кегль 13 и приоритет 3 — дословно прежние (L0). */
/* Четыре опорные точки эклиптики на дату кадра: долгота, экваториальные
   координаты и человеческое имя. Одна дверь на всех — рисунок, подписи и
   указатель. Разъедься они, знак стоял бы в одном месте, а нажималось бы
   в другом. */
function эклиптическиеТочки(frame){
  const jd = frame.precession.jd;
  const eps = obliq((jd - 2451545)/36525);
  const se = Math.sin(eps), ce = Math.cos(eps);
  const юг = state.observer.latitudeDeg < 0;
  const подписи = {
    0:   юг ? "осеннее равноденствие"  : "весеннее равноденствие",
    90:  юг ? "зимнее солнцестояние"   : "летнее солнцестояние",
    180: юг ? "весеннее равноденствие" : "осеннее равноденствие",
    270: юг ? "летнее солнцестояние"   : "зимнее солнцестояние",
  };
  return [0, 90, 180, 270].map(l => {
    const рад = l*D2R, sl = Math.sin(рад), cl = Math.cos(рад);
    return { l, name: подписи[l],
             ra: ((Math.atan2(sl*ce, cl)/D2R/15)%24+24)%24,
             dec: Math.asin(sl*se)/D2R };
  });
}

function deriveEclipticMarks(frame, display){
  if (!display.layers.ecl || !display.layers.nam) return [];
  const jd = frame.precession.jd;
  const eps = obliq((jd - 2451545)/36525);
  const se = Math.sin(eps), ce = Math.cos(eps);
  const xfT = frame.xf[ECLIPTIC_SYSTEM];
  const out = [], p = {x:0,y:0};
  /* Четыре опорные точки эклиптики. Равноденствия (0° и 180°) —
     пересечения с небесным экватором, склонение ноль; солнцестояния
     (90° и 270°) — точки наибольшего склонения, ±ε. Имена «Рака» и
     «Козерога» той же исторической природы, что «Овна» и «Весов»: две
     тысячи лет назад точки лежали в этих созвездиях, прецессия давно
     увела их, а названия остались — отсюда же тропики Рака и
     Козерога. */
  /* На небе пишем то, что человек знает с детства: равноденствие и
     солнцестояние. Историческое имя точки («точка Овна») ушло в
     карточку — оно объясняет, почему точка Овна лежит в Рыбах, но само
     по себе на карте ничего не говорит.

     Времена года зависят от полушария: то, что для нас весеннее
     равноденствие, южнее экватора осеннее. Смотрим на широту
     наблюдателя и не врём ни тем, ни другим. */
  const юг = state.observer.latitudeDeg < 0;
  const подписи = {
    0:   юг ? "осеннее равноденствие"  : "весеннее равноденствие",
    90:  юг ? "зимнее солнцестояние"   : "летнее солнцестояние",
    180: юг ? "весеннее равноденствие" : "осеннее равноденствие",
    270: юг ? "летнее солнцестояние"   : "зимнее солнцестояние",
  };
  const точки = эклиптическиеТочки(frame);
  for (const т of точки){
    const l = т.l, имя = т.name;
    const v = xfT(т.ra, т.dec);
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v, p);
    out.push({ id: "ecliptic-" + l, kind: "ecliptic-label", text: имя,
               anchor: { x: p.x, y: p.y },
               /* подпись поднята над знаком: он стоит на самой точке, и
                  прежнего отступа в пять пикселей не хватало — слово
                  налезало на знак */
               offsetPx: { x: 0, y: -frame.xf.px(15, 0.2) },
               font: labelFont(13), priority: 3,
               colorRole: "ecliptic-mark",
               /* по entityId клик по надписи находит карточку точки:
                  без него зона попадания не публикуется вовсе */
               entityId: "ecliptic:" + l, action: null });
  }
  return out;
}
/* Система координат полилиний — ОБЯЗАТЕЛЬНЫЙ параметр, без умолчания:
   умолчание и позволило отправить координаты даты как J2000. Каталожные
   данные (фигуры, границы) идут с j2000ToCamera, построения на дату — с
   ofDateToCamera. */
/* Ядро полилиний (шаг 8): холст и кадр — параметры, глобалей нет.
   Старый drawPolys — обёртка над глобальными ctx/view для
   непереведённых вызовов. */
/* Политика показа: роль → цвет и толщина. Роли называют описания
   явлений, а какие они на вид — решается здесь и только здесь. Список
   ролей закрыт: описание, назвавшее неизвестную роль, отвергается при
   разборе, а не рисуется наугад. */
function currentPathPalette(frame){
  return { roles: {
    /* главное в явлении */
    "primary":        { strokeStyle: "rgba(255,214,110,.9)",
                        lineWidth: frame.xf.hair(1.4) },
    /* второе тело рядом с главным: Луна при Солнце */
    "secondary":      { strokeStyle: "rgba(200,220,245,.85)",
                        lineWidth: frame.xf.hair(1.2) },
    /* один из многих однородных путей: веер, лестница широт, часы */
    "comparison":     { strokeStyle: "rgba(225,228,238,.55)",
                        lineWidth: frame.xf.hair(1.0) },
    /* Роли, а не даты: равноденственных путей два, но роль у них одна —
       их геометрия и должна совпасть, и раздвигать линии ради «видно
       обе» значило бы врать о самом явлении. */
    "season-summer":  { strokeStyle: "rgba(255,196,90,.85)",
                        lineWidth: frame.xf.hair(1.2) },
    "season-equinox": { strokeStyle: "rgba(225,228,238,.7)",
                        lineWidth: frame.xf.hair(1.2) },
    "season-winter":  { strokeStyle: "rgba(150,200,255,.85)",
                        lineWidth: frame.xf.hair(1.2) },
  } };
}

/* Слой явления: канал → существующая проекция → существующий renderer.
   Единственное место, где пути становятся пикселями, и оно не знает ни
   одного явления по имени: только роль стиля. */
function drawPhenomenonLayer(c, frame, state){
  const пути = путиЯвления(state.observer, frame.time.instant);
  if (!пути.length) return;
  const палитра = currentPathPalette(frame);
  const преобразование = horizontalPolyTransform(frame.xf);
  for (const { trace, styleRole, kind } of пути){
    const стиль = палитра.roles[styleRole] || палитра.roles["comparison"];
    if (kind === "points")
      drawPointsWith(c, frame.xf, tracePolys(trace), стиль.strokeStyle,
                     стиль.lineWidth, преобразование);
    else
      drawPolysWith(c, frame.xf, tracePolys(trace), стиль.strokeStyle,
                    стиль.lineWidth, преобразование);
  }
}

/* ── Меридиан ─────────────────────────────────────────────────────────
   Линия север — зенит — юг: тот круг, который каждый объект пересекает
   раз в сутки, и как раз в этот миг стоит выше всего. Разметка неба, как
   эклиптика, а не событие: поэтому обычный слой, а не явление.

   Смысл её тут же и подписан: меридиан пересекает небесный экватор в
   точке, у которой склонение ноль, а прямое восхождение равно звёздному
   времени. Поставь подпись «S ...» именно туда — и связь видна без слов:
   всё, что сейчас на этой линии, имеет такую α.

   Заодно отсюда видно, почему «на юге» — упрощение: линия идёт от юга
   через зенит к северу, и околополярное пересекает её ВЫШЕ полюса, то
   есть на северной стороне. */
/* Горизонтальные координаты → экран. Одна дверь: линия, подпись и стенд
   считают точку одинаково, иначе подпись уедет с линии. */
function горизонтальнаяТочка(frame, azimuthDeg, altitudeDeg){
  const v = {x:0,y:0,z:0}, p = {x:0,y:0};
  /* Тот же поворот на 180°, что у подписей сторон света: в этой системе
     ось смотрит на юг, а азимут считается от севера. Без него «юг»
     оказывался севером — и линия шла не туда, куда написано. */
  const A = (azimuthDeg + 180)*D2R, c = Math.cos(altitudeDeg*D2R);
  frame.xf.horizontalToCamera({ x: Math.sin(A)*c, y: Math.cos(A)*c,
                                z: Math.sin(altitudeDeg*D2R) }, v);
  if (v.y <= frame.xf.cut) return null;
  frame.xf.project(v, p);
  return { x: p.x, y: p.y };
}

function меридианТочки(frame){
  const out = [];
  let перо = null, px = 0, py = 0;
  /* От точки юга вверх через зенит и вниз к точке севера — одной
     ломаной. Шаг полтора градуса: та же частота, что у вертикалов сетки,
     на глаз линия гладкая. */
  const ход = [];
  for (let alt = 0; alt <= 90; alt += 1.5) ход.push([180, alt]);
  for (let alt = 90 - 1.5; alt >= 0; alt -= 1.5) ход.push([0, alt]);
  for (const [A, alt] of ход){
    const p = горизонтальнаяТочка(frame, A, alt);
    if (!p){ перо = null; continue; }                   // за спиной — рвём
    /* Скачок через полэкрана — это не линия, а шов проекции. */
    if (перо && (Math.abs(p.x - px) > frame.viewport.width*0.6 ||
                 Math.abs(p.y - py) > frame.viewport.height*0.9)) перо = null;
    if (!перо){ перо = []; out.push(перо); }
    перо.push(p);
    px = p.x; py = p.y;
  }
  return out.filter(к => к.length > 1);
}

/* ── Цвет разметки неба ───────────────────────────────────────────────
   Эклиптика и экватор нарисованы светлее ночного неба. На ДНЕВНОМ небе
   они выцветают до неразличимости: измерено, наибольший контраст экватора
   15 из 765 против 263 на тёмном. Линия при этом честно нарисована, а
   глазами пусто — тот самый разрыв между «нарисовано» и «видно».

   На светлом фоне берётся ТЁМНЫЙ вариант того же цвета, а не более
   плотный светлый: против голубого неба тёмная линия читается, светлая
   тонет. Переход плавный по яркости неба — иначе на заре линия скакала бы
   от кадра к кадру. */
function цветРазметки(ночной, дневной, frame){
  const t = Math.min(1, Math.max(0, frame.sky.level));
  const см = (a, b) => Math.round(a + (b - a)*t);
  const α = (ночной[3] + (дневной[3] - ночной[3])*t).toFixed(2);
  return `rgba(${см(ночной[0],дневной[0])},${см(ночной[1],дневной[1])},${см(ночной[2],дневной[2])},${α})`;
}

/* ── Небесный экватор ─────────────────────────────────────────────────
   Одна окружность склонения ноль — не сетка. Экваториальная сетка в
   дереве есть (drawGrid, наследство skyc.c), но она отвечает на другой
   вопрос: где какие координаты. Здесь нужен один круг, чтобы стало видно
   ПЕРЕСЕЧЕНИЕ его с эклиптикой — то самое, что и делает день
   равноденствием.

   Форма намеренно та же, что у эклиптики: точки строятся прямо из
   определения (склонение ноль, прямое восхождение от 0 до 24ʰ), в
   координатах ДАТЫ и той же дверью ofDateToCamera. Иначе две линии,
   которые обязаны пересекаться ровно в точке равноденствия, считались бы
   в разных системах и разошлись бы на прецессию. */
function drawEquatorLayer(c, frame, display){
  if (!display.layers.eq) return;
  const xfT = frame.xf[ECLIPTIC_SYSTEM];
  const poly = { ra: [], dec: [] };
  for (let h = 0; h <= 24; h += 0.125){ poly.ra.push(h % 24); poly.dec.push(0); }
  drawPolysWith(c, frame.xf, [poly],
                цветРазметки([120,170,235,.5], [4,26,86,1], frame),
                frame.xf.hair(0.9), xfT);
}

function drawMeridianLayer(c, frame, display){
  if (!display.layers.mer) return;
  c.save();
  c.strokeStyle = "rgba(190,200,215,.42)";
  c.lineWidth = frame.xf.hair(1.0);
  for (const кусок of меридианТочки(frame)){
    c.beginPath();
    c.moveTo(кусок[0].x, кусок[0].y);
    for (let i = 1; i < кусок.length; i++) c.lineTo(кусок[i].x, кусок[i].y);
    c.stroke();
  }
  c.restore();
}

/* Точка пересечения меридиана с небесным экватором: склонение ноль,
   высота 90° минус широта, и лежит она в стороне юга при северной
   широте и севера при южной. Её α и есть звёздное время. */
function deriveMeridianMarks(frame, display){
  if (!display.layers.mer || !display.layers.nam) return [];
  const φ = state.observer.latitudeDeg;
  const p = горизонтальнаяТочка(frame, φ >= 0 ? 180 : 0, 90 - Math.abs(φ));
  if (!p) return [];
  const f = frame.viewport;
  if (p.x < 0 || p.x > f.width || p.y < 0 || p.y > f.height) return [];
  /* Число берём ТЕМ ЖЕ форматом, что шапка (fmtH): подпись на небе и
     показание вверху обязаны говорить одно, вплоть до минуты. */
  const текст = `S ${fmtH(((frame.flat.st % 24) + 24) % 24)}`;
  return [{ id: "meridian-st", kind: "meridian-label", text: текст,
            anchor: { x: p.x, y: p.y },
            offsetPx: { x: 0, y: -frame.xf.px(6, 0.2) },
            hitRadiusPx: frame.xf.px(20, 0.2),
            font: labelFont(13),
            colorRole: "horizon-mark-dim",
            priority: 0,
            action: { type: "SHOW_SIDEREAL" } }];
}

/* ── Траектория на экран (P1d) ───────────────────────────────────────
   Семантическая траектория (buildTrace) отдаётся ТОЙ ЖЕ механике, что
   рисует эклиптику, фигуры и границы созвездий. Нового renderer нет и
   не нужно: drawPolysWith уже принимает ломаные в мировых координатах
   вместе с преобразованием и сам решает экранные дела — отсечение за
   камеру, разрыв на скачке проекции.

   Здесь только перевод формы: видимые сегменты траектории кладутся в
   ту же пару массивов, какой пользуются готовые кривые. Ни одного
   решения о видимости: их принял описатель явления, и переоценивать их
   тут нельзя — иначе одно и то же правило поселится в двух местах.

   Один семантический сегмент может дать несколько экранных ломаных —
   это свойство камеры, а не явления, и потому решается здесь. */
function tracePolys(trace){
  return trace.segments.map(сегмент => ({
    ra:  сегмент.samples.map(т => т.position.azimuth),
    dec: сегмент.samples.map(т => т.position.altitude)
  }));
}

/* Преобразование горизонтальных координат в камеру для drawPolysWith.
   Поле alt проставляется из самой точки: у готовых кривых оно означает
   «под горизонтом ли», а траектория этот вопрос уже решила — здесь оно
   лишь не мешает отсечению работать как прежде. */
function horizontalPolyTransform(xf){
  const v = { x: 0, y: 0, z: 0, alt: 0 };
  return (azDeg, altDeg) => {
    /* Азимут в траектории считается ОТ СЕВЕРА, как у камеры и как его
       отдаёт horizontalIn; внутренний вектор горизонта считается от юга
       (app/search.js:11). Обращение здесь и только здесь — иначе дуга
       уезжает на пол-неба, что и показал стенд: 975 px мимо Солнца. */
    const a = (azDeg - 180)*D2R, c = Math.cos(altDeg*D2R);
    xf.horizontalToCamera({ x: Math.sin(a)*c, y: Math.cos(a)*c,
                            z: Math.sin(altDeg*D2R) }, v);
    v.alt = altDeg;
    return v;
  };
}

function drawPolysWith(c, xf, polys, style, width, transform){
  c.strokeStyle = style;
  c.lineWidth = width;
  const p={x:0,y:0};
  for (const poly of polys){
    c.beginPath();
    let pen=false, px=0, py=0;
    for (let i=0;i<poly.ra.length;i++){
      const v = transform(poly.ra[i], poly.dec[i]);
      /* Рвём линию за спиной всегда, а под горизонтом — ТОЛЬКО в
         Горизонте: там показывают вид с земли, и линия ниже кромки
         означала бы то, чего не увидеть. В Карте небо показано как
         небесная сфера — тем же правилом, что у светил и планет: вид
         решает, а не астрономия.

         Без этого разведения эклиптика и экватор обрывались вокруг
         подгоризонтного Солнца, и сюжет про равноденствие показывал
         подписанное Солнце в пустоте: две линии, пересечение которых он и
         объясняет, были срезаны ровно в точке пересечения. */
      if ((xf.dome && v.alt < -0.02) || v.y <= xf.cut){ pen=false; continue; }
      xf.project(v,p);
      // защита от скачка через полюс проекции
      if (pen && (Math.abs(p.x-px) > xf.w*0.6 || Math.abs(p.y-py) > xf.h*0.9)) pen=false;
      if (!pen){ c.moveTo(p.x,p.y); pen=true; } else c.lineTo(p.x,p.y);
      px=p.x; py=p.y;
    }
    c.stroke();
  }
}

/* Те же точки, но БЕЗ соединяющих отрезков. Отсечение — то же самое, что
   у ломаной: под горизонтом и за спиной точки не рисуются.

   Размер точки ЭКРАННЫЙ, а не угловой: точка означает «здесь случилось
   событие», а не «объект такого размера». Он привязан к толщине линии
   роли, чтобы у разных ролей не заводилось второй шкалы размеров.

   Рисовальщик по-прежнему не знает ни Луны, ни восхода, ни месяца: ему
   дают точки и стиль. */
function drawPointsWith(c, xf, polys, style, width, transform){
  c.fillStyle = style;
  const p = { x: 0, y: 0 }, r = Math.max(2, width*1.6);
  for (const poly of polys){
    for (let i = 0; i < poly.ra.length; i++){
      const v = transform(poly.ra[i], poly.dec[i]);
      if ((xf.dome && v.alt < -0.02) || v.y <= xf.cut) continue;
      xf.project(v, p);
      c.beginPath();
      c.arc(p.x, p.y, r, 0, 6.283185307179586);
      c.fill();
    }
  }
}

/* размер звезды — comp_radius() из stmagf.h:211-217 (там это диаметр).
   Ручной предел — параметром: он задаёт шкалу размеров, и его чтение из
   глобали привязывало бы функцию к панели. */
function starRadius(mag, magnitudeLimit){
  const d = 1 + Math.floor(2.0*(0.5 + Math.floor(magnitudeLimit) - mag));
  return Math.max(0.6, d/2);
}

/* Слой звёзд на договоре шага 8: холст, кадр, display — и ничего
   больше. Предел видимости — frame.sky.mlim (первый слой-читатель
   sky-части кадра): звёзды гаснут зарёй и лунной засветкой из кадра, а
   не из view. Каталог STARS — статические данные, как FIGPOLYS у
   фигур; собственные движения берутся на эпоху КАДРА (frame.time),
   чистыми starRAAt/starDecAt с явной эпохой. */
/* Правило отбора звезды по ПОЛЬЗОВАТЕЛЬСКОМУ пределу — общее для слоя
   и объектного указателя: раньше каждый сравнивал сам, слой с
   display.magnitudeLimit, указатель с глобальным magLimit. Сцена звёзд
   массивом не материализуется: девять тысяч записей на кадр стоили бы
   дороже пользы, поэтому общий источник правды — эта чистая функция и
   starRadius, а не готовый массив. */
function starPassesUserLimit(mag, magnitudeLimit){ return mag <= magnitudeLimit; }

function drawStarsLayer(c, frame, display){
  if (!display.layers.stars) return;
  const f = frame.flat, mag = display.magnitudeLimit;
  const years = frame.time.yearsFromJ2000;
  c.save();
  // масштаб точки — от фактического K, а не от cam.fov: в режиме купола
  // K вписывается по холсту и с cam.fov не связан вовсе
  const K180 = Math.max(f.w, f.h)/2;           // K при поле 180 градусов
  const zoom  = Math.max(1, f.K/K180);
  const dpr   = f.w / Math.max(1, f.cssW || f.w);
  const scale = dpr*0.60 * Math.pow(zoom, 0.35);
  const p={x:0,y:0};
  for (let i=0;i<STARS.n;i++){
    const m = STARS.mag[i];
    if (!starPassesUserLimit(m, mag)) continue;
    // гаснут не разом, а по мере приближения к текущему пределу
    const a = Math.min(1, Math.max(0, (frame.sky.mlim + 0.6 - m)/1.2));
    if (a <= 0.02) continue;
    const v = frame.xf.j2000ToCamera(starRAAt(i, years), starDecAt(i, years));
    if (v.alt < 0 || v.y <= frame.xf.cut) continue;
    frame.xf.project(v,p);
    if (p.x<-20||p.x>f.w+20||p.y<-20||p.y>f.h+20) continue;
    const r = starRadius(m, mag)*scale;
    c.globalAlpha = a;
    c.fillStyle = display.layers.col ? SPECTR[Math.min(6, STARS.spec[i])] : "#ffffff";
    c.beginPath();
    c.arc(p.x,p.y,r,0,7);
    c.fill();
  }
  c.restore();
}

/* ── названия созвездий. Позиция — центроид видимых вершин фигуры,
   как в skyc.c:519-522,554. Имена из cns_namemap_ru (KOI8-R). ── */
/* куда попадает имя созвездия на холсте: заполняется при отрисовке,
   чтобы по имени можно было нажать и получить карточку */
/* ── Сцена имён фигур (F1): не каталог объектов, а вычисление по
   контурам созвездий. Центр подписи — среднее по видимым вершинам
   всех полилиний фигуры (дословно легаси: вершина считается видимой,
   если над горизонтом, перед cut и внутри экрана БЕЗ запаса);
   при менее чем двух видимых вершинах фигура молчит. spreadPx —
   поперечник видимой части: крупные созвездия раскладываются раньше
   мелких, потому приоритет из него и растёт. */
function deriveFigureScene(figures, frame){
  const f = frame.flat, out = [];
  const p = {x:0,y:0};
  for (const фиг of figures){
    let sx=0, sy=0, k=0, minx=1e9, maxx=-1e9, miny=1e9, maxy=-1e9;
    for (const poly of фиг.polys)
      for (let i=0;i<poly.ra.length;i++){
        const v = frame.xf.j2000ToCamera(poly.ra[i], poly.dec[i]);
        if (v.alt < 0 || v.y <= frame.xf.cut) continue;
        frame.xf.project(v, p);
        if (p.x < 0 || p.x > f.w || p.y < 0 || p.y > f.h) continue;
        sx += p.x; sy += p.y; k++;
        if (p.x < minx) minx = p.x; if (p.x > maxx) maxx = p.x;
        if (p.y < miny) miny = p.y; if (p.y > maxy) maxy = p.y;
      }
    const id = "figure:" + фиг.ru;
    if (k < 2){
      out.push({ id, entityId: id, name: фиг.ru, glyph: "hidden",
                 hiddenReason: "too-few-vertices", screen: null, spreadPx: 0,
                 visibleVertices: k, labelEligible: false, priority: 0,
                 labelHeightPx: 0 });
      continue;
    }
    const spread = Math.hypot(maxx-minx, maxy-miny);
    out.push({ id, entityId: id, name: фиг.ru, glyph: "name",
               hiddenReason: null, screen: { x: sx/k, y: sy/k },
               spreadPx: spread, visibleVertices: k, labelEligible: true,
               priority: 4 - Math.min(0.9, spread/f.w),
               labelHeightPx: frame.xf.labelPx(13) });
  }
  return out;
}

/* Метки фигур (F2): единый договор. action:null — карточку созвездия
   открывает объектный указатель, у надписи своего канала нет. */
function deriveFigureMarks(figureScene, display){
  const marks = [];
  if (!display.layers.nam) return marks;
  /* Имя созвездия — подпись к ЕГО ФИГУРЕ. Погасили фигуры — гасим и
     имена: иначе на пустом небе висят названия того, чего не нарисовано.
     Прежде это чинилось в каждом рецепте по отдельности, и в половине
     рецептов чинить забывали — правило вернее списка исключений. */
  if (!display.layers.fig) return marks;
  for (const ф of figureScene){
    if (ф.glyph === "hidden") continue;
    marks.push({ id: "mark:" + ф.id, entityId: ф.entityId, kind: "figure-label",
                 text: ф.name, anchor: { ...ф.screen }, offsetPx: { x: 0, y: 0 },
                 colorRole: "figure-mark", font: labelFont(13),
                 /* приоритет фигуры считает производитель — он зависит от
                    углового размера созвездия на экране */
                 priority: ф.priority, action: null });
  }
  return marks;
}

/* Объектные цели фигур (F3): прямоугольник по надписи. Ширину надписи
   знает только тот, кто держит шрифт, — измеритель передаётся ЯВНО,
   а не берётся из глобального холста. Ворота nam дословно легаси:
   у надписей созвездий кликабельность идёт вместе с подписями. */
function deriveFigureObjectTargets(figureScene, display, measureTextPx){
  const out = [];
  if (!display.layers.nam) return out;
  for (const ф of figureScene){
    if (ф.glyph === "hidden") continue;
    out.push({ id: ф.id, kind: "figure", entityId: ф.entityId, name: ф.name,
               anchor: { ...ф.screen },
               boxPx: { w: measureTextPx(ф.name), h: ф.labelHeightPx } });
  }
  return out;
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
      const v=xf.j2000ToCamera(ra,dec);
      if (v.alt<-0.02 || v.y<=xf.cut){ pen=false; continue; }
      xf.project(v,p);
      if (pen && (Math.abs(p.x-px)>xf.w*0.6||Math.abs(p.y-py)>xf.h*0.9)) pen=false;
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
function drawGridHoriz(frame){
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
      frame.xf.horizontalToCamera({x:Math.sin(ar)*c, y:Math.cos(ar)*c, z:Math.sin(alt*D2R)}, v);
      if (v.y<=frame.xf.cut){ pen=false; continue; }
      frame.xf.project(v,p);
      if (pen && (Math.abs(p.x-px)>frame.viewport.width*0.6 ||
                  Math.abs(p.y-py)>frame.viewport.height*0.9)) pen=false;
      if (!pen){ ctx.moveTo(p.x,p.y); pen=true; } else ctx.lineTo(p.x,p.y);
      px=p.x; py=p.y;
    }
    ctx.stroke();
  }
  ctx.restore();
}
─────────────────────────────────────────────────────────────── */


