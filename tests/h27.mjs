import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let fonts=[], radii=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font=""; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v; fonts.push(v)}
  arc(x,y,r){ radii.push(r); }
  createRadialGradient(){ return {addColorStop(){}}; }
  drawImage(){}
}
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","ellipse","rect",
                 "fill","stroke","fillRect","fillText","clip","translate","rotate","measureText","setTransform","clearRect","scale"])
  FakeCtx.prototype[m]=function(){ return m==="measureText"?{width:10}:undefined; };
FakeCtx.prototype.strokeText=function(){};
const main=new FakeCtx();
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 clientWidth:1000,clientHeight:700,width:0,height:0,disabled:false,
 addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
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
src+=`\nglobalThis.__p={setInputViewport,state,draw,cam,opt,rebuildFrame,dprNow,zoomNow};`;
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
/* стенд о размерах подписей — он сам включает всех, кто подписи рисует,
   и не зависит от умолчаний: их меняют по другим поводам. Слоя «Шкала»
   здесь больше нет: прибор величин с UI-CANVAS-0 живёт в разметке, и
   opt.leg на кадр и подписи не влияет вовсе. */
P.opt.nam=true; P.opt.sn=true; P.opt.bh=true;
/* Эклиптику гасим: она подписывает точки равноденствий, а здесь меряются
   размеры подписей ОБЪЕКТОВ. Стенд обязан задавать себе условия сам —
   уже второй раз он ломается от смены умолчаний (первый был со шкалой). */
P.opt.ecl=false;
P.cam.date=new Date(Date.UTC(2026,6,29,21,0)); P.cam.azimuthNorthDeg=31;
function probe(cssW, cssH, dpr, fov, dome){
  cvs.clientWidth=cssW; cvs.clientHeight=cssH;
  вид(cssW, cssH, dpr, { top: 112, bot: 148 });   // размер идёт единственным входом
  P.cam.dome=dome; P.cam.fov=fov; P.cam.altitudeDeg=dome?20:20;
  fonts=[]; radii=[]; P.draw();
  const sizes=[...new Set(fonts.map(f=>parseInt(f)))].sort((a,b)=>a-b);
  const cssSizes=sizes.map(x=>+(x/dpr).toFixed(1));
  return {dev:sizes, css:cssSizes};
}
console.log("подписи: размер в CSS-пикселях, как их видит глаз\n");
console.log("  экран                      dpr  поле   размеры в устройств.  в CSS");
for (const [w,hh,dpr,lab] of [[1000,700,2,'ноутбук 1000x700'],[390,780,3,'телефон 390x780'],[390,780,2,'телефон dpr 2']]){
  for (const fov of [180, 60, 20]){
    const r=probe(w,hh,dpr,fov,false);
    console.log(`  ${lab.padEnd(24)} ${dpr}   ${String(fov).padStart(3)}°   ${JSON.stringify(r.dev).padEnd(20)}  ${JSON.stringify(r.css)}`);
  }
}
console.log("\nкупол (поле фиксировано) — размер обязан быть тот же:");
for (const [w,hh,dpr,lab] of [[1000,700,2,'ноутбук'],[390,780,3,'телефон']]){
  const r=probe(w,hh,dpr,150,true);
  console.log(`  ${lab.padEnd(10)} dpr ${dpr}  ->  устройств. ${JSON.stringify(r.dev)}  CSS ${JSON.stringify(r.css)}`);
}
{
  const a=probe(1000,700,2,180,false).css, b=probe(390,780,3,180,false).css;
  /* Размер округляется до целого устройственного пикселя, поэтому при
     разной плотности близкие размеры где-то сливаются, а где-то нет —
     число различных значений законно отличается. Требуем другого: каждому
     размеру на одном экране есть парный на другом в пределах 0.5 CSS. */
  const near=(v,list)=>list.some(w=>Math.abs(v-w)<=0.5);
  const bad = a.some(v=>!near(v,b)) || b.some(v=>!near(v,a));
  if (bad){ console.error(`ПРОВАЛ: размеры подписей расходятся: ${a} против ${b}`); process.exit(1); }
  console.log("размеры подписей в CSS совпадают на разных плотностях");
}
