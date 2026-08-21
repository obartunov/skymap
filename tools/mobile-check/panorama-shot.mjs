/* ── Снимки панорамы горизонта (SUN-PANORAMA-1, приёмка A–F) ──────────
 *
 * Не часть гейта: гейт отвечает «сломано или нет», а здесь делаются
 * картинки, которые смотрит человек. Запуск: make panorama-shot.
 *
 * Сюжет открывается ТЕМ ЖЕ ПУТЁМ, что у человека — нажатием кнопки
 * «ev-sun-day-path» в библиотеке. Ни одной внутренней двери карты стенд
 * не дёргает: если развёртка не открывается кнопкой, снимка не будет.
 *
 * Лесенка браузеров повторяет tools/mobile-check/check.mjs. Дублирование
 * названо: check.mjs — скрипт, а не модуль, и вытаскивать из него общий
 * кусок значило бы трогать проверку ради снимков.
 */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const ДИСТ = resolve(КОРЕНЬ, "dist");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "panorama");

const СИСТЕМНЫЕ = ["chromium", "chromium-browser", "google-chrome",
                   "google-chrome-stable", "chrome"];
async function найтиБраузер(){
  if (process.env.CHROME) return { путь: process.env.CHROME, args: [] };
  for (const имя of СИСТЕМНЫЕ){
    try {
      const п = execFileSync("which", [имя], { encoding: "utf8" }).trim();
      if (п) return { путь: п, args: [] };
    } catch { /* нет — следующий */ }
  }
  const { default: sparticuz } = await import("@sparticuz/chromium");
  return { путь: await sparticuz.executablePath(), args: sparticuz.args };
}

function поднятьСервер(корень){
  const типы = { ".html":"text/html; charset=utf-8", ".js":"text/javascript",
                 ".css":"text/css", ".png":"image/png", ".json":"application/json" };
  const s = createServer(async (req, res) => {
    const путь = resolve(корень, decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "skymap.html");
    if (!путь.startsWith(корень)){ res.writeHead(403); return res.end(); }
    try {
      const тело = await readFile(путь);
      res.writeHead(200, { "content-type": типы[extname(путь)] || "application/octet-stream" });
      res.end(тело);
    } catch { res.writeHead(404); res.end("нет"); }
  });
  return new Promise(ok => s.listen(0, "127.0.0.1",
    () => ok({ url: `http://127.0.0.1:${s.address().port}/skymap.html`,
               закрыть: () => new Promise(r => s.close(r)) })));
}

/* Сцена прибивает миг, место, взгляд и слои — как у mobile-check. Час
   дневной: сюжет всё равно ставит свой, но открывать карту ночью и
   ждать солнечную дугу было бы странно. */
const сцена = (мс) => `#scene=v1;t=${мс};o=55.8333,37.6167,earth;v=h,0,180,1,150`
  + `;p=catalog,0,stars.fig.col.ecl.nam.leg.lum.sun.moon.pl.mw.cl.dso.met.grad;z=180`;
const мс = (iso) => Date.parse(iso);

const ПРИЁМКА = [
  ["A-22-августа",      "sun-day-path", "2026-08-22T09:00:00Z", 412, 915, 2],
  ["B-солнцестояние-июнь", "sun-day-path", "2026-06-21T09:00:00Z", 412, 915, 2],
  ["C-солнцестояние-декабрь", "sun-day-path", "2026-12-21T09:00:00Z", 412, 915, 2],
  ["D-равноденствие",   "sun-day-path", "2026-03-20T09:00:00Z", 412, 915, 2],
  ["E-узкий-телефон",   "sun-day-path", "2026-08-22T09:00:00Z", 360, 740, 3],
  ["F-ландшафт",        "sun-day-path", "2026-08-22T09:00:00Z", 844, 390, 3],
  ["G-четыре-сезона",   "sun-seasons",  "2026-08-22T09:00:00Z", 412, 915, 2],
  ["H-сезоны-ландшафт", "sun-seasons",  "2026-08-22T09:00:00Z", 844, 390, 3],
];

const бр = await найтиБраузер();
const сервер = await поднятьСервер(ДИСТ);
await mkdir(СНИМКИ, { recursive: true });
const браузер = await puppeteer.launch({ executablePath: бр.путь, headless: "new",
  args: [...бр.args, "--no-sandbox", "--font-render-hinting=none"] });
let ошибок = 0;
for (const [имя, рецепт, дата, w, h, dpr] of ПРИЁМКА){
  const стр = await браузер.newPage();
  const консоль = [];
  стр.on("console", m => { if (m.type() === "error") консоль.push(m.text()); });
  стр.on("pageerror", e => консоль.push(String(e.message)));
  await стр.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: true,
                          hasTouch: true });
  await стр.goto(сервер.url + сцена(мс(дата)), { waitUntil: "load" });
  await new Promise(r => setTimeout(r, 700));
  /* тем же путём, что человек: библиотека → кнопка сюжета */
  const открыт = await стр.evaluate((id) => {
    const b = document.getElementById("ev-" + id);
    if (!b) return false;
    b.click();
    return true;
  }, рецепт);
  if (!открыт){ console.log(`  ${имя}: кнопки сюжета нет`); ошибок++; }
  /* Человек, выбрав сюжет, закрывает меню тем же значком: иначе панель
     стоит поверх картинки и снимок показывает не небо, а меню. */
  await new Promise(r => setTimeout(r, 400));
  await стр.evaluate(() => { const m = document.getElementById("menu"); if (m) m.click(); });
  /* и записка сюжета гаснет сама — ждём, чтобы снимок был про дугу */
  await new Promise(r => setTimeout(r, 6000));
  const файл = resolve(СНИМКИ, имя + ".png");
  await стр.screenshot({ path: файл });
  /* и число, а не только картинка: где легли концы дуги */
  const мера = await стр.evaluate(() => {
    if (typeof state === "undefined") return null;
    return { панорама: !!(state.panorama && state.panorama.active) };
  }).catch(() => null);
  console.log(`  ${имя}: ${w}×${h}@${dpr}, ${файл.replace(КОРЕНЬ + "/", "")}`
            + `, ошибок в консоли ${консоль.length}`
            + (мера ? `, панорама ${мера.панорама}` : ""));
  if (консоль.length){ ошибок++; console.log("     " + консоль.slice(0, 3).join("\n     ")); }
  await стр.close();
}
await браузер.close();
await сервер.закрыть();
console.log(ошибок ? `\nснимки сделаны, но замечаний ${ошибок}` : "\nснимки сделаны, консоль чиста");
process.exit(ошибок ? 1 : 0);
