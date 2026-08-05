import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const html=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let strokes=[], texts=[], clipped=0, path=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
  moveTo(x,y){ path.push(['M',x,y]); }
  lineTo(x,y){ path.push(['L',x,y]); }
  arc(x,y,r){ path.push(['A',x,y,r]); }
  stroke(){ strokes.push({style:this._s, path:[...path]}); path=[]; }
  fill(){ path=[]; }
  beginPath(){ path=[]; }
  clip(){ clipped++; }
  fillText(t,x,y){ texts.push({t,x,y}); }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","closePath","ellipse","rect","fillRect","translate","rotate","drawImage"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,disabled:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:390,clientHeight:760,
 width:0,height:0,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=>id==='sky'?cvs:(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),
  body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:3,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={кадр:()=>frame,setInputViewport,state,draw,cam,view,opt,updateView,almucantar};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
вид(390, 760, 3, { top: 140, bot: 185 }); P.cam.azimuthNorthDeg=31;P.cam.dome=true;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6));
console.log("режим купола, телефон 390x780 dpr3\n");
console.log("  высота   линия горизонта     метки сторон света      строка");
for (const alt of [0,15,30,45,61,75,90]){
  P.cam.altitudeDeg=alt; strokes=[];texts=[];clipped=0; P.draw();
  const horStyle="rgba(200,212,220,.55)";
  const hor=strokes.filter(s=>s.style===horStyle);
  const marks=texts.filter(t=>/^(С|В|Ю|З|СВ|СЗ|ЮВ|ЮЗ)$/.test(t.t));
  const g=P.almucantar(0);
  const y = g ? (g.line ? К().projection.cy-К().projection.K*g.v : "окр.") : "нет";
  console.log(`  ${String(alt).padStart(3)}°     ${hor.length?"есть, "+hor[0].path.length+" сегм.":"НЕТ        "}     ${String(marks.length).padStart(2)}: ${marks.map(m=>m.t).join(" ")||"—"}`.padEnd(70)+`  ${typeof y==="number"?y.toFixed(0):y}`);
}
