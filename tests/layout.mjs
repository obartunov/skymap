import fs from 'fs';
const html=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let strokes=[], texts=[], path=[];
class FakeCtx {
  constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
  get fillStyle(){return this._f} set fillStyle(v){this._f=v}
  get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
  get font(){return this._font} set font(v){this._font=v}
  measureText(t){ return {width:String(t).length*7}; }
  createRadialGradient(){ return {addColorStop(){}}; }
  moveTo(x,y){ path.push(['M',x,y]); } lineTo(x,y){ path.push(['L',x,y]); }
  arc(x,y,r){ path.push(['A',x,y,r]); }
  stroke(){ strokes.push({style:this._s,path:[...path]}); path=[]; }
  fill(){ path=[]; } beginPath(){ path=[]; }
  fillText(t,x,y){ texts.push({t,x,y}); }
}
FakeCtx.prototype.strokeText=function(){};
for (const m of ["save","restore","closePath","ellipse","rect","fillRect","clip","translate","rotate","drawImage"])
  FakeCtx.prototype[m]=function(){};
const main=new FakeCtx(); const L={};
let cssW=390, cssH=760;
function mkEl(id){return{id,dataset:{},style:{width:'',height:'',setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],hidden:false,disabled:false,
 classList:{add(){},remove(){},toggle(){},contains(){return false}},
 get clientWidth(){ return parseInt(this.style.width)||0 },
 get clientHeight(){ return parseInt(this.style.height)||0 },
 width:0,height:0,addEventListener(ev,f){(L[id]||={})[ev]=f;},removeEventListener(){},setAttribute(){},
 getAttribute(){return null},getContext:()=>new FakeCtx(),setPointerCapture(){},blur(){},
 getBoundingClientRect:()=>({left:0,top:0}),closest(){return null},querySelectorAll(){return[]}};}
const els={}; const cvs=mkEl('sky'); cvs.getContext=()=>main; els['sky']=cvs;
global.document={getElementById:id=>id==='sky'?cvs:(els[id]||=mkEl(id)),createElement:()=>mkEl('x'),
  body:mkEl('b'),addEventListener(){},querySelectorAll:()=>[]};
let DPR=3;
/* Ключевое: стенд задаёт размер ОКНА, как это делает браузер, а холст
   получает его сам. Прежний стенд подменял clientWidth напрямую и потому
   не мог поймать поломку в самом получении размера. */
global.window={get devicePixelRatio(){return DPR}, DeviceOrientationEvent:null,
  visualViewport:null, ResizeObserver:null,
  get innerWidth(){return cssW}, get innerHeight(){return cssH}};
Object.defineProperty(global,"devicePixelRatio",{get:()=>DPR,configurable:true});
Object.defineProperty(global,"innerWidth",{get:()=>cssW,configurable:true});
Object.defineProperty(global,"innerHeight",{get:()=>cssH,configurable:true});
Object.defineProperty(global,"navigator",{value:{geolocation:null},configurable:true});
Object.defineProperty(global,"isSecureContext",{value:true,configurable:true});
global.addEventListener=()=>{};global.removeEventListener=()=>{};global.matchMedia=()=>({matches:false});
global.atob=s=>Buffer.from(s,'base64').toString('binary');
global.TextDecoder=(await import('util')).TextDecoder;
global.setTimeout=()=>0;global.clearTimeout=()=>{};
global.requestAnimationFrame=()=>0;global.cancelAnimationFrame=()=>{};
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA');
src+=`\nglobalThis.__p={draw,cam,view,opt,updateView,resize,almucantar};`;
new Function(src)();
const P=globalThis.__p;
P.cam.date=new Date(Date.UTC(2026,6,29,21,6)); P.cam.az=31; P.cam.dome=true;

let fails=0;
function must(c,m){ if(!c){ console.log("  ПРОВАЛ "+m); fails++; } }
function setScreen(w,h,dpr){ cssW=w; cssH=h; DPR=dpr; P.resize(); }

console.log("вписывание купола: горизонт обязан быть виден, ширина заполнена\n");
console.log("  экран                 холст       h°   K     купол по X       горизонт   запас снизу");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"],[430,930,3,"большой телефон"],
                             [815,200,3,"лист браузера"],[900,150,2,"очень низкий"]]){
  setScreen(w,h,dpr);
  for (const alt of [0,30,61,90]){
    P.cam.alt=alt; P.updateView();
    const g=P.almucantar(0);
    const hy = g.line ? P.view.cy-P.view.K*g.v : P.view.cy + P.view.K*Math.tan(alt*Math.PI/360);
    const x0=P.view.cx-P.view.K, x1=P.view.cx+P.view.K;
    const gap=P.view.h-hy;
    if (alt===0 || alt===61)
      console.log(`  ${lab.padEnd(18)} ${String(P.view.w).padStart(4)}x${String(P.view.h).padStart(4)}  ${String(alt).padStart(3)}  ${P.view.K.toFixed(0).padStart(5)}  ${x0.toFixed(0).padStart(6)}..${x1.toFixed(0).padStart(6)}   ${hy.toFixed(0).padStart(6)}   ${gap.toFixed(0).padStart(6)}`);
    // горизонт обязан быть в кадре и выше нижних органов
    must(hy > 0 && hy < P.view.h - P.view.botInset*0.5,
         `${lab} ${alt}°: горизонт на ${hy.toFixed(0)} при холсте ${P.view.h} и запасе ${P.view.botInset}`);
    // и обязан рисоваться
    strokes=[];texts=[]; P.draw();
    must(strokes.some(s=>s.style==="rgba(200,212,220,.55)"), `${lab} ${alt}°: линия горизонта не нарисована`);
    must(texts.some(t=>/^(С|В|Ю|З|СВ|СЗ|ЮВ|ЮЗ)$/.test(t.t)), `${lab} ${alt}°: нет меток сторон света`);
    // в ландшафте ширина обязана быть заполнена
    if (P.view.w >= P.view.h)
      must(x0 <= 1 && x1 >= P.view.w-1, `${lab} ${alt}°: полоса по бокам, купол ${x0.toFixed(0)}..${x1.toFixed(0)} из ${P.view.w}`);
  }
}
console.log("\nнаклон не сжимает картину: K не убывает, зенит прибит");
for (const [w,h,dpr,lab] of [[390,760,3,"телефон портрет"],[760,390,3,"телефон ландшафт"],
                             [1000,700,2,"ноутбук"]]){
  setScreen(w,h,dpr);
  P.cam.alt=0; P.updateView();
  const K0=P.view.K, zen0=P.view.cy - P.view.K*Math.tan(Math.PI/4);
  let prevK=K0, maxZoom=0;
  for (let alt=0; alt<=90; alt+=5){
    P.cam.alt=alt; P.updateView();
    const t=Math.tan(alt*Math.PI/360), tz=Math.tan((90-alt)*Math.PI/360);
    const zen=P.view.cy - P.view.K*tz;
    // поднял голову — картинка не сжалась
    must(P.view.K >= prevK-0.5 || alt>45,
         `${lab}: K упал ${prevK.toFixed(0)} -> ${P.view.K.toFixed(0)} при ${alt}°`);
    // зенит стоит на месте при любом наклоне
    must(Math.abs(zen-zen0) < 1, `${lab} ${alt}°: зенит уехал ${zen0.toFixed(0)} -> ${zen.toFixed(0)}`);
    // горизонт по-прежнему прибит
    must(Math.abs((P.view.cy + P.view.K*t) - (P.view.h-P.view.botInset)) < 1,
         `${lab} ${alt}°: горизонт сошёл со строки`);
    maxZoom=Math.max(maxZoom, P.view.K/K0); prevK=P.view.K;
  }
  // зум наклона: ровно 1 на краях, максимум 1/(2·tan 22.5°) ≈ 1.207 на 45°
  P.cam.alt=90; P.updateView();
  must(Math.abs(P.view.K-K0) < 0.5, `${lab}: в зените K ${P.view.K.toFixed(0)} != K0 ${K0.toFixed(0)}`);
  must(Math.abs(maxZoom-1.2071) < 0.01, `${lab}: максимум зума ${maxZoom.toFixed(3)}, а не 1.207`);
  console.log(`  ${lab.padEnd(18)} K0 ${K0.toFixed(0)}, максимум зума x${maxZoom.toFixed(3)} на 45°`);
}

console.log("\nхолст обязан следовать за размером окна:");
for (const [w,h,dpr] of [[390,760,3],[760,390,3],[1000,700,2]]){
  setScreen(w,h,dpr);
  const okW = P.view.w === Math.round(w*Math.min(dpr,2.5));
  const okH = P.view.h === Math.round(h*Math.min(dpr,2.5));
  console.log(`  окно ${w}x${h} dpr ${dpr} -> холст ${P.view.w}x${P.view.h}  ${okW&&okH?"ok":"ПРОВАЛ"}`);
  must(okW && okH, `холст не следует за окном ${w}x${h}`);
  must(P.view.cssW===w && P.view.cssH===h, `cssW/cssH ${P.view.cssW}x${P.view.cssH}`);
}

console.log("\nповорот экрана: портрет -> ландшафт -> портрет");
setScreen(390,760,3); P.cam.alt=30; P.updateView(); const a=P.view.K;
setScreen(760,390,3); P.updateView(); const b=P.view.K;
setScreen(390,760,3); P.updateView(); const c=P.view.K;
console.log(`  K: ${a.toFixed(0)} -> ${b.toFixed(0)} -> ${c.toFixed(0)}`);
must(Math.abs(a-c)<1, "после возврата в портрет масштаб не восстановился");
must(Math.abs(a-b)>1, "поворот не изменил вписывание вовсе");
console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : "\nитог: все проверки прошли");
process.exit(fails?1:0);
