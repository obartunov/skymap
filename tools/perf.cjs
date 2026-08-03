/* Перф-стенд: мс/кадр и СЧЁТ ОПЕРАЦИЙ на кадр (drawImage с мегапикселями,
   arc, fill). Урок расследования 03.08: секундомер в контейнере шумит и
   трижды уводил не туда (шум серий, накладные профилировщика, ложное
   обвинение фасадов) — а счёт операций воспроизводится до десятой и
   сразу говорит, РИСУЕМ ли мы больше или СЧИТАЕМ медленнее. Запуски
   сравнения — только вперемешку (А/Б/А/Б), выводы — по медианам.
   Разбивку блитов по вызывающим см. в истории: перехват drawImage со
   стеком. Нужны dev-пакеты canvas и jsdom.
     node tools/perf.cjs dist/skymap.html */
const fs = require("fs"), path = require("path");
const { createCanvas } = require("/home/claude/node_modules/canvas");
const { JSDOM } = require("/home/claude/node_modules/jsdom");
const dist = process.argv[2];
const html = fs.readFileSync(dist, "utf8");
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const win = dom.window, doc = win.document;
win.matchMedia = () => ({ matches:false, addEventListener(){}, addListener(){} });
win.requestAnimationFrame = () => 0;
function arm(el, w, h){
  const c = createCanvas(w, h); el.__c = c;
  const x = c.getContext("2d");
  const d0 = x.drawImage.bind(x);
  globalThis.__ops = globalThis.__ops || {di:0, arc:0, fill:0, diPx:0};
  x.drawImage = (img, ...a) => { __ops.di++; const s2 = img && img.__c ? img.__c : img;
    __ops.diPx += (s2.width||0)*(s2.height||0); return d0(s2, ...a); };
  const a0 = x.arc.bind(x); x.arc = (...q) => { __ops.arc++; return a0(...q); };
  const f0 = x.fill.bind(x); x.fill = (...q) => { __ops.fill++; return f0(...q); };
  el.getContext = () => x; return c;
}
const skyEl = doc.getElementById("sky");
Object.defineProperty(skyEl, "clientWidth",  { value: 1000 });
Object.defineProperty(skyEl, "clientHeight", { value: 760 });
arm(skyEl, 1000, 760);
const mk0 = doc.createElement.bind(doc);
doc.createElement = t => { const el = mk0(t); if (t === "canvas"){ let w=300,h=150;
  Object.defineProperty(el,"width",{get:()=>w,set:v=>{w=v;arm(el,Math.max(1,w),Math.max(1,h));}});
  Object.defineProperty(el,"height",{get:()=>h,set:v=>{h=v;arm(el,Math.max(1,w),Math.max(1,h));}});
  arm(el,w,h);} return el; };
win.devicePixelRatio = 1;
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join("\n");
src += `\nglobalThis.__x={cam,updateView,updateSky,draw};`;
win.eval(src);
const X = win.__x;
X.cam.lat = 55.83; X.cam.longitudeEastDeg = 37.62;
X.cam.date = new win.Date(win.Date.UTC(2026,7,3,18,0));
X.cam.dome = true; X.cam.altitudeDeg = 25;
X.updateView(); X.updateSky(); X.draw();          // прогрев
globalThis.__ops = {di:0, arc:0, fill:0, diPx:0};
const N = 150, t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++){
  X.cam.date = new win.Date(X.cam.date.getTime() + 60000);
  X.draw();
}
const ms = Number(process.hrtime.bigint() - t0)/1e6;
console.log(`${(ms/N).toFixed(2)} мс/кадр; на кадр: drawImage ${(__ops.di/N).toFixed(1)} (${(__ops.diPx/N/1e6).toFixed(1)} Мпикс), arc ${(__ops.arc/N).toFixed(0)}, fill ${(__ops.fill/N).toFixed(0)}`);
