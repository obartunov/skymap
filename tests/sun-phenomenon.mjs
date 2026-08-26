import fs from 'fs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","drawImage",
                 "clearRect","setLineDash","setTransform","scale"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1000,clientHeight:700,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=> id==='sky'?cvs:(els[id]||=mkEl(id)),
  createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[],
  documentElement:{clientWidth:1000,clientHeight:700}};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={state,cam,createEarthObserver,SUN_RISE_ALT_DEG,ОПИСАНИЯ,ОПИСАНИЯ_СПИСОК,ОПИСАНИЯ_ОТВЕРГНУТЫЕ,
        путиОписания,путиУзла,setPhenomenon,путиЯвления,EVENTS:window.EVENTS,solarLon};`;
new Function(src)();
const P=globalThis.__p;
let fails=0;
const must=(c,m)=>{ if(!c){ fails++; console.log('  ПРОВАЛ '+m); } };

/* ── Явление «Солнце за день»: договор PH2c ──────────────────────────
   Проверяется не «рисуется ли дуга», а то, что явление отвечает на
   любые сутки в любом месте: область определения — сутки наблюдателя,
   а видимость решает высота, а не особая ветка кода. */

const место = (шир, дол) => P.createEarthObserver({ latitudeDeg: шир, longitudeEastDeg: дол });
const пути  = (id, observer, d) => P.путиОписания(id, { observer, instant: d });
const дуга  = (observer, d) => пути("sun.day", observer, d)[0].trace;
const сутки = (observer, d) => дуга(observer, d).samples.map(s => s.parameter);

/* 1. Обычные сутки: концы дуги — сами границы, а не ближайшие отсчёты */
{
  const м = место(55.75, 37.6);
  const т = дуга(м, new Date(Date.UTC(2026,5,21,12)));
  must(т.segments.length === 1, `Москва 21 июня: сегментов ${т.segments.length}, ждали 1`);
  const с = т.segments[0].samples;
  /* Концы — сам ДОГОВОР ВОСХОДА, а не истинный нуль высоты. Прежде здесь
     стоял нуль, и «восход» внутри одного кадра значил две разные вещи:
     дуга кончалась раньше, чем кончался светлый день. Порог один на всё
     дерево (SUN_RISE_ALT_DEG), и сверяемся с ним, а не с числом. */
  must(Math.abs(с[0].position.altitude - P.SUN_RISE_ALT_DEG) < 0.01 &&
       Math.abs(с[с.length-1].position.altitude - P.SUN_RISE_ALT_DEG) < 0.01,
       `концы дуги не на пороге восхода: ${с[0].position.altitude.toFixed(3)}° и ${с[с.length-1].position.altitude.toFixed(3)}°`);
  const верх = Math.max(...с.map(t => t.position.altitude));
  must(Math.abs(верх - 57.7) < 0.3, `кульминация ${верх.toFixed(1)}°, ждали 57.7°`);
  console.log(`  Москва, 21 июня: ${с.length} видимых точек, вершина ${верх.toFixed(1)}°`);
}

/* 2. PH2c1. Полярная НОЧЬ: область определения — полные сутки, все
   выборки скрыты, видимых сегментов ноль. Пустая область запрещена:
   явление в эти сутки существует, просто целиком под горизонтом. */
{
  const м = место(78.2, 15.6);                       // Шпицберген
  const зн = сутки(м, new Date(Date.UTC(2026,0,15,12)));
  const т  = дуга(м, new Date(Date.UTC(2026,0,15,12)));
  must(зн.length > 0, 'полярная ночь дала пустую область определения');
  must(т.samples.length === зн.length,
       `выборок в траектории ${т.samples.length}, значений ${зн.length}`);
  must(т.samples.every(s => s.status === 'hidden'),
       'в полярную ночь есть невидимые не-скрытые выборки');
  must(т.segments.length === 0, `полярная ночь дала ${т.segments.length} сегмент(ов)`);
  const мин = Math.min(...т.samples.map(s => s.position.altitude));
  const макс = Math.max(...т.samples.map(s => s.position.altitude));
  must(макс < 0, `в полярную ночь Солнце поднялось до ${макс.toFixed(1)}°`);
  /* Сутки покрыты целиком, а не куском: от местной полуночи до местной
     полуночи, с шагом выборки. */
  must(зн[зн.length-1] - зн[0] === 86400000,
       `сутки покрыты на ${((зн[зн.length-1]-зн[0])/3600000).toFixed(1)} ч`);
  console.log(`  Шпицберген, 15 января: ${т.samples.length} выборок, 0 дуг, `
            + `высоты от ${мин.toFixed(1)}° до ${макс.toFixed(1)}°`);
}

/* 3. Полярный ДЕНЬ: те же полные сутки, но всё видно — одна дуга.
   Ветки «полярный день» и «полярная ночь» в коде одна и та же. */
{
  const м = место(78.2, 15.6);
  const т = дуга(м, new Date(Date.UTC(2026,5,21,12)));
  must(т.segments.length === 1, `полярный день дал ${т.segments.length} сегмент(ов)`);
  must(т.segments[0].samples.length === т.samples.length,
       'в полярный день часть выборок оказалась скрытой');
  const мин = Math.min(...т.samples.map(s => s.position.altitude));
  must(мин > 0, `в полярный день Солнце опустилось до ${мин.toFixed(1)}°`);
  console.log(`  Шпицберген, 21 июня: одна дуга целиком, ниже всего ${мин.toFixed(1)}°`);
}

/* 4. Сторож: суточная область в толкователе не разведена особыми ветками
   по явлению и не знает ни Солнца, ни полюса — она одна на все тела. */
{
  const тело = (blocks[0] + blocks[1]);
  const н = тело.indexOf('if (вид === "local-day")');
  must(н > 0, 'суточной области в толкователе нет');
  const кусок = тело.slice(н, тело.indexOf('if (вид === "local-year-days"', н));
  must(кусок.split('\n').length > 15, 'срез суточной области подозрительно короток');
  for (const запрет of ['sun', 'Солнц', 'polar', 'analemma', 'sun.day', 'if (оп.id'])
    must(!кусок.includes(запрет), `в суточной области появилось «${запрет}»`);
  console.log(`  суточная область: ${кусок.split('\n').length} строк, ни тела, ни полюса`);
}

/* ── Явление «Аналемма»: третий потребитель того же механизма ─────────
   Проверяется не «похоже ли на восьмёрку», а то, по какому времени она
   снята, что в ней все сутки года, и что видимость рвётся общим кодом. */
const восьмёрка = (observer, d) => пути("sun.analemma", observer, d)[0].trace;

/* 1. Год снимков: 365 обычных суток и 366 високосных, шаг ровно в
   средние солнечные сутки, и все снимки в один и тот же ЧАС МЕСТНОГО
   среднего солнечного времени — не UTC и не гражданского. */
{
  const м = место(55.75, 37.6);
  const зн = восьмёрка(м, new Date(Date.UTC(2026,6,1))).samples.map(s => s.parameter);
  const вис = восьмёрка(м, new Date(Date.UTC(2028,6,1))).samples.map(s => s.parameter);
  must(зн.length === 365, `2026: снимков ${зн.length}, ждали 365`);
  must(вис.length === 366, `2028 високосный: снимков ${вис.length}, ждали 366`);
  const шаги = new Set(зн.slice(1).map((t,i) => t - зн[i]));
  must(шаги.size === 1 && шаги.has(86400000),
       `шаг не равен средним солнечным суткам: ${[...шаги].join()}`);
  /* час местного среднего времени один и тот же у всех снимков */
  const сдвиг = (37.6/360)*86400000;
  const часы = new Set(зн.map(t => (t + сдвиг) % 86400000));
  must(часы.size === 1 && [...часы][0] === 12*3600000,
       `снимки не в местный средний полдень: ${[...часы].slice(0,3).join()}`);
  /* и это НЕ полдень UTC: на долготе Москвы они разъезжаются */
  must(new Date(зн[0]).getUTCHours() !== 12, 'снимки совпали с полднем UTC — время взято не местное');
  console.log(`  снимки: 365 и 366 в високосный, шаг ровно сутки, все в местный полдень`);
}

/* 2. Москва: одна видимая восьмёрка, размах по высоте — размах склонений
   Солнца, около 47°. */
{
  const т = восьмёрка(место(55.75, 37.6), new Date(Date.UTC(2026,6,1)));
  must(т.segments.length === 1, `в Москве восьмёрка порвана на ${т.segments.length} кусков`);
  must(т.samples.length === 365, `выборок ${т.samples.length}`);
  const высоты = т.samples.map(s => s.position.altitude);
  const размах = Math.max(...высоты) - Math.min(...высоты);
  must(Math.abs(размах - 46.9) < 1, `размах восьмёрки ${размах.toFixed(1)}°, ждали около 47°`);
  /* восьмёрка — не дуга: азимут ходит туда и обратно, значит петля есть */
  const аз = т.samples.map(s => s.position.azimuth);
  const развороты = аз.slice(1).map((a,i) => Math.sign(a - аз[i]))
                      .filter((з,i,м) => i && з && з !== м[i-1]).length;
  must(развороты >= 2, `азимут ни разу не развернулся (${развороты}) — это не петля`);

  /* Восьмёрка доказывается не формой подписи, а топологией: у неё есть
     САМОПЕРЕСЕЧЕНИЕ, и ровно одно. Считаем его в смысловых координатах
     (азимут, высота), а не на экране: камера в это утверждение входить
     не должна. Азимут разворачиваем вокруг юга — иначе шов 0/360 сам по
     себе выглядел бы как пересечение. */
  const δаз = т.samples.map(s => { let a = s.position.azimuth - 180;
                                   while (a > 180) a -= 360;
                                   while (a < -180) a += 360; return a; });
  const точки = δаз.map((a, i) => [a, высоты[i]]);
  const пересечение = (p1, p2, p3, p4) => {
    const d = (p2[0]-p1[0])*(p4[1]-p3[1]) - (p2[1]-p1[1])*(p4[0]-p3[0]);
    if (Math.abs(d) < 1e-12) return null;                 // параллельны
    const t = ((p3[0]-p1[0])*(p4[1]-p3[1]) - (p3[1]-p1[1])*(p4[0]-p3[0]))/d;
    const u = ((p3[0]-p1[0])*(p2[1]-p1[1]) - (p3[1]-p1[1])*(p2[0]-p1[0]))/d;
    /* собственное пересечение: не в концах звеньев, иначе общая вершина
       соседних звеньев считалась бы пересечением */
    const ε = 1e-6;
    if (t <= ε || t >= 1-ε || u <= ε || u >= 1-ε) return null;
    return [p1[0] + t*(p2[0]-p1[0]), p1[1] + t*(p2[1]-p1[1])];
  };
  const узлы = [];
  for (let i = 0; i + 1 < точки.length; i++)
    for (let j = i + 2; j + 1 < точки.length; j++){        // |i−j| > 1
      const у = пересечение(точки[i], точки[i+1], точки[j], точки[j+1]);
      if (у) узлы.push({ i, j, у });
    }
  must(узлы.length === 1,
       `самопересечений ${узлы.length}, ждали ровно одно: ${узлы.map(у => `${у.i}×${у.j}`).join(", ")}`);
  if (узлы.length === 1){
    const { i, j, у } = узлы[0];
    /* узел настоящий: звенья далеко друг от друга по времени, и он не
       жмётся к концам года, где точность выборки сама по себе шатка */
    must(j - i > 30, `узел между соседними по времени звеньями ${i} и ${j}`);
    must(i > 5 && j < точки.length - 6, `узел у самого края года: ${i}×${j}`);
    console.log(`  Москва: узел восьмёрки между снимками ${i} и ${j}, `
              + `азимут ${(у[0] + 180).toFixed(1)}°, высота ${у[1].toFixed(1)}°`);
  }
  console.log(`  Москва: одна восьмёрка, размах ${размах.toFixed(1)}°, ${развороты} разворотов по азимуту`);
}

/* 3. Высокая широта: часть восьмёрки уходит под горизонт. Выборки НЕ
   пропадают, а становятся скрытыми, и рвёт её общий buildTrace. */
{
  const т = восьмёрка(место(78.2, 15.6), new Date(Date.UTC(2026,6,1)));
  const скрытых = т.samples.filter(s => s.status === 'hidden').length;
  must(т.samples.length === 365, `на Шпицбергене выборок ${т.samples.length}`);
  must(скрытых > 0, 'на 78° широты вся восьмёрка оказалась над горизонтом');
  must(т.segments.length >= 1, 'восьмёрка не дала ни одного видимого куска');
  const видимых = т.segments.reduce((n, с) => n + с.samples.length, 0);
  must(видимых + скрытых === 365, `видимых ${видимых} + скрытых ${скрытых} ≠ 365`);
  must(т.samples.filter(s => s.status === 'hidden').every(s => s.reason === 'below-horizon'),
       'скрытые выборки без причины');
  console.log(`  Шпицберген: ${скрытых} снимков под горизонтом, ${т.segments.length} видимых кусков`);
}

/* 4. Кэш толкователя: тот же вход — тот же ответ без пересчёта; смена
   наблюдателя A→B→A не отдаёт чужую восьмёрку; камера в ключ не входит;
   смена смыслового входа (сутки, год, место) ответ обесценивает. */
{
  const A = место(55.75, 37.6), B = место(-33.9, 151.2);
  const d = new Date(Date.UTC(2026,6,1));
  const кадр = (id, observer, инст) => P.путиОписания(id, { observer, instant: инст || d });
  const a1 = кадр("sun.analemma", A);
  must(кадр("sun.analemma", A) === a1, 'кэш пересчитал при том же входе');
  P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 90;
  must(кадр("sun.analemma", A) === a1, 'смена камеры пересчитала астрономию');
  const b1 = кадр("sun.analemma", B);
  must(b1 !== a1, 'другому наблюдателю отдана прежняя восьмёрка');
  must(Math.abs(b1[0].trace.samples[0].position.altitude
              - a1[0].trace.samples[0].position.altitude) > 1,
       'у Москвы и Сиднея вышла одинаковая высота — ключ не различает место');
  const a2 = кадр("sun.analemma", A);
  must(a2 !== a1, 'A→B→A: место вытеснено, но кэш отдал старый объект');
  must(JSON.stringify(a2[0].trace.samples[0]) === JSON.stringify(a1[0].trace.samples[0]),
       'A→B→A: вернулись к прежнему месту, а восьмёрка другая');
  /* зерно времени у каждого явления своё: суточному важны сутки, годовому год */
  const день1 = кадр("sun.day", A);
  const день2 = кадр("sun.day", A, new Date(d.getTime() + 86400000));
  must(день2 !== день1 && день2[0].trace.samples[0].parameter !== день1[0].trace.samples[0].parameter,
       'смена суток не обесценила суточную дугу');
  const год2 = кадр("sun.analemma", A, new Date(Date.UTC(2027,6,1)));
  must(год2[0].trace.samples[0].parameter !== a2[0].trace.samples[0].parameter,
       'смена года не обесценила восьмёрку');
  /* два разных описания не делят одно место в кэше */
  const пара = кадр("sun-moon.same-day", A);
  must(пара.length === 2 && кадр("sun.day", A).length === 1,
       'два описания перепутались в общем кэше');
  console.log(`  кэш: тот же вход — тот же объект, A→B→A честно, `
            + `сутки и год различаются, камера в ключ не входит`);
}

/* 5. Местный год: на ±170° восьмёрка принадлежит местному году. */
{
  const восток = место(64, 170), запад = место(64, -170);
  const миг = new Date(Date.UTC(2026,11,31,21,0));
  const первый = (observer, d) => пути("sun.analemma", observer, d)[0].trace.samples[0].parameter;
  must(new Date(первый(восток, миг)).getUTCFullYear() === 2026 ||
       new Date(первый(восток, миг) + сдвигЧасов(170)).getUTCFullYear() === 2027,
       'восток: год восьмёрки не местный');
  const δ = (первый(восток, миг) - первый(запад, миг))/86400000;
  must(Math.abs(δ) > 300, `восьмёрки двух сторон линии даты из одного года (${δ.toFixed(0)} сут)`);
  console.log(`  ±170°: восьмёрки разных местных лет, начала врозь на ${Math.abs(δ).toFixed(0)} сут`);
}
function сдвигЧасов(дол){ return (дол/360)*86400000; }

/* ── PH2c3: один общий канал предъявления ────────────────────────────
   Канал принимает массив {trace, styleRole} и ничего больше. Имена
   явлений знает реестр; ни слой, ни renderCanvas, ни список слоёв. */
{
  const м = место(55.75, 37.6), миг = new Date(Date.UTC(2026,5,21,12));
  P.setPhenomenon(null);
  must(P.путиЯвления(м, миг).length === 0, 'без явления канал что-то отдаёт');
  P.setPhenomenon('sun-today');
  const день = P.путиЯвления(м, миг);
  must(день.length === 1, `«Солнце за день» дало ${день.length} путей, ждали 1`);
  P.setPhenomenon('sun-seasons');
  const год = P.путиЯвления(м, миг);
  must(год.length === 4, `«Солнце за год» дало ${год.length} путей, ждали 4`);
  P.setPhenomenon('sun-analemma');
  const восьмёрка = P.путиЯвления(м, миг);
  must(восьмёрка.length === 1, `аналемма дала ${восьмёрка.length} путей, ждали 1`);
  const форма = п => п.trace && Array.isArray(п.trace.segments) && typeof п.styleRole === 'string'
                     && Object.keys(п).length === 2;
  must([...день, ...год, ...восьмёрка].every(форма), 'в канале едет не {trace, styleRole}');
  must(new Set(год.map(п => п.styleRole)).size === 3,
       'у четвёрки не три роли — равноденственные пути обязаны делить одну');
  P.setPhenomenon('такого-нет');
  must(P.путиЯвления(м, миг).length === 0, 'незнакомое имя не погасило канал');
  P.setPhenomenon(null);
  console.log(`  канал: 0 / 1 / 4 путей, роли ${[...new Set(год.map(п => п.styleRole))].join(", ")}`);
}

/* Рецепты называют явление словом, а не ключом слоя; каждое такое слово
   описано в реестре. */
{
  const рецепты = (P.EVENTS || []).filter(e => e.set && e.set.phenomenon);
  /* Число не прибито: рецептов с явлением ровно столько, сколько их в
     данных, и каждое названное слово обязано быть описано. Прибитое число
     ловило бы не ошибку, а рост библиотеки. */
  must(рецепты.length >= 3, `рецептов с явлением ${рецепты.length}`);
  for (const р of рецепты){
    must(P.ОПИСАНИЯ.has(р.set.phenomenon), `рецепт «${р.id}» зовёт неописанное «${р.set.phenomenon}»`);
    must(!/solar|seasons/.test(Object.keys(р.set.layers || {}).join()),
         `рецепт «${р.id}» всё ещё включает явление ключом слоя`);
  }
  console.log(`  рецепты зовут явления по имени: ${рецепты.map(р => р.set.phenomenon).join(", ")}`);
}

/* Сторожа: ни слоя solar/seasons, ни отдельных рисующих функций, а сам
   слой предъявления не знает ни одного явления по имени. */
{
  const тело = blocks[0] + blocks[1];
  for (const запрет of ['drawSunDayLayer', 'drawSunSeasonsLayer',
                        'layers.solar', 'layers.seasons', '"solar"', '"seasons"'])
    must(!тело.includes(запрет), `в сборке остался провод «${запрет}»`);
  const н = тело.indexOf('function drawPhenomenonLayer');
  must(н > 0, 'общего слоя предъявления нет');
  let i = тело.indexOf('{', тело.indexOf(')', н)), ур = 0, j = i;
  while (j < тело.length){
    if (тело[j] === '{') ур++;
    else if (тело[j] === '}'){ ур--; if (!ур) break; }
    j++;
  }
  const телоФ = тело.slice(н, j+1);
  must(телоФ.split('\n').length > 5, 'срез тела слоя подозрительно короток');
  for (const запрет of ['sun', 'СОЛНЦЕ', 'seasons', 'today', 'solarLon', 'if (display'])
    must(!телоФ.includes(запрет), `слой предъявления узнал про «${запрет}»`);
  /* renderCanvas зовёт слой один раз и тоже без имён */
  const р = тело.slice(тело.indexOf('function renderCanvas'));
  const зовы = (р.match(/drawPhenomenonLayer\(/g) || []).length;
  must(зовы === 1, `renderCanvas зовёт слой явления ${зовы} раз(а)`);
  console.log(`  слой предъявления: ${телоФ.split('\n').length} строк, ни одного имени явления`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nявление «Солнце за день»: сходится');
if (fails) process.exit(1);
