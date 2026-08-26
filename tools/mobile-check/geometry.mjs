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
    /* P9: врезка Земли не переезжает, пока прежнее место годится. Она
       опора — показывает, где стоит наблюдатель, — и дёргаться на каждый
       градус широты ей нельзя. Проверяется не «никогда не двигается»
       (честный переезд бывает: Луна приходит на её место), а именно это:
       уехала — значит прежнее место было занято. Для этого наружу отдаём
       и сам прямоугольник, и то, что врезка обязана обходить. */
    врезка,
    обходит: (()=>{ const п = (presented.labelBoxes||[]).filter(б => б.entityId === "moon")
                 .map(б => ({ x:(б.x-б.w/2)/дпр, y:(б.y-б.h/2)/дпр, w:б.w/дпр, h:б.h/дпр }));
      return [луна, ...п].filter(Boolean); })(),
    /* P7: подпись Луны — часть показанного объекта, а не украшение:
       человек читает «Луна 15%» вместе с серпом. */
    P7: (()=>{ const п = (presented.labelBoxes||[]).filter(б => б.entityId === "moon")
                 .map(б => ({ x:(б.x-б.w/2)/дпр, y:(б.y-б.h/2)/дпр, w:б.w/дпр, h:б.h/дпр }));
      return { есть: п.length > 0,
               органы: п.map(к => органы.map(о => S(к,о)).reduce((a,b)=>a+b,0))
                        .reduce((a,b)=>a+b,0),
               врезка: п.map(к => S(к, врезка)).reduce((a,b)=>a+b,0) }; })(),
    /* P8: место неба. Род подвала объявляет CSS, и JS обязан читать
       его, а не ширину окна; полоса отдаёт небу низ, местная плашка —
       нет. Горизонт печатается, чтобы подъём купола нельзя было
       незаметно устроить на широком экране. */
    P8: (()=>{ const f = presented.frame.flat;
      /* Пиксели холста считаются по ТОМУ dpr, с которым построен кадр:
         раскладка зажимает его сверху (2.5), и делить на devicePixelRatio
         окна значило бы мерить одно другим — та же смесь единиц, ради
         которой этот сторож и заведён. */
      const дпрК = f.w/Math.max(1, f.cssW || f.w);
      return { род: (getComputedStyle(document.getElementById("expFoot"))
                     .getPropertyValue("--expFootLayout")||"").trim(),
               botInset: f.botInset, дпр: дпрК, дпрОкна: дпр,
               запасCss: +((f.botInset/дпрК) - (innerHeight - document.getElementById("expFoot")
                          .getBoundingClientRect().top)).toFixed(1),
               горизонтCss: +((f.h - f.botInset)/дпрК).toFixed(1) }; })(),
    есть: { луна: !!луна, врезка: !!врезка, шапкаОпыта: !!r("expHead") },
    луна, врезка,
  };
});

/* Третий кадр — тот же телефон при dpr 3. Запас края задан в
   CSS-пикселях, и на другом dpr обязан остаться тем же: смешение
   CSS-пикселей с пикселями холста уже однажды стоило этому дереву
   найденного дефекта. */
for (const [имяКадра, w, h, dpr] of [["десктоп 1280×720", 1280, 720, 2],
                                     ["телефон 412×850", 412, 850, 2],
                                     ["телефон 412×850 dpr3", 412, 850, 3]]){
  const стр = await б.newPage();
  await стр.setViewport({ width:w, height:h, deviceScaleFactor:dpr,
                          isMobile:w<600, hasTouch:w<600 });
  await стр.goto(сер.url, { waitUntil: "load" });
  await new Promise(r=>setTimeout(r,700));
  /* Нижний отступ ДО опыта: широкий экран обязан остаться с ним же. */
  const докБезОпыта = await стр.evaluate(()=>presented.frame.flat.botInset);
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
  /* P10: ПЕРВЫЙ кадр опыта не пустой. Запрос места у неба пересчитывает
     раскладку, а та физически стирает холст и забывает показанное —
     значит просить кадр обязан тот, кто просит место. Когда этого не
     делали, опыт открывался чёрным экраном и оживал только от первого
     касания. Проверять надо ДО того, как стенд сам двинет ползунок:
     любое движение рисует кадр и спрятало бы дефект. */
  const первый = await стр.evaluate(()=>{
    const х = document.getElementById("sky"), c = х.getContext("2d");
    const д = c.getImageData(0,0,х.width,х.height).data; let св = 0;
    for (let i = 0; i < д.length; i += 4) if (д[i]+д[i+1]+д[i+2] > 200) св++;
    return { светлых: св, показано: typeof presented !== "undefined" && !!presented,
             botInset: (typeof presented !== "undefined" && presented)
                       ? presented.frame.flat.botInset : null }; });
  проверка("P10 первый кадр опыта не пуст", первый.светлых > 1000 && первый.показано,
           `${первый.светлых} светлых пикселей, показано ${первый.показано},`
         + ` botInset ${первый.botInset}`);
  let прежняяВрезка = null;
  /* Девять состояний, а не три: приёмка VISIBLE-VIEWPORT-1 договаривалась
     на весь ход ползунка (вход и +60 идут ниже отдельно, потому что у них
     свои проверки рода подвала и запаса края). Прежний короткий список
     был причиной, по которой дефект «месяц под подвалом» жил незамеченным:
     23.45, 0 и −30 — как раз те широты, где месяц стоит высоко. */
  for (const φ of [45, 23.45, 15, 0, -15, -30]){
    await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
      s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    await new Promise(r=>setTimeout(r,450));
    const м = await МЕРА(стр);
    const мет = `φ=${φ}`;
    if (прежняяВрезка && м.врезка){
      const переехала = Math.abs(прежняяВрезка.x - м.врезка.x) > 0.5
                     || Math.abs(прежняяВрезка.y - м.врезка.y) > 0.5;
      const прежнееЗанято = м.обходит.some(о =>
        Math.max(0, Math.min(прежняяВрезка.x+прежняяВрезка.w, о.x+о.w) - Math.max(прежняяВрезка.x, о.x))
        * Math.max(0, Math.min(прежняяВрезка.y+прежняяВрезка.h, о.y+о.h) - Math.max(прежняяВрезка.y, о.y)) > 0);
      проверка(`P9 врезка держит место (${мет})`, !переехала || прежнееЗанято,
               переехала ? `переехала, хотя прежнее место было свободно` : "стоит");
    }
    прежняяВрезка = м.врезка;
    проверка(`P1 шапка × заголовок (${мет})`, м.P1 === 0, `${м.P1.toFixed(0)} px²`);
    проверка(`P2 подвал × врезка (${мет})`, м.P2 === 0, `${м.P2.toFixed(0)} px²`);
    проверка(`P2 подвал × ползунок (${мет})`, м.P2b === 0, `${м.P2b.toFixed(0)} px²`);
    проверка(`P3 врезка внутри поля (${мет})`, м.P3 === true);
    проверка(`P4a диск Луны × органы (${мет})`, м.P4a === 0, `${м.P4a.toFixed(0)} px²`);
    проверка(`P4b диск Луны × врезка (${мет})`, м.P4b === 0, `${м.P4b.toFixed(0)} px²`);
    /* Подпись — часть показанного объекта, а не украшение: человек читает
       «Луна 15%» вместе с серпом. Приёмка требует ноль и для неё, на всех
       девяти состояниях, а не только на входе и +60. */
    проверка(`P7 подпись Луны × органы (${мет})`, м.P7.органы === 0,
             `${м.P7.органы.toFixed(0)} px²`);
    проверка(`P7 подпись Луны × врезка (${мет})`, м.P7.врезка === 0,
             `${м.P7.врезка.toFixed(0)} px²`);
    if (!м.есть.луна || !м.есть.врезка || !м.есть.шапкаОпыта)
      проверка(`меры непустые (${мет})`, false, JSON.stringify(м.есть));
  }
  /* ── МЕСТО НЕБА ВМЕСТО ПРЕЖНЕГО ДЕФЕКТА ────────────────────────────
     Здесь стояли пометки XFAIL: низкий месяц заходил под подвал опыта
     (замерено 3389 px² на входе и 4212 px² при φ=+60), и камерой это не
     чинилось. Теперь небо КОНЧАЕТСЯ выше подвала, и обе широты — обычные
     проверки, а не пометки. Ноль здесь буквальный: диск либо доступен
     наблюдению, либо орган его закрывает. */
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
    проверка(`P4a диск Луны × органы (φ=${мет})`, м.P4a === 0, `${м.P4a.toFixed(0)} px²`);
    проверка(`P4b диск Луны × врезка Земли (φ=${мет})`, м.P4b === 0, `${м.P4b.toFixed(0)} px²`);
    проверка(`P7 подпись Луны × органы (φ=${мет})`,
             м.P7.есть && м.P7.органы === 0, `${м.P7.органы.toFixed(0)} px²`);
    проверка(`P7 подпись Луны × врезка (φ=${мет})`,
             м.P7.врезка === 0, `${м.P7.врезка.toFixed(0)} px²`);
    /* Род раскладки объявляет CSS. Полоса обязана отдать небу низ, и
       запас края должен быть тем же в CSS-пикселях на любом dpr. */
    const узкий = w < 600;
    проверка(`P8 род подвала (φ=${мет})`, м.P8.род === (узкий ? "band" : "overlay"),
             `${м.P8.род}`);
    /* Запас края: наибольшее из общего подписного (24) и требования
       показа (нынешний учебный серп просит 20). Сторожим ВЕЛИЧИНУ в
       CSS-пикселях, одну и ту же на любом dpr, — на этом ловится утечка
       backing-пикселей в договор. */
    if (узкий)
      проверка(`P8 запас края опыта (φ=${мет})`, Math.abs(м.P8.запасCss - 24) < 1.5,
               `${м.P8.запасCss} css px при dpr кадра ${м.P8.дпр} (окна ${м.P8.дпрОкна})`);
    else
      проверка(`P8 небо не поднято плашкой (φ=${мет})`, м.P8.botInset === докБезОпыта,
               `botInset ${м.P8.botInset} против ${докБезОпыта} до входа,`
               + ` горизонт ${м.P8.горизонтCss}`);
  }
  /* ── B1: риски шкалы широты стоят там же, где встаёт ручка ────────
     У родного вертикального range свой размер бегунка, и наш CSS до него
     не доходит: при 22 px риски уезжали на 1.5° у полюсов. Сверяем не с
     формулой, а с ОТВЕТОМ САМОЙ РУЧКИ — нажимаем по ней на высоте риски
     и спрашиваем значение. Сменит браузер размер бегунка — покраснеет
     здесь, с числом. */
  {
    const метки = await стр.evaluate(()=>[...document.querySelectorAll("#latMarks .lm")]
      .map(э=>{ const b=э.getBoundingClientRect();
                return { φ:+э.dataset.φ, y:b.y+b.height/2, имя:э.getAttribute("aria-label") }; }));
    проверка("B1 семь ориентиров шкалы", метки.length === 7, `${метки.length}`);
    const x = await стр.evaluate(()=>{ const b=document.getElementById("latSlide").getBoundingClientRect();
      return b.x + b.width/2; });
    let худ = 0, промежуток = Infinity;
    for (let i = 0; i < метки.length; i++){
      await стр.mouse.click(x, метки[i].y);
      await new Promise(r=>setTimeout(r,90));
      const v = await стр.evaluate(()=>+document.getElementById("latSlide").value);
      худ = Math.max(худ, Math.abs(v - метки[i].φ));
      if (i) промежуток = Math.min(промежуток, метки[i].y - метки[i-1].y);
    }
    проверка("B1 риски совпали с ходом ручки", худ <= 0.2, `худшее расхождение ${худ.toFixed(2)}°`);
    проверка("B4 соседние ориентиры не теснятся", промежуток >= 24,
             `наименьший промежуток ${промежуток.toFixed(0)} px`);
    /* B5: подпись показывается ОДНА и только у ближнего ориентира */
    await стр.evaluate(()=>латПоставить(наклонОси()));
    await new Promise(r=>setTimeout(r,150));
    const рядом = await стр.evaluate(()=>({
      подписей: document.querySelectorAll("#latMarks .lmname").length,
      текст: (document.querySelector("#latMarks .lmname")||{}).textContent || null,
      φ: +state.latlab.latitudeDeg.toFixed(4),
      полоса: document.getElementById("latRail").getBoundingClientRect().width }));
    проверка("B5 подпись одна, у ближнего ориентира",
             рядом.подписей === 1 && /тропик|Tropic/i.test(рядом.текст || ""),
             `${рядом.текст} при φ=${рядом.φ}`);
    проверка("B5 полоса не разрослась в таблицу", рядом.полоса <= 130,
             `${рядом.полоса.toFixed(0)} px`);
    /* Подвал опыта показывает ту же величину и обязан идти за ЛЮБЫМ
       писателем. Найдено глазами на снимке: шкала стояла на тропике, а
       подвал говорил 55.8° — он обновлялся только на пути опПоставить. */
    const подвал = await стр.evaluate(()=>document.getElementById("expVaryValue").textContent);
    проверка("B5 подвал опыта пошёл за нажатием риски",
             (подвал||"").includes("23.4"), `подвал «${подвал}» при φ=${рядом.φ}`);
    await стр.evaluate(()=>латПоставить(45));
    await new Promise(r=>setTimeout(r,150));
    const далеко = await стр.evaluate(()=>document.querySelectorAll("#latMarks .lmname").length);
    проверка("B2/B3 вдали от ориентира подписи нет", далеко === 0, `${далеко}`);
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
