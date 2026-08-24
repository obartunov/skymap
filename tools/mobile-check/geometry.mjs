/* ── Геометрия опыта: что НАРИСОВАНО, а не что объявлено ──────────────
 *
 * Часть гейта, а не снимочный инструмент. Причина названа прямо: дважды
 * подряд логическое состояние разметки было верным, а пиксели — нет.
 * Кнопки объявлены display:flex, и это перебивало атрибут hidden;
 * проверка «э.hidden === true» такой дефект пропускает. Поэтому здесь
 * меряются только getBoundingClientRect, вычисленный стиль и настоящие
 * пересечения площадей.
 *
 * Договоры (P1–P5): заголовок не спорит с шапкой, подвал не накрывает
 * врезку и ползунок, врезка целиком внутри поля, диск Луны свободен от
 * органов И ОТ ВРЕЗКИ, меню закрывается само.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
const КОРЕНЬ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
async function бп(){ if (process.env.CHROME) return {путь:process.env.CHROME,args:[]};
  for (const и of ["chromium","chromium-browser","google-chrome"]) { try { const п=execFileSync("which",[и],{encoding:"utf8"}).trim(); if(п) return {путь:п,args:[]}; } catch {} }
  const { default:s } = await import("@sparticuz/chromium"); return { путь: await s.executablePath(), args: s.args }; }
function срв(корень){ const s=createServer(async(req,res)=>{ const п=resolve(корень,decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
    try{ const т=await readFile(п); res.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); res.end(т);}catch{res.writeHead(404);res.end();}});
  return new Promise(ok=>s.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${s.address().port}/skymap.html`,закрыть:()=>new Promise(r=>s.close(r))}))); }

let провалов = 0;
const проверка = (имя, годно, пояснение="") => {
  console.log(`  ${имя.padEnd(46,".")} ${годно ? "ok" : "FAIL"}${пояснение ? "  " + пояснение : ""}`);
  if (!годно) провалов++;
};

const бр = await бп(), сер = await срв(resolve(КОРЕНЬ, "dist"));
const б = await puppeteer.launch({ executablePath: бр.путь, headless: "new",
                                   args: [...бр.args, "--no-sandbox"] });
console.log("геометрия опыта (реальные прямоугольники)\n");

const МЕРА = async (стр) => стр.evaluate(() => {
  /* Прямоугольник берётся у НАРИСОВАННОГО: если вычисленный стиль
     говорит display:none или элемент нулевой, прямоугольника нет. */
  const r = (id) => { const э = document.getElementById(id); if (!э) return null;
    const с = getComputedStyle(э);
    if (с.display === "none" || с.visibility === "hidden" || +с.opacity === 0) return null;
    const b = э.getBoundingClientRect();
    return (b.width && b.height) ? { x:b.x, y:b.y, w:b.width, h:b.height } : null; };
  const S = (a,b) => (!a||!b) ? 0
    : Math.max(0, Math.min(a.x+a.w,b.x+b.w) - Math.max(a.x,b.x))
    * Math.max(0, Math.min(a.y+a.h,b.y+b.h) - Math.max(a.y,b.y));
  const дпр = window.devicePixelRatio || 1;
  const в = __проба.earth.inset && __проба.earth.inset.view;
  const врезка = в ? { x:в.x/дпр, y:в.y/дпр, w:в.w/дпр, h:в.h/дпр } : null;
  const м = __проба.показаннаяЛуна;
  const луна = (м && м.x !== null)
    ? { x:м.x - м.радиусPx, y:м.y - м.радиусPx, w:2*м.радиусPx, h:2*м.радиусPx } : null;
  const органы = ["expFoot","expHead","latRail","timedock"].map(r);
  return {
    P1: S(r("topbar"), r("expHead")),
    P2: S(r("expFoot"), врезка),
    P2b: S(r("expFoot"), r("latRail")),
    P3: врезка ? (врезка.x >= 0 && врезка.y >= 0
                  && врезка.x + врезка.w <= innerWidth
                  && врезка.y + врезка.h <= innerHeight) : false,
    P4a: органы.map(о => S(луна, о)).reduce((a,b)=>a+b, 0),
    P4b: S(луна, врезка),
    есть: { луна: !!луна, врезка: !!врезка, шапкаОпыта: !!r("expHead") },
    луна, врезка,
  };
});

for (const [имяКадра, w, h, dpr] of [["десктоп 1280×720", 1280, 720, 2],
                                     ["телефон 412×850", 412, 850, 2]]){
  const стр = await б.newPage();
  await стр.setViewport({ width:w, height:h, deviceScaleFactor:dpr,
                          isMobile:w<600, hasTouch:w<600 });
  await стр.goto(сер.url, { waitUntil: "load" });
  await new Promise(r=>setTimeout(r,700));
  await стр.evaluate(()=>{ document.getElementById("menu").click();
    const д=document.getElementById("events"); if(д) д.open=true; });
  await new Promise(r=>setTimeout(r,250));
  await стр.evaluate(()=>document.getElementById("ev-moon-latitude").click());
  await new Promise(r=>setTimeout(r,900));
  /* P5: меню закрылось само — измеряется по вычисленному стилю */
  const менюВидно = await стр.evaluate(()=>{
    const п = document.getElementById("panel");
    return getComputedStyle(п).display !== "none" && !п.hidden; });
  console.log(имяКадра);
  проверка("P5 меню закрылось после запуска опыта", !менюВидно);
  for (const φ of [23.45, 0, -30]){
    await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
      s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    await new Promise(r=>setTimeout(r,450));
    const м = await МЕРА(стр);
    const мет = `φ=${φ}`;
    проверка(`P1 шапка × заголовок (${мет})`, м.P1 === 0, `${м.P1.toFixed(0)} px²`);
    проверка(`P2 подвал × врезка (${мет})`, м.P2 === 0, `${м.P2.toFixed(0)} px²`);
    проверка(`P2 подвал × ползунок (${мет})`, м.P2b === 0, `${м.P2b.toFixed(0)} px²`);
    проверка(`P3 врезка внутри поля (${мет})`, м.P3 === true);
    проверка(`P4a диск Луны × органы (${мет})`, м.P4a === 0, `${м.P4a.toFixed(0)} px²`);
    проверка(`P4b диск Луны × врезка (${мет})`, м.P4b === 0, `${м.P4b.toFixed(0)} px²`);
    if (!м.есть.луна || !м.есть.врезка || !м.есть.шапкаОпыта)
      проверка(`меры непустые (${мет})`, false, JSON.stringify(м.есть));
  }
  /* ── ИЗВЕСТНЫЙ ДЕФЕКТ: низкий месяц уходит под подвал опыта ─────────
     На высоких широтах учебный месяц стоит низко (на широте человека
     6.6°, на +60 — 3.8°), и его диск заходит под подвал оболочки.
     Дефект НЕ новый: замерено на d1320cb с прежним прибитым кадром
     alt 20°/×0.5 — 1360 px² на входе и 1560 px² при φ=60. Прежде его
     просто никто не мерил: гейт проверял 23.45/0/−30, где месяц высоко.

     Камерой он не чинится: рост высоты взгляда уводит месяц ВНИЗ
     (alt 0 → y 694, alt 20 → y 780), поднять его нужен отрицательный
     наклон, а в Горизонте он запрещён; отдаление тоже ухудшает
     (×0.5 → 4355 px²). Чинить надо свободной областью: подвал опыта не
     входит в insets кадра, и наводка о нём не знает, тогда как врезка
     Земли обходит его через опНизPx().

     Здесь он ЖДЁТ решения, а не молчит: числа печатаются каждым гейтом,
     а потолок держит его от тихого роста. Исчезнет — гейт скажет снять
     пометку. На широком экране дефекта нет вовсе (замерено 0 px² на
     1280×720), и там это обычная проверка, а не пометка. */
  const ПОТОЛОК = { "вход": 5200, "60": 5200 };
  const узкий = w < 600;
  for (const [мет, φ] of [["вход", null], ["60", 60]]){
    if (φ !== null)
      await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
        s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    else
      await стр.evaluate(()=>{ const s=document.getElementById("latSlide");
        s.value=String(state.observer.latitudeDeg);
        s.dispatchEvent(new Event("input",{bubbles:true})); });
    await new Promise(r=>setTimeout(r,450));
    const м = await МЕРА(стр);
    if (!узкий){
      проверка(`P4a диск Луны × органы (φ=${мет})`, м.P4a === 0, `${м.P4a.toFixed(0)} px²`);
      continue;
    }
    if (м.P4a === 0)
      проверка(`XFAIL месяц под подвалом (${мет}) — ДЕФЕКТ ИСЧЕЗ, снимите пометку`,
               false, "0 px²");
    else
      проверка(`XFAIL месяц под подвалом (${мет})`, м.P4a <= ПОТОЛОК[мет],
               `${м.P4a.toFixed(0)} px² при потолке ${ПОТОЛОК[мет]}`);
  }
  /* P6: выход возвращает обычную карту */
  await стр.evaluate(()=>document.getElementById("expExit").click());
  await new Promise(r=>setTimeout(r,500));
  const после = await стр.evaluate(()=>({
    оболочка: getComputedStyle(document.getElementById("expShell")).display !== "none",
    шапка: getComputedStyle(document.getElementById("hud")).display !== "none",
    снимок: getComputedStyle(document.getElementById("shotTop")).display !== "none" }));
  проверка("P6 выход вернул шапку и значки", !после.оболочка && после.шапка && после.снимок,
           JSON.stringify(после));
  console.log("");
  await стр.close();
}
await б.close(); await сер.закрыть();
console.log(провалов ? `ГЕОМЕТРИЯ: провалов ${провалов}` : "ГЕОМЕТРИЯ: в порядке");
process.exit(провалов ? 1 : 0);
