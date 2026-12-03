/* Ownership at the public frame boundary, no changes to astronomical math. */
import assert from 'node:assert/strict';
import {P} from './menu/lib/harness.mjs';
const vp={w:1000,h:700,topInset:0,botInset:0};
const earth=P.createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
const moon=P.createMoonObserver({latitudeDeg:15,longitudeEastDeg:22});
const instant=new Date('2026-07-29T21:06:00Z');
const make=(observer,refraction,date=instant)=>P.deriveFrame({...P.state,observer,time:{...P.state.time,instant:date},display:{...P.state.display,refraction}},vp);
const A=make(earth,true), B=make(moon,false,new Date('1200-01-01T00:00:00Z'));
let fails=0;
const check=(name,fn)=>{try{fn();console.log('PASS',name);}catch(e){fails++;console.log('FAIL',name,e.message);}};
for(const method of ['j2000ToCamera','ofDateToCamera']){
 check(method+' retains value across calls on same and other frame',()=>{
  const a=A.xf[method](10,20), saved={...a};
  const b=B.xf[method](6,-30), c=A.xf[method](4,50);
  assert.notEqual(a,b);assert.notEqual(a,c);assert.deepEqual(a,saved);
  assert.deepEqual(A.xf[method](10,20),saved);
 });
 check(method+' supports independent caller-owned buffers',()=>{
  const a={x:0,y:0,z:0,alt:0,altView:0},b={...a};
  assert.equal(A.xf[method](10,20,a),a);const saved={...a};
  assert.equal(B.xf[method](6,-30,b),b);assert.deepEqual(a,saved);
  assert.deepEqual(A.xf[method](10,20),saved);assert.deepEqual(B.xf[method](6,-30),b);
  a.x=12345;assert.deepEqual(A.xf[method](10,20),saved);
  assert.equal(A.xf[method](1,2,a),a);assert.deepEqual(a,A.xf[method](1,2));
 });
 check(method+' geometric altitude matches horizontal science with or without refraction',()=>{
  const h=method==='j2000ToCamera'?'horizontalJ2000':'horizontalOfDate';
  for(const f of [A,B,make(earth,false)])for(const [ra,dec] of [[0,0],[10,20],[23.99,-89.9],[12,89.9]]){
   const v=f.xf[method](ra,dec), g=f.xf[h](ra,dec);
   assert.equal(v.alt,g.z);assert.ok(Math.abs(Math.hypot(v.x,v.y,v.z)-1)<1e-12);
   if(!f.flat.refract)assert.equal(v.alt,v.altView);
  }
 });
}
check('horizontal rotations support in-place output and round-trip',()=>{
 for(const f of [A,B]){
  const g={x:0.6,y:0,z:0.8};const expected=f.xf.horizontalToCamera(g,{});
  const v={...g};assert.equal(f.xf.horizontalToCamera(v,v),v);assert.deepEqual(v,expected);
  const expectedBack=f.xf.cameraToHorizontal(expected,{});
  assert.equal(f.xf.cameraToHorizontal(v,v),v);assert.deepEqual(v,expectedBack);
  for(const k of ['x','y','z'])assert.ok(Math.abs(v[k]-g[k])<1e-12);
 }
});
check('apparent horizontal transform supports input/output aliasing',()=>{
 const g={x:0,y:Math.cos(0.01),z:Math.sin(0.01)};
 for(const f of [A,B]){
  const expected=f.xf.horizontalViewToCamera(g,{}),v={...g};
  assert.equal(f.xf.horizontalViewToCamera(v,v),v);assert.deepEqual(v,expected);
  assert.ok(Math.abs(Math.hypot(v.x,v.y,v.z)-1)<1e-12);
 }
});
check('legacy global wrapper returns owned values too',()=>{
 const a=P.j2000ToCamera(10,20),saved={...a};
 assert.notEqual(a,P.j2000ToCamera(6,-30));assert.deepEqual(a,saved);
});
if(fails)process.exitCode=1;
