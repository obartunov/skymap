/* Same source of activity/radiant/placement for marks and drawing. The
 * recording Canvas checks numeric commands, not real browser pixels. */
import assert from 'node:assert/strict';
import {blocks,FakeCtx} from './menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const r=new Function('FakeCtx',src+`
state.observer=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
state.camera.mode='map';state.camera.altitudeDeg=90;state.camera.fieldOfViewDeg=180;
state.time.instant=new Date('2026-08-12T23:00:00Z');
Object.assign(state.display.layers,{met:true,nam:true});
setInputViewport({cssW:1200,cssH:850,dpr:1,topInset:0,botInset:0});rebuildFrame();
const A=frame,d=snapshotDisplay(state.display);
function commands(f,display){const ops=[];const c=new Proxy({}, {get(t,k){return (...args)=>ops.push([k,...args]);},set(t,k,v){ops.push([k,v]);return true;}});
  drawShowers(c,f,display);return ops;}
const before=deriveMeteorStreamMarks(A,d), first=commands(A,d);
state.time.instant=new Date('2026-02-15T23:00:00Z');
state.ui.lang='en';state.display.labelScale=1.6;
setInputViewport({cssW:600,cssH:425,dpr:3,topInset:0,botInset:0});rebuildFrame();
const after=deriveMeteorStreamMarks(A,d),second=commands(A,d);
const scene=A.scene.meteors;
return {before,after,first,second,scene,disabled:commands(A,{...d,layers:{...d.layers,met:false}}),noNames:deriveMeteorStreamMarks(A,{...d,layers:{...d.layers,nam:false}}),current:frame.scene.meteors};
`)(FakeCtx);
assert.equal(r.scene.length,3);assert.equal(r.current.length,0);
assert.deepEqual(r.before,r.after);assert.deepEqual(r.first,r.second);
assert.equal(r.first.filter(c=>c[0]==='stroke').length,8*r.scene.length);
assert.equal(r.scene[0].name.en,'Perseids');assert.equal(Math.round(r.scene[0].activity*100),97);
for(let i=0;i<r.scene.length;i++){assert.deepEqual(r.before[i].anchor,r.scene[i].screen);assert.equal(r.before[i].id,r.scene[i].id);}
assert.deepEqual(r.disabled,[]);assert.deepEqual(r.noNames,[]);
console.log('PASS owned meteor scene: same marks and Canvas commands after live time/DPR/lang change, layer gates and known Perseids fixture');
