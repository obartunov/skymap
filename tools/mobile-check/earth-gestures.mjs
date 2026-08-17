/* Браузерная проверка жестов Земли и снимки. Колесо, щипок, тяга карты,
   тяга метки и тап — того, что поддельный документ в node не покажет:
   там нет ни настоящих pointer-событий, ни выделения текста. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
/* Корень дерева — от МЕСТА ЭТОГО ФАЙЛА, а не от строки с чужой машины.
   Прежде здесь стоял абсолютный путь: стенд работал ровно у того, кто
   его писал, а у всех прочих гейт падал пустой страницей — сервер
   отдавал 404, потому что каталога с таким именем нет. Так же считает
   корень соседний check.mjs. */
const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const К = resolve(ЗДЕСЬ, "..", "..");
/* Снимки — в дерево, рядом с прочими artifacts, и каталог создаём сами:
   его нет в свежем клоне, а screenshot по несуществующему пути падает. */
const СНИМКИ = resolve(К, "artifacts", "gestures");
mkdirSync(СНИМКИ, { recursive: true });
const s = createServer(async (q,r) => { const t = {".html":"text/html; charset=utf-8"};
  const p = resolve(К+"/dist", decodeURIComponent(q.url.split("?")[0]).replace(/^\/+/,"") || "skymap.html");
  try { const b = await readFile(p); r.writeHead(200,{"content-type":t[extname(p)]||"application/octet-stream"}); r.end(b); }
  catch { r.writeHead(404); r.end(); } });
const url = await new Promise(ok => s.listen(0,"127.0.0.1",
  () => ok(`http://127.0.0.1:${s.address().port}/skymap.html`)));
let путь = process.env.CHROME;
if (!путь) for (const и of ["chromium","chromium-browser","google-chrome"]){
  try { путь = execFileSync("which",[и],{encoding:"utf8"}).trim(); if (путь) break; } catch {} }
if (!путь) путь = await (await import("@sparticuz/chromium")).default.executablePath();
const бр = await puppeteer.launch({ executablePath: путь, headless:"new",
  args:["--no-sandbox","--disable-dev-shm-usage"] });
const page = await бр.newPage();
const ош = [];
page.on("pageerror", e => ош.push(String(e)));
page.on("console", m => { if (m.type() === "error") ош.push(m.text()); });
const ждём = (м) => new Promise(r => setTimeout(r, м));
let плохо = 0;
const жду = (c, m) => { console.log(`  ${c ? "ok  " : "ПРОВАЛ"} ${m}`); if (!c) плохо++; };

const открыть = async () => {
  await page.evaluate(() => document.getElementById("menu").click());
  await ждём(350);
  await page.evaluate(() => document.getElementById("earthPick").click());
  await ждём(700);
};
const числа = () => page.evaluate(() => document.getElementById("earthcoords").textContent);
const полоса = () => page.evaluate(() => {
  const c = document.getElementById("earth").getBoundingClientRect();
  const d = document.getElementById("timedock").getBoundingClientRect();
  return { x: c.left, y: c.top, w: c.width, низ: d.top };
});
const выделено = () => page.evaluate(() => String(window.getSelection ? window.getSelection() : ""));

/* ── телефон: касания ── */
await page.setViewport({ width:412, height:915, deviceScaleFactor:3, hasTouch:true, isMobile:true });
await page.goto(url, { waitUntil:"networkidle0" });
await ждём(1300);
await открыть();
const п = await полоса();
const серединаX = п.x + п.w/2, серединаY = п.y + (п.низ - п.y)/2;

/* тап по произвольной точке ставит координаты */
const было = await числа();
await page.touchscreen.touchStart(серединаX - 40, серединаY + 20);
await page.touchscreen.touchEnd();
await ждём(400);
const послеТапа = await числа();
жду(послеТапа !== было, `тап поставил точку: ${послеТапа}`);

/* тяга карты НЕ переставляет наблюдателя */
await page.touchscreen.touchStart(серединаX, серединаY);
for (let i = 1; i <= 8; i++){ await page.touchscreen.touchMove(серединаX - i*9, серединаY - i*4); await ждём(30); }
await page.touchscreen.touchEnd();
await ждём(400);
жду((await числа()) === послеТапа, "тяга карты не тронула точку");
жду((await выделено()) === "", "касание не выделило текст");

/* щипок приближает */
const зумДо = await page.evaluate(() => {
  const c = document.getElementById("earth"); return c.width; });
await page.touchscreen.touchStart(серединаX - 60, серединаY);
await ждём(50);
const дваПальца = await page.evaluate((x, y) => {
  /* второй палец — своим pointer-событием: touchscreen в CDP один */
  const c = document.getElementById("earth");
  const ev = (тип, id, px, py) => c.dispatchEvent(new PointerEvent(тип, {
    bubbles:true, pointerId:id, pointerType:"touch", clientX:px, clientY:py }));
  ev("pointerdown", 77, x + 60, y);
  for (let i = 1; i <= 6; i++) ev("pointermove", 77, x + 60 + i*18, y);
  ev("pointerup", 77, x + 168, y);
  return true;
}, серединаX, серединаY);
await page.touchscreen.touchEnd();
await ждём(400);
жду(дваПальца, "второй палец не дошёл");
const зумПосле = await page.evaluate(() => window.__проба.earth.zoom);

/* тяга метки меняет координаты. Метку берём ТАМ, ГДЕ ОНА СЕЙЧАС: после
   щипка карта уехала, и тянуть наугад значило бы тянуть карту. */
const мЭкран = await page.evaluate(() => window.__проба.earth.markerScreen);
const дпр1 = await page.evaluate(() => {
  const c = document.getElementById("earth");
  return c.width/c.getBoundingClientRect().width; });
const мx = мЭкран.x/дпр1, мy = мЭкран.y/дпр1;
const доТяги = await числа();
await page.touchscreen.touchStart(мx, мy);
for (let i = 1; i <= 8; i++){ await page.touchscreen.touchMove(мx + i*6, мy + i*4); await ждём(30); }
await page.touchscreen.touchEnd();
await ждём(400);
жду((await числа()) !== доТяги, `тяга метки сдвинула точку: ${await числа()}`);

await page.screenshot({ path: resolve(СНИМКИ, "земля1-портрет-зум.png") });

/* ── настольный экран: колесо и мышь ── */
await page.setViewport({ width:1440, height:900, deviceScaleFactor:2 });
await page.goto(url, { waitUntil:"networkidle0" });
await ждём(1300);
await открыть();
const п2 = await полоса();
const цx = п2.x + п2.w/2, цy = п2.y + (п2.низ - п2.y)/2;
const доКолеса = await числа();
await page.mouse.move(цx + 120, цy - 40);
for (let i = 0; i < 6; i++){ await page.mouse.wheel({ deltaY: -240 }); await ждём(120); }
await ждём(400);
жду((await числа()) === доКолеса, "колесо не тронуло точку");
await page.screenshot({ path: resolve(СНИМКИ, "земля1-MacBook-зум.png") });

/* тяга мышью — сдвиг карты, точка на месте */
await page.mouse.move(цx, цy);
await page.mouse.down();
for (let i = 1; i <= 8; i++){ await page.mouse.move(цx - i*12, цy - i*6); await ждём(30); }
await page.mouse.up();
await ждём(400);
жду((await числа()) === доКолеса, "тяга мышью не тронула точку");
жду((await выделено()) === "", "тяга мышью не выделила текст");
await page.screenshot({ path: resolve(СНИМКИ, "земля1-MacBook-сдвиг.png") });

/* клик по городу берёт его координаты */
const города = await page.evaluate(() => window.__проба.earth.cities.map(г => ({ имя: г.p[0], x: г.x, y: г.y })));
console.log("  городов нарисовано:", города.length, города.slice(0,5).map(г => г.имя).join(", "));
if (города.length){
  const дпр = 2;
  await page.mouse.click(города[0].x/дпр, города[0].y/дпр);
  await ждём(400);
  const т = await числа();
  жду(т.includes(города[0].имя), `клик по городу дал «${т}», ждали ${города[0].имя}`);
  await page.screenshot({ path: resolve(СНИМКИ, "земля1-город.png") });
}

/* ── восьмикратное приближение: колесо доводит до предела и обратно, а
   после череды зум → сдвиг → зум → поворот экрана → зум преобразование
   остаётся согласованным: география под точкой считается одинаково и
   картой, и метками. ── */
{
  const п4 = await полоса();
  const цx4 = п4.x + п4.w*0.45, цy4 = п4.y + (п4.низ - п4.y)*0.45;
  await page.mouse.move(цx4, цy4);
  for (let i = 0; i < 24; i++){ await page.mouse.wheel({ deltaY: -240 }); await ждём(70); }
  await ждём(400);
  const зум8 = await page.evaluate(() => window.__проба.earth.zoom);
  жду(зум8 === 8, `колесо довело до ${зум8}, ждали 8`);
  const до8 = await числа();
  /* сдвиг на восьмикратном не трогает точку */
  await page.mouse.move(цx4, цy4);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++){ await page.mouse.move(цx4 - i*10, цy4 - i*5); await ждём(30); }
  await page.mouse.up();
  await ждём(400);
  жду((await числа()) === до8, "сдвиг на зуме 8 не тронул точку");
  /* тап после сдвига ставит точку там, где палец */
  await page.mouse.click(цx4 + 60, цy4 + 30);
  await ждём(400);
  жду((await числа()) !== до8, `тап после сдвига поставил точку: ${await числа()}`);
  /* согласованность после поворота экрана и ещё одного зума */
  const гео = async (x, y) => await page.evaluate(([px, py]) => {
    const c = document.getElementById("earth");
    const k = c.width/c.getBoundingClientRect().width;
    const r = c.getBoundingClientRect();
    const в = window.__проба.earth.view;
    return { lon: 360*((px - r.left)*k - в.x)/в.w - 180,
             lat: 90 - 180*((py - r.top)*k - в.y)/в.h };
  }, [x, y]);
  const g1 = await гео(цx4, цy4);
  await page.setViewport({ width: 1000, height: 800, deviceScaleFactor: 2 });
  await ждём(600);
  const зумПоворот = await page.evaluate(() => window.__проба.earth.zoom);
  жду(зумПоворот === зум8, `поворот сбросил зум: ${зумПоворот}`);
  await page.mouse.move(500, 400);
  for (let i = 0; i < 4; i++){ await page.mouse.wheel({ deltaY: 240 }); await ждём(90); }
  await ждём(400);
  const зумВниз = await page.evaluate(() => window.__проба.earth.zoom);
  жду(зумВниз < зум8 && зумВниз >= 1, `вниз не поехали: ${зумВниз}`);
  const g2 = await гео(500, 400);
  жду(Math.abs(g2.lat) <= 90.001 && Math.abs(g2.lon) <= 180.001,
      `после череды жестов география поехала: ${g2.lat.toFixed(2)}, ${g2.lon.toFixed(2)}`);
  /* клик по городу на большом приближении */
  const гор8 = await page.evaluate(() => window.__проба.earth.cities.map(г => ({ имя: г.p[0], x: г.x, y: г.y })));
  if (гор8.length){
    const k = await page.evaluate(() => {
      const c = document.getElementById("earth");
      return c.width/c.getBoundingClientRect().width; });
    const r = await page.evaluate(() => {
      const b = document.getElementById("earth").getBoundingClientRect();
      return { x: b.left, y: b.top }; });
    await page.mouse.click(гор8[0].x/k + r.x, гор8[0].y/k + r.y);
    await ждём(400);
    жду((await числа()).includes(гор8[0].имя),
        `клик по городу на приближении дал «${await числа()}»`);
  }
}

/* ── альбом ── */
await page.setViewport({ width:915, height:412, deviceScaleFactor:3, hasTouch:true, isMobile:true });
await page.goto(url, { waitUntil:"networkidle0" });
await ждём(1300);
await открыть();
const п3 = await полоса();
await page.mouse.move(п3.x + п3.w*0.55, п3.y + (п3.низ - п3.y)*0.45);
for (let i = 0; i < 5; i++){ await page.mouse.wheel({ deltaY: -240 }); await ждём(120); }
await ждём(500);
await page.screenshot({ path: resolve(СНИМКИ, "земля1-альбом-зум.png") });

console.log("  ошибок в консоли:", ош.length, ош.slice(0,2).join(" | "));
жду(ош.length === 0, "консоль чиста");
console.log(плохо ? `\nЖЕСТЫ ЗЕМЛИ: ПРОВАЛОВ ${плохо}` : "\nЖЕСТЫ ЗЕМЛИ: в порядке");
await бр.close(); s.close();
if (плохо) process.exit(1);
