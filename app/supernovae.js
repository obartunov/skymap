/* ══════════════════════════════════════════════════════════════════
   Галактические сверхновые. Показываем, где вспыхивали: SN 1006 была
   ярче всего, что человек записал, а Крабовидная туманность — остаток
   вспышки 1054 года, которую видели днём три недели.
   ══════════════════════════════════════════════════════════════════ */
/* ── Сцена сверхновых (SN1): каталог SNE — неизменяемый J2000, в кадр
   не копируется. Предела по величине НЕТ (как у дыр): величина в
   максимуме — содержимое подписи и карточки, а не фильтр видимости.
   hasRecordedOutburst — СТАТИЧЕСКОЕ свойство записи (в каталоге 99
   значит «вспышку не наблюдали»), от времени кадра не зависит; магия
   индекса и числа 90 живёт только здесь, в переходнике каталога.
   Границы легаси: горизонт → cut → экран ±30. */
function _snHasRecordedOutburst(S){ return S[5] < 90; }
function deriveSupernovaScene(catalog, frame){
  const f = frame.flat, out = [];
  const R = frame.xf.px(4, 0.35);
  const p = {x:0,y:0};
  for (const S of catalog){
    const [имя, обозн, ra, dec, год, пик, остаток] = S;
    const видели = _snHasRecordedOutburst(S);
    const id = "sn:" + обозн;
    const общее = { id, entityId: id, name: имя, designation: обозн,
                    peakMagnitude: пик, hasRecordedOutburst: видели,
                    styleKey: "supernova" };
    const спрятано = (why) => out.push({ ...общее, glyph: "hidden",
      hiddenReason: why, screen: null, radiusPx: 0, alpha: 0,
      rayWidthPx: 0, labelEligible: false, labelOffsetPx: null, hitRadiusPx: 0 });
    const v = frame.xf.j2000ToCamera(ra, dec);
    if (v.alt < 0){ спрятано("below-horizon"); continue; }
    if (v.y <= frame.xf.cut){ спрятано("behind-camera"); continue; }
    frame.xf.project(v, p);
    if (p.x < -30 || p.x > f.w+30 || p.y < -30 || p.y > f.h+30){
      спрятано("outside-viewport"); continue;
    }
    out.push({ ...общее, glyph: "supernova", hiddenReason: null,
      screen: {x: p.x, y: p.y}, radiusPx: R,
      alpha: видели ? 0.95 : 0.5,          // ненаблюдавшаяся — приглушена
      rayWidthPx: frame.xf.hair(0.8),
      labelEligible: !!имя, labelOffsetPx: { x: 0, y: -R*2.1 },
      hitRadiusPx: frame.xf.px(16, 0.14) });   // ловим по всей звёздочке
  }
  return out;
}

/* Renderer сверхновых (SN2): четыре луча через центр, толщина, alpha и
   радиус — из сцены. Каталога, пределов и проекций внутри нет. */
function drawSupernovaLayer(c, supernovaScene, display){
  if (!display.layers.sn) return;
  const живые = supernovaScene.filter(S => S.glyph !== "hidden");
  if (!живые.length) return;
  c.save();
  for (const S of живые){
    const p = S.screen, R = S.radiusPx;
    c.globalAlpha = S.alpha;
    c.strokeStyle = "rgba(255,190,120,.92)";
    c.lineWidth = S.rayWidthPx;
    for (let k = 0; k < 4; k++){
      const t = k*Math.PI/4;
      c.beginPath();
      c.moveTo(p.x - Math.cos(t)*R, p.y - Math.sin(t)*R);
      c.lineTo(p.x + Math.cos(t)*R, p.y + Math.sin(t)*R);
      c.stroke();
    }
  }
  c.restore();
}

/* Метка сверхновой (SN3): текст дословно легаси — имя целиком и блеск
   в максимуме со знаком; у ненаблюдавшейся — только имя. */
function formatSupernovaMark(item){
  return item.hasRecordedOutburst
    ? `${item.name} · ${item.peakMagnitude > 0 ? "+" : ""}${item.peakMagnitude}ᵐ`
    : item.name;
}
function deriveSupernovaMarks(supernovaScene, display){
  const marks = [];
  if (!display.layers.sn || !display.layers.nam) return marks;
  for (const S of supernovaScene){
    if (S.glyph === "hidden" || !S.labelEligible) continue;
    marks.push({ id: "mark:" + S.id, entityId: S.entityId, kind: "supernova-label",
                 text: formatSupernovaMark(S), anchor: { ...S.screen },
                 offsetPx: { ...S.labelOffsetPx },
                 colorRole: "supernova-mark", font: labelFont(12),
                 priority: 5, action: null });
  }
  return marks;
}

/* Объектные цели сверхновых (SN4): ворота слоя sn, nam безучастен;
   попадание по всей звёздочке — иначе попасть можно только в центр. */
function deriveSupernovaObjectTargets(supernovaScene, display){
  const out = [];
  if (!display.layers.sn) return out;
  for (const S of supernovaScene){
    if (S.glyph === "hidden") continue;
    out.push({ id: S.id, kind: "supernova", entityId: S.entityId,
               anchor: { ...S.screen }, hitRadiusPx: S.hitRadiusPx });
  }
  return out;
}


/* ── шкала величин и спектральных классов (skyc.c:2055-2077) ── */
const SPECLAB=["O","B","A","F","G","K","M"];
/* ── Плашка величин и цветов ──────────────────────────────────────────
   Внизу справа: слева кружки звёздных величин, справа спектральные
   цвета. Прежде она только рассказывала. Теперь ею ещё и работают:

     тап по цифре величины  — показывать звёзды до неё;
     тап по ряду цветов     — включить или выключить спектральный цвет.

   Величины рисуются всегда до шестой, а не до нынешнего предела: иначе
   выбирать было бы не из чего — до чего показано, то и видно. Нынешний
   предел выделен, за ним кружки тусклы, и по плашке сразу читается, что
   именно сейчас на небе. Точная настройка с десятыми долями осталась в
   «Что показывать»: плашка — быстрый выбор, а не второй хозяин. */
const LEGEND_MAX_MAG = 6;

/* Где что лежит — одна геометрия на рисование и на цели: разъедься они,
   палец попадал бы мимо нарисованного. */
function legendGeometry(frame){
  const u = frame.xf.px(15, 0);
  /* Плашка живёт над нижней областью органов, а не у самого края холста:
     низ экрана занят осью времени, и написанное там просто не видно.
     Отступ приходит кадром — той же величиной, которой считается
     горизонт, и второй раз мерить нечего. */
  const x0 = frame.viewport.width - u*0.9;
  /* Отступ считается от НИЗА ОБЛАСТИ ОРГАНОВ и с запасом на подписи под
     кружками и на радиус цели: плашкой теперь работают пальцем, и она
     обязана лежать целиком над полосой, а не касаться её краем. */
  const y0 = frame.viewport.height - frame.viewport.insets.bottom - u*2.4;
  const цвета = [];
  for (let i = 6; i >= 0; i--) цвета.push({ i, x: x0 - (6 - i)*u, y: y0 });
  const xm = x0 - 7*u - u*0.6;
  const величины = [];
  for (let i = 0; i <= LEGEND_MAX_MAG; i++)
    величины.push({ m: i, x: xm - (LEGEND_MAX_MAG - i)*u, y: y0 });
  return { u, цвета, величины };
}

/* Прямоугольник прибора в экранных пикселях холста — ровно тот, что
   обведён рамкой при рисовании. Одна функция и на рисунок, и на границу
   событий: разъедься они, палец за краем плашки не двигал бы карту, а за
   её видимой границей ничего бы не было. Невидимого запаса нет
   намеренно. */
function legendBox(frame){
  const g = legendGeometry(frame), u = g.u;
  const xs = [...g.величины, ...g.цвета].map(т => т.x);
  return { л: Math.min(...xs) - u*0.75, п: Math.max(...xs) + u*0.75,
           в: g.величины[0].y - u*0.75, н: g.величины[0].y + u*1.15 };
}
/* Прибор ли под пальцем. Спрашивают из обработчика указателя: жест,
   начатый внутри прибора, карту не крутит — иначе выбор предельной
   величины уводил бы небо. */
function вПлашке(xПикс, yПикс, frame, display){
  if (!display || !display.layers || !display.layers.leg) return false;
  if (frame.viewport.cssHeight < 260) return false;      // плашки нет вовсе
  const b = legendBox(frame);
  return xПикс >= b.л && xПикс <= b.п && yПикс >= b.в && yПикс <= b.н;
}

function drawLegend(frame, display){
  const g = legendGeometry(frame);
  const u = g.u;
  ctx.save();
  /* Подложка. Без неё плашка тонула в звёздах: на телефоне её попросту
     не нашли — цифры и буквы читались как подписи неба. Раз по ней
     работают пальцем, она обязана выглядеть органом, а не надписью. */
  {
    const xs = [...g.величины, ...g.цвета].map(т => т.x);
    const л = Math.min(...xs) - u*0.75, п = Math.max(...xs) + u*0.75;
    const в = g.величины[0].y - u*0.75, н = g.величины[0].y + u*1.15;
    ctx.fillStyle = "rgba(10,12,16,.72)";
    ctx.strokeStyle = "rgba(150,160,175,.35)";
    ctx.lineWidth = Math.max(1, u*0.03);
    /* Скруглённый прямоугольник есть не везде, а обвод рамкой — простыми
       линиями: они у холста были всегда. */
    ctx.fillRect(л, в, п - л, н - в);
    ctx.beginPath();
    ctx.moveTo(л, в); ctx.lineTo(п, в); ctx.lineTo(п, н);
    ctx.lineTo(л, н); ctx.lineTo(л, в);
    ctx.stroke();
  }
  ctx.font=`${Math.round(u*0.62)}px ui-monospace,Menlo,monospace`;
  ctx.textAlign="center"; ctx.textBaseline="middle";

  // спектральные классы — справа; выключенный цвет показан серым
  for (const т of g.цвета){
    ctx.fillStyle = display.layers.col ? SPECTR[т.i] : "rgba(190,198,206,.5)";
    ctx.beginPath(); ctx.arc(т.x, т.y, u*0.22, 0, 7); ctx.fill();
    ctx.fillStyle = display.layers.col ? "rgba(200,212,220,.65)" : "rgba(200,212,220,.35)";
    ctx.fillText(SPECLAB[т.i], т.x, т.y + u*0.78);
  }
  // звёздные величины — левее; за пределом тускло
  const предел = display.magnitudeLimit;
  for (const т of g.величины){
    const видна = т.m <= Math.floor(предел);
    ctx.fillStyle = видна ? "#fff" : "rgba(255,255,255,.28)";
    ctx.beginPath();
    ctx.arc(т.x, т.y,
            Math.max(0.7, starRadius(т.m, предел)*frame.viewport.width/1280*0.9), 0, 7);
    ctx.fill();
    ctx.fillStyle = видна ? "rgba(200,212,220,.65)" : "rgba(200,212,220,.3)";
    ctx.fillText(String(т.m), т.x, т.y + u*0.78);
  }
  ctx.restore();
}

/* Цели плашки — той же геометрией. Радиус цели больше кружка: попасть
   пальцем в точку в четверть шага нельзя. */
function deriveLegendTargets(frame, display){
  if (!display.layers.leg || frame.viewport.cssHeight < 260) return [];
  const g = legendGeometry(frame), r = g.u*0.62;
  const цели = g.величины.map(т => ({
    id: "legend-mag-" + т.m, kind: "legend-mag", text: `${т.m}\u1d50`,
    x: т.x, y: т.y, r,
    action: { type: "SET_MAGNITUDE_LIMIT", magnitudeLimit: т.m } }));
  /* Ряд цветов делает одно дело, но целей у него столько же, сколько
     кружков: одна широкая цель — это круг, и вниз он полез бы на всю
     свою ширину, ловя нажатия далеко под плашкой. */
  for (const т of g.цвета)
    цели.push({ id: "legend-color-" + т.i, kind: "legend-color", text: "цвет звёзд",
      x: т.x, y: т.y, r, action: { type: "TOGGLE_STAR_COLORS" } });
  return цели;
}

/* ── Один маршрут отображения (шаг 7) ────────────────────────────────
   Любое изменение состояния приводит к одному пути: кадр (draw сам
   выводит rebuildFrame), затем показания — время и прицел.
   Прежде каждый обработчик собирал свой набор вызовов, и пути
   расходились: верхний ползунок синхронизировал всё, панельный — часть,
   а небо перед draw считалось дважды. */
function renderNow(){
  draw();
  syncTimeInputs();
  syncAim();
}

/* Сглаживание для штормовых источников (протяжка пальцем): сколько бы
   событий ни пришло за кадр, рисуем один раз, на ближайшем кадре.
   Состояние обработчик меняет сразу — откладывается только вывод.
   Остальные обработчики зовут renderNow напрямую: их частота и так
   кадровая, а стенды меряют следствие в том же обороте. */
let renderPending = false;
function scheduleRender(){
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => { renderPending = false; renderNow(); });
}

/* ── Слой границ созвездий: ПЕРВЫЙ на договоре шага 8 ────────────────
   Слой получает готовый кадр и display и не читает ни cam, ни view, ни
   opt: рисует через frame.xf, замкнутый на кадр. Контракт прибит
   стендом frame.mjs — кадр чужого вида даёт чужой рисунок при
   безучастных глобалях. По этому образцу переводятся остальные слои. */
function drawFiguresLayer(c, frame, display){
  if (!display.layers.fig) return;
  drawPolysWith(c, frame.xf, FIGPOLYS,
                "rgba(70,190,110,.72)", frame.xf.hair(1.0), frame.xf.j2000ToCamera);
}

function drawBoundariesLayer(c, frame, display){
  if (!display.layers.bnd) return;
  drawPolysWith(c, frame.xf, BOUNDS,
                "rgba(90,150,110,.5)", frame.xf.hair(0.7), frame.xf.j2000ToCamera);
}

/* ── Одна презентация кадра (V3b) ────────────────────────────────────
   deriveFrame зовётся РОВНО один раз, и один и тот же объект уходит на
   холст, в подписи и в интерфейс: побитно похожий, но другой кадр —
   это уже рассинхронизация изображения и показаний. */

/* L4a: ВЕСЬ сбор подписей кадра — в одном месте и в локальный массив.
   Прежде каждый слой добавлял свои марки побочным действием в общий
   накопитель, и порядок подписей был рассыпан по renderCanvas. Порядок
   вызовов здесь ДОСЛОВНО прежний: он и есть sourceOrder, то есть кто
   кого вытеснит при равном приоритете.
   Условия тоже прежние: светила и планеты не собираются на быстром
   ходе, потоки — только при своём слое. */
function appendLabelMarks(target, batch){
  for (const mark of batch)
    target.push(normalizeMark({ ...mark, sourceOrder: target.length }));
}
function collectLabelMarks(frame, display, opts){
  const marks = [];
  appendLabelMarks(marks, deriveEclipticMarks(frame, display));
  appendLabelMarks(marks, deriveDsoMarks(frame.scene.dso, display));
  appendLabelMarks(marks, deriveClusterMarks(frame.scene.clusters, display));
  if (!opts.fastPlay){
    appendLabelMarks(marks, derivePlanetMarks(frame.scene.planets, display));
    appendLabelMarks(marks, deriveLuminaryMarks(frame.scene.luminaries, display));
  }
  appendLabelMarks(marks, deriveHorizonMarks(frame, display));
  appendLabelMarks(marks, deriveMeridianMarks(frame, display));
  appendLabelMarks(marks, deriveFigureMarks(frame.scene.figures, display));
  appendLabelMarks(marks, deriveSupernovaMarks(frame.scene.supernovae, display));
  appendLabelMarks(marks, deriveHoleMarks(frame.scene.holes, display));
  if (display.layers.met) appendLabelMarks(marks, deriveMeteorStreamMarks(frame, display));
  return marks;
}

/* Снимок display (V4b): указатель судит по тем настройкам, при которых
   картинка была нарисована. Живой state.display в презентацию не
   попадает — иначе изменение ползунка без перерисовки меняло бы выбор
   объекта на старом изображении. */
function snapshotDisplay(display){
  return { magnitudeLimit: display.magnitudeLimit,
           lighting: display.lighting,
           redBrightness: display.redBrightness,
           layers: { ...display.layers } };
}
/* Локальный индекс целей кадра (V4a): новый массив на каждую
   презентацию; опубликованный больше не изменяется — прежний
   глобальный hitSpots чистился в начале следующего кадра, и указатель
   между кадрами оставался ни с чем. */
function buildHitTargets(frame, display){
  const цели = [];
  appendHitTargets(цели, [...deriveHorizonMarks(frame, display),
                          ...deriveMeridianMarks(frame, display),
                          ...deriveLuminaryMarks(frame.scene.luminaries, display)]);
  /* объектные цели слоёв — тем же снимком display, что и рисунок */
  цели.push(...derivePlanetObjectTargets(frame.scene.planets),
            ...deriveClusterObjectTargets(frame.scene.clusters, display),
            ...deriveDsoObjectTargets(frame.scene.dso, display),
            ...deriveHoleObjectTargets(frame.scene.holes, display),
            ...deriveSupernovaObjectTargets(frame.scene.supernovae, display),
            ...deriveLegendTargets(frame, display));
  /* опубликованный индекс не меняется: копии точек и действий, чтобы
     ни renderer, ни обработчик события не дописали в показанное */
  return цели.map(ц => ({ ...ц,
    anchor: ц.anchor ? { ...ц.anchor } : undefined,
    action: ц.action ? { ...ц.action } : null }));
}
let presented = null, presentationSeq = 0;
/* Показанного изображения больше нет — забываем презентацию (V4).
   Функция, а не прямое присваивание из адаптера: resize стоит в сборке
   РАНЬШЕ этого объявления, и присваивание попадало бы во временную
   мёртвую зону. */
function forgetPresentation(){ presented = null; }
/* ── Быстрые движения на быстром ходу ─────────────────────────────────
   Мерить надо не «сколько суток за кадр», а насколько меняется КАРТИНКА:
   при двадцати кадрах в секунду небо может быть плавным, если объект
   сдвигается на пиксель, и мельтешить, если Луна прыгает через полэкрана.

   На ста годах за полминуты кадров всего шестьсот, а Луна за это время
   обходит Землю больше тысячи раз. Показать её настоящее движение в
   шестистах кадрах нельзя — это не медленный рендер, а нехватка кадров
   на такую частоту: то же самое, что муар на мелкой сетке. Честного
   выбора два: не рисовать вовсе или рисовать след. Пока первое.

   Правило общее и без имён: у каждого тела меряется, на сколько
   ЭКРАННЫХ пикселей оно ушло с прошлого кадра. Ушло далеко несколько
   кадров подряд — не рисуем, пока не успокоится. Ни «спрятать Луну», ни
   «если больше трёх суток» тут нет: как только масштаб позволит, тело
   вернётся само.

   Числа подобраны на глаз и в догму не возводятся: до трёх пикселей за
   кадр движение плавное, до восьми — ещё читается, дальше начинает
   выглядеть прыжком. Порог берём в пикселях CSS, чтобы плотность экрана
   его не двигала. */
const БЫСТРО_ПИКС = 10;          // за столько экранных пикселей за кадр
const БЫСТРО_ПОДРЯД = 2;         // и столько кадров подряд — уже мельтешение
const СПОКОЙНО_ПОДРЯД = 4;       // а вернуть — только когда успокоится надолго
const _быстрые = new Map();      // id → {где, быстро, спокойно, скрыт}

function подавитьБыстрые(кадр, display){
  /* В новом ходе подавлять нечего: быстрее года за минуту фильма не
     делаем вовсе, а внутри этого предела ничто не прыгает через экран.
     Правило осталось только для прежнего пути со свободной скоростью,
     где век за секунду законен. Уберётся вместе с ним. */
  const идёт = state.playback.running;
  const порог = БЫСТРО_ПИКС*(кадр.viewport.dpr || 1);
  let скрыто = 0;
  const тела = [];
  const л = кадр.scene.luminaries;
  if (л){ тела.push(["sun", л.sun], ["moon", л.moon]); }
  for (const п of кадр.scene.planets || []) тела.push([п.id || п.name, п]);
  for (const [id, т] of тела){
    if (!т) continue;
    const с = _быстрые.get(id) || { где: null, быстро: 0, спокойно: 0, скрыт: false };
    const сейчас = т.screen ? { x: т.screen.x, y: т.screen.y } : null;
    if (!идёт){
      /* Ход встал — показываем всё: решение было про кадры, а кадров
         больше нет. */
      с.быстро = 0; с.спокойно = 0; с.скрыт = false;
    } else if (сейчас || с.где){
      /* Мельтешит не только то, что прыгает по экрану. Тело, которое от
         кадра к кадру то есть, то нет, мельтешит сильнее всего: на ста
         годах за полминуты Луна успевает зайти и взойти между соседними
         кадрами. Появление и исчезновение считаем таким же быстрым
         движением — мерило одно, картинка. */
      const появилось = !!сейчас !== !!с.где;
      const шаг = (сейчас && с.где)
        ? Math.hypot(сейчас.x - с.где.x, сейчас.y - с.где.y) : Infinity;
      if (появилось || шаг > порог){ с.быстро++; с.спокойно = 0; }
      else { с.спокойно++; с.быстро = 0; }
      /* Прячем после нескольких быстрых кадров подряд, а возвращаем
         только после нескольких спокойных. Без этого запаса выборка
         сама себя обманывает: тело прыгает вразнобой, изредка попадая
         близко к прежнему месту, и мигало бы вдвое хуже прежнего. */
      if (!с.скрыт && с.быстро >= БЫСТРО_ПОДРЯД) с.скрыт = true;
      else if (с.скрыт && с.спокойно >= СПОКОЙНО_ПОДРЯД) с.скрыт = false;
    }
    /* Место запоминаем ДО сокрытия: иначе следующий кадр сравнивать не с
       чем, и тело не вернулось бы никогда. */
    с.где = сейчас;
    _быстрые.set(id, с);
    if (с.скрыт){
      /* Прячем ровно тем же способом, что и всё невидимое: сцена говорит
         «нет», и ни рисунок, ни подписи, ни цели о теле не узнают.
         Причина названа своя. */
      т.glyph = "hidden"; т.hiddenReason = "too-fast";
      т.alpha = 0; т.screen = null; т.trailEligible = false;
      скрыто++;
    }
  }
  state.playback.fastHidden = скрыто;
}

function renderState(){
  const display = snapshotDisplay(state.display);
  rebuildFrame();                          // новый кадр на эту презентацию
  const кадр = frame;
  /* Что не показать плавно на этом масштабе времени — не показываем
     вовсе: рисунок, подписи и цели строятся уже без него. */
  подавитьБыстрые(кадр, display);
  const цели = buildHitTargets(кадр, display);
  const марки = collectLabelMarks(кадр, display, { fastPlay: fastPlay() });
  renderCanvas(кадр, display);
  /* подписи кадра: окно, обстановка и палитра — аргументами; результат
     возвращается сюда и публикуется вместе с остальной презентацией */
  const подписи = renderLabelsFor(ctx, марки, кадр.viewport,
                                  currentLabelPolicy(), currentLabelPalette());
  renderUI(state, кадр);
  /* публикация — одним присваиванием и ТОЛЬКО после того, как холст,
     подписи и показания дошли до конца: иначе указатель увидел бы
     смесь двух презентаций, а при ошибке — полусобранную */
  presented = { frame: кадр, display, hitTargets: цели,
                labelBoxes: подписи.labelBoxes, id: ++presentationSeq };
  return presented;
}
function draw(){ return renderState(); }

function renderCanvas(frame, display){
  /* Индекс попаданий чистится здесь, владельцем кадра, один раз — а не
     внутри слоёв: слои только добавляют цели. */
  const lv = Math.pow(frame.sky.level, 1.5);
  /* След — отдельный накопительный слой (см. render.js): светила кладут
     в буфер тонкую точку, буфер подкладывается под кадр ниже, а сам
     холст стирается каждый кадр. Так аналемма — восьмёрка Солнца,
     снятого раз в сутки, — рисуется бусинами с живым диском на конце. */
  /* Буфер следа стирается по трём поводам: включение следа, показ
     явления (trailWipe) и ПОВОРОТ ВЗГЛЯДА. Рисунок следа живёт в
     экранных координатах; двинул ползунок высоты — и накопленное
     перестало соответствовать виду. Сторож стоит здесь, в самом draw,
     а не в обработчиках: точек изменения взгляда десяток по трём
     файлам, и новую забудут — а кадр не обманешь. Подпись вида — всё,
     от чего зависит место рисунка на экране; ВРЕМЯ в неё не входит
     нарочно: ход времени и есть то, что след записывает. */
  const вид = deriveTrailContextKey(state, frame);
  if (opt.trail && вид !== drawnView) trailWipe = true;
  drawnView = вид;
  if (trailWipe){ trailWipe = false; trailEngine.clear("owner-wipe"); }
  /* владелец кадра кормит историю: точки текущего момента — в движок;
     append из слоёв и playback запрещён */
  trailEngine.append(deriveSolarSystemTrailSamples(frame, frame.scene, display));
  /* Главный холст стирается ВСЕГДА — след живёт в своём буфере и
     подкладывается под кадр ниже. */
  ctx.fillStyle = `rgb(${lerp(0,84,lv)},${lerp(0,132,lv)},${lerp(0,197,lv)})`;
  ctx.fillRect(0, 0, frame.viewport.width, frame.viewport.height);
  /* Обрезки по кругу больше нет. Она держала картину внутри «90° от
     направления взгляда», и это сводило на нет расширение обзора: полоса
     над зенитом оставалась чёрной, хотя view.cut уже пускал до 110°.
     Хуже того, подписи рисуются после снятия обрезки — и висели в этой
     пустоте сами по себе, без своих объектов. Теперь всё рисуется по
     одному правилу: докуда пускает view.cut, дотуда и видно. */
  /* Заря — часть режима «Как видно», а не отдельный выключатель. Прежде
     она была своей кнопкой, и получалось скрытое сцепление: жмёшь
     освещение — меняется свечение у горизонта, хотя «Зарю» не трогал.
     Разгадка простая: в «Как видно» свечение считается от Солнца и
     глубокой ночью его нет вовсе, а «Всегда ночь» рисовала постоянную
     синеву у горизонта — рассвет, которого не бывает. Теперь режим один
     и решает всё: звёздная карта — без свечения, «как видно» — со
     свечением, каким оно есть в этот час. */
  drawGradientLayer(ctx, frame, display);
  /* след — под живыми объектами, поверх фона и зари */
  drawTrailLayer(ctx, trailEngine.snapshot(), display);  // вся история — из движка
  drawMilkyWayLayer(ctx, frame, display);
  ctx.globalAlpha = 1 - 0.72*frame.sky.level;
  /* Сетки нет: горизонта и меток сторон света для ориентировки хватает, а
     координатной разметке отвечают отдельные линии — эклиптика, экватор,
     меридиан. Тела drawGrid и drawGridHoriz удалены вместе с закомментированными
     вызовами: код, который годами лежит «на случай возврата», отвечает на
     вопрос, которого никто не задаёт. */
  drawBoundariesLayer(ctx, frame, display);
  /* фигуры — тот же образец, что границы */
  drawEclipticLayer(ctx, frame, display);
  drawEquatorLayer(ctx, frame, display);
  drawMeridianLayer(ctx, frame, display);
  drawPhenomenonLayer(ctx, frame, state);
  /* Линии фигур идут по каталожным местам без собственных движений: к
     1000 году они отстают от звёзд не больше чем на 2.5 угловой минуты,
     это меньше пикселя при обычном поле. На десятках тысяч лет разрыв
     станет виден, и тогда вершины придётся привязать к самим звёздам. */
  drawFiguresLayer(ctx, frame, display);
  ctx.globalAlpha = 1;
  drawDsoLayer(ctx, frame.scene.dso, display);
  drawClusterLayer(ctx, frame.scene.clusters, display);
  /* Звёзды — тоже слой, который можно погасить. Без них видно чистое
     движение светил: как Солнце, Луна и планеты идут по эклиптике, не
     заслонённые фоном. Ради этого выключатель и заведён. */
  drawStarsLayer(ctx, frame, display);
  drawCompareLayer(ctx, frame.scene.compare, display);  // где стояли в отмеченный момент
  /* Светила на быстром ходе не рисуем. Держать разом звёзды, Солнце и
     Луну нельзя: их периоды несоизмеримы, и шага, при котором стоят все
     трое, попросту не существует. Мы держим звёзды — ради них на веках и
     смотрят, — а Солнце тогда проходит тридцать градусов за кадр, Луна
     целый месяц фаз. Это не сведения, а мельтешение, и оно читается как
     дёрганье всей карты. Остановишь ход — светила вернутся на место. */
  /* Светила разделены: Солнце, Луна и планеты гасятся порознь. Одним
     выключателем нельзя было оставить одно Солнце — а именно это нужно
     для аналеммы: Луна за год наследит поперёк всей восьмёрки. */
  if (!fastPlay()){
    drawPlanetLayer(ctx, frame.scene.planets, display);
    drawSunLayer(ctx, frame.scene.luminaries.sun, display);
    drawMoonLayer(ctx, frame.scene.luminaries.moon, display);
    drawEarthLayer(ctx, frame.scene.luminaries.earth, display);
  }
  // Горизонт рисуется всегда: это единственная привязка к месту и
  // направлению. Выключатель был к тому же половинчатым — гасил линию
  // и буквы, но не заливку земли, так что небо от земли отделялось
  // всё равно.
  drawGroundLayer(ctx, frame, display);
  drawHorizonLineLayer(ctx, frame, display);
  /* цели сторон света строит владелец презентации (V4a); здесь только
     рисование */
  ctx.globalAlpha = 1 - 0.72*frame.sky.level;
  ctx.globalAlpha = 1;
  /* Обод купола не рисуем: это была граница «90° от взгляда», а не край
     неба. Пока горизонт был прибит, обод стоял полукругом внизу и читался
     как рамка карты; теперь картина панорамируется, и такая рамка стала
     бы просто чертой поперёк неба. */
  drawSupernovaLayer(ctx, frame.scene.supernovae, display);
  drawHoleLayer(ctx, frame.scene.holes, display);
  if (opt.met) drawShowers(frame);
  drawTarget(frame);
  // на низком холсте шкала занимает непропорционально много места
  if (display.layers.leg && frame.viewport.cssHeight >= 260) drawLegend(frame, display);
}
function renderUI(state, frame){
  updateHud(frame);
}

