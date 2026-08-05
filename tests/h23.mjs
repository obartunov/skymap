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
src+=`\nglobalThis.__p={setInputViewport,state,MW,draw,cam,view,opt,updateView};`;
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
