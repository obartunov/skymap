import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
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
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","drawImage"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1000,clientHeight:700,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,sampleValues,buildTrace,tracePolys,horizontalPolyTransform,drawPolysWith,deriveSkyContext,horizontalIn,createEarthObserver,sunSeen,moonSeen,moonTopo,computeObserverFrame,rebuildFrame,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* P1e: композиция. Ни одной новой production-функции — четыре сезонные
   дуги и аналемма собираются из того, что уже есть: sampleValues,
   buildTrace, tracePolys и существующая астрономия. Всё, что ниже, —
   местные помощники СТЕНДА: производственное дерево не должно знать
   слов «сезон» и «аналемма». */

const наблюдатель = (lat, lon) => P.createEarthObserver({ latitudeDeg: lat,
                                                          longitudeEastDeg: lon });
const солнцеВ = (обс, миг) => {
  const ctx = P.deriveSkyContext(миг, обс);
  const с = P.sunSeen(P.julianDay(миг), обс);
  return P.horizontalIn(ctx, с.ra, с.dec, true);
};
const лунаВ = (обс, миг) => {
  const ctx = P.deriveSkyContext(миг, обс);
  const л = P.moonTopo(P.moonSeen(P.julianDay(миг), обс),
                       P.computeObserverFrame(обс, миг));
  return P.horizontalIn(ctx, л.ra, л.dec, true);
};
/* видимость — семантическое условие, а не «всегда видно» */
const надГоризонтом = (s) => ({
  position: { altitude: s.value.alt, azimuth: s.value.az },
  status: s.value.alt >= 0 ? 'visible' : 'hidden',
  reason: s.value.alt >= 0 ? null : 'below-horizon' });
/* домен строится СНАРУЖИ: генератора значений в движке нет */
const мгновенияСуток = (дата, шагМин) => {
  const из0 = Date.UTC(дата[0], дата[1], дата[2]);
  const out = [];
  for (let м = 0; м <= 24*60; м += шагМин) out.push(new Date(из0 + м*60000));
  return out;
};
/* СУТОЧНАЯ ДУГА = выборка + траектория. Никакой производственной
   функции с именем явления. */
const суточнаяДуга = (обс, дата) => P.buildTrace(
  P.sampleValues(мгновенияСуток(дата, 10), миг => солнцеВ(обс, миг)), надГоризонтом);

/* ── sweep: это просто внешняя выборка, дающая внутренние траектории ── */
{
  const обс = наблюдатель(55.75, 37.6);
  const даты = [[2026, 11, 21], [2026, 2, 20], [2026, 5, 21], [2026, 8, 23]];
  const имена = ['зима', 'весна', 'лето', 'осень'];
  const сезоны = P.sampleValues(даты, дата => суточнаяДуга(обс, дата));
  must(сезоны.length === 4, `внешних выборок ${сезоны.length}`);
  must(сезоны.every(с => с.value.samples.length === 145 && с.value.segments.length <= 1),
       'внутренняя траектория не построилась');
  const макс = (т) => т.samples.reduce((a,b) =>
    b.position.altitude > a.position.altitude ? b : a).position.altitude;
  const длина = (т) => т.segments.length ? т.segments[0].samples.length : 0;
  const по = {}; сезоны.forEach((с, i) => (по[имена[i]] = с.value));
  must(макс(по.лето) > макс(по.зима) + 40,
       `летняя вершина ${макс(по.лето).toFixed(1)}° против зимней ${макс(по.зима).toFixed(1)}°`);
  must(длина(по.лето) > длина(по.зима) + 50,
       `видимых точек летом ${длина(по.лето)}, зимой ${длина(по.зима)}`);
  must(Math.abs(макс(по.весна) - макс(по.осень)) < 1,
       `равноденственные вершины разошлись: ${макс(по.весна).toFixed(2)}° и `
       + `${макс(по.осень).toFixed(2)}°`);
  /* порядок внешней выборки — входной, и он ни на что больше не влияет */
  const наоборот = P.sampleValues(даты.slice().reverse(), д => суточнаяДуга(обс, д));
  must(наоборот[0].value.samples.length === 145 &&
       Math.abs(макс(наоборот[3].value) - макс(по.зима)) < 1e-9,
       'перестановка дат изменила сами траектории, а не только их порядок');
  /* соседи независимы: правка одной не трогает другую */
  const снимок = JSON.stringify(сезоны[2].value.samples[0]);
  сезоны[0].value.samples[0].status = 'invalid';
  must(JSON.stringify(сезоны[2].value.samples[0]) === снимок,
       'траектории делят общий изменяемый буфер');
  console.log(`  четыре дуги: вершины ${имена.map((н,i) =>
    н + ' ' + макс(сезоны[i].value).toFixed(1) + '°').join(', ')}`);
  console.log(`  видимых точек: ${имена.map((н,i) =>
    н + ' ' + длина(сезоны[i].value)).join(', ')}`);
}

/* ── locus: аналемма теми же кирпичами ──
   Временная шкала названа явно: местный СРЕДНИЙ СОЛНЕЧНЫЙ полдень по
   долготе наблюдателя — та же шкала, что у суток в deriveSolarDay.
   Гражданское время с переводом стрелок разорвало бы восьмёрку. */
{
  const обс = наблюдатель(55.75, 37.6);
  const местныйПолдень = (день) => {
    const сдвиг = (обс.longitudeEastDeg/360)*86400000;
    return new Date(Date.UTC(2026, 0, 1) + день*86400000 + 12*3600000 - сдвиг);
  };
  const дни = [];
  for (let д = 0; д < 365; д += 5) дни.push(д);
  const аналемма = P.buildTrace(
    P.sampleValues(дни, д => солнцеВ(обс, местныйПолдень(д))), надГоризонтом);
  must(аналемма.samples.length === дни.length, `точек ${аналемма.samples.length}`);
  must(аналемма.segments.length === 1,
       `аналемма распалась на ${аналемма.segments.length} частей — в Москве в полдень `
       + `Солнце над горизонтом весь год`);
  const выс = аналемма.samples.map(s => s.position.altitude);
  const аз = аналемма.samples.map(s => s.position.azimuth);
  const размах = Math.max(...выс) - Math.min(...выс);
  const ширина = Math.max(...аз) - Math.min(...аз);
  must(Math.abs(размах - 2*23.44) < 1.5,
       `размах высот ${размах.toFixed(1)}° — ждали примерно 47°`);
  must(ширина > 3 && ширина < 12,
       `ширина восьмёрки ${ширина.toFixed(1)}° — это уравнение времени, ждали единицы градусов`);
  console.log(`  аналемма (местный средний полдень): ${аналемма.samples.length} точек, `
            + `размах высот ${размах.toFixed(1)}°, ширина ${ширина.toFixed(1)}°`);
}

/* ── второй объект тем же путём: производственного кода +0 строк ── */
{
  const обс = наблюдатель(55.75, 37.6);
  const дни = [];
  for (let д = 0; д < 28; д++) дни.push(д);
  const луннаяДорожка = P.buildTrace(
    P.sampleValues(дни, д => лунаВ(обс,
      new Date(Date.UTC(2026, 5, 1, 21, 0) + д*86400000))), надГоризонтом);
  must(луннаяДорожка.samples.length === 28, `лунных точек ${луннаяДорожка.samples.length}`);
  must(луннаяДорожка.samples.some(s => s.status === 'visible') &&
       луннаяДорожка.samples.some(s => s.status === 'hidden'),
       'за месяц Луна в 21:00 обязана и всходить, и быть под горизонтом');
  must(луннаяДорожка.segments.length >= 1, 'ни одного видимого куска лунной дорожки');
  console.log(`  Луна в 21:00 за месяц: видимых ${
    луннаяДорожка.samples.filter(s => s.status === 'visible').length} из 28, `
    + `кусков ${луннаяДорожка.segments.length}`);
}

/* ── проекция одной траектории не трогает соседей ── */
{
  const обс = наблюдатель(55.75, 37.6);
  const даты = [[2026, 11, 21], [2026, 2, 20], [2026, 5, 21], [2026, 8, 23]];
  const сезоны = P.sampleValues(даты, д => суточнаяДуга(обс, д));
  const снимки = сезоны.map(с => JSON.stringify(с.value));
  P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
  P.state.camera.mode = 'horizon'; P.cam.altitudeDeg = 25; P.cam.fov = 170;
  const рисунок = (i, az) => {
    P.cam.azimuthNorthDeg = az; P.rebuildFrame();
    const точки = [];
    const c = { beginPath(){}, stroke(){}, moveTo(x,y){ точки.push([0,Math.round(x),Math.round(y)]); },
                lineTo(x,y){ точки.push([1,Math.round(x),Math.round(y)]); },
                set strokeStyle(v){}, set lineWidth(v){} };
    P.drawPolysWith(c, P.кадр().xf, P.tracePolys(сезоны[i].value), 'reference', 1,
                    P.horizontalPolyTransform(P.кадр().xf));
    return JSON.stringify(точки);
  };
  const b1 = рисунок(1, 180);
  const b2 = рисунок(1, 90);
  must(b1 !== b2, 'живость: разные камеры дали один рисунок');
  сезоны.forEach((с, i) => must(JSON.stringify(с.value) === снимки[i],
    `траектория ${i} изменилась при проекции соседней`));
  must(рисунок(1, 180) === b1, 'возврат к прежней камере дал другой рисунок');
  console.log('  проекция одной дуги другой камерой не трогает ни её семантику, ни соседей');
}

/* ── где имени явления быть можно, а где нельзя ──────────────────────
   Прежний сторож считал слово «analemma» в сборке и требовал не больше
   двух: на P1e он доказывал, что locus собирается существующими
   кирпичами без production-механизма, и своё отработал. Теперь аналемма
   — настоящее третье явление, и счёт упоминаний ничего не значит.

   Значение имеет ГДЕ имя стоит. В описании явления, в рецепте, в реестре
   и в стендах — можно и нужно. В общем механизме — материализации
   траектории, кэше, слое предъявления и проекции — нельзя: там имя
   означало бы, что механизм знает своих потребителей поимённо, и
   четвёртое явление снова потребовало бы правки механизма. */
{
  const тело = (blocks[0] + blocks[1]);
  const телоФункции = (имя) => {
    const н = тело.indexOf('function ' + имя);
    if (н < 0) return null;
    let ур = 0, j = тело.indexOf('{', тело.indexOf(')', н));
    for (let i = j; i < тело.length; i++){
      if (тело[i] === '{') ур++;
      else if (тело[i] === '}'){ ур--; if (!ур){ j = i; break; } }
    }
    return тело.slice(н, j+1);
  };
  const механизм = ['траекторияЯвления', 'кэшированное', 'траекторияКадра',
                    'drawPhenomenonLayer', 'tracePolys', 'horizontalPolyTransform',
                    'drawPolysWith', 'sampleValues', 'buildTrace', 'findCrossing'];
  for (const имя of механизм){
    const т = телоФункции(имя);
    must(т, `в сборке нет ${имя} — механизм переименован или пропал`);
    if (!т) continue;
    for (const запрет of ['analemma', 'аналемм', 'sun-', 'СОЛНЦЕ_ЗА', 'АНАЛЕММА',
                          'seasons', 'sunSeen', 'solarLon'])
      must(!т.includes(запрет), `${имя} знает про «${запрет}» — механизм узнал потребителя`);
  }
  /* Ни своего слоя, ни своей кнопки: аналемма идёт общим каналом. */
  must(!/drawAnalemma|analemmaLayer|analemmaScene/.test(тело),
       'у аналеммы завёлся собственный слой');
  must(!/LAYER_KEYS[^\n]*analemma/.test(тело), 'аналемма стала ключом слоя');
  /* Слой предъявления один и без ветвлений по явлению. */
  const слой = телоФункции('drawPhenomenonLayer');
  must(слой && !/\bif\s*\([^)]*(analemma|sun-|СОЛНЦЕ|АНАЛЕММА)/.test(слой),
       'в слое предъявления появилась ветка по явлению');
  for (const запрет of ['solarSeasonPaths', 'solarSweep', 'seasonalSolarPaths',
                        'fourSeasonsRenderer', 'buildDailySunTrace',
                        'sweepPalette', 'seasonStyles', 'phenomenonLayer'])
    must(!тело.includes(запрет), `в сборке появилось «${запрет}»`);
  /* и кирпичи на месте */
  for (const нужный of ['function sampleValues', 'function buildTrace', 'function tracePolys'])
    must(тело.includes(нужный), `пропал кирпич: ${нужный}`);
  /* И обратная сторона: исследование не знает движка. Оно ведёт человека
     по шагам через готовые рецепты — ни выборки, ни траектории, ни
     кэша, ни астрономии, ни холста в нём быть не должно. */
  const н1 = тело.indexOf('const СЛЕЖКА');
  const н2 = тело.indexOf('b.id = "st-" + st.id');
  must(н1 > 0 && н2 > н1, 'модуль исследования не найден в сборке');
  if (н1 > 0 && н2 > н1){
    const исслед = тело.slice(н1, н2);
    must(исслед.split('\n').length > 40, 'срез модуля исследования подозрительно короток');
    for (const запрет of ['sampleValues', 'buildTrace', 'findCrossing', 'траекторияЯвления',
                          'кэшированное', 'sunSeen', 'deriveSkyContext', 'drawPolysWith',
                          'horizontalIn', 'julianDay', 'ctx', 'canvas', 'СОЛНЦЕ_ЗА', 'АНАЛЕММА'])
      must(!исслед.includes(запрет), `исследование полезло в движок: «${запрет}»`);
    console.log(`  исследование: ${исслед.split('\n').length} строк, ни одного имени из движка`);
  }
  console.log(`  механизм не знает потребителей: проверено ${механизм.length} функций`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nкомпозиция: сходится');
if (fails) process.exit(1);
