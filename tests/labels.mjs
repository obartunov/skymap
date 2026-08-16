/* Движок подписей: эталон совместимости (L0).
   Здесь снимаются три живые сцены — плотное поле, узкий мобильный
   кадр, Солнце с Луной и планетами — и прибивается то, ради чего
   L0 и делался: ОДИН И ТОТ ЖЕ кадр после любого другого кадра даёт
   побитно тот же результат. Прежде это было не так: подписи
   эклиптики и метеорных потоков шли без шрифта, а label() брал его
   из ctx.font — из остатка ПРЕДЫДУЩЕГО кадра. Тот же кадр давал
   «точку Весов» то 20px, то 30px.
   P1 (вертикальный зажим отбрасывает прижатые к кромке подписи)
   здесь НАМЕРЕННО живой: он часть эталона до отдельного исправления,
   и стенд его фиксирует поимённо. Если он вдруг исчезнет — значит
   структурный перенос смешали с правкой изображения. */
import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let fonts=[], radii=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font=""; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v; fonts.push(v)}
  arc(x,y,r){ radii.push(r); }
  createRadialGradient(){ return {addColorStop(){}}; }
  drawImage(){}
}
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","measureText","setTransform","clearRect","scale"])
  FakeCtx.prototype[m]=function(){ return m==="measureText"?{width:10}:undefined; };
FakeCtx.prototype.strokeText=function(){};
const main=new FakeCtx();
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 clientWidth:1000,clientHeight:700,width:0,height:0,disabled:false,
 addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=> id==='sky'?cvs:(els[id]||=mkEl(id)),
  createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={tr,setInputViewport,state,draw,cam,opt,rebuildFrame,кадр:()=>frame,labelDebug:(v)=>{_labelDebug=v; return _labelStats;},objectInfo,pickObjectAt,боксы:()=>(presented?presented.labelBoxes:[]),презентация:()=>presented,renderLabelsFor,currentLabelPolicy,normalizeMark,collectLabelMarks,appendLabelMarks,obliq,layoutLabels,drawLabels,currentLabelPalette,deriveHorizonMarks,deriveLuminaryMarks,derivePlanetMarks,deriveClusterMarks,deriveDsoMarks,deriveHoleMarks,deriveSupernovaMarks,deriveFigureMarks};`;
/* Журнал холста заводится ДО сборки. Приложение оборачивает холст в
   Proxy, который кэширует связанные методы при первом обращении
   (render.js): подмена после загрузки уже не видна — первый кадр
   рисуется при boot, и strokeText связывается с прежней заглушкой. */
let журнал = [];
/* яд ставится ЗДЕСЬ же, до сборки: обёртка холста в приложении кэширует
   связанные методы при первом обращении, и подмена после загрузки не
   видна (это уже ловило нас в L0). */
let ядХолста = null;
FakeCtx.prototype.fillText   = function(t,x,y){
  журнал.push(['f',t,Math.round(x),Math.round(y),this._font,this._f,this.globalAlpha]); };
/* отрезки — чтобы видеть отметки опорных точек на линии эклиптики */
let отрезки = [];
FakeCtx.prototype.moveTo = function(x,y){ отрезки.push([Math.round(x), Math.round(y)]); };
FakeCtx.prototype.strokeText = function(t,x,y){
  if (ядХолста) ядХолста(t);
  журнал.push(['s',t,Math.round(x),Math.round(y),this._font,this._s,this.lineWidth,this.lineJoin]); };
new Function(src)();

const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* Слоя «Шкала» в общей обстановке нет: прибор величин с UI-CANVAS-0 в
   разметке, и opt.leg на кадр и подписи не влияет. */
const общее = () => { P.opt.nam=true; P.opt.sn=true; P.opt.bh=true;
  P.opt.ecl=true; P.opt.met=true;
  P.state.camera.mode="horizon"; P.state.camera.zoom=1; };
const сцены = {
  A: () => { вид(1000,700,2,{top:112,bot:148}); общее();
    P.cam.date=new Date(Date.UTC(2026,0,15,21,0));
    P.cam.azimuthNorthDeg=180; P.cam.altitudeDeg=35; P.cam.fov=110;
    P.state.display.magnitudeLimit=6.5; },
  B: () => { вид(390,780,3,{top:168,bot:222}); общее();
    P.cam.date=new Date(Date.UTC(2026,0,15,21,0));
    P.cam.azimuthNorthDeg=180; P.cam.altitudeDeg=35; P.cam.fov=110;
    P.state.display.magnitudeLimit=6.5; },
  C: () => { вид(1000,700,2,{top:112,bot:148}); общее();
    P.cam.date=new Date(Date.UTC(2026,3,20,17,30));
    P.cam.azimuthNorthDeg=265; P.cam.altitudeDeg=15; P.cam.fov=90;
    P.state.display.magnitudeLimit=6.5; },
};
/* Снимок сцены: вход раскладки, её решения и всё, что ушло на холст.
   Строка снимка — то, что обязано совпасть при повторе. */
function снять(имя){
  журнал = [];
  сцены[имя]();
  P.labelDebug(true);
  P.draw();
  const ст = P.labelDebug(true);
  const подписи = журнал.filter(z => z[0]==='s');
  return {
    кандидаты: ст.cand.map(([t,p]) => `${t}|${typeof p === 'number' ? p.toFixed(6) : p}`),
    размещено: ст.placed.slice(),
    отброшено: ст.cand.map(c=>c[0]).filter(t => !ст.placed.includes(t)),
    рисунок: подписи.map(z => `${z[1]}|${z[2]},${z[3]}|${z[4]}`),
    /* полный журнал текстовых команд: цвета, обводка, толщина, стык и
       прозрачность — чтобы перенос рисования сверялся не только по
       координатам */
    команды: журнал.map(z => z.join('|')),
    /* заливок всего: подписи движка плюс тексты, которые слои рисуют
       сами (шкала величин, показания). Число прибито: подпись в обход
       движка увеличит его, а сторож strokeText её не заметит — она
       рисуется одной заливкой без обводки. */
    заливок: журнал.filter(z => z[0]==='f').length,
    боксы: P.боксы().map(б => `${б.entityId}|${б.text}|${Math.round(б.x)},${Math.round(б.y)}|`
                            + `${Math.round(б.w)}x${Math.round(б.h)}`),
  };
}
const строкой = с => JSON.stringify(с);

/* 1. Живость эталонов: сцены различны и не пусты */
const A = снять('A'), B = снять('B'), C = снять('C');
for (const [имя, с] of [['A',A],['B',B],['C',C]]){
  must(с.кандидаты.length > 20, `${имя}: кандидатов ${с.кандидаты.length} — сцена пуста`);
  must(с.размещено.length > 15, `${имя}: размещено ${с.размещено.length}`);
  must(с.рисунок.length === с.размещено.length,
       `${имя}: обводок ${с.рисунок.length} против ${с.размещено.length} размещённых`);
  must(с.боксы.length > 10, `${имя}: зон попадания ${с.боксы.length}`);
  /* заливок ровно столько, сколько было на эталоне L0: подписи движка
     плюс тексты слоёв (показания). Подпись в обход движка рисуется одной
     заливкой, обводки у неё нет — только это число её и поймает.
     Эталоны на 14 меньше прежних: прибор величин и цветов рисовал на
     холсте семь кружков величин и семь цветов, а теперь он в разметке. */
  const заливокЭталон = { A: 47, B: 32, C: 49 }[имя];
  must(с.заливок === заливокЭталон,
       `${имя}: заливок ${с.заливок} против эталонных ${заливокЭталон} — `
       + `кто-то рисует текст мимо движка`);
}
must(строкой(A) !== строкой(B) && строкой(A) !== строкой(C),
     'живость: три сцены дали одинаковый результат');
console.log(`  ok    эталоны сняты  — A ${A.размещено.length}/${A.кандидаты.length}, `
          + `B ${B.размещено.length}/${B.кандидаты.length}, C ${C.размещено.length}/${C.кандидаты.length}`);

/* 2. Стоп-гейт L0: A → B → A. Кадр не зависит от того, что рисовали до него. */
{
  const A2 = снять('A');
  must(строкой(A2) === строкой(A), 'A после B и C разошёлся с первым A');
  снять('B'); снять('C'); снять('B');
  const A3 = снять('A');
  must(строкой(A3) === строкой(A), 'A после другой череды кадров разошёлся');
  /* и по отдельности, чтобы провал показывал, ЧТО именно поехало */
  must(JSON.stringify(A3.рисунок) === JSON.stringify(A.рисунок), 'разошёлся рисунок подписей');
  must(JSON.stringify(A3.боксы) === JSON.stringify(A.боксы), 'разошлись зоны попадания');
  console.log('  ok    A→B→A: тот же кадр даёт побитно тот же результат');
}

/* 3. Шрифты явные: движок не подставляет ctx.font */
{
  const src = (blocks[0] + blocks[1]);
  const безКомм = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  must(!/font \|\| ctx\.font/.test(безКомм), 'вернулась подстановка шрифта из ctx.font');
  must(/нет шрифта/.test(src), 'сторож обязательного шрифта пропал из сборки');
  /* каждая нарисованная подпись несёт разбираемый кегль */
  for (const с of [A,B,C])
    for (const строка of с.рисунок){
      const шрифт = строка.split('|')[2];
      must(/^\d+px /.test(шрифт), `неразбираемый шрифт подписи: «${строка}»`);
    }
  /* Карточка не выдумывает источник там, где его нет: строка «источник,
     год» печатается только при заполненных полях. Прежде под собственным
     пояснением стояло «undefined, undefined». */
  {
    /* Разметку карточки печатает разметкаКарточки: показ и слова
       разведены (I18N-0c), а сторож смотрит туда, где строится HTML.
       Прежде она сидела внутри нарисоватьКарточку, и стенду был виден
       только орган; теперь это отдельная чистая функция. */
    const шаблон = src.slice(src.indexOf('function разметкаКарточки'),
                             src.indexOf('function разметкаКарточки') + 1800);
    /* Источник печатается только при заполненном поле. С I18N-0d
       условие стало строже: сначала спрашивается, есть ли источник на
       этом языке, — ссылка без самого пояснения ничего не объясняет. */
    must(/const источник = наЯзыке\(r\.src\)/.test(шаблон) && /источник \?/.test(шаблон),
         'карточка печатает источник безусловно');
    must(!/\$\{r\.src\}, \$\{r\.year\}/.test(шаблон),
         'вернулась безусловная строка источника');
  }
  console.log('  ok    шрифт приходит аргументом: ctx.font в движке не читается');
}

/* 4. L5: подписи у нижней кромки сохраняются. Прежде вертикальный
   зажим ставил центр в height − descent, а рамка добавляла ещё pad и
   вылезала — прижатая к кромке подпись обязательно терялась, хотя
   зажим существовал ровно затем, чтобы её сохранить. Здесь прибито
   изменившееся изображение: что спасено и что рамка целиком внутри. */
{
  const низ = (с, окно) => с.рисунок
    .map(строка => { const [t, xy] = строка.split('|'); return { t, y: +xy.split(',')[1] }; })
    .filter(п => п.y > окно*0.8).map(п => п.t);
  for (const [имя, с, тексты] of [['B', B, ['ЮВ','ЮЗ']], ['C', C, ['З','ЮЗ']]]){
    for (const t of тексты){
      must(!с.отброшено.includes(t), `${имя}: подпись «${t}» у кромки снова теряется`);
      must(с.размещено.includes(t), `${имя}: подпись «${t}» не размещена`);
    }
  }
  /* рамка каждой размещённой подписи целиком внутри кадра — это и есть
     условие, из которого выведен предел зажима; проверяем по раскладке
     живого кадра, а не по журналу холста */
  for (const имя of ['A','B','C']){
    сцены[имя](); P.draw();
    const дисплей = { layers: { ...P.state.display.layers },
                      magnitudeLimit: P.state.display.magnitudeLimit };
    const марки = P.collectLabelMarks(P.кадр(), дисплей, { fastPlay: false });
    const вид2 = P.кадр().viewport;
    const тихо = { save(){}, restore(){}, measureText: () => ({ width: 10 }),
      strokeText(){}, fillText(){}, font: '', textAlign: '', lineWidth: 0,
      strokeStyle: '', fillStyle: '', lineJoin: '' };
    const р = P.renderLabelsFor(тихо, марки, вид2, P.currentLabelPolicy(),
                                P.currentLabelPalette());
    must(р.layout.placed.length > 15, `${имя}: живость — размещено ${р.layout.placed.length}`);
    for (const п of р.layout.placed)
      must(п.box.x0 >= 0 && п.box.x1 <= вид2.width &&
           п.box.y0 >= 0 && п.box.y1 <= вид2.height,
           `${имя}: рамка «${п.text}» вылезла за кадр`);
  }
  /* Четыре опорные точки эклиптики — марки одного рода: равноденствия
     и солнцестояния приходят из одного производителя, с одним кеглем и
     приоритетом. В одной сцене видны только те, что над горизонтом,
     поэтому проходим сутки: за них каждая из четырёх обязана хоть раз
     попасть в кадр. Прежняя проверка смотрела одну сцену A и ни разу не
     трогала Козерога. */
  {
    сцены.A();
    const покрыты = new Set();
    let проверено = 0;
    for (let час = 0; час < 24; час += 2){
      P.state.time.instant = new Date(Date.UTC(2026, 0, 15, час, 0));
      P.cam.date = P.state.time.instant;
      P.state.camera.altitudeDeg = 45; P.cam.fov = 160;
      P.draw();
      const дисплей = { layers: { ...P.state.display.layers },
                        magnitudeLimit: P.state.display.magnitudeLimit };
      const все = P.collectLabelMarks(P.кадр(), дисплей, { fastPlay: false })
                   .filter(m => m.kind === 'ecliptic-label');
      const кадр = P.кадр();
      const eps = P.obliq((кадр.precession.jd - 2451545)/36525);
      const точка = {x:0, y:0};
      for (const m of все){
        must(/^ecliptic-(0|90|180|270)$/.test(m.id), `чужой id опорной точки: ${m.id}`);
        must(m.priority === 3 && m.colorRole === 'ecliptic-mark',
             `${m.text}: приоритет ${m.priority}, роль ${m.colorRole}`);
        must(/^\d+px /.test(m.font), `${m.text}: неразбираемый шрифт ${m.font}`);
        /* Марка стоит там, где ей положено по геометрии. Экваториальные
           координаты считаются НЕЗАВИСИМО от производителя и проецируются
           тем же кадром: равноденствия на нуле склонения, солнцестояния
           на ±ε. Сверять формулу с самой собой бессмысленно —
           сравнивается результат производителя. */
        const лямбда = +m.id.split('-')[1], л = лямбда*Math.PI/180;
        const ra = ((Math.atan2(Math.sin(л)*Math.cos(eps), Math.cos(л))*12/Math.PI)%24+24)%24;
        const dec = Math.asin(Math.sin(л)*Math.sin(eps))*180/Math.PI;
        кадр.xf.project(кадр.xf.ofDateToCamera(ra, dec), точка);
        const промах = Math.hypot(m.anchor.x - точка.x, m.anchor.y - точка.y);
        must(промах < 1, `${m.text}: марка в ${промах.toFixed(1)} px от истинной точки `
                       + `(ожидалось ra ${ra.toFixed(3)}h, dec ${dec.toFixed(2)}°)`);
        /* Клик по надписи обязан находить объект: без entityId зона
           попадания не публикуется вовсе, и точка остаётся немой. */
        must(m.entityId === 'ecliptic:' + лямбда,
             `${m.text}: entityId «${m.entityId}» — карточка не откроется`);
        покрыты.add(лямбда); проверено++;
      }
    }
    must(проверено > 8, `живость: за сутки проверено всего ${проверено} марок`);
    /* и карточка действительно собирается — по каждому из четырёх id */
    for (const л of [0, 90, 180, 270]){
      const строки = P.objectInfo({ kind: 'точка эклиптики', entityId: 'ecliptic:' + л,
                                    name: 'проба' });
      must(Array.isArray(строки) && строки.length >= 4,
           `λ=${л}: карточка из ${строки && строки.length} строк`);
      /* заголовок несёт имя и знак — тот же, что на карте */
      const знакиК = { 0: '\u2648', 90: '\u264B', 180: '\u264E', 270: '\u2651' };
      /* Заголовок теперь пара: имя точки приходит от указателя и
         склеивается парой, чтобы переписаться при смене языка. */
      must(строки[0].head.ru.includes('проба') && строки[0].head.ru.includes(знакиК[л]) &&
           /равноденств|солнцестоян/.test(строки[0].sub.ru),
           `λ=${л}: заголовок карточки «${JSON.stringify(строки[0])}»`);
      /* пояснение своё, не заимствованное: источника у него нет, и
         карточка не должна печатать «undefined, undefined» */
      const пояснение = строки.find(р => р.note !== undefined);
      must(пояснение, `λ=${л}: в карточке нет пояснения`);
      must(пояснение && пояснение.src === undefined && пояснение.year === undefined,
           `λ=${л}: у собственного пояснения выдуман источник`);
      must(пояснение && /историческое/.test(пояснение.note),
           `λ=${л}: в пояснении нет исторического имени точки`);
      const склонение = строки.find(р => р.k && р.k.ru === 'склонение');
      must(склонение, `λ=${л}: в карточке нет склонения`);
      const число = склонение && parseFloat(P.tr(склонение.v).replace(',', '.').replace('−','-'));
      const ждать = (л === 0 || л === 180) ? 0 : 23.4;
      must(Math.abs(Math.abs(число) - ждать) < 0.2,
           `λ=${л}: склонение в карточке ${склонение && P.tr(склонение.v)}, ждали ${ждать}°`);
    }
    for (const л of [0, 90, 180, 270])
      must(покрыты.has(л), `опорная точка λ=${л}° не попала в кадр ни разу за сутки`);
    /* Отметка на линии: у каждой видимой точки на её месте стоит ЗНАК —
       ♈ ♋ ♎ ♑. Он говорит то же, что подпись, но без слов, и потому
       понятен независимо от языка. Ищем заливку с этим знаком рядом с
       истинным положением точки. */
    {
      сцены.A();
      журнал = [];
      P.draw();
      const кадр2 = P.кадр();
      const eps2 = P.obliq((кадр2.precession.jd - 2451545)/36525);
      const т = {x:0, y:0};
      let сотметкой = 0, видимых = 0;
      for (const л of [0, 90, 180, 270]){
        const L = л*Math.PI/180;
        const ra = ((Math.atan2(Math.sin(L)*Math.cos(eps2), Math.cos(L))*12/Math.PI)%24+24)%24;
        const dec = Math.asin(Math.sin(L)*Math.sin(eps2))*180/Math.PI;
        const v = кадр2.xf.ofDateToCamera(ra, dec);
        if (!v || v.alt < 0 || v.y <= кадр2.xf.cut) continue;
        видимых++;
        кадр2.xf.project(v, т);
        const знак = { 0: '\u2648', 90: '\u264B', 180: '\u264E', 270: '\u2651' }[л];
        const рядом = журнал.filter(з => з[0] === 'f' && з[1] === знак &&
                                    Math.hypot(з[2] - т.x, з[3] - т.y) < 20).length;
        if (рядом >= 1) сотметкой++;
      }
      must(видимых > 0, 'живость: в сцене A ни одной опорной точки над горизонтом');
      must(сотметкой === видимых,
           `знаков на линии ${сотметкой} при ${видимых} видимых точках — `
           + `подпись висит над пустой линией`);
      /* Знак стоит НА точке, а не под ней: холст при textBaseline
         "middle" целится в середину между ascent и descent шрифта, а
         знаки нарисованы выше базовой линии — без поправки они садятся
         ниже точки, у Козерога почти на пятую кегля из-за хвоста.
         Проходим часы, пока не найдём хотя бы один нарисованный знак:
         в одной сцене над горизонтом могут стоять не все. */
      {
        let сверено = 0, худший = 0;
        for (let час = 0; час < 24 && сверено < 2; час += 2){
          сцены.A();
          P.state.time.instant = new Date(Date.UTC(2026, 0, 15, час, 0));
          P.cam.date = P.state.time.instant;
          журнал = [];
          P.draw();
          const к3 = P.кадр();
          const eps3 = P.obliq((к3.precession.jd - 2451545)/36525);
          const т3 = {x:0, y:0};
          for (const [л3, знак3] of [[0, '\u2648'], [90, '\u264B'],
                                     [180, '\u264E'], [270, '\u2651']]){
            const з = журнал.find(q => q[0] === 'f' && q[1] === знак3);
            if (!з) continue;
            const L3 = л3*Math.PI/180;
            const ra3 = ((Math.atan2(Math.sin(L3)*Math.cos(eps3), Math.cos(L3))*12/Math.PI)%24+24)%24;
            const dec3 = Math.asin(Math.sin(L3)*Math.sin(eps3))*180/Math.PI;
            к3.xf.project(к3.xf.ofDateToCamera(ra3, dec3), т3);
            const кегль3 = parseFloat(з[4]);
            /* Знак рисуется НЕ в самой точке, а выше на поправку: холст
               целится в середину между ascent и descent (0.455 кегля), а
               центр самого знака лежит ниже. Проверяем, что поправка
               применена и равна той, что даёт метрика этого знака;
               измерить итоговый рисунок заглушка холста не может, но
               снятую или перепутанную поправку это ловит. */
            const центры = { '\u2648': 0.3625, '\u264B': 0.357,
                             '\u264E': 0.348, '\u2651': 0.261 };
            const ждатьПодъём = (0.455 - центры[знак3])*кегль3;
            const подъём = т3.y - з[3];
            худший = Math.max(худший, Math.abs(подъём - ждатьПодъём));
            сверено++;
            must(Math.abs(подъём - ждатьПодъём) <= 1.2,
                 `знак ${знак3}: поднят на ${подъём.toFixed(1)} px при кегле ${кегль3}, `
                 + `а метрика знака требует ${ждатьПодъём.toFixed(1)} px`);
          }
        }
        must(сверено >= 2, `живость: сверено положений знаков ${сверено}`);
      }
      сцены.A(); журнал = []; P.draw();
      /* знак рисуется своим шрифтом: системного может не быть вовсе */
      const шрифтЗнака = журнал.find(з => з[0] === 'f' && з[1] === '\u2648');
      must(!шрифтЗнака || /zodiac/.test(шрифтЗнака[4]),
           `знак нарисован шрифтом «${шрифтЗнака && шрифтЗнака[4]}» — не встроенным`);
    }

    /* Клик по надписи в живом кадре доходит до карточки. Требовать
       победы над ВСЕМИ соседями нельзя: указатель сперва разбирает
       точечные объекты и лишь потом надписи (V4), поэтому звезда рядом с
       подписью выигрывает по праву. Проверяем, что механизм работает
       хоть в одном кадре суток: зона опубликована, клик по ней даёт
       точку эклиптики, карточка собирается. */
    {
      let сработало = null, опубликовано = 0;
      for (let час = 0; час < 24 && !сработало; час += 2){
        сцены.A();
        P.state.time.instant = new Date(Date.UTC(2026, 0, 15, час, 0));
        P.cam.date = P.state.time.instant;
        P.draw();
        const пр = P.презентация();
        for (const б of пр.labelBoxes.filter(б => /^ecliptic:/.test(б.entityId))){
          опубликовано++;
          const о = P.pickObjectAt(б.x, б.y, пр);
          if (о && о.kind === 'точка эклиптики'){
            const строки = P.objectInfo(о);
            must(строки && строки.length >= 4, `карточка «${б.text}» пуста`);
            сработало = б.text; break;
          }
        }
      }
      must(опубликовано > 0, 'зоны попадания опорных точек не публикуются вовсе');
      must(сработало, `за сутки ни один клик по опорной точке не дал карточки `
                    + `(зон было ${опубликовано})`);
    }
    console.log(`  ok    опорные точки эклиптики: все четыре, ${проверено} проверок за сутки,`
              + ` надпись кликается`);
    сцены.A(); P.draw();
  }
  console.log('  ok    L5: подписи у нижней кромки сохранены (ЮВ, ЮЗ, З)');
}

/* 5. L1a: договор марок. Всё, что входит в движок, — одной формы, с
   явным шрифтом, конечным приоритетом и порядком появления кадра. */
{
  const кадр = P.кадр();
  const дисплей = { layers: { ...P.state.display.layers },
                    magnitudeLimit: P.state.display.magnitudeLimit };
  const наборы = [
    ['стороны света', P.deriveHorizonMarks(кадр, дисплей)],
    ['светила',       P.deriveLuminaryMarks(кадр.scene.luminaries, дисплей)],
    ['планеты',       P.derivePlanetMarks(кадр.scene.planets, дисплей)],
    ['скопления',     P.deriveClusterMarks(кадр.scene.clusters, дисплей)],
    ['DSO',           P.deriveDsoMarks(кадр.scene.dso, дисплей)],
    ['дыры',          P.deriveHoleMarks(кадр.scene.holes, дисплей)],
    ['сверхновые',    P.deriveSupernovaMarks(кадр.scene.supernovae, дисплей)],
    ['фигуры',        P.deriveFigureMarks(кадр.scene.figures, дисплей)],
  ];
  let всего = 0;
  for (const [имя, марки] of наборы){
    всего += марки.length;
    for (const m of марки){
      must(typeof m.font === 'string' && /^\d+px /.test(m.font),
           `${имя}: марка ${m.id} без разбираемого шрифта`);
      must(Number.isFinite(m.priority), `${имя}: марка ${m.id} с приоритетом ${m.priority}`);
      must(typeof m.colorRole === 'string' && m.colorRole,
           `${имя}: марка ${m.id} без роли цвета`);
      must(m.anchor && Number.isFinite(m.anchor.x) && Number.isFinite(m.anchor.y),
           `${имя}: марка ${m.id} с дурным якорем`);
      must(m.offsetPx && Number.isFinite(m.offsetPx.x) && Number.isFinite(m.offsetPx.y),
           `${имя}: марка ${m.id} без сдвига`);
    }
  }
  must(всего > 30, `живость: производители дали ${всего} марок`);
  /* производитель не трогает сцену: тот же вход — тот же выход побитно */
  const снимокСцены = JSON.stringify(кадр.scene.planets);
  const п1 = JSON.stringify(P.derivePlanetMarks(кадр.scene.planets, дисплей));
  const п2 = JSON.stringify(P.derivePlanetMarks(кадр.scene.planets, дисплей));
  must(п1 === п2, 'один вход дал разные марки');
  must(JSON.stringify(кадр.scene.planets) === снимокСцены, 'производитель изменил сцену');
  console.log(`  ok    договор марок: ${всего} марок со шрифтом, приоритетом и ролью`);
}

/* 6. sourceOrder: 0…N−1 без дыр, заново на каждом кадре, и назначает
   его вход движка, а не производители. */
{
  const порядок = () => {
    const м = [];
    for (let i = 0; i < 3; i++)
      м.push({ id: 'проба-' + i, kind: 'проба', text: 'x' + i,
               anchor: { x: 10*i, y: 10 }, offsetPx: { x: 0, y: 0 },
               font: '20px ui-sans-serif,system-ui,sans-serif',
               priority: 4, colorRole: 'figure-mark', action: null });
    return м;
  };
  const исход = порядок();
  const н0 = P.normalizeMark({ ...исход[0], sourceOrder: 0 });
  must(н0.sourceOrder === 0, 'нормализатор не сохранил порядок');
  let поймано = false;
  try { P.normalizeMark({ ...исход[0] }); } catch(e){ поймано = /sourceOrder/.test(e.message); }
  must(поймано, 'марка без sourceOrder прошла нормализатор');
  /* L4a: номера идут 0…N−1 без дыр и назначаются сборщиком кадра, а не
     производителем; каждый новый кадр начинает с нуля, потому что и
     массив у него новый — глобального счётчика нет вовсе */
  const кучка = []; P.appendLabelMarks(кучка, исход);
  must(JSON.stringify(кучка.map(m => m.sourceOrder)) === '[0,1,2]',
       `порядок первой партии ${JSON.stringify(кучка.map(m => m.sourceOrder))}`);
  P.appendLabelMarks(кучка, исход);
  must(JSON.stringify(кучка.map(m => m.sourceOrder)) === '[0,1,2,3,4,5]',
       'вторая партия не продолжила счёт кадра');
  const другойКадр = []; P.appendLabelMarks(другойКадр, исход);
  must(JSON.stringify(другойКадр.map(m => m.sourceOrder)) === '[0,1,2]',
       'новый кадр не начал счёт заново — счётчик глобальный');
  /* и в живом кадре кандидаты собираются заново */
  P.labelDebug(true); P.draw();
  const ст = P.labelDebug(true);
  must(ст.cand.length > 20, 'живость: кадр без кандидатов');
  console.log('  ok    sourceOrder: 0…N−1 сборщиком кадра, заново на каждом кадре');
}

/* 7. Прямых вызовов label() из слоёв нет — весь вход через марки. */
{
  const src2 = (blocks[0] + blocks[1]);
  const безКомм = src2.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  /* L1b: публичного label() больше нет — весь вход только марками */
  const прямые = (безКомм.match(/[^\w.]label\(/g) || []).length;
  must(прямые === 0, `прямых вызовов label() в сборке ${прямые} — договор обходят`);
  must(!/function label\(/.test(безКомм), 'публичный label() пережил L1b');
  must(/appendLabelMarks\(marks, deriveEclipticMarks/.test(безКомм) &&
       /appendLabelMarks\(marks, deriveMeteorStreamMarks/.test(безКомм),
       'эклиптика или потоки не идут через марки');
  /* L4a: глобального накопителя нет ни под старым именем, ни под новым */
  for (const имя of ['_labels', 'enqueueMarks', 'flushLabels', 'labelViewport',
                     'setLabelViewport', 'labelHitBoxes', 'pendingMarks',
                     'currentMarks', 'activeLabelLayout', 'currentLabelBoxes'])
    must(!new RegExp(`\\b${имя}\\b`).test(безКомм), `в сборке живёт ${имя}`);
  must(!/таблица кеглей|РОД\[/.test(безКомм), 'таблица кеглей вернулась внутрь движка');
  console.log('  ok    вход движка: только марки, публичного label() нет');
}

/* 8. L2a: чистая раскладка на синтетических ветвях. Каждая ветвь
   старого тела проверяется отдельно, чтобы провал показывал ветку. */
{
  const политика = { padPx: 2, collisionGapPx: 0, fallbackHeightPx: 12,
                     ascentFactor: 0.85, descentFactor: 0.35,
                     clampMaxPriority: 2, hitPadPx: 4, hitHalfHeight: 0.8 };
  const окно = { width: 400, height: 300 };
  /* измеритель: ширина по числу букв, высота из шрифта — как у холста */
  const мера = (text, font) => ({ width: text.length*10, height: parseFloat(font) });
  const М = (id, x, y, о = {}) => ({ id, kind: 'проба', text: о.text || 'aaa',
    anchor: { x, y }, offsetPx: о.offsetPx || { x: 0, y: 0 },
    font: о.font || '20px ui-sans-serif,system-ui,sans-serif',
    priority: о.priority === undefined ? 4 : о.priority,
    colorRole: 'figure-mark', entityId: о.entityId || null, action: null,
    sourceOrder: о.sourceOrder === undefined ? 0 : о.sourceOrder });
  const разложить = (марки, окно2) =>
    P.layoutLabels(марки, окно2 || окно, политика, мера);

  /* две метки врозь — обе легли */
  {
    const р = разложить([М('a', 100, 100, {sourceOrder:0}), М('b', 300, 200, {sourceOrder:1})]);
    must(р.placed.length === 2 && р.rejected.length === 0,
         `врозь: размещено ${р.placed.length}, отброшено ${р.rejected.length}`);
  }
  /* две метки в одной точке — вторая отбракована по столкновению */
  {
    const р = разложить([М('a', 200, 150, {sourceOrder:0}), М('b', 200, 150, {sourceOrder:1})]);
    must(р.placed.length === 1 && р.rejected.length === 1 &&
         р.rejected[0].reason === 'collision' && р.rejected[0].mark.id === 'b',
         `столкновение: ${JSON.stringify(р.rejected.map(о=>[о.mark.id,о.reason]))}`);
  }
  /* равный приоритет — решает sourceOrder, а не порядок в массиве */
  {
    const р = разложить([М('поздняя', 200, 150, {sourceOrder:7}),
                         М('ранняя',  200, 150, {sourceOrder:1})]);
    must(р.placed[0].id === 'ранняя' && р.rejected[0].mark.id === 'поздняя',
         `tie-break: лёг ${р.placed[0].id}`);
  }
  /* левый и правый зажим. Важная тонкость легаси: отсев «вне кадра»
     идёт ДО зажима, поэтому зажим спасает только тех, кто едва не влез,
     и метки нулевого приоритета (компас), для которых отсева нет. */
  {
    const л = разложить([М('л', -1, 150, {priority:0})]);
    must(л.placed.length === 1 && л.placed[0].position.x === 3*10/2 + 2,
         `левый зажим: ${JSON.stringify(л.placed.map(p=>p.position))} / ${JSON.stringify(л.rejected.map(r=>r.reason))}`);
    const пр = разложить([М('п', 401, 150, {priority:0})]);
    must(пр.placed.length === 1 && пр.placed[0].position.x === 400 - 15 - 2,
         `правый зажим: ${JSON.stringify(пр.placed.map(p=>p.position))} / ${JSON.stringify(пр.rejected.map(r=>r.reason))}`);
    /* далёкая метка приоритета 1 до зажима не доживает — это легаси */
    const д1 = разложить([М('д1', -50, 150, {priority:1})]);
    must(д1.rejected[0].reason === 'outside-viewport',
         `далёкая метка приоритета 1: ${JSON.stringify(д1.rejected.map(r=>r.reason))}`);
  }
  /* L5: верхний и нижний зажим сохраняют подпись, а не теряют её.
     Пределы выведены из рамки: верх — ascent + pad, низ — height −
     descent − pad; рамка при этом касается кромки ровно, без выхода. */
  {
    const asc = 20*0.85, desc = 20*0.35, pad = 2;
    const в = разложить([М('в', 200, -1, {priority:0})]);
    must(в.placed.length === 1 && в.placed[0].position.y === asc + pad,
         `верхний зажим: ${JSON.stringify(в.placed.map(p=>p.position))} / `
         + JSON.stringify(в.rejected.map(r=>r.reason)));
    must(в.placed[0].box.y0 === 0, `верхняя рамка не легла на кромку: ${в.placed[0].box.y0}`);
    const н = разложить([М('н', 200, 301, {priority:0})]);
    must(н.placed.length === 1 && н.placed[0].position.y === 300 - desc - pad,
         `нижний зажим: ${JSON.stringify(н.placed.map(p=>p.position))} / `
         + JSON.stringify(н.rejected.map(r=>r.reason)));
    must(н.placed[0].box.y1 === 300, `нижняя рамка не легла на кромку: ${н.placed[0].box.y1}`);
    /* правило отбраковки живо: подпись, которую зажим не спасает
       (кадр ниже её собственной рамки), по-прежнему отбрасывается */
    const узкое = разложить([М('у', 100, 10, {priority:0})], { width: 400, height: 20 });
    must(узкое.placed.length === 0 && узкое.rejected[0].reason === 'clamped-outside',
         `в кадре ниже рамки подпись всё же легла: ${JSON.stringify(узкое.placed)}`);
  }
  /* offsetPx участвует в положении */
  {
    const б = разложить([М('б', 200, 150)]);
    const со = разложить([М('со', 200, 150, {offsetPx:{x:0,y:-30}})]);
    must(со.placed[0].position.y === б.placed[0].position.y - 30,
         'offsetPx не сдвинул подпись');
  }
  /* метка вовсе за кадром — outside-viewport, зажим её не спасает */
  {
    const д = разложить([М('д', 5000, 5000, {priority:4})]);
    must(д.placed.length === 0 && д.rejected[0].reason === 'outside-viewport',
         `далёкая метка: ${JSON.stringify(д.rejected.map(r=>r.reason))}`);
  }
  /* чистота: вход не сортируется на месте, марки и окно не меняются */
  {
    const вход = [М('в1', 300, 200, {sourceOrder:5}), М('в2', 100, 100, {sourceOrder:0})];
    const порядокДо = вход.map(m => m.id).join();
    const снимок = JSON.stringify(вход), окноДо = JSON.stringify(окно);
    const р1 = разложить(вход), р2 = разложить(вход);
    must(вход.map(m => m.id).join() === порядокДо, 'вход отсортирован на месте');
    must(JSON.stringify(вход) === снимок, 'раскладка изменила марки');
    must(JSON.stringify(окно) === окноДо, 'раскладка изменила окно');
    must(JSON.stringify(р1) === JSON.stringify(р2), 'два прогона дали разное');
  }
  /* измеритель зовут строго с текстом и шрифтом марки */
  {
    const звонки = [];
    const мера2 = (text, font) => { звонки.push([text, font]); return мера(text, font); };
    const м1 = М('м', 100, 100, {text:'абвг', font:'17px ui-sans-serif,system-ui,sans-serif'});
    P.layoutLabels([м1], окно, политика, мера2);
    must(звонки.length === 1 && звонки[0][0] === 'абвг' && звонки[0][1] === м1.font,
         `измеритель зван как ${JSON.stringify(звонки)}`);
  }
  /* hitBox шире рамки по горизонтали и симметричен по вертикали —
     прежняя область попадания, отличная от рамки столкновений */
  {
    const р = разложить([М('h', 200, 150, {entityId:'figure:X'})]);
    const p = р.placed[0];
    must(p.hitBox.x1 - p.hitBox.x0 === p.metrics.width + 8 &&
         p.hitBox.y1 - p.hitBox.y0 === p.metrics.height*1.6 &&
         p.box.y1 - p.box.y0 !== p.hitBox.y1 - p.hitBox.y0,
         'hitBox совпал с рамкой раскладки — их объединили молча');
  }
  console.log('  ok    L2a: чистая раскладка — ветви, tie-break, чистота, измеритель');
}

/* 9. L2b: обёртка стала тонкой — решения только внутри раскладки. */
{
  const src3 = (blocks[0] + blocks[1]);
  const безКомм = src3.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const тело = безКомм.slice(безКомм.indexOf('function renderLabelsFor'),
                             безКомм.indexOf('function insetsFor'));
  must(тело.length > 100, 'живость: тело renderLabelsFor не найдено');
  must(/layoutLabels\(/.test(тело), 'обёртка не зовёт раскладку');
  for (const [что, образец] of [['сортирует', /\.sort\(/], ['измеряет', /measureText\(/],
                                ['зажимает', /Math\.min\(Math\.max/], ['считает рамки', /x0\s*[=:]/],
                                ['проверяет столкновения', /clash|столкн/]])
    must(!образец.test(тело), `обёртка всё ещё ${что}`);
  /* раскладка не трогает ни холст, ни накопитель, ни общий вид */
  const телоL = безКомм.slice(безКомм.indexOf('function layoutLabels'),
                              безКомм.indexOf('let _labelStats'));
  must(телоL.length > 500, 'живость: тело раскладки не найдено');
  for (const имя of ['ctx', '_labels', 'labelHitBoxes', 'labelViewport', 'document',
                     'presented', 'frame', 'state'])  // раскладка чиста
    must(!new RegExp(`\\b${имя}\\b`).test(телоL), `раскладка читает ${имя}`);
  /* публикуемые зоны — из того же layout, что нарисован */
  P.labelDebug(true); P.draw();
  const ст = P.labelDebug(true);
  const боксы = P.боксы();
  must(боксы.length > 0 && боксы.every(б => ст.placed.includes(б.text)),
       'опубликована зона подписи, которой нет среди размещённых');
  console.log('  ok    L2b: обёртка только зовёт раскладку, рисует и публикует зоны');
}

/* 10. L3a: renderer тупой. Синтетические размещённые подписи — по одной
   на роль — и точная последовательность команд на каждую. */
{
  const палитра = P.currentLabelPalette();
  const П = (id, роль, x, y, о = {}) => ({ id, kind: 'проба', text: о.text || id,
    font: о.font || '20px ui-sans-serif,system-ui,sans-serif', colorRole: роль,
    position: { x, y }, priority: 4, sourceOrder: 0,
    box: { x0: 0, y0: 0, x1: 1, y1: 1 }, hitBox: { x0: 0, y0: 0, x1: 1, y1: 1 },
    offsetPx: { x: 100, y: 100 }, anchor: { x: -999, y: -999 } });
  const набор = [
    П('обычная', 'figure-mark', 100, 100),
    П('тусклая сторона', 'horizon-mark-dim', 200, 150),
    П('светило', 'moon-mark', 300, 200, { font: '13px ui-sans-serif,system-ui,sans-serif' }),
    П('эклиптика', 'ecliptic-mark', 400, 250),
    П('поток', 'shower-mark', 500, 300),
  ];
  журнал = [];
  P.drawLabels(main, набор, палитра);
  const текстовые = журнал;
  /* 1: на каждую подпись — обводка, затем заливка, ровно по одной */
  must(текстовые.length === набор.length*2,
       `команд ${текстовые.length} на ${набор.length} подписей`);
  for (let i = 0; i < набор.length; i++){
    const п = набор[i], о = текстовые[i*2], з = текстовые[i*2+1];
    const стиль = палитра.roles[п.colorRole];
    must(о[0] === 's' && з[0] === 'f', `${п.id}: порядок обводки и заливки нарушен`);
    /* 2: координаты — ровно position, а не anchor и не anchor+offset */
    must(о[2] === п.position.x && о[3] === п.position.y,
         `${п.id}: обводка в ${о[2]},${о[3]} против position ${п.position.x},${п.position.y}`);
    must(з[2] === п.position.x && з[3] === п.position.y,
         `${п.id}: заливка в ${з[2]},${з[3]} против position ${п.position.x},${п.position.y}`);
    /* 3: шрифт — ровно свой */
    must(о[4] === п.font && з[4] === п.font, `${п.id}: чужой шрифт ${з[4]}`);
    /* 4: цвет и обводка — только из палитры по роли */
    must(з[5] === стиль.fillStyle, `${п.id}: заливка ${з[5]} против палитры ${стиль.fillStyle}`);
    must(о[5] === стиль.strokeStyle && о[6] === стиль.lineWidth && о[7] === стиль.lineJoin,
         `${п.id}: обводка не из палитры`);
    /* 5: порядок рисования — входной */
    must(з[1] === п.text, `${п.id}: порядок рисования переставлен (нарисовано «${з[1]}»)`);
  }
  /* 6: пустой список — ни одной текстовой команды */
  журнал = [];
  P.drawLabels(main, [], палитра);
  must(журнал.length === 0, `пустой список дал ${журнал.length} команд`);
  /* 8: renderer не меняет ни размещённые, ни палитру */
  const снимокН = JSON.stringify(набор), снимокП = JSON.stringify(палитра);
  журнал = [];
  P.drawLabels(main, набор, палитра);
  must(JSON.stringify(набор) === снимокН, 'renderer изменил размещённые подписи');
  must(JSON.stringify(палитра) === снимокП, 'renderer изменил палитру');
  журнал = [];
  console.log('  ok    L3a: renderer исполняет — координаты, шрифт, палитра, порядок');
}

/* 11. L3b: разделение владения. Текстовые команды — только в renderer,
   геометрия — только в раскладке, обёртка лишь координирует. */
{
  const src4 = (blocks[0] + blocks[1]);
  const безКомм = src4.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  /* срез по балансу скобок, а не по имени следующей функции */
  const тело = (имя) => {
    const н = безКомм.indexOf('function ' + имя);
    if (н < 0) return '';
    let i = безКомм.indexOf('{', н), ур = 0, j = i;
    while (j < безКомм.length){
      if (безКомм[j] === '{') ур++;
      else if (безКомм[j] === '}'){ ур--; if (!ур) break; }
      j++;
    }
    return безКомм.slice(н, j+1);
  };
  const тDraw = тело('drawLabels'), тFlush = тело('renderLabelsFor'), тLayout = тело('layoutLabels');
  must(тDraw.length > 100 && тFlush.length > 100 && тLayout.length > 500,
       'живость: тела функций не срезались');
  for (const запрет of ['sort', 'measureText', 'clamp', 'Math.min(Math.max', 'viewport',
                        'policy', 'box =', 'hitBox', '_labels', 'labelHitBoxes',
                        'labelViewport', 'frame', 'state', 'presented', 'document'])
    must(!тDraw.includes(запрет), `renderer содержит «${запрет}»`);
  for (const запрет of ['fillText', 'strokeText', 'ctx.font', 'fillStyle', 'strokeStyle',
                        'globalAlpha', 'lineWidth'])
    must(!тFlush.includes(запрет), `обёртка сама отдаёт холсту «${запрет}»`);
  /* текстовые команды подписей живут только в renderer: в сборке
     strokeText встречается лишь там */
  const обводок = (безКомм.match(/\.strokeText\(/g) || []).length;
  must(обводок === 1 && тDraw.includes('.strokeText('),
       `strokeText в сборке ${обводок} раз — рисование подписей не одно`);
  console.log('  ok    L3b: текстовые команды только в renderer, обёртка координирует');
}

/* 12. L4: ошибка кадра ничего не оставляет следующему. Марки, раскладка
   и зоны локальны вызову, поэтому упавший кадр не может ни подмешать
   свои подписи в следующий, ни подменить показанные зоны. */
{
  const эталонB = снять('B');
  const целB = JSON.stringify(эталонB);

  /* а) падение производителя посреди сбора */
  {
    сцены.B();
    const целый = P.collectLabelMarks(P.кадр(),
      { layers: { ...P.state.display.layers }, magnitudeLimit: P.state.display.magnitudeLimit },
      { fastPlay: false });
    must(целый.length > 10, 'живость: сбор марок пуст');
    let упало = false;
    try {
      P.collectLabelMarks(P.кадр(), { get layers(){ throw new Error('производитель упал'); } },
                          { fastPlay: false });
    } catch(e){ упало = /упал/.test(e.message); }
    must(упало, 'подмена не уронила сбор');
    const после = снять('B');
    must(строкой(после) === целB, 'после падения сбора кадр B изменился');
  }

  /* б) падение раскладки: измеритель отравлен после нескольких вызовов */
  {
    сцены.B();
    const марки = P.collectLabelMarks(P.кадр(),
      { layers: { ...P.state.display.layers }, magnitudeLimit: P.state.display.magnitudeLimit },
      { fastPlay: false });
    let n = 0;
    const ядовитый = (text, font) => {
      if (++n > 3) throw new Error('измеритель упал');
      return { width: text.length*10, height: parseFloat(font) };
    };
    let упало = false;
    try { P.layoutLabels(марки, P.кадр().viewport, P.currentLabelPolicy(), ядовитый); }
    catch(e){ упало = /упал/.test(e.message); }
    must(упало, 'отравленный измеритель не уронил раскладку');
    const после = снять('B');
    must(строкой(после) === целB, 'после падения раскладки кадр B изменился');
  }

  /* в) падение рисования: презентация не подменяется получастичной */
  {
    снять('A');
    const былаПрезентация = P.презентация();
    const былиЗоны = JSON.stringify(былаПрезентация.labelBoxes);
    const целыйId = былаПрезентация.id;
    const битый = { save(){}, restore(){}, measureText: () => ({ width: 40 }),
                    strokeText(){}, fillText(){ throw new Error('холст упал'); },
                    font: '', textAlign: '', lineWidth: 0, strokeStyle: '',
                    fillStyle: '', lineJoin: '' };
    сцены.B();
    const марки = P.collectLabelMarks(P.кадр(),
      { layers: { ...P.state.display.layers }, magnitudeLimit: P.state.display.magnitudeLimit },
      { fastPlay: false });
    let упало = false;
    try { P.renderLabelsFor(битый, марки, P.кадр().viewport,
                            P.currentLabelPolicy(), P.currentLabelPalette()); }
    catch(e){ упало = /упал/.test(e.message); }
    must(упало, 'битый холст не уронил рисование');
    must(P.презентация().id === целыйId, 'упавший кадр опубликовал презентацию');
    must(JSON.stringify(P.презентация().labelBoxes) === былиЗоны,
         'зоны упавшего кадра подменили показанные');
    const после = снять('B');
    must(строкой(после) === целB, 'после падения рисования кадр B изменился');
  }
  /* г) падение ЖИВОГО кадра: холст приложения отравлен на подписи.
     Проверяем не отдельную функцию, а весь путь презентации — публикация
     обязана произойти только после успеха. */
  {
    снять('A');
    const целыйId = P.презентация().id;
    const целыеЗоны = JSON.stringify(P.презентация().labelBoxes);
    /* яд на ОБВОДКЕ: её отдаёт только движок подписей, поэтому падение
       случается внутри рисования подписей, а не раньше — в слоях,
       которые рисуют свой текст заливкой (шкала, показания) */
    let подписей = 0;
    ядХолста = () => { if (++подписей > 3) throw new Error('холст упал на подписи'); };
    let упало = false;
    try { сцены.B(); P.draw(); } catch(e){ упало = /упал/.test(e.message); }
    ядХолста = null;
    must(упало, 'отравленный холст не уронил кадр');
    must(P.презентация().id === целыйId, 'упавший кадр опубликовал презентацию');
    must(JSON.stringify(P.презентация().labelBoxes) === целыеЗоны,
         'зоны упавшего кадра подменили показанные');
    const после = снять('B');
    must(строкой(после) === целB, 'после падения живого кадра B изменился');
  }
  console.log('  ok    L4: падение сбора, раскладки или рисования не течёт в следующий кадр');
}

/* 13. L4: зоны происходят из той же раскладки, что нарисована. */
{
  сцены.A();
  P.draw();
  const пр = P.презентация();
  const зоны = пр.labelBoxes;
  must(зоны.length > 10, 'живость: зон нет');
  /* отброшенные зон не создают: зон не больше, чем размещённых */
  P.labelDebug(true); P.draw(); const ст = P.labelDebug(true);
  must(P.презентация().labelBoxes.length <= ст.placed.length,
       'зон больше, чем размещённых подписей');
  must(P.презентация().labelBoxes.every(б => ст.placed.includes(б.text)),
       'опубликована зона подписи, которой нет среди размещённых');
  /* публикация — копия: правка опубликованного не достаёт до движка */
  const было = зоны[0].x;
  зоны[0].x = -12345;
  P.draw();
  must(P.презентация().labelBoxes[0].x !== -12345, 'опубликованные зоны — общий изменяемый массив');
  зоны[0].x = было;
  P.labelDebug(false);
  /* и поимённо: каждая зона — середина hitBox своей размещённой подписи
     и её же метрики. Пересчёт зоны из текста и шрифта этот сторож
     ловит, даже если картинка при этом не поменялась. */
  {
    сцены.A();
    const дисплей = { layers: { ...P.state.display.layers },
                      magnitudeLimit: P.state.display.magnitudeLimit };
    const марки = P.collectLabelMarks(P.кадр(), дисплей, { fastPlay: false });
    const тихийХолст = { save(){}, restore(){}, measureText: t => ({ width: t.length*7 }),
      strokeText(){}, fillText(){}, font: '', textAlign: '', lineWidth: 0,
      strokeStyle: '', fillStyle: '', lineJoin: '' };
    const рез = P.renderLabelsFor(тихийХолст, марки, P.кадр().viewport,
                                  P.currentLabelPolicy(), P.currentLabelPalette());
    const сОбъектом = рез.layout.placed.filter(п => п.entityId);
    must(сОбъектом.length > 5, 'живость: размещённых подписей с объектом мало');
    must(рез.labelBoxes.length === сОбъектом.length,
         `зон ${рез.labelBoxes.length} против ${сОбъектом.length} размещённых с объектом`);
    for (let i = 0; i < сОбъектом.length; i++){
      const п = сОбъектом[i], б = рез.labelBoxes[i];
      must(б.entityId === п.entityId, `зона ${i}: чужой объект ${б.entityId}`);
      must(б.x === (п.hitBox.x0 + п.hitBox.x1)/2 && б.y === (п.hitBox.y0 + п.hitBox.y1)/2,
           `зона ${б.text}: ${б.x},${б.y} не середина hitBox`);
      must(б.w === п.metrics.width && б.h === п.metrics.height,
           `зона ${б.text}: размеры не из метрик подписи`);
    }
  }
  console.log('  ok    L4: зоны — из нарисованной раскладки, копиями');
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nподписи: эталон снят');
if (fails) process.exit(1);
