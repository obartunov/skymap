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
const runBox = document.getElementById("run");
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
  const v = parseHM(timeEl.value);
  if (!v){ syncTimeInputs(); note("Время пишется как чч:мм", 2400); return; }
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
  /* Год из одной-двух цифр отклоняем: setFullYear(26) даёт 1926, и
     догадка про век врала бы молча. Отрицательный год — до нашей эры. */
  if (Math.abs(y) < 100) return null;
  return {y, mo, dd};
}
dateEl.addEventListener("change", ()=>{
  const v = parseDMY(dateEl.value);
  if (!v){ syncTimeInputs(); note("Дата пишется как дд.мм.гггг", 2400); return; }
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
const SID_DAY = 86164090.5;            // звёздные сутки в миллисекундах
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
function stopPlay(){
  if (!state.playback.running) return;
  state.playback.running=false;
  state.playback.quantumMs = 0;
  /* Остановились — человек остаётся ровно там, где карта показывала. */
  state.playback.run = null;
  if (playRaf) cancelAnimationFrame(playRaf);
  syncRunButtons();
}
/* ── Ход по плану: «пройти столько-то за столько-то» ──────────────────
   Каждый кадр считается ОТ НАЧАЛА хода, а не от предыдущего кадра:
   накопление шагов зависело бы от частоты кадров и уводило бы конец в
   сторону. Доля пути берётся из настоящего протёкшего времени, поэтому
   при любой частоте кадров в одну и ту же секунду карта оказывается в
   одном и том же месте пути.

   Идеальный миг — точка на прямой от начала к цели. Показанный миг может
   от него отличаться: на больших промежутках суточное вращение за кадр
   успевает провернуть небо, и оно мельтешит, пряча то, ради чего ход и
   затевался. Тогда выбирается ближайший миг с ТОЙ ЖЕ звёздной фазой:
   созвездия стоят, а медленное движение видно. Это внутреннее решение,
   человек его не выбирает и о нём не думает.

   Порог назван вслух: если за экранный кадр небо проворачивается больше
   чем на шестую часть звёздных суток (четыре часа по звёздному времени),
   непрерывный показ уже не читается. */
const ФАЗА_ПОРОГ = SID_DAY/6;
/* Ритм выборки: сколько экранного времени висит один снимок. */
const ВЫБОРКА_МС = 700;
let пробаПрошлая = null;
const КАДР_МС = 1000/60;

function планРежим(){
  const пл = state.playback.plan;
  if (!пл) return null;
  const скорость = (пл.rangeSec*1000)/(пл.screenSec*1000);   // модельных мс на мс показа
  return { скорость, фазой: скорость*КАДР_МС > ФАЗА_ПОРОГ };
}

/* Ближайший к идеальному миг с той же звёздной фазой, что в начале хода:
   целое число оборотов тела относительно звёзд от точки отсчёта.

   «Та же фаза» здесь означает целое число оборотов, а не буквально то же
   звёздное время: на тысячах лет между этими величинами набегает
   расхождение в единицы минут. Откуда оно ровно берётся в нашей формуле
   gmst/lst — отдельный вопрос, не разобранный; для показа важно, что за
   кадр небо не проворачивается, а медленный увод в доли градуса за весь
   показ глазу незаметен. */
function мигСТойЖеФазой(идеальный, отсчёт){
  const оборот = state.observer.rotationPeriodMs || SID_DAY;
  const n = Math.round((идеальный - отсчёт)/оборот);
  return отсчёт + n*оборот;
}

/* ── Два способа показать изменение времени ───────────────────────────
   Опыт с подавлением быстрых движений показал главное: беда не в Луне и
   не в шаге, а в самой попытке уместить в фильм временные частоты,
   которые в него не помещаются. Сто лет за полминуты — это шестьсот
   кадров на тысячу с лишним оборотов Луны; никакой выборкой из этого
   честного фильма не выйдет.

   Поэтому способов два, и карта выбирает сама:

     ANIMATE  — изменение проходится на глазах, кадр за кадром;
     COMPARE  — карта переходит в конечный миг и показывает разницу
                отмеченным сравнением, без промежуточных кадров вовсе.

   Порог продуктовый, не физический: год за минуту. Быстрее — фильма не
   получается, и обещать его нечестно. Число вынесено сюда одной
   величиной и подбирается глазами. */
const АНИМАЦИЯ_ПРЕДЕЛ = 31557600/60;      // модельных секунд на секунду показа

function планСпособ(){
  const пл = state.playback.plan;
  if (!пл) return "animate";
  return (пл.rangeSec/пл.screenSec) > АНИМАЦИЯ_ПРЕДЕЛ ? "compare" : "animate";
}

/* Быстрее предела показываем не фильм, а разницу: отмечаем нынешний миг,
   переходим ровно в конечный и включаем сравнение. Никакой выборки,
   удержания фазы и подавления быстрых тел здесь нет — показывается
   точное конечное состояние. */
function показатьСравнением(){
  const пл = state.playback.plan;
  const начало = new Date(cam.date);
  const конец = new Date(cam.date.getTime() + state.playback.direction*пл.rangeSec*1000);
  markEpoch(true);                          // отметка — нынешний миг
  cam.date = конец;
  syncTimeInputs();
  renderNow();
  note(`Сравнение: ${начало.getUTCFullYear()} → ${конец.getUTCFullYear()}. `
     + `Быстрее года за минуту фильма не выходит — показана разница.`, 6000);
}

function startPlay(){
  if (state.playback.running) return;
  пробаПрошлая = null;
  if (state.playback.plan && планСпособ() === "compare"){ показатьСравнением(); return; }
  state.playback.running=true; playPrev=null; tapPaused=false;
  if (state.playback.plan){
    const пл = state.playback.plan;
    const начало = cam.date.getTime();
    state.playback.run = { startMs: начало, startedReal: null,
                           endMs: начало + state.playback.direction*пл.rangeSec*1000 };
  }
  /* начало хода запоминается как точка сравнения — но только пока
     сравнение не включено: явную «Отметить» пуск хода не затирает */
  if (!opt.cmp) cmpDate = new Date(cam.date);
  syncRunButtons();
  playRaf=requestAnimationFrame(step);
}
function step(ts){
  if (!state.playback.running) return;
  const режим = планРежим();
  if (режим && state.playback.run){
    const бег = state.playback.run;
    if (бег.startedReal === null) бег.startedReal = ts;
    const доля = Math.min(1, (ts - бег.startedReal)/(state.playback.plan.screenSec*1000));
    const идеальный = бег.startMs + доля*(бег.endMs - бег.startMs);
    /* Конец — точно цель, чего бы ни делала выборка по дороге: человек
       просил конкретный момент, и он его получает. */
    if (доля >= 1){
      state.playback.quantumMs = 0;
      cam.date = new Date(бег.endMs);
      renderNow();
      stopPlay();
      return;
    }
    state.playback.quantumMs = режим.фазой ? (state.observer.rotationPeriodMs || SID_DAY) : 0;
    cam.date = new Date(режим.фазой ? мигСТойЖеФазой(идеальный, бег.startMs) : идеальный);
    renderNow();
    playRaf = requestAnimationFrame(step);
    return;
  }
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
    state.playback.quantumMs = state.playback.sampleStepSec*1000;
    cam.date = new Date(cam.date.getTime() + state.playback.sampleStepSec*1000*state.playback.direction);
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
/* Кнопок пуска в панели больше нет: ход, направление и скорость — на оси
   времени внизу. runClick остаётся хозяином правила «нажал идущую —
   пауза, соседнюю — разворот», и зовёт его ось. */
/* Подписи строк «Дата» и «Время» — сами кнопки: нажатие ставит
   сегодняшнее число и текущее время. Отдельной кнопки «Сейчас» больше
   нет, а искать нынешний момент через календарь неудобно. */
document.getElementById("today").addEventListener("click", ()=>{
  stopPlay();
  const п = показания(new Date());
  cam.date = сДатой(cam.date, п.y, п.mo, п.dd); renderNow();
  note("Сегодняшняя дата", 1400);
});
document.getElementById("nowTime").addEventListener("click", ()=>{
  stopPlay();
  const n = new Date(), п = показания(n);
  cam.date = сВременем(cam.date, п.h, п.mi, n.getSeconds()); renderNow();
  note("Текущее время", 1400);
});
/* Нажатие на кнопку хода: та же сторона — пауза, соседняя — разворот.
   Разворот на ходу время не останавливает: смотреть, как небо пошло
   обратно, интереснее, чем нажимать дважды. */
function runClick(dir){
  if (state.playback.running && state.playback.direction === dir){ stopPlay(); return; }
  state.playback.direction = dir;
  if (state.playback.running) syncRunButtons(); else startPlay();
}

/* Промежуток словами. Скорость меняется десятыми долями, и готовых
   названий на все значения нет: подпись собирается из числа и меры.
   Мера выбирается самая крупная, в которой число ещё не меньше единицы. */
const SPAN_UNITS = [
  [31557600*1000, "тыс. лет"], [31557600, "лет"], [2629800, "мес"],
  [86400, "сут"], [3600, "ч"], [60, "мин"], [1, "с"],
];
/* Разбор своего промежутка: «500 лет», «3 месяца», «15 мин», «2 ч».
   Меры узнаём по началу слова — окончания в русском разные, а «м» без
   продолжения двусмысленно (минута или месяц), поэтому одну букву «м»
   считаем минутами, как более частой при наборе от руки. */
const SPAN_WORDS = [
  [/^тыс/, 31557600*1000], [/^лет|^год|^г$/, 31557600], [/^мес/, 2629800],
  [/^нед/, 604800], [/^сут|^д(ен|н|$)/, 86400], [/^ч/, 3600], [/^м/, 60], [/^с/, 1],
];
/* Мера словом — рядом с множителем: ходу довольно секунд, а оси времени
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
/* Ходу нужны секунды — та же дверь, тот же разбор. */
function parseSpan(text){
  const п = parseTimeSpan(text);
  return п ? п.sec : null;
}
function spanLabel(sec){
  for (const [u, name] of SPAN_UNITS){
    if (sec + 1e-9 < u) continue;
    const n = sec/u;
    /* до десяти показываем десятую долю — иначе шаг в 10% не виден и
       кажется, что нажатие не сработало; дальше округляем до целого */
    return `${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)} ${name}`;
  }
  return `${Math.round(sec)} с`;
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
  state.playback.sampleStepSec = 0;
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
  note(`«${p[0][0]}» — это место: набери его в строке «Место»`, 4000);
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
const LAYER_KEYS = ["stars","fig","bnd","ecl","eq","mer","trail","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"];
function syncLayersN(){
  const on = LAYER_KEYS.filter(k => opt[k]).length;
  layersN.textContent = `${on} из ${LAYER_KEYS.length}`;
}
/* Кнопки слоёв помнят, за что отвечают: без этого нельзя менять слои
   ПРОГРАММНО — нажатость на кнопках разошлась бы с делом. А менять их
   программно нужно и рецептам явлений, и двум кнопкам ниже. */
const TOGGLES = [];
/* Слой ставится одной дверью: кнопка в панели и тап по карте зовут
   setLayer, а он правит и значение, и нажатость кнопки. */
let setLayer = (key, on) => { opt[key] = on; };
function bindToggle(id,key){
  const b=document.getElementById(id);
  TOGGLES.push({b, key});
  b.addEventListener("click",()=>{
    opt[key]=!opt[key];
    b.setAttribute("aria-pressed",String(opt[key]));
    /* включили след — начинаем рисунок с чистого холста, иначе на нём
       останется всё, что было до сих пор */
    if (key === "trail" && opt.trail) trailWipe = true;
    syncLayersN();
    draw();
  });
}
function syncToggles(){
  for (const {b, key} of TOGGLES) b.setAttribute("aria-pressed", String(!!opt[key]));
  syncLayersN();
}
bindToggle("tStars","stars"); bindToggle("tEcl","ecl"); bindToggle("tEq","eq"); bindToggle("tMer","mer"); bindToggle("tTrail","trail"); bindToggle("tFig","fig"); bindToggle("tBnd","bnd"); bindToggle("tCol","col");
setLayer = (key, on) => {
  opt[key] = !!on;
  const п = TOGGLES.find(t => t.key === key);
  if (п) п.b.setAttribute("aria-pressed", String(opt[key]));
  if (key === "trail" && opt.trail) trailWipe = true;
  syncLayersN();
  draw();
};
bindToggle("tNam","nam"); bindToggle("tLeg","leg"); bindToggle("tSun","sun"); bindToggle("tMoon","moon"); bindToggle("tPl","pl"); bindToggle("tMw","mw"); bindToggle("tCl","cl"); bindToggle("tDso","dso"); bindToggle("tMet","met"); bindToggle("tBh","bh"); bindToggle("tSn","sn");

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
    for (const {key} of TOGGLES) opt[key] = false;
    opt.sun = true; opt.moon = true; opt.pl = true; opt.nam = true;
    syncToggles(); draw();
    note("Осталось только Солнце, Луна и планеты", 2500);
  });
  сброс.addEventListener("click", ()=>{
    for (const k in OPT0) opt[k] = OPT0[k];
    state.playback.sampleStepSec = 0;                      // и посуточная выборка снимается
    setPhenomenon(null);                                   // и показанное явление: «Сброс» возвращает небо
    syncToggles(); renderNow();
    note("Слои возвращены к умолчаниям", 2000);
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
  if (!quiet) note(`Отмечено: ${cmpDate.getFullYear()} год. Сравнение включено`, 2200);
  renderNow();
}

/* ночной режим и его яркость */
{
  const pick=document.getElementById("lightPick");
  const now =document.getElementById("lightNow");
  const opts=[...pick.querySelectorAll("[data-light]")];
  const row=document.getElementById("dimRow");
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
  setLight = function(mode){
    /* ХРАНИЛИЩЕ освещения — enum в state.display (инверсия шага 6);
       night и opt.day — производные кэши, выводимые здесь же, у
       единственного хозяина. Читатели по всему коду остаются на кэшах;
       перевод их на enum — вместе с переводом слоёв. */
    lightingStore = mode === "red" ? "red" : mode === "real" ? "realistic" : "catalog";
    night   = (mode === "red");
    opt.day = (mode === "real");
    document.body.classList.toggle("night", night);
    pick.classList.toggle("red", night);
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

/* сетка убрана из панели
/ * Сетка — обычный переключатель, показывает высоты: альмукантараты через
   15° и вертикалы через 30°. Экваториальная (drawGrid, dgrids из старого
   CGI) из панели убрана — в горизонтальной рамке она ложится косыми
   дугами и для «вышел на балкон» ничего не говорит. Код остался:
   присвоить opt.grid = 2, и она рисуется. * /
{
  const b=document.getElementById("tGrid");
  b.addEventListener("click",()=>{
    opt.grid = opt.grid ? 0 : 1;
    b.setAttribute("aria-pressed",String(opt.grid>0));
    draw();
  });
}
*/

/* меню: на широком экране открыто, на телефоне закрыто — чтобы небо
   было видно целиком, а панель вызывалась одной кнопкой. setMenu
   объявлен снаружи блока: его дёргает и двойной тап по небу. */
let setMenu;
{
  const btn=document.getElementById("menu"), pan=document.getElementById("panel");
  setMenu = function(on){
    pan.hidden = !on;
    btn.setAttribute("aria-expanded", String(on));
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

/* ── место наблюдения ──
   На телефоне спрашиваем координаты сразу при открытии: смысл карты в том,
   чтобы выйти и увидеть своё небо, а не московское.
   Геолокация требует защищённого контекста: по file:// браузеры её не дают,
   поэтому такой случай распознаём отдельно и говорим прямо. */
let located=false;
function useHere(auto){
  if (!navigator.geolocation){
    if (!auto) note("Геолокация в этом браузере недоступна");
    return;
  }
  if (typeof isSecureContext !== "undefined" && !isSecureContext){
    note(auto ? "Место по умолчанию: геолокация работает только по https"
              : "Геолокация требует https — по file:// браузер её не даёт", 6000);
    return;
  }
  if (auto) note("Определяю место…", 0);
  navigator.geolocation.getCurrentPosition(pos=>{
    cam.lat = pos.coords.latitude;
    cam.longitudeEastDeg = pos.coords.longitude;
    setPlaceLabel(cam.lat, pos.coords.longitude);
    located = true;
    note(`Небо для ${cam.lat.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°`);
    draw();
  }, err=>{
    const why = err.code===1 ? "Доступ к месту не разрешён"
              : err.code===2 ? "Место определить не удалось"
              : "Определение места заняло слишком долго";
    note(`${why} — показываю небо для точки из панели`, 5000);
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
      else Promise.resolve(req.call(de)).catch(()=> note("Полный экран не разрешён", 3000));
    };
    top.addEventListener("click", toggleFs);
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);
  }
}

/* ── навести телефон на небо ── */
const tiltBtn=document.getElementById("tilt");
let tiltOn=false;
let датчикОтвечал=false, датчикБезНаправления=false, ждёмДатчик=0;
function orient(e){
  /* Событие пришло, а направления в нём нет — это отдельный случай: на
     части телефонов датчик есть, но компас не откалиброван или закрыт, и
     alpha приходит пустым. Молчать об этом нельзя: человек держит телефон
     к небу и не понимает, почему карта не слушается. */
  if (e.alpha==null && e.webkitCompassHeading==null){ датчикБезНаправления=true; return; }
  датчикОтвечал=true;
  // компас и cam.azimuthNorthDeg — оба от севера; наклон -> высота
  const azNorth = (e.webkitCompassHeading!=null) ? e.webkitCompassHeading : (360-e.alpha);
  cam.azimuthNorthDeg  = norm360(azNorth);
  cam.altitudeDeg = clamp(90-Math.abs(e.beta||0), cam.dome?0:-20, 90);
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
  безнаправления: { ru: "Телефон сообщает наклон, но не сторону света: компас не "
                      + "откалиброван. Поводи телефоном восьмёркой и попробуй снова",
                    en: "The phone reports tilt but no heading: the compass is not "
                      + "calibrated. Wave the phone in a figure eight and try again" },
};
/* Ждём ответа датчика столько: два прогона по 60 кадров. Меньше — и мы
   успеем соврать раньше, чем телефон ответит; больше — человек уже
   опустил телефон. */
const ЖДЁМ_ДАТЧИК_МС = 2000;
function syncTilt(){
  const подпись = tr(tiltOn ? ТЕКСТЫ_НАКЛОНА.отпустить : ТЕКСТЫ_НАКЛОНА.включить);
  tiltBtn.setAttribute("aria-label", подпись);
  tiltBtn.title = подпись;
  tiltBtn.classList.toggle("on", tiltOn);
}
if (window.DeviceOrientationEvent && matchMedia("(pointer:coarse)").matches){
  tiltBtn.hidden = false;
  приПереводе(syncTilt);
  tiltBtn.addEventListener("click", async ()=>{
    if (tiltOn){
      removeEventListener("deviceorientation",orient);
      tiltOn=false; syncTilt(); return;
    }
    try{
      if (typeof DeviceOrientationEvent.requestPermission==="function"){
        const r=await DeviceOrientationEvent.requestPermission();
        if (r!=="granted"){ note(tr(ТЕКСТЫ_НАКЛОНА.нельзя), 4000); return; }
      }
      addEventListener("deviceorientation",orient);
      tiltOn=true; syncTilt();
      /* Молчание — самый частый и самый непонятный отказ: разрешение
         никто не спрашивал, значок горит, а небо не двигается. Ждём
         ответа и, если его нет, честно гасим и говорим, почему. */
      датчикОтвечал=false; датчикБезНаправления=false;
      clearTimeout(ждёмДатчик);
      ждёмДатчик=setTimeout(()=>{
        if (!tiltOn || датчикОтвечал) return;
        removeEventListener("deviceorientation",orient);
        tiltOn=false; syncTilt();
        note(tr(датчикБезНаправления ? ТЕКСТЫ_НАКЛОНА.безнаправления
                                     : ТЕКСТЫ_НАКЛОНА.молчит), 7000);
      }, ЖДЁМ_ДАТЧИК_МС);
    }catch(err){ note(tr(ТЕКСТЫ_НАКЛОНА.нет), 4000); }
  });
}

