/* Библиотека явлений. Хранится не дата, а РЕЦЕПТ: чем явление
   примечательно, как найти ближайший его срок и какими настройками карты
   оно лучше всего видно. Даты не храним намеренно — они устареют, а
   правило поиска работает всегда: наш движок сам находит сроки по своим
   же эфемеридам.

   find — правило поиска срока:
     kind "retrograde"  — станция планеты: миг, когда её движение по
                          прямому восхождению меняет знак;
     planet             — по какому телу искать;
     before             — за сколько суток до срока поставить время,
                          чтобы движение было видно с разбега.
   set — настройки карты. zoom и fov разные вещи: fov говорит, что в
   кадре, zoom — насколько крупно; для тонких явлений (пепельный свет)
   решает именно он. */
window.EVENTS = [
  {
    id: "mars-retro",
    name: { ru: "Петля Марса", en: "The loop of Mars" },
    note: { ru: "Марс останавливается среди звёзд, пятится назад и снова идёт вперёд.  Никакого попятного движения на самом деле нет: Земля на внутренней  орбите обгоняет Марс, и он отстаёт на нашем небе — как обгоняемый  поезд кажется едущим назад. Объяснить эти петли не могла ни одна  система с Землёй в середине, и именно они привели Коперника к  гелиоцентрической.",
            en: "Mars halts among the stars, backs up and moves forward again. There is no backward motion in truth: the Earth, on the inner orbit, overtakes Mars, and he falls behind on our sky — as an overtaken train seems to run backwards. No system with the Earth in the middle could explain these loops, and it was they that led Copernicus to the heliocentric one." },
    find: { op: "crossing",
            value: { op: "ecliptic-longitude-rate",
                     target: { kind: "planet", name: "mars" } },
            target: 0, direction: "decreasing",
            search: { stepSec: 86400, maxDays: 1100 }, beforeDays: 40,
            /* Карта встаёт за сорок суток до стояния, чтобы петля была
               видна с разбега. От найденного мига там остаётся только
               день: час внутри дня выбирается по видимости Марса, иначе
               открытая ночью карта показывает его под ногами. */
            precision: "day" },
    /* Кадр важен не меньше срока. Петля выписывается на изрядной части
       неба, и в тесное поле её не видно: нужен весь круг разом — Карта с
       полем во всё небо, взгляд в зенит. Север внизу (азимут 180°),
       потому что эклиптика с ним ложится поперёк кадра, а не жмётся к
       краю. Шаг — год: за год Земля возвращается почти на то же место
       орбиты, и Марс от кадра к кадру выписывает узор, в котором петля
       читается целиком. Наведение на само тело здесь отключено: оно
       перебило бы выбранный взгляд. */
    set:  { dome: false, fov: "sky", alt: 89, az: 0, aim: false,
            span: 31557600, mark: true,
            layers: { stars: true, fig: true, nam: true, ecl: true, pl: true, sun: true } },
    hint: "Весь круг неба, север внизу, шаг год. Начало отмечено, сравнение включено: Пуск — и за Марсом потянется след."
  },
  {
    id: "analemma",
    name: { ru: "Аналемма", en: "Analemma" },
    note: { ru: "Снимайте Солнце каждый день в один и тот же час — и за год оно  опишет восьмёрку. Причин две: земная ось наклонена, и оттого Солнце  поднимается то выше, то ниже, а орбита не круг, и Земля идёт по ней  неравномерно — истинный полдень то опережает часы, то отстаёт.  Сложение этих двух движений и даёт петлю, которую древние называли  уравнением времени.",
            en: "Photograph the Sun every day at the same hour — and over a year it will trace a figure eight. There are two reasons: the Earth’s axis is tilted, so the Sun rides now higher, now lower, and the orbit is not a circle, so the Earth runs along it unevenly — true noon now leads the clock, now lags behind. These two motions added together give the loop that the ancients called the equation of time." },
    /* Наводимся на само Солнце: где оно окажется, зависит и от часа, и от
       времени года, а прибитый взгляд на юг оставлял его за краем кадра —
       выходило пустое чёрное небо. Час выбирается по наибольшей высоте,
       то есть около истинного полудня: в этот миг Солнце в тот же час
       каждый день и рисует восьмёрку. */
    find: { kind: "now", planet: "Солнце" },
    /* Выборка ровно в сутки — без неё Солнце опишет обычный суточный
       круг, а не восьмёрку: снимок обязан приходиться на тот же час.
       След обязателен: без него видно движение, но не его рисунок. */
    /* Освещение — «всегда ночь», и это не небрежность. При честном
       освещении фон менялся бы от кадра к кадру: в один и тот же час
       летом Солнце высоко и небо светлое, зимой низко и темно. Выходило
       мигание день-ночь поверх следа, а рисунок восьмёрки от этого
       только терялся. Здесь показывают не яркость неба, а путь Солнца,
       и фон обязан быть одним. */
    /* Карта, а не Горизонт: в куполе направление взгляда лежит на НИЖНЕЙ
       строке (там же, где горизонт), и восьмёрка уходила за нижний край —
       в кадре оставался огрызок в восемьдесят пикселей. В Карте взгляд
       посередине, и рисунок виден целиком. Поле 90°: размах восьмёрки по
       высоте — весь размах склонений Солнца, около 47°. */
    /* Восьмёрка теперь вычислена и показана сразу, а не только копится
       следом: рисунок виден с первого кадра, а Пуск ведёт по нему само
       Солнце — тот же порядок, что у «Солнца за день». След оставлен: он
       показывает, что вычисленная линия и есть путь самого Солнца. */
    set:  { dome: false, fov: 90, phenomenon: "sun-analemma",
            sample: 86400, trail: true, day: false,
            /* Названия гасим: остаются только светила. Прежде я оставлял
               подписи ради имени Солнца, но вместе с ним на пустом небе
               висели имена созвездий — их фигур уже нет, а подписи есть.
               Солнце в пустом небе и так ни с чем не спутать. */
            /* Только Солнце: Луна за год наследит поперёк всей восьмёрки,
               планеты тоже лишние. Ради этого светила и разделены. */
            layers: { sun: true } },
    hint: "Выключено всё, кроме светил; след включён. Пуск — и за год Солнце нарисует восьмёрку."
  },
  {
    id: "sun-day-arc",
    name: { ru: "Дуга дня", en: "The day’s arc" },
    note: { ru: "Путь Солнца по небу за сутки. Дуга поднимается тем выше, чем  меньше широта места и чем ближе лето: в Москве полуденное Солнце  в конце января стоит на 15 градусах, в конце июня — на 58. Зимняя  дуга не только низкая, но и короткая: след начинается восходом и  кончается заходом, и по его длине видна долгота дня. Низкое  Солнце греет вскользь, и в этом весь ответ на вопрос, почему  зимой холодно.",
            en: "The path of the Sun across the sky in a day. The arc rises the higher, the lower the latitude of the place and the closer the summer: in Moscow the noon Sun stands at 15 degrees in late January and at 58 in late June. The winter arc is not only low but short: the trail begins at sunrise and ends at sunset, and its length shows the length of the day. A low Sun warms only glancingly, and therein lies the whole answer to why winter is cold." },
    /* Наведения нет: смотрим в Горизонте на юг, как человек с балкона, —
       дуга ложится поперёк кадра целиком. Час показ выберет сам, около
       истинного полудня; ход за 20 секунд проводит Солнце через закат,
       ночь и восход обратно к полудню. Ночной половины на небе нет:
       со следом светила под горизонтом не рисуются, и след честно
       обрывается заходом. */
    /* precision: "day" — рецепту нужен сегодняшний ДЕНЬ, а час пусть
       выберет карта: дуга смотрится от истинного полудня. Без этого
       слова показ обязан оставить миг, с которым его открыли. */
    find: { kind: "now", planet: "Солнце", precision: "day" },
    /* Только Солнце: звёзды со следом сами чертят дуги вращения неба и
       забивают картину — «всё крутится». Освещение «всегда ночь» по той
       же причине, что у аналеммы: честный фон менял бы яркость от кадра
       к кадру поверх следа. */
    set:  { dome: true, alt: 0, az: 180, aim: false,
            span: 86400, trail: true, day: false,
            layers: { sun: true } },
    hint: "Горизонт, взгляд на юг, только Солнце, след включён. Пуск — и за 20 секунд Солнце пройдёт свой суточный путь."
  },
  /* ── Опорные положения эклиптики ───────────────────────────────────
     Четыре сценария одного рода: точка эклиптики выходит на горизонт.
     Вместе они показывают, как эклиптика качается за сутки — большего
     набора не существует, пятой опорной точки нет. Азимут узла в
     рецепте НЕ записан: он зависит от широты (cos A = sin δ / cos φ) и
     считается при показе. Взгляд чуть выше горизонта: смотреть надо на
     кромку, а не в зенит. */
  {
    /* Первое событие нового рода: объект пересекает меридиан. Ни строки
       нового кода под него не понадобилось — только запись здесь: часовой
       угол уже есть среди величин, а «пересечь ноль» умеет общий
       решатель. Это и есть проверка всей затеи. */
    id: "star-meridian-transit",
    /* Первое явление на двух языках (I18N-0b). Объект один: один id, один
       find, один set — и два текста. Второй записи «...-en» не заводим:
       она разошлась бы с первой на первой же правке условия. */
    name: { ru: "Бетельгейзе на меридиане",
            en: "Betelgeuse on the meridian" },
    note: { ru: "Миг, когда звезда пересекает меридиан — линию север—зенит—юг — и "
              + "стоит выше всего за сутки. В этот момент её часовой угол равен нулю, "
              + "а звёздное время равно её прямому восхождению НА ДАТУ: сверь S в шапке "
              + "с первой строкой координат в карточке звезды. Так по звёздному времени "
              + "и узнают, какая звезда сейчас проходит местный меридиан. Севернее или "
              + "южнее зенита она при этом окажется — зависит от склонения: у звезды со "
              + "склонением больше твоей широты верхняя кульминация выше полюса, то есть "
              + "на северной стороне.",
            en: "The moment a star crosses the meridian — the line north–zenith–south — "
              + "and stands highest for the day. Its hour angle is then zero, and sidereal "
              + "time equals its right ascension OF DATE: compare S in the header with the "
              + "first line of coordinates in the star card. This is how sidereal time "
              + "tells you which star is on your meridian right now. Whether the star "
              + "passes north or south of the zenith depends on declination: a star with "
              + "declination greater than your latitude culminates above the pole, that "
              + "is on the northern side." },
    find: { op: "crossing",
            value: { op: "hour-angle", target: { kind: "star", name: "Бетельгейзе" } },
            target: 0, direction: "increasing",
            search: { stepSec: 600, maxDays: 2 } },
    set:  { dome: true, fov: 110, zoom: 1, alt: 20, aim: "Бетельгейзе",
            mer: true, day: false,
            layers: { stars: true, fig: true, nam: true, mer: true } },
    hint: { ru: "Часовой угол ноль: звезда на меридиане, выше всего за сутки.",
            en: "Hour angle zero: the star is on the meridian, highest for the day." }
  },
  /* ── Звезда за горизонтом ──────────────────────────────────────────
     Сюжет ставит ребёнка в противоречие и НЕ объясняет его. Альферац в
     этот миг геометрически на треть градуса НИЖЕ горизонта — и виден
     над ним. Проверить можно самому: значок ВИД/ГЕО в правом столбике
     переключает между тем, что видно, и тем, что есть.

     Миг закреплён числом, а не ищется: он найден разведкой и проверен
     стендом (истинная высота < 0, видимая > 0). Заводить решатель ради
     одного мгновения незачем — это фикстура сцены.

     Объяснения здесь нет НАМЕРЕННО. Сперва увидеть, потом спросить.

     Поле 10° — это нижний предел карты (setFov зажимает), и его хватает
     с запасом: сдвиг звезды около полуградуса, то есть примерно двадцать
     пикселей на телефоне.

     Прицел снят (target: false), а наведение оставлено: кольцо метки
     закрывало собой ровно то место, ради которого сюжет и существует —
     звезду у линии горизонта. */
  {
    id: "star-below-horizon",
    name: { ru: "Можно ли видеть звезду, которая уже за горизонтом?",
            en: "Can you see a star that has already set?" },
    note: { ru: "Альферац над Петербургом. Значок ВИД в правом столбике "
              + "показывает небо таким, каким его видно; нажми — и он "
              + "станет ГЕО, небо станет геометрическим. Смотри на звезду "
              + "у самой линии горизонта и переключай.",
            en: "Alpheratz over St Petersburg. The SEEN badge in the right "
              + "column shows the sky as it looks; tap it and it turns GEO, "
              + "the sky becomes geometric. Watch the star right at the "
              + "horizon line and switch back and forth." },
    find: { kind: "at", ms: 1794807239403 },
    /* РЕЦЕПТ — РУКОВОДСТВО К НАБЛЮДЕНИЮ, А НЕ ПОСТАНОВЩИК СЦЕНЫ. Он
       приводит к месту, мигу и направлению — и оставляет карту такой,
       какая она у человека. Небо уже содержит явление; строить вместо
       него учебную картинку значит показывать свою иллюстрацию, а не
       небо.

       Поэтому здесь нет ни layers, ни day: фигуры, Млечный Путь и
       освещение остаются те, что выбрал человек. Купол и увеличение
       около трёх — та самая рабочая обстановка, в которой явление и
       замечают: горизонт у нижней кромки, звёзды над ним. */
    set:  { dome: true, zoom: 3, aim: "Альферац", target: false,
            place: { lat: 59.94, lon: 30.31 }, refraction: true },
    /* Подсказка приглашает СМОТРЕТЬ. И не называет ГЕО «настоящей
       реальностью»: вся эта линия как раз и показала, что сравниваются
       две геометрии показа, а не реальность с нереальностью. */
    hint: { ru: "Переключай ВИД / ГЕО и смотри, где оказывается звезда "
              + "относительно горизонта.",
            en: "Switch SEEN / GEO and watch where the star ends up "
              + "relative to the horizon." },
    /* Второй потребитель общего механизма. Объяснение у точечного тела
       своё: атмосфера меняет ВИДИМОЕ МЕСТО. У Солнца к этому добавится
       видимая форма — одна дверь, разные физические ответы. */
    explain: { ru: "Атмосфера изгибает свет. Поэтому около горизонта изображение "
                 + "звезды оказывается немного выше её геометрического положения. "
                 + "Звезда уже может быть ниже геометрического горизонта, а её "
                 + "изображение — ещё над ним.",
               en: "The atmosphere bends light. Near the horizon the image of a star "
                 + "therefore sits a little above its geometric position. The star "
                 + "itself may already be below the geometric horizon while its image "
                 + "is still above it." }
  },
  /* ── Овальное Солнце ───────────────────────────────────────────────
     Второй сюжет о рефракции, и он не про восход, а про ФОРМУ. Первый
     показывал, что тело может быть под горизонтом и всё же видно;
     здесь весь диск заведомо выше горизонта в ОБОИХ режимах — и всё
     равно выглядит по-разному.

     Фикстура выбрана так, чтобы ребёнок сравнивал одно и только одно.
     Истинный центр Солнца на +0.5°: нижний край на +0.24°, то есть в
     ГЕО диск целиком над горизонтом, а в ВИД тем более. Землёй не
     режет ни в одном режиме — иначе сравнивались бы разом форма и доля
     над горизонтом, и причина перестала бы читаться.

     Поле 8°: при нём знак Солнца гаснет сам (сила 0), и на экране
     остаётся НАСТОЯЩЕЕ тело, а не указатель. Специально гасить знак
     сюжету нельзя — он погас по обычному правилу SUN-SCALE.

     Карта, а не Горизонт: в куполе взгляд ниже нуля зажат (applyGaze),
     линия горизонта ложится на нижнюю кромку холста и земли под ней не
     видно. В Карте горизонт проходит серединой кадра — видно и небо, и
     землю, и Солнце между ними. Так же поступил и первый сюжет.

     Объяснения здесь нет НАМЕРЕННО. Сперва увидеть, потом спросить. */
  {
    id: "sun-flattened-at-horizon",
    name: { ru: "Солнце круглое. Почему у горизонта оно овальное?",
            en: "The Sun is round. Why is it oval near the horizon?" },
    note: { ru: "Восход над Москвой, Солнце только что поднялось над "
              + "горизонтом целиком. Значок ВИД в правом столбике "
              + "показывает небо таким, каким его видно; нажми — и он "
              + "станет ГЕО, небо станет геометрическим. Смотри на само "
              + "Солнце и переключай.",
            en: "Sunrise over Moscow: the whole Sun has just cleared the "
              + "horizon. The SEEN badge in the right column shows the sky "
              + "as it looks; tap it and it turns GEO, the sky becomes "
              + "geometric. Watch the Sun itself and switch back and forth." },
    find: { kind: "at", ms: 1785808274403 },
    /* Тот же договор: рецепт приводит и молчит. Ни layers, ни day —
       небо остаётся тем, какое у человека. На восходе оно светлое и
       звёзд в нём нет: это не недостаток рецепта, а настоящее небо в
       этот час. Двум сюжетам и незачем выглядеть одинаково — звёздная
       рефракция живёт на ночной карте, солнечная на светлой. */
    set:  { dome: false, fov: 8, aim: "Солнце", target: false,
            place: { lat: 55.75, lon: 37.62 }, refraction: true },
    /* Подсказка ПРИГЛАШАЕТ СМОТРЕТЬ, а не объясняет разницу заранее. И
       не называет ГЕО «настоящей реальностью»: геометрическое место —
       не более настоящее, чем видимое, просто в нём нет поправки за
       воздух. Оба положения истинны, вопрос лишь в том, о чём речь. */
    hint: { ru: "Переключай ВИД / ГЕО и смотри, что происходит с формой Солнца.",
            en: "Switch SEEN / GEO and watch what happens to the shape of the Sun." },
    /* Ответ на «почему?» — по нажатию и никогда сам. Одна причина, один
       ответ: ни формулы, ни давления, ни цветов. */
    explain: { ru: "Атмосфера поднимает изображение Солнца. Чем ближе часть диска "
                 + "к горизонту, тем сильнее этот подъём. Нижний край поднимается "
                 + "сильнее верхнего — поэтому круглый диск кажется сплюснутым.",
               en: "The atmosphere lifts the image of the Sun. The closer a part of "
                 + "the disk is to the horizon, the stronger the lift. The lower edge "
                 + "is lifted more than the upper edge, so the circular disk appears "
                 + "vertically compressed." }
  },
  /* ── SKY-1.4: где восходит Луна ────────────────────────────────────
     Геометрия уже описана данными (moon.rise-points-month), рецепт только
     объясняет, что смотреть, и ставит взгляд на восток.

     ЧЕСТНО ПРО ИНТЕРВАЛ: описание берёт КАЛЕНДАРНЫЙ месяц — от первого
     числа до первого, 28–31 сутки. Это не лунный цикл: свой размах Луна
     обегает за 27.3 суток. Разница невелика и картину не портит (за
     календарный месяц Луна проходит размах чуть больше одного раза), но
     называть календарный месяц лунным нельзя, и текст об этом говорит
     прямо. */
  {
    id: "moon-rise-points",
    name: { ru: "Где восходит Луна", en: "Where the Moon rises" },
    note: { ru: "Точка восхода Луны каждый день другая. За календарный месяц "
              + "она пробегает вдоль горизонта весь размах, который точка "
              + "восхода Солнца проходит за целый год: Луна ходит по небу "
              + "почти по эклиптике, но обегает её не за год, а за 27.3 суток. "
              + "Дней с восходом за месяц чуть меньше, чем дней в месяце: "
              + "Луна встаёт примерно на 50 минут позже предыдущего, и один "
              + "восход в месяц приходится на промежуток, которого в сутках "
              + "уже нет.",
            en: "The Moon rises at a different point every day. Over a calendar "
              + "month that point sweeps along the horizon through the whole "
              + "range that the sunrise point covers in a year: the Moon moves "
              + "close to the ecliptic but goes around it in 27.3 days, not in "
              + "a year. There are slightly fewer rises than days in the month: "
              + "each rise comes about 50 minutes later than the last, and once "
              + "a month one of them falls into a gap that the day no longer "
              + "has." },
    /* Режим КАРТЫ, а не Горизонта, и это осознанный выбор, а не описка.
       В Горизонте небо нарисовано куполом, и линия горизонта лежит у
       самого нижнего края: точки восхода приходятся на 93–96% высоты
       холста, то есть ПОД полосой времени. Наблюдение, спрятанное под
       органом управления, — не наблюдение. В Карте горизонт идёт линией
       поперёк кадра, и те же точки ложатся на 62–67% высоты, где их
       видно. Цена названа: купол нагляднее для «где это на небе», но
       здесь важнее увидеть сам ряд точек. */
    find: { kind: "now", precision: "day" },
    set:  { dome: false, fov: 110, alt: 20, az: 90, aim: false, day: false,
            phenomenon: "moon.rise-points-month",
            layers: { stars: true, nam: true, moon: true } },
    hint: { ru: "Взгляд на восток: каждая точка — настоящий восход Луны в свой день месяца.",
            en: "Looking east: every point is a real moonrise on its own day of the month." }
  },
  /* ── SKY-1.5: где восходит Солнце за год ───────────────────────────
     Тот же показ точками, что и у восходов Луны, и НИ ОДНОЙ строки нового
     кода под него: описание sun.sunrise-year уже было, ему дописано одно
     слово kind. Это и есть проверка общности примитива — второй сюжет
     обошёлся данными.

     Луна пробегает тот же размах за месяц, Солнце — за год: одно и то же
     наблюдение в двух временных масштабах, и рядом они читаются как пара. */
  {
    id: "sun-rise-points-year",
    name: { ru: "Где восходит Солнце за год", en: "Where the Sun rises through the year" },
    note: { ru: "Каждый день Солнце восходит не там, где вчера. За год точка "
              + "восхода уходит от самой северной (солнцестояние в июне) до "
              + "самой южной (декабрь) и возвращается; в равноденствия она "
              + "проходит точку востока. Размах зависит от широты: у экватора "
              + "он невелик, а за полярным кругом дуга разрывается — там есть "
              + "дни, когда восхода нет вовсе, и такие дни просто пропущены. "
              + "Тот же размах Луна обегает не за год, а за месяц.",
            en: "The Sun does not rise where it rose yesterday. Over a year the "
              + "rising point travels from its northernmost place (the June "
              + "solstice) to its southernmost (December) and back; at the "
              + "equinoxes it passes due east. The span depends on latitude: it "
              + "is small at the equator, and beyond the polar circle the arc "
              + "breaks — there are days with no sunrise at all, and those days "
              + "are simply skipped. The Moon covers the same span in a month, "
              + "not in a year." },
    find: { kind: "now", precision: "day" },
    set:  { dome: false, fov: 110, alt: 20, az: 90, aim: false, day: false,
            phenomenon: "sun.sunrise-year",
            layers: { stars: true, nam: true, sun: true } },
    hint: { ru: "Взгляд на восток: каждая точка — восход Солнца в свой день года.",
            en: "Looking east: every point is a sunrise on its own day of the year." }
  },
  /* ── Двое суток: наши и звёздные ───────────────────────────────────
     SKY-1.2 и SKY-1.3 — два РАЗНЫХ наблюдения на одной сцене, и это не
     дублирование. Первое отвечает «почему звёзды каждый день приходят
     раньше», второе — «что такое звёздные сутки и чем они отличаются от
     наших». Действие и вывод разные, поэтому и записи две.

     Обе поставлены на Вегу: летом она высоко по вечерам, рядом с ней
     меридиан пересекает всё лето, и на ней разница в четыре минуты видна
     без ухищрений. Срок — «сейчас»: смысл сюжета не в моменте, а в том,
     что человек сам сделает шаг. */
  {
    id: "sidereal-day-shift",
    name: { ru: "Звёзды приходят раньше", en: "Stars return earlier" },
    note: { ru: "Запомните, где Вега стоит относительно меридиана. Прибавьте "
              + "ровно сутки — и звезда окажется не на прежнем месте, а немного "
              + "западнее: она пришла на меридиан на 3 минуты 56 секунд раньше. "
              + "Причина простая: за сутки Земля не только повернулась вокруг "
              + "оси, но и прошла кусок орбиты, и на тот же оборот относительно "
              + "Солнца ей нужно чуть больше времени, чем относительно звёзд. За "
              + "месяц набегает два часа, за полгода — полсуток: потому летние "
              + "созвездия зимой и не видны.",
            en: "Note where Vega stands relative to the meridian. Add exactly 24 "
              + "hours — and the star is no longer in the same place but a little "
              + "further west: it crossed the meridian 3 minutes 56 seconds "
              + "earlier. The reason is simple: in a day the Earth not only turned "
              + "on its axis but also moved along its orbit, so a full turn "
              + "relative to the Sun takes slightly longer than one relative to "
              + "the stars. A month adds up to two hours, half a year to twelve: "
              + "that is why summer constellations are not visible in winter." },
    /* precision: "day" — сюжету нужен сегодняшний ДЕНЬ, а час пусть
       выберет карта: открытая в полдень, она показала бы Вегу в пяти
       градусах над горизонтом, и разницу в четыре минуты человек искал бы
       у самой земли. Смысл здесь не в мгновении, а в шаге, который человек
       сделает сам. */
    find: { kind: "now", planet: "Вега", precision: "day" },
    set:  { dome: true, fov: 110, zoom: 1, alt: 20, aim: "Вега",
            mer: true, day: false,
            layers: { stars: true, fig: true, nam: true, mer: true } },
    hint: { ru: "Выберите «сутки» и нажмите ›. Смотрите, где Вега относительно меридиана.",
            en: "Select “24 hours” and tap ›. Watch where Vega is relative to the meridian." }
  },
  {
    id: "sidereal-day-vs-solar",
    name: { ru: "Сутки наши и звёздные", en: "Our day and the sidereal day" },
    note: { ru: "Единиц времени здесь две. Наши сутки — оборот Земли относительно "
              + "СОЛНЦА, ровно 24 часа. Звёздные — оборот относительно ЗВЁЗД, 23 "
              + "часа 56 минут 4 секунды. Прибавьте сутки: рисунок звёзд сдвинулся. "
              + "Прибавьте звёздные сутки: звёзды вернулись на прежнее место, а вот "
              + "Солнце, Луна и планеты — нет, они за это время и правда сместились "
              + "среди звёзд. Звёздные сутки возвращают не всё небо, а его звёздную "
              + "рамку.",
            en: "There are two units of time here. Our day is one turn of the Earth "
              + "relative to the SUN, exactly 24 hours. The sidereal day is one turn "
              + "relative to the STARS, 23 hours 56 minutes 4 seconds. Add a day: the "
              + "star pattern has shifted. Add a sidereal day: the stars are back "
              + "where they were — but the Sun, the Moon and the planets are not, "
              + "they really did move among the stars. A sidereal day returns not "
              + "the whole sky but its stellar frame." },
    find: { kind: "now", planet: "Вега", precision: "day" },
    set:  { dome: true, fov: 110, zoom: 1, alt: 20, aim: "Вега",
            mer: true, day: false,
            layers: { stars: true, fig: true, nam: true, mer: true, pl: true } },
    hint: { ru: "Шаг «сутки», ›, потом ‹ обратно; смените шаг на «з.сутки» и снова ›.",
            en: "Step “24 hours”, ›, then ‹ back; switch the step to “sidereal day” and tap › again." }
  },
  /* ── Сами мгновения ───────────────────────────────────────────────
     Равноденствие и солнцестояние — не место на небе, а МИГ: Солнце
     приходит в нужную долготу эклиптики. Миг один на всю Землю, и
     показывать надо именно его — небо в эту минуту. Рядом лежат четыре
     явления про то же самое место на горизонте: там про геометрию, здесь
     про срок. */
  {
    id: "equinox-spring",
    name: { ru: "Весеннее равноденствие", en: "March equinox" },
    note: { ru: "Миг, когда Солнце пересекает небесный экватор с юга на север: "
              + "долгота по эклиптике ноль. Две линии на карте — эклиптика и "
              + "небесный экватор — пересекаются в двух точках, и в этот миг "
              + "Солнце стоит ровно в одной из них. В этот день оно восходит "
              + "точно на востоке и заходит точно на западе всюду на Земле, а "
              + "день равен ночи. Дальше склонение Солнца растёт, и дни в "
              + "северном полушарии становятся длиннее.",
            en: "The moment the Sun crosses the celestial equator going north: "
              + "its ecliptic longitude is zero. Two lines on the map — the "
              + "ecliptic and the celestial equator — cross at two points, and at "
              + "this moment the Sun stands exactly at one of them. On this day it "
              + "rises due east and sets due west everywhere on Earth, and day "
              + "equals night. After it the Sun's declination grows and days in "
              + "the northern hemisphere get longer." },
    find: { op: "crossing",
            value: { op: "solar-longitude" },
            target: 0, direction: "increasing" },
    /* Вид — КАРТА, и это существенно, а не оформление. Миг равноденствия
       один на всю Землю, и у наблюдателя карты Солнце в этот час чаще
       всего под горизонтом (для Москвы −32°). Сдвигать время к полудню
       нельзя: Солнце уйдёт от точки пересечения, и сюжет станет ложью.
       Переносить наблюдателя тоже нельзя — место часть сцены. В Карте
       небо показано как небесная сфера, и подгоризонтное там видно. */
    /* Место — под Солнцем, то есть там, где в этот самый миг оно стоит в
       зените. Миг глобальный и остаётся нетронутым; переносится человек, а
       не время. Иначе сюжет открывался бы там, где сейчас ночь, и объяснял
       бы геометрию по пустому небу. Небо при этом честное, дневное. */
    /* Поле шире обычного: смысл сюжета в РАССТОЯНИИ между Солнцем и
       экватором, а оно 23.4°. При прежнем поле экватор приходился на самый
       край кадра (1024 px из 1030) — линия в кадре, а расстояние по ней не
       прочесть. При 160° он отходит от края на четверть ширины. Зум тут ни
       при чём: в Карте поле задаёт только fov, зум ничего не менял. */
    set:  { dome: false, fov: 160, zoom: 1, aim: "sun", under: "sun", day: true,
            span: 3600,
            layers: { stars: true, ecl: true, eq: true, nam: true, sun: true, pl: true } },
    hint: { ru: "Солнце ровно в пересечении эклиптики и небесного экватора. Миг один на всю Землю, и карта поставила вас туда, где в этот миг оно в зените.",
            en: "The Sun sits exactly where the ecliptic crosses the celestial equator. The moment is the same for the whole Earth, and the map has placed you where the Sun is overhead." }
  },
  {
    id: "solstice-summer",
    name: { ru: "Летнее солнцестояние", en: "June solstice" },
    note: { ru: "Миг наибольшего склонения Солнца, +23.4°: долгота 90°. На карте "
              + "видно то же самое иначе: Солнце стоит там, где эклиптика дальше "
              + "всего отходит от небесного экватора к северу — ровно посередине "
              + "между двумя точками равноденствий. Самый долгий день северного "
              + "полушария и самая высокая полуденная высота в году — на широте "
              + "Москвы около 57°. За полярным кругом Солнце в этот день не "
              + "заходит вовсе.",
            en: "The moment of the Sun's greatest declination, +23.4°: longitude "
              + "90°. The map shows the same thing differently: the Sun stands "
              + "where the ecliptic runs farthest north of the celestial equator — "
              + "exactly midway between the two equinox points. The longest day of "
              + "the northern hemisphere and the highest noon altitude of the year "
              + "— about 57° at the latitude of Moscow. Beyond the polar circle the "
              + "Sun does not set at all on this day." },
    find: { op: "crossing",
            value: { op: "solar-longitude" },
            target: 90, direction: "increasing" },
    /* Место — под Солнцем, то есть там, где в этот самый миг оно стоит в
       зените. Миг глобальный и остаётся нетронутым; переносится человек, а
       не время. Иначе сюжет открывался бы там, где сейчас ночь, и объяснял
       бы геометрию по пустому небу. Небо при этом честное, дневное. */
    /* Поле шире обычного: смысл сюжета в РАССТОЯНИИ между Солнцем и
       экватором, а оно 23.4°. При прежнем поле экватор приходился на самый
       край кадра (1024 px из 1030) — линия в кадре, а расстояние по ней не
       прочесть. При 160° он отходит от края на четверть ширины. Зум тут ни
       при чём: в Карте поле задаёт только fov, зум ничего не менял. */
    set:  { dome: false, fov: 160, zoom: 1, aim: "sun", under: "sun", day: true,
            span: 3600,
            layers: { stars: true, ecl: true, eq: true, nam: true, sun: true, pl: true } },
    hint: { ru: "Солнце в самой северной точке эклиптики, дальше всего от экватора. Карта поставила вас на тропик Рака — туда, где в этот миг оно в зените.",
            en: "The Sun is at the northernmost point of the ecliptic, farthest from the equator. The map has placed you on the Tropic of Cancer — where the Sun is overhead at this very moment." }
  },
  {
    id: "equinox-autumn",
    name: { ru: "Осеннее равноденствие", en: "September equinox" },
    note: { ru: "Солнце пересекает небесный экватор обратно, с севера на юг: "
              + "долгота 180°. Это вторая точка пересечения тех же двух линий — "
              + "эклиптики и небесного экватора. Снова восход точно на востоке и "
              + "заход точно на западе, снова день равен ночи — и дальше в "
              + "северном полушарии ночь становится длиннее дня.",
            en: "The Sun crosses the celestial equator back, going south: "
              + "longitude 180°. This is the second crossing point of the same two "
              + "lines — the ecliptic and the celestial equator. Again it rises due "
              + "east and sets due west, again day equals night — and after it the "
              + "night grows longer than the day in the northern hemisphere." },
    find: { op: "crossing",
            value: { op: "solar-longitude" },
            target: 180, direction: "increasing" },
    /* Место — под Солнцем, то есть там, где в этот самый миг оно стоит в
       зените. Миг глобальный и остаётся нетронутым; переносится человек, а
       не время. Иначе сюжет открывался бы там, где сейчас ночь, и объяснял
       бы геометрию по пустому небу. Небо при этом честное, дневное. */
    /* Поле шире обычного: смысл сюжета в РАССТОЯНИИ между Солнцем и
       экватором, а оно 23.4°. При прежнем поле экватор приходился на самый
       край кадра (1024 px из 1030) — линия в кадре, а расстояние по ней не
       прочесть. При 160° он отходит от края на четверть ширины. Зум тут ни
       при чём: в Карте поле задаёт только fov, зум ничего не менял. */
    set:  { dome: false, fov: 160, zoom: 1, aim: "sun", under: "sun", day: true,
            span: 3600,
            layers: { stars: true, ecl: true, eq: true, nam: true, sun: true, pl: true } },
    hint: { ru: "Солнце снова в пересечении эклиптики и экватора, но идёт к югу. Карта поставила вас туда, где в этот миг оно в зените.",
            en: "The Sun is again where the ecliptic crosses the equator, now going south. The map has placed you where the Sun is overhead at this very moment." }
  },
  {
    id: "solstice-winter",
    name: { ru: "Зимнее солнцестояние", en: "December solstice" },
    note: { ru: "Миг наименьшего склонения Солнца, −23.4°: долгота 270°. На карте "
              + "видно то же самое иначе: Солнце стоит там, где эклиптика дальше "
              + "всего отходит от небесного экватора к югу. Самый короткий день "
              + "северного полушария и самая низкая полуденная высота — на широте "
              + "Москвы около 11°. За полярным кругом Солнце в этот день не "
              + "восходит.",
            en: "The moment of the Sun's lowest declination, −23.4°: longitude "
              + "270°. The map shows the same thing differently: the Sun stands "
              + "where the ecliptic runs farthest south of the celestial equator. "
              + "The shortest day of the northern hemisphere and the lowest noon "
              + "altitude — about 11° at the latitude of Moscow. Beyond the polar "
              + "circle the Sun does not rise on this day." },
    find: { op: "crossing",
            value: { op: "solar-longitude" },
            target: 270, direction: "increasing" },
    /* Место — под Солнцем, то есть там, где в этот самый миг оно стоит в
       зените. Миг глобальный и остаётся нетронутым; переносится человек, а
       не время. Иначе сюжет открывался бы там, где сейчас ночь, и объяснял
       бы геометрию по пустому небу. Небо при этом честное, дневное. */
    /* Поле шире обычного: смысл сюжета в РАССТОЯНИИ между Солнцем и
       экватором, а оно 23.4°. При прежнем поле экватор приходился на самый
       край кадра (1024 px из 1030) — линия в кадре, а расстояние по ней не
       прочесть. При 160° он отходит от края на четверть ширины. Зум тут ни
       при чём: в Карте поле задаёт только fov, зум ничего не менял. */
    set:  { dome: false, fov: 160, zoom: 1, aim: "sun", under: "sun", day: true,
            span: 3600,
            layers: { stars: true, ecl: true, eq: true, nam: true, sun: true, pl: true } },
    hint: { ru: "Солнце в самой южной точке эклиптики, дальше всего от экватора. Карта поставила вас на тропик Козерога — туда, где в этот миг оно в зените.",
            en: "The Sun is at the southernmost point of the ecliptic, farthest from the equator. The map has placed you on the Tropic of Capricorn — where the Sun is overhead at this very moment." }
  },
  /* ── Меркурий и Венера: почему сезон решает ────────────────────────
     Те же четыре опорные точки, но взятые в тот миг, когда они выходят
     на горизонт ВМЕСТЕ с Солнцем: тогда это закат или восход, и видно,
     куда от Солнца уходит планета. Наклон эклиптики к горизонту
     решает всё: планета отходит от Солнца на одну и ту же элонгацию,
     но при пологой эклиптике отход идёт вдоль горизонта, в зарю, а при
     крутой — вверх, в тёмное небо. На широте Москвы разница почти
     шестикратная, 10.8° против 57.7°; на экваторе её нет вовсе. */
  {
    id: "inner-spring-evening",
    name: { ru: "Весенний вечер: круто", en: "Spring evening: steep" },
    note: { ru: "Около 20 марта Солнце стоит в точке весеннего равноденствия и  заходит вместе с ней. Эклиптика в этот вечер поднимается от точки  заката почти отвесно — на широте Москвы около 58°. Меркурий и  Венера, отойдя от Солнца на свои законные градусы, оказываются  высоко над закатом, в темнеющем небе. Лучшие вечерние явления  внутренних планет в северном полушарии приходятся именно на весну,  и причина не в самих планетах, а в наклоне эклиптики.",
            en: "Around 20 March the Sun stands at the vernal equinox point and sets together with it. That evening the ecliptic rises from the sunset point almost upright — about 58° at the latitude of Moscow. Mercury and Venus, having moved their lawful degrees away from the Sun, find themselves high above the sunset, in a darkening sky. The best evening appearances of the inner planets in the northern hemisphere fall exactly in spring, and the cause lies not in the planets but in the tilt of the ecliptic." },
    find: { kind: "ecliptic-node", lambda: 0, side: "setting", sunLambda: 0 },
    set:  { dome: true, fov: 110, zoom: 1, alt: 15, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Закат в день весеннего равноденствия. Эклиптика встаёт над западом почти отвесно — планетам есть куда подняться."
  },
  {
    id: "inner-spring-morning",
    name: { ru: "Весеннее утро: полого", en: "Spring morning: shallow" },
    note: { ru: "Тот же день, но восход. Точка равноденствия восходит точно на  востоке — и эклиптика при этом почти лежит на горизонте: около 11°  на широте Москвы. Планета, отойдя от Солнца на те же градусы,  остаётся в заре у самого горизонта. Весенние утренние явления  внутренних планет поэтому неудачны — при той же элонгации, что и  вечером, планета вдвое-втрое ниже.",
            en: "The same day, but sunrise. The equinox point rises due east — and the ecliptic then lies almost along the horizon: about 11° at the latitude of Moscow. A planet, having moved the same degrees from the Sun, stays in the twilight right at the horizon. Spring morning appearances of the inner planets are therefore poor — at the same elongation as in the evening, the planet is two or three times lower." },
    find: { kind: "ecliptic-node", lambda: 0, side: "rising", sunLambda: 0 },
    set:  { dome: true, fov: 110, zoom: 1, alt: 15, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Восход в тот же день. Эклиптика лежит полого — планета не выходит из зари."
  },
  {
    id: "inner-autumn-morning",
    name: { ru: "Осеннее утро: круто", en: "Autumn morning: steep" },
    note: { ru: "Около 23 сентября Солнце приходит в точку осеннего равноденствия и  восходит вместе с ней. Картина зеркальна весенней: теперь круто  стоит утренняя эклиптика, около 58°, и внутренние планеты хорошо  видны перед рассветом. Одно и то же небо, одна и та же элонгация —  разница только в том, каким углом эклиптика встречает горизонт.",
            en: "Around 23 September the Sun comes to the autumnal equinox point and rises together with it. The picture mirrors the spring one: now it is the morning ecliptic that stands steep, about 58°, and the inner planets show well before dawn. The same sky, the same elongation — the difference is only in the angle at which the ecliptic meets the horizon." },
    find: { kind: "ecliptic-node", lambda: 180, side: "rising", sunLambda: 180 },
    set:  { dome: true, fov: 110, zoom: 1, alt: 15, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Восход в день осеннего равноденствия. Эклиптика встаёт над востоком круто — лучшие утренние явления."
  },
  {
    id: "inner-autumn-evening",
    name: { ru: "Осенний вечер: полого", en: "Autumn evening: shallow" },
    note: { ru: "Тот же осенний день, но закат: эклиптика ложится к горизонту, около  11°. Так замыкается четвёрка — весенний вечер и осеннее утро  крутые, весеннее утро и осенний вечер пологие. Проверить объяснение  можно сменой места: перенеситесь на экватор, и разница исчезнет —  там все четыре случая дают один и тот же наклон около 67°, а  сезонного преимущества нет вовсе.",
            en: "The same autumn day, but sunset: the ecliptic lies down towards the horizon, about 11°. So the foursome closes — spring evening and autumn morning steep, spring morning and autumn evening shallow. The explanation can be tested by changing the place: move to the equator and the difference vanishes — there all four cases give one and the same tilt of about 67°, and there is no seasonal advantage at all." },
    find: { kind: "ecliptic-node", lambda: 180, side: "setting", sunLambda: 180 },
    set:  { dome: true, fov: 110, zoom: 1, alt: 15, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Закат в тот же день. Эклиптика ложится полого — вечерние явления осенью неудачны."
  },
  /* ── Закат и восход ────────────────────────────────────────────────
     Самое обыкновенное явление, которое карта обязана показывать первым
     же движением. Взгляд наводится на азимут, где Солнце коснётся
     горизонта, — он зависит и от широты, и от времени года, поэтому в
     рецепте не записан. Время ставится за двадцать минут до касания:
     нажал Пуск — и заход проходит на глазах. Освещение честное: заря и
     есть предмет показа. */
  {
    id: "sunset",
    name: { ru: "Закат", en: "Sunset" },
    note: { ru: "Солнце садится не точно на западе — точно на западе оно заходит  лишь в дни равноденствий. Летом точка захода уходит к северо-западу,  зимой к юго-западу, и размах тем больше, чем севернее наблюдатель:  на широте Москвы это почти 80° от края до края, а на экваторе всего  47°. Эклиптика на закате показывает, куда уходит дневной путь Солнца  и где искать Меркурий с Венерой.",
            en: "The Sun does not set due west — due west it sets only on the equinox days. In summer the setting point moves to the north-west, in winter to the south-west, and the swing is the wider the farther north the observer: at the latitude of Moscow it is almost 80° from edge to edge, and at the equator only 47°. The ecliptic at sunset shows where the day path of the Sun goes and where to look for Mercury and Venus." },
    find: { op: "crossing",
            value: { op: "altitude", target: { kind: "body", name: "sun" } },
            target: 0, direction: "decreasing", before: 1200 },
    set:  { dome: true, fov: 100, zoom: 1, alt: 10, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Горизонт, взгляд на точку захода, за двадцать минут до касания. Пуск — и Солнце сядет на глазах."
  },
  {
    id: "sunrise",
    name: { ru: "Восход", en: "Sunrise" },
    note: { ru: "Зеркальное закату: Солнце восходит точно на востоке только в  равноденствия, летом севернее, зимой южнее. Точки восхода и захода  в один и тот же день расположены симметрично относительно линии  север — юг: насколько одна севернее востока, настолько другая  севернее запада.",
            en: "A mirror of the sunset: the Sun rises due east only at the equinoxes, farther north in summer, farther south in winter. The rising and setting points of one and the same day lie symmetrically about the north — south line: as far as one is north of east, so far the other is north of west." },
    find: { op: "crossing",
            value: { op: "altitude", target: { kind: "body", name: "sun" } },
            target: 0, direction: "increasing", before: 1200 },
    set:  { dome: true, fov: 100, zoom: 1, alt: 10, aim: false,
            span: 3600, day: true,
            layers: { stars: true, nam: true, ecl: true, sun: true,
                      moon: true, pl: true } },
    hint: "Горизонт, взгляд на точку восхода, за двадцать минут до касания. Пуск — и Солнце взойдёт."
  },
  /* ── Дуги Солнца ───────────────────────────────────────────────────
     Самое детское и самое главное: Солнце встаёт, проходит по небу и
     садится — и так каждый день, но каждый день чуть иначе. След
     оставляет дуги: их концы разъезжаются по горизонту, а высота в
     полдень растёт к лету и падает к зиме. Веер дуг между двумя
     солнцестояниями — та самая известная картинка.
     Выборка пятиминутная: шаг за кадр, значит сутки проходят за пять
     секунд — глаз успевает проследить, как Солнце встаёт, идёт и
     садится. Получасовая выборка гнала сутки за восемь десятых секунды:
     веер набегал быстро, но Солнце металось по небу, чего не бывает.
     Дуга набирается сотней с лишним точек и выходит сплошной линией, а
     не пунктиром. Веер копится дольше: неделя за полминуты, месяц за
     две с половиной — прогон для того и не останавливается сам.
     Освещение выключено: заря перекрашивала бы фон под каждым кадром, а
     нам нужен один фон и след поверх него. */
  {
    id: "sun-arcs",
    name: { ru: "Дуги Солнца день за днём", en: "The Sun’s arcs day by day" },
    note: { ru: "Каждый день Солнце восходит, идёт по небу и заходит — но точка  восхода и высота в полдень меняются изо дня в день. Летом Солнце  встаёт северо-восточнее и поднимается высоко, зимой юго-восточнее и  едва отрывается от горизонта. День за днём след рисует веер дуг:  нижние — зимние, верхние — летние. Сутки проходят за пять секунд,  неделя за полминуты — не останавливай ход, и веер будет расти.  Расстояние между крайними  дугами вдвое больше наклона земной оси, 47°, и оно одинаково на  любой широте — а вот наклон самих дуг к горизонту зависит от места:  у полюса они почти горизонтальны, на экваторе отвесны.",
            en: "Every day the Sun rises, crosses the sky and sets — but the rising point and the noon altitude change from day to day. In summer the Sun comes up farther north-east and climbs high; in winter farther south-east and barely leaves the horizon. Day after day the trail draws a fan of arcs: the lower ones are winter, the upper ones summer. A day passes in five seconds, a week in half a minute — do not stop the run, and the fan will keep growing. The distance between the outermost arcs is twice the tilt of the Earth’s axis, 47°, and it is the same at any latitude — whereas the slope of the arcs themselves against the horizon depends on the place: near the pole they are almost horizontal, at the equator upright." },
    find: { kind: "now", planet: "Солнце" },
    set:  { dome: true, fov: 170, zoom: 1, alt: 25, az: 180, aim: false,
            sample: 300, trail: true, day: false,
            layers: { sun: true } },
    hint: "Горизонт, взгляд на юг, только Солнце со следом. Пуск — сутки за пять секунд; дуги копятся, пока идёт время."
  },
  /* ── Солнце за день ────────────────────────────────────────────────
     Явление владеет способом своего показа. Дуга вычислена для даты, но
     увидеть её целиком можно не из всякого кадра: в Горизонте проекция
     отсекает всё дальше 110° от оси взгляда (cut = −0.34), и если
     смотреть на закат, восход и вся первая половина дня остаются за
     спиной — из 92 точек проходят 48, а на экран попадает и того
     меньше. Отдаление тогда лишь показывает больший кусок той же
     половины, отчего и кажется, будто дуга «появилась».
     Взгляд в зенит с наименьшим увеличением складывает видимое
     полушарие в круг с горизонтом по краю — и вся дуга, от восхода
     через кульминацию до заката, оказывается на одном экране. Нового
     преобразования для этого не нужно: так умеет существующая
     проекция. */
  {
    id: "sun-day-path",
    name: { ru: "Солнце за день", en: "The Sun in a day" },
    note: { ru: "Жёлтая дуга — путь Солнца по небу в этот день, от восхода до заката.  Она не рисуется следом и не зависит от того, включали ли ход времени:  дуга вычислена для выбранной даты, и её концы — точный восход и точный  закат, а не ближайшие отсчёты. Нажмите Пуск, и Солнце поедет по своей  дуге. Смените дату — дуга перестроится: летом она высокая и длинная,  зимой низкая и короткая, а точки восхода и заката разъезжаются по  горизонту.",
            en: "The yellow arc is the path of the Sun across the sky on this day, from sunrise to sunset. It is not drawn by the trail and does not depend on whether the run of time was switched on: the arc is computed for the chosen date, and its ends are the exact sunrise and the exact sunset, not the nearest samples. Press Play, and the Sun will ride along its own arc. Change the date — the arc will be rebuilt: in summer it is high and long, in winter low and short, and the rising and setting points move apart along the horizon." },
    find: { kind: "now", planet: "Солнце" },
    set:  { dome: true, fov: "sky", zoom: "floor", alt: 90, az: 180, aim: false,
            span: 86400, day: false, phenomenon: "sun-today",
            layers: { sun: true, nam: true } },
    hint: "Взгляд в зенит, всё небо в кадре: дуга целиком, от восхода до заката. Пуск — и Солнце пройдёт по ней свой день."
  },
  /* ── Солнце за год ─────────────────────────────────────────────────
     Четыре суточных пути на одном небе: солнцестояния и равноденствия.
     Не четыре явления, а четыре значения внешнего параметра над тем же
     суточным путём; даты находит общий решатель по долготе Солнца,
     поэтому при смене года они пересчитываются сами.
     Показ тот же, что у «Солнца за день»: взгляд в зенит и наименьшее
     увеличение — иначе часть дуг окажется за спиной. */
  {
    id: "sun-seasons",
    name: { ru: "Солнце за год", en: "The Sun in a year" },
    note: { ru: "Четыре дня года на одном небе: летнее солнцестояние — высокая и  длинная дуга, зимнее — низкая и короткая, равноденствия посередине.  Летом Солнце восходит северо-восточнее и заходит северо-западнее,  зимой наоборот; в равноденствия — точно на востоке и западе.  Равноденственных путей два, но линия видна одна: весенний и осенний  пути совпадают, и это не упущение карты, а само явление. Смените  место — на экваторе все четыре дуги встанут почти отвесно и день  будет около двенадцати часов круглый год.",
            en: "Four days of the year on one sky: the summer solstice — a high and long arc, the winter one — low and short, the equinoxes in between. In summer the Sun rises farther north-east and sets farther north-west, in winter the other way round; at the equinoxes — due east and due west. There are two equinoctial paths, but only one line is seen: the spring and autumn paths coincide, and that is not an omission of the map but the phenomenon itself. Change the place — at the equator all four arcs will stand almost upright and the day will be about twelve hours all year round." },
    find: { kind: "now", planet: "Солнце" },
    set:  { dome: true, fov: "sky", zoom: "floor", alt: 90, az: 180, aim: false,
            span: 86400, day: false, phenomenon: "sun-seasons",
            layers: { sun: true, nam: true } },
    hint: "Взгляд в зенит, всё небо в кадре: четыре дневных пути Солнца — лето, равноденствия, зима."
  },

  /* ── Взаимные прохождения дисков ───────────────────────────────────
     Один и тот же FIND: минимум углового расстояния, пересечение дисков,
     кто из двоих впереди. Ни затмения, ни прохождения решатель не знает
     — названия живут только здесь.

     Каждое событие идёт парой: МИРОВОЕ и ЗДЕШНЕЕ.

     Мировое отвечает на вопрос «когда это вообще случится» и потому не
     смеет зависеть от того, где человек сейчас стоит: поиск ведётся из
     центра Земли, одного и того же для всех. Вида затмения мировой
     рецепт не называет — полоса полной фазы ложится на поверхность
     Земли, и одна точка о ней не знает.

     Здешнее отвечает на вопрос «когда я это увижу»: тот же минимум, тот
     же front, плюс условие, что отрезок перекрытия и отрезок дня имеют
     общий миг. Здесь вид затмения назвать можно и нужно — он считается
     для этого самого места. */
  {
    id: "solar-eclipse-next",
    name: { ru: "Ближайшее солнечное затмение", en: "Next solar eclipse" },
    note: { ru: "Мировое событие: момент наименьшего расстояния между центрами Солнца и Луны, когда их диски пересекаются, а Луна ближе Солнца. Считается из центра Земли, одинаково для всех мест, поэтому увидеть его отсюда можно и не суметь. Вид затмения здесь не называется: полное оно или кольцеобразное — зависит от того, где на Земле стоять.",
            en: "A world event: the moment of least distance between the centres of the Sun and the Moon, when their discs overlap and the Moon is nearer than the Sun. It is computed from the centre of the Earth, the same for every place, so you may well be unable to see it from here. The kind of eclipse is not named here: whether it is total or annular depends on where on Earth you stand." },
    find: { op: "minimum", observer: "geocentric",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "body", name: "moon" } },
            accept: [ { op: "disc-overlap", front: "b", fromBody: "earth" } ],
            search: { stepSec: 21600, maxDays: 4000 } },
    set: { dome: false, fov: 12, aim: "sun", day: false,
           layers: { sun: true, moon: true, nam: true } },
    hint: "Затмение случится где-то на Земле; видно ли его отсюда — отдельный вопрос."
  },
  {
    id: "solar-eclipse-here",
    name: { ru: "Ближайшее солнечное затмение отсюда", en: "Next solar eclipse from here" },
    note: { ru: "Здешнее событие: то же сближение, но принимается только если хотя бы часть перекрытия дисков застаёт Солнце над горизонтом текущего места. Луна берётся топоцентрической — с поверхности она смещена почти на градус относительно её же места из центра Земли, и от этого смещения зависит, накроет она Солнце здесь или нет. Показывается наибольшая доступная отсюда фаза: у затмения на восходе или закате она приходится не на астрономический максимум. Вид — частное, полное, кольцеобразное — назван для этого места и для этой фазы, а не для той, что видна с другого края Земли.",
            en: "A local event: the same approach, but accepted only if at least part of the overlap of the discs finds the Sun above the horizon of the current place. The Moon is taken topocentric — from the surface it is shifted almost a degree from its own place as seen from the centre of the Earth, and on that shift depends whether it covers the Sun here or not. The greatest phase available from here is shown: for an eclipse at sunrise or sunset it falls not on the astronomical maximum. The kind — partial, total, annular — is named for this place and this phase, not for the one seen from the other edge of the Earth." },
    find: { op: "minimum", observerBody: "earth",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "body", name: "moon" } },
            accept: [ { op: "disc-overlap", front: "b" },
                      { op: "observable-during-overlap",
                        target: { kind: "body", name: "sun" }, stepSec: 300 } ],
            classify: { op: "disc-coverage" },
            search: { stepSec: 21600, maxDays: 4000 } },
    /* Сцена ставится на наибольшую ДОСТУПНУЮ ОТСЮДА фазу, а не на
       астрономический максимум: у затмения на восходе максимум может
       прийтись на Солнце ниже горизонта, и кадр встал бы на пустое
       небо. Кейптаун, 21.05.2031 — максимум на −2.2°, показ на +0.6°.
       Вид затмения читается там же, в миг показа. */
    set: { dome: false, fov: 12, aim: "sun", day: false,
           layers: { sun: true, moon: true, nam: true } },
    hint: "Найден максимум затмения для текущего места."
  },
  {
    id: "mercury-transit-next",
    name: { ru: "Ближайшее прохождение Меркурия", en: "Next transit of Mercury" },
    note: { ru: "Мировое событие, из центра Земли. Принимается только нижнее соединение: Меркурий должен быть перед Солнцем, а не за ним, иначе верхнее соединение сошло бы за прохождение.",
            en: "A world event, from the centre of the Earth. Only the inferior conjunction is accepted: Mercury must be in front of the Sun, not behind it, otherwise a superior conjunction would pass for a transit." },
    find: { op: "minimum", observer: "geocentric",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "planet", name: "mercury" } },
            accept: [ { op: "disc-overlap", front: "b", fromBody: "earth" } ],
            search: { stepSec: 86400, maxDays: 6000 } },
    set: { dome: false, fov: 10, aim: "sun", day: false,
           layers: { sun: true, pl: true, nam: true } },
    hint: "Меркурий пройдёт по диску Солнца; видно ли отсюда — отдельный вопрос."
  },
  {
    id: "mercury-transit-here",
    name: { ru: "Ближайшее прохождение Меркурия отсюда", en: "Next transit of Mercury from here" },
    note: { ru: "То же прохождение, но принимается только если хотя бы часть его застаёт Солнце над горизонтом текущего места.",
            en: "The same transit, but accepted only if at least part of it finds the Sun above the horizon of the current place." },
    find: { op: "minimum", observerBody: "earth",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "planet", name: "mercury" } },
            accept: [ { op: "disc-overlap", front: "b" },
                      { op: "observable-during-overlap",
                        target: { kind: "body", name: "sun" }, stepSec: 300 } ],
            search: { stepSec: 86400, maxDays: 6000 } },
    set: { dome: false, fov: 10, aim: "sun", day: false,
           layers: { sun: true, pl: true, nam: true } },
    hint: "Меркурий на диске Солнца в миг наибольшего сближения центров."
  },
  {
    id: "venus-transit-next",
    name: { ru: "Ближайшее прохождение Венеры", en: "Next transit of Venus" },
    note: { ru: "То же правило для Венеры, из центра Земли. Прохождения Венеры редки — соседние пары разделены веком, — поэтому поиск идёт далеко вперёд суточным шагом: уточняется только локальное сближение, и десятилетия не превращаются в посекундный перебор.",
            en: "The same rule for Venus, from the centre of the Earth. Transits of Venus are rare — neighbouring pairs are a century apart — so the search runs far ahead with a daily step: only a local approach is refined, and decades do not turn into a second-by-second sweep." },
    find: { op: "minimum", observer: "geocentric",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "planet", name: "venus" } },
            accept: [ { op: "disc-overlap", front: "b", fromBody: "earth" } ],
            search: { stepSec: 86400, maxDays: 40000 } },
    set: { dome: false, fov: 10, aim: "sun", day: false,
           layers: { sun: true, pl: true, nam: true } },
    hint: "Венера пройдёт по диску Солнца; видно ли отсюда — отдельный вопрос."
  },
  {
    id: "venus-transit-here",
    name: { ru: "Ближайшее прохождение Венеры отсюда", en: "Next transit of Venus from here" },
    note: { ru: "То же прохождение Венеры, но видимое с текущего места. С иных мест ближайшее может не найтись вовсе в пределах поиска — это ответ, а не отказ: прохождение длится часами, и целые сутки его может не быть над горизонтом.",
            en: "The same transit of Venus, but visible from the current place. From some places the nearest one may not be found at all within the search — that is an answer, not a refusal: a transit lasts hours, and whole days may pass without it being above the horizon." },
    find: { op: "minimum", observerBody: "earth",
            value: { op: "angular-separation",
                     a: { kind: "body", name: "sun" },
                     b: { kind: "planet", name: "venus" } },
            accept: [ { op: "disc-overlap", front: "b" },
                      { op: "observable-during-overlap",
                        target: { kind: "body", name: "sun" }, stepSec: 300 } ],
            /* Глубже мирового нарочно: пары прохождений Венеры разделены
               веком, и с одного места видно далеко не каждое. Из Москвы
               оба ближайших (2117 и 2125) идут ночью целиком, и первое
               видимое — только 2247 год. */
            search: { stepSec: 86400, maxDays: 90000 } },
    set: { dome: false, fov: 10, aim: "sun", day: false,
           layers: { sun: true, pl: true, nam: true } },
    hint: "Венера на диске Солнца в миг наибольшего сближения центров."
  },

];
