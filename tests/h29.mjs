import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","drawImage"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1000,clientHeight:700,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,state,precMatrix,j2000ToCamera,ofDateToCamera,horizontal,moonPos,moonTopo,sunPos,julianDay,activeShowers,solarLon,
                        NAMED_STARS,cam,view,updateView,draw,searchMatch,resolve};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const D2R=Math.PI/180;
вид(1000, 700, 2, { top: 112, bot: 148 }); P.cam.azimuthNorthDeg=0;P.cam.altitudeDeg=30;P.cam.dome=true;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6));
P.updateView();

// 1. прецессия применяется к каталогам
console.log("1. сдвиг каталожных координат к дате (должен быть ~0.29°)");
function sepDeg(a,b){ const c=a.x*b.x+a.y*b.y+a.z*b.z; return Math.acos(Math.max(-1,Math.min(1,c)))/D2R; }
let sum=0,mn=9,mx=0,mnN='',mxN='';
for (const [n,en,ra,dec] of P.NAMED_STARS){
  const withP = {...P.j2000ToCamera(ra,dec)};
  const noP   = {...P.ofDateToCamera(ra,dec)};
  const s = sepDeg(withP,noP);
  sum+=s; if(s<mn){mn=s;mnN=n;} if(s>mx){mx=s;mxN=n;}
}
console.log(`   среднее ${(sum/P.NAMED_STARS.length).toFixed(3)}°, минимум ${mn.toFixed(3)}° (${mnN}), максимум ${mx.toFixed(3)}° (${mxN})`);

// 1a. долгопериодная прецессия: полюс мира ходит по кругу и приходит к
//     известным звёздам в известные эпохи — проверка модели по факту,
//     а не по ней самой
console.log("\n1a. куда уходит полюс мира (Вондрак 2011)");
function poleSep(year, raH, decDeg){
  const jd = 2451545.0 + (year - 2000)*365.25;
  const M = P.precMatrix(jd);          // J2000 -> равноденствие даты
  const a = raH*15*D2R, d = decDeg*D2R, cd = Math.cos(d);
  const v = [cd*Math.cos(a), cd*Math.sin(a), Math.sin(d)];
  // полюс даты в системе J2000 — нижняя строка матрицы
  const c = M[6]*v[0] + M[7]*v[1] + M[8]*v[2];
  return Math.acos(Math.max(-1,Math.min(1,c)))/D2R;
}
const byName = new Map(P.NAMED_STARS.map(r => [r[0], r]));
for (const [who, year, want] of [["Полярная", 2100,  0.5],
                                 ["Тубан",   -2700,  0.5],
                                 ["Вега",    13700, 10.0]]){
  const st = byName.get(who);
  if (!st){ console.log(`   ${who}: нет в именованных — пропуск`); continue; }
  const s = poleSep(year, st[2], st[3]);
  const ok = s < want;
  console.log(`   ${who.padEnd(9)} ${String(year).padStart(6)} г.: до полюса ${s.toFixed(2)}°`);
  if (!ok) throw new Error(`${who} в ${year} г. отстоит от полюса на ${s.toFixed(2)}°, ожидалось меньше ${want}°`);
}

// 2. полярная звезда: высота обязана равняться широте (с поправкой на её отход от полюса)
console.log("\n2. высота Полярной против широты наблюдателя");
for (const lat of [55.8333, 0, 89, -30]){
  P.cam.lat=lat; P.updateView();
  const e=P.searchMatch("Полярная")[0]; const c=P.resolve(e);
  const hh=P.horizontal(c.ra,c.dec,c.now);
  console.log(`   широта ${String(lat).padStart(8)}  высота Полярной ${hh.alt.toFixed(2)}°  разница ${(hh.alt-lat).toFixed(2)}°`);
}
P.cam.lat=55.8333;

// 3. топоцентрическая Луна
console.log("\n3. Луна: геоцентрическая против топоцентрической, Москва, июль 2026");
let ds=[];
for (let hh=0; hh<24*31; hh++){
  P.cam.date=new Date(Date.UTC(2026,6,1,hh)); P.updateView();
  const jd=P.julianDay(P.cam.date);
  const g=P.moonPos(jd), t=P.moonTopo(g, P.кадр().observerFrame);
  const A=P.ofDateToCamera(g.ra,g.dec), a={...A};
  const B=P.ofDateToCamera(t.ra,t.dec), b={...B};
  ds.push(sepDeg(a,b)*60);
}
ds.sort((x,y)=>x-y);
const mean=ds.reduce((s,x)=>s+x,0)/ds.length;
console.log(`   среднее ${mean.toFixed(1)}', 95-й процентиль ${ds[Math.floor(.95*ds.length)].toFixed(1)}', максимум ${ds[ds.length-1].toFixed(1)}'`);

// 4. координаты через строку поиска места
/* Поля координат больше нет: «Место» стало кнопкой «сейчас и здесь», а
   числа вводятся в ту же строку, где ищут город. */
console.log("\n4. координаты в строке поиска места");
P.cam.date=new Date(Date.UTC(2026,6,29,21,6));
for (const v of ["59.94, 30.31", "  -33.87 ; 151.21 ", "чепуха", "120, 0"]){
  els['city'].value=v; L['city'].change();
  console.log(`   "${v}"`.padEnd(24)+`-> широта ${P.cam.lat}, долгота ${P.cam.longitudeEastDeg.toFixed(2)}в   ${els['note'].textContent}`);
}

console.log("\n5. потоки: активность по солнечной долготе");
const S2=globalThis.__p;
for (const [m,d] of [[7,17],[7,29],[8,5],[8,12],[8,20],[8,26],[1,3],[12,14],[3,15]]){
  P.cam.date=new Date(Date.UTC(2026,m-1,d,22));
  const act=P.activeShowers(P.cam.date);
  const t=act.map(x=>`${x.sh[0]} ${Math.round(x.s*100)}%`).join(", ")||"нет активных";
  console.log(`   ${String(d).padStart(2,'0')}.${String(m).padStart(2,'0')}  λ=${P.solarLon(P.cam.date).toFixed(1)}°   ${t}`);
}
