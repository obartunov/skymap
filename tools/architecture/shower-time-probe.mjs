import {blocks} from '../../tests/menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const r=new Function(src+`
state.observer=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
setInputViewport({cssW:1200,cssH:850,dpr:1,topInset:0,botInset:0});
state.camera.mode='map';state.camera.altitudeDeg=90;state.camera.fieldOfViewDeg=180;
Object.assign(state.display.layers,{met:true,nam:true});
const display=snapshotDisplay(state.display);
const date=new Date('2026-08-12T23:00:00Z');state.time.instant=date;rebuildFrame();
const A=frame,before=deriveMeteorStreamMarks(A,display);
state.time.instant=new Date('2026-02-15T23:00:00Z');rebuildFrame();
const after=deriveMeteorStreamMarks(A,display);
return {frameTime:A.time.instant.toISOString(),liveTime:state.time.instant.toISOString(),before:before.map(m=>({id:m.id,text:m.text,anchor:m.anchor})),after:after.map(m=>({id:m.id,text:m.text,anchor:m.anchor})),same:JSON.stringify(before)===JSON.stringify(after)};
`)();
console.log(JSON.stringify(r,null,2));
if(!r.before.length)throw Error('fixture has no visible showers');
