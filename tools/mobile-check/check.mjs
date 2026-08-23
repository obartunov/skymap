/* ══════════════════════════════════════════════════════════════════════
   MOBILE-CHECK-0 — проверка карты в НАСТОЯЩЕМ браузере с мобильным
   экраном и касаниями.

   Зачем отдельно от tests/*.mjs. Стенды поднимают карту в поддельном
   документе, который отдаёт элемент на ЛЮБОЙ getElementById. Пропажу
   разметки таким документом не поймать: однажды карта падала при
   загрузке, а все стенды были зелёные. Здесь настоящий Chromium,
   настоящие CSS и события, и первый же гейт — «страница вообще
   загрузилась».

   Три разных статуса вместо одного «всё зелёное»:
     UNIT     tests/*.mjs      — математика, искатели, календарный шаг
     BROWSER  этот файл        — разметка, раскладка, попадание пальцем
     VISUAL   artifacts/mobile — снимки, которые смотрит человек

   Чего этот файл НЕ заменяет: настоящего телефона. За устройством
   остаются размер целей под пальцем, chrome браузера и safe areas,
   экранная клавиатура, датчик поворота, попиксельная отрисовка, jank и
   системный лист «поделиться». Правильная формулировка результата —
   «эмуляционный mobile-check прошёл; физический device check не
   выполнен», а не «проверить не могу».

   Браузер берётся по лесенке (первый найденный):
     $CHROME → системный chromium/chrome → @sparticuz/chromium → FAIL.
   Карта остаётся без единой зависимости: npm тут только у стенда.
                                                                       */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const ЗДЕСЬ  = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const ДИСТ   = resolve(КОРЕНЬ, "dist");
/* Снимки пишутся в ЧЕРНОВИК и переезжают в приёмку только после зелёного
   прогона. Иначе красная проба оставляет после себя картинку сломанного
   состояния под именем приёмочной — я на этом уже подловился и выложил
   такую как доказательство. Класс ошибки опасный: ложное доказательство
   выглядит убедительнее отсутствия доказательства. */
const ЧЕРНОВИК = resolve(КОРЕНЬ, "artifacts", "probe");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "mobile");
const СЮЖЕТЫ = resolve(КОРЕНЬ, "artifacts", "sky1");

/* Небо для проверки задаётся ССЫЛКОЙ СЦЕНЫ — той самой дверью, которой
   человек делится небом (SCENE-0). Миг, место, взгляд и слои прибиты,
   поэтому ширина показаний не гуляет от запуска к запуску, а снимки
   сравнимы между заходами. z=180 — часы автора ссылки, иначе показания
   зависели бы от пояса машины. Внутренностей карты стенд не трогает. */
const СЦЕНА = "#scene=v1;t=1786413420000;o=55.8333,37.6167,earth;v=h,0,180,1,150"
            + ";p=catalog,0,stars.fig.col.ecl.nam.leg.lum.sun.moon.pl.mw.cl.dso.met.grad;z=180";

/* ── Лесенка браузеров ──────────────────────────────────────────────── */
const СИСТЕМНЫЕ = ["chromium", "chromium-browser", "google-chrome",
                   "google-chrome-stable", "chrome"];

async function найтиБраузер(){
  if (process.env.CHROME){
    if (!existsSync(process.env.CHROME))
      throw new Error(`$CHROME указывает на несуществующий файл: ${process.env.CHROME}`);
    return { путь: process.env.CHROME, откуда: "$CHROME", args: [] };
  }
  for (const имя of СИСТЕМНЫЕ){
    try {
      const п = execFileSync("which", [имя], { encoding: "utf8" }).trim();
      if (п) return { путь: п, откуда: "системный " + имя, args: [] };
    } catch { /* нет такого — пробуем следующий */ }
  }
  try {
    const { default: sparticuz } = await import("@sparticuz/chromium");
    const путь = await sparticuz.executablePath();
    return { путь, откуда: "@sparticuz/chromium (dev fallback)", args: sparticuz.args };
  } catch (e){
    throw new Error(
      "Браузера нет. Поставьте системный Chromium/Chrome, или укажите его\n" +
      "  в $CHROME, или подтяните dev-fallback:\n" +
      "      cd tools/mobile-check && npm ci\n" +
      `  (причина: ${e.message})`);
  }
}

/* ── Свой http-сервер: карта должна проверяться так, как её открывают ─
   Не file://: часть путей ведёт себя там иначе (системный лист
   «поделиться» на file:// намеренно погашен), и проверять надо не
   особый случай. */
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

/* ── Известные дефекты ──────────────────────────────────────────────────
   Новый стенд вскрывает дефекты, которые были и до него. Из-за них дерево
   не становится красным: они входят сюда ПОИМЁННО и считаются ожидаемыми
   (XFAIL). Всё остальное красное — красное.

   Запись не может протухнуть: если названный дефект перестал
   воспроизводиться, стенд говорит XPASS и падает. Значит после починки
   обязательно убрать запись — и та же проверка становится обычной
   обязательной. Число проверок внутри одного дефекта роли не играет:
   манифест ведётся по СМЫСЛУ, а не по строкам вывода.

   Жизненный цикл:  дефект есть → XFAIL, зелено
                    дефект починен → XPASS, красно
                    запись убрана → PASS, зелено                        */
const ИЗВЕСТНЫЕ = new Set([
  /* Пусто. Дефект SKY-1.4 (ряд восходов рисовался линией по горизонту и
     сливался с ним) закрыт общим видом показа presentation.kind=points —
     запись убрана, проверка стала обязательной. */
]);

/* ── Счёт проверок ──────────────────────────────────────────────────── */
let всего = 0, провалов = 0, ожидаемых = 0;
const дефекты = new Map();            // имя дефекта → сколько раз падал и прошёл
function проверка(имя, годно, пояснение = "", дефект = null){
  всего++;
  if (дефект){
    const с = дефекты.get(дефект) || { падал: 0, проходил: 0 };
    годно ? с.проходил++ : с.падал++;
    дефекты.set(дефект, с);
  }
  let метка;
  if (годно) метка = "ok";
  else if (дефект && ИЗВЕСТНЫЕ.has(дефект)){ метка = "xfail"; ожидаемых++; }
  else { метка = "FAIL"; провалов++; }
  const хвост = пояснение && !годно ? "  " + пояснение : "";
  console.log(`  ${имя.padEnd(46, ".")} ${метка}${хвост}`);
}

/* ── Что должно быть нажимаемо ──────────────────────────────────────── */
/* Значка наклона в этом списке нет намеренно: он появляется только если
   датчик поворота ОТВЕТИЛ, а в headless датчика нет вовсе. Его геометрия
   проверяется отдельно и только когда он показан. */
const ОРГАНЫ = ["menu", "fsTop", "nightTop", "shotTop", "shareTop", "tilt",
                "navPrev", "navSpanNow", "navNext", "navTrack"];
/* Правый столбик целиком: всё, что стоит в углу друг под другом. Ими
   пользуются, не глядя в панель, и накрыть их чем угодно — значит
   отнять их совсем. */
const СТОЛБИК = ["fsTop", "nightTop", "shotTop", "shareTop", "tilt"];
/* Первый ряд полосы времени — те органы, что обязаны стоять в одну
   строку и не наезжать друг на друга. После TIME-STEP-0 их три: две
   стрелки и промежуток между ними. */
const РЯД = ["navPrev", "navSpanNow", "navNext"];
const ЗАЗОР = 8;      // сколько CSS-пикселей обязано остаться между шапкой и ⛶

/* Геометрия снимается ОДНИМ проходом в странице: два прохода дали бы
   разные кадры, если между ними что-то шевельнулось. */
const снятьГеометрию = (органы) => {
  const прям = (el) => { const r = el.getBoundingClientRect();
    return { x:r.left, y:r.top, w:r.width, h:r.height, right:r.right, bottom:r.bottom,
             cx:r.left + r.width/2, cy:r.top + r.height/2 }; };
  const из = {};
  for (const id of органы){
    const el = document.getElementById(id);
    if (!el){ из[id] = null; continue; }
    const г = прям(el);
    const ц = document.elementFromPoint(Math.round(г.cx), Math.round(г.cy));
    /* Сколько строк занимает подпись — по СТРОЧНЫМ БОКСАМ самого текста.
       Считать высотой элемента нельзя: у кнопки есть отступы, и однострочная
       подпись честно даёт «две строки». Такая проверка краснела бы всегда и
       ничего не значила. */
    const д = document.createRange(); д.selectNodeContents(el);
    из[id] = { ...г,
      попал: !!ц && (ц === el || el.contains(ц) || ц.contains(el)),
      ктоТам: ц ? (ц.id || ц.tagName.toLowerCase()) : null,
      строк: д.getClientRects().length };
  }
  const c = document.querySelector("canvas");
  const cr = c.getBoundingClientRect();
  const dock = document.getElementById("timedock");
  const hud  = document.getElementById("hud");
  return {
    органы: из,
    canvas: { w: c.width, h: c.height, css: { w: cr.width, h: cr.height, x: cr.left, y: cr.top } },
    dock: dock ? { hidden: dock.hidden, ...прям(dock) } : null,
    hud: hud ? прям(hud) : null,
    здесь: (document.getElementById("navHere") || {}).textContent || "",
    вид: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
  };
};

/* ── Один экран ─────────────────────────────────────────────────────── */
async function экран(page, { имя, w, h, dpr }){
  console.log(`\n${имя} — ${w}×${h}, dpr ${dpr}, касания`);
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr,
                           hasTouch: true, isMobile: true });
  await new Promise(r => setTimeout(r, 600));
  const г = await page.evaluate(снятьГеометрию, ОРГАНЫ);
  await page.screenshot({ path: resolve(ЧЕРНОВИК, `mobile-${имя}.png`) });
  разобрать(имя, г, w, h);
  return г;
}

function разобрать(имя, г, w, h){
  /* Холст */
  проверка("холст не нулевой", г.canvas.w > 0 && г.canvas.h > 0,
           `${г.canvas.w}×${г.canvas.h}`);
  проверка("холст занимает экран",
           Math.abs(г.canvas.css.w - w) <= 1 && Math.abs(г.canvas.css.h - h) <= 1,
           `css ${г.canvas.css.w}×${г.canvas.css.h} против ${w}×${h}`);
  /* Полоса времени */
  проверка("полоса времени есть и видна",
           !!г.dock && !г.dock.hidden && г.dock.w > 0 && г.dock.h > 0);
  проверка("полоса времени внутри экрана",
           !!г.dock && г.dock.bottom <= h + 1 && г.dock.x >= -1);
  /* Цели */
  for (const id of ОРГАНЫ){
    const о = г.органы[id];
    if (!о){ проверка(`орган ${id} есть в разметке`, false, "нет элемента"); continue; }
    проверка(`${id}: размер и место`,
             о.w > 0 && о.h > 0 && о.x >= -1 && о.y >= -1 && о.right <= w + 1 && о.bottom <= h + 1,
             `${Math.round(о.w)}×${Math.round(о.h)} @ ${Math.round(о.x)},${Math.round(о.y)}`);
    проверка(`${id}: центр достаётся пальцем`, о.попал, `в центре ${о.ктоТам}`);
  }
  /* Шапка не имеет права заходить под кнопку полного экрана. Снимок
     показывает это человеку, проверка не даёт вернуться. */
  const fs = г.органы.fsTop;
  if (г.hud && fs)
    проверка("шапка не заходит под ⛶",
             г.hud.right + ЗАЗОР <= fs.x,
             `правый край шапки ${Math.round(г.hud.right)}, ⛶ слева ${Math.round(fs.x)}, зазор ${ЗАЗОР}`,
             "header-overlaps-fullscreen");
  /* Первый ряд полосы: одна строка, один уровень, без наездов. */
  const ряд = РЯД.map(id => [id, г.органы[id]]).filter(([, о]) => о);
  for (const [id, о] of ряд)
    проверка(`${id}: подпись в одну строку`, о.строк <= 1, `строк ${о.строк}`,
             id === "epochNow" ? "epoch-label-wraps" : null);
  if (ряд.length > 1){
    const центры = ряд.map(([, о]) => о.cy);
    const разброс = Math.max(...центры) - Math.min(...центры);
    проверка("ряд стоит на одном уровне", разброс <= 2, `разброс ${разброс.toFixed(1)} px`,
             "timedock-row-misaligned");
    let наезд = null;
    for (let i = 0; i < ряд.length && !наезд; i++)
      for (let j = i + 1; j < ряд.length && !наезд; j++){
        const a = ряд[i][1], b = ряд[j][1];
        if (a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom)
          наезд = `${ряд[i][0]} и ${ряд[j][0]}`;
      }
    проверка("органы ряда не наезжают друг на друга", !наезд, наезд || "");
  }
}

/* ── Ход ────────────────────────────────────────────────────────────── */
const БРАУЗЕР = await найтиБраузер();
if (!existsSync(resolve(ДИСТ, "skymap.html"))){
  console.error("Нет dist/skymap.html — сперва `make`.");
  process.exit(2);
}
for (const к of [ЧЕРНОВИК, СНИМКИ, СЮЖЕТЫ]) await mkdir(к, { recursive: true });
console.log(`BROWSER  ${БРАУЗЕР.откуда}\n         ${БРАУЗЕР.путь}`);

const сервер = await поднятьСервер(ДИСТ);
const браузер = await puppeteer.launch({ executablePath: БРАУЗЕР.путь,
                                         args: БРАУЗЕР.args, headless: "shell" });
const page = await браузер.newPage();

/* Гейт до всего остального: страница загрузилась и ничего не сказала в
   консоль. Поддельный документ такого не докажет. */
const ошибки = [];
page.on("console", м => м.type() === "error" && ошибки.push("console: " + м.text()));
page.on("pageerror", e => ошибки.push("pageerror: " + e.message));

await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 3,
                         hasTouch: true, isMobile: true });
await page.goto(сервер.url + СЦЕНА, { waitUntil: "load" });
await new Promise(r => setTimeout(r, 1200));

console.log("\nзагрузка");
проверка("страница без ошибок консоли и страницы", ошибки.length === 0, ошибки.slice(0, 3).join(" | "));

/* ── Два разных состояния, а не одно ─────────────────────────────────
   #note — ВРЕМЕННОЕ сообщение (4 с и уход с растворением). В headless оно
   всплывает штатно: доступа к месту нет, и карта честно говорит, что
   показывает точку из панели. Это законное состояние прибора, а не часть
   базовой сцены.

   Мерить геометрию, пока сообщение висит, нельзя: любой промах пальцем в
   орган под ним читается как дефект раскладки, хотя это перекрытие
   всплывшим сообщением. Ровно так и вышло в первом заходе с 📷.

   Поэтому: сперва проверяем договор самого сообщения, потом ЖДЁМ его
   ухода и только после этого снимаем геометрию и цели.

   Отдельный вопрос — обязаны ли органы оставаться нажимаемыми СКВОЗЬ
   сообщение — тут намеренно не решается и не проверяется. */
const состояниеСообщения = async () => page.evaluate(() => {
  const n = document.getElementById("note");
  if (!n) return { есть: false };
  const r = n.getBoundingClientRect();
  const c = document.querySelector("canvas");
  return { есть: true, видно: !n.hidden, текст: (n.textContent || "").trim(),
           x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height,
           холст: { w: c.width, h: c.height } };
});
const ждать = async (условие, срок) => {
  const до = Date.now() + срок;
  for (;;){
    const с = await состояниеСообщения();
    if (условие(с) || Date.now() > до) return с;
    await new Promise(r => setTimeout(r, 200));
  }
};

console.log("\nсообщение о месте (доступ к месту в headless не дан)");
const сообщ = await ждать(с => с.видно, 3000);
if (!сообщ.видно){
  /* В чужой обстановке место может быть разрешено — тогда сообщения нет и
     проверять нечего. Это не провал: договор сообщения проверяется только
     когда сообщение есть. */
  console.log("  сообщения не было — состояние не проверялось");
} else {
  проверка("сообщение видно и с текстом", сообщ.текст.length > 0, `«${сообщ.текст.slice(0, 40)}»`);
  проверка("сообщение внутри экрана",
           сообщ.x >= -1 && сообщ.y >= -1 && сообщ.right <= 412 + 1,
           `${Math.round(сообщ.x)},${Math.round(сообщ.y)} ${Math.round(сообщ.w)}×${Math.round(сообщ.h)}`);
  проверка("сообщение не ломает карту", сообщ.холст.w > 0 && сообщ.холст.h > 0);
}

/* Уход сообщения — предусловие всех геометрических проверок. Если оно не
   ушло, дело не в раскладке, и молчать об этом нельзя. */
const ушло = await ждать(с => !с.есть || !с.видно, 15000);
проверка("сообщение ушло, геометрия мерится без него", !ушло.есть || !ушло.видно,
         "сообщение всё ещё висит — цели ниже мерить нельзя");

const п1 = await экран(page, { имя: "portrait", w: 412, h: 915, dpr: 3 });
const узкий = await экран(page, { имя: "narrow", w: 360, h: 800, dpr: 3 });
const л  = await экран(page, { имя: "landscape", w: 915, h: 412, dpr: 3 });
const п2 = await экран(page, { имя: "portrait-back", w: 412, h: 915, dpr: 3 });

/* ── Сообщение не отнимает правый столбик ─────────────────────────────
   Геометрия выше мерится НАРОЧНО без сообщения — иначе цели под ним не
   достать. Но человек-то видит карту именно с сообщением: при загрузке
   она почти всегда что-то говорит. Значит проверить надо ровно то, чего
   тот замер избегает: висит сообщение — а значки в углу всё равно
   достаются пальцем. Проверяется ВЕСЬ столбик, а не один значок: беда
   у них общая, они стоят друг под другом на том же месте по высоте. */
console.log("\nсообщение и правый столбик значков");
for (const [имя, w, h] of [["портрет", 412, 915], ["альбом", 915, 412], ["узкий", 360, 800]]){
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 3,
                           hasTouch: true, isMobile: true });
  await new Promise(r => setTimeout(r, 400));
  await page.evaluate(() => note("Очень длинное сообщение, какое карта и правда "
    + "показывает при отказе в месте: оно занимает несколько строк и висит секунды", 20000));
  await new Promise(r => setTimeout(r, 350));
  const гс = await page.evaluate(снятьГеометрию, ОРГАНЫ);
  const соо = await page.evaluate(() => {
    const e = document.getElementById("note"), r = e.getBoundingClientRect();
    return { видно: !e.hidden, right: r.right, строк: Math.round(r.height) }; });
  проверка(`${имя}: сообщение и правда висит`, соо.видно,
           "нечего проверять — сообщение не показалось");
  let левее = null;
  for (const id of СТОЛБИК){
    const о = гс.органы[id];
    if (!о || о.w === 0) continue;               // значка нет на этом устройстве
    левее = левее === null ? о.x : Math.min(левее, о.x);
    проверка(`${имя}: ${id} не накрыт сообщением`, о.попал, `в центре ${о.ктоТам}`);
  }
  if (левее !== null)
    проверка(`${имя}: сообщение не заходит под столбик`, соо.right <= левее + 1,
             `правый край сообщения ${Math.round(соо.right)}, столбик слева ${Math.round(левее)}`,
             "note-covers-icon-column");
  await page.evaluate(() => { const e = document.getElementById("note"); e.hidden = true; });
}

/* Самая длинная подпись промежутка — на самом узком экране. Ряд обязан
   помещаться без переноса и без вылета: новый прибор проще старого
   настолько, что экстремального ужимания для этого не нужно. */
console.log("\nсамый узкий экран и самая длинная подпись");
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 3,
                         hasTouch: true, isMobile: true });
/* В ОБОИХ языках: ряд помещался с запасом в единицы пикселей, и перевод
   — единственный настоящий риск раскладки. «10,000 years» длиннее, чем
   «10 тыс. лет», и увидеть это можно только настоящим шрифтом. */
for (const язык of ["ru", "en"]){
  await page.evaluate((я) => { setLang(я); setTimeScale(ШАГИ[ШАГИ.length - 1]); }, язык);
  await new Promise(r => setTimeout(r, 400));
  const д = await page.evaluate(снятьГеометрию, ОРГАНЫ);
  await page.screenshot({ path: resolve(ЧЕРНОВИК, `mobile-narrow-longest-${язык}.png`) });
  const слово = await page.evaluate(() => document.getElementById("navSpanNow").textContent);
  проверка(`${язык}: подпись самая длинная в одну строку`, д.органы.navSpanNow.строк <= 1,
           `«${слово}» в ${д.органы.navSpanNow.строк} строк`);
  for (const id of РЯД)
    проверка(`${язык}: ${id} помещается при «${слово}»`,
             д.органы[id].x >= -1 && д.органы[id].right <= 360 + 1,
             `${Math.round(д.органы[id].x)}..${Math.round(д.органы[id].right)} при 360`);
}
await page.evaluate(() => { setLang("ru"); setTimeScale(ШАГИ.find(п => п.id === "1h")); });

/* ── Выпадающий список и редактор на низком экране ────────────────────
   Список из тринадцати промежутков в альбом и в короткий телефон по
   высоте не помещается. Он обязан прокручиваться, а не уезжать за край, и
   редактор не должен показываться, пока его не позвали. Обе беды видны
   только в настоящем браузере: у поддельного документа нет ни высот, ни
   правил CSS. */
console.log("\nсписок промежутков на низком экране (740×360)");
await page.setViewport({ width: 740, height: 360, deviceScaleFactor: 2,
                         hasTouch: true, isMobile: true });
await new Promise(r => setTimeout(r, 500));
const список = async () => page.evaluate(() => {
  const l = document.getElementById("navSpanList"), r = l.getBoundingClientRect();
  const f = document.getElementById("navFree").getBoundingClientRect();
  const в = document.getElementById("navFreeText").getBoundingClientRect();
  const к = document.getElementById("navFreeOk").getBoundingClientRect();
  const дети = [...l.children].map(e => e.getBoundingClientRect());
  return { верх: r.top, низ: r.bottom, видно: l.clientHeight, всего: l.scrollHeight,
           штук: дети.length, первый: дети[0] && дети[0].top,
           последний: дети[дети.length-1] && дети[дети.length-1].bottom,
           поле: { w: в.width, h: в.height, cy: в.top + в.height/2, x: в.left },
           кнопка: { w: к.width, h: к.height, cy: к.top + к.height/2, right: к.right },
           редактор: { w: f.width, h: f.height, x: f.left, right: f.right } };
});
await page.evaluate(() => document.getElementById("navSpan").setAttribute("open", ""));
await new Promise(r => setTimeout(r, 300));
const сп = await список();
проверка("список не уезжает за края экрана",
         сп.верх >= -1 && сп.низ <= 360 + 1, `${Math.round(сп.верх)}..${Math.round(сп.низ)} при 360`);
проверка("список прокручивается, а не сжимается",
         сп.всего > сп.видно, `видно ${сп.видно} из ${сп.всего}`);
/* Колонка одна: у панельных .toggles стоит flex-wrap, и на низком экране
   список молча складывался во ВТОРОЙ столбец за краем окошка. Признак —
   кнопки перестают занимать всю высоту содержимого. Допуск 16 px это
   отступы окошка сверху и снизу, а не «примерно». */
проверка("промежутки идут одной колонкой",
         сп.последний - сп.первый >= сп.всего - 16,
         `${сп.штук} кнопок укладываются в ${Math.round(сп.последний - сп.первый)} px при высоте содержимого ${сп.всего}`);
проверка("редактор не показан, пока его не позвали",
         сп.редактор.w === 0 && сп.редактор.h === 0,
         `${Math.round(сп.редактор.w)}×${Math.round(сп.редактор.h)}`);

await page.evaluate(() => document.getElementById("navCustom").click());
await new Promise(r => setTimeout(r, 300));
const ред = await список();
проверка("«Свой…» открыл редактор", ред.редактор.w > 0 && ред.редактор.h > 0);
проверка("поле и «Готово» стоят в одну строку",
         Math.abs(ред.поле.cy - ред.кнопка.cy) <= 2,
         `середины ${Math.round(ред.поле.cy)} и ${Math.round(ред.кнопка.cy)}`);
проверка("поле и кнопка внутри окошка и экрана",
         ред.поле.x >= ред.редактор.x - 1 && ред.кнопка.right <= ред.редактор.right + 1 &&
         ред.редактор.x >= -1 && ред.редактор.right <= 740 + 1,
         `окошко ${Math.round(ред.редактор.x)}..${Math.round(ред.редактор.right)}`);
await page.evaluate(() => {
  document.getElementById("navCustom").click();
  document.getElementById("navSpan").removeAttribute("open");
});

/* ── Поведение под настоящим пальцем ──────────────────────────────────
   До сих пор тап и удержание доказывались стендами на поддельном
   документе: там нет ни CSS, ни настоящих событий указателя, и порог
   удержания меряется не временем, а вызовом таймера. Здесь настоящие
   касания в настоящем браузере — и порог проверяется с обеих сторон,
   иначе короткое нажатие однажды начнёт незаметно превращаться в
   фильм. */
console.log("\nкасания: нажатие, удержание, порог");
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 3,
                         hasTouch: true, isMobile: true });
await new Promise(r => setTimeout(r, 400));

const центр = async (id) => page.evaluate((i)=>{
  const э = document.getElementById(i);
  /* Сперва подвести к глазам, потом мерить. Список явлений длинный — у
     каждой записи теперь две строки, имя и о чём она, — и нижние записи
     лежат за краем панели. Человек до них доскроллит; палец стенда без
     этого целился бы мимо, в то, что оказалось на их месте. */
  if (э.scrollIntoView) э.scrollIntoView({ block: "center" });
  const r = э.getBoundingClientRect();
  return { x: r.left + r.width/2, y: r.top + r.height/2 };
}, id);
const миг    = () => page.evaluate(() => +cam.date);
const идёт   = () => page.evaluate(() => state.playback.running);
const мигает = () => page.evaluate(() => !!state.time.blink);
const выбрать = (id) => page.evaluate((i)=> setTimeScale(ШАГИ.find(п => п.id === i)), id);
const ждём = (мс) => new Promise(r => setTimeout(r, мс));
/* Касание с выдержкой: touchStart, держим, touchEnd. Порог решает время,
   поэтому и в стенде он должен решаться временем. */
async function касание(id, держать){
  const т = await центр(id);
  await page.touchscreen.touchStart(т.x, т.y);
  await ждём(держать);
  await page.touchscreen.touchEnd();
}

/* ── SKY-1: сюжет открывается настоящим пальцем ───────────────────────
   Стенд не может решить, ВИДИТ ли человек явление — но может проверить,
   что оно открывается тем же путём, каким его открывает человек: меню,
   раздел «Явления», нажатие. Прямой вызов showEvent доказал бы только
   работоспособность функции. */
console.log("\nSKY-1.1 Бетельгейзе на меридиане");
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 3,
                         hasTouch: true, isMobile: true });
await ждём(400);
const доСюжета = await миг();
await касание("menu", 80);
await ждём(300);
await page.evaluate(() => document.getElementById("events").setAttribute("open", ""));
await ждём(300);
await касание("ev-star-meridian-transit", 80);
await ждём(1200);
const с1 = await page.evaluate(() => ({
  миг: +cam.date,
  /* Часовой угол наведённой звезды: ноль и есть меридиан. Считаем той же
     дверью, что и вся карта — j2000ToOfDate, а не своей формулой. */
  часовой: (() => {
    if (!target || target.ra === undefined) return null;
    const нд = j2000ToOfDate(target.ra, target.dec, frame.precession.jd);
    let H = lst(cam.date, -state.observer.longitudeEastDeg) - нд.ra;
    while (H < -12) H += 24; while (H > 12) H -= 24;
    return H;
  })(),
  меридиан: !!opt.mer, звёзды: !!opt.stars,
  сказано: (document.getElementById("note").textContent || "").trim(),
  видно: !document.getElementById("note").hidden,
  наведён: !!target,
  найдено: +eventDate(window.EVENTS.find(e => e.id === "star-meridian-transit"),
                      new Date(+cam.date - 12*3600000)).when,
}));
проверка("сюжет открылся нажатием, а не вызовом", с1.миг !== доСюжета,
         `миг не сдвинулся: ${new Date(с1.миг).toISOString()}`);
проверка("слой меридиана включён рецептом", с1.меридиан && с1.звёзды);
проверка("карта навелась на звезду", с1.наведён);
/* Главное в сюжете — не подпись, а число: часовой угол ноль. Иначе стенд
   доказывал бы только то, что кнопка нажимается. */
проверка("звезда стоит на меридиане: часовой угол ноль",
         с1.часовой !== null && Math.abs(с1.часовой) < 0.02,
         `часовой угол ${с1.часовой === null ? "не измерен" : (с1.часовой*60).toFixed(1) + " мин"}`);
/* И не «угол получился нулевым», а САМ найденный миг дошёл до кадра
   нетронутым: иначе однажды другой механизм даст тот же угол случайно. */
проверка("найденный миг дошёл до кадра секунда в секунду",
         Math.abs(с1.миг - с1.найдено) < 1000,
         `искатель ${new Date(с1.найдено).toISOString()}, на карте ${new Date(с1.миг).toISOString()}`);
проверка("сказано, что смотреть", с1.видно && /меридиан|meridian/i.test(с1.сказано),
         `сказано «${с1.сказано}»`);
await page.evaluate(() => document.getElementById("panel").hidden = true);
await ждём(400);
await page.screenshot({ path: resolve(ЧЕРНОВИК, "sky1-01-betelgeuse-meridian.png") });

/* ── SKY-1.2 и SKY-1.3: двое суток ────────────────────────────────────
   Два РАЗНЫХ наблюдения на одной сцене. 1.2: прибавь сутки — звезда
   пришла раньше на 3м56с. 1.3: прибавь звёздные сутки — звёздная рамка
   вернулась.

   Меряем ЧАСОВОЙ УГОЛ выбранной звезды, а не всё небо: за звёздные сутки
   Солнце, Луна и планеты физически сместились, и требовать совпадения
   всего кадра значило бы требовать неверной физики. */
const часовойУгол = () => page.evaluate(() => {
  if (!target || target.ra === undefined) return null;
  const нд = j2000ToOfDate(target.ra, target.dec, frame.precession.jd);
  let H = lst(cam.date, -state.observer.longitudeEastDeg) - нд.ra;
  while (H < -12) H += 24; while (H > 12) H -= 24;
  return H;
});
const сдвиги = {};
for (const [номер, id, шаг, ждём_мин] of
     [["1.2", "sidereal-day-shift", "1d", 3.9345],
      ["1.3", "sidereal-day-vs-solar", "sid", 0]]){
  console.log(`\nSKY-${номер} ${id}`);
  await page.evaluate(() => { document.getElementById("panel").hidden = false;
                              document.getElementById("events").setAttribute("open", ""); });
  await ждём(300);
  await касание("ev-" + id, 80);
  await ждём(1000);
  await page.evaluate(() => document.getElementById("panel").hidden = true);
  const наведён = await page.evaluate(() => !!target && /Вега|Vega/.test(target.name));
  проверка(`SKY-${номер}: сюжет открылся и навёлся на звезду`, наведён);

  /* Шаг выбирается тем же пальцем, что и у человека: список промежутков
     на оси, нужная строка. */
  await касание("navSpanNow", 80);
  await ждём(300);
  await касание("step-" + шаг, 80);
  await ждём(400);
  const H0 = await часовойУгол();
  const t0 = await миг();
  await касание("navNext", 80);
  await ждём(700);
  const H1 = await часовойУгол();
  const t1 = await миг();
  const δ = (H1 - H0)*60;                       // минуты часового угла
  проверка(`SKY-${номер}: шаг «${шаг}» сдвинул время вперёд`,
           t1 > t0, `${((t1 - t0)/3600000).toFixed(2)} ч`);
  сдвиги[номер] = δ;
  проверка(`SKY-${номер}: звезда ушла на ${ждём_мин.toFixed(2)} мин часового угла`,
           Math.abs(δ - ждём_мин) < 0.15,
           `сдвиг ${δ.toFixed(2)} мин при ожидаемых ${ждём_мин.toFixed(2)}`);
  await page.screenshot({ path: resolve(ЧЕРНОВИК,
    номер === "1.2" ? "sky1-02-stars-return-earlier.png"
                    : "sky1-03-solar-vs-sidereal-day.png") });
}
/* И главное различие двух сюжетов — числом, а не словом: разница между
   двумя шагами и есть те самые 3м56с, из-за которых звёзды приходят
   раньше. Проверка «true» здесь была бы украшением. */
проверка("наши сутки и звёздные расходятся ровно на 3м56с",
         Math.abs((сдвиги["1.2"] - сдвиги["1.3"]) - 3.9345) < 0.15,
         `разница ${(сдвиги["1.2"] - сдвиги["1.3"]).toFixed(2)} мин`);

/* ── SKY-1.4: где восходит Луна ───────────────────────────────────────
   Доказательство не «красивая линия есть», а «каждая точка — настоящий
   восход»: высота ноль и движение вверх. Ни равномерного шага по азимуту,
   ни симметрии, ни ровно тридцати точек не требуем — небо их не обещало. */
/* Оба сюжета — Луна за месяц и Солнце за год — идут одной проверкой:
   это ОДНО наблюдение в двух временных масштабах, и показаны они одним и
   тем же способом. Если бы для Солнца пришлось что-то дописать в
   рисовальщике, примитив не был бы общим. */
for (const [номер, id, снимок, минТочек] of
     [["1.4", "moon-rise-points", "sky1-04-moon-rise-points.png", 25],
      ["1.5", "sun-rise-points-year", "sky1-05-sun-rise-points-year.png", 300]]){
console.log(`\nSKY-${номер} ${id}`);
await page.evaluate(() => { document.getElementById("panel").hidden = false;
                            document.getElementById("events").setAttribute("open", ""); });
await ждём(300);
await касание("ev-" + id, 80);
await ждём(1200);
await page.evaluate(() => document.getElementById("panel").hidden = true);
await ждём(500);
const луна = await page.evaluate((тело) => {
  const пути = путиЯвления(state.observer, cam.date);
  const t = пути[0] && пути[0].trace;
  if (!t) return null;
  const точки = t.samples.map(с => с.position);
  const азимуты = точки.map(п => п.azimuth);
  /* «Восход» проверяем не словом описания, а движением: через минуту
     после найденного мига Луна обязана быть ВЫШЕ. */
  const вверх = t.samples.every(с => {
    const позже = гдеНаНебе({ kind: "body", name: тело }, с.parameter + 60000);
    return позже.alt > с.position.altitude;
  });
  return { точек: точки.length,
           максВысота: Math.max(...точки.map(п => Math.abs(п.altitude))),
           размах: Math.max(...азимуты) - Math.min(...азимуты),
           вверх, сутокВМесяце: new Date(new Date(+cam.date).getUTCFullYear(),
                                         new Date(+cam.date).getUTCMonth() + 1, 0).getDate() };
}, номер === "1.4" ? "moon" : "sun");
проверка(`SKY-${номер}: явление дало точки восхода`, луна && луна.точек >= минТочек,
         луна ? `точек ${луна.точек}` : "путей нет");
проверка(`SKY-${номер}: каждая точка — на горизонте`, луна && луна.максВысота < 0.02,
         луна && `худшая высота ${луна.максВысота.toFixed(4)}°`);
проверка(`SKY-${номер}: каждая точка — именно ВОСХОД`, луна && луна.вверх);
проверка(`SKY-${номер}: точки разбежались вдоль горизонта`, луна && луна.размах > 40,
         луна && `размах азимута ${луна.размах.toFixed(0)}°`);
/* И главное: человек их ВИДИТ. В режиме купола горизонт лежит у самого
   нижнего края холста, и весь ряд точек уходит под полосу времени —
   наблюдение, спрятанное под органом управления, не наблюдение. */
const видноЛи = await page.evaluate(() => {
  const пути = путиЯвления(state.observer, frame.time.instant);
  const пр = horizontalPolyTransform(frame.xf), тчк = tracePolys(пути[0].trace)[0];
  const dpr = frame.flat.h / document.documentElement.clientHeight;
  const низПолосы = document.getElementById("timedock").getBoundingClientRect().top * dpr;
  let ниже = 0, всего = 0;
  for (let i = 0; i < тчк.ra.length; i++){
    const v = пр(тчк.ra[i], тчк.dec[i]); const q = { x: 0, y: 0 };
    frame.xf.project(v, q); всего++;
    if (q.y > низПолосы) ниже++;
  }
  return { ниже, всего, низПолосы: Math.round(низПолосы), h: frame.flat.h };
});
проверка(`SKY-${номер}: ряд не спрятан под полосой времени`,
         видноЛи.ниже === 0,
         `${видноЛи.ниже} из ${видноЛи.всего} точек ниже ${видноЛи.низПолосы} при высоте ${видноЛи.h}`);
if (номер === "1.4")
  проверка("SKY-1.4: восходов не больше, чем суток в месяце",
           луна && луна.точек <= луна.сутокВМесяце,
           луна && `${луна.точек} восходов при ${луна.сутокВМесяце} сутках`);
/* И последнее, чего не докажет ни одна проверка геометрии: РИСУЕТСЯ ли
   ряд точек на холсте. Сравниваем полосу вокруг горизонта с явлением и
   без него — если картинка та же, человек не увидел ничего. */
const рисуетсяЛи = await page.evaluate(() => {
  const c = document.querySelector("canvas"), g = c.getContext("2d");
  const пути = путиЯвления(state.observer, frame.time.instant);
  const пр = horizontalPolyTransform(frame.xf), тчк = tracePolys(пути[0].trace)[0];
  const ys = [];
  for (let i = 0; i < тчк.ra.length; i++){
    const v = пр(тчк.ra[i], тчк.dec[i]); const q = { x: 0, y: 0 };
    frame.xf.project(v, q); ys.push(q.y);
  }
  const верх = Math.max(0, Math.round(Math.min(...ys)) - 30);
  const низ  = Math.min(c.height, Math.round(Math.max(...ys)) + 30);
  const снять = () => {
    const d = g.getImageData(0, верх, c.width, низ - верх).data;
    let сумма = 0; for (let i = 0; i < d.length; i += 4) сумма += d[i] + d[i+1] + d[i+2];
    return сумма;
  };
  renderNow();
  const сЯвлением = снять();
  const было = активноеЯвление;
  setPhenomenon(null); renderNow();
  const без = снять();
  setPhenomenon(было); renderNow();
  return { сЯвлением, без, полоса: `${верх}..${низ}` };
});
проверка(`SKY-${номер}: ряд рисуется на холсте, а не только считается`,
         рисуетсяЛи.сЯвлением !== рисуетсяЛи.без,
         `полоса горизонта ${рисуетсяЛи.полоса} одинакова с явлением и без него`);

/* Но «что-то нарисовано» — не «человек это видит». Локус из тридцати
   отдельных восходов рисуется ОДНОЙ ломаной, а она проходит ровно по
   линии горизонта: все точки лежат на высоте ноль. На глаз ряд неотличим
   от самого горизонта — проверено крупным снимком полосы. Считаем ЧИСЛО
   отдельных росчерков: у ряда точек их должно быть столько же, сколько
   точек, а не один. */
/* Проверка ОБСЕРВАБЛЬНОСТИ, а не факта отрисовки: сравниваем полосу
   горизонта с явлением и без него и считаем, на сколько ОТДЕЛЬНЫХ пятен
   распадается разница. Ряд точек даёт десятки разрозненных пятен, линия
   по горизонту — одно сплошное. Именно это и отличает «человек видит ряд
   восходов» от «что-то нарисовано». */
const пятна = await page.evaluate(async () => {
  const c = document.querySelector("canvas"), g = c.getContext("2d");
  const кадр = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const пути = путиЯвления(state.observer, frame.time.instant);
  const пр = horizontalPolyTransform(frame.xf), тчк = tracePolys(пути[0].trace)[0];
  const ys = [];
  for (let i = 0; i < тчк.ra.length; i++){
    const v = пр(тчк.ra[i], тчк.dec[i]); const q = { x: 0, y: 0 };
    frame.xf.project(v, q); ys.push(q.y);
  }
  const верх = Math.max(0, Math.round(Math.min(...ys)) - 20);
  const выс = Math.min(c.height - верх, Math.round(Math.max(...ys)) + 20 - верх);
  const снять = () => g.getImageData(0, верх, c.width, выс).data;
  const было = активноеЯвление;
  renderNow(); await кадр();
  const A = снять();
  setPhenomenon(null); renderNow(); await кадр();
  const B = снять();
  setPhenomenon(было); renderNow(); await кадр();
  /* столбец «занят», если хоть один его пиксель заметно отличается */
  const занят = new Uint8Array(c.width);
  for (let i = 0; i < A.length; i += 4){
    const п = (i/4) % c.width;
    if (Math.abs(A[i] - B[i]) + Math.abs(A[i+1] - B[i+1]) + Math.abs(A[i+2] - B[i+2]) > 40)
      занят[п] = 1;
  }
  let пятен = 0, ширина = 0;
  for (let x = 0; x < c.width; x++)
    if (занят[x]){ ширина++; if (x === 0 || !занят[x-1]) пятен++; }
  return { пятен, ширина, точек: пути[0].trace.samples.length };
});
проверка(`SKY-${номер}: ряд читается как отдельные точки, а не как линия`,
         пятна.пятен >= 8,
         `разница с явлением и без него распалась на ${пятна.пятен} пятен `
       + `(${пятна.ширина} столбцов) при ${пятна.точек} восходах`);
await page.screenshot({ path: resolve(ЧЕРНОВИК, снимок) });
}


/* ── SKY-1.6 и SKY-1.7: равноденствие и солнцестояние ─────────────────
   Один сюжет отвечает «что именно делает этот день равноденствием», другой
   — «почему это называется солнцестоянием». Обоим нужны две линии на небе:
   эклиптика и небесный экватор. Показываются они В КАРТЕ, потому что миг
   один на всю Землю, а у наблюдателя в этот час чаще всего ночь: сдвигать
   время нельзя (уйдёт от точки), переносить наблюдателя нельзя (место —
   часть сцены), а в Карте небо показано как небесная сфера. */
for (const [номер, id, снимок, ждёмСклонение] of
     [["1.6", "equinox-spring", "sky1-06-equinox.png", 0],
      ["1.7", "solstice-summer", "sky1-07-solstice.png", 23.44]]){
  console.log(`\nSKY-${номер} ${id}`);
  await page.evaluate(() => { document.getElementById("panel").hidden = false;
                              document.getElementById("events").setAttribute("open", ""); });
  await ждём(300);
  const доСюжета = await page.evaluate(() => JSON.stringify(state.observer));
  await касание("ev-" + id, 80);
  await ждём(1200);
  await page.evaluate(() => document.getElementById("panel").hidden = true);
  await ждём(500);
  const с = await page.evaluate(() => {
    const S = sunSeen(julianDay(cam.date), state.observer);
    const л = frame.scene.luminaries && frame.scene.luminaries.sun;
    const ctx2 = deriveSkyContext(cam.date, state.observer);
    const г = horizontalIn(ctx2, S.ra, S.dec, true);
    /* Расстояние от Солнца до обеих линий — В ГРАДУСАХ, а не в пикселях:
       на экране одно и то же число значит разное при разном поле. */
    const доЭкватора = Math.abs(S.dec);
    const λ = solarLon(cam.date);
    return { склонение: S.dec, долгота: λ, высотаНадГоризонтом: г.alt,
             нарисовано: !!(л && л.glyph !== "hidden"), почемуСкрыто: л && л.hiddenReason,
             экран: л && л.screen ? { x: л.screen.x, y: л.screen.y } : null,
             купол: frame.xf.dome, экватор: !!opt.eq, эклиптика: !!opt.ecl,
             наблюдатель: JSON.stringify(state.observer), доЭкватора };
  });
  проверка(`SKY-${номер}: миг точен (склонение ${ждёмСклонение}°)`,
           Math.abs(Math.abs(с.склонение) - ждёмСклонение) < 0.02,
           `склонение ${с.склонение.toFixed(3)}°`);
  проверка(`SKY-${номер}: обе линии показаны`, с.экватор && с.эклиптика,
           `экватор ${с.экватор}, эклиптика ${с.эклиптика}`);
  проверка(`SKY-${номер}: показ в Карте, а не куполом`, с.купол === false);
  проверка(`SKY-${номер}: Солнце нарисовано (высота ${с.высотаНадГоризонтом.toFixed(0)}°)`,
           с.нарисовано && с.экран,
           `скрыто по причине «${с.почемуСкрыто}»`);
  /* Наблюдателя сюжет ПЕРЕНОСИТ — намеренно, и это единственное, что он
     себе позволяет: миг глобальный и остаётся нетронутым, а человек
     ставится туда, где в этот самый миг Солнце в зените. Иначе сюжет
     объяснял бы геометрию по пустому ночному небу. */
  проверка(`SKY-${номер}: человек стоит под Солнцем — оно в зените`,
           Math.abs(90 - с.высотаНадГоризонтом) < 0.5,
           `высота Солнца ${с.высотаНадГоризонтом.toFixed(2)}° вместо 90°`);
  проверка(`SKY-${номер}: место посчитано, а не взято прежнее`,
           с.наблюдатель !== доСюжета);
  if (номер === "1.6")
    проверка("SKY-1.6: Солнце ровно на экваторе", с.доЭкватора < 0.02,
             `${(с.доЭкватора*60).toFixed(1)}′ от экватора`);
  else
    проверка("SKY-1.7: Солнце дальше всего от экватора", с.доЭкватора > 23.4,
             `${с.доЭкватора.toFixed(2)}° от экватора`);
  /* И третий уровень: линии не просто включены, а ВИДНЫ рядом с Солнцем.
     Раньше они рисовались и тут же закрашивались землёй — «слой включён»
     это доказывало, а глаз опровергал. Сравниваем пятачок вокруг Солнца
     со слоями и без них. */
  const рядом = await page.evaluate(async () => {
    const кадр = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const c = document.querySelector("canvas"), g = c.getContext("2d");
    const л = frame.scene.luminaries.sun;
    const R = 220;
    const x = Math.max(0, Math.round(л.screen.x - R)), y = Math.max(0, Math.round(л.screen.y - R));
    const w = Math.min(c.width - x, 2*R), h = Math.min(c.height - y, 2*R);
    const снять = () => g.getImageData(x, y, w, h).data;
    renderNow(); await кадр();
    const A = снять();
    setLayer("ecl", false); setLayer("eq", false); renderNow(); await кадр();
    const B = снять();
    setLayer("ecl", true); setLayer("eq", true); renderNow(); await кадр();
    /* Не «сумма отличается», а НАСКОЛЬКО отличается самый яркий пиксель
       линии от того, что под ним. Разница в сумме проходила и тогда, когда
       линию на дневном небе не разглядеть: наибольший контраст экватора
       был 15 из 765 — формально не ноль, а глазами пусто. */
    let макс = 0, заметных = 0;
    for (let i = 0; i < A.length; i += 4){
      const d = Math.abs(A[i]-B[i]) + Math.abs(A[i+1]-B[i+1]) + Math.abs(A[i+2]-B[i+2]);
      if (d > макс) макс = d;
      if (d > 40) заметных++;
    }
    return { макс, заметных, небо: frame.sky.level };
  });
  /* Расстояние до экватора и есть содержание сюжета: у равноденствия ноль,
     у солнцестояния наибольшее. Значит экватор обязан быть не просто «в
     кадре», а с запасом от края — иначе линия видна, а расстояние по ней не
     прочесть. Прежде он приходился на 1024 px из 1030. */
  const экваторВКадре = await page.evaluate(() => {
    const xf = frame.xf, пр = xf.ofDateToCamera, S = frame.scene.luminaries.sun.screen;
    let ближ = Infinity, точка = null;
    for (let h = 0; h < 24; h += 0.05){
      const v = пр(h, 0); if (v.y <= xf.cut) continue;
      const q = { x: 0, y: 0 }; xf.project(v, q);
      const d = Math.hypot(q.x - S.x, q.y - S.y);
      if (d < ближ){ ближ = d; точка = q; }
    }
    return { x: точка && точка.x, y: точка && точка.y, w: xf.w, h: xf.h,
             доля: точка ? точка.x / xf.w : null };
  });
  проверка(`SKY-${номер}: экватор в кадре с запасом от края`,
           экваторВКадре.доля !== null && экваторВКадре.доля > 0.06 && экваторВКадре.доля < 0.94,
           `ближайшая точка экватора на ${Math.round(экваторВКадре.x)} px из ${экваторВКадре.w}`);
  проверка(`SKY-${номер}: линии видны рядом с Солнцем, а не закрашены и не выцвели`,
           рядом.макс >= 60 && рядом.заметных >= 100,
           `наибольший контраст ${рядом.макс} из 765, заметных пикселей ${рядом.заметных}, `
         + `яркость неба ${рядом.небо.toFixed(2)}`);
  await page.screenshot({ path: resolve(ЧЕРНОВИК, снимок) });
}

/* ── Датчик поворота: молчание обязано быть слышным ───────────────────
   Значок «навести телефон на небо» включает датчик, которого на этом
   устройстве может и не быть. Самый частый отказ — молчание: разрешения
   никто не спрашивал, значок горит, а небо не двигается. В headless
   датчик молчит всегда, и это ровно тот случай. */
console.log("\nдатчик поворота");
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 3,
                         hasTouch: true, isMobile: true });
await new Promise(r => setTimeout(r, 400));
const виденЛиЗначок = await page.evaluate(() => !document.getElementById("tilt").hidden);
if (!виденЛиЗначок){
  console.log("  значка нет — у этого браузера нет датчика поворота, проверять нечего");
} else {
  await касание("tilt", 80);
  await ждём(300);
  const горит = await page.evaluate(() => document.getElementById("tilt").classList.contains("on"));
  проверка("значок загорелся сразу", горит);
  /* Отказов ДВА, и ждать их надо разное время.

     Событий нет вовсе — через две секунды гасим и говорим прямо.
     События идут, а стороны света в них нет — это не поломка, компас
     имеет право отозваться не сразу: ждём дольше, наведение НЕ гасим и
     от датчика НЕ отписываемся, чтобы запоздавшее направление всё-таки
     сработало. Headless обычно попадает во второй случай: событие
     приходит, а полей в нём нет. */
  await ждём(2400);
  const рано = await page.evaluate(() => ({
    горит: document.getElementById("tilt").classList.contains("on"),
    сказано: (document.getElementById("note").textContent || "").trim(),
    видно: !document.getElementById("note").hidden }));
  проверка("до срока направления жалобы нет",
           !(рано.видно && /направлени|heading/i.test(рано.сказано)),
           `сказано «${рано.сказано}»`);
  await ждём(3200);                       // за порогом ожидания стороны света
  const после = await page.evaluate(() => ({
    горит: document.getElementById("tilt").classList.contains("on"),
    сказано: (document.getElementById("note").textContent || "").trim(),
    видно: !document.getElementById("note").hidden }));
  /* Слова обязаны быть ПРО ДАТЧИК: на экране может висеть и чужое
     сообщение (например, отказ в доступе к месту), и «что-то написано»
     ничего не доказывает. И ни при каком отказе карта не говорит про
     калибровку: сигнала о ней ни одно событие не даёт. */
  проверка("отказ датчика назван словами",
           после.видно && /датчик|компас|направлени|sensor|compass|heading/i.test(после.сказано),
           `сказано «${после.сказано}»`);
  проверка("про калибровку карта не выдумывает",
           !/восьмёрк|откалиброван|figure eight|calibrat/i.test(после.сказано),
           `сказано «${после.сказано}»`);
  /* Молчащий датчик гасит значок; живой, но без стороны света — нет:
     направление может прийти и позже. */
  const жив = /направлени|heading/i.test(после.сказано);
  проверка(жив ? "датчик жив — наведение не погашено"
               : "молчащий датчик погасил значок",
           жив ? после.горит : !после.горит, `горит ${после.горит}`);
}

await выбрать("1h");
const t0 = await миг();
await касание("navNext", 80);
await ждём(200);
const после = await миг();
проверка("тап «›» — ровно час", после - t0 === 3600000,
         `${((после - t0)/60000).toFixed(1)} мин`);
проверка("тап не запустил ход", !(await идёт()));
await касание("navPrev", 80);
await ждём(200);
проверка("тап «‹» вернул в тот же миг", (await миг()) === t0,
         `${(((await миг()) - t0)/60000).toFixed(1)} мин от начала`);

/* Порог с ближней стороны. Держать 250 мс при пороге 400 — всё ещё
   нажатие: ровно шаг и никакого хода. Без этой проверки порог можно
   незаметно уронить до миллисекунды, и короткое нажатие станет фильмом.
   ВАЖНО: страница рисует небо, и таймеры на ней голодают — за 85 мс
   касания успевает пройти один тик из восьми. Поэтому обе выдержки взяты
   с запасом от порога, а не впритык. */
const доКороткого = await миг();
await касание("navNext", 250);
await ждём(250);
проверка("держать меньше порога — всё ещё нажатие",
         (await миг()) - доКороткого === 3600000 && !(await идёт()),
         `прошло ${(((await миг()) - доКороткого)/60000).toFixed(1)} мин, ход ${await идёт()}`);

/* Удержание дольше порога: идёт ход, и он не начинается прыжком на шаг. */
const доУдержания = await миг();
await page.touchscreen.touchStart((await центр("navNext")).x, (await центр("navNext")).y);
await ждём(900);
const наХоду = await идёт();
const мигНаХоду = await миг();
await page.touchscreen.touchEnd();
await ждём(300);
const послеОтпуска = await миг();
await ждём(400);
проверка("удержание «›» пустило ход", наХоду);
проверка("ход не начался прыжком на шаг",
         мигНаХоду - доУдержания > 0 && мигНаХоду - доУдержания < 3600000,
         `за удержание прошло ${((мигНаХоду - доУдержания)/60000).toFixed(1)} мин`);
проверка("отпустил — время встало",
         !(await идёт()) && Math.abs((await миг()) - послеОтпуска) < 2,
         `после отпускания миг ещё двигался`);

/* Крупный промежуток: не фильм, а мигание ровно между двумя эпохами. */
await выбрать("100y");
const годА = await page.evaluate(() => cam.date.getUTCFullYear());
await page.touchscreen.touchStart((await центр("navNext")).x, (await центр("navNext")).y);
await ждём(700);
const мигал = await мигает();
const годы = new Set();
for (let i = 0; i < 12; i++){ годы.add(await page.evaluate(() => cam.date.getUTCFullYear())); await ждём(180); }
await page.touchscreen.touchEnd();
await ждём(400);
проверка("удержание на крупном промежутке — мигание", мигал);
проверка("миг чередуется ровно между двумя эпохами", годы.size === 2,
         `за две секунды побывали в ${[...годы].sort().join(", ")}`);
проверка("эпохи расходятся ровно на промежуток",
         годы.size === 2 && Math.abs([...годы][0] - [...годы][1]) === 100,
         `${[...годы].sort().join(" и ")}`);
проверка("отпустил — вернулись, откуда смотрели",
         !(await мигает()) && (await page.evaluate(() => cam.date.getUTCFullYear())) === годА,
         `остались в ${await page.evaluate(() => cam.date.getUTCFullYear())}`);
await выбрать("1h");

/* ── Ввод места пальцем ───────────────────────────────────────────────
   Строка места делает два дела разом: показывает нынешнее место и
   принимает новое. На телефоне это уже ломалось: тап ставит курсор, а не
   выделяет, набранное дописывалось к стоящему имени («МоскваНовос»), и
   поиск отвечал не тем. Поймать это можно только настоящим пальцем в
   настоящем браузере — поддельный документ не знает ни выделения, ни
   курсора. */
console.log("\nввод места пальцем");
{
  const набрать = async (текст) => {
    const т = await центр("placeq");
    await page.touchscreen.tap(т.x + 24, т.y);      // тап в конец строки, как палец
    await page.keyboard.type(текст, { delay: 40 });
    await ждём(300);
    return page.evaluate(() => ({
      значение: document.getElementById("placeq").value,
      строк: document.getElementById("placeqres").querySelectorAll("li").length,
      первый: (document.getElementById("placeqres").querySelector("li") || {}).innerText || "" }));
  };
  await page.evaluate(() => { const п = document.getElementById("panel");
                              if (п && п.hidden) document.getElementById("menu").click(); });
  await ждём(300);
  /* в поле стоит подпись нынешнего места — она обязана замениться */
  const было = await page.evaluate(() => document.getElementById("placeq").value);
  const а = await набрать("Новос");
  проверка("набранное не дописалось к подписи места", а.значение === "Новос",
           `в поле «${а.значение}» при подписи «${было}»`);
  проверка("список отвечает на набранное", /Новосибирск/.test(а.первый),
           `${а.строк} строк, первая «${а.первый.split("\n")[0]}»`);
  /* выбор из списка пальцем ставит место и снова делает строку подписью */
  const пункт = await page.evaluate(() => { const li = document.querySelector("#placeqres li");
    if (!li) return null; const r = li.getBoundingClientRect();
    return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
  if (пункт){ await page.touchscreen.tap(пункт.x, пункт.y); await ждём(300); }
  const после = await page.evaluate(() => ({
    поле: document.getElementById("placeq").value,
    место: document.getElementById("place").textContent }));
  проверка("выбор пальцем переставил место", /55\.02/.test(после.место),
           `место «${после.место}», поле «${после.поле}»`);
  /* и следующий набор снова заменяет, а не дописывает */
  const б = await набрать("КГО");
  проверка("следующий набор тоже заменяет подпись", б.значение === "КГО",
           `в поле «${б.значение}»`);
  await page.evaluate(() => { const п = document.getElementById("placeq");
    п.value = ""; п.blur(); });
  await page.evaluate(() => document.getElementById("menu").click());
  await ждём(200);
}

/* Поворот проверяется НА ТОЙ ЖЕ странице: беда обычно сидит именно в
   пути пересчёта раскладки, а не в свежей загрузке. */
console.log("\nповорот portrait → landscape → portrait");
проверка("миг пережил поворот", п1.здесь === л.здесь && л.здесь === п2.здесь,
         `${п1.здесь} | ${л.здесь} | ${п2.здесь}`);
проверка("раскладка вернулась к прежней",
         Math.abs(п1.dock.h - п2.dock.h) <= 1 && Math.abs(п1.canvas.css.h - п2.canvas.css.h) <= 1);
проверка("ошибок за весь ход нет", ошибки.length === 0, ошибки.slice(0, 3).join(" | "));

await браузер.close();
await сервер.закрыть();

/* Ведомость известных дефектов. Протухшая запись — тоже провал: манифест
   обязан говорить правду о нынешнем дереве. */
console.log("\nизвестные дефекты");
let протухло = 0;
for (const имя of ИЗВЕСТНЫЕ){
  const с = дефекты.get(имя);
  if (!с){
    console.log(`  XPASS mobile/${имя} — такой проверки в стенде нет: манифест протух`);
    протухло++;
  } else if (с.падал === 0){
    console.log(`  XPASS mobile/${имя} — дефект не воспроизвёлся: убери запись из манифеста`);
    протухло++;
  } else {
    console.log(`  XFAIL mobile/${имя}  (падает в ${с.падал} проверках из ${с.падал + с.проходил})`);
  }
}

console.log(`\nBROWSER  ${всего - провалов - ожидаемых} PASS`);
console.log(`XFAIL    ${ожидаемых} expected  (${ИЗВЕСТНЫЕ.size} дефекта)`);
console.log(`VISUAL   снимки: artifacts/mobile (раскладка), artifacts/sky1 (сюжеты) — смотреть глазами`);
if (провалов || протухло){
  console.log(`RESULT   RED  (${провалов} неожиданных, ${протухло} протухших записей)`);
  console.log(`VISUAL   снимки остались в artifacts/probe — в приёмку они не идут`);
  process.exit(1);
}
/* Зелено — черновик становится приёмкой. Сюжеты SKY-1 живут отдельно от
   снимков раскладки: их смотрят по-разному. */
{
  const { readdir, copyFile } = await import("node:fs/promises");
  for (const имя of await readdir(ЧЕРНОВИК))
    await copyFile(resolve(ЧЕРНОВИК, имя),
                   resolve(имя.startsWith("sky1-") ? СЮЖЕТЫ : СНИМКИ, имя));
}
console.log("RESULT   GREEN");
