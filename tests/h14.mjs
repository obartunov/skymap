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
                        cam,rebuildFrame,draw,target:()=>target,кадр:()=>frame,горизонтальнаяТочка,aimCameraAltitude,
                        deriveSkyContext,horizontalIn,createMoonObserver};`;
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
/* ── Наводка (HORIZON-AIM-0) ────────────────────────────────────────
   ПРЕЖНИЙ ДОГОВОР «cam.altitudeDeg == высота объекта» УДАЛЁН: он
   проверял ошибочную реализацию. В Горизонте центр проекции лежит не в
   середине кадра, а на строке горизонта у нижней кромки, поэтому наклон,
   равный высоте объекта, клал найденное ровно на край экрана.

   Договор теперь такой: азимут наведён точно; объект стоит на оси
   экрана внутри неба и оторван от нижней кромки; где решение достижимо
   при нынешнем диапазоне камеры — объект у желаемой строки; где
   требуется наклон ниже нуля — наклон ровно 0, и место лучшее из
   достижимых. Диапазон камеры не расширяется, купол не меняется. */
console.log('\nнаведение в Горизонте (Москва, 29.07.2026 21:00 UT):');
{
  let плохо = 0;
  const жду = (c, m) => { if (!c){ console.error('ПРОВАЛ: ' + m); плохо++; } };
  const слой = () => {
    const к = P.кадр(), л = к.layout;
    return { к, верх: л.topInset, низ: л.h - л.botInset,
             центр: (л.topInset + (л.h - л.botInset))/2 };
  };
  const наведись = (q) => {
    const e = P.searchMatch(q)[0];
    if (!e){ console.error(`ПРОВАЛ: ${q} не найден`); плохо++; return null; }
    const h = P.aimAt(e); P.rebuildFrame();
    const с = слой();
    return { e, h, с, p: P.горизонтальнаяТочка(с.к, h.az, h.alt) };
  };
  const общее = (r) => {
    if (!r) return;
    const { e, h, с, p } = r;
    жду(Math.abs(((h.az - P.cam.azimuthNorthDeg + 540) % 360) - 180) < 1e-9,
        `${e.name}: азимут наведён мимо`);
    жду(!!p, `${e.name}: после наводки объект вне кадра вовсе`);
    if (!p) return;
    жду(Math.abs(p.x - с.к.flat.cx) < 1, `${e.name}: объект не на оси экрана, x ${p.x.toFixed(1)}`);
    жду(p.y > с.верх && p.y < с.низ,
        `${e.name}: объект вне неба, y ${p.y.toFixed(1)} при небе ${с.верх}..${с.низ}`);
    жду(с.низ - p.y > (с.низ - с.верх)*0.05,
        `${e.name}: объект прибит к нижней кромке, y ${p.y.toFixed(1)} при кромке ${с.низ}`);
    console.log(`  ${e.name.padEnd(20)} alt ${h.alt.toFixed(1).padStart(6)}°  наклон ${P.cam.altitudeDeg.toFixed(1).padStart(5)}°`
              + `  → y ${p.y.toFixed(0).padStart(5)} (желаемая ${с.центр}, кромка ${с.низ})`);
  };

  /* 1. Высокий объект: решение достижимо, объект у желаемой строки. */
  const высокий = наведись('Денеб');
  общее(высокий);
  if (высокий && высокий.p){
    жду(Math.abs(высокий.p.y - высокий.с.центр) < 1,
        `высокий объект не у желаемой строки: y ${высокий.p.y.toFixed(1)} против ${высокий.с.центр}`);
    жду(P.cam.altitudeDeg > 0.5, 'высокий объект: зажим сработал там, где решение достижимо');
  }

  /* 2. Средний объект: решение требует наклона ниже нуля, значит зажим.
     «Лучшее достижимое» проверяется прямо: перебором по всему
     допустимому диапазону — ближе к желаемой строке не кладёт никакой. */
  const средний = наведись('Арктур');
  общее(средний);
  if (средний && средний.p){
    жду(P.cam.altitudeDeg === 0, `средний объект: наклон ${P.cam.altitudeDeg}, ожидался зажим в 0`);
    жду(P.aimCameraAltitude(средний.h.alt, P.state.camera, средний.с.к.layout) === 0,
        'обратный расчёт не упёрся в зажим на среднем объекте');
    let лучший = null, лучшее = Infinity;
    for (let a = 0; a <= 90; a += 0.5){
      P.cam.altitudeDeg = a; P.rebuildFrame();
      const q = P.горизонтальнаяТочка(P.кадр(), средний.h.az, средний.h.alt);
      const d = q ? Math.abs(q.y - средний.с.центр) : Infinity;
      if (d < лучшее){ лучшее = d; лучший = a; }
    }
    жду(лучший === 0, `лучший достижимый наклон ${лучший}°, а зажим дал 0°`);
    P.aimAt(средний.e); P.rebuildFrame();
  }

  /* 3. Тихо и Земля — конкретный случай регресса, на телефонном экране,
     где он и был замечен. Прежнее правило клало Землю ровно на нижнюю
     кромку неба; новое поднимает её внутрь. */
  {
    const былНабл = P.state.observer, былМиг = P.state.time.instant;
    вид(390, 780, 3, { top: 0, bot: 96 });
    P.state.observer = P.createMoonObserver({ latitudeDeg: -43.31, longitudeEastDeg: -11.36 });
    P.state.time.instant = new Date(Date.UTC(2027, 1, 2, 18, 5));
    P.cam.zoom = 1; P.rebuildFrame();
    const з = P.кадр().sky.earthFromMoon;
    const h = P.horizontalIn(P.deriveSkyContext(P.state.time.instant, P.state.observer), з.ra, з.dec, true);
    const л = P.кадр().layout, низ = л.h - л.botInset, центр = (л.topInset + низ)/2;
    P.cam.azimuthNorthDeg = h.az;
    /* прежнее правило */
    P.cam.altitudeDeg = Math.max(0, Math.min(90, h.alt)); P.rebuildFrame();
    const до = P.горизонтальнаяТочка(P.кадр(), h.az, h.alt);
    /* новое: тот же общий расчёт, что зовёт aimAt, с тем же зажимом */
    P.cam.altitudeDeg = Math.max(0, Math.min(90,
      P.aimCameraAltitude(h.alt, P.state.camera, P.кадр().layout)));
    P.rebuildFrame();
    const после = P.горизонтальнаяТочка(P.кадр(), h.az, h.alt);
    console.log(`  Тихо, Земля 02.02.2027 18:05 UT: alt ${h.alt.toFixed(2)}° az ${h.az.toFixed(2)}°`
              + `, небо ${л.topInset}..${низ}`);
    console.log(`    ДО    y ${до.y.toFixed(1)}   ПОСЛЕ y ${после.y.toFixed(1)} при наклоне ${P.cam.altitudeDeg.toFixed(2)}°`);
    жду(Math.abs(h.alt - 41.02) < 0.05 && Math.abs(h.az - 18.74) < 0.05,
        `живость: Земля с Тихо ушла от контрольного места, alt ${h.alt.toFixed(2)} az ${h.az.toFixed(2)}`);
    жду(Math.abs(до.y - низ) < 1, `регресс не воспроизводится: прежнее правило дало y ${до.y.toFixed(1)}, а кромка ${низ}`);
    жду(P.cam.altitudeDeg === 0, `Тихо/Земля: наклон ${P.cam.altitudeDeg}, ожидался зажим в 0`);
    жду(после.y < низ - (низ - л.topInset)*0.2 && после.y > л.topInset,
        `Тихо/Земля: после наводки y ${после.y.toFixed(1)} — всё ещё у кромки`);
    P.state.observer = былНабл; P.state.time.instant = былМиг;
    вид(1040, 728, 2000/1040, { top: 112, bot: 148 });
    P.rebuildFrame();
  }

  /* 4. Карта не изменилась: там центр проекции и есть середина кадра,
     наклон по-прежнему равен высоте объекта. */
  {
    P.cam.dome = false;
    for (const q of ['Арктур', 'Денеб', 'Антарес']){
      const e = P.searchMatch(q)[0]; if (!e) continue;
      const h = P.aimAt(e);
      жду(Math.abs(P.cam.altitudeDeg - Math.max(-20, Math.min(90, h.alt))) < 1e-9,
          `Карта: наклон ${P.cam.altitudeDeg.toFixed(3)} уплыл от высоты ${h.alt.toFixed(3)}`);
      жду(P.aimCameraAltitude(h.alt, P.state.camera, P.кадр().layout) === h.alt,
          'Карта: обратный расчёт вмешался туда, где он не нужен');
    }
    P.cam.dome = true; P.rebuildFrame();
  }

  /* 5. Под горизонтом: наводка не поднимает объект в небо через
     поверхность — она лишь ставит камеру в допустимый край. */
  {
    const низкий = наведись('Антарес');
    if (низкий){
      жду(низкий.h.alt < 0, `живость: Антарес не под горизонтом (${низкий.h.alt.toFixed(1)}°)`);
      жду(P.cam.altitudeDeg === 0, `подгоризонтный: наклон ${P.cam.altitudeDeg}, ожидался 0`);
      жду(!низкий.p || низкий.p.y > низкий.с.низ,
          `подгоризонтный объект оказался в небе: y ${низкий.p && низкий.p.y.toFixed(1)} при линии ${низкий.с.низ}`);
      console.log(`  ${низкий.e.name.padEnd(20)} alt ${низкий.h.alt.toFixed(1).padStart(6)}°  остался под линией горизонта`);
    }
  }

  if (плохо) process.exit(1);
  console.log('наведение: азимут точен, объект в небе, зажим даёт лучшее достижимое место');
}
