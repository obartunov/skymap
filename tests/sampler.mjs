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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,sampleValues,deriveSkyContext,horizontalIn,createEarthObserver,computeObserverFrame,moonTopo,moonSeen,sunSeen,rebuildFrame,презентация:()=>presented,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* P1b: выборка. Кирпич обязан быть скучным — и проверяется он ровно как
   скучный: порядок, неизменность входа, ровно одно вычисление на
   значение, отсутствие памяти между вызовами и честная ошибка. */

/* 1. Порядок входной, и никакой сортировки */
{
  const р = P.sampleValues([3, 1, 2], x => x*x);
  must(р.map(о => о.parameter).join() === '3,1,2',
       `порядок стал ${р.map(о => о.parameter).join()} — выборку кто-то «улучшил» сортировкой`);
  must(р.map(о => о.value).join() === '9,1,4', `значения ${р.map(о => о.value).join()}`);
}

/* 2. Вход не меняется, дубли не схлопываются, пустой вход даёт пустое */
{
  const вход = [2, 2, 5];
  const снимок = JSON.stringify(вход);
  const р = P.sampleValues(вход, x => x + 1);
  must(JSON.stringify(вход) === снимок, 'входной массив изменили');
  must(р.length === 3 && р[0].parameter === 2 && р[1].parameter === 2,
       `дубли схлопнулись: ${JSON.stringify(р.map(о => о.parameter))}`);
  must(P.sampleValues([], () => 1).length === 0, 'пустой вход дал непустой выход');
}

/* 3. Ровно одно вычисление на значение, и номер верный */
{
  const звонки = [];
  P.sampleValues(['a', 'b', 'c'], (v, i) => { звонки.push(`${i}:${v}`); return v; });
  must(звонки.join() === '0:a,1:b,2:c', `вычисления шли как ${звонки.join()}`);
}

/* 4. Между вызовами памяти нет: A → B → A побитно */
{
  const A = () => P.sampleValues([1, 2, 3], x => x*10);
  const B = () => P.sampleValues(['x'], s => s.toUpperCase());
  const a1 = JSON.stringify(A()); B(); const a2 = JSON.stringify(A());
  must(a1 === a2, 'первый и последний A разошлись — выборка что-то запомнила');
}

/* 5. Ошибка остаётся ошибкой: исключение на седьмом значении */
{
  let поймано = null, дошло = 0;
  try {
    P.sampleValues([0,1,2,3,4,5,6,7,8], i => {
      дошло = i;
      if (i === 7) throw new Error('вычисление упало');
      return i;
    });
  } catch(e){ поймано = e.message; }
  must(/упало/.test(поймано || ''), `исключение проглочено, поймано: ${поймано}`);
  must(дошло === 7, `после падения выборка шла дальше, дошла до ${дошло}`);
}

/* 6. Никакой скрытой семантики времени: варьируем строки */
{
  const р = P.sampleValues(['a', 'b'], x => ({ name: x }));
  must(р[0].value.name === 'a' && р[1].value.name === 'b',
       'выборка не справилась с не-астрономическим параметром');
}

/* ── Два примера с настоящей астрономией: доказать пригодность, а не
      сделать возможность. Выборка о них по-прежнему ничего не знает —
      всё знание в замыкании вызывающей стороны. ── */

const наблюдатель = (lat, lon) => P.createEarthObserver({ latitudeDeg: lat,
                                                          longitudeEastDeg: lon });
const высотаСолнца = (обс, миг) => {
  const ctx = P.deriveSkyContext(миг, обс);
  const с = P.sunSeen(P.julianDay(миг), обс);
  return P.horizontalIn(ctx, с.ra, с.dec, true).alt;
};

/* A. Меняется миг, наблюдатель постоянен */
{
  const обс = наблюдатель(55.75, 37.6);
  const мигы = [3, 9, 12, 18, 21].map(ч => new Date(Date.UTC(2026, 5, 21, ч, 0)));
  const былоСост = JSON.stringify(P.state.observer);
  const былКадр = JSON.stringify(P.кадр().observerFrame);
  const р = P.sampleValues(мигы, миг => высотаСолнца(обс, миг));
  must(р.length === 5, `выборок ${р.length}`);
  must(new Set(р.map(о => о.value.toFixed(6))).size === 5,
       'разные мгновения дали одинаковые высоты');
  must(JSON.stringify(P.state.observer) === былоСост &&
       JSON.stringify(P.кадр().observerFrame) === былКадр,
       'выборка по времени тронула состояние или кадр');
  console.log('  по времени: ' + р.map(о => о.value.toFixed(1) + '°').join(' '));
}

/* B. Меняется широта — тот самый пример P0, теперь через общую выборку */
{
  const миг = new Date(Date.UTC(2026, 5, 21, 9, 0));
  const базовый = наблюдатель(55.75, 37.6);
  const былоСост = JSON.stringify(P.state.observer);
  const былаПрез = P.презентация() && P.презентация().id;
  const р = P.sampleValues([0, 30, 55.75, 70],
    lat => высотаСолнца({ ...базовый, latitudeDeg: lat }, миг));
  must(р.map(о => о.parameter).join() === '0,30,55.75,70', 'порядок широт поехал');
  must(new Set(р.map(о => о.value.toFixed(4))).size === 4,
       'разные широты дали одинаковую высоту Солнца');
  must(JSON.stringify(P.state.observer) === былоСост,
       'выборка по широте изменила наблюдателя в состоянии');
  must((P.презентация() && P.презентация().id) === былаПрез,
       'выборка по широте подменила показанную сцену');
  console.log('  по широте: ' + р.map(о => `${о.parameter}° → ${о.value.toFixed(1)}°`).join(', '));
}

/* Размер самого кирпича: если он вырос — этап не принят */
{
  const тело = (blocks[0] + blocks[1]);
  const н = тело.indexOf('function sampleValues');
  let i = тело.indexOf('{', н), ур = 0, j = i;
  while (j < тело.length){
    if (тело[j] === '{') ур++;
    else if (тело[j] === '}'){ ур--; if (!ур) break; }
    j++;
  }
  const строк = тело.slice(н, j+1).split('\n').length;
  must(строк <= 10, `выборка разрослась до ${строк} строк — она обязана быть скучной`);
  const телоФ = тело.slice(н, j+1);
  for (const запрет of ['sort', 'cache', 'кэш', 'observer', 'instant', 'jd',
                        'horizon', 'frame', 'state', 'try'])
    must(!телоФ.includes(запрет), `в выборке появилось «${запрет}»`);
  console.log(`  сам кирпич: ${строк} строк, без сортировки, кэша и знания об астрономии`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nвыборка: сходится');
if (fails) process.exit(1);
