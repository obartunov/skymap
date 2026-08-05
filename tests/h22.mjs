import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);

/* контекст, похожий на настоящий: fillStyle и strokeStyle — акцессоры
   на прототипе, методы тоже на прототипе */
const seen=[];
class FakeCtx {
  constructor(){ this._fill="#000"; this._stroke="#000"; this.canvas={}; }
  get fillStyle(){ return this._fill; }
  set fillStyle(v){ this._fill=v; seen.push(["fill",v]); }
  get strokeStyle(){ return this._stroke; }
  set strokeStyle(v){ this._stroke=v; seen.push(["stroke",v]); }
}
FakeCtx.prototype.createRadialGradient=function(){return {addColorStop(){}};};
FakeCtx.prototype.drawImage=function(){};
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                 "rect","fill","stroke","fillRect","fillText","clip","translate","rotate",
                 "scale","setTransform","measureText","createLinearGradient"])
  FakeCtx.prototype[m]=function(){ return m==="measureText"?{width:10}:undefined; };
FakeCtx.prototype.strokeText=function(){};
const fake=new FakeCtx();

const L={},cls=new Set();
function mkEl(id){return{id,dataset:{},style:{},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(c){cls.add(c)},remove(c){cls.delete(c)},toggle(c,on){on?cls.add(c):cls.delete(c)},contains(c){return cls.has(c)}},
 clientWidth:1000,clientHeight:700,width:0,height:0,disabled:false,
 addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>fake,setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},
 /* строки выпадающих выборов ищут через querySelectorAll: освещение и
    промежуток хода живут списками, а не отдельными кнопками */
 querySelectorAll(sel){ return pickRows[sel] || []; }};}
const pickRows={};
for (const [sel,attr,vals] of [["[data-light]","light",["night","real","red"]],
                               ["[data-span]","span",["900","3600","86400","2629800","3155760000","31557600000"]]])
  pickRows[sel] = vals.map(v => { const e = mkEl(attr+"_"+v); e.dataset[attr]=v; return e; });
const els={};
let dimVar='';
const bodyEl=mkEl('b'); bodyEl.style={setProperty:(k,v)=>{ if(k==='--dim') dimVar=v; }};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:bodyEl,
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={setInputViewport,state,draw,cam,view,isNight:()=>night,nc:nightColor};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
вид(1000, 625, 1.6, { top: 112, bot: 148 }); P.cam.azimuthNorthDeg=31;P.cam.altitudeDeg=25;
P.cam.date=new Date(Date.UTC(2026,6,29,21,0));
function probe(){
  seen.length=0; P.draw();
  const uniq=[...new Set(seen.map(x=>x[1]))];
  const colored=uniq.filter(c=>{
    const m=String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) return +m[2]>0 || +m[3]>0;
    const hx=String(c).match(/^#([0-9a-f]{6})$/i);
    if (hx) return parseInt(hx[1].slice(2,4),16)>0 || parseInt(hx[1].slice(4,6),16)>0;
    const h3=String(c).match(/^#([0-9a-f]{3})$/i);
    if (h3) return parseInt(h3[1][1],16)>0 || parseInt(h3[1][2],16)>0;
    return false;
  });
  return {uniq, colored};
}
let r=probe();
console.log(`обычный режим: цветов ${r.uniq.length}, с зелёным или синим ${r.colored.length}`);
console.log(`строка яркости скрыта: ${els['dimRow'].hidden}`);
L["light_red"].click();
console.log(`\nnight = ${P.isNight()}, класс на body: ${cls.has('night')}, строка яркости скрыта: ${els['dimRow'].hidden}`);
function maxL(){ const rr=probe();
  return Math.max(...rr.uniq.map(c=>{const m=String(c).match(/rgba?\((\d+)/); return m?+m[1]:0;})); }
console.log('\n  яркость   белая звезда   ярчайший цвет в кадре   --dim у интерфейса');
for (const v of [100,75,55,30,10]){
  els['dim'].value=String(v); L['dim'].input();
  console.log(`  ${String(v).padStart(5)}%   ${String(P.nc('#ffffff')).padEnd(14)} ${String(maxL()).padStart(19)}   ${dimVar}`);
}
r=probe();
console.log(`\nс зелёным или синим при любой яркости: ${r.colored.length}`);
L["light_red"].click();
console.log(`выключили: night=${P.isNight()}, строка яркости скрыта: ${els['dimRow'].hidden}`);
