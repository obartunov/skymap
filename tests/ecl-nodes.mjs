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
src+=`\nglobalThis.__p={setInputViewport,tr,кадр:()=>frame,eventDate,horizontal,obliq,rebuildFrame,события:()=>window.EVENTS,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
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

/* Геометрические сценарии — без привязки к календарю; наблюдательные
   (Меркурий и Венера) — с привязкой: у них задана долгота Солнца. */
/* Сцена задаётся ЦЕЛИКОМ. Рецепт, не назвавший освещение, увеличение
   или промежуток хода, достаётся зрителю в том виде, в каком тот
   оставил карту: открыл ×8 в красном режиме — и увидит не сценарий, а
   свою же прежнюю сцену с другим временем. Освещение особенно важно
   геометрическим положениям: ближайший подходящий момент может прийтись
   на день, и на голубом небе эклиптики не видно. */
for (const ev of P.события().filter(e => e.find.kind === 'ecliptic-node')){
  for (const ключ of ['dome', 'fov', 'zoom', 'alt', 'span', 'day', 'layers'])
    must(ev.set[ключ] !== undefined, `${ev.name}: в рецепте не задан «${ключ}»`);
  must(ev.set.aim === false, `${ev.name}: наведение на тело перебьёт взгляд на узел`);
  const геометрия = ev.find.sunLambda === undefined;
  must(ev.set.day === !геометрия,
       `${ev.name}: освещение ${ev.set.day}, а ` + (геометрия
         ? 'геометрическому положению нужна ночь — момент может прийтись на день'
         : 'наблюдательному сценарию нужна честная заря'));
  must(ev.set.layers.ecl && ev.set.layers.nam,
       `${ev.name}: без слоя эклиптики или подписей смотреть нечего`);
}

/* Четыре опорных положения из меню убраны: смотреть их можно во время
   равноденствий и солнцестояний, чуть отодвинувшись от Солнца, и держать
   ради этого отдельные строки в списке незачем. Механика осталась, и
   проверяем мы именно её — на описаниях, собранных здесь же. */
const рецепты = [0, 90, 180, 270].map(l => ({
  id: `узел-${l}`, name: `узел ${l}°`,
  find: { kind: 'ecliptic-node', lambda: l, side: 'rising' },
  set: { dome: true, fov: 120, zoom: 1, alt: 12, aim: false, span: 3600, day: false,
         layers: { stars: true, fig: true, nam: true, ecl: true } } }));
const наблюдательные = P.события().filter(e => e.find.kind === 'ecliptic-node'
                                            && e.find.sunLambda !== undefined);
/* Восход и заход Солнца переведены на общий решатель: они теперь
   различаются словом direction, а не двумя видами поиска. */
const светила = P.события().filter(e => e.find.op === 'crossing'
                    && e.find.value && e.find.value.op === 'altitude');
must(рецепты.length === 4, `рецептов опорных положений ${рецепты.length}, а не 4`);
must(наблюдательные.length === 4,
     `наблюдательных сценариев ${наблюдательные.length}, а не 4`);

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
    console.log(`  ${P.tr(ev.name).padEnd(26)} высота ${г.alt.toFixed(2)}°  азимут ${г.az.toFixed(1)}°`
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

/* Уровень Inner planets: узел выходит на горизонт ВМЕСТЕ с Солнцем.
   Проверяется то, ради чего сценарий существует: срок приходится на
   равноденствие, Солнце в этот миг на горизонте, и наклон эклиптики
   тот, что обещан — крутой весенним вечером и осенним утром, пологий в
   зеркальных случаях. */
for (const [место, φ, ждатьКруто, ждатьПолого] of
     [['Москва', 55.75, 90 - 55.75 + 23.4392911, 90 - 55.75 - 23.4392911],
      ['экватор', 0, 90 - 23.4392911, 90 - 23.4392911]]){
  console.log(`\n${место}: Меркурий и Венера`);
  P.state.observer.body = 'earth';
  P.state.observer.latitudeDeg = φ; P.state.observer.longitudeEastDeg = 0;
  for (const ev of наблюдательные){
    P.state.time.instant = new Date(Date.UTC(2026, 0, 5, 0, 0));
    P.cam.date = P.state.time.instant; P.rebuildFrame();
    const срок = P.eventDate(ev, P.cam.date);
    must(срок && срок.when, `${ev.name}: срок не найден`);
    if (!срок) continue;
    P.state.time.instant = срок.when; P.cam.date = срок.when; P.rebuildFrame();
    /* Солнце на горизонте — это и делает сценарий закатом или восходом */
    const с = P.sunPos(P.julianDay(срок.when));
    const сг = P.horizontal(с.ra, с.dec, true);
    const н = наклон(ev.find.lambda);
    /* Ожидание берётся из ИМЕНИ сценария, а не из его же полей: иначе
       перепутанные в рецепте сторона или точка подстроили бы под себя и
       проверку. Таблица — независимая запись того, что каждый сценарий
       обещает показать. */
    const ОБЕЩАНО = {
      'inner-spring-evening': { side: 'setting', lambda: 0,   az: 270, круто: true  },
      'inner-spring-morning': { side: 'rising',  lambda: 0,   az: 90,  круто: false },
      'inner-autumn-morning': { side: 'rising',  lambda: 180, az: 90,  круто: true  },
      'inner-autumn-evening': { side: 'setting', lambda: 180, az: 270, круто: false },
    }[ev.id];
    must(ОБЕЩАНО, `сценарий ${ev.id} не описан в таблице обещаний`);
    if (!ОБЕЩАНО) continue;
    must(ev.find.side === ОБЕЩАНО.side && ev.find.lambda === ОБЕЩАНО.lambda,
         `${ev.name}: рецепт ищет ${ev.find.side} λ=${ev.find.lambda}, `
         + `а обещает ${ОБЕЩАНО.side} λ=${ОБЕЩАНО.lambda}`);
    const ждать = ОБЕЩАНО.круто ? ждатьКруто : ждатьПолого;
    const ждатьAz = ОБЕЩАНО.az;
    console.log(`  ${P.tr(ev.name).padEnd(24)} ${срок.when.toISOString().slice(0,10)}`
              + `  Солнце ${сг.alt.toFixed(1)}°  узел ${срок.узел.азимут.toFixed(1)}°`
              + `  наклон ${н.toFixed(1)}° (ждали ${Math.min(ждать,180-ждать).toFixed(1)}°)`);
    /* полградуса — это примерно поперечник самого Солнца; допуск шире
       скрыл бы промах в дате равноденствия на целые сутки */
    must(Math.abs(сг.alt) < 0.5,
         `${ev.name}: Солнце в ${сг.alt.toFixed(1)}° от горизонта — это не закат и не восход`);
    must(Math.abs(срок.узел.азимут - ждатьAz) < 0.5,
         `${ev.name}: узел на ${срок.узел.азимут.toFixed(1)}°, ждали ${ждатьAz}°`);
    must(Math.abs(н - Math.min(ждать, 180 - ждать)) < 0.5,
         `${ev.name}: наклон ${н.toFixed(1)}° против ожидаемого `
         + `${Math.min(ждать,180-ждать).toFixed(1)}°`);
    const месяц = срок.when.getUTCMonth() + 1;
    must(ОБЕЩАНО.lambda === 0 ? месяц === 3 : месяц === 9,
         `${ev.name}: срок пришёлся на месяц ${месяц}, а равноденствие в марте и сентябре`);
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

/* Закат и восход: сценарий обязан привести карту к самому событию, а
   не «примерно в тот вечер». Проверяем миг касания, направление взгляда
   и то, что показ начинается ЗАРАНЕЕ — иначе зритель увидит уже
   случившееся. Ожидания берутся из таблицы по имени сценария, а не из
   полей рецепта. */
console.log('\nзакат и восход');
{
  const ОБЕЩАНО = { sunset:  { side: 'setting', запад: true },
                    sunrise: { side: 'rising',  запад: false } };
  P.state.observer.body = 'earth';
  P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
  /* Восход и заход теперь описаны условием: одна и та же величина
     (высота Солнца) пересекает ноль, а различает их направление. Двух
     алгоритмов больше нет. */
  /* Через ту же дверь ищется и восход ЛУНЫ (сюжет про точки восхода):
     величина одна, отличаются тело и направление. Здесь речь про Солнце,
     поэтому отбираем по телу, а не по одному лишь виду условия. */
  const сценарии = P.события().filter(e => e.find.op === 'crossing'
                      && e.find.value && e.find.value.op === 'altitude'
                      && e.find.value.target && e.find.value.target.name === 'sun');
  must(сценарии.length === 2, `сценариев заката и восхода ${сценарии.length}, а не 2`);
  for (const ev of сценарии){
    const о = ОБЕЩАНО[ev.id];
    must(о, `сценарий ${ev.id} не описан в таблице обещаний`);
    if (!о) continue;
    const ждём = о.side === 'setting' ? 'decreasing' : 'increasing';
    must(ev.find.direction === ждём,
         `${ev.name}: рецепт ищет ${ev.find.direction}, а обещает ${ждём}`);
    must(ev.find.target === 0, `${ev.name}: горизонт задан не нулём`);
    must(ev.find.before > 0, `${ev.name}: показ начинается в сам миг события`);
    for (const ключ of ['dome', 'fov', 'zoom', 'alt', 'span', 'day', 'layers'])
      must(ev.set[ключ] !== undefined, `${ev.name}: в рецепте не задан «${ключ}»`);
    must(ev.set.day === true, `${ev.name}: заре нужно честное освещение`);

    P.state.time.instant = new Date(Date.UTC(2026, 7, 6, 0, 0));
    P.cam.date = P.state.time.instant; P.rebuildFrame();
    const срок = P.eventDate(ev, P.cam.date);
    must(срок && срок.событие, `${ev.name}: срок не найден`);
    if (!срок) continue;
    /* в сам миг события Солнце на горизонте */
    P.state.time.instant = срок.событие; P.cam.date = срок.событие; P.rebuildFrame();
    const с = P.sunPos(P.julianDay(срок.событие));
    const г = P.horizontal(с.ra, с.dec, true);
    must(Math.abs(г.alt) < 0.02,
         `${ev.name}: в найденный миг Солнце в ${г.alt.toFixed(2)}° от горизонта`);
    must(Math.abs(г.az - срок.узел.азимут) < 0.5,
         `${ev.name}: взгляд на ${срок.узел.азимут.toFixed(1)}°, а Солнце на ${г.az.toFixed(1)}°`);
    must(о.запад === (г.az > 180),
         `${ev.name}: Солнце касается горизонта на азимуте ${г.az.toFixed(1)}° — не с той стороны`);
    /* показ начинается раньше события, и тогда Солнце ещё по ту сторону */
    const заранее = (срок.событие - срок.when)/1000;
    must(Math.abs(заранее - ev.find.before) < 1,
         `${ev.name}: показ начинается за ${заранее} с вместо ${ev.find.before}`);
    P.state.time.instant = срок.when; P.cam.date = срок.when; P.rebuildFrame();
    const с2 = P.sunPos(P.julianDay(срок.when));
    const г2 = P.horizontal(с2.ra, с2.dec, true);
    must(о.запад ? г2.alt > 0 : г2.alt < 0,
         `${ev.name}: в начале показа Солнце уже ${г2.alt.toFixed(1)}° — событие прошло`);
    console.log(`  ${P.tr(ev.name).padEnd(8)} ${срок.событие.toISOString().slice(11,16)} UT`
              + `  азимут ${г.az.toFixed(1)}°  начало показа за ${Math.round(заранее/60)} мин,`
              + ` Солнце ${г2.alt.toFixed(1)}°`);
  }
  /* точки восхода и захода одного дня симметричны относительно
     линии север — юг: это независимая от рецепта проверка */
  const пары = {};
  for (const ev of сценарии){
    P.state.time.instant = new Date(Date.UTC(2026, 7, 6, 0, 0));
    P.cam.date = P.state.time.instant; P.rebuildFrame();
    пары[ev.id] = P.eventDate(ev, P.cam.date).узел.азимут;
  }
  const откл = Math.abs((360 - пары.sunset) - пары.sunrise);
  must(откл < 1.5,
       `восход ${пары.sunrise.toFixed(1)}° и заход ${пары.sunset.toFixed(1)}° `
       + `несимметричны: расхождение ${откл.toFixed(1)}°`);
  console.log(`  симметрия: восход ${пары.sunrise.toFixed(1)}°, заход ${пары.sunset.toFixed(1)}°`);
}

/* Дуги Солнца: сценарий обещает, что за прогон дуги разъедутся — точки
   восхода уползут вдоль горизонта, а полуденная высота изменится.
   Проверяем это счётом, а не на глаз: берём получасовую выборку рецепта
   и смотрим, что даёт цепочка шагов. */
console.log('\nдуги Солнца');
{
  const ev = P.события().find(e => e.id === 'sun-arcs');
  must(ev, 'рецепта дуг Солнца нет');
  if (ev){
    must(ev.set.sample > 0 && ev.set.trail === true,
         'дуги без выборки или без следа не нарисуются');
    must(ev.set.day === false, 'заря перекрасит фон под каждым кадром');
    must(Object.keys(ev.set.layers).length === 1 && ev.set.layers.sun,
         'в кадре не только Солнце — след размажет и остальных');
    P.state.observer.body = 'earth';
    P.state.observer.latitudeDeg = 55.75; P.state.observer.longitudeEastDeg = 37.6;
    /* Темп: шаг за кадр, шестьдесят кадров в секунду. Сутки должны
       проходить неспешно — иначе Солнце мечется по небу, чего не бывает,
       — но и не настолько медленно, чтобы веер не собрался за разумное
       время. Три-десять секунд на сутки: день видно, неделя за полминуты. */
    const сутки = 86400/ev.set.sample;         // шагов (кадров) на сутки
    const секундНаСутки = сутки/60;
    /* и сам прыжок: небо поворачивается на 15° в час, поэтому шаг
       выборки прямо задаёт, насколько Солнце дёргается за кадр */
    const прыжок = 15*ev.set.sample/3600;
    must(прыжок <= 2, `Солнце прыгает по ${прыжок.toFixed(1)}° за кадр — мельтешение`);
    must(секундНаСутки >= 3 && секундНаСутки <= 10,
         `сутки проходят за ${секундНаСутки.toFixed(1)} с — `
         + (секундНаСутки < 3 ? 'Солнце мечется по небу' : 'веер не дождаться'));
    must(сутки/2 >= 100,
         `на дугу приходится ${(сутки/2).toFixed(0)} точек — выйдет пунктир, не линия`);
    const дней = 15;                           // за столько веер уже заметен
    const t0 = new Date(Date.UTC(2026, 4, 1, 0, 0));
    const полдень = (сдвигДней) => {
      let лучш = -90, азВосхода = null, прежняя = null;
      for (let i = 0; i <= сутки; i++){
        const t = new Date(t0.getTime() + сдвигДней*86400000 + i*ev.set.sample*1000);
        P.state.time.instant = t; P.cam.date = t; P.rebuildFrame();
        const с = P.sunPos(P.julianDay(t)), г = P.horizontal(с.ra, с.dec, true);
        if (прежняя !== null && прежняя < 0 && г.alt >= 0 && азВосхода === null)
          азВосхода = г.az;
        прежняя = г.alt;
        if (г.alt > лучш) лучш = г.alt;
      }
      return { высота: лучш, восход: азВосхода };
    };
    const а = полдень(0), б = полдень(Math.round(дней));
    must(а.восход !== null && б.восход !== null, 'живость: восход не пойман');
    const сдвигАз = Math.abs(б.восход - а.восход), сдвигВыс = Math.abs(б.высота - а.высота);
    console.log(`  прыжок ${прыжок.toFixed(1)}°/кадр, сутки за ${секундНаСутки.toFixed(1)}с; `
              + `за ${дней.toFixed(0)} дней: восход ${а.восход.toFixed(1)}° → `
              + `${б.восход.toFixed(1)}°, полдень ${а.высота.toFixed(1)}° → ${б.высота.toFixed(1)}°`);
    must(сдвигАз > 3, `точка восхода сдвинулась лишь на ${сдвигАз.toFixed(1)}° — дуги сольются`);
    must(сдвигВыс > 3, `полуденная высота изменилась лишь на ${сдвигВыс.toFixed(1)}°`);
  }
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nопорные положения эклиптики: сходится');
if (fails) process.exit(1);
