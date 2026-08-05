import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return ()=>{}; },set:()=>true});
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:true,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1040,clientHeight:800,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={setInputViewport,state,SEARCH_INDEX,searchMatch,trigrams,similarity,aimAt,resolve,horizontal,NAMED_STARS,DEEPSKY,CONSTEL,
                        cam,view,updateView,draw,target:()=>target};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
вид(1040, 728, 2000/1040, { top: 112, bot: 148 }); P.cam.dome=true;
P.cam.date=new Date(Date.UTC(2026,6,29,21,0));
console.log(`каталог: ${P.NAMED_STARS.length} звёзд, ${P.DEEPSKY.length} объектов, ${P.CONSTEL.length} созвездий, всего записей ${P.SEARCH_INDEX.length}\n`);
// 1. сверка триграмм с pg_trgm
console.log('триграммы (сверка с show_trgm):');
for (const w of ["word","вега"]){
  const t=[...P.trigrams(w)].sort();
  console.log(`  show_trgm('${w}') = {${t.map(x=>'"'+x+'"').join(",")}}`);
}
console.log(`  similarity('вега','вего') = ${P.similarity(P.trigrams("вега"),P.trigrams("вего")).toFixed(4)}`);
console.log(`  similarity('word','word') = ${P.similarity(P.trigrams("word"),P.trigrams("word")).toFixed(4)}`);
console.log(`  similarity('abc','xyz')   = ${P.similarity(P.trigrams("abc"),P.trigrams("xyz")).toFixed(4)}`);

console.log('\nточные запросы:');
for (const q of ["вег","юпит","плея","орио","m31","cyg","медвед","vega","sirius","pleiad","jupiter","sombrero"]){
  const r=P.searchMatch(q);
  console.log(`  "${q}"`.padEnd(14)+`→ ${r.slice(0,2).map(e=>e.name+" / "+e.en).join(", ")||"ничего"}`);
}
console.log('\nс опечатками:');
for (const [q,want] of [["виги","Вега"],["бителгейзе","Бетельгейзе"],["юпетер","Юпитер"],
                        ["плеады","Плеяды (M45)"],["касиопея","Кассиопея"],["сомбреро","M104 Сомбреро"],
                        ["betelgeuze","Бетельгейзе"],["andromida","Андромеда"],["saturn","Сатурн"],
                        ["алдебаран","Альдебаран"],["полярнаяа","Полярная"],["орион","Орион"]]){
  const r=P.searchMatch(q);
  const first=r[0];
  const pos=r.findIndex(e=>e.name===want);
  const mark = pos===0 ? "первым" : pos>0 ? `на ${pos+1} месте` : "НЕ НАЙДЕНО";
  console.log(`  "${q}"`.padEnd(16)+`→ ${(first?first.name+" ("+(first.sim||0).toFixed(2)+")":"—").padEnd(28)} ${want}: ${mark}`);
}
console.log('\nнаведение (Москва, 29.07.2026 21:00 UT):');
for (const q of ["Вега","Юпитер","Плеяды","Сириус","Большая Медведица","Полярная"]){
  const e=P.searchMatch(q)[0];
  if(!e){ console.log(`  ${q}: не найдено`); continue; }
  const hh=P.aimAt(e);
  const back=P.horizontal(P.resolve(e).ra, P.resolve(e).dec);
  const err=Math.hypot(((back.az-P.cam.azimuthNorthDeg+540)%360-180)*Math.cos(back.alt*Math.PI/180), back.alt-P.cam.altitudeDeg);
  console.log(`  ${e.name.padEnd(20)} азимут ${((P.cam.azimuthNorthDeg+180)%360+360)%360|0}° от С, высота ${hh.alt.toFixed(1).padStart(6)}°  ошибка наведения ${err.toFixed(4)}°`);
}
{
  let bad=0;
  for (const q of ["Вега","Плеяды","Большая Медведица","Полярная","Альтаир"]){
    const e=P.searchMatch(q)[0]; if(!e) continue;
    const hh=P.aimAt(e);
    if (hh.alt > 5){
      const c=P.resolve(e), b=P.horizontal(c.ra,c.dec,c.now);
      const err=Math.hypot(((b.az-P.cam.azimuthNorthDeg+540)%360-180)*Math.cos(b.alt*Math.PI/180), b.alt-P.cam.altitudeDeg);
      if (err > 0.01){ console.error(`ПРОВАЛ: наведение на ${e.name} ошибается на ${err.toFixed(3)}°`); bad++; }
    }
  }
  if (bad) process.exit(1);
  console.log("наведение: все проверенные объекты точны лучше 0.01°");
}
