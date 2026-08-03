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
    const a1 = planetPos(P, d).ra, a2 = planetPos(P, d+1).ra;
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

/* Найти срок явления по его правилу. Ничего не меняет — только считает. */
function eventDate(ev, from = cam.date){
  if (ev.find.kind === "now") return { when: new Date(from), станция: new Date(from) };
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
    withDate(new Date(d0.getTime() + m*60000), (t)=>{
      const h = horizontal(ra, dec, now);
      const S = sunSeen(julianDay(t));
      const sh = horizontal(S.ra, S.dec, true);
      if (!лучшийЛюбой || h.alt > лучшийЛюбой.alt) лучшийЛюбой = { alt: h.alt, t };
      if ((!ночь || sh.alt < -6) && (!лучший || h.alt > лучший.alt)) лучший = { alt: h.alt, t };
    });
  }
  return лучший || лучшийЛюбой;
}

/* Посчитать что-то на заданный момент, не сдвигая карту. Горизонтальные
   координаты считает единственный счёт — _horizComp через view, и вид
   обязан быть настроен на нужную дату. Раньше bestHour крутил cam.date и
   updateView() сам, а восстанавливал только дату: view оставался от
   последней пробы, 23:45 чужого дня, и жил так до чьего-нибудь updateView.
   Восстанавливаем оба — и дату, и вид. */
function withDate(d, fn){
  const было = cam.date;
  cam.date = d; updateView();
  try { return fn(d); }
  finally { cam.date = было; updateView(); }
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
  if (s.zoom) setZoom(s.zoom);
}

/* Ход. При выборке промежуток всё равно ставим: шаг задаёт выборка, но
   полоса хода на карте показывает именно промежуток — не поставишь, там
   останется прежний «1 ч», хотя время идёт сутками. Выборка строго после
   setSpan: он её сбрасывает. */
function applyRun(s){
  if (s.sample) setSpan(s.sample);
  else if (s.span) setSpan(s.span);
  playSample = s.sample || 0;                 // секунды, как span
}

/* Слои ставим ОТ ЧИСТОГО ЛИСТА: сперва гасим все до единого, потом
   включаем перечисленные в рецепте. Иначе рецепт обязан помнить каждый
   слой поимённо — и однажды забудет: в аналемме забылись метеорные
   потоки, и их радианты размазало следом по всему небу. Новый слой
   тоже будет погашен, а не всплывёт в чужом рецепте. Кнопки обязаны
   показать правду (syncToggles), а рисунок — начаться заново
   (clearOnce): без этого на холсте оставалось всё, что было до нажатия,
   и казалось, будто слои не гаснут. */
function applyLayers(s){
  if (s.layers){
    for (const k of LAYER_KEYS) opt[k] = false;
    for (const k in s.layers) opt[k] = s.layers[k];
  }
  if (s.trail !== undefined) opt.trail = s.trail;
  if (s.day   !== undefined) opt.day   = s.day;
  syncToggles();
  clearOnce = true;
  syncLayersN();
}

/* Взгляд рецепта: прямое задание высоты и азимута. Одно место на обе
   ветки — раньше эти четыре строки жили дословным дублем. */
function applyGaze(s){
  if (s.alt !== undefined) cam.alt = clamp(s.alt, cam.dome?0:-20, 90);
  if (s.az  !== undefined) cam.az  = norm360(s.az);
  syncAim();
}

/* Показать явление: поставить время, рамку, ход, слои и навестись. */
function showEvent(ev){
  const срок = eventDate(ev);
  if (!срок){ note(`«${ev.name}»: срок не найден`, 3000); return null; }
  const s = ev.set;
  cam.date = срок.when;
  applyFrame(s);
  applyRun(s);
  applyLayers(s);
  updateView(); updateSky();
  /* Час и взгляд. Наводимся на само тело: где оно окажется, зависит от
     даты и часа, поэтому сперва время, потом наведение. */
  const цель = SEARCH_INDEX.find(e => e.name === (ev.find.planet||""));
  let низко = false;
  if (цель){
    const c = resolve(цель);
    const час = bestHour(c.ra, c.dec, cam.date, c.now, ev.find.planet !== "Солнце");
    if (час){ cam.date = час.t; updateView(); updateSky(); низко = час.alt < 10; }
    /* Наведение на тело — не всегда то, что нужно. Когда рецепт задаёт
       свой взгляд (весь круг неба, север внизу), наведение перебило бы
       его и петля ушла бы из кадра; метка на теле остаётся. */
    if (s.aim === false){ applyGaze(s); target = цель; syncAim(); }
    else aimAt(цель);
  } else applyGaze(s);
  /* Отметка эпохи — и сразу сравнение: показ ставит сцену целиком, а не
     оставляет полдела. Прежде отметка была молчаливой (только cmpDate),
     и «Пуск» перетирал её при выключенном сравнении — начало петли
     терялось, стоило сдвинуть дату. Явную отметку пуск не трогает. */
  if (s.mark) markEpoch(true);
  updateSky(); draw();
  /* Станция — слово попятного движения; явлению «от сегодня» оно чужое:
     прежде аналемма писала «Станция <сегодня>» — бессмыслицу. */
  const хвост = ev.find.kind === "retrograde"
    ? ` Станция ${срок.станция.toLocaleDateString("ru-RU")}.` : "";
  note(`${ev.name}: ${ev.hint||""}${хвост}`
     + (низко ? " Тело низко над горизонтом — в эти дни иначе не выходит." : ""), 5000);
  return срок;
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
