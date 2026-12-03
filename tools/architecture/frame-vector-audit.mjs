/* Same actual assembled application, fake Canvas only. Run on a readable
 * build (baseline or candidate). --trace counts runtime callers and distinct
 * vector objects, never used for timing. Digest covers scene and Canvas calls,
 * not pixels. Compare traced and untraced output and baseline/candidate. */
import {createHash} from 'node:crypto';
import {blocks, FakeCtx} from '../../tests/menu/lib/fake-dom.mjs';
const tracing=process.argv.includes('--trace');
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const trace=Object.create(null);
const sets=new Map();
const track=(name,fn)=>function(...args){
 const result=fn.apply(this,args);
 // Kernel -> frame closure -> consumer; include indirect callers.
 const stack=new Error().stack.split('\n').slice(2,5).map(s=>s.trim().replace(/\s*\(.+$/,'').replace(/^at /,''));
 const key=name+' <- '+stack.join(' <- ');
 const a=trace[key]??(trace[key]={calls:0,uniqueOutputs:0});
 a.calls++;
 let set=sets.get(key);if(!set){set=new Set();sets.set(key,set);}
 set.add(result);a.uniqueOutputs=set.size;
 return result;
};
const ops=[];
const names=['arc','ellipse','moveTo','lineTo','fillText','strokeText','drawImage','fillRect','rect','translate','rotate','scale','setTransform','stroke','fill'];
for(const name of names){const old=FakeCtx.prototype[name];if(typeof old!=='function')continue;FakeCtx.prototype[name]=function(...args){ops.push([name,...(name==='drawImage'?args.slice(1):args).map(x=>typeof x==='object'?'[object]':x)]);return old.apply(this,args);};}
const fixture=`
if (track) {
 _j2000ToCamera=track('j2000',_j2000ToCamera);
 _ofDateToCamera=track('ofDate',_ofDateToCamera);
 _horizontalViewToCamera=track('horizontalView',_horizontalViewToCamera);
 _horizontalToCamera=track('horizontal',_horizontalToCamera);
 _cameraToHorizontal=track('cameraToHorizontal',_cameraToHorizontal);
}
setInputViewport({cssW:1000,cssH:700,dpr:1,topInset:0,botInset:0});
state.display.lighting='catalog'; state.display.magnitudeLimit=6.5;
Object.assign(state.display.layers,{stars:true,mw:true,bnd:true,fig:true,ecl:true,eq:true,nam:true,cmp:true,day:false});
state.time.comparisonInstant=new Date('1026-07-29T21:06:00Z');
const sites=[createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6}),createEarthObserver({latitudeDeg:-33,longitudeEastDeg:151}),createMoonObserver({latitudeDeg:15,longitudeEastDeg:22})];
const reports=[];
for(let i=0;i<sites.length;i++){
 state.observer=sites[i];state.time.instant=new Date('2026-07-29T21:06:00Z');
 state.camera.mode=i===1?'horizon':'map';state.camera.altitudeDeg=45;state.camera.fieldOfViewDeg=170;
 state.display.refraction=i!==1;
 ops.length=0;
 const p=draw();
 const choice=pickObjectAt(500,350,p);
 const anchor=опорнаяТочка();
 const f=p.frame;
 reports.push({site:i,sky:f.sky,scene:f.scene,choice,anchor,ops:ops.slice()});
}
return reports;`;
const results=new Function('track','ops',src+'\n'+fixture)(tracing?track:null,ops);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
console.log(JSON.stringify({digest:hash(results),sites:results.map(r=>({site:r.site,ops:r.ops.length,digest:hash(r)})),trace:tracing?trace:undefined},null,2));
