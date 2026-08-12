/* ══════════════════════════════════════════════════════════════════
   Управление: тянуть — повернуть голову, щипок/колесо — поле зрения
   ══════════════════════════════════════════════════════════════════ */
const pts = new Map();
let last=null, pinch0=null, hintTimer=null;
/* Ось жеста: null — ещё не решено, "x" — только поворот, "y" — только
   наклон, "free" — по косой. Путь от начала жеста копится отдельно. */
let axis = null, dragX = 0, dragY = 0, az0 = 0, alt0 = 0;

function fadeHint(){
  const h=document.getElementById("hint");
  if (hintTimer) return;
  hintTimer = setTimeout(()=>{ h.style.opacity="0"; },400);
}
let tapStart = null, tapMoved = 0;
/* Плашка величин и цветов нарисована на том же холсте, что и небо, но
   прибор она настоящий: по цифре ставят предел, по ряду цветов включают
   спектр. Значит жест, НАЧАТЫЙ в её прямоугольнике, картой быть не
   должен — иначе выбор величины уводил бы небо из-под пальца. Тап при
   этом работает как прежде: он разбирается в singleTap по целям.

   Граница ровно по видимому прямоугольнику, без невидимого запаса: сразу
   за рамкой карта тянется как обычно. */
function жестДляПлашки(e){
  const dpr = dprNow();
  const r = cvs.getBoundingClientRect ? cvs.getBoundingClientRect() : { left: 0, top: 0 };
  return вПлашке((e.clientX - r.left)*dpr, (e.clientY - r.top)*dpr,
                 frame, presented && presented.display);
}
let жестВПлашке = false;
cvs.addEventListener("pointerdown", e=>{
  /* Захват указателя не везде есть: без него протяжка всё равно работает,
     а вот исключение здесь обрывало бы весь обработчик нажатия. */
  try { cvs.setPointerCapture(e.pointerId); } catch {}
  if (pts.size===0){ tapStart={x:e.clientX,y:e.clientY}; tapMoved=0;
                     axis=null; dragX=0; dragY=0; az0=cam.azimuthNorthDeg; alt0=cam.altitudeDeg;
                     жестВПлашке = жестДляПлашки(e); }
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  cvs.classList.add("drag");
  document.getElementById("panel").classList.add("hide");
  if (pts.size===2){
    const [a,b]=[...pts.values()];
    pinch0={d:Math.hypot(a.x-b.x,a.y-b.y), fov:cam.fov, zoom:cam.zoom};
  }
  last={x:e.clientX,y:e.clientY};
  fadeHint();
});
cvs.addEventListener("pointermove", e=>{
  if (!pts.has(e.pointerId)) return;
  /* Жест начался в приборе — небо не трогаем вовсе: ни поворотом, ни
     щипком. Палец в приборе принадлежит прибору. */
  if (жестВПлашке){ pts.set(e.pointerId, {x:e.clientX, y:e.clientY}); return; }
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});

  if (pts.size===2 && pinch0){
    const [a,b]=[...pts.values()];
    const d=Math.hypot(a.x-b.x,a.y-b.y);
    const k = pinch0.d/Math.max(d,1);
    if (cam.dome){
      if (Math.abs(Math.log(k)) < 0.06) return;   // порог, чтобы не срываться с двух пальцев
      setZoom((pinch0.zoom || 1) / k);            // щипок шире — ближе
      return;
    }
    setFov(pinch0.fov * k);
    return;
  }
  if (!last) return;
  /* Градусов на пиксель считаем из самой проекции, а не из поля зрения:
     точка на угловом расстоянии θ ложится на радиус K·tan(θ/2), значит у
     центра один экранный пиксель стоит 2/K радиан. Прежняя формула для
     купола брала 180°, делённые на ширину окна, и промахивалась вдвое —
     в портрете небо убегало от пальца, в ландшафте отставало. Заодно
     одна формула на оба режима: K уже учитывает и поле, и увеличение.

     Небо идёт за пальцем по обеим осям. */
  const degPerPx = frame.xf.screenDeltaToDeg(2*dprNow());   // экранный сдвиг → градусы, из кадра
  /* Поворот по азимуту идёт вокруг зенита, и та же дуга сдвигает высокую
     звезду слабее — на косинус высоты; у самого зенита сдвиг обращается в
     ноль. Поэтому азимут крутим быстрее ровно во столько же раз, иначе
     при взгляде вверх протяжка вязнет. Ниже 0.25 не опускаемся: у зенита
     деление на косинус ушло бы в бесконечность и небо срывалось бы. */
  const byAlt = Math.max(0.25, Math.cos(cam.altitudeDeg*D2R));
  let dx = e.clientX-last.x, dy = e.clientY-last.y;
  tapMoved += Math.hypot(dx, dy);
  /* Ось выбирается один раз за жест. Ведут пальцем вбок — небо только
     поворачивается, вверх-вниз — только наклоняется. Пока наклон почти
     ничего не двигал, косые смахивания сходили с рук; теперь он двигает
     столько же, сколько поворот, и всякий случайный уклон пальца уводил
     высоту. Решаем по накопленному пути от начала жеста, а не по
     последнему шагу: одно дрожащее движение иначе перебрасывало бы ось.
     Порог — вдвое: явное преобладание, а не случайный перевес; жест по
     косой остаётся свободным. */
  dragX += dx; dragY += dy;
  if (axis === null && Math.hypot(dragX, dragY) > 14){
    axis = Math.abs(dragX) > 2*Math.abs(dragY) ? "x"
         : Math.abs(dragY) > 2*Math.abs(dragX) ? "y" : "free";
    /* Первые пиксели до решения успели сдвинуть обе оси — возвращаем ту,
       которую жест не выбрал, к значению на начало жеста. Иначе уклон в
       эти четырнадцать пикселей всё равно уводил бы высоту на полградуса. */
    if (axis === "x") cam.altitudeDeg = alt0;
    else if (axis === "y") cam.azimuthNorthDeg = az0;
  }
  if (axis === "x") dy = 0;
  else if (axis === "y") dx = 0;
  cam.azimuthNorthDeg  = norm360(cam.azimuthNorthDeg  - dx*degPerPx/byAlt);
  setAltitude(cam.altitudeDeg + dy*degPerPx);
  last={x:e.clientX,y:e.clientY};
  scheduleRender();          // протяжка шлёт событий больше, чем кадров
});
/* Тапы по небу. Одинарный — поворот на метку сторон света под пальцем;
   по объекту карточку даёт starinfo.js, по пустому месту не происходит
   ничего. Двойной — показать/спрятать меню.
   Паузы тапом больше нет: тап отдан карточке, а ход останавливает
   кнопка на карте, видимая пока время идёт. Одинарное действие
   выполняется с задержкой 280 мс: иначе первый тап двойного успевал бы
   сработать сам по себе. */
let tapTimer = 0, tapPrev = null;
function singleTap(cx, cy){
  /* Пока карта мигает между эпохами, первый тап по небу её останавливает:
     это самое частое желание, и искать для него орган человек не должен. */
  if (state.time.blink){ stopBlink(); return; }
  const dpr = dprNow();
  const r = cvs.getBoundingClientRect ? cvs.getBoundingClientRect() : {left:0, top:0};
  const x = (cx - r.left)*dpr, y = (cy - r.top)*dpr;
  for (const h of (presented ? presented.hitTargets : [])){
    if (Math.hypot(x-h.x, y-h.y) <= h.r){
      /* цель несёт декларативное действие; камера меняется командой */
      if (h.action.type === "SET_CAMERA_AZIMUTH"){
        cam.azimuthNorthDeg = norm360(h.action.azimuthNorthDeg);
        if (cam.dome) cam.altitudeDeg = clamp(cam.altitudeDeg, 0, 90);
        renderNow();
        note(`Поворот на ${h.text}`, 1600);
      } else if (h.action.type === "SET_MAGNITUDE_LIMIT"){
        /* Плашка величин — быстрый выбор: тап по цифре ставит предел.
           Хозяин величины один, setMagnitudeLimit, он же двигает ползунок
           в панели — иначе панель врала бы. */
        setMagnitudeLimit(h.action.magnitudeLimit);
        note(`Звёзды до ${h.action.magnitudeLimit}\u1d50`, 1600);
      } else if (h.action.type === "SHOW_SIDEREAL"){
        /* Подпись на меридиане — второй вход к тому же показанию, что и
           число в шапке: карточка одна на оба. */
        showInfoCard({ kind: "звёздное время", entityId: "sidereal" }, cx, cy);
      } else if (h.action.type === "TOGGLE_STAR_COLORS"){
        setLayer("col", !opt.col);
        note(opt.col ? "Спектральный цвет звёзд" : "Звёзды без цвета", 1600);
      }
      return;
    }
  }
}
function endPtr(e){
  // короткое нажатие без протяжки — тап, а не поворот
  if (pts.size===1 && tapStart && tapMoved < 10){
    const now = e.timeStamp || Date.now();
    if (tapPrev && now - tapPrev.t < 300 &&
        Math.hypot(e.clientX - tapPrev.x, e.clientY - tapPrev.y) < 30){
      clearTimeout(tapTimer); tapTimer = 0; tapPrev = null;   // двойной
      setMenu(document.getElementById("panel").hidden);
    } else {
      tapPrev = {x: e.clientX, y: e.clientY, t: now};
      const cx = e.clientX, cy = e.clientY;
      tapTimer = setTimeout(()=>{ tapTimer = 0; tapPrev = null; singleTap(cx, cy); }, 280);
    }
  }
  tapStart = null;
  pts.delete(e.pointerId);
  if (pts.size<2) pinch0=null;
  if (pts.size===0){
    last=null; cvs.classList.remove("drag");
    document.getElementById("panel").classList.remove("hide");
  }
}
cvs.addEventListener("pointerup",endPtr);
cvs.addEventListener("pointercancel",endPtr);

/* Зум в Горизонте — прибор, а не глаз: бинокль или желание разобраться,
   например увидеть Алькор рядом с Мицаром (11.6′ — при обычном взгляде
   это два пикселя, нужно около десяти крат). Раньше любое движение
   колеса молча выбрасывало в Карту: режим менялся без спроса, пропадали
   стороны света. Теперь Горизонт остаётся Горизонтом, а увеличивает
   только зум.
   Верхний предел — телескопический; ниже единицы не пускаем: глаз и
   есть единица, а дальше пошли бы пустые поля. */
const ZOOM_MAX = 60;
/* Отдаление. Единица — глаз: столько человек и охватывает. Но смотреть
   иногда хочется шире — увидеть всё небо разом, от горизонта до
   горизонта. Предел отдаления не число, а смысл: дальше некуда, когда
   в кадр целиком встало полушарие, то есть сто восемьдесят градусов по
   азимуту и вся высота от горизонта до зенита. Отсюда и считаем.
   В ландшафте это почти единица — там 180° и так в кадре; в портрете
   около 0.4, потому что кадр узкий. */
function zoomFloor(){
  /* Мера — «всё небо в кадре»; считает кадр, вводу коэффициент K не
     нужен. До первого кадра — единица, как и прежде при K<=0. */
  return frame ? frame.xf.wholeSkyFitFraction(cam.zoom) : 1;
}
function setZoom(z){
  const nz = clamp(z, zoomFloor(), ZOOM_MAX);
  if (nz === cam.zoom) return;
  cam.zoom = nz;
  renderNow();
}

cvs.addEventListener("wheel", e=>{
  e.preventDefault();
  if (cam.dome){ setZoom(cam.zoom * Math.exp(-e.deltaY*0.0012)); fadeHint(); return; }
  setFov(cam.fov * Math.exp(e.deltaY*0.0012));
  fadeHint();
},{passive:false});

/* Клавиши карты не должны работать, пока человек набирает текст. Иначе
   «-» в поле даты уходил в уменьшение зума и гасился preventDefault —
   год до нашей эры было не набрать вовсе; стрелки в любом поле вертели
   небо вместо каретки, а на ползунках отменяли их собственный ход.
   Поле поиска спасалось своим stopPropagation, у остальных его не было. */
function isTyping(el){
  if (!el) return false;
  if (el.isContentEditable) return true;
  const t = (el.tagName || "").toUpperCase();
  if (t === "TEXTAREA" || t === "SELECT") return true;
  if (t !== "INPUT") return false;
  return !["button","submit","reset","checkbox","radio"].includes((el.type||"text").toLowerCase());
}
/* Ползунок, которого коснулись пальцем или мышью, забирает себе фокус, а
   вместе с ним и стрелки. Полоса высоты стоит вертикально, и вертикальный
   ползунок в браузерах слушает ВСЕ четыре стрелки — поэтому после правки
   высоты «влево-вправо» начинали менять высоту вместо поворота неба.
   Отпустили ползунок — снимаем с него фокус, стрелки возвращаются карте.
   Тому, кто дошёл до ползунка табуляцией, фокус остаётся: там стрелки и
   должны двигать ползунок. */
addEventListener("pointerup", e=>{
  const t = e.target;
  if (t && t.tagName === "INPUT" && t.type === "range" && t.blur) t.blur();
}, true);
addEventListener("keydown", e=>{
  if (isTyping(e.target)) return;
  const step = e.shiftKey ? 10 : 2;
  const lo = cam.dome?0:-20;
  if (e.key==="ArrowLeft")  { cam.azimuthNorthDeg=norm360(cam.azimuthNorthDeg-step); renderNow(); }
  else if (e.key==="ArrowRight"){ cam.azimuthNorthDeg=norm360(cam.azimuthNorthDeg+step); renderNow(); }
  else if (e.key==="ArrowUp")   { cam.altitudeDeg=clamp(cam.altitudeDeg+step,lo,90); renderNow(); }
  else if (e.key==="ArrowDown") { cam.altitudeDeg=clamp(cam.altitudeDeg-step,lo,90); renderNow(); }
  else if (e.key==="+"||e.key==="="){ if(cam.dome) setZoom(cam.zoom*1.15); else setFov(cam.fov/1.15); }
  else if (e.key==="-"){ if(cam.dome) setZoom(cam.zoom/1.15); else setFov(cam.fov*1.15); }
  else return;
  e.preventDefault();
});

const altEl=document.getElementById("alt");
function syncAim(){
  altEl.value = cam.altitudeDeg.toFixed(1);
  // azEl.value = (((cam.azimuthNorthDeg+180)%360)+360)%360;   // ползунок направления
}
/* Высота — одной дверью: и ползунок, и протяжка, и концы полосы идут
   сюда. Здесь же живёт правило перехода: в Карте опустили взгляд до
   горизонта — значит смотрят с земли, и это Горизонт. Прижатый вид тем и
   отличается, что горизонт у него лежит внизу, а не где придётся.

   Переход только СВЕРХУ ВНИЗ и только из Карты: обратно человек выходит
   сам, кнопкой, иначе прибор дёргался бы у нуля туда-сюда. */
function setAltitude(deg){
  const было = cam.altitudeDeg;
  const низ = cam.dome ? 0 : -20;
  cam.altitudeDeg = clamp(deg, низ, 90);
  if (!cam.dome && было > 0 && cam.altitudeDeg <= 0){
    setDome(true, false);
    note("Взгляд опущен к горизонту — это Горизонт", 2500);
  }
  renderNow();
  return cam.altitudeDeg;
}
altEl.addEventListener("input", ()=>{ setAltitude(+altEl.value); });
/* Концы полосы — кнопки: разом уехать к горизонту или в зенит. В Карте
   можно смотреть и ниже горизонта, но конец полосы означает ноль, а не
   предел камеры: «горизонт» и есть горизонт. */
{
  const jump = (deg) => { setAltitude(deg); };
  /* Слушаем pointerup, а не click. После протяжки ползунка соседнее
     нажатие click иногда не доходит вовсе: браузеры гасят его, считая
     продолжением жеста, — а на pointerup это не распространяется.
     Проверить это на безголовом DOM нельзя, там доходит и то и другое,
     поэтому берём событие, которое приходит раньше и надёжнее.
     click оставлен для клавиатуры: пробел и ввод шлют его без
     указателя. Метка времени гасит второе срабатывание пары. */
  /* Слушаем pointerup, а не только click. После протяжки ползунка
     соседнее нажатие click иногда не доходит вовсе: браузеры гасят его,
     считая продолжением жеста. На безголовом DOM это не проверить —
     там доходит и то и другое, — поэтому берём событие, которое
     приходит раньше и надёжнее, а click оставляем для клавиатуры:
     пробел и ввод шлют его без указателя.
     Пару «pointerup + свой click» считаем одним нажатием по признаку
     происхождения, а не по времени: сравнивать метку времени события с
     часами нельзя, они отсчитывают от разного. */
  const bind = (id, deg) => {
    const b = document.getElementById(id);
    let byPointer = false;
    b.addEventListener("pointerdown", ()=>{ byPointer = false; });
    b.addEventListener("pointerup",   ()=>{ byPointer = true;  jump(deg); });
    b.addEventListener("click",       ()=>{
      if (byPointer){ byPointer = false; return; }   // это click от того же жеста
      jump(deg);                                     // значит, с клавиатуры
    });
  };
  bind("toZenith", 90);
  bind("toHorizon", 0);
}
/* Проводка ползунка направления. Сам ползунок закомментирован в
   src/index.html; направление задаётся протяжкой по небу и стрелками, а
   показание стоит в шапке. Оба теперь от севера (как
   azimuth в CGI).
const azEl = document.getElementById("az");
azEl.addEventListener("input", ()=>{ cam.azimuthNorthDeg=norm360(+azEl.value); renderNow(); });
*/

{
  const bView=document.getElementById("tView");
  const fovRow=document.getElementById("fovRow");
  /* Переключение режима. При уходе из купола направление в центре экрана
     сохраняем: в куполе центр проекции лежит на горизонте, а не в середине
     холста, поэтому иначе вид скакнёт. Точка на вертикальной оси экрана,
     отстоящая на v в единицах проекции, отвечает углу 2·atan(v) от оси
     взгляда — стереографическая проекция это даёт точно. */
  function centerAlt(){
    if (!cam.dome) return cam.altitudeDeg;
    /* насколько центр вида смещён от середины холста — величина кадра */
    const смещение = frame.flat.cy - frame.viewport.height/2;
    return clamp(cam.altitudeDeg + frame.xf.screenOffsetToAngleDeg(смещение), -20, 90);
  }
  setDome = function(on, keepCenter){
    if (cam.dome === on) return;
    const a = keepCenter ? centerAlt() : cam.altitudeDeg;
    // поле, дающее тот же масштаб, что вписанный купол, — иначе при
    // переключении картинка скачком меняет размер
    const L = Math.max(frame.viewport.width, frame.viewport.height)/2;
    const equivFov = clamp(2*frame.xf.screenOffsetToAngleDeg(L), 10, fovWholeSky());
    cam.dome = on;
    /* В купол возвращаемся к прижатому виду: высота 0 — так решено
       владельцем, дважды. Наклон, набранный в свободном режиме, в купол
       не переносим. Обратный переход центр вида сохраняет.
       (Небо и при этом вращается вокруг полюса — проверено стендом; при
       взгляде в зенит оборот виден целиком, но это другой вид.) */
    // входя в Горизонт, «снимаем бинокль»: там же сбрасывается и наклон
    if (on){ cam.altitudeDeg = 0; cam.zoom = 1; }
    else  { cam.altitudeDeg = a; cam.fov = equivFov; }
    /* Два названных режима вместо одного флага: «Купол» не сообщал, что
       будет после выключения. Горизонт — естественный вид со связью с
       местом и сторонами света; Карта — участок сферы для точных
       разглядываний. Обе подписи постоянной длины, поэтому сетка кнопок
       не перекладывается — из-за этого прежняя подпись и была одна.
       Ползунок поля живёт только в Карте: в Горизонте он показывал
       фиктивные 180°, а первое же движение молча уводило из режима. */
    bView.textContent = on ? "Горизонт" : "Карта";
    fovRow.hidden = on;
    const shown = on ? 180 : cam.fov;
    fovEl.value = shown.toFixed(0);
    fovOut.textContent = `${shown.toFixed(0)}°`;
    renderNow();
  };
  /* Одна кнопка на две позиции: нажатие всегда меняет режим. Возврат в
     исходное, который раньше висел на повторном нажатии «Горизонта»,
     переехал на кнопку «горизонт» у полосы высоты справа — здесь для
     него места не осталось, у переключателя повтор означает переход. */
  bView.addEventListener("click", ()=> setDome(!cam.dome, true));
}

const norm360 = v => ((v%360)+360)%360;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
function setFov(f){
  cam.fov = clamp(f, 10, fovWholeSky());
  fovEl.value = cam.fov.toFixed(0);
  fovOut.textContent = `${cam.fov.toFixed(0)}°`;
  renderNow();
}

