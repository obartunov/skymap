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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,deriveSolarDay,createMoonObserver,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* S1a: суточная дуга Солнца. Чистая астрономия — дата и наблюдатель на
   входе, высоты и азимуты на выходе. Проверяется не формула сама собой,
   а свойства дуги, которые известны независимо: где вершина, что
   восход раньше захода, как меняются высота и длина дня по сезонам и
   широтам. */
const земля = (lat, lon) => ({ body:"earth", latitudeDeg: lat, longitudeEastDeg: lon,
  air: true, pole: null, spin: null, rotationPeriodMs: null, offset: null });
const выборка = { stepSec: 600 };

function дуга(наб, дата){ return P.deriveSolarDay(наб, дата, выборка); }

/* 1. Форма выборки и её договор */
{
  const д = дуга(земля(55.75, 37.6), new Date(Date.UTC(2026, 5, 21, 12, 0)));
  must(д.samples.length === 145, `точек в сутках ${д.samples.length}, ждали 145`);
  const s = д.samples[0];
  must(s.instant instanceof Date && Number.isFinite(s.altitude) &&
       Number.isFinite(s.azimuth) && typeof s.visible === 'boolean',
       `форма точки не по договору: ${JSON.stringify(s)}`);
  must(!Object.keys(s).some(k => /x|y|screen|px/.test(k)),
       'в точке выборки появились экранные координаты');
  const сутки = д.samples[д.samples.length-1].instant - д.samples[0].instant;
  must(сутки === 86400000, `выборка покрывает ${сутки/3600000} часов вместо 24`);
  /* один вход — один результат, побитно */
  must(JSON.stringify(дуга(земля(55.75, 37.6), new Date(Date.UTC(2026, 5, 21, 12, 0)))) ===
       JSON.stringify(д), 'два прогона с одним входом дали разное');
}

/* 2. События: восход раньше захода, вершина — самая высокая точка */
{
  const д = дуга(земля(55.75, 37.6), new Date(Date.UTC(2026, 5, 21, 12, 0)));
  must(д.status === 'normal', `Москва в июне: статус ${д.status}`);
  must(д.events.sunrise < д.events.transit && д.events.transit < д.events.sunset,
       'восход, кульминация и закат не по порядку');
  /* Кульминация сверяется не с той же выборкой, из которой взята
     (это сравнивало бы результат сам с собой), а с ВДЕСЯТЕРО более
     частой: уточнение обязано дать тот же миг, грубая точка выборки —
     нет. Вершина дуги пологая, и на десятиминутном шаге она может
     промахнуться на минуты. */
  const частая = P.deriveSolarDay(земля(55.75, 37.6),
                                  new Date(Date.UTC(2026, 5, 21, 12, 0)), { stepSec: 60 });
  const разрывМин = Math.abs(д.events.transit - частая.events.transit)/60000;
  must(разрывМин <= 1,
       `кульминация на грубой выборке в ${разрывМин.toFixed(1)} мин от частой — `
       + `уточнение потеряно`);
  const грубаяТочка = д.samples.reduce((a, b) => b.altitude > a.altitude ? b : a);
  must(Math.abs(грубаяТочка.instant - частая.events.transit)/60000 >= 0.5,
       'живость: грубая точка выборки и так совпала с истинной вершиной — '
       + 'проба ничего не проверяет');
  /* восход и закат — именно у горизонта: между соседними точками
     выборки, где высота меняет знак, и не дальше полушага от них */
  for (const [имя, миг] of [['восход', д.events.sunrise], ['закат', д.events.sunset]]){
    must(миг instanceof Date, `${имя} не найден`);
    if (!(миг instanceof Date)) continue;
    let сосед = null;
    for (let i = 1; i < д.samples.length; i++){
      const t0 = д.samples[i-1].instant.getTime(), t1 = д.samples[i].instant.getTime();
      if (миг.getTime() >= t0 && миг.getTime() <= t1){ сосед = [д.samples[i-1], д.samples[i]]; break; }
    }
    must(сосед, `${имя} лежит вне выборки суток`);
    must(!сосед || сосед[0].visible !== сосед[1].visible,
         `${имя} найден там, где высота не меняет знака`);
    must(!сосед || Math.min(Math.abs(сосед[0].altitude), Math.abs(сосед[1].altitude)) < 3,
         `${имя}: ближайшая точка выборки в градусах от горизонта`);
  }
}

/* 3. Сезоны в Москве: лето выше и длиннее зимы */
{
  const наб = земля(55.75, 37.6);
  const лето = дуга(наб, new Date(Date.UTC(2026, 5, 21, 12, 0)));
  const зима = дуга(наб, new Date(Date.UTC(2026, 11, 21, 12, 0)));
  const макс = (д) => д.samples.reduce((a,b) => b.altitude > a.altitude ? b : a).altitude;
  /* светлое время ПО ВЫБОРКЕ: промежутков на один меньше, чем точек —
     включены обе полуночи */
  const день = (д) => Math.max(0, д.samples.filter(s => s.visible).length - 1)
                      *выборка.stepSec/3600;
  must(макс(лето) > макс(зима) + 30,
       `летняя кульминация ${макс(лето).toFixed(1)}° против зимней ${макс(зима).toFixed(1)}°`);
  must(день(лето) > день(зима) + 6,
       `день летом ${день(лето).toFixed(1)} ч против ${день(зима).toFixed(1)} ч зимой`);
  const азВосх = (д) => д.samples.find(s => s.visible).azimuth;
  must(Math.abs(азВосх(лето) - азВосх(зима)) > 40,
       `точки восхода летом и зимой различаются лишь на `
       + `${Math.abs(азВосх(лето) - азВосх(зима)).toFixed(0)}°`);
  console.log(`  Москва: кульминация ${макс(лето).toFixed(1)}° / ${макс(зима).toFixed(1)}°, `
            + `день ${день(лето).toFixed(1)} ч / ${день(зима).toFixed(1)} ч`);
}

/* 4. Экватор в равноденствие: Солнце высоко, восход у востока */
{
  const д = дуга(земля(0, 0), new Date(Date.UTC(2026, 2, 20, 12, 0)));
  const макс = д.samples.reduce((a,b) => b.altitude > a.altitude ? b : a);
  const восход = д.samples.find(s => s.visible);
  must(макс.altitude > 85, `на экваторе кульминация ${макс.altitude.toFixed(1)}°`);
  must(Math.abs(восход.azimuth - 90) < 3,
       `восход на экваторе в равноденствие на азимуте ${восход.azimuth.toFixed(1)}°`);
  const день = д.samples.filter(s => s.visible).length*выборка.stepSec/3600;
  must(Math.abs(день - 12) < 0.6, `день на экваторе ${день.toFixed(1)} ч вместо 12`);
  /* Полярный день не может длиться дольше суток: точек в выборке на одну
     больше, чем промежутков (включены обе полуночи), и счёт по точкам
     давал 24.5 ч. Величина здесь — светлое время ПО ВЫБОРКЕ. */
  {
    const п = дуга(земля(78, 15), new Date(Date.UTC(2026, 5, 21, 12, 0)));
    const светлых = Math.max(0, п.samples.filter(s => s.visible).length - 1)
                    *выборка.stepSec/3600;
    must(п.status === 'polar-day' && Math.abs(светлых - 24) < 0.01,
         `полярный день по выборке ${светлых.toFixed(1)} ч — сутки столько не длятся`);
  }
  console.log(`  экватор: кульминация ${макс.altitude.toFixed(1)}°, восход `
            + `${восход.azimuth.toFixed(1)}°, день ${день.toFixed(1)} ч`);
}

/* 5. Высокая широта: полярный день и полярная ночь названы, а не молчат */
{
  const наб = земля(78, 15);              // Шпицберген
  const лето = дуга(наб, new Date(Date.UTC(2026, 5, 21, 12, 0)));
  const зима = дуга(наб, new Date(Date.UTC(2026, 11, 21, 12, 0)));
  must(лето.status === 'polar-day', `полярный день не распознан: ${лето.status}`);
  must(зима.status === 'polar-night', `полярная ночь не распознана: ${зима.status}`);
  must(!лето.events.sunrise && !лето.events.sunset, 'в полярный день найдены восход или закат');
  must(лето.events.transit && зима.events.transit,
       'кульминация должна быть и в полярный день, и в полярную ночь');
  must(лето.samples.every(s => s.visible), 'в полярный день нашлась точка под горизонтом');
  must(зима.samples.every(s => !s.visible), 'в полярную ночь нашлась точка над горизонтом');
  console.log(`  Шпицберген: лето ${лето.status}, зима ${зима.status}`);
}

/* 6. Сутки — от МЕСТНОЙ полуночи наблюдателя, а не от пояса устройства */
{
  const запад = дуга(земля(0, -150), new Date(Date.UTC(2026, 2, 20, 12, 0)));
  const восток = дуга(земля(0, 150), new Date(Date.UTC(2026, 2, 20, 12, 0)));
  /* Мерить серединой между первой и последней видимой точкой нельзя:
     если сутки отсчитаны не от местной полуночи, светлое время
     разрывается на два куска по краям, и середина между ними снова
     приходится на полдень — проверка проходит на неверных сутках.
     Смотрим на кульминацию: она обязана лежать в середине СВОИХ суток. */
  for (const [имя, д] of [['запад', запад], ['восток', восток]]){
    const отПолуночи = (д.events.transit.getTime() - д.date.getTime())/3600000;
    must(Math.abs(отПолуночи - 12) < 1.5,
         `${имя}: середина дня в ${отПолуночи.toFixed(1)} ч от начала суток — `
         + `сутки отсчитаны не от местной полуночи`);
  }
  console.log('  местная полночь: середина дня приходится на середину суток на обеих долготах');
}

/* 7. Широта меняет дугу, а долгота — только момент */
{
  const а = дуга(земля(55.75, 37.6), new Date(Date.UTC(2026, 5, 21, 12, 0)));
  const б = дуга(земля(55.75, 137.6), new Date(Date.UTC(2026, 5, 21, 12, 0)));
  const макс = (д) => д.samples.reduce((x,y) => y.altitude > x.altitude ? y : x).altitude;
  must(Math.abs(макс(а) - макс(б)) < 0.6,
       `та же широта, другая долгота: кульминации ${макс(а).toFixed(1)}° и ${макс(б).toFixed(1)}°`);
  const в = дуга(земля(35.75, 37.6), new Date(Date.UTC(2026, 5, 21, 12, 0)));
  must(макс(в) > макс(а) + 15,
       `южнее на 20° кульминация выросла лишь до ${макс(в).toFixed(1)}° от ${макс(а).toFixed(1)}°`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nсуточная дуга Солнца: сходится');
if (fails) process.exit(1);
