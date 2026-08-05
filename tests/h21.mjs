import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return ()=>{}; },set:()=>true});
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1000,clientHeight:700,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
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
src+=`\nglobalThis.__p={setInputViewport,кадр:()=>frame,state,cam,view,updateView,setFov,j2000ToCamera,project,draw,setDome};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const D2R=Math.PI/180;
/* что за направление в середине холста: обратная стереографика по вертикали */
function centerDir(){
  P.updateView();
  /* середина холста — от размера кадра, а не от зеркала */
  const v=(К().projection.cy-P.кадр().viewport.height/2)/К().projection.K;
  return P.cam.altitudeDeg + 2*Math.atan(v)/D2R;
}
for (const [w,hh,lab] of [[2000,1400,'ноутбук 1000x700'],[1170,2340,'телефон 390x780']]){
  console.log(`\n${lab}`);
  вид(1000, hh/(w/1000), w/1000, { top: 112, bot: 148 }); P.cam.dome=true;P.cam.azimuthNorthDeg=31;P.cam.altitudeDeg=0;P.cam.fov=150;
  P.updateView();
  const a0=centerDir(), K0=К().projection.K;
  console.log(`  в куполе:    K=${K0.toFixed(0)}, высота в центре холста ${a0.toFixed(2)}°`);
  P.setDome(false, true);
  P.updateView();
  const a1=centerDir(), K1=К().projection.K;
  console.log(`  свободный:   K=${K1.toFixed(0)}, высота в центре холста ${a1.toFixed(2)}°, поле ${P.cam.fov.toFixed(0)}°`);
  console.log(`  сдвиг направления ${Math.abs(a1-a0).toFixed(3)}°, масштаб изменился в ${(K1/K0).toFixed(3)} раза`);
  // сам зум
  const before=К().projection.K;
  P.setFov(P.cam.fov/2); P.updateView();
  console.log(`  зум вдвое:   поле ${P.cam.fov.toFixed(0)}°, K ${before.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
}
