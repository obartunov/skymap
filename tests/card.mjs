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
  .replace('window.SKYDATA','globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,setInputViewport,rebuildFrame,кадр:()=>frame,objectInfo,
  createEarthObserver,setLang,tr,разметкаКарточки,CLUSTERS,DSO,SNE,HOLES,FIGS,NAMED_STARS,STARS};`;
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

if (провалов){ console.error(`\nПРОВАЛОВ: ${провалов}`); process.exit(1); }
console.log("card: ok");
