/* ══════════════════════════════════════════════════════════════════
   Время. Ползунок ходит по времени суток и даты не трогает; дата
   меняется своим полем; пуск ведёт время вперёд и сам перелистывает
   дату через полночь.
   ══════════════════════════════════════════════════════════════════ */
const p2 = n => String(n).padStart(2,"0");

/* Показ хода времени: дата и время крупно над картой. Месяц словом —
   на бегу «13 августа» читается, а «13.08» приходится расшифровывать.

   Русский месяц стоит в родительном падеже («13 августа»), английский —
   в обычной форме и перед числом («August 13»). Порядок частей у языков
   разный, поэтому дата собирается ОДНОЙ функцией formatDate, а не
   склейкой на месте: иначе английская дата вышла бы русской конструкцией
   с английскими словами. Ни Intl, ни toLocale здесь не годятся — они
   считают по поясу устройства, а у карты свои часы показа. */
const MONTHS_GEN = ["января","февраля","марта","апреля","мая","июня","июля",
                    "августа","сентября","октября","ноября","декабря"];
const MONTHS_EN = ["January","February","March","April","May","June","July",
                   "August","September","October","November","December"];
const WEEKDAYS = ["воскресенье","понедельник","вторник","среда","четверг",
                  "пятница","суббота"];
const WEEKDAYS_EN = ["Sunday","Monday","Tuesday","Wednesday","Thursday",
                     "Friday","Saturday"];
function formatDate(ч){
  return state.ui.lang === "en"
    ? `${MONTHS_EN[ч.mo]} ${ч.dd}, ${ч.y}, ${WEEKDAYS_EN[ч.wd]}`
    : `${ч.dd} ${MONTHS_GEN[ч.mo]} ${ч.y}, ${WEEKDAYS[ч.wd]}`;
}
/* Ось времени внизу — идиомом setSpan: объявлена здесь, хозяин в
   app/timenav.js. Кто бы ни двинул миг, рука или ход, ось обновляется
   тем же тактом, что и шапка. Объявление стоит ДО первого показания:
   let в TDZ роняет загрузку, и это уже случалось. */
let syncNav = ()=>{};

/* ── Часы показа ──────────────────────────────────────────────────────
   Одно место, где миг превращается в число на экране и обратно. Без
   сцены со своими часами всё идёт как прежде — по часам устройства;
   со сценой — по её сдвигу, кем бы и где бы карта ни была открыта.

   Никакой базы поясов и никакого перевода часов: мы храним ровно то,
   чем пользовался автор сцены, и не притворяемся, что знаем гражданский
   пояс места. Это разные задачи, и вторая тут не решается. */
function displayOffsetMin(){
  const z = state.time.displayOffsetMin;
  return (z === null || z === undefined) ? null : z;
}
/* Сдвиг, которым карта показывает время ПРЯМО СЕЙЧАС: свой или
   устройства. Им и записывается сцена. */
function currentDisplayOffsetMin(){
  const z = displayOffsetMin();
  return z === null ? -cam.date.getTimezoneOffset() : z;
}
/* Разложение мига на показания. */
function показания(d){
  const z = displayOffsetMin();
  if (z === null)
    return { y: d.getFullYear(), mo: d.getMonth(), dd: d.getDate(),
             h: d.getHours(), mi: d.getMinutes(), wd: d.getDay() };
  const s = new Date(d.getTime() + z*60000);
  return { y: s.getUTCFullYear(), mo: s.getUTCMonth(), dd: s.getUTCDate(),
           h: s.getUTCHours(), mi: s.getUTCMinutes(), wd: s.getUTCDay() };
}
/* Обратно: поставить час и минуту показаний, оставив день показаний. */
function сВременем(d, h, mi, sec){
  const z = displayOffsetMin();
  if (z === null){ const n = new Date(d); n.setHours(h, mi, sec|0, 0); return n; }
  const s = new Date(d.getTime() + z*60000);
  s.setUTCHours(h, mi, sec|0, 0);
  return new Date(s.getTime() - z*60000);
}
/* Обратно: поставить дату показаний, оставив время суток. */
function сДатой(d, y, mo, dd){
  const z = displayOffsetMin();
  if (z === null){ const n = new Date(d); n.setFullYear(y, mo, dd); return n; }
  const s = new Date(d.getTime() + z*60000);
  s.setUTCFullYear(y, mo, dd);
  return new Date(s.getTime() - z*60000);
}

const runTime = document.getElementById("runTime");
function syncRun(){
  const п = показания(cam.date);
  /* Дата ушла вниз, к оси времени, вместе со днём недели: в шапке её
     больше нет и писать её некуда. Здесь остаётся час. */
  /* без секунд: на глаз они только мельтешат, а минут для чтения хватает */
  runTime.textContent = `${p2(п.h)}:${p2(п.mi)}`;
}
function syncTimeInputs(){
  const п = показания(cam.date);
  /* Показания на одном маршруте пишутся при каждом кадре — но не в поле,
     которое человек сейчас набирает: затирать набор на полуслове хуже,
     чем показать секунду устаревшее. Отпустит поле — следующий кадр
     догонит. */
  const занято = document.activeElement;
  if (занято !== timeEl) timeEl.value = `${p2(п.h)}:${p2(п.mi)}`;
  /* день-месяц-год, как пишут по-русски. Родное поле type=date сюда не
     годится: формат в нём задаёт локаль браузера, а не страница, и на
     чужой локали выходило год-месяц-день. Ценой стал родной календарик;
     разбор терпит точки, дроби, дефисы и пробелы. */
  if (занято !== dateEl)
    dateEl.value = `${p2(п.dd)}.${p2(п.mo+1)}.${п.y}`;
  /* до нашей эры показываем так же, как принимаем: со знаком */
  syncRun();
}
/* Поле времени: меняем только часы и минуты, календарный день остаётся.
   Принимаем и «4:57», и «04:57», и «0457», и «4.57» — разделитель тут
   такая же мелочь, как в дате, а вот молчаливое враньё недопустимо:
   непонятое поле возвращается к тому, что на карте, и говорит формат. */
function parseHM(text){
  const m = /^\s*(\d{1,2})\s*[.:\s]?\s*(\d{2})\s*$/.exec(String(text||""));
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return { h, mi };
}
timeEl.addEventListener("change", ()=>{
  жцЧеловекТронул("дата");
  const v = parseHM(timeEl.value);
  if (!v){ syncTimeInputs(); note(tr({ ru: "Время пишется как чч:мм", en: "Time is written as hh:mm" }), 2400); return; }
  stopPlay();
  cam.date = сВременем(cam.date, v.h, v.mi, 0);
  renderNow();
});
timeEl.addEventListener("keydown", e => e.stopPropagation());

/* поле даты: меняем только день, время суток остаётся */
/* Разбор даты. Ждём день-месяц-год, но не придираемся к разделителю:
   31.12.2026, 31/12/2026, 31-12-2026, 31 12 2026 — всё это одно и то же.
   Год из двух цифр не принимаем: на карте ходят и до нашей эры, и
   догадка тут врала бы молча. Отрицательный год — прошлое. */
function parseDMY(text){
  /* Разделитель — РОВНО один знак, а не «сколько угодно нецифр»: жадное
     \D+ съедало минус вместе с точкой, и 29.07.-7974 молча становилось
     +7974. Ровно то враньё, от которого я тут и оберегался. */
  const m = /^\s*(\d{1,2})[.\/\- ](\d{1,2})[.\/\- ](-?\d{1,6})\s*$/.exec(text);
  if (!m) return null;
  const dd = +m[1], mo = +m[2], y = +m[3];
  if (mo < 1 || mo > 12 || dd < 1 || dd > 31) return null;
  /* Год берётся БУКВАЛЬНО, включая однозначные, нулевой и отрицательные.
     Прежде всё, что по модулю меньше сотни, отвергалось из опасения, что
     26 молча станет 1926. Опасение относилось к конструктору Date(y,…),
     который добавляет 1900 к годам 0…99; наша дверь пишет год через
     setFullYear/setUTCFullYear (сДатой), а он никакого века не
     достраивает — проверено: год 26 остаётся двадцать шестым.

     Цена прежней осторожности была выше: движок считает и год 1, и год 0,
     и год −1 (кадр строится, Солнце считается), а ввести их человек не
     мог — область парсера была уже области движка. Теперь они совпадают.

     Нумерация астрономическая: год 0 существует и равен 1 году до нашей
     эры, −1 равен 2 году до н. э. Как это ПОКАЗЫВАТЬ человеку — вопрос
     отдельный и здесь не решается: разбор и показ не смешиваем. */
  return {y, mo, dd};
}
dateEl.addEventListener("change", ()=>{
  жцЧеловекТронул("дата");
  const v = parseDMY(dateEl.value);
  if (!v){ syncTimeInputs(); note(tr({ ru: "Дата пишется как дд.мм.гггг", en: "Date is written as dd.mm.yyyy" }), 2400); return; }
  stopPlay();
  /* месяц с чужим числом дней переносит дату: 31 февраля стало бы 3 марта.
     Возвращаем поле к тому, что вышло, чтобы человек видел правду. */
  cam.date = сДатой(cam.date, v.y, v.mo-1, v.dd);
  renderNow();
});

/* ── ход ── */
/* Скорость задана не «сколько неба за секунду», а «за какое экранное
   время показать выбранный промежуток»: экран меняется всегда одинаково
   быстро, меняется только смысл движения. Иначе выбор скорости был
   выбором степени мелькания.
   Промежуток целиком проходит за SCREEN секунд. */
const SCREEN = 20;
let playRaf=0, playPrev=null;   // ход: running/direction/span/sample живут в state.playback
/* Выборка: если задана, время идёт не непрерывно, а ровно этими шагами —
   по одному за кадр. Так снимают аналемму: ровно сутки между снимками,
   и Солнце возвращается почти в тот же час, показывая восьмёрку вместо
   суточного круга. В СЕКУНДАХ, как и state.playback.spanSec: у хода одна единица.
   Ноль — обычный непрерывный ход. */

let syncPauseBtn = ()=>{};      // кнопку паузы на карте заводим ниже
let playRate = state.playback.spanSec/SCREEN;
/* направление хода: вперёд или в прошлое. Подпись кнопки постоянна,
   состояние показано нажатостью — иначе строка меняла бы ширину. */

let accumulatedMs = 0;                        // накопленный остаток, мс неба
/* Небо поворачивается на 15 градусов в час. Если за кадр набегает
   больше градуса, вращение рассыпается в мелькание: и звёзды прыгают, и
   заря дёргается. Поэтому выше этого предела суточное вращение не
   показываем вовсе — время идёт целыми сутками, и видно то, ради чего
   такую скорость и включают: как ползут Солнце с Луной, расходятся
   звёзды, уходит полюс. */
const MAX_STEP = 3600/15;              // секунд неба на градус поворота
const SMOOTH_LIMIT = MAX_STEP*60;      // при 60 кадрах в секунду
/* Звёздные сутки берутся у ФИЗИКИ ТЕЛА (lib/geom.js), а не пишутся
   здесь числом: у органов времени нет своего мнения о вращении Земли. */
const SID_DAY = EARTH_BODY.rotationPeriodMs;
const YEAR_Q  = 366*SID_DAY;           // год целым числом звёздных суток
/* Ход пускается двумя кнопками, стоящими рядом: «◀ Пуск» уводит время
   назад, «Пуск ▶» вперёд. Отдельной строки «Направление» больше нет —
   она была лишним шагом: чтобы пойти в прошлое, приходилось сперва
   выбрать направление, потом нажать пуск. Идущая кнопка называется
   «Пауза», соседняя остаётся «Пуском» и на ходу разворачивает время,
   не останавливая его. Ширина обеих прибита в стилях (.t.run): слова
   разной длины, иначе пара дёргалась бы при каждом пуске. */
function syncRunButtons(){
  /* Показывает состояние хода теперь ось внизу — она одна и знает, идёт
     ли время и куда. */
  syncNav();
}
/* Ритм выборки: сколько экранного времени висит один снимок. */
const ВЫБОРКА_МС = 700;
let пробаПрошлая = null;

function stopPlay(){
  if (!state.playback.running) return;
  state.playback.running=false;
  state.playback.quantumMs = 0;
  if (playRaf) cancelAnimationFrame(playRaf);
  syncRunButtons();
}

function startPlay(){
  if (state.playback.running) return;
  пробаПрошлая = null;
  state.playback.running=true; playPrev=null; tapPaused=false;
  /* начало хода запоминается как точка сравнения — но только пока
     сравнение не включено: явную «Отметить» пуск хода не затирает */
  if (!opt.cmp) cmpDate = new Date(cam.date);
  syncRunButtons();
  playRaf=requestAnimationFrame(step);
}
/* ── Шаг выборки: ровный или по движению ──────────────────────────────
   Обычно снимки идут через ровный промежуток времени. Для аналеммы это
   плохо: за сутки её точка проходит от 0.05° у солнцестояний до 0.40° у
   равноденствий — восьмикратная разница. Ровный шаг в пять суток давал
   промежутки на небе от 0.25° до 2.0°: у петель точки слипались в кашу,
   а на прямых участках зияли дыры, и половина восьмёрки не читалась.

   Поэтому рецепт может просить шаг НЕ во времени, а В ДВИЖЕНИИ: «снимай
   через каждые полтора градуса пути». Шаг сам растягивается там, где
   светило еле ползёт, и укорачивается там, где спешит. Замерено: цель
   1.5° даёт 66 снимков за год, шаг от 4 до 15 суток, промежуток на небе
   0.77…1.74° вместо 0.25…2.01°.

   Шаг остаётся ЦЕЛЫМ ЧИСЛОМ СУТОК, и это не мелочь: аналемма — снимки в
   один и тот же час, дробные сутки сдвигали бы час от кадра к кадру.

   Скорость меряется тем же кадром, каким всё рисуется: положение сейчас
   и через сутки. Лишний кадр на снимок, то есть полтора кадра в
   секунду, — цена, которую видно только в профиле. */
function шагВыборкиСек(){
  const оп = state.playback.sampleMotion;
  const ровный = state.playback.sampleStepSec;
  if (!оп) return ровный;
  const направление = (мс) => {
    const к = deriveFrame({ ...state, time: { ...state.time, instant: new Date(мс) } },
                          inputVp, { quality: "interactive" });
    const т = к.sky[оп.body] || к.sky.sun, v = { x: 0, y: 0, z: 0 };
    к.xf.cameraToHorizontal(к.xf.ofDateToCamera(т.ra, т.dec), v);
    return v;
  };
  const a = направление(cam.date.getTime());
  const b = направление(cam.date.getTime() + 86400000*state.playback.direction);
  const скл = a.x*b.x + a.y*b.y + a.z*b.z;
  const заСутки = Math.acos(Math.max(-1, Math.min(1, скл)))/D2R;
  const дней = заСутки > 1e-6 ? оп.degrees/заСутки : оп.maxDays;
  let целых = Math.max(оп.minDays, Math.min(оп.maxDays, Math.round(дней)));
  /* Не перепрыгнуть узловой день: если он попадает внутрь шага, шаг
     укорачивается ровно до него. Считаем в МЕСТНЫХ сутках — снимок
     привязан к местному часу, а не к UTC. */
  const сдвиг = (state.observer.longitudeEastDeg/360)*86400000;
  const сутки = (мс) => Math.floor((мс + сдвиг)/86400000);
  const сейчас = сутки(cam.date.getTime());
  const вперёд = state.playback.direction >= 0;
  for (const узел of узловыеДни(new Date(cam.date.getTime() + сдвиг).getUTCFullYear())){
    const до = (сутки(узел) - сейчас)*(вперёд ? 1 : -1);
    /* Ради узла шаг может стать и короче обычного предела: пропустить
       равноденствие значит потерять середину восьмёрки, а лишний снимок
       через сутки — не потеря. Из-за этого узел, оказавшийся в одном-двух
       днях, прежде проскакивался: условие требовало целого шага. */
    if (до >= 1 && до < целых) целых = до;
  }
  return целых*86400;
}

function step(ts){
  if (!state.playback.running) return;
  if (playPrev===null) playPrev=ts;           // ts может быть ровно 0
  const dt = Math.min(ts-playPrev, 250);      // после сворачивания вкладки не прыгаем
  playPrev = ts;
  /* Дробная часть суток копится, чтобы скорость оставалась верной. */
  /* Выборка идёт вперёд шагами и не считает скорости: один шаг за кадр.
     Обычный ход при этом не трогается вовсе. */
  if (state.playback.sampleStepSec){
    /* Выборка идёт снимками, и снимку нужно время, чтобы его увидели:
       шаг за кадр давал шестьдесят снимков в секунду — мелькание, в
       котором не разглядеть, что именно сдвинулось. Держим ритм: снимок
       чуть чаще чем раз в секунду. */
    if (пробаПрошлая === null) пробаПрошлая = ts - ВЫБОРКА_МС;
    if (ts - пробаПрошлая < ВЫБОРКА_МС){
      playRaf = requestAnimationFrame(step);
      return;
    }
    пробаПрошлая = ts;
    const шагСек = шагВыборкиСек();
    state.playback.quantumMs = шагСек*1000;
    cam.date = new Date(cam.date.getTime() + шагСек*1000*state.playback.direction);
    renderNow();
    playRaf = requestAnimationFrame(step);
    return;
  }
  if (playRate > SMOOTH_LIMIT){
    /* Шаг подгоняется под естественный период, который и не должен
       мелькать. Целых солнечных суток мало: звёздное время уходит на
       3м56с в сутки, и на веку за кадр набегало шесть звёздных часов —
       небо прыгало на 90 градусов. Шагаем целыми ЗВЁЗДНЫМИ сутками:
       тогда звёзды стоят точно на месте, а Солнце и Луна ползут.
       Когда и Солнце начинает мелькать (за кадр больше месяца), шагаем
       366 звёздными сутками. Звёздное поле и время суток при этом
       возвращаются почти на прежнее место, а вот сезон сохраняется лишь
       приблизительно: 366 звёздных суток — это 365.0007 средних
       солнечных, а тропический год 365.2422, и за шаг набегает 5 ч 47
       мин, за век около 24 суток, то есть 24 градуса солнечной долготы.
       Иначе и нельзя: одним шагом нельзя разом удержать положение звёзд,
       гражданское время и место Земли на орбите — периоды несоизмеримы.
       Держим первые два, потому что видеть надо прецессию и собственные
       движения; шаг в 366.2422 звёздных суток сохранил бы сезон, но
       уводил бы звёзды на 87 градусов за кадр. */
    const perFrameDays = Math.abs(dt*playRate)/86400000;
    /* Квант выбираем ПО ЧИСЛУ ШАГОВ НА КАДР, а не по порогу в месяц.
       Порог стоял на тридцати сутках, и на веку выходило 0.08 шага за
       кадр: небо стояло двенадцать кадров, потом прыгало на целый год —
       ровно то дёрганье, о котором сказал владелец. Год как квант годится
       лишь тогда, когда за кадр проходит хотя бы один год; иначе берём
       звёздные сутки, и на веку выходит тридцать шагов за кадр — плавно.

       Плата у звёздных суток одна: гражданское время уплывает на 3м56с
       за шаг, то есть за кадр на пару часов. В «Всегда ночь» этого не
       видно вовсе, а в «Как видно на небе» небо начало бы мигать днём и
       ночью — потому там оставляем год и мирится с рывками: выбор между
       дёрганьем и миганием, и мигание хуже. */
    /* Шагаем оборотами ТЕЛА, на котором стоим: звёздные сутки — это
       период Земли, и на Луне такой шаг сдвигал бы небо на 13° каждый
       раз. Крупный квант — целое число оборотов, ближайшее к году: для
       Земли это те же 366 звёздных суток, для Луны тринадцать её
       оборотов. */
    const bodyDay  = state.observer.rotationPeriodMs || SID_DAY;
    const bodyYear = Math.max(1, Math.round(YEAR_Q/bodyDay))*bodyDay;
    const мигалоБы = opt.day && state.observer.air && perFrameDays > 15;
    let q = (perFrameDays*86400000 > bodyYear || мигалоБы) ? bodyYear : bodyDay;
    /* Квант годится, лишь пока шаги идут ЧАСТО. На Земле звёздные сутки
       при промежутке в месяц дают шаг раз в сорок кадров: Солнце ползёт
       по градусу, глаз видит движение. На Луне сутки длиной в месяц, и
       тот же промежуток даёт один шаг за тысячу кадров — карта стоит
       восемнадцать секунд из двадцати, а потом разом прыгает. Именно это
       и выглядит как «звёзды застыли, планеты вдруг появляются».
       На медленно вращающемся теле выбор неизбежен: удержать звёзды
       можно только шагом в целый оборот, а он там редкий. Мы выбираем
       движение — ниже порога квант снимается вовсе, и небо вращается
       плавно, как на Земле при малых промежутках. Порог: не реже одного
       шага в секунду. Земля этой правкой не затронута — у неё шаги и так
       чаще. */
    const квантВСекунду = playRate*1000/q;      // сколько шагов даёт секунда
    if (квантВСекунду < 1) q = 0;
    state.playback.quantumMs = q;
    if (q){
      accumulatedMs += dt*playRate*state.playback.direction;
      const n = Math.trunc(accumulatedMs/q);
      if (n){
        accumulatedMs -= n*q;
        cam.date = new Date(cam.date.getTime() + n*q);
      }
    } else {
      cam.date = new Date(cam.date.getTime() + dt*playRate*state.playback.direction);
    }
  } else {
    state.playback.quantumMs = 0;
    cam.date = new Date(cam.date.getTime() + dt*playRate*state.playback.direction);
  }
  syncTimeInputs();
  draw();
  playRaf=requestAnimationFrame(step);
}
/* Кнопок пуска в панели больше нет: ход, направление и скорость живут на
   оси времени внизу, и правило «нажал идущую — пауза, соседнюю —
   разворот» держит она сама. Здесь от них не осталось ничего. */
/* Подпись строки «Когда» — сама кнопка: нажатие ставит НЫНЕШНИЙ МИГ
   целиком, и число, и час. Прежде таких кнопок было две, по одной на
   строку, и «Дата» ставила только число, а «Время» только час; после
   слияния строк делить стало нечего — да и искать нынешний момент через
   календарь всё равно неудобно. */
document.getElementById("nowBtn").addEventListener("click", ()=>{
  stopPlay();
  const n = new Date(), п = показания(n);
  cam.date = сВременем(сДатой(cam.date, п.y, п.mo, п.dd), п.h, п.mi, n.getSeconds());
  renderNow();
  note(tr({ ru: "Сейчас", en: "Now" }), 1400);
});
/* Разбор своего промежутка: «500 лет», «3 месяца», «15 мин», «2 ч».
   Меры узнаём по началу слова — окончания в русском разные, а «м» без
   продолжения двусмысленно (минута или месяц), поэтому одну букву «м»
   считаем минутами, как более частой при наборе от руки.

   Мера словом — рядом с множителем: ходу довольно секунд, а оси времени
   нужна именно мера, иначе «17 месяцев» превратятся в фиксированное
   число суток и страницы поедут по календарю. Разборщик один на обоих. */
const SPAN_UNIT_NAMES = [
  [/^тыс/, "year", 1000], [/^лет|^год|^г$/, "year", 1], [/^мес/, "month", 1],
  [/^нед/, "day", 7], [/^сут|^д(ен|н|$)/, "day", 1], [/^ч/, "hour", 1],
  [/^м/, "minute", 1], [/^с/, "second", 1],
];
function parseTimeSpan(text){
  const m = /^\s*(-?[\d.,]+)\s*([а-яa-z.\s]*)$/i.exec(String(text||"").trim());
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  if (!isFinite(n) || n <= 0) return null;
  const слово = m[2].trim().toLowerCase().replace(/[.\s]+/g, "");
  if (!слово) return null;                       // без меры не угадаешь
  /* «тыс лет» и «тысяча лет» — тысячи лет; проверяем до одиночного «т» */
  for (const [re, unit, k] of SPAN_UNIT_NAMES)
    if (re.test(слово)){
      const value = n*k;
      const сек = value * { second:1, minute:60, hour:3600, day:86400,
                            month:2629800, year:31557600 }[unit];
      return { value, unit, sec: сек };
    }
  return null;
}
/* Полоса хода на карте: пауза посередине, «медленнее» и «быстрее» по
   бокам. Прежде ход останавливали тапом по небу, но тап отдан карточке
   объекта. Полоса видна ровно пока время идёт. */
const SPAN_MIN = 60, SPAN_MAX = 31557600*100000;   // от минуты до ста тысяч лет
let setSpan = ()=>{};
/* хозяин освещения; наружу тем же идиомом, что setSpan: им пользуется
   и показ явлений — иначе селектор в панели врал бы после показа */
let setLight = ()=>{};
/* Плавающей полосы паузы больше нет: пуск, пауза и скорость живут на оси
   времени внизу. Показывать одно и то же двумя органами — тот же грех,
   от которого мы избавились у ползунков времени. */
syncPauseBtn = ()=>{};

/* За сколько проходит экранная секунда. Раньше это была россыпь чипов в
   отдельной строке, да ещё с кнопкой «ещё», прятавшей век и тысячу лет:
   шесть кнопок ради одного значения. Теперь список, и стоит он рядом с
   пуском, потому что относится только к ходу. Умолчание — час: за
   экранную секунду небо поворачивается на пятнадцать градусов, движение
   видно сразу, а сутки прокручивали слишком быстро, чтобы уследить. */
/* За сколько проходит экранная секунда. Список этих значений стоит на оси
   времени внизу — там же, где пуск и направление: показывать одну
   величину двумя местами мы перестали. Здесь остаётся её хозяин. */
setSpan = (sec) => {
  /* Выбор промежутка означает обычный непрерывный ход. Без этой строки
     выборка залипала: показал аналемму — и время до перезагрузки шло
     посуточными скачками, что бы ты ни выбрал. */
  state.playback.sampleStepSec = 0; state.playback.sampleMotion = null;
  state.playback.spanSec = clamp(sec, SPAN_MIN, SPAN_MAX);
  playRate = state.playback.spanSec/SCREEN; accumulatedMs = 0;
  syncNav();
};
setSpan(state.playback.spanSec);
addEventListener("keydown", e=>{
  if (e.key===" " && e.target===document.body){ e.preventDefault(); state.playback.running?stopPlay():startPlay(); }
});

/* ── строка поиска ── */
const qEl=document.getElementById("q"), qRes=document.getElementById("qres");
let qList=[], qSel=-1;
function renderRes(){
  if (!qList.length){ qRes.hidden=true; qRes.innerHTML=""; return; }
  const ctx = deriveSkyContext(cam.date, state.observer);
  qRes.innerHTML = qList.map((e,i)=>{
    const c=resolve(e), h=horizontalIn(ctx, c.ra, c.dec, c.now);
    const up = h.alt>=0;
    return `<li data-i="${i}" aria-selected="${i===qSel}">`
         + `<span>${e.name}<span class="kind">  ${e.en} · ${e.kind}</span></span>`
         + `<span class="alt${up?" up":""}">${up?"+":""}${h.alt.toFixed(0)}°</span></li>`;
  }).join("");
  qRes.hidden=false;
}
function pick(i){
  const e=qList[i]; if(!e) return;
  const h=aimAt(e);
  qEl.value=e.name; qList=[]; qSel=-1; qRes.hidden=true; qEl.blur();
  if (h.alt < 0) hudSub.textContent = `${e.name}: под горизонтом, ${h.alt.toFixed(0)}°`;
}
let подсказано = "";
qEl.addEventListener("input", ()=>{
  qList=searchMatch(qEl.value); qSel=qList.length?0:-1; renderRes();
  /* ничего не нашли — может, человек набирает место не в том поле */
  const q = qEl.value.trim().toLowerCase();
  if (q !== подсказано && подсказатьМесто(q, qList.length > 0)) подсказано = q;
});
qEl.addEventListener("focus", ()=>{ if(qEl.value){ qList=searchMatch(qEl.value); renderRes(); } });
/* Полей поиска два, и это сбивает: в верхнем ищутся объекты неба, в
   строке «Место» — точки на Земле и на Луне. Набрав «Тихо» наверху,
   человек не находит ничего и решает, что лунных мест нет вовсе. Поэтому
   верхний поиск, ничего не найдя, смотрит, не место ли это, и говорит,
   куда набирать. */
function подсказатьМесто(q, нашлось){
  if (!q || q.length < 3) return false;
  const p = (typeof placeMatch === "function") ? placeMatch(q) : [];
  if (!p.length) return false;
  /* Подсказываем и когда объект НАШЁЛСЯ. «Тихо» наверху находит
     сверхновую Тихо — законный объект, — и человек решает, что кратера
     нет вовсе. Но только при явном совпадении имени места: иначе
     записка мельтешила бы на каждом запросе. */
  const имя = p[0][0].toLowerCase(), лат = (p[0][1]||"").toLowerCase();
  const явно = имя === q || лат === q ||
               имя.split(/,\s*/).some(ч => ч === q) ||
               имя.startsWith(q) || лат.startsWith(q);
  if (нашлось && !явно) return false;
  note(tr({ ru: `«${p[0][0]}» — это место: набери его в строке «Место»`,
            en: `“${p[0][1]}” is a place: type it in the “Place” line` }), 4000);
  return true;
}
qEl.addEventListener("keydown", e=>{
  if (e.key==="ArrowDown"){ qSel=Math.min(qSel+1,qList.length-1); renderRes(); e.preventDefault(); }
  else if (e.key==="ArrowUp"){ qSel=Math.max(qSel-1,0); renderRes(); e.preventDefault(); }
  else if (e.key==="Enter"){ pick(qSel<0?0:qSel); e.preventDefault(); }
  else if (e.key==="Escape"){ qEl.value=""; qList=[]; qRes.hidden=true; target=null; draw(); qEl.blur(); }
  e.stopPropagation();
});
qRes.addEventListener("click", e=>{
  const li=e.target.closest("li"); if(li) pick(+li.dataset.i);
});

/* Счётчик у заголовка списка: свёрнутый список обязан говорить, сколько
   слоёв включено, — иначе выключенный слой пропадает без следа. */
const layersN = document.getElementById("layersN");
/* Список задан явно, а не выведен из разметки: строй панели меняется
   чаще, чем состав слоёв, и счётчик, зависящий от вёрстки, однажды
   молча обнулился бы. */
const LAYER_KEYS = ["stars","fig","bnd","ecl","eq","mer","apex","trail","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"];
function syncLayersN(){
  const on = LAYER_KEYS.filter(k => opt[k]).length;
  layersN.textContent = tr({ ru: `${on} из ${LAYER_KEYS.length}`,
                             en: `${on} of ${LAYER_KEYS.length}` });
}
/* Кнопки слоёв помнят, за что отвечают: без этого нельзя менять слои
   ПРОГРАММНО — нажатость на кнопках разошлась бы с делом. А менять их
   программно нужно и рецептам явлений, и двум кнопкам ниже. */
const TOGGLES = [];
/* Слой ставится ОДНОЙ дверью, и она же объявляет ИСТОЧНИК правки:

       "человек"   орган панели, тап по карте, «только светила»
       "рассказ"   рецепт по дороге показа
       "возврат"   жизненный цикл восстанавливает прежнее
       "система"   сцена и умолчания — там владение не спрашивают

   Возврат МЕНЯЕТ значение, но владения НЕ приобретает: он исполняет уже
   принятое решение, а не заявляет новое. Иначе одна будущая перестройка
   двери тихо превратила бы откат в новое действие рассказа.

   Пары «присвоить и отдельно отметить» быть не должно: через полгода их
   разнесут, и отметка потеряется. Так и вышло с «только светила» —
   четыре присваивания шли мимо владения, а небо после них приводил в
   порядок сеансовый снимок, то есть дефект прятался. */
let setLayer = (key, on, источник = "система") => {
  opt[key] = !!on;
  if (источник === "человек") жцЧеловекТронул(жцСлой(key));
  else if (источник === "рассказ") жцРецептТронул(жцСлой(key));
};
/* Хозяева выбора тел для следа. Объявлены здесь, рядом с setLayer:
   органы панели их только зовут. */
let setTrailBody = () => {};
let setTrailSelected = () => {};
let setTrailSelectedId = () => {};
let setRefraction = () => {};
function bindToggle(id,key){
  const b=document.getElementById(id);
  TOGGLES.push({b, key});
  b.addEventListener("click",()=>{
    /* Одна дверь: она и ставит значение, и объявляет, что это сделал
       человек. Обработчику не надо знать ни про владение, ни про то,
       открыто ли явление. */
    setLayer(key, !opt[key], "человек");
    b.setAttribute("aria-pressed",String(opt[key]));
    /* включили след — начинаем рисунок с чистого холста, иначе на нём
       останется всё, что было до сих пор */
    if (key === "trail" && opt.trail) trailWipe = true;
    syncLayersN();
    /* Прибор величин и цветов — в разметке, и его видимость меняется тем
       же переключателем «Шкала». Кадр про него больше ничего не знает. */
    draw();
  });
}
function syncToggles(){
  for (const {b, key} of TOGGLES) b.setAttribute("aria-pressed", String(!!opt[key]));
  /* Аналемма не в TOGGLES нарочно: она не слой, а орган карты, и в
     счётчик слоёв не входит. Но кнопка у неё в том же списке, и её
     состояние обязано быть верным после любого пути включения. */
  /* Кнопка звёздного профиля: не слой, поэтому в TOGGLES её нет и в
     счётчик слоёв она не входит. Слово на ней говорит, что показано
     СЕЙЧАС, а нажатие переводит в другой вид. */
  const кнП = document.getElementById("tStarProf");
  if (кнП){
    const учебный = state.display.starProfile === "learning";
    кнП.textContent = tr(учебный ? { ru: "Учебный вид", en: "Teaching view" }
                                 : { ru: "Как глазом", en: "As seen by eye" });
    кнП.title = tr(учебный
      ? { ru: "Учебный вид: различия яркости усилены, чтобы легче сравнивать звёздные величины",
          en: "Teaching view: brightness differences are exaggerated for comparing magnitudes" }
      : { ru: "Как глазом: звёзды показаны примерно так, как они различаются на настоящем небе",
          en: "As seen by eye: stars appear roughly as they differ in the real sky" });
    кнП.setAttribute("aria-pressed", String(учебный));
  }
  const кнА = document.getElementById("tAnalemma");
  if (кнА) кнА.setAttribute("aria-pressed", String(!!(state.analemma && state.analemma.active)));
  syncLayersN();
}
/* Счётчик слоёв — тоже слова: «11 из 17» по-английски «11 of 17».
   Смена языка обязана переписать его сразу. */
приПереводе(syncToggles);
bindToggle("tStars","stars"); bindToggle("tEcl","ecl"); bindToggle("tEq","eq"); bindToggle("tMer","mer"); bindToggle("tApex","apex"); bindToggle("tTrail","trail"); bindToggle("tFig","fig"); bindToggle("tBnd","bnd"); bindToggle("tCol","col");
setLayer = (key, on, источник = "система") => {
  opt[key] = !!on;
  if (источник === "человек") жцЧеловекТронул(жцСлой(key));
  else if (источник === "рассказ") жцРецептТронул(жцСлой(key));
  const п = TOGGLES.find(t => t.key === key);
  if (п) п.b.setAttribute("aria-pressed", String(opt[key]));
  if (key === "trail" && opt.trail) trailWipe = true;
  syncLayersN();
  draw();
};
bindToggle("tNam","nam"); bindToggle("tSun","sun"); bindToggle("tMoon","moon"); bindToggle("tPl","pl"); bindToggle("tMw","mw"); bindToggle("tCl","cl"); bindToggle("tDso","dso"); bindToggle("tMet","met"); bindToggle("tBh","bh"); bindToggle("tSn","sn");

/* Два быстрых действия над слоями — чтобы не лазать по списку.
   «Только светила» гасит всё, кроме Солнца, Луны и планет: с этого
   начинается всякий опыт про их движение — аналемма, петли, соединения.
   Подписи оставляем, иначе не понять, что перед тобой.
   «Сброс» возвращает умолчания: OPT0 снят при загрузке, до единой
   правки, и потому не зависит от того, что успели натрогать. */
{
  const только = document.getElementById("onlyLum");
  const сброс  = document.getElementById("resetLayers");
  только.addEventListener("click", ()=>{
    /* Это ОРГАН ЧЕЛОВЕКА: каждый действительно изменённый ключ
       становится его — и потому идёт общей дверью, а не присваиванием. */
    for (const {key} of TOGGLES) setLayer(key, false, "человек");
    for (const k of ["sun", "moon", "pl", "nam"]) setLayer(k, true, "человек");
    syncToggles(); draw();
    note(tr({ ru: "Осталось только Солнце, Луна и планеты",
              en: "Only the Sun, the Moon and the planets are left" }), 2500);
  });
  /* «К умолчаниям» — чистое небо ЗДЕСЬ И СЕЙЧАС, а не возврат к тому,
     что было при загрузке. Прежде кнопка звалась сбросом слоёв и им и
     была: дата, место и камера от неё не менялись, и человек, пришедший
     из 1987 года чужой ссылкой, молча оставался в чужом дне. Теперь одна
     дверь (кУмолчаниям) делает всё разом: закрывает явление и опыт,
     снимает след и выборку, ставит нынешний миг, заводское место и
     канонический взгляд. Вернуться «как было» — это другая операция:
     ссылка на сцену и снимок явления. */
  сброс.addEventListener("click", ()=>{
    кУмолчаниям();
    note(tr({ ru: "Карта возвращена к умолчаниям: сегодня, здесь",
              en: "The map is back to defaults: today, here" }), 2400);
  });
}
syncLayersN();
/* Освещение: выбор из двух названных режимов вместо флага «Дневное небо»,
   который не говорил, что значит его выключение.
   «Звёздная карта» — звёзды видны всегда, удобно разбираться днём.
   «Как видно на небе» — Солнце, сумерки и исчезновение слабых звёзд. */


/* Отметка эпохи. Кнопок у неё больше нет: отмечает сам шаг эпохи, а
   разницу показывает мигание — прежние «Отметить» и «Сравнить» требовали
   нажать две кнопки в правильном порядке и потому ушли. Хозяин отметки
   один, и слой сравнения по-прежнему включается вместе с ней. */
function markEpoch(quiet){
  cmpDate = new Date(cam.date);
  opt.cmp = true;
  if (!quiet) note(tr({ ru: `Отмечено: ${cmpDate.getFullYear()} год. Сравнение включено`,
                        en: `Marked: year ${cmpDate.getFullYear()}. Comparison is on` }), 2200);
  renderNow();
}

/* ночной режим и его яркость */
{
  const pick=document.getElementById("lightPick");
  const now =document.getElementById("lightNow");
  const opts=[...pick.querySelectorAll("[data-light]")];
  const row=document.getElementById("dimRow");
  /* Показание «как показано небо» списывается со СЛОВ выбранной кнопки,
     а слова меняются вместе с языком. Значит после перевода показание
     надо переписать — иначе оно осталось бы на прежнем языке. Идёт это
     после перевода панели: там кнопки и получают новые слова. */
  приПереводе(() => {
    const выбран = opts.find(o => o.getAttribute("aria-pressed") === "true");
    if (выбран) now.textContent = выбран.textContent;
  });
  const dimEl=document.getElementById("dim"), dimOut=document.getElementById("dimOut");
  function applyDim(){
    nightLevel = Math.max(0.05, (parseFloat(dimEl.value)||55)/100);
    dimOut.textContent = `${dimEl.value}%`;
    // интерфейс гасим тем же множителем: иначе при тусклой карте
    // панель начинает слепить сама
    document.body.style.setProperty("--dim", nightLevel.toFixed(2));
    if (night) draw();
  }
  dimEl.addEventListener("input", applyDim);
  /* Три положения одного выбора: они и правда исключают друг друга.
     «Всегда ночь» — звёзды видны в любой час, удобно разбираться днём.
     «Как видно» — Солнце, сумерки, заря, слабые звёзды гаснут.
     «Ночной режим» — красная карта для сохранения адаптации глаза; звёзды
     при этом обязаны быть видны, поэтому освещение он ставит ночное.
     Раньше это были два независимых органа, и красный экран можно было
     включить вместе с «как видно» — сочетание, в котором смотреть нечего. */
  /* Значок в правом столбике — второй орган того же выбора. Он не хранит
     ничего своего, кроме одного: какой вид неба стоял ДО красного. Без
     этого «выключить ночной режим» пришлось бы толковать вслепую, и у
     человека, смотрящего «как видно», карта после красного молча
     оставалась бы в «всегда ночь». */
  const значок = document.getElementById("nightTop");
  let доКрасного = "night";
  if (значок) значок.addEventListener("click",
    () => setLight(night ? доКрасного : "red"));

  setLight = function(mode){
    if (mode !== "red") доКрасного = mode;
    /* ХРАНИЛИЩЕ освещения — enum в state.display (инверсия шага 6);
       night и opt.day — производные кэши, выводимые здесь же, у
       единственного хозяина. Читатели по всему коду остаются на кэшах;
       перевод их на enum — вместе с переводом слоёв. */
    lightingStore = mode === "red" ? "red" : mode === "real" ? "realistic" : "catalog";
    night   = (mode === "red");
    opt.day = (mode === "real");
    document.body.classList.toggle("night", night);
    pick.classList.toggle("red", night);
    if (значок) значок.setAttribute("aria-pressed", String(night));
    row.hidden = !night;                       // яркость нужна только красному
    for (const o of opts) o.setAttribute("aria-pressed", String(o.dataset.light === mode));
    const el = opts.find(o => o.dataset.light === mode);
    if (el) now.textContent = el.textContent;
    pick.removeAttribute("open");
    renderNow();
  }
  for (const o of opts) o.addEventListener("click", ()=> setLight(o.dataset.light));
  /* Состояние при загрузке ставим из кода, а не полагаемся на разметку:
     хозяин значения один — переменные night и opt.day. Разметка их лишь
     показывает, и за согласием следит стенд. */
  {
    const mode = night ? "red" : opt.day ? "real" : "night";
    const el = opts.find(o => o.dataset.light === mode);
    if (el) now.textContent = el.textContent;
    for (const o of opts) o.setAttribute("aria-pressed", String(o.dataset.light === mode));
    row.hidden = !night;
  }
  applyDim();
}

/* Сетки в панели нет: в горизонтальной рамке она ложится косыми дугами и
   для «вышел на балкон» ничего не говорит, а координатной разметке
   отвечают отдельные линии — эклиптика, экватор, меридиан. Прежде здесь
   лежал закомментированный переключатель «на случай возврата»; поле
   scene.p.grid остаётся в схеме сцены v1 ради старых ссылок. */

/* меню: на широком экране открыто, на телефоне закрыто — чтобы небо
   было видно целиком, а панель вызывалась одной кнопкой. setMenu
   объявлен снаружи блока: его дёргает и двойной тап по небу. */
let setMenu;
{
  const btn=document.getElementById("menu"), pan=document.getElementById("panel");
  setMenu = function(on){
    pan.hidden = !on;
    btn.setAttribute("aria-expanded", String(on));
    /* Панель закрывает верхний левый угол неба, и годовой навигатор на
       это время прячется. Значит открытие и закрытие меню МЕНЯЮТ
       картинку — и обязаны попросить кадр. Иначе аналемма, включённая
       при открытом меню, появлялась бы только после случайного
       следующего кадра: тот же дефект, что был со входом в опыт. */
    if (typeof state !== "undefined" && state.analemma && state.analemma.active)
      scheduleRender();
  };
  btn.addEventListener("click", ()=> setMenu(pan.hidden));
  addEventListener("keydown", e=>{
    if (e.key==="Escape" && !pan.hidden && e.target===document.body) setMenu(false);
  });
  setMenu(matchMedia("(min-width:721px)").matches);
}

/* ── короткие сообщения под шапкой ── */
const noteEl=document.getElementById("note");
let noteTimer=0;
function note(text, ms=4000){
  clearTimeout(noteTimer);
  noteEl.textContent=text; noteEl.hidden=false; noteEl.classList.remove("fade");
  if (ms) noteTimer=setTimeout(()=>{
    noteEl.classList.add("fade");
    noteTimer=setTimeout(()=>{ noteEl.hidden=true; }, 400);
  }, ms);
}
/* Снять СВОЁ сообщение, если оно ещё висит. Нужно там, где сказанное
   успевает устареть быстрее, чем истечёт его срок: карта пожаловалась,
   что стороны света нет, а через секунду датчик её дал. Чужое сообщение
   при этом не трогается — за ним стоит другой разговор. */
function снятьСообщение(text){
  if (noteEl.hidden || noteEl.textContent !== text) return;
  clearTimeout(noteTimer);
  noteEl.hidden = true;
  noteEl.classList.remove("fade");
}

/* ── место наблюдения ──
   На телефоне спрашиваем координаты сразу при открытии: смысл карты в том,
   чтобы выйти и увидеть своё небо, а не московское.
   Геолокация требует защищённого контекста: по file:// браузеры её не дают,
   поэтому такой случай распознаём отдельно и говорим прямо. */
let located=false;
function useHere(auto){
  if (!navigator.geolocation){
    if (!auto) note(tr({ ru: "Геолокация в этом браузере недоступна",
                         en: "Geolocation is unavailable in this browser" }));
    return;
  }
  if (typeof isSecureContext !== "undefined" && !isSecureContext){
    note(auto ? "Место по умолчанию: геолокация работает только по https"
              : "Геолокация требует https — по file:// браузер её не даёт", 6000);
    return;
  }
  if (auto) note(tr({ ru: "Определяю место…", en: "Finding the place…" }), 0);
  navigator.geolocation.getCurrentPosition(pos=>{
    жцЧеловекТронул("место");   // место от устройства — тоже человеческое
    cam.lat = pos.coords.latitude;
    cam.longitudeEastDeg = pos.coords.longitude;
    /* Имя вместе с координатами: рядом известное место — его и назовём,
       нет — строка останется пустой. */
    подписатьМесто(cam.lat, pos.coords.longitude);
    located = true;
    note(tr({ ru: `Небо для ${cam.lat.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`,
              en: `Sky for ${cam.lat.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°` }));
    draw();
  }, err=>{
    const why = err.code===1 ? { ru: "Доступ к месту не разрешён",
                                en: "Access to the place was not granted" }
              : err.code===2 ? { ru: "Место определить не удалось",
                                en: "The place could not be determined" }
              :                { ru: "Определение места заняло слишком долго",
                                en: "Finding the place took too long" };
    note(tr({ ru: `${tr(why)} — показываю небо для точки из панели`,
              en: `${tr(why)} — showing the sky for the point from the panel` }), 5000);
  }, {timeout:9000, maximumAge:600000, enableHighAccuracy:false});
}

/* «Сейчас и здесь» переехало на саму кнопку места: отдельная кнопка
   делала то же самое и занимала строку. */
placeEl.addEventListener("click",()=>{
  stopPlay();
  cam.date=new Date(); syncTimeInputs();
  draw();
  useHere(false);
});

/* ── полноэкранный режим: переключатель в правом верхнем углу.
   Кнопка в панели убрана — переключатель на экране уже есть ── */
{
  const top = document.getElementById("fsTop");
  const de  = document.documentElement || {};
  const req = de.requestFullscreen || de.webkitRequestFullscreen;
  if (!req){
    top.style.display = "none";                 // iPhone: API нет
  } else {
    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
    const syncFs = () => {
      const on = !!fsEl();
      top.classList.toggle("on", on);
      top.setAttribute("aria-label", on ? "Выйти из полного экрана" : "Во весь экран");
      resize(); setTimeout(resize, 250);        // как при повороте экрана
    };
    const toggleFs = () => {
      if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else Promise.resolve(req.call(de)).catch(()=> note(tr({ ru: "Полный экран не разрешён", en: "Full screen is not allowed" }), 3000));
    };
    top.addEventListener("click", toggleFs);
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);
  }
}

/* ── навести телефон на небо ── */
const tiltBtn=document.getElementById("tilt");
let tiltOn=false;
/* Состояние датчика — ТРИ разных наблюдения, а не одно.
     датчикЖив      — события вообще приходят (наклон есть);
     датчикОтвечал  — сторона света хоть раз пришла;
     сказалиПроНаправление — мы уже пожаловались, что её нет.
   Смешивать их нельзя: «наклон есть, стороны света пока нет» — это
   НОРМАЛЬНОЕ начало работы, а не поломка. */
let датчикЖив=false, датчикОтвечал=false, сказалиПроНаправление=false;
let ждёмДатчик=0, ждёмНаправление=0;
/* Есть ли у браузера ОТДЕЛЬНОЕ событие с абсолютной ориентацией. */
const ЕСТЬ_АБСОЛЮТНОЕ = typeof window !== "undefined" && "ondeviceorientationabsolute" in window;

/* ── Откуда берётся сторона света ─────────────────────────────────────
   Здесь была ошибка, и стоила она ровно того, ради чего наведение и
   делалось.

   Азимут карты отсчитывается ОТ СЕВЕРА. Событие deviceorientation в
   Chrome даёт отсчёт ОТНОСИТЕЛЬНЫЙ: ноль там, где телефон был в миг
   подписки, а не на севере. Привязанное к северу направление Chrome
   отдаёт отдельным событием — deviceorientationabsolute, — на которое
   карта не подписывалась вовсе. Отсюда две беды сразу.

   Первая: на телефонах, где относительное событие приходит с пустым
   alpha, карта говорила «наклон понимаю, стороны света нет — поводи
   восьмёркой». Совет неверный: компас исправен, спрашивали не то.

   Вторая, хуже: там, где alpha всё-таки приходил, карта принимала
   ОТНОСИТЕЛЬНЫЙ угол за азимут от севера и молча врала. Отказ виден,
   ложь — нет.

   Теперь источник направления называется явно, и относительное событие
   к азимуту не допускается ни при каких обстоятельствах:
     webkitCompassHeading — Safari, уже от севера по часовой;
     absolute-событие (или e.absolute === true) — alpha от севера;
     всё прочее — направления НЕТ, и мы честно об этом говорим. */
function альфаОтСевера(e){
  /* Safari даёт готовый компасный курс — угол от севера ПО ЧАСОВОЙ;
     alpha же отсчитывается против часовой, отсюда 360 − курс. */
  if (e.webkitCompassHeading != null) return (360 - e.webkitCompassHeading + 360) % 360;
  const абсолютное = e.type === "deviceorientationabsolute" || e.absolute === true;
  if (абсолютное && e.alpha != null) return e.alpha;
  return null;
}

/* ── Куда смотрит телефон ─────────────────────────────────────────────
   Линия взгляда — ЗАДНЯЯ сторона телефона: его держат перед собой как
   окно и смотрят сквозь. Значит взгляд — это ось −Z прибора, повёрнутая
   в мир тремя углами события.

   Считать по отдельности «азимут из alpha, высоту из beta» НЕЛЬЗЯ, и
   ровно на этом карта и спотыкалась. Такие формулы верны только когда
   телефон стоит вертикально в портрете, то есть gamma ≈ 0. Поверни его
   набок — gamma станет ±90, beta обнулится, и вместе с ними уедут и
   стороны света, и высота: в альбоме карта показывала не туда,
   оставаясь верной в портрете. Три угла описывают ОДИН поворот, и
   разбирать их порознь неправомерно.

   Поворот по договору события — Z-X'-Y'' (сперва alpha вокруг мировой
   вертикали, затем beta, затем gamma). Мир: X на восток, Y на север,
   Z вверх. Взгляд v = R·(0,0,−1) — третий столбец матрицы со знаком
   минус; расписан здесь прямо, чтобы не заводить матричную мелочь ради
   одного вектора. Стенд сверяет эту запись с честным перемножением трёх
   матриц: короткая запись экономит работу, но проверять её надо длинной.

   Крен — поворот картинки вокруг самой линии взгляда — карту не
   занимает: небо она рисует своим верхом. Потому и screen.orientation
   здесь не спрашивается: на азимут с высотой он не влияет. */
function направлениеВзгляда(alphaDeg, betaDeg, gammaDeg){
  const a = alphaDeg*D2R, b = betaDeg*D2R, g = gammaDeg*D2R;
  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);
  const vx = -(cA*sG + cG*sA*sB);      // восток
  const vy = -(sA*sG - cA*cG*sB);      // север
  const vz = -(cB*cG);                 // вверх
  return { az: Math.atan2(vx, vy)/D2R,
           alt: Math.asin(Math.max(-1, Math.min(1, vz)))/D2R };
}
function orient(e){
  датчикЖив = true;                    // событие пришло — датчик жив, что бы в нём ни было
  const alphaN = альфаОтСевера(e);
  if (alphaN == null) return;         // стороны света в этом событии нет — и только
  датчикОтвечал = true;
  /* Сторона света появилась — значит всё, что мы про её отсутствие
     сказали, больше не правда. Снимаем немедленно: сообщение, которое
     противоречит тому, что человек видит на экране, хуже молчания. */
  if (сказалиПроНаправление){
    снятьСообщение(tr(ТЕКСТЫ_НАКЛОНА.безнаправления));
    снятьСообщение(tr(ТЕКСТЫ_НАКЛОНА.безсевера));
    сказалиПроНаправление = false;
  }
  /* Азимут и высота — из ОДНОГО поворота, а не по отдельности:
       телефон стоймя, спиной к горизонту   → высота   0°
       поднят над головой, спиной в зенит   → высота  90°
       положен плашмя экраном вверх         → высота −90°
     и всё это одинаково верно в портрете и в альбоме. */
  const взгляд = направлениеВзгляда(alphaN, e.beta || 0, e.gamma || 0);
  /* ── От магнитного севера к истинному ────────────────────────────
     Компас телефона показывает МАГНИТНЫЙ север — и Safari своим
     webkitCompassHeading, и Android абсолютным событием. У Apple это
     сказано прямо: webkitCompassHeading отсчитывается от магнитного
     севера, а истинный курс в Core Location зовётся отдельно
     (trueHeading) и требует координат — именно потому, что без места
     разницу не вычислить. Никакой развилки «а вдруг там уже истинный»
     здесь нет: поправка нужна обеим ветвям.

     И alpha сам по себе на iPhone стороной света не считается: Apple
     говорит, что alpha/beta/gamma направления в мире не задают, для
     него есть webkitCompassHeading. Карта так и делает — относительное
     событие к азимуту не допускается вовсе (см. альфаОтСевера).

     Карта считает азимут от истинного севера: по нему ходят светила, по
     нему стоят буквы С и Ю на горизонте. Между ними склонение: в Москве
     12°, на Кавказе 8°, в Мурманске 18° — наведение врало ровно на эту
     величину, всегда в одну сторону, и никакая калибровка восьмёркой
     этого не лечила, потому что компас-то был прав.

     Склонение положительно к востоку, значит истинный азимут БОЛЬШЕ
     магнитного на его величину.

     Дата берётся НЫНЕШНЯЯ, а не показанная картой. Компасом человек
     водит сейчас, и магнитное поле у него сейчашнее; а карта в этот миг
     может показывать хоть 2043 год, хоть 202004-й — до правки поправка
     считалась на показанную дату и вместе с картой уезжала в будущее.

     Место — наблюдателя карты, и другого у нас нет: физического
     положения телефона без геолокации не узнать. Отсюда честный
     договор, который надо помнить: наведение по компасу верно, когда
     наблюдатель карты и есть то место, где человек стоит. Развернул
     карту на Мурманск, стоя в Москве, — поправка будет мурманская, то
     есть на шесть градусов мимо. Появится геолокация устройства —
     разведём окончательно: положение телефона для компаса, положение
     наблюдателя для моделируемого неба. */
  const склонение = магнитноеСклонение(state.observer.latitudeDeg,
                                       state.observer.longitudeEastDeg, new Date());
  cam.azimuthNorthDeg = norm360(взгляд.az + склонение);
  cam.altitudeDeg = clamp(взгляд.alt, cam.dome?0:-20, 90);
  syncAim();
  draw();
}
/* Кнопка стала значком, и состояние говорит НЕ текстом: значок один и
   тот же, горит он или нет. Слова ушли в подпись, отказы — в сообщение:
   надпись «Датчик не разрешён» на месте значка потерялась бы совсем. */
const ТЕКСТЫ_НАКЛОНА = {
  включить: { ru: "Навести телефон на небо", en: "Point the phone at the sky" },
  отпустить: { ru: "Отпустить · вернуть ручное", en: "Release · back to manual" },
  нельзя:   { ru: "Датчик поворота не разрешён — карта осталась на ручном управлении",
              en: "Orientation sensor not allowed — the map stays on manual control" },
  нет:      { ru: "Датчик поворота недоступен в этом браузере",
              en: "Orientation sensor is unavailable in this browser" },
  молчит:   { ru: "Датчик поворота молчит. На Android он работает только по "
                + "защищённому соединению (https), а не с файла на телефоне",
              en: "The orientation sensor is silent. On Android it works only over "
                + "https, not from a file on the device" },
  /* Про калибровку карта больше не говорит НИЧЕГО. Совет «поводи
     восьмёркой» стоял здесь как догадка: никакого сигнала о калибровке
     ни deviceorientation, ни deviceorientationabsolute не дают, и
     проверить его было нечем. Отсутствие данных — не диагноз. Появится
     настоящий признак — вернём вместе с ним, а пока говорим ровно то,
     что знаем: наклон есть, стороны света нет. */
  безнаправления: { ru: "Не удалось получить направление по компасу. Наклон телефона "
                      + "доступен, направление — нет",
                    en: "Could not get a compass heading. Tilt is available, "
                      + "direction is not" },
  /* А вот это не догадка, а проверяемый факт: браузер сам говорит, что
     отдельного абсолютного события у него нет, и значит севера он не
     даст никогда — ждать тут нечего. */
  безсевера: { ru: "Этот браузер не даёт сторон света: он сообщает только поворот "
                 + "относительно себя. Карта осталась на ручном управлении",
               en: "This browser gives no compass heading: it reports rotation "
                 + "relative to itself only. The map stays on manual control" },
};
/* Ждём ответа датчика столько: два прогона по 60 кадров. Меньше — и мы
   успеем соврать раньше, чем телефон ответит; больше — человек уже
   опустил телефон. */
const ЖДЁМ_ДАТЧИК_МС = 2000;
/* Стороне света даём заметно дольше: она приходит позже наклона — сперва
   отзывается гироскоп, магнитометр подтягивается следом. Пять секунд —
   это «человек ещё держит телефон поднятым», но уже не «мы поспешили». */
const ЖДЁМ_НАПРАВЛЕНИЕ_МС = 5000;
/* Подписка идёт на ОБА события сразу, когда абсолютное есть: Safari
   присылает сторону света обычным deviceorientation (webkitCompassHeading),
   Chrome — только абсолютным. Относительные события при этом приходить
   не перестают, но азимута из них не берут: их дело — сказать, что
   датчик жив, а севера у него нет. */
function подписатьсяНаДатчик(){
  if (ЕСТЬ_АБСОЛЮТНОЕ) addEventListener("deviceorientationabsolute", orient);
  addEventListener("deviceorientation", orient);
}
function отписатьсяОтДатчика(){
  if (ЕСТЬ_АБСОЛЮТНОЕ) removeEventListener("deviceorientationabsolute", orient);
  removeEventListener("deviceorientation", orient);
}
function syncTilt(){
  const подпись = tr(tiltOn ? ТЕКСТЫ_НАКЛОНА.отпустить : ТЕКСТЫ_НАКЛОНА.включить);
  tiltBtn.setAttribute("aria-label", подпись);
  tiltBtn.title = подпись;
  tiltBtn.classList.toggle("on", tiltOn);
}
/* Значок наведения показывается на ЛЮБОМ устройстве с касанием, где
   браузер вообще знает про датчик поворота.

   Прежде он появлялся, только если датчик успел отозваться за две
   секунды после загрузки: рассуждение было «молчащая кнопка хуже
   отсутствующей — она обещает то, чего не будет». Рассуждение неверное.
   Отказ молчащего датчика уже разбирается ПРИ НАЖАТИИ, и разбирается
   поимённо: не разрешён, недоступен, молчит (на Android — только по
   https, а не с файла на телефоне), отвечает без стороны света. То есть
   человек всё равно узнаёт причину — но только если ему есть что нажать.

   Пряча значок, мы прятали и причину: на телефоне, открытом с файла,
   наведения просто не существовало, и понять почему было нельзя ниоткуда.
   Обещание, которое объясняет, чем оно не выполнено, лучше молчания. */
if (window.DeviceOrientationEvent && matchMedia("(pointer:coarse)").matches){
  tiltBtn.hidden = false;
  приПереводе(syncTilt);
  tiltBtn.addEventListener("click", async ()=>{
    if (tiltOn){
      отписатьсяОтДатчика();
      clearTimeout(ждёмДатчик); clearTimeout(ждёмНаправление);
      tiltOn=false; syncTilt(); return;
    }
    try{
      if (typeof DeviceOrientationEvent.requestPermission==="function"){
        const r=await DeviceOrientationEvent.requestPermission();
        if (r!=="granted"){ note(tr(ТЕКСТЫ_НАКЛОНА.нельзя), 4000); return; }
      }
      подписатьсяНаДатчик();
      tiltOn=true; syncTilt();
      /* ДВА РАЗНЫХ СРОКА, потому что это два разных отказа.

         Первый: событий нет вообще. Датчик молчит, ждать нечего — гасим
         и говорим прямо.

         Второй: события идут, а стороны света в них нет. Это ещё не
         поломка: у компаса есть право отозваться не сразу, и первые
         события законно приходят без направления. Поэтому ждём дольше,
         НЕ гасим наведение и НЕ отписываемся — сторона света может
         прийти и на шестой секунде, и тогда она сама снимет сказанное.
         Прежде здесь стоял один срок на оба случая: карта успевала
         объявить компас неисправным и отключиться раньше, чем он
         отвечал. */
      датчикЖив=false; датчикОтвечал=false; сказалиПроНаправление=false;
      clearTimeout(ждёмДатчик); clearTimeout(ждёмНаправление);
      ждёмДатчик=setTimeout(()=>{
        if (!tiltOn || датчикЖив) return;
        отписатьсяОтДатчика();
        tiltOn=false; syncTilt();
        note(tr(ТЕКСТЫ_НАКЛОНА.молчит), 7000);
      }, ЖДЁМ_ДАТЧИК_МС);
      ждёмНаправление=setTimeout(()=>{
        if (!tiltOn || датчикОтвечал || !датчикЖив) return;
        сказалиПроНаправление = true;
        note(tr(ЕСТЬ_АБСОЛЮТНОЕ ? ТЕКСТЫ_НАКЛОНА.безнаправления
                                : ТЕКСТЫ_НАКЛОНА.безсевера), 7000);
      }, ЖДЁМ_НАПРАВЛЕНИЕ_МС);
    }catch(err){ note(tr(ТЕКСТЫ_НАКЛОНА.нет), 4000); }
  });
}


/* ── Кому вести след ──────────────────────────────────────────────────
   Отдельно от слоёв нарочно: слой отвечает за то, ВИДНО ли тело, а след
   — за то, показываем ли путь. Смешивать их нельзя: Солнце под
   горизонтом не видно, а путь его существует, и именно этим след и
   ценен.

   Хозяин один — state.display.trail. Кнопки только зовут его и
   показывают, что вышло; своего состояния у них нет. Включение любого
   тела снимает «след выбранного»: два разных ответа на один вопрос
   держать нельзя, и молча складывать их тоже. */
{
  const ТЕЛА_СЛЕДА = [["trSun","sun"], ["trMoon","moon"],
    ["trMercury","mercury"], ["trVenus","venus"], ["trMars","mars"],
    ["trJupiter","jupiter"], ["trSaturn","saturn"], ["trUranus","uranus"],
    ["trNeptune","neptune"]];
  const выбранный = document.getElementById("trSel");
  const счёт = document.getElementById("trailsN");
  const показать = () => {
    const н = state.display.trail;
    if (выбранный) выбранный.setAttribute("aria-pressed", String(!!н.selected));
    let сколько = 0;
    for (const [id, тело] of ТЕЛА_СЛЕДА){
      const b = document.getElementById(id);
      if (!b) continue;
      const вкл = !н.selected && !!н.bodies[тело];
      b.setAttribute("aria-pressed", String(вкл));
      b.disabled = !!н.selected;
      if (вкл) сколько++;
    }
    if (счёт) счёт.textContent = н.selected ? tr(СЛЕД_СЛОВА.заВыбранным)
                                            : (сколько ? String(сколько) : "");
  };
  setTrailBody = (тело, on) => {
    const н = state.display.trail;
    if (on) н.selected = false;
    н.bodies[тело] = !!on;
    trailWipe = true;                  // чужая история — не история этого тела
    показать(); draw();
  };
  setTrailSelected = (on) => {
    const н = state.display.trail;
    н.selected = !!on;
    trailWipe = true;
    показать(); draw();
  };
  /* ОДИН хозяин смены выбранного тела — и для панели, и для касания по
     карте. Прежде касание писало selectedId прямо, мимо этого места, и
     история прежнего тела оставалась висеть: тронул Луну, потом Марс — и
     на экране смесь двух дорожек. Смесь читается как одна траектория,
     и это хуже отсутствия следа: она врёт про движение.

     Чистка идёт тем же trailWipe, что и при выборе через панель: два
     пути к одному состоянию обязаны иметь один договор. */
  setTrailSelectedId = (id) => {
    const н = state.display.trail;
    if (н.selectedId === id) return;      // то же тело — история его же
    н.selectedId = id || null;
    trailWipe = true;
    показать(); draw();
  };
  if (выбранный) выбранный.addEventListener("click",
    () => setTrailSelected(!state.display.trail.selected));
  for (const [id, тело] of ТЕЛА_СЛЕДА){
    const b = document.getElementById(id);
    if (b) b.addEventListener("click", () => setTrailBody(тело, !state.display.trail.bodies[тело]));
  }
  приПереводе(показать);
}

/* ── Как видно или геометрически ──────────────────────────────────────
   Переключатель ПОКАЗА. Атмосфера у Земли есть всегда — её человеку
   трогать нельзя, вместе с изгибом лучей исчезла бы заря. А вот
   рисовать этот изгиб или показывать истинное место светила — выбор.

   Всё прочее в обоих положениях одинаково: то же небо, та же заря, те
   же события. Меняется ровно одно — где у горизонта нарисовано
   светило. На том и держится опыт: ребёнок видит противоречие и
   проверяет его сам, переключением. */
{
  const кнопка = document.getElementById("refrTop");
  const показать = () => {
    if (!кнопка) return;
    const видно = state.display.refraction !== false;
    /* Меняется РОВНО ОДНА кривая: концы луча стоят на месте, и глаз
       следит за путём, а не за перерисовкой значка. Слово говорит
       только голосовому доступу и подсказке при наведении. */
    const луч = document.getElementById("refrRay");
    if (луч) луч.setAttribute("d", видно ? ЛУЧ.изогнутый : ЛУЧ.прямой);
    кнопка.title = tr(видно ? ВИД_ГЕОМЕТРИЯ.видно : ВИД_ГЕОМЕТРИЯ.гео);
    кнопка.classList.toggle("geo", !видно);
    кнопка.setAttribute("aria-pressed", String(!видно));
  };
  setRefraction = (on) => { state.display.refraction = !!on; показать(); renderNow(); };

  /* ── Долгое нажатие: что этот знак значит ─────────────────────────
     Слово у знака есть — title и aria-label, — но title показывается по
     НАВЕДЕНИЮ, а на телефоне наведения нет. Там, где карту чаще всего и
     открывают, значок оставался без объяснения вовсе; долгое нажатие —
     тот самый жест, которым на телефоне спрашивают «что это».

     Порог тот же, что у стрелок хода (400 мс): одна карта — одна мера
     долгого, и рука, привыкшая к одной кнопке, не ошибётся на другой.

     И одно другого не удваивает: если удержание сработало, показ НЕ
     переключается. Иначе объяснение сразу отменяло бы то, что
     объясняет: человек спросил «что это», а карта в ответ сменила
     состояние. Гасится именно хвостовой click, приходящий после
     pointerup, — тем же способом, что у стрелок хода. */
  const ПОРОГ_ПОДСКАЗКИ_МС = 400;
  let держимЗнак = null, гаситьНажатие = false;
  const отпуститьЗнак = () => {
    if (!держимЗнак) return;
    if (держимЗнак.таймер) clearTimeout(держимЗнак.таймер);
    держимЗнак = null;
  };
  if (кнопка){
    кнопка.addEventListener("pointerdown", (e) => {
      отпуститьЗнак();
      держимЗнак = { таймер: null };
      держимЗнак.таймер = setTimeout(() => {
        if (!держимЗнак) return;
        держимЗнак = null;
        гаситьНажатие = true;
        const видно = state.display.refraction !== false;
        note(tr(видно ? ВИД_ГЕОМЕТРИЯ.видно : ВИД_ГЕОМЕТРИЯ.гео)
             + " · " + tr(ЛУЧ_ПРИГЛАШЕНИЕ));
      }, ПОРОГ_ПОДСКАЗКИ_МС);
      if (кнопка.setPointerCapture && e.pointerId !== undefined)
        кнопка.setPointerCapture(e.pointerId);
    });
    кнопка.addEventListener("pointerup", отпуститьЗнак);
    кнопка.addEventListener("pointercancel", отпуститьЗнак);
    кнопка.addEventListener("pointerleave", отпуститьЗнак);
    /* Долгое нажатие на телефоне зовёт системное меню выделения — оно
       здесь не к месту: выделять нечего, а спрашивают про знак. */
    кнопка.addEventListener("contextmenu", (e) => e.preventDefault());
    кнопка.addEventListener("click", () => {
      if (гаситьНажатие){ гаситьНажатие = false; return; }
      /* Человек сам переключил воздух — область его. */
      жцЧеловекТронул("рефракция");
      setRefraction(state.display.refraction === false);
    });
  }
  приПереводе(показать);
}
