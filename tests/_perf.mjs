import fs from 'fs';
const file = process.argv[2] || new URL('../dist/skymap.html', import.meta.url);
const h=fs.readFileSync(file,'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let ops={};
const bump=k=>ops[k]=(ops[k]||0)+1;
const ctx=new Proxy({},{get:(t,k)=>{
  if(k==='canvas')return{};
  if(k==='createRadialGradient'||k==='createLinearGradient') { bump('градиент'); return ()=>({addColorStop(){}}); }
  if(k==='measureText') return ()=>({width:10});
  if(k==='fill'||k==='fillRect'||k==='stroke'||k==='drawImage'||k==='arc'||k==='fillText') return (...a)=>bump(k);
  return ()=>{}; }, set:()=>true});
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1440,clientHeight:900,width:0,height:0,
 addEventListener(){},removeEventListener(){},setAttribute(){},getAttribute(){return null},getContext:()=>ctx,
 setPointerCapture(){},blur(){},closest(){return null},querySelectorAll(){return[]},getBoundingClientRect:()=>({left:0,top:0})};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.innerWidth=1440;global.innerHeight=900;global.setTimeout=()=>0;
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
global.window={devicePixelRatio:2,DeviceOrientationEvent:null};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
  .replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
src+=`\nglobalThis.__p={draw,cam,view,opt,updateView,updateSky};`;
new Function(src)();
const P=globalThis.__p;
P.view.w=2880;P.view.h=1800;P.cam.dome=true;P.cam.alt=90;P.cam.lat=55.75;P.cam.longiWest=-37.6;
P.cam.date=new Date(Date.UTC(2026,6,30,20,0));
P.updateView();P.updateSky();
ops={}; P.draw();
const tot=Object.values(ops).reduce((a,b)=>a+b,0);
console.log('операций за кадр (2880x1800, вечер, купол):');
for(const k of Object.keys(ops).sort((a,b)=>ops[b]-ops[a])) console.log('  '+k.padEnd(12), ops[k]);
console.log('  ИТОГО'.padEnd(14), tot);
// только звёзды
const was={...P.opt};
for (const k of ['grad','mw','met','bh','sn','cl','dso','nam','fig','bnd','lum','leg']) if(k in P.opt) P.opt[k]=false;
ops={}; P.draw(); const bare=Object.values(ops).reduce((a,b)=>a+b,0);
Object.assign(P.opt,was);
P.opt.grad=false; ops={}; P.draw(); const noGrad=Object.values(ops).reduce((a,b)=>a+b,0);
Object.assign(P.opt,was);
P.opt.mw=false; ops={}; P.draw(); const noMw=Object.values(ops).reduce((a,b)=>a+b,0);
Object.assign(P.opt,was);
console.log(`\nтолько звёзды: ${bare}   без зари: ${noGrad}   без Млечного Пути: ${noMw}`);
console.log(`доля зари: ${(100*(tot-noGrad)/tot).toFixed(0)}%   доля Млечного Пути: ${(100*(tot-noMw)/tot).toFixed(0)}%`);
