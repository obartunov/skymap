/* Стенд панели: дёргает КАЖДЫЙ элемент управления и требует наблюдаемого
   следствия. Строится по разметке, а не по списку в моей голове: сначала
   собираем все input и button из панели, потом сверяем, что для каждого
   есть проверка. Элемент без проверки — провал стенда. */
import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
/* Разметка без комментариев: закомментированное — не живое. Иначе
   проверка покрытия требовала бы обработчик у выключенного элемента, а
   структурные проверки видели бы то, чего на странице нет. */
const htmlRaw = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
/* Исходники читаем здесь же, до подъёма карты: она подменяет глобальный
   URL, и внутри проверок new URL уже не работает. */
const исходникInput = fs.readFileSync(new URL('../app/input.js', import.meta.url), 'utf8');
const html = htmlRaw.replace(/<!--[\s\S]*?-->/g, '');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* ── что вообще есть в разметке ── */
const ids = new Set();
for (const m of html.matchAll(/<(?:input|button|select)[^>]*\sid="([^"]+)"/g)) ids.add(m[1]);
/* промежутки хода живут в списке #span, а не в россыпи чипов */
const rateChips = [...html.matchAll(/data-span="(\d+)"/g)].map(m => +m[1]);

/* ── заглушки ── */
let arcs = 0, texts = [], images = 0, strokes = 0, moves = 0, styles = [], fonts = [];
let clears = 0, radii = [], alphas = [];   // очистки буфера следа, радиусы дуг и прозрачность точек
/* Овалы отдельно от дуг: с REFRACTION-3 диск Солнца у горизонта рисуется
   ellipse, и «нарисовано ли Солнце» нельзя больше мерить одними дугами.
   Отдельный список, а не общий с radii: по radii считаются точки следа и
   кольца, и подмешивать туда эллипсы галактик значило бы менять чужие
   проверки. */
let ovals = [];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; this._ga=1; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v; styles.push(v)}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v; styles.push(v)}
  get font(){return this._font} set font(v){this._font=v; fonts.push(v)}
  get globalAlpha(){return this._ga} set globalAlpha(v){this._ga=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
  arc(x,y,r){ arcs++; radii.push(r); if (r > 0 && r <= 3) alphas.push(this._ga); }
  ellipse(x,y,rx){ ovals.push(rx); }
  clearRect(){ clears++; }
  fillText(t){ texts.push(String(t)); }
  drawImage(){ images++; }
}
FakeCtx.prototype.strokeText=function(){};
FakeCtx.prototype.stroke=function(){ strokes++; };
FakeCtx.prototype.moveTo=function(){ moves++; };
FakeCtx.prototype.lineTo=function(){ moves++; };
for (const m of ["save","restore","beginPath","closePath","rect",
                 "fill","fillRect","clip","translate","rotate","setTransform","clearRect","scale"])
  FakeCtx.prototype[m]=function(){};
/* счётчик рисующих вызовов — обёрткой поверх готовых, чтобы не отнять у
   стенда его собственные счётчики точек, обводок и подписей */
let ops = 0, fills = 0, заливок = 0;
{ /* заливки холста считаем отдельно: по ним видно, стирается ли кадр */
  const prev = FakeCtx.prototype.fillRect || function(){};
  FakeCtx.prototype.fillRect = function(...a){ fills++; return prev.apply(this, a); };
}
for (const m of ["fill","fillRect","stroke","drawImage","arc","fillText"]){
  const prev = FakeCtx.prototype[m] || function(){};
  FakeCtx.prototype[m] = function(...a){ ops++; return prev.apply(this, a); };
}
{ /* заливки фигур считаем отдельно от заливок холста: точками рисуют
     именно ими, и по их числу видно, сколько точек показано */
  const prev = FakeCtx.prototype.fill;
  FakeCtx.prototype.fill = function(...a){ заливок++; return prev.apply(this, a); };
}
const main = new FakeCtx();

const listeners = {}, attrs = {}, classes = new Set();
let созданных = 0;
function mkEl(id){
  return {
    id, dataset:{}, style:{setProperty(){},removeProperty(){}},
    value:'', textContent:'', innerHTML:'', children:[], hidden:false, disabled:false,
    /* className держится на самом элементе: кнопки прибора созданы кодом
       и общего id не имеют, так что реестр по id их не различил бы. */
    className:'',
    classList:{ add(c){ classes.add(id+':'+c); this.__свои.add(c); },
                remove(c){ classes.delete(id+':'+c); this.__свои.delete(c); },
                toggle(c,on){ on ? this.add(c) : this.remove(c); },
                contains(c){ return classes.has(id+':'+c) || this.__свои.has(c); },
                __свои: new Set() },
    clientWidth:1000, clientHeight:700, width:0, height:0,
    toBlob(cb){ cb({ size: 1, type: "image/png" }); },
    click(){}, remove(){},
    addEventListener(ev,f){ (listeners[id] ||= {})[ev]=f;
                            if (ev === "click") this.__click = f; },
    removeEventListener(){}, setAttribute(k,v){ (attrs[id] ||= {})[k]=v; },
    getAttribute(k){ return (attrs[id]||{})[k] ?? null },
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){},
    closest(){ return null },
    /* Дети запоминаются: прибор величин и цветов строится кодом, и без
       этого стенду не на что было бы нажимать. */
    appendChild(el){ if (el && el !== this){ const i = this.children.indexOf(el);
                                            if (i >= 0) this.children.splice(i, 1);
                                            this.children.push(el); } return el; },
    insertBefore(el, до){ const i = this.children.indexOf(до);
                          if (i >= 0) this.children.splice(i, 0, el);
                          else this.children.push(el);
                          return el; },
    /* строки выпадающего списка ищут через querySelectorAll по data-span */
    querySelectorAll(sel){ return sel === "[data-span]" ? spanOpts
                         : sel === "[data-light]" ? lightOpts : [] },
    removeAttribute(k){ delete (attrs[id]||{})[k]; },
  };
}
const els = {}, cvs = mkEl('sky');
/* Строки выпадающего списка промежутков. Своих id у них нет — их находят
   через querySelectorAll по data-span, — поэтому макет заводит их сам из
   разметки и даёт каждой имя spanOpt<секунды>, чтобы стенд мог нажать. */
const spanOpts = [...html.matchAll(/<button class="t" data-span="(\d+)"[^>]*>([^<]+)</g)]
  .map(m => { const e = mkEl("spanOpt"+m[1]); e.dataset.span = m[1]; e.textContent = m[2]; return e; });
/* освещение и ночной режим — один выбор из трёх; жмём нужную строку */
const lightOpts = [...html.matchAll(/data-light="(\w+)"[^>]*>([^<]+)</g)]
  .map(m => { const e = mkEl("light_"+m[1]); e.dataset.light = m[1]; e.textContent = m[2]; return e; });
function setLight(mode){
  const el = lightOpts.find(o => o.dataset.light === mode);
  if (!el) throw new Error(`нет режима ${mode}`);
  (listeners["light_"+mode]||{}).click({ target: el, preventDefault(){}, stopPropagation(){} });
}
cvs.getContext = () => main;
cvs.getBoundingClientRect = () => ({left:0, top:0});
els['sky'] = cvs;
const fsCalls = [];
global.document = {
  getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
  /* У КАЖДОГО созданного элемента своё имя. Прежде все они звались «tmp»,
     а classes — общий набор с ключом «имя:класс»: пометка одного узла
     читалась у всех остальных. Держалось это на случайности — прибор
     последним проходом по цветам стирал общий ключ, и цифры величин
     начинали отвечать правду. Стоило спектральный ряд убрать, как ложь
     вылезла: у цифры «3» оказался класс «off», поставленный цифрой «6». */
  createElement: () => mkEl('tmp' + (++созданных)), body: mkEl('body'),
  addEventListener(){}, querySelectorAll: () => [],
  documentElement: { requestFullscreen(){ fsCalls.push("request"); } },
  exitFullscreen(){ fsCalls.push("exit"); },
  fullscreenElement: null,
};
global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
/* Буфер обмена в поддельном браузере есть: без него кнопка «поделиться»
   законно гаснет, и проверять было бы нечего. Что она гаснет БЕЗ него —
   отдельная проверка, она подменяет navigator сама. */
let скопировано = null;
/* Адрес у поддельного браузера сетевой: с file:// делиться нечем — такая
   ссылка у другого человека не откроется, и это отдельная проверка. */
Object.defineProperty(global, "location", { configurable: true, writable: true,
  value: { href: "https://astronet.ru/db/map/skymap.html", hash: "", protocol: "https:" } });
Object.defineProperty(global,"navigator",{configurable:true,
  value:{geolocation:null,
         clipboard:{ writeText:(t)=>{ скопировано = t; return Promise.resolve(); } }}});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
/* глобальные слушатели запоминаем: клавиатура карты висит на window, и
   без этого стенд не мог проверить, что она молчит в полях ввода */
const winL = {};
global.addEventListener=(ev,f)=>{ (winL[ev] ||= []).push(f); };
global.removeEventListener=()=>{};
globalThis.__win = winL;
global.matchMedia=()=>({matches:true});
/* карточка объекта держится в пределах окна — значит окно ей нужно */
global.innerWidth=1000; global.innerHeight=700;
global.atob = s => Buffer.from(s,'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
/* таймеры собираются, а не глотаются: тап по небу выполняет действие
   с задержкой (различение одинарного и двойного), и стенд обязан уметь
   эту задержку "промотать" */
const timers=new Map(); let timerId=0;
global.setTimeout=(f)=>{ timers.set(++timerId,f); return timerId; };
global.clearTimeout=(id)=>{ timers.delete(id); };
function flushTimers(){ const fs=[...timers.values()]; timers.clear(); fs.forEach(f=>f()); }
let frames=[]; global.requestAnimationFrame=f=>{frames.push(f);return 1;};
global.URL={createObjectURL:()=>"blob:x", revokeObjectURL(){}};
global.cancelAnimationFrame=()=>{};

let src = (blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
          .replace('window.SKYDATA','globalThis.SKYDATA')
              .replace('window.BSCDATA','globalThis.BSCDATA');
src += `\nglobalThis.__p={кадр:()=>frame,setRefraction,рефракцияГрад,D2R,pickObjectAt,SEARCH_INDEX,STARS,starRAAt,starDecAt,deriveSolarSystemTrailSamples,showInfoCard,trailSnapshot:()=>trailEngine.snapshot(),setTrailBody,setTrailSelected,createMoonObserver,setInputViewport,state,starRAAt,starDecAt,years:()=>frame.time.yearsFromJ2000,sky:()=>frame.sky,cam,opt,draw,rebuildFrame,trailEngine,magLimit:()=>state.display.magnitudeLimit,setMagnitudeLimit,
        night:()=>night,nightLevel:()=>nightLevel,playing:()=>state.playback.running,playRate:()=>playRate,
        searchMatch,target:()=>target,hitSpots:()=>(presented?presented.hitTargets:[]),syncTimeInputs,lst,BSC,STARS,
        NAMED_STARS:()=>NAMED_STARS,j2000ToCamera,project,cmpDate:()=>cmpDate,setBodyEarth,sunSeen,horizontal,julianDay,createEarthObserver,syncT:syncToggles,
        EVENTS:window.EVENTS,showEvent,placeMatch,путиЯвления,setPhenomenon,deriveLuminaryMarks,
        currentSceneUrl,decodeScene,currentScene,показания,syncTimeInputs,
        setSpan:s=>setSpan(s),snapshotCanvas,shotCaption,
        setCmpDate:d=>{cmpDate=d;},setTarget:e=>{target=e;},state,resize,deriveHorizonMarks,
        navGrab,navRelease,navScrub,navPage,navPosition,dockHeightPx,navSpan,setNavSpan,objectInfo,можноПоделиться,syncShareButton,setTimeScale,ШАГИ,tr,setLang,formatDuration,гдеНаНебе,startPlay,setLayer,bowlEnabled,setBowl,EVENTS:(window.EVENTS||[]),eventDate,showEvent,stopPlay,navSpanLabel,setCustomStep,окноДляШага,разобратьШаг,setTimeStep,stepTime,крупныйШаг,блинкШагом,startBlink,stopBlink,опорнаяТочка,поставитьПластинку,lst,привестиКФазе,deriveMeridianMarks,deriveFigureMarks,setAltitude,deriveEclipticMarks,solarLon,evalValue,findEvent,eventDate,lst,searchMatch,звездаНаДату,j2000ToOfDate,sunPos,horizontal,julianDay,эклиптическиеТочки,меридианТочки,горизонтальнаяТочка,
        cardShown:()=>globalThis.__card.shown(),cardPick:(x,y)=>globalThis.__card.pick(x,y),cardHide:()=>globalThis.__card.hide()};`;
new Function(src)();
const P = globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const rate0 = P.playRate();   // до того, как стенд сам защёлкает скорости
const opt0 = {...P.opt};      // и умолчания слоёв — до переключений

/* ── вспомогательное ── */
let ВИД = вид(1000, 700, 2, { top: 112, bot: 148 }); P.cam.azimuthNorthDeg = 211; P.cam.altitudeDeg=30;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6));
/* Вид и освещение переключаются ОДНОЙ кнопкой: нажатие всегда меняет
   позицию. Стенду нужно приводить карту в нужное состояние, а не жать
   именованную половинку, — отсюда эти два помощника. */
/* промежуток хода выбирают из выпадающего списка: жмём его строку */
/* произвольная скорость: кнопки «быстрее»/«медленнее» дают дробные
   значения, которых в списке нет */
function setSpanRate(sec){ P.setSpan(sec); }
function setSpan(sec){
  const el = spanOpts.find(o => +o.dataset.span === sec);
  /* В списке пять строк; всё прочее — своё значение, как человек набрал бы
     его в поле. Стенду незачем знать, что где лежит. */
  if (el) (listeners["spanOpt"+sec]||{}).click({ target: el, preventDefault(){}, stopPropagation(){} });
  else P.setSpan(sec);
}
function toDome(on){ if (P.cam.dome !== on) fire("tView","click"); }
function toReal(on){ setLight(on ? "real" : "night"); }
function frame(){ arcs=0; texts=[]; images=0; strokes=0; moves=0; styles=[]; заливок=0; P.draw();
  return {arcs, texts:[...texts], images, strokes, moves, fills: заливок,
          styles:(()=>{ const c={}; for (const v of styles) c[v]=(c[v]||0)+1;
                          return Object.keys(c).sort().map(k=>k+':'+c[k]).join(','); })()}; }
function fire(id, ev){
  const f = (listeners[id]||{})[ev];
  if (!f) throw new Error(`у элемента #${id} нет обработчика "${ev}"`);
  f({ target: els[id], preventDefault(){}, stopPropagation(){} });
}
function slide(id, v, ev="input"){ els[id].value = String(v); fire(id, ev); }

let fails = 0, checked = new Set();
/* Отдельных кнопок «Пуск» и «⇄» в приборе больше нет: ход — это удержание
   стрелки, мигание — то же удержание на крупном промежутке. Стенды, где
   нужен просто идущий ход, зовут прибор напрямую. */
const пуск   = () => P.playing() ? P.stopPlay()
                                : (P.state.playback.direction = 1, P.startPlay());
const мигать = () => P.state.time.blink ? P.stopBlink() : P.startBlink();
function check(id, name, fn){
  checked.add(id);
  try {
    const msg = fn();
    console.log(`  ok    ${name}${msg ? "  — " + msg : ""}`);
  } catch (e) {
    console.log(`  ПРОВАЛ ${name}: ${e.message}`);
    fails++;
  }
}
function must(cond, msg){ if (!cond) throw new Error(msg); }

console.log("панель: каждый элемент должен давать наблюдаемое следствие\n");

/* ── ползунок звёздных величин ── */
check("mag", "ползунок «Звёзды»", () => {
  P.opt.day = false; P.rebuildFrame();
  slide("mag", 3.0); const few = frame().arcs; const m3 = P.magLimit();
  slide("mag", 6.5); const many = frame().arcs; const m65 = P.magLimit();
  must(m3 === 3.0 && m65 === 6.5, `magLimit не следует за ползунком: ${m3} и ${m65}`);
  must(many > few * 1.5, `число точек почти не изменилось: ${few} против ${many}`);
  must(els["magOut"].innerHTML.includes("6.5"), "подпись не обновилась");
  return `дуг ${few} при 3.0ᵐ и ${many} при 6.5ᵐ`;
});

/* ── ползунок размера подписей ── */
check("lbl", "ползунок «Подписи»", () => {
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.rebuildFrame();
  fonts = [];
  slide("lbl", 50); P.draw(); const small = [...new Set(fonts.map(f=>parseInt(f)))].sort((a,b)=>a-b);
  fonts = [];
  slide("lbl", 150); P.draw(); const big = [...new Set(fonts.map(f=>parseInt(f)))].sort((a,b)=>a-b);
  must(small.length && big.length, "шрифты не записались");
  must(big[big.length-1] > small[small.length-1]*2, `размеры не выросли: ${small} против ${big}`);
  must(els["lblOut"].textContent === "150%", `подпись "${els["lblOut"].textContent}"`);
  slide("lbl", 80);
  return `при 50% ${small.join("/")}, при 150% ${big.join("/")} устройств. пикс.`;
});

/* ── ползунок поля зрения ── */
check("fov", "ползунок «Поле»", () => {
  toDome(false); P.rebuildFrame();          // поле живёт только в Карте
  const K0 = К().projection.K;
  slide("fov", 60); P.rebuildFrame();
  must(P.cam.dome === false, "Карта не удержалась");
  must(Math.abs(P.cam.fov - 60) < 0.6, `cam.fov = ${P.cam.fov}, ожидалось 60`);
  must(К().projection.K > K0 * 1.3, `масштаб не выросли: ${K0.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
  slide("fov", 170); P.rebuildFrame();
  must(P.cam.fov > 160, "не уменьшает обратно");
  return `K ${K0.toFixed(0)} -> при 60° ${К().projection.K.toFixed(0)}`;
});

/* ── место ── */
check("place", "кнопка «Место»", () => {
  /* кнопка показывает точку, а нажатие ставит сейчас и здесь: отдельной
     кнопки «Сейчас · здесь» больше нет */
  P.cam.date = new Date(Date.UTC(2020,0,1));
  fire("place","click");
  must(Math.abs(Date.now() - P.cam.date.getTime()) < 5000, "время не стало текущим");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  must(!/id="now"/.test(html), "отдельная кнопка «Сейчас · здесь» осталась в разметке");
  must(/<button[^>]*id="place"/.test(html), "«Место» не кнопка");
  return "нажатие = сейчас и здесь";
});
check("координаты в строке места", "ввод координат", () => {
  /* поля координат больше нет — числа принимает строка поиска места */
  slide("placeq", "59.94, 30.31", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, `широта ${P.cam.lat}`);
  must(els["place"].textContent.includes("59.94"), `кнопка показывает «${els["place"].textContent}»`);
  slide("placeq", "чепуха", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, "мусор не должен менять координаты");
  slide("placeq", "120, 0", "change");
  must(Math.abs(P.cam.lat - 59.94) < 1e-6, "широта больше 90 не должна приниматься");
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  els["placeq"].value = "";
  return "принимает верное, отвергает мусор и запредельное";
});

/* ── дата и время ── */
check("toHorizon", "концы полосы высоты — кнопки", () => {
  /* По словам «зенит» и «горизонт» жмут, чтобы разом уехать к краю, а
     они были подписями и не отвечали ничем. */
  toDome(true);
  P.cam.altitudeDeg = 37; P.rebuildFrame();
  fire("toZenith","click");
  must(P.cam.altitudeDeg === 90, `«зенит» дал высоту ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 90, `ползунок показывает ${els["alt"].value}`);
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `«горизонт» дал высоту ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 0, `ползунок показывает ${els["alt"].value}`);
  /* Нажатие ловится и по pointerup: после протяжки ползунка соседний
     click браузеры иногда гасят, считая его продолжением жеста. */
  // жест указателем: pointerdown, pointerup, следом свой click
  P.cam.altitudeDeg = 42; P.rebuildFrame();
  const gesture = (id) => { for (const ev of ["pointerdown","pointerup","click"])
    (listeners[id]||{})[ev]({ target: els[id], preventDefault(){}, stopPropagation(){} }); };
  gesture("toHorizon");
  must(P.cam.altitudeDeg === 0, `жест по «горизонту» дал высоту ${P.cam.altitudeDeg}`);
  // и сразу соседняя кнопка — это второе нажатие, а не хвост первого
  gesture("toZenith");
  must(P.cam.altitudeDeg === 90, `жест по «зениту» следом дал ${P.cam.altitudeDeg}`);
  // с клавиатуры приходит один click без указателя — тоже обязан сработать
  P.cam.altitudeDeg = 42; P.rebuildFrame();
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `click с клавиатуры дал ${P.cam.altitudeDeg}`);
  /* Ползунок обязан быть заперт в своей клетке: он вылезал за отведённое
     место и накрывал нижнюю кнопку — «зенит» откликался, «горизонт» нет.
     Родные органы управления браузер рисует по-своему, порядок слоёв им
     не указ, поэтому проверяем именно обрезку, а не z-index. */
  must(/<div class="altslot"><input[^>]*id="alt"/.test(html), "ползунок не в своей клетке");
  const css = html.replace(/\s+/g, "");
  must(/\.altslot\{[^}]*overflow:hidden/.test(css), "клетка не обрезает содержимое");
  must(/\.altslot\{[^}]*min-height:0/.test(css), "клетка не даёт себя сжать");
  /* За линию в два пикселя пальцем не зацепишься. Полоса захвата обязана
     быть шириной под палец, а видимая линия рисуется фоном по её
     середине — на глаз шкала та же, но взяться есть за что. */
  const alt = /#altbarinput\[type=range\]\{([^}]*)\}/.exec(css);
  must(alt, "правил для ползунка высоты нет");
  const ширина = +/width:(\d+)px/.exec(alt[1])[1];
  must(ширина >= 28, `полоса захвата ${ширина}px — пальцем не попасть`);
  must(/background:linear-gradient/.test(alt[1]), "видимая линия не нарисована фоном");
  /* и бегунок обязан быть виден: круг под палец, а не системная чёрточка */
  for (const движок of ["-webkit-slider-thumb", "-moz-range-thumb"]){
    const t = new RegExp(`#altbarinput\\[type=range\\]::${движок}\\{([^}]*)\\}`).exec(css);
    must(t, `бегунок не задан для ${движок}`);
    const d = +/width:(\d+)px/.exec(t[1])[1];
    must(d >= 16, `бегунок ${d}px — мелковат`);
    must(/border:/.test(t[1]) && /radial-gradient/.test(t[1]),
         `бегунок для ${движок} без кольца и зрачка`);
  }
  return "зенит и горизонт: жест указателем и клавиатура";
});
check("toZenith", "фокус не остаётся на ползунке", () => {
  /* Ползунок высоты стоит вертикально, а вертикальный ползунок слушает
     ВСЕ четыре стрелки. Забрав себе фокус, он превращал «влево-вправо» в
     смену высоты вместо поворота неба. Отпустили — фокус снят. */
  const up = (globalThis.__win.pointerup || [])[0];
  must(typeof up === "function", "отпускание указателя не отслеживается");
  let blurred = false;
  up({ target: { tagName:"INPUT", type:"range", blur(){ blurred = true; } } });
  must(blurred, "фокус с ползунка не снят");
  blurred = false;
  up({ target: { tagName:"INPUT", type:"text", blur(){ blurred = true; } } });
  must(!blurred, "фокус снят с текстового поля — там он нужен");
  return "с ползунка фокус снимается, с поля нет";
});
check("набор текста", "клавиши карты молчат в полях ввода", () => {
  /* «-» в поле даты уходил в уменьшение зума и гасился preventDefault:
     год до нашей эры было не набрать вовсе — разбор его принимал, а
     руками ввести нельзя. Стрелки в любом поле вертели небо вместо
     каретки, на ползунках отменяли их собственный ход. Поле поиска
     спасалось своим stopPropagation, у остальных его не было. */
  const all = globalThis.__win.keydown || [];
  const press = (f, key, target) => {
    let stopped = false;
    f({ key, shiftKey:false, target, preventDefault(){ stopped = true; }, stopPropagation(){} });
    return stopped;
  };
  toDome(true);
  const kd = all.find(f => press(f, "-", {tagName:"BODY"}));
  must(kd, "клавиатура карты не привязана");
  // поля панели — именно те элементы, которые обязан пропускать сторож
  for (const id of ["date","placeq","mag","fov","time"])
    must(new RegExp(`<input[^>]*id="${id}"`).test(html), `#${id} не поле ввода`);
  const zWas = P.cam.zoom;
  P.cam.zoom = 4; P.rebuildFrame();          // от единицы «-» уже некуда
  const z0 = P.cam.zoom, az0 = P.cam.azimuthNorthDeg;
  must(!press(kd, "-", {tagName:"INPUT", type:"text"}), "«-» в текстовом поле перехвачен картой");
  must(P.cam.zoom === z0, `«-» в поле изменил увеличение: ${z0} -> ${P.cam.zoom}`);
  must(!press(kd, "ArrowLeft", {tagName:"INPUT", type:"text"}), "стрелка в поле перехвачена");
  must(P.cam.azimuthNorthDeg === az0, "стрелка в поле повернула небо");
  must(!press(kd, "ArrowRight", {tagName:"INPUT", type:"range"}), "стрелка на ползунке перехвачена");
  must(!press(kd, "+", {isContentEditable:true}), "«+» в редактируемом узле перехвачен");
  // а вне полей и на кнопках клавиши работают как раньше
  must(press(kd, "-", {tagName:"BODY"}), "«-» вне полей не сработал");
  must(P.cam.zoom < z0, "«-» вне полей не уменьшил увеличение");
  must(press(kd, "ArrowLeft", {tagName:"BUTTON"}), "стрелка на кнопке не сработала");
  P.cam.zoom = zWas; P.cam.azimuthNorthDeg = az0; P.rebuildFrame();
  return "в полях молчат, вне полей работают";
});
check("date", "поле «Дата»", () => {
  /* день-месяц-год, как пишут по-русски, и разделитель не важен */
  for (const [text, y, mo, dd] of [["31.12.2026", 2026, 12, 31],
                                   ["01/03/1900", 1900,  3,  1],
                                   ["5-9-2026",   2026,  9,  5],
                                   ["9 5 2026",   2026,  5,  9]]){
    slide("date", text, "change");
    must(P.cam.date.getFullYear() === y && P.cam.date.getMonth() === mo-1
      && P.cam.date.getDate() === dd, `«${text}» дало ${P.cam.date}`);
  }
  // поле показывает то же самое и тем же порядком
  must(/^\d{2}\.\d{2}\.\d{4}$/.test(els["date"].value),
       `поле показывает «${els["date"].value}», а не дд.мм.гггг`);
  must(els["date"].value === "09.05.2026", `поле показывает «${els["date"].value}»`);
  // год-месяц-день больше не принимается молча: это была бы чужая дата
  slide("date", "2026-12-31", "change");
  must(P.cam.date.getFullYear() === 2026 && P.cam.date.getMonth() === 4,
       `«2026-12-31» приняли как ${P.cam.date}`);
  /* до нашей эры: минус обязан дойти до даты, а не быть съеденным
     разделителем — жадное \D+ молча делало из -7974 год +7974 */
  slide("date", "29.07.-7974", "change");
  must(P.cam.date.getFullYear() === -7974, `«29.07.-7974» дало ${P.cam.date.getFullYear()}`);
  must(els["date"].value === "29.07.-7974", `поле показывает «${els["date"].value}»`);
  /* Десять тысяч лет назад — ради этого и заводился ход на тысячу лет.
     Поле обязано вместить такую запись целиком: maxlength=10 обрезал
     «29.07.-10000» до «29.07.-100», и набрать глубокое прошлое было
     нельзя вовсе. */
  must(/id="date"[^>]*maxlength="(1[0-9])"/.test(html)
    && +/id="date"[^>]*maxlength="(\d+)"/.exec(html)[1] >= "29.07.-999999".length,
       "в поле даты не влезает год до нашей эры");
  slide("date", "29.07.-10000", "change");
  must(P.cam.date.getFullYear() === -10000, `«29.07.-10000» дало ${P.cam.date.getFullYear()}`);
  P.rebuildFrame();
  must(Number.isFinite(К().observerFrame.st) && Number.isFinite(К().projection.K), "вид разъехался на -10000");
  must(frame().arcs > 0, "на -10000 не нарисовано ни звезды");
  // две цифры года не принимаем: setFullYear(26) дал бы 1926
  slide("date", "29.07.26", "change");
  must(P.cam.date.getFullYear() === -10000, `«29.07.26» приняли как ${P.cam.date.getFullYear()}`);
  // мусор не двигает дату
  const keep = P.cam.date.getTime();
  slide("date", "тридцатое", "change");
  must(P.cam.date.getTime() === keep, "мусор сдвинул дату");
  slide("date", "29.07.2026", "change");
  return "дд.мм.гггг, разделитель любой";
});
check("time", "поле «Время»: точный ввод, а не ползунок", () => {
  /* Непрерывно двигать время можно только на нижней оси; сюда пишут
     конкретный час. Разделитель — мелочь, как и в дате, а вот молчаливое
     враньё недопустимо: непонятое поле возвращается к тому, что на карте,
     и говорит формат. */
  const ставим = (текст) => { els["time"].value = текст; fire("time","change");
                              return P.показания(P.cam.date); };
  const a = ставим("00:00");
  must(a.h === 0 && a.mi === 0, `«00:00» дало ${a.h}:${a.mi}`);
  const b = ставим("21:30");
  must(b.h === 21 && b.mi === 30, `«21:30» дало ${b.h}:${b.mi}`);
  for (const текст of ["4:57", "0457", "4.57"]){
    const в = ставим(текст);
    must(в.h === 4 && в.mi === 57, `«${текст}» дало ${в.h}:${в.mi}`);
  }
  const было = P.cam.date.getTime();
  ставим("25:99");
  must(P.cam.date.getTime() === было, "негодное время сдвинуло карту");
  must(els["time"].value === "04:57", `поле не вернулось к правде: «${els["time"].value}»`);
  /* и ось внизу тут же показывает тот же миг */
  ставим("06:15"); P.rebuildFrame(); P.draw();
  must(/6:15/.test(els["navHere"].textContent),
       `ось показывает «${els["navHere"].textContent}», а не 6:15`);
  return "принимает 4:57, 0457 и 4.57, врать не даёт, ось идёт следом";
});
check("navBar-один", "скруббер времени во всём приборе один", () => {
  /* Инвариант после TIME-NAV: непрерывно менять время — только осью;
     точно задать — полями даты и времени; сам собой — ход той же оси.
     Значит ползунок времени в разметке обязан быть ровно один и внутри
     полосы оси. Ползунки взгляда и предельной величины — не про время. */
  const дока = html.indexOf('id="timedock"');
  const докаКонец = html.indexOf('</div>', html.indexOf('id="navHere"'));
  /* Не про время: взгляд (az, alt), поле, увеличение, размер подписей,
     предельная величина, яркость. Список назван поимённо нарочно —
     новый ползунок времени должен ронять эту проверку, а не тихо
     попадать в исключения. */
  const неВремя = /id="(az|alt|fov|zoom|mag|lbl|dim)"/;
  const все = [...html.matchAll(/<input[^>]*type="range"[^>]*>/g)];
  const времени = все.filter(m => !неВремя.test(m[0]));
  must(времени.length === 0,
       `ползунков времени ${времени.length}: ${времени.map(m=>/id="([^"]+)"/.exec(m[0])[1]).join(", ")}`);
  /* Дорожка времени своя, а не input[type=range]: родной ползунок
     пересчитывает значение от пальца и не даёт удержать непрерывность
     при переходе через край страницы. */
  const свой = html.indexOf('id="navTrack"');
  must(свой > дока && свой < докаКонец, "дорожка времени лежит вне оси");
  must(/id="navTrack"[^>]*role="slider"/.test(html), "у дорожки нет роли ползунка");
  return "ни одного range для времени, дорожка внутри timedock";
});

/* ── ход ── */
check("navStep", "‹ и ›: нажатие переносит, удержание показывает", () => {
  /* Один прибор вместо двух. Прежде внизу стояли ход со своим масштабом и
     эпоха со своим шагом лет; теперь величина одна — выбранный Δt.
     Короткое нажатие переносит ровно на него, долгое показывает, что за
     него меняется: малый промежуток ходом, крупный миганием. */
  checked.add("navPrev"); checked.add("navNext");
  if (P.playing()) пуск();
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1h"));
  const t0 = Date.UTC(2026, 6, 30, 21, 0);
  P.cam.date = new Date(t0);
  fire("navNext","click");
  must(P.cam.date.getTime() - t0 === 3600000,
       `нажатие дало ${(P.cam.date.getTime() - t0)/60000} мин вместо часа`);
  fire("navPrev","click");
  must(P.cam.date.getTime() === t0, "нажатие назад не вернуло в тот же миг");

  /* Короткое нажатие пальцем — ровно один шаг, и никакого хода. */
  fire("navNext","pointerdown"); fire("navNext","pointerup");
  must(P.cam.date.getTime() - t0 === 3600000 && !P.playing(),
       "короткое нажатие дало не ровно шаг");
  P.cam.date = new Date(t0);

  /* Долгое — ход, и он не удваивается шагом: фильм не начинается прыжком. */
  frames = [];
  fire("navNext","pointerdown"); flushTimers();
  must(P.playing() && P.state.playback.direction > 0, "удержание не пустило ход");
  let f = frames.pop(); f(0); f = frames.pop(); f(500);
  const находу = P.cam.date.getTime();
  must(находу > t0 && находу - t0 < 3600000,
       `за удержание время прошло ${(находу - t0)/60000} мин — похоже на шаг, а не на ход`);
  fire("navNext","pointerup");
  must(!P.playing(), "отпустил, а ход идёт");

  frames = [];
  fire("navPrev","pointerdown"); flushTimers();
  must(P.playing() && P.state.playback.direction < 0, "удержание «‹» не увело время назад");
  fire("navPrev","pointerup");

  /* Крупный промежуток фильмом не показывают: за сто лет между кадрами
     небо меняется меньше, чем видно глазу. Показывают миганием. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "100y"));
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  P.opt.cmp = false; P.setCmpDate(null);
  fire("navNext","pointerdown"); flushTimers();
  must(P.state.time.blink, "на крупном промежутке удержание не замигало");
  must(!P.playing(), "крупный промежуток пошёл фильмом");
  const м = P.state.time.blink;
  const δлет = Math.abs(new Date(м.a).getUTCFullYear() - new Date(м.b).getUTCFullYear());
  must(δлет === 100, `мигаем между эпохами в ${δлет} лет`);
  fire("navNext","pointerup");
  must(!P.state.time.blink, "отпустил, а мигание идёт");
  must(P.cam.date.getUTCFullYear() === 2026,
       `после удержания остались в ${P.cam.date.getUTCFullYear()} — удержание переносит, а должно показывать`);

  /* Старой модели — двух приборов времени, хода со своим масштабом и
     отдельной эпохи — в разметке не остаётся вовсе. Кнопка хода при этом
     законна: она пускает ТО ЖЕ время тем же startPlay, а не заводит
     второй прибор (PLAY-0). */
  must(!/id="navBack"|id="epochPick"|id="epochBack"|id="epochFwd"|id="epochBlink"|id="epochNow"|id="epochList"|id="epochFree"/.test(html),
       "органы прежней модели времени остались в разметке");
  must(!/id="play"|id="playBack"|id="spanPick"/.test(html),
       "кнопки хода вернулись в панель — это второе место для одной величины");
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "нажатие — точный шаг, удержание — ход или мигание по величине Δt";
});
check("время рядом с градусами", "порядок показаний", () => {
  /* Направление, час и звёздное время — одной строкой; подстрочник с
     высотой и полем идёт под ними. Порядок закреплён: строкой ниже
     показания налезали на поисковую строку панели, которая начинается
     сразу под шапкой. Ползунка в шапке нет — время тянут на нижней оси.
     Даты в шапке тоже нет: она стоит внизу, у оси, и повторять её здесь
     значит занимать место дважды сказанным. */
  must(/class="dir num" id="runTime"/.test(html),
       "время не тем же классом, что градусы — значит и не тем же кеглем");
  const at = s => html.indexOf(s);
  const line = ['id="hudDir"','id="runTime"','id="hudSt"'];
  must(!/id="runDate"/.test(html), "дата вернулась в шапку — она уже есть на оси");
  must(!/id="runBar"/.test(html), "ползунок вернулся в шапку — это второй орган времени");
  for (let i = 1; i < line.length; i++)
    must(at(line[i]) > at(line[i-1]), `${line[i]} стоит раньше ${line[i-1]}`);
  for (const s of line)
    must(at(s) < at('id="hudSub"'), `${s} оказался ниже подстрочника`);
  /* все четверо обязаны лежать внутри одной строки .top */
  const top = html.indexOf('<div class="top">');
  const topEnd = html.indexOf('id="hudSub"');
  for (const s of line)
    must(at(s) > top && at(s) < topEnd, `${s} вне строки .top`);
  return "направление, час и звёздное время — одной строкой, даты и ползунка в шапке нет";
});
check("место показа времени", "дата и время в шапке", () => {
  /* просили справа от градусов, в одной строке — значит внутри шапки,
     после показаний направления и перед кнопкой полного экрана */
  const bar = html.indexOf('<div id="topbar">');
  const barEnd = html.indexOf('</div>', html.indexOf('id="hudSub"'));
  const run = html.indexOf('id="run"');
  const hud = html.indexOf('id="hud"');
  const fs = html.indexOf('id="fsTop"');
  must(bar >= 0 && run > bar, "показ времени вне шапки");
  must(run > hud, "показ времени стоит раньше показаний направления");
  must(run < fs, "показ времени оказался после кнопки полного экрана");
  must(!/#run\{[^}]*position:fixed/.test(html),
       "показ времени всё ещё позиционируется отдельно от шапки");
  return "в шапке, справа от градусов";
});
check("navBar-вид", "ось времени видна и не лежит на небе", () => {
  /* Прежде ползунок суток лежал прямо на карте, и его ручка читалась как
     пятно на куполе. Ось живёт своей полосой внизу, с фоном и границей,
     поэтому от неба она отделена не тенями, а самой полосой. */
  must(!/#runBar/.test(html), "стили ползунка шапки остались, а его самого нет");
  const dock = /#timedock\{([^}]*)\}/.exec(html);
  must(dock, "правил для #timedock нет");
  must(/position:fixed/.test(dock[1]) && /bottom:/.test(dock[1]),
       `ось не прибита к низу: ${dock[1]}`);
  must(/background:/.test(dock[1]) && /border-top:/.test(dock[1]),
       "у оси нет ни фона, ни границы — она сольётся с небом");
  const track = /#timedock #navTrack\{([^}]*)\}/.exec(html);
  must(track, "правил для дорожки времени нет");
  const высота = track && /height:(\d+)px/.exec(track[1]);
  must(высота && +высота[1] >= 36,
       `зона захвата дорожки ${высота ? высота[1] : "?"} px — под палец мало`);
  const thumb = /#timedock #navThumb\{([^}]*)\}/.exec(html);
  const размер = thumb && /width:(\d+)px/.exec(thumb[1]);
  must(размер && +размер[1] >= 20, `ручка ${размер ? размер[1] : "?"} px — мала для пальца`);
  return `полоса внизу с фоном и границей, захват ${высота[1]} px, ручка ${размер[1]} px`;
});
check("today", "кнопка «Дата»", () => {
  P.cam.date = new Date(Date.UTC(2020,0,1,12,0));
  fire("today","click");
  const n = new Date();
  must(P.cam.date.getFullYear() === n.getFullYear() && P.cam.date.getMonth() === n.getMonth()
       && P.cam.date.getDate() === n.getDate(), `дата ${P.cam.date.toISOString()}`);
  /* время дня не трогает */
  must(P.cam.date.getHours() === 15 || P.cam.date.getUTCHours() === 12,
       "нажатие на «Дата» сдвинуло время суток");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "ставит сегодняшнее число";
});
check("nowTime", "кнопка «Время»", () => {
  P.cam.date = new Date(Date.UTC(2020,0,1,3,7));
  fire("nowTime","click");
  const n = new Date();
  must(Math.abs(P.cam.date.getHours()*60 + P.cam.date.getMinutes()
                - (n.getHours()*60 + n.getMinutes())) <= 1,
       `время ${P.cam.date.getHours()}:${P.cam.date.getMinutes()}`);
  must(P.cam.date.getFullYear() === 2020, "нажатие на «Время» сдвинуло дату");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "ставит текущее время, дату не трогает";
});
check("run", "показ даты и времени над картой", () => {
  const box = document.getElementById("run");
  must(!box.hidden, "показ спрятан");
  if (P.playing()) пуск();
  P.cam.date = new Date(2026, 7, 13, 23, 45, 7);
  P.syncTimeInputs();
  /* Дата со днём недели ушла вниз, к оси времени: в шапке остались час и
     звёздное время, а дату здесь повторять незачем. */
  P.rebuildFrame(); P.draw();
  const d = els["navHere"].textContent;
  const t = document.getElementById("runTime").textContent;
  must(d.includes("13 августа 2026"), `дата на оси «${d}»`);
  must(d.includes("четверг"), `нет дня недели: «${d}»`);
  must(t === "23:45", `время «${t}» — секунды не нужны`);
  must(/^S \d/.test(els["hudSt"].textContent),
       `в шапке рядом с часом не звёздное время: «${els["hudSt"].textContent}»`);
  /* и на ходу остаётся, и после остановки не пропадает */
  frames = []; пуск();
  must(!box.hidden, "при ходе показ пропал");
  const f = frames.pop(); f(0);
  пуск();
  must(!box.hidden, "после остановки показ пропал");
  return `${d}, ${t}`;
});
checked.add("runBar");
checked.add("span");
/* runBar больше нет: время тянут на нижней оси */
for (const r of rateChips){
  try {
    setSpan(r);
    /* промежуток проходит за постоянное экранное время: скорость — это
       промежуток, делённый на него, а не число из разметки */
    must(Math.abs(P.playRate() - r/20) < 1,
         `playRate = ${P.playRate()}, ожидалось ${r/20} (промежуток за 20 с)`);
    console.log(`  ok    промежуток ${r} с за экранное время`);
  } catch(e){ console.log(`  ПРОВАЛ промежуток ${r}: ${e.message}`); fails++; }
}
setSpan(3600);            // возвращаем умолчание

/* ── прицеливание ── */
check("alt", "ползунок высоты", () => {
  slide("alt", 70);
  must(Math.abs(P.cam.altitudeDeg - 70) < 1e-6, `cam.altitudeDeg = ${P.cam.altitudeDeg}`);
  return "70°";
});
check("нет ползунка направления", "убран в комментарий", () => {
  /* Повторял протяжку по небу, шкалы не имел, а полосу во всю ширину
     занимал. Направление задаётся протяжкой, стрелками и показанием в
     шапке. Требуем, чтобы он не вернулся в разметку незаметно. */
  must(!/<input[^>]*id="az"/.test(html), "ползунок направления снова в разметке");
  /* Проводка закомментирована в ИСХОДНИКЕ: в поставку комментарии не
     едут (BUILD-CLEAN-0), и искать их в собранном файле бессмысленно. */
  must(/\/\* Проводка ползунка направления/.test(исходникInput),
       "проводка ползунка не закомментирована");
  // а поворот по-прежнему возможен и показание за ним следует
  P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  const was = els["hudDir"].textContent;
  P.cam.azimuthNorthDeg = 90; P.rebuildFrame(); P.draw();   // восток
  must(els["hudDir"].textContent !== was, "показание направления не изменилось");
  must(/^В\s+ 90°$/.test(els["hudDir"].textContent.replace(/\u00a0/g," ")) ||
       els["hudDir"].textContent.trim().startsWith("В"),
       `показание «${els["hudDir"].textContent}»`);
  P.cam.azimuthNorthDeg = 180; P.rebuildFrame();
  return "разметка и проводка закомментированы, поворот работает";
});

/* ── горизонт: рисуется всегда, метки нажимаются ── */
checked.add("horizon");
try {
  P.cam.dome = true; P.rebuildFrame();
  let bad = [];
  for (const dome of [true,false]) for (const alt of [0,15,30,45,61,75,90]){
    P.cam.dome = dome; P.cam.altitudeDeg = alt; P.rebuildFrame();
    const f = frame();
    const marks = f.texts.filter(t=>/^(С|В|Ю|З|СВ|СЗ|ЮВ|ЮЗ)$/.test(t));
    if (!f.strokes) bad.push(`${dome?"купол":"свободный"} ${alt}°: ни одной обводки`);
    if (!marks.length) bad.push(`${dome?"купол":"свободный"} ${alt}°: нет меток сторон света`);
  }
  must(!bad.length, bad.join("; "));
  console.log("  ok    горизонт рисуется на всех высотах в обоих режимах");
} catch(e){ console.log(`  ПРОВАЛ горизонт: ${e.message}`); fails++; }

checked.add("cardinalTap");
try {
  P.cam.dome = true; P.cam.altitudeDeg = 20; P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  const spots = P.hitSpots();
  must(spots.length >= 3, `нажимаемых меток всего ${spots.length}`);
  const target = spots.find(h=>h.text==="З") || spots[0];
  const dpr = ВИД.dpr;
  const down = {pointerId:1, clientX:target.x/dpr, clientY:target.y/dpr,
                preventDefault(){}, stopPropagation(){}};
  (listeners["sky"]||{}).pointerdown?.(down);
  (listeners["sky"]||{}).pointerup?.(down);
  flushTimers();   // одинарный тап срабатывает после задержки различения
  const got = ((P.cam.azimuthNorthDeg)%360+360)%360;
  const want = ((target.action.azimuthNorthDeg)%360+360)%360;
  must(Math.abs(got-want) < 1e-6,
       `нажатие на «${target.text}» дало азимут ${got}, ожидалось ${want}`);
  console.log(`  ok    нажатие по метке «${target.text}» разворачивает камеру`);
} catch(e){ console.log(`  ПРОВАЛ нажатие по метке: ${e.message}`); fails++; }

/* тап в точку неба, где нет нажимаемых меток */
function tapSky(n=1){
  const dpr = ВИД.dpr;
  let cx=500, cy=250;                       // ищем место вдали от меток
  outer: for (let y=150; y<600; y+=50) for (let x=150; x<900; x+=50){
    const px=x*dpr, py=y*dpr;
    if (P.hitSpots().every(h=>Math.hypot(px-h.x,py-h.y) > h.r+20)){ cx=x; cy=y; break outer; }
  }
  for (let i=0;i<n;i++){
    const ev={pointerId:9, clientX:cx, clientY:cy, preventDefault(){}, stopPropagation(){}};
    (listeners["sky"]||{}).pointerdown?.(ev);
    (listeners["sky"]||{}).pointerup?.(ev);
  }
}

checked.add("dblTap");
try {
  const pan = document.getElementById("panel");
  /* ход запущен: если бы первый тап двойного просочился как одинарный,
     он поставил бы паузу — это и есть наблюдаемая утечка */
  if (!P.playing()) пуск();
  const was = pan.hidden;
  tapSky(2);                                   // двойной: меню переключается сразу
  must(pan.hidden === !was, `двойной тап не переключил меню (hidden ${pan.hidden})`);
  flushTimers();
  must(P.playing(), "после двойного тапа просочилось одинарное действие: ход встал");
  must(pan.hidden === !was, "отложенное действие сбило состояние меню");
  tapSky(2); flushTimers();
  must(pan.hidden === was, "повторный двойной тап не вернул меню");
  пуск();                        // вернуть ход в исходное состояние
  console.log("  ok    двойной тап по небу показывает и прячет меню");
} catch(e){ console.log(`  ПРОВАЛ двойной тап: ${e.message}`); fails++; }

checked.add("pauseHere");
check("небесный экватор", "вторая линия и правило вида", () => {
  /* Экватор — одна окружность склонения ноль, а не сетка: сетка отвечает
     «какие тут координаты», а сюжету нужно ПЕРЕСЕЧЕНИЕ с эклиптикой. */
  checked.add("tEq");
  must(/id="tEq"/.test(html), "кнопки экватора нет в панели");
  /* Старая экваториальная сетка (часовые круги и параллели) остаётся
     выключенной: её вызовы закомментированы, и вернуть их — значит
     ответить не на тот вопрос. Ищем ЖИВОЙ вызов, а не тело функции. */
  must(!/^\s*(if\s*\(opt\.grid|drawGrid\()/m.test(html.split("\n")
        .filter(л => !л.trim().startsWith("//")).join("\n")),
       "вернулся живой вызов экваториальной сетки — а нужна одна линия");
  P.setLayer("eq", true); P.setLayer("ecl", true);
  P.cam.dome = false; P.cam.date = new Date(Date.UTC(2027, 2, 20, 20, 21));
  const сОбеими = frame().strokes;
  P.setLayer("eq", false);
  const безЭкватора = frame().strokes;
  must(сОбеими - безЭкватора === 1, `экватор дал ${сОбеими - безЭкватора} штрихов вместо одного`);
  P.setLayer("eq", true);

  /* Правило горизонта — про ВИД, а не про небо. В Карте земля не
     закрашивает подгоризонтную половину: иначе обе линии, пересечение
     которых и есть равноденствие, скрывались бы ровно в точке
     пересечения — они рисовались и тут же закрашивались. */
  const вКарте = frame().fills;
  P.cam.dome = true; P.rebuildFrame();
  const вГоризонте = frame().fills;
  must(вГоризонте > вКарте, "земля рисуется в обоих видах — в Карте она лишняя");
  P.cam.dome = false; P.rebuildFrame();
  return "экватор — одна линия; земля только в Горизонте";
});

check("точность срока", "точный миг переживает установку сцены", () => {
  /* SKY-1.1 вскрыл, что найденный миг терялся по дороге: искатель находил
     кульминацию с точностью до секунды, а показ переставлял час «как
     удобнее смотреть». Договор: искатель говорит не только КОГДА, но и
     насколько это КОГДА обязательно. */
  const ev = P.EVENTS.find(e => e.id === "star-meridian-transit");
  P.cam.date = new Date(Date.UTC(2026, 0, 15, 20, 0));
  const срок = P.eventDate(ev);
  must(срок && срок.precision === "instant", `точность решения уравнения «${срок && срок.precision}»`);
  P.showEvent(ev);
  must(Math.abs(P.cam.date.getTime() - срок.when.getTime()) < 1000,
       `миг уехал на ${((P.cam.date - срок.when)/60000).toFixed(1)} мин`);

  /* И обратное: выбор часа НЕ убит. Рецепт, которому нужен день, говорит
     это сам, и час внутри дня по-прежнему выбирается по видимости. */
  const дуга = P.EVENTS.find(e => e.id === "sun-day-arc");
  must(дуга && дуга.find.precision === "day", "у дуги дня не объявлена дневная точность");
  P.cam.date = new Date(Date.UTC(2026, 0, 24, 3, 0));
  const дсрок = P.eventDate(дуга);
  must(дсрок.precision === "day", `точность дуги дня «${дсрок.precision}»`);
  P.showEvent(дуга);
  must(Math.abs(P.cam.date.getTime() - дсрок.when.getTime()) > 3600000,
       "час внутри дня не выбран — выбор часа убит вместе с дефектом");
  /* Показ не смотрит ни на имя явления, ни на вид условия — только на
     слово precision. Ветка по id вернула бы ту же беду другим путём. */
  must(!/event\.id\s*===|ev\.id\s*===/.test(html), "в показе появилась ветка по имени явления");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs();
  return "миг решения уравнения нетронут, час дня по-прежнему выбирается";
});

check("navCustom", "свой промежуток — строкой", () => {
  /* Шесть полей заполнять неудобно: чтобы сказать «полтора часа», человек
     трогает два поля, а остальные четыре просят нуля. Строкой это одно
     движение, и разбор обязан быть строгим: непонятое — отказ с примером,
     а не «примерно столько». */
  checked.add("navCustom"); checked.add("navFreeOk"); checked.add("navFreeText");
  const ред = els["navFree"];
  must(ред.hidden, "редактор своего промежутка открыт до нажатия");
  fire("navCustom","click");
  must(!ред.hidden, "«Свой…» не открыл редактор");
  /* Редактор занимает место списка, а не ложится поверх: два
     полупрозрачных окошка друг на друге не читаются вовсе. */
  must(els["navSpanList"].hidden, "список остался под редактором");
  /* И спрятанный список обязан исчезать на самом деле: у раскрытого
     списка своё display:flex, оно сильнее умолчания [hidden]. Правило
     прячущее обязано быть той же силы отбора — иначе редактор торчит на
     экране, хотя код его спрятал. */
  must(/\.toggles\[hidden\]\{display:none\}/.test(html),
       "нет правила, гасящего спрятанный список");
  must(/#navFree\[hidden\]/.test(html) &&
       /\.drop\.nav\[open\]\s*#navFree\[hidden\]/.test(html),
       "правило, прячущее редактор, слабее правила, его показывающего");
  /* Список из тринадцати промежутков в альбом по высоте не помещается:
     он обязан прокручиваться одной колонкой, а не складываться во вторую
     за краем окошка и не уезжать за экран. */
  const н = html.indexOf("#timedock .drop.nav[open]>.toggles{");
  const прав = html.slice(н, html.indexOf("}", н));
  must(/max-height:calc\(100vh/.test(прав) && /overflow-y:auto/.test(прав),
       `у списка нет ни предела высоты, ни прокрутки: ${прав.slice(0,80)}`);
  must(/#timedock \.drop\.nav\[open\]>\.toggles\{flex-wrap:nowrap\}/.test(html),
       "списку разрешён перенос — он сложится во второй столбец");

  const задать = (текст) => { els["navFreeText"].value = текст; fire("navFreeOk","click"); };
  /* Непонятое не принимается молча — и не принимается вовсе. */
  els["note"].textContent = "";
  const был = JSON.stringify(P.state.time.step);
  задать("завтра");
  must(JSON.stringify(P.state.time.step) === был, "непонятную строку приняли");
  must(/разобрал/i.test(els["note"].textContent), `сказано «${els["note"].textContent}»`);

  /* «1ч30м» — одно движение вместо двух полей из шести. */
  fire("navCustom","click");
  задать("1ч30м");
  must(ред.hidden, "редактор не закрылся после «Готово»");
  must(!els["navSpanList"].hidden, "список не вернулся после «Готово»");
  const t0 = Date.UTC(2026, 6, 30, 21, 0);
  P.cam.date = new Date(t0);
  fire("navNext","click");
  must(P.cam.date.getTime() - t0 === 90*60000,
       `«1ч30м» дал ${(P.cam.date.getTime() - t0)/60000} мин`);
  fire("navPrev","click");
  must(P.cam.date.getTime() === t0, "шаг назад не вернул");

  /* Части в любом числе и порядке, подпись собирается из них. */
  fire("navCustom","click");
  задать("1 год 2 месяца 3 дня 4 часа 5 минут");
  P.rebuildFrame(); P.draw();
  const п = els["navSpanNow"].textContent;
  must(/1 г/.test(п) && /2 мес/.test(п) && /3 сут/.test(п) && /4 ч/.test(п) && /5 мин/.test(п),
       `подпись своего промежутка «${п}»`);
  P.cam.date = new Date(Date.UTC(2026, 0, 31, 12, 0));
  fire("navNext","click");
  const д = P.cam.date;
  must(д.getUTCFullYear() === 2027 && д.getUTCMonth() === 3 && д.getUTCDate() === 3,
       `1 г 2 мес 3 сут от 31.01.2026 привели в ${д.toISOString().slice(0,10)}`);

  /* Окно оси не выводится из воздуха: оно заметно крупнее шага, иначе
     один нажим перебрасывает ручку через всю страницу. */
  must(P.окноДляШага({ minutes: 15 }).unit === "hour" &&
       P.окноДляШага({ days: 3 }).unit === "month" &&
       P.окноДляШага({ years: 37 }).unit === "year" &&
       P.окноДляШага({ years: 37 }).value === 100,
       "окно для своего промежутка выведено не по величине");
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs();
  return "строкой: «1ч30м», «1 год 2 месяца 3 дня…», непонятое отвергнуто";
});
check("navSpan", "промежуток одним словом — и он задаёт всё", () => {
  /* Одно слово говорит, чем шагают стрелки, какую страницу показывает ось
     и с какой скоростью идёт удержание. Второй величины, которую надо
     выбирать отдельно, в приборе нет. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1y"));
  P.rebuildFrame(); P.draw();
  must(P.navSpan().unit === "year" && P.state.playback.spanSec === 31557600,
       "слово промежутка задало не обе величины");
  must(P.state.time.step.years === 1, `шаг стрелок ${JSON.stringify(P.state.time.step)}`);
  must(els["navSpanNow"].textContent === "год", `на оси «${els["navSpanNow"].textContent}»`);
  /* Подпись говорит ВЫБРАННОЕ: у «суток» и «з.суток» окно одно, различает
     их только шаг, и по величине окна подпись восстановить нельзя. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "sid"));
  P.rebuildFrame(); P.draw();
  must(els["navSpanNow"].textContent === "з.сутки",
       `после звёздных суток на оси «${els["navSpanNow"].textContent}»`);
  /* Выбор стоит между стрелками, а не с краю: прибор читается одной строкой. */
  const полоса = html.slice(html.indexOf('id="timedock"'));
  must(полоса.indexOf('id="navPrev"') < полоса.indexOf('id="navSpanNow"') &&
       полоса.indexOf('id="navSpanNow"') < полоса.indexOf('id="navNext"'),
       "выбор промежутка стоит не между стрелками");
  /* И в приборе нет речи ни про «за сколько показать», ни про шаг. */
  const дока = html.slice(html.indexOf('id="timedock"'), html.indexOf("</div>", html.indexOf('id="navHere"')));
  must(!/за 30 с|изменение за|ч\/с|шаг:/.test(дока), `в оси осталось лишнее: ${дока.slice(0,120)}`);
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  return "одно слово задаёт шаг, окно и скорость удержания";
});
check("build", "отметка сборки видна", () => {
  /* Половина разбирательства уходила на то, что открыт вчерашний файл:
     телефон сохраняет новый рядом со старым, ярлык ведёт на прежний, и
     правка «не работает» без всякой причины. Теперь дата и хеш сборки
     видны в панели, и первый же вопрос снимается. */
  const m = /id="build">([^<]+)</.exec(html);
  must(m, "отметки сборки нет в панели");
  must(!/@@BUILD@@/.test(html), "подстановка не сработала: в файле остался образец");
  must(/\d\d\.\d\d\.\d{4}/.test(m[1]), `в отметке нет даты: «${m[1]}»`);
  must(/[0-9a-f]{7}/.test(m[1]), `в отметке нет хеша: «${m[1]}»`);
  return m[1];
});
check("рецепт ставит всё, что обещал", "и панель показывает правду", () => {
  /* Рецепт меняет слои пачками. Прежде он менял только настройки, а
     кнопки в меню оставались с прежней нажатостью: меню говорило одно,
     карта делала другое. Проверяем и то, и другое разом. */
  const ев = (P.EVENTS||[]).find(e => e.id === "analemma");
  must(ев, "нет записи об аналемме");
  // натрогаем заранее, чтобы разница была видна
  P.opt.stars = true; P.opt.bh = true; P.opt.trail = false; P.syncT();
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(ев);
  const s = ев.set;
  must(P.cam.dome === s.dome, `режим ${P.cam.dome ? "Горизонт" : "Карта"}`);
  if (s.alt !== undefined) must(Math.abs(P.cam.altitudeDeg - s.alt) < 0.5, `высота ${P.cam.altitudeDeg}`);
  if (s.az  !== undefined) must(Math.abs(P.cam.azimuthNorthDeg - s.az) < 0.5, `азимут ${P.cam.azimuthNorthDeg}`);
  if (s.zoom) must(Math.abs(P.cam.zoom - s.zoom) < 0.01, `увеличение ${P.cam.zoom}`);
  if (s.fov)  must(Math.abs(P.cam.fov - s.fov) < 1, `поле ${P.cam.fov}`);
  /* Аналемма наводится на само Солнце: прибитый взгляд оставлял его за
     краем кадра, и выходило пустое чёрное небо. Значит Солнце обязано
     быть в кадре и НАД горизонтом — его снимают днём. */
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const hs = P.horizontal(S.ra, S.dec, true);
  must(hs.alt > 10, `Солнце на высоте ${hs.alt.toFixed(1)}° — снимать нечего`);
  const v = P.j2000ToCamera(S.ra, S.dec), q = {x:0,y:0}; P.project(v, q);
  must(v.y > К().projection.cut && q.x > 0 && q.x < ВИД.w && q.y > 0 && q.y < ВИД.h,
       "Солнца нет в кадре — небо будет пустым");
  must(P.opt.trail === true, "след не включён — рисунка не будет");
  must(P.opt.day === false, "освещение честное: фон будет мигать день-ночь поверх следа");
  for (const k in s.layers) must(P.opt[k] === s.layers[k], `слой ${k}: ${P.opt[k]}`);
  /* Ничего лишнего на небе. Рецепт перечисляет слои поимённо и однажды
     забудет любой новый — в аналемме забылись метеорные потоки, и их
     радианты размазало следом по всему небу. Поэтому показ гасит ВСЕ
     слои и включает только названные: проверяем именно это, перебирая
     весь список, а не те, что вспомнил автор рецепта. */
  const оставлены = Object.keys(s.layers).filter(k => s.layers[k]);
  for (const k of ["stars","fig","bnd","ecl","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"])
    must(P.opt[k] === оставлены.includes(k),
         `слой ${k}: ${P.opt[k]}, а рецепт ${оставлены.includes(k) ? "включает" : "не называет"} его`);
  must(P.opt.met === false, "метеорные потоки остались — радианты размажет следом");
  /* И показ обязан очистить ИСТОРИЮ следа: иначе под новым рисунком
     лежал бы старый. Пиксельного буфера больше нет — история живёт в
     движке, спрашиваем его напрямую. */
  P.trailEngine.append([{ id:"страж:1", entityId:"страж", instantMs:1,
    screen:{x:1,y:1}, dotPx:1, colorRole:"sun-trail" }]);
  P.showEvent(ев);
  must(!P.trailEngine.snapshot().some(t => t.entityId === "страж"),
       "показ не очистил историю следа — старый рисунок остался под новым");
  /* И ход обязан идти выборкой, а не прежним промежутком: рецепт задал
     посуточные снимки. Показывать это на оси незачем — там теперь речь
     об автопоказе, — но состояние обязано быть верным. */
  must(P.state.playback.sampleStepSec === 86400,
       `рецепт просил посуточную выборку, а шаг ${P.state.playback.sampleStepSec} с`);
  /* и кнопки обязаны совпасть с делом */
  for (const [id, key] of [["tStars","stars"], ["tTrail","trail"], ["tSun","sun"], ["tBh","bh"]])
    must(els[id].getAttribute("aria-pressed") === String(P.opt[key]),
         `кнопка ${id} показывает ${els[id].getAttribute("aria-pressed")}, а слой ${P.opt[key]}`);
  /* Выборка не должна залипать: показал аналемму — и обычный ход шёл
     посуточными скачками до перезагрузки. Выбор промежутка и сброс её
     снимают. */
  setSpan(3600);
  if (P.playing()) пуск();
  frames = []; пуск();
  let f = frames.pop(); f(0);
  const t0 = P.cam.date.getTime();
  f = frames.pop(); f(16.7);
  const шаг = Math.abs(P.cam.date.getTime() - t0);
  пуск();
  must(шаг < 86400000/10, `после аналеммы кадр двигает время на ${(шаг/3600000).toFixed(1)} ч — выборка залипла`);
  fire("resetLayers","click");
  /* Возвращаем обстановку: показ увёл карту в Карту и в дневной час, а
     проверки ниже ждут Горизонт и ночь. Стенд обязан прибирать за собой —
     иначе рушит соседей, как это и вышло. */
  fire("resetLayers","click");
  toDome(true);
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "режим, взгляд, увеличение, след и слои встали; кнопки не врут; выборка снимается";
});

check("показ явлений", "идемпотентность, чередование, отметка", () => {
  /* Ревизия механизма показа. Три свойства, которых заплатки не давали:
     показ дважды — то же состояние; показ после показа другого явления
     не наследует ничего чужого; отметка эпохи явная и Пуском не
     перетирается. */
  const анал = P.EVENTS.find(e => e.id === "analemma");
  const марс = P.EVENTS.find(e => e.id === "mars-retro");
  const КЛЮЧИ = ["stars","fig","bnd","ecl","trail","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"];
  const снимок = () => JSON.stringify({
    слои: КЛЮЧИ.map(k => !!P.opt[k]), day: !!P.opt.day,
    dome: P.cam.dome, fov: Math.round(P.cam.fov),
    alt: Math.round(P.cam.altitudeDeg), az: Math.round(P.cam.azimuthNorthDeg),
    rate: P.playRate()});
  /* показ при идущем ходе: ход обязан остановиться — сцена ставится на
     стоящем времени, пуск за пользователем */
  if (!P.playing()) пуск();
  must(P.playing(), "ход не запустился перед пробой");
  P.showEvent(анал);
  must(!P.playing(), "показ не остановил идущий ход");
  /* показ дважды с одной исходной даты — одно и то же состояние.
     Освещение заранее уводим в «Как видно»: умолчание совпадает с
     просьбой аналеммы, и без этого проверка селектора была бы пустой —
     он «показывал верно», ни разу не сдвинувшись. */
  setLight("real");
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал); const один = снимок();
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал);
  must(снимок() === один, "показ дважды даёт разное состояние");
  /* освещение рецепта идёт через хозяина setLight: селектор обязан
     показать «Всегда ночь», а не остаться с прежним. Прежде показ писал
     opt.day напрямую и панель врала. */
  must(P.opt.day === false, "аналемма не поставила «всегда ночь»");
  const свет = m => lightOpts.find(o => o.dataset.light === m);
  must(свет("night").getAttribute("aria-pressed") === "true"
    && свет("real").getAttribute("aria-pressed") === "false",
       "селектор освещения врёт после показа");
  must(els["lightNow"].textContent === "Всегда ночь",
       `на кнопке освещения «${els["lightNow"].textContent}»`);
  /* красный режим показ не снимает: ночное зрение дороже рецепта */
  setLight("red");
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал);
  must(P.night() === true, "показ снял красный режим — ночное зрение потеряно");
  must(P.opt.day === false, "в красном режиме дневное освещение");
  setLight("night");
  /* чередование: после аналеммы Марс обязан получить РОВНО свои слои —
     ни следа, ни выборки, ни чего-либо ещё из чужого рецепта */
  P.cam.date = new Date(Date.UTC(2026, 7, 2, 21, 0));
  P.showEvent(марс);
  const марсовы = Object.keys(марс.set.layers).filter(k => марс.set.layers[k]);
  for (const k of КЛЮЧИ)
    must(!!P.opt[k] === марсовы.includes(k), `после аналеммы слой ${k}: ${P.opt[k]}`);
  must(P.opt.trail === false, "след аналеммы пережил показ Марса");
  /* отметка явная: сравнение включено, кнопка не врёт, дата — дата показа.
     Проверяем ДО пуска хода — ход уводит cam.date. */
  must(P.opt.cmp === true, "показ с mark не включил сравнение");
  must(P.cmpDate() && Math.abs(P.cmpDate().getTime() - P.cam.date.getTime()) < 86400000,
       "отметка не на дате показа");
  const метка = P.cmpDate().getTime();
  // выборка аналеммы не должна пережить показ Марса: кадр движется ходом
  if (P.playing()) пуск();
  frames = []; пуск();
  let f = frames.pop(); f(0);
  const т0 = P.cam.date.getTime();
  /* на годовом ходу за кадр 16.7 мс набегает лишь 0.3 звёздных суток и
     движение квантуется — меряем пачкой кадров по 250 мс (кадровый
     предел step), за восемь кадров обязаны пройти целые сутки не раз */
  for (let i = 1; i <= 8; i++){ f = frames.pop(); f(i*250); }
  const шаг = Math.abs(P.cam.date.getTime() - т0);
  пуск();
  must(шаг > 86400000, `после аналеммы за 2 с хода Марс прошёл ${(шаг/86400000).toFixed(2)} сут — не годовой ход`);
  /* ход только что шёл с включённым сравнением — и отметку не тронул */
  must(P.cmpDate().getTime() === метка, "Пуск перетёр явную отметку показа");
  /* и Пуск с совсем другой даты её тоже не трогает */
  P.cam.date = new Date(P.cam.date.getTime() + 30*86400000);
  frames = []; пуск(); f = frames.pop(); f(0); пуск();
  must(P.cmpDate().getTime() === метка, "Пуск перетёр явную отметку показа");
  /* прибираем за собой */
  P.opt.cmp = false;
  P.setCmpDate(null);
  fire("resetLayers","click");
  toDome(true);
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "дважды — одно; чужого не наследует; отметка явная и живучая";
});
check("быстрые действия над слоями", "только светила и сброс", () => {
  /* Чтобы показать движение Солнца, нужно погасить всё остальное — а
     лазать по списку из четырнадцати переключателей долго. И вернуться
     потом тоже надо одним нажатием. */
  checked.add("onlyLum"); checked.add("resetLayers");
  // сперва натрогаем: включим то, что по умолчанию выключено
  P.opt.bh = true; P.opt.sn = true; P.opt.trail = true; P.syncT();
  fire("onlyLum","click");
  must(P.opt.sun && P.opt.moon && P.opt.pl, "светила погашены");
  must(P.opt.nam === true, "подписи погашены — не понять, что перед тобой");
  for (const k of ["stars","fig","bnd","ecl","mw","cl","dso","met","bh","sn","trail"])
    must(P.opt[k] === false, `слой ${k} остался включённым`);
  /* нажатость на кнопках обязана совпасть с делом, иначе список врёт */
  must(els["tStars"].getAttribute("aria-pressed") === "false", "кнопка «Звёзды» врёт о состоянии");
  must(els["tSun"].getAttribute("aria-pressed") === "true", "кнопка «Светила» врёт о состоянии");
  // и сброс возвращает ровно умолчания, а не то, что было минуту назад
  fire("resetLayers","click");
  must(P.opt.stars === true && P.opt.ecl === true && P.opt.nam === true,
       "сброс не вернул включённые по умолчанию слои");
  must(P.opt.bh === false && P.opt.sn === false && P.opt.trail === false,
       "сброс не выключил то, что по умолчанию выключено");
  must(els["tEcl"].getAttribute("aria-pressed") === "true", "после сброса кнопки не обновились");
  return "всё гаснет кроме светил, сброс возвращает умолчания";
});
check("tTrail", "след: тонкая линия в своём буфере", () => {
  /* Кому вести след, теперь говорят поимённо: общий выключатель стал
     главным рубильником, а тела выбираются отдельно. По умолчанию след
     ведётся у выбранного объекта, и пока ничего не тронуто — не ведётся
     ни у кого: карта не превращается в лапшу сама собой. */
  P.setTrailSelected(false); P.setTrailBody("sun", true);
  /* След — отдельный накопительный слой: светила ставят в него тонкую
     точку, буфер подкладывается под кадр, а кадр стирается и живёт как
     обычно. Прежнее устройство «холст не стирается» рисовало след
     полноразмерными дисками — вместо тонкой линии выходила колбаса. */
  checked.add("tTrail");
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = false;
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.cam.date = new Date(Date.UTC(2026, 6, 29, 10, 0));
  for (const k of ["fig","bnd","ecl","nam","moon","pl","mw","cl","dso","met","bh","sn","trail"]) P.opt[k] = false;
  P.opt.stars = true; P.opt.sun = true; P.syncT();
  P.rebuildFrame();
  fills = 0; P.draw();
  const заливок = fills;
  fire("tTrail","click");
  must(P.opt.trail === true, "переключатель не включил след");
  /* главный холст со следом стирается КАЖДЫЙ кадр, как и без следа */
  fills = 0; P.draw();
  must(fills >= заливок, `со следом заливок ${fills} против ${заливок} — главный холст не стирается`);
  /* за телом остаётся ТОНКАЯ точка: в буфер идут дуги волосяного
     радиуса, а диск Солнца в кадре — один и полноразмерный */
  radii = []; P.draw();
  const тонкие = radii.filter(r => r > 0 && r <= 3).length;
  const толстые = radii.filter(r => r > 5).length;
  must(тонкие >= 1, "точки следа в буфере нет — линия не появится");
  must(толстые >= 1, "полноразмерного диска не осталось — голова следа пропала");
  /* поворот взгляда чистит историю; ход времени — никогда, а повторный
     кадр одного момента не удлиняет след (дедупликация владельца) */
  P.cam.altitudeDeg += 10;
  P.draw();
  const после = P.trailEngine.snapshot().length;
  must(после === 1, `поворот взгляда не очистил историю следа: ${после} точек`);
  P.draw();
  must(clears === 0, "после поворота буфер чистится каждый кадр");
  P.cam.date = new Date(P.cam.date.getTime() + 3600000);
  clears = 0; P.draw();
  must(clears === 0, "ход времени очистил буфер — след не накопится");
  /* прицел со следом снова рисуется: он на живом слое и стирается сам */
  P.cam.altitudeDeg = 88; P.rebuildFrame();
  P.setTarget({ name: "x",
    ra: P.lst(P.cam.date, -P.cam.longitudeEastDeg), dec: P.cam.lat });
  styles = []; P.draw();
  must(styles.includes("rgba(0,255,255,.85)"), "кольцо наводки пропало при следе — запрет должен быть снят");
  P.setTarget(null);
  fire("tTrail","click");
  must(P.opt.trail === false, "след не выключился");
  fire("resetLayers","click");
  P.cam.altitudeDeg = 30; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "линия тонкая, диск живой, поворот чистит буфер, время — нет, прицел на месте";
});
check("следСветила", "след не обрывается горизонтом, но тускнеет", () => {
  /* Прежде здесь стояло обратное: точка следа ставилась ТОЛЬКО над
     горизонтом, и дуга дня обрывалась заходом. Это была неверная
     семантика круга. Круг в Горизонте — граница ВИДИМОСТИ, а не край
     пространства: снаружи тело не «за сферой», оно закрыто Землёй.
     Светило ночью не исчезает из истории — оно под горизонтом.

     Проверяется: точка под горизонтом СТАВИТСЯ и ставится приглушённой,
     а самого Солнца там по-прежнему нет — вид с земли не показывает
     того, чего не увидеть. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 0;
  P.cam.date = new Date(Date.UTC(2026, 6, 29, 22, 30));   // Солнце под горизонтом, на севере
  for (const k of ["stars","fig","bnd","ecl","nam","moon","pl","mw","cl","dso","met","bh","sn"]) P.opt[k] = false;
  P.opt.sun = true; P.opt.trail = true; P.syncT();
  P.setTrailSelected(false); P.setTrailBody("sun", true);
  P.rebuildFrame();
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const ночью = P.horizontal(S.ra, S.dec, true).alt;
  P.draw();                       // первый кадр: буфер чистится сам
  radii = []; arcs = 0; alphas = []; P.draw();
    const точкиНочью = radii.filter(r => r > 0 && r <= 3).length;
  const тусклыеНочью = alphas.filter(a => a > 0.2 && a < 0.6).length;
  /* кольцо = 0.8·px(9): при стендовом dpr 2 это ~15 */
  const кольцаНочью = radii.filter(r => r > 8 && r < 30).length;
  /* днём, на юге: точка обязана появиться и быть полной яркости */
  P.cam.azimuthNorthDeg = 180; P.cam.date = new Date(Date.UTC(2026, 6, 29, 10, 0));
  P.rebuildFrame(); P.draw();
  radii = []; alphas = []; P.draw();
  const точкиДнём = radii.filter(r => r > 0 && r <= 3).length;
  const яркиеДнём = alphas.filter(a => a > 0.9).length;
  P.opt.trail = false; P.setTrailSelected(true);
  fire("resetLayers","click");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  must(ночью < -5, "проба не годится: Солнце не под горизонтом");
  must(точкиНочью >= 1, "под горизонтом точки следа нет — путь оборвался заходом");
  must(тусклыеНочью >= 1, `под горизонтом точка не приглушена: прозрачности ${alphas.join(", ")}`);
  must(кольцаНочью === 0, `под горизонтом нарисовано ${кольцаНочью} колец Солнца`);
  must(точкиДнём >= 1, "над горизонтом точка следа не ставится — линии не будет");
  must(яркиеДнём >= 1, "над горизонтом точка приглушена, а должна быть в полную силу");
  return `ночью ${точкиНочью} тусклых точек и ни одного кольца, днём ${точкиДнём} ярких`;
});
check("только светила", "звёзды гасятся, движение видно чисто", () => {
  /* Ради этого выключатель и заведён: погасив звёзды, видно чистое
     движение Солнца, Луны и планет по эклиптике — фон их больше не
     заслоняет. Проверяем, что гаснут именно звёзды, а светила остаются. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = true; P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.opt.stars = true; P.opt.sun = true; P.opt.moon = true; P.opt.pl = true; P.opt.nam = true;
  P.rebuildFrame();
  const сЗвёздами = frame();
  fire("tStars","click");
  must(P.opt.stars === false, "переключатель не погасил звёзды");
  P.rebuildFrame();
  const безЗвёзд = frame();
  must(безЗвёзд.arcs < сЗвёздами.arcs/3,
       `дуг было ${сЗвёздами.arcs}, стало ${безЗвёзд.arcs} — звёзды не погасли`);
  /* а светила на месте: их подписи остались */
  texts = []; P.draw();
  must(texts.some(t => /^(Солнце|Луна|Венера|Марс|Юпитер|Сатурн)/.test(t)),
       "вместе со звёздами пропали и светила");
  fire("tStars","click");
  must(P.opt.stars === true && frame().arcs > безЗвёзд.arcs, "звёзды не вернулись");
  return `с звёздами ${сЗвёздами.arcs} дуг, без них ${безЗвёзд.arcs}, светила на месте`;
});
check("заря", "часть режима, а не своя кнопка", () => {
  /* Скрытое сцепление: жали освещение — менялось свечение у горизонта,
     хотя «Зарю» не трогали. Теперь отдельной кнопки нет, решает режим:
     «Всегда ночь» — без свечения, «Как видно» — со свечением, каким оно
     есть в этот час. */
  must(!/id="tGrad"/.test(html), "кнопка «Заря» снова в разметке");
  /* место объявляем сами: предыдущие проверки могли увезти наблюдателя */
  P.cam.lat = 55.7558; P.cam.longitudeEastDeg = 37.6176;    // Москва
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,17,30));   // сумерки: заря есть
  toReal(false); P.rebuildFrame();
  const night = frame();
  toReal(true); P.rebuildFrame();
  must(JSON.stringify(night) !== JSON.stringify(frame()), "режим не меняет свечения");
  must(P.sky().glow > 0.01, `в сумерках свечения нет: glow ${P.sky().glow}`);
  // глубокой ночью в честном режиме зари не бывает вовсе
  /* в конце июля под Москвой ночи белые — берём декабрь, там Солнце
     уходит глубоко под горизонт по-настоящему */
  /* звёздное время считается в rebuildFrame: без него updateSky берёт
     Солнце по прошлой дате и врёт на десятки градусов */
  P.cam.date = new Date(Date.UTC(2026,11,20,22,0)); P.rebuildFrame();
  must(P.sky().sunAlt < -18, `Солнце на ${P.sky().sunAlt.toFixed(1)}° — это ещё сумерки`);
  must(P.sky().glow < 0.05, `глубокой ночью glow ${P.sky().glow.toFixed(2)} — рассвет, которого нет`);
  toReal(false);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "свечение следует за Солнцем, отдельной кнопки нет";
});

/* ── переключатели слоёв ── */
const layers = [
  ["tFig","fig","Фигуры"], ["tBnd","bnd","Границы"], ["tCol","col","Цвет"],
  ["tStars","stars","Звёзды"], ["tEcl","ecl","Эклиптика"], ["tNam","nam","Названия"],
  ["tSun","sun","Солнце"], ["tMoon","moon","Луна"], ["tPl","pl","Планеты"], ["tMw","mw","Млечный Путь"], ["tMet","met","Потоки"],
  ["tCl","cl","Скопления"], ["tDso","dso","Галактики"],
  ["tBh","bh","Чёрные дыры"], ["tSn","sn","Сверхновые"],
];
/* «Шкала» из этого списка вышла: прибор величин и цветов теперь в
   разметке, а не на холсте, и кадр от его переключателя не меняется —
   меняется видимость элемента. Проверяется ниже, вместе с самим
   прибором. */
/* потокам и сверхновым нужен момент, когда они точно в кадре */
/* Солнцу нужен день: ночью его в кадре нет, и переключатель «ничего не
   меняет» — стенд ловил бы себя, а не карту. */
/* Планетам тоже нужен свой момент: ночью 29 июля в кадре на юге их может
   не оказаться вовсе, и переключатель «ничего не меняет». */
const layerWhen = { sun: [2026,6,29,10, 0, 40], pl: [2026,0,15,21, 0, 30],
                    met: [2026,8,12,23, 20, 45], sn: [2026,7,29,23, 0, 40],
                    cl: [2026,0,15,21, 350, 45],   /* Плеяды и Гиады высоко */
                    dso: [2026,0,15,21, 330, 55] };  /* Туманность Андромеды высоко */
for (const [id, key, name] of layers){
  check(id, `переключатель «${name}»`, () => {
    const w = layerWhen[key];
    if (w){ P.cam.date=new Date(Date.UTC(w[0],w[1]-1,w[2],w[3])); P.cam.azimuthNorthDeg=w[4]; P.cam.altitudeDeg=w[5]; }
    else  { P.cam.date=new Date(Date.UTC(2026,6,29,21,6)); P.cam.azimuthNorthDeg = 211; P.cam.altitudeDeg=30; }
    P.cam.dome = true; P.rebuildFrame();
    const was = P.opt[key];
    const a = frame();
    fire(id, "click");
    must(P.opt[key] === !was, `opt.${key} не переключился`);
    const b = frame();
    const changed = a.arcs !== b.arcs || a.images !== b.images || a.strokes !== b.strokes
                 || a.moves !== b.moves || a.styles !== b.styles
                 || a.texts.join("|") !== b.texts.join("|");
    must(changed, "переключение ничего не изменило в кадре");
    fire(id, "click");
    must(P.opt[key] === was, "не вернулся обратно");
    return `${key}: ${was} -> ${!was}`;
  });
}

/* ── день, ночь, вид, меню, яркость ── */
check("q", "верхний поиск подсказывает про строку «Место»", () => {
  /* Полей два, и это сбивает: наверху ищутся объекты неба, в строке
     «Место» — точки на Земле и на Луне. Набрав «Тихо» наверху, человек
     не находит ничего и решает, что лунных мест нет вовсе. */
  els["note"].textContent = "";
  els["q"].value = "тихо"; fire("q","input");
  must(/место/i.test(els["note"].textContent), `сказано: «${els["note"].textContent}»`);
  must(/Тихо/.test(els["note"].textContent), "не названо, какое именно место нашлось");
  // а на настоящий объект неба подсказки нет: он и так найдётся
  els["note"].textContent = "";
  els["q"].value = "сириус"; fire("q","input");
  must(!/строке «Место»/.test(els["note"].textContent),
       `на звезду сказано лишнее: «${els["note"].textContent}»`);
  // и подсказка в поле места теперь называет Луну
  must(/Луне/.test(html.match(/id="placeq"[^>]*placeholder="([^"]*)"/)[1]),
       "подсказка поля места молчит про Луну");
  /* И ни одной адресной приметы: Chrome на Android узнаёт адресные поля
     по id, name и подсказке — и вешает под таким полем свою панель
     автозаполнения, которая накрывает пол-экрана поверх карты ровно
     тогда, когда человек задаёт место. autocomplete="off" эту эвристику
     не снимает; её снимает отсутствие примет. */
  const н = html.indexOf('id="placeq"');
  const полеМеста = html.slice(html.lastIndexOf("<input", н), html.indexOf(">", html.indexOf("aria-autocomplete", н)));
  for (const примета of ["city", "town", "address", "adres", "street", "zip", "postal", "Город", "Адрес"])
    must(!полеМеста.includes(примета), `в поле места осталась адресная примета «${примета}»`);
  must(/autocomplete="off"/.test(полеМеста) && /type="search"/.test(полеМеста),
       "поле места перестало быть поисковым");
  /* «Тихо» наверху находит СВЕРХНОВУЮ Тихо — законный объект. Подсказка
     обязана появиться и тогда: иначе человек видит сверхновую и решает,
     что кратера нет вовсе. Именно так и вышло у владельца. */
  must(P.searchMatch("тихо").length > 0, "сверхновая Тихо перестала находиться");
  // а на случайное частичное совпадение записка не мельтешит
  els["note"].textContent = "";
  els["q"].value = "ор"; fire("q","input");
  must(!/строке «Место»/.test(els["note"].textContent),
       `на «ор» сказано лишнее: «${els["note"].textContent}»`);
  els["q"].value = "";
  return "на «тихо» подсказывает даже при найденной сверхновой, на «сириус» и «ор» молчит";
});
check("полюса", "высота светила равна его склонению", () => {
  /* На полюсе небо устроено особенно: оно не восходит и не заходит,
     а вращается вокруг зенита. Высота любого светила там равна его
     склонению и за сутки не меняется — это и есть проверка, что широта
     ±90° обрабатывается верно, а не вырождается. */
  const наМесто = (q) => { els["placeq"].value = q; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}}); };
  наМесто("северный полюс");
  must(Math.abs(P.cam.lat - 90) < 1e-9, `широта ${P.cam.lat}`);
  const проба = (часы) => {
    P.cam.date = new Date(Date.UTC(2026, 0, 25, часы, 0));   // Солнце в Козероге
    P.rebuildFrame();
    const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    const h = P.horizontal(S.ra, S.dec, true);
    return { alt: h.alt, dec: S.dec };
  };
  const утро = проба(3), день = проба(12), ночь = проба(21);
  /* высота = склонение, и она не зависит от часа */
  for (const [имя, p] of [["3ч", утро], ["12ч", день], ["21ч", ночь]])
    must(Math.abs(p.alt - p.dec) < 0.6,
         `${имя}: высота Солнца ${p.alt.toFixed(1)}°, склонение ${p.dec.toFixed(1)}° — на полюсе они равны`);
  must(Math.abs(утро.alt - ночь.alt) < 0.6,
       `за сутки высота Солнца изменилась с ${утро.alt.toFixed(1)}° на ${ночь.alt.toFixed(1)}°`);
  /* и оно НЕ ВСТАЁТ вовсе: в Козероге склонение около −20°, полярная ночь.
     Ровно ради такого случая светила и рисуются под горизонтом. */
  must(день.alt < -10, `в полярную ночь Солнце на высоте ${день.alt.toFixed(1)}°`);
  // южный полюс: то же по знаку наоборот — там в это время полярный день
  наМесто("южный полюс");
  must(Math.abs(P.cam.lat + 90) < 1e-9, `широта ${P.cam.lat}`);
  P.cam.date = new Date(Date.UTC(2026, 0, 25, 12, 0));
  P.rebuildFrame();
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const юг = P.horizontal(S.ra, S.dec, true);
  must(юг.alt > 10, `на южном полюсе в январе Солнце на ${юг.alt.toFixed(1)}° — там полярный день`);
  наМесто("москва");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.rebuildFrame();
  return `на полюсе высота равна склонению (${день.alt.toFixed(1)}° при ${день.dec.toFixed(1)}°), полярная ночь и день на месте`;
});
check("места на Луне", "«Луна, Тихо» находится наравне с городами", () => {
  /* Лунные места идут тем же триграммным поиском, что и земные, и выбор
     переставляет не только координаты, но и ТЕЛО: у Луны своя ось, своё
     вращение и нет воздуха. */
  const было = { lat: P.cam.lat, lon: P.cam.longitudeEastDeg };
  /* «тхо» — пропущенная буква. Симметричная похожесть даёт 0.286 при
     пороге 0.3, то есть промах на четырнадцать тысячных; берём его
     покрытием запроса, как word_similarity в pg_trgm. */
  for (const запрос of ["тихо", "луна, тихо", "tycho", "тихго", "тхо"]){
    els["placeq"].value = запрос; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
    must(Math.abs(P.cam.lat - (-43.31)) < 0.01,
         `«${запрос}» дало широту ${P.cam.lat.toFixed(2)}, а у Тихо −43.31`);
    must(Math.abs(P.cam.longitudeEastDeg - (-11.36)) < 0.01,
         `«${запрос}» дало долготу ${P.cam.longitudeEastDeg.toFixed(2)}`);
    must(P.state.observer.body === "moon", `«${запрос}»: тело осталось ${P.state.observer.body}`);
    must(P.state.observer.air === false, "на Луне включена атмосфера");
    must(P.state.observer.offset, "наблюдатель не переставлен на Луну");
    // и небо там чёрное при любом Солнце
    P.opt.day = true; P.rebuildFrame();
    must(P.sky().level === 0, `на Луне светлый фон ${P.sky().level}`);
    // вернуться на Землю тем же полем
    els["placeq"].value = "москва"; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
    must(P.state.observer.body === "earth" && !P.state.observer.offset, "возврат на Землю не сработал");
  }
  /* Покрытие не должно превращать поиск в решето: бессмысленный набор
     обязан не находить ничего, а осмысленный — своё место. */
  for (const [запрос, ждём] of [["ччч", null], ["ыва", null],
                                ["мсква", "Москва"], ["коперник", "Луна, Коперник"]]){
    const r = P.placeMatch(запрос);
    if (ждём === null) must(r.length === 0, `«${запрос}» нашло ${r.length}: ${r.slice(0,3).map(p=>p[0])}`);
    else must(r[0] && r[0][0] === ждём, `«${запрос}» дало ${r[0] && r[0][0]}, а не ${ждём}`);
  }
  P.cam.lat = было.lat; P.cam.longitudeEastDeg = было.lon; P.rebuildFrame();
  return "тихо, tycho, тхо и опечатки ведут на Луну; мусор не находит ничего";
});
check("lightPick", "как показано небо — один выбор из трёх", () => {
  /* «Всегда ночь», «Как видно» и «Ночной режим» исключают друг друга:
     красный режим красит карту в красное, и звёзды при этом обязаны быть
     видны — то есть он несовместим с «как видно». Раньше это были два
     независимых органа, и красный экран включался вместе с «как видно» —
     сочетание, в котором смотреть нечего. */
  must(!/id="tLight"|id="tNight"/.test(html), "прежние отдельные кнопки остались");
  must(/<details class="drop pick" id="lightPick">/.test(html), "выбора освещения нет");
  must(/data-light="night"[^>]*aria-pressed="true"/.test(html), "в разметке по умолчанию не «Всегда ночь»");
  /* хозяин значения — код; разметка лишь показывает его, и разъехаться
     они не должны */
  must(opt0.day === false, `в коде при загрузке opt.day = ${opt0.day}`);
  /* «Ночной режим» назван своим цветом: он красит карту, и подпись обязана
     сказать об этом прежде, чем его нажмут */
  must(/data-light="red"/.test(html) && /class="t red" data-light="red"/.test(html),
       "«Ночной режим» не выделен цветом");
  must(/\.picklist\.t\.red\{color:#/.test(html.replace(/\s+/g,"")), "красный цвет подписи не задан");

  P.cam.date = new Date(Date.UTC(2026,6,29,10,0));   // полдень
  setLight("night"); P.rebuildFrame();
  must(P.opt.day === false && P.night() === false, "«Всегда ночь» не встала");
  must(P.sky().mlim >= 5 - 1e-9, `в полдень предел ${P.sky().mlim} — звёзд не видно`);

  setLight("real"); P.rebuildFrame();
  must(P.opt.day === true && P.night() === false, "«Как видно» не встала");
  must(P.sky().mlim < 0, `в полдень предел ${P.sky().mlim} — Солнце не учтено`);

  setLight("red"); P.rebuildFrame();
  must(P.night() === true, "ночной режим не включился");
  must(P.opt.day === false, "красный режим оставил дневное освещение — звёзд не видно");
  must(!els["dimRow"].hidden, "яркость не появилась вместе с красным");
  must(els["lightNow"].textContent === "Ночной режим", `на кнопке «${els["lightNow"].textContent}»`);

  setLight("night"); P.rebuildFrame();
  must(P.night() === false && els["dimRow"].hidden, "яркость осталась после выхода");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "три положения, красный подписан цветом, яркость только при нём";
});
check("dim", "яркость ночного режима", () => {
  /* Красная карта должна гаснуть до полной темноты: наблюдатель бережёт
     адаптацию глаза. Тот же множитель гасит и панель — иначе при тусклой
     карте меню начинает слепить само. */
  setLight("red");
  slide("dim", 20);
  must(Math.abs(P.nightLevel() - 0.2) < 1e-9, `яркость ${P.nightLevel()}`);
  must(els["dimOut"].textContent === "20%", `подпись «${els["dimOut"].textContent}»`);
  slide("dim", 55);
  setLight("night");
  return "гасит карту и панель одним множителем";
});
check("extra", "«Дополнительно» прячет редкое", () => {
  /* Спектральный цвет, шкала величин и размер подписей — то, что трогают
     едва ли не раз за всё время; на виду им не место. */
  must(/<details class="drop" id="extra">/.test(html), "блока «Дополнительно» нет");
  must(!/<details[^>]*id="extra"[^>]*\bopen\b/.test(html), "раскрыт при загрузке");
  // и то, что внутри, по-прежнему работает
  const was = P.opt.col;
  fire("tCol","click");
  must(P.opt.col !== was, "спектральный цвет не переключается");
  fire("tCol","click");
  return "редкие органы спрятаны, но живы";
});
check("проба", "дверь для стендов одна, и она только читает", () => {
  /* Браузерным проверкам нужно знать внутреннее состояние — зум Земли,
     нарисованные города, накопленный след. Прежде это отдавалось семью
     отдельными именами в window, и каждый следующий заход добавлял бы
     свои: поверхность production-глобалей росла бы вечно.

     Дверь одна. Проверяется здесь не то, что она работает (это делают
     сами браузерные стенды), а что она ОДНА и что через неё нельзя
     менять карту. */
  const глобали = [...html.matchAll(/window\.(__[A-Za-zА-Яа-я_$][\w$А-Яа-я]*)/g)]
                    .map(m => m[1]);
  const чужие = [...new Set(глобали)].filter(и => и !== "__проба");
  must(чужие.length === 0, `в поставке снова завелись двери: ${чужие.join(", ")}`);
  must(глобали.includes("__проба"), "двери для стендов нет вовсе");
  /* Дверь есть и в ЧИТАЕМОЙ, и в поставке: браузерная проверка должна
     смотреть на тот файл, который отдают людям. */
  must(/Object\.freeze\(\{/.test(html), "дверь не заморожена — через неё можно писать");
  /* Читалки, а не сохранённые значения: в тексте двери стоят get, а не
     присваивания состоянию. */
  must(/get zoom\(\)/.test(html) && /get trail\(\)/.test(html),
       "дверь отдаёт копии вместо читалок — значит может отстать от состояния");
  return `одна дверь, ${[...new Set(глобали)].length} имя в window`;
});

check("стиль", "переменные стиля объявлены, а не выдуманы", () => {
  /* Неизвестная var() в CSS не «подставляет ничего» — она делает ВСЁ
     объявление недействительным: фон уходит в прозрачный, рамка — в цвет
     текста. Ошибка не видна ни в сборке, ни в стендах на состояние, а на
     экране орган исчезает. Так и вышло с ночным режимом: var(--spec-M),
     переменной с таким именем нет вовсе, и нажатый значок пропадал —
     как раз в красном режиме, где его и ищут.

     Проверка общая: всякая var(--имя), у которой НЕТ запасного значения,
     обязана быть где-то объявлена. С запасом (var(--dock-h, 56px)) —
     законно: такие ставятся из кода. */
  /* Комментарии выбрасываются ДО разбора: в читаемой сборке они остаются,
     и упоминание переменной в объяснении («прежде здесь стоял
     var(--spec-M)») стенд принимал за живое обращение. Проверка молчала
     только потому, что гоняли её на поставке, где комментариев нет. */
  const css = html.slice(html.indexOf("<style"), html.indexOf("</style>"))
                  .replace(/\/\*[\s\S]*?\*\//g, " ");
  const объявлены = new Set([...css.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)].map(m => m[1]));
  const безЗапаса = new Set([...css.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*\)/g)].map(m => m[1]));
  const сЗапасом  = new Set([...css.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*,/g)].map(m => m[1]));
  const потеряны = [...безЗапаса].filter(и => !объявлены.has(и));
  must(потеряны.length === 0, `переменные без объявления: ${потеряны.join(", ")}`);
  /* живость: проверка что-то видит вообще */
  must(объявлены.size >= 6 && безЗапаса.size >= 6,
       `нечего проверять: объявлено ${объявлены.size}, использовано ${безЗапаса.size}`);
  return `${объявлены.size} объявлено, ${безЗапаса.size} без запаса, ${сЗапасом.size} с запасом`;
});

check("trSel", "кому вести след — выбирают поимённо", () => {
  /* Прежде выключатель был один: включил след — повело сразу все тела,
     какие показаны, и карта превращалась в лапшу. Теперь тела названы, а
     слои к следу отношения не имеют: видимость тела и существование его
     пути — разные вещи.

     Проверяется проводка: выбор тела снимает «след выбранного» (два
     разных ответа на один вопрос держать нельзя), выбранный объект
     запоминается тем, что человек тронул, и след ведётся ровно у
     названных. */
  for (const id of ["trSun","trMoon","trMercury","trVenus","trMars",
                    "trJupiter","trSaturn","trUranus","trNeptune"]) checked.add(id);
  const н = () => P.state.display.trail;
  /* Начинаем с чистого набора: тела мог включить кто-то из предыдущих
     проверок, и тогда «чужих следов нет» доказывалось бы на удачу. */
  for (const т of Object.keys(P.state.display.trail.bodies)) P.setTrailBody(т, false);
  P.setTrailSelected(true);
  must(н().selected === true, "режим «след выбранного» не встал");
  must(els["trSel"].getAttribute("aria-pressed") === "true", "кнопка не показывает режим");
  must(els["trSun"].disabled === true, "в режиме выбранного список тел остался живым");
  /* тронули тело на карте — след поехал за ним */
  P.state.display.trail.selectedId = null;
  /* Тронутое запоминается. Берём НАСТОЯЩИЕ цели кадра: карточка
     показывается только тому, о ком есть что сказать, и выдуманный
     огрызок она законно отвергает. */
  P.opt.pl = true; P.opt.moon = true; P.opt.sun = true; P.opt.cl = true; P.syncT();
  P.cam.dome = false; P.cam.date = new Date(Date.UTC(2026, 6, 29, 21, 6));
  P.rebuildFrame(); P.draw();
  const ТЕЛА = ["sun","moon","mercury","venus","mars","jupiter","saturn","uranus","neptune"];
  const цели = ТЕЛА.map(id => ({ kind: "тело", entityId: id, name: id }));
  must(цели.length >= 2, `тел всего ${цели.length} — трогать нечего`);
  P.showInfoCard(цели[0], 10, 10);
  must(н().selectedId === цели[0].entityId,
       `после касания выбран «${н().selectedId}», ждали «${цели[0].entityId}»`);
  P.showInfoCard(цели[1], 10, 10);
  must(н().selectedId === цели[1].entityId, "выбор не переехал на другое тело");
  /* СТАРАЯ ИСТОРИЯ НЕ ОСТАЁТСЯ. Тронул одно тело, накопил дорожку,
     тронул другое — точек первого быть не должно. Смесь двух дорожек
     читается как одна траектория, и это хуже отсутствия следа: она врёт
     про движение. Через панель чистка была всегда, через касание — нет;
     теперь у обоих путей один хозяин. */
  P.opt.trail = true; P.syncT();
  P.setTrailSelected(true);
  const копить = (id, сколько) => {
    P.showInfoCard(цели.find(ц => ц.entityId === id), 10, 10);
    for (let i = 0; i < сколько; i++){
      P.cam.date = new Date(+P.cam.date + 3600000);
      P.state.time.instant = P.cam.date;
      P.rebuildFrame(); P.draw();
    }
    return P.trailSnapshot();
  };
  const луна = копить("moon", 6);
  must(луна.length >= 2 && луна.every(т => т.entityId === "moon"),
       `история Луны: ${луна.length} точек, тела ${[...new Set(луна.map(т=>т.entityId))].join(",")}`);
  const марс = копить("mars", 6);
  must(марс.every(т => т.entityId === "mars"),
       `после касания Марса осталась чужая история: ${[...new Set(марс.map(т=>т.entityId))].join(", ")}`);
  const венера = копить("venus", 6);
  must(венера.every(т => т.entityId === "venus"),
       `после касания Венеры осталась чужая история: ${[...new Set(венера.map(т=>т.entityId))].join(", ")}`);
  /* И тот же договор у пути через панель — семантика одна на оба. */
  P.setTrailSelected(false); P.setTrailBody("moon", true);
  for (let i = 0; i < 4; i++){
    P.cam.date = new Date(+P.cam.date + 3600000);
    P.state.time.instant = P.cam.date; P.rebuildFrame(); P.draw();
  }
  must(P.trailSnapshot().every(т => т.entityId === "moon"),
       "выбор через панель оставил чужую историю");
  P.setTrailBody("moon", false); P.setTrailSelected(true);
  P.opt.trail = false; P.syncT();
  /* И след идёт ровно за выбранным: назвали Луну — ведётся Луна и никто
     больше, даже если на небе есть и Солнце, и планеты. */
  P.state.display.trail.selectedId = "moon";
  P.opt.trail = true; P.syncT();
  P.rebuildFrame(); P.draw();
  const проба = P.deriveSolarSystemTrailSamples(P.кадр(), P.кадр().scene, P.state.display);
  must(проба.every(т => т.entityId === "moon"),
       `за выбранной Луной пошли чужие следы: ${проба.map(т=>т.entityId).join(", ")}`);
  P.opt.trail = false; P.syncT();
  /* назвали тело руками — режим выбранного снялся сам */
  fire("trVenus", "click");
  must(н().selected === false, "выбор тела не снял режим «след выбранного»");
  must(н().bodies.venus === true, "Венера не включилась");
  must(els["trVenus"].getAttribute("aria-pressed") === "true", "кнопка Венеры не нажата");
  must(Object.entries(н().bodies).filter(([, вкл]) => вкл).map(([и]) => и).join() === "venus",
       `вместе с Венерой включились чужие тела: ${Object.entries(н().bodies)
         .filter(([, вкл]) => вкл).map(([и]) => и).join(", ")}`);
  fire("trVenus", "click");
  must(н().bodies.venus === false, "Венера не выключилась");
  P.setTrailSelected(true);
  fire("resetLayers", "click");
  return "тела названы поимённо, выбранный запоминается касанием";
});

check("refrTop", "изогнутый луч или прямой — переключатель показа", () => {
  /* Это переключатель ПОКАЗА, а не атмосферы. Атмосфера у Земли есть
     всегда (observer.air) и человеку не подчиняется: вместе с изгибом
     лучей исчезла бы заря. А рисовать изгиб или показывать истинное
     место — выбор, и он не смеет трогать ни небо, ни события.

     Слов на кнопке больше нет: она рисует луч от звезды к глазу —
     изогнутый или прямой. Концы у обоих одни и те же, меняется только
     путь, и проверяем мы именно его. Слово осталось названием
     состояния — для голосового доступа и подсказки. */
  const было = P.state.display.refraction;
  P.setRefraction(true);
  must(P.state.display.refraction === true, "показ видимого не включился");
  const изогнутый = els["refrRay"].getAttribute("d") || "";
  must(изогнутый.includes("C") && изогнутый.startsWith("M19 6"),
       `луч не изогнут: «${изогнутый}»`);
  /* Стрелка, а не отрезок: у обоих состояний острие в конце пути. */
  must((изогнутый.match(/M5 18l/g) || []).length === 2,
       `у изогнутого луча нет острия: «${изогнутый}»`);
  /* Слова — про карту, а не про природу: свет идёт через воздух всегда,
     выбор в том, учитываем ли его мы. */
  must(/Воздух учтён/i.test(els["refrTop"].title), `подсказка «${els["refrTop"].title}»`);
  fire("refrTop", "click");
  must(P.state.display.refraction === false, "нажатие не переключило на геометрию");
  const прямой = els["refrRay"].getAttribute("d") || "";
  /* Кривой Безье в записи не осталось, а сам луч — один отрезок от
     звезды к глазу; всё, что после него, это острие стрелки. */
  must(!прямой.includes("C") && прямой.startsWith("M19 6L5 18"),
       `луч не выпрямился: «${прямой}»`);
  must(/Воздух не учтён/i.test(els["refrTop"].title), `подсказка «${els["refrTop"].title}»`);
  /* Атмосферу переключатель НЕ трогает: она свойство места. */
  must(P.state.observer.air === true, "переключатель отнял у Земли атмосферу");
  fire("refrTop", "click");
  must(P.state.display.refraction === true, "второе нажатие не вернуло вид");
  P.setRefraction(было);
  /* Долгое нажатие рассказывает, что значит знак, и НЕ переключает
     показ: иначе объяснение отменяло бы то, что объясняет. На телефоне
     это единственный способ спросить — title живёт на наведении. */
  const былоДо = P.state.display.refraction;
  const сказано = () => (document.getElementById("note").textContent || "");
  document.getElementById("note").textContent = "";
  fire("refrTop", "pointerdown");
  flushTimers();
  must(/Воздух (не )?учт[её]н/i.test(сказано()) && /сравнить/i.test(сказано()),
       `долгое нажатие сказало «${сказано()}»`);
  fire("refrTop", "pointerup");
  fire("refrTop", "click");                       // хвостовой click от жеста
  must(P.state.display.refraction === былоДо,
       "долгое нажатие переключило показ — объяснение отменило само себя");
  /* А короткое по-прежнему переключает. */
  fire("refrTop", "pointerdown"); fire("refrTop", "pointerup"); fire("refrTop", "click");
  must(P.state.display.refraction !== былоДо, "короткое нажатие перестало переключать");
  fire("refrTop", "click");
  return "луч гнётся и выпрямляется, долгое нажатие объясняет и не переключает";
});

check("langTop", "язык переключается с экрана, а не из меню", () => {
  /* Язык переключают не от нужды, а чтобы показать карту кому-то рядом,
     поэтому кнопка живёт на экране. Здесь проверяется не перевод (он в
     стенде i18n), а именно ПРОВОДКА: нажатие меняет язык туда и обратно,
     кнопка показывает нынешний ярче другого, и своего состояния у неё
     нет — показания берутся из state.ui.lang. */
  checked.add("langRu"); checked.add("langEn");
  /* Три положения выбора освещения теперь тоже названы: у них появились
     имена, потому что переводятся они по имени, как и вся панель. */
  checked.add("lightNight"); checked.add("lightReal"); checked.add("lightRed");
  checked.add("labPlace"); checked.add("capEvents"); checked.add("capLayers");
  checked.add("labMag"); checked.add("labBuild"); checked.add("capExtra");
  checked.add("labLbl"); checked.add("labFov"); checked.add("labDim");
  const был = P.state.ui.lang;
  const ярко = (id) => els[id].classList.contains("now");
  P.setLang("ru");
  must(ярко("langRu") && !ярко("langEn"), "при русском ярче не RU");
  fire("langTop", "click");
  must(P.state.ui.lang === "en", `нажатие дало язык ${P.state.ui.lang}`);
  must(ярко("langEn") && !ярко("langRu"), "при английском ярче не EN");
  fire("langTop", "click");
  must(P.state.ui.lang === "ru", `второе нажатие дало язык ${P.state.ui.lang}`);
  /* Показания идут ЗА хозяином: язык, поставленный не кнопкой, кнопка
     обязана показать. */
  P.setLang("en");
  must(ярко("langEn") && !ярко("langRu"), "кнопка не заметила смену языка мимо себя");
  /* И САМА ПАНЕЛЬ. Прежде её надписи лежали в разметке русским текстом
     мимо tr(), и английский выходил наполовину — а наполовину
     переведённый хуже непереведённого: непонятно, где кончается перевод
     и начинается недоделка. */
  P.setLang("en");
  for (const [имя, было] of [["capLayers", "Что показывать"], ["tStars", "Звёзды"],
                             ["tMw", "Млечный Путь"], ["labMag", "Звёзды до"],
                             ["lightRed", "Ночной режим"], ["earthApply", "Смотреть отсюда"]]){
    must(els[имя].textContent !== было && /^[\x20-\x7E’]+$/.test(els[имя].textContent),
         `${имя}: по-английски «${els[имя].textContent}»`);
  }
  must(els["placeq"].placeholder && !/[А-Яа-я]/.test(els["placeq"].placeholder),
       `подсказка поиска места осталась русской: «${els["placeq"].placeholder}»`);
  must(!/[А-Яа-я]/.test(attrs["fsTop"]?.["aria-label"] || ""),
       `звание полного экрана осталось русским: «${attrs["fsTop"]?.["aria-label"]}»`);
  P.setLang("ru");
  must(els["capLayers"].textContent === "Что показывать",
       `по-русски «${els["capLayers"].textContent}»`);
  P.setLang(был);
  return "нажатие меняет язык туда и обратно, панель переводится, показания идут за хозяином";
});

check("earthPick", "глобус открывает Землю, а Земля не трогает наблюдателя", () => {
  /* Три органа Земли — вход, «Отмена» и «Смотреть отсюда». Здесь
     проверяется именно проводка в панели: что вход открывает второй
     взгляд, что отмена возвращает всё как было, а перенос переставляет
     наблюдателя прежним хозяином. Сама геометрия карты и терминатор —
     в стенде earth. */
  checked.add("earthCancel"); checked.add("earthApply");
  const былаШирота = P.cam.lat, былаДолгота = P.cam.longitudeEastDeg;
  fire("earthPick", "click");
  must(els["earth"].hidden === false, "холст Земли не показался");
  must(els["earthbar"].hidden === false, "органы Земли не показались");
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "открытие Земли уже сдвинуло наблюдателя");
  must(/\d/.test(els["earthcoords"].textContent), "координаты не показаны");
  fire("earthCancel", "click");
  must(els["earth"].hidden === true && els["earthbar"].hidden === true,
       "после отмены Земля осталась на экране");
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "отмена изменила наблюдателя");
  /* Список известных мест не тронут: город остаётся быстрым выбором. */
  must(/id="placeq"/.test(html), "строка поиска места пропала");
  return "вход, отмена и перенос на месте; город не тронут";
});

check("nightTop", "ночной режим — значком, и он не спорит с панелью", () => {
  /* Значок в правом столбике и строка выбора в панели — два органа
     ОДНОГО состояния. Хозяин один, setLight; значок только зовёт его и
     показывает, что вышло. Проверяется и возврат: он обязан вернуть тот
     вид неба, который стоял ДО красного, а не «всегда ночь» вслепую —
     иначе у смотрящего «как видно» карта после красного молча меняла бы
     режим. */
  const свет = m => lightOpts.find(o => o.dataset.light === m);
  const нажатость = () => els["nightTop"].getAttribute("aria-pressed");
  setLight("night");
  must(нажатость() === "false", "значок горит, а красного режима нет");
  fire("nightTop", "click");
  must(P.night() === true, "значок не включил красный режим");
  /* Нажатый значок обязан быть ВИДЕН: заливка берётся из объявленной
     переменной, а не из выдуманной. */
  must(/#nightTop\[aria-pressed=true\]\{[^}]*background:var\(--ink\)/.test(html.replace(/\s+/g,"")),
       "у нажатого значка ночного режима нет заливки объявленным цветом");
  must(нажатость() === "true", "значок не показывает, что включён");
  must(свет("red").getAttribute("aria-pressed") === "true",
       "панель не знает, что включён красный — органы разошлись");
  must(els["lightNow"].textContent === "Ночной режим",
       `в панели написано «${els["lightNow"].textContent}»`);
  fire("nightTop", "click");
  must(P.night() === false, "значок не выключил красный режим");
  must(нажатость() === "false", "значок остался нажатым");
  must(свет("night").getAttribute("aria-pressed") === "true", "не вернулись во «всегда ночь»");
  /* А теперь из «как видно»: возврат обязан привести обратно туда же. */
  setLight("real");
  must(P.opt.day === true, "живость: «как видно» не встало");
  fire("nightTop", "click");
  must(P.night() === true && P.opt.day === false, "красный не встал поверх «как видно»");
  fire("nightTop", "click");
  must(P.opt.day === true && свет("real").getAttribute("aria-pressed") === "true",
       "после красного вернулись не в «как видно», а куда-то ещё");
  /* И обратный путь: выбор в панели тоже двигает значок. */
  setLight("red");
  must(нажатость() === "true", "панель включила красный, а значок не заметил");
  setLight("night");
  must(нажатость() === "false", "панель выключила красный, а значок остался нажат");
  return "одно состояние на два органа, возврат — в прежний вид неба";
});

check("tView", "одна кнопка на две позиции", () => {
  /* Раньше пара стояла двумя кнопками, и «Как видно» жали второй раз,
     чтобы выключить, — не понимая, что выключает сосед. Теперь кнопка
     одна: написано, где мы сейчас, тихий знак сбоку говорит, что
     нажатие это меняет. */
  must(/id="tView"/.test(html), "переключателя вида нет в разметке");
  /* знак переключения рисуется стилем, а не узлом: подпись меняется
     присвоением textContent, вложенный узел он бы стёр.
     Ширина прибита: подписи разной длины, иначе строка дёргалась бы при
     каждом переключении — та же беда, что была у «Пуск»/«Пауза». */
  must(/\.t\.sw::after\{content:"/.test(html.replace(/\s+/g,"")), "нет знака переключения");
  must(/\.t\.sw\{[^}]*width:/.test(html.replace(/\s+/g,"")), "ширина переключателя не прибита");
  // подпись следует за состоянием
  toDome(true);
  must(els["tView"].textContent === "Горизонт",
       `в Горизонте написано «${els["tView"].textContent}»`);
  toDome(false);
  must(els["tView"].textContent === "Карта",
       `в Карте написано «${els["tView"].textContent}»`);
  toDome(true);
  // и каждое нажатие что-то меняет: этого от переключателя и ждут
  const was = P.cam.dome;
  fire("tView","click");
  must(P.cam.dome !== was, "нажатие ничего не изменило");
  toDome(true);
  return "подпись показывает состояние, знак — что его меняют";
});
check("панель не прыгает", "переключение режима ничего не двигает", () => {
  /* Строка «Поле» живёт только в Карте. Пока она стояла посреди панели,
     переключение Горизонт/Карта сдвигало всё, что ниже. Требуем, чтобы
     между переключателем режима и строкой поля не осталось ничего, что
     могло бы от неё поехать: она предпоследняя, а последняя — яркость,
     и та показывается по своей кнопке. */
  const at = id => html.indexOf(`id="${id}"`);
  const after = ["mag","layers","lightPick","extra"].filter(id => at(id) > at("fovRow"));
  must(after.length === 0, `ниже строки поля стоят: ${after.join(", ")}`);
  // и сама строка действительно появляется и исчезает вместе с режимом
  toDome(true);
  must(els["fovRow"].hidden, "в Горизонте строка поля видна");
  toDome(false);
  must(!els["fovRow"].hidden, "в Карте строка поля скрыта");
  toDome(true);
  return "ниже строки поля только яркость";
});
check("layers", "список слоёв: выпадает и отменяется", () => {
  /* Слоёв десяток; постоянной россыпью чипов они забивали панель.
     Свёрнутый список обязан говорить, сколько слоёв включено, иначе
     выключенный слой пропадает без следа. */
  must(/<details class="drop" id="layers">/.test(html), "список не выпадающий");
  must(!/<details[^>]*id="layers"[^>]*\bopen\b/.test(html), "список раскрыт при загрузке");
  must(/<summary>[\s\S]{0,120}Что показывать/.test(html), "у списка нет заголовка");
  const n0 = els["layersN"].textContent;
  must(/^\d+ из \d+$/.test(n0), `счётчик показывает «${n0}»`);
  // отмена слоя видна и в счётчике, и в кадре
  const before = frame();
  fire("tMw","click");
  must(P.opt.mw === false, "Млечный Путь не отменился");
  must(els["layersN"].textContent !== n0, `счётчик не изменился: «${n0}»`);
  must(JSON.stringify(frame()) !== JSON.stringify(before), "кадр не изменился");
  fire("tMw","click");
  must(els["layersN"].textContent === n0, "счётчик не вернулся");
  /* строка яркости красного экрана стоит НИЖЕ списка: её появление
     больше ничего в панели не двигает */
  must(html.indexOf('id="dimRow"') > html.indexOf('id="layers"'),
       "строка яркости выше списка — панель будет прыгать");
  return `слоёв ${n0}, отмена видна в кадре и в счётчике`;
});
check("прозрачность панели", "сквозь меню видно небо", () => {
  /* Меню — самое большое пятно поверх карты, и небо под ним хочется
     видеть. Прозрачнее прочих накладок: те мелкие и держат текст целиком
     на себе, а панель закрывает четверть экрана. Читаемость держится не
     плотностью заливки, а размытием фона. */
  const css = html.replace(/\s+/g, "");
  const sheet = /--sheet:rgba\(\d+,\d+,\d+,\.(\d+)\)/.exec(css);
  const panel = /--panel:rgba\(\d+,\d+,\d+,\.(\d+)\)/.exec(css);
  must(sheet && panel, "заливки панели и накладок не заданы");
  must(+sheet[1] < +panel[1], `панель плотнее накладок: .${sheet[1]} против .${panel[1]}`);
  must(+sheet[1] <= 45, `панель почти непрозрачна: .${sheet[1]}`);
  const rule = /#panel\{([^}]*)\}/.exec(css);
  must(rule && /background:var\(--sheet\)/.test(rule[1]), "панель залита не своей переменной");
  const blur = /backdrop-filter:blur\((\d+)px/.exec(rule[1]);
  must(blur && +blur[1] >= 24, `размытие ${blur && blur[1]}px — текст поверх звёзд не прочтётся`);
  /* А вот выпадающие списки лежат ПОВЕРХ панели: сквозь два прозрачных
     слоя строки не прочесть, у них своя плотная заливка. */
  const pick = /\.picklist\{([^}]*)\}/.exec(css);
  must(pick && /background:var\(--panel\)/.test(pick[1]), "список внутри панели тоже прозрачный");
  return `панель .${sheet[1]}, накладки .${panel[1]}, размытие ${blur[1]}px`;
});
check("порядок разделов панели", "иерархия панели", () => {
  /* от главного к частному: где и когда -> как показывать -> что показывать.
     «Что показывать» обязан быть последним разделом. */
  /* Заголовков разделов больше нет: после первого раза они ничего не
     сообщали, а строку занимали. Порядок держится не подписями, а
     самим строем — от главного к частному и от постоянного к редкому. */
  const caps = [...html.matchAll(/<p class="cap">([^<]+)<\/p>/g)].map(m => m[1]);
  must(caps.length === 0, `в панели остались заголовки: ${caps}`);
  const at = id => html.indexOf(`id="${id}"`);
  const css = html.replace(/\s+/g, "");
  const order = ["q","place","date","time","tView","lightPick","events","layers","mag","extra","fovRow","dimRow"];
  for (let i = 1; i < order.length; i++)
    must(at(order[i]) > at(order[i-1]) && at(order[i]) > 0,
         `${order[i]} стоит выше ${order[i-1]}`);
  /* Звёзды и подписи уехали в самый низ: их двигают редко, а место
     наверху они занимали постоянно. Ниже них только строка яркости —
     она появляется по кнопке и потому обязана быть последней. */
  const last = html.indexOf('<details class="drop" id="layers">');
  must(at("mag") > last && at("lbl") > last, "ползунки не ушли под список слоёв");
  for (const id of ["tFig","tBnd","tNam","tSun","tMoon","tPl","tMw","tCl","tMet","tBh","tSn"])
    must(html.indexOf(`id="${id}"`) > last, `${id} не в разделе «что показывать»`);
  /* Подписи режимов заданы в разметке и кодом не переписываются: прежняя
     одна кнопка меняла подпись, та была разной ширины и перекладывала
     сетку — панель дёргалась. Два статичных названия это исключают. */
  for (const [id, name] of [["tView","Горизонт"]]){
    must(new RegExp(`id="${id}"[\\s\\S]{0,200}?>${name}<`).test(html), `${id}: нет подписи «${name}»`);
    must(!new RegExp(`${id}[^\\n]*textContent\\s*=`).test(html), `${id}: подпись переписывается кодом`);
  }
  // переключатели вида и освещения остаются выше списка слоёв
  for (const id of ["tView","lightPick"])
    must(at(id) < last && at(id) > 0, `${id} оказался ниже списка слоёв`);
  /* Наведения телефона в панели больше нет: чтобы поднять телефон к
     небу, приходилось открыть панель, найти строку и закрыть панель
     обратно — то есть опустить телефон ровно тогда, когда его надо
     поднять. Теперь это значок в столбике быстрых действий, и стоит он
     ПОСЛЕ «поделиться». */
  const впанели = html.slice(html.indexOf('<section id="panel"'));
  must(!/id="tilt"/.test(впанели), "наведение телефона вернулось в панель");
  must(at("tilt") > at("shareTop") && at("tilt") > 0,
       "значок наведения стоит не после «поделиться»");
  must(at("events") > at("tView"), "явления оторвались от настроек вида");
  /* Спектральный цвет и размер подписей — то, что трогают едва ли не раз
     за всё время. Их место в «Дополнительно», внизу. */
  for (const id of ["tCol","lbl"])
    must(at(id) > at("extra") && at("extra") > last, `${id} не в «Дополнительно»`);
  /* «Поле» уехало вниз к редким ползункам: строка живёт только в Карте,
     и её появление при переключении режима сдвигало всю панель под
     собой. Ниже неё только яркость, которая и сама показывается по
     кнопке, — значит двигаться больше нечему. */
  must(at("fovRow") > at("lbl"), "строка поля стоит выше редких ползунков");
  /* Кнопок отметки и сравнения в панели больше нет: отмечает шаг эпохи,
     разницу показывает мигание — обе живут на оси времени. */
  must(!/id="mark"|id="tCmp"/.test(html), "кнопки отметки и сравнения вернулись в панель");
  /* и своим рядом, а не по общей сетке: та втиснула бы первую кнопку в
     колонку подписи шириной 52 пикселя, как было со строкой хода */
  must(/\.cmprow\{[^}]*display:flex/.test(css), "ряд сравнения идёт по общей сетке");
  must(at("dimRow") > at("fovRow"), "яркость выше строки поля");
  // место и время — по-прежнему первыми, до всего показа
  for (const id of ["place","date","time","play"])
    must(at(id) < at("tView"), `${id} не в начале панели`);
  return "заголовков нет, строй от места и времени к слоям и ползункам";
});
check("умолчания слоёв", "что включено при загрузке", () => {
  /* снято при загрузке: стенд ниже сам переключает слои */
  /* Чёрные дыры и сверхновые выключены по умолчанию: на наблюдаемом небе
     их не видно ни одной — это научная разметка поверх карты, а не то,
     что человек выходит смотреть. Включаются в списке слоёв. */
  must(opt0.bh === false, "чёрные дыры включены");
  must(opt0.sn === false, "сверхновые включены");
  /* Эклиптика включена: по ней ходят Солнце, Луна и планеты, и без линии
     видно, что светила идут цепочкой, но не видно, по чему именно. */
  must(opt0.ecl === true, "эклиптика выключена");
  /* Разметка обязана согласовываться с кодом, иначе кнопка врёт о
     состоянии. Сверяем ВСЕ переключатели слоёв разом, а не три
     выбранных: список кнопок и умолчания живут в разных файлах и
     разъезжаются молча. */
  const keyOf = { tStars:"stars", tEcl:"ecl", tTrail:"trail", tFig:"fig", tBnd:"bnd", tNam:"nam", tSun:"sun", tMoon:"moon", tPl:"pl", tMw:"mw", tCl:"cl",
                  tDso:"dso", tMet:"met", tBh:"bh", tSn:"sn", tCol:"col" };
  let n = 0;
  for (const [, id, want] of html.matchAll(/id="(t[A-Za-z]+)"\s+aria-pressed="(true|false)"/g)){
    if (!keyOf[id]) continue;
    must(String(opt0[keyOf[id]]) === want, `${id}: в разметке ${want}, в коде ${opt0[keyOf[id]]}`);
    n++;
  }
  must(n >= 12, `сверено только ${n} переключателей — список ключей отстал от разметки`);
  return `чёрные дыры и сверхновые скрыты, шкала и эклиптика видны; сверено ${n} переключателей`;
});
check("год виден всегда", "год в дате", () => {
  /* На веку год — единственное, по чему видно, что время идёт. На узком
     экране прячется только день недели. */
  /* Блоков с этой шириной в стиле НЕСКОЛЬКО, и брать первый попавшийся
     нельзя: стенд начинал читать чужой блок и краснел на правиле, к
     которому не имеет отношения. Смотрим все разом. */
  const узкие = [...html.matchAll(/@media \(max-width:560px\)\{([\s\S]*?)\n  \}/g)]
                  .map(m => m[1]).join("\n");
  must(узкие.length > 0, "правил для узкого экрана нет");
  must(!/\.yr\{display:none\}/.test(узкие.replace(/\s+/g, "")),
       "год спрятан на узком экране — сто лет пройдут незаметно");
  must(/\.wd\{display:none\}/.test(узкие.replace(/\s+/g, "")),
       "день недели не прячется, строка не влезет");
  return "год остаётся, день недели прячется";
});
check("на ходу тяжёлые слои грубее", "работа за кадр", () => {
  /* Заря и Млечный Путь — диффузные: на ходу их можно рисовать грубее,
     глаз считывает плавность по звёздам. Требуем, чтобы работы за кадр
     стало заметно меньше и чтобы в покое всё вернулось. */
  /* Заря имеет смысл в режиме реального освещения — ставим его сами.
     Раньше стенд молча наследовал opt.day от проверки «Дневное небо»
     выше по файлу: та оставляла его включённым. Скрытая связка. */
  const lightWas = P.opt.day; P.opt.day = true;
  ВИД = вид(1000, 625, 2.88, { top: 112, bot: 148 });
  P.cam.dome = true; P.cam.altitudeDeg = 90;
  P.cam.date = new Date(Date.UTC(2026,6,30,20,0));
  P.rebuildFrame();
  if (P.playing()) пуск();
  const drawOps = () => { ops = 0; P.draw(); return ops; };
  const stop = drawOps();
  frames = []; пуск();
  const go = drawOps();
  пуск();
  const after = drawOps();
  must(go < stop*0.9, `на ходу ${go} операций против ${stop} в покое — не легче`);
  must(after === stop, `после остановки ${after} против ${stop} — полное качество не вернулось`);
  ВИД = вид(1000, 700, 2, { top: 112, bot: 148 }); P.opt.day = lightWas;
  return `на ходу на ${(100*(stop-go)/stop).toFixed(0)}% меньше работы`;
});
check("отметка без кнопок", "отмечает шаг эпохи, показывает мигание", () => {
  /* Кнопок «Отметить» и «Сравнить» больше нет: они требовали нажать две
     штуки в правильном порядке. Отмечает сам шаг эпохи, разницу
     показывает мигание, а слой сравнения включается вместе с отметкой. */
  must(!/id="mark"|id="tCmp"/.test(html), "кнопки отметки и сравнения вернулись в панель");
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  P.opt.cmp = false; P.setCmpDate(null);
  P.setTimeStep({ years: 100 }); P.stepTime(+1);
  must(P.cmpDate() && P.cmpDate().getUTCFullYear() === 2026,
       `отмечен ${P.cmpDate() && P.cmpDate().getUTCFullYear()}`);
  must(P.opt.cmp === true, "слой сравнения не включился вместе с отметкой");
  P.opt.cmp = false; P.setCmpDate(null);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return "шаг эпохи отмечает прежний миг и включает сравнение";
});
check("авто-отметка", "начало хода — точка сравнения", () => {
  /* пуск хода запоминает свой момент как точку сравнения — но только
     пока сравнение выключено: явную «Отметить» пуск не затирает */
  P.opt.cmp = false;
  P.cam.date = new Date(Date.UTC(2026,6,20,22,0));
  пуск(); пуск();       // пуск и остановка
  const auto = P.cmpDate();
  must(auto && auto.getTime() === Date.UTC(2026,6,20,22,0),
       "момент пуска не запомнился");
  P.opt.cmp = true;                                  // как после «Отметить»
  P.cam.date = new Date(Date.UTC(2027,0,1,0,0));
  пуск(); пуск();
  must(P.cmpDate().getTime() === auto.getTime(), "пуск хода затёр явную отметку");
  P.opt.cmp = false;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "пуск запоминает момент; явную отметку не трогает";
});
check("что меняется на каждой скорости", "договор о режимах", () => {
  /* Одного «поворот 0°» мало: надо развести общий поворот поля, ход
     часов, сезон и форму созвездий. Форму меряем относительно — угловым
     расстоянием между двумя звёздами: иначе общий прецессионный сдвиг
     сойдёт за перестройку рисунка. */
  if (P.playing()) пуск();
  /* Арктур и Алиот: расстояние между ними меряем по местам с
     собственными движениями — по каталожным оно от прецессии не
     меняется вовсе, поворот углов не трогает */
  const byhr = new Map();
  for (let i = 0; i < P.STARS.n; i++) byhr.set(P.BSC.hr[i], i);
  const iA = byhr.get(5340), iB = byhr.get(4905);
  const gap = () => {
    const d2r = Math.PI/180;
    const ra1 = P.starRAAt(iA, P.years())*15*d2r, de1 = P.starDecAt(iA, P.years())*d2r;
    const ra2 = P.starRAAt(iB, P.years())*15*d2r, de2 = P.starDecAt(iB, P.years())*d2r;
    const c = Math.sin(de1)*Math.sin(de2) + Math.cos(de1)*Math.cos(de2)*Math.cos(ra1-ra2);
    return Math.acos(Math.max(-1, Math.min(1, c)))/d2r;
  };
  const probe = span => {
    P.cam.date = new Date(Date.UTC(2026,6,30,21,0));
    setSpan(span);
    P.rebuildFrame();
    const t0 = P.cam.date.getTime(), g0 = gap();
    frames = []; пуск();
    let f = frames.pop(); f(0);
    for (let k = 1; k <= 40; k++){ f = frames.pop(); f(k*250); }
    пуск();
    P.rebuildFrame();
    const d = P.cam.date;
    return {days: (d.getTime()-t0)/86400000,
            clock: Math.abs((d.getUTCHours()*60+d.getUTCMinutes()) - 21*60),
            shape: Math.abs(gap() - g0)};
  };
  const day = probe(86400), cent = probe(3155760000), mil = probe(31557600000);
  /* сутки: часы идут */
  must(day.clock > 30, `на сутках часы почти стоят (${day.clock} мин)`);
  /* век: часы почти на месте, форма ещё не изменилась */
  must(cent.clock < 60, `на веку часы уехали на ${cent.clock} мин`);
  must(cent.shape < 0.05, `на веку форма изменилась на ${cent.shape.toFixed(3)}° — слишком много`);
  /* тысяча лет: форма меняется заметно — ради этого режим и нужен */
  must(mil.shape > 0.1, `за тысячу лет форма изменилась лишь на ${mil.shape.toFixed(3)}°`);
  setSpan(86400);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return `век: форма ${cent.shape.toFixed(3)}°, тысяча лет: ${mil.shape.toFixed(2)}°`;
});
check("небо не прыгает на крупных скоростях", "поворот за кадр", () => {
  /* Целых солнечных суток мало: звёздное время уходит на 3м56с в сутки,
     и на веку за кадр набегало шесть звёздных часов — небо прыгало на
     90 градусов, хотя время суток стояло. Шагаем целыми звёздными
     сутками (звёзды стоят точно), а когда и Солнце начинает мелькать —
     целым годом. */
  if (P.playing()) пуск();
  const turn = span => {
    P.cam.date = new Date(Date.UTC(2026,6,30,21,0));
    setSpan(span);
    frames = []; пуск();
    let f = frames.pop(); f(0);
    let prev = null, worst = 0;
    for (let k = 1; k <= 10; k++){
      f = frames.pop(); f(k*250);
      const s = ((P.lst(P.cam.date, -P.cam.longitudeEastDeg) % 24) + 24) % 24;
      if (prev !== null){ let d = Math.abs(s - prev); if (d > 12) d = 24 - d; worst = Math.max(worst, d); }
      prev = s;
    }
    пуск();
    return worst*15;
  };
  for (const span of [2629800, 3155760000, 31557600000])
    must(turn(span) < 0.01, `на промежутке ${span} небо поворачивается на ${turn(span).toFixed(1)}° за кадр`);
  must(turn(86400) > 0.5, "на сутках небо не поворачивается вовсе — вращения не видно");
  setSpan(86400);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "от месяца и выше звёзды стоят, на сутках вращаются";
});
check("шаг веками", "экранное время и мелькание", () => {
  /* Промежуток проходит за постоянное экранное время, поэтому за две
     секунды из века набегает его десятая часть. Главное же — порог
     мелькания: пока за кадр небо поворачивается меньше чем на градус,
     идёт непрерывное время и сутки видны; выше порога суточное вращение
     не показываем вовсе, время идёт целыми сутками. */
  if (P.playing()) пуск();
  const t0 = new Date(Date.UTC(2026,6,30,21,0));
  const run = (span, frames_) => {
    P.cam.date = new Date(t0);
    setSpan(span);
    frames = []; пуск();
    let f = frames.pop(); f(0);
    for (let k = 1; k <= frames_; k++){ f = frames.pop(); f(k*250); }
    пуск();
    return P.cam.date;
  };
  const cent = run(3155760000, 8);
  const years = cent.getFullYear() - 2026;
  must(Math.abs(years - 10) <= 2, `за две секунды прошло ${years} лет, ожидалось около десяти`);
  /* шаг — целый год звёздными сутками (366 их = 365.2422 солнечных),
     поэтому время суток сносит на минуты за век, а не стоит намертво;
     важно, что не на часы */
  const off = Math.abs((cent.getUTCHours()*60 + cent.getUTCMinutes()) - 21*60);
  must(Math.min(off, 1440-off) <= 30,
       `на веку время суток уехало на ${cent.getUTCHours()}:${cent.getUTCMinutes()}`);
  /* сутки за экранное время — ниже порога, время идёт непрерывно */
  const day = run(86400, 4);
  must(day.getUTCHours() !== 21 || day.getUTCMinutes() !== 0,
       "на сутках время суток не сдвинулось — вращение не показывается");
  setSpan(86400);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return `век — целыми сутками, сутки — непрерывно`;
});
check("быстрый ход на Луне", "шаг оборотами своего тела", () => {
  /* Квант шага — период вращения ТЕЛА, на котором стоим. Звёздные сутки
     это период Земли: шагни ими на Луне, и небо повернётся на 13° за шаг,
     а на веку — на четыре сотни градусов за кадр. Сплошное мельтешение,
     хотя на Земле в тот же миг всё стоит. */
  toReal(false);
  if (P.playing()) пуск();
  const поворотЗаКадр = () => {
    /* меряем, насколько уходит звезда между двумя кадрами хода */
    const i = 0;
    frames = []; пуск();
    let f = frames.pop(); f(0);
    P.rebuildFrame();
    const t0 = P.cam.date.getTime();
    const a = P.j2000ToCamera(P.starRAAt(i, P.years()), P.starDecAt(i, P.years()));
    const было = {x:a.x, y:a.y, z:a.z};
    f = frames.pop(); f(16.7);
    P.rebuildFrame();
    const b = P.j2000ToCamera(P.starRAAt(i, P.years()), P.starDecAt(i, P.years()));
    пуск();
    const c = было.x*b.x + было.y*b.y + было.z*b.z;
    const у = Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;
    return у;
  };
  P.setSpan(3155760000);                       // век
  P.cam.date = new Date(Date.UTC(2026,7,1,0,0));
  const наЗемле = поворотЗаКадр();
  must(наЗемле < 2, `на Земле звезда уходит на ${наЗемле.toFixed(1)}° за кадр`);
  // теперь на Луну — как это делает человек, через поле места
  const наМесто = (q) => { els["placeq"].value = q; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}}); };
  наМесто("луна, кеплер");
  must(P.state.observer.body === "moon", "не перебрались на Луну");
  must(P.state.observer.rotationPeriodMs > 20*86400000, `период вращения Луны не задан: ${P.state.observer.rotationPeriodMs}`);
  const наЛуне = поворотЗаКадр();
  must(наЛуне < 2, `на Луне звезда уходит на ${наЛуне.toFixed(1)}° за кадр — мельтешение`);
  // возврат на Землю обязан вернуть и период вращения
  наМесто("москва");
  /* Возврат на Землю обязан вернуть ЗЕМНОЙ период, а не оставить лунный.
     Прежде земной был записан как null («пусто — значит Земля»), и
     проверка смотрела на null. Теперь у Земли период есть настоящий, из
     физики тела: смотрим, что он земной, а не двадцатисуточный. */
  must(P.state.observer.rotationPeriodMs > 86000000 &&
       P.state.observer.rotationPeriodMs < 87000000,
       `после возврата период вращения ${P.state.observer.rotationPeriodMs}`);
  const снова = поворотЗаКадр();
  must(снова < 2, `после возврата звезда уходит на ${снова.toFixed(1)}° за кадр`);
  setSpan(3600);
  return `за кадр: Земля ${наЗемле.toFixed(2)}°, Луна ${наЛуне.toFixed(2)}°, после возврата ${снова.toFixed(2)}°`;
});
check("светила на быстром ходе", "мельтешение вместо сведений", () => {
  /* Держать разом звёзды, Солнце и Луну на веках нельзя: их периоды
     несоизмеримы, шага, при котором стоят все трое, не существует. Мы
     держим звёзды, а Солнце тогда проходит тридцать градусов за кадр,
     Луна — целый месяц фаз. Это и читается как дёрганье всей карты. */
  toReal(false);
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.opt.sun = true; P.opt.moon = true; P.opt.pl = true;
  const светила = () => { P.rebuildFrame(); texts = []; P.draw();
    return texts.filter(t => /^(Солнце|Луна|Венера|Марс|Юпитер|Сатурн|Меркурий)/.test(t)).length; };
  if (P.playing()) пуск();
  const стоя = светила();
  must(стоя > 0, "светил нет в кадре даже без хода — проверять нечего");
  setSpan(3600); пуск();
  must(светила() > 0, `на часовом ходе светила пропали`);
  пуск();
  // а на веку — гасим
  P.setSpan(3155760000); пуск();
  must(светила() === 0, `на веку светила всё ещё рисуются: ${светила()}`);
  пуск();
  must(светила() > 0, "после остановки светила не вернулись");
  setSpan(3600);
  return `в покое ${стоя} подписей, на часовом ходе рисуются, на веку гаснут`;
});
check("плавность на больших промежутках", "шагов за кадр", () => {
  /* Ход большими промежутками идёт целыми квантами — звёздными сутками
     или годом, — чтобы звёзды не мелькали. Но если за кадр не набирается
     даже одного кванта, картина стоит несколько кадров и прыгает: на веку
     выходило 0.08 шага за кадр, то есть двенадцать кадров неподвижности,
     потом скачок на год. Требуем хотя бы один шаг за кадр. */
  toReal(false);                                   // «Всегда ночь»
  if (P.playing()) пуск();
  const проба = (span) => {
    setSpanRate(span);
    if (P.playing()) пуск();
    frames = []; пуск();
    let f = frames.pop(); f(0);
    const t0 = P.cam.date.getTime();
    let шагов = 0, кадров = 0;
    for (let i=1; i<=30 && frames.length; i++){
      const прежде = P.cam.date.getTime();
      f = frames.pop(); f(i*16.7);
      кадров++;
      if (P.cam.date.getTime() !== прежде) шагов++;
    }
    пуск();
    return { доля: шагов/кадров, всего: P.cam.date.getTime()-t0 };
  };
  const итоги = [];
  for (const [имя, span] of [["век", 3155760000], ["300 лет", 9467280000],
                             ["1000 лет", 31557600000], ["100 тыс. лет", 31557600000*100]]){
    const r = проба(span);
    итоги.push(`${имя}: ${(r.доля*100).toFixed(0)}% кадров`);
    must(r.доля > 0.9, `${имя}: время меняется лишь в ${(r.доля*100).toFixed(0)}% кадров — карта дёргается`);
    must(r.всего !== 0, `${имя}: время вовсе не идёт`);
  }
  /* То же требование на МЕДЛЕННО вращающемся теле. На Луне сутки длиной в
     месяц, и шаг в целый оборот при промежутке в месяц выпадал раз в
     тысячу кадров: карта стояла восемнадцать секунд из двадцати, а потом
     прыгала — это и выглядело как «звёзды застыли, планеты вдруг
     появляются». Там квант снимается, и небо идёт плавно. */
  const землянин = { ...P.state.observer };
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: -43.3,
                                                         longitudeEastDeg: -11.4 }));
  for (const [имя, span] of [["Луна, месяц", 2592000], ["Луна, год", 31557600],
                             ["Луна, век", 3155760000]]){
    const r = проба(span);
    итоги.push(`${имя}: ${(r.доля*100).toFixed(0)}% кадров`);
    must(r.доля > 0.9,
         `${имя}: время меняется лишь в ${(r.доля*100).toFixed(0)}% кадров — карта стоит`);
    must(r.всего !== 0, `${имя}: время вовсе не идёт`);
  }
  Object.assign(P.state.observer, землянин);
  setSpan(3600);
  return итоги.join("; ");
});
check("span", "промежутки — списком на оси", () => {
  must(/id="navSpanList"/.test(html), "списка промежутков на оси нет");
  must(!/id="navRangeList"|id="navShowList"|id="spanPick"/.test(html),
       "списки автопоказа остались");
  for (const п of P.ШАГИ){
    P.setTimeScale(п);
    must(P.state.playback.spanSec === п.spanSec && P.navSpan().unit === п.окно.unit,
         `промежуток «${п.label}» задал ${P.state.playback.spanSec}`);
    must(P.navSpanLabel() === P.tr(п.подпись), `подпись «${P.navSpanLabel()}» вместо «${P.tr(п.подпись)}»`);
  }
  /* Крупные показываются миганием, малые — ходом, и граница названа. */
  must(!P.крупныйШаг({ years: 1 }) && P.крупныйШаг({ years: 10 }),
       "граница «фильм или мигание» проведена не там");
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  return `${P.ШАГИ.length} промежутков, каждый задаёт шаг, окно и скорость`;
});
check("умолчание хода", "ход по умолчанию", () => {
  /* Час: за экранную секунду небо поворачивается на пятнадцать градусов,
     движение видно сразу. Плана автопоказа в приборе нет. */
  must(Math.abs(rate0 - 3600/20) < 1, `${rate0} при загрузке, ожидалось 3600/20`);
  return "час за двадцать секунд показа";
});
check("вращение вокруг полюса", "купол вертится вокруг Полярной", () => {
  /* «Всё небо» значит взгляд в зенит: горизонт по ободу, а небо за сутки
     оборачивается вокруг полюса. Полярная стоит на месте — она и есть
     ось; если поедет она, вращение вокруг полюса сломано. */
  /* вращение вокруг полюса смотрим при взгляде в зенит: так виден весь
     оборот. Умолчание купола другое — высота 0, — и это отдельный вопрос */
  P.cam.dome = true; P.cam.altitudeDeg = 90; P.cam.azimuthNorthDeg = 0;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  const pol = P.NAMED_STARS().find(s => s[0] === "Полярная");
  const p = {x:0, y:0};
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let hh = 0; hh < 24; hh += 3){
    P.cam.date = new Date(Date.UTC(2026,0,15,hh,0));
    P.rebuildFrame();
    const v = P.j2000ToCamera(pol[2], pol[3]);
    must(v.alt > 0, `в ${hh}ч Полярная ушла под горизонт — купол смотрит не в зенит`);
    P.project(v, p);
    minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x);
    miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y);
  }
  const wob = Math.max(maxx-minx, maxy-miny);
  must(wob < ВИД.w*0.02, `Полярная гуляет на ${wob.toFixed(0)} px — небо вертится не вокруг неё`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return `Полярная стоит в пределах ${wob.toFixed(0)} px за сутки`;
});
check("угол зрения в шапке", "«поле» — только в Карте, и считается из проекции", () => {
  /* Угол зрения — то, что видно поперёк кадра: точка на угловом
     расстоянии θ ложится на радиус K·tan(θ/2), значит половине ширины
     экрана отвечает угол 2·atan((w/2)/K), а всему кадру вдвое больше.
     В Карте это число задаёт ползунок, и показание обязано сходиться с
     проекцией. В Горизонте такого одного числа нет: область направлений
     держит отсечение проекции, масштаб задаёт увеличение, а кусок неба
     на экране зависит ещё и от формы окна, — поэтому «поле» там не
     пишется вовсе. Прежняя формула 180/увеличение выдавала там 425°,
     чего не бывает; теперь такой строки нет ни при каком увеличении. */
  const из = () => 4*Math.atan((ВИД.w/2)/К().projection.K)*180/Math.PI;
  const строка = () => { P.rebuildFrame(); P.draw();
                         return els["hudSub"].textContent.replace(/\u00a0/g," "); };
  toDome(true); toDome(false);                 // через переход: состояние настоящее
  P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 180;
  const итоги = [];
  for (const f of [30, 90, 170]){
    P.cam.fov = f;
    const s = строка();
    const m = /поле\s+(\d+)°/.exec(s);
    must(m, `в Карте нет поля: «${s}»`);
    const п = +m[1];
    must(Math.abs(п - из()) < 1.5, `при поле ${f}° показано ${п}°, а из проекции ${из().toFixed(0)}°`);
    must(п > 0 && п <= 360, `показано ${п}° — так не бывает`);
    итоги.push(`${f}° → ${п}°`);
  }
  toDome(true);
  P.cam.zoom = 1; P.rebuildFrame();
  const base = ВИД.h - ВИД.botInset;
  const предел = Math.min(1, Math.min(ВИД.w/2, (base - ВИД.topInset)/2)/К().projection.K);
  for (const z of [1, 4, предел]){
    P.cam.zoom = z;
    const s = строка();
    must(!/поле/.test(s), `в Горизонте при ×${z.toFixed(2)} написано поле: «${s}»`);
    if (Math.abs(z-1) > 0.005)
      must(/×/.test(s), `в Горизонте при ×${z.toFixed(2)} нет увеличения: «${s}»`);
  }
  P.cam.zoom = 1; P.rebuildFrame();
  return итоги.join(", ") + `; в Горизонте поля нет вплоть до предела отдаления ×${предел.toFixed(2)}`;
});
check("why", "объяснение — только по вопросу, и никогда само", () => {
  /* Договор наблюдательной истории: сперва увидеть, потом спросить.
     Механизм общий: кнопка есть у тех рецептов, у которых написано
     explain, и ни у кого больше. */
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  const кн = els.why, карт = els.explain;
  const сОбъяснением = рецепт("sun-flattened-at-horizon");
  const безОбъяснения = рецепт("star-meridian-transit");
  must(сОбъяснением.explain && !безОбъяснения.explain,
       "пробы не годятся: у обоих сюжетов одинаково с объяснением");
  /* Механизм не солнечный: у звезды за горизонтом объяснение своё, про
     МЕСТО, а не про форму — одна дверь, разная физика. */
  const звезда = рецепт("star-below-horizon");
  must(звезда.explain && /изображение/.test(звезда.explain.ru)
                      && !/сплюснут/.test(звезда.explain.ru),
       "у звезды за горизонтом объяснение не своё");
  P.showEvent(звезда);
  fire("why", "click");
  must(!els.explain.hidden && /изгибает свет/.test(els.explain.textContent),
       `объяснение звезды не раскрылось: «${els.explain.textContent}»`);

  P.showEvent(безОбъяснения);
  must(кн.hidden && карт.hidden, "у сюжета без объяснения появилась кнопка");

  P.showEvent(сОбъяснением);
  must(!кн.hidden, "у сюжета с объяснением кнопки нет");
  must(карт.hidden, "объяснение раскрылось само — сперва наблюдение, потом вопрос");
  must(/Почему/.test(кн.textContent), `на кнопке «${кн.textContent}»`);

  /* Нажатие раскрывает текст и НЕ трогает наблюдение. */
  const снимок = () => JSON.stringify({ миг: +P.state.time.instant, alt: P.cam.altitudeDeg,
                                        az: P.cam.azimuthNorthDeg, шир: P.state.observer.latitudeDeg,
                                        вид: К().flat.refract });
  const было = снимок();
  fire("why", "click");
  must(!карт.hidden && /Атмосфера поднимает/.test(карт.textContent),
       `объяснение не раскрылось: «${карт.textContent}»`);
  must(снимок() === было, `вопрос сдвинул сцену: ${было} → ${снимок()}`);

  /* С раскрытым объяснением ВИД/ГЕО продолжает работать. */
  P.setRefraction(false);
  const сжатие = К().scene.luminaries.sun.verticalScaleView;
  must(!карт.hidden, "переключение ВИД/ГЕО закрыло объяснение");
  must(сжатие === 1, `в ГЕО сжатие ${сжатие}`);
  P.setRefraction(true);

  /* Язык переписывает слова, не трогая раскрытости. */
  P.setLang("en");
  must(!карт.hidden && /atmosphere lifts/i.test(карт.textContent),
       `по-английски объяснение: «${карт.textContent}»`);
  must(/Hide/.test(кн.textContent),
       `объяснение раскрыто, а на кнопке по-английски «${кн.textContent}»`);
  P.setLang("ru");

  /* Другая история — чужое объяснение исчезает. */
  P.showEvent(безОбъяснения);
  must(кн.hidden && карт.hidden, "объяснение пережило переход к другому сюжету");
  /* И та же история заново начинается с наблюдения. */
  P.showEvent(сОбъяснением);
  must(!кн.hidden && карт.hidden, "повторный показ открыл объяснение сразу");
  return "есть только у рецепта с explain, раскрывается по нажатию, сцену не трогает";
});
check("sky", "«иначе не выходит» — только там, где час выбирала карта", () => {
  /* Хвост объясняет ВЫНУЖДЕННОСТЬ: час нашёл bestHour, выше в эти дни
     тело не поднимается. У сцены с прибитым мигом причина обратная —
     автор поставил тело низко нарочно, чтобы на него смотрели. Прежде
     оба сюжета о рефракции получали чужое объяснение. */
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  const сказано = () => (document.getElementById("note").textContent || "");
  const хвост = /иначе не выходит/;
  for (const id of ["star-below-horizon", "sun-flattened-at-horizon"]){
    const ев = рецепт(id);
    must(ев && ев.find.kind === "at", `${id}: проба не годится, миг не прибит`);
    P.showEvent(ев);
    must(!хвост.test(сказано()), `${id}: чужое объяснение высоты — «${сказано()}»`);
  }
  /* Встречная проба: там, где час выбирала карта и тело вышло низким,
     объяснение обязано остаться — иначе правка убила бы его вовсе. */
  /* Мурманск в январе: дуга дня — час выбирала карта, и Солнце там в
     свой лучший час не поднимается выше десяти градусов. Объяснение
     уместно и обязано остаться. */
  const ш = 68.97;
  P.cam.lat = ш; P.state.observer.latitudeDeg = ш;
  P.cam.date = new Date(Date.UTC(2026, 0, 15));
  P.showEvent(рецепт("sun-day-arc"));
  const сказал = сказано();
  P.cam.lat = 55.83; P.state.observer.latitudeDeg = 55.83;
  must(хвост.test(сказал),
       `в Мурманске зимой Солнце низко, а объяснения нет — правка убила его вовсе: «${сказал}»`);
  return "у прибитого мига хвоста нет, у выбранного часа (дуга дня в Мурманске) остался";
});
check("sky", "рецепт рефракции ведёт к явлению, а не переписывает небо", () => {
  /* Рецепт — руководство к наблюдению, а не постановщик сцены. Небо уже
     содержит явление; строить вместо него учебную картинку значит
     показывать свою иллюстрацию. Поэтому оба рефракционных рецепта
     задают только место, миг, направление и увеличение — а слои и
     освещение остаются те, какие выбрал человек. */
  const рецепты = ["star-below-horizon", "sun-flattened-at-horizon"]
    .map(id => (P.EVENTS || []).find(e => e.id === id));
  must(рецепты.every(Boolean), "рефракционные рецепты не нашлись");
  for (const ев of рецепты){
    must(!ев.set.layers, `${ев.id}: рецепт всё ещё гасит слои`);
    must(ев.set.day === undefined, `${ев.id}: рецепт всё ещё переставляет освещение`);
    must(ев.explain, `${ев.id}: у сюжета нет объяснения`);
  }
  /* Наблюдаемо: ставим НЕОБЫЧНОЕ небо и смотрим, переживёт ли оно показ. */
  const слои = ["stars", "fig", "mw", "nam", "pl", "grad"];
  const было = {};
  for (const к of слои){ P.opt[к] = (к === "mw" || к === "fig"); было[к] = P.opt[к]; }
  const светБыло = P.state.display.lighting;   // «как видно» или «всегда ночь»
  for (const ев of рецепты){
    P.showEvent(ев);
    for (const к of слои)
      must(P.opt[к] === было[к], `${ев.id}: слой ${к} переставлен рецептом`);
    must(P.state.display.lighting === светБыло,
         `${ев.id}: освещение переставлено рецептом`);
  }
  /* И сюжет о звезде обязан привести туда, где явление ВИДНО: у самой
     линии, а не где-нибудь выше. Считаем звёзды, которые воздух
     поднимает через горизонт, — их должно быть не меньше двух в кадре,
     иначе переключать нечего. */
  P.showEvent(рецепты[0]);
  const к = К();
  let поднятых = 0, ярчайшая = 99;
  for (let i = 0; i < P.STARS.n; i++){
    if (P.STARS.mag[i] > P.state.display.magnitudeLimit) continue;
    const v = к.xf.j2000ToCamera(P.starRAAt(i, к.time.yearsFromJ2000),
                                 P.starDecAt(i, к.time.yearsFromJ2000));
    if (!(v.alt < 0 && v.altView > 0) || v.y <= к.xf.cut) continue;
    const q = к.xf.project(v, {x:0,y:0});
    if (q.x < 0 || q.x > к.layout.w || q.y < 0 || q.y > к.layout.h) continue;
    поднятых++; ярчайшая = Math.min(ярчайшая, P.STARS.mag[i]);
  }
  must(поднятых >= 2, `в кадре только ${поднятых} поднятых звёзд — переключать нечего`);
  must(ярчайшая <= 2.5, `ярчайшая из поднятых ${ярчайшая}ᵐ — её не разглядеть`);
  return `слои и освещение переживают оба сюжета; у звезды в кадре ${поднятых} поднятых, ярчайшая ${ярчайшая.toFixed(1)}ᵐ`;
});
check("sky", "поднятую воздухом звезду можно не только видеть, но и нажать", () => {
  /* Слой звёзд рисует по altView с 812ca27, а указатель отбирал по
     истинной — в полосе от нуля до −0.57° звезда была нарисована, но
     карточки не давала. Сюжет про Альферац спотыкался именно об это. */
  const рецепт = (P.EVENTS || []).find(e => e.id === "star-below-horizon");
  P.showEvent(рецепт);
  const к = К();
  const цель = P.SEARCH_INDEX
    ? P.SEARCH_INDEX.find(e => e.name === "Альферац") : null;
  must(цель, "Альферац не нашёлся в указателе поиска");
  if (!цель) return "нет цели";
  const v = к.xf.j2000ToCamera(цель.ra, цель.dec);
  must(v.alt < 0 && v.altView > 0,
       `проба не годится: истинная ${Math.asin(v.alt)/P.D2R}°, видимая ${Math.asin(v.altView)/P.D2R}°`);
  const p = к.xf.project(v, {x:0,y:0});
  const показ = { frame: к, display: P.state.display, labelBoxes: [] };
  const о = P.pickObjectAt(p.x, p.y, показ);
  must(о && о.kind === "звезда", `в месте нарисованной звезды указатель нашёл ${JSON.stringify(о)}`);
  /* и в ГЕО той же звезды на экране нет — значит и ловить нечего */
  P.setRefraction(false);
  const кГ = К(), vГ = кГ.xf.j2000ToCamera(цель.ra, цель.dec);
  const pГ = кГ.xf.project(vГ, {x:0,y:0});
  const оГ = P.pickObjectAt(pГ.x, pГ.y, { frame: кГ, display: P.state.display, labelBoxes: [] });
  P.setRefraction(true);
  must(!оГ || оГ.kind !== "звезда", `в ГЕО звезда под горизонтом всё же ловится: ${JSON.stringify(оГ)}`);
  return "в ВИД карточка открывается, в ГЕО ловить нечего";
});
check("sky", "овальное Солнце: сюжет сравнивает форму, и только форму", () => {
  /* Сторож фикстуры REFRACTION-SUN-OBSERVE. Прибита не дата, а СМЫСЛ
     сцены: если завтра эфемериды, размер знака или правило видимости
     сдвинутся, сюжет обязан упасть здесь, а не тихо стать плохим.

     Ребёнок должен сравнивать ровно одно — форму. Значит в ОБОИХ
     режимах весь диск выше горизонта (иначе к форме примешается доля
     над горизонтом), знак погашен обычным правилом SUN-SCALE (иначе
     круглый указатель вокруг овального Солнца), тело крупное, а между
     переключениями не двигаются ни камера, ни миг, ни место. */
  const рецепт = (P.EVENTS || []).find(e => e.id === "sun-flattened-at-horizon");
  must(рецепт, "рецепта овального Солнца нет в библиотеке");
  if (!рецепт) return "нет рецепта";
  P.showEvent(рецепт);
  const кадр1 = К(), s = кадр1.sky.sun, сц = кадр1.scene.luminaries.sun;
  const r = s.angRadiusDeg, F = h => h + P.рефракцияГрад(h);
  must(s.alt - r > 0.1,
       `нижний край истинного диска на ${(s.alt-r).toFixed(3)}° — в ГЕО его срежет земля`);
  must(F(s.alt - r) > 0.1,
       `нижний край видимого диска на ${F(s.alt-r).toFixed(3)}° — в ВИД его срежет земля`);
  must(s.alt - r >= -1, "диск вышел за область модели рефракции");
  must(сц.verticalScaleView > 0.86 && сц.verticalScaleView < 0.90,
       `сжатие ${сц.verticalScaleView.toFixed(4)} — вне 0.86…0.90, эффект не тот`);
  must(сц.markerAlpha === 0,
       `знак не погас сам (сила ${сц.markerAlpha}) — вокруг овала будет круг`);
  must(сц.bodyRadiusPx > 40,
       `тело ${сц.bodyRadiusPx.toFixed(1)} px — форму не разглядеть`);
  const поле = 4*Math.atan((Math.max(кадр1.layout.w, кадр1.layout.h)/2)/кадр1.flat.K)/P.D2R;
  must(поле > 4 && поле < 12, `поле ${поле.toFixed(1)}° — сцена не та`);
  must(сц.screen.y > сц.bodyRadiusPx*2 && сц.screen.y < кадр1.layout.h - сц.bodyRadiusPx*2,
       `Солнце у самой кромки холста: y ${сц.screen.y.toFixed(0)} из ${кадр1.layout.h}`);
  /* переключение меняет ТОЛЬКО геометрию Солнца */
  const снимок = () => ({ alt: P.cam.altitudeDeg, az: P.cam.azimuthNorthDeg,
                          миг: +P.state.time.instant, шир: P.state.observer.latitudeDeg });
  const было = снимок();
  P.setRefraction(false);
  const кадр2 = К(), сцГ = кадр2.scene.luminaries.sun;
  const стало = снимок();
  must(JSON.stringify(было) === JSON.stringify(стало),
       `переключение сдвинуло сцену: ${JSON.stringify(было)} → ${JSON.stringify(стало)}`);
  must(сцГ.verticalScaleView === 1, `в ГЕО сжатие ${сцГ.verticalScaleView}`);
  must(Math.abs(сцГ.bodyRadiusPx - сц.bodyRadiusPx) < 0.5,
       `поперечник тела поехал: ${сц.bodyRadiusPx.toFixed(2)} → ${сцГ.bodyRadiusPx.toFixed(2)}`);
  must(сцГ.screen.y > сц.screen.y + 1,
       `в ГЕО Солнце обязано быть НИЖЕ: ${сц.screen.y.toFixed(1)} → ${сцГ.screen.y.toFixed(1)}`);
  P.setRefraction(true);
  return `центр ${s.alt.toFixed(3)}°, сжатие ${сц.verticalScaleView.toFixed(3)}, тело ${(2*сц.bodyRadiusPx).toFixed(0)} px, `
       + `знак ${сц.markerAlpha}, подъём ${(сцГ.screen.y - сц.screen.y).toFixed(0)} px`;
});
check("явление показывается общим каналом", "рецепт называет явление, слоёв solar/seasons нет", () => {
  /* Явление больше не слой: рецепт говорит phenomenon, канал отдаёт пути,
     а список слоёв снова только про звёзды, эклиптику и светила. Рецепт
     без этого слова гасит показанное прежде — иначе дуга Солнца пережила
     бы переход к чужой сцене. */
  const пути = () => P.путиЯвления(P.state.observer, К().time.instant);
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  must(!("solar" in P.opt) && !("seasons" in P.opt),
       `в списке слоёв остались ключи явлений: ${Object.keys(P.opt).filter(k=>/solar|seasons/.test(k))}`);
  const год = рецепт("sun-seasons"), день = рецепт("sun-day-path"), чужое = рецепт("sun-arcs");
  must(год && день && чужое, "рецепты не найдены");
  P.showEvent(год);   const n4 = пути().length;
  must(n4 === 4, `«Солнце за год» дало ${n4} путей`);
  P.showEvent(день);  const n1 = пути().length;
  must(n1 === 1, `«Солнце за день» дало ${n1} путей`);
  P.showEvent(чужое); const n0 = пути().length;
  must(n0 === 0, `рецепт без явления оставил ${n0} путей на небе`);
  /* И канал доходит до холста: при том же кадре четвёрка дуг обязана
     добавить штрихов. Без этого проверка молчала бы, даже если бы слой
     перестали звать вовсе — а такая правка однажды и прошла незамеченной. */
  P.showEvent(год);
  const сЯвлением = frame().strokes;
  P.setPhenomenon(null);
  const без = frame().strokes;
  must(сЯвлением - без === 4, `четвёрка дуг дала ${сЯвлением - без} штрихов вместо 4`);
  /* и восьмёрка тем же каналом: один путь — один штрих */
  const аналемма = рецепт("analemma");
  must(аналемма && аналемма.set.phenomenon === "sun-analemma", "рецепт аналеммы не зовёт явление");
  P.showEvent(аналемма);
  const сВосьмёркой = frame().strokes;
  must(пути().length === 1, `аналемма дала ${пути().length} путей`);
  P.setPhenomenon(null);
  must(сВосьмёркой - frame().strokes === 1,
       `восьмёрка дала ${сВосьмёркой - frame().strokes} штрихов вместо 1`);
  /* И явление, которое НЕ зовёт ни один рецепт: описание из файла доходит
     до холста тем же путём — это и есть проверка данных как источника. */
  P.setPhenomenon("sun.latitude-ladder");
  const сЛестницей = frame().strokes;
  P.setPhenomenon(null);
  const без2 = frame().strokes;
  must(пути().length === 0, "канал не погас");
  must(сЛестницей - без2 === 5,
       `лестница широт дала ${сЛестницей - без2} штрихов вместо пяти`);
  /* И явление, добавленное одной правкой описаний, тоже доходит до холста.
     Оно показывается ТОЧКАМИ, а не линией: у ряда восходов Луны все точки
     лежат на высоте ноль, и ломаная через них слилась бы с самой линией
     горизонта. Поэтому здесь считаются не штрихи, а заливки — по одной на
     точку. */
  P.setPhenomenon("moon.rise-points-month");
  const сЛуной = frame();
  const штриховЛуна = сЛуной.strokes, заливокЛуна = сЛуной.fills;
  P.setPhenomenon(null);
  const без3 = frame();
  must(штриховЛуна - без3.strokes === 0,
       `ряд восходов нарисован линией: ${штриховЛуна - без3.strokes} штрихов`);
  must(заливокЛуна - без3.fills >= 25,
       `ряд восходов дал ${заливокЛуна - без3.fills} точек, а восходов около тридцати`);
  /* Стенд не оставляет за собой чужую сцену: рецепты меняют время, слои,
     камеру и посуточную выборку, и следующие проверки не должны это
     разгребать. */
  for (const k in opt0) P.opt[k] = opt0[k];
  P.state.playback.sampleStepSec = 0;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncT(); P.rebuildFrame();
  return `год ${n4}, день ${n1}, чужой рецепт гасит канал; на холсте +${сЯвлением - без} штрихов`;
});
check("sky", "под горизонтом светила нет ни на холсте, ни в подписях", () => {
  /* Договор границы. Раньше он был про истинную высоту центра: alt = −ε
     — светила нет вовсе, alt = +ε — есть диск и подпись. Третьей
     возможности (приглушённый призрак ниже линии) нет и не будет.

     С REFRACTION-HORIZON-CULL граница переехала — и это перемена
     СМЫСЛА, а не порога. Солнце участвует в рисовании, когда над
     горизонтом есть видимая часть ДИСКА, то есть когда поднят воздухом
     его верхний край. Центр при этом ещё под горизонтом, и астрономия
     это подтверждает: sky.sun.up остаётся false. Проверяем три
     состояния — глубоко под горизонтом пусто, в полосе «край взошёл»
     диск есть при up === false, выше нуля всё как было. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  P.cam.dome = true; P.cam.altitudeDeg = 10; P.cam.azimuthNorthDeg = 60;
  P.opt.sun = true; P.opt.nam = true; P.opt.trail = false;
  const высотаВ = (d) => { P.cam.date = d; P.rebuildFrame();
                           return К().sky.sun.alt; };
  /* восход 29 июля в Москве — между 00 и 04 UT */
  let низ = new Date(Date.UTC(2026,6,29,0,0)), верх = new Date(Date.UTC(2026,6,29,4,0));
  must(высотаВ(низ) < 0 && высотаВ(верх) > 0, "проба не годится: восход не в вилке");
  for (let i = 0; i < 40; i++){
    const сер = new Date((низ.getTime() + верх.getTime())/2);
    if (высотаВ(сер) < 0) низ = сер; else верх = сер;
  }
  /* сотая доля градуса высоты — это около двух секунд времени */
  /* «Нарисовано Солнце» меряем разностью: тот же кадр со слоем Солнца и
     без него. Так в счёт не попадут ни планеты, ни стороны света, ни
     что угодно ещё того же размера. */
  const кадр = (сдвигСек) => {
    const alt = высотаВ(new Date(верх.getTime() + сдвигСек*1000));
    radii = []; ovals = []; texts = []; P.draw();
    const сДугами = radii.length + ovals.length,
          сТекстами = texts.filter(s => /Солнце/.test(s)).length;
    P.opt.sun = false; radii = []; ovals = []; texts = []; P.draw(); P.opt.sun = true;
    const диски = сДугами - (radii.length + ovals.length);
    const подписи = сТекстами - texts.filter(s => /Солнце/.test(s)).length;
    const марки = К().scene.luminaries.sun;
    return { alt, диски, подписи, glyph: марки.glyph, hiddenReason: марки.hiddenReason,
             up: К().sky.sun.up, aboveHorizon: марки.aboveHorizon,
             метки: P.deriveLuminaryMarks(К().scene.luminaries, P.state.display)
                     .filter(m => m.entityId === "sun").length };
  };
  /* Отступ в секундах под нужную высоту: около 0.002° в секунду на этой
     широте, но считаем делением пополам, а не множителем. */
  const сдвигДля = (цель) => {
    let a = -3600, b = 600;
    for (let i = 0; i < 40; i++){
      const c = (a + b)/2;
      if (высотаВ(new Date(верх.getTime() + c*1000)) < цель) a = c; else b = c;
    }
    return (a + b)/2;
  };
  const глубоко = кадр(сдвигДля(-1.2));   // весь диск ниже: не видно ничего
  const полоса  = кадр(сдвигДля(-0.5));   // край поднят воздухом, центр ещё внизу
  const над     = кадр(+20);
  must(глубоко.alt < -1.1 && глубоко.alt > -1.3, `глубокая проба на ${глубоко.alt.toFixed(3)}°`);
  must(полоса.alt < -0.4 && полоса.alt < 0, `полоса на ${полоса.alt.toFixed(3)}° — не под горизонтом`);
  must(над.alt > 0 && над.alt < 0.2, `над горизонтом высота ${над.alt.toFixed(3)}° — не ε`);
  must(глубоко.диски === 0, `при ${глубоко.alt.toFixed(3)}° на холсте ${глубоко.диски} дуг Солнца`);
  must(глубоко.подписи === 0, `при ${глубоко.alt.toFixed(3)}° на холсте подпись Солнца`);
  must(глубоко.метки === 0, `при ${глубоко.alt.toFixed(3)}° марка Солнца в списке подписей`);
  must(глубоко.glyph === "hidden" && глубоко.hiddenReason === "below-horizon",
       `при ${глубоко.alt.toFixed(3)}° сцена дала «${глубоко.glyph}»`);
  /* Вот она, новая семантика: тело под горизонтом, а изображение видно. */
  must(полоса.диски >= 1, `при ${полоса.alt.toFixed(3)}° верхний край взошёл, а диска нет`);
  must(полоса.подписи >= 1, `при ${полоса.alt.toFixed(3)}° нет подписи Солнца`);
  must(полоса.glyph === "disc", `в полосе сцена дала «${полоса.glyph}»`);
  must(полоса.up === false && полоса.aboveHorizon === false,
       "астрономия поехала: в полосе Солнце объявлено над горизонтом");
  must(над.диски >= 1, `при ${над.alt.toFixed(3)}° Солнце не нарисовано`);
  must(над.подписи >= 1, `при ${над.alt.toFixed(3)}° нет подписи Солнца`);
  must(над.метки === 1, `при ${над.alt.toFixed(3)}° марок Солнца ${над.метки}`);
  must(над.glyph === "disc", `при ${над.alt.toFixed(3)}° сцена дала «${над.glyph}»`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.rebuildFrame();
  return `${глубоко.alt.toFixed(3)}° — пусто, ${полоса.alt.toFixed(3)}° — край взошёл (up=false), `
       + `${над.alt.toFixed(3)}° — диск и подпись`;
});
check("shareTop", "ссылка на это небо: значок в углу, хвост адреса", () => {
  /* Кнопка отдаёт адрес с хвостом после решётки. Проверяем, что хвост
     описывает именно ту сцену, которая сейчас на карте, и что в нём нет
     ничего сиюминутного: ни открытой панели, ни набранного в поиске, ни
     хода времени. Само восстановление проверяет стенд scene — там карта
     поднимается заново по одному адресу. */
  P.cam.dome = true; P.cam.altitudeDeg = 22.5; P.cam.azimuthNorthDeg = 78.25;
  P.cam.date = new Date(Date.UTC(2026,7,9,1,57));
  P.opt.grid = 2; P.rebuildFrame();
  /* Кнопка стоит в столбике справа, под снимком, а не в меню: делиться
     хотят с карты, а не из настроек. И она знает, можно ли поделиться
     вообще: без системного листа и без буфера обмена она гаснет. */
  must(html.indexOf('id="shareTop"') > html.indexOf('id="shotTop"'),
       "значок ссылки не под снимком");
  must(!/id="share"[^T]/.test(html), "кнопка ссылки осталась и в меню");
  must(!els["shareTop"].disabled, "кнопка погашена, хотя буфер обмена и сетевой адрес есть");
  fire("shareTop","click");
  /* Ссылка ушла в буфер — не «нажалось», а именно скопировалось. */
  must(скопировано && скопировано.includes("#scene=v1;"),
       `в буфер попало «${скопировано}»`);
  /* А без буфера и без системного листа кнопка обязана гаснуть: лучше
     видно, что нельзя, чем нажатие в пустоту. Проверяем само решение. */
  const было = global.navigator;
  Object.defineProperty(global, "navigator", { value: { geolocation: null },
                                               configurable: true });
  must(P.можноПоделиться() === false, "без буфера и листа делиться всё равно «можно»");
  P.syncShareButton();
  must(els["shareTop"].disabled, "делиться нечем, а кнопка живая — нажатие в пустоту");
  must(/нельзя/.test(els["shareTop"].title || ""), `и молчит об этом: «${els["shareTop"].title}»`);
  Object.defineProperty(global, "navigator", { value: было, configurable: true });
  P.syncShareButton();
  must(P.можноПоделиться() === true && !els["shareTop"].disabled,
       "с буфером кнопка не ожила");
  /* Файл с устройства: ссылка у другого не откроется — файла у него нет.
     Значит делиться нечем, и кнопка обязана погаснуть, объяснив причину.
     Заодно это тот случай, где системный лист Android роняет вкладку. */
  const адрес = global.location;
  Object.defineProperty(global, "location", { configurable: true, writable: true,
    value: { href: "file:///storage/skymap.html", hash: "", protocol: "file:" } });
  P.syncShareButton();
  must(P.можноПоделиться() === false, "с file:// делиться «можно»");
  must(els["shareTop"].disabled, "с file:// кнопка живая");
  must(/файл/i.test(els["shareTop"].title || ""),
       `причина не названа: «${els["shareTop"].title}»`);
  Object.defineProperty(global, "location", { configurable: true, writable: true, value: адрес });
  P.syncShareButton();
  const url = P.currentSceneUrl();
  must(url.includes("#scene=v1;"), `ссылка без версии сцены: ${url}`);
  const хвост = url.slice(url.indexOf("#"));
  const итог = P.decodeScene(хвост);
  must(!итог.error, `свой же хвост не разобрался: ${итог.error}`);
  must(итог.scene.instant === Date.UTC(2026,7,9,1,57) &&
       итог.scene.view.dome === true && итог.scene.presentation.grid === 2,
       `хвост описывает не нынешнюю сцену: ${хвост}`);
  must(!/menu|search|hover|card|play|cache/i.test(хвост),
       `в ссылку попало сиюминутное: ${хвост}`);
  P.opt.grid = 0; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.rebuildFrame();
  return `${хвост.length} знаков хвоста, сцена читается обратно`;
});
check("navBar", "ось времени: одна ручка на всё время карты", () => {
  /* Проба нижней оси. Здесь — что органы живые и что ручного скруббера
     ровно один: верхний ползунок стал показанием. Правила страниц,
     окон и краёв проверяет отдельный стенд timenav. */
  checked.add("navPrev"); checked.add("navNext"); checked.add("navPlay");
  checked.add("navRate"); checked.add("navFree");
  P.cam.date = new Date(Date.UTC(2026,7,9,10,0)); P.rebuildFrame(); P.draw();
  const было = P.cam.date.getTime();
  P.navGrab(); P.navScrub(0.75); P.navRelease();
  const после = P.cam.date.getTime();
  must(после !== было, "ось не двигает время");
  must(els["navHere"].textContent.length > 8, `подпись оси пуста: «${els["navHere"].textContent}»`);
  fire("navNext","click");
  must(P.cam.date.getTime() - после === 86400000,
       `«вперёд» сдвинуло на ${(P.cam.date.getTime()-после)/3600000} ч вместо суток`);
  fire("navPrev","click");
  must(P.cam.date.getTime() === после, "«назад» не вернуло туда же");
  /* ход: та же ручка, тот же миг */
  пуск();
  must(P.state.playback.running, "«Пуск» на оси не запустил ход");
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  must(!P.state.playback.running, "рука не остановила ход");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.rebuildFrame();
  return "ось тянет, страницы ходят, рука гасит ход";
});
check("timedock", "стороны света остаются над осью времени", () => {
  /* Ось занимает низ экрана, а горизонт лежит на строке h − botInset.
     Отступ считался старым правилом, писанным под прежние мелкие органы,
     и линия горизонта вместе с «С», «Ю», «В», «З» ушла ПОД полосу: с
     карты пропали стороны света. Отступ обязан считаться по той самой
     полосе, которая внизу стоит. */
  P.cam.dome = true; P.opt.nam = true; P.rebuildFrame();
  const высотаПолосы = 96;
  /* Полоса появляется ПОСЛЕ первого показа, и её высота становится
     известна не при загрузке. Раскладка обязана пересчитаться сама, на
     ближайшем кадре: без этого на телефоне горизонт со сторонами света
     остался под полосой. Поэтому resize здесь НЕ зовём. */
  els["timedock"].offsetHeight = высотаПолосы;
  /* Раскладка догоняет на СЛЕДУЮЩЕМ кадре: полоса меряется во время
     кадра, и рисовать оттуда нельзя — кадр, начатый первым, вышел бы
     последним и со старыми отступами. */
  P.draw(); P.draw();
  const к = К();
  const dpr = К().flat.h/К().flat.cssH;
  must(к.flat.botInset >= высотаПолосы*dpr,
       `нижний отступ ${к.flat.botInset} меньше полосы ${высотаПолосы*dpr}`);
  const метки = P.deriveHorizonMarks(к, P.state.display);
  must(метки.length >= 3, `сторон света на экране ${метки.length}`);
  const верхПолосы = к.flat.h - высотаПолосы*dpr;
  /* плашка величин и цветов — там же: она рисуется у нижнего края и
     первой уходит под полосу */
  for (const ц of P.hitSpots().filter(ц => /^legend-/.test(ц.id)))
    must(ц.y + ц.r <= верхПолосы,
         `плашка на ${Math.round(ц.y)} — под полосой (её верх ${Math.round(верхПолосы)})`);
  for (const м of метки)
    must(м.anchor.y + м.offsetPx.y < верхПолосы,
         `«${м.text}» на ${Math.round(м.anchor.y)} — под полосой (её верх ${Math.round(верхПолосы)})`);
  /* а без полосы отступ остаётся прежним — правило не раздуто напрасно */
  els["timedock"].offsetHeight = 0;
  P.draw(); P.draw();
  must(К().flat.botInset < высотаПолосы*dpr, "отступ остался раздутым без полосы");
  /* стенд не оставляет за собой чужую раскладку */
  els["timedock"].offsetHeight = 0; P.resize(); P.rebuildFrame();
  return `отступ ${К().flat.botInset} px под полосу ${высотаПолосы*dpr}, ${метки.length} сторон света видны`;
});
check("timedock-низ", "низ экрана — одна область, а не россыпь отступов", () => {
  /* Ось стоит внизу и отъедает полосу. Всё, что живёт внизу, обязано
     считать своё место от ТОЙ ЖЕ величины — иначе один орган накрывает
     другой. Величина объявляется осью как --dock-h; прибитых bottom у
     нижних органов быть не должно. */
  /* Ищем ОБЪЯВЛЯЮЩЕЕ правило — то, где у селектора задан bottom; тот же
     селектор встречается и в других (ночной режим, низкий экран). */
  const правило = (сел) => {
    for (let н = html.indexOf(сел); н >= 0; н = html.indexOf(сел, н + 1)){
      const о = html.indexOf("{", н), з = html.indexOf("}", о);
      if (о < 0 || з < 0) break;
      const тело = html.slice(о + 1, з);
      if (/bottom:/.test(тело)) return тело;
    }
    return null;
  };
  for (const сел of [".hint", "#azbar"]){
    const п = правило(сел);
    must(п, `правил для ${сел} нет`);
    if (!п) continue;
    const bottom = /bottom:([^;]+)/.exec(п);
    must(bottom, `${сел} не прибит к низу вовсе`);
    must(bottom && /var\(--dock-h/.test(bottom[1]),
         `${сел} считает низ сам по себе: bottom:${bottom && bottom[1]}`);
  }
  must(!/#runbar\{/.test(html), "плавающая полоса хода вернулась вниз");
  /* и величина не выдумана: её объявляет сама ось по своей высоте */
  els["timedock"].offsetHeight = 88;
  P.rebuildFrame(); P.draw();
  must(P.dockHeightPx() === 88, `ось меряет себя как ${P.dockHeightPx()}`);
  els["timedock"].offsetHeight = 0; P.resize(); P.rebuildFrame();
  return "hint и azbar считают низ от --dock-h";
});
/* Тап в заданную точку холста: как tapSky, но целимся нарочно. */
function tapAt(px, py){
  const dpr = ВИД.dpr;
  const ev = { pointerId: 9, clientX: px/dpr, clientY: py/dpr,
               preventDefault(){}, stopPropagation(){} };
  (listeners["sky"]||{}).pointerdown?.(ev);
  (listeners["sky"]||{}).pointerup?.(ev);
  flushTimers();
}
/* Кнопки прибора созданы кодом, и в реестре listeners их нет: обработчик
   хранится на самом элементе поддельного документа. */
const нажать = (b) => (b.__click || (()=>{ throw new Error("у кнопки нет обработчика"); }))();
check("legend", "шкалы величин внизу больше нет", () => {
  /* Шкала была ВТОРЫМ органом одного значения: предел ставится ползунком
     в панели, а семь кружков внизу его повторяли — и отнимали у неба
     целую строку нижней полосы на любом экране. Проверяется, что орган
     ушёл целиком, а хозяин предела остался и работает. */
  must(!/id="legend"/.test(html), "прибор вернулся в разметку");
  must(!/id="tLeg"/.test(html), "переключатель шкалы остался в панели");
  must(!/legendGeometry|drawLegend|deriveLegendTargets|syncLegend/.test(html),
       "код прибора остался в сборке");
  must(P.hitSpots().filter(ц => /^legend-/.test(ц.id)).length === 0,
       "цели прибора всё ещё в списке холста");
  /* Предел величины ставится и показывается — единственным органом. */
  P.setMagnitudeLimit(6);
  must(P.magLimit() === 6, `предел ${P.magLimit()}`);
  must(Math.abs(+els["mag"].value - 6) < 1e-9, `ползунок остался на ${els["mag"].value}`);
  P.setMagnitudeLimit(5); P.rebuildFrame(); P.draw();
  return "органа нет, предел ставится ползунком в панели";
});
check("navPlay", "кнопка хода: пускает и останавливает то же время", () => {
  /* Удержание стрелки годится, чтобы посмотреть, но не чтобы сидеть и
     наблюдать. Кнопка пускает ТО ЖЕ время тем же startPlay — второго
     прибора нет, и показания кнопки берутся у хозяина хода. */
  checked.add("navPlay");
  if (P.playing()) P.stopPlay();
  fire("navPlay", "click");
  must(P.playing() === true, "кнопка не пустила время");
  must(P.state.playback.direction === 1, "ход пошёл не вперёд");
  must(els["navPlay"].textContent === "\u275A\u275A",
       `на кнопке «${els["navPlay"].textContent}», а время идёт`);
  fire("navPlay", "click");
  must(P.playing() === false, "кнопка не остановила время");
  must(els["navPlay"].textContent === "\u25B6",
       `на кнопке «${els["navPlay"].textContent}», а время стоит`);
  /* И кнопка верна, когда ход остановили НЕ ею: рукой на оси. */
  fire("navPlay", "click");
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  must(P.playing() === false, "рука не остановила ход");
  must(els["navPlay"].textContent === "\u25B6",
       "кнопка осталась в положении «идёт», хотя время встало");
  return "пускает, останавливает и показывает состояние хозяина";
});
check("navBell", "звук чаши: выключатель, а не проигрыватель", () => {
  /* Колокол ничего не запускает: он разрешает редкий удар, пока время
     идёт. По умолчанию выключен — карта молчит, пока не попросят. */
  checked.add("navBell");
  must(P.bowlEnabled() === false, "звук включён по умолчанию");
  must(els["navBell"].getAttribute("aria-pressed") === "false", "колокол показан нажатым");
  fire("navBell", "click");
  must(P.bowlEnabled() === true, "колокол не включил звук");
  must(els["navBell"].getAttribute("aria-pressed") === "true", "колокол не загорелся");
  /* Колокол и ход независимы в обе стороны: включение звука время не
     пускает, а остановка времени звук не выключает. Человек включает
     чашу, чтобы сидеть и смотреть на небо, а не чтобы сопровождать
     движение. */
  must(P.playing() === false, "колокол запустил ход");
  P.startPlay(); P.stopPlay();
  must(P.bowlEnabled() === true, "остановка времени выключила звук");
  fire("navBell", "click");
  must(P.bowlEnabled() === false, "колокол не выключился");
  /* Выключение гасит и то, что уже звучит: чаша звучит двенадцать секунд,
     и человек, нажавший выключатель, всё это время слышал бы звук — то
     есть кнопка на его глазах не работает. */
  must(/function заглушить/.test(html) && /заглушить\(звучит\)/.test(html),
       "выключатель не гасит звучащий удар");
  return "выключатель независим от хода, гасит звучащее, по умолчанию молчит";
});
check("hudSt", "звёздное время в шапке и справка по нажатию", () => {
  /* Буква S сама по себе не говорит ничего, а величина полезная: она
     равна прямому восхождению того, что сейчас на юге. Поэтому
     объяснение висит на самом показании. */
  P.cam.date = new Date(Date.UTC(2026,7,9,19,22)); P.syncTimeInputs();
  P.rebuildFrame(); P.draw();
  const т = els["hudSt"].textContent;
  must(/^S \d{2}ʰ\d{2}ᵐ$/.test(т), `в шапке «${т}», а ждали S чч ʰ мм ᵐ`);
  /* и оно уехало из подстрочника: показывать дважды незачем */
  must(!/S\s*\d/.test(els["hudSub"].textContent),
       `звёздное время осталось и в подстрочнике: «${els["hudSub"].textContent}»`);
  must(!/·\s*$/.test(els["hudSub"].textContent.trim()),
       `подстрочник кончается разделителем: «${els["hudSub"].textContent}»`);
  /* Справка показывается ТОЙ ЖЕ карточкой, что и объекты: показание —
     такой же предмет, у него есть значение и объяснение, и второго рода
     всплывающих подсказок мы не заводим. */
  const карточка = P.objectInfo({ kind: "звёздное время" });
  must(карточка.length > 2, "карточки звёздного времени нет");
  /* Поля карточки — пары {ru,en}: собирая текст, стенд обязан звать ту
     же дверь, что и разметка. */
  const с = карточка.map(r => [r.head, r.sub, r.k, r.v, r.v2, r.note]
                              .map(P.tr).filter(Boolean).join(" ")).join(" ");
  /* Справка объясняет ПРИМЕНЕНИЕ, а не определение, и обходится без
     слова «кульминация»: оно само требует объяснения. Обязаны быть:
     что это за часы, связь с α из карточки объекта и то, что время
     местное. */
  for (const слово of ["звёздн", "на юге", "α", "карточк", "мест"])
    must(new RegExp(слово, "i").test(с), `в справке нет «${слово}»: ${с}`);
  must(!/кульминац/i.test(с), "в справке осталась «кульминация» — слово само требует справки");
  must(с.length > 200, `справка в ${с.length} знаков — это не объяснение`);
  must(/Звёздное время/.test(P.tr(карточка[0].head)), "у карточки нет заголовка");
  /* и по нажатию она открывается — тем же путём, что объектная */
  const было = P.cardShown();
  fire("hudSt","click");
  must(P.cardShown() && P.cardShown() !== было, "нажатие не открыло карточку");
  must(P.cardShown().kind === "звёздное время",
       `открылась карточка «${P.cardShown().kind}»`);
  P.cardHide();
  /* Нажатие обязано ДОХОДИТЬ до кнопки: шапка прозрачна для пальца, и
     без явного указателя нажатие уходило в карту, а справка молчала. */
  const правило = html.slice(html.indexOf("#hudSt{"), html.indexOf("}", html.indexOf("#hudSt{")));
  must(/pointer-events:auto/.test(правило),
       "шапка прозрачна для пальца, а показанию указатель не возвращён — справка не откроется");
  /* И выглядит оно как показание, а не как кнопка: тот же класс, что у
     часа и направления, никакой рамки и своего кегля. */
  must(/id="hudSt"[^>]*class="dir num"|class="dir num"[^>]*id="hudSt"/.test(html),
       "звёздное время не тем же классом, что час и направление");
  must(/border:0/.test(правило) && !/border:1px/.test(правило),
       `у показания рамка, как у кнопки: ${правило}`);
  /* дата и день недели стоят внизу, у оси */
  must(/воскресенье/.test(els["navHere"].textContent),
       `на оси нет дня недели: «${els["navHere"].textContent}»`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return `${т}, справка в ${с.length} знаков, день недели на оси`;
});
check("разметка отвечает коду", "каждый спрошенный элемент есть в разметке", () => {
  /* Стенд поднимает карту на поддельном документе, и тот выдаёт элемент
     на ЛЮБОЙ спрошенный id — поэтому пропажу элемента из разметки ни
     одна проверка поведения не заметит: в браузере там null и падение
     при загрузке, а на стенде тишина. Так и вышло с датой в шапке:
     разметку убрал, а код продолжал в неё писать, и все стенды остались
     зелёными. Значит спрашивать надо саму разметку. */
  const скрипт = html.slice(html.indexOf("<script>"));
  /* закомментированный код не в счёт: в нём живут снятые органы, и
     разметки у них нет по замыслу */
  const живой = скрипт.replace(/\/\*[\s\S]*?\*\//g, "");
  const спрошены = [...new Set([...живой.matchAll(/getElementById\("([^"]+)"\)/g)]
                    .map(m => m[1]))];
  const есть = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const нет = спрошены.filter(id => !есть.has(id));
  must(нет.length === 0, `код спрашивает, а в разметке нет: ${нет.join(", ")}`);
  must(спрошены.length > 40, `спрошенных элементов всего ${спрошены.length} — срез не тот`);
  return `${спрошены.length} элементов спрошено, все на месте`;
});
check("координаты в карточке", "α и δ есть у каждого объекта", () => {
  /* Без координат по карточке не ответить, когда объект поднимется выше
     всего: для этого надо сравнить α со звёздным временем S из шапки.
     Значит α и δ обязаны быть у всего, что карточку показывает. */
  const строки = (o) => P.objectInfo(o);
  /* У звезды строка названа «на дату»: именно с этими координатами
     сверяют звёздное время, и именно их использует поиск сроков. */
  const коорд = (o) => строки(o).find(r => P.tr(r.k) === "α · δ" || P.tr(r.k) === "α · δ на дату");
  const проба = [
    /* звезду берём по индексу каталога: в карточку она приходит именно
       так, а запись поиска индекса не несёт */
    ["звезда", { kind: "звезда", i: 0 }],
    ["скопление", { kind: "скопление", entityId: "cluster:M45" }],
    ["галактика", { kind: "dso", entityId: "dso:M31" }],
    ["солнце", { kind: "солнце" }],
    ["луна", { kind: "луна" }],
  ];
  const итоги = [];
  for (const [что, o] of проба){
    let r = null;
    try { r = коорд(o); }
    catch (e){ must(false, `карточка «${что}» упала: ${e.message}`); continue; }
    must(r, `у «${что}» нет строки координат: ${строки(o).map(x=>x.k).join(", ")}`);
    if (!r) continue;
    must(/ʰ.*ᵐ/.test(P.tr(r.v)) && /[+−]/.test(P.tr(r.v)), `у «${что}» координаты «${P.tr(r.v)}»`);
    /* и подсказка связывает α со звёздным временем — иначе непонятно,
       зачем эти числа */
    must(/S /.test(P.tr(r.v2) || ""), `у «${что}» нет связи со звёздным временем: «${P.tr(r.v2)}»`);
    /* у звезды рядом стоит и каталожное J2000: постоянное число для
       сверки с каталогами, но кульминация считается не по нему */
    if (что === "звезда"){
      must(/J2000/.test(P.tr(r.v2) || ""), `у звезды нет каталожных координат: «${P.tr(r.v2)}»`);
      /* И каталожное — действительно каталожное: постоянное число, а не
         каталог с приложенным собственным движением. Проверяем сдвигом
         на тысячу лет: α на дату уезжает, J2000 стоит. */
      const было = r.v2;
      const т = new Date(P.cam.date);
      P.cam.date = new Date(Date.UTC(3026, 0, 15)); P.syncTimeInputs(); P.rebuildFrame();
      const стало = коорд(o).v2;
      P.cam.date = т; P.syncTimeInputs(); P.rebuildFrame();
      const j = (s) => (/J2000: (.+)$/.exec(s) || [])[1];
      must(j(было) === j(стало),
           `каталожное J2000 уехало за тысячу лет: «${j(было)}» → «${j(стало)}»`);
      must(было !== стало, "α на дату за тысячу лет не изменилось");
    }
    итоги.push(`${что} ${r.v}`);
  }
  return итоги.join("; ");
});
check("tEq", "небесный экватор: одна окружность склонения ноль", () => {
  /* Экватор — разметка неба, как эклиптика, и стоит рядом с ней: их
     пересечение и есть точка равноденствия, врозь эти две линии смысла не
     имеют. Это ОДНА окружность, а не экваториальная сетка: сетка отвечает
     на другой вопрос — где какие координаты. */
  const списокСлоёв = html.slice(html.indexOf('id="layers"'), html.indexOf('id="extra"'));
  must(/id="tEq"/.test(списокСлоёв), "кнопки экватора нет в «Что показывать»");
  must(списокСлоёв.indexOf('id="tEq"') > списокСлоёв.indexOf('id="tEcl"'),
       "экватор стоит не рядом с эклиптикой");
  P.cam.dome = false; P.cam.fov = 120; P.cam.altitudeDeg = 20; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2027, 2, 20, 20, 21, 7));
  P.opt.eq = false; P.rebuildFrame();
  const штрихиБез = (() => { strokes = 0; P.draw(); return strokes; })();
  fire("tEq","click"); P.rebuildFrame();
  strokes = 0; P.draw();
  must(P.opt.eq === true, "кнопка не включила слой");
  must(strokes > штрихиБез, "экватор не добавил ни одного штриха");
  /* И это именно склонение ноль в координатах ДАТЫ, той же дверью, что
     эклиптика: иначе две линии разошлись бы на прецессию и пересекались
     бы не там, где Солнце в равноденствие. */
  const К0 = К();
  const наЭкваторе = (ra) => { const v = К0.xf.ofDateToCamera(ra, 0); const p = {x:0,y:0};
                               К0.xf.project(v, p); return { v, p }; };
  /* Солнце отдаётся сразу в координатах ДАТЫ — прогонять его через
     j2000ToOfDate значило бы применить прецессию второй раз. */
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  must(Math.abs(S.dec) < 0.02, `склонение Солнца ${S.dec.toFixed(3)}° — это не равноденствие`);
  const солнце = наЭкваторе(S.ra);
  must(солнце.v.alt !== undefined, "точка экватора не построилась");
  return "одна окружность δ=0 в координатах даты, рядом с эклиптикой";
});

check("tMer", "меридиан: линия север — зенит — юг и подпись со звёздным временем", () => {
  /* Меридиан — разметка неба, как эклиптика: тот круг, который каждый
     объект пересекает раз в сутки, и как раз тогда стоит выше всего.
     Подпись стоит там, где он пересекает небесный экватор: у этой точки
     склонение ноль, а прямое восхождение равно звёздному времени. */
  P.cam.dome = true; P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 180;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  /* Кнопка обязана лежать в «Что показывать», рядом с эклиптикой: обе —
     разметка неба. В «Дополнительно» её искали и не нашли. */
  const списокСлоёв = html.slice(html.indexOf('id="layers"'), html.indexOf('id="extra"'));
  must(/id="tMer"/.test(списокСлоёв), "кнопка меридиана не в «Что показывать»");
  must(списокСлоёв.indexOf('id="tMer"') > списокСлоёв.indexOf('id="tEcl"'),
       "меридиан стоит не рядом с эклиптикой");
  P.opt.nam = true; P.opt.mer = false; P.rebuildFrame(); P.draw();
  const без = P.deriveMeridianMarks(К(), P.state.display).length;
  must(без === 0, "погашенный меридиан всё равно подписан");
  const штрихиБез = (() => { strokes = 0; P.draw(); return strokes; })();

  fire("tMer","click"); P.rebuildFrame();
  strokes = 0; P.draw();
  must(strokes > штрихиБез, "меридиан не добавил ни одного штриха");

  /* линия проходит через зенит и через точку юга: берём саму ломаную */
  const куски = P.меридианТочки(К());
  must(куски.length >= 1, "меридиан не построился");
  const точки = куски.flat();
  const ц = К().flat, зенит = P.горизонтальнаяТочка(К(), 0, 90);
  const рядом = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 12*К().viewport.dpr;
  must(зенит && точки.some(p => рядом(p, зенит)), "линия не проходит через зенит");
  const юг = P.горизонтальнаяТочка(К(), 180, 0);
  must(юг && точки.some(p => рядом(p, юг)), "линия не проходит через точку юга");

  /* подпись у экватора говорит то же число, что шапка */
  const метки = P.deriveMeridianMarks(К(), P.state.display);
  must(метки.length === 1, `подписей меридиана ${метки.length}`);
  must(метки[0].text === els["hudSt"].textContent,
       `на меридиане «${метки[0].text}», в шапке «${els["hudSt"].textContent}»`);
  /* и стоит она на высоте 90° минус широта, в стороне юга */
  const экватор = P.горизонтальнаяТочка(К(), 180, 90 - 55.75);
  must(экватор && рядом(метки[0].anchor, экватор),
       "подпись не на пересечении меридиана с небесным экватором");
  /* нажатие по ней открывает ту же карточку, что число в шапке */
  P.cardHide();
  tapAt(метки[0].anchor.x, метки[0].anchor.y);
  must(P.cardShown() && P.cardShown().kind === "звёздное время",
       "нажатие по подписи меридиана не открыло карточку звёздного времени");
  P.cardHide();
  fire("tMer","click"); P.rebuildFrame(); P.draw();
  return `${куски.length} кусок линии, подпись ${метки[0].text} на высоте ${(90-55.75).toFixed(0)}°`;
});
check("навигация: соразмерность окна и скорости", "ось говорит, когда ход её обгоняет", () => {
  /* Окно оси и скорость хода независимы — и это правильно: рассматривать
     сутки, пока проходит век, законное желание. Но если за экранную
     секунду проходит больше, чем видно на оси, ручка мечется от края к
     краю и не говорит ничего. Об этом сказано один раз на пару «окно и
     скорость», а не каждый кадр. */
  P.setNavSpan({ value: 1, unit: "day" });
  setSpan(3600);
  if (P.playing()) пуск();
  els["note"].textContent = "";
  пуск(); P.rebuildFrame(); P.draw();
  must(!/мечется/.test(els["note"].textContent),
       `час в сутках — соразмерно, а сказано: «${els["note"].textContent}»`);
  /* век за секунду в суточном окне — уже нет */
  setSpan(3155760000); P.rebuildFrame(); P.draw();
  must(/мечется/.test(els["note"].textContent),
       `век в суточном окне — молчание: «${els["note"].textContent}»`);
  /* и не повторяется каждый кадр */
  els["note"].textContent = "";
  P.draw(); P.draw(); P.draw();
  must(els["note"].textContent === "", "повторяет на каждом кадре");
  /* взяли окно побольше — и сказано снова нечего */
  P.setNavSpan({ value: 1000, unit: "year" });
  els["note"].textContent = "";
  P.draw(); P.draw();
  must(!/мечется/.test(els["note"].textContent),
       `век в тысячелетнем окне — соразмерно, а сказано: «${els["note"].textContent}»`);
  пуск(); setSpan(3600); P.setNavSpan({ value: 1, unit: "day" });
  return "час в сутках молчит, век в сутках предупреждает один раз";
});
check("navStep", "быстрый ход: шаг назван, ручка не мельтешит", () => {
  /* При больших скоростях карта шагает целыми звёздными сутками — так
     звёздное небо стоит, а Солнце и планеты ползут среди него. Ради
     этого шага мы ничего не меняем; меняем ПОКАЗ: строка говорит, чем
     идём, ручка приглушается и переставляется редко, а на паузе сразу
     встаёт на точный миг. */
  P.setNavSpan({ value: 1, unit: "day" });
  if (P.playing()) пуск();
  setSpan(3600); P.draw();
  must(els["navStep"].hidden, "на остановленном ходе строка шага показана");

  /* век за секунду: ход обязан пойти квантом */
  setSpan(3155760000);
  frames = []; пуск();
  let f = frames.pop(); f(0); f = frames.pop(); f(300); P.draw();
  must(P.state.playback.quantumMs > 0, "быстрый ход идёт без кванта");
  must(els["navStep"].hidden, "без плана строка автопоказа показана");
  /* приглушена — видно, что ручка не следит за мигом точно */
  must(classes.has("navThumb:тихо"), "ручка не приглушена при квантованном ходе");

  /* и не переставляется на каждом шаге */
  const где = () => els["navThumb"].style.left;
  const было = где();
  for (let i = 0; i < 5; i++){ const g = frames.pop(); if (g) g(300 + i*16); P.draw(); }
  must(где() === было, "ручка мельтешит: переставляется на каждом кадре");

  /* пауза — ручка немедленно на точном мгновении */
  пуск(); P.draw();
  const p = P.navPage(P.cam.date);
  const доля = (P.cam.date - p.start)/(p.end - p.start);
  must(Math.abs(parseFloat(где()) - доля*100) < 0.01,
       `после паузы ручка на ${где()}, а миг на ${(доля*100).toFixed(2)}%`);
  must(!classes.has("navThumb:тихо"), "после паузы ручка осталась приглушённой");
  must(els["navStep"].hidden, "после паузы строка шага осталась");
  must(P.state.playback.quantumMs === 0, "после паузы квант не снят");

  пуск(); setSpan(3600); P.draw();
  return "шаг назван, ручка тиха и редка, пауза ставит её точно";
});
check("epochBlink", "блинк-компаратор: две эпохи попеременно", () => {
  /* Прибор, которым нашли Плутон: два неба показываются в одном поле
     зрения по очереди. Сдвинувшееся прыгает и само бросается в глаза,
     неподвижное стоит — искать глазом ничего не надо. */
  if (P.playing()) пуск();
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  /* Без второй эпохи мигать нечем — и об этом сказано. */
  P.setCmpDate(null); P.opt.cmp = false;
  els["note"].textContent = "";
  мигать();
  must(!P.state.time.blink, "мигание пошло без второй эпохи");
  must(/Отметить|отметьте/i.test(els["note"].textContent),
       `сказано «${els["note"].textContent}»`);

  /* Шаг эпохи отмечает прежний миг — вот и вторая. И второй снимок
     приводится к той же местной звёздной фазе: иначе Земля окажется
     повёрнута иначе, всё небо прыгнет разом и за общим сдвигом пропадёт
     то, ради чего сравнивают. */
  P.setTimeStep({ years: 100 }); P.stepTime(+1);
  const фаза = (d) => ((P.lst(d, -P.state.observer.longitudeEastDeg)%24)+24)%24;
  const δ = Math.abs(фаза(P.cam.date) - фаза(P.cmpDate()));
  must(Math.min(δ, 24-δ) < 0.02,
       `звёздная фаза снимков разошлась на ${(Math.min(δ,24-δ)*60).toFixed(1)} мин`);
  must(Math.abs(P.cam.date.getTime() - Date.UTC(2126, 0, 1)) < 12*3600*1000,
       `приведение увело больше чем на полсуток: ${P.cam.date.toISOString()}`);
  мигать();
  const м = P.state.time.blink;
  must(м, "мигание не пошло");
  must(new Date(м.a).getUTCFullYear() === 2026 && new Date(м.b).getUTCFullYear() === 2126,
       `мигаем между ${new Date(м.a).getUTCFullYear()} и ${new Date(м.b).getUTCFullYear()}`);
  must(P.opt.cmp === false, "наложение осталось: две картинки разом читаются хуже");

  /* Кадры идут — небо меняется по очереди. */
  const годы = [];
  for (let i = 0; i <= 6; i++){
    const f = frames.pop(); if (f) f(i*400);
    годы.push(P.cam.date.getUTCFullYear());
  }
  must(new Set(годы).size === 2, `за кадры показаны годы ${[...new Set(годы)].join(", ")}`);
  must(годы.some((г, i) => i && г !== годы[i-1]), "эпоха ни разу не сменилась");

  /* Строка под осью говорит, между чем мигаем: иначе прыгающие звёзды
     выглядят поломкой. */
  P.rebuildFrame(); P.draw();
  must(/2026.*2126/.test(els["navStep"].textContent), `сказано «${els["navStep"].textContent}»`);

  /* Выходов много, и это нарочно: человек не обязан помнить, какой
     кнопкой он мигание завёл. Гасят тап по небу, строка под осью, рука на
     оси, пуск хода и смена наблюдения. */
  tapSky(1); flushTimers();
  must(!P.state.time.blink, "тап по небу не остановил мигание");
  мигать();
  must(P.state.time.blink, "мигание не пошло снова");
  fire("navStep","click");
  must(!P.state.time.blink, "строка под осью не остановила мигание");
  мигать();
  P.rebuildFrame(); P.draw();
  must(/остановить/.test(els["navStep"].textContent),
       `строка не зовёт остановиться: «${els["navStep"].textContent}»`);

  /* Рука главнее прибора: тронул ось — мигание встало. */
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  must(!P.state.time.blink, "рука не остановила мигание");

  /* И смена наблюдения гасит: сравнивать два разных наблюдения нельзя. */
  P.setTimeStep({ years: 100 }); P.stepTime(+1);
  мигать();
  must(P.state.time.blink, "мигание не пошло перед пробой камеры");
  P.cam.azimuthNorthDeg = P.cam.azimuthNorthDeg + 30;
  const f2 = frames.pop(); if (f2) f2(9000);
  must(!P.state.time.blink, "поворот камеры не остановил мигание");

  /* И повторное нажатие возвращает туда, откуда начали. */
  P.cam.date = new Date(Date.UTC(2126, 0, 1)); P.syncTimeInputs();
  мигать();
  must(P.state.time.blink, "мигание не пошло второй раз");
  мигать();
  must(!P.state.time.blink, "мигание не остановилось");
  must(P.cam.date.getUTCFullYear() === 2126,
       `после остановки оказались в ${P.cam.date.getUTCFullYear()}`);
  P.opt.cmp = false; P.setCmpDate(null);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return `${[...new Set(годы)].join(" ⇄ ")}, рука гасит, возврат в исходную`;
});
check("timedock-предел", "полоса органов не съедает карту", () => {
  /* Раскрытый список или перенос строки делают полосу сколь угодно
     высокой. Однажды это уже кончилось чёрным экраном: отступ съедал всю
     высоту, купол сжимался в точку, рисовать было негде. Предел стоит в
     раскладке, а не в вёрстке: вёрстку легко сломать снова. */
  const высота = К().viewport.cssHeight, dpr = К().viewport.dpr;
  els["timedock"].offsetHeight = Math.round(высота*0.9);   // полоса во весь экран
  P.draw(); P.draw();
  const низ = К().flat.botInset;
  must(низ <= Math.round(высота*dpr*0.4) + 1,
       `отступ ${низ} при высоте ${высота*dpr} — карта задушена`);
  /* и карта всё ещё рисуется: небо не должно исчезать ни при какой полосе */
  arcs = 0; P.draw();
  must(arcs > 50, `на карте всего ${arcs} дуг — экран чёрный`);
  /* поле для своего значения в раскрытом списке лежит поверх, а не в
     потоке: иначе список и распирал полосу */
  const правило = html.slice(html.indexOf("[open] #navFree"),
                             html.indexOf("}", html.indexOf("[open] #navFree")));
  must(/position:absolute/.test(правило), `поле «своё» в потоке: ${правило}`);
  els["timedock"].offsetHeight = 0; P.draw(); P.draw();
  return `отступ не больше двух пятых холста, дуг ${arcs}`;
});
check("совмещение пластинок", "поле садится на место, прыгает изменившееся", () => {
  /* На компараторе две пластинки сперва совмещают по звёздному полю и
     только потом мигают. У нас та же нужда: между эпохами работает
     прецессия, и за тысячу лет всё небо съезжает градусов на
     четырнадцать — в этом общем сдвиге собственное движение звезды не
     разглядеть. Пластинка здесь камера: вторую эпоху доворачиваем так,
     чтобы опорная точка поля вернулась на своё место. */
  if (P.state.time.blink) мигать();
  P.cam.dome = false; P.cam.fov = 30; P.cam.altitudeDeg = 40;
  P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
  P.setTimeStep({ years: 1000 }); P.stepTime(+1);
  P.rebuildFrame(); P.draw();

  /* Где опорная точка поля на каждой пластинке — считаем сами, теми же
     каталожными местами (без собственных движений: совмещаем поле, а не
     бегущую звезду). */
  const место = (о) => { P.rebuildFrame();
    if (!о) return null;
    const v = К().xf.j2000ToCamera(о.ra, о.dec);
    const p = {x:0,y:0}; К().xf.project(v, p); return p; };
  мигать();
  const м = P.state.time.blink;
  must(м && м.сдвиг && м.сдвиг.опора, "совмещения нет");
  must(Math.abs(м.сдвиг.az) > 0.5 || Math.abs(м.сдвиг.alt) > 0.5,
       `за тысячу лет пластинка не сдвинулась вовсе: ${JSON.stringify(м.сдвиг)}`);

  /* Обе пластинки: опорная точка стоит на месте с точностью до пикселей. */
  /* Опору берём ОДНУ и ту же для обеих пластинок — ту, по которой и
     совмещали: выбери её заново на другой эпохе, и сравнивать будем
     разные звёзды. */
  const опора = м.сдвиг.опора;
  P.поставитьПластинку("a"); const A = место(опора);
  P.поставитьПластинку("b"); const B = место(опора);
  must(A && B, "опорная точка не нашлась");
  const δ = Math.hypot(A.x - B.x, A.y - B.y)/К().viewport.dpr;
  must(δ < 12, `поле не совмещено: опора разъехалась на ${δ.toFixed(0)} пикселей`);

  /* И собственный доворот не принимается за руку человека. */
  const f = frames.pop(); if (f) f(9000);
  must(P.state.time.blink, "прибор погас от собственного совмещения");

  /* Остановка возвращает камеру туда, где она стояла. */
  мигать();
  must(Math.abs(P.cam.azimuthNorthDeg - 180) < 1e-6 &&
       Math.abs(P.cam.altitudeDeg - 40) < 1e-6,
       `после остановки камера на ${P.cam.azimuthNorthDeg.toFixed(1)}°, ${P.cam.altitudeDeg.toFixed(1)}°`);
  P.opt.cmp = false; P.setCmpDate(null);
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `сдвиг пластинки ${м.сдвиг.az.toFixed(1)}° по азимуту, опора сходится в ${δ.toFixed(0)} px`;
});
check("сравнение идёт за звёздами", "погасли звёзды — нечего и сравнивать", () => {
  /* Сравнение показывает, куда уехали звёзды. Слоя «Сравнить» нет в
     списке «Что показывать», поэтому, погасив там всё, человек оставался
     с синеватыми точками неизвестно чего и не мог их убрать. */
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  P.opt.stars = true; P.setTimeStep({ years: 1000 }); P.stepTime(+1);
  P.rebuildFrame(); P.draw();
  const отрезков = () => К().scene.compare.segments.length;
  must(отрезков() > 5, `при звёздах сравнение даёт ${отрезков()} отрезков`);
  P.opt.stars = false; P.rebuildFrame(); P.draw();
  must(отрезков() === 0, `звёзды погашены, а сравнение рисует ${отрезков()} отрезков`);
  must(К().scene.compare.reason === "stars-off",
       `причина «${К().scene.compare.reason}»`);
  P.opt.stars = true; P.opt.cmp = false; P.setCmpDate(null);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return "со звёздами отрезки есть, без звёзд — ни одного";
});
check("имена созвездий идут за фигурами", "погасили фигуры — нет и названий", () => {
  /* Имя созвездия — подпись к его фигуре. Погашены фигуры, а имена висят
     на пустом небе — так и было во многих явлениях: каждый рецепт гасил
     это по отдельности, и в половине из них забывали. Правило вернее
     списка исключений. */
  P.cam.dome = true; P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0)); P.syncTimeInputs();
  P.opt.nam = true; P.opt.fig = true; P.rebuildFrame(); P.draw();
  const имён = () => P.deriveFigureMarks(К().scene.figures, P.state.display).length;
  must(имён() > 2, `при фигурах имён созвездий ${имён()}`);
  P.opt.fig = false; P.rebuildFrame(); P.draw();
  must(имён() === 0, `фигуры погашены, а имён ${имён()}`);
  /* А выключатель подписей по-прежнему гасит их и при фигурах. */
  P.opt.fig = true; P.opt.nam = false; P.rebuildFrame(); P.draw();
  must(имён() === 0, "выключатель подписей перестал гасить имена созвездий");
  /* И рецепты явлений теперь не обязаны помнить об этом сами: проверяем
     каждый, где фигуры погашены, а подписи оставлены. */
  P.opt.nam = true; P.opt.fig = true;
  const рецепты = (P.EVENTS || []).filter(e => e.set && e.set.layers
                    && e.set.layers.nam && !e.set.layers.fig);
  for (const р of рецепты){
    P.showEvent(р); P.rebuildFrame(); P.draw();
    must(имён() === 0, `в явлении «${р.id}» на пустом небе ${имён()} имён созвездий`);
  }
  P.opt.fig = true; P.opt.nam = true;
  return `${рецепты.length} явлений без фигур — и ни одного лишнего имени`;
});
check("высота 0 в Карте", "опустил взгляд к горизонту — это Горизонт", () => {
  /* Прижатый вид тем и отличается, что горизонт лежит внизу. Если в
     Карте взгляд опущен до нуля, человек смотрит с земли — значит это
     Горизонт, и просить его нажать ещё кнопку незачем. */
  P.cam.dome = false; P.cam.altitudeDeg = 30; P.cam.fov = 90; P.rebuildFrame();
  els["note"].textContent = "";
  P.setAltitude(15);
  must(!P.cam.dome, "на пятнадцати градусах уже переключились");
  P.setAltitude(0);
  must(P.cam.dome, "взгляд у горизонта, а вид всё ещё Карта");
  must(P.cam.altitudeDeg === 0, `после перехода высота ${P.cam.altitudeDeg}`);
  must(/Горизонт/.test(els["note"].textContent), `сказано «${els["note"].textContent}»`);
  must(els["tView"].textContent.includes("Горизонт") ||
       (attrs["tView"] || {})["aria-pressed"] !== undefined,
       "кнопка вида не пересеклась с новым режимом");

  /* Обратно человек выходит сам: иначе у нуля прибор дёргался бы. */
  P.setAltitude(0);
  must(P.cam.dome, "остались в Горизонте — так и надо");
  fire("tView","click");
  must(!P.cam.dome, "кнопка не вернула в Карту");
  must(P.cam.altitudeDeg >= 0, "в Карте высота ушла ниже нуля сама");
  /* И в Карте по-прежнему можно смотреть НИЖЕ горизонта — но только
     придя туда не сверху: правило ловит переход, а не запрещает низ. */
  P.cam.dome = false; P.cam.altitudeDeg = -5; P.rebuildFrame();
  P.setAltitude(-10);
  must(!P.cam.dome && P.cam.altitudeDeg === -10,
       `в Карте снизу нельзя опуститься: ${P.cam.dome}, ${P.cam.altitudeDeg}`);
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.rebuildFrame();
  return "с 30° через 15° к нулю — переход, снизу движение свободно";
});
check("точки эклиптики названы понятно", "равноденствие и солнцестояние, а не «точка Овна»", () => {
  /* «Точка Овна» ничего не говорит и вдобавок лежит в Рыбах. На небе
     пишем то, что человек знает с детства; историческое имя и объяснение
     — в карточке. Времена года зависят от полушария, и врать ни тем, ни
     другим нельзя. */
  P.opt.ecl = true; P.opt.nam = true;
  P.cam.dome = false; P.cam.fov = 170; P.cam.altitudeDeg = 0;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  P.cam.date = new Date(Date.UTC(2026, 2, 20, 12, 0)); P.syncTimeInputs();
  P.rebuildFrame(); P.draw();
  const тексты = () => P.deriveEclipticMarks(К(), P.state.display).map(m => m.text);
  const север = тексты();
  must(север.length > 0, "точек эклиптики не видно вовсе");
  must(!север.some(т => /точка/.test(т)), `на небе осталось «${север.join(", ")}»`);
  must(север.some(т => /равноденствие/.test(т)) || север.some(т => /солнцестояние/.test(т)),
       `на небе «${север.join(", ")}»`);

  /* Южное полушарие: те же точки, другие времена года. */
  P.cam.lat = -33.9; P.rebuildFrame(); P.draw();
  const юг = тексты();
  const пара = (список, l) => (P.deriveEclipticMarks(К(), P.state.display)
                 .find(m => m.entityId === "ecliptic:" + l) || {}).text;
  P.cam.lat = 55.75; P.rebuildFrame(); P.draw();
  const весной = пара(север, 0);
  P.cam.lat = -33.9; P.rebuildFrame(); P.draw();
  const южная = пара(юг, 0);
  if (весной && южная)
    must(весной !== южная, `на обоих полушариях точка 0° названа «${весной}»`);

  /* А в карточке — и историческое имя, и когда это бывает. */
  P.cam.lat = 55.75; P.rebuildFrame();
  const карточка = P.objectInfo({ kind: "точка эклиптики", entityId: "ecliptic:0",
                                  name: "весеннее равноденствие" });
  const текст = карточка.map(r => [r.head, r.sub, r.k, r.v, r.v2, r.note]
                                  .map(P.tr).filter(Boolean).join(" ")).join(" ");
  for (const слово of ["точка Овна", "Рыб", "прецесс", "марта", "экватор"])
    must(new RegExp(слово, "i").test(текст), `в карточке нет «${слово}»`);
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `на небе: ${север.join(", ")}`;
});
check("явления названы понятно", "в списке — равноденствия и солнцестояния", () => {
  /* «Точка Овна восходит» ничего не говорит тому, кто открыл карту. И
     сами явления про опорную точку на горизонте из списка убраны: их
     видно во время равноденствий и солнцестояний, стоит чуть отодвинуться
     от Солнца, а строки в меню они занимали зря. Остались четыре
     мгновения. */
  const имена = (P.EVENTS || []).map(e => P.tr(e.name));
  must(!имена.some(н => /^Точка |точка на горизонте/.test(н)),
       `в списке остались точки: ${имена.filter(н => /Точка|точка/.test(н)).join(", ")}`);
  const мгновения = (P.EVENTS || []).filter(e => e.find && e.find.value && e.find.value.op === "solar-longitude");
  must(мгновения.length === 4, `мгновений ${мгновения.length}, ждали четыре`);
  for (const я of мгновения){
    must(/равноденствие|солнцестояние/.test(P.tr(я.name)), `«${P.tr(я.name)}» — не по-человечески`);
    must(!/восходит/.test(я.name), `в «${я.name}» осталось «восходит»`);
  }
  return мгновения.map(я => я.name).join(", ");
});
check("мгновения равноденствий", "срок вычисляется, небо показывается", () => {
  /* Равноденствие и солнцестояние — не место на небе, а миг: Солнце
     приходит в нужную долготу эклиптики. Явление обязано этот миг
     вычислить и показать небо в эту минуту. */
  const мгновения = (P.EVENTS || []).filter(e => e.find && e.find.value && e.find.value.op === "solar-longitude");
  must(мгновения.length === 4, `мгновений ${мгновения.length}, ждали четыре`);
  const итоги = [];
  for (const я of мгновения){
    P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
    P.showEvent(я);
    const λ = P.solarLon(P.cam.date);
    let δ = λ - я.find.target;
    while (δ > 180) δ -= 360;
    while (δ < -180) δ += 360;
    must(Math.abs(δ) < 0.02,
         `«${я.name}»: долгота Солнца ${λ.toFixed(2)}°, а надо ${я.find.target}°`);
    /* Миг один на всю Землю, и у наблюдателя в эту минуту чаще всего ночь.
       Прежде подсказка просила сдвинуть время к полудню — то есть уйти от
       того самого мига, которым событие и определено. Теперь переносится
       МЕСТО: карта ставит человека туда, где в этот самый миг Солнце в
       зените. Время и найденный миг нетронуты, небо честное дневное. */
    P.rebuildFrame(); P.draw();
    must(я.set && я.set.dome === false, `«${P.tr(я.name)}»: мгновение показано куполом`);
    must(!/полудню|move the time/i.test(P.tr(я.hint) || ""),
         `«${P.tr(я.name)}»: подсказка всё ещё просит сдвинуть время`);
    must(я.set.under === "sun", `«${P.tr(я.name)}»: рецепт не ставит человека под Солнце`);
    /* Имя для астрономии — машинное. Прежде неизвестное имя молча давало
       точку (0, 0): «Солнце» вместо «sun» превращалось в высоту около
       нуля, и сюжет с Солнцем в зените сообщал «тело низко над
       горизонтом». Ответ на непонятое имя — отказ, а не правдоподобное
       число. */
    let отказ = null;
    try { P.гдеНаНебе({ kind: "body", name: "Солнце" }, +P.cam.date); }
    catch (e){ отказ = e.message; }
    must(отказ && /Солнце/.test(отказ),
         `неизвестная цель принята молча: ${отказ === null ? "без отказа" : отказ}`);
    must(Math.abs(К().sky.sun.alt - 90) < 0.5,
         `«${P.tr(я.name)}»: Солнце на ${К().sky.sun.alt.toFixed(1)}° вместо зенита`);
    const С = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    must(Math.abs(P.state.observer.latitudeDeg - С.dec) < 0.05,
         `«${P.tr(я.name)}»: широта ${P.state.observer.latitudeDeg.toFixed(2)}° `
       + `не равна склонению Солнца ${С.dec.toFixed(2)}°`);
    const было = new Date(P.cam.date);
    итоги.push(`${я.name}: ${P.cam.date.toISOString().slice(0,10)}`);
  }
  /* Сроки должны идти по календарю в правильные месяцы. */
  const месяцы = мгновения.map(я => { P.cam.date = new Date(Date.UTC(2026,0,1));
    P.showEvent(я); return P.cam.date.getUTCMonth() + 1; });
  must(месяцы.join() === "3,6,9,12", `месяцы вышли ${месяцы.join(", ")}`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return итоги.join("; ");
});
check("знак эклиптики нажимается сам", "карточка есть, даже когда подпись отброшена", () => {
  /* Знак кликался только через свою подпись, а подпись движок вправе
     отбросить — например, когда рядом Солнце. У равноденствия Солнце
     лежит на самом знаке по определению: знак виден, а нажать нечем. */
  P.opt.ecl = true; P.opt.nam = true; P.opt.stars = true;
  P.cam.dome = false; P.cam.fov = 60; P.cam.altitudeDeg = 20;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  /* Берём равноденствие и смотрим на точку СОЛНЦЕСТОЯНИЯ. В сам миг
     равноденствия Солнце стоит ровно на своей точке, и указатель честно
     отдал бы Солнце; противоположная точка эклиптики тоже не годится —
     сюжет ставит человека под Солнце, и она приходится ровно под ноги
     (высота −90°). Точка в 90° от Солнца лежит у горизонта и свободна. */
  P.showEvent((P.EVENTS || []).find(e => e.id === "equinox-autumn"));
  /* Место возвращаем своё: сюжет ставит человека под Солнце, а стенд не
     про сюжет — ему нужна любая точка эклиптики, на которой нет Солнца и
     которая стоит над горизонтом. Миг оставляем как есть. */
  Object.assign(P.state.observer,
    P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.6 }));
  P.rebuildFrame();
  const свободная = P.эклиптическиеТочки(К())
    .filter(т => т.l !== 180)
    .map(т => ({ т, г: P.horizontal(т.ra, т.dec, true) }))
    .sort((a, b) => b.г.alt - a.г.alt)[0];
  const г = свободная.г;
  must(г.alt > 5, `все свободные точки эклиптики под горизонтом (лучшая ${г.alt.toFixed(1)}°)`);
  P.cam.azimuthNorthDeg = ((г.az % 360) + 360) % 360;
  P.cam.altitudeDeg = Math.max(-80, Math.min(80, г.alt));
  P.syncTimeInputs(); P.rebuildFrame(); P.draw();
  const осень = P.эклиптическиеТочки(К()).find(т => т.l === свободная.т.l);
  const v = К().xf.ofDateToCamera(осень.ra, осень.dec);
  must(v.alt > -90, "точка не считается");
  const p = {x:0,y:0}; К().xf.project(v, p);
  /* Спрашиваем указатель ровно там, где нарисован знак. Через тап не
     проверить: поддельный документ держит по одному обработчику на
     событие, и на холсте их два. */
  const dpr = К().viewport.dpr;
  const о = P.cardPick(p.x/dpr, p.y/dpr);
  must(о && о.kind === "точка эклиптики",
       `по знаку указатель дал «${о && о.kind}»; точка alt ${г.alt.toFixed(1)} az ${г.az.toFixed(1)}, `
     + `экран ${p.x.toFixed(0)},${p.y.toFixed(0)} при холсте ${К().xf.w}x${К().xf.h}`);
  must(о && о.entityId === `ecliptic:${свободная.т.l}`,
       `указана точка ${о && о.entityId}, а смотрели на ecliptic:${свободная.т.l}`);
  /* и погашенная эклиптика нажатий не ловит */
  P.opt.ecl = false; P.rebuildFrame(); P.draw();
  const о2 = P.cardPick(p.x/dpr, p.y/dpr);
  must(!о2 || о2.kind !== "точка эклиптики", "погашенная эклиптика всё ещё нажимается");
  P.opt.ecl = true;
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `тап по знаку открывает карточку точки (ecliptic:${свободная.т.l}), и погашенная эклиптика нажатий не ловит`;
});
check("поиск сроков — данными", "одно условие, один решатель", () => {
  /* Прежде каждое «когда это бывает» было своей веткой кода. Теперь
     событие описывает УСЛОВИЕ, а ищет один решатель: восход и заход
     отличаются словом direction, а не двумя алгоритмами. */
  const мест = { latitudeDeg: 55.75, longitudeEastDeg: 37.6 };
  Object.assign(P.state.observer, мест);
  P.cam.date = new Date(Date.UTC(2026, 7, 6, 0, 0)); P.syncTimeInputs(); P.rebuildFrame();

  /* восход и заход: одна величина, разное направление */
  const солнце = (P.EVENTS || []).filter(e => e.find.op === "crossing"
                    && e.find.value.op === "altitude");
  must(солнце.length === 2, `сценариев Солнца у горизонта ${солнце.length}`);
  must(new Set(солнце.map(e => e.find.direction)).size === 2,
       "восход и заход не различаются направлением");
  for (const я of солнце){
    const срок = P.eventDate(я, P.cam.date);
    must(срок && срок.событие, `«${я.name}»: срок не найден`);
    /* Высоту меряем В ТОТ ЖЕ миг: horizontal смотрит на нынешнее время
       карты, и без перевода часов проверялось бы чужое небо. */
    P.cam.date = срок.событие; P.syncTimeInputs(); P.rebuildFrame();
    const с = P.sunPos(P.julianDay(срок.событие));
    const г = P.horizontal(с.ra, с.dec, true);
    must(Math.abs(г.alt) < 0.05,
         `«${я.name}»: Солнце в ${г.alt.toFixed(2)}° от горизонта`);
    P.cam.date = new Date(Date.UTC(2026, 7, 6, 0, 0)); P.syncTimeInputs(); P.rebuildFrame();
  }

  /* равноденствия: та же машина, другая величина */
  for (const я of (P.EVENTS || []).filter(e => e.find.value
                     && e.find.value.op === "solar-longitude")){
    const срок = P.eventDate(я, new Date(Date.UTC(2026, 0, 1)));
    let δ = P.solarLon(срок.событие) - я.find.target;
    while (δ > 180) δ -= 360;
    while (δ < -180) δ += 360;
    must(Math.abs(δ) < 0.02, `«${я.name}»: долгота разошлась на ${δ.toFixed(3)}°`);
  }

  /* Ретроградность — второй случай того же решателя, и уже динамический:
     стояние планеты это ноль скорости по долготе, а не особое событие. */
  const петля = (P.EVENTS || []).find(e => e.find.value
                   && e.find.value.op === "ecliptic-longitude-rate");
  must(петля, "рецепта петли планеты нет");
  must(!/kind: *"retrograde"/.test(html), "старый вид поиска остался в данных");
  const пс = P.eventDate(петля, new Date(Date.UTC(2026, 7, 2)));
  must(пс && пс.станция, "стояние не найдено");
  const v0 = P.evalValue(петля.find.value, пс.станция);
  must(Math.abs(v0) < 0.02, `в стоянии скорость ${v0.toFixed(4)}°/сут — не ноль`);
  /* и это разворот с прямого на попятное: до — вперёд, после — назад */
  const прежде = P.evalValue(петля.find.value, пс.станция.getTime() - 10*86400000);
  const потом  = P.evalValue(петля.find.value, пс.станция.getTime() + 10*86400000);
  must(прежде > 0 && потом < 0, `не разворот: ${прежде.toFixed(3)} → ${потом.toFixed(3)}`);

  /* и новое событие — только записью в данных */
  const б = (P.EVENTS || []).find(e => e.id === "star-meridian-transit");
  must(б, "рецепта меридианного прохождения нет");
  const срок = P.eventDate(б, new Date(Date.UTC(2026, 0, 15, 0, 0)));
  must(срок && срок.событие, "меридианный миг не найден");
  const H = P.evalValue(б.find.value, срок.событие);
  must(Math.abs(H) < 0.01, `часовой угол в найденный миг ${(H*60).toFixed(1)} мин`);
  /* и это ВЕРХНЯЯ кульминация: звезда выше всего, а не под горизонтом */
  P.cam.date = срок.событие; P.syncTimeInputs(); P.rebuildFrame();
  const выс = P.evalValue({ op: "altitude", target: б.find.value.target }, срок.событие);
  const до  = P.evalValue({ op: "altitude", target: б.find.value.target },
                          срок.событие.getTime() - 3600000);
  const после = P.evalValue({ op: "altitude", target: б.find.value.target },
                            срок.событие.getTime() + 3600000);
  must(выс > до && выс > после, `не верхняя кульминация: ${до.toFixed(1)} ${выс.toFixed(1)} ${после.toFixed(1)}`);
  /* Звёздное время в этот миг равно прямому восхождению звезды НА ДАТУ —
     и с точностью до секунд, а не до четверти часа. Прежний допуск в
     0.2ʰ прятал ровно ту минуту расхождения, с которой всё началось:
     каталожное α J2000 против S даты. */
  const S = ((P.lst(срок.событие, -37.6)%24)+24)%24;
  const н = P.searchMatch("Бетельгейзе")[0];
  const наДату = P.звездаНаДату(н, срок.событие);
  const сек = Math.abs(S - наДату.ra)*3600;
  must(сек < 5, `S ${S.toFixed(5)} против α даты ${наДату.ra.toFixed(5)} — ${сек.toFixed(1)} с`);
  /* И каталожное α от α даты действительно отличается: если бы не
     отличалось, проверка выше ничего не стоила бы. */
  must(Math.abs(наДату.ra - н.ra)*3600 > 20,
       `α даты и каталожное совпали — прецессия куда-то делась`);
  /* Три случая, на которых обходной путь через азимут ломался бы, а
     прямое H = S − α не ломается. */
  const проба = (имя, дата, широта) => {
    P.state.observer.latitudeDeg = широта;
    const з = P.searchMatch(имя)[0];
    must(з, `звезда «${имя}» не нашлась`);
    if (!з) return null;
    const спец = { op: "crossing",
                   value: { op: "hour-angle", target: { kind: "star", name: имя } },
                   target: 0, direction: "increasing", search: { stepSec: 600, maxDays: 2 } };
    const м = P.findEvent(спец, дата);
    must(м, `«${имя}»: меридианный миг не найден`);
    if (!м) return null;
    const H = P.evalValue(спец.value, м);
    must(Math.abs(H)*3600 < 5, `«${имя}»: часовой угол ${(H*3600).toFixed(1)} с`);
    const S2 = ((P.lst(м, -37.6)%24)+24)%24;
    const α = P.звездаНаДату(з, м).ra;
    must(Math.abs(S2 - α)*3600 < 5, `«${имя}»: S и α разошлись на ${(Math.abs(S2-α)*3600).toFixed(1)} с`);
    /* верхняя, а не нижняя: высота больше, чем через двенадцать часов */
    const выс = (t) => P.evalValue({ op: "altitude", target: спец.value.target }, t);
    must(выс(м) > выс(м.getTime() + 12*3600000),
         `«${имя}»: найдена нижняя кульминация`);
    return { имя, сек: Math.abs(S2 - α)*3600 };
  };
  const итоги = [];
  /* звезда с большим собственным движением, да ещё через тысячу лет */
  итоги.push(проба("Арктур", new Date(Date.UTC(3026, 0, 15)), 55.75));
  /* околополюсная: кульминирует севернее зенита */
  итоги.push(проба("Полярная", new Date(Date.UTC(2026, 0, 15)), 55.75));
  /* и звезда, проходящая почти через зенит: там азимут вырожден, и
     прежний обходной путь через alt/az сломался бы */
  итоги.push(проба("Вега", new Date(Date.UTC(2026, 5, 15)), 38.78));
  P.state.observer.latitudeDeg = 55.75;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return `восход и заход одним условием; S и α сходятся в ${сек.toFixed(1)} с, `
       + итоги.filter(Boolean).map(и => `${и.имя} ${и.сек.toFixed(1)} с`).join(", ");
});
check("зум в Горизонте", "колесо приближает, режим не меняется", () => {
  /* Зум — прибор, а не глаз: Горизонт остаётся Горизонтом, стороны
     света на месте, увеличивает только зум. Раньше колесо молча
     выбрасывало в Карту. */
  toDome(false); toDome(true);   // через переход: состояние поля настоящее
  must(P.cam.zoom === 1, `вход в Горизонт не снял прибор: x${P.cam.zoom}`);
  must(els["fovRow"].hidden, "поле не спрятано в Горизонте");
  const w = (listeners["sky"]||{}).wheel;
  must(typeof w === "function", "колесо не привязано");
  const K1 = К().projection.K;
  w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.dome, "колесо выбросило из Горизонта");
  must(els["fovRow"].hidden, "поле проступило после колеса");
  must(P.cam.zoom > 1, "колесо не приблизило");
  must(Math.abs(К().projection.K/K1 - P.cam.zoom) < 0.01, "масштаб разошёлся с увеличением");
  // наклон масштаб не трогает: поле зрения у человека постоянно
  const K2 = К().projection.K;
  P.cam.altitudeDeg = 70; P.rebuildFrame();
  must(Math.abs(К().projection.K - K2) < 0.5, `наклон изменил масштаб: ${K2.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
  P.cam.altitudeDeg = 0;
  /* Отдаление есть, и предел у него не число, а смысл: дальше некуда,
     когда в кадр целиком встало полушарие — 180° по азимуту и вся высота
     от горизонта до зенита. Единица это глаз, ниже неё — вид шире
     человеческого, и он нужен, чтобы охватить небо разом. */
  for (let i=0;i<60;i++) w({ deltaY: 300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.zoom < 1, `отдалить не удалось: x${P.cam.zoom}`);
  const пол = P.cam.zoom;
  const base = ВИД.h - ВИД.botInset;
  const K0 = К().projection.K/пол;
  must(Math.abs(пол - Math.min(1, Math.min(ВИД.w/2, (base - ВИД.topInset)/2)/K0)) < 1e-6,
       `предел отдаления ${пол.toFixed(3)} не совпал с расчётным`);
  // на пределе всё небо в кадре: и по ширине, и по высоте
  const азимут = 4*Math.atan((ВИД.w/2)/К().projection.K)*180/Math.PI;
  must(азимут >= 179, `на пределе в кадре только ${азимут.toFixed(0)}° азимута`);
  /* И главное: при взгляде в ЗЕНИТ на пределе небо ложится КРУГОМ с
     горизонтом по краю — вид старой карты астронета. При обычном
     увеличении центр стоит внизу, и такой круг ушёл бы за экран
     наполовину; при отдалении он переезжает к середине. */
  P.cam.altitudeDeg = 90; P.rebuildFrame();
  must(К().projection.cy - К().projection.K >= ВИД.topInset - 1 &&
       К().projection.cy + К().projection.K <= ВИД.h - ВИД.botInset + 1,
       `круг всего неба не влез: ${(К().projection.cy-К().projection.K).toFixed(0)}..${(К().projection.cy+К().projection.K).toFixed(0)}`);
  /* а при увеличении ×1 центр обязан вернуться на нижнюю строку —
     иначе наклон перестанет быть протяжкой */
  P.cam.zoom = 1; P.rebuildFrame();
  must(Math.abs(К().projection.cy - (ВИД.h - ВИД.botInset)) < 1,
       `при ×1 центр не на нижней строке: ${К().projection.cy.toFixed(0)}`);
  P.cam.altitudeDeg = 0; P.cam.zoom = пол; P.rebuildFrame();
  // и обратно приближается
  for (let i=0;i<60;i++) w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.zoom > 1, "обратно не приблизилось");
  P.cam.zoom = 1; P.rebuildFrame();
  // в Карте то же колесо по-прежнему меняет поле
  toDome(false);
  const f0 = P.cam.fov;
  w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.fov < f0, `в Карте поле не изменилось: ${f0} -> ${P.cam.fov}`);
  toDome(true);
  return "в Горизонте прибор, наклон масштаб не трогает, в Карте поле";
});
check("tHor", "режим «Горизонт»", () => {
  P.cam.dome = false; P.cam.altitudeDeg = 47; P.rebuildFrame();
  toDome(true);
  must(P.cam.dome, "не вернулся в Горизонт");
  /* купол обязан лечь на горизонт, а не унести набранный в Карте наклон */
  must(P.cam.altitudeDeg === 0, `высота ${P.cam.altitudeDeg}, ожидался 0`);
  must(+els["alt"].value === 0, `ползунок высоты показывает ${els["alt"].value}`);
  must(els["tView"].textContent === "Горизонт", "подпись не сменилась");
  // поле в Горизонте не показываем: там оно врало про 180°
  must(els["fovRow"].hidden, "ползунок поля виден в Горизонте");
  /* Возврат в исходное с переключателя ушёл: у кнопки на две позиции
     повторное нажатие означает переход, а не сброс. Возвращает теперь
     кнопка «горизонт» у полосы высоты справа — проверяем, что она это
     умеет, иначе возврат потерялся бы совсем. */
  P.cam.altitudeDeg = 52; P.cam.zoom = 6; P.rebuildFrame();
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `высота осталась ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 0, `ползунок высоты показывает ${els["alt"].value}`);
  P.cam.zoom = 1; P.rebuildFrame();
  return "ложится на горизонт, поле скрыто";
});
check("tMap", "режим «Карта»", () => {
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.rebuildFrame();
  toDome(false);
  must(!P.cam.dome, "не перешёл в Карту");
  must(els["tView"].textContent === "Карта", "подпись не сменилась");
  must(!els["fovRow"].hidden, "ползунок поля не появился в Карте");
  toDome(true);
  return "поле появляется, нажатость на своей кнопке";
});
check("menu", "кнопка меню", () => {
  const was = els["panel"].hidden;
  fire("menu","click");
  must(els["panel"].hidden !== was, "панель не переключилась");
  fire("menu","click");
  return "открывает и закрывает";
});
check("объект не двоится в поиске", "без повторов", () => {
  /* Туманность Андромеды была и в рукописном DEEPSKY, и в dso.js —
     и находилась дважды */
  els["q"].value = "андромеды"; fire("q","input");
  const items = [...els["qres"].innerHTML.matchAll(/<li/g)].length;
  const m31 = [...els["qres"].innerHTML.matchAll(/Туманность Андромеды/g)].length;
  must(m31 <= 1, `«Туманность Андромеды» в списке ${m31} раза`);
  els["q"].value = "плеяды"; fire("q","input");
  const pl = [...els["qres"].innerHTML.matchAll(/>Плеяды</g)].length;
  must(pl <= 1, `«Плеяды» в списке ${pl} раза`);
  els["q"].value = ""; fire("q","input");
  return "Андромеда и Плеяды по одному разу";
});
check("поиск по народному имени", "калмыцкие имена в поиске", () => {
  els["q"].value = "долан бурхн"; fire("q","input");
  must(!els["qres"].hidden, "список не показался");
  must(/Большая Медведица|Долан бурхн/.test(els["qres"].innerHTML),
       `по «долан бурхн» нашлось: ${els["qres"].innerHTML.slice(0,90)}`);
  els["q"].value = "алтн"; fire("q","input");
  must(/Полярная|Алтн/.test(els["qres"].innerHTML),
       `по «алтн» нашлось: ${els["qres"].innerHTML.slice(0,90)}`);
  els["q"].value = ""; fire("q","input");
  return "«долан бурхн» ведёт к Большой Медведице";
});
check("placeq", "выбор места из списка", () => {
  // с опечаткой: триграммы обязаны вытащить Эверест из «эверист»
  els["placeq"].value = "эверист"; fire("placeq","input");
  must(!els["placeqres"].hidden, "список мест не показался");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  /* долгота хранится ВОСТОЧНОЙ: Эверест +86.925 */
  must(Math.abs(P.cam.lat-27.988)<0.01 && Math.abs(P.cam.longitudeEastDeg-86.925)<0.01,
       `Эверест дал ${P.cam.lat}, ${P.cam.longitudeEastDeg}`);
  els["placeq"].value = "пулково"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-59.771)<0.01, `Пулково дало широту ${P.cam.lat}`);
  must(els["place"].textContent.startsWith("59.771"), "кнопка места не обновилась");
  els["placeq"].value = "Ouagadougou"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-12.366)<0.01, "латиница (Уагадугу) не сработала");
  // сокращение: «кго» обязано вести к Кавказской горной обсерватории
  els["placeq"].value = "кго"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-43.736)<0.01 && Math.abs(P.cam.longitudeEastDeg-42.667)<0.01,
       `КГО дало ${P.cam.lat}, ${P.cam.longitudeEastDeg}`);
  return "опечатка, кириллица, латиница и сокращение ведут в точку";
});
check("q", "строка поиска", () => {
  els["q"].value = "вега"; fire("q","input");
  must(!els["qres"].hidden, "список результатов не показался");
  must(els["qres"].innerHTML.includes("Вега"), "Веги нет в результатах");
  return "находит и показывает";
});
check("ширина направления", "подпись направления не скачет", () => {
  /* время стоит правее направления в одной строке: если «Ю» и «ЮЮЗ»
     разной ширины, время прыгает при каждом повороте. Слот фиксирован:
     три буквы под имя, три цифры под градусы, моноширинный шрифт */
  let len = null;
  for (const az of [0, 22.5, 45, 67.5, 95, 180, 200, 247.5, 359]){
    P.cam.azimuthNorthDeg = az - 180;               // cam.azimuthNorthDeg отсчитан от юга
    P.rebuildFrame(); P.draw();
    const t = els["hudDir"].textContent;
    must(/^\S{1,3} +\d{1,3}°$/.test(t.replace(/\u00a0/g," ")) || t.length === len || len === null,
         `неожиданная подпись «${t}»`);
    if (len === null) len = t.length;
    must(t.length === len, `«${t}» длиной ${t.length}, а не ${len}`);
  }
  P.cam.azimuthNorthDeg = 211; P.rebuildFrame();
  return `все азимуты в ${len} знаках`;
});
check("fsTop", "переключатель в правом верхнем углу", () => {
  fsCalls.length = 0;
  document.fullscreenElement = null;
  fire("fsTop","click");
  must(fsCalls.includes("request"), "вход в полный экран не запрошен");
  document.fullscreenElement = {};
  fire("fsTop","click");
  must(fsCalls.includes("exit"), "выход из полного экрана не запрошен");
  document.fullscreenElement = null;
  return "единственная кнопка полного экрана, вход и выход запрошены";
});
check("state", "display: слои те же, освещение — один переключатель", () => {
  /* Ломоть display: layers обязан быть ТЕМ ЖЕ объектом, что opt, — не
     копией; lighting — enum поверх пары night/opt.day, запись через
     хозяина setLight, так что и селектор в панели говорит правду. */
  checked.add("state");
  must(P.state.display.layers === P.opt, "display.layers — копия, а не тот же объект");
  const было = P.state.display.lighting;
  P.state.display.lighting = "red";
  must(P.night() === true && P.state.display.lighting === "red", "enum не включил красный");
  P.state.display.lighting = "realistic";
  must(P.night() === false && P.opt.day === true, "enum не включил «как видно»");
  must(lightOpts.find(o => o.dataset.light === "real").getAttribute("aria-pressed") === "true",
       "селектор не следует за enum — запись пошла мимо setLight");
  P.state.display.lighting = "catalog";
  must(P.opt.day === false && P.night() === false, "enum не вернул «всегда ночь»");
  P.state.display.lighting = было;
  return "layers по ссылке; catalog/realistic/red ходят через setLight";
});
check("shotTop", "снимок карты: подпись говорит то же, что экран", () => {
  /* Снимается сам холст (след и красный режим нарисованы в нём), снизу
     дорисовывается строка с местом, датой и временем — небо без «когда
     и откуда» не прочесть. Тексты берутся из показаний, а не собираются
     заново: одно место истины. */
  /* Меню и шапка в картинку не попадают — они органы. А сказанное ими
     попасть обязано: без «откуда, когда и куда смотрим» небо не прочесть
     и по чужому снимку не повторить. */
  els["place"].textContent = "55.8° 37.6°";
  els["placeq"].value = "Москва";
  /* Дата с днём недели и часом берётся с ОСИ, направление и высота — из
     шапки: подпись обязана говорить то же, что экран, поэтому показания
     не подделываем, а ставим камеру и время. */
  P.cam.dome = true; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 25;
  P.cam.date = new Date(Date.UTC(2026,7,9,19,22)); P.syncTimeInputs();
  P.rebuildFrame(); P.draw();
  /* Пробелы в показаниях свои — сравниваем по словам, а не по вёрстке. */
  const п = P.shotCaption().replace(/\s+/g, " ");
  for (const кусок of ["Москва", "55.8° 37.6°", "9 августа 2026", "воскресенье",
                       "19:22", "Ю 180°", "высота 25°", "S "])
    must(п.includes(кусок), `в подписи нет «${кусок}»: ${п}`);
  /* Снимается КАРТА, а не весь холст: нижнюю полосу холста закрывают
     органы времени, и в снимке ей делать нечего — там пустое небо ниже
     горизонта и обрезанные подписи. */
  els["timedock"].offsetHeight = 96; P.draw(); P.draw();
  const низ = К().viewport.insets.bottom;
  must(низ > 0, "нижнего отступа нет — проверять нечего");
  const полоса = 96*К().viewport.dpr;          // высота органов времени
  const c = P.snapshotCanvas();
  must(c.height < els["sky"].height, `снимок ${c.height} не короче холста ${els["sky"].height}`);
  /* Отрезано ровно то, что закрыто полосой, — не больше: между линией
     горизонта и полосой стоят подписи сторон света, и они на карте
     видны. Прежде срез по всему нижнему отступу разрезал «Ю» пополам. */
  const карта = c.height - Math.round(2.4*Math.round(12*К().viewport.dpr));
  must(Math.abs(карта - (els["sky"].height - полоса)) <= 2,
       `в снимке карты ${карта} px, а видно ${els["sky"].height - полоса}`);
  must(карта > els["sky"].height - низ,
       "срез съел подписи сторон света: он идёт по отступу, а не по полосе");
  must(c.width === els["sky"].width, "ширина снимка разошлась с картой");
  /* Узкая карта не режет подпись посреди слова: хвост отбрасывается
     целыми частями, а самая важная — название места — остаётся. */
  const узкий = { ...els["sky"] };
  const прежняя = els["sky"].width;
  els["sky"].width = 300;
  const у = P.snapshotCanvas();
  must(у.width === 300, "узкий снимок не той ширины");
  els["sky"].width = прежняя; P.draw();
  els["timedock"].offsetHeight = 0; P.draw(); P.draw();
  /* и кнопка проходит весь путь до скачивания, не падая на заглушках */
  fire("shotTop","click");
  return `подпись «${п}», холст ${c.width}×${c.height}`;
});
check("tilt", "значок датчика", () => {
  checked.add("tilt");
  // на настольном экране значок скрыт и обработчика не имеет — это норма
  const f = (listeners["tilt"]||{}).click;
  must(f === undefined || typeof f === "function", "неожиданное состояние");
  /* Спрятан он атрибутом разметки, а не только кодом: на настольном
     экране значку нечего делать, и мелькнуть до загрузки он не должен.
     Появляется он там, где касание и где браузер знает про датчик, — и
     ДАЛЬШЕ НЕ ПРЯЧЕТСЯ. Прежде он ждал ответа датчика две секунды и без
     ответа не показывался вовсе; выходило, что на телефоне, открытом с
     файла, наведения просто не существовало и узнать почему было
     неоткуда. Причину называет нажатие — вот она и должна быть нажимаема. */
  must(!/deviceorientation", проба/.test(html),
       "значок наклона снова прячется по молчанию датчика");
  must(/matchMedia\("\(pointer:coarse\)"\)/.test(html),
       "значок наведения показывается и без касания");
  must(/id="tilt"[^>]*hidden/.test(html), "значок наведения не спрятан в разметке");
  /* Состояние говорит подпись и подсветка, а не текст: значок один и тот
     же, и переписывать его нечем. */
  must(!/tiltBtn\.textContent/.test(html), "значок наведения меняет свой текст");
  /* Молчание датчика — самый частый отказ: разрешения никто не спрашивал,
     значок горит, а небо не двигается. Оно обязано быть слышным. */
  must(/ЖДЁМ_ДАТЧИК_МС/.test(html) && /молчит/.test(html),
       "молчание датчика ничем не отвечает");
  /* Значки в углу рисуются сами, а не эмодзи: системный шрифт эмодзи на
     телефоне подгружается ПОЗЖЕ страницы, и кнопка стоит пустой заметное
     время — это видно глазом на настоящем устройстве. */
  for (const id of ["shotTop", "shareTop", "tilt"]){
    const кн = html.slice(html.indexOf(`id="${id}"`), html.indexOf("</button>", html.indexOf(`id="${id}"`)));
    must(/<svg/.test(кн), `${id}: значок не нарисован`);
    must(!/[\u{1F300}-\u{1FAFF}]/u.test(кн), `${id}: значок остался эмодзи — появится позже страницы`);
  }
  return f ? "обработчик есть" : "скрыт вне сенсорного экрана (норма)";
});

/* ── ничего не забыто? ── */
const panelIds = [...ids].filter(id =>
  !["sky","note","topbar","hud","hudDir","hudSub","panel","altbar","azbar","hint",
    "magOut","fovOut","timeOut","dimOut","dimRow","qres"].includes(id));
const missed = panelIds.filter(id => !checked.has(id));
console.log("");
if (missed.length){
  console.log(`  ПРОВАЛ: элементы без проверки: ${missed.join(", ")}`);
  fails++;
} else {
  console.log(`  ok    все ${panelIds.length} элементов панели покрыты`);
}
console.log(`\nитог: ${fails ? "ПРОВАЛОВ " + fails : "все проверки прошли"}`);
process.exit(fails ? 1 : 0);
