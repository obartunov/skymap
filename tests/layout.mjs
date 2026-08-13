import fs from 'fs';
const html=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let strokes=[], texts=[], path=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
  moveTo(x,y){ path.push(['M',x,y]); } lineTo(x,y){ path.push(['L',x,y]); }
  arc(x,y,r){ path.push(['A',x,y,r]); }
  stroke(){ strokes.push({style:this._s,path:[...path]}); path=[]; }
  fill(){ path=[]; } beginPath(){ path=[]; }
  fillText(t,x,y){ texts.push({t,x,y}); }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","closePath","ellipse","rect","fillRect","clip","translate","rotate","drawImage","setTransform","clearRect","scale"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
let cssW=390, cssH=760;
function mkEl(id){return{id,dataset:{},style:{width:'',height:'',setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,disabled:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 get clientWidth(){ return parseInt(this.style.width)||0 },
 get clientHeight(){ return parseInt(this.style.height)||0 },
 width:0,height:0,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 getBoundingClientRect:()=>({left:0,top:0}),closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main; els['sky']=cvs;
global.document={getElementById:id=>id==='sky'?cvs:(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),
  body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[],
  /* LAYOUT viewport — та же система координат, в которой стоит вся
     оболочка (position:fixed; inset:0). Приложение спрашивает размер
     окна именно здесь. */
  documentElement:{ get clientWidth(){return cssW}, get clientHeight(){return cssH} }};
let DPR=3;
/* Ключевое: стенд задаёт размер ОКНА, как это делает браузер, а холст
   получает его сам. Прежний стенд подменял clientWidth напрямую и потому
   не мог поймать поломку в самом получении размера. */
global.window={get devicePixelRatio(){return DPR}, DeviceOrientationEvent:null,
  visualViewport:null, ResizeObserver:null,
  get innerWidth(){return cssW}, get innerHeight(){return cssH}};
Object.defineProperty(global,"devicePixelRatio",{get:()=>DPR,configurable:true});
Object.defineProperty(global,"innerWidth",{get:()=>cssW,configurable:true});
Object.defineProperty(global,"innerHeight",{get:()=>cssH,configurable:true});
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={state,draw,cam,opt,rebuildFrame,resize,almucantar,кадр:()=>frame};`;
new Function(src)();
const P=globalThis.__p;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6)); P.cam.azimuthNorthDeg=31; P.cam.dome=true;

let fails=0;
function must(c,m){ if(!c){ console.log("  ПРОВАЛ "+m); fails++; } }
function setScreen(w,h,dpr){ cssW=w; cssH=h; DPR=dpr; P.resize(); }
/* V5c3: стенд смотрит на КАДР, а не на зеркало view. Ожидания при этом
   считаются от фикстуры окна (w, h, dpr) и независимых формул, иначе
   проверка выродилась бы в сравнение кадра с самим собой. */
const К = () => P.кадр();

console.log("вписывание купола: горизонт обязан быть виден, ширина заполнена\n");
console.log("  экран                 холст       h°   K     купол по X       горизонт   запас снизу");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"],[430,930,3,"большой телефон"],
                             [815,200,3,"лист браузера"],[900,150,2,"очень низкий"]]){
  setScreen(w,h,dpr);
  let hy0 = 0;
  for (const alt of [0,30,61,90]){
    P.cam.altitudeDeg=alt; P.rebuildFrame();
    const g=P.almucantar(0);
    const hy = g.line ? К().projection.cy-К().projection.K*g.v : К().projection.cy + К().projection.K*Math.tan(alt*Math.PI/360);
    const x0=К().projection.cx-К().projection.K, x1=К().projection.cx+К().projection.K;
    const gap=К().viewport.height-hy;
    if (alt===0 || alt===61)
      console.log(`  ${lab.padEnd(18)} ${String(К().viewport.width).padStart(4)}x${String(К().viewport.height).padStart(4)}  ${String(alt).padStart(3)}  ${К().projection.K.toFixed(0).padStart(5)}  ${x0.toFixed(0).padStart(6)}..${x1.toFixed(0).padStart(6)}   ${hy.toFixed(0).padStart(6)}   ${gap.toFixed(0).padStart(6)}`);
    /* ГОРИЗОНТ ОТПУЩЕН: он стоит внизу, пока смотришь на него, и съезжает
       вниз, когда поднимаешь взгляд, — как в жизни, когда запрокидываешь
       голову. Прежде он был прибит к постоянной строке, и наклон вообще
       не двигал картину. */
    if (alt === 0){
      must(hy > 0 && hy < К().viewport.height - К().viewport.insets.bottom*0.5,
           `${lab}: горизонт на ${hy.toFixed(0)} при холсте ${К().viewport.height} и запасе ${К().viewport.insets.bottom}`);
      strokes=[];texts=[]; P.draw();
      must(strokes.some(s=>s.style==="rgba(200,212,220,.55)"), `${lab}: линия горизонта не нарисована`);
      must(texts.some(t=>/^(С|В|Ю|З|СВ|СЗ|ЮВ|ЮЗ)$/.test(t.t)), `${lab}: нет меток сторон света`);
    } else {
      must(hy > hy0, `${lab} ${alt}°: горизонт не съехал вниз (${hy0.toFixed(0)} -> ${hy.toFixed(0)})`);
    }
    if (alt === 0) hy0 = hy;
    // ширина заполнена в любой ориентации: пустых полос по бокам нет
    must(x0 <= 1 && x1 >= К().viewport.width-1, `${lab} ${alt}°: полоса по бокам, купол ${x0.toFixed(0)}..${x1.toFixed(0)} из ${К().viewport.width}`);
    /* И высота заполнена тоже. В портрете стояло правило min ради полного
       азимута, и купол выходил полукругом во всю ширину, но высотой в
       треть экрана: на длинном телефоне 26% полезной высоты, а над ним
       чернота. Пустое небо дороже широкого азимута. */
    if (alt === 0){
      /* Меряем не радиус K, а докуда вообще рисуется небо: view.cut
         пускает взгляд за зенит, и полоса над ним заполняется настоящим
         небом — тем, что за головой чуть ниже зенита. Раньше здесь
         стояло K >= avail, потому что край купола приходился ровно на
         зенит; после расширения угла обзора в портрете это перестало
         быть верным, а экран заполнен по-прежнему. */
      const avail = К().viewport.height - К().viewport.insets.bottom - К().viewport.insets.top;
      const край = К().projection.K*Math.tan(Math.acos(Math.max(-1, Math.min(1, К().projection.cut)))/2);
      must(край >= avail - 1,
           `${lab}: небо рисуется на ${край.toFixed(0)} из ${avail.toFixed(0)} по высоте — экран не заполнен`);
    }
  }
}
console.log("\nугол обзора в портрете: тесно быть не должно");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[430,930,3,"длинный телефон"],
                             [760,390,3,"телефон ландшафт"]]){
  setScreen(w,h,dpr);
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.zoom = 1; P.rebuildFrame();
  /* Азимут в кадре: половина угла есть atan(полуширина / K). В портрете
     было около 69° — тесно; расширили ровно на треть. В ландшафте не
     трогали, там и так вся передняя полусфера. */
  const az = 4*Math.atan((К().viewport.width/2)/К().projection.K)*180/Math.PI;
  if (К().viewport.height > К().viewport.width){
    must(az > 75, `${lab}: азимут в кадре ${az.toFixed(0)}° — по-прежнему тесно`);
    must(az < 120, `${lab}: азимут ${az.toFixed(0)}° — расширили сверх меры, края растянет`);
  } else {
    must(az > 170, `${lab}: в ландшафте азимут ${az.toFixed(0)}°, а был 180`);
  }
  console.log(`  ${lab.padEnd(18)} азимут в кадре ${az.toFixed(0)}°`);
}

console.log("\nотдаление: на пределе всё небо в кадре");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"]]){
  setScreen(w,h,dpr);
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 0; P.cam.zoom = 1;
  P.rebuildFrame();
  const K0 = К().projection.K, base = К().viewport.height - К().viewport.insets.bottom;
  /* Предел отдаления: круг всего неба радиусом K обязан влезть целиком,
     значит и по ширине, и по высоте нужен поперечник, а не радиус. */
  const пол = Math.min(1, Math.min(К().viewport.width/2, (base - К().viewport.insets.top)/2)/K0);
  P.cam.zoom = пол; P.rebuildFrame();
  const азимут = 4*Math.atan((К().viewport.width/2)/К().projection.K)*180/Math.PI;
  /* Предел отдаления не число, а смысл: дальше некуда, когда встало всё
     полушарие. Значит на пределе азимут не меньше 180°, а по высоте от
     горизонта до зенита всё влезло. */
  must(азимут >= 179, `${lab}: на пределе только ${азимут.toFixed(0)}° азимута`);
  must(К().projection.K <= base - К().viewport.insets.top + 1,
       `${lab}: по высоте не влезло, K ${К().projection.K.toFixed(0)} при ${(base-К().viewport.insets.top).toFixed(0)}`);
  /* и отдаление обязано быть возможно: на широком экране 180° и так в
     кадре, но и там предел меньше единицы либо равен ей */
  must(пол <= 1, `${lab}: предел отдаления ${пол.toFixed(2)} больше единицы`);
  /* И главное, ради чего отдаление заведено: при взгляде в ЗЕНИТ на
     пределе всё небо ложится кругом с горизонтом по краю — вид старой
     карты астронета. Круг радиусом K вокруг центра обязан целиком
     влезть в полезную область. */
  P.cam.altitudeDeg = 90; P.rebuildFrame();
  const c = К().projection.cy, K = К().projection.K;
  const верх = К().viewport.insets.top;
  must(c - K >= верх - 1, `${lab}: круг неба уходит за верх (${(c-K).toFixed(0)} при ${верх})`);
  must(c + K <= К().viewport.height - К().viewport.insets.bottom + 1,
       `${lab}: круг неба уходит за низ (${(c+K).toFixed(0)} при ${(К().viewport.height-К().viewport.insets.bottom).toFixed(0)})`);
  must(K*2 <= К().viewport.width + 1, `${lab}: круг шире экрана`);
  console.log(`  ${lab.padEnd(18)} предел x${пол.toFixed(2)}, азимут ${азимут.toFixed(0)}°, в зените круг ${(2*K).toFixed(0)} px при полезной высоте ${(К().viewport.height-К().viewport.insets.bottom-К().viewport.insets.top).toFixed(0)}`);
  P.cam.altitudeDeg = 0; P.cam.zoom = 1; P.rebuildFrame();
}

console.log("\nувеличение не уводит купол за нижний край");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"]]){
  setScreen(w,h,dpr);
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 0;
  const base = К().viewport.height - К().viewport.insets.bottom;
  for (const z of [1, 1.6, 4, 10, 60]){
    P.cam.zoom = z; P.rebuildFrame();
    /* Горизонт обязан стоять на своей строке при ЛЮБОМ увеличении.
       Прежняя формула растягивала вокруг середины полезной области, и
       центр уезжал вниз пропорционально зуму: в портрете, где высота
       велика, купол уходил под нижний край экрана. */
    must(Math.abs(К().projection.cy - base) < 1,
         `${lab} x${z}: горизонт на ${К().projection.cy.toFixed(0)}, а строка ${base.toFixed(0)}`);
    // и точка прямо над головой остаётся в кадре, а не улетает вверх без следа
    must(К().projection.cy - К().projection.K < base, `${lab} x${z}: над горизонтом ничего не осталось`);
  }
  P.cam.zoom = 1; P.rebuildFrame();
  console.log(`  ${lab.padEnd(18)} горизонт на строке ${base.toFixed(0)} при увеличении до x60`);
}

console.log("\nполный круг обязан быть достижим в Карте");
for (const [w,h,dpr,lab] of [[2410,1512,2,"ноутбук широкий"],[1920,1080,1,"16:9"],
                             [1000,700,2,"ноутбук"],[390,760,3,"телефон портрет"]]){
  setScreen(w,h,dpr);
  P.cam.dome = false; P.cam.zoom = 1; P.cam.altitudeDeg = 90; P.cam.azimuthNorthDeg = 0;
  const top = +els["fov"].max;
  P.cam.fov = top; P.rebuildFrame();
  /* горизонт лежит в 90° от центра вида, то есть на радиусе K.
     Требуем, чтобы весь круг помещался в полезной области холста. */
  const S = Math.min(К().viewport.width, К().viewport.height - К().viewport.insets.top - К().viewport.insets.bottom);
  must(К().projection.K <= S/2 + 1, `${lab}: на пределе ${top}° круг радиусом ${К().projection.K.toFixed(0)} не влез в ${(S/2).toFixed(0)}`);
  // и чтобы упор не был взят с запасом: на градус меньше круг уже не влезает
  P.cam.fov = top - 3; P.rebuildFrame();
  must(К().projection.K > S/2, `${lab}: упор ${top}° с запасом, круг влезал и раньше`);
  P.cam.fov = 150; P.cam.altitudeDeg = 0; P.cam.dome = true; P.rebuildFrame();
  console.log(`  ${lab.padEnd(18)} весь круг при ${top}°`);
}

console.log("\nнаклон не трогает масштаб: поле зрения у человека постоянно");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"]]){
  setScreen(w,h,dpr);
  P.cam.dome = true; P.cam.zoom = 1; P.cam.altitudeDeg = 0; P.rebuildFrame();
  const K0 = К().projection.K, base = К().viewport.height - К().viewport.insets.bottom;
  for (let alt = 0; alt <= 90; alt += 5){
    P.cam.altitudeDeg = alt; P.rebuildFrame();
    must(Math.abs(К().projection.K - K0) < 0.5,
         `${lab} ${alt}°: масштаб ${K0.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
    const t = Math.tan(alt*Math.PI/360);
    /* Горизонт отпущен: при обычном взгляде центр проекции стоит на своей
       строке, а горизонт съезжает ниже на K·tan(h/2) — иначе наклон не
       двигал бы картину. Центр уходит к середине только при отдалении,
       ради вида «всё небо», и здесь увеличение единичное. */
    must(Math.abs(К().projection.cy - base) < 1,
         `${lab} ${alt}°: центр проекции сошёл со строки при увеличении ×1`);
  }
  // зум и только зум меняет масштаб
  P.cam.altitudeDeg = 0; P.cam.zoom = 10; P.rebuildFrame();
  must(Math.abs(К().projection.K/K0 - 10) < 0.01, `${lab}: x10 дал ${(К().projection.K/K0).toFixed(2)}`);
  P.cam.zoom = 1; P.rebuildFrame();
  console.log(`  ${lab.padEnd(18)} масштаб ${K0.toFixed(0)} на всех высотах, x10 -> ${(K0*10).toFixed(0)}`);
}

console.log("\nхолст обязан следовать за размером окна:");
for (const [w,h,dpr] of [[390,760,3],[760,390,3],[1000,700,2]]){
  setScreen(w,h,dpr);
  const okW = К().viewport.width === Math.round(w*Math.min(dpr,2.5));
  const okH = К().viewport.height === Math.round(h*Math.min(dpr,2.5));
  console.log(`  окно ${w}x${h} dpr ${dpr} -> холст ${К().viewport.width}x${К().viewport.height}  ${okW&&okH?"ok":"ПРОВАЛ"}`);
  must(okW && okH, `холст не следует за окном ${w}x${h}`);
  must(К().viewport.cssWidth===w && К().viewport.cssHeight===h, `cssW/cssH ${К().viewport.cssWidth}x${К().viewport.cssHeight}`);
}

console.log("\nповорот экрана: портрет -> ландшафт -> портрет");
setScreen(390,760,3); P.cam.altitudeDeg=30; P.rebuildFrame(); const a=К().projection.K;
setScreen(760,390,3); P.rebuildFrame(); const b=К().projection.K;
setScreen(390,760,3); P.rebuildFrame(); const c=К().projection.K;
console.log(`  K: ${a.toFixed(0)} -> ${b.toFixed(0)} -> ${c.toFixed(0)}`);
must(Math.abs(a-c)<1, "после возврата в портрет масштаб не восстановился");
must(Math.abs(a-b)>1, "поворот не изменил вписывание вовсе");
/* Размер берётся из LAYOUT viewport, а не из visual. Так и было
   измерено на телефоне: при клавиатуре visual падал до 555 при layout
   832, и холст ужимался, а органы управления оставались по layout —
   начало прямоугольника из одной системы, размер из другой. */
console.log("\nвиртуальная клавиатура: размер идёт от layout viewport");
{
  setScreen(390, 760, 3);
  const доW = К().viewport.width, доH = К().viewport.height;
  /* visual viewport ужат, как это делает клавиатура; layout прежний */
  global.window.visualViewport = { width: 390, height: 460,
                                   offsetLeft: 0, offsetTop: 0,
                                   addEventListener(){} };
  P.resize();
  const после = К().viewport;
  console.log(`  visual 390x460 при layout 390x760 -> холст `
            + `${после.width}x${после.height} css ${после.cssWidth}x${после.cssHeight}`);
  must(после.height === доH && после.width === доW,
       `холст пошёл за visual viewport: ${после.width}x${после.height} вместо ${доW}x${доH}`);
  must(после.cssHeight === 760, `css-высота ${после.cssHeight} вместо 760`);
  /* и когда клавиатура ужимает САМ layout (interactive-widget), холст
     обязан пойти за ним */
  setScreen(390, 460, 3);
  must(К().viewport.cssHeight === 460, 'холст не пошёл за ужатым layout viewport');
  global.window.visualViewport = null;
  setScreen(390, 760, 3);
}
console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : "\nитог: все проверки прошли");
process.exit(fails?1:0);
