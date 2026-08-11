/* ══════════════════════════════════════════════════════════════════
   Ось времени внизу экрана (проба TIME-NAV)

   Управление временем было разбросано: ползунок суток вверху, поле в
   панели, «Пуск» со своим промежутком. Здесь проверяется другая мысль:
   время — самостоятельная ось внизу, под большим пальцем, и работает
   она всегда, идёт ход или нет.

   Две величины, которые НЕЛЬЗЯ смешивать:

     окно навигации  — сколько времени видно на оси (сутки, год, тысяча
                       лет). Это про рассматривание.
     скорость хода   — сколько времени проходит за секунду показа. Это
                       про движение.

   Окно тысяча лет со скоростью десять лет в секунду — законное
   сочетание, и ни одна из величин не выводится из другой.

   Настоящее время карты по-прежнему одно — cam.date. Второго счётчика
   тут нет: и рука, и ход двигают тот же самый миг.

   Страницы. Ползунок живёт внутри окна, у которого стабильные границы:
   сутки — от местной полуночи до следующей, месяц — от первого числа,
   век — от круглого года. Правило одно и наименьшее: единица времени
   считается от своего начала отсчёта, а окно из N единиц прижимается к
   кратному N. Поэтому тысячелетия идут 1000–2000, 2000–3000, а пятьсот
   лет — 1500–2000, 2000–2500, а не «пятьсот лет вокруг сегодня».

   Границы считаются в ЧАСАХ ПОКАЗА (SCENE-0.1): сутки наблюдателя, а не
   гринвичские. Астрономия по-прежнему видит только абсолютный миг. */

/* Масштаб хода — он же окно ручной оси. Одно слово говорит, в каком
   масштабе времени человек сейчас живёт: час — смотрю, как поворачивается
   небо; сутки — те же сутки быстрее; месяц — звёзды становятся фоном, а
   Луна и планеты живут на нём; год — сижу и смотрю на Солнечную систему.

   Ход при этом не идёт «из точки в точку»: он идёт, пока не остановят.
   Выбранный промежуток проходит за двадцать секунд показа — это число
   проверено глазами и потому оставлено как было. */
const NAV_PRESETS = [
  { label: "час",   value: 1, unit: "hour",  spanSec: 3600 },
  { label: "сутки", value: 1, unit: "day",   spanSec: 86400 },
  { label: "месяц", value: 1, unit: "month", spanSec: 2629800 },
  { label: "год",   value: 1, unit: "year",  spanSec: 31557600 },
  /* Два шага, которые показывают одно и то же с двух сторон: снимок раз
     в сутки, но сутки разные.

       звёздные   — оборот Земли относительно звёзд, 23ч56м04с. Звёзды
                    стоят как вкопанные, а Солнце каждый снимок уползает
                    на четыре минуты вперёд по часам;
       солнечные  — ровно 24 часа. Теперь наоборот: Солнце стоит на месте
                    в тот же час, а звёзды каждый снимок сдвигаются на
                    те же четыре минуты.

     Из этой пары и видно, почему звёздные сутки короче: за сутки Земля
     успевает и повернуться, и заметно сдвинуться по орбите. */
  /* Короткие имена: на оси место дорого, а «звёздные сутки» рядом с
     «сутки» ещё и путались — обе показывались одинаково. */
  { label: "з.сутки", full: "звёздные сутки", value: 1, unit: "day",
    spanSec: 86400, sample: SID_DAY/1000 },
  { label: "с.сутки", full: "солнечные сутки", value: 1, unit: "day",
    spanSec: 86400, sample: 86400 },
];

/* Шаг эпохи — не показ движения, а переход в небо другого времени.
   Ни хода, ни промежуточных кадров: один шаг — один точный кадр. */
const EPOCH_STEPS = [["10 лет", 10], ["100 лет", 100],
                     ["1000 лет", 1000], ["10 000 лет", 10000]];
/* Скорости хода — те же, что были в панели: за экранную секунду проходит
   названный промежуток. Величина эта своя и с окном оси не связана. */
/* Автопоказ: что пройти и за сколько показать. Обе величины —
   пользовательские и по смыслу; скорость из них вычисляется и наружу не
   выходит. Шага вычисления в этом списке нет и быть не может. */
const NAV_RANGES = [["сутки", 86400], ["месяц", 2629800], ["год", 31557600],
                    ["10 лет", 10*31557600], ["100 лет", 100*31557600],
                    ["1000 лет", 1000*31557600], ["10 000 лет", 10000*31557600]];
const NAV_SHOWS  = [["10 с", 10], ["30 с", 30], ["1 мин", 60], ["5 мин", 300]];

/* Масштаб хода: одна дверь на две величины — скорость непрерывного хода
   и окно ручной оси. Промежуток проходит за двадцать секунд показа. */
function setWatchScale(п){
  setSpan(п.spanSec);                 // он же снимает прежнюю выборку
  if (п.sample) state.playback.sampleStepSec = п.sample;
  state.time.watchScale = п.label;    // подпись говорит выбранное, а не выведенное
  setNavSpan({ value: п.value, unit: п.unit });
  syncNav();
  return п;
}

/* Шаг эпохи и сам переход. Ход не запускается: один точный кадр другой
   эпохи, а прежний миг отмечается для сравнения — тем же «Отметить», что
   и всегда, а не новым механизмом. */
function setEpochStep(лет){
  state.time.epochStepYears = Math.max(1, Math.round(лет));
  syncNav();
  return state.time.epochStepYears;
}
/* Приведение двух снимков к одной системе сравнения. Прибавь к мигу
   ровно сто календарных лет — и Земля окажется повёрнутой чуть иначе:
   всё небо прыгнет разом, и за этим общим сдвигом пропадёт то, ради чего
   сравнение и затевалось. Поэтому второй снимок сдвигается на неполные
   сутки так, чтобы местное звёздное время совпало с первым: наблюдатель,
   камера и поле те же, а эпоха другая.

   Это НЕ выборка для анимации: приведение делается один раз, для пары
   кадров компаратора. Сдвиг не больше половины звёздных суток — берём
   ближайшую сторону. */
function привестиКФазе(миг, образец){
  const час = (t) => ((lst(new Date(t), -state.observer.longitudeEastDeg) % 24) + 24) % 24;
  let δ = час(образец) - час(миг);
  while (δ > 12) δ -= 24;
  while (δ < -12) δ += 24;
  const оборот = state.observer.rotationPeriodMs || 86164090.5;
  return миг + δ*(оборот/24);
}

function stepEpoch(dir){
  stopPlay();
  stopBlink();
  const было = new Date(cam.date);
  markEpoch(true);                          // прежняя эпоха становится образцом
  const d = new Date(cam.date);
  d.setUTCFullYear(d.getUTCFullYear() + dir*state.time.epochStepYears);
  cam.date = new Date(Math.round(привестиКФазе(d.getTime(), было.getTime())));
  syncTimeInputs();
  renderNow();
  note(`Сравнение: ${было.getUTCFullYear()} → ${cam.date.getUTCFullYear()}. `
     + `Нажми ⇄, чтобы мигать между ними`, 4500);
  return cam.date;
}

/* ── Блинк-компаратор ─────────────────────────────────────────────────
   Прибор, которым нашли Плутон: две эпохи показываются в одном поле
   зрения попеременно, раз в семь десятых секунды. Что сдвинулось —
   прыгает и само бросается в глаза; что стоит — стоит. Искать глазом
   ничего не надо, и в этом всё дело.

   Отметку берём ту же, что у «Сравнить»: другого механизма заводить
   незачем. Наложение на время мигания гасим — две картинки разом
   читаются хуже, чем две по очереди. */
const БЛИНК_МС = 700;

/* ── Совмещение пластинок ─────────────────────────────────────────────
   На компараторе две пластинки сперва СОВМЕЩАЛИ по звёздному полю и
   только потом мигали: иначе прыгало всё сразу и высматривать было
   нечего. У нас та же беда, только причина своя: между эпохами работает
   прецессия, ось Земли поворачивается, и за тысячу лет всё небо
   съезжает примерно на четырнадцать градусов. Никакое приведение по
   времени этого не снимает — звёздное время само отсчитывается от
   движущейся точки равноденствия.

   Пластинка здесь — камера. Совмещаем так же, как рукой: берём опорную
   точку поля и наводим камеру второй эпохи туда же. Опорную берём по
   КАТАЛОЖНОМУ месту, без собственного движения: совмещаем поле, а не
   бегущую звезду, иначе она встанет, а весь фон поедет.

   Плата названа вслух: мы смотрим в системе звёзд, а не горизонта.
   Значит горизонт, стороны света и Солнце на второй пластинке уедут — и
   это правда прибора, а не сбой. */
function опорнаяТочка(){
  /* Ярчайшая звезда ближе к середине поля: её и держим на месте. */
  const f = frame, цx = f.viewport.width/2, цy = f.viewport.height/2;
  let лучшая = null, лучше = Infinity;
  const p = {x:0,y:0};
  for (let i = 0; i < STARS.n; i++){
    if (STARS.mag[i] > 4.0) continue;
    const v = f.xf.j2000ToCamera(STARS.ra[i], STARS.dec[i]);
    if (v.alt < 0 || v.y <= f.xf.cut) continue;
    f.xf.project(v, p);
    /* Только то, что ДЕЙСТВИТЕЛЬНО в поле: иначе опорой становится
       звезда за краем кадра, и совмещать будет не по чему. */
    if (p.x < 0 || p.x > f.viewport.width || p.y < 0 || p.y > f.viewport.height) continue;
    const d = Math.hypot(p.x - цx, p.y - цy) + STARS.mag[i]*f.xf.px(6, 0);
    if (d < лучше){ лучше = d; лучшая = { ra: STARS.ra[i], dec: STARS.dec[i] }; }
  }
  return лучшая;
}
function совмещение(a, b){
  const о = опорнаяТочка();
  if (!о) return { az: 0, alt: 0, опора: null };
  const где = (мс) => {
    const ctx = deriveSkyContext(new Date(мс), state.observer);
    return horizontalIn(ctx, о.ra, о.dec, false);
  };
  const A = где(a), B = где(b);
  /* Сдвиг пластинки: на сколько довернуть камеру во второй эпохе, чтобы
     опорная точка вернулась на своё место в поле. */
  let daz = B.az - A.az;
  while (daz > 180) daz -= 360;
  while (daz < -180) daz += 360;
  /* Азимут — угол по кругу высоты: у опоры и у центра поля круги разного
     радиуса, и один и тот же сдвиг на небе стоит разного числа градусов
     азимута. Приводим к высоте камеры, иначе поле садится с промахом. */
  const cosО = Math.max(0.05, Math.cos(((A.alt + B.alt)/2)*D2R));
  const cosК = Math.max(0.05, Math.cos(cam.altitudeDeg*D2R));
  return { az: daz*cosО/cosК, alt: B.alt - A.alt, опора: о };
}

function startBlink(){
  if (state.time.blink) return state.time.blink;
  stopPlay();
  const b = cam.date.getTime();
  const a = (cmpDate ? cmpDate.getTime() : null);
  if (a === null || a === b){
    note("Сначала отметьте вторую эпоху: «Отметить» или шаг эпохи «+»", 4000);
    return null;
  }
  const св = совмещение(a, b);
  state.time.blink = { a, b, показан: "b", сменёно: null, наложение: opt.cmp,
                       обстановка: блинкОбстановка(),
                       сдвиг: св, камера: { az: cam.azimuthNorthDeg, alt: cam.altitudeDeg } };
  opt.cmp = false;                       // одно из двух: либо мигание, либо наложение
  /* Первым показываем ту сторону, на которой стоим, — и уже совмещённой. */
  поставитьПластинку("b");
  note(`Мигаю: ${new Date(a).getUTCFullYear()} ⇄ ${new Date(b).getUTCFullYear()}. `
     + `Поле совмещено по звёздам: что сдвинулось — прыгает. `
     + `Горизонт и Солнце при этом уезжают — так и надо`, 6000);
  blinkRaf = requestAnimationFrame(blinkStep);
  syncNav();
  return state.time.blink;
}
function stopBlink(){
  const м = state.time.blink;
  if (!м) return;
  if (blinkRaf) cancelAnimationFrame(blinkRaf);
  blinkRaf = 0;
  state.time.blink = null;
  /* Камера возвращается туда, где стояла до совмещения. */
  cam.azimuthNorthDeg = м.камера.az; cam.altitudeDeg = м.камера.alt;
  opt.cmp = м.наложение;                 // как было до мигания
  cam.date = new Date(м.b);              // возвращаемся в ту эпоху, откуда начали
  syncTimeInputs();
  renderNow();
  syncNav();
}
/* Показать одну из пластинок: миг её эпохи и её же доворот камеры.
   Обстановку после этого пересчитываем — иначе сторож «камеру трогали»
   примет наш собственный доворот за руку человека и погасит прибор. */
function поставитьПластинку(какая){
  const м = state.time.blink;
  if (!м) return;
  м.показан = какая;
  cam.date = new Date(какая === "b" ? м.b : м.a);
  /* Камера идёт ЗА опорной точкой: сместилась она — на столько же
     доворачиваем и пластинку, тогда поле садится на прежнее место. */
  cam.azimuthNorthDeg = norm360(м.камера.az + (какая === "b" ? м.сдвиг.az : 0));
  cam.altitudeDeg = clamp(м.камера.alt + (какая === "b" ? м.сдвиг.alt : 0), -90, 90);
  м.обстановка = блинкОбстановка();
  syncTimeInputs();
  renderNow();
}

let blinkRaf = 0;
/* Выходов из мигания должно быть много, а не один: человек не обязан
   помнить, какой кнопкой он его завёл. Гасят рука на оси, пуск хода,
   смена наблюдения, Esc и тап по небу. */
addEventListener("keydown", (e)=>{ if (e.key === "Escape") stopBlink(); });
/* Снимок того, что обязано быть у обоих кадров одинаковым. Сменилось —
   сравнивать больше нечего: прибор гаснет, и отметка сбрасывается, чтобы
   никто не сравнивал два разных наблюдения. */
function блинкОбстановка(){
  return [state.observer.body, state.observer.latitudeDeg, state.observer.longitudeEastDeg,
          cam.dome, Math.round(cam.altitudeDeg*10), Math.round(cam.azimuthNorthDeg*10),
          Math.round(cam.fov*10), Math.round(cam.zoom*1000)].join("|");
}
function blinkStep(ts){
  const м = state.time.blink;
  if (!м) return;
  if (м.обстановка !== блинкОбстановка()){ stopBlink(); return; }
  if (м.сменёно === null) м.сменёно = ts;
  if (ts - м.сменёно >= БЛИНК_МС){
    м.сменёно = ts;
    поставитьПластинку(м.показан === "b" ? "a" : "b");
  }
  blinkRaf = requestAnimationFrame(blinkStep);
}

/* ── Шаг времени ──────────────────────────────────────────────────────
   Одна величина вместо трёх прежних понятий (ход, шаг, эпоха): сколько
   времени прибавляет «›» и отнимает «‹».

   Календарная арифметика, а не секунды. Месяц и год не имеют постоянной
   длины, и «10 августа + 1 месяц» — это 10 сентября, а не плюс 2 629 800
   секунд; чем дальше эпоха, тем сильнее соврали бы секунды.

   Правило на спорных датах названо вслух: нет такого числа в новом
   месяце — берём последнее существующее.

     29.02.2024 + 1 год  → 28.02.2025
     31.01       + 1 мес → 28 или 29 февраля

   Звёздные сутки — особая астрономическая единица, оборот относительно
   звёзд (23ч56м04с), а не календарная величина. Месяц при этом остаётся
   календарным: синодический — отдельная единица, и заводить её сейчас
   незачем. */
const SID_DAY_МС = 86164090.5;

function шагПусто(ш){
  return !(ш.years || ш.months || ш.days || ш.hours || ш.minutes || ш.seconds || ш.sidereal);
}
function днейВМесяце(год, мес){
  if (мес === 1) return ((год%4 === 0 && год%100 !== 0) || год%400 === 0) ? 29 : 28;
  return [31,28,31,30,31,30,31,31,30,31,30,31][мес];
}
function сдвинутьНаШаг(миг, ш, знак){
  const з = знак < 0 ? -1 : 1;
  let t = +миг;
  if (ш.years || ш.months){
    const п = показания(new Date(t));
    let год = п.y + з*(ш.years || 0);
    let мес = п.mo + з*(ш.months || 0);
    год += Math.floor(мес/12); мес = ((мес%12) + 12)%12;
    t = +сДатой(new Date(t), год, мес, Math.min(п.dd, днейВМесяце(год, мес)));
  }
  t += з*((ш.days || 0)*86400000 + (ш.hours || 0)*3600000
        + (ш.minutes || 0)*60000 + (ш.seconds || 0)*1000
        + (ш.sidereal || 0)*SID_DAY_МС);
  return new Date(Math.round(t));
}
/* Шаг словами: «1 год», «2 г 3 мес», «з.сутки». */
function шагПодпись(ш){
  const части = [];
  if (ш.years)    части.push(`${ш.years} г`);
  if (ш.months)   части.push(`${ш.months} мес`);
  if (ш.days)     части.push(`${ш.days} сут`);
  if (ш.hours)    части.push(`${ш.hours} ч`);
  if (ш.minutes)  части.push(`${ш.minutes} мин`);
  if (ш.seconds)  части.push(`${ш.seconds} с`);
  if (ш.sidereal) части.push(ш.sidereal === 1 ? "з.сутки" : `${ш.sidereal} з.сут`);
  return части.join(" ") || "—";
}
function setTimeStep(ш){
  state.time.step = { years: 0, months: 0, days: 0, hours: 0, minutes: 0,
                      seconds: 0, sidereal: 0, ...ш };
  syncNav();
  return state.time.step;
}
function stepTime(знак){
  if (шагПусто(state.time.step)) return cam.date;
  stopPlay(); stopBlink();
  cam.date = сдвинутьНаШаг(cam.date, state.time.step, знак);
  syncTimeInputs();
  renderNow();
  return cam.date;
}

/* Оставлено от опыта с планом «пройти столько-то за столько-то». Сам путь
   в приборе больше не используется: показывать движение и показывать
   другую эпоху — разные дела, и объединять их одним проигрывателем
   оказалось неверно. Функция цела для стендов и для будущего разбора. */
function setPlayPlan(rangeSec, screenSec){
  const пл = state.playback.plan || { rangeSec: 100*31557600, screenSec: 30 };
  state.playback.plan = { rangeSec: rangeSec || пл.rangeSec,
                          screenSec: screenSec || пл.screenSec };
  /* План меняли на ходу — идём заново с новым планом: доля пути считается
     от начала, и смешивать два плана в одном пути нельзя. */
  if (state.playback.running){ stopPlay(); startPlay(); }
  syncNav();
  return state.playback.plan;
}

/* Что сказать про автопоказ словами: «100 лет за 30 с». */
function планПодпись(пл){
  if (!пл) return "";
  const что = (NAV_RANGES.find(([, с]) => с === пл.rangeSec) || [])[0]
            || `${+(пл.rangeSec/31557600).toFixed(2)} лет`;
  const за  = (NAV_SHOWS.find(([, с]) => с === пл.screenSec) || [])[0]
            || `${пл.screenSec} с`;
  return `${что} за ${за}`;
}

/* Своё окно нормализуется: календарные меры считаются целыми, иначе
   «полтора месяца» пришлось бы делить календарь пополам — арифметики
   дробного календаря мы не заводим. Дробное в мелких мерах законно и
   переводится в часы. Предел — сто тысяч лет: дальше Date врёт. */
function normalizeNavSpan(п){
  if (!п) return null;
  let { value, unit } = п;
  if (["month","year","day"].includes(unit)){
    if (!Number.isInteger(value)){
      const часы = value * { day: 24, month: 24*30, year: 24*365 }[unit];
      if (unit === "day"){ value = Math.round(часы); unit = "hour"; }
      else value = Math.max(1, Math.round(value));
    }
  }
  if (value <= 0) return null;
  const сек = value * { second:1, minute:60, hour:3600, day:86400,
                        month:2629800, year:31557600 }[unit];
  if (!(сек >= 60 && сек <= 31557600*100000)) return null;
  return { value, unit };
}

const NAV_UNIT_MS = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };

function navSpan(){ return state.time.navSpan; }

/* ── Нижняя область: один источник геометрии ──────────────────────────
   Ось стоит внизу и отъедает свою полосу. Кто ещё живёт внизу — карточка
   исследования, подсказка, а вернётся азимут, — обязан считать своё
   место от ТОЙ ЖЕ величины, иначе один орган накроет другой. Поэтому
   высота меряется здесь один раз, отдаётся раскладке холста (insetsFor
   в resize) и объявляется стилям как --dock-h. */
function dockHeightPx(){
  const п = document.getElementById("timedock");
  return (п && !п.hidden && п.offsetHeight) ? п.offsetHeight : 0;
}
/* Высота полосы становится известна ПОСЛЕ первого показа: до него полоса
   спрятана и меряется нулём. Раскладка холста считается в resize, и, не
   пересчитав её при появлении полосы, мы оставляли горизонт со сторонами
   света под ней — ровно то, что и вышло на телефоне: линия горизонта
   есть, а «С», «Ю», «В», «З» не видно. Поэтому при ЛЮБОМ изменении
   высоты полосы раскладка пересчитывается заново. Условие обязательно:
   без него resize звал бы отрисовку, отрисовка — эту проверку, и кадр
   считался бы без конца. */
let ростПолосы = null;
function publishDockHeight(){
  const h = dockHeightPx();
  const el = document.documentElement;
  if (el && el.style && el.style.setProperty)
    el.style.setProperty("--dock-h", h + "px");
  if (h !== ростПолосы){
    ростПолосы = h;
    /* Только пересчёт раскладки, без отрисовки: нас зовут ИЗ кадра, и
       рисовать отсюда значило бы рисовать внутри рисования — кадр,
       начатый первым, опубликовался бы последним и со старыми отступами.
       Новые отступы достаются следующему кадру.

       До первой раскладки не лезем вовсе: при загрузке полоса меряется
       раньше, чем известны размеры окна, и считать было бы не от чего. */
    if (inputViewport.cssH > 0) relayout();
  }
}

/* Календарные границы. Часы бывают двух родов, и путать их нельзя:

     часы сцены (z задан)  — постоянный сдвиг от UTC, нарочно без
                             перевода часов: сцена хранит то, чем
                             пользовался автор, и её сутки ровно 24 часа;
     часы устройства       — гражданский календарь браузера, который сам
                             знает перевод стрелок. В ночь перевода
                             местные сутки длятся 23 или 25 часов, и
                             постоянный сдвиг соврал бы на час.

   Поэтому границы строятся двумя путями, а не одним. Год и месяц у Date
   ставятся явно: двузначный год иначе уезжает в девятнадцатый век. */
function фиксированныйСдвиг(){
  const z = state.time.displayOffsetMin;
  return (z === null || z === undefined) ? null : z*60000;
}
function началоДатыПоказа(y, mo, dd){
  const сдвиг = фиксированныйСдвиг();
  if (сдвиг === null){                       // часы устройства: местный календарь
    const d = new Date(2000, 0, 1, 0, 0, 0, 0);
    d.setFullYear(y, mo, dd);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  const d = new Date(0);
  d.setUTCFullYear(y, mo, dd);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - сдвиг;
}

function navPage(instant, span){
  const s = span || navSpan();
  const t = +instant;
  const п = показания(new Date(t));
  if (s.unit === "month"){
    const N = Math.max(1, Math.round(s.value));
    const мес = п.y*12 + п.mo;
    const блок = Math.floor(мес/N)*N;
    return { start: началоДатыПоказа(Math.floor(блок/12), блок%12, 1),
             end:   началоДатыПоказа(Math.floor((блок + N)/12), (блок + N)%12, 1) };
  }
  if (s.unit === "year"){
    const N = Math.max(1, Math.round(s.value));
    const блок = Math.floor(п.y/N)*N;
    return { start: началоДатыПоказа(блок, 0, 1),
             end:   началоДатыПоказа(блок + N, 0, 1) };
  }
  const L = Math.round(s.value * NAV_UNIT_MS[s.unit]);
  if (s.unit === "day"){
    /* Суточные окна прижимаются к суткам показа, а конец считается
       СЛЕДУЮЩЕЙ полуночью календаря, а не прибавлением 24 часов: в ночь
       перевода стрелок сутки длятся 23 или 25 часов. */
    const N = Math.max(1, Math.round(s.value));
    const сдвиг = фиксированныйСдвиг();
    const z = (мс) => сдвиг === null ? -new Date(мс).getTimezoneOffset()*60000 : сдвиг;
    const сутки = Math.floor((t + z(t))/86400000);
    const первое = Math.floor(сутки/N)*N;
    const полдень = первое*86400000 + 43200000;
    const якорь = показания(new Date(полдень - z(полдень)));
    return { start: началоДатыПоказа(якорь.y, якорь.mo, якорь.dd),
             end:   началоДатыПоказа(якорь.y, якорь.mo, якорь.dd + N) };
  }
  /* Меньше суток: от местной полуночи целыми окнами. Последнее окно
     суток может перешагнуть полночь, если сутки на него не делятся —
     это честнее, чем обрезать окно вдвое. */
  const полночь = началоДатыПоказа(п.y, п.mo, п.dd);
  const k = Math.floor((t - полночь)/L);
  const start = полночь + k*L;
  return { start, end: start + L };
}

/* Положение мига внутри страницы, 0…1. */
function navPosition(instant, span){
  const p = navPage(instant, span);
  return (instant - p.start)/(p.end - p.start);
}

/* Ручное движение. Доля считается от страницы, ЗАФИКСИРОВАННОЙ на время
   жеста, а не от нынешней: страница вычисляется из мига, и, пересчитывая
   её на каждом движении пальца, мы бы после первого же перехода через
   край мерили следующий шаг от новой страницы — палец сдвинулся на
   минуту, а карта прыгала на сутки. Именно так и было в первой пробе.

   Поэтому при пересечении края страница пересаживается, а доля
   уменьшается на единицу — жест продолжается непрерывно, и лента
   ощущается лентой, хотя внутри это страницы.

   Рука останавливает ход: иначе миг тянут двое. */
let жест = null;                                  // {page} на время касания

function navGrab(){
  жест = { page: navPage(cam.date) };
  return жест.page;
}
function navRelease(){ жест = null; }

function navScrub(доля){
  stopBlink();                            // рука всегда главнее прибора
  const своя = жест || { page: navPage(cam.date) };
  let p = своя.page, д = доля;
  /* пересадка страницы: столько раз, сколько краёв перешли */
  for (let i = 0; i < 4096 && д > 1; i++){ p = navPage(new Date(p.end)); д -= 1; }
  for (let i = 0; i < 4096 && д < 0; i++){ p = navPage(new Date(p.start - 1)); д += 1; }
  /* Закреплённую страницу НЕ пересаживаем: доля жеста считается от места,
     где палец лёг, и от начала до конца жеста мерится одной и той же
     страницей. Пересади её здесь — и следующее движение отмерялось бы
     уже от новой, то есть после каждого края палец прыгал бы на целые
     сутки. Ровно это и было в первой пробе. */
  stopPlay();
  cam.date = new Date(Math.round(p.start + д*(p.end - p.start)));
  syncTimeInputs();
  renderNow();
  return cam.date;
}

/* Страница вперёд или назад: миг переносится на ту же долю в соседней. */
/* Шаг вместо хода. Смотреть можно не только пуском: «‹» и «›» двигают
   время ровно на то, что выбрано, — снимок за снимком, в своём темпе.
   Так и сравнивают: поставил, разглядел, шагнул.

   Когда выбраны звёздные или солнечные сутки, шаг равен ИМ, а не
   календарной странице: в этом вся разница между 23ч56м и 24 часами, и
   потерять её тут значило бы потерять смысл выбора. */
function navPageStep(dir){
  stopPlay();
  const выборка = state.playback.sampleStepSec;
  if (выборка){
    cam.date = new Date(cam.date.getTime() + dir*выборка*1000);
    syncTimeInputs();
    renderNow();
    return cam.date;
  }
  const p = navPage(cam.date);
  const доля = navPosition(cam.date, null);
  const край = dir > 0 ? p.end : p.start - 1;
  const соседняя = navPage(new Date(край));
  cam.date = new Date(Math.round(соседняя.start + доля*(соседняя.end - соседняя.start)));
  syncTimeInputs();
  renderNow();
  return cam.date;
}

/* Смена масштаба миг НЕ трогает: это временной зум, а не перемотка. */
function setNavSpan(span){
  state.time.navSpan = { value: span.value, unit: span.unit };
  syncNav();
  return state.time.navSpan;
}

/* Подпись окна: то же слово, каким его называют в списке. */
function navSpanLabel(span){
  const s = span || navSpan();
  /* Что выбрано, то и написано. Прежде подпись собиралась обратно из
     величины окна, и «звёздные сутки» показывались как «сутки»: окно у
     них одно, а шаг разный — по величине их не различить. */
  if (!span && state.time.watchScale){
    const выбрано = NAV_PRESETS.find(p => p.label === state.time.watchScale);
    if (выбрано) return выбрано.label;
  }
  const готовое = NAV_PRESETS.find(p => p.value === s.value && p.unit === s.unit);
  if (готовое) return готовое.label;
  const меры = { second: "с", minute: "мин", hour: "ч", day: "сут",
                 month: "мес", year: "лет" };
  return `${s.value} ${меры[s.unit]}`;
}

/* Подписи концов страницы — по её длине: у суток час, у века год. */
function navEdgeLabels(p, span){
  const s = span || navSpan();
  const крупно = s.unit === "year" || s.unit === "month" ||
                 (s.unit === "day" && s.value > 1);
  const конец = (мс) => {
    const ч = показания(new Date(мс));
    if (s.unit === "year" && s.value >= 10) return String(ч.y);
    if (крупно) return `${ч.dd}.${p2(ч.mo+1)}.${ч.y}`;
    return `${p2(ч.h)}:${p2(ч.mi)}`;
  };
  return [конец(p.start), конец(p.end)];
}

/* Как назвать шаг хода. Звёздные сутки — оборот ТЕЛА, на котором стоим,
   относительно звёзд; крупный квант — целое число таких оборотов, близкое
   к году. Сравниваем с запасом: величины считаны из периода вращения, а
   не прибиты числом. */
function шагХодаПодпись(мс){
  const оборот = state.observer.rotationPeriodMs || 86164090.5;
  const близко = (a, b) => Math.abs(a - b) < b*0.02;
  const лунный = state.observer.body === "moon";
  if (близко(мс, оборот)) return лунный ? "оборот Луны" : "звёздные сутки";
  const год = Math.max(1, Math.round(31558150000/оборот))*оборот;
  if (близко(мс, год)) return лунный ? "год лунных оборотов" : "366 звёздных суток";
  const сут = мс/86400000;
  return сут >= 1 ? `${+сут.toFixed(2)} сут` : `${Math.round(мс/60000)} мин`;
}

{
  const dock  = document.getElementById("timedock");
  const track = document.getElementById("navTrack");
  const thumb = document.getElementById("navThumb");
  const from  = document.getElementById("navFrom");
  const to    = document.getElementById("navTo");
  const here  = document.getElementById("navHere");
  const prev  = document.getElementById("navPrev");
  const next  = document.getElementById("navNext");
  const play  = document.getElementById("navPlay");
  const back  = document.getElementById("navBack");
  const pick  = document.getElementById("navSpan");
  const now   = document.getElementById("navSpanNow");
  const list  = document.getElementById("navSpanList");
  const шагЛинии = document.getElementById("navStep");
  const epick = document.getElementById("epochPick");
  const enow  = document.getElementById("epochNow");
  const elist = document.getElementById("epochList");
  const efree = document.getElementById("epochFree");
  const eback = document.getElementById("epochBack");
  const efwd  = document.getElementById("epochFwd");
  const eblink = document.getElementById("epochBlink");

  /* Масштаб хода — одним словом, и оно же задаёт окно ручной оси.
     Третьей независимой величины больше нет: выбрал «год» — и ход идёт
     годовым масштабом, и рукой ходишь по году. */
  for (const п of NAV_PRESETS){
    const b = document.createElement("button");
    b.className = "t"; b.id = "nav-" + п.unit + "-" + п.value;
    b.textContent = п.label;
    b.addEventListener("click", ()=>{ setWatchScale(п); pick.removeAttribute("open"); });
    list.appendChild(b);
  }
  /* Шаг эпохи. Хода тут нет вовсе: нажал — один точный переход, прежний
     миг остался отметкой, и «Сравнить» показывает разницу. Повторное
     нажатие делает следующий такой же шаг. */
  for (const [подпись, лет] of EPOCH_STEPS){
    const b = document.createElement("button");
    b.className = "t"; b.id = "epoch-" + лет;
    b.textContent = подпись;
    b.addEventListener("click", ()=>{ setEpochStep(лет); epick.removeAttribute("open"); });
    elist.appendChild(b);
  }
  efree.addEventListener("keydown", e => e.stopPropagation());
  efree.addEventListener("change", ()=>{
    const п = parseTimeSpan(efree.value);
    if (!п || п.unit !== "year"){
      if (efree.value.trim()) note("Шаг эпохи задаётся в годах: например, 5000 лет", 3000);
      return;
    }
    setEpochStep(Math.max(1, Math.round(п.value)));
    efree.value = "";
    epick.removeAttribute("open");
  });
  eback.addEventListener("click", ()=> stepEpoch(-1));
  efwd .addEventListener("click", ()=> stepEpoch(+1));
  eblink.addEventListener("click", ()=> state.time.blink ? stopBlink() : startBlink());

  /* Своя дорожка. Родной input[type=range] пересчитывает значение от
     положения пальца при каждом движении, поэтому пересадить страницу
     посреди жеста им нельзя — значение тут же вернётся. Здесь считается
     СМЕЩЕНИЕ пальца от места касания, и непрерывность держится сама. */
  let тянем = null;                       // {x0, доля0}
  const ширина = () => track.clientWidth || 1;
  const доляСобытия = (e) => {
    const r = track.getBoundingClientRect ? track.getBoundingClientRect() : { left: 0 };
    return (e.clientX - r.left)/ширина();
  };
  track.addEventListener("pointerdown", (e)=>{
    navGrab();
    тянем = { x0: e.clientX, доля0: navPosition(cam.date, null) };
    /* Касание мимо ручки — переход прямо туда: так тапом попадают в час,
       а не только тянут. */
    const д = доляСобытия(e);
    if (isFinite(д) && Math.abs(д - тянем.доля0) > 0.02){
      navScrub(д);
      тянем.доля0 = navPosition(cam.date, null);
    }
    if (track.setPointerCapture) track.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  track.addEventListener("pointermove", (e)=>{
    if (!тянем) return;
    navScrub(тянем.доля0 + (e.clientX - тянем.x0)/ширина());
    e.preventDefault();
  });
  const отпустить = ()=>{ тянем = null; navRelease(); syncNav(); };
  track.addEventListener("pointerup", отпустить);
  track.addEventListener("pointercancel", отпустить);
  /* С клавиатуры — тот же жест по одному шагу в сотую долю окна. */
  track.addEventListener("keydown", (e)=>{
    const шаг = e.key === "ArrowLeft" ? -0.01 : e.key === "ArrowRight" ? 0.01 : 0;
    if (!шаг) return;
    navGrab(); navScrub(navPosition(cam.date, null) + шаг); navRelease();
    e.preventDefault(); e.stopPropagation();
  });

  /* Что за шаг — той же карточкой, что и звёздное время: показание с
     объяснением, а не всплывающая строка. */
  /* Строка под осью — она же кнопка остановки: пока мигает, самое частое
     желание одно, и искать для него отдельный орган человек не должен.
     Так и вышло на телефоне: мигание нашли, а как выключить — нет. */
  шагЛинии.addEventListener("click", (e)=>{
    if (state.time.blink){ stopBlink(); e.stopPropagation(); return; }
    const r = шагЛинии.getBoundingClientRect ? шагЛинии.getBoundingClientRect() : {left:0, top:0};
    showInfoCard({ kind: "шаг хода", entityId: "quantum" }, r.left + 8, r.top - 8);
    e.stopPropagation();
  });
  prev.addEventListener("click", ()=> navPageStep(-1));
  next.addEventListener("click", ()=> navPageStep(+1));
  play.addEventListener("click", ()=>{
    if (state.playback.running && state.playback.direction > 0) return stopPlay();
    state.playback.direction = 1;
    if (!state.playback.running) startPlay(); else syncNav();
  });
  back.addEventListener("click", ()=>{
    if (state.playback.running && state.playback.direction < 0) return stopPlay();
    state.playback.direction = -1;
    if (!state.playback.running) startPlay(); else syncNav();
  });

  /* Окно оси и скорость хода независимы, и это правильно: рассматривать
     сутки, пока проходит век, — законное желание. Но если за экранную
     секунду проходит больше, чем видно на оси, ручка мечется от края к
     краю и не говорит ничего. Сказать об этом стоит один раз на каждую
     новую пару «окно и скорость», а не каждый кадр. */
  let сказаноПро = null;
  function проверитьСоразмерность(p){
    if (!state.playback.running) return;
    const страницаСек = (p.end - p.start)/1000;
    const ключ = `${state.playback.spanSec}|${Math.round(страницаСек)}`;
    if (ключ === сказаноПро) return;
    if (state.playback.spanSec > страницаСек/2){
      сказаноПро = ключ;
      note(`За секунду проходит больше, чем видно на оси (${navSpanLabel()}). `
         + `Возьми окно побольше — иначе ручка просто мечется.`, 5000);
    }
  }

  /* Ручка при быстром ходе. Квантованный шаг двигает миг рывками в
     несколько часов, и на суточной оси ручка от этого мельтешит: каждый
     кадр новое место, а смысла в мельтешении нет — положение внутри
     суток при таком ходе ничего не рассказывает. Поэтому в этом режиме
     ручка приглушается и переставляется редко, вчетверо реже кадра.

     Ось остаётся живой: тянуть её рукой можно всегда, а на паузе ручка
     немедленно встаёт на точный миг. Сам ШАГ ходу ради этого не меняем —
     подстраиваем показ, а не физику. */
  let ручкаОбновлена = 0;
  const РУЧКА_РЕДКО_МС = 250;

  syncNav = function(){
    const p = navPage(cam.date);
    проверитьСоразмерность(p);
    const доля = Math.max(0, Math.min(1, (cam.date - p.start)/(p.end - p.start)));
    /* Ручка перестаёт следить за мигом не только при квантованном ходе.
       Если за экранную секунду миг проходит больше, чем видно на оси, она
       всё равно мечется от края к краю и ничего не рассказывает: страница
       за страницей пролетают быстрее, чем глаз их читает. Считаем по
       делу, а не по режиму. */
    const скоростьМс = state.playback.plan
      ? (state.playback.plan.rangeSec/state.playback.plan.screenSec)*1000
      : playRate*1000;
    const быстрее = state.playback.running && скоростьМс > (p.end - p.start);
    const рывками = state.playback.running &&
                    (state.playback.quantumMs > 0 || быстрее);
    const теперь = Date.now();
    /* Положение ручки — через style.left строкой: setProperty есть не во
       всякой облегчённой среде, а свойство есть везде. */
    if (!рывками || теперь - ручкаОбновлена >= РУЧКА_РЕДКО_МС){
      ручкаОбновлена = теперь;
      thumb.style.left = (доля*100).toFixed(3) + "%";
    }
    /* Приглушённая ручка говорит: сейчас она не следит за мигом точно. */
    if (thumb.classList) thumb.classList.toggle("тихо", !!рывками);
    const [a, b] = navEdgeLabels(p);
    from.textContent = a; to.textContent = b;
    const ч = показания(cam.date);
    /* Дата теперь только здесь, и день недели тоже: в шапке её больше
       нет, а «воскресенье» отвечает на вопрос, которого числа не
       отвечают. */
    here.textContent = `${ч.dd} ${MONTHS_GEN[ч.mo]} ${ч.y}, ${WEEKDAYS[ч.wd]}`
                     + `  ·  ${p2(ч.h)}:${p2(ч.mi)}`;
    now.textContent = navSpanLabel();
    const пл = state.playback.plan;
    enow.textContent = state.time.epochStepYears >= 10000
      ? (state.time.epochStepYears/1000).toFixed(0) + " тыс. лет"
      : state.time.epochStepYears + " лет";
    play.textContent = (state.playback.running && state.playback.direction > 0) ? "\u275A\u275A" : "\u25B6";
    back.textContent = (state.playback.running && state.playback.direction < 0) ? "\u275A\u275A" : "\u25C0";
    /* Пока мигаем — говорим, между чем: иначе прыгающие звёзды выглядят
       поломкой, а не прибором. */
    const м = state.time.blink;
    шагЛинии.hidden = !м;
    if (м) шагЛинии.textContent = `мигаю ${new Date(м.a).getUTCFullYear()}`
      + ` ⇄ ${new Date(м.b).getUTCFullYear()} — нажми, чтобы остановить`;
    eblink.setAttribute("aria-pressed", String(!!м));
    dock.hidden = false;
    publishDockHeight();
  };
  syncNav();
}
