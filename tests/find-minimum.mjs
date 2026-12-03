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
src+=`\nglobalThis.__p={state,createEarthObserver,deriveSkyContext,horizontalIn,sunSeen,julianDay,
                        findEvent,evalValue,дискиВМиг,classifyEvent,observableInstant,ПРИЁМКА,createFindContext,EVENTS:window.EVENTS};`;
new Function(src)();
const P=globalThis.__p;
let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };


/* FIND minimum: один численный оператор для затмений и прохождений. */
const sun={kind:'body',name:'sun'}, moon={kind:'body',name:'moon'};
const mercury={kind:'planet',name:'mercury'}, venus={kind:'planet',name:'venus'};
const place=(lat,lon)=>Object.assign(P.state.observer,
  P.createEarthObserver({latitudeDeg:lat,longitudeEastDeg:lon}));
const minimum=(b,from,maxDays,stepSec=86400,front=true)=>P.findEvent({
  op:'minimum', value:{op:'angular-separation',a:sun,b},
  accept:{op:'disc-overlap',...(front?{front:'b'}:{})}, search:{stepSec,maxDays}
},new Date(from));

/* 1. Угловое расстояние: объект с самим собой — ноль. */
{
  place(0,0);
  const v=P.evalValue({op:'angular-separation',a:sun,b:sun},Date.parse('2026-08-12T00:00:00Z'));
  must(v < 1e-8, `сам с собой разошёлся на ${v}°`);
}

/* 2. Солнечное затмение 12 августа 2026 с западной Исландии. */
{
  place(64.5,-20.0);
  const d=minimum(moon,'2026-08-01T00:00:00Z',40,21600);
  const g=d&&P.дискиВМиг(sun,moon,d.getTime());
  must(d && d.toISOString().startsWith('2026-08-12'), `затмение найдено ${d}`);
  must(g && g.overlap && g.bInFront, `диски не пересеклись: ${JSON.stringify(g)}`);
}

/* 3. Исторические прохождения — независимые якоря двух планет. */
{
  place(0,0);
  const m=minimum(mercury,'2019-01-01T00:00:00Z',500);
  const v=minimum(venus,'2011-01-01T00:00:00Z',800);
  must(m && m.toISOString().startsWith('2019-11-11'), `Меркурий: ${m}`);
  must(v && v.toISOString().startsWith('2012-06-06'), `Венера: ${v}`);
  must(P.дискиВМиг(sun,mercury,m.getTime()).bInFront, 'Меркурий оказался за Солнцем');
  must(P.дискиВМиг(sun,venus,v.getTime()).bInFront, 'Венера оказалась за Солнцем');
}

/* 4. 9 мая 2000 геометрически было наложение Меркурия на диск Солнца,
      но с ДАЛЬНЕЙ стороны. Front-test обязан отвергнуть его и найти
      следующее настоящее прохождение. */
{
  place(0,0);
  const ложное=minimum(mercury,'2000-01-01T00:00:00Z',500,86400,false);
  const g=P.дискиВМиг(sun,mercury,ложное.getTime());
  must(ложное && ложное.toISOString().startsWith('2000-05-09') && !g.bInFront,
       `контроль верхнего соединения: ${ложное}, ${JSON.stringify(g)}`);
  const настоящее=minimum(mercury,'2000-01-01T00:00:00Z',1500,86400,true);
  must(настоящее && настоящее.toISOString().startsWith('2003-05-07'),
       `front-test не дошёл до настоящего прохождения: ${настоящее}`);
}

/* ── Мировое и здешнее: одна машина, разные рецепты ─────────────────
   Дальше проверяется не астрономия сама по себе, а именно РАЗЛИЧИЕ двух
   рецептов. Оба зовут один minimum по одной величине; расходятся только
   приёмкой. */
const рецепт = (id) => P.EVENTS.find(e => e.id === id);
const высотаСолнца = (t) => {
  const c = P.deriveSkyContext(new Date(t), P.state.observer);
  const s = P.sunSeen(P.julianDay(new Date(t)), P.state.observer);
  return P.horizontalIn(c, s.ra, s.dec, true).alt;
};
const срок = (id, от) => P.findEvent(рецепт(id).find, new Date(от));

/* 5. Мировое событие не зависит от того, где стоит человек: поиск идёт
      из центра Земли. Три места на разных материках обязаны дать один и
      тот же миг — до миллисекунды, а не «примерно». */
{
  const мгновения = [[55.8333,37.6167],[64.13,-21.9],[-12.05,-77.04]].map(([la,lo]) => {
    place(la,lo); return +срок('solar-eclipse-next', Date.UTC(2026,7,12));
  });
  must(new Set(мгновения).size === 1,
       'мировое затмение зависит от места: ' + мгновения.map(t=>new Date(t).toISOString()).join(' | '));
}

/* 6. И этот ряд — не «какие-то сближения», а канонический список
      солнечных затмений, включая частные. Их всего около двух с
      половиной в год, и пропуск даже одного означал бы, что мировой
      признак меряет не то. Прежний признак — пересечение дисков ИЗ ТОЧКИ
      центра — пропускал затмение 12.08.2026, полное над Исландией:
      его ось проходит в 0.9 земного радиуса от центра. */
{
  place(0,0);
  const канон = ['2026-08-12','2027-02-06','2027-08-02','2028-01-26','2028-07-22',
                 '2029-01-14','2029-06-12','2029-07-11','2029-12-05','2030-06-01'];
  const ряд = []; let t = Date.UTC(2026,7,1);
  for (let i = 0; i < канон.length; i++){
    const d = срок('solar-eclipse-next', t);
    if (!d) break;
    ряд.push(d.toISOString().slice(0,10)); t = +d + 5*86400000;
  }
  must(ряд.join(' ') === канон.join(' '),
       `ряд мировых затмений разошёлся с каноном:\n    ${ряд.join(' ')}\n    ${канон.join(' ')}`);
}

/* 7. Здешнее событие от места зависит — тем и отличается. Из Москвы
      затмение 12.08.2026 не годится: всё перекрытие проходит после
      заката. Из Рейкьявика то же самое затмение видно и находится. */
{
  place(55.8333, 37.6167);
  const мск = срок('solar-eclipse-here', Date.UTC(2026,7,12));
  must(мск && мск.toISOString().startsWith('2027-08-02'), `из Москвы: ${мск}`);
  place(64.13, -21.9);
  const рей = срок('solar-eclipse-here', Date.UTC(2026,7,1));
  must(рей && рей.toISOString().startsWith('2026-08-12'), `из Рейкьявика: ${рей}`);
  must(рей && высотаСолнца(+рей) > 0, 'из Рейкьявика максимум оказался под горизонтом');
}

/* 8. Наблюдаемость проверяется на ВСЁМ отрезке перекрытия, а не в один
      только максимум. Кейптаун, 21.05.2031: максимум приходится на
      Солнце в 2.2° НИЖЕ горизонта, и всё же затмение там видно — оно
      застаёт восход. Прежнее правило «Солнце над горизонтом в максимум»
      этот случай отвергало; новое обязано принять и найти внутри
      перекрытия миг, когда Солнце уже взошло. */
{
  place(-33.92, 18.42);
  const кт = срок('solar-eclipse-here', Date.UTC(2031,0,1));
  must(кт && кт.toISOString().startsWith('2031-05-21'), `Кейптаун: ${кт}`);
  must(кт && высотаСолнца(+кт) < 0,
       `живость: в максимум Солнце уже над горизонтом (${кт && высотаСолнца(+кт).toFixed(1)}°) — случай не тот`);
  /* и видимый миг внутри перекрытия действительно есть */
  const шаг = 300000; let нашли = null;
  for (let x = +кт - 3*3600000; x <= +кт + 3*3600000 && !нашли; x += шаг)
    if (P.дискиВМиг(sun, moon, x).overlap && высотаСолнца(x) > 0) нашли = x;
  must(нашли, 'принято затмение, у которого над горизонтом нет ни одного мига перекрытия');
  /* Показывать надо не астрономический экстремум, а наибольшую фазу,
     доступную ОТСЮДА: экстремум под горизонтом, показ — после восхода,
     и в этот миг диски обязаны быть ещё перекрыты. */
  const показ = P.observableInstant(рецепт('solar-eclipse-here').find, кт);
  must(показ !== +кт, 'показ совпал с невидимым экстремумом');
  must(высотаСолнца(показ) > 0,
       `показ всё ещё под горизонтом: ${высотаСолнца(показ).toFixed(1)}°`);
  must(P.дискиВМиг(sun, moon, показ).overlap,
       'в миг показа диски уже разошлись — показывать нечего');
  /* и это именно НАИБОЛЬШАЯ доступная фаза: по краям видимого отрезка
     расстояние между центрами больше, то есть фаза мельче */
  const d = x => P.дискиВМиг(sun, moon, x).separationDeg;
  must(d(показ) < d(показ + 600000) && d(показ) < d(показ - 600000) ||
       d(показ) < d(показ + 600000) && высотаСолнца(показ - 600000) <= 0,
       'миг показа не наибольшая доступная фаза');
}

/* 8а. Москве шевелить нечего: её экстремум виден, и показ обязан
       остаться ровно им. Иначе поправка на видимость трогала бы и то,
       что и так в порядке. */
{
  place(55.8333, 37.6167);
  const мск = срок('solar-eclipse-here', Date.UTC(2026,7,12));
  must(высотаСолнца(+мск) > 0, 'живость: московский экстремум под горизонтом');
  must(P.observableInstant(рецепт('solar-eclipse-here').find, мск) === +мск,
       'видимый экстремум сдвинули');
}

/* 9. Вид покрытия — прочтение геометрии в максимум, а не отдельный
      поиск. Все три исхода на известных затмениях: полоса полной фазы
      12.08.2026 идёт по Исландии, кольцеобразная 26.01.2028 — по северу
      Бразилии, а Москва 02.08.2027 видит только частное. Мировой рецепт
      вида не называет вовсе: полоса ложится на поверхность Земли, и
      одна точка о ней не знает. */
{
  /* Вид читается в миг ПОКАЗА: называть затмение по фазе, которой
     отсюда не увидеть, — врать. Там, где экстремум виден, это тот же
     миг, и три опорных случая ниже как раз такие. */
  const вид = (id, la, lo, от) => { place(la,lo);
    const d = срок(id, от);
    return d && P.classifyEvent(рецепт(id).find, P.observableInstant(рецепт(id).find, d)); };
  must(вид('solar-eclipse-here', 64.13, -21.9,   Date.UTC(2026,7,1))  === 'total',
       'Рейкьявик 12.08.2026 — не полное');
  must(вид('solar-eclipse-here', -3.1, -60.02,   Date.UTC(2027,6,1))  === 'annular',
       'Манаус 26.01.2028 — не кольцеобразное');
  must(вид('solar-eclipse-here', 55.8333, 37.6167, Date.UTC(2026,7,12)) === 'partial',
       'Москва 02.08.2027 — не частное');
  place(64.13, -21.9);
  const мир = срок('solar-eclipse-next', Date.UTC(2026,7,1));
  must(P.classifyEvent(рецепт('solar-eclipse-next').find, мир) === null,
       'мировой рецепт назвал вид затмения, а не может');
}

/* 10. Прохождения — та же пара. Мировое прохождение Меркурия из Москвы
       видно, и здешний рецепт даёт тот же миг. Венера жёстче: оба
       ближайших прохождения (2117 и 2125) идут над Москвой ночью
       целиком, и первое видимое отсюда — только 2247 год. */
{
  place(55.8333, 37.6167);
  const мМир = срок('mercury-transit-next', Date.UTC(2026,7,12));
  const мЗдесь = срок('mercury-transit-here', Date.UTC(2026,7,12));
  must(мМир && мМир.toISOString().startsWith('2032-11-13'), `мировой Меркурий: ${мМир}`);
  must(мЗдесь && +мЗдесь === +мМир, `здешний Меркурий разошёлся с мировым: ${мЗдесь}`);
  must(высотаСолнца(+мЗдесь) > 0, 'здешнее прохождение Меркурия — при Солнце под горизонтом');
  const вМир = срок('venus-transit-next', Date.UTC(2026,7,12));
  const вЗдесь = срок('venus-transit-here', Date.UTC(2026,7,12));
  must(вМир && вМир.toISOString().startsWith('2117-12-11'), `мировая Венера: ${вМир}`);
  must(вЗдесь && вЗдесь.toISOString().startsWith('2247-06-11'), `здешняя Венера из Москвы: ${вЗдесь}`);
  must(вЗдесь && высотаСолнца(+вЗдесь) > 0, 'здешняя Венера — при Солнце под горизонтом');
}

/* 11. Парный запас, а не параллакс ближнего. Сход с центра Земли на
       поверхность двигает по небу И Луну, И Солнце: взаимное расстояние
       меняется на РАЗНОСТЬ их горизонтальных параллаксов. Разность
       меньше лунного параллакса на солнечный — около 8.7″, и на
       известных датах это ничего не меняет. Но у пары есть полоса
       шириной ровно в эти 8.7″, где прежний односторонний запас сказал
       бы «затмение есть», а верный говорит «нет».

       Случай строится нарочно: у ближайшего новолуния расстояние между
       центрами проходит через порог, и делением пополам берётся сам
       порог. Пороги считаются здесь СВОИМ счётом от своей константы —
       стенд не должен верить решателю на слово. */
{
  place(0, 0);
  const RE_KM = 6378.14, AU_KM = 149597870.7;
  const π = (distAu) => Math.asin(RE_KM/(distAu*AU_KM))*180/Math.PI;
  const геом = (t) => P.дискиВМиг(sun, moon, t);
  const верный = (g) => g.aRadiusDeg + g.bRadiusDeg + Math.abs(π(g.bDistAu) - π(g.aDistAu));
  const прежний = (g) => g.aRadiusDeg + g.bRadiusDeg + π(g.bDistAu);
  const принято = (t) => P.ПРИЁМКА["disc-overlap"](
    { value: { op: "angular-separation", a: sun, b: moon } }, t,
    { op: "disc-overlap", front: "b", fromBody: "earth" }, P.createFindContext(P.state.observer));
  /* ищем миг, где расстояние равно верному порогу */
  const мимо = (t) => геом(t).separationDeg - верный(геом(t));
  let a = Date.UTC(2026,7,12,17,48), b = Date.UTC(2026,7,13,6,0);
  must(мимо(a) < 0 && мимо(b) > 0, `порог не зажат: ${мимо(a).toFixed(4)} .. ${мимо(b).toFixed(4)}`);
  for (let i = 0; i < 60; i++){ const c = (a+b)/2; if (мимо(c) < 0) a = c; else b = c; }
  const порог = Math.round(b);
  /* внутри полосы шириной в солнечный параллакс: верный порог уже
     перейдён, прежний — ещё нет */
  const g0 = геом(порог);
  const полоса = прежний(g0) - верный(g0);
  must(полоса*3600 > 8 && полоса*3600 < 10,
       `полоса вышла ${(полоса*3600).toFixed(1)}″ вместо ~8.7″`);
  let внутри = null;
  for (let t = порог + 1000; t < порог + 600000; t += 1000){
    const g = геом(t);
    if (g.separationDeg > верный(g) && g.separationDeg < прежний(g)){ внутри = t; break; }
  }
  must(внутри, 'не нашлось мига между верным и прежним порогом');
  if (внутри){
    const g = геом(внутри);
    must(!принято(внутри),
         `в полосе разности приёмка сказала «да»: d ${g.separationDeg.toFixed(5)}, `
       + `верный ${верный(g).toFixed(5)}, прежний ${прежний(g).toFixed(5)}`);
    must(g.separationDeg < прежний(g),
         'живость: прежний односторонний запас тут сказал бы то же самое — случай не тот');
  }
  /* а чуть раньше порога — принято: граница именно там, где посчитана */
  must(принято(порог - 60000), 'до порога приёмка отвергла');
}

console.log(fails ? `\nFIND minimum: ПРОВАЛОВ ${fails}` : '\nFIND minimum: сходится');
process.exit(fails ? 1 : 0);
