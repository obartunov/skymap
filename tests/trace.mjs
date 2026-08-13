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
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","drawImage","setTransform","clearRect","scale"])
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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,sampleValues,buildTrace,deriveSkyContext,horizontalIn,createEarthObserver,sunSeen,rebuildFrame,презентация:()=>presented,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* P1c: траектория. Проверяется не «строится ли дуга», а то, что общий
   код не знает ни Солнца, ни горизонта, ни экрана: сперва синтетика без
   единой астрономической величины, и лишь потом Солнце как случай. */

const из = (буквы) => P.sampleValues(буквы.split(''), (б, i) => ({ б, i }));
const описатель = (s) => ({ position: { p: s.parameter },
  status: s.value.б === 'V' ? 'visible' : s.value.б === 'H' ? 'hidden' : 'invalid',
  reason: s.value.б === 'H' ? 'скрыт' : s.value.б === 'X' ? 'негоден' : null });

/* 1. Скрытое рвёт сегмент, видимое склеивает */
{
  const т = P.buildTrace(из('VVHHVVV'), описатель);
  must(т.samples.length === 7, `выборок в результате ${т.samples.length}, ждали 7`);
  must(т.segments.length === 2, `сегментов ${т.segments.length}, ждали 2`);
  must(т.segments[0].samples.length === 2 && т.segments[1].samples.length === 3,
       `длины сегментов ${т.segments.map(с => с.samples.length).join()}`);
  const один = P.buildTrace(из('VVHVV'), описатель);
  must(один.segments.length === 2, `V V H V V дало ${один.segments.length} сегмент(ов)`);
}

/* 2. Негодная точка рвёт так же, как скрытая */
{
  const т = P.buildTrace(из('VXV'), описатель);
  must(т.segments.length === 2, `V invalid V дало ${т.segments.length} сегмент(ов)`);
  must(т.samples[1].status === 'invalid' && т.samples[1].reason === 'негоден',
       `середина: ${JSON.stringify(т.samples[1])}`);
}

/* 3. Скрытые НЕ выбрасываются: по ним потом считают величины и ищут
      события */
{
  const т = P.buildTrace(из('HHVVHH'), описатель);
  must(т.samples.length === 6, `скрытые выброшены: осталось ${т.samples.length}`);
  must(т.samples.filter(s => s.status === 'hidden').length === 4,
       'скрытых точек стало не четыре');
  must(т.segments.length === 1 && т.segments[0].samples.length === 2,
       `сегментов ${т.segments.length}`);
}

/* 4. Порядок входной; траектория не сортирует */
{
  const выборки = P.sampleValues([3, 1, 2], x => x);
  const т = P.buildTrace(выборки, s => ({ position: s.value, status: 'visible' }));
  must(т.samples.map(s => s.parameter).join() === '3,1,2',
       `порядок стал ${т.samples.map(s => s.parameter).join()}`);
}

/* 5. Шов азимута: 359° и 1° — физически соседние точки, и разрывать их
      траектория не имеет права. Знание о швах принадлежит проекции. */
{
  const азимуты = [355, 357, 359, 1, 3, 5];
  const выборки = P.sampleValues(азимуты, az => ({ az, alt: 10 }));
  const т = P.buildTrace(выборки, s => ({ position: { az: s.value.az, alt: s.value.alt },
                                          status: 'visible' }));
  must(т.segments.length === 1,
       `359° → 1° разорвало траекторию на ${т.segments.length} части — `
       + `в общий код просочилось знание об экране`);
}

/* 6. Вход и его значения не меняются; повтор даёт то же самое */
{
  const выборки = P.sampleValues([1, 2], x => ({ x }));
  const снимок = JSON.stringify(выборки);
  const a1 = JSON.stringify(P.buildTrace(выборки, s => ({ position: s.value, status: 'visible' })));
  P.buildTrace(из('HV'), описатель);
  const a2 = JSON.stringify(P.buildTrace(выборки, s => ({ position: s.value, status: 'visible' })));
  must(JSON.stringify(выборки) === снимок, 'траектория изменила входные выборки');
  must(a1 === a2, 'повтор дал другой результат — где-то память между вызовами');
}

/* 7. Исключение описателя пробрасывается */
{
  let поймано = null;
  try {
    P.buildTrace(из('VVVV'), (s) => {
      if (s.parameter === 'V' && s.value.i === 2) throw new Error('описатель упал');
      return { position: null, status: 'visible' };
    });
  } catch(e){ поймано = e.message; }
  must(/упал/.test(поймано || ''), `исключение проглочено: ${поймано}`);
}

/* 8. Причина сохраняется как есть: список причин принадлежит явлениям */
{
  const т = P.buildTrace(из('H'), s => ({ position: null, status: 'hidden',
                                          reason: 'вне окна активности' }));
  must(т.samples[0].reason === 'вне окна активности',
       `причину переписали: ${т.samples[0].reason}`);
}

/* ── Солнце: первый настоящий случай. Всё знание о нём — в описателе
      теста, в общем коде его нет. ── */

const наблюдатель = (lat, lon) => P.createEarthObserver({ latitudeDeg: lat,
                                                          longitudeEastDeg: lon });
const мгновенияСуток = (дата, шагМин) => {
  const из0 = Date.UTC(дата[0], дата[1], дата[2]);
  const out = [];
  for (let м = 0; м <= 24*60; м += шагМин) out.push(new Date(из0 + м*60000));
  return out;                      // домен строится СНАРУЖИ, не движком
};
const солнцеВ = (обс, миг) => {
  const ctx = P.deriveSkyContext(миг, обс);
  const с = P.sunSeen(P.julianDay(миг), обс);
  return P.horizontalIn(ctx, с.ra, с.dec, true);
};
const наГоризонте = (s) => ({
  position: { altitude: s.value.alt, azimuth: s.value.az },
  status: s.value.alt >= 0 ? 'visible' : 'hidden',
  reason: s.value.alt >= 0 ? null : 'below-horizon'
});
const дуга = (обс, дата) => P.buildTrace(
  P.sampleValues(мгновенияСуток(дата, 10), миг => солнцеВ(обс, миг)), наГоризонте);

/* обычные сутки: одна видимая дуга, вершина внутри неё */
{
  const былоСост = JSON.stringify(P.state.observer);
  const былаПрез = P.презентация() && P.презентация().id;
  const т = дуга(наблюдатель(55.75, 37.6), [2026, 5, 21]);
  must(т.samples.length === 145, `выборок ${т.samples.length}`);
  must(т.segments.length === 1, `видимых дуг ${т.segments.length}, ждали одну`);
  must(т.samples.some(s => s.status === 'hidden'), 'ночная часть исчезла');
  const выше = т.samples.reduce((a, b) =>
    b.position.altitude > a.position.altitude ? b : a);
  must(т.segments[0].samples.includes(выше), 'высшая точка оказалась вне видимой дуги');
  must(JSON.stringify(P.state.observer) === былоСост &&
       (P.презентация() && P.презентация().id) === былаПрез,
       'построение дуги тронуло состояние или презентацию');
  const видимых = т.segments[0].samples.length;
  console.log(`  Москва, 21 июня: ${т.samples.length} выборок, видимых ${видимых}, `
            + `высшая ${выше.position.altitude.toFixed(1)}° на азимуте `
            + `${выше.position.azimuth.toFixed(0)}°`);
}

/* полярный день и полярная ночь — без единой особой ветки */
{
  const день = дуга(наблюдатель(78, 15), [2026, 5, 21]);
  const ночь = дуга(наблюдатель(78, 15), [2026, 11, 21]);
  must(день.segments.length === 1 && день.segments[0].samples.length === день.samples.length,
       `полярный день дал ${день.segments.length} сегмент(ов) и `
       + `${день.segments[0] && день.segments[0].samples.length} видимых из ${день.samples.length}`);
  must(ночь.segments.length === 0, `полярная ночь дала ${ночь.segments.length} сегмент(ов)`);
  must(ночь.samples.length === день.samples.length && ночь.samples.every(s => s.status === 'hidden'),
       'в полярную ночь выборки пропали или не все скрыты');
  console.log(`  Шпицберген: лето ${день.segments.length} дуга целиком, `
            + `зима ${ночь.segments.length} дуг при ${ночь.samples.length} выборках`);
}

/* Статические сторожа: в общем коде нет ни астрономии, ни экрана */
{
  const тело = (blocks[0] + blocks[1]);
  const н = тело.indexOf('function buildTrace');
  let i = тело.indexOf('{', н), ур = 0, j = i;
  while (j < тело.length){
    if (тело[j] === '{') ур++;
    else if (тело[j] === '}'){ ур--; if (!ур) break; }
    j++;
  }
  const телоФ = тело.slice(н, j+1);
  for (const запрет of ['sun', 'moon', 'planet', 'ecliptic', 'ctx', 'canvas', 'viewport',
                        'screen', 'pixel', 'frame', 'presented', 'state', 'draw',
                        'project', 'xf', 'solarPath', 'Math.abs', 'sort', 'try'])
    must(!телоФ.includes(запрет), `в траектории появилось «${запрет}»`);
  const строк = телоФ.split('\n').length;
  must(строк <= 20, `траектория разрослась до ${строк} строк`);
  console.log(`  сам кирпич: ${строк} строк, без астрономии, экрана и эвристик`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nтраектория: сходится');
if (fails) process.exit(1);
