/* ARCH-AUDIT-7: actual calculation sources in an isolated VM. No state.js,
 * no app boot, no document/window/Canvas. sky_bright.js is still mixed
 * science/presentation source; this is a feasibility test, not a package API.
 * Star resolver receives explicit coordinates (not the UI search index). */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const files=['data/catalog.js','data/comets.js','lib/civil_time.js','lib/sample.js','lib/event_search.js','lib/astro.js','lib/geom.js','lib/precess.js','lib/sunmoon.js','lib/planets.js','lib/find_engine.js','lib/daycycle.js','app/sky_bright.js'];
const src=files.map(f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8')).join('\n');
const v=vm.createContext({});
vm.runInContext(src,v,{filename:'science-sources.js'});
const r=JSON.parse(JSON.stringify(vm.runInContext(`(()=>{
 if(typeof state!=='undefined'||typeof window!=='undefined'||typeof document!=='undefined'||typeof ctx!=='undefined')throw Error('UI present');
 const cases=[
 ['Moscow',createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6}),'2026-08-12T23:00:00Z'],
 ['Kathmandu-3000-BCE',createEarthObserver({latitudeDeg:27.72,longitudeEastDeg:85.32}),'-002999-06-21T12:00:00Z'],
 ['South-Pole',createEarthObserver({latitudeDeg:-90,longitudeEastDeg:0}),'2100-01-15T12:00:00Z'],
 ['Moon',createMoonObserver({latitudeDeg:15,longitudeEastDeg:22}),'2026-08-12T23:00:00Z']];
 const vp={w:1200,h:850,cssW:1200,cssH:850,topInset:0,botInset:0};
 const input=cases.map(([name,observer,instant])=>({name,observer,time:{instant:new Date(instant)},camera:{mode:'map',azimuthNorthDeg:180,altitudeDeg:90,fieldOfViewDeg:180,zoom:1},display:{labelScale:.8,starProfile:'learning',refraction:true,magnitudeLimit:6.5,layers:{day:false,comets:true},comet:{id:'1P',apparition:'1986',diagnostic:true}}}));
 const sun={kind:'body',name:'sun'},moon={kind:'body',name:'moon'};
 function capture(s){
   const f=deriveFrameGeometry(s,vp),jd=f.time.jd;
   const context=createFindContext(s.observer,(n,d)=>n==='fixture'?j2000ToOfDate(6.7525,-16.716,julianDay(d)):null);
   const t=+s.time.instant;
   const value=evalValueIn({op:'altitude',target:sun},t,context);
   const moonAlt=evalValueIn({op:'altitude',target:moon},t,context);
   const star=evalValueIn({op:'altitude',target:{kind:'star',name:'fixture'}},t,context);
   const event=findEventIn({op:'crossing',value:{op:'altitude',target:sun},target:SUN_RISE_ALT_DEG,direction:'increasing',search:{maxDays:1,stepSec:3600}},t,context);
   return {name:s.name,jd,sky:f.sky,comet:f.comet,precession:f.precession,geometric:{value,moonAlt,star,event:event===null?null:+event},coordinates:f.xf.horizontalJ2000(6.7525,-16.716)};
 }
 const original=input.map(capture), repeated=[];
 for(const i of [3,0,2,1,3,1,2,0]) repeated.push({i,value:capture(input[i])});
 return {original,repeated};
})()`,v,{filename:'science-fixture.js'})));
assert.equal(r.original.length,4);
for(const {i,value} of r.repeated) assert.deepEqual(value,r.original[i]);
for(const x of r.original){assert.ok(x.comet&&x.sky.planets.length===7,x.name);for(const n of [x.geometric.value,x.geometric.moonAlt,x.geometric.star,x.coordinates.x,x.coordinates.y,x.coordinates.z])assert.ok(Number.isFinite(n),x.name);}
assert.notEqual(r.original[0].geometric.value,r.original[3].geometric.value);
assert.equal(r.original[2].geometric.event,null);
console.log('PASS headless science/frame geometry in four contexts, eight permuted repeats; no app state, DOM, Canvas or window');
console.log(JSON.stringify(r.original.map(x=>({name:x.name,jd:x.jd,geometric:x.geometric,coordinates:x.coordinates,planets:x.sky.planets.length,comet:x.comet.id}))));
