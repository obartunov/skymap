/* Frame engine: test explicit inputs and ownership on assembled artifact. */
import assert from 'node:assert/strict';
import {P, slide} from './menu/lib/harness.mjs';
const vp={w:1000,h:700,topInset:0,botInset:0};
const instant=new Date('2026-07-29T21:06:00Z');
const mark=new Date('1026-07-29T21:06:00Z');
const other=new Date('0026-07-29T21:06:00Z');
const s={...P.state,time:{...P.state.time,instant,comparisonInstant:mark},camera:{...P.state.camera,mode:'map',altitudeDeg:90,fieldOfViewDeg:230},display:{...P.state.display,labelScale:0.8,layers:{...P.state.display.layers,cmp:true,stars:true}}};
let fails=0;
function check(name,fn){try{fn();console.log('PASS',name);}catch(e){fails++;console.log('FAIL',name,e.message);}}
check('comparison scene belongs to explicit input rather than UI mark',()=>{
 P.setCmpDate(null);const a=P.deriveFrame(s,vp);assert.ok(a.scene.compare.segments.length>0,'explicit historical mark ignored');
 P.setCmpDate(other);const b=P.deriveFrame(s,vp);assert.deepEqual(a.scene.compare,b.scene.compare);
 const c=P.deriveFrame({...s,time:{...s.time,comparisonInstant:other}},vp);
 assert.notDeepEqual(c.scene.compare,a.scene.compare,'different explicit mark not observable');
 const d=P.deriveFrame({...s,time:{...s.time,comparisonInstant:null}},vp);
 assert.equal(d.scene.compare.reason,'nothing-marked');
});
check('label metrics are owned by frame, not current UI setting',()=>{
 P.state.display.labelScale=0.8;const a=P.deriveFrame(s,vp);const size=a.xf.labelPx(30);
 P.state.display.labelScale=1.6;assert.equal(a.xf.labelPx(30),size);
 const b=P.deriveFrame(s,vp);assert.equal(b.xf.labelPx(30),size);
 const c=P.deriveFrame({...s,display:{...s.display,labelScale:1.6}},vp);assert.ok(c.xf.labelPx(30)>size);
});
check('published frame time does not alias caller Date',()=>{
 const d=new Date(instant);const a=P.deriveFrame({...s,time:{...s.time,instant:d}},vp);const t=+d;
 d.setUTCFullYear(2050);assert.equal(+a.time.instant,t);
 assert.equal(a.time.jd,2451545+a.time.yearsFromJ2000*365.25);
});
if(fails)process.exitCode=1;
