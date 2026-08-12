/* ══════════════════════════════════════════════════════════════════
   Камера и проекция
   Стереографическая проекция из точки (0,-1,0): skyc.c:422-425 при y00=-1.
   Точка на угловом расстоянии θ от центра вида ложится на радиус
   K·tan(θ/2) — отсюда поле зрения задаётся одним числом K.
   ══════════════════════════════════════════════════════════════════ */
/* cam — АДАПТЕР на время переезда состояния (шаг 4 рефакторинга).
   Хозяин величин — state: время в state.time, место в state.observer,
   камера в state.camera. Свойства ниже лишь пробрасывают чтение и
   запись, чтобы потребители и стенды переезжали ломтями, а не разом.
   dome отображается в camera.mode ("horizon"/"map"), fov — в
   fieldOfViewDeg. Новый код пишет через state; адаптер снимается,
   когда потребителей у старого имени не останется. */
const cam = {};
{
  const с = (имя, get, set) => Object.defineProperty(cam, имя, { get, set, enumerable: true });
  с("date",             () => state.time.instant,            v => { state.time.instant = v; });
  с("lat",              () => state.observer.latitudeDeg,    v => { state.observer.latitudeDeg = v; });
  с("longitudeEastDeg", () => state.observer.longitudeEastDeg, v => { state.observer.longitudeEastDeg = v; });
  с("dome",             () => state.camera.mode === "horizon", v => { state.camera.mode = v ? "horizon" : "map"; });
  с("azimuthNorthDeg",  () => state.camera.azimuthNorthDeg,  v => { state.camera.azimuthNorthDeg = v; });
  с("altitudeDeg",      () => state.camera.altitudeDeg,      v => { state.camera.altitudeDeg = v; });
  с("fov",              () => state.camera.fieldOfViewDeg,   v => { state.camera.fieldOfViewDeg = v; });
  с("zoom",             () => state.camera.zoom,             v => { state.camera.zoom = v; });
}

/* V5c8: глобального view больше нет. Всё, что раньше в нём лежало,
   живёт в кадре: projection, observerFrame, precession, viewport.
   Кадр — состояние КОНКРЕТНОГО вычисления, а не окно в изменяемую
   глобаль, поэтому расчёт, начатый по одному кадру, нельзя доломать
   тем, что кто-то построил другой. */

/* Поле, при котором горизонт целиком влезает в кадр.
   В Карте масштаб K = (L/2)/tan(fov/4), где L — большая сторона холста.
   Горизонт лежит в 90° от центра вида, то есть на радиусе K. Чтобы круг
   влез, нужно K <= S/2, где S — меньшая сторона за вычетом отступов,
   откуда tan(fov/4) >= L/S. На 16:10 это около 232°, на 16:9 — 243°:
   потолок в 190° делал полный круг недостижимым в принципе, а не просто
   трудным. Полный круг — это планисфера, и место ей именно в Карте. */
function fovWholeSky(){
  /* V5c3: потолок поля зависит от ОКНА, то есть от входа. Раньше он
     читался из глобального зеркала — второй источник тех же чисел. */
  const L = Math.max(inputVp.w, inputVp.h);
  const S = Math.min(inputVp.w, inputVp.h - inputVp.topInset - inputVp.botInset);
  if (!(S > 0)) return 190;
  return Math.min(300, Math.ceil(4*Math.atan(L/S)/D2R));
}

/* Тело наблюдателя. pole — направление его северного полюса в небесных
   координатах (прямое восхождение в часах, склонение в градусах); spin —
   угол собственного поворота к дате, в тех же часах, что звёздное время.
   Пусто и то и другое — значит Земля, и весь счёт идёт прежним путём. */
/* day — период собственного вращения тела в миллисекундах: за него небо
   над наблюдателем делает полный оборот. У Земли это звёздные сутки, у
   Луны 27.32 суток. По нему выбирается шаг быстрого хода: шагни земными
   сутками на Луне — и небо повернётся на 13° за шаг, то есть замельтешит.
   Пусто — значит Земля, и берутся её звёздные сутки. */
/* Полные описания наблюдателя. Возвращается ВЕСЬ набор полей — менять
   наблюдателя можно только целиком, чтобы смена тела не оставила чужое
   поле (период вращения уже оставался лунным после возврата на Землю). */
function createEarthObserver(site){
  return { body: "earth",
           latitudeDeg: site.latitudeDeg, longitudeEastDeg: site.longitudeEastDeg,
           air: true, pole: null, spin: null, rotationPeriodMs: null, offset: null };
}
function createMoonObserver(site){
  return { body: "moon",
           latitudeDeg: site.latitudeDeg, longitudeEastDeg: site.longitudeEastDeg,
           air: false, pole: MOON_BODY.pole, spin: MOON_BODY.spin,
           rotationPeriodMs: MOON_BODY.rotationPeriodMs, offset: moonOffset };
}
/* ── Луна как тело наблюдателя ──────────────────────────────────────
   Ось и угол поворота — по стандартной модели вращения МАС: полюс Луны
   смотрит почти в полюс эклиптики (наклон её оси к эклиптике всего
   1.54°), а не в полюс мира, поэтому небо над лунным наблюдателем
   крутится вокруг точки в Драконе, а не у Полярной. Оборот — 27.32
   суток, отсюда и коэффициент при сутках.

   Углы полюса даны в системе J2000; малыми периодическими членами
   физической либрации (доли градуса) пренебрегаем — на карте это
   меньше пикселя.
   Источник: Archinal et al., Report of the IAU Working Group on
   Cartographic Coordinates and Rotational Elements: 2009,
   Celest. Mech. Dyn. Astr. 109 (2011) 101. */
/* Возврат на Землю одним местом: перечислять свойства по одному значило
   бы однажды забыть новое. Так и вышло с периодом вращения — он оставался
   лунным после возврата, и быстрый ход на Земле шагал лунными оборотами. */
function setBodyEarth(){
  const s = state.observer;
  Object.assign(s, createEarthObserver({ latitudeDeg: s.latitudeDeg, longitudeEastDeg: s.longitudeEastDeg }));
}
const MOON_BODY = {
  at: "moon",
  /* Воздуха нет: ни зари, ни сумерек, ни ослабления у горизонта, ни
     лунной засветки — звёзды видны при Солнце над головой, тени резки.
     Небо там чёрное в любой час, и «как видно на небе» означает совсем
     другое, чем у нас. */
  air: false,
  pole: { ra: 269.9949/15, dec: 66.5392 },
  /* оборот: 360° / 13.17635815° в сутки = 27.321661 суток */
  rotationPeriodMs: 27.321661*86400000,
  /* W — угол поворота нулевого меридиана, градусы от узла; переводим в
     часы, как звёздное время, и вычитаем долготу наблюдателя. */
  spin(date, longiWest){
    const d = julianDay(date) - 2451545.0;
    const W = 38.3213 + 13.17635815*d - 1.4e-12*d*d;
    return (((W/15) % 24) + 24) % 24 - longiWest/15;
  }
};
/* Поворот из небесных координат в систему тела — по канону МАС:
   сперва вокруг оси z на (90° + прямое восхождение полюса), затем вокруг
   новой оси x на (90° − склонение полюса). После этого ось z смотрит в
   полюс тела, а ось x — в восходящий узел его экватора; собственный
   поворот на угол W доложит spin, как звёздное время у Земли. */
function poleMatrix(pole){
  const a = (pole.ra*15 + 90)*D2R, i = (90 - pole.dec)*D2R;
  const ca = Math.cos(a), sa = Math.sin(a), ci = Math.cos(i), si = Math.sin(i);
  return [    ca,     sa,   0,
           -ci*sa,  ci*ca,  si,
            si*sa, -si*ca,  ci ];
}
/* ── Шаг 6: построение кадра разрезано на функции с явным результатом ──
   Каждая функция получает свои входы ПАРАМЕТРАМИ и возвращает свежий
   объект; глобалей она не читает и не пишет — это контракт, прибитый
   стендом frame.mjs. deriveFrame собирает кадр целиком; rebuildFrame
   строит очередной кадр и заменяет им рабочий frame — имя говорит
   ровно это, обновлять больше нечего (V5c9). Небесная
   часть кадра — frame.sky (computeSkyState в sky_bright.js, там же
   модель); sky приходит в кадре. */

/* Строка визуального центра кадра — между шапкой и нижними органами.
   Одно место на всех: сдвиг центра проекции в куполе и наводка. */
function visualCenterY(layout){
  return (layout.topInset + (layout.h - layout.botInset))/2;
}

function computeLayout(viewport){
  /* Явные размеры, никакого чтения окна: NaN от несуществующих размеров
     при загрузке дальше этой границы не проходит. */
  return { w: viewport.w, h: viewport.h,
           cssW: viewport.cssW || viewport.w, cssH: viewport.cssH || viewport.h,
           topInset: viewport.topInset || 0, botInset: viewport.botInset || 0 };
}

function computeProjection(camera, layout){
  const p = {};
  /* Азимут храним ОТ СЕВЕРА (компасный). Матрица вида исторически
     считает от юга — обращение здесь и только здесь. */
  const a = (camera.azimuthNorthDeg - 180)*D2R, hh = camera.altitudeDeg*D2R;
  p.A11 = Math.cos(a);              p.A12 =-Math.sin(a);
  p.A21 = Math.cos(hh)*Math.sin(a); p.A22 = Math.cos(hh)*Math.cos(a);
  p.A23 = Math.sin(hh);
  p.A31 =-Math.sin(hh)*Math.sin(a); p.A32 =-Math.sin(hh)*Math.cos(a);
  p.A33 = Math.cos(hh);
  if (camera.mode === "horizon"){
    /* Купол. Показываем всё, что ближе 90° от центра вида: такие точки
       ложатся на радиус tan(45°)=1, то есть на окружность радиуса K.

       МАСШТАБ НЕ ЗАВИСИТ ОТ НАКЛОНА. Поле зрения у человека постоянно:
       поднял голову — видишь то же самое, только в другую сторону.
       Раньше K подгонялся под весь передний небосвод и убывал с ростом
       высоты — картинка сжималась при подъёме взгляда. Теперь посадка
       считается один раз, для взгляда на горизонт (h=0), и держится.

       Цена названа и принята владельцем: запрокинув голову, неба за
       спиной не видно — и у человека так же. Полный круг всего неба —
       это планисфера, ей место в Карте, а не в Горизонте.

       Строка горизонта выбирается с запасом под нижние органы
       управления — иначе горизонт уезжает под полосу азимута и его
       просто не видно. Сверху оставлено место под шапку.

       Заполняем экран в любой ориентации — берём БОЛЬШУЮ сторону. Раньше
       в портрете стояло min, чтобы азимут охватывал все 180°, и купол
       выходил полукругом шириной во весь экран, но высотой всего в
       треть: на длинном телефоне он занимал 26% полезной высоты, а над
       ним чернела пустота. Пустое небо оказалось дороже широкого
       азимута. Теперь в портрете видно от горизонта до зенита, а азимут
       сужается примерно до 69° — это и естественнее: человек одним
       взглядом столько и охватывает. Обод при этом уходит за боковые
       края, и полукруг внизу пропадает. */
    const t = Math.tan(Math.max(0, camera.altitudeDeg)*D2R/2);
    const base = layout.h - layout.botInset;   // строка, на которой лежит горизонт
    const availH = base - layout.topInset;
    const Kw = layout.w/2;                   // заполнить ширину
    const Kh = availH;                     // полукруг при взгляде на горизонт
    let K0 = Math.max(Kw, Kh);
    /* В портрете экран узок, и азимут в кадре выходил около 69° — тесно.
       Расширяем ровно на треть: половина угла обзора есть atan(полуширина
       экрана / K), значит K подбираем под угол, увеличенный в 4/3. В
       ландшафте не трогаем: там и так все 180°. */
    if (layout.h > layout.w)
      K0 = Kw/Math.tan((4/3)*Math.atan(Kw/K0));
    /* Зум — это прибор, а не глаз: бинокль или желание разобраться,
       например увидеть Алькор рядом с Мицаром. Поэтому он и только он
       меняет масштаб, а наклон не трогает его никогда.

       ГОРИЗОНТ ОТПУЩЕН. Раньше он был прибит к постоянной строке, и это
       вместе с независимостью масштаба от наклона означало, что наклон
       вообще не двигает картину: за весь ход от горизонта до 70° звезда
       уходила на шесть десятков пикселей и возвращалась, а горизонт
       стоял. Развязка: центр проекции остаётся на своей строке, а
       горизонт съезжает вниз на K·tan(h/2) и при взгляде вверх уходит
       за нижний край — как и в жизни, когда запрокидываешь голову.
       Тогда наклон становится настоящей протяжкой, и небо идёт за
       пальцем по вертикали ровно так же, как по горизонтали.

       Строка центра выбрана нижней (base): при взгляде на горизонт
       картина остаётся такой же, как была, — от горизонта внизу до
       зенита вверху. Увеличение её не сдвигает: K растёт, строка стоит. */
    p.K = K0*camera.zoom;
    p.cx = layout.w/2;
    /* Центр проекции едет от нижней строки к середине экрана по мере
       подъёма взгляда. При взгляде на горизонт он внизу — картина
       прежняя; при взгляде в зенит посередине, и тогда всё небо ложится
       кругом с горизонтом по краю, как на карте астронета. Прежде центр
       стоял на нижней строке всегда, и круг всего неба уходил за экран
       наполовину — увидеть небо целиком было нельзя.
       Сдвиг мал и линеен (около десяти пикселей на градус), а картина от
       наклона движется вдвое-втрое быстрее, так что наклон остаётся
       протяжкой: цену прошлого раза, когда центр гасил движение целиком,
       мы не платим. */
    /* Сдвиг привязан к ОТДАЛЕНИЮ, а не к одному наклону. При обычном
       взгляде (увеличение 1 и больше) центр стоит на нижней строке, и
       наклон работает чистой протяжкой — как мы и добивались. Стоит
       отдалиться, чтобы охватить небо, центр плавно уходит к середине, и
       в зените получается тот самый круг с горизонтом по краю.
       Иначе не выходит: сдвиг центра гасит движение картины почти
       полностью — мерили, шестьдесят пикселей пальца давали двадцать
       два, — а при отдалении никто пальцем и не ведёт. */
    const floorZ = Math.min(1, Math.min(layout.w/2, (base - layout.topInset)/2)/K0);
    const шире = floorZ < 1 ? Math.min(1, Math.max(0, (1 - camera.zoom)/(1 - floorZ))) : 0;
    const mid = visualCenterY(layout);
    p.cy = base + (mid - base)*шире*Math.min(1, Math.max(0, camera.altitudeDeg)/90);
  } else {
    /* Поле отсчитывается по БОЛЬШЕЙ стороне холста. Если считать по
       ширине, то на портретном экране вертикальное поле вылезает за
       180° (на 1:2 при fov=180 вышло бы 254°), и приходится вводить
       потолок, который сам съедает половину хода зума. По большей
       стороне поле короткой равно 4·atan((S/L)·tan(fov/4)) и при
       любом отношении сторон не превышает 180°, потолок не нужен. */
    p.K = (Math.max(layout.w, layout.h)/2) / Math.tan((camera.fieldOfViewDeg/2)*D2R/2);
    p.cx = layout.w/2;
    p.cy = layout.h/2;
  }
  /* Сколько неба показываем от центра вида. В куполе стояло ровно 90° —
     передняя полусфера, — и при взгляде на горизонт всё, что дальше
     зенита, отсекалось. Пока купол вписывался по высоте, край как раз
     приходился на зенит; после расширения угла обзора над зенитом
     осталась бы пустая полоса в четверть экрана — ровно то, от чего мы
     ушли. Пускаем до 110°: полоса заполняется настоящим небом, тем, что
     у тебя за головой чуть ниже зенита. cos(110°) = -0.34. */
  p.cut = camera.mode === "horizon" ? -0.34 : -0.9;
  /* Режим — часть проекции, а не настройка снаружи: в Карте всё небо
     уложено в круг, край которого и есть горизонт, поэтому объектам под
     горизонтом там места нет вовсе. В Горизонте они законно видны ниже
     линии — приглушёнными. Сцены решают это по флагу, а не по значению
     cut: cut — угол отсечения, а не имя режима. */
  p.dome = camera.mode === "horizon";
  return p;
}

/* ── Наводка (HORIZON-AIM-0): какой наклон камеры кладёт объект в
   нужную строку экрана.

   В Карте центр проекции и есть середина кадра, поэтому наклон равен
   высоте объекта — прежнее правило, оно верно. В Горизонте центр
   проекции лежит НЕ в середине кадра, а на строке горизонта у нижней
   кромки (p.cy выше), и наклон, равный высоте объекта, клал объект
   ровно туда: «найти» уводило найденное под нижний край экрана.

   Отображение обратное и точное. При совпадении азимутов объект лежит в
   вертикальной плоскости взгляда, то есть на оси экрана, и стереографика
   даёт y = cy − K·tan(θ/2), где θ — угол объекта над осью взгляда, то
   есть h_объекта − h_камеры. Отсюда θ = 2·atan((cy − y_цели)/K) и
   h_камеры = h_объекта − θ. K от наклона не зависит вовсе, cy зависит
   слабо (центр отъезжает к середине только при отдалении), поэтому
   решается итерацией: отображение сжимающее, хватает нескольких шагов.

   ОБЩЕЕ ДЛЯ ВСЕХ: на входе одна высота. Ни Солнца, ни Луны, ни Земли,
   ни звёзд здесь нет и быть не должно.

   ДИАПАЗОН КАМЕРЫ НЕ РАСШИРЯЕТСЯ: в куполе смотреть под поверхность
   нельзя, и если решение требует отрицательного наклона, берётся ноль.
   Тогда результат — лучшее достижимое место, а не обязательно центр:
   объект оказывается ниже середины, но внутри неба, а не на кромке. */
function aimCameraAltitude(objectAltDeg, camera, layout){
  if (camera.mode !== "horizon") return objectAltDeg;
  const цель = visualCenterY(layout);
  let h = Math.max(0, Math.min(90, objectAltDeg));
  for (let i = 0; i < 12; i++){
    const p = computeProjection(Object.assign({}, camera, { altitudeDeg: h }), layout);
    if (!(p.K > 0)) return objectAltDeg;
    const θ = 2*Math.atan((p.cy - цель)/p.K)/D2R;
    const дальше = Math.max(0, Math.min(90, objectAltDeg - θ));
    if (Math.abs(дальше - h) < 1e-6) return дальше;
    h = дальше;
  }
  return h;
}

function computeObserverFrame(observer, instant){
  const o = {};
/* ── Тело, на котором стоит наблюдатель ──────────────────────────
     Горизонт строится из двух вещей: оси вращения тела и угла, на
     который оно повернулось к этому часу. Для Земли ось совпадает с
     осью самих небесных координат — они по ней и определены, — а угол
     есть местное звёздное время. Для другого тела и ось иная, и угол
     свой: у Луны, например, оборот 27.32 суток, а полюс её неба лежит
     в полутора градусах от полюса эклиптики, в Драконе.

     Пока тело — Земля, всё считается ровно как раньше, без единого
     лишнего умножения: поворот в её систему — тождественный. Это и
     проверяет стенд, требуя совпадения до последней цифры. */
  /* Астрономия ниже (lst, spin) живёт в западной долготе, как у Мееуса
     и Шлютера; наблюдатель хранит восточную. Отрицание — здесь и только
     здесь. */
  const lonWest = -observer.longitudeEastDeg;
  o.st = observer.spin ? observer.spin(instant, lonWest) : lst(instant, lonWest);
  const th = o.st*H2R, lr = observer.latitudeDeg*D2R;
  o.cth = Math.cos(th); o.sth = Math.sin(th);
  o.clat = Math.cos(lr); o.slat = Math.sin(lr);
  /* P1a: широта — часть рамки наблюдателя, а не то, что берут из общего
     состояния. Она нужна там, где земной радиус-вектор наблюдателя
     считается по геодезической широте (топоцентрическая Луна), и брать
     её из cam.lat значило бы смешать чужого наблюдателя с текущим. */
  o.latitudeDeg = observer.latitudeDeg;
  /* Матрица поворота из небесных координат в систему тела. У Земли её
     нет вовсе — значит и умножать не на что. */
  o.bodyR = observer.pole ? poleMatrix(observer.pole) : null;
  return o;
}

/* Матрица прецессии меняется медленно — мемоизация с шагом в сутки.
   Кэш прозрачен: тот же вход даёт тот же выход. */
let _precJd, _prec;
function computePrecession(instant){
  const jd = julianDay(instant);
  if (_precJd === undefined || Math.abs(jd - _precJd) > 1){
    _prec = precMatrix(jd); _precJd = jd;
  }
  return { jd, prec: _prec };
}

/* Вычислительный контекст без камеры (V5c): «где светило на небе» для
   произвольного мига и наблюдателя. Поиску и явлениям нужен именно он,
   а не настроенный на нужную дату общий вид — прежде они крутили
   cam.date и перестраивали кадр, оставляя чужую дату в общем состоянии. */
function deriveSkyContext(instant, observer){
  const obsFrame = computeObserverFrame(observer, instant);
  const precession = computePrecession(instant);
  return Object.assign({}, obsFrame,
                       { prec: precession.prec, precJd: precession.jd });
}

function deriveFrame(state, viewport, runtime = { quality: "full" }){
  const layout = computeLayout(viewport);
  const projection    = computeProjection(state.camera, layout);
  const observerFrame = computeObserverFrame(state.observer, state.time.instant);
  const precession    = computePrecession(state.time.instant);
  /* Плоский срез кадра и преобразования, замкнутые на НЕГО: слой нового
     договора (шаг 8) рисует через frame.xf и глобалей не видит. */
  const flat = Object.assign({}, layout, projection, observerFrame,
                             { prec: precession.prec, precJd: precession.jd });
  const xf = {
    j2000ToCamera:  (ra, dec) => _j2000ToCamera(ra, dec, flat),
    ofDateToCamera: (ra, dec) => _ofDateToCamera(ra, dec, flat),
    project:        (v, out)  => _project(v, out, flat),
    cut: flat.cut, w: flat.w, h: flat.h,
    /* Купол ли это. Признак ЕСТЬ в проекции (p.dome), но до сцен не
       доходил, и они прятали подгоризонтное одинаково в обоих видах.
       Правило горизонта — про вид с земли, а не про небо: в Карте место
       под горизонтом на экране есть, и объекту там место тоже. */
    dome: !!flat.dome,
    hair: cssPx => Math.max(1, (cssPx === undefined ? 0.7 : cssPx)
                    * (flat.w / Math.max(1, flat.cssW || flat.w))),
    px: (cssPx, zoomPow) => cssPx * (flat.w / Math.max(1, flat.cssW || flat.w))
          * Math.pow(Math.max(1, flat.K / (Math.max(flat.w, flat.h)/2)),
                     zoomPow === undefined ? 0.22 : zoomPow),
    /* аналитика горизонта, замкнутая на кадр: земля и линия горизонта
       рисуют один и тот же альмукантарат из одного среза */
    fillRegion:      (c, altDeg, style, invert) => _fillRegion(c, altDeg, style, invert, flat),
    strokeAlmucantar:(c, altDeg)                => _strokeAlmucantar(c, altDeg, flat),
    /* приближённый экранный размер углового: постоянный масштаб K/90 —
       НЕ точный (стереографика локально нелинейна), потому approx;
       дословно старый clusterRadius */
    approxAngularSizePx: (deg) => deg * (flat.K/90),
    /* V2: горизонтальные координаты этого кадра — вместо чтения
       сырых синусов часового угла и широты. Поиску нужен не
       коэффициент, а «высота и азимут по ra/dec». */
    /* вектор горизонтальной системы в систему камеры этого кадра */
    horizontalToCamera: (g, out) => _horizontalToCamera(g, out, flat),
    horizontalOfDate: (raH, decDeg) => _ofDateToHorizontal(raH, decDeg, flat),
    horizontalJ2000:  (raH, decDeg) => _j2000ToHorizontal(raH, decDeg, flat),
    /* поле зрения, при котором в кадр влезает всё небо: вводу и HUD
       нужен угол, а не масштабный коэффициент K */
    wholeSkyFovDeg: () => 4*Math.atan((flat.w/2)/Math.max(1, flat.K))/D2R,
    /* сколько градусов даёт сдвиг на столько-то пикселей холста: жесты
       сохраняют прежнюю экранную семантику, не зная про K */
    screenDeltaToDeg: (пикселей) => пикселей/Math.max(1, flat.K) * (180/Math.PI),
    /* доля «всё небо в кадре» без увеличения: круг горизонта при взгляде
       в зенит имеет радиус K, влезть обязан ПОПЕРЕЧНИК — вводу нужна
       именно эта доля, а не сам K */
    wholeSkyFitFraction: (увеличение) => {
      const K0 = flat.K/Math.max(увеличение, 1e-6);
      if (!(K0 > 0)) return 1;
      const база = flat.h - flat.botInset;
      return Math.min(1, Math.min(flat.w/2, (база - flat.topInset)/2)/K0);
    },
    /* угол между осью взгляда и точкой, отстоящей на столько-то пикселей
       от центра: стереографическая проекция даёт 2·atan(v) точно */
    screenOffsetToAngleDeg: (пикселей) =>
      2*Math.atan(пикселей/Math.max(1, flat.K))/D2R,
    /* высота подписи в пикселях кадра: та же формула, что у глобального
       labelPx, но от ЭТОГО кадра — иначе сцена читала бы живой view */
    labelPx: (кегль) => Math.max(8, Math.round(
      кегль * labelScale * (flat.w / Math.max(1, flat.cssW || flat.w))
        * Math.pow(Math.max(1, flat.K / (Math.max(flat.w, flat.h)/2)), 0.22))),
  };
  /* Sky-часть кадра: Солнце, яркость, предел величин, лунная засветка.
     Считается ПОСЛЕ xf — ей нужны преобразования кадра. Дневной режим —
     это слой display.layers.day, а не enum освещения. */
  const sky = computeSkyState(state.time.instant, state.observer,
                              state.display.layers.day,
                              state.display.magnitudeLimit, xf, observerFrame);
  /* Время кадра — явное: слоям с собственными движениями звёзд нужна
     эпоха ИМЕННО ЭТОГО кадра.
     эпоху кадра. Иначе кадр A, нарисованный после кадра B иной эпохи,
     взял бы геометрию от A, а движения — от B. */
  const time = { instant: state.time.instant,
                 yearsFromJ2000: (precession.jd - 2451545.0)/365.25,
                 jd: precession.jd };
  /* Профиль качества отображения. Слою неважно, ПОЧЕМУ рисуем грубо —
     тянут карту, идёт ход или готовится снимок: он видит только
     "interactive" | "full". Кто и почему выбирает профиль — дело
     адаптера при создании кадра; deriveFrame остаётся чистой функцией
     явных входов. */
  const render = { quality: runtime.quality };
  const кадр = { layout, projection, observerFrame, precession, sky, time, render, flat, xf };
  /* Сцена (C2): screen-space решения показа, отдельно от физики sky.
     Строится по готовому кадру — ей нужны xf и sky. */
  /* V1: размеры кадра — под явным именем. flat остаётся внутренним
     именем раскладки, наружу слои читают viewport этого кадра. */
  кадр.viewport = { width: кадр.flat.w, height: кадр.flat.h,
                    cssWidth: кадр.flat.cssW, cssHeight: кадр.flat.cssH,
                    dpr: кадр.flat.w / Math.max(1, кадр.flat.cssW || кадр.flat.w),
                    insets: { top: кадр.flat.topInset, bottom: кадр.flat.botInset } };
  кадр.scene = { luminaries: deriveLuminaryScene(кадр, state.display),
                 planets: derivePlanetScene(кадр, кадр.sky.planets, state.display),
                 clusters: deriveClusterScene(CLUSTERS, кадр),
                 dso: deriveDsoScene(DSO, кадр),
                 holes: deriveHoleScene(HOLES, кадр),
                 supernovae: deriveSupernovaScene(SNE, кадр),
                 figures: deriveFigureScene(FIGS, кадр),
                 compare: deriveCompareScene(кадр, state.display, cmpDate) };
  return кадр;
}

let frame = null;   // последний кадр: его получают слои нового договора
/* Ключ обстановки следа (C4b): всё, от чего зависит МЕСТО рисунка на
   экране, — наблюдатель, камера, режим, окно. ВРЕМЯ не входит нарочно:
   ход времени и есть то, что след записывает. Одна функция с
   проверяемым договором вместо строки, собранной вручную в draw. */
function deriveTrailContextKey(state, frame){
  const c = state.camera, o = state.observer;
  return [c.altitudeDeg, c.azimuthNorthDeg, c.zoom, c.fieldOfViewDeg, c.mode,
          o.latitudeDeg, o.longitudeEastDeg, o.body,
          frame.flat.w, frame.flat.h].join("|");
}

/* setInputViewport — единственный вход размеров. Договор: cssW/cssH —
   CSS-пиксели, w/h — backing (css*dpr), отступы — backing-пиксели; без
   явных отступов берётся insetsFor. rebuildFrame берёт размеры отсюда и
   больше нигде; второго источника нет с V5c8. */
function setInputViewport(vp){
  const dpr = Number.isFinite(vp.dpr) ? vp.dpr : 1;
  if (!Number.isFinite(vp.cssW) || !Number.isFinite(vp.cssH)) return inputVp;
  const ins = (Number.isFinite(vp.topInset) && Number.isFinite(vp.botInset))
    ? { top: vp.topInset, bot: vp.botInset }
    : insetsFor(vp.cssH, dpr);
  inputVp = { cssW: vp.cssW, cssH: vp.cssH, dpr,
              w: Math.round(vp.cssW*dpr), h: Math.round(vp.cssH*dpr),
              topInset: ins.top, botInset: ins.bot };
  return inputVp;
}

function rebuildFrame(){
  /* Профиль качества решается здесь, в адаптере: ход времени и пальцы
     на карте (moving) — вход рендера, слоям он приходит кадром. */
  /* Источник размеров однозначен: вход. Никакого inputVp || view —
     выбор источника вернул бы ровно ту болезнь, которую снимаем. */
  frame = deriveFrame(state, inputVp,
    { quality: moving() ? "interactive" : "full" });
}

/* звезда -> вектор в системе камеры. Возвращает null, если под горизонтом
   или за спиной (skyc.c:467). */
const _v = {x:0,y:0,z:0,alt:0};
