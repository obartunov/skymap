/* ── Один договор восхода: дуга дня и длина дня ───────────────────────
 *
 * «Восход» внутри одного кадра обязан значить одно и то же. Прежде это
 * было не так: границы суточной дуги (`sun.day`) искались по ИСТИННОМУ
 * нулю высоты, а восход, заход и длина дня — по договору восхода
 * (SUN_RISE_ALT_DEG = −0.8333°, где сидят и рефракция, и радиус диска).
 * Дуга кончалась раньше, чем кончался светлый день, и будущий сюжет
 * «День и ночь» строился бы на двух разных определениях одного события.
 *
 * Здесь сторожится СМЫСЛ (мгновения совпадают), а не картинка: где
 * окажется центр Солнца на экране в этот миг — вопрос рефракции и
 * размера диска, и решать его вторым порогом нельзя.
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
src += `\nglobalThis.__p={state,cam,rebuildFrame,setInputViewport,createEarthObserver,
        путиОписания,ОПИСАНИЯ,findEvent,SUN_RISE_ALT_DEG,сбросКэшаЯвлений:
        (typeof сброситьКэшЯвлений==="function")?сброситьКэшЯвлений:null};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const чч = t => new Date(+t).toISOString().slice(11, 19);

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });

const событие = (когда, dir) => P.findEvent(
  { op: "crossing", value: { op: "altitude", target: { kind: "body", name: "sun" } },
    target: P.SUN_RISE_ALT_DEG, direction: dir,
    search: { direction: "future", maxDays: 1, stepSec: 600 } }, new Date(когда));

function сутки(φ, λ, деньUTC){
  P.state.observer = P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: λ });
  P.cam.date = new Date(деньUTC);
  P.rebuildFrame();
  const в = событие(деньUTC, "increasing"), з = событие(деньUTC, "decreasing");
  const s = P.путиОписания("sun.day", { observer: P.state.observer, instant: P.cam.date })[0]
             .trace.samples;
  return { в, з, s, начало: +s[0].parameter, конец: +s[s.length-1].parameter };
}

const МЕСТА = [
  ["Москва, равноденствие",   55.8333, 37.6167, Date.UTC(2026, 2, 20)],
  ["Москва, июнь",            55.8333, 37.6167, Date.UTC(2026, 5, 21)],
  ["Москва, декабрь",         55.8333, 37.6167, Date.UTC(2026, 11, 21)],
  ["точка Олега, 24.08.2030", 55.809,  39.007,  Date.UTC(2030, 7, 24)],
  ["юг, φ=−33",              -33,      18.4,    Date.UTC(2026, 5, 21)],
];

/* ── D1, D2: концы дуги — это восход и заход ────────────────────────── */
console.log('D1, D2. дуга начинается восходом и кончается заходом:');
{
  let худ = 0;
  for (const [имя, φ, λ, д] of МЕСТА){
    const c = сутки(φ, λ, д);
    must(c.в && c.з, `${имя}: событий восхода/захода не нашлось`);
    if (!c.в || !c.з) continue;
    const дВ = Math.abs(c.начало - +c.в)/1000, дЗ = Math.abs(c.конец - +c.з)/1000;
    худ = Math.max(худ, дВ, дЗ);
    must(дВ < 1, `${имя}: начало дуги ${чч(c.начало)} против восхода ${чч(c.в)} — ${дВ.toFixed(1)} с`);
    must(дЗ < 1, `${имя}: конец дуги ${чч(c.конец)} против захода ${чч(c.з)} — ${дЗ.toFixed(1)} с`);
  }
  console.log(`  пять суток: наибольшее расхождение мгновений ${худ.toFixed(3)} с`);
}

/* ── D3: длина дуги равна длине дня ─────────────────────────────────── */
console.log('\nD3. длина дуги равна длине светлого дня:');
{
  const строки = [];
  for (const [имя, φ, λ, д] of МЕСТА){
    const c = сутки(φ, λ, д);
    if (!c.в || !c.з) continue;
    const дуга = (c.конец - c.начало)/3600e3, день = (+c.з - +c.в)/3600e3;
    must(Math.abs(дуга - день) < 1/3600,
         `${имя}: дуга ${дуга.toFixed(4)} ч против дня ${день.toFixed(4)} ч`);
    строки.push(`${имя}: ${день.toFixed(2)} ч`);
  }
  console.log("  " + строки.join("; "));
}

/* ── D4: концы не зависят от шага выборки ───────────────────────────── */
console.log('\nD4. шаг выборки концов не двигает:');
{
  const оп = P.ОПИСАНИЯ.get("sun.day");
  const былШаг = оп.geometry.domain.stepSec, былБракет = оп.geometry.domain.bounds.bracketSec;
  const [имя, φ, λ, д] = МЕСТА[3];
  const снято = [];
  for (const [шаг, бракет] of [[120, 120], [300, 240], [600, 600]]){
    оп.geometry.domain.stepSec = шаг;
    оп.geometry.domain.bounds.bracketSec = бракет;
    const c = сутки(φ, λ, д);
    снято.push({ шаг, n: c.s.length, начало: c.начало, конец: c.конец });
  }
  оп.geometry.domain.stepSec = былШаг; оп.geometry.domain.bounds.bracketSec = былБракет;
  const рВ = Math.max(...снято.map(x => Math.abs(x.начало - снято[0].начало)))/1000;
  const рЗ = Math.max(...снято.map(x => Math.abs(x.конец - снято[0].конец)))/1000;
  must(снято[0].n !== снято[2].n, "шаг не изменил числа выборок — проверка вакуумна");
  must(рВ < 1 && рЗ < 1, `концы поехали от шага: восход ${рВ.toFixed(2)} с, заход ${рЗ.toFixed(2)} с`);
  console.log(`  шаги 120/300/600 с дают ${снято.map(x=>x.n).join("/")} выборок;`
            + ` концы расходятся на ${рВ.toFixed(3)} и ${рЗ.toFixed(3)} с`);
}

/* ── D5: полярные сутки договором не портятся ───────────────────────── */
console.log('\nD5. полярный день и полярная ночь: выдуманных восходов нет:');
{
  for (const [имя, φ, д, знак] of [["полярный день", 70, Date.UTC(2026, 5, 21), +1],
                                   ["полярная ночь", 70, Date.UTC(2026, 11, 21), -1]]){
    const c = сутки(φ, 37.6167, д);
    must(!c.в && !c.з, `${имя}: нашлись восход/заход, которых нет`);
    const alt = c.s.map(x => x.position.altitude);
    const сутокЧ = (c.конец - c.начало)/3600e3;
    must(сутокЧ > 23.9, `${имя}: дуга длиной ${сутокЧ.toFixed(2)} ч вместо полных суток`);
    must(знак > 0 ? Math.min(...alt) > 0 : Math.max(...alt) < 0,
         `${имя}: высоты ${Math.min(...alt).toFixed(1)}…${Math.max(...alt).toFixed(1)}°`);
    console.log(`  ${имя}: ${c.s.length} выборок за ${сутокЧ.toFixed(2)} ч,`
              + ` высоты ${Math.min(...alt).toFixed(1)}…${Math.max(...alt).toFixed(1)}°`);
  }
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nдоговор восхода: дуга и день считаются одинаково');
if (провалов) process.exit(1);
