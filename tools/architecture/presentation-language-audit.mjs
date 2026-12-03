/* Actual assembled app, fake Canvas. Compare normal vs traced execution,
 * and baseline vs candidate fresh scene/picker digests. Not a pixel or
 * performance test. Measures calls to the bound raw Canvas method. */
import {createHash} from 'node:crypto';
import {blocks, FakeCtx} from '../../tests/menu/lib/fake-dom.mjs';
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const tracing=process.argv.includes('--trace'), edges={};
function wrap(name,fn){return function(...args){
  const caller=(new Error().stack.split('\n')[2]||'').trim().replace(/\s*\(.+$/,'');
  const key=name+' <- '+caller;
  edges[key]=(edges[key]||0)+1;
  return fn.apply(this,args);
};}
const fixture=`
if(track){
 tr=track('tr',tr);normalizeMark=track('normalizeMark',normalizeMark);
 deriveFrame=track('deriveFrame',deriveFrame);deriveFigureScene=track('deriveFigureScene',deriveFigureScene);
 if(typeof deriveFrameGeometry==='function')deriveFrameGeometry=track('deriveFrameGeometry',deriveFrameGeometry);
 collectLabelMarks=track('collectLabelMarks',collectLabelMarks);deriveFigureObjectTargets=track('deriveFigureObjectTargets',deriveFigureObjectTargets);
 if(typeof buildFigureHitTargets==='function')buildFigureHitTargets=track('buildFigureHitTargets',buildFigureHitTargets);
 pickObjectAt=track('pickObjectAt',pickObjectAt);
}
let measures=0;
const old=rawCtx.measureText;rawCtx.measureText=function(t){measures++;return old.call(this,t);};_bound.delete('measureText');
const records=[];
for(const lang of ['ru','en'])for(const dpr of [1,2]){
  state.ui.lang=lang;setInputViewport({cssW:1200,cssH:850,dpr,topInset:0,botInset:0});
  state.time.instant=new Date('2026-07-29T21:06:00Z');state.display.labelScale=.8;state.display.lighting='catalog';
  Object.assign(state.display.layers,{nam:true,figNam:true,ecl:true,apex:true,mer:true,met:false,sun:true,moon:true,pl:true,cl:true,dso:true,bh:true,sn:true,stars:true});
  measures=0;const P=draw(),drawMeasures=measures;measures=0;
  const picks=[];
  for(const f of P.frame.scene.figures.filter(f=>f.glyph!=='hidden')){
    for(const dx of [0,5,12,24]){
      picks.push(pickObjectAt(f.screen.x+dx*dpr,f.screen.y,P));
      picks.push(pickObjectAt(f.screen.x+dx*dpr,f.screen.y,{...P,labelBoxes:[]}));
    }
  }
  records.push({lang,dpr,drawMeasures,pickMeasures:measures,picks,scene:P.frame.scene,sky:P.frame.sky,labelBoxes:P.labelBoxes});
}
rawCtx.measureText=old;_bound.delete('measureText');return records;
`;
const records=new Function('track',src+'\n'+fixture)(tracing?wrap:null);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
console.log(JSON.stringify({scenes:records.map(({drawMeasures,pickMeasures,...r})=>({lang:r.lang,dpr:r.dpr,drawMeasures,pickMeasures,picks:r.picks.length,figurePicks:r.picks.filter(p=>p?.kind==='созвездие').length,digest:hash(r)})),trace:tracing?edges:undefined},null,2));
