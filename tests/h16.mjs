import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let radii=[];
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return (...a)=>{ if(k==='arc') radii.push(a[2]); }; },set:()=>true});
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:true,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:390,clientHeight:780,
 width:0,height:0,disabled:false,addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},blur(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:3,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={кадр:()=>frame,setInputViewport,state,cam,view,draw,updateView,setFov,fovShown,opt};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
// телефон: 390x780 CSS, dpr 3 -> холст 1170x2340
вид(390, 780, 3, { top: 140, bot: 185 }); P.cam.azimuthNorthDeg=0;P.cam.altitudeDeg=20;
P.cam.date=new Date(Date.UTC(2026,6,29,21,0));
function stars(){ radii=[]; P.draw();
  const r=radii.filter(x=>x<20).sort((a,b)=>a-b);   // отсечь заря/грунт/купол
  return {n:r.length, med:r[Math.floor(r.length/2)], max:r[r.length-1]}; }
console.log('РЕЖИМ КУПОЛА, телефон 390x780 при dpr 3\n');
console.log('  cam.fov   K      поле факт.  точек   медиана r   макс r');
for (const f of [190,150,90,45,20,10]){
  P.cam.fov=f; P.updateView();
  const s=stars();
  console.log(`  ${String(f).padStart(6)}  ${К().projection.K.toFixed(0).padStart(5)}  ${P.fovShown().toFixed(0).padStart(9)}°  ${String(s.n).padStart(6)}   ${s.med.toFixed(2).padStart(8)}  ${(s.max||0).toFixed(2).padStart(7)}`);
}
console.log('\nСВОБОДНЫЙ РЕЖИМ — там поле работает и точка обязана расти');
P.cam.dome=false;
console.log('  cam.fov   K      поле факт.  точек   медиана r   макс r');
for (const f of [180,90,45,20,10]){
  P.cam.fov=f; P.updateView();
  const s=stars();
  console.log(`  ${String(f).padStart(6)}  ${К().projection.K.toFixed(0).padStart(5)}  ${P.fovShown().toFixed(0).padStart(9)}°  ${String(s.n).padStart(6)}   ${s.med.toFixed(2).padStart(8)}  ${(s.max||0).toFixed(2).padStart(7)}`);
}
