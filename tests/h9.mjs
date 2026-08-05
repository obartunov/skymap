import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const h=fs.readFileSync(new URL('../dist/skymap.html', import.meta.url),'utf8');
const blocks=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const ctx=new Proxy({},{get:(t,k)=>{ if(k==='canvas')return{}; if(k==='createRadialGradient') return ()=>({addColorStop(){}});
    if(k==='measureText') return t=>({width:String(t).length*7}); return ()=>{}; }});
function mkEl(id){return{id,dataset:{},style:{setProperty(){},removeProperty(){}},value:'',textContent:'',innerHTML:'',children:[],
 classList:{add(){},remove(){},toggle(){},contains(){return false}},clientWidth:1040,clientHeight:800,
 width:0,height:0,disabled:false,addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){},
 getAttribute(){return null},getContext:()=>ctx,setPointerCapture(){},closest(){return null}, appendChild(){},querySelectorAll(){return[]}};}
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
src+=`\nglobalThis.__p={setInputViewport,state,sunPos,moonPos,moonPhase,_brightLimbAngle,j2000ToCamera,ofDateToCamera,project,julianDay,updateView,cam,view};`;
globalThis.__зеркалоКанарейка = true;   // стенды: чтение/запись несуществующего поля зеркала — ошибка
new Function(src)();
const P=globalThis.__p;
const вид = видДляСтенда(P, (c, m) => { if (!c) throw new Error(m); });
const jd=(y,m,d,ut=0)=>{if(m<=2){y--;m+=12;}const a=Math.floor(y/100),b=2-a+Math.floor(a/4);
  return Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+b-1524.5+ut/24;};
console.log('светлый край обязан смотреть на Солнце (проверка по экранной геометрии)\n');
console.log('  дата     k      отклонение края от направления на Солнце');
let worst=0;
for (const [y,m,dd] of [[2026,7,1],[2026,7,4],[2026,7,7],[2026,7,10],[2026,7,16],
                        [2026,7,19],[2026,7,22],[2026,7,25],[2026,7,31],
                        [2026,2,11],[2026,11,3],[2027,5,20]]){
  for (const [az,alt] of [[0,20],[120,50],[250,5]]){
    const j=jd(y,m,dd,21);
    P.cam.date=new Date(Date.UTC(y,m-1,dd,21));
    P.cam.azimuthNorthDeg=az; P.cam.altitudeDeg=alt; P.cam.dome=true;
    вид(1040, 728, 2000/1040, { top: 112, bot: 148 }); P.updateView();
    const S=P.sunPos(j), M=P.moonPos(j), ph=P.moonPhase(S,M);
    const pm={x:0,y:0};
    P.project(P.ofDateToCamera(M.ra,M.dec),pm);
    const ang=P._brightLimbAngle({ofDateToCamera:P.ofDateToCamera, project:P.project}, M, ph.chi, pm);
    // шаг от Луны по большому кругу в сторону Солнца, затем на экран
    const R2=Math.PI/180, u=q=>[Math.cos(q.dec*R2)*Math.cos(q.ra*15*R2),
                                Math.cos(q.dec*R2)*Math.sin(q.ra*15*R2),
                                Math.sin(q.dec*R2)];
    const mv=u(M), sv=u(S), dot=mv[0]*sv[0]+mv[1]*sv[1]+mv[2]*sv[2];
    let t=[sv[0]-dot*mv[0], sv[1]-dot*mv[1], sv[2]-dot*mv[2]];
    const tn=Math.hypot(...t); t=t.map(x=>x/tn);
    const e=0.02*R2, pw=mv.map((x,i)=>x*Math.cos(e)+t[i]*Math.sin(e));
    const ra2=((Math.atan2(pw[1],pw[0])/R2/15)%24+24)%24, dec2=Math.asin(pw[2])/R2;
    const pt={x:0,y:0}; P.project(P.ofDateToCamera(ra2,dec2),pt);
    const toSun=Math.atan2(pt.y-pm.y, pt.x-pm.x);
    let d=((ang-toSun)*180/Math.PI+540)%360-180;
    worst=Math.max(worst,Math.abs(d));
    if (az===0) console.log(`  ${String(dd).padStart(2)}.${String(m).padStart(2,'0')}.${y}  k=${ph.k.toFixed(3)}   ${d>=0?'+':''}${d.toFixed(2)}°`);
  }
}
console.log(`\nхудшее отклонение по всем 36 сочетаниям даты и положения камеры: ${worst.toFixed(2)}°`);
if (worst > 1.0){ console.error("ПРОВАЛ: ориентация терминатора хуже 1°"); process.exit(1); }
