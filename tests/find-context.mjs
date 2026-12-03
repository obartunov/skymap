/* Regression tests for explicit observation context on the assembled product.
 * Analytic/geometry oracle does not call FIND. The independent solar altitude
 * formula uses the same ephemeris by design: this tests context, not ephemerides. */
import assert from 'node:assert/strict';
import { blocks } from './menu/lib/fake-dom.mjs';
let src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'')
  .replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
src+=`\nglobalThis.__ctxAudit={state,createEarthObserver,createMoonObserver,evalValue,findEvent,observableInstant,classifyEvent,дискиВМиг,гдеНаНебе,сутки,computeObserverFrame,horizontalIn,sunSeen,moonSeen,moonTopo,julianDay,lst,searchMatch,наблюдательПоказа,\n setProbe:(fn)=>{ЗНАЧЕНИЯ.contextProbe={eval:fn,period:null};},deleteProbe:()=>{delete ЗНАЧЕНИЯ.contextProbe;}};`;
new Function(src)();
const P=globalThis.__ctxAudit;
const A=P.createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
const B=P.createEarthObserver({latitudeDeg:-33,longitudeEastDeg:151});
const M=P.createMoonObserver({latitudeDeg:15,longitudeEastDeg:22});
const t=Date.parse('2026-06-21T12:00:00Z');
const sun={kind:'body',name:'sun'}, moon={kind:'body',name:'moon'};
const alt=target=>({op:'altitude',target});
const separation={op:'angular-separation',a:sun,b:moon};
const geo={...A,latitudeDeg:0,longitudeEastDeg:0,air:false,geocentric:true};
const close=(a,b,eps=1e-9)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=eps,`${a} != ${b} ±${eps}`);
function reset(){P.state.observer={...A};P.state.latlab.active=false;P.state.latlab.latitudeDeg=0;}
function physicalAlt(target,when,o){
  const date=new Date(when),jd=P.julianDay(date),f=P.computeObserverFrame(o,date);
  let q=target===sun?P.sunSeen(jd,o):P.moonSeen(jd,o);
  if(target===moon&&o.body==='earth'&&!o.geocentric)q=P.moonTopo(q,f);
  return P.horizontalIn(f,q.ra,q.dec,true).alt;
}
function analyticalSunAlt(when,o){const date=new Date(when),q=P.sunSeen(P.julianDay(date),o),r=Math.PI/180,h=(P.lst(date,-o.longitudeEastDeg)-q.ra)*15*r;return Math.asin(Math.sin(o.latitudeDeg*r)*Math.sin(q.dec*r)+Math.cos(o.latitudeDeg*r)*Math.cos(q.dec*r)*Math.cos(h))/r;}
let failed=0;
function check(label,f){reset();try{f();console.log('PASS',label);}catch(e){failed++;console.error('FAIL',label,e.message);}finally{P.deleteProbe();reset();}}
check('explicit Earth observer independent of active latitude experiment',()=>{
  P.state.latlab.active=true;P.state.latlab.latitudeDeg=70;
  close(P.evalValue(alt(sun),t,B),analyticalSunAlt(t,B));
  close(P.evalValue(alt(sun),t),analyticalSunAlt(t,P.наблюдательПоказа(P.state)));
});
check('daily cycle is independent of active latitude experiment',()=>{
  const b=P.сутки(B,new Date(t));P.state.latlab.active=true;P.state.latlab.latitudeDeg=70;
  const x=P.сутки(B,new Date(t));assert.deepEqual(x,b);assert.equal(x.kind,'normal');
});
check('explicit local Moon altitude uses same topocentric geometry as frame',()=>{
  close(P.evalValue(alt(moon),t,B),physicalAlt(moon,t,B));
  close(P.evalValue(alt(moon),t,A),physicalAlt(moon,t,A));
});
check('solar altitude from lunar observer uses displaced Sun',()=>{
  close(P.evalValue(alt(sun),t,M),physicalAlt(sun,t,M));
});
check('geocentric event is independent of latitude lab and lunar display',()=>{
  const spec={op:'minimum',value:separation,observer:'geocentric',search:{maxDays:45,stepSec:43200}};
  const from=new Date('2026-08-01T00:00:00Z');const x=P.findEvent(spec,from,A);assert.ok(x);
  P.state.observer=M;P.state.latlab.active=true;P.state.latlab.latitudeDeg=-70;
  const y=P.findEvent(spec,from,M);assert.equal(+y,+x);
});
check('explicit geocentric and local disc geometry do not mix',()=>{
  const a=P.дискиВМиг(sun,moon,t,A),g=P.дискиВМиг(sun,moon,t,geo);
  assert.ok(Math.abs(a.separationDeg-g.separationDeg)>0.01);
  P.state.latlab.active=true;P.state.latlab.latitudeDeg=-60;
  assert.deepEqual(P.дискиВМиг(sun,moon,t,geo),g);
  assert.deepEqual(P.дискиВМиг(sun,moon,t,A),a);
});
check('event body restriction uses the explicit observer',()=>{
  const spec={op:'now',observerBody:'earth'};
  assert.equal(P.findEvent(spec,t,M),null);P.state.observer=M;assert.equal(+P.findEvent(spec,t,A),t);
});
check('no state.observer writes, including temporary replacement',()=>{
  const original=P.state.observer;let reads=0,writes=0;
  Object.defineProperty(P.state,'observer',{configurable:true,get(){reads++;return original;},set(){writes++;throw Error('observer written');}});
  try{P.сутки(B,new Date(t));P.evalValue(alt(sun),t,B);P.findEvent({op:'now',observer:'geocentric'},t,B);assert.equal(reads,0);assert.equal(writes,0);}
  finally{Object.defineProperty(P.state,'observer',{configurable:true,enumerable:true,writable:true,value:original});}
});
check('explicit nested evaluation and exception do not leak context',()=>{
  const before=P.state.observer;const expected=analyticalSunAlt(t,B);
  P.setProbe((x,spec,ctx)=>{close(P.evalValue(alt(sun),t,B),expected);throw Error('intentional nested failure');});
  assert.throws(()=>P.findEvent({op:'crossing',value:{op:'contextProbe'},search:{maxDays:1}},t,A),/intentional nested failure/);
  assert.equal(P.state.observer,before);close(P.evalValue(alt(sun),t,A),analyticalSunAlt(t,A));
});
check('A B A order and observer value unchanged',()=>{
  const snapshot=JSON.stringify(A);const x=P.evalValue(alt(sun),t,A),y=P.evalValue(alt(sun),t,B),z=P.evalValue(alt(sun),t,A);
  assert.ok(Math.abs(x-y)>1);assert.equal(x,z);assert.equal(JSON.stringify(A),snapshot);
});
if(failed)process.exitCode=1;
