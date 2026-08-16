/* Карточка объекта: что она показывает и на каком языке.

   Стенда у карточки не было вовсе — ни у одного её вида, — и оттого
   в ней годами жили две тихие поломки: заголовок-пара печатался как
   «[object Object]», а физика планеты искалась сравнением ПАР ПО
   ССЫЛКЕ. Обе не роняли ничего: карточка исправно появлялась, просто
   говорила не то. */
import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

class FakeCtx { constructor(){ this.canvas = {}; } measureText(){ return { width: 7 }; }
  createRadialGradient(){ return { addColorStop(){} }; }
  createLinearGradient(){ return { addColorStop(){} }; } }
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                 "rect","fill","stroke","fillRect","fillText","strokeText","clip","translate",
                 "rotate","scale","setTransform","clearRect","drawImage","setLineDash","roundRect"])
  FakeCtx.prototype[m] = function(){};
const L = {};
const mk = (id) => ({ id, dataset:{}, style:{ setProperty(){}, removeProperty(){} }, value:'',
  textContent:'', innerHTML:'', children:[], hidden:false, checked:false, disabled:false,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  clientWidth:390, clientHeight:780, width:0, height:0, offsetWidth:190, offsetHeight:90,
  addEventListener(e,f){ (L[id] ||= {})[e] = f; }, removeEventListener(){},
  setAttribute(){}, removeAttribute(){}, getAttribute(){ return null; },
  getContext: () => new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
  closest(){ return null; }, appendChild(){}, querySelector(){ return null; },
  querySelectorAll(){ return []; },
  getBoundingClientRect: () => ({ left:0, top:0, width:390, height:780, right:390, bottom:780 }) });
const els = {}; const cvs = mk('sky');
global.document = { getElementById: id => id === 'sky' ? cvs : (els[id] ||= mk(id)),
  createElement: () => mk('x'), body: mk('body'), documentElement: mk('html'),
  addEventListener(){}, querySelector(){ return null; }, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: null, innerWidth: 390, innerHeight: 780 };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
Object.defineProperty(global, 'isSecureContext', { value: true, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.innerWidth = 390; global.innerHeight = 780;
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};

let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA','globalThis.SKYDATA')
  .replace('window.BSCDATA','globalThis.BSCDATA');
src += `\nglobalThis.__p={state,cam,setInputViewport,rebuildFrame,кадр:()=>frame,objectInfo,
  createEarthObserver,createMoonObserver,setLang,tr,разметкаКарточки,deriveFrame,
  CLUSTERS,DSO,SNE,HOLES,FIGS,NAMED_STARS,STARS,BSC,NAMED_BY_STAR};`;
new Function(src)();
const P = globalThis.__p;
P.setInputViewport({ w:1170, h:2340, cssW:390, cssH:780, dpr:3, topInset:0, botInset:0 });

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };

P.state.observer = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.62;
P.cam.date = new Date(Date.UTC(2026, 7, 3, 21, 0));
P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
P.rebuildFrame();

/* 1. ЗАГОЛОВОК-ПАРА. Имя планеты приходит парой {ru,en}; в карточке
      должно оказаться слово, а не «[object Object]». */
{
  const марс = P.кадр().sky.planets.find(п => п.id === "mars");
  must(марс && марс.name && typeof марс.name === "object",
       "проба не годится: имя планеты перестало быть парой");
  for (const [язык, ждём] of [["ru", "Марс"], ["en", "Mars"]]){
    P.setLang(язык);
    const rows = P.objectInfo({ kind: "планета", id: "mars", name: марс.name, mag: 1.3 });
    const голова = P.tr(rows[0].head);
    must(голова === ждём, `заголовок планеты на ${язык}: «${голова}», ждали «${ждём}»`);
    /* и то же самое НА РАЗМЕТКЕ: поломка жила именно в ней, а не в
       строках — строки всегда были правильной парой */
    const html = P.разметкаКарточки(rows);
    must(!html.includes("[object Object]"), `в разметке карточки на ${язык} остался объект`);
    must(html.includes(`>${ждём}<`), `в разметке карточки на ${язык} нет имени «${ждём}»`);
  }
  P.setLang("ru");
  console.log("  заголовок планеты: Марс · Mars, а не [object Object]");
}

/* 2. МИНА: физика планеты ищется по устойчивому id, а не сравнением
      имён. Даём КОПИЮ пары — по значению равна, по ссылке нет. Прежний
      поиск `x.name === o.name` на такой цели молча не находил ничего, и
      карточка оставалась без созвездия и координат. */
{
  const марс = P.кадр().sky.planets.find(п => п.id === "mars");
  const копия = { ...марс.name };
  must(копия !== марс.name && копия.ru === марс.name.ru, "проба не годится: копия не копия");
  const rows = P.objectInfo({ kind: "планета", id: "mars", name: копия, mag: 1.3 });
  const ключи = rows.filter(r => r.k !== undefined).map(r => P.tr(r.k));
  must(ключи.some(k => /созвездие|constellation/.test(k)),
       `карточка планеты без строки созвездия: ${ключи.join(", ")}`);
  must(ключи.some(k => /α · δ|RA · Dec/.test(k)),
       `карточка планеты без координат: ${ключи.join(", ")}`);
  console.log("  физика планеты найдена по id, а не по ссылке на пару имён");
}


/* 3. АНГЛИЙСКОЕ НЕБО ГОВОРИТ ПО-АНГЛИЙСКИ. Собираем карточки всех
      видов на обоих языках и смотрим на РАЗМЕТКУ — то, что человек
      увидит. По-русски карточка полна; по-английски в ней не остаётся
      ни одной кириллической буквы: чему нет перевода, того нет вовсе.

      Проверка не про красоту слов, а про то, чего в ней НЕ должно
      быть: откат tr() на русский показывает читающему по-английски
      абзац, которого он не прочтёт, — и занимает место ответа. */
{
  const видыКарточек = () => {
    const к = P.кадр();
    const виды = [];
    const звезда = [...P.NAMED_BY_STAR.keys()][0];   // именованная: у неё заголовок парой
    виды.push(["звезда", { kind: "звезда", i: звезда }]);
    виды.push(["скопление",   { kind: "скопление", entityId: "cluster:" + P.CLUSTERS[1][1] }]);
    виды.push(["дипскай",     { kind: "dso", entityId: "dso:" + P.DSO[0][1] }]);
    виды.push(["созвездие",   { kind: "созвездие", entityId: "figure:" + P.FIGS[0].ru }]);
    виды.push(["сверхновая",  { kind: "сверхновая", entityId: "sn:" + P.SNE[3][1] }]);
    виды.push(["чёрная дыра", { kind: "чёрная дыра", entityId: "hole:" + P.HOLES[0][1] }]);
    виды.push(["планета",     { kind: "планета", id: "mars",
                                name: к.sky.planets.find(п => п.id === "mars").name, mag: 1.3 }]);
    виды.push(["солнце",      { kind: "солнце" }]);
    виды.push(["луна",        { kind: "луна" }]);
    виды.push(["звёздное время", { kind: "звёздное время" }]);
    виды.push(["шаг хода",    { kind: "шаг хода" }]);
    виды.push(["точка эклиптики", { kind: "точка эклиптики", entityId: "ecliptic:0",
                                    name: { ru: "вешка", en: "marker" } }]);
    return виды;
  };
  const кириллица = /[А-Яа-яЁё]/;
  P.setLang("ru");
  const порусски = new Map();
  for (const [имя, о] of видыКарточек()){
    const html = P.разметкаКарточки(P.objectInfo(о));
    порусски.set(имя, html.length);
    must(html.length > 40, `по-русски карточка «${имя}» пуста: ${html.length} знаков`);
    must(!html.includes("[object Object]"), `по-русски в карточке «${имя}» остался объект`);
  }
  P.setLang("en");
  let спрятано = 0;
  for (const [имя, о] of видыКарточек()){
    const html = P.разметкаКарточки(P.objectInfo(о));
    const остатки = (html.match(/[А-Яа-яЁё][^<>]*/g) || []).slice(0, 2).join(" / ");
    must(!кириллица.test(html), `по-английски в карточке «${имя}» осталось русское: ${остатки}`);
    must(!html.includes("[object Object]"), `по-английски в карточке «${имя}» остался объект`);
    must(html.includes('class="h"'), `по-английски у карточки «${имя}» пропал заголовок`);
    if (html.length < порусски.get(имя)) спрятано++;
  }
  P.setLang("ru");
  must(спрятано >= 3,
       `правило ничего не спрятало — стенд вакуумный, короче стала лишь ${спрятано} карточка`);
  console.log(`  английское небо: 12 видов карточек без кириллицы, в ${спрятано} из них`
              + " непереводимое убрано");
}

if (провалов){ console.error(`\nПРОВАЛОВ: ${провалов}`); process.exit(1); }
console.log("card: ok");
