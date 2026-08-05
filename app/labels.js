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
/* Адаптер меток светил к нынешнему движку подписей: прежние цвета по
   ролям, прежний шрифт 13; сам движок — шаг 9. */
const LUMINARY_MARK_STYLE = {
  "sun-mark": "rgba(255,216,94,.9)",  "sun-mark-dim": "rgba(255,216,94,.5)",
  "moon-mark": "rgba(230,232,238,.9)", "moon-mark-dim": "rgba(230,232,238,.5)",
  "earth-mark": "rgba(160,196,240,.95)", "earth-mark-dim": "rgba(160,196,240,.5)",
  "planet-mark": "rgba(226,232,240,.85)", "planet-mark-dim": "rgba(226,232,240,.45)",
  "cluster-mark": "rgba(200,214,196,.9)", "dso-mark": "rgba(206,210,232,.9)",
  "hole-mark": "rgba(198,180,255,.85)", "supernova-mark": "rgba(255,205,150,.9)", "figure-mark": "rgba(232,214,120,.85)",
};
function luminaryLabelAdapter(c, mark){
  /* entityId едет с меткой: по нему клик по надписи находит объект */
  /* шрифт и приоритет размещения — по роду метки: планеты подписаны
     мельче и уступчивее, дословно легаси (12/2 против 13/1) */
  const РОД = { "planet-label": [12, 2], "cluster-label": [11, 4], "dso-label": [11, 4], "hole-label": [12, 5], "supernova-label": [12, 5], "figure-label": [13, null] };
  const [кегль, прио] = РОД[mark.kind] || [13, 1];
  /* null в таблице значит «приоритет несёт сама метка» — у фигур он
     зависит от размера созвездия на экране */
  label(mark.text, mark.anchor.x + mark.offsetPx.x, mark.anchor.y + mark.offsetPx.y,
        LUMINARY_MARK_STYLE[mark.colorRole], прио === null ? mark.priority : прио,
        labelFont(кегль), mark.entityId);
}

/* L0: шрифт — ОБЯЗАТЕЛЬНЫЙ аргумент. Прежде отсутствующий шрифт
   подставлялся из ctx.font, то есть из состояния холста, оставшегося
   от ПРЕДЫДУЩЕГО кадра: подпись эклиптики выходила то 20px, то 30px в
   одном и том же кадре — смотря какой кадр рисовали до него. Пока это
   так, «прежнего изображения» не существует и эталон совместимости
   построить не на чем.
   Проверка — временный сторож разработки: все производители шрифт
   передают, и молчаливый возврат к наследованию должен падать, а не
   рисоваться дефолтом холста. */
function label(text, x, y, style, prio, font, entityId){
  if (!font) throw new Error(`label: шрифт обязателен («${text}»)`);
  _labels.push({text, x, y, style, prio, font, entityId});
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
  if (_labelDebug) _labelStats = {cand: _labels.map(l=>[l.text,l.prio]), placed: []};
  labelHitBoxes = [];
  if (!_labels.length) return;
  _labels.sort((a,b)=> a.prio - b.prio);
  const placed = [];
  const pad = px(2, 0);
  ctx.save();
  ctx.textAlign = "center";
  for (const L of _labels){
    ctx.font = L.font;
    const w = ctx.measureText(L.text).width;
    const h = parseFloat(L.font) || px(12);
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
    if (L.prio > 0 &&
        (L.x < -pad || L.x > labelViewport.width + pad ||
         L.y < -pad || L.y > labelViewport.height + pad)) continue;
    let cx = L.x, cy = L.y;
    if (L.prio <= 2){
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
    ctx.fillStyle = L.style;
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

