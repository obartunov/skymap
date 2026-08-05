import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let drawn=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width: t.length*(parseFloat(this._font)||12)*0.55}; }
  fillText(t,x,y){ drawn.push({t,x,y,f:parseFloat(this._font)||12}); }
  createRadialGradient(){ return {addColorStop(){}}; }
  drawImage(){}
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse","rect",
                 "fill","stroke","fillRect","clip","translate","rotate"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx();
const L={};
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:390,clientHeight:760,
 width:0,height:0,disabled:false,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},
 setAttribute(){},removeAttribute(){},getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main;
global.document={getElementById:id=> id==='sky'?cvs:(els[id]||=mkEl(id)),
  createElement:()=>mkEl('x'),body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
global.window={devicePixelRatio:3,DeviceOrientationEvent:null};
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={кадр:()=>frame,setInputViewport,state,draw,cam,view,opt,updateView,stats:()=>_labelStats,dbg:v=>{_labelDebug=v;}};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
/* V5c7: стенд читает КАДР, а не зеркало view */
const К = () => P.кадр();
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
P.dbg(true);
const ВИД = вид(390, 760, 3, { top: 140, bot: 185 }); P.cam.dome=true; P.cam.azimuthNorthDeg=31; P.cam.altitudeDeg=61;
console.log("по звёздному времени: сколько кандидатов и сколько выложено\n");
console.log("  UT     S       кандидатов  выложено  пересечений  обрезанных  планет/потоков");
for (const hh of [19,21,23,1,3]){
  P.cam.date=new Date(Date.UTC(2026,6,hh<10?30:29,hh,6));
  drawn=[]; P.draw();
  const st=P.stats();
  const pos=drawn.filter(d=>!/^[0-9]$|^[OBAFGKM]$/.test(d.t));
  let clash=0;
  for (let a=0;a<pos.length;a++) for (let b=a+1;b<pos.length;b++){
    const A=pos[a],B=pos[b];
    const aw=A.t.length*A.f*0.55, bw=B.t.length*B.f*0.55;
    if (Math.abs(A.x-B.x)<(aw+bw)/2 && Math.abs(A.y-B.y)<(A.f+B.f)*0.6) clash++;
  }
  const cut=pos.filter(d=>{const w=d.t.length*d.f*0.55; return d.x-w/2<-1||d.x+w/2>ВИД.w+1;}).length;
  const pl=st.placed.filter(t=>/Сатурн|Юпитер|Марс|Венера|Меркурий|Уран|Нептун|Аквариды|Каприкорниды|Персеиды/.test(t));
  console.log(`  ${String(hh).padStart(2)}:06  ${(((К().observerFrame.st%24)+24)%24).toFixed(2)}h   ${String(st.cand.length).padStart(8)}  ${String(st.placed.length).padStart(8)}  ${String(clash).padStart(11)}  ${String(cut).padStart(10)}   ${pl.join(", ")||"—"}`);
}
const st=P.stats();
const byPrio={};
for (const [t,pr] of st.cand){ const k=Math.floor(pr); (byPrio[k]||=[]).push(t); }
console.log("\nкандидаты по приоритетам:");
for (const k of Object.keys(byPrio).sort()){
  const kept=byPrio[k].filter(t=>st.placed.includes(t)).length;
  console.log(`  ${k}: всего ${String(byPrio[k].length).padStart(3)}, выложено ${String(kept).padStart(3)}   ${byPrio[k].slice(0,6).join(", ")}${byPrio[k].length>6?" …":""}`);
}
console.log("\nчто попало на экран в последнем кадре:");
console.log("  " + P.stats().placed.join(" | "));
{
  let worst=0;
  for (const hh of [19,21,23,1,3]){
    P.cam.date=new Date(Date.UTC(2026,6,hh<10?30:29,hh,6));
    drawn=[]; P.draw();
    const pos=drawn.filter(d=>!/^[0-9]$|^[OBAFGKM]$/.test(d.t));
    let c=0;
    for (let a=0;a<pos.length;a++) for (let b=a+1;b<pos.length;b++){
      const A=pos[a],B=pos[b];
      const aw=A.t.length*A.f*0.55, bw=B.t.length*B.f*0.55;
      if (Math.abs(A.x-B.x)<(aw+bw)/2 && Math.abs(A.y-B.y)<(A.f+B.f)*0.6) c++;
    }
    worst=Math.max(worst,c);
  }
  if (worst){ console.error(`ПРОВАЛ: подписи пересекаются, ${worst} случаев`); process.exit(1); }
  console.log("подписи: пересечений нет ни в одном из пяти моментов");
}
