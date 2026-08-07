/* ── Библиотека явлений ─────────────────────────────────────────────
   Рецепты лежат в data/events.js; здесь только поиск срока и установка
   карты. Сроки вычисляются нашими же эфемеридами — теми самыми, что
   рисуют планеты, — а не берутся из таблицы: таблица устареет, а правило
   нет. Сверено с независимым расчётом: станции Марса совпадают день в
   день. */

/* Станция планеты: миг, когда её движение по прямому восхождению меняет
   знак. Ищем с шагом в сутки, начиная от заданной даты; возвращаем начало
   ближайшей ПЕТЛИ, то есть переход с прямого движения на попятное. */
function findStation(planetName, from, limitDays = 365*3){
  const P = PLANETS.find(p => p[0] === planetName);
  if (!P) return null;
  const d0 = julianDay(from) - 2451543.5;
  const шаг = (d) => {
    const a1 = planetPos(P, d, state.observer).ra, a2 = planetPos(P, d+1, state.observer).ra;
    let v = a2 - a1;
    if (v > 12) v -= 24;
    if (v < -12) v += 24;
    return v;
  };
  let prev = шаг(d0);
  for (let i = 1; i < limitDays; i++){
    const v = шаг(d0 + i);
    /* нас занимает начало петли: было прямое движение, стало попятное */
    if (prev > 0 && v <= 0)
      return new Date((d0 + i + 2451543.5 - 2440587.5)*86400000);
    prev = v;
  }
  return null;
}

/* Опорная точка эклиптики на горизонте. Точек четыре: равноденствия
   (склонение ноль) и солнцестояния (склонение ±ε). Момент их встречи с
   горизонтом — и есть сценарий: при равноденственных точках эклиптика
   пересекает горизонт ровно на востоке и западе, а её наклон к нему
   крайний; при солнцестоятельных увод от востока-запада наибольший, а
   наклон промежуточный. Числа зависят от широты, поэтому в рецепте их
   нет — они считаются здесь.
   Ищем перебором суток: высота точки меняет знак дважды, восход и
   заход разводятся направлением перехода. Найденный переход уточняем
   делением пополам — до секунд, иначе азимут узла плывёт на градусы. */
function eclipticNodeMoment(lambdaDeg, side, from){
  const L = lambdaDeg*D2R;
  const место = (t) => withDate(t, (д, ctx) => {
    const eps = obliq((julianDay(д) - 2451545)/36525);
    const ra = ((Math.atan2(Math.sin(L)*Math.cos(eps), Math.cos(L))/D2R/15)%24+24)%24;
    const dec = Math.asin(Math.sin(L)*Math.sin(eps))/D2R;
    return horizontalIn(ctx, ra, dec, true);
  });
  const восход = side !== "setting";
  const шаг = 4*60000;
  let t0 = new Date(from), a0 = место(t0).alt;
  for (let i = 1; i <= 24*60/4; i++){
    const t1 = new Date(from.getTime() + i*шаг), a1 = место(t1).alt;
    const переход = восход ? (a0 < 0 && a1 >= 0) : (a0 >= 0 && a1 < 0);
    if (переход){
      let л = t0.getTime(), п = t1.getTime();
      for (let k = 0; k < 24; k++){
        const с = (л + п)/2, a = место(new Date(с)).alt;
        if ((a < 0) === (место(new Date(л)).alt < 0)) л = с; else п = с;
      }
      const t = new Date((л + п)/2), г = место(t);
      return { when: t, азимут: г.az, высота: г.alt };
    }
    t0 = t1; a0 = a1;
  }
  return null;
}

/* Восход и заход СОЛНЦА. Ищем так же, как выход опорной точки на
   горизонт: высота меняет знак, направление перехода разводит восход и
   заход, найденный миг уточняем делением пополам.
   Высота здесь геометрическая, без поправки на рефракцию: карта рисует
   истинное положение светила, и «касание горизонта» на ней — тот миг,
   когда центр диска геометрически на нуле. В жизни рефракция поднимает
   диск примерно на полградуса, и настоящий заход случается на пару
   минут позже — это разница модели, а не ошибка. */
function sunHorizonMoment(side, from){
  const место = (t) => withDate(t, (д, ctx) => {
    const с = sunPos(julianDay(д));
    return horizontalIn(ctx, с.ra, с.dec, true);
  });
  const восход = side !== "setting";
  const шаг = 4*60000;
  let t0 = new Date(from), a0 = место(t0).alt;
  for (let i = 1; i <= 24*60/4; i++){
    const t1 = new Date(from.getTime() + i*шаг), a1 = место(t1).alt;
    const переход = восход ? (a0 < 0 && a1 >= 0) : (a0 >= 0 && a1 < 0);
    if (переход){
      let л = t0.getTime(), п = t1.getTime();
      for (let k = 0; k < 24; k++){
        const с = (л + п)/2;
        if ((место(new Date(с)).alt < 0) === (место(new Date(л)).alt < 0)) л = с; else п = с;
      }
      const t = new Date((л + п)/2), г = место(t);
      return { when: t, азимут: г.az, высота: г.alt };
    }
    t0 = t1; a0 = a1;
  }
  return null;
}

/* Дата, когда Солнце приходит в заданную долготу эклиптики. Нужна для
   наблюдательных сценариев: их смысл не в положении узла самом по себе,
   а в том, что узел выходит на горизонт ВМЕСТЕ с Солнцем — тогда это
   и есть закат или восход, и видно, куда от Солнца уходит планета.
   Ищем по суткам, переход уточняем делением пополам: за сутки долгота
   меняется примерно на градус, и без уточнения промах в дате дал бы
   промах в несколько градусов. */
function solarLongitudeDate(целевая, from){
  const рас = (t) => { let d = solarLon(t) - целевая; while (d > 180) d -= 360;
                       while (d < -180) d += 360; return d; };
  let t0 = new Date(from), d0 = рас(t0);
  for (let i = 1; i <= 400; i++){
    const t1 = new Date(from.getTime() + i*86400000), d1 = рас(t1);
    if (d0 < 0 && d1 >= 0){
      let л = t0.getTime(), п = t1.getTime();
      for (let k = 0; k < 24; k++){
        const с = (л + п)/2;
        if (рас(new Date(с)) < 0) л = с; else п = с;
      }
      return new Date((л + п)/2);
    }
    t0 = t1; d0 = d1;
  }
  return null;
}

/* Найти срок явления по его правилу. Ничего не меняет — только считает. */
function eventDate(ev, from = cam.date){
  if (ev.find.kind === "now") return { when: new Date(from), станция: new Date(from) };
  if (ev.find.kind === "sun-horizon"){
    const у = sunHorizonMoment(ev.find.side, new Date(from));
    if (!у) return null;
    /* Показ начинается ЗАРАНЕЕ: если поставить самый миг касания, зритель
       увидит уже случившееся. Отступ назад — часть рецепта. */
    return { when: new Date(у.when.getTime() - (ev.find.before||0)*1000),
             узел: у, событие: у.when };
  }
  if (ev.find.kind === "ecliptic-node"){
    /* Наблюдательные сценарии привязаны к календарю: сперва дата, когда
       Солнце приходит в нужную долготу, потом момент выхода узла на
       горизонт в эти сутки. Тогда узел встречает горизонт вместе с
       Солнцем — это и есть закат или восход. Геометрические сценарии
       календаря не требуют: им годится ближайшие сутки. */
    let начало = new Date(from);
    if (ev.find.sunLambda !== undefined){
      const д = solarLongitudeDate(ev.find.sunLambda, начало);
      if (!д) return null;
      начало = new Date(д.getTime() - 12*3600000);   // сутки вокруг срока
    }
    const у = eclipticNodeMoment(ev.find.lambda, ev.find.side, начало);
    if (!у) return null;
    return { when: у.when, узел: у };
  }
  if (ev.find.kind === "retrograde"){
    const st = findStation(ev.find.planet, from);
    if (!st) return null;
    return { when: new Date(st.getTime() - (ev.find.before||0)*86400000), станция: st };
  }
  return null;
}

/* Выбрать ЧАС. Срок явления — это дата, а увидеть его можно лишь тогда,
   когда тело поднялось над горизонтом и небо тёмное. Час прежде
   наследовался от того, что стоял на карте: открыл днём — и Марс под
   ногами, показывать нечего. Перебираем сутки с шагом в четверть часа и
   берём миг наибольшей высоты среди тех, когда Солнце ниже −6°
   (гражданские сумерки). Если таких нет вовсе — полярный день, светлое
   лето, — берём просто наибольшую высоту и говорим об этом. */
/* ночь — нужна ли темнота. Для Солнца, разумеется, нет: его снимают днём,
   и час выбирается по наибольшей высоте. Без этой оговорки выборка часа
   для аналеммы искала бы миг, когда Солнце и высоко, и под горизонтом. */
function bestHour(ra, dec, date, now, ночь = true){
  const d0 = new Date(date); d0.setUTCHours(0, 0, 0, 0);
  let лучший = null, лучшийЛюбой = null;
  for (let m = 0; m < 24*60; m += 15){
    withDate(new Date(d0.getTime() + m*60000), (t, ctx)=>{
      const h = horizontalIn(ctx, ra, dec, now);
      const S = sunSeen(julianDay(t), state.observer);
      const sh = horizontalIn(ctx, S.ra, S.dec, true);
      if (!лучшийЛюбой || h.alt > лучшийЛюбой.alt) лучшийЛюбой = { alt: h.alt, t };
      if ((!ночь || sh.alt < -6) && (!лучший || h.alt > лучший.alt)) лучший = { alt: h.alt, t };
    });
  }
  return лучший || лучшийЛюбой;
}

/* Посчитать что-то на заданный момент, не сдвигая карту. Горизонтальные
   координаты считает единственный счёт — _horizComp через view, и вид
   обязан быть настроен на нужную дату. Раньше bestHour крутил cam.date и
   вид сам, а восстанавливал только дату: общий вид оставался от
   последней пробы, 23:45 чужого дня, и жил так до следующего кадра.
   Восстанавливаем оба — и дату, и вид. */
/* Счёт на заданный миг БЕЗ сдвига карты: контекст неба строится прямо
   на этот миг и передаётся в тело. Прежде функция крутила cam.date и
   перестраивала кадр, оставляя общий вид настроенным на чужую дату —
   23:45 другого дня жили там до чьей-нибудь следующей перерисовки. */
function withDate(d, fn){
  return fn(d, deriveSkyContext(d, state.observer));
}

/* ── Установка сцены по рецепту ──────────────────────────────────────
   Порядок жёсткий, и записан он здесь ОДИН раз, а не размазан по
   комментариям у отдельных строк:
     1) время — от него зависит всё остальное;
     2) рамка: режим, поле, увеличение;
     3) ход: промежуток, потом выборка — setSpan выборку сбрасывает,
        чтобы она не залипала, поэтому только в этом порядке;
     4) слои от чистого листа — через их хозяев, чтобы кнопки не врали;
     5) час и взгляд — где тело окажется, зависит от времени;
     6) отметка эпохи.
   Каждая фаза — плоская функция ниже; showEvent лишь называет их. */

/* Рамка: режим, поле, увеличение. «sky» — поле во всё небо: сколько
   именно градусов, зависит от пропорций экрана, поэтому в рецепте
   хранится намерение, а не число. */
function applyFrame(s){
  if (s.dome !== undefined && cam.dome !== s.dome) setDome(s.dome);
  if (s.fov)  setFov(s.fov === "sky" ? fovWholeSky() : s.fov);
  /* «floor» — не число, а требование: столько, чтобы в кадр вошло всё
     видимое небо. Мера зависит от формы окна (в портрете около 0.4, в
     ландшафте почти единица), поэтому рецепт и не может записать число.
     Явлению, которое показывает дугу целиком, нужно именно это. */
  if (s.zoom) setZoom(s.zoom === "floor" ? zoomFloor() : s.zoom);
}

/* Ход. При выборке промежуток всё равно ставим: шаг задаёт выборка, но
   полоса хода на карте показывает именно промежуток — не поставишь, там
   останется прежний «1 ч», хотя время идёт сутками. Выборка строго после
   setSpan: он её сбрасывает. */
function applyRun(s){
  if (s.sample) setSpan(s.sample);
  else if (s.span) setSpan(s.span);
  state.playback.sampleStepSec = s.sample || 0;                 // секунды, как span
}

/* Слои ставим ОТ ЧИСТОГО ЛИСТА: сперва гасим все до единого, потом
   включаем перечисленные в рецепте. Иначе рецепт обязан помнить каждый
   слой поимённо — и однажды забудет: в аналемме забылись метеорные
   потоки, и их радианты размазало следом по всему небу. Новый слой
   тоже будет погашен, а не всплывёт в чужом рецепте. Кнопки обязаны
   показать правду (syncToggles), а буфер следа — очиститься
   (trailWipe): иначе под новым рисунком лежал бы старый. */
function applyLayers(s){
  if (s.layers){
    for (const k of LAYER_KEYS) opt[k] = false;
    for (const k in s.layers) opt[k] = s.layers[k];
  }
  if (s.trail !== undefined) opt.trail = s.trail;
  /* Освещение — через его хозяина setLight: он ведёт и night, и opt.day,
     и весь селектор в панели. Прежде показ писал opt.day напрямую, и
     после аналеммы карта стояла в «всегда ночь», а селектор показывал
     прежнее — тот же грех «панель врёт», что был у кнопок слоёв.
     Красный режим показ НЕ снимает: сохранение ночного зрения дороже
     рецепта, а opt.day в красном и так погашен. */
  if (s.day !== undefined && !night) setLight(s.day ? "real" : "night");
  syncToggles();
  trailWipe = true;
  syncLayersN();
}

/* Взгляд рецепта: прямое задание высоты и азимута. Одно место на обе
   ветки — раньше эти четыре строки жили дословным дублем. */
function applyGaze(s){
  if (s.alt !== undefined) cam.altitudeDeg = clamp(s.alt, cam.dome?0:-20, 90);
  if (s.az  !== undefined) cam.azimuthNorthDeg  = norm360(s.az);
  syncAim();
}

/* Показать явление: поставить время, рамку, ход, слои и навестись. */
function showEvent(ev){
  const срок = eventDate(ev);
  if (!срок){ note(`«${ev.name}»: срок не найден`, 3000); return null; }
  /* Идущий ход останавливаем: показ ставит сцену, и двигать время под
     руками установки нечего — пользователь увидит начальный кадр и сам
     нажмёт Пуск, как и говорит подсказка рецепта. */
  stopPlay();
  const s = ev.set;
  cam.date = срок.when;
  applyFrame(s);
  applyRun(s);
  applyLayers(s);
  /* Час и взгляд. Наводимся на само тело: где оно окажется, зависит от
     даты и часа, поэтому сперва время, потом наведение. */
  const цель = SEARCH_INDEX.find(e => e.name === (ev.find.planet||""));
  let низко = false;
  if (цель){
    const c = resolve(цель);
    const час = bestHour(c.ra, c.dec, cam.date, c.now, ev.find.planet !== "Солнце");
    if (час){ cam.date = час.t; низко = час.alt < 10; }
    /* Наведение на тело — не всегда то, что нужно. Когда рецепт задаёт
       свой взгляд (весь круг неба, север внизу), наведение перебило бы
       его и петля ушла бы из кадра; метка на теле остаётся. */
    if (s.aim === false){ applyGaze(s); target = цель; syncAim(); }
    else aimAt(цель);
  } else applyGaze(срок.узел ? { ...s, az: срок.узел.азимут } : s);
  /* Отметка эпохи — и сразу сравнение: показ ставит сцену целиком, а не
     оставляет полдела. Прежде отметка была молчаливой (только cmpDate),
     и «Пуск» перетирал её при выключенном сравнении — начало петли
     терялось, стоило сдвинуть дату. Явную отметку пуск не трогает. */
  if (s.mark) markEpoch(true);
  renderNow();
  /* Станция — слово попятного движения; явлению «от сегодня» оно чужое:
     прежде аналемма писала «Станция <сегодня>» — бессмыслицу. */
  const хвост = ev.find.kind === "retrograde"
    ? ` Станция ${срок.станция.toLocaleDateString("ru-RU")}.` : "";
  note(`${ev.name}: ${ev.hint||""}${хвост}`
     + (низко ? " Тело низко над горизонтом — в эти дни иначе не выходит." : ""), 5000);
  return срок;
}

/* ── Явление «Солнце за день» ─────────────────────────────────────────
   Первая пользовательская сцена поверх готового движка явлений. Здесь
   НЕТ ни новой астрономии, ни своей выборки, ни своей траектории, ни
   своего renderer: всё это уже есть, и ниже — только описание явления и
   тонкий переходник к нему.

   Описание — данные: что варьируется, с каким шагом, где границы, какой
   ролью показывать. Ни цветов, ни толщин: они принадлежат политике
   показа.

   Полярный день и полярную ночь решает ПОТРЕБИТЕЛЬ, а не решатель
   границ: тот честно отвечает «пересечения нет», а что это значит —
   Солнце не заходит или не восходит — видно по высоте. */
const СОЛНЦЕ_ЗА_ДЕНЬ = {
  id: "sun-today",
  styleRole: "current-path",
  stepSec: 600,            // десять минут: полторы сотни точек на сутки
  bracketSec: 240,         // грубый проход для границ, как у прежних искателей
  horizonLevelDeg: 0,      // канонический горизонт карты: центр диска, без рефракции
};

/* Переходник к астрономии: высота Солнца в миг, заданный числом. */
function солнечнаяВысота(observer){
  return (мс) => {
    const t = new Date(мс);
    const ctx = deriveSkyContext(t, observer);
    const с = sunSeen(julianDay(t), observer);
    return horizontalIn(ctx, с.ra, с.dec, true).alt;
  };
}

/* Значения параметра: от восхода до заката, концами — сами границы.
   Если пересечений нет, Солнце за эти сутки горизонта не переходило —
   полярный день или полярная ночь. Разницу между ними здесь НЕ решаем:
   область определения в обоих случаях одна и та же — полные сутки, — а
   что из неё видно, скажет описатель по высоте каждой точки. В полярную
   ночь выйдет траектория из всех выборок, все скрытые, и ноль видимых
   сегментов; пустая область означала бы, что явления в эти сутки нет
   вовсе, а оно есть — Солнце идёт под горизонтом. */
function значенияСолнечногоДня(observer, instant, оп){
  const высота = солнечнаяВысота(observer);
  const сдвиг = (observer.longitudeEastDeg/360)*86400000;
  const полночь = Math.floor((instant.getTime() + сдвиг)/86400000)*86400000 - сдвиг;
  const общее = { from: полночь, to: полночь + 86400000, step: оп.bracketSec*1000,
                  evaluate: высота, level: оп.horizonLevelDeg };
  const восход = findCrossing({ ...общее, direction: "rising" });
  const закат  = findCrossing({ ...общее, direction: "falling" });
  const шаг = оп.stepSec*1000;
  if (!восход.found || !закат.found){
    const сутки = [];
    for (let t = полночь; t <= полночь + 86400000; t += шаг) сутки.push(t);
    return сутки;
  }
  const от = Math.min(восход.parameter, закат.parameter);
  const до = Math.max(восход.parameter, закат.parameter);
  const out = [от];
  for (let t = от + шаг; t < до; t += шаг) out.push(t);
  out.push(до);
  return out;
}

/* Само явление: выборка → траектория. Ни одной строки движка. */
function солнечныйДеньЯвление(observer, instant, оп){
  const высота = солнечнаяВысота(observer);
  const значения = значенияСолнечногоДня(observer, instant, оп);
  return buildTrace(sampleValues(значения, мс => {
    const t = new Date(мс);
    const ctx = deriveSkyContext(t, observer);
    const с = sunSeen(julianDay(t), observer);
    return horizontalIn(ctx, с.ra, с.dec, true);
  }), s => ({
    position: { altitude: s.value.alt, azimuth: s.value.az },
    /* допуск — точность решателя границ: конец дуги найден делением
       пополам и отличается от уровня на доли угловой секунды */
    status: s.value.alt >= оп.horizonLevelDeg - 1e-4 ? "visible" : "hidden",
    reason: s.value.alt >= оп.horizonLevelDeg - 1e-4 ? null : "below-horizon",
  }));
}

/* Дуга зависит от наблюдателя и суток, а не от камеры: держим последний
   ответ, чтобы полторы сотни горизонтальных координат не считались на
   каждый кадр. Ключ включает наблюдателя — иначе смена места молча
   отдавала бы чужую дугу. */
let _дуга = null;
function солнечнаяДугаКадра(frame, observer, instant, оп){
  const ключ = [observer.body, observer.latitudeDeg, observer.longitudeEastDeg,
                оп.stepSec, Math.floor((instant.getTime() +
                  (observer.longitudeEastDeg/360)*86400000)/86400000)].join("|");
  if (!_дуга || _дуга.ключ !== ключ)
    _дуга = { ключ, trace: солнечныйДеньЯвление(observer, instant, оп) };
  return _дуга.trace;
}

/* ── Явление «Солнце за год»: четыре пути ────────────────────────────
   Не четыре новых явления, а четыре значения внешнего параметра над тем
   же суточным путём. Даты не прибиты числами: они находятся тем же
   общим решателем по эклиптической долготе Солнца — 0°, 90°, 180°,
   270°, — поэтому меняется год, и даты пересчитываются сами. */
const СОЛНЦЕ_ЗА_ГОД = {
  id: "sun-seasons",
  день: СОЛНЦЕ_ЗА_ДЕНЬ,
  даты: [
    { ключ: "spring", solarLongitudeDeg: 0,   styleRole: "equinox-path" },
    { ключ: "summer", solarLongitudeDeg: 90,  styleRole: "summer-path"  },
    { ключ: "autumn", solarLongitudeDeg: 180, styleRole: "equinox-path" },
    { ключ: "winter", solarLongitudeDeg: 270, styleRole: "winter-path"  },
  ],
};

/* Композиция: внешняя выборка по датам, внутри — тот же суточный путь.
   Ни новой машины состояний, ни своей астрономии. */
function солнечныеПутиГода(observer, instant, оп){
  const год = Date.UTC(new Date(instant.getTime()).getUTCFullYear(), 0, 1);
  return sampleValues(оп.даты, д => {
    const срок = findCrossing({
      from: год, to: год + 400*86400000, step: 86400000,
      evaluate: (мс) => {
        let р = solarLon(new Date(мс)) - д.solarLongitudeDeg;
        while (р > 180) р -= 360;
        while (р < -180) р += 360;
        return р;                    // обёртка вокруг 0/360 — дело величины
      },
      level: 0, direction: "rising" });
    return { styleRole: д.styleRole,
             trace: солнечныйДеньЯвление(observer, new Date(срок.parameter), оп.день) };
  });
}

/* Четвёрка зависит от наблюдателя и года, но не от камеры. */
let _пути = null;
function солнечныеПутиКадра(observer, instant, оп){
  const ключ = [observer.body, observer.latitudeDeg, observer.longitudeEastDeg,
                оп.день.stepSec,
                new Date(instant.getTime()).getUTCFullYear()].join("|");
  if (!_пути || _пути.ключ !== ключ)
    _пути = { ключ, пути: солнечныеПутиГода(observer, instant, оп) };
  return _пути.пути;
}

/* Список явлений в панели: собирается из данных, а не пишется в разметке
   — иначе новая запись в data/events.js осталась бы невидимой. */
{
  const box = document.getElementById("eventsList");
  const счёт = document.getElementById("eventsN");
  const список = window.EVENTS || [];
  счёт.textContent = список.length ? `${список.length}` : "";
  for (const ev of список){
    const b = document.createElement("button");
    b.className = "t"; b.id = "ev-" + ev.id;
    b.textContent = ev.name;
    b.title = ev.note;
    b.addEventListener("click", ()=>{
      showEvent(ev);
      document.getElementById("events").removeAttribute("open");
    });
    box.appendChild(b);
  }
}
