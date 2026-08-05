import fs from 'fs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return ()=>{}; },set:()=>true});
const L={}, attrs={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:390,clientHeight:780,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(k,v){(attrs[id]||={})[k]=v;},getAttribute(k){return (attrs[id]||{})[k]??null},
 removeAttribute(k){delete (attrs[id]||{})[k];},
 getContext:()=>ctx,setPointerCapture(){},blur(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={};
global.document={getElementById:id=>(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),body:mkEl('b'),
  addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:3,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};
let narrow=false;
global.matchMedia=q=>({matches: q.includes("min-width:721px") ? !narrow : false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=els['panel'], B=els['menu'];
console.log('телефон (min-width:721px не выполняется):');
console.log('  панель скрыта:', P.hidden, ' aria-expanded:', B.getAttribute('aria-expanded'));
L['menu'].click();
console.log('  после нажатия  скрыта:', P.hidden, ' aria-expanded:', B.getAttribute('aria-expanded'));
L['menu'].click();
console.log('  ещё раз        скрыта:', P.hidden, ' aria-expanded:', B.getAttribute('aria-expanded'));
