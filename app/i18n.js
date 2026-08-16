/* ══════════════════════════════════════════════════════════════════
   Язык: одна дверь

   Одно небо, два языка. Текст в дереве хранится не строкой, а парой:

     { ru: "Бетельгейзе", en: "Betelgeuse" }

   и наружу выдаётся ровно одной функцией tr(). Двух файлов на два
   языка не будет: они разошлись бы по составу, и однажды у одного
   явления оказалось бы на два шага больше, чем у другого.

   Что НЕ переводится никогда: имена и смысл астрономии — id описания,
   op условия, kind цели, name:"sun". Это не текст для человека, а ключи
   механизма; переведи их, и сломается не подпись, а поиск.

   Язык знает app/. Астрономия (lib/ и искатели) о нём не слышала — за
   этим следит сторож в tests/i18n.mjs той же формы, что и сторож
   гражданского времени.

   Отдельно: ГРАММАТИКА ВВОДА не язык интерфейса. «1y 2mo 3d» работает
   при русском интерфейсе, «3 дня 12 часов» — при английском. Язык
   меняет подсказки и примеры, но не то, что карта готова понять. */

const ЯЗЫКИ = ["ru", "en"];

/* Перевод значения. Строка остаётся строкой: не всякий текст в дереве
   уже переведён, и честный откат лучше пустого места. */
function tr(v){
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  const язык = state.ui.lang;
  if (v[язык] !== undefined) return v[язык];
  return v.ru !== undefined ? v.ru : "";
}

/* Кто перерисовывается при смене языка. Список нужен потому, что
   подписи расставлены по органам разом при загрузке: без него смена
   языка меняла бы только новые надписи, а старые оставались бы до
   следующего касания. */
const переводчики = [];
function приПереводе(f){ переводчики.push(f); f(); }

/* ── Переключатель языка ──────────────────────────────────────────────
   Живёт на экране, в правом столбике, а не в панели: язык переключают не
   от нужды, а чтобы показать карту кому-то рядом, и ради двух букв
   открывать меню незачем.

   Показания и действие — одной кнопкой: нынешний язык ярче, другой
   приглушён. Так видно и что выбрано, и что случится по нажатию.

   Никакого своего состояния у кнопки нет: она зовёт setLang и рисует
   себя из state.ui.lang через тот же приПереводе, что и все прочие
   надписи карты. Второго источника правды о языке не заводим. */
function setLang(язык){
  if (!ЯЗЫКИ.includes(язык)) return null;
  state.ui.lang = язык;
  for (const f of переводчики) f();
  return язык;
}

{
  const кнопка = document.getElementById("langTop");
  if (кнопка){
    кнопка.addEventListener("click", () => setLang(state.ui.lang === "ru" ? "en" : "ru"));
    /* Половинки взяты по именам, а не поиском внутри кнопки: единственная
       дверь к разметке в этой карте — getElementById, и заводить вторую
       ради двух узлов незачем. */
    приПереводе(() => {
      for (const язык of ЯЗЫКИ){
        const с = document.getElementById("lang" + язык[0].toUpperCase() + язык.slice(1));
        if (с) с.classList.toggle("now", state.ui.lang === язык);
      }
    });
  }
}

/* ── Слова панели ─────────────────────────────────────────────────────
   Надписи самой панели лежали в разметке русским текстом, мимо tr(), и
   переключатель языка их не трогал: английский выходил наполовину, а
   наполовину переведённый — хуже непереведённого, потому что человек не
   понимает, где кончается перевод и начинается недоделка.

   Слова собраны ЗДЕСЬ, а не размечены в html атрибутами, по одной
   причине: единственная дверь к разметке в этой карте —
   getElementById. Ни querySelector, ни обход дерева не годятся —
   поддельные документы стендов их не знают, и правка через них роняет
   три десятка стендов разом. Значит у каждой надписи есть имя, а таблица
   ниже связывает имя со словами.

   Что сюда НЕ входит и почему: надписи, которые переписывает код,
   переводит сам код своим приПереводе — шаги времени, явления, карточка
   объекта, снимок, ссылка, наведение, «Свой…», «Готово». Держать их в
   двух местах значило бы завести второй источник правды, и однажды они
   разошлись бы. */
const СЛОВА_ПАНЕЛИ = {
  labPlace:  { ru: "Место",            en: "Place" },
  today:     { ru: "Дата",             en: "Date" },
  nowTime:   { ru: "Время",            en: "Time" },
  lightNight:{ ru: "Всегда ночь",      en: "Always night" },
  lightReal: { ru: "Как видно",        en: "As seen" },
  lightRed:  { ru: "Ночной режим",     en: "Night mode" },
  capEvents: { ru: "Явления",          en: "Events" },
  capLayers: { ru: "Что показывать",   en: "What to show" },
  onlyLum:   { ru: "Только светила",   en: "Luminaries only" },
  resetLayers:{ru: "Сброс",            en: "Reset" },
  tStars:    { ru: "Звёзды",           en: "Stars" },
  tFig:      { ru: "Фигуры",           en: "Figures" },
  tBnd:      { ru: "Границы",          en: "Boundaries" },
  tEcl:      { ru: "Эклиптика",        en: "Ecliptic" },
  tEq:       { ru: "Экватор",          en: "Equator" },
  tMer:      { ru: "Меридиан",         en: "Meridian" },
  tTrail:    { ru: "След",             en: "Trail" },
  tNam:      { ru: "Названия",         en: "Names" },
  tSun:      { ru: "Солнце",           en: "Sun" },
  tMoon:     { ru: "Луна",             en: "Moon" },
  tPl:       { ru: "Планеты",          en: "Planets" },
  tMw:       { ru: "Млечный Путь",     en: "Milky Way" },
  tCl:       { ru: "Скопления",        en: "Clusters" },
  tDso:      { ru: "Галактики",        en: "Galaxies" },
  tMet:      { ru: "Потоки",           en: "Meteor showers" },
  tBh:       { ru: "Чёрные дыры",      en: "Black holes" },
  tSn:       { ru: "Сверхновые",       en: "Supernovae" },
  labMag:    { ru: "Звёзды до",        en: "Stars to" },
  labBuild:  { ru: "сборка",           en: "build" },
  capExtra:  { ru: "Дополнительно",    en: "More" },
  tCol:      { ru: "Спектральный цвет звёзд", en: "Spectral star colour" },
  labLbl:    { ru: "Подписи",          en: "Labels" },
  capTrails: { ru: "Следы",            en: "Trails" },
  trSel:     { ru: "След выбранного объекта", en: "Trail of the selected object" },
  trSun:     { ru: "Солнце",   en: "Sun" },      trMoon:    { ru: "Луна",    en: "Moon" },
  trMercury: { ru: "Меркурий", en: "Mercury" },  trVenus:   { ru: "Венера",  en: "Venus" },
  trMars:    { ru: "Марс",     en: "Mars" },     trJupiter: { ru: "Юпитер",  en: "Jupiter" },
  trSaturn:  { ru: "Сатурн",   en: "Saturn" },   trUranus:  { ru: "Уран",    en: "Uranus" },
  trNeptune: { ru: "Нептун",   en: "Neptune" },
  labFov:    { ru: "Поле",             en: "Field" },
  labDim:    { ru: "Яркость",          en: "Brightness" },
  toZenith:  { ru: "зенит",            en: "zenith" },
  toHorizon: { ru: "горизонт",         en: "horizon" },
  earthCancel:{ru: "Отмена",           en: "Cancel" },
  earthApply:{ ru: "Смотреть отсюда",  en: "Observe from here" },
  hint:      { ru: "тяни — поворот · тап — что это · колесо — приблизить",
               en: "drag to turn · tap to identify · wheel to zoom" },
};
/* Подписи для голоса и подсказки на удержании. Отдельной таблицей,
   потому что это другой атрибут, а не текст узла. */
const ЗВАНИЯ_ПАНЕЛИ = {
  menu:      { атрибут: "aria-label", ru: "Меню", en: "Menu" },
  hudSt:     { атрибут: "title", ru: "Звёздное время — нажми, чтобы узнать",
                                 en: "Sidereal time — tap to find out" },
  fsTop:     { атрибут: "aria-label", ru: "Во весь экран", en: "Full screen" },
  nightTop:  { атрибут: "aria-label", ru: "Ночной режим", en: "Night mode" },
  refrTop:   { атрибут: "aria-label", ru: "Как видно или геометрически",
                                      en: "As seen or geometrically" },
  shotTop:   { атрибут: "aria-label", ru: "Снимок карты", en: "Snapshot of the map" },
  shareTop:  { атрибут: "aria-label", ru: "Ссылка на это небо", en: "Link to this sky" },
  q:         { атрибут: "placeholder", ru: "Найти: планету, звезду, созвездие",
                                       en: "Find: a planet, a star, a constellation" },
  place:     { атрибут: "title", ru: "Сейчас и здесь", en: "Now and here" },
  earthPick: { атрибут: "title", ru: "Выбрать точку на Земле", en: "Pick a point on Earth" },
  placeq:    { атрибут: "placeholder", ru: "Место: имя, координаты или точка на Луне",
                                       en: "Place: a name, coordinates or a point on the Moon" },
  today:     { атрибут: "title", ru: "Поставить сегодняшнюю дату", en: "Set today’s date" },
  date:      { атрибут: "placeholder", ru: "дд.мм.гггг", en: "dd.mm.yyyy" },
  nowTime:   { атрибут: "title", ru: "Поставить текущее время", en: "Set the current time" },
  time:      { атрибут: "placeholder", ru: "чч:мм", en: "hh:mm" },
  tView:     { атрибут: "title", ru: "Переключить: Горизонт или Карта",
                                 en: "Switch: Horizon or Map" },
  lightPick: { атрибут: "title", ru: "Как показано небо", en: "How the sky is shown" },
  toZenith:  { атрибут: "title", ru: "Смотреть в зенит", en: "Look at the zenith" },
  toHorizon: { атрибут: "title", ru: "Смотреть на горизонт", en: "Look at the horizon" },
  alt:       { атрибут: "aria-label", ru: "Высота центра вида: горизонт — зенит",
                                      en: "Altitude of the view centre: horizon to zenith" },
  navTrack:  { атрибут: "aria-label", ru: "Время внутри окна", en: "Time within the window" },
  navPlay:   { атрибут: "aria-label", ru: "Пустить время", en: "Start time" },
};
const ВИД_ГЕОМЕТРИЯ = {
  видно: { ru: "ВИД", en: "SEEN" },
  гео:   { ru: "ГЕО", en: "GEO" },
};
const СЛЕД_СЛОВА = {
  заВыбранным: { ru: "за выбранным", en: "of the selected" },
};
/* Заголовок вкладки — ИМЯ карты, а не подпись: имена не переводят, и
   на обоих языках оно одно. Иначе переключатель языка молча переименовывал
   бы вкладку, и человек с двумя вкладками не нашёл бы свою. */
const ЗАГОЛОВОК = { ru: "Bring the Sky to Kids", en: "Bring the Sky to Kids" };

приПереводе(() => {
  for (const [имя, слова] of Object.entries(СЛОВА_ПАНЕЛИ)){
    const э = document.getElementById(имя);
    if (э) э.textContent = tr(слова);
  }
  for (const [имя, з] of Object.entries(ЗВАНИЯ_ПАНЕЛИ)){
    const э = document.getElementById(имя);
    if (!э) continue;
    if (з.атрибут === "placeholder") э.placeholder = tr(з);
    else э.setAttribute(з.атрибут, tr(з));
  }
  if (typeof document !== "undefined" && "title" in document) document.title = tr(ЗАГОЛОВОК);
});

/* ── Имена неба ───────────────────────────────────────────────────────
   У созвездий, звёзд, чёрных дыр и потоков английские имена лежат прямо
   в каталогах — вторым полем. У скоплений и туманностей второе поле
   занято обозначением (M45, NGC 292), и английского имени там нет: их
   собственные имена по-английски знают только тридцать шесть объектов
   из трёхсот семидесяти трёх, у прочих имя и есть обозначение.

   Эти тридцать шесть — здесь, отдельной таблицей по обозначению, а не
   новым полем в каталогах: clusters.js и dso.js пересобираются из
   исходников skyc (make data), и всякое поле, дописанное туда рукой,
   однажды пропадёт. Обозначение же не меняется никогда — на нём и
   держится связь. */
const ИМЯ_НЕБА_EN = {
  C041: "Hyades", M45: "Pleiades", Mel111: "Coma Star Cluster",
  IC2391: "Omicron Velorum Cluster", NGC1980: "Lower Sword",
  NGC3532: "Wishing Well Cluster", M44: "Beehive Cluster", M7: "Ptolemy Cluster",
  NGC869: "h Persei", NGC5139: "Omega Centauri", NGC884: "Chi Persei",
  NGC2264: "Christmas Tree Cluster", NGC104: "47 Tucanae", M42: "Orion Nebula",
  NGC1981: "Upper Sword", M6: "Butterfly Cluster", NGC3766: "Pearl Cluster",
  NGC6087: "S Normae Cluster", M13: "Hercules Cluster", M11: "Wild Duck Cluster",
  NGC2301: "Great Bird Cluster", NGC457: "Owl Cluster",
  NGC4609: "Coalsack Cluster", IC5146: "Cocoon Nebula",
  NGC2360: "Caroline’s Cluster", NGC6819: "Foxhead Cluster",
  "ESO056-115": "Large Magellanic Cloud", NGC292: "Small Magellanic Cloud",
  M31: "Andromeda Galaxy", M8: "Lagoon Nebula", M17: "Omega Nebula",
  M27: "Dumbbell Nebula", M1: "Crab Nebula", M51: "Whirlpool Galaxy",
  M104: "Sombrero Galaxy", M57: "Ring Nebula",
};
/* Имя объекта на нынешнем языке. По-английски: своё имя, если оно есть,
   иначе обозначение — оно международно и человеку понятно. */
/* Парой — для тех, кто хранит слова и перерисовывается при смене языка.
   Карточка собирает строки один раз и печатает их заново на другом
   языке: разрешённая строка застряла бы в прежнем. */
function имяНебаПарой(имя, обозначение){
  return { ru: имя || обозначение || "",
           en: ИМЯ_НЕБА_EN[обозначение] || обозначение || имя || "" };
}
function имяНеба(имя, обозначение){
  return tr(имяНебаПарой(имя, обозначение));
}

/* Стороны света на горизонте и точки эклиптики — тоже слова. */
const СТОРОНЫ_СВЕТА = {
  ru: ["С","СВ","В","ЮВ","Ю","ЮЗ","З","СЗ"],
  en: ["N","NE","E","SE","S","SW","W","NW"],
};
const ТОЧКИ_ЭКЛИПТИКИ = {
  весна: { ru: "весеннее равноденствие", en: "vernal equinox" },
  лето:  { ru: "летнее солнцестояние",   en: "summer solstice" },
  осень: { ru: "осеннее равноденствие",  en: "autumnal equinox" },
  зима:  { ru: "зимнее солнцестояние",   en: "winter solstice" },
};

/* Небо тоже переписывается. Подписи созвездий, скоплений, потоков и
   буквы сторон света живут не в разметке, а в кадре: пока кадр не
   перерисован, на экране остаются прежние слова. Панель при этом уже
   говорит по-английски — и получается карта, спорящая сама с собой.

   Перерисовка идёт ПОСЛЕДНЕЙ: к этому мигу все прочие переводчики уже
   поправили свои надписи, и кадр собирается сразу на новом языке.

   До первой отрисовки её нет вовсе: приПереводе зовёт своё дело сразу
   при заводе, а кадра в этот миг ещё не существует — обращение к нему
   падало бы во временной мёртвой зоне. Загрузка сама включает
   перерисовку, когда небо впервые нарисовано. */
let небоПереводить = false;          // до первой отрисовки перерисовывать нечего
приПереводе(() => { if (небоПереводить) renderNow(); });
function переводитьНебо(){ небоПереводить = true; }
