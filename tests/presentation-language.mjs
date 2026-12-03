import assert from 'node:assert/strict';
import {blocks, FakeCtx} from './menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const result=new Function('FakeCtx',src+`
setInputViewport({cssW:1200,cssH:850,dpr:1,topInset:0,botInset:0});
state.time.instant=new Date('2026-07-29T21:06:00Z');
state.ui.lang='ru';state.display.labelScale=.8;state.display.lighting='catalog';
Object.assign(state.display.layers,{nam:true,figNam:true,ecl:true,apex:true,mer:true,met:false,sun:true,moon:true,pl:true,cl:true,dso:true,holes:true,sn:true,stars:true});
rebuildFrame();
const A=frame, display=snapshotDisplay(state.display), opts={fastPlay:false};
const snapshot=f=>({ecliptic:эклиптическиеТочки(f),horizon:deriveHorizonMarks(f,display),apex:deriveApexMarks(f,display),marks:collectLabelMarks(f,display,opts),figures:deriveFigureScene(FIGS,f)});
const before=snapshot(A);
const vp={w:1200,h:850,cssW:1200,cssH:850,topInset:0,botInset:0};
const E=deriveFrame({...state,ui:{...state.ui,lang:'en'}},vp);
state.ui.lang='en';rebuildFrame();
const after=snapshot(A), english=snapshot(frame);
const geometry=f=>f.scene.figures.map(({name,...rest})=>rest);
const sameLanguageSky=JSON.stringify(A.sky)===JSON.stringify(frame.sky);
const sameFigureGeometry=JSON.stringify(geometry(A))===JSON.stringify(geometry(frame));
state.display.labelScale=1.6;setInputViewport({cssW:600,cssH:425,dpr:3,topInset:0,botInset:0});rebuildFrame();
const later=snapshot(A);
// Actual publication, then detect any remeasurement in picker. Use the same
// already-published scene, not a reconstruction of current UI.
state.ui.lang='ru';state.display.labelScale=.8;setInputViewport({cssW:1200,cssH:850,dpr:1,topInset:0,botInset:0});
let measureCalls=0;
const old=rawCtx.measureText;
rawCtx.measureText=function(t){measureCalls++;return old.call(this,t);};
_bound.delete('measureText');
const P=draw(), publicationMeasures=measureCalls;measureCalls=0;
const picks=[];
for(const f of P.frame.scene.figures.filter(f=>f.glyph!=='hidden')){
 for(const dx of [0,5,12,24])picks.push(pickObjectAt(f.screen.x+dx,f.screen.y,{...P,labelBoxes:[]}));
}
rawCtx.measureText=old;_bound.delete('measureText');
return {before,after,english,later,explicitFigure:E.scene.figures.find(f=>f.id==='figure:Большая Медведица'),sameLanguageSky,sameFigureGeometry,publicationMeasures,measureCalls,figurePicks:picks.filter(p=>p&&p.kind==='созвездие').length,pickCount:picks.length,expectedFont:A.xf.labelPx(15)};
`)(FakeCtx);
let failed=0;const check=(n,f)=>{try{f();console.log('PASS',n)}catch(e){failed++;console.log('FAIL',n,e.message.slice(0,200))}};
const {before,after,english,later}=result;
check('explicit frame locale independent of live UI',()=>{assert.equal(result.explicitFigure?.name,'Ursa Major')});
check('retained figure scene locale',()=>assert.deepEqual(before.figures,after.figures));
check('retained ecliptic locale',()=>assert.deepEqual(before.ecliptic,after.ecliptic));
check('retained horizon locale',()=>{assert.ok(before.horizon.length);assert.deepEqual(before.horizon,after.horizon)});
check('retained mark translation',()=>{assert.ok(before.marks.length>5);assert.deepEqual(before.marks,after.marks)});
check('retained mark fonts after UI scale/DPR change',()=>assert.deepEqual(before.marks.map(m=>[m.id,m.font]),later.marks.map(m=>[m.id,m.font])));
check('fresh locale changes presentation, not figure identity or sky',()=>{assert.ok(result.sameLanguageSky&&result.sameFigureGeometry);assert.notDeepEqual(before.ecliptic,english.ecliptic);assert.equal(before.figures.find(f=>f.id==='figure:Большая Медведица').name,'Большая Медведица');assert.equal(english.figures.find(f=>f.id==='figure:Большая Медведица').name,'Ursa Major')});
check('picker uses published measurements',()=>{assert.ok(result.pickCount>0&&result.figurePicks>0&&result.publicationMeasures>0,JSON.stringify({picks:result.pickCount,figurePicks:result.figurePicks}));assert.equal(result.measureCalls,0)});
console.log('counts',JSON.stringify({marks:before.marks.length,horizon:before.horizon.length,apex:before.apex.length,picks:result.pickCount,figurePicks:result.figurePicks,measureCalls:result.measureCalls}));
process.exitCode=failed?1:0;
