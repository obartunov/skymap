import fs from 'fs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let fills=[];
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{};
  if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7});
  if(k==='fillStyle') return undefined;
  return (...a)=>{}; },
  set:(t,k,v)=>{ if(k==='fillStyle') fills.push(v); return true; }});
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1040,clientHeight:800,
 width:0,height:0,disabled:false,addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},closest(){return null},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={limitingMag,updateSky,STARS,PLANETS,planetPos,julianDay,draw,cam,view,opt,updateView};`;
new Function(src)();
const P=globalThis.__p;
P.view.w=2000;P.view.h=1400;P.cam.dome=true;P.cam.az=0;P.cam.alt=30;
console.log('Москва, вечер 29.07.2026. Ползунок на 5.0 (значение по умолчанию)\n');
console.log('  время UT  Солнце   предел неба  звёзд видно  планет  яркость фона');
for (const [hh,mm] of [[10,0],[16,0],[17,0],[17,45],[18,15],[18,45],[19,15],[20,0],[21,0],[23,0]]){
  P.cam.date=new Date(Date.UTC(2026,6,29,hh,mm));
  const before=P.opt.day; P.opt.day=true;
  P.updateView(); P.updateSky();
  const lim=P.view.mlim, a=P.view.sunAlt;
  let n=0; for(let i=0;i<P.STARS.n;i++) if(P.STARS.mag[i]<=lim) n++;
  const d=P.julianDay(P.cam.date)-2451543.5;
  let np=0; for(const pl of P.PLANETS) if(P.planetPos(pl,d).mag<=lim) np++;
  console.log(`  ${String(hh).padStart(2)}:${String(mm).padStart(2,'0')}    ${a>=0?'+':''}${a.toFixed(1).padStart(6)}°  ${(lim>90?'без огр.':lim.toFixed(2)).padStart(10)}  ${String(n).padStart(9)}  ${String(np).padStart(6)}   ${(P.view.level*100).toFixed(0).padStart(3)}%`);
  P.opt.day=before;
}
console.log('\nпереключатель «Дневное небо» в полдень:');
P.cam.date=new Date(Date.UTC(2026,6,29,10,0));
for (const on of [true,false]){
  P.opt.day=on; P.updateView(); P.updateSky();
  let n=0; for(let i=0;i<P.STARS.n;i++) if(P.STARS.mag[i]<=P.view.mlim) n++;
  console.log(`  ${on?'вкл ':'выкл'}: предел ${(P.view.mlim>90?'без огр.':P.view.mlim.toFixed(2)).padStart(9)}, звёзд ${String(n).padStart(4)}, фон ${(P.view.level*100).toFixed(0)}%`);
}
