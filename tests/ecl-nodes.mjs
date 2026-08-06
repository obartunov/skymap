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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,eventDate,horizontal,obliq,rebuildFrame,события:()=>window.EVENTS,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const D = Math.PI/180;

/* Опорные положения эклиптики: сценарии уровня Geometry из
   docs/events-scenarios.md. Проверяется НЕ формула сама собой, а
   результат рецепта: срок, который нашла библиотека явлений, ставится
   на карту, и по нему независимо считаются азимут узла и наклон
   эклиптики к горизонту. Ожидания — замкнутые формулы:
     азимут узла     cos A = sin δ / cos φ,  δ = asin(sin λ · sin ε)
     наклон при ♈/♎  90 − φ ∓ ε
   Числа сверены отдельно независимой сферической тригонометрией. */

const eps0 = 23.4392911*D;
/* наклон эклиптики к горизонту в точке λ: считается по двум соседним
   точкам эклиптики через штатное преобразование карты */
function наклон(lam){
  const точка = (l) => {
    const L = l*D;
    return { ra: ((Math.atan2(Math.sin(L)*Math.cos(eps0), Math.cos(L))/D/15)%24+24)%24,
             dec: Math.asin(Math.sin(L)*Math.sin(eps0))/D };
  };
  const a = точка(lam), b = точка(lam + 0.3);
  const A = P.horizontal(a.ra, a.dec, true), B = P.horizontal(b.ra, b.dec, true);
  const dAz = ((B.az - A.az + 540) % 360) - 180;
  let н = Math.abs(Math.atan2(B.alt - A.alt, dAz)/D);
  if (н > 90) н = 180 - н;
  return н;
}

/* Показ обязан наводиться на НАЙДЕННЫЙ узел, а не на азимут из рецепта:
   азимут узла зависит от широты, и прибитое в рецепте число увело бы
   кадр мимо — на экваторе точка Рака выходит на 66.6°, в Москве на 45°.
   Проверка статическая: срок несёт азимут, и взгляд берётся из него. */
{
  const безКомм = (blocks[0] + blocks[1])
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  must(/applyGaze\([^)]*срок\.узел[^)]*азимут/.test(безКомм),
       'показ не наводится на найденный узел');
  must(!/ecliptic-node[\s\S]{0,400}az:\s*\d/.test(безКомм),
       'в рецепте опорного положения прибит азимут — он зависит от широты');
}

const рецепты = P.события().filter(e => e.find.kind === 'ecliptic-node');
must(рецепты.length === 4, `рецептов опорных положений ${рецепты.length}, а не 4`);

for (const [место, φ] of [['Москва', 55.75], ['экватор', 0]]){
  console.log(`\n${место}, широта ${φ}°`);
  P.state.observer.body = 'earth';
  P.state.observer.latitudeDeg = φ; P.state.observer.longitudeEastDeg = 0;
  for (const ev of рецепты){
    const λ = ev.find.lambda;
    P.state.time.instant = new Date(Date.UTC(2026, 2, 1, 0, 0));
    P.cam.date = P.state.time.instant;
    P.rebuildFrame();
    const срок = P.eventDate(ev, P.cam.date);
    must(срок && срок.when, `${ev.name}: срок не найден`);
    if (!срок) continue;
    /* ставим найденный момент и меряем сами */
    P.state.time.instant = срок.when; P.cam.date = срок.when;
    P.rebuildFrame();
    const δ = Math.asin(Math.sin(λ*D)*Math.sin(eps0))/D;
    const ra = ((Math.atan2(Math.sin(λ*D)*Math.cos(eps0), Math.cos(λ*D))/D/15)%24+24)%24;
    const г = P.horizontal(ra, δ, true);
    const ждатьAz = Math.acos(Math.max(-1, Math.min(1, Math.sin(δ*D)/Math.cos(φ*D))))/D;
    const н = наклон(λ);
    console.log(`  ${ev.name.padEnd(26)} высота ${г.alt.toFixed(2)}°  азимут ${г.az.toFixed(1)}°`
              + ` (ждали ${ждатьAz.toFixed(1)}°)  наклон ${н.toFixed(1)}°`);
    must(Math.abs(г.alt) < 0.05, `${ev.name}: точка не на горизонте, высота ${г.alt.toFixed(2)}°`);
    must(Math.abs(г.az - ждатьAz) < 0.5,
         `${ev.name}: азимут узла ${г.az.toFixed(1)}° против ожидаемого ${ждатьAz.toFixed(1)}°`);
    must(Math.abs(срок.узел.азимут - г.az) < 0.5,
         `${ev.name}: рецепт наводит на ${срок.узел.азимут.toFixed(1)}°, а узел на ${г.az.toFixed(1)}°`);
    /* наклон: у равноденствий крайние значения, у солнцестояний между ними */
    if (λ === 0 || λ === 180){
      /* 90 − φ ∓ ε — угол между кругами; на малых широтах он переваливает
         за прямой, и наклон к горизонту читается как дополнение до 180°.
         На экваторе оба равноденственных положения дают одно и то же
         66.6°, и в этом весь смысл: сезонная асимметрия там исчезает. */
      let ждать = Math.abs(λ === 0 ? 90 - φ - 23.4392911 : 90 - φ + 23.4392911);
      if (ждать > 90) ждать = 180 - ждать;
      must(Math.abs(н - ждать) < 0.5,
           `${ev.name}: наклон ${н.toFixed(1)}° против ожидаемого ${ждать.toFixed(1)}°`);
    }
  }
}

/* Качественная проверка, ради которой сценарии и нужны: на нашей широте
   равноденственные положения различаются наклоном в разы, на экваторе
   не различаются вовсе. */
{
  const наклоныНа = (φ) => {
    P.state.observer.latitudeDeg = φ; P.state.observer.longitudeEastDeg = 0;
    const из = {};
    for (const ev of рецепты){
      P.state.time.instant = new Date(Date.UTC(2026, 2, 1, 0, 0)); P.cam.date = P.state.time.instant;
      P.rebuildFrame();
      const с = P.eventDate(ev, P.cam.date);
      P.state.time.instant = с.when; P.cam.date = с.when; P.rebuildFrame();
      из[ev.find.lambda] = наклон(ev.find.lambda);
    }
    return из;
  };
  const м = наклоныНа(55.75), э = наклоныНа(0);
  must(м[180] - м[0] > 40, `Москва: разница наклонов ♎ и ♈ всего ${(м[180]-м[0]).toFixed(1)}°`);
  must(Math.abs(э[180] - э[0]) < 0.5,
       `экватор: ♈ и ♎ разошлись на ${(э[180]-э[0]).toFixed(1)}° — сезонная асимметрия не исчезла`);
  must(э[90] > э[0] + 20 && э[270] > э[0] + 20,
       'экватор: суточный размах наклона пропал — солнцестояния должны давать круче');
  console.log(`\n  Москва ♈ ${м[0].toFixed(1)}° против ♎ ${м[180].toFixed(1)}°;`
            + ` экватор ♈ ${э[0].toFixed(1)}° против ♎ ${э[180].toFixed(1)}°,`
            + ` солнцестояния ${э[90].toFixed(1)}°`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nопорные положения эклиптики: сходится');
if (fails) process.exit(1);
