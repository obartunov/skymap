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
const _labels = [];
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
  if (typeof mark.text !== "string") плохо("текст не строка");
  if (!mark.anchor || !Number.isFinite(mark.anchor.x) || !Number.isFinite(mark.anchor.y))
    плохо("якорь не число");
  if (!mark.offsetPx || !Number.isFinite(mark.offsetPx.x) || !Number.isFinite(mark.offsetPx.y))
    плохо("сдвиг не число");
  if (typeof mark.font !== "string" || !mark.font) плохо("нет шрифта");
  if (!Number.isFinite(mark.priority)) плохо("приоритет не число");
  if (typeof mark.colorRole !== "string" || !LUMINARY_MARK_STYLE[mark.colorRole])
    плохо(`неизвестная роль «${mark.colorRole}»`);
  if (!Number.isInteger(mark.sourceOrder) || mark.sourceOrder < 0) плохо("дурной sourceOrder");
  return { id: mark.id, kind: mark.kind, text: mark.text,
           anchor: { x: mark.anchor.x, y: mark.anchor.y },
           offsetPx: { x: mark.offsetPx.x, y: mark.offsetPx.y },
           font: mark.font, priority: mark.priority, colorRole: mark.colorRole,
           /* entityId остаётся частью марки: по нему клик по надписи
              находит объект (см. labelHitBoxes ниже) */
           entityId: mark.entityId || null,
           action: mark.action || null, sourceOrder: mark.sourceOrder };
}

/* Временный вход движка (L1): нормализует, назначает порядок появления
   и кладёт в прежний накопитель. Не измеряет, не сортирует, не рисует.
   В L4 тот же порядок будет назначать сборщик одной презентации, а
   накопитель исчезнет. */
function enqueueMarks(marks){
  for (const mark of marks)
    _labels.push(normalizeMark({ ...mark, sourceOrder: _labels.length }));
}

/* ── L2a: чистая раскладка ────────────────────────────────────────────
   layoutLabels(marks, viewport, policy, measure) → { placed, rejected }.
   Ни холста, ни DOM, ни накопителя, ни общего вида: всё, что нужно,
   приходит аргументами. Входной массив не сортируется на месте и марки
   не меняются.

   Алгоритм ДОСЛОВНО прежний, включая ошибочный вертикальный зажим (P1):
   зажим ставит центр в height − h*0.35, а рамка добавляет ещё pad, и
   всякая прижатая к нижней кромке подпись обязательно отбрасывается.
   Это часть эталона совместимости; правка — отдельным коммитом L5.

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
      cx = Math.min(Math.max(cx, w/2 + pad), viewport.width - w/2 - pad);
      cy = Math.min(Math.max(cy, ascent),    viewport.height - descent);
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

/* Зоны РАЗМЕЩЁННЫХ подписей объектов: заполняются раскладкой, потому
   что клик обязан попадать туда, где надпись оказалась на самом деле —
   с учётом сдвигов и отбраковки, а не в расчётное место. */
let labelHitBoxes = [];
let _labelStats = null, _labelDebug = false;
/* V1: движок меток раскладывает по границам КАДРА. Владелец кадра
   объявляет их перед раскладкой; сам движок в общий view не лезет.
   Полный перенос движка — шаг 9, здесь только источник размеров. */
let labelViewport = { width: 0, height: 0 };
function setLabelViewport(viewport){ labelViewport = viewport; }

function flushLabels(){
  if (_labelDebug) _labelStats = {cand: _labels.map(l=>[l.text,l.priority]), placed: []};
  labelHitBoxes = [];
  if (!_labels.length) return;
  _labels.sort((a,b)=> a.priority - b.priority);
  const placed = [];
  const pad = px(2, 0);
  ctx.save();
  ctx.textAlign = "center";
  for (const L of _labels){
    ctx.font = L.font;
    const w = ctx.measureText(L.text).width;
    const h = parseFloat(L.font) || px(12);
    const Lx = L.anchor.x + L.offsetPx.x, Ly = L.anchor.y + L.offsetPx.y;
    // Светила и планеты у края не выбрасываем, а сдвигаем внутрь: потерять
    // Сатурн ради правила об обрезке — плохая мена. Остальные подписи
    // у края лучше не показывать вовсе, чем показать половину слова.
    /* Подпись без своего объекта не рисуем. Светила и планеты у края
       сдвигаются внутрь кадра (см. ниже) — но это правило для тех, кто
       ЕДВА не помещается. Когда мы стали показывать дальше 90° от
       направления взгляда, планета могла оказаться за краем холста вовсе,
       а её имя всё равно прижималось к кромке и висело само по себе.
       Метки сторон света (нулевой приоритет) — исключение: они и должны
       держаться у кромки, когда горизонт ушёл вниз. Это компас, а не
       подпись объекта. */
    if (L.priority > 0 &&
        (Lx < -pad || Lx > labelViewport.width + pad ||
         Ly < -pad || Ly > labelViewport.height + pad)) continue;
    let cx = Lx, cy = Ly;
    if (L.priority <= 2){
      cx = Math.min(Math.max(cx, w/2 + pad), labelViewport.width - w/2 - pad);
      cy = Math.min(Math.max(cy, h*0.85),    labelViewport.height - h*0.35);
    }
    /* pad и по вертикали: без него рамки касались с зазором меньше
       пикселя, и подписи вплотную проходили отбраковку */
    const x0 = cx - w/2 - pad, x1 = cx + w/2 + pad;
    const y0 = cy - h*0.85 - pad, y1 = cy + h*0.35 + pad;
    if (x0 < 0 || x1 > labelViewport.width || y0 < 0 || y1 > labelViewport.height) continue;
    let clash = false;
    for (const q of placed){
      if (x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]){ clash = true; break; }
    }
    if (clash) continue;
    placed.push([x0,y0,x1,y1]);
    if (L.entityId) labelHitBoxes.push({ entityId: L.entityId, text: L.text,
                                         x: cx, y: cy, w, h });
    if (_labelDebug) _labelStats.placed.push(L.text);
    ctx.lineWidth = px(1.3*labelScale, 0);
    ctx.strokeStyle = "rgba(0,0,0,.72)";
    ctx.lineJoin = "round";
    ctx.strokeText(L.text, cx, cy);
    ctx.fillStyle = LUMINARY_MARK_STYLE[L.colorRole];
    ctx.fillText(L.text, cx, cy);
  }
  ctx.restore();
  _labels.length = 0;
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
function viewportSize(){
  const vv = window.visualViewport;
  const w = Math.round((vv && vv.width  > 0 ? vv.width  : 0) || window.innerWidth  || cvs.clientWidth  || 800);
  const h = Math.round((vv && vv.height > 0 ? vv.height : 0) || window.innerHeight || cvs.clientHeight || 600);
  return {w, h};
}
let inputViewport = { cssW: 0, cssH: 0, dpr: 1, w: 0, h: 0 };
function resize(){
  const dpr = Math.min(window.devicePixelRatio||1, 2.5);
  const vp = viewportSize();
  /* Окно — единственный внешний вход раскладки, и читается он только
     здесь. Нет окна (загрузка в безоконной среде, стенды) — нет и
     раскладки: выйти, а не отравить view NaN-ом. Именно этот NaN топтал
     отступы и молча ломал купольную проекцию в голом node. */
  if (!Number.isFinite(vp.w) || !Number.isFinite(vp.h)) return;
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
  inputViewport = setInputViewport({ cssW: vp.w, cssH: vp.h, dpr });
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
  renderNow();
}

/* заря: вложенные окружности (в оригинале 60 ступеней, здесь 96 — на
   современном экране бандинг заметен), blue = 118·(1 − alt/18°) — makegrad.c:79,94 */
const GRAD_TOP = 18, GRAD_STEPS = 96, GRAD_MAX = 118;

