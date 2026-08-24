/* Снимки опыта «Месяц и широта» (MOON-LATITUDE-1, приёмка A–E и два
   лекционных кадра). Не часть гейта. Сюжет открывается тем же путём,
   что у человека — кнопкой в библиотеке; широта ведётся ползунком. */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "moon-latitude");
async function бп(){ if (process.env.CHROME) return {путь:process.env.CHROME,args:[]};
  for (const и of ["chromium","chromium-browser","google-chrome"]) { try { const п=execFileSync("which",[и],{encoding:"utf8"}).trim(); if(п) return {путь:п,args:[]}; } catch {} }
  const { default:s } = await import("@sparticuz/chromium"); return { путь: await s.executablePath(), args: s.args }; }
function срв(корень){ const s=createServer(async(req,res)=>{ const п=resolve(корень,decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
    try{ const т=await readFile(п); res.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); res.end(т);}catch{res.writeHead(404);res.end();}});
  return new Promise(ok=>s.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${s.address().port}/skymap.html`,закрыть:()=>new Promise(r=>s.close(r))}))); }
const бр=await бп(), сер=await срв(resolve(КОРЕНЬ,"dist"));
await mkdir(СНИМКИ,{recursive:true});
const б=await puppeteer.launch({executablePath:бр.путь,headless:"new",args:[...бр.args,"--no-sandbox"]});
const кадры = [["телефон", 412, 850, 2], ["лекция", 1280, 720, 2]];
for (const [имяКадра, w, hh, dpr] of кадры){
  const стр=await б.newPage(); const лог=[];
  стр.on("pageerror",e=>лог.push(e.message));
  стр.on("console",m=>{ if(m.type()==="error") лог.push(m.text()); });
  await стр.setViewport({width:w,height:hh,deviceScaleFactor:dpr,isMobile:dpr>1&&w<600,hasTouch:w<600});
  await стр.goto(сер.url,{waitUntil:"load"});
  await new Promise(r=>setTimeout(r,700));
  await стр.evaluate(()=>{ document.getElementById("menu").click();
    const д=document.getElementById("events"); if(д) д.open=true; });
  await new Promise(r=>setTimeout(r,250));
  const открыт = await стр.evaluate(()=>{ const b=document.getElementById("ev-moon-latitude");
    if(!b) return false; b.click(); return true; });
  if(!открыт){ console.log(`  ${имяКадра}: кнопки сюжета нет`); continue; }
  await стр.evaluate(()=>{ const p=document.getElementById("panel");
    if (p && !p.hidden) document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,6500));      // ждём, пока погаснет записка
  /* ЛЕКЦИОННЫЙ КАДР ставится ЗДЕСЬ, а не рецептом. Рецепт камеру больше
     не назначает: человеку карта один раз показывает, где месяц, и
     отпускает камеру. Но снимки для лекции обязаны быть одинаковыми от
     запуска к запуску и сравнимыми между широтами, поэтому инструмент
     сам возвращает канонический кадр (те же alt 20°, аз 270°, ×0.5,
     что и в стенде). */
  await стр.evaluate(()=>{ cam.dome = true; cam.altitudeDeg = 20;
    cam.azimuthNorthDeg = 270; setZoom(0.5); });
  await new Promise(r=>setTimeout(r,300));
  /* TRACE-1: включаем След и ведём ползунок — за серпом должна остаться
     непрерывная дуга, и она не обязана исчезать на каждом шаге. */
  await стр.evaluate(()=>{ if (!opt.trail){ const b=document.getElementById("tTrail");
    if (b) b.click(); else opt.trail = true; } });
  for (const [имя, φ] of [["A-plus60",60],["B-plus45",45],["B-plus30",30],
                          ["C-лодочка-23.45",23.45],["C2-plus15",15],
                          ["D-экватор-0",0],["D2-minus15",-15],["E-minus30",-30]]){
    await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
      s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    await new Promise(r=>setTimeout(r,600));
    const о = await стр.evaluate(()=>({ φ: state.latlab.latitudeDeg,
      кадр: __проба.показаннаяШирота, k: state.lab && state.lab.active,
      след: __проба.следТочки,
      подпись: document.getElementById("latRead").value }));
    await стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-${имя}.png`) });
    console.log(`  ${имяКадра} ${имя.padEnd(16)} φ ${String(о.φ).padStart(7)}`
              + ` кадр ${String(о.кадр).padStart(7)} след ${JSON.stringify(о.след)}`
              + ` подпись «${о.подпись}»`);
  }
  /* Насколько серп ВИДЕН: ширина освещённой части в пикселях при
     нынешнем учебном радиусе. Число, а не «на глаз». Рецепт теперь сам
     стоит на 45°, поэтому мерим только его и тот же кадр не трогаем. */
  for (const ε of [45]){
    await стр.evaluate((e)=>{ state.lab.elongationDeg = e;
      const s=document.getElementById("latSlide"); s.value="23.45";
      s.dispatchEvent(new Event("input",{bubbles:true})); }, ε);
    await new Promise(r=>setTimeout(r,600));
    const м = await стр.evaluate(()=>{ const л = __проба.показаннаяЛуна;
      return л; });
    await стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-серп-e${ε}.png`) });
    console.log(`  ${имяКадра} серп при ε=${ε}: ${JSON.stringify(м)}`);
  }
  /* F. След ВЫКЛЮЧЕН: крестик едет, небо перестраивается, следов нет.
     G. ОЧИСТКА: до неё оба следа видны, после — исчезли оба, а крестик и
     Луна на месте. Оба состояния — договор с человеком, и проверять их
     надо в браузере, а не только стендом. */
  const состояние = () => стр.evaluate(() => ({
    небо: __проба.trail.filter(т => т.parameter
            && т.parameter.kind === "observer.latitude").length,
    земля: (__проба.earth.inset ? __проба.earth.inset.путь.length : 0),
    крестик: __проба.earth.inset ? __проба.earth.inset.marker.lat : null,
    луна: __проба.показаннаяЛуна ? __проба.показаннаяЛуна.k : null }));
  /* Оболочка опыта: снимок начала — вопрос, ручка, «зафиксировано». */
  const оболочка = await стр.evaluate(() => ({
    виден: !document.getElementById("expShell").hidden,
    вопрос: document.getElementById("expTitle").textContent,
    ручка: document.getElementById("expVaryName").textContent + " "
         + document.getElementById("expVaryValue").textContent,
    держим: document.getElementById("expHold").textContent,
    спрятано: ["shotTop","shareTop","refrTop","hint"]
                .filter(id => document.getElementById(id).hidden) }));
  console.log(`  ${имяКадра} оболочка: ${JSON.stringify(оболочка)}`);
  /* ГЕОМЕТРИЯ РАСКЛАДКИ, числом: пересечения областей, а не «на глаз».
     Врезка Земли рисуется на холсте, поэтому её прямоугольник берётся у
     двери пробы и переводится в css-пиксели. */
  const рамки = await стр.evaluate(() => {
    const r = (id) => { const э = document.getElementById(id);
      if (!э || э.hidden) return null; const b = э.getBoundingClientRect();
      return b.width && b.height ? { x:b.x, y:b.y, w:b.width, h:b.height } : null; };
    const дпр = window.devicePixelRatio || 1;
    const в = __проба.earth.inset && __проба.earth.inset.view;
    const врезка = в ? { x: в.x/дпр, y: в.y/дпр, w: в.w/дпр, h: в.h/дпр } : null;
    const л = __проба.показаннаяЛуна;
    const пересечение = (a, b) => (!a || !b) ? 0
      : Math.max(0, Math.min(a.x+a.w, b.x+b.w) - Math.max(a.x, b.x))
      * Math.max(0, Math.min(a.y+a.h, b.y+b.h) - Math.max(a.y, b.y));
    const шапка = r("topbar"), заголовок = r("expHead"), подвал = r("expFoot"),
          ручка = r("latRail"), выход = r("expExit");
    return { шапка, заголовок, подвал, ручка, врезка, выход,
             экран: { w: innerWidth, h: innerHeight },
             перекрытия: {
               "шапка×заголовок": пересечение(шапка, заголовок),
               "подвал×врезка":   пересечение(подвал, врезка),
               "ручка×врезка":    пересечение(ручка, врезка),
               "подвал×ручка":    пересечение(подвал, ручка) },
             /* P4: Луна с её нарисованным радиусом не должна попадать
                ни под один прямоугольник оболочки. */
             лунаПодUI: (() => { const м = __проба.показаннаяЛуна;
               if (!м || м.x === null) return null;
               const кв = { x: м.x - м.радиусPx, y: м.y - м.радиусPx,
                            w: 2*м.радиусPx, h: 2*м.радиусPx };
               return ["expFoot","expHead","latRail"].map(id => пересечение(кв, r(id)))
                 .reduce((a,b) => a+b, 0); })(),
             врезкаВнутри: врезка ? (врезка.x >= 0 && врезка.y >= 0
               && врезка.x + врезка.w <= innerWidth
               && врезка.y + врезка.h <= innerHeight) : null,
             луна: л };
  });
  const кругло = (r) => r ? `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}×${Math.round(r.h)}` : "—";
  console.log(`  ${имяКадра} рамки: перекрытия ${JSON.stringify(рамки.перекрытия)}`
            + `, врезка ${кругло(рамки.врезка)} внутри ${рамки.врезкаВнутри}`
            + `, шапка ${кругло(рамки.шапка)}, заголовок ${кругло(рамки.заголовок)}`
            + `, подвал ${кругло(рамки.подвал)}, Луна под органами ${рамки.лунаПодUI}`);
  const доОчистки = await состояние();
  await стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-G1-до-очистки.png`) });
  /* очистка — тем же органом, что у человека: выключить и включить след */
  await стр.evaluate(()=>{ document.getElementById("menu").click();
    const д=document.getElementById("extra"); if(д) д.open=true;
    const т=document.getElementById("trails"); if(т) т.open=true; });
  await new Promise(r=>setTimeout(r,250));
  await стр.evaluate(()=>document.getElementById("tTrail").click());   // след OFF
  await new Promise(r=>setTimeout(r,150));
  await стр.evaluate(()=>{ const p=document.getElementById("panel");
    if (p && !p.hidden) document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,300));
  /* при выключенном следе широта всё равно ведёт небо и крестик */
  await стр.evaluate(()=>{ const s=document.getElementById("latSlide");
    s.value="45"; s.dispatchEvent(new Event("input",{bubbles:true})); });
  await new Promise(r=>setTimeout(r,600));
  const безСледа = await состояние();
  await стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-F-след-выключен.png`) });
  /* включение чистит холст — это и есть Clear у человека */
  await стр.evaluate(()=>{ document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,250));
  await стр.evaluate(()=>document.getElementById("tTrail").click());   // след ON = очистка
  await new Promise(r=>setTimeout(r,150));
  await стр.evaluate(()=>{ const p=document.getElementById("panel");
    if (p && !p.hidden) document.getElementById("menu").click(); });
  await new Promise(r=>setTimeout(r,600));
  const послеОчистки = await состояние();
  await стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-G2-после-очистки.png`) });
  console.log(`  ${имяКадра} F/G: до очистки небо ${доОчистки.небо} земля ${доОчистки.земля};`
            + ` след выключен — небо ${безСледа.небо} земля ${безСледа.земля},`
            + ` крестик ${безСледа.крестик} Луна k=${безСледа.луна};`
            + ` после очистки небо ${послеОчистки.небо} земля ${послеОчистки.земля},`
            + ` крестик ${послеОчистки.крестик} Луна k=${послеОчистки.луна}`);
  console.log(`  ${имяКадра}: ` + (лог.length ? "ошибки "+лог.slice(0,2).join(" | ") : "консоль чиста"));
  await стр.close();
}
await б.close(); await сер.закрыть();
