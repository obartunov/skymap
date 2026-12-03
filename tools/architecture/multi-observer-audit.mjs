/* Explicit input closure probe on actual assembled code; no real browser.
 * Separate pure headless science test below. --trace instruments real producer
 * calls (including transitive discoveries in this fixture). */
import {createHash} from 'node:crypto';
import {blocks,FakeCtx} from '../../tests/menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const edges={}; const tracing=process.argv.includes('--trace');
const track=(n,f)=>function(...args){const p=(new Error().stack.split('\n')[2]||'').trim().replace(/\s*\(.+$/,'');const k=n+' <- '+p;edges[k]=(edges[k]||0)+1;return f.apply(this,args);};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fixture=`
if(track){
  ${['deriveFrame','deriveFrameGeometry','computeSkyState','deriveSkyContext','derivePlanetSky','derivePlanetScene','deriveLuminaryScene','deriveCometScene','deriveFigureScene','deriveCompareScene','deriveDsoScene','deriveClusterScene','deriveHoleScene','deriveSupernovaScene','deriveMeteorStreamMarks','activeShowers','showerRadiant','solarLon','имяНеба','tr','collectLabelMarks','buildHitTargets','deriveSolarSystemTrailSamples','drawStarsLayer','drawCometLayer','drawShowers','objectInfo','evalValueIn','findEventIn','resolveFindStar'].map(n=>`${n}=track('${n}',${n});`).join('\n')}
}
const cases=[
 ['Moscow',createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6}),'2026-08-12T23:00:00Z','ru'],
 ['Kathmandu-3000-BCE',createEarthObserver({latitudeDeg:27.72,longitudeEastDeg:85.32}),'-002999-06-21T12:00:00Z','en'],
 ['South-Pole',createEarthObserver({latitudeDeg:-90,longitudeEastDeg:0}),'2100-01-15T12:00:00Z','ru'],
 ['Moon',createMoonObserver({latitudeDeg:15,longitudeEastDeg:22}),'2026-08-12T23:00:00Z','en']
];
const vp={w:1200,h:850,cssW:1200,cssH:850,topInset:0,botInset:0};
const input=cases.map(([id,observer,instant,lang])=>({...state,observer,time:{...state.time,instant:new Date(instant),comparisonInstant:new Date('1026-08-12T23:00:00Z')},ui:{lang},camera:{...state.camera,mode:'map',altitudeDeg:90,fieldOfViewDeg:180},display:{...state.display,lighting:'catalog',magnitudeLimit:6.5,labelScale:.8,starProfile:'learning',refraction:true,comet:{id:'1P',apparition:'1986',diagnostic:true},layers:{...state.display.layers,met:true,nam:true,bh:true,sn:true,cl:true,dso:true,figNam:true,cmp:true,trail:true,day:false,comets:true},trail:{selected:false,bodies:{sun:true,moon:true,mars:true}}}}));
function disturb(i){const s=input[i];state.observer=s.observer;state.time.instant=new Date(+s.time.instant);state.ui.lang=s.ui.lang;state.display.labelScale=i%2?1.6:.8;state.display.starProfile=i%2?'eye':'learning';setInputViewport({cssW:i%2?600:1200,cssH:i%2?425:850,dpr:i%2?3:1,topInset:0,botInset:0});rebuildFrame();}
function snapshot(f,s){const d={...s.display,layers:{...s.display.layers}};const marks=collectLabelMarks(f,d,{fastPlay:false});const scene=f.scene;
 const c=createFindContext(s.observer,resolveFindStar);const instant=+s.time.instant;
 const value=evalValueIn({op:'altitude',target:{kind:'body',name:'sun'}},instant,c);
 const moon=evalValueIn({op:'altitude',target:{kind:'body',name:'moon'}},instant,c);
 const star=evalValueIn({op:'altitude',target:{kind:'star',name:'Sirius'}},instant,c);
 const ev=findEventIn({op:'crossing',value:{op:'altitude',target:{kind:'body',name:'sun'}},target:SUN_RISE_ALT_DEG,direction:'increasing',search:{maxDays:1,stepSec:3600}},instant,c);
 const trail=deriveSolarSystemTrailSamples(f,scene,d);
 const points=Array.from({length:32},(_,i)=>f.xf.j2000ToCamera(starRAAt(i,f.time.yearsFromJ2000),starDecAt(i,f.time.yearsFromJ2000)));
 return {sky:f.sky,comet:f.comet,coordinates:points,event:{value,moon,star,ev:ev===null?null:+ev},...scene,marks,meteorMarks:deriveMeteorStreamMarks(f,d),targets:buildHitTargets(f,d),trail};
}
const first=[],retained=[],fresh=[];
for(let i=0;i<4;i++){disturb(i);const f=deriveFrame(input[i],vp);first.push({frame:f,snapshot:snapshot(f,input[i])});}
for(const i of [3,0,2,1]){disturb((i+1)%4);retained[i]=snapshot(first[i].frame,input[i]);fresh[i]=snapshot(deriveFrame(input[i],vp),input[i]);}
return {cases:cases.map((x,i)=>({name:x[0],before:first[i].snapshot,retained:retained[i],fresh:fresh[i]}))};`;
const r=new Function('track',src+'\n'+fixture)(tracing?track:null);
const report=r.cases.map(({name,before,retained,fresh})=>({name,retainedDiff:Object.keys(before).filter(k=>digest(before[k])!==digest(retained[k])),freshDiff:Object.keys(before).filter(k=>digest(before[k])!==digest(fresh[k])),counts:{marks:before.marks.length,meteor:before.meteorMarks.length,trail:before.trail.length,planets:before.planets.length,comet:!!before.comet,stars:before.coordinates.length},science:before.event,digests:Object.fromEntries(Object.keys(before).map(k=>[k,digest(before[k])]))}));
console.log(JSON.stringify({cases:report,trace:tracing?edges:undefined},null,2));
