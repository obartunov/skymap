/* ══════════════════════════════════════════════════════════════════
   Галактические сверхновые. Показываем, где вспыхивали: SN 1006 была
   ярче всего, что человек записал, а Крабовидная туманность — остаток
   вспышки 1054 года, которую видели днём три недели.
   ══════════════════════════════════════════════════════════════════ */
function drawSNe(){
  const p={x:0,y:0};
  ctx.save();
  ctx.font = labelFont(12);
  ctx.textAlign="center";
  const R = px(4, 0.35);
  for (const S of SNE){
    const v=toCam(S[2],S[3]);
    if (v.alt<0 || v.y<=view.cut) continue;
    project(v,p);
    if (p.x<-30||p.x>view.w+30||p.y<-30||p.y>view.h+30) continue;
    const seen = S[5] < 90;                 // 99 — вспышку не наблюдали
    ctx.globalAlpha = seen ? 0.95 : 0.5;
    ctx.strokeStyle = "rgba(255,190,120,.92)";
    ctx.lineWidth = hair(0.8);
    for (let k=0;k<4;k++){
      const t=k*Math.PI/4;
      ctx.beginPath();
      ctx.moveTo(p.x-Math.cos(t)*R, p.y-Math.sin(t)*R);
      ctx.lineTo(p.x+Math.cos(t)*R, p.y+Math.sin(t)*R);
      ctx.stroke();
    }
    if (opt.nam){
      ctx.fillStyle="rgba(255,205,150,.9)";
      /* пишем имя целиком: «SN 1604», а не голый год — год без «SN»
         читается как что угодно */
      label(seen ? `${S[0]} · ${S[5]>0?"+":""}${S[5]}ᵐ` : S[0],
            p.x, p.y - R*2.1, ctx.fillStyle, 5);
    }
  }
  ctx.restore();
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
    ctx.beginPath(); ctx.arc(x,y0,Math.max(0.7,starRadius(i)*view.w/1280*0.9),0,7); ctx.fill();
    ctx.fillStyle="rgba(200,212,220,.65)";
    ctx.fillText(String(i),x,y0+u*0.78);
  }
  ctx.restore();
}

function draw(){
  updateView();
  updateSky();
  const lv = Math.pow(view.level, 1.5);
  ctx.fillStyle = `rgb(${lerp(0,84,lv)},${lerp(0,132,lv)},${lerp(0,197,lv)})`;
  ctx.fillRect(0,0,view.w,view.h);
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
  if (opt.day) drawGradient();
  if (opt.mw)   drawMilkyWay();
  ctx.globalAlpha = 1 - 0.72*view.level;
  // сетка убрана: горизонта и меток сторон света для ориентировки хватает.
  // Вернуть — раскомментировать здесь, тела drawGrid/drawGridHoriz ниже
  // тоже в комментарии, и добавить кнопку в панель.
  // if (opt.grid===1) drawGridHoriz();
  // else if (opt.grid===2) drawGrid();
  if (opt.bnd)  drawPolys(BOUNDS, "rgba(90,150,110,.5)", hair(0.7));
  /* Линии фигур идут по каталожным местам без собственных движений: к
     1000 году они отстают от звёзд не больше чем на 2.5 угловой минуты,
     это меньше пикселя при обычном поле. На десятках тысяч лет разрыв
     станет виден, и тогда вершины придётся привязать к самим звёздам. */
  if (opt.fig)  drawPolys(FIGPOLYS, "rgba(70,190,110,.72)", hair(1.0));
  ctx.globalAlpha = 1;
  if (opt.dso) drawDSO();          // до звёзд: пятно — фон, звёзды поверх
  if (opt.cl) drawClusters();
  drawStars();
  if (opt.cmp) drawCompare();      // где эти звёзды стояли в отмеченный момент
  /* Светила на быстром ходе не рисуем. Держать разом звёзды, Солнце и
     Луну нельзя: их периоды несоизмеримы, и шага, при котором стоят все
     трое, попросту не существует. Мы держим звёзды — ради них на веках и
     смотрят, — а Солнце тогда проходит тридцать градусов за кадр, Луна
     целый месяц фаз. Это не сведения, а мельтешение, и оно читается как
     дёрганье всей карты. Остановишь ход — светила вернутся на место. */
  if (opt.lum && !fastPlay()){ drawPlanets(); drawLuminaries(); }
  // Горизонт рисуется всегда: это единственная привязка к месту и
  // направлению. Выключатель был к тому же половинчатым — гасил линию
  // и буквы, но не заливку земли, так что небо от земли отделялось
  // всё равно.
  drawGround(); drawHorizon();
  ctx.globalAlpha = 1 - 0.72*view.level;
  if (opt.nam) drawFigureNames();
  ctx.globalAlpha = 1;
  /* Обод купола не рисуем: это была граница «90° от взгляда», а не край
     неба. Пока горизонт был прибит, обод стоял полукругом внизу и читался
     как рамка карты; теперь картина панорамируется, и такая рамка стала
     бы просто чертой поперёк неба. */
  if (opt.sn)  drawSNe();
  if (opt.bh)  drawHoles();
  if (opt.met) drawShowers();
  drawTarget();
  flushLabels();
  // на низком холсте шкала занимает непропорционально много места
  if (opt.leg && view.cssH >= 260) drawLegend();
  updateHud();
}

