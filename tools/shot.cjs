/* Песочный рендер карты в PNG — глаза для среды без браузера.
   Прошлая сессия показала: проверка по снимку счётом пикселей находит за
   минуту то, о чём спорят описаниями по три круга. Инструмент тогда жил
   вне дерева и потерялся; теперь он здесь.

   Нужны npm-пакеты canvas и jsdom (только для разработки, в сборку не
   входят):  npm i canvas jsdom

   Запуск из корня дерева:
     node tools/shot.cjs out/now.png                 — карта как есть
     node tools/shot.cjs out/analemma.png analemma   — нажать явление,
                                                       прокрутить 400 кадров
     node tools/shot.cjs out/shot.png --snapshot     — снимок кнопкой:
                                                       холст + строка подписи

   Ловушка node-canvas: drawImage не принимает холст jsdom — ему нужно
   подставлять сам node-canvas (__c ниже). Перехват стоит и в снимке. */

const fs = require("fs");
const path = require("path");
const { createCanvas } = require("canvas");
const { JSDOM } = require("jsdom");

const out = process.argv[2] || "out/shot.png";
const arg = process.argv[3] || "";
const W = 1000, H = 760;

const html = fs.readFileSync(path.join(__dirname, "..", "dist", "skymap.html"), "utf8");
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const win = dom.window, doc = win.document;

/* каждому канвасу — свой node-canvas; drawImage подменяет jsdom-холст */
function arm(el, w, h){
  const c = createCanvas(w, h);
  el.__c = c;
  const x = c.getContext("2d");
  const draw0 = x.drawImage.bind(x);
  x.drawImage = (img, ...a) => draw0(img && img.__c ? img.__c : img, ...a);
  el.getContext = () => x;
  return c;
}
const skyEl = doc.getElementById("sky");
Object.defineProperty(skyEl, "clientWidth",  { value: W });
Object.defineProperty(skyEl, "clientHeight", { value: H });
arm(skyEl, W, H);
const mk0 = doc.createElement.bind(doc);
doc.createElement = (tag) => {
  const el = mk0(tag);
  if (tag === "canvas"){
    let w = 300, h = 150;
    Object.defineProperty(el, "width",  { get: () => w, set: v => { w = v; arm(el, Math.max(1, w), Math.max(1, h)); } });
    Object.defineProperty(el, "height", { get: () => h, set: v => { h = v; arm(el, Math.max(1, w), Math.max(1, h)); } });
    arm(el, w, h);
  }
  return el;
};
win.devicePixelRatio = 1;
win.matchMedia = () => ({ matches: false, addEventListener(){}, addListener(){} });
win.requestAnimationFrame = f => win.setTimeout(() => f(win.performance.now()), 0);

/* let/const живут только внутри своего eval — склеиваем все блоки в один
   и в конце выносим ручки наружу, как это делают стенды */
let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
src += `\nglobalThis.__x = { cam, resize, updateView, updateSky, draw,
  showEvent, startPlay, stopPlay, step, snapshotCanvas,
  EVENTS: window.EVENTS };`;
win.eval(src);
const X = win.__x;

X.cam.lat = 55.83; X.cam.longitudeEastDeg = 37.62;
X.cam.date = new win.Date(win.Date.UTC(2026, 7, 3, 18, 0));
X.resize(); X.updateView(); X.updateSky(); X.draw();

if (arg && arg !== "--snapshot"){
  /* нажать явление и прокрутить кадры хода — так снимается аналемма */
  X.showEvent(X.EVENTS.find(e => e.id === arg));
  X.startPlay();
  for (let i = 0; i < 400; i++) X.step((i+1)*250);
  X.stopPlay();
}

fs.mkdirSync(path.dirname(out), { recursive: true });
if (process.argv.includes("--snapshot") || arg === "--snapshot"){
  fs.writeFileSync(out, X.snapshotCanvas().__c.toBuffer("image/png"));
} else {
  fs.writeFileSync(out, skyEl.__c.toBuffer("image/png"));
}
console.log("записан", out);
