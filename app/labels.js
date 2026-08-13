/* ══════════════════════════════════════════════════════════════════
   Расстановка подписей.
   При широком поле видно четыре десятка созвездий, и подписи начинают
   наезжать друг на друга. Поэтому они не рисуются на месте, а копятся
   и выкладываются одним проходом: по возрастанию приоритета, каждая
   следующая отбрасывается, если её рамка пересеклась с уже выложенной.
   Так же поступают с подписями на картах.
   Приоритеты: 0 стороны света, 1 Солнце и Луна, 2 планеты,
   3 метеорные потоки, 4 созвездия (крупные раньше мелких),
   5 сверхновые и чёрные дыры.
   ══════════════════════════════════════════════════════════════════ */
/* Палитра ролей: производитель называет РОЛЬ, движок знает цвет. Роль —
   часть договора марки, цвет — хозяйство рисования (drawLabels, L3). */
const LUMINARY_MARK_STYLE = {
  "sun-mark": "rgba(255,216,94,.9)",  "sun-mark-dim": "rgba(255,216,94,.5)",
  "moon-mark": "rgba(230,232,238,.9)", "moon-mark-dim": "rgba(230,232,238,.5)",
  "earth-mark": "rgba(160,196,240,.95)", "earth-mark-dim": "rgba(160,196,240,.5)",
  "planet-mark": "rgba(226,232,240,.85)", "planet-mark-dim": "rgba(226,232,240,.45)",
  "cluster-mark": "rgba(200,214,196,.9)", "dso-mark": "rgba(206,210,232,.9)",
  "hole-mark": "rgba(198,180,255,.85)", "supernova-mark": "rgba(255,205,150,.9)",
  "figure-mark": "rgba(232,214,120,.85)",
  /* L1a: стороны света раньше красились по числу в priority (>=100 —
     ярче): теперь яркость названа ролью, а priority значит ровно одно —
     ключ раскладки. */
  "horizon-mark": "rgba(200,212,220,.92)", "horizon-mark-dim": "rgba(200,212,220,.42)",
  "ecliptic-mark": "rgba(232,196,110,.8)", "shower-mark": "rgba(150,230,255,.92)",
};

/* L1a: ЕДИНАЯ форма метки на входе движка. Раньше каждый производитель
   отдавал своё: у одних screen, у других anchor; шрифт назначался
   таблицей внутри движка, приоритет — тоже, и поле priority у самой
   марки значило то яркость, то угловой размер, то ничего. Нормализатор
   принимает только полную форму и падает на неполной: молча
   разложенная метка без шрифта или с NaN-приоритетом — это тихий сдвиг
   картинки, а не мелочь. */
function normalizeMark(mark){
  const плохо = (что) => { throw new Error(`метка ${mark && mark.id}: ${что}`); };
  if (!mark || typeof mark.id !== "string" || !mark.id) плохо("нет id");
  /* Текст — строка ИЛИ пара {ru, en}: производитель из чистой астрономии
     языка не знает и отдаёт обе, перевод ниже. Пустая пара так же
     негодна, как пустая строка. */
  const текстПарой = mark.text && typeof mark.text === "object"
                     && typeof mark.text.ru === "string" && typeof mark.text.en === "string";
  if (typeof mark.text !== "string" && !текстПарой) плохо("текст не строка и не пара языков");
  if (!mark.anchor || !Number.isFinite(mark.anchor.x) || !Number.isFinite(mark.anchor.y))
    плохо("якорь не число");
  if (!mark.offsetPx || !Number.isFinite(mark.offsetPx.x) || !Number.isFinite(mark.offsetPx.y))
    плохо("сдвиг не число");
  if (typeof mark.font !== "string" || !mark.font) плохо("нет шрифта");
  if (!Number.isFinite(mark.priority)) плохо("приоритет не число");
  if (typeof mark.colorRole !== "string" || !LUMINARY_MARK_STYLE[mark.colorRole])
    плохо(`неизвестная роль «${mark.colorRole}»`);
  if (!Number.isInteger(mark.sourceOrder) || mark.sourceOrder < 0) плохо("дурной sourceOrder");
  /* Текст марки может прийти ПАРОЙ {ru, en}: производителю из чистой
     астрономии знать язык нельзя, а подписи всё равно нужны слова. Тут
     их и переводят — на выходе, в одном месте на всех. */
  return { id: mark.id, kind: mark.kind, text: tr(mark.text),
           anchor: { x: mark.anchor.x, y: mark.anchor.y },
           offsetPx: { x: mark.offsetPx.x, y: mark.offsetPx.y },
           font: mark.font, priority: mark.priority, colorRole: mark.colorRole,
           /* entityId остаётся частью марки: по нему клик по надписи
              находит объект (см. labelBoxesFromPlaced ниже) */
           entityId: mark.entityId || null,
           action: mark.action || null, sourceOrder: mark.sourceOrder };
}

/* ── L2a: чистая раскладка ────────────────────────────────────────────
   layoutLabels(marks, viewport, policy, measure) → { placed, rejected }.
   Ни холста, ни DOM, ни накопителя, ни общего вида: всё, что нужно,
   приходит аргументами. Входной массив не сортируется на месте и марки
   не меняются.

   Алгоритм прежний; единственная правка поведения — L5: вертикальный
   зажим учитывает pad, как и горизонтальный (см. ниже).

   Порядок: по возрастанию приоритета, при равенстве — по sourceOrder.
   Раньше равенство разрешала стабильность встроенного sort(), то есть
   порядок вызова слоёв; теперь ключ назван явно.

   box — рамка раскладки (по ней идут отбраковка и столкновения).
   hitBox — прежняя область попадания указателя: она шире по горизонтали
   на постоянные 4 пикселя и симметрична по вертикали, тогда как рамка
   несимметрична. Это РАЗНЫЕ прямоугольники, и на этапе совместимости
   они такими и остаются: объединение — изменение поведения, не перенос. */
function layoutLabels(marks, viewport, policy, measure){
  const pad = policy.padPx, gap = policy.collisionGapPx;
  const порядок = marks.slice()
    .sort((a, b) => (a.priority - b.priority) || (a.sourceOrder - b.sourceOrder));
  const placed = [], rejected = [];
  for (const L of порядок){
    const м = measure(L.text, L.font);
    const w = м.width, h = м.height || policy.fallbackHeightPx;
    const ascent = h*policy.ascentFactor, descent = h*policy.descentFactor;
    const Lx = L.anchor.x + L.offsetPx.x, Ly = L.anchor.y + L.offsetPx.y;
    /* Метки сторон света (нулевой приоритет) — исключение: они и должны
       держаться у кромки, когда горизонт ушёл вниз. Это компас, а не
       подпись объекта. Остальные подписи у края лучше не показывать
       вовсе, чем показать половину слова. */
    if (L.priority > 0 &&
        (Lx < -pad || Lx > viewport.width + pad ||
         Ly < -pad || Ly > viewport.height + pad)){
      rejected.push({ mark: L, reason: "outside-viewport" });
      continue;
    }
    let cx = Lx, cy = Ly;
    /* Светила и планеты у края не выбрасываем, а сдвигаем внутрь:
       потерять Сатурн ради правила об обрезке — плохая мена. */
    if (L.priority <= policy.clampMaxPriority){
      cx = Math.min(Math.max(cx, w/2 + pad),    viewport.width - w/2 - pad);
      /* L5: pad входит и в вертикальный предел. Прежде зажим ставил
         центр в height − descent, а рамка ниже добавляла ещё pad и
         вылезала — всякая прижатая к верхней или нижней кромке подпись
         обязательно отбраковывалась, хотя зажим существовал ровно
         затем, чтобы её сохранить. Пределы выведены из самой рамки:
         y0 = cy − ascent − pad ≥ 0 и y1 = cy + descent + pad ≤ height. */
      cy = Math.min(Math.max(cy, ascent + pad), viewport.height - descent - pad);
    }
    /* pad и по вертикали: без него рамки касались с зазором меньше
       пикселя, и подписи вплотную проходили отбраковку */
    const box = { x0: cx - w/2 - pad, x1: cx + w/2 + pad,
                  y0: cy - ascent - pad, y1: cy + descent + pad };
    if (box.x0 < 0 || box.x1 > viewport.width ||
        box.y0 < 0 || box.y1 > viewport.height){
      rejected.push({ mark: L, reason: "clamped-outside" });
      continue;
    }
    let столкнулась = false;
    for (const q of placed){
      if (box.x0 < q.box.x1 + gap && box.x1 + gap > q.box.x0 &&
          box.y0 < q.box.y1 + gap && box.y1 + gap > q.box.y0){ столкнулась = true; break; }
    }
    if (столкнулась){
      rejected.push({ mark: L, reason: "collision" });
      continue;
    }
    placed.push({ ...L, position: { x: cx, y: cy },
                  metrics: { width: w, height: h, ascent, descent }, box,
                  hitBox: { x0: cx - w/2 - policy.hitPadPx, x1: cx + w/2 + policy.hitPadPx,
                            y0: cy - h*policy.hitHalfHeight, y1: cy + h*policy.hitHalfHeight } });
  }
  return { placed, rejected };
}

let _labelStats = null, _labelDebug = false;

/* Измеритель поверх холста: единственное место, где раскладке нужен
   Canvas. Высота берётся из шрифта — как и прежде; ascent/descent
   считает сама раскладка своими множителями, чтобы геометрия рамки не
   расползлась по двум местам. */
function createCanvasLabelMeasure(c){
  return (text, font) => {
    c.font = font;
    return { width: c.measureText(text).width, height: parseFloat(font) };
  };
}
/* Обстановка раскладки: только те числа, что читает алгоритм. Таблицы
   кеглей, приоритетов и цветов сюда не возвращаются — с L1 они
   принадлежат производителям. */
function currentLabelPolicy(){
  return { padPx: px(2, 0), collisionGapPx: 0, fallbackHeightPx: px(12),
           ascentFactor: 0.85, descentFactor: 0.35, clampMaxPriority: 2,
           hitPadPx: 4, hitHalfHeight: 0.8 };
}
/* Рисование размещённых подписей. Ничего не решает: порядок, места и
   рамки уже посчитаны раскладкой. В L3 станет публичным drawLabels. */
/* L3a: палитра готовится СНАРУЖИ. Роль называет производитель, цвет по
   роли выбирается здесь, и renderer уже ничего не выбирает. Обводка у
   всех ролей одна и та же — это прежнее поведение, а не новая система:
   цвета взяты из старого тела рисования дословно. Ночной режим на
   подписи влияет через тот же холст, что и раньше (пересчёт цвета
   живёт в обёртке холста), поэтому здесь его читать не нужно. */
function currentLabelPalette(){
  const обводка = { strokeStyle: "rgba(0,0,0,.72)",
                    lineWidth: px(1.3*labelScale, 0), lineJoin: "round" };
  const roles = {};
  for (const роль of Object.keys(LUMINARY_MARK_STYLE))
    roles[роль] = { fillStyle: LUMINARY_MARK_STYLE[роль], ...обводка };
  return { roles };
}

/* L3a: ТУПОЙ renderer. Читает только text, font, colorRole, position и
   палитру; порядок берёт как есть. Ничего не сортирует, не измеряет, не
   двигает и не считает рамок — всё решено раскладкой.
   save/restore и textAlign оставлены ровно там, где они были в старом
   теле: изоляция состояния холста — отдельный разговор после гейта. */
function drawLabels(c, placed, palette){
  c.save();
  c.textAlign = "center";
  for (const п of placed){
    const стиль = palette.roles[п.colorRole];
    c.font = п.font;
    c.lineWidth = стиль.lineWidth;
    c.strokeStyle = стиль.strokeStyle;
    c.lineJoin = стиль.lineJoin;
    c.strokeText(п.text, п.position.x, п.position.y);
    c.fillStyle = стиль.fillStyle;
    c.fillText(п.text, п.position.x, п.position.y);
  }
  c.restore();
}

/* Зоны РАЗМЕЩЁННЫХ подписей: клик обязан попадать туда, где надпись
   оказалась на самом деле — с учётом сдвигов и отбраковки, а не в
   расчётное место. Форма прежняя (по ней считает указатель), но берётся
   она из hitBox той же раскладки, что нарисована: заново прямоугольник
   не считается. Копии — чтобы опубликованное нельзя было доломать
   правкой layout после снимка. */
function labelBoxesFromPlaced(placed){
  return placed.filter(п => п.entityId).map(п => ({
    entityId: п.entityId, text: п.text,
    /* середина зоны — она же место подписи; размеры прежней формы
       берутся из метрик той же подписи. Указатель пока добавляет свои
       поля сам (starinfo.js): переход на прямоугольник hitBox — решение
       о поведении, не этот перенос. */
    x: (п.hitBox.x0 + п.hitBox.x1)/2, y: (п.hitBox.y0 + п.hitBox.y1)/2,
    w: п.metrics.width, h: п.metrics.height }));
}

/* L4b: подписи кадра — раскладка, рисование, зоны. Ни общего вида, ни
   накопителей: окно, обстановка и палитра приходят аргументами, а
   результат возвращается вызывающему, который и решает, публиковать ли
   его. Сама функция не сортирует, не измеряет, не зажимает, не считает
   рамок и не отдаёт холсту текстовых команд. */
function renderLabelsFor(c, marks, viewport, policy, palette){
  if (_labelDebug) _labelStats = {cand: marks.map(l => [l.text, l.priority]), placed: []};
  const layout = layoutLabels(marks, viewport, policy, createCanvasLabelMeasure(c));
  drawLabels(c, layout.placed, palette);
  if (_labelDebug) _labelStats.placed = layout.placed.map(п => п.text);
  return { layout, labelBoxes: labelBoxesFromPlaced(layout.placed) };
}

/* Запас под шапку сверху и под полосу азимута со шкалой снизу.
   В устройственных пикселях, потому что вся отрисовка идёт в них. */
/* Запас под шапку и под нижние органы управления. Абсолютные 56 и 74
   CSS-пикселя годятся на нормальном экране, но лист встроенного браузера
   в ландшафте бывает высотой около 200 CSS — там они съедают 65% холста
   и на небо остаётся четверть. Поэтому берём долю от высоты с потолком. */
/* V1b: чистая функция вставок от ДОГОВОРА размеров — CSS-пиксели
   приходят числом, backing-пиксели получаются умножением на dpr.
   Раньше она сама лезла в общий view за высотой. */
function insetsFor(cssHeight, dpr){
  const H = cssHeight;
  return { top: Math.round(Math.min(56, H*0.11)*dpr),
           bot: Math.round(Math.min(74, H*0.16)*dpr) };
}

/* Размер берём из окна, а не из вычисленного CSS: во встроенном браузере
   100dvh обновляется с задержкой или не обновляется вовсе, и при повороте
   холст оставался портретным — ветка ландшафта тогда просто не включалась,
   а карта шла полосой посередине. Здесь размер задаётся явно, в пикселях. */
/* Источник размера. innerHeight во встроенном браузере возвращает высоту
   вместе с областью под полосой приложения, а видно меньше — карта уезжает
   под неё. visualViewport сообщает именно видимую часть, поэтому он в
   приоритете; innerWidth/Height остаются запасным вариантом. */
/* Размер окна берётся из LAYOUT viewport — из того же, по которому
   расставлена вся оболочка (всё на position:fixed; inset:0). Раньше
   ширина и высота читались у visual viewport, и получалось, что начало
   прямоугольника из одной системы координат, а размер из другой. При
   открытой клавиатуре измерено на телефоне: vv 880→555 при client 832,
   то есть холст ужимался, а органы управления оставались по layout и
   уезжали под клавиатуру. Клавиатуру теперь ужимает сам layout viewport
   (interactive-widget=resizes-content), поэтому спрашивать visual
   больше незачем.
   Цена названа вслух: там, где interactive-widget не поддержан (iOS
   Safari), клавиатура не ужмёт карту, а просто накроет её низ — это
   принятая граница, а не недосмотр. Гадать по приметам, «клавиатура ли
   это», мы отказались сознательно.
   Остаток от visual viewport — только запасной путь для сред, где
   documentElement ещё не измерен. */
function viewportSize(){
  /* documentElement может отсутствовать в безоконных средах и стендах —
     тогда работают прежние запасные пути */
  const de = document.documentElement || {};
  const vv = window.visualViewport;
  const w = Math.round(de.clientWidth  || window.innerWidth  ||
                       (vv && vv.width  > 0 ? vv.width  : 0) || cvs.clientWidth  || 800);
  const h = Math.round(de.clientHeight || window.innerHeight ||
                       (vv && vv.height > 0 ? vv.height : 0) || cvs.clientHeight || 600);
  return {w, h};
}
let inputViewport = { cssW: 0, cssH: 0, dpr: 1, w: 0, h: 0 };
/* Раскладка и отрисовка разведены нарочно. Полоса времени узнаёт свою
   высоту уже во время кадра, и раскладку приходится пересчитывать оттуда;
   зови она resize целиком — отрисовка пошла бы вложенно, внутри самой
   себя, и кадр, начатый первым, опубликовался бы последним, со старыми
   отступами. Поэтому relayout только считает и ничего не рисует, а
   пересчитанная раскладка достаётся следующему кадру. */
function relayout(){
  const dpr = Math.min(window.devicePixelRatio||1, 2.5);
  const vp = viewportSize();
  /* Окно — единственный внешний вход раскладки, и читается он только
     здесь. Нет окна (загрузка в безоконной среде, стенды) — нет и
     раскладки: выйти, а не отравить view NaN-ом. Именно этот NaN топтал
     отступы и молча ломал купольную проекцию в голом node. */
  if (!Number.isFinite(vp.w) || !Number.isFinite(vp.h)) return false;
  cvs.style.width  = vp.w + "px";
  cvs.style.height = vp.h + "px";
  /* Единственный DOM-снимок размеров на кадр: договор — cssW/cssH в
     CSS-пикселях, w/h в пикселях холста (backing). Ни один слой больше
     не спрашивает DOM о размерах.
     Политика V4: смена размера физически стирает backing store холста,
     значит показанного изображения больше нет — снимок презентации
     забывается, и указатель молчит до первой удачной перерисовки.
     Держать старую презентацию нельзя: её картинки на экране уже нет.
     Сам resize перерисовывает в конце (renderNow), поэтому обычно
     презентация тут же появляется снова — но если рисование упадёт,
     указатель останется пустым, а не будет отвечать по стёртой
     картинке. Вызов функцией: resize стоит в сборке раньше объявления
     presented, прямое присваивание попало бы во временную мёртвую
     зону. */
  forgetPresentation();
  /* V5c2: размеры уходят в кадр через единственный вход; во view их
     пишет переходное зеркало внутри setInputViewport, не resize. */
  /* Нижний отступ обязан считаться по ТОЙ ЖЕ полосе, которая внизу
     стоит. Правило из insetsFor писалось под прежние мелкие органы; ось
     времени выше, и горизонт вместе со сторонами света ушёл под неё —
     подписи «С», «Ю», «В», «З» просто перестали быть видны. Меряем саму
     полосу и берём большее из двух: правило и её высота с зазором. */
  const полосаCss = dockHeightPx();
  /* Запас над полосой — не для красоты: на линии горизонта стоят
     стороны света, и подпись у них висит НИЖЕ точки. Шести пикселей
     хватало линии и не хватало подписи — «Ю» и «ЮЗ» уходили под полосу
     и обрезались в снимке. Двадцать четыре: подпись плюс её кегль. */
  const низ0 = полосаCss ? Math.round((полосаCss + 24)*dpr) : undefined;
  /* Полоса органов не имеет права съесть карту. Раскрытый список или
     перенос строки делают её сколь угодно высокой, и однажды это уже
     кончилось чёрным экраном: отступ съедал всю высоту, купол сжимался в
     точку, и рисовать было негде. Предел — две пятых холста; дальше
     органы лежат поверх карты, что честнее пустоты. */
  const низ = низ0 === undefined ? undefined
            : Math.min(низ0, Math.round(vp.h*dpr*0.4));
  inputViewport = setInputViewport({ cssW: vp.w, cssH: vp.h, dpr,
    ...(низ === undefined ? {} : { topInset: insetsFor(vp.h, dpr).top,
                                   botInset: Math.max(insetsFor(vp.h, dpr).bot, низ) }) });
  cvs.width = inputViewport.w; cvs.height = inputViewport.h;
  /* Низкий холст: вёрстка сжимается по тому же числу, что и карта.
     Раньше это решал медиазапрос CSS — другой источник, который мог
     разойтись с размером холста именно там, где это опаснее всего. */
  document.body.classList.toggle("short", inputViewport.cssH < 340);
  /* V5c3: центр холста больше не подкладывается вручную. Он часть
     проекции и приходит кадром — renderNow ниже строит кадр, и до
     этого момента читать центр всё равно некому. */
  /* верхний упор ползунка поля зависит от пропорций холста: на его конце
     горизонт обязан влезать целиком, а нужный для этого угол на широком
     экране больше, чем на узком */
  fovEl.max = String(fovWholeSky());
  if (!cam.dome && cam.fov > +fovEl.max) setFov(cam.fov);
  return true;
}
/* Не разложилось — не рисуем: прежде выход без раскладки уносил и
   отрисовку, и это правило нельзя терять при разделении. */
function resize(){ if (relayout()) renderNow(); }

/* заря: вложенные окружности (в оригинале 60 ступеней, здесь 96 — на
   современном экране бандинг заметен), blue = 118·(1 − alt/18°) — makegrad.c:79,94 */
const GRAD_TOP = 18, GRAD_STEPS = 96, GRAD_MAX = 118;

