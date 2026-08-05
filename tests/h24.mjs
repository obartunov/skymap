import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let images=0, comp=[], alphas=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._ga=1; this._gco="source-over"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get globalAlpha(){return this._ga} set globalAlpha(v){this._ga=v}
  get globalCompositeOperation(){return this._gco} set globalCompositeOperation(v){this._gco=v; comp.push(v)}
  drawImage(){ images++; alphas.push(this._ga); }
  createRadialGradient(){ return {addColorStop(){}}; }
}
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","measureText"])
  FakeCtx.prototype[m]=function(){ return m==="measureText"?{width:10}:undefined; };
FakeCtx.prototype.strokeText=function(){};
const main=new FakeCtx();
const L={},cls=new Set();
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(c){cls.add(c)},remove(c){cls.delete(c)},toggle(c,on){on?cls.add(c):cls.delete(c)},contains(c){return cls.has(c)}},
 clientWidth:1000,clientHeight:700,width:0,height:0,disabled:false,
 addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},
 /* строки выпадающих выборов ищут через querySelectorAll: освещение и
    промежуток хода живут списками, а не отдельными кнопками */
 querySelectorAll(sel){ return pickRows[sel] || []; }};}
const pickRows={};
for (const [sel,attr,vals] of [["[data-light]","light",["night","real","red"]],
                               ["[data-span]","span",["900","3600","86400","2629800","3155760000","31557600000"]]])
  pickRows[sel] = vals.map(v => { const e = mkEl(attr+"_"+v); e.dataset[attr]=v; return e; });
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=> id==='sky'?cvs:(els[id]||=mkEl(id)),
  createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={setInputViewport,state,MW,draw,cam,view,opt,updateView,SHOWERS,activeShowers,showerStrength,showerRadiant,searchMatch};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
console.log(`ячеек в таблице: ${P.MW.n}`);
вид(1000, 700, 2, { top: 112, bot: 148 }); P.cam.azimuthNorthDeg=31;P.cam.altitudeDeg=25;
function run(lbl){
  images=0;comp=[];alphas=[]; P.draw();
  const a=alphas.filter(x=>x>0);
  console.log(`  ${lbl.padEnd(28)} пятен ${String(images).padStart(4)}   режим наложения: ${comp.includes("lighter")?"lighter":"—"}   альфа ${a.length?Math.min(...a).toFixed(3)+"…"+Math.max(...a).toFixed(3):"—"}`);
}
P.cam.date=new Date(Date.UTC(2026,6,29,21,0)); run("ночь, взгляд на юг");
P.cam.altitudeDeg=80; run("ночь, почти зенит");
P.cam.altitudeDeg=25; P.cam.date=new Date(Date.UTC(2026,6,29,10,0));
P.opt.day=true; run("полдень (должно гаснуть)"); P.opt.day=false;  // дневное небо теперь выключено по умолчанию
P.cam.date=new Date(Date.UTC(2026,6,29,21,0));
L['tMw'].click(); run("переключатель выключен");
L['tMw'].click(); L["light_red"].click(); run("ночной режим");

console.log("\n=== метеорные потоки ===");
const S=globalThis.__p;
for (const [m,d] of [[1,3],[4,22],[7,29],[8,12],[8,20],[10,21],[11,17],[12,14],[3,15]]){
  const act=S.activeShowers(new Date(2026,m-1,d,23,0));
  const t=act.map(x=>`${x.sh[0]} ${Math.round(x.s*100)}%`).join(", ")||"нет активных";
  console.log(`  ${String(d).padStart(2,'0')}.${String(m).padStart(2,'0')}  ${t}`);
}
console.log("\nсумма сил по всем потокам за год (максимум обязан быть в даты пиков):");
let best=[];
for (let n=0;n<365;n++){
  const dt=new Date(2026,0,1+n,23,0);
  const tot=S.activeShowers(dt).reduce((a,x)=>a+x.s*x.sh[7],0);  // ZHR — sh[7]; sh[8] давал NaN
  best.push([tot, `${String(dt.getDate()).padStart(2,'0')}.${String(dt.getMonth()+1).padStart(2,'0')}`]);
}
best.sort((a,b)=>b[0]-a[0]);
console.log("  пять самых богатых ночей:", best.slice(0,5).map(x=>`${x[1]} (${x[0].toFixed(0)})`).join(", "));
console.log("\nпоиск:");
for (const q of ["персеид","персиеды","geminid","поток","квадрант"]){
  const r=S.searchMatch(q);
  console.log(`  "${q}"`.padEnd(14)+`→ ${r.slice(0,2).map(e=>e.name+" ["+e.kind+"]").join(", ")||"ничего"}`);
}

{
  console.log("\nдрейф радиантов (узлы Table 6 IMO):");
  let fail=0;
  const near=(a,b,tol,what)=>{ if (Math.abs(a-b)>tol){ console.error(`ПРОВАЛ: ${what}: ${a} против ${b}, допуск ${tol}`); fail=1; } };
  const PER=S.SHOWERS[5], DRA=S.SHOWERS[6], QUA=S.SHOWERS[0];
  // максимум: интерполяция узлов обязана сойтись с радиантом максимума
  for (const sh of S.SHOWERS){
    if (!sh[8].length) continue;
    const q=S.showerRadiant(sh, sh[4]);
    near(q.ra*15, sh[2]*15, 1.6, `${sh[0]}: RA в максимуме`);
    near(q.dec,   sh[3],    1.6, `${sh[0]}: Dec в максимуме`);
  }
  // крайние узлы и величина дрейфа Персеид
  let q=S.showerRadiant(PER, 100);  near(q.ra*15, 6, 0.01, "Персеиды до окна: первый узел");
  q=S.showerRadiant(PER, 160);      near(q.ra*15, 63, 0.01, "Персеиды после окна: последний узел");
  const span=63-6;
  if (span < 40){ console.error("ПРОВАЛ: дрейф Персеид меньше 40°"); fail=1; }
  console.log(`  Персеиды: дрейф ${span}° по RA за окно активности`);
  // Дракониды неподвижны
  q=S.showerRadiant(DRA, 190); near(q.ra, DRA[2], 1e-9, "Дракониды: RA неподвижен");
  q=S.showerRadiant(DRA, 200); near(q.dec, DRA[3], 1e-9, "Дракониды: Dec неподвижен");
  // разворот лямбды: Квадрантиды при lambda=1 ведут к последнему узлу
  q=S.showerRadiant(QUA, 1); near(q.ra*15, 234, 0.01, "Квадрантиды: разворот лямбды у 0");
  // непрерывность: шаг 0.5° лямбды не должен рвать радиант
  let prev=null, jump=0;
  for (let l=110; l<=155; l+=0.5){
    const r=S.showerRadiant(PER,l).ra*15;
    if (prev!==null && Math.abs(r-prev)>1.5) jump++;
    prev=r;
  }
  if (jump){ console.error(`ПРОВАЛ: скачки радианта Персеид: ${jump}`); fail=1; }
  // самые богатые ночи обязаны попасть на пики Персеид и Геминид
  const top=best.slice(0,5).map(x=>x[1]);
  if (!top.some(t=>t==="12.08"||t==="13.08")){ console.error(`ПРОВАЛ: в топ-5 ночей нет пика Персеид: ${top}`); fail=1; }
  if (!top.some(t=>t==="13.12"||t==="14.12")){ console.error(`ПРОВАЛ: в топ-5 ночей нет пика Геминид: ${top}`); fail=1; }
  if (fail) process.exit(1);
  console.log("  дрейф: все утверждения прошли");
}
