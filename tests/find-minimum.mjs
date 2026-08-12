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
src+=`\nglobalThis.__p={state,createEarthObserver,deriveSkyContext,horizontalIn,sunSeen,julianDay,
                        findEvent,evalValue,дискиВМиг,EVENTS:window.EVENTS};`;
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

/* 5. Местное затмение — это УВИДЕННОЕ затмение. Из Москвы ближайшее
      после 12.08.2026 — 02.08.2027: максимум самого 12.08.2026 приходится
      на 17:54 UT, когда Солнце в Москве уже под горизонтом. Из Рейкьявика
      то же самое затмение видно, и оно и находится. Это и есть разница
      между «диски пересеклись» и «здесь это видно». */
{
  const рецепт = P.EVENTS.find(e => e.id === 'solar-eclipse-next');
  must(!!рецепт, 'рецепт затмения пропал');
  const высотаСолнца = (t) => {
    const c = P.deriveSkyContext(new Date(t), P.state.observer);
    const s = P.sunSeen(P.julianDay(new Date(t)), P.state.observer);
    return P.horizontalIn(c, s.ra, s.dec, true).alt;
  };
  place(55.8333, 37.6167);
  const мск = P.findEvent(рецепт.find, new Date(Date.UTC(2026,7,12)));
  must(мск && мск.toISOString().startsWith('2027-08-02'), `из Москвы: ${мск}`);
  must(мск && высотаСолнца(мск.getTime()) > 0,
       `из Москвы Солнце под горизонтом: ${мск && высотаСолнца(мск.getTime()).toFixed(1)}°`);
  /* живость: без приёмки по горизонту нашлось бы именно 12.08.2026 */
  const без = P.findEvent({ ...рецепт.find, accept: рецепт.find.accept[0] },
                          new Date(Date.UTC(2026,7,12)));
  must(без && без.toISOString().startsWith('2026-08-12') && высотаСолнца(без.getTime()) < 0,
       `контроль: без горизонта ожидалось затмение под горизонтом, вышло ${без}`);
  place(64.13, -21.9);
  const рей = P.findEvent(рецепт.find, new Date(Date.UTC(2026,7,1)));
  must(рей && рей.toISOString().startsWith('2026-08-12') && высотаСолнца(рей.getTime()) > 0,
       `из Рейкьявика: ${рей}`);
}

console.log(fails ? `\nFIND minimum: ПРОВАЛОВ ${fails}` : '\nFIND minimum: сходится');
process.exit(fails ? 1 : 0);
