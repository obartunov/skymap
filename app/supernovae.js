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
    /* Второе поле у сверхновых — английское имя, а не обозначение
       («Сверхновая Кеплера» и «Kepler's SN»): подпись берёт своё. */
    const общее = { id, entityId: id, name: tr({ ru: имя, en: обозн }), designation: обозн,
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

/* Шкалы величин внизу больше нет. Она была ВТОРЫМ органом одного
   значения: предел величины ставится ползунком в панели, а шкала
   повторяла его семью кружками — и отнимала у неба целую строку нижней
   полосы на любом экране. Ползунок остался единственным хозяином
   предела, и хозяин этот не изменился: setMagnitudeLimit.

   Ключ слоя «leg» из живого словаря ушёл, но в разборе ссылок остался
   отжившим: ссылки на небо люди уже разослали, и падать на чужой старой
   ссылке нельзя (см. app/scene.js). */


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
  appendLabelMarks(marks, deriveApexMarks(frame, display));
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
  const с = display.trail || {};
  return { magnitudeLimit: display.magnitudeLimit,
           lighting: display.lighting,
           redBrightness: display.redBrightness,
           layers: { ...display.layers },
           /* Кому вести след — тоже показание кадра, а не глобаль:
              снимок берётся целиком, иначе кадр считался бы по одному
              набору тел, а рисовался по другому. */
           trail: { selected: !!с.selected, selectedId: с.selectedId || null,
                    bodies: { ...(с.bodies || {}) } } };
}
/* Локальный индекс целей кадра (V4a): новый массив на каждую
   презентацию; опубликованный больше не изменяется — прежний
   глобальный hitSpots чистился в начале следующего кадра, и указатель
   между кадрами оставался ни с чем. */
function buildHitTargets(frame, display){
  const цели = [];
  appendHitTargets(цели, [...deriveHorizonMarks(frame, display),
                          ...deriveMeridianMarks(frame, display),
                          ...deriveApexMarks(frame, display),
                          ...deriveLuminaryMarks(frame.scene.luminaries, display)]);
  /* объектные цели слоёв — тем же снимком display, что и рисунок */
  цели.push(...derivePlanetObjectTargets(frame.scene.planets),
            ...deriveClusterObjectTargets(frame.scene.clusters, display),
            ...deriveDsoObjectTargets(frame.scene.dso, display),
            ...deriveHoleObjectTargets(frame.scene.holes, display),
            ...deriveSupernovaObjectTargets(frame.scene.supernovae, display));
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
  /* ВЫБОРКА — не мельтешение. Правило про быстрые тела написано для
     непрерывного хода, где тело проносится по экрану за кадр. Снимки
     идут раз в семьсот миллисекунд, каждый стоит на экране сам по себе,
     и «прыжок» между ними — это и есть то, что показывают: аналемма
     складывается из отдельных положений Солнца.

     Пока этого различия не было, выборка сама себя и съедала: у
     равноденствий точка аналеммы уходит за снимок на два градуса, то
     есть на сорок пикселей, — правило считало это мельтешением, прятало
     Солнце, а спрятанное Солнце не оставляет точки следа. Половина
     восьмёрки не рисовалась вовсе, и именно это было видно на карте. */
  const идёт = state.playback.running && !state.playback.sampleStepSec;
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
  /* Врезка-календарь лаборатории — поверх неба и до публикации: она
     часть показанного изображения, и указатель должен видеть её в том
     же кадре, что и человек. */
  /* Врезка-аналемма выбирает ДЕНЬ. В опыте с широтой день закреплён, и
     врезка только отнимает место у главного — серпа над горизонтом,
     поэтому там её нет. Механизм не тронут: вернётся вместе с выбором
     дня. */
  if (state.lab && state.lab.active && !(state.latlab && state.latlab.active))
    drawЛабВрезку(ctx, кадр, state.lab);
  /* Годовой навигатор обычной карты — тем же рисовальщиком и поверх
     неба: он часть показанного изображения, и указатель обязан видеть
     его в том же кадре, что и человек. */
  drawАналемму(ctx, кадр);
  /* Полоса суток: место у неё своё — над органом времени, — и берётся
     дверью. Прямоугольник доводом оставлен для проб. */
  if (state.daynight && state.daynight.active)
    drawПолосуСуток(ctx, кадр, state.daynight.rect);
  /* Соседние дуги — под главной: выбранный день должен читаться первым. */
  drawСоседниеДуги(ctx, кадр);
  /* Панорама горизонта — поверх готового кадра, как Земля: своё
     представление со своей развёрткой, а не ветка внутри слоёв неба.
     Цена та же и названа: пока она открыта, небо посчитано впустую. */
  if (state.panorama && state.panorama.active) drawПанораму(ctx, кадр, state, display);
  /* Врезка Земли — вторая половина опыта с широтой: где наблюдатель
     стоит, пока небо показывает, что он оттуда видит. Полноэкранная
     карта не годится: она закрывает небо своим холстом. */
  if (state.latlab && state.latlab.active && !земляОткрыта)
    drawЗемляВрезка(ctx, кадр, зоныЛуны(подписи.labelBoxes));
  renderUI(state, кадр);
  /* публикация — одним присваиванием и ТОЛЬКО после того, как холст,
     подписи и показания дошли до конца: иначе указатель увидел бы
     смесь двух презентаций, а при ошибке — полусобранную */
  /* След кладём в презентацию РЯДОМ с кадром: точки следа — история
     опыта, а не часть неба, и кадр их не считает. Но указателю они
     нужны: у каждой свой день, и человек вправе спросить «а это когда?». */
  presented = { frame: кадр, display, hitTargets: цели, trail: trailEngine.snapshot(),
                labelBoxes: подписи.labelBoxes, id: ++presentationSeq };
  return presented;
}
/* Земля рисуется ПОСЛЕ неба и поверх него. Небо при этом считается
   впустую — его не видно за холстом Земли; это цена простоты, и она
   названа: пока открыта Земля, кадр делает лишнюю работу. Зато у неба не
   появляется ветки «а если сейчас Земля», а у Земли — своего времени. */
function draw(){ const п = renderState(); if (typeof drawEarth === "function") drawEarth(frame); return п; }

function renderCanvas(frame, display){
  /* Индекс попаданий чистится здесь, владельцем кадра, один раз — а не
     внутри слоёв: слои только добавляют цели. */
  const lv = Math.pow(frame.sky.level, 1.5);
  /* След — отдельный накопительный слой (см. render.js): светила кладут
     в буфер тонкую точку, буфер подкладывается под кадр ниже, а сам
     холст стирается каждый кадр. Так аналемма — восьмёрка Солнца,
     снятого раз в сутки, — рисуется бусинами с живым диском на конце. */
  /* Буфер следа стирается по трём поводам: включение следа, показ
     явления (trailWipe) и СМЕНА ОБСТАНОВКИ — места наблюдателя или шага
     времени. Поворот взгляда в этот список больше не входит: точка следа
     хранит направление на небе и проецируется заново, так что накопленное
     переживает и поворот, и зум.

     Сторож стоит здесь, в самом draw, а не в обработчиках: точек
     изменения десяток по трём файлам, и новую забудут — а кадр не
     обманешь. Само ВРЕМЯ в подпись не входит нарочно: ход времени и
     есть то, что след записывает; входит ШАГ, которым он идёт. */
  const вид = deriveTrailContextKey(state, frame, frame.trace);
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
  /* Тень Земли — часть атмосферного фона, и потому идёт сразу за зарёй:
     до горизонта, линий, звёзд, планет, Луны и подписей. Всё, что
     рисуется после, кладётся ПОВЕРХ неё и ею не перекрашивается. */
  drawAntitwilightLayer(ctx, frame, display);
  /* след — под живыми объектами, поверх фона и зари */
  drawTrailLayer(ctx, trailEngine.snapshot(), display, frame.xf);  // вся история — из движка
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
  drawApexLayer(ctx, frame, display);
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
  /* Комета — поверх звёзд, как и прочие объекты переднего плана. */
  drawCometLayer(ctx, frame, display);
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
  /* Знак Солнца — ПОСЛЕ земли. Тело Солнца рисуется выше, вместе с
     прочими телами, и земля его честно срезает; знак же показывает,
     где Солнце, а не изображает его, и срезать его горизонтом значило
     бы снова мерить видимую долю нефизическим размером. */
  drawSunMarkerLayer(ctx, frame.scene.luminaries.sun, display);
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
}
/* Где на этом кадре стоит подпись Луны. Врезке Земли этого довольно:
   она обходит то, за чем наблюдают, а «Луна 15%» — часть показанного
   объекта, не украшение. Берётся из ТОЙ ЖЕ раскладки подписей, которая
   нарисована, — второго счёта прямоугольника нет. */
function зоныЛуны(labelBoxes){
  return (labelBoxes || []).filter(б => б.entityId === "moon")
    .map(б => ({ x: б.x - б.w/2, y: б.y - б.h/2, w: б.w, h: б.h }));
}
function renderUI(state, frame){
  updateHud(frame);
}

