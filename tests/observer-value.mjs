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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,deriveSkyContext,horizontalIn,путиОписания,computeObserverFrame,moonTopo,moonSeen,sunSeen,createEarthObserver,rebuildFrame,презентация:()=>presented,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,rebuildFrame,draw,searchMatch,resolve};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* P1a: небо произвольного наблюдателя считается как обычная функция.
   Проверяется не «работает ли расчёт», а три вещи, которые ломаются
   молча: чтение общего состояния, кэш, зависимость от порядка вызовов. */

const наблюдатель = (lat, lon) => P.createEarthObserver({ latitudeDeg: lat,
                                                          longitudeEastDeg: lon });
const МИГ = new Date(Date.UTC(2026, 5, 21, 18, 0));

/* одно вычисление: горизонтальные координаты Солнца и топоцентрической
   Луны — обе величины зависят от наблюдателя, вторая ещё и от широты
   отдельно от звёздного времени */
function небо(обс, миг){
  const t = new Date(миг.getTime());
  const ctx = P.deriveSkyContext(t, обс);
  const jd = P.julianDay(t);
  const с = P.sunSeen(jd, обс), г = P.horizontalIn(ctx, с.ra, с.dec, true);
  /* Луна топоцентрическая: она зависит от широты ОТДЕЛЬНО от звёздного
     времени, и потому ловит смешение чужого наблюдателя с текущим */
  const л = P.moonTopo(P.moonSeen(jd, обс), P.computeObserverFrame(обс, t));
  const лг = P.horizontalIn(ctx, л.ra, л.dec, true);
  return `S ${г.alt.toFixed(6)}/${г.az.toFixed(6)} M ${лг.alt.toFixed(6)}/${лг.az.toFixed(6)}`;
}

const A = наблюдатель(55.75, 37.6);
const B = наблюдатель(0, 0);
const C = наблюдатель(70, 20);

/* 1. Чередование: A B A C B A при одном и том же миге.
   Ловит сразу три беды — чтение глобали, скрытый кэш и зависимость от
   предыдущего вызова. */
{
  const порядок = ['A','B','A','C','B','A'];
  const кто = { A, B, C };
  const итоги = порядок.map(имя => небо(кто[имя], МИГ));
  const поИмени = {};
  порядок.forEach((имя, i) => (поИмени[имя] ||= []).push(итоги[i]));
  for (const имя of Object.keys(поИмени))
    must(поИмени[имя].every(з => з === поИмени[имя][0]),
         `${имя} дал разные ответы при повторе: ${JSON.stringify(поИмени[имя])}`);
  must(поИмени.A[0] !== поИмени.B[0] && поИмени.B[0] !== поИмени.C[0],
       'живость: разные наблюдатели дали одно и то же — величина от них не зависит');
  console.log(`  чередование A B A C B A: каждый воспроизводится, все трое различны`);
}

/* 2. UI не тронут: ни состояние, ни кадр, ни показанная сцена */
{
  P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
  P.state.time.instant = МИГ; P.cam.date = МИГ;
  P.rebuildFrame(); P.draw();
  const былоСост = JSON.stringify({ obs: P.state.observer, time: P.state.time.instant });
  const былКадр = JSON.stringify(P.кадр().observerFrame);
  const былаПрез = P.презентация() && P.презентация().id;
  for (const обс of [A, B, C, наблюдатель(-33, 151)]) небо(обс, МИГ);
  must(JSON.stringify({ obs: P.state.observer, time: P.state.time.instant }) === былоСост,
       'вычисление для чужого наблюдателя изменило состояние');
  must(JSON.stringify(P.кадр().observerFrame) === былКадр,
       'вычисление для чужого наблюдателя перестроило кадр');
  must((P.презентация() && P.презентация().id) === былаПрез,
       'вычисление для чужого наблюдателя подменило показанную сцену');
  /* Сравнения «до и после» мало: расчёт может записать наблюдателя в
     состояние и аккуратно вернуть прежнее — снаружи не отличить, но это
     ровно то, чего мы избавляемся. Ставим сторожа на саму ЗАПИСЬ. */
  {
    const настоящий = P.state.observer;
    let записей = 0;
    P.state.observer = new Proxy(настоящий, {
      set(t, k, v){ записей++; t[k] = v; return true; },
      deleteProperty(t, k){ записей++; delete t[k]; return true; }
    });
    for (const обс of [A, B, C]) небо(обс, МИГ);
    сутки(B, МИГ);
    P.state.observer = настоящий;
    must(записей === 0,
         `во время расчёта чужого неба состояние писали ${записей} раз — `
         + `подмена с восстановлением тоже провал`);
  }
  console.log('  расчёт чужого неба не трогает ни состояние, ни кадр, ни презентацию');
}

/* Суточный путь Солнца — ТЕМ ЖЕ путём, каким его берёт карта: описание
   явления с наблюдателем в аргументе. Прежде здесь звалась deriveSolarDay —
   отдельная машина выборки, которой в production не пользовался никто:
   инвариант «наблюдатель это значение» сторожился на двери, через которую
   карта уже не ходит. */
function сутки(обс, миг){
  return P.путиОписания("sun.day", { observer: обс, instant: new Date(миг) })[0].trace.samples;
}

/* 3. Наблюдатель — входное значение, его не дописывают и не правят */
{
  const обс = наблюдатель(35, 139);
  const снимок = JSON.stringify(обс);
  небо(обс, МИГ);
  сутки(обс, МИГ);
  must(JSON.stringify(обс) === снимок, `наблюдателя изменили: ${JSON.stringify(обс)}`);
}

/* 4. Кэш не смешивает наблюдателей. Единственный кэш на пути —
   прецессионная матрица (computePrecession), и она от наблюдателя не
   зависит вовсе; проверяем это прямо: при одном миге и разных
   наблюдателях эпоха одна, а горизонтальные координаты разные. */
{
  const ka = P.deriveSkyContext(МИГ, A), kb = P.deriveSkyContext(МИГ, B);
  must(ka.precJd === kb.precJd, 'эпоха зависит от наблюдателя — этого быть не должно');
  must(ka.st !== kb.st || ka.clat !== kb.clat,
       'рамка наблюдателя не изменилась при смене наблюдателя — где-то кэш');
  /* и обратный порядок даёт те же числа */
  const kb2 = P.deriveSkyContext(МИГ, B), ka2 = P.deriveSkyContext(МИГ, A);
  must(JSON.stringify(ka) === JSON.stringify(ka2) &&
       JSON.stringify(kb) === JSON.stringify(kb2),
       'контекст зависит от порядка вызовов — кэш смешал наблюдателей');
}

/* 5. Широта берётся ИЗ рамки, а не из общего состояния. Прямая проба:
   считаем небо чужого наблюдателя, потом меняем UI-широту и считаем
   снова — ответ обязан совпасть. */
{
  const обс = наблюдатель(-33, 151);
  const до = небо(обс, МИГ);
  P.state.observer.latitudeDeg = 12.3;
  const после = небо(обс, МИГ);
  P.state.observer.latitudeDeg = 55.75;
  must(до === после,
       `ответ для чужого наблюдателя поехал за UI-широтой:\n    ${до}\n    ${после}`);
}

/* 6. Тот самый мысленный пример P0: обход по широте без UI */
{
  const былоСост = JSON.stringify(P.state.observer);
  const строки = [], ответы = [];
  for (const lat of [0, 30, 55.75, 70]){
    const в = сутки(наблюдатель(lat, 37.6), МИГ);
    const видимые = в.filter(с => с.status === "visible");
    const макс = в.reduce((a,b) => b.position.altitude > a.position.altitude ? b : a)
                  .position.altitude;
    /* Не «продолжительность дня»: точек в выборке на одну больше, чем
       промежутков между ними, поэтому считаем промежутки. Иначе полярный
       день выходил бы длиннее суток, чего не бывает. */
    const день = видимые.length > 1
      ? (видимые[видимые.length-1].parameter - видимые[0].parameter)/3600000 : 0;
    строки.push(`${lat}°: ${макс.toFixed(1)}°, ${день.toFixed(1)} ч`);
    ответы.push({ lat, макс, день });
  }
  /* Каждая широта обязана дать СВОЙ ответ. Без этого обход проходил бы и на
     механизме, который берёт наблюдателя из состояния: четыре одинаковые
     строки в выводе выглядят как работа. */
  for (let i = 1; i < ответы.length; i++)
    must(Math.abs(ответы[i].макс - ответы[i-1].макс) > 0.5 ||
         Math.abs(ответы[i].день - ответы[i-1].день) > 0.2,
         `широты ${ответы[i-1].lat}° и ${ответы[i].lat}° дали один ответ — `
       + `наблюдатель, похоже, взят не из аргумента`);
  /* И самое прямое: тот же миг, разные широты — разная высшая точка. */
  const экватор = ответы.find(о => о.lat === 0), север = ответы.find(о => о.lat === 70);
  must(экватор.макс - север.макс > 15,
       `на экваторе ${экватор.макс.toFixed(1)}°, на 70° ${север.макс.toFixed(1)}° — разница мала`);
  must(JSON.stringify(P.state.observer) === былоСост,
       'обход по широте изменил наблюдателя в состоянии');
  console.log('  обход по широте без UI: ' + строки.join('; '));
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nнаблюдатель как значение: сходится');
if (fails) process.exit(1);
