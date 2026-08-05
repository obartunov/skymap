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
                 colorRole: "supernova-mark", priority: 5, action: null });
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
function drawLegend(){
  const u = px(15, 0);            // шаг
  const x0=view.w - u*0.9, y0=view.h - u*2.6;
  ctx.save();
  ctx.font=`${Math.round(u*0.62)}px ui-monospace,Menlo,monospace`;
  ctx.textAlign="center"; ctx.textBaseline="middle";

  // спектральные классы — справа
  for (let i=6;i>=0;i--){
    const x=x0-(6-i)*u;
    ctx.fillStyle=SPECTR[i];
    ctx.beginPath(); ctx.arc(x,y0,u*0.22,0,7); ctx.fill();
    ctx.fillStyle="rgba(200,212,220,.65)";
    ctx.fillText(SPECLAB[i],x,y0+u*0.78);
  }
  // звёздные величины — левее
  const nm=Math.floor(magLimit);
  const xm=x0-7*u-u*0.6;
  for (let i=0;i<=nm;i++){
    const x=xm-(nm-i)*u;
    ctx.fillStyle="#fff";
    ctx.beginPath(); ctx.arc(x,y0,Math.max(0.7,starRadius(i, magLimit)*view.w/1280*0.9),0,7); ctx.fill();
    ctx.fillStyle="rgba(200,212,220,.65)";
    ctx.fillText(String(i),x,y0+u*0.78);
  }
  ctx.restore();
}

/* ── Один маршрут отображения (шаг 7) ────────────────────────────────
   Любое изменение состояния приводит к одному пути: кадр (draw сам
   выводит updateView), затем показания — время и прицел.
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
function renderLabelsFor(frame, display){
  setLabelViewport(frame.viewport);       // границы раскладки — этого кадра
  flushLabels();
}
function renderState(){
  updateView();                            // строит кадр (адаптер до V5)
  const кадр = frame;
  renderCanvas(кадр, state.display);
  renderLabelsFor(кадр, state.display);
  renderUI(state, кадр);
  return кадр;
}
function draw(){ return renderState(); }

function renderCanvas(frame, display){
  /* Индекс попаданий чистится здесь, владельцем кадра, один раз — а не
     внутри слоёв: слои только добавляют цели. */
  hitSpots.length = 0;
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
  trailEngine.append(deriveSolarSystemTrailSamples(frame, frame.scene, state.display));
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
  drawGradientLayer(ctx, frame, state.display);
  /* след — под живыми объектами, поверх фона и зари */
  drawTrailLayer(ctx, trailEngine.snapshot(), state.display);  // вся история — из движка
  drawMilkyWayLayer(ctx, frame, state.display);
  ctx.globalAlpha = 1 - 0.72*frame.sky.level;
  // сетка убрана: горизонта и меток сторон света для ориентировки хватает.
  // Вернуть — раскомментировать здесь, тела drawGrid/drawGridHoriz ниже
  // тоже в комментарии, и добавить кнопку в панель.
  // if (opt.grid===1) drawGridHoriz(frame);
  // else if (opt.grid===2) drawGrid();
  drawBoundariesLayer(ctx, frame, state.display);
  /* фигуры — тот же образец, что границы */
  drawEclipticLayer(ctx, frame, state.display, label);
  /* Линии фигур идут по каталожным местам без собственных движений: к
     1000 году они отстают от звёзд не больше чем на 2.5 угловой минуты,
     это меньше пикселя при обычном поле. На десятках тысяч лет разрыв
     станет виден, и тогда вершины придётся привязать к самим звёздам. */
  drawFiguresLayer(ctx, frame, state.display);
  ctx.globalAlpha = 1;
  drawDsoLayer(ctx, frame.scene.dso, state.display);
  renderLuminaryMarks(ctx, deriveDsoMarks(frame.scene.dso, state.display),
                      luminaryLabelAdapter);          // до звёзд: пятно — фон, звёзды поверх
  drawClusterLayer(ctx, frame.scene.clusters, state.display);
  renderLuminaryMarks(ctx, deriveClusterMarks(frame.scene.clusters, state.display),
                      luminaryLabelAdapter);
  /* Звёзды — тоже слой, который можно погасить. Без них видно чистое
     движение светил: как Солнце, Луна и планеты идут по эклиптике, не
     заслонённые фоном. Ради этого выключатель и заведён. */
  drawStarsLayer(ctx, frame, state.display);
  drawCompareLayer(ctx, frame.scene.compare, state.display);  // где стояли в отмеченный момент
  view.cmpShown = frame.scene.compare.segments.length;         // счётчик для панели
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
    drawPlanetLayer(ctx, frame.scene.planets, state.display);
    renderLuminaryMarks(ctx, derivePlanetMarks(frame.scene.planets, state.display),
                        luminaryLabelAdapter);
    drawSunLayer(ctx, frame.scene.luminaries.sun, state.display);
    drawMoonLayer(ctx, frame.scene.luminaries.moon, state.display);
    renderLuminaryMarks(ctx, deriveLuminaryMarks(frame.scene.luminaries, state.display),
                        luminaryLabelAdapter);
    drawEarthLayer(ctx, frame.scene.luminaries.earth, state.display);
  }
  // Горизонт рисуется всегда: это единственная привязка к месту и
  // направлению. Выключатель был к тому же половинчатым — гасил линию
  // и буквы, но не заливку земли, так что небо от земли отделялось
  // всё равно.
  drawGroundLayer(ctx, frame, state.display);
  drawHorizonLineLayer(ctx, frame, state.display);
  const стороны = deriveHorizonMarks(frame, state.display);
  renderHorizonMarks(ctx, frame, стороны, label);
  /* общий индекс попаданий: метки светил тоже проходят здесь и
     отсеиваются охраной action:null — целей у них нет */
  appendHitTargets(hitSpots,
    [...стороны, ...deriveLuminaryMarks(frame.scene.luminaries, state.display)]);
  ctx.globalAlpha = 1 - 0.72*frame.sky.level;
  renderLuminaryMarks(ctx, deriveFigureMarks(frame.scene.figures, state.display),
                      luminaryLabelAdapter);
  ctx.globalAlpha = 1;
  /* Обод купола не рисуем: это была граница «90° от взгляда», а не край
     неба. Пока горизонт был прибит, обод стоял полукругом внизу и читался
     как рамка карты; теперь картина панорамируется, и такая рамка стала
     бы просто чертой поперёк неба. */
  drawSupernovaLayer(ctx, frame.scene.supernovae, state.display);
  renderLuminaryMarks(ctx, deriveSupernovaMarks(frame.scene.supernovae, state.display),
                      luminaryLabelAdapter);
  drawHoleLayer(ctx, frame.scene.holes, state.display);
  renderLuminaryMarks(ctx, deriveHoleMarks(frame.scene.holes, state.display),
                      luminaryLabelAdapter);
  if (opt.met) drawShowers(frame);
  drawTarget(frame);
  // на низком холсте шкала занимает непропорционально много места
  if (opt.leg && frame.viewport.cssHeight >= 260) drawLegend();
}
function renderUI(state, frame){
  updateHud(frame);
}

