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
const SCENE_LAYER_KEYS = ["stars","fig","bnd","col","ecl","mer","nam","leg","lum",
                          "sun","moon","pl","mw","cl","dso","met","bh","sn",
                          "grad","trail"];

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
  };
}

/* Запись: короткие поля через «;», внутри поля — через запятую.
   Ни выражений, ни кода: только числа, слова из известных списков и
   имена слоёв. */
function encodeScene(sc){
  const п = sc.presentation, в = sc.view, о = sc.observer;
  const части = [
    SCENE_VERSION,
    `t=${sc.instant}`,
    `o=${о.lat},${о.lon},${о.body}`,
    `v=${в.dome ? "h" : "m"},${в.alt},${в.az},${в.zoom},${в.fov}`,
    `p=${п.light},${п.grid},${п.layers.join(".") || "-"}`,
    `z=${sc.displayOffsetMin}`,
  ];
  if (п.phenomenon) части.push(`f=${п.phenomenon}`);
  return "scene=" + части.join(";");
}

/* Разбор строгий: любое непонятное ЗНАЧЕНИЕ — отказ целиком, с
   причиной. Непонятное ПОЛЕ — пропускается: так ссылка из будущей
   версии откроется тем, что нынешняя понимает, вместо пустого экрана.
   Возврат: { scene } либо { error }. Карту не трогает. */
function decodeScene(текст){
  const строка = String(текст || "").replace(/^#/, "");
  if (!строка.startsWith("scene=")) return { error: "в ссылке нет сцены" };
  const поля = строка.slice(6).split(";").filter(Boolean);
  if (!поля.length) return { error: "сцена пуста" };
  if (поля[0] !== SCENE_VERSION)
    return { error: `версия сцены «${поля[0]}» не понятна этой карте` };
  const число = (s, имя, от, до) => {
    const x = Number(s);
    if (!isFinite(x) || x < от || x > до) throw new Error(`${имя}: «${s}»`);
    return x;
  };
  try {
    /* Часы у ссылки могут и не быть: ссылки первой поры их не писали, и
       такие открываются по-прежнему — часами устройства. */
    const sc = { v: 1, observer: null, instant: null, view: null,
                 presentation: null, displayOffsetMin: null };
    for (const поле of поля.slice(1)){
      const знак = поле.indexOf("=");
      const ключ = знак < 0 ? поле : поле.slice(0, знак);
      const зн = знак < 0 ? "" : поле.slice(знак + 1);
      if (ключ === "t"){
        sc.instant = число(зн, "миг", -62135596800000, 253402300799000);
      } else if (ключ === "o"){
        const [lat, lon, body] = зн.split(",");
        if (body !== "earth" && body !== "moon") throw new Error(`тело: «${body}»`);
        sc.observer = { lat: число(lat, "широта", -90, 90),
                        lon: число(lon, "долгота", -180, 180), body };
      } else if (ключ === "v"){
        const [купол, alt, az, zoom, fov] = зн.split(",");
        if (купол !== "h" && купол !== "m") throw new Error(`вид: «${купол}»`);
        sc.view = { dome: купол === "h",
                    alt: число(alt, "высота взгляда", -90, 90),
                    az:  число(az,  "азимут", 0, 360),
                    zoom: число(zoom, "увеличение", 0.01, 100),
                    fov:  число(fov, "поле", 1, 360) };
      } else if (ключ === "p"){
        const [свет, сетка, слои] = зн.split(",");
        if (!["catalog","realistic","red"].includes(свет))
          throw new Error(`освещение: «${свет}»`);
        const список = (слои === "-" || слои === undefined) ? [] : слои.split(".");
        for (const k of список)
          if (!SCENE_LAYER_KEYS.includes(k)) throw new Error(`слой: «${k}»`);
        sc.presentation = { light: свет, grid: число(сетка, "сетка", 0, 2),
                            layers: список, phenomenon: null };
      } else if (ключ === "f"){
        sc.phenomenonRaw = зн;
      } else if (ключ === "z"){
        sc.displayOffsetMin = число(зн, "сдвиг часов", -1080, 1080);
      }
      /* неизвестное поле молча пропускаем — см. договор выше */
    }
    if (sc.presentation) sc.presentation.phenomenon = sc.phenomenonRaw || null;
    delete sc.phenomenonRaw;
    if (!sc.observer || sc.instant === null || !sc.view || !sc.presentation)
      throw new Error("в сцене не хватает места, мига, взгляда или показа");
    return { scene: sc };
  } catch (e){
    return { error: e.message };
  }
}

/* Установка сцены — одна дверь для ссылки и для рецепта явления.
   Части необязательны: рецепт задаёт своё, ссылка — всё. */
function applyScene(sc){
  if (!sc) return;
  if (sc.observer){
    const место = { latitudeDeg: sc.observer.lat, longitudeEastDeg: sc.observer.lon };
    Object.assign(state.observer,
      sc.observer.body === "moon" ? createMoonObserver(место) : createEarthObserver(место));
    setPlaceLabel(место.latitudeDeg, место.longitudeEastDeg);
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
    const слои = {};
    for (const k of п.layers) слои[k] = true;
    applyLayers({ layers: слои, trail: п.layers.includes("trail"),
                  phenomenon: п.phenomenon || null });
    opt.grid = п.grid|0;
    state.display.lighting = п.light;
    state.playback.sampleStepSec = 0;
    syncToggles();
  }
  syncTimeInputs();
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
  if (итог.error){ note(`Ссылка не понята — ${итог.error}`, 5000); return итог; }
  applyScene(итог.scene);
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
      кнопка.title = !кнопка.disabled ? "Ссылка на это небо"
        : адресВСети()
          ? "Поделиться нельзя: браузер не даёт ни системного листа, ни буфера обмена"
          : "Карта открыта файлом с устройства — такая ссылка у другого не откроется. "
          + "Положи skymap.html на сайт, и ссылкой можно будет делиться";
    };
    syncShareButton();
    кнопка.addEventListener("click", () => {
      const url = currentSceneUrl();
      const сказать = () => note("Ссылка на это небо скопирована — можно отправлять", 4000);
      try {
        /* Телефон: системный лист, и только если он сам говорит, что это
           отдать может. Отказ пользователя — не повод совать ему что-то
           ещё: отменил так отменил. */
        const дар = { title: "Небо на карте", url };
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
