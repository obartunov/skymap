import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return ()=>{}; }});
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 clientWidth:1040,clientHeight:800,width:0,height:0,disabled:false,
 addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]??null},removeAttribute(k){delete this[k]},
 getContext:()=>ctx,setPointerCapture(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),
  body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};
global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={кадр:()=>frame,setInputViewport,state,cam,view,updateView,almucantar,syncAim,draw};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const W=2080,H=1400;
function frame(alt,az){
  P.cam.altitudeDeg=alt; P.cam.azimuthNorthDeg=az; вид(1040, 700, 2, { top: 112, bot: 148 }); P.updateView();
  const g=P.almucantar(0);
  let y;
  if (g.line) y = К().projection.cy - К().projection.K*g.v;
  else { const yb=g.y+g.r, yt=g.y-g.r; y = (yb>0&&yb<H*3)?yb:yt; }
  return {K:К().projection.K, cy:К().projection.cy, top:К().projection.cy-К().projection.K, hor:y};
}
console.log('РЕЖИМ КУПОЛА (холст 2080x1400)');
console.log('  h°   K     верх купола   горизонт   низ холста');
for (const a of [0,15,30,45,60,75,90]){
  const f=frame(a,0);
  console.log(`  ${String(a).padStart(2)}  ${f.K.toFixed(0).padStart(4)}   ${f.top.toFixed(0).padStart(7)}     ${f.hor.toFixed(0).padStart(6)}      ${H}`);
}
console.log('\nповорот по азимуту при h=0 — горизонт обязан стоять:');
for (const az of [0,45,90,180,270]){
  const f=frame(0,az);
  console.log(`  az=${String(az).padStart(3)}  горизонт y=${f.hor.toFixed(1)}  K=${f.K.toFixed(0)}`);
}
console.log('\nсвободный режим для сравнения (горизонт плавает):');
P.cam.dome=false;
for (const a of [0,15,30,45]){
  const f=frame(a,0);
  console.log(`  h=${String(a).padStart(2)}  горизонт y=${f.hor.toFixed(0)}  (центр холста ${H/2})`);
}
P.cam.dome=true;
// ползунки (направление ползунком больше не задаётся — он в комментарии)
P.cam.altitudeDeg=42; P.cam.azimuthNorthDeg=-90; P.syncAim();
console.log('\nползунки: alt=42 -> ползунок высоты', els['alt'].value);
