/* I2: exact Julian-day key and per-context ownership. ERFA published
 * validation vector: v2.0.1 src/t_erfa_c.c t_ltp (epj=1666.666).
 * Same model, separate published implementation; not a physical sky oracle.
 * Run on either assembled artifact, not a substitute implementation. */
import assert from 'node:assert/strict';
import {blocks} from './menu/lib/fake-dom.mjs';
let src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
src+='\nglobalThis.__audit={deriveSkyContext,deriveFrame,computePrecession,precMatrix,julianDay,createEarthObserver,horizontalIn,state,trace:()=>{let n=0;const orig=precMatrix;precMatrix=function(...a){n++;return orig(...a);};return {calls:()=>n,stop:()=>{precMatrix=orig;}};}};';
new Function(src)();
const P=globalThis.__audit,A=P.createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6}),B=P.createEarthObserver({latitudeDeg:-33,longitudeEastDeg:151});
const T=Date.parse('2026-06-22T00:00:00Z'),day=86400000;
let failed=0;function check(name,fn){try{fn();console.log('PASS',name);}catch(e){failed++;console.log('FAIL',name,e.message);}}
const at=(t,o=A)=>P.deriveSkyContext(new Date(t),o);
const exact=t=>P.precMatrix(P.julianDay(new Date(t)));
check('interleaved epochs, both directions, fractional day',()=>{
 for(const delta of [-day,-day/2,-1,1,day/2,day]){
  at(T-20*day);at(T+delta,B);const a=at(T);at(T+20*day);const b=at(T);
  assert.deepEqual(a.prec,exact(T));assert.deepEqual(a.prec,b.prec);
  assert.equal(a.precJd,b.precJd);assert.deepEqual(P.horizontalIn(a,10,20,false),P.horizontalIn(b,10,20,false));
 }
});
check('caller mutation cannot corrupt another context',()=>{
 at(T-20*day);const a=at(T);const b=at(T,B);const expected=exact(T);
 try{a.prec[0]=0;}catch(e){if(!(e instanceof TypeError))throw e;}
 assert.deepEqual(b.prec,expected);assert.deepEqual(at(T).prec,expected);
});
check('old context survives new epoch',()=>{
 at(T-20*day);const a=at(T);const expected=Array.from(a.prec);
 at(T+2000*day,B);assert.deepEqual(a.prec,expected);
});
check('published ERFA eraLtp matrix at Julian epoch 1666.666',()=>{
 const jd=2451545+(1666.666-2000)*365.25;
 const expected=[0.9967044141159213819,0.7437801893193210840e-1,0.3237624409345603401e-1,-0.7437802731819618167e-1,0.9972293894454533070,-0.1205768842723593346e-2,-0.3237622482766575399e-1,-0.1206286039697609008e-2,0.9994750246704010914];
 const actual=P.precMatrix(jd);const err=Math.max(...actual.map((x,i)=>Math.abs(x-expected[i])));console.log('ERFA max matrix delta',err);assert.ok(err<=1e-14);
});
check('cache hit/miss via observed precMatrix calls',()=>{
 at(T-20*day);const tr=P.trace();try{const a=at(T);at(T,B);const b=at(T+day/2);at(T+day/2,B);const c=at(T);assert.equal(tr.calls(),3);assert.deepEqual(a.prec,c.prec);assert.deepEqual(b.prec,exact(T+day/2));console.log('observed cache misses',3);}finally{tr.stop();}
 assert.deepEqual(at(T).prec,exact(T));
});
check('frame and headless science agree at the requested epoch',()=>{
 const s={...P.state,observer:A,time:{...P.state.time,instant:new Date(T)}};
 const vp={w:800,h:600,topInset:0,botInset:0};at(T-20*day);at(T-day/2,B);
 const f=P.deriveFrame(s,vp);assert.deepEqual(f.precession.prec,exact(T));
 at(T+20*day,B);const g=P.deriveFrame(s,vp);assert.deepEqual(f.precession.prec,g.precession.prec);
 const h=at(T);assert.deepEqual(f.flat.prec,h.prec);
});
if(failed)process.exitCode=1;
