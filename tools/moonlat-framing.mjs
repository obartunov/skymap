/* РАЗВЕДКА КАДРА для MOON-LATITUDE-1P. Только измерение: ни физику, ни
   проекцию, ни горизонт не трогает. Отвечает на один вопрос — при каком
   ОДНОМ кадре на всём лекционном участке широт одновременно видны серп,
   линия горизонта и эклиптика. Zoom руками по одному снимку не угадываем.
   Запуск: node tools/moonlat-framing.mjs */
import fs from 'fs';
const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], classList:{add(){},remove(){},toggle(){},contains(){return false}},
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false, hidden:true,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]} }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,rebuildFrame,кадр:()=>frame,setInputViewport,
        createEarthObserver,лабораторныйКадр,julianDay,obliq};`;
new Function(src)();
const P = globalThis.__p;
const D = Math.PI/180;
const РАВНОДЕНСТВИЕ = Date.UTC(2026, 2, 20, 12, 0);
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.state.time.instant = new Date(РАВНОДЕНСТВИЕ);

const КАДРЫ = [["телефон 412×850", 824, 1700, 2, 96, 206],
               ["лекция 1280×720", 2560, 1440, 2, 112, 148]];
const ШИРОТЫ = [60, 45, 30, 23.45, 15, 0, -15, -30];

function мера(ш, ε, вид, alt, zoom){
  P.state.camera.mode = "horizon"; P.state.camera.azimuthNorthDeg = 270;
  P.state.camera.altitudeDeg = alt; P.state.camera.zoom = zoom;
  const к = P.лабораторныйКадр(P.state, { active: true, selectedDayMs: РАВНОДЕНСТВИЕ,
                                          latitudeDeg: ш, elongationDeg: ε }, вид);
  const м = к.sky.moon;
  const в = { x:0, y:0, z:0 };
  к.xf.cameraToHorizontal(к.xf.ofDateToCamera(м.ra, м.dec), в);
  const аз = (Math.atan2(в.x, в.y)/D - 180 + 720) % 360, выс = Math.asin(в.z)/D;
  const экранТочки = (a, hh) => {
    const A = (a + 180)*D, H = hh*D, c = Math.cos(H);
    const v = к.xf.horizontalToCamera({ x: Math.sin(A)*c, y: Math.cos(A)*c, z: Math.sin(H) },
                                      { x:0, y:0, z:0 });
    if (v.y <= к.xf.cut) return null;
    const o = { x:0, y:0 }; к.xf.project(v, o); return o;
  };
  const луна = экранТочки(аз, выс);
  const гор = экранТочки(аз, 0);                       // горизонт ПОД Луной
  /* эклиптика: отрезок ±12° по долготе от Луны, сколько его в кадре */
  const jd = P.julianDay(к.time.instant);
  const eps = P.obliq((jd - 2451545)/36525);
  const точкаЭкл = (l) => { const lr = l*D;
    const x = Math.cos(lr), y = Math.sin(lr)*Math.cos(eps), z = Math.sin(lr)*Math.sin(eps);
    return { ra: ((Math.atan2(y, x)/D/15) % 24 + 24) % 24, dec: Math.asin(z)/D }; };
  const λ = к.lab.луна.λmoon;
  let эклВКадре = 0, эклВсего = 0;
  for (let d = -12; d <= 12; d += 1){
    const т = точкаЭкл(λ + d);
    const v = к.xf.ofDateToCamera(т.ra, т.dec);
    эклВсего++;
    if (v.y <= к.xf.cut) continue;
    const o = { x:0, y:0 }; к.xf.project(v, o);
    if (o.x >= 0 && o.x <= вид.w && o.y >= 0 && o.y <= вид.h) эклВКадре++;
  }
  const вКадре = (p, поле = 0) => !!p && p.x >= поле && p.x <= вид.w - поле
                                 && p.y >= вид.topInset + поле && p.y <= вид.h - вид.botInset - поле;
  return { аз, выс, луна, гор, эклВКадре, эклВсего,
           лунаВидна: вКадре(луна, 40), горизонтВиден: вКадре(гор, 0),
           надГоризонтом: м.alt > 0 };
}
/* Размер ставится ЕДИНСТВЕННЫМ входом карты — своей копии viewport не
   заводим: собранный руками объект дал бы другую раскладку, и вся
   разведка мерила бы не то, что видит человек. */
const вид = (w, h, dpr, top, bot) => P.setInputViewport(
  { cssW: w/dpr, cssH: h/dpr, dpr, topInset: top, botInset: bot });

for (const ε of [20, 45]){
  console.log(`\n=== ε = ${ε}° ===`);
  for (const [имя, w, h, dpr, top, bot] of КАДРЫ){
    const в = вид(w, h, dpr, top, bot);
    console.log(`\n${имя}, нынешний кадр (alt 8°, zoom 1.6):`);
    console.log('     φ    высота Луны   Луна y      горизонт y     эклиптика в кадре');
    for (const ш of ШИРОТЫ){
      const м = мера(ш, ε, в, 8, 1.6);
      console.log(`  ${String(ш).padStart(6)}  ${м.выс.toFixed(2).padStart(8)}°`
        + `  ${(м.луна ? м.луна.y.toFixed(0) : "отсечена").padStart(10)}`
        + `  ${(м.гор ? м.гор.y.toFixed(0) : "отсечён").padStart(12)} из ${в.h}`
        + `   ${String(м.эклВКадре).padStart(2)}/${м.эклВсего}`
        + `  ${м.лунаВидна ? "" : " ЛУНА ВНЕ"}${м.горизонтВиден ? "" : " ГОРИЗОНТ ВНЕ"}`);
    }
  }
}

/* Подбор одного кадра на весь лекционный участок */
console.log('\n=== подбор одного кадра для φ = +60…−30, ε = 45 ===');
const участок = [60, 45, 30, 23.45, 15, 0, -15, -30];
const годные = [];
for (let alt = 4; alt <= 24; alt += 1)
  for (const zoom of [0.8, 1.0, 1.2, 1.4, 1.6, 2.0]){
    let ок = true, худшийЗапас = 1e9;
    for (const [, w, h, dpr, top, bot] of КАДРЫ){
      const в = вид(w, h, dpr, top, bot);
      for (const ш of участок){
        const м = мера(ш, 45, в, alt, zoom);
        if (!м.лунаВидна || !м.горизонтВиден || м.эклВКадре < 12){ ок = false; break; }
        худшийЗапас = Math.min(худшийЗапас,
          (в.h - в.botInset - м.гор.y), (м.луна.y - в.topInset), (м.гор.y - м.луна.y));
      }
      if (!ок) break;
    }
    if (ок) годные.push({ alt, zoom, запас: худшийЗапас });
  }
годные.sort((a, b) => b.запас - a.запас);
if (!годные.length) console.log('  ни один фиксированный кадр не держит всё сразу — STOP с числами');
else for (const г of годные.slice(0, 8))
  console.log(`  alt ${String(г.alt).padStart(2)}°, zoom ${г.zoom}: худший запас ${г.запас.toFixed(0)} px`);
