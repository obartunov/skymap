/* ── Ближайший молодой месяц: дата, а не фаза ──────────────────────────
 *
 * Фаза Луны не ручка: она следствие даты. Помощник переводит обычную
 * дату карты на ближайший настоящий молодой серп и не обещает, что тот
 * будет ВИДЕН вечером, — осенью он и не виден, и это часть явления, а не
 * изъян поиска.
 *
 * Астрономии здесь нет своей: и соединение, и пересечение 10° считает
 * общий искатель (app/find.js). Сторожится смысл выбора.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){return false} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return {x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "none", visibility: "hidden", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,rebuildFrame,показания,setInputViewport,
        ближайшийМолодойМесяц,перейтиКМолодомуМесяцу,evalValue,findEvent,createEarthObserver,
        МОЛОДОЙ_СЕРП_ГРАД};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const РАЗЛУКА = { op: "angular-separation",
                  a: { kind: "body", name: "sun" }, b: { kind: "body", name: "moon" } };
const ε = (t) => P.evalValue(РАЗЛУКА, t);
const растёт = (t) => ε(t + 6*3600e3) > ε(t - 6*3600e3);
const дата = (t) => { const п = P.показания(new Date(t));
  return `${п.y}-${String(п.mo+1).padStart(2,"0")}-${String(п.dd).padStart(2,"0")}`; };
const часы = () => { const п = P.показания(P.cam.date);
  return `${String(п.h).padStart(2,"0")}:${String(п.mi).padStart(2,"0")}`; };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });

/* ── Y1: кандидат — ранний РАСТУЩИЙ серп ─────────────────────────────── */
console.log('Y1. найденный серп молод и растёт:');
{
  const якоря = [[2025,2,20],[2025,8,22],[2026,2,20],[2026,8,23],[2027,2,20],[2027,8,23]];
  const строки = [];
  for (const [г,м,д] of якоря){
    P.cam.date = new Date(Date.UTC(г,м,д,20,0)); P.rebuildFrame();
    const с = P.ближайшийМолодойМесяц(P.cam.date);
    must(с !== null, `${г}-${м+1}-${д}: серп не найден вовсе`);
    if (с === null) continue;
    must(растёт(с), `${дата(с)}: найден УБЫВАЮЩИЙ месяц — это старая Луна перед соединением`);
    must(Math.abs(ε(с) - P.МОЛОДОЙ_СЕРП_ГРАД) < 1.5,
         `${дата(с)}: расхождение ${ε(с).toFixed(1)}° вместо ${P.МОЛОДОЙ_СЕРП_ГРАД}°`);
    must(Math.abs(с - +P.cam.date) < 16*86400e3,
         `${дата(с)}: до ближайшего серпа ${((с-+P.cam.date)/86400e3).toFixed(0)} суток`);
    строки.push(`${дата(+P.cam.date)} → ${дата(с)} (${((с-+P.cam.date)/86400e3).toFixed(0)} сут,`
              + ` ε ${ε(с).toFixed(1)}°)`);
  }
  console.log("  " + строки.join("\n  "));
}

/* ── Y2: ближайший СЕРП, а не серп ближайшего новолуния ──────────────── */
console.log('\nY2. март 2027 — ловушка «ближайшего новолуния»:');
{
  P.cam.date = new Date(Date.UTC(2027,2,20,20,0)); P.rebuildFrame();
  const с = P.ближайшийМолодойМесяц(P.cam.date);
  /* Соединение ВПЕРЁД от 20 марта 2027 — 6 апреля; его серп 7 апреля
     стоит в восемнадцати сутках, а серп предыдущей лунации — в
     одиннадцати назад. Ближе второй. */
  const впередСоединение = P.findEvent({ op: "minimum", value: РАЗЛУКА, observer: "geocentric",
    search: { direction: "future", maxDays: 45, stepSec: 43200 } }, P.cam.date);
  const вперёдСерп = P.findEvent({ op: "crossing", value: РАЗЛУКА, target: P.МОЛОДОЙ_СЕРП_ГРАД,
    direction: "increasing", observer: "geocentric",
    search: { direction: "future", maxDays: 8, stepSec: 3600 } },
    new Date(+впередСоединение + 3600e3));
  must(дата(с) === "2027-03-09",
       `выбрано ${дата(с)}, а ближайший серп — 2027-03-09`);
  must(Math.abs(с - +P.cam.date) < Math.abs(+вперёдСерп - +P.cam.date),
       `серп следующей лунации (${дата(+вперёдСерп)}) оказался ближе выбранного`);
  console.log(`  20 марта 2027: выбран ${дата(с)} (${((с-+P.cam.date)/86400e3).toFixed(0)} сут),`
            + ` серп следующей лунации ${дата(+вперёдСерп)}`
            + ` (${((+вперёдСерп-+P.cam.date)/86400e3).toFixed(0)} сут) — дальше`);
}

/* ── Y3: старая Луна в кандидаты не попадает ─────────────────────────── */
console.log('\nY3. за сутки до соединения выбирается не старый месяц:');
{
  /* 18 марта 2026 — канун новолуния: расхождение мало, но месяц СТАРЫЙ. */
  P.cam.date = new Date(Date.UTC(2026,2,18,20,0)); P.rebuildFrame();
  must(!растёт(+P.cam.date), "проба поставлена не на убывающую Луну — она вакуумна");
  must(ε(+P.cam.date) < 25, `в канун новолуния расхождение ${ε(+P.cam.date).toFixed(1)}°`);
  const с = P.ближайшийМолодойМесяц(P.cam.date);
  must(растёт(с), `${дата(с)}: выбран старый месяц`);
  must(с > +P.cam.date, `${дата(с)}: выбрана дата ДО соединения`);
  console.log(`  18 марта 2026 (ε ${ε(+P.cam.date).toFixed(1)}°, убывает)`
            + ` → ${дата(с)}, ε ${ε(с).toFixed(1)}°, растёт`);
}

/* ── Y4: переход трогает ДАТУ и только её ───────────────────────────── */
console.log('\nY4. переход меняет дату, не трогая ничего другого:');
{
  P.cam.date = new Date(Date.UTC(2026,8,23,20,17)); P.rebuildFrame();
  const ч0 = часы();
  const кам0 = JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
    alt: P.state.camera.altitudeDeg, zoom: P.state.camera.zoom, вид: P.state.camera.mode });
  const место0 = JSON.stringify({ ш: P.state.observer.latitudeDeg,
                                  д: P.state.observer.longitudeEastDeg });
  const слои0 = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  const было = дата(+P.cam.date);
  const с = P.перейтиКМолодомуМесяцу();
  must(дата(+P.cam.date) === дата(с), `дата карты ${дата(+P.cam.date)} не совпала с найденной ${дата(с)}`);
  must(дата(+P.cam.date) !== было, "дата не изменилась вовсе — проверять нечего");
  must(часы() === ч0, `час уехал: ${ч0} → ${часы()}`);
  must(JSON.stringify({ az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg,
                        zoom: P.state.camera.zoom, вид: P.state.camera.mode }) === кам0, "камера тронута");
  must(JSON.stringify({ ш: P.state.observer.latitudeDeg,
                        д: P.state.observer.longitudeEastDeg }) === место0, "место тронуто");
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === слои0, "слои тронуты");
  must(P.state.analemma.active === false, "переход включил аналемму");
  console.log(`  ${было} ${ч0} → ${дата(+P.cam.date)} ${часы()}; камера, место и слои не тронуты`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nмолодой месяц: все договоры соблюдены');
if (провалов) process.exit(1);
