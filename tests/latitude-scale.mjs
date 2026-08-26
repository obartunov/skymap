/* ── Шкала широты: география как точки опыта ──────────────────────────
 *
 * Семь ориентиров — полюса, полярные круги, тропики, экватор — не
 * подписи, а точные точки, по которым можно нажать. Числа берутся ИЗ
 * МОДЕЛИ: тропик — наклон земной оси, полярный круг — дополнение к нему.
 *
 * Прилипания нет нарочно: широта — координата, а не список мест, и
 * окрестность тропика надо иметь возможность разглядеть. Точность
 * приходит НАЖАТИЕМ, а не магнитом под пальцем.
 *
 * Расположение рисок на экране проверяет браузерный гейт: у поддельного
 * DOM нет ни вёрстки, ни настоящего хода ручки.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
const созданные = [];
function mkEl(id){ const э = { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true, type:'',
  classList:{ __с:new Set(), add(c){this.__с.add(c)}, remove(c){this.__с.delete(c)},
              toggle(c,on){on?this.add(c):this.remove(c)}, contains(c){return this.__с.has(c)} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  __сл:{}, addEventListener(ev,f){ this.__сл[ev]=f; }, removeEventListener(){},
  setAttribute(k,v){ (this.__attr ||= {})[k]=v; }, removeAttribute(){},
  getAttribute(k){ return (this.__attr||{})[k] ?? null }, getContext:()=>ctx,
  setPointerCapture(){}, closest(){return null}, remove(){},
  appendChild(c){ this.children.push(c); return c; },
  querySelectorAll(sel){ return this.children.filter(c => sel.includes("lmname")
      ? c.className === "lmname" : c.className === "lm"); },
  querySelector(sel){ return this.querySelectorAll(sel)[0] || null; },
  getBoundingClientRect(){ return { x:0, y:0, left:0, top:0, right:34, bottom:400,
                                    width:34, height:400 }; } };
  return э; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)),
  createElement: () => { const э = mkEl('new'); созданные.push(э); return э; },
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
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,rebuildFrame,setInputViewport,createEarthObserver,
        латПоставить,ориентирыШироты,наклонОси,ближайшийОриентир,экранШироты,латРиски,
        obliq,julianDay,trailEngine,latSlide:document.getElementById("latSlide"),
        latMarks:document.getElementById("latMarks")};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.cam.date = new Date(Date.UTC(2026, 2, 20, 18, 0));
P.state.latlab.active = true;
P.rebuildFrame();

/* ── L1–L5: семь ориентиров и откуда их числа ───────────────────────── */
console.log('L1–L5. семь ориентиров, числа — из модели:');
{
  const ор = P.ориентирыШироты();
  const ε = P.наклонОси();
  const модельныйε = P.obliq((P.julianDay(P.cam.date) - 2451545)/36525)*180/Math.PI;
  must(ор.length === 7, `ориентиров ${ор.length}, а не семь`);
  must(Math.abs(ε - модельныйε) < 1e-12, "наклон оси взят не из модели");
  const по = (род, знак) => ор.find(о => о.род === род && Math.sign(о.φ) === знак);
  must(Math.abs(по("тропик", 1).φ - ε) < 1e-12, "северный тропик не равен наклону оси");
  must(Math.abs(по("тропик", -1).φ + ε) < 1e-12, "южный тропик не равен наклону оси");
  must(Math.abs(по("круг", 1).φ - (90 - ε)) < 1e-12, "полярный круг не равен 90° − наклон");
  must(Math.abs(по("круг", -1).φ + (90 - ε)) < 1e-12, "южный круг не равен 90° − наклон");
  must(ор.find(о => о.род === "экватор").φ === 0, "экватор не ноль");
  must(по("полюс", 1).φ === 90 && по("полюс", -1).φ === -90, "полюса не ±90");
  /* И главное: числа НЕ прибиты. Литерал 23.44 совпал бы с моделью на
     нашу эпоху, поэтому сверяем не значение, а зависимость от неё. */
  const было = ε;
  P.cam.date = new Date(Date.UTC(4026, 2, 20, 18, 0));
  const стало = P.наклонОси();
  must(Math.abs(стало - было) > 0.1,
       `за две тысячи лет наклон не изменился (${было.toFixed(4)} → ${стало.toFixed(4)}) —`
     + ` число, похоже, прибито`);
  const ор2 = P.ориентирыШироты();
  must(Math.abs(ор2.find(о=>о.род==="тропик" && о.φ>0).φ - стало) < 1e-12,
       "тропик не поехал за наклоном оси");
  must(Math.abs(ор2.find(о=>о.род==="круг" && о.φ>0).φ - (90 - стало)) < 1e-12,
       "полярный круг не поехал за наклоном оси");
  console.log(`  ε ${было.toFixed(4)}° сегодня и ${стало.toFixed(4)}° через две тысячи лет;`
            + ` тропики и круги идут за ним`);
  P.cam.date = new Date(Date.UTC(2026, 2, 20, 18, 0));
}

/* ── L6, L7: нажатие ставит точную широту и только её ────────────────── */
console.log('\nL6, L7. нажатие по риске — точная широта одной дверью:');
{
  P.латПоставить(40);
  const кам0 = JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
    alt: P.state.camera.altitudeDeg, zoom: P.state.camera.zoom });
  const место0 = JSON.stringify({ ш: P.state.observer.latitudeDeg,
                                  д: P.state.observer.longitudeEastDeg });
  const миг0 = +P.cam.date;
  const слои0 = P.LAYER_KEYS.map(k => !!P.opt[k]).join("");
  P.латРиски();
  const кнопки = P.latMarks.querySelectorAll(".lm");
  must(кнопки.length === 7, `кнопок-ориентиров ${кнопки.length}`);
  const тропик = кнопки.find(к => к.dataset.род === "тропик" && +к.dataset.φ > 0);
  must(!!тропик && typeof тропик.__сл.click === "function", "у риски нет обработчика нажатия");
  тропик.__сл.click();
  must(Math.abs(P.state.latlab.latitudeDeg - P.наклонОси()) < 1e-12,
       `после нажатия широта ${P.state.latlab.latitudeDeg}, а тропик ${P.наклонОси()}`);
  must(P.latSlide.value === String(P.наклонОси()),
       "ползунок не пошёл за значением — у широты появился второй хозяин");
  must(+P.cam.date === миг0, "нажатие сдвинуло миг");
  must(JSON.stringify({ ш: P.state.observer.latitudeDeg,
                        д: P.state.observer.longitudeEastDeg }) === место0, "место человека тронуто");
  must(JSON.stringify({ az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg,
                        zoom: P.state.camera.zoom }) === кам0, "камера тронута");
  must(P.LAYER_KEYS.map(k => !!P.opt[k]).join("") === слои0, "слои тронуты");
  must(тропик.getAttribute("aria-label") && /тропик/i.test(тропик.getAttribute("aria-label")),
       "у риски нет доступного имени");
  console.log(`  тропик нажат: ${P.state.latlab.latitudeDeg.toFixed(4)}°,`
            + ` имя «${тропик.getAttribute("aria-label")}»; миг, место, камера и слои не тронуты`);
}

/* ── L8: прилипания при ведении нет ─────────────────────────────────── */
console.log('\nL8. ведение остаётся непрерывным — магнита у тропика нет:');
{
  const ε = P.наклонОси();
  const ряд = [];
  for (let φ = ε + 1.0; φ >= ε - 1.0; φ -= 0.1){
    P.латПоставить(+φ.toFixed(2));
    ряд.push(P.state.latlab.latitudeDeg);
  }
  const прибит = ряд.filter(φ => Math.abs(φ - ε) < 1e-9).length;
  must(прибит <= 1, `${прибит} шагов легли ровно на тропик — это прилипание`);
  let худ = 0;
  for (let i = 1; i < ряд.length; i++) худ = Math.max(худ, Math.abs(ряд[i] - ряд[i-1]));
  must(Math.abs(худ - 0.1) < 1e-6, `шаг ведения гуляет: наибольший ${худ.toFixed(3)}°`);
  /* И само значение остаётся настоящим, а не подменяется ориентиром */
  P.латПоставить(22.8);
  must(Math.abs(P.state.latlab.latitudeDeg - 22.8) < 1e-9,
       `22.8 превратилось в ${P.state.latlab.latitudeDeg}`);
  const б = P.ближайшийОриентир(22.8);
  must(б && б.род === "тропик", "у 22.8° не нашлось ближнего ориентира — подпись не покажется");
  console.log(`  двадцать один шаг по 0.1° через тропик: ровно на него попал ${прибит};`
            + ` 22.8° осталось 22.8°, подпись «${б ? tr0(б) : "—"}»`);
}
function tr0(о){ return о.имя.ru; }

/* ── L9: подпись только рядом, и соседи не спорят ────────────────────── */
console.log('\nL9. подпись появляется рядом и не спорит с соседями:');
{
  const ε = P.наклонОси();
  must(P.ближайшийОриентир(ε + 0.5) !== null, "в полуградусе от тропика подписи нет");
  must(P.ближайшийОриентир(ε + 5) === null, "в пяти градусах от тропика подпись всё ещё висит");
  must(P.ближайшийОриентир((ε + 0)/2) === null,
       "посередине между тропиком и экватором показалась подпись");
  /* соседние ориентиры разведены заведомо дальше порога */
  const ор = P.ориентирыШироты().map(о => о.φ).sort((a,b)=>a-b);
  let мин = 1e9;
  for (let i = 1; i < ор.length; i++) мин = Math.min(мин, ор[i] - ор[i-1]);
  must(мин > 2*1.5, `ближайшая пара ориентиров в ${мин.toFixed(1)}° — пороги подписи пересекутся`);
  console.log(`  ближайшая пара ориентиров ${мин.toFixed(1)}° при пороге показа 1.5°`);
}

/* ── L10, L11: след не знает, откуда пришла широта ───────────────────── */
console.log('\nL10, L11. след одинаков, откуда бы широта ни пришла:');
{
  const ε = P.наклонОси();
  const снять = () => P.trailEngine.snapshot()
    .filter(т => т.parameter && т.parameter.kind === "observer.latitude")
    .map(т => `${т.entityId}@${т.parameter.value.toFixed(4)}`);
  P.opt.trail = true; P.state.display.trail.bodies.moon = true;
  P.state.lab.active = true;
  /* А: ползунком, точными значениями */
  P.trailEngine.clear("проба");
  for (const φ of [ε, 0, -ε]){ P.латПоставить(φ); P.draw ? P.draw() : null; }
  const A = снять();
  /* Б: теми же широтами, но нажатием по рискам */
  P.trailEngine.clear("проба");
  P.латРиски();
  const кн = P.latMarks.querySelectorAll(".lm");
  for (const род of [["тропик",1],["экватор",0],["тропик",-1]]){
    const к = кн.find(x => x.dataset.род === род[0]
                        && (род[1] === 0 || Math.sign(+x.dataset.φ) === род[1]));
    к.__сл.click(); P.draw ? P.draw() : null;
  }
  const Б = снять();
  must(A.length === Б.length && A.join("|") === Б.join("|"),
       `след от ползунка и от рисок разошёлся:\n    A ${A.join(" ")}\n    Б ${Б.join(" ")}`);
  console.log(`  ${A.length} точек, одинаковые: ${A.slice(0,3).join(" ")}${A.length>3?" …":""}`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nшкала широты: все договоры соблюдены');
if (провалов) process.exit(1);
