/* ══════════════════════════════════════════════════════════════════
   Отрисовка
   ══════════════════════════════════════════════════════════════════ */
const cvs = document.getElementById("sky");
const rawCtx = cvs.getContext("2d",{alpha:false});
let night = false;
/* «Стереть один раз»: со следом холст не стирается вовсе, и прежняя
   картинка остаётся на нём навсегда. Взводится при включении следа и при
   показе явления — то есть всякий раз, когда рисунок начинают заново. */
let trailWipe = false;     // очистить буфер следа перед кадром
let drawnView = "";        // подпись вида последнего кадра — для следа

/* ── След: отдельный накопительный слой ──────────────────────────────
   Прежде след был устроен как «главный холст не стирается», и всё
   рисовалось в него полноразмерным: диск Солнца выжигался каждый кадр,
   и вместо тонкой линии выходила колбаса; прицел и служебные кольца
   приходилось глушить поимённо. Теперь след — свой холст: светила
   ставят в него ТОНКУЮ точку, буфер подкладывается под кадр, а сам
   кадр стирается и живёт как обычно. За телом тянется тонкая линия,
   диск один и живой, и служебной графике больше ничего не запрещено. */
/* ── Владелец истории следа (C4b): единственное хранилище смысловых
   точек. Дедупликация — по ключу entity:instantMs: повторная отрисовка
   одного физического момента не удлиняет след; след описывает
   астрономическое движение, а не число перерисовок холста. Внутреннее
   хранилище наружу не отдаётся — snapshot копирует. Пиксельный буфер
   ниже остаётся планетам и Земле-легаси до их перевода. */
/* Снимок ПРИНАДЛЕЖИТ ЗВАВШЕМУ и не меняется вслед за движком: точки
   копируются, вместе с вложенным смысловым вектором неба. Иначе снимок
   был бы окном в живое хранилище, и всякий, кто его придержал (жизненный
   цикл явления, стенд, будущая отмена), получил бы не прошлое состояние,
   а нынешнее.

   Обратная дверь — restore: она ЗАМЕНЯЕТ содержимое, а не подмешивает
   его. Соблазн дописать (append) даёт «U и P» там, где просили «U».

   Экраном здесь по-прежнему не пахнет: точка следа — смысловое положение
   на небе, а не пиксель, и снимок хранит именно его. */
function createTrailEngine(){
  const samplesById = new Map();
  const копия = (s) => ({ ...s, sky: s.sky ? { ...s.sky } : s.sky,
                          parameter: s.parameter && typeof s.parameter === "object"
                                   ? { ...s.parameter } : s.parameter });
  return {
    append(samples){ for (const s of samples) samplesById.set(s.id, s); },
    clear(){ samplesById.clear(); },
    snapshot(){ return Array.from(samplesById.values(), копия); },
    restore(снимок){
      samplesById.clear();
      for (const s of (снимок || [])) samplesById.set(s.id, копия(s));
    },
  };
}
const trailEngine = createTrailEngine();

/* Пиксельного буфера следа больше нет: последним его читателем были
   планеты, с P4 вся солнечная система пишет смысловые точки в
   trailEngine, а рисует их drawTrailLayer из снимка. */
let nightLevel = 0.55;      // яркость ночного режима, 0.1 … 1.0

/* Ночной режим: всё рисуется красным, чтобы не сбивать адаптацию глаза.
   Цвет заменяется по яркости, поэтому относительная светимость слоёв
   сохраняется: белая звезда даёт 255, голубая 179, синева зари 13.
   Перехват стоит на присвоении fillStyle и strokeStyle — так не нужно
   править два десятка мест, где цвет выбирается. */
function nightColor(c){
  if (typeof c !== "string") return c;
  let r, g, b, a = 1, m;
  if ((m = c.match(/^#([0-9a-f]{3})$/i))){
    r = parseInt(m[1][0],16)*17; g = parseInt(m[1][1],16)*17; b = parseInt(m[1][2],16)*17;
  } else if ((m = c.match(/^#([0-9a-f]{6})$/i))){
    r = parseInt(m[1].slice(0,2),16); g = parseInt(m[1].slice(2,4),16); b = parseInt(m[1].slice(4,6),16);
  } else if ((m = c.match(/^rgba?\(([^)]+)\)$/i))){
    const v = m[1].split(",").map(x=>parseFloat(x));
    [r,g,b] = v; if (v.length > 3) a = v[3];
  } else return c;
  const L = Math.round((0.299*r + 0.587*g + 0.114*b) * nightLevel);
  return a >= 1 ? `rgb(${L},0,0)` : `rgba(${L},0,0,${a})`;
}

const _bound = new Map();
const ctx = new Proxy(rawCtx, {
  get(t, k){
    const v = t[k];
    if (typeof v !== "function") return v;
    let f = _bound.get(k);
    if (!f){ f = v.bind(t); _bound.set(k, f); }
    return f;
  },
  set(t, k, v){
    t[k] = (night && (k === "fillStyle" || k === "strokeStyle")) ? nightColor(v) : v;
    return true;
  }
});
const opt = {fig:true,figNam:true,bnd:false,col:true,grad:true,hor:true,
// opt.hor больше нет: горизонт не отключается
             stars:true,ecl:true,eq:false,mer:false,apex:false,trail:false,nam:true,grid:0,lum:true,sun:true,moon:true,pl:true,day:false,mw:true,met:true,bh:false,sn:false,cl:true,dso:true,comets:true};   // grid: 0 нет, 1 высоты, 2 экватор
/* Умолчания слоёв, снятые до единой правки: по ним работает «Сброс».
   Снимок нужен именно здесь — сложи его позже, и он запомнит уже
   натроганное. */
const OPT0 = Object.assign({}, opt);
let magnitudeLimitStore = 5.0;   // хозяин пользовательского предела
/* Ломоть display заполняется здесь — у нынешних хозяев величин.
   layers — тот же объект opt, по ссылке; lighting — enum
   "catalog" | "realistic" | "red" поверх пары night/opt.day: хранение
   прежнее, алгоритмы не тронуты, инверсия хранения — шаг 6; запись
   идёт через setLight, единственного хозяина освещения.
   magnitudeLimit пробрасывается в magLimit. */
/* Кому вести след — отдельно от слоёв. Слой отвечает за то, ВИДНО ли
   тело; след — за то, показываем ли его путь. Это разные вопросы, и
   один выключатель на оба давал лапшу: включил след — повело сразу все
   планеты. По умолчанию след ведётся у ВЫБРАННОГО объекта: сначала
   тронул тело на карте, потом смотришь его путь. */
state.display = { layers: opt,
  /* Показывать ли видимое положение светил вместо истинного. Это
     свойство ПОКАЗА, а не места: атмосфера у Земли есть всегда, а вот
     рисовать её действие или нет — выбор человека. */
  refraction: true,
  /* Показ звёзд: «как глазом» (умолчание обычной карты) или «учебный
     вид», где различия величин усилены слабой размерной подсказкой.
     Меняется ТОЛЬКО она: свет, предел, видимость и координаты общие. */
  /* УМОЛЧАНИЕ — «учебный вид»: карта прежде всего должна работать как
     карта, где звёзды читаются и величины различимы. «Как глазом» — это
     осознанный переключатель для разговора о том, почему карта нарочно
     преувеличивает различия. */
  starProfile: "learning",
  trail: { selected: true, selectedId: null,
           bodies: { sun:false, moon:false, earth:false, mercury:false, venus:false,
                     mars:false, jupiter:false, saturn:false, uranus:false, neptune:false } } };
/* Освещение: enum — ХРАНИЛИЩЕ (пишется только setLight-ом), night и
   opt.day — производные кэши. Чтение отдаёт хранилище; запись идёт
   через хозяина, чтобы селектор в панели говорил правду. */
let lightingStore = "catalog";
Object.defineProperty(state.display, "lighting", {
  enumerable: true,
  get: () => lightingStore,
  set: v => setLight(v === "red" ? "red" : v === "realistic" ? "real" : "night"),
});
/* Пользовательский предел живёт ЗДЕСЬ, в state.display, и ни в какой
   глобали (V5d): прежний alias magLimit делал две сущности одной
   ячейкой, и подмена одной была неотличима от подмены другой. */
Object.defineProperty(state.display, "magnitudeLimit", {
  enumerable: true,
  get: () => magnitudeLimitStore,
  set: v => { magnitudeLimitStore = v; },
});
/* Яркость красного режима — ломоть display: слоям она приходит
   display.redBrightness, а не глобалью nightLevel. Хранение прежнее,
   хозяин-ползунок в time.js пишет её по-старому. */
Object.defineProperty(state.display, "redBrightness", {
  enumerable: true,
  get: () => nightLevel,
  set: v => { nightLevel = Math.max(0.05, Math.min(1, v)); },
});
Object.defineProperty(state.display, "labelScale", {
  enumerable: true,
  get: () => labelScale,
  set: v => { labelScale = v; },
});
let setDome;          // присваивается ниже, в блоке переключателя вида
let labelScale = 0.8;   // размер подписей, ползунок в панели

/* Размеры подписей и значков.
   Ширина холста — устройственные пиксели: на телефоне 390 CSS x dpr 3 =
   1170. Шрифт как ширина/95 даёт 4 CSS-пикселя, то есть нечитаемо, тогда как
   на ноутбуке при dpr 2 та же формула даёт 10. Поэтому размеры задаются
   в CSS-пикселях и умножаются на dpr. Зависимость от зума мягкая:
   при увеличении вдвое подписи растут на 16%. */
/* V5c3: плотность и увеличение берутся у ТЕКУЩЕГО КАДРА. Раньше обе
   читали зеркало view — те же числа из изменяемой глобали, которую
   кто угодно мог перебить между кадрами. */
function dprNow(){ return frame.viewport.dpr; }
function zoomNow(){
  return Math.max(1, frame.projection.K
                     / (Math.max(frame.viewport.width, frame.viewport.height)/2));
}
function px(cssPx, zoomPow){
  return cssPx * dprNow() * Math.pow(zoomNow(), zoomPow === undefined ? 0.22 : zoomPow);
}
/* Общий множитель размера подписей. По умолчанию 0.8: на телефоне при
   единице буквы слишком выделяются. Обводка тоньше пропорционально —
   2.2 CSS-пикселя вокруг 13-пиксельной буквы делали её жирной. */
/* Карта в движении: идёт ход времени или её тянут. Тяжёлые диффузные
   слои — заря и Млечный Путь — на ходу рисуются грубее: глаз всё равно
   считывает плавность по звёздам, а не по ним. Обе величины объявлены
   ниже по сборке, но вызывается это только из draw(), то есть после
   загрузки всего файла. */
function moving(){ return state.playback.running || pts.size > 0; }
/* Ход настолько быстрый, что светила за кадр перескакивают заметную часть
   неба. Порог — пять градусов эклиптической долготы Солнца за кадр: это
   уже не движение, а мельтешение. При 60 кадрах в секунду выходит около
   пятнадцати лет за экранную секунду. */
function fastPlay(){
  if (!state.playback.running) return false;
  const сутокЗаКадр = Math.abs(playRate)*(1000/60)/86400000;
  return сутокЗаКадр*(360/365.2422) > 5;
}
function labelPx(cssPx){ return Math.max(8, Math.round(px(cssPx*labelScale))); }
function labelFont(cssPx){
  return `${labelPx(cssPx)}px ui-sans-serif,system-ui,sans-serif`;
}
function hair(cssPx){ return Math.max(1, px(cssPx === undefined ? 0.7 : cssPx, 0)); }

