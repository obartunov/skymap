/* Приёмка EXPERIMENT-SKY-CONTEXT-1, A–H: обычное небо внутри опыта и
   камера, которой владеет человек. Не часть гейта — это снимки и числа
   для человека. Сюжет открывается тем же путём, что у него: кнопкой в
   библиотеке; широта ведётся ползунком; повороты и увеличение делаются
   теми же дверями, что и пальцем.

   Числа берутся с экрана, а не из объявлений: сколько звёзд нарисовано,
   где стоит камера, где месяц, какова высота полюса мира. */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "experiment-sky");
async function бп(){ if (process.env.CHROME) return {путь:process.env.CHROME,args:[]};
  for (const и of ["chromium","chromium-browser","google-chrome"]) { try { const п=execFileSync("which",[и],{encoding:"utf8"}).trim(); if(п) return {путь:п,args:[]}; } catch {} }
  const { default:s } = await import("@sparticuz/chromium"); return { путь: await s.executablePath(), args: s.args }; }
function срв(корень){ const s=createServer(async(req,res)=>{ const п=resolve(корень,decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
    try{ const т=await readFile(п); res.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); res.end(т);}catch{res.writeHead(404);res.end();}});
  return new Promise(ok=>s.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${s.address().port}/skymap.html`,закрыть:()=>new Promise(r=>s.close(r))}))); }

const бр=await бп(), сер=await срв(resolve(КОРЕНЬ,"dist"));
await mkdir(СНИМКИ,{recursive:true});
const б=await puppeteer.launch({executablePath:бр.путь,headless:"new",args:[...бр.args,"--no-sandbox"]});

/* Что видно НА ЭКРАНЕ: звёзды считаются перехватом холста — тем же
   способом, что в стенде, потому что «слой включён» и «звёзды видны» —
   разные утверждения. */
const МЕРА = (стр) => стр.evaluate(() => {
  const пр = (typeof presented !== "undefined") ? presented : null;
  const к = пр ? пр.frame : null;
  const хол = document.getElementById("sky");
  const ctx = хол.getContext("2d");
  const д = ctx.getImageData(0, 0, хол.width, хол.height).data;
  let светлых = 0;
  for (let i = 0; i < д.length; i += 4)
    if (д[i] + д[i+1] + д[i+2] > 200) светлых++;
  /* высота полюса мира — тем же преобразованием, что у карты */
  const полюс = к ? (() => { const в = {x:0,y:0,z:0};
      к.xf.cameraToHorizontal(к.xf.ofDateToCamera(0, 90), в);
      return Math.asin(Math.max(-1, Math.min(1, в.z)))*180/Math.PI; })() : null;
  const м = __проба.показаннаяЛуна;
  return { φ: state.latlab.active ? state.latlab.latitudeDeg : null,
           опыт: !!(state.lab && state.lab.active),
           аз: +cam.azimuthNorthDeg.toFixed(1), выс: +cam.altitudeDeg.toFixed(1),
           зум: +cam.zoom.toFixed(3), вид: state.camera.mode,
           слои: { stars: !!opt.stars, mw: !!opt.mw, fig: !!opt.fig,
                   pl: !!opt.pl, ecl: !!opt.ecl, moon: !!opt.moon },
           полюс: полюс === null ? null : +полюс.toFixed(2),
           месяц: м ? { x: м.x, y: м.y, виден: м.надГоризонтом } : null,
           светлыхПикселей: светлых,
           след: __проба.следТочки };
});

const кадры = [["телефон", 412, 850, 2], ["лекция", 1280, 720, 2]];
for (const [имяКадра, w, hh, dpr] of кадры){
  const стр = await б.newPage(); const лог = [];
  стр.on("pageerror", e => лог.push(e.message));
  стр.on("console", m => { if (m.type() === "error") лог.push(m.text()); });
  await стр.setViewport({width:w,height:hh,deviceScaleFactor:dpr,isMobile:dpr>1&&w<600,hasTouch:w<600});
  await стр.goto(сер.url,{waitUntil:"load"});
  await new Promise(r=>setTimeout(r,900));
  const снимок = async (имя) => стр.screenshot({ path: resolve(СНИМКИ, `${имяКадра}-${имя}.png`) });
  const скажи = async (имя, о) => console.log(`  ${имяКадра} ${имя.padEnd(22)} ${JSON.stringify(о)}`);

  /* A — обычное небо ДО запуска, камера нарочно не фикстурная */
  await стр.evaluate(() => { cam.dome = true; cam.azimuthNorthDeg = 35;
    cam.altitudeDeg = 28; setZoom(1.25); draw(); });
  await new Promise(r=>setTimeout(r,400));
  const A = await МЕРА(стр); await снимок("A-до-запуска"); await скажи("A до запуска", A);

  /* B — запуск из библиотеки */
  await стр.evaluate(()=>{ document.getElementById("menu").click();
    const д=document.getElementById("events"); if(д) д.open=true; });
  await new Promise(r=>setTimeout(r,250));
  const открыт = await стр.evaluate(()=>{ const b=document.getElementById("ev-moon-latitude");
    if(!b) return false; b.click(); return true; });
  if(!открыт){ console.log(`  ${имяКадра}: кнопки сюжета нет`); continue; }
  await new Promise(r=>setTimeout(r,6500));
  const B = await МЕРА(стр); await снимок("B-после-запуска"); await скажи("B после запуска", B);

  /* C, D — широта ползунком */
  const ползунок = async (φ) => { await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
      s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    await new Promise(r=>setTimeout(r,600)); };
  await ползунок(60);
  const C = await МЕРА(стр); await снимок("C-plus60"); await скажи("C φ=+60", C);
  await ползунок(0);
  const Dм = await МЕРА(стр); await снимок("D-экватор"); await скажи("D φ=0", Dм);

  /* E — человек сам отворачивается на север */
  await стр.evaluate(()=>{ cam.azimuthNorthDeg = 0; cam.altitudeDeg = 45; draw(); });
  await new Promise(r=>setTimeout(r,400));
  const E = [];
  for (const φ of [60, 30, 0, -30]){ await ползунок(φ); E.push(await МЕРА(стр));
    if (φ === 60 || φ === 0) await снимок(`E-север-${φ}`); }
  await скажи("E взгляд на север", E.map(о => ({ φ: о.φ, полюс: о.полюс, аз: о.аз })));

  /* F — человек сам приближает; след при этом ведётся */
  await стр.evaluate(()=>{ if (!opt.trail){ const b=document.getElementById("tTrail");
    if (b) b.click(); else opt.trail = true; } });
  await ползунок(30);
  await стр.evaluate(()=>{ cam.azimuthNorthDeg = 227; cam.altitudeDeg = 10; setZoom(2.4); draw(); });
  await new Promise(r=>setTimeout(r,400));
  for (const φ of [20, 10, 0]) await ползунок(φ);
  const F1 = await МЕРА(стр); await снимок("F-увеличено");
  await стр.evaluate(()=>{ setZoom(0.8); draw(); });
  await new Promise(r=>setTimeout(r,400));
  const F2 = await МЕРА(стр);
  await скажи("F увеличение", { приближено: { зум: F1.зум, след: F1.след },
                                отдалено: { зум: F2.зум, след: F2.след } });

  /* G — «Сначала» */
  const доG = await МЕРА(стр);
  await стр.evaluate(()=>{ document.getElementById("expReset").click(); });
  await new Promise(r=>setTimeout(r,500));
  const G = await МЕРА(стр); await снимок("G-сначала");
  await скажи("G «Сначала»", { было: { φ: доG.φ, аз: доG.аз, зум: доG.зум, след: доG.след.точек },
                               стало: { φ: G.φ, аз: G.аз, зум: G.зум, след: G.след.точек } });

  /* H — выход */
  await стр.evaluate(()=>{ cam.azimuthNorthDeg = 150; cam.altitudeDeg = 33; setZoom(1.1); draw(); });
  await new Promise(r=>setTimeout(r,400));
  const доH = await МЕРА(стр);
  await стр.evaluate(()=>{ document.getElementById("expExit").click(); });
  await new Promise(r=>setTimeout(r,600));
  const H = await МЕРА(стр); await снимок("H-после-выхода");
  await скажи("H выход", { камераДо: { аз: доH.аз, выс: доH.выс, зум: доH.зум },
                           камераПосле: { аз: H.аз, выс: H.выс, зум: H.зум },
                           слоиДоЗапуска: A.слои, слоиПослеВыхода: H.слои,
                           опыт: H.опыт });
  console.log(`  ${имяКадра} ошибок страницы: ${лог.length ? JSON.stringify(лог) : "нет"}`);
  await стр.close();
}
await б.close(); await сер.закрыть();
console.log(`\nснимки: ${СНИМКИ}`);
