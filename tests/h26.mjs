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
src+=`\nglobalThis.__p={setInputViewport,state,MW,draw,cam,view,opt,updateView,SHOWERS,activeShowers,searchMatch,HOLES,SNE,horizontal,resolve,SEARCH_INDEX};`;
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

const S=globalThis.__p;
console.log("\n=== чёрные дыры ===");
console.log(`в каталоге: ${S.HOLES.length}`);
S.opt.bh=true; S.cam.date=new Date(Date.UTC(2026,6,29,21,0));
S.cam.azimuthNorthDeg=0; S.cam.altitudeDeg=25; S.updateView();
let up=0;
for (const H of S.HOLES){
  const h=S.horizontal(H[2],H[3]);
  if (h.alt>0) up++;
}
console.log(`над горизонтом сейчас (Москва, 29.07 21:00 UT): ${up} из ${S.HOLES.length}`);
console.log("\nпоиск:");
for (const q of ["sgr","лебедь x","чёрная","m87","3c","центавр","sagitarius"]){
  const r=S.searchMatch(q);
  console.log(`  "${q}"`.padEnd(16)+`→ ${r.slice(0,2).map(e=>e.name+" ["+e.kind+"]").join(", ")||"ничего"}`);
}
console.log("\nнаведение на Sgr A*:");
const e=S.searchMatch("Sgr A*")[0];
if (e){
  const c=S.resolve(e), h=S.horizontal(c.ra,c.dec);
  console.log(`  азимут ${(((h.az+180)%360)+360)%360|0}° от С, высота ${h.alt.toFixed(1)}°`);
}
console.log("\n=== метеорные потоки ===");

for (const [m,d] of [[1,3],[4,22],[7,29],[8,12],[8,20],[10,21],[11,17],[12,14],[3,15]]){
  const act=S.activeShowers(new Date(2026,m-1,d,23,0));
  const t=act.map(x=>`${x.sh[0]} ${Math.round(x.s*100)}%`).join(", ")||"нет активных";
  console.log(`  ${String(d).padStart(2,'0')}.${String(m).padStart(2,'0')}  ${t}`);
}
console.log("\nсумма сил по всем потокам за год (максимум обязан быть в даты пиков):");
let best=[];
for (let n=0;n<365;n++){
  const dt=new Date(2026,0,1+n,23,0);
  const tot=S.activeShowers(dt).reduce((a,x)=>a+x.s*x.sh[8],0);
  best.push([tot, `${String(dt.getDate()).padStart(2,'0')}.${String(dt.getMonth()+1).padStart(2,'0')}`]);
}
best.sort((a,b)=>b[0]-a[0]);
console.log("  пять самых богатых ночей:", best.slice(0,5).map(x=>`${x[1]} (${x[0].toFixed(0)})`).join(", "));
console.log("\nпоиск:");
for (const q of ["персеид","персиеды","geminid","поток","квадрант"]){
  const r=S.searchMatch(q);
  console.log(`  "${q}"`.padEnd(14)+`→ ${r.slice(0,2).map(e=>e.name+" ["+e.kind+"]").join(", ")||"ничего"}`);
}

console.log("\n=== галактические сверхновые ===");
console.log(`в каталоге: ${S.SNE.length}`);
S.opt.sn=true; S.cam.date=new Date(Date.UTC(2026,6,29,21,0));
S.cam.azimuthNorthDeg=0; S.cam.altitudeDeg=25; S.updateView();
let n=0; for (const X of S.SNE) if (S.horizontal(X[2],X[3]).alt>0) n++;
console.log(`над горизонтом (Москва, 29.07 21:00 UT): ${n} из ${S.SNE.length}`);
console.log("\nпоиск:");
for (const q of ["1006","тихо","кеплер","краб","sn 1054","касиопея a","supernova"]){
  const r=S.searchMatch(q);
  console.log(`  "${q}"`.padEnd(14)+`→ ${r.slice(0,2).map(e=>e.name+" ["+e.kind+"]").join(", ")||"ничего"}`);
}
const byKind={};
for (const e of S.SEARCH_INDEX) byKind[e.kind]=(byKind[e.kind]||0)+1;
console.log("\nвсего в поиске:", Object.entries(byKind).map(([k,v])=>`${k} ${v}`).join(", "),
            "| итого", S.SEARCH_INDEX.length);
