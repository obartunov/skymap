/* Focused regressions against the assembled HTML, including release.
 * A synthetic value exercises the numerical FIND adapter independently
 * of the astronomy; the real astronomy is covered by other suites. */
import assert from 'node:assert/strict';
import { blocks } from './menu/lib/fake-dom.mjs';
let src=(blocks[0]+"\n"+blocks[1]).replace(/^"use strict";/m,'')
  .replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
src += `\nglobalThis.__engineAudit={findCrossing,findExtremum,findCrossingInstant,createTrailEngine,
  setValue:(f,p=null)=>{ЗНАЧЕНИЯ.synthetic={eval:f,period:p};},
  state,cam,createEarthObserver,началоМестногоГода,область,аналеммаВыборки,узловыеДни};`;
new Function(src)();
const P=globalThis.__engineAudit;
let fail=0;
function check(name, f){try{f(); console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name, e.message);}}
const close=(v,w,eps=500)=>assert.ok(Math.abs(v-w)<=eps, `${v} != ${w} (+/-${eps})`);
const find=(from,dir,direction,maxDays=10/86400,stepSec=2)=>P.findCrossingInstant({op:'crossing',value:{op:'synthetic'},target:0,direction,search:{direction:dir,maxDays,stepSec}},from);
check('past search retains chronological increasing direction',()=>{P.setValue(t=>t-3000);const r=find(5000,'past','increasing');assert.ok(r);close(+r,3000);});
check('past search retains chronological decreasing direction',()=>{P.setValue(t=>3000-t);const r=find(5000,'past','decreasing');assert.ok(r);close(+r,3000);});
check('partial final step belongs to search window',()=>{P.setValue(t=>t-4500);const r=find(0,'future','increasing',5/86400,4);assert.ok(r);close(+r,4500);});
check('no crossing outside bounded search',()=>{P.setValue(t=>t-6000);assert.equal(find(0,'future','increasing',5/86400,4),null);});
check('periodic wrap is not a crossing of zero',()=>{P.setValue(t=>((179+t/1000)%360+360)%360,360);assert.equal(find(0,'future','either',5/86400,2),null);});
check('crossing exactly at right endpoint',()=>{P.setValue(t=>t-5000);const r=find(0,'future','increasing',5/86400,4);assert.ok(r);close(+r,5000);});
check('extremum considers non-aligned endpoint',()=>{const r=P.findExtremum({from:0,to:10,step:4,evaluate:x=>x<=8?x:-10*(x-8),mode:'min'});assert.equal(r.parameter,10);assert.equal(r.value,-20);});
check('invalid search parameters fail before evaluation',()=>{for(const f of [P.findCrossing,P.findExtremum])for(const args of [{from:3,to:2,step:1},{from:0,to:1,step:NaN},{from:0,to:1,step:Infinity}]){let calls=0;assert.throws(()=>f({...args,evaluate:()=>{calls++;return 1;}}));assert.equal(calls,0);}});
check('trail owns appended sample and nested values',()=>{const t=P.createTrailEngine(); const s={id:'sun:1',sky:{x:1,y:2,z:3},parameter:{value:4}};t.append([s]);s.sky.x=99;s.parameter.value=99;s.id='changed';const [stored]=t.snapshot();assert.equal(stored.id,'sun:1');assert.equal(stored.sky.x,1);assert.equal(stored.parameter.value,4);});
check('trail snapshot and restore do not share nested values',()=>{const t=P.createTrailEngine();const s={id:'sun:1',sky:{x:1},parameter:{value:2}};t.restore([s]);s.sky.x=9;const snap=t.snapshot();snap[0].parameter.value=9;assert.equal(t.snapshot()[0].sky.x,1);assert.equal(t.snapshot()[0].parameter.value,2);});
// Use ISO parsing as the independent calendar oracle, not Date.UTC(0..99).
const day=86400000;
const observer=(lon=0)=>P.createEarthObserver({latitudeDeg:20,longitudeEastDeg:lon});
check('local year begins in year 42, not 1942',()=>{
  const t=new Date('0042-06-01T12:00:00Z');
  assert.equal(P.началоМестногоГода(observer(15),t),Date.parse('0042-01-01T00:00:00Z')-3600000);
});
check('proleptic Gregorian year zero has 366 days',()=>{
  const r=P.область({kind:'local-year-days',atLocalMeanHour:12},{observer:observer(),instant:new Date('0000-06-01T00:00:00Z')},{});
  assert.equal(r.значения.length,366); assert.equal(r.значения[0],Date.parse('0000-01-01T12:00:00Z'));
});
check('year 99 ends at year 100',()=>{
  const r=P.область({kind:'local-year-days'},{observer:observer(),instant:new Date('0099-06-01T00:00:00Z')},{});
  assert.equal(r.значения.length,365); assert.equal(r.значения.at(-1)+day,Date.parse('0100-01-01T00:00:00Z'));
});
check('February of year zero includes leap day',()=>{
  const r=P.область({kind:'local-month-days'},{observer:observer(),instant:new Date('0000-02-15T00:00:00Z')},{});
  assert.equal(r.значения.length,29); assert.equal(r.значения.at(-1),Date.parse('0000-02-29T00:00:00Z'));
});
check('western analemma samples belong to displayed year',()=>{
  P.state.observer=observer(-75); P.state.time.displayOffsetMin=0; P.cam.date=new Date('2026-07-01T12:00:00Z');
  const s=P.аналеммаВыборки(); assert.equal(s.length,365);
  assert.equal(new Date(s[0].parameter-5*3600000).getUTCFullYear(),2026);
  assert.equal(new Date(s.at(-1).parameter-5*3600000).getUTCFullYear(),2026);
});
check('seasonal nodes belong to year 42',()=>{
  const ns=P.узловыеДни(42); assert.equal(ns.length,4);
  for(const n of ns)assert.equal(new Date(n).getUTCFullYear(),42);
});
if(fail)process.exitCode=1;
