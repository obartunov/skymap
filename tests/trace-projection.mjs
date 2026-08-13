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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,sampleValues,buildTrace,tracePolys,horizontalPolyTransform,drawPolysWith,deriveSkyContext,horizontalIn,createEarthObserver,sunSeen,rebuildFrame,draw,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* P1d: семантическая траектория проходит через существующую камеру и
   существующий renderer ломаных. Проверяется граница: экранные решения
   принимает проекция, семантические — траектория, и обратно они не
   перетекают. */

/* холст-счётчик: сколько ломаных получилось на экране */
function холст(){
  const ж = { ходов: 0, линий: 0, обводок: 0, точки: [] };
  return { ж, c: {
    beginPath(){}, stroke(){ ж.обводок++; },
    moveTo(x,y){ ж.ходов++; ж.точки.push(['m', Math.round(x), Math.round(y)]); },
    lineTo(x,y){ ж.линий++; ж.точки.push(['l', Math.round(x), Math.round(y)]); },
    set strokeStyle(v){}, set lineWidth(v){}, save(){}, restore(){} } };
}
const нарисовать = (кадр, trace) => {
  const { ж, c } = холст();
  P.drawPolysWith(c, кадр.xf, P.tracePolys(trace), 'reference', 1,
                  P.horizontalPolyTransform(кадр.xf));
  return ж;
};

const наблюдатель = (lat, lon) => P.createEarthObserver({ latitudeDeg: lat,
                                                          longitudeEastDeg: lon });
const видимая = (s) => ({ position: { altitude: s.value.alt, azimuth: s.value.az },
                          status: 'visible' });
const кривая = (точки) => P.buildTrace(
  P.sampleValues(точки, п => ({ alt: п[1], az: п[0] })), видимая);

/* 1. Синтетическая кривая через настоящую камеру */
{
  P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
  P.state.camera.mode = 'horizon'; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 20;
  P.cam.fov = 120; P.rebuildFrame();
  const т = кривая([[170,10],[175,20],[180,30],[185,20],[190,10]]);
  must(т.segments.length === 1, `семантических сегментов ${т.segments.length}`);
  const снимок = JSON.stringify(т);
  const ж = нарисовать(P.кадр(), т);
  must(ж.ходов === 1 && ж.линий === 4,
       `ломаная вышла как ${ж.ходов} ход(ов) и ${ж.линий} звен(ьев)`);
  must(JSON.stringify(т) === снимок, 'рисование изменило траекторию');
  must(!JSON.stringify(т).includes('"x"') && !JSON.stringify(т).includes('screen'),
       'в траектории появились экранные координаты');
}

/* 2. Точки, ушедшие за камеру, дают НЕСКОЛЬКО экранных ломаных из
      одного семантического сегмента — это свойство камеры, не явления */
{
  P.cam.azimuthNorthDeg = 180; P.cam.fov = 60; P.cam.altitudeDeg = 10; P.rebuildFrame();
  /* точки за спиной камеры отсекаются проекцией: середина ломаной
     уходит назад и возвращается, поэтому одна семантическая линия даёт
     две экранных */
  const т = кривая([[175,10],[178,10],[181,10],[0,10],[3,10],[6,10],
                    [176,10],[179,10],[182,10]]);
  must(т.segments.length === 1, 'семантика разорвалась там, где рвать нельзя');
  const ж = нарисовать(P.кадр(), т);
  must(ж.ходов >= 2, `камера не разорвала ломаную: ходов ${ж.ходов}`);
}

/* 3. Шов азимута: семантика не меняется ни при какой камере */
{
  const т = кривая([[355,20],[357,20],[359,20],[1,20],[3,20],[5,20]]);
  must(т.segments.length === 1, 'шов разорвал семантический сегмент');
  const было = [];
  for (const az of [0, 90, 180, 270]){
    P.cam.azimuthNorthDeg = az; P.cam.fov = 100; P.rebuildFrame();
    было.push(нарисовать(P.кадр(), т).ходов);
  }
  must(т.segments.length === 1, 'после смены камеры семантика изменилась');
  console.log(`  шов 359°→1°: семантика 1 сегмент при любой камере, `
            + `экранных ломаных по камерам: ${было.join(', ')}`);
}

/* 4. Камера A → B → A: рисунок повторяется, траектория не меняется */
{
  const т = кривая([[150,10],[160,25],[170,40],[180,45],[190,40],[200,25],[210,10]]);
  const снимок = JSON.stringify(т);
  const камера = (az, fov) => { P.cam.azimuthNorthDeg = az; P.cam.fov = fov; P.rebuildFrame(); };
  камера(180, 120); const a1 = JSON.stringify(нарисовать(P.кадр(), т).точки);
  камера(30, 60);   const b  = JSON.stringify(нарисовать(P.кадр(), т).точки);
  камера(180, 120); const a2 = JSON.stringify(нарисовать(P.кадр(), т).точки);
  must(a1 === a2, 'та же камера дала другой рисунок');
  must(a1 !== b, 'живость: разные камеры дали один рисунок');
  must(JSON.stringify(т) === снимок, 'смена камеры изменила траекторию');
}

/* 5. Настоящая дуга Солнца через общий путь */
{
  const обс = наблюдатель(55.75, 37.6);
  const из0 = Date.UTC(2026, 5, 21);
  const мгновения = [];
  for (let м = 0; м <= 24*60; м += 10) мгновения.push(new Date(из0 + м*60000));
  const солнцеВ = (миг) => {
    const ctx = P.deriveSkyContext(миг, обс);
    const с = P.sunSeen(P.julianDay(миг), обс);
    return P.horizontalIn(ctx, с.ra, с.dec, true);
  };
  const дуга = P.buildTrace(P.sampleValues(мгновения, солнцеВ), s => ({
    position: { altitude: s.value.alt, azimuth: s.value.az },
    status: s.value.alt >= 0 ? 'visible' : 'hidden',
    reason: s.value.alt >= 0 ? null : 'below-horizon' }));
  must(дуга.segments.length === 1, `видимых дуг ${дуга.segments.length}`);
  P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
  P.state.camera.mode = 'horizon'; P.cam.azimuthNorthDeg = 180;
  P.cam.altitudeDeg = 25; P.cam.fov = 170;
  P.state.time.instant = new Date(из0 + 9*3600000); P.cam.date = P.state.time.instant;
  P.rebuildFrame();
  const ж = нарисовать(P.кадр(), дуга);
  must(ж.ходов >= 1 && ж.линий > 50,
       `дуга на экране: ходов ${ж.ходов}, звеньев ${ж.линий}`);
  console.log(`  дуга Солнца: ${дуга.segments[0].samples.length} видимых точек → `
            + `${ж.ходов} ломаная(ых), ${ж.линий} звеньев`);

  /* Ключевая числовая проверка: точка траектории и обычное Солнце кадра
     — это одна и та же астрономия и одна и та же проекция. Ловит второй
     независимый расчёт Солнца и путаницу систем координат. */
  const кадр = P.кадр();
  const миг = кадр.time.instant.getTime();
  let ближайшая = null;
  for (const т of дуга.samples)
    if (!ближайшая || Math.abs(т.parameter - миг) < Math.abs(ближайшая.parameter - миг))
      ближайшая = т;
  must(Math.abs(ближайшая.parameter - миг) < 5*60000, 'живость: нет точки рядом с мигом кадра');
  const преобр = P.horizontalPolyTransform(кадр.xf);
  const p = { x: 0, y: 0 }, q = { x: 0, y: 0 };
  кадр.xf.project(преобр(ближайшая.position.azimuth, ближайшая.position.altitude), p);
  const с = кадр.sky.sun;
  кадр.xf.project(кадр.xf.ofDateToCamera(с.ra, с.dec), q);
  /* точка выборки отстоит от мига кадра не более чем на полшага, и за
     это время Солнце проходит доли градуса — сравниваем с этим допуском */
  const разбег = Math.hypot(p.x - q.x, p.y - q.y);
  must(разбег < кадр.viewport.width*0.02,
       `точка дуги и Солнце кадра разошлись на ${разбег.toFixed(0)} px — `
       + `второй расчёт Солнца или другая система координат`);
  console.log(`  точка дуги против Солнца кадра: ${разбег.toFixed(1)} px `
            + `при шаге выборки 10 мин`);
}

/* 6. Статические сторожа границы */
{
  const тело = (blocks[0] + blocks[1]);
  const срез = (имя) => {
    const н = тело.indexOf('function ' + имя);
    let i = тело.indexOf('{', н), ур = 0, j = i;
    while (j < тело.length){
      if (тело[j] === '{') ур++;
      else if (тело[j] === '}'){ ур--; if (!ур) break; }
      j++;
    }
    return тело.slice(н, j+1);
  };
  const тTrace = срез('buildTrace');
  for (const запрет of ['xf', 'camera', 'viewport', 'screen', 'pixel', 'project', 'cut'])
    must(!тTrace.includes(запрет), `в траектории появилось «${запрет}»`);
  const тАдаптер = срез('tracePolys') + срез('horizontalPolyTransform');
  for (const запрет of ['sun', 'moon', 'sort', 'altitude < 0', 'alt < 0', 'status'])
    must(!тАдаптер.includes(запрет), `в адаптере появилось «${запрет}»`);
  for (const запрет of ['drawSolarPath', 'renderSolarTrace', 'solarPaths', 'solarTraceLayer'])
    must(!тело.includes(запрет), `в сборке появился ${запрет}`);
  const строк = (срез('tracePolys') + срез('horizontalPolyTransform')).split('\n').length;
  console.log(`  адаптер: ${строк} строк, renderer не менялся`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nтраектория на экране: сходится');
if (fails) process.exit(1);
