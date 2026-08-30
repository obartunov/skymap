/* Снимок диагностической сцены пыли (COMETS-1B). Глаза для среды без
   браузера: устройство то же, что у tools/shot.cjs, но кадр наводится на
   комету публичной дверью goToComet и включается пыль.

   Это ДИАГНОСТИКА, а не вид неба: на одном кадре должны быть различимы
   голова, ионный хвост, путь ядра, синдины и синхроны. Красотой хвоста
   занимается COMETS-NATURAL-PRESENTATION-1, а не этот инструмент.

   Нужны npm-пакеты canvas и jsdom (только для разработки):
     npm i canvas jsdom

     node tools/comet-dust-shot.cjs out/neowise.png "C/2020 F3"
     node tools/comet-dust-shot.cjs out/bopp.png    "C/1995 O1" 1997
     node tools/comet-dust-shot.cjs out/nat.png "C/2020 F3" "" 40 natural

   Шестой довод natural снимает НАТУРАЛЬНЫЙ вид без надпечатки: тот же
   кадр, что видит человек, до всякого разбора. */

const fs = require("fs");
const path = require("path");
const { createCanvas } = require("canvas");
const { JSDOM } = require("jsdom");

const out = process.argv[2] || "out/comet-dust.png";
const ид = process.argv[3] || "C/2020 F3";
const появление = process.argv[4] || undefined;
const W = 1000, H = 760;

const html = fs.readFileSync(path.join(__dirname, "..", "dist", "skymap.html"), "utf8");
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const win = dom.window, doc = win.document;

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

let src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
src += `\nglobalThis.__x = { cam, state, resize, renderNow, draw, goToApparition, setFov };`;
win.eval(src);
const X = win.__x;

/* Карта, а не купол: диагностике нужна вся сфера, иначе половина веера
   уходит под горизонт и спорить будет не о чем. */
X.cam.dome = false;
X.cam.lat = 55.83; X.cam.longitudeEastDeg = 37.62;
X.resize();
const р = X.goToApparition(ид, появление);
if (!р){ console.error("появление недоступно:", ид, появление || ""); process.exit(1); }
/* Пыль просят явно — обычный вид неба её не несёт.

   Сетка снимка ГУЩЕ первого набора, и это сознательно: ломаная между
   двумя далёкими узлами — хорда, а не сама синдина, и на возрастах за
   20 суток она врёт о форме. Загущение здесь — политика ПОКАЗА, у неё
   нет физического смысла; сама сетка от этого не меняется. */
const ВОЗРАСТЫ = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 11, 15, 20, 27, 36];
const БЕТЫ = [0.03, 0.1, 0.3, 0.6, 1.0];
X.state.display.comet = Object.assign({}, X.state.display.comet,
  { diagnostic: process.argv[6] !== "natural", dust: process.argv[6] !== "natural",
    dustAges: ВОЗРАСТЫ, dustBetas: БЕТЫ,
    pastDays: 40, futureDays: 5, pathStepDays: 0.5 });
X.setFov(Number(process.argv[5]) || 55);
X.renderNow(); X.draw();

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, skyEl.__c.toBuffer("image/png"));
const с = X.state.display.comet;
const г = р.observation.localGeometry;
console.log(`записан ${out}: ${с.id}/${с.apparition}, JD ${р.observation.ephemeris.jd}, ` +
            (г ? `азимут ${г.azimuth.toFixed(1)}°, высота ${г.altitude.toFixed(1)}°`
               : `положение вне интервала решения`));
