/* Общая обвязка стендов панели: подъём карты и слова, которыми стенд
   говорит — check, must, fire, slide.

   Вынесена из tests/menu.mjs слово в слово (TEST-SPLIT, Stage 1) вместе
   с поддельным миром (./fake-dom.mjs). Улучшать её по дороге нарочно не
   стали: пока идёт перенос, любое «заодно» превратило бы проверку
   поведения в спор о том, что именно изменилось.

   Счёт провалов живёт здесь же, потому что здесь живёт check(): стенд,
   разложенный на файлы, обязан сходиться в одном итоге. */
import { видДляСтенда } from '../../lib/вид.mjs';
import { blocks, els, listeners, spanOpts, setLight, main, arcs, texts, images, strokes, moves, styles, fills, заливок, сброс, положить, flushTimers } from './fake-dom.mjs';

export let src = (blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
          .replace('window.SKYDATA','globalThis.SKYDATA')
              .replace('window.BSCDATA','globalThis.BSCDATA');
src += `\nglobalThis.__p={кадр:()=>frame,setRefraction,рефракцияГрад,D2R,pickObjectAt,SEARCH_INDEX,STARS,starRAAt,starDecAt,orient,магнитноеСклонение,земляСтавь,applyCoords,подписатьМесто,шагВыборкиСек,подавитьБыстрые,узловыеДни,эклиптическиеТочки,deriveFrame,searchCatalog,cometObservation,goToApparition,setTrailSelectedId,показатьКарточку,deriveSolarSystemTrailSamples,showInfoCard,trailSnapshot:()=>trailEngine.snapshot(),setTrailBody,setTrailSelected,createMoonObserver,setInputViewport,state,starRAAt,starDecAt,years:()=>frame.time.yearsFromJ2000,sky:()=>frame.sky,cam,opt,LAYER_KEYS,draw,rebuildFrame,trailEngine,magLimit:()=>state.display.magnitudeLimit,setMagnitudeLimit,setMenu,EVENTS:window.EVENTS,showEvent,латПоставить,точкаНаблюдения,описаниеОпыта,скрытьВОпыте,опОткрыть,опЗакрыть,опОбновить,
        night:()=>night,nightLevel:()=>nightLevel,playing:()=>state.playback.running,playRate:()=>playRate,
        searchMatch,target:()=>target,hitSpots:()=>(presented?presented.hitTargets:[]),syncTimeInputs,lst,BSC,STARS,
        NAMED_STARS:()=>NAMED_STARS,j2000ToCamera,project,cmpDate:()=>state.time.comparisonInstant,setBodyEarth,sunSeen,horizontal,julianDay,createEarthObserver,syncT:syncToggles,
        EVENTS:window.EVENTS,showEvent,placeMatch,путиЯвления,setPhenomenon,deriveLuminaryMarks,
        currentSceneUrl,decodeScene,currentScene,показания,syncTimeInputs,
        setSpan:s=>setSpan(s),snapshotCanvas,shotCaption,
        setCmpDate:d=>{state.time.comparisonInstant=d;},setTarget:e=>{target=e;},state,resize,deriveHorizonMarks,
        жцОткрыто,закрытьЯвление,starRadius,stellarLuminance,setSkyViewPreset,текущийВидНеба,звёздныйПрофильПереключить,активноеЯвление:()=>активноеЯвление,navGrab,navRelease,navScrub,navPage,navPosition,dockHeightPx,navSpan,setNavSpan,objectInfo,можноПоделиться,syncShareButton,setTimeScale,ШАГИ,tr,setLang,formatDuration,гдеНаНебе,startPlay,setLayer,bowlEnabled,setBowl,EVENTS:(window.EVENTS||[]),eventDate,showEvent,stopPlay,navSpanLabel,setCustomStep,окноДляШага,разобратьШаг,setTimeStep,stepTime,крупныйШаг,блинкШагом,startBlink,stopBlink,опорнаяТочка,поставитьПластинку,lst,привестиКФазе,deriveMeridianMarks,deriveFigureMarks,deriveFigureObjectTargets,setAltitude,deriveEclipticMarks,solarLon,evalValue,findEvent,eventDate,lst,searchMatch,звездаНаДату,j2000ToOfDate,sunPos,horizontal,julianDay,эклиптическиеТочки,меридианТочки,горизонтальнаяТочка,
        cardShown:()=>globalThis.__card.shown(),cardPick:(x,y)=>globalThis.__card.pick(x,y),cardHide:()=>globalThis.__card.hide()};`;
new Function(src)();
export const P = globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
export const К = () => P.кадр();
export const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
export const rate0 = P.playRate();   // до того, как стенд сам защёлкает скорости
export const opt0 = {...P.opt};      // и умолчания слоёв — до переключений

/* ── вспомогательное ── */
export let ВИД = вид(1000, 700, 2, { top: 112, bot: 148 });
/* Вид стенды меняют (другой экран, другие отступы), а импортированное имя
   снаружи присвоить нельзя — отсюда дверь. */
export function поставитьВид(в){ ВИД = в; return ВИД; } P.cam.azimuthNorthDeg = 211; P.cam.altitudeDeg=30;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6));
/* Вид и освещение переключаются ОДНОЙ кнопкой: нажатие всегда меняет
   позицию. Стенду нужно приводить карту в нужное состояние, а не жать
   именованную половинку, — отсюда эти два помощника. */
/* промежуток хода выбирают из выпадающего списка: жмём его строку */
/* произвольная скорость: кнопки «быстрее»/«медленнее» дают дробные
   значения, которых в списке нет */
export function setSpanRate(sec){ P.setSpan(sec); }
export function setSpan(sec){
  const el = spanOpts.find(o => +o.dataset.span === sec);
  /* В списке пять строк; всё прочее — своё значение, как человек набрал бы
     его в поле. Стенду незачем знать, что где лежит. */
  if (el) (listeners["spanOpt"+sec]||{}).click({ target: el, preventDefault(){}, stopPropagation(){} });
  else P.setSpan(sec);
}
export function toDome(on){ if (P.cam.dome !== on) fire("tView","click"); }
export function toReal(on){ setLight(on ? "real" : "night"); }
export function frame(){ сброс("arcs","texts","images","strokes","moves","styles","заливок"); P.draw();
  return {arcs, texts:[...texts], images, strokes, moves, fills: заливок,
          styles:(()=>{ const c={}; for (const v of styles) c[v]=(c[v]||0)+1;
                          return Object.keys(c).sort().map(k=>k+':'+c[k]).join(','); })()}; }
export function fire(id, ev){
  const f = (listeners[id]||{})[ev];
  if (!f) throw new Error(`у элемента #${id} нет обработчика "${ev}"`);
  f({ target: els[id], preventDefault(){}, stopPropagation(){} });
}
export function slide(id, v, ev="input"){ els[id].value = String(v); fire(id, ev); }

let fails = 0;
export const checked = new Set();
/* Провалы считает та же дверь, что и печатает их: стенду, разложенному
   на файлы, нужен один итог, а не свой счётчик в каждом. */
export function отметитьПровал(сообщение){ console.log(`  ПРОВАЛ ${сообщение}`); fails++; }
export function провалов(){ return fails; }
/* Отдельных кнопок «Пуск» и «⇄» в приборе больше нет: ход — это удержание
   стрелки, мигание — то же удержание на крупном промежутке. Стенды, где
   нужен просто идущий ход, зовут прибор напрямую. */
export const пуск   = () => P.playing() ? P.stopPlay()
                                : (P.state.playback.direction = 1, P.startPlay());
export const мигать = () => P.state.time.blink ? P.stopBlink() : P.startBlink();
/* Имена проверок, которые РЕАЛЬНО выполнились. Опись сверяет исходники,
   и потерю файла из-за забытого ввоза ей не видно: текст на месте, а не
   идёт. Этот список ловит именно такую пропажу.

   Считать числом нельзя: часть проверок заводится в цикле (по одной на
   промежуток хода, на язык, на режим), и выполненных всегда больше, чем
   строк описи. Сверяются имена: каждое из описи обязано выполниться. */
const выполненные = new Set();
export function выполнено(){ return выполненные; }
export function check(id, name, fn){
  checked.add(id); выполненные.add(name);
  try {
    const msg = fn();
    console.log(`  ok    ${name}${msg ? "  — " + msg : ""}`);
  } catch (e) {
    отметитьПровал(`${name}: ${e.message}`);
  }
}
export function must(cond, msg){ if (!cond) throw new Error(msg); }

console.log("панель: каждый элемент должен давать наблюдаемое следствие\n");


/* Тап в точку неба, где нет нажимаемых меток. Жест общий: им пользуются
   и проверки горизонта, и проверки меню, поэтому живёт в обвязке. */
export function tapSky(n=1){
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

/* Тап в заданную точку холста: как tapSky, но целимся нарочно. Жест
   общий — им пользуются и нижняя полоса, и линии неба. */
export function tapAt(px, py){
  const dpr = ВИД.dpr;
  const ev = { pointerId: 9, clientX: px/dpr, clientY: py/dpr,
               preventDefault(){}, stopPropagation(){} };
  (listeners["sky"]||{}).pointerdown?.(ev);
  (listeners["sky"]||{}).pointerup?.(ev);
  flushTimers();
}
