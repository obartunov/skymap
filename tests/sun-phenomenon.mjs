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
                 "clearRect","setLineDash"])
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
src+=`\nglobalThis.__p={state,cam,СОЛНЦЕ_ЗА_ДЕНЬ,СОЛНЦЕ_ЗА_ГОД,АНАЛЕММА,значенияСолнечногоДня,значенияАналеммы,
        траекторияЯвления,траекторияКадра,солнечныеПутиГода,солнечныеПутиКадра,местныйГод,ЯВЛЕНИЯ,setPhenomenon,
        путиЯвления,EVENTS:window.EVENTS,createEarthObserver,solarLon};`;
new Function(src)();
const P=globalThis.__p;
let fails=0;
const must=(c,m)=>{ if(!c){ fails++; console.log('  ПРОВАЛ '+m); } };

/* ── Явление «Солнце за день»: договор PH2c ──────────────────────────
   Проверяется не «рисуется ли дуга», а то, что явление отвечает на
   любые сутки в любом месте: область определения — сутки наблюдателя,
   а видимость решает высота, а не особая ветка кода. */

const место = (шир, дол) => P.createEarthObserver({ latitudeDeg: шир, longitudeEastDeg: дол });
const сутки = (observer, d) => P.значенияСолнечногоДня(observer, d, P.СОЛНЦЕ_ЗА_ДЕНЬ);
const дуга  = (observer, d) => P.траекторияЯвления(P.СОЛНЦЕ_ЗА_ДЕНЬ, { observer, instant: d });

/* 1. Обычные сутки: концы дуги — сами границы, а не ближайшие отсчёты */
{
  const м = место(55.75, 37.6);
  const т = дуга(м, new Date(Date.UTC(2026,5,21,12)));
  must(т.segments.length === 1, `Москва 21 июня: сегментов ${т.segments.length}, ждали 1`);
  const с = т.segments[0].samples;
  must(Math.abs(с[0].position.altitude) < 0.01 &&
       Math.abs(с[с.length-1].position.altitude) < 0.01,
       `концы дуги не на горизонте: ${с[0].position.altitude.toFixed(3)}° и ${с[с.length-1].position.altitude.toFixed(3)}°`);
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

/* 4. Сторож живости: полярный день и полярная ночь не разведены особыми
   ветками. В теле выборки нет ни слова про полюс, ни возврата пустоты. */
{
  const тело = (blocks[0] + blocks[1]);
  const н = тело.indexOf('function значенияСолнечногоДня');
  let i = тело.indexOf('{', тело.indexOf(')', н)), ур = 0, j = i;
  while (j < тело.length){
    if (тело[j] === '{') ур++;
    else if (тело[j] === '}'){ ур--; if (!ур) break; }
    j++;
  }
  const телоФ = тело.slice(н, j+1);
  must(телоФ.split('\n').length > 10, 'срез тела выборки подозрительно короток');
  must(!/return\s*\[\s*\]/.test(телоФ), 'выборка суток всё ещё умеет вернуть пустую область');
  for (const запрет of ['polar', 'полярн', '43200000'])
    must(!телоФ.includes(запрет), `в выборке суток появилось «${запрет}»`);
  console.log(`  выборка суток: ${телоФ.split('\n').length} строк, без ветки про полюс`);
}

/* ── PH2c2: год — наблюдателя, а не Гринвича ─────────────────────────
   Злой случай: долготы ±170° около нового года по UTC. Там местные сутки
   разъезжаются с гринвичскими почти на половину суток, и голый UTC-год
   отдал бы четвёрку дуг от чужого года — а кэш держал бы её и дальше. */
{
  const восток = место(64, 170), запад = место(64, -170);
  /* 31 декабря 21:00 UTC: на востоке уже 8 утра 1 января, на западе ещё
     9 утра 31 декабря. Один и тот же миг — разные годы. */
  const миг = new Date(Date.UTC(2026,11,31,21,0));
  must(P.местныйГод(восток, миг) === 2027, `на +170° местный год ${P.местныйГод(восток, миг)}, ждали 2027`);
  must(P.местныйГод(запад,  миг) === 2026, `на −170° местный год ${P.местныйГод(запад,  миг)}, ждали 2026`);

  const лето = (observer, d) => {
    const пути = P.солнечныеПутиГода(P.СОЛНЦЕ_ЗА_ГОД, { observer, instant: d });
    const п = пути.find(x => x.value.styleRole === 'summer-path').value.trace;
    return п.samples[0].parameter;                       // миг первой выборки дуги
  };
  const летоВосток = лето(восток, миг);
  must(летоВосток === лето(восток, new Date(Date.UTC(2027,6,1))),
       'на +170° в новогоднюю ночь четвёрка не совпала с четвёркой того же 2027 года');
  must(летоВосток !== лето(восток, new Date(Date.UTC(2026,6,1))),
       'на +170° в новогоднюю ночь отдана четвёрка прошлого, 2026 года');
  const летоЗапад = лето(запад, миг);
  must(летоЗапад === лето(запад, new Date(Date.UTC(2026,6,1))),
       'на −170° отдана четвёрка не 2026 года');
  const δ = (летоВосток - летоЗапад)/86400000;
  must(Math.abs(δ) > 300, `на разных сторонах даты солнцестояния разошлись всего на ${δ.toFixed(1)} сут`);
  console.log(`  ±170° в новогоднюю ночь по UTC: годы 2027 и 2026, `
            + `солнцестояния врозь на ${Math.abs(δ).toFixed(0)} сут`);

  /* Кэш живёт по тому же местному году: пересечение местной полуночи
     1 января обязано его сбросить. */
  /* На +170° местная полночь 1 января приходится на 31 декабря 12:40
     UTC — вот её и пересекаем. */
  const до    = new Date(Date.UTC(2026,11,31,10,0));      // местные 21:20 31 декабря
  const после = new Date(Date.UTC(2026,11,31,14,0));      // местные 01:20 1 января
  const четвёрка = (d) => P.солнечныеПутиКадра(P.СОЛНЦЕ_ЗА_ГОД, { observer: восток, instant: d })
                            .find(x => x.styleRole === 'summer-path').trace.samples[0].parameter;
  const a = четвёрка(до), b = четвёрка(после);
  must(a !== b, 'кэш отдал прежнюю четвёрку после наступления местного нового года');
  console.log(`  кэш сброшен на местной полуночи 1 января, а не на гринвичской`);
}

/* Сроки четвёрки — настоящие равноденствия и солнцестояния, а не просто
   «четыре разных дня»: год местный, но даты обязаны сойтись с календарём,
   иначе обёртка долготы вокруг 0/360 могла бы поймать чужое пересечение. */
{
  const м = место(55.75, 37.6);
  const пути = P.солнечныеПутиГода(P.СОЛНЦЕ_ЗА_ГОД, { observer: м, instant: new Date(Date.UTC(2026,6,1)) });
  const ждём = { spring: "2026-03-20", summer: "2026-06-21",
                 autumn: "2026-09-23", winter: "2026-12-21" };
  const вышло = [];
  пути.forEach((п, i) => {
    const ключ = P.СОЛНЦЕ_ЗА_ГОД.даты[i].ключ;
    const t = new Date(п.value.trace.samples[0].parameter);
    const день = t.toISOString().slice(0,10);
    must(день === ждём[ключ], `${ключ}: ${день}, ждали ${ждём[ключ]}`);
    /* и долгота Солнца в этот миг та самая, с точностью суточного хода */
    let δ = P.solarLon(t) - P.СОЛНЦЕ_ЗА_ГОД.даты[i].solarLongitudeDeg;
    while (δ > 180) δ -= 360;
    while (δ < -180) δ += 360;
    must(Math.abs(δ) < 1.1, `${ключ}: долгота Солнца разошлась на ${δ.toFixed(2)}°`);
    вышло.push(`${ключ} ${день}`);
  });
  console.log(`  сроки 2026: ${вышло.join(", ")}`);
}

/* ── Явление «Аналемма»: третий потребитель того же механизма ─────────
   Проверяется не «похоже ли на восьмёрку», а то, по какому времени она
   снята, что в ней все сутки года, и что видимость рвётся общим кодом. */
const восьмёрка = (observer, d) => P.траекторияЯвления(P.АНАЛЕММА, { observer, instant: d });

/* 1. Год снимков: 365 обычных суток и 366 високосных, шаг ровно в
   средние солнечные сутки, и все снимки в один и тот же ЧАС МЕСТНОГО
   среднего солнечного времени — не UTC и не гражданского. */
{
  const м = место(55.75, 37.6);
  const зн = P.значенияАналеммы(м, new Date(Date.UTC(2026,6,1)), P.АНАЛЕММА);
  const вис = P.значенияАналеммы(м, new Date(Date.UTC(2028,6,1)), P.АНАЛЕММА);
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

/* 4. Кэш: тот же вход — тот же ответ без пересчёта; смена наблюдателя
   A→B→A не отдаёт чужую восьмёрку; камера в ключе не участвует; смена
   семантического входа кэш обесценивает. */
{
  const A = место(55.75, 37.6), B = место(-33.9, 151.2);
  const d = new Date(Date.UTC(2026,6,1));
  const кадр = (observer, оп) => P.траекторияКадра(оп || P.АНАЛЕММА, { observer, instant: d });
  const a1 = кадр(A);
  must(кадр(A) === a1, 'кэш пересчитал при том же входе');
  /* камера не входит в ключ: движение мыши не должно ронять кэш */
  P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 90;
  must(кадр(A) === a1, 'смена камеры пересчитала астрономию');
  const b1 = кадр(B);
  must(b1 !== a1, 'другому наблюдателю отдана прежняя восьмёрка');
  must(Math.abs(b1.samples[0].position.altitude - a1.samples[0].position.altitude) > 1,
       'у Москвы и Сиднея вышла одинаковая высота — ключ не различает место');
  const a2 = кадр(A);
  must(a2 !== a1, 'A→B→A: место вытеснено, но кэш отдал старый объект');
  must(JSON.stringify(a2.samples[0]) === JSON.stringify(a1.samples[0]),
       'A→B→A: вернулись к прежнему месту, а восьмёрка другая');
  /* семантический вход изменился — прежний ответ негоден */
  const другойЧас = { ...P.АНАЛЕММА, hourLocalMean: 9 };
  const c1 = кадр(A, другойЧас);
  must(c1 !== a2 && JSON.stringify(c1.samples[0]) !== JSON.stringify(a2.samples[0]),
       'смена часа снимка не обесценила кэш');
  /* и уровень горизонта — та самая дыра, что была в прежнем ключе */
  const другойУровень = { ...P.СОЛНЦЕ_ЗА_ДЕНЬ, horizonLevelDeg: -6 };
  const обычный = P.траекторияКадра(P.СОЛНЦЕ_ЗА_ДЕНЬ, { observer: A, instant: d });
  const сумерки = P.траекторияКадра(другойУровень, { observer: A, instant: d });
  must(сумерки !== обычный && сумерки.samples.length !== обычный.samples.length,
       'уровень горизонта не входит в ключ — отдана чужая дуга');
  /* Личность описания — тоже часть ключа. Два разных описания с ОДИНАКОВОЙ
     строкой ключа не должны видеть ответы друг друга: иначе общий кэш
     стал бы местом, где явления молча меняются траекториями. */
  const ключОдин = () => "тот-же-ключ";
  const поддельное = (id, шаг) => ({
    id, ключ: ключОдин,
    значения: () => [0, шаг],
    положение: () => (v) => ({ alt: v, az: 0 }),
    описатель: () => (s) => ({ position: { altitude: s.value.alt, azimuth: 0 },
                               status: "visible", reason: null }),
  });
  const п1 = P.траекторияКадра(поддельное("подделка-1", 10), { observer: A, instant: d });
  const п2 = P.траекторияКадра(поддельное("подделка-2", 20), { observer: A, instant: d });
  must(п1.samples[1].position.altitude === 10 && п2.samples[1].position.altitude === 20,
       'два описания с одним ключом получили чужие траектории — в ключе нет личности описания');
  console.log(`  кэш: тот же вход — тот же объект, A→B→A честно пересчитан, `
            + `час, уровень горизонта и личность описания ключ различает`);
}

/* 5. Местный год: на ±170° восьмёрка принадлежит местному году. */
{
  const восток = место(64, 170), запад = место(64, -170);
  const миг = new Date(Date.UTC(2026,11,31,21,0));
  const первый = (observer, d) => P.траекторияЯвления(P.АНАЛЕММА, { observer, instant: d })
                                    .samples[0].parameter;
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
  must(рецепты.length === 3, `рецептов с явлением ${рецепты.length}, ждали 3`);
  for (const р of рецепты){
    must(!!P.ЯВЛЕНИЯ[р.set.phenomenon], `рецепт «${р.id}» зовёт неописанное «${р.set.phenomenon}»`);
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
