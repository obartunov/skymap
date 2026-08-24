/* Снимки опыта с широтой (LATITUDE-1A, приёмка 1–7). Не часть гейта.
   Опыт открывается ТЕМ ЖЕ путём, что у человека: меню → «Дополнительно»
   → «Перенести по широте», дальше ползунок ведётся клавиатурой (у
   input[type=range] это настоящее взаимодействие, а не вызов функции). */
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
const ЗДЕСЬ = dirname(fileURLToPath(import.meta.url));
const КОРЕНЬ = resolve(ЗДЕСЬ, "..", "..");
const СНИМКИ = resolve(КОРЕНЬ, "artifacts", "latitude");
async function бп(){ if (process.env.CHROME) return {путь:process.env.CHROME,args:[]};
  for (const и of ["chromium","chromium-browser","google-chrome"]) { try { const п=execFileSync("which",[и],{encoding:"utf8"}).trim(); if(п) return {путь:п,args:[]}; } catch {} }
  const { default:s } = await import("@sparticuz/chromium"); return { путь: await s.executablePath(), args: s.args }; }
function срв(корень){ const s=createServer(async(req,res)=>{ const п=resolve(корень,decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/,"")||"skymap.html");
    try{ const т=await readFile(п); res.writeHead(200,{"content-type":extname(п)===".html"?"text/html; charset=utf-8":"application/octet-stream"}); res.end(т);}catch{res.writeHead(404);res.end();}});
  return new Promise(ok=>s.listen(0,"127.0.0.1",()=>ok({url:`http://127.0.0.1:${s.address().port}/skymap.html`,закрыть:()=>new Promise(r=>s.close(r))}))); }
/* мартовское равноденствие, 18:00 местного среднего для Москвы */
const СЦЕНА = `#scene=v1;t=${Date.parse("2026-03-20T15:00:00Z")};o=55.8333,37.6167,earth`
  + `;v=h,0,270,1,150;p=catalog,0,ecl.eq.nam.leg.lum.sun.moon.mer;z=270`;
const бр=await бп(), сер=await срв(resolve(КОРЕНЬ,"dist"));
await mkdir(СНИМКИ,{recursive:true});
const б=await puppeteer.launch({executablePath:бр.путь,headless:"new",args:[...бр.args,"--no-sandbox"]});
const стр=await б.newPage(); const лог=[];
стр.on("pageerror",e=>лог.push(e.message));
стр.on("console",m=>{ if(m.type()==="error") лог.push(m.text()); });
await стр.setViewport({width:412,height:850,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await стр.goto(сер.url+СЦЕНА,{waitUntil:"load"});
await new Promise(r=>setTimeout(r,700));
/* открыть опыт как человек: меню → «Дополнительно» → кнопка */
await стр.evaluate(()=>{ document.getElementById("menu").click(); });
await new Promise(r=>setTimeout(r,250));
const открыт = await стр.evaluate(()=>{ const b=document.getElementById("latLab"); if(!b) return false; b.click(); return true; });
if (!открыт){ console.log("кнопки опыта нет"); process.exit(1); }
await стр.screenshot({ path: resolve(СНИМКИ, "0-панель-кнопка.png") });
await стр.evaluate(()=>document.getElementById("menu").click());
await new Promise(r=>setTimeout(r,400));
const шаги = [["1-моя-широта", null], ["2-plus60", 60], ["3-plus23.45", 23.45],
              ["4-экватор", 0], ["5-minus60", -60], ["6-полюс-север", 90], ["7-полюс-юг", -90]];
for (const [имя, φ] of шаги){
  if (φ !== null){
    await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
      s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
    await new Promise(r=>setTimeout(r,500));
  }
  const о = await стр.evaluate(()=>({ φ: state.latlab.latitudeDeg,
    кадр: __проба.показаннаяШирота, место: state.observer.latitudeDeg,
    подпись: document.getElementById("latRead").value }));
  await стр.screenshot({ path: resolve(СНИМКИ, имя+".png") });
  console.log(`  ${имя.padEnd(18)} ползунок ${String(о.φ).padStart(7)}  кадр ${String(о.кадр).padStart(7)}`
            + `  место человека ${о.место}  подпись «${о.подпись}»`);
}
/* и то же с открытой картой Земли: крестик обязан ехать по меридиану */
await стр.evaluate(()=>{ document.getElementById("menu").click();
  document.getElementById("earthPick").click(); });
await new Promise(r=>setTimeout(r,600));
for (const φ of [55.8333, 23.45, 0, -60]){
  await стр.evaluate((v)=>{ const s=document.getElementById("latSlide");
    s.value=String(v); s.dispatchEvent(new Event("input",{bubbles:true})); }, φ);
  await new Promise(r=>setTimeout(r,400));
  const м = await стр.evaluate(()=>__проба.earth.marker);
  await стр.screenshot({ path: resolve(СНИМКИ, `8-земля-${φ}.png`) });
  console.log(`  земля φ=${String(φ).padStart(8)}  крестик ${JSON.stringify(м)}`);
}
console.log(лог.length ? "ошибки: "+лог.slice(0,3).join(" | ") : "консоль чиста");
await б.close(); await сер.закрыть();
