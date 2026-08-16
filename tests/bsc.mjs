/* Метаданные BSC и карточка объекта: распаковка, обозначения,
   попадание указателя, поведение мыши и пальца. */
import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const html=h;
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
/* нарисованные подписи запоминаем вместе с местом: без места нельзя
   проверить, что имя не висит за краем холста без своего объекта */
let texts=[];
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{};
  if(k==='createRadialGradient'||k==='createLinearGradient') return ()=>({addColorStop(){}});
  if(k==='measureText') return t=>({width:String(t).length*7});
  if(k==='fillText'||k==='strokeText') return (s,x,y)=>{ texts.push({t:String(s),x,y}); };
  return (...a)=>{}; }, set:()=>true});
const listeners={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',
 innerHTML:'',hidden:true,offsetWidth:190,offsetHeight:90,children:[],
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1040,clientHeight:800,
 width:0,height:0,disabled:false,
 addEventListener(ev,f){ (listeners[id] ||= {})[ev] ??= []; listeners[id][ev].push(f); },
 removeEventListener(){},setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>ctx,
 setPointerCapture(){},releasePointerCapture(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]},
 getBoundingClientRect:()=>({left:0,top:0})};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.innerWidth=1040; global.innerHeight=800;
const timers=new Map(); let tid=0;
global.setTimeout=f=>{ timers.set(++tid,f); return tid; };
global.clearTimeout=id=>{ timers.delete(id); };
function flush(){ const fs_=[...timers.values()]; timers.clear(); fs_.forEach(f=>f()); }
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
        .replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
src+=`\nglobalThis.__cl={CLUSTERS,deriveClusterScene,deriveFrame,state};
globalThis.__sne=()=>SNE;
globalThis.__snfmt=formatSupernovaMark;
globalThis.__dso={DSO};
globalThis.__fig=()=>deriveFigureObjectTargets(deriveFrame(state,{w:inputVp.w,h:inputVp.h,topInset:0,botInset:0}).scene.figures, state.display, имя => { ctx.font = labelFont(13); return ctx.measureText(имя).width; });
globalThis.__p={tr,setLang,setInputViewport,кадр:()=>frame,_obsHelio,state,starRAAt,starDecAt,years:()=>frame.time.yearsFromJ2000,STARS,BSC,starLabel,starInfo,objectInfo,pickObject,cam,opt,
        rebuildFrame,draw,project,j2000ToCamera,NAMED_BY_STAR,magLimit:()=>magLimit,
        HOLES,horizontal,PLANETS,planetPos,julianDay,
        moonSeen,sunSeen,moonTopo,moonPhase,moonPos,MOON_BODY,setBodyEarth,moonOffset,earthHelio,
        state,createEarthObserver,createMoonObserver};`;
new Function(src)();
const P=globalThis.__p, C=globalThis.__card;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });

let fails=0;
const must=(c,m)=>{ if(!c) throw new Error(m); };
function check(name, fn){
  try { console.log(`  ok    ${name}  — ${fn()}`); }
  catch(e){ console.log(`  ПРОВАЛ ${name}: ${e.message}`); fails++; }
}
function fire(id, ev, o){ (listeners[id]?.[ev]||[]).forEach(f=>f(o)); }

const ВИД = вид(1040, 728, 2000/1040, { top: 112, bot: 148 }); P.cam.azimuthNorthDeg = 0; P.cam.altitudeDeg=40; P.cam.lat=55.833; P.cam.longitudeEastDeg = 37.617;
P.cam.date=new Date(Date.UTC(2026,0,15,21,0));
P.rebuildFrame();

console.log('распаковка BSC:');
check("полнота", () => {
  must(P.BSC, "BSCDATA не распаковался");
  must(P.BSC.hr.length === P.STARS.n, `HR ${P.BSC.hr.length} против звёзд ${P.STARS.n}`);
  must(new Set(P.BSC.hr).size === P.STARS.n, "HR повторяются");
  must(P.BSC.cns.length === 88 && P.BSC.cnsRu.length === 88, "созвездий не 88");
  must(P.BSC.spTab.length > 1900, `спектров ${P.BSC.spTab.length}, ожидалось больше 1900`);
  return `${P.STARS.n} звёзд, ${P.BSC.spTab.length} спектров, ${P.BSC.names.size} обозначений`;
});

const byhr = new Map(); for (let i=0;i<P.STARS.n;i++) byhr.set(P.BSC.hr[i], i);
/* эталон: HR -> обозначение, созвездие, спектр, расстояние в св. годах */
/* латинское имя созвездия — то, что стоит в обозначении звезды */
const LAT = {2491:"Canis Major", 7001:"Lyra", 2061:"Orion", 424:"Ursa Minor",
             1457:"Taurus", 5340:"Bootes"};
const REF = [
  [2491, "α CMa",  "Большой Пес",  "A1Vm",        8.7],
  [7001, "α Lyr",  "Лира",         "A0Va",       26.5],
  [2061, "α Ori",  "Орион",        "M1-2Ia-Iab", null],
  [ 424, "α UMi",  "Малая Медведица", "F7:Ib-II", null],
  [1457, "α Tau",  "Телец",        "K5+III",     67.9],
  [5340, "α Boo",  "Волопас",      "K1.5IIIFe-0.5", 36.2],
];
console.log('\nобозначения и карточка:');
check("эталонные звёзды", () => {
  for (const [hr, lab, cnsRu, sp, ly] of REF){
    const i = byhr.get(hr);
    must(i !== undefined, `HR ${hr} нет`);
    must(P.starLabel(i) === lab, `HR ${hr}: обозначение «${P.starLabel(i)}», ожидалось «${lab}»`);
    const rows = P.starInfo(i);
    const get = k => P.tr((rows.find(r=>P.tr(r.k)===k)||{}).v);
    must(get("созвездие") === `${cnsRu} · ${LAT[hr]}`,
         `HR ${hr}: созвездие «${get("созвездие")}», ожидалось «${cnsRu} · ${LAT[hr]}»`);
    must(get("спектр").startsWith(sp), `HR ${hr}: спектр «${get("спектр")}», ожидалось «${sp}»`);
    must(get("HR") === String(hr), `HR ${hr}: в карточке HR «${get("HR")}»`);
    if (ly !== null){
      const d = parseFloat(get("расстояние"));
      must(Math.abs(d-ly) <= Math.max(1.5, ly*0.06),
           `HR ${hr}: расстояние ${get("расстояние")}, ожидалось около ${ly} св. лет`);
    }
  }
  return `${REF.length} звезды: обозначение, созвездие, спектр, расстояние`;
});
check("имя собственное поверх обозначения", () => {
  const i = byhr.get(2491);
  const r = P.starInfo(i)[0];
  must(P.tr(r.head) === "Сириус", `заголовок «${P.tr(r.head)}», ожидался «Сириус»`);
  must(P.tr(r.sub).includes("α CMa") && P.tr(r.sub).includes("Sirius"), `подпись «${P.tr(r.sub)}»`);
  must(P.NAMED_BY_STAR.size >= 75, `сшито имён ${P.NAMED_BY_STAR.size}, ожидалось не меньше 75`);
  return `Сириус: ${r.sub}`;
});
check("собственные движения", () => {
  /* Каталог даёт места на J2000; при уходе в прошлое звёзды обязаны
     разойтись. Проверяем по опубликованным движениям: Арктур
     2.28"/год, Groombridge 1830 — 7.06"/год. */
  const arc = byhr.get(5340), gro = byhr.get(4550);
  must(arc !== undefined && gro !== undefined, "нет HR 5340 или 4550");
  const at = (i, year) => {
    P.cam.date = new Date(Date.UTC(year,0,1));
    P.rebuildFrame();
    return {ra: P.starRAAt(i, P.years()), dec: P.starDecAt(i, P.years())};
  };
  const sep = (a,b) => Math.hypot((b.ra-a.ra)*15*Math.cos(a.dec*Math.PI/180),
                                  b.dec-a.dec)*3600;
  const a0 = at(arc, 2000), a1 = at(arc, 3000);
  const d = sep(a0, a1);
  must(Math.abs(d - 2280) < 120, `Арктур за 1000 лет прошёл ${d.toFixed(0)}", ожидалось около 2280"`);
  const g = sep(at(gro, 2000), at(gro, 3000));
  must(Math.abs(g - 7060) < 300, `Groombridge 1830 прошёл ${g.toFixed(0)}", ожидалось около 7060"`);
  /* на сегодняшнюю дату поправка ничтожна и место совпадает с каталожным */
  const now = at(arc, 2026);
  must(sep(now, {ra:P.STARS.ra[arc], dec:P.STARS.dec[arc]}) < 70,
       "на наше время поправка не должна заметно двигать звезду");
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0)); P.rebuildFrame();
  return `Арктур ${(d/3600).toFixed(2)}° за тысячу лет, Groombridge ${(g/3600).toFixed(2)}°`;
});
check("Ковш за тысячу лет почти не меняется", () => {
  /* Ходовое поверье — «в древности Ковш выглядел иначе». За тысячу лет
     его звёзды уходят на считанные угловые минуты: пять средних летят
     вместе, это одно движущееся скопление. Заметная перестройка — это
     десятки тысяч лет, куда наши прецессия и каталог уже не годятся. */
  const DIP = [4301,4295,4554,4660,4905,5054,5191];
  const pos = year => {
    P.cam.date = new Date(Date.UTC(year,0,1)); P.rebuildFrame();
    return DIP.map(hr => { const i = byhr.get(hr); return [P.starRAAt(i, P.years()), P.starDecAt(i, P.years())]; });
  };
  const sep = (a,b) => Math.hypot((b[0]-a[0])*15*Math.cos(a[1]*Math.PI/180), b[1]-a[1])*60;
  const now = pos(2026), then = pos(1000);
  const worst = Math.max(...DIP.map((_,k) => sep(now[k], then[k])));
  must(worst < 5, `к 1000 году звезда Ковша ушла на ${worst.toFixed(1)}′ — больше пяти`);
  must(worst > 0.5, `Ковш не сдвинулся вовсе (${worst.toFixed(2)}′) — движения не применяются`);
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0)); P.rebuildFrame();
  return `наибольший уход ${worst.toFixed(1)}′ за тысячу лет`;
});
check("созвездие есть у каждой звезды", () => {
  /* раньше строка созвездия была лишь у трети — у тех, чьё обозначение
     содержит код; теперь созвездие берётся из границ */
  let без = 0, всего = 0;
  for (let i = 0; i < P.STARS.n; i += 37){
    всего++;
    const c = P.starInfo(i).find(r => P.tr(r.k) === "созвездие");
    if (!c || !/ · /.test(P.tr(c.v))) без++;
  }
  must(без === 0, `без созвездия ${без} из ${всего}`);
  /* ро Орла ушла собственным движением в Дельфина, имя осталось прежним */
  const rho = byhr.get(7724);
  const rows = P.starInfo(rho);
  must(P.starLabel(rho) === "ρ Aql", `обозначение «${P.starLabel(rho)}»`);
  must(P.tr(rows.find(r => P.tr(r.k) === "созвездие").v) === "Дельфин · Delphinus",
       `созвездие ро Орла: ${P.tr(rows.find(r => P.tr(r.k) === "созвездие").v)}`);
  return `${всего} звёзд подряд — у всех есть созвездие; ро Орла в Дельфине`;
});
check("безымянная звезда опознаётся по HR", () => {
  let i = -1;
  for (let k=0;k<P.STARS.n;k++) if (!P.BSC.names.get(k)){ i=k; break; }
  must(i >= 0, "все звёзды с обозначениями — так не бывает");
  must(/^HR \d+$/.test(P.starLabel(i)), `метка «${P.starLabel(i)}»`);
  const rows = P.starInfo(i);
  must(rows.some(r=>P.tr(r.k)==="спектр"), "у безымянной нет спектра");
  return `${P.starLabel(i)}, ${P.tr((rows.find(r=>P.tr(r.k)==="спектр")||{}).v)}`;
});
check("кратность и переменность", () => {
  /* байт Multiple в BSC — не «звезда двойная вообще», а метка из
     каталогов двойных (Worley, Innes, Rossiter, спекл, покрытия,
     астрометрия). У Алголя он пуст, хотя затменная двойная: его
     двойственность оттуда не идёт. Поэтому кратность проверяем на
     альфе Центавра (метка W), переменность — на Алголе. */
  const acen = byhr.get(5459), alg = byhr.get(936);
  must(acen !== undefined && alg !== undefined, "нет HR 5459 или 936");
  must(P.starInfo(acen).some(r=>P.tr(r.v)==="кратная"), "альфа Центавра не отмечена кратной");
  must(P.starInfo(alg).some(r=>P.tr(r.v)==="переменная"), "Алголь не отмечен переменным");
  must(!P.starInfo(byhr.get(2491)).some(r=>P.tr(r.v)==="кратная"),
       "у Сириуса взялся флаг кратности, которого в BSC нет");
  return "альфа Центавра кратная, Алголь переменный, у Сириуса флагов нет";
});
check("T CrB: вспышечная величина исправлена поправкой", () => {
  /* В BSC у T CrB (HR 5958) стоит V=2.0 — блеск вспышки. Без поправки
     карта рисовала в Северной Короне звезду второй величины, которой в
     небе нет. Поправка ставит блеск покоя, и звезда уходит за предел. */
  const i = byhr.get(5958);
  must(i !== undefined, "HR 5958 нет");
  must(Math.abs(P.STARS.mag[i] - 9.8) < 0.06, `величина ${P.STARS.mag[i]}, ожидалась 9.8`);
  const rows = P.starInfo(i);
  must(P.tr((rows.find(r=>P.tr(r.k)==="в BSC")||{}).v) === "2.0\u1D50", "карточка не показывает каталожную величину");
  const n = rows.find(r=>r.note !== undefined);
  must(n && n.note.includes("вспышк"), "нет пояснения о вспышке");
  must(n.year >= 1992 && n.url.startsWith("http"), "у поправки нет источника с годом и ссылкой");
  must(P.STARS.mag[i] > 8, "звезда всё ещё ярче предела карты");
  return `HR 5958: ${P.STARS.mag[i].toFixed(1)}\u1D50 вместо каталожных 2.0\u1D50`;
});
check("Бетельгейзе: спутник из поправки", () => {
  const i = byhr.get(2061);
  const rows = P.starInfo(i);
  must(Math.abs(P.STARS.mag[i] - 0.5) < 0.06, "величина Бетельгейзе изменилась, а не должна");
  must(rows.some(r=>P.tr(r.v) === "кратная"), "не отмечена кратной");
  const n = rows.find(r=>r.note !== undefined);
  must(n && n.note.includes("спутник"), "нет пояснения о спутнике");
  must(n.src.includes("ESO") && n.year === 2026, `источник «${n && n.src}», год ${n && n.year}`);
  return `${n.src}, ${n.year}`;
});

console.log('\nпопадание указателя:');
function screenOf(i){
  const v = P.j2000ToCamera(P.STARS.ra[i], P.STARS.dec[i]);
  /* Отсекаем ровно тем же условием, что и отрисовка с pickObject: alt<0
     — под горизонтом, y<=view.cut — за спиной. Без второго условия
     стенд брал звезду, которой на карте нет, но проекция всё равно
     давала ей правдоподобные экранные координаты, и требовал найти её
     указателем. Провал зависел от времени суток: сейчас так попал α Boo. */
  if (v.alt < 0 || v.y <= К().projection.cut) return null;
  const p = {x:0,y:0}; P.project(v, p);
  const dpr = ВИД.dpr;
  return {x: p.x/dpr, y: p.y/dpr, alt: v.alt};
}
check("звезда под указателем находится", () => {
  P.draw();          // указатель судит по ПОКАЗАННОМУ кадру (V4)
  let done = 0, tried = 0;
  for (let i=0;i<P.STARS.n && done<12;i++){
    if (P.STARS.mag[i] > 3) continue;
    const s = screenOf(i);
    if (!s || s.x<40 || s.y<40 || s.x>1000 || s.y>760) continue;
    tried++;
    const o = C.pick(s.x, s.y);
    must(o && o.kind === "звезда", `на месте звезды ${P.starLabel(i)} ничего не найдено`);
    /* у тесных пар вроде гамма-1 и гамма-2 Андромеды упакованные
       координаты совпадают, и какая из них окажется ближе — дело
       округления. Требуем либо ту же звезду, либо не слабее, либо
       стоящую практически там же. */
    const same = o.i === i;
    const near = Math.hypot((P.STARS.ra[o.i]-P.STARS.ra[i])*15
                            *Math.cos(P.STARS.dec[i]*Math.PI/180),
                            P.STARS.dec[o.i]-P.STARS.dec[i]) < 0.02;
    must(same || near || P.STARS.mag[o.i] <= P.STARS.mag[i],
         `вместо ${P.starLabel(i)} найдена более слабая ${P.starLabel(o.i)}`);
    done++;
  }
  must(tried >= 6, `проверено всего ${tried} звёзд — кадр пуст, стенд бесполезен`);
  return `${done} ярких звёзд опознаны на своих местах`;
});
check("пустое место не даёт объекта", () => {
  let empty = 0;
  for (let y=100; y<700 && empty<3; y+=37)
    for (let x=100; x<900; x+=41){
      if (C.pick(x,y) === null){ empty++; break; }
    }
  must(empty >= 3, "во всём кадре нет ни одной пустой точки — порог захвата велик");
  return "на пустом месте карточка не появляется";
});

console.log('\nповедение мыши и пальца:');
check("мышь: наведение показывает и убирает", () => {
  let i = -1, s = null;
  for (let k=0;k<P.STARS.n;k++){
    if (P.STARS.mag[k] > 2) continue;
    const q = screenOf(k);
    if (q && q.x>60 && q.y>60 && q.x<980 && q.y<740){ i=k; s=q; break; }
  }
  must(i >= 0, "в кадре нет яркой звезды");
  C.hide();
  fire("sky","pointermove",{pointerType:"mouse", clientX:s.x, clientY:s.y});
  must(C.shown(), "карточка не появилась под курсором");
  must(!els["card"].hidden, "элемент карточки скрыт");
  must(els["card"].innerHTML.includes(P.starLabel(i)) ||
       els["card"].innerHTML.length > 20, "карточка пуста");
  fire("sky","pointermove",{pointerType:"mouse", clientX:5, clientY:770});
  must(!C.shown(), "карточка не убралась при уходе с объекта");
  return `наведение на ${P.starLabel(i)}`;
});
check("карточка не под пальцем", () => {
  /* палец закрывает и то, что под ним, и то, что ниже: карточка обязана
     встать слева и выше точки касания */
  const W = 1040, H = 800, w = 190, h = 90;      // заглушка даёт эти размеры
  const box = els["card"];
  const at = (cx, cy) => {
    C.hide();
    C.show({kind:"звезда", i: byhr.get(2491)}, cx, cy, true);
    return {x: parseFloat(box.style.left), y: parseFloat(box.style.top)};
  };
  let p = at(600, 500);
  must(p.x + w <= 600, `карточка справа от пальца: правый край ${p.x + w} против ${600}`);
  must(p.y + h <= 500, `карточка ниже пальца: нижний край ${p.y + h} против ${500}`);
  /* у левого края уходит вправо, а не вылезает за экран */
  p = at(20, 500);
  must(p.x >= 6, `вылезла за левый край: ${p.x}`);
  must(p.x >= 20, "у левого края должна уйти вправо от пальца");
  /* у верхнего края опускается ниже, а не залезает под шапку */
  p = at(600, 30);
  must(p.y >= 6, `вылезла за верх: ${p.y}`);
  must(p.y >= 30, "у верхнего края должна уйти вниз от пальца");
  /* мышью — по-прежнему справа-снизу: курсор ничего не закрывает */
  C.hide();
  C.show({kind:"звезда", i: byhr.get(2491)}, 600, 500);
  must(parseFloat(box.style.left) > 600 && parseFloat(box.style.top) > 500,
       "для мыши карточка ушла со своего места");
  C.hide();
  return "слева и выше пальца, у краёв отступает";
});
check("подпись не висит без объекта", () => {
  /* Купол показывает дальше 90° от направления взгляда — иначе над
     зенитом чернела бы четверть экрана. Планета при этом может уехать за
     край холста совсем, а её имя всё равно прижималось к кромке: имя без
     планеты. Проверяем каждое нарисованное имя светила: рядом обязан
     быть его кружок. Метки сторон света — исключение, это компас. */
  P.cam.dome = true; P.cam.zoom = 1; P.opt.sun = true; P.opt.moon = true; P.opt.pl = true; P.opt.nam = true;
  const имена = new Set(["Меркурий","Венера","Марс","Юпитер","Сатурн","Уран","Нептун","Солнце","Луна"]);
  let проверено = 0, случай = 0;
  /* Первое положение подобрано так, что Уран уходит на две с половиной
     сотни пикселей ниже холста, но проходит порог видимости: ровно тот
     случай, когда имя прижималось к кромке без своей планеты. */
  for (const [alt, az, месяц] of [[80,300,9],[0,0,6],[40,0,6],[70,90,6],[20,270,6]]){
    P.cam.date = new Date(Date.UTC(2026, месяц, 15, 21, 0));
    P.cam.altitudeDeg = alt; P.cam.azimuthNorthDeg = az;
    P.rebuildFrame();
    /* планеты берём из сцены кадра: skyPoint больше нет — граница
       экрана уже решена сценой (hiddenReason outside-viewport) */
    const кадрП = globalThis.__cl.deriveFrame(globalThis.__cl.state,
      ВИД);
    for (const п of кадрП.scene.planets)
      if (п.hiddenReason === "outside-viewport") случай++;
    texts = []; P.draw();
    /* Мерить положение самой подписи бесполезно: светила и планеты у края
       ПРИЖИМАЮТСЯ к кромке, и координата всегда окажется внутри холста.
       Спрашиваем иначе: у каждого нарисованного имени обязана быть своя
       планета, и она обязана быть в кадре. */
    const где = new Map();
    for (const п of кадрП.scene.planets)
      где.set(п.name, п.glyph === "disc" ? { x: п.screen.x, y: п.screen.y } : null);
    for (const t of texts){
      if (!имена.has(t.t) || !где.has(t.t)) continue;
      проверено++;
      const o = где.get(t.t);
      must(o, `«${t.t}» подписано, а самой планеты в небе нет`);
      must(o.x > -60 && o.x < ВИД.w + 60 && o.y > -60 && o.y < ВИД.h + 60,
           `«${t.t}» подписано, а планета за краем холста: ${o.x.toFixed(0)},${o.y.toFixed(0)} при ${ВИД.w}x${ВИД.h}`);
    }
  }
  must(случай > 0, "ни одна планета не ушла за холст — стенд ничего не проверил");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  return `${проверено} подписей светил в пяти положениях, ${случай} планет за краем холста`;
});
check("ось жеста выбирается один раз", () => {
  /* Пока наклон почти ничего не двигал, косые смахивания сходили с рук.
     Теперь он двигает столько же, сколько поворот, и всякий случайный
     уклон пальца уводил высоту: ведёшь вбок — «начинает меняться
     высота». Ось выбирается один раз за жест по накопленному пути. */
  P.cam.dome = true; P.cam.zoom = 1;
  const жест = (dx, dy) => {
    P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 20;
    const ev = {pointerType:"touch", pointerId:5, clientX:400, clientY:300,
                preventDefault(){}, stopPropagation(){}};
    fire("sky","pointerdown",ev);
    for (let i=1;i<=6;i++)
      fire("sky","pointermove",{...ev, clientX:400+dx*i/6, clientY:300+dy*i/6});
    fire("sky","pointerup",{...ev, clientX:400+dx, clientY:300+dy});
    return {az: P.cam.azimuthNorthDeg, alt: P.cam.altitudeDeg};
  };
  const вбок = жест(120, 15);
  must(Math.abs(вбок.alt - 20) < 0.01, `вбок с уклоном увёл высоту на ${(вбок.alt-20).toFixed(1)}°`);
  must(Math.abs(вбок.az - 180) > 1, "вбок не повернуло небо");
  const вверх = жест(15, 120);
  must(Math.abs(вверх.az - 180) < 0.01, `вверх с уклоном повернуло небо на ${(вверх.az-180).toFixed(1)}°`);
  must(Math.abs(вверх.alt - 20) > 1, "вверх не наклонило небо");
  // по косой обе оси остаются свободными: жест явно диагональный
  const косо = жест(100, 100);
  must(Math.abs(косо.az - 180) > 1 && Math.abs(косо.alt - 20) > 1,
       `по косой: az ${(косо.az-180).toFixed(1)}, alt ${косо.alt.toFixed(1)}`);
  P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 30; P.rebuildFrame(); P.draw();
  return "вбок — только поворот, вверх — только наклон, по косой — свободно";
});
check("небо идёт за пальцем по вертикали", () => {
  /* Горизонт отпущен ради этого. Прежде он был прибит к постоянной
     строке, и вместе с независимостью масштаба от наклона это значило,
     что наклон вообще не двигает картину: за весь ход от 0 до 70° звезда
     уходила на шесть десятков пикселей и возвращалась. */
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.cam.zoom = 1;
  P.rebuildFrame(); P.draw();
  const dpr = ВИД.dpr;
  const cx = К().projection.cx/dpr, cy = К().projection.cy/dpr;
  let k = -1, best = 1e9;
  for (let i=0;i<P.STARS.n;i++){
    if (P.STARS.mag[i] > 3.5) continue;
    const q = screenOf(i);
    if (!q) continue;
    const d = Math.hypot(q.x-cx, q.y-cy);
    if (d < best && q.y > 120 && q.y < 620){ best = d; k = i; }
  }
  must(k >= 0, "в кадре нет подходящей звезды");
  const was = screenOf(k);
  const ev = {pointerType:"touch", pointerId:4, clientX:500, clientY:400,
              preventDefault(){}, stopPropagation(){}};
  fire("sky","pointerdown",ev);
  fire("sky","pointermove",{...ev, clientY:460});
  fire("sky","pointerup",{...ev, clientY:460});
  P.rebuildFrame(); P.draw();
  const now = screenOf(k);
  must(now, "звезда ушла из кадра");
  must(now.y > was.y, `палец вниз на 60, а звезда с ${was.y.toFixed(0)} на ${now.y.toFixed(0)}`);
  const шаг = now.y - was.y;
  must(Math.abs(шаг - 60) < 18, `палец на 60 px, небо на ${шаг.toFixed(0)} px`);
  // и горизонт при подъёме взгляда уходит вниз, а не стоит
  P.cam.altitudeDeg = 0; P.rebuildFrame();
  const h0 = К().projection.cy + К().projection.K*Math.tan(0);
  P.cam.altitudeDeg = 45; P.rebuildFrame();
  const h45 = К().projection.cy + К().projection.K*Math.tan(45*Math.PI/360);
  must(h45 > h0 + К().projection.K*0.3, `горизонт с ${h0.toFixed(0)} только на ${h45.toFixed(0)}`);
  P.cam.altitudeDeg = 30; P.rebuildFrame(); P.draw();
  return `палец на 60 px — небо на ${шаг.toFixed(0)} px, горизонт уходит вниз`;
});
check("небо идёт за пальцем по горизонтали", () => {
  /* Скорость протяжки берётся из самой проекции: точка на угловом
     расстоянии θ ложится на радиус K·tan(θ/2), значит у центра пиксель
     стоит 2/K радиан. Прежняя формула для купола брала 180°, делённые на
     ширину окна, и промахивалась вдвое: в портрете небо убегало от
     пальца, в ландшафте отставало.
     По вертикали в куполе небо почти не идёт — это следствие двух правил
     разом (горизонт прибит, масштаб не зависит от наклона), а не ошибка
     расчёта; проверять тут нечего, пока владелец не решил, что развязать. */
  P.cam.dome = true; P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 180; P.cam.zoom = 1;
  P.rebuildFrame(); P.draw();
  /* Звезду берём БЛИЖАЙШУЮ К ЦЕНТРУ ВИДА. Поворот по азимуту идёт вокруг
     зенита, и звезда у верхнего края почти стоит на месте — на такой
     мерить скорость протяжки бессмысленно. Скорость задана для центра. */
  const dpr = ВИД.dpr;
  const cx = К().projection.cx/dpr, cy = К().projection.cy/dpr;
  let k = -1, best = 1e9;
  for (let i=0;i<P.STARS.n;i++){
    if (P.STARS.mag[i] > 3.5) continue;
    const q = screenOf(i);
    if (!q) continue;
    const d = Math.hypot(q.x-cx, q.y-cy);
    if (d < best && q.x>60 && q.y>60 && q.x<980 && q.y<680){ best = d; k = i; }
  }
  must(k >= 0, "в кадре нет подходящей звезды");
  must(best < 200, `ближайшая звезда в ${best.toFixed(0)} px от центра вида`);
  const was = screenOf(k);
  const ev = {pointerType:"touch", pointerId:3, clientX:500, clientY:400,
              preventDefault(){}, stopPropagation(){}};
  fire("sky","pointerdown",ev);
  fire("sky","pointermove",{...ev, clientX:560});
  fire("sky","pointerup",{...ev, clientX:560});
  P.rebuildFrame(); P.draw();
  const now = screenOf(k);
  must(now, "звезда ушла из кадра");
  must(now.x > was.x, `палец вправо на 60, а звезда с ${was.x.toFixed(0)} на ${now.x.toFixed(0)}`);
  const шаг = now.x - was.x;
  must(Math.abs(шаг - 60) < 15, `палец на 60 px, небо на ${шаг.toFixed(0)} px`);
  P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  return `небо идёт за пальцем: 60 px пальца — ${шаг.toFixed(0)} px неба`;
});
check("палец: тап по объекту даёт карточку", () => {
  /* Самое ожидаемое действие — ткнуть в звезду — было отдано самому
     неочевидному жесту: пальцем требовалось долгое нажатие, а мышью
     хватало наведения. Один жест значил разное на разных устройствах.
     Теперь тап по объекту даёт карточку, тап по пустому месту — убирает. */
  let s = null;
  for (let k=0;k<P.STARS.n;k++){
    if (P.STARS.mag[k] > 2) continue;
    const q = screenOf(k);
    if (q && q.x>60 && q.y>60 && q.x<980 && q.y<740){ s=q; break; }
  }
  must(s, "в кадре нет яркой звезды");
  const azWas = P.cam.azimuthNorthDeg, altWas = P.cam.altitudeDeg;   // протяжки ниже вертят небо
  C.hide(); timers.clear();
  const ev={pointerType:"touch", pointerId:1, clientX:s.x, clientY:s.y,
            preventDefault(){}, stopPropagation(){}};
  fire("sky","pointerdown",ev);
  fire("sky","pointerup",ev);                 // короткий тап по звезде
  must(C.shown(), "тап по звезде карточку не показал");
  // тап по пустому месту — карточку убирает и ничего не открывает
  const empty={...ev, clientX: 12, clientY: 760};
  fire("sky","pointerdown",empty);
  fire("sky","pointerup",empty);
  must(!C.shown(), "тап по пустому месту не убрал карточку");
  // протяжка карточку не открывает: это поворот неба, а не выбор объекта
  fire("sky","pointerdown",ev);
  fire("sky","pointermove",{...ev, clientX: s.x+40, clientY: s.y+40});
  fire("sky","pointerup",{...ev, clientX: s.x+40, clientY: s.y+40});
  must(!C.shown(), "поворот карты открыл карточку");
  /* Потерянный pointerup не должен ломать тап навсегда. Общий счётчик
     протяжки из input.js обнуляется, только когда карта считает, что
     пальцев на ней не осталось; стоит одному отпусканию потеряться — а
     оно теряется, если браузер отобрал захват указателя, — и счётчик
     залипал выше порога, после чего карточка не открывалась уже никогда. */
  C.hide();
  /* Вид возвращаем: протяжка выше повернула небо, и звезда ушла из-под
     пальца — иначе стенд провалился бы по другой причине. */
  P.cam.azimuthNorthDeg = azWas; P.cam.altitudeDeg = altWas; P.rebuildFrame(); P.draw();
  fire("sky","pointerdown",{...ev, pointerId: 7, clientX: 300, clientY: 300});
  fire("sky","pointerdown",ev);
  fire("sky","pointerup",ev);
  must(C.shown(), "после потерянного касания тап перестал открывать карточку");
  /* Телефон следом за касанием шлёт совместимостные события мыши — тот же
     экран, но pointerType уже mouse. Наведение мышью карточку прячет или
     переставляет, и открытая тапом карточка гасла в тот же миг: со
     стороны выглядело, будто нажатие не работает вовсе. */
  C.hide();
  P.cam.azimuthNorthDeg = azWas; P.cam.altitudeDeg = altWas; P.rebuildFrame(); P.draw();
  fire("sky","pointerdown",ev);
  fire("sky","pointerup",ev);
  must(C.shown(), "тап карточку не открыл");
  fire("sky","pointermove",{pointerType:"mouse", clientX: s.x + 3, clientY: s.y + 3});
  must(C.shown(), "карточка погасла от совместимостного события мыши");
  fire("sky","pointerleave",{pointerType:"mouse"});
  must(C.shown(), "карточка погасла от совместимостного увода мыши");
  /* Запасной путь: click приходит после тапа во всех браузерах и не
     зависит от указательных событий. Если те до нас не дошли, карточка
     всё равно откроется. */
  C.hide();
  fire("sky","click",{clientX: s.x, clientY: s.y});
  must(C.shown(), "click по объекту карточку не открыл");
  C.hide();
  return "тап, click и защита от совместимостной мыши";
});
check("мышь: во время протяжки карточки нет", () => {
  const ev={pointerType:"mouse", pointerId:2, clientX:500, clientY:400,
            preventDefault(){}, stopPropagation(){}};
  C.hide();
  fire("sky","pointerdown",ev);               // палец на карте — pts заполнился
  fire("sky","pointermove",{pointerType:"mouse", clientX:500, clientY:400});
  must(!C.shown(), "карточка вылезла посреди поворота карты");
  fire("sky","pointerup",ev);
  return "поворот карты карточкой не перебивается";
});

check("Мицар и Алькор: зум их разводит", () => {
  /* Ради этого зум в Горизонте и заведён: 11.8′ при обычном взгляде —
     около двух пикселей, пара сливается со звёздными кружками. Зум это
     прибор, бинокль; требуем, чтобы к десяти кратам пара разошлась на
     заметное расстояние, а при единице оставалась слитной. */
  const mi = byhr.get(5054), al = byhr.get(5062);
  P.cam.dome = true; P.cam.zoom = 1;
  P.cam.date = new Date(Date.UTC(2026,2,20,22,0));
  P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 45;
  const gap = () => {
    P.rebuildFrame();
    const a={x:0,y:0}, b={x:0,y:0};
    const va=P.j2000ToCamera(P.STARS.ra[mi],P.STARS.dec[mi]);
    if (va.alt<0 || va.y<=К().projection.cut) return null;
    P.project(va,a);
    const vb=P.j2000ToCamera(P.STARS.ra[al],P.STARS.dec[al]);
    if (vb.alt<0 || vb.y<=К().projection.cut) return null;
    P.project(vb,b);
    return Math.hypot(a.x-b.x,a.y-b.y)/(ВИД.dpr);   // в CSS-пикселях
  };
  const g1 = gap();
  must(g1 !== null, "пара не в кадре — стенд бесполезен");
  must(g1 < 4, `при обычном взгляде пара разнесена на ${g1.toFixed(1)} px — уже различима`);
  P.cam.zoom = 10;
  const g10 = gap();
  must(g10 > 8, `на десяти кратах пара разнесена всего на ${g10.toFixed(1)} px`);
  must(Math.abs(g10/g1 - 10) < 0.6, `увеличение дало ${(g10/g1).toFixed(1)}x вместо 10x`);
  P.cam.zoom = 1; P.cam.altitudeDeg = 0; P.rebuildFrame();
  return `глазом ${g1.toFixed(1)} px, в бинокль ${g10.toFixed(0)} px`;
});
check("Мицар и Алькор: пара и заметка", () => {
  const mi = byhr.get(5054), al = byhr.get(5062);
  must(mi !== undefined && al !== undefined, "в каталоге нет Мицара или Алькора");
  /* обе звезды обязаны быть именованы: смысл в паре, а не в одной звезде */
  must(P.NAMED_BY_STAR.get(mi)?.[0] === "Мицар", "Мицар без имени");
  must(P.NAMED_BY_STAR.get(al)?.[0] === "Алькор", "Алькор без имени");
  const sep = Math.hypot((P.STARS.ra[al]-P.STARS.ra[mi])*15
                         *Math.cos(P.STARS.dec[mi]*Math.PI/180),
                         P.STARS.dec[al]-P.STARS.dec[mi])*60;
  must(Math.abs(sep - 11.8) < 0.6, `разделение ${sep.toFixed(2)}′, ожидалось 11.8′`);
  /* заметка о проверке зрения висит на обеих */
  for (const [who, i] of [["Мицар", mi], ["Алькор", al]]){
    const n = P.starInfo(i).find(r => r.note !== undefined);
    must(n && /зрени/.test(n.note), `${who}: нет заметки о проверке зрения`);
    must(n.year >= 1500 && n.url.startsWith("http"), `${who}: у заметки нет источника`);
  }
  /* Алькор слабее Мицара — иначе перепутаны местами */
  must(P.STARS.mag[al] > P.STARS.mag[mi],
       `Алькор ${P.STARS.mag[al]}, Мицар ${P.STARS.mag[mi]} — перепутаны`);
  return `${sep.toFixed(1)}′, ${P.STARS.mag[mi].toFixed(1)}\u1D50 и ${P.STARS.mag[al].toFixed(1)}\u1D50`;
});

check("калмыцкие имена", () => {
  const dub = byhr.get(4301);            // Дубхе — звезда Большой Медведицы
  must(dub !== undefined, "нет HR 4301");
  const rows = P.starInfo(dub);
  /* каталожные имена в первой строке ячейки, народное — во второй */
  const c = rows.find(r => P.tr(r.k) === "созвездие");
  must(c && P.tr(c.v) === "Большая Медведица · Ursa Major", `строка созвездия: ${c && P.tr(c.v)}`);
  must(c.v2 && c.v2.includes("Долан бурхн"), `нет народного имени: ${c && c.v2}`);
  must(c.v2.includes("Семь будд"), `нет перевода: ${c.v2}`);
  const f = {v: P.tr(c.v) + " " + c.v2};
  /* пояснение с источником — там же, отдельной строкой */
  const n = rows.filter(r => r.note !== undefined).pop();
  must(n && n.src.includes("Бакаева") && n.year === 2020, `источник: ${n && n.src}`);
  /* у Полярной — своё имя, не по созвездию */
  const pol = P.starInfo(byhr.get(424)).find(r => P.tr(r.k) === "калмыцкая");
  must(pol && pol.v.includes("Алтн һасн"), `Полярная: ${pol && pol.v}`);
  /* у Алькора написание не сообщено — показываем один перевод, не выдумываем */
  const alc = P.starInfo(byhr.get(5062)).find(r => P.tr(r.k) === "калмыцкая");
  must(alc && alc.v === "Украденная звезда", `Алькор: ${alc && alc.v}`);
  /* скопление */
  const C = globalThis.__cl.CLUSTERS;
  const pl = P.objectInfo({kind:"скопление", entityId: "cluster:M45"});
  const pf = pl.find(r => P.tr(r.k) === "калмыцкая");
  must(pf && pf.v.includes("Мичид"), `Плеяды: ${pf && pf.v}`);
  return `${f.v}; Полярная — ${pol.v}`;
});

check("карточка Земли с Луны", () => {
  /* С Луны Земля — главное, что есть на небе, а карточки у неё не было:
     тот же пропуск, что был у скоплений, галактик, сверхновых и дыр.
     Рисовалась, но указателем не ловилась. */
  const было = { lat: P.cam.lat, lon: P.cam.longitudeEastDeg, date: P.cam.date, dome: P.cam.dome };
  P.state.observer.offset = P.moonOffset;
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: P.state.observer.latitudeDeg, longitudeEastDeg: P.state.observer.longitudeEastDeg }));
  P.cam.lat = 0; P.cam.longitudeEastDeg = 0; P.cam.dome = false; P.cam.fov = 150;
  P.cam.date = new Date(Date.UTC(2026,7,1,0,0));
  P.opt.sun = true; P.opt.moon = true; P.opt.pl = true;
  let карточка = null;
  for (let alt = 40; alt <= 90 && !карточка; alt += 10)
  for (let az = -180; az < 180 && !карточка; az += 20){
    P.cam.azimuthNorthDeg = az; P.cam.altitudeDeg = alt;
    P.rebuildFrame(); P.draw();
    const jd = P.julianDay(P.cam.date);
    const O = P._obsHelio(jd-2451543.5, P.state.observer), E = P.earthHelio(jd-2451543.5);
    const n = Math.hypot(Math.hypot(E.x-O.x, E.y-O.y), E.z-O.z);
    const M = P.moonPos(jd);
    const v = P.j2000ToCamera((M.ra+12)%24, -M.dec);          // Земля — напротив Луны
    if (v.alt < 0 || v.y <= К().projection.cut) continue;
    const q = {x:0,y:0}; P.project(v, q);
    if (q.x<60||q.y<60||q.x>ВИД.w-60||q.y>ВИД.h-60) continue;
    const dpr = ВИД.dpr;
    const o = P.pickObject(q.x/dpr, q.y/dpr);
    if (o && o.kind === "земля") карточка = P.objectInfo(o);
  }
  must(карточка, "Земля с Луны не ловится указателем");
  must(P.tr(карточка[0].head) === "Земля", `заголовок «${P.tr(карточка[0].head)}»`);
  const размер = карточка.find(r => P.tr(r.k) === "видимый размер");
  must(размер, "в карточке нет видимого размера");
  const мин = parseFloat(размер.v);
  must(мин > 90 && мин < 140, `видимый размер ${размер.v} — с Луны Земля около 2°`);
  must(карточка.find(r => P.tr(r.k) === "фаза"), "нет фазы");
  const нота = карточка.find(r => r.note && /либрац/i.test(r.note));
  must(нота && нота.src, "нет заметки о том, что Земля висит на месте, или она без источника");
  // на Земле карточки Земли нет вовсе

  P.setBodyEarth();
  P.state.observer.offset = null;
  P.cam.lat = было.lat; P.cam.longitudeEastDeg = было.lon; P.cam.date = было.date; P.cam.dome = было.dome;
  P.rebuildFrame(); P.draw();
  return `Земля ловится и подписана: ${размер.v} поперёк`;
});
check("Земля → Луна → Земля", () => {
  /* Наблюдатель восстанавливается ЦЕЛИКОМ — сцена из документа цели.
     Конструкторы обязаны возвращать полный набор полей: смена тела с
     забытым полем уже кусалась (период вращения оставался лунным после
     возврата). Круг начинается с ЯВНОЙ Земли — прошлые проверки могли
     оставить наблюдателя где угодно. */
  Object.assign(P.state.observer, P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 }));
  const снимок = () => JSON.stringify(Object.entries(P.state.observer)
    .map(([k, v]) => [k, typeof v === "function" ? "fn" : v]));
  const до = снимок();
  const луна = P.createMoonObserver({ latitudeDeg: 0.674, longitudeEastDeg: 23.473 });
  const ключиЛуны = Object.keys(луна).sort().join(",");
  const ключиСост = Object.keys(P.state.observer).sort().join(",");
  if (ключиЛуны !== ключиСост)
    throw new Error(`конструктор неполон: [${ключиЛуны}] против [${ключиСост}] — забытое поле переживёт смену тела`);
  Object.assign(P.state.observer, луна);
  if (P.state.observer.body !== "moon" || P.state.observer.air !== false || !P.state.observer.spin)
    throw new Error("state.observer не видит лунного наблюдателя");
  Object.assign(P.state.observer, P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 }));
  if (снимок() !== до)
    throw new Error(`наблюдатель не восстановился:\n${до}\n${снимок()}`);
  return "конструктор полон; круг возвращает всё до поля";
});

check("карточка светил: Луна и Солнце", () => {
  /* Карточка Луны падала с ReferenceError при каждом наведении: функция
     зовётся moonPhase, а вызывалось phase. Стенд этого не ловил — он
     звал objectInfo для звёзд, скоплений, галактик, сверхновых и дыр, но
     до светил не доходил ни разу. Теперь доходит. */
  P.opt.sun = true; P.opt.moon = true; P.opt.pl = true; P.cam.dome = false; P.cam.fov = 150;
  const найдено = [];
  /* Солнце ночью под горизонтом, поэтому берём и дневные часы: карточка
     должна открываться и у него, кто бы когда на него ни навёл. */
  for (const [месяц, день, час] of [[6,29,21],[6,29,10],[7,15,12],[0,20,9],[3,10,15]]){
    P.cam.date = new Date(Date.UTC(2026, месяц, день, час, 0));
    for (let az = -180; az < 180; az += 30){
      P.cam.azimuthNorthDeg = az; P.cam.altitudeDeg = 30;
      P.rebuildFrame(); P.draw();
      const dpr = ВИД.dpr;
      for (const [что, поз] of [["луна", P.moonTopo(P.moonSeen(P.julianDay(P.cam.date), P.state.observer), P.кадр().observerFrame)],
                                ["солнце", P.sunSeen(P.julianDay(P.cam.date), P.state.observer)]]){
        if (найдено.includes(что)) continue;
        const v = P.j2000ToCamera(поз.ra, поз.dec);
        if (v.alt < 0 || v.y <= К().projection.cut) continue;
        const q = {x:0,y:0}; P.project(v, q);
        if (q.x<80||q.y<80||q.x>ВИД.w-80||q.y>ВИД.h-80) continue;
        const o = P.pickObject(q.x/dpr, q.y/dpr);
        if (!o || o.kind !== что) continue;
        const rows = P.objectInfo(o);        // здесь и падало
        must(rows.length, `${что}: карточка пуста`);
        найдено.push(что);
      }
    }
  }
  must(найдено.includes("луна") && найдено.includes("солнце"),
       `не удалось навести на: ${["луна","солнце"].filter(x=>!найдено.includes(x)).join(", ")}`);
  /* У молодого месяца карточка обязана рассказать про пепельный свет —
     ради него на него и смотрят. */
  P.cam.date = new Date(Date.UTC(2026, 6, 16, 21, 0));   // серп после новолуния
  P.draw();                       // карточка читает небо ПОКАЗАННОГО кадра
  const jd = P.julianDay(P.cam.date);
  const M = P.moonTopo(P.moonSeen(jd, P.state.observer), P.кадр().observerFrame);
  const k = P.moonPhase(P.sunSeen(jd, P.state.observer), P.moonSeen(jd, P.state.observer)).k;
  must(k < 0.30, `выбранная дата даёт фазу ${(k*100).toFixed(0)}% — серп не тонкий`);
  const rows = P.objectInfo({kind:"луна", q:M, jd});
  const пепел = rows.find(r => r.note && /пепельн/i.test(r.note));
  must(пепел, "у тонкого серпа нет заметки о пепельном свете");
  must(пепел.src && пепел.year, "заметка без источника");
  must(/Тихов/.test(пепел.note) && /1914/.test(пепел.src + пепел.year),
       "в заметке нет вывода Тихова о голубой Земле");
  // а у полной Луны про него говорить нечего
  P.cam.date = new Date(Date.UTC(2026, 6, 29, 21, 0));
  P.draw();
  const jd2 = P.julianDay(P.cam.date);
  const k2 = P.moonPhase(P.sunSeen(jd2, P.state.observer), P.moonSeen(jd2, P.state.observer)).k;
  const rows2 = P.objectInfo({kind:"луна", q:P.moonTopo(P.moonSeen(jd2, P.state.observer), P.кадр().observerFrame), jd:jd2});
  must(k2 > 0.5 && !rows2.find(r => r.note && /пепельн/i.test(r.note)),
       `при фазе ${(k2*100).toFixed(0)}% карточка всё равно говорит о пепельном свете`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 180;
  return `карточки Луны и Солнца открываются; пепельный свет назван при ${(k*100).toFixed(0)}% и молчит при ${(k2*100).toFixed(0)}%`;
});
check("карточка чёрной дыры", () => {
  /* Дыры рисовались, но указателем не ловились: тычешь в V404 — и
     ничего. Тот же пропуск, что был у скоплений, галактик и сверхновых.
     Вид не наводим — просто ищем, где объект оказался на экране. */
  P.opt.bh = true; P.cam.dome = false; P.cam.fov = 150; P.cam.altitudeDeg = 60;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  const seen = [];
  for (const name of ["V404 Лебедя", "Лебедь X-1"]){
    const H = P.HOLES.find(h => h[0] === name);
    must(H, `${name} нет в списке`);
    let hit = null, где = null;
    for (let az = -180; az < 180 && !hit; az += 15){
      P.cam.azimuthNorthDeg = az; P.rebuildFrame(); P.draw();
      const v = P.j2000ToCamera(H[2], H[3]);
      if (v.alt < 0 || v.y <= К().projection.cut) continue;
      const q = {x:0,y:0}; P.project(v, q);
      if (q.x < 60 || q.y < 60 || q.x > ВИД.w-60 || q.y > ВИД.h-60) continue;
      const dpr = ВИД.dpr;
      const o = P.pickObject(q.x/dpr, q.y/dpr);
      if (o && o.kind === "чёрная дыра" && o.entityId === "hole:" + H[1]){ hit = o; где = az; }
    }
    must(hit, `${name} не ловится указателем ни при одном направлении вида`);
    const rows = P.objectInfo(hit);
    must(P.tr(rows[0].head) === name, `заголовок «${P.tr(rows[0].head)}»`);
    const note = rows.find(r => r.note && r.note.length > 60);
    must(note, `${name}: заметка короче шестидесяти знаков — сказать по существу нечего`);
    seen.push(`${name} — ${note.note.length} знаков`);
  }
  /* и у ОСТАЛЬНЫХ дыр заметка обязана говорить по существу: одна строка
     вроде «микроквазар» ничего не объясняет */
  const short = P.HOLES.filter(h => h[5].length < 120).map(h => `${h[0]} (${h[5].length})`);
  must(short.length === 0, `заметки в одну строку: ${short.join(", ")}`);
  P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 0; P.cam.dome = true; P.cam.fov = 150;
  return seen.join("; ");
});
check("карточка сверхновой", () => {
  /* Рисовались, а карточки не было — тот же пропуск, что был у скоплений
     и галактик. SN 1054 — та самая, что дала Крабовидную туманность. */
  P.opt.sn = true;
  const sne = globalThis.__sne();
  const s = sne.find(x => x[0] === "SN 1054");
  must(s, "SN 1054 нет в данных");
  const rows = P.objectInfo({kind:"сверхновая", entityId: "sn:" + s[1]});
  must(P.tr(rows[0].head) === "SN 1054", `заголовок «${P.tr(rows[0].head)}»`);
  must(/1054/.test(P.tr(rows[0].sub)), `подпись «${P.tr(rows[0].sub)}»`);
  const get = k => P.tr((rows.find(r => P.tr(r.k) === k) || {}).v);
  must(/Телец/.test(get("созвездие")), `созвездие «${get("созвездие")}»`);
  must(/-6/.test(get("в максимуме")), `блеск «${get("в максимуме")}»`);
  must(/днём/.test(get("в максимуме")), "не сказано, что была видна днём");
  must(get("остаток") === "G184.6-5.8", `остаток «${get("остаток")}»`);
  /* по значку обязан попадать указатель — карточки не было видно именно
     потому, что ловилось только у самого центра. Камеру наводим
     перебором: важно, чтобы точка оказалась в кадре, а не где именно. */
  P.opt.sn = true; P.cam.dome = false; P.cam.fov = 90;
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0));
  const q = {x:0, y:0}, dpr = ВИД.dpr;
  let hit = null;
  for (const az of [0,45,90,135,180,225,270,315]){
    for (const alt of [20,40,60]){
      P.cam.azimuthNorthDeg = az; P.cam.altitudeDeg = alt; P.draw();  // указатель судит по показанному кадру
      const v = P.j2000ToCamera(s[2], s[3]);
      if (v.alt <= 0) continue;
      P.project(v, q);
      if (q.x < 40 || q.y < 40 || q.x > ВИД.w-40 || q.y > ВИД.h-40) continue;
      const o = C.pick(q.x/dpr, q.y/dpr);
      if (o && o.kind === "сверхновая"){ hit = o; break; }
    }
    if (hit) break;
  }
  must(hit && hit.entityId === "sn:SN 1054",
       `по значку SN 1054 указатель ничего не поймал`);
  /* подпись на карте — с именем, а не голым годом: теперь её строит
     formatSupernovaMark, спрашиваем её напрямую */
  must(globalThis.__snfmt({ name: "SN 1604", peakMagnitude: -2.5,
        hasRecordedOutburst: true }) === "SN 1604 · -2.5ᵐ",
       "подпись наблюдавшейся вспышки уплыла от легаси");
  must(globalThis.__snfmt({ name: "SN 1181", peakMagnitude: 99,
        hasRecordedOutburst: false }) === "SN 1181",
       "у ненаблюдавшейся вспышки в подписи появилась величина");
  P.cam.dome = true; P.cam.altitudeDeg = 0;
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0));
  return `${rows[0].head}: ${get("созвездие")}, ${get("в максимуме")}`;
});
check("карточка созвездия", () => {
  /* имя созвездия на холсте — тоже объект: по нему попадают и получают
     карточку с русским, латинским и народным именем */
  /* режим объявляем сами: стенд молча наследовал Карту с полем 90° от
     проверки сверхновых выше по файлу, и в Горизонте имён в кадре
     оказывалось одно. Скрытая связка того же рода, что уже ловилась. */
  P.cam.dome = false; P.cam.fov = 90;
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0));
  P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 45; P.opt.nam = true;
  P.rebuildFrame(); P.draw();
  const spots = globalThis.__fig();
  must(spots.length > 3, `имён созвездий в кадре: ${spots.length}`);
  const s = spots.find(f => f.name === "Кассиопея") || spots[0];
  const dpr = ВИД.dpr;
  const o = C.pick(s.anchor.x/dpr, s.anchor.y/dpr);
  must(o && o.kind === "созвездие", `по имени «${s.name}» нашлось: ${o && o.kind}`);
  const rows = P.objectInfo(o);
  must(P.tr(rows[0].head) === s.name, `заголовок «${P.tr(rows[0].head)}»`);
  must(P.tr(rows[0].sub).length > 2, `латинское имя «${P.tr(rows[0].sub)}»`);
  must(rows.some(r => P.tr(r.k) === "код"), "нет кода IAU");
  /* у Большой Медведицы обязано быть и калмыцкое имя */
  const uma = spots.find(f => f.name === "Большая Медведица");
  if (uma){
    const r2 = P.objectInfo({kind:"созвездие", entityId: uma.entityId});
    must(r2.some(r => r.v && r.v.includes("Долан бурхн")), "нет народного имени");
  }
  /* Подпись созвездия велика и накрывает звёзды. Указатель ровно на
     звезде обязан дать звезду, а не созвездие: на Арктуре карточка
     выдавала Волопаса. Проверяем на живом кадре. */
  let covered = 0;
  for (const f of spots){
    for (let i=0;i<P.STARS.n;i++){
      if (P.STARS.mag[i] > 2.5) continue;
      const v = P.j2000ToCamera(P.STARS.ra[i], P.STARS.dec[i]);
      if (v.alt < 0 || v.y <= К().projection.cut) continue;
      const q = {x:0,y:0}; P.project(v, q);
      if (Math.abs(q.x - f.anchor.x) > f.boxPx.w/2 ||
          Math.abs(q.y - f.anchor.y) > f.boxPx.h*0.8) continue;
      const hit = C.pick(q.x/dpr, q.y/dpr);
      must(hit && hit.kind === "звезда",
           `${P.starLabel(i)} под подписью «${f.name}» дала ${hit && hit.kind}`);
      covered++;
    }
  }
  return `${rows[0].head} · ${rows[0].sub}` + (covered ? `; ${covered} звёзд под подписями отдают звезду` : "");
});

check("галактики и туманности", () => {
  const D = globalThis.__dso.DSO;
  must(D.length > 100, `объектов ${D.length}`);
  const byd = new Map(D.map(x=>[x[1], x]));
  const m31 = byd.get("M31");
  must(m31 && m31[0] === "Туманность Андромеды", `M31: ${m31 && m31[0]}`);
  /* три градуса по большой оси — рисоваться обязана пятном, не точкой */
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0));
  P.cam.azimuthNorthDeg = 330; P.cam.altitudeDeg = 55; P.rebuildFrame();
  /* оси — формулой сцены (dsoAxes больше нет): чистый масштаб кадра */
  const кадрD = globalThis.__cl.deriveFrame(globalThis.__cl.state,
    { ...ВИД, topInset: 0, botInset: 0 });
  const ax = { a: Math.max(1.6, кадрD.xf.approxAngularSizePx(m31[5]/60)/2),
               b: Math.max(1.2, кадрD.xf.approxAngularSizePx(m31[6]/60)/2) };
  must(ax.a > 10, `полуось M31 на холсте ${ax.a.toFixed(1)} px — как у звезды`);
  must(ax.b < ax.a, "M31 обязана быть вытянутой");
  /* карточка */
  const rows = P.objectInfo({kind:"dso", entityId:"dso:M31"});
  must(P.tr(rows[0].head) === "Туманность Андромеды", `заголовок ${P.tr(rows[0].head)}`);
  const get = k => P.tr((rows.find(r=>P.tr(r.k)===k)||{}).v);
  must(get("тип") === "галактика", `тип ${get("тип")}`);
  must(/×/.test(get("размер")), `размер ${get("размер")} — нет второй оси`);
  /* юг: Магеллановы Облака на месте */
  const lmc = D.find(x=>x[0] === "Большое Магелланово облако");
  must(lmc && lmc[3] < -60, `Большое Магелланово: ${lmc && lmc[3]}`);
  return `${D.length} объектов, M31 ${ax.a.toFixed(0)}×${ax.b.toFixed(0)} px, ${get("размер")}`;
});

console.log('\nскопления:');
check("данные на месте", () => {
  const C = globalThis.__cl.CLUSTERS;
  must(C.length > 200, `скоплений ${C.length}`);
  const byd = new Map(C.map(c=>[c[1], c]));
  for (const d of ["M45","C041","M44","M13","M7","NGC869"])
    must(byd.has(d), `нет ${d}`);
  must(byd.get("M45")[0] === "Плеяды", "у M45 нет русского имени");
  must(C.every((c,i)=> i===0 || C[i-1][4] <= c[4]), "порядок по величине нарушен");
  return `${C.length} скоплений, ${C.filter(c=>c[0]).length} с именами`;
});
check("Плеяды рисуются пятном по своему размеру", () => {
  const C = globalThis.__cl.CLUSTERS, pl = C.find(c=>c[1]==="M45");
  /* 150 угловых минут — это два с половиной градуса: радиус на холсте
     обязан быть заметно больше звёздного кружка */
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0));
  P.cam.azimuthNorthDeg = 350; P.cam.altitudeDeg = 45; P.rebuildFrame();
  /* формула радиуса — та же, что в deriveClusterScene (clusterRadius
     больше нет): чистый масштаб кадра, без зависимости от видимости —
     как и мерил старый тест */
  const кадр = globalThis.__cl.deriveFrame(globalThis.__cl.state,
    { ...ВИД, topInset: 0, botInset: 0 });
  const рад = (обозн) => { const c = C.find(к => к[1] === обозн);
    return Math.max(2.2, кадр.xf.approxAngularSizePx(c[5]/60)); };
  const r = рад("M45");
  must(r > 8, `радиус Плеяд на холсте ${r.toFixed(1)} — как у звезды`);
  const rm13 = рад("M13");
  must(r > rm13*3, `Плеяды (${r.toFixed(1)}) не крупнее M13 (${rm13.toFixed(1)}) втрое`);
  return `Плеяды ${r.toFixed(0)} px, M13 ${rm13.toFixed(0)} px`;
});
check("карточка скопления", () => {
  const C = globalThis.__cl.CLUSTERS;
  const rows = P.objectInfo({kind:"скопление", entityId: "cluster:M13"});
  const get = k => P.tr((rows.find(r=>P.tr(r.k)===k)||{}).v);
  must(P.tr(rows[0].head) === "Скопление Геркулеса", `заголовок «${P.tr(rows[0].head)}»`);
  must(get("тип") === "шаровое скопление", `тип «${get("тип")}»`);
  must(get("величина"), "нет величины");
  must(get("размер"), "нет размера");
  const anon = P.objectInfo({kind:"скопление", entityId: "cluster:" + C.find(c=>!c[0] && c[6]==="OCl")[1]});
  must(/^(NGC|IC|M|Mel|C)\d/.test(P.tr(anon[0].head)), `у безымянного заголовок «${P.tr(anon[0].head)}»`);
  return `M13: ${get("тип")}, ${get("величина")}, ${get("размер")}`;
});
console.log("");
if (fails){ console.log(`итог: ПРОВАЛОВ ${fails}`); process.exit(1); }
console.log("итог: все проверки прошли");
