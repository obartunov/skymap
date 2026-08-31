/* ══════════════════════════════════════════════════════════════════
   Сцена наблюдения: то, что можно передать другому человеку

   Сцена — не новое явление и не новая астрономия. Это разрешённое
   состояние наблюдения: место, миг, взгляд и то, что показано. Карта
   умеет его собрать, записать в ссылку и восстановить.

     рецепт явления ──находит срок──┐
                                    ├──> applyScene(...)
     ссылка ────────разбор──────────┘

   Одна дверь на оба пути нарочно: две независимые установки камеры и
   времени однажды разошлись бы, и ссылка показывала бы не то, что
   рецепт.

   Чего в сцене НЕТ: открыта ли панель, что набрано в поиске, какая
   карточка висит, идёт ли ход, что в кэше, где что на холсте. Всё это
   — сиюминутное состояние прибора, а не наблюдение; передавать его
   значит передавать чужую мышь вместо своего неба.

   Ссылка живёт в хвосте после решётки: серверу он не отправляется,
   поэтому карта остаётся автономным файлом, а ссылка без хвоста
   открывает её ровно как раньше. Формат назван версией — v1: чужую
   версию мы отвергнем внятно, а не покажем чужое небо молча. */

const SCENE_VERSION = "v1";

/* Ключи слоёв в ссылке — все переключаемые слои карты. day не входит:
   он производная освещения, и хозяин у него setLight. grid числовой
   (0 нет, 1 высоты, 2 экватор), поэтому едет отдельным полем. */
const SCENE_LAYER_KEYS = ["stars","fig","bnd","col","ecl","mer","nam","lum",
                          "sun","moon","pl","mw","cl","dso","met","bh","sn",
                          "grad","trail"];
/* Ключи, которых в карте больше нет, но которые могли уехать в чужие
   ссылки. Ссылку на небо люди присылают друг другу и хранят годами;
   упасть на ней с «слой: «leg»» нельзя, поэтому такие ключи принимаются
   и молча пропускаются. В новые ссылки они не попадают: список выше — то,
   что карта умеет ПОКАЗАТЬ, и запись идёт только по нему. */
const SCENE_LAYER_ОТЖИВШИЕ = ["leg"];

function округл(x, знаков){
  const м = Math.pow(10, знаков);
  return Math.round(x*м)/м;
}

/* Сцена из нынешнего состояния карты. Округления объявлены здесь и
   только здесь: это и есть цена записи в ссылку. */
function currentScene(){
  const о = state.observer;
  return {
    v: 1,
    observer: { body: о.body,
                lat: округл(о.latitudeDeg, 4),
                lon: округл(о.longitudeEastDeg, 4) },
    instant: Math.round(cam.date.getTime()/1000)*1000,   // до секунды
    /* Часы автора: миг переносит НЕБО, а этот сдвиг — инструкцию. Без
       него «9 августа в 04:57» у читателя в другом поясе показалось бы
       другим числом, и, поправив его руками, он сдвинул бы небо. */
    displayOffsetMin: currentDisplayOffsetMin(),
    /* Язык пишется в новые ссылки явно: у читателя в другом языке подписи
       иначе поехали бы от его карты, а не от той, которой делились. */
    lang: state.ui.lang,
    view: { dome: !!cam.dome,
            alt: округл(cam.altitudeDeg, 2),
            az:  округл(norm360(cam.azimuthNorthDeg), 2),
            zoom: округл(cam.zoom, 4),
            fov:  округл(cam.fov, 2) },
    presentation: {
      light: state.display.lighting,
      layers: SCENE_LAYER_KEYS.filter(k => !!opt[k]),
      grid: opt.grid|0,
      phenomenon: активноеЯвление || null,
    },
    /* ── Что ещё меняет ВИДИМОЕ небо ──────────────────────────────────
       Рефракция и предел величин меняют то, что человек реально видит:
       без них ссылка обещает одно небо, а показывает другое. Аналемма и
       полоса суток — тоже часть выбранного показа, а не открытая панель
       и не положение пальца.

       Промежуток оси — это ВИД времени, временной сородич увеличения.
       Ход времени сюда не входит нарочно: ссылка не смеет запустить
       часы у получателя, и политика выборки явления — тоже не её дело. */
    optics: { refraction: !!state.display.refraction,
              magLimit: округл(state.display.magnitudeLimit, 2) },
    span: { value: state.time.navSpan.value, unit: state.time.navSpan.unit },
    instruments: { analemma: !!(state.analemma && state.analemma.active),
                   daynight: !!(state.daynight && state.daynight.active) },
    /* Способ показа звёзд — видимое состояние карты: «как глазом» и
       «учебный вид» дают разное небо на одном и том же наблюдении.
       Физика у них общая, поэтому это ПОКАЗ, а не астрономия. */
    starProfile: state.display.starProfile,
    figNames: !!opt.figNam,
    /* ВЫБРАННАЯ КОМЕТА — часть видимого неба, а не открытая панель. Без
       неё ссылка обещает одно небо, а показывает другое: получатель
       приходил на верную дату и в верное место, и не находил кометы, о
       которой ссылка. Хранится каноническое имя объекта и появление —
       того же, чем живёт искатель. */
    comet: state.display.comet
      ? { id: state.display.comet.id, apparition: state.display.comet.apparition || null }
      : null,
  };
}

/* ── Схема v1: один список полей ──────────────────────────────────────
   Поля объявлены ОДИН раз, и этим списком пользуются все три дела: запись
   ссылки, разбор и порядок предупреждений. Два списка неминуемо разошлись
   бы, и предупреждения поехали бы в порядке чтения строки — то есть в том,
   в каком их написал чужой человек.

   Класс поля — не «физика против интерфейса», а можно ли без него
   показать ТО ЖЕ наблюдение:

     atomic       t, o, v, f — миг, наблюдатель, камера, явление.
                  Негодное значение отвергает сцену ЦЕЛИКОМ, с причиной,
                  карта остаётся как была. Сломанный зум это уже другое
                  наблюдение, а не то же самое чуть иначе.

     recoverable  p, z — показ и часы автора. Сцена принимается, поле
                  заменяется умолчанием, и человеку об этом ГОВОРЯТ.
                  Молчаливая подмена недопустима: миг и астрономия не
                  меняются, а показываемые дата и час — меняются. */
const СХЕМА_V1 = [
  { key: "t", класс: "atomic",      обязательное: true  },
  { key: "o", класс: "atomic",      обязательное: true  },
  { key: "v", класс: "atomic",      обязательное: true  },
  { key: "p", класс: "recoverable", обязательное: false },
  { key: "z", класс: "recoverable", обязательное: false },
  { key: "lang", класс: "recoverable", обязательное: false },
  { key: "f", класс: "atomic",      обязательное: false },
  /* Новые поля v1: необязательные и восстановимые. Версию не поднимаем —
     разбор идёт ПО СХЕМЕ, поэтому старая карта лишние ключи молча
     пропустит, а новая примет старую ссылку без них. Поднимать версию
     пришлось бы, если бы изменился смысл существующего поля, его запись
     или появилось обязательное atomic-состояние. */
  /* Выбранная комета. Восстановимая: негодное имя — это отсутствие
     кометы на карте, а не другое наблюдение, поэтому ссылка не
     отвергается целиком. */
  { key: "c", класс: "recoverable", обязательное: false },
  { key: "r", класс: "recoverable", обязательное: false },
  { key: "m", класс: "recoverable", обязательное: false },
  { key: "s", класс: "recoverable", обязательное: false },
  { key: "i", класс: "recoverable", обязательное: false },
  { key: "sp", класс: "recoverable", обязательное: false },
  /* Названия созвездий отдельным полем, а НЕ ещё одним именем в списке
     слоёв. Список несёт только включённые ключи, и «figNam там нет»
     значило бы сразу две разные вещи: новая ссылка выключила названия —
     или старая ссылка про них не знала вовсе. Отдельное поле различает
     эти случаи: есть поле — воля автора, нет поля — старая ссылка. */
  { key: "cn", класс: "recoverable", обязательное: false },
];

/* Запись: короткие поля через «;», внутри поля — через запятую.
   Ни выражений, ни кода: только числа, слова из известных списков и
   имена слоёв. Порядок — по схеме, а не по тому, как легло в код. */
function encodeScene(sc){
  const п = sc.presentation, в = sc.view, о = sc.observer;
  const запись = {
    t: () => `${sc.instant}`,
    o: () => `${о.lat},${о.lon},${о.body}`,
    v: () => `${в.dome ? "h" : "m"},${в.alt},${в.az},${в.zoom},${в.fov}`,
    p: () => `${п.light},${п.grid},${п.layers.join(".") || "-"}`,
    z: () => `${sc.displayOffsetMin}`,
    lang: () => sc.lang || null,
    f: () => п && п.phenomenon ? `${п.phenomenon}` : null,
    r: () => sc.optics ? (sc.optics.refraction ? "1" : "0") : null,
    m: () => sc.optics ? `${sc.optics.magLimit}` : null,
    s: () => sc.span ? `${sc.span.value},${sc.span.unit}` : null,
    i: () => sc.instruments
           ? `${sc.instruments.analemma ? "1" : "0"}${sc.instruments.daynight ? "1" : "0"}`
           : null,
    c: () => sc.comet && sc.comet.id
           ? `${sc.comet.id}${sc.comet.apparition ? "~" + sc.comet.apparition : ""}` : null,
    sp: () => sc.starProfile || null,
    cn: () => sc.figNames === null || sc.figNames === undefined
            ? null : (sc.figNames ? "1" : "0"),
  };
  const части = [SCENE_VERSION];
  for (const поле of СХЕМА_V1){
    const зн = запись[поле.key]();
    if (зн !== null && зн !== undefined) части.push(`${поле.key}=${зн}`);
  }
  return "scene=" + части.join(";");
}

/* ── Разбор: только решение, ни одной правки карты ────────────────────
   Порядок жёсткий: сперва разобрать и проверить ВСЁ, потом применить
   один раз. Нельзя поставить показ, потом часы, потом наткнуться на
   негодную камеру и откатывать: откат сложнее установки, а половина
   применённой сцены — это чужое небо, которого не просил никто.

   Возврат — приговор, а не действие:

     { scene, warnings, error }

   scene    разобранная сцена с уже нормализованными восстановимыми
            полями (null, если отказ);
     warnings список предупреждений в порядке СХЕМЫ, а не строки;
     error    причина отказа для atomic-поля, иначе null.

   Непонятное ПОЛЕ по-прежнему пропускается: ссылка из будущей версии
   откроется тем, что нынешняя понимает, вместо пустого экрана. */
function decodeScene(текст){
  const строка = String(текст || "").replace(/^#/, "");
  if (!строка.startsWith("scene=")) return отказ("в ссылке нет сцены");
  const поля = строка.slice(6).split(";").filter(Boolean);
  if (!поля.length) return отказ("сцена пуста");
  if (поля[0] !== SCENE_VERSION)
    return отказ(`версия сцены «${поля[0]}» не понятна этой карте`);

  const сырое = {};
  for (const поле of поля.slice(1)){
    const знак = поле.indexOf("=");
    сырое[знак < 0 ? поле : поле.slice(0, знак)] = знак < 0 ? "" : поле.slice(знак + 1);
  }

  const число = (s, имя, от, до) => {
    const x = Number(s);
    if (!isFinite(x) || x < от || x > до) throw new Error(`${имя}: «${s}»`);
    return x;
  };
  const разбор = {
    t: (зн) => число(зн, "миг", -62135596800000, 253402300799000),
    o: (зн) => {
      const [lat, lon, body] = зн.split(",");
      if (body !== "earth" && body !== "moon") throw new Error(`тело: «${body}»`);
      return { lat: число(lat, "широта", -90, 90),
               lon: число(lon, "долгота", -180, 180), body };
    },
    v: (зн) => {
      const [купол, alt, az, zoom, fov] = зн.split(",");
      if (купол !== "h" && купол !== "m") throw new Error(`вид: «${купол}»`);
      return { dome: купол === "h",
               alt: число(alt, "высота взгляда", -90, 90),
               az:  число(az,  "азимут", 0, 360),
               zoom: число(zoom, "увеличение", 0.01, 100),
               fov:  число(fov, "поле", 1, 360) };
    },
    p: (зн) => {
      const [свет, сетка, слои] = зн.split(",");
      if (!["catalog","realistic","red"].includes(свет))
        throw new Error(`освещение: «${свет}»`);
      const список = (слои === "-" || слои === undefined) ? [] : слои.split(".");
      for (const k of список)
        if (!SCENE_LAYER_KEYS.includes(k) && !SCENE_LAYER_ОТЖИВШИЕ.includes(k))
          throw new Error(`слой: «${k}»`);
      return { light: свет, grid: число(сетка, "сетка", 0, 2),
               layers: список, phenomenon: null };
    },
    z: (зн) => число(зн, "сдвиг часов", -1080, 1080),
    lang: (зн) => { if (!ЯЗЫКИ.includes(зн)) throw new Error(`язык: «${зн}»`); return зн; },
    f: (зн) => { if (!зн) throw new Error("явление: пусто"); return зн; },
    r: (зн) => { if (зн !== "0" && зн !== "1") throw new Error(`рефракция: «${зн}»`);
                 return зн === "1"; },
    m: (зн) => число(зн, "предел величин", MAG_MIN, MAG_MAX),
    s: (зн) => { const [v, unit] = зн.split(",");
                 if (!NAV_UNIT_MS[unit] && unit !== "month" && unit !== "year")
                   throw new Error(`мера промежутка: «${unit}»`);
                 return { value: число(v, "промежуток", 0.001, 10000), unit }; },
    cn: (зн) => { if (зн !== "0" && зн !== "1")
                    throw new Error(`названия созвездий: «${зн}»`);
                  return зн === "1"; },
    sp: (зн) => { if (зн !== "eye" && зн !== "learning")
                    throw new Error(`показ звёзд: «${зн}»`);
                  return зн; },
    i: (зн) => { if (!/^[01][01]$/.test(зн)) throw new Error(`приборы: «${зн}»`);
                 return { analemma: зн[0] === "1", daynight: зн[1] === "1" }; },
  };
  /* Умолчание восстановимого поля. У показа оно особое: «как у карты»,
     то есть поле просто не применяется. Второго списка умолчаний показа
     заводить нельзя — он разошёлся бы с настоящими умолчаниями карты. */
  /* Умолчание восстановимого поля — НЕ второй список значений, а «поле не
     применяется»: карта остаётся при том, что у неё было. Иначе у языка,
     показа и часов завелись бы вторые умолчания, которые однажды разойдутся
     с настоящими. Откат fr → ru получается сам собой: у карты язык ru. */
  const УМОЛЧАНИЕ = { p: null, z: null, lang: null,
                      r: null, m: null, s: null, i: null };
  /* Отступление восстановимого поля — «ОСТАВИТЬ КАК ЕСТЬ», а не «взять
     заводское»: второй набор умолчаний внутри разбора однажды разошёлся
     бы с makeDefaultScene. Отсюда две разные истории: поля НЕТ — автор о
     нём ничего не говорил, молчим; поле ЕСТЬ, но негодное — намерение
     автора выполнить нельзя, оставляем как есть и ГОВОРИМ. */
  const ПОЧЕМУ = { p: "показ взят обычный", z: "часы взяты устройства",
                   lang: "язык оставлен прежний",
                   r: "рефракция оставлена ваша", m: "предел величин оставлен ваш",
                   s: "промежуток оси оставлен ваш", i: "приборы оставлены ваши" };

  const разобрано = {}, warnings = [];
  for (const поле of СХЕМА_V1){
    const есть = поле.key in сырое;
    if (!есть){
      /* Отсутствие — не порча. Обязательное atomic-поле без значения это
         не та же сцена; необязательное просто не задано, и ссылки первой
         поры законно не писали ни часов, ни явления. */
      if (поле.обязательное) return отказ("в сцене не хватает места, мига или взгляда", warnings);
      разобрано[поле.key] = поле.класс === "recoverable" ? УМОЛЧАНИЕ[поле.key] : null;
      continue;
    }
    try {
      разобрано[поле.key] = разбор[поле.key](сырое[поле.key]);
    } catch (e){
      if (поле.класс === "atomic") return отказ(e.message, warnings);
      разобрано[поле.key] = УМОЛЧАНИЕ[поле.key];
      warnings.push({ field: поле.key, reason: e.message, instead: ПОЧЕМУ[поле.key] });
    }
  }

  const p = разобрано.p;
  if (p) p.phenomenon = разобрано.f || null;
  /* Явление живёт в показе, но класс у него свой: рецепт сам ставит миг,
     камеру и слои, и негодное имя — это другое наблюдение, а не другой
     оттенок. Если показа нет вовсе, явление всё равно донесём. */
  const sc = { v: 1, lang: разобрано.lang,
               optics: (разобрано.r === null && разобрано.m === null) ? null
                     : { refraction: разобрано.r, magLimit: разобрано.m },
               span: разобрано.s, instruments: разобрано.i,
               starProfile: разобрано.sp, figNames: разобрано.cn,
               comet: разобрано.c ? (() => {
                 const ч = String(разобрано.c).split("~");
                 return { id: ч[0], apparition: ч[1] || null };
               })() : null,
               observer: разобрано.o, instant: разобрано.t, view: разобрано.v,
               presentation: p || (разобрано.f ? { light: null, grid: null,
                                                   layers: null, phenomenon: разобрано.f }
                                               : null),
               displayOffsetMin: разобрано.z };
  return { scene: sc, warnings, error: null };
}
function отказ(причина, warnings){ return { scene: null, warnings: warnings || [], error: причина }; }

/* Предупреждения словами — тем же порядком, каким они собраны. */
function warningsText(warnings){
  if (!warnings || !warnings.length) return "";
  return tr({ ru: "В ссылке не понято: ", en: "Not understood in the link: " })
       + warnings.map(w => `${w.reason} — ${w.instead}`).join("; ");
}

/* Установка сцены — одна дверь для ссылки и для рецепта явления.
   Части необязательны: рецепт задаёт своё, ссылка — всё. */
function applyScene(sc){
  if (!sc) return;
  /* Сцена меняет МИР, а не закрывает рассказ: прежний цикл бросается БЕЗ
     отката. Иначе старое состояние на миг вмешалось бы в новое — это
     продолжение урока B3: применение сцены обнуляет родословную
     предыдущего мира. */
  закрытьЯвление({ откат: false });
  if (sc.lang) setLang(sc.lang);
  /* Здесь НЕ проверяют. Всё, что могло быть негодным, отсеяно разбором;
     сюда приходит уже принятое решение и применяется один раз. */
  if (sc.observer){
    const место = { latitudeDeg: sc.observer.lat, longitudeEastDeg: sc.observer.lon };
    Object.assign(state.observer,
      sc.observer.body === "moon" ? createMoonObserver(место) : createEarthObserver(место));
    /* Сцена несёт координаты, а не имя: подписываем по ближайшему
       известному месту, как и всякую точку без автора. */
    подписатьМесто(место.latitudeDeg, место.longitudeEastDeg);
  }
  /* Часы ставим ПЕРЕД мигом: показания пишутся тут же, и поставь мы их
     после, поле даты успело бы показать чужое число. */
  state.time.displayOffsetMin =
    (sc.displayOffsetMin === null || sc.displayOffsetMin === undefined)
      ? null : sc.displayOffsetMin;
  if (sc.instant !== null && sc.instant !== undefined){
    stopPlay();
    cam.date = new Date(sc.instant);
  }
  /* Взгляд и рамка — теми же фазами, что у рецепта: одна установка на
     оба пути. Имена полей у рецепта и у сцены нарочно совпадают. */
  const в = sc.view;
  if (в){
    applyFrame({ dome: в.dome, fov: в.fov, zoom: в.zoom });
    applyGaze({ alt: в.alt, az: в.az });
  }
  const п = sc.presentation;
  if (п){
    /* Показа может не быть вовсе (негодный или не указан) — тогда явление
       всё равно ставится, а слои, сетка и освещение остаются картины. */
    if (п.layers){
      const слои = {};
      for (const k of п.layers) слои[k] = true;
      /* Сцена — не событие истории сеанса: снимки и признаки рассказа
         она не трогает (см. второй довод applyLayers). */
      applyLayers({ layers: слои, trail: п.layers.includes("trail"),
                    phenomenon: п.phenomenon || null }, { жизненныйЦикл: false });
      opt.grid = п.grid|0;
      state.display.lighting = п.light;
    } else {
      applyLayers({ phenomenon: п.phenomenon || null }, { жизненныйЦикл: false });
    }
    state.playback.sampleStepSec = 0;
    syncToggles();
  }
  /* Выбранная комета — СВОЕЙ дверью, тем же selectComet, которым ходит
     искатель, а не записью в состояние: иначе ссылка ставила бы поле,
     которое через настоящий путь установки не проходит. Дверь сама
     решит, есть ли что рисовать в этот миг, и сама скажет, если нет. */
  if (sc.comet && sc.comet.id && typeof selectComet === "function"){
    if (sc.comet.apparition)
      state.display.comet = { id: sc.comet.id, apparition: sc.comet.apparition };
    selectComet(sc.comet.id);
  }
  /* Порядок: сперва то, что меняет само небо, потом приборы. Каждое поле
     ставится СВОЕЙ существующей дверью — иначе получилось бы поле,
     которое «формально сериализуется», а через настоящий путь установки
     не проходит. Null значит «автор не говорил» — ничего не трогаем. */
  if (sc.optics){
    if (sc.optics.refraction !== null && sc.optics.refraction !== undefined)
      setRefraction(sc.optics.refraction);
    if (sc.optics.magLimit !== null && sc.optics.magLimit !== undefined)
      setMagnitudeLimit(sc.optics.magLimit);
  }
  if (sc.span) setNavSpan(sc.span);
  if (sc.instruments){
    if (sc.instruments.analemma !== undefined)
      аналеммаПереключить(!!sc.instruments.analemma);
    if (sc.instruments.daynight !== undefined)
      state.daynight = { ...state.daynight, active: !!sc.instruments.daynight };
  }
  /* Поля НЕТ — ничего не применяем: старая ссылка про способ показа
     ничего не говорила, и нынешний у получателя остаётся. */
  /* Способ показа звёзд. Ссылка ГОВОРИТ — слушаемся дословно. Молчит —
     значит она из эпохи до профилей, а тогда карта выглядела ровно как
     нынешний «учебный вид»: воспроизводим то, что видел её автор, а не
     оставляем нынешний вид получателя. */
  звёздныйПрофильПереключить(sc.starProfile || "learning");
  /* Названия созвездий: если ссылка о них ГОВОРИТ — слушаемся дословно;
     если молчит, значит она старая, и повторяем то, что её автор ВИДЕЛ:
     тогда подписи созвездий показывались лишь при фигурах и общих
     названиях сразу. Правило применяется только к молчащей ссылке —
     новая независимость от него не страдает. */
  if (sc.figNames !== null && sc.figNames !== undefined)
    setLayer("figNam", sc.figNames, "система");
  else if (sc.presentation && sc.presentation.layers)
    setLayer("figNam", !!opt.fig && !!opt.nam, "система");
  syncTimeInputs();
  renderNow();
}

/* ── Умолчания приложения — РЕЦЕПТ, а не сохранённая сцена ────────────
   Три вещи, которые прежде путались, теперь названы порознь:

     СЦЕНА              сохранённое состояние мира: «покажи именно это»
     СНИМОК ЯВЛЕНИЯ     история нынешнего сеанса: «куда вернуться»
     УМОЛЧАНИЯ          функция, а не запись: «дай чистое небо здесь и сейчас»

   Поэтому умолчания СТРОЯТСЯ заново при каждом обращении: миг берётся
   нынешний, а не снятый при загрузке. Иначе ссылка из 2030 года и кнопка
   «к умолчаниям» стали бы одним и тем же, и воспроизводимость поехала бы
   в обе стороны. Воспроизводимость обеспечивает ссылка; умолчания дают
   чистое небо.

   Место берётся ТОЙ ЖЕ цепочкой, что у чистого запуска: если человек уже
   разрешил геолокацию, оно у него в state.observer и остаётся, иначе —
   заводское место карты. Второй реализации цепочки здесь не заводим. */
const МЕСТО_ПО_УМОЛЧАНИЮ = { lat: 55.8333, lon: 37.6167 };
function makeDefaultScene(){
  /* `located` поднимается ровно тогда, когда место пришло от устройства
     (useHere): это и есть «цепочка чистого запуска», и своей второй мы
     не заводим. */
  const своё = (typeof located !== "undefined" && located)
    ? { lat: округл(state.observer.latitudeDeg, 4),
        lon: округл(state.observer.longitudeEastDeg, 4) }
    : МЕСТО_ПО_УМОЛЧАНИЮ;
  return {
    v: 1,
    observer: { body: "earth", lat: своё.lat, lon: своё.lon },
    instant: Date.now(),
    displayOffsetMin: null,
    lang: state.ui.lang,
    view: { dome: true, alt: 0, az: 180, zoom: 1, fov: 150 },
    presentation: {
      light: "catalog",
      layers: SCENE_LAYER_KEYS.filter(k => !!OPT0[k]),
      grid: OPT0.grid|0,
      phenomenon: null,
    },
  };
}

/* «К умолчаниям»: чистое небо здесь и сейчас. Операция намеренно
   разрушительная — она закрывает явление и лабораторию, снимает след и
   выборку, а не «возвращает как было». Возврат к «как было» — это
   ссылка (сцена) и снимок явления, у них свои двери. */
function кУмолчаниям(){
  /* Умолчания владения НЕ спрашивают: откатывать явление перед чистым
     небом незачем — получилось бы лишнее состояние по дороге. */
  закрытьЯвление({ откат: false });
  /* Опыт закрывается СВОЕЙ дверью: у неё свои обязанности (вернуть слои,
     которые он потребовал, и оболочку), и обходить её нельзя. */
  if (typeof опВыйти === "function" && state.lab && state.lab.active) опВыйти();
  if (state.lab && state.lab.active) лабЗакрыть();
  if (state.latlab && state.latlab.active) латЗакрыть();
  if (state.analemma) state.analemma.active = false;
  if (state.daynight) state.daynight.active = false;
  setPhenomenon(null);
  trailEngine.clear("к умолчаниям");
  state.playback.sampleStepSec = 0;
  state.playback.sampleMotion = null;
  for (const k in OPT0) opt[k] = OPT0[k];
  applyScene(makeDefaultScene());
  syncToggles();
  renderNow();
}

/* Ссылка на нынешнюю сцену. Хвост после решётки — единственное, что
   меняется: путь к самому файлу остаётся чей был. */
function currentSceneUrl(){
  const база = (typeof location !== "undefined" && location.href)
    ? String(location.href).split("#")[0] : "";
  return база + "#" + encodeScene(currentScene());
}

/* Открытие по ссылке: хвост читается один раз при загрузке. Плохую
   сцену показываем причиной, а карту оставляем как была — пустой экран
   вместо неба хуже, чем небо не то. */
function applySceneFromLocation(){
  if (typeof location === "undefined" || !location.hash) return null;
  if (!String(location.hash).replace(/^#/, "").startsWith("scene=")) return null;
  const итог = decodeScene(location.hash);
  if (итог.error){
    note(tr({ ru: "Ссылка не понята — ", en: "Link not understood — " }) + итог.error, 5000);
    return итог;
  }
  applyScene(итог.scene);
  /* Восстановимое поле подменяется молча только в коде — человеку об
     этом говорят: небо у него то же, а показанные час и дата другие. */
  if (итог.warnings.length) note(warningsText(итог.warnings), 6000);
  return итог;
}

/* Можно ли поделиться. Вопросов два, и оба к обстановке, а не к нам.

   Первый — есть ли чем: системный лист есть не всюду, буфер обмена
   закрыт вне защищённого соединения и на file:// в части браузеров.

   Второй — есть ЧЕМ делиться. Карта, открытая файлом с устройства, живёт
   по адресу file:// или content://, и такая ссылка у другого человека не
   откроется ничем: файла у него нет. Отдавать её — обманывать. Хуже
   того, системный лист на таких адресах в Android Chrome роняет вкладку
   целиком («Aw, Snap»), а после перезагрузки карта заново спрашивает
   место и мигает значками — то есть одна неверная попытка стоит всего
   состояния.

   Поэтому делимся только с сетевого адреса, а иначе кнопка гаснет и
   говорит, что делать. */
function адресВСети(){
  try {
    return typeof location !== "undefined" &&
           /^https?:$/.test(String(location.protocol || ""));
  } catch (e){ return false; }
}
function можноПоделиться(){
  const n = (typeof navigator !== "undefined") ? navigator : null;
  const естьЧем = !!(n && (n.share || (n.clipboard && n.clipboard.writeText)));
  return естьЧем && адресВСети();
}

/* Состояние кнопки — отдельной дверью: браузер может открыть буфер и
   позже, да и спросить заново должно быть можно, а не верить тому, что
   снято при загрузке. */
let syncShareButton = ()=>{};

{
  const кнопка = document.getElementById("shareTop");
  if (кнопка){
    syncShareButton = () => {
      кнопка.disabled = !можноПоделиться();
      кнопка.title = !кнопка.disabled
        ? tr({ ru: "Ссылка на это небо", en: "Link to this sky" })
        : адресВСети()
          ? tr({ ru: "Поделиться нельзя: браузер не даёт ни системного листа, ни буфера обмена",
                 en: "Cannot share: the browser offers neither the system sheet nor the clipboard" })
          : tr({ ru: "Карта открыта файлом с устройства — такая ссылка у другого не откроется. "
                   + "Положи skymap.html на сайт, и ссылкой можно будет делиться",
                 en: "The map was opened as a file on this device — such a link will not open "
                   + "for anyone else. Put skymap.html on a site, and the link becomes shareable" });
    };
    /* Подпись кнопки переписывается и при смене языка: она стоит на экране
       заранее, а не появляется при нажатии. */
    приПереводе(syncShareButton);
    кнопка.addEventListener("click", () => {
      const url = currentSceneUrl();
      const сказать = () => note(tr({ ru: "Ссылка на это небо скопирована — можно отправлять",
                                      en: "Link to this sky copied — ready to send" }), 4000);
      try {
        /* Телефон: системный лист, и только если он сам говорит, что это
           отдать может. Отказ пользователя — не повод совать ему что-то
           ещё: отменил так отменил. */
        const дар = { title: tr({ ru: "Небо на карте", en: "Sky on the map" }), url };
        if (navigator.share && (!navigator.canShare || navigator.canShare(дар)))
          navigator.share(дар).catch(()=>{});
        else if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(url).then(сказать, () => note(url, 9000));
        else note(url, 9000);
      } catch (e){ note(url, 9000); }
      /* И в адресной строке — чтобы ссылку можно было взять оттуда, как
         человек привык, а не только из буфера. */
      try {
        const хвост = "#" + encodeScene(currentScene());
        if (location.hash !== хвост) location.hash = хвост;
      } catch (e){}
    });
  }
}
