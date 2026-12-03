/* Real FIND engine without app/, state, DOM or Canvas. Optional dynamic
 * call graph: node --expose-internals tests/find-headless.mjs --trace
 * Trace all top-level functions loaded in this VM, plus indirect registry
 * dispatch, not a hand-picked list. No performance conclusions from tracing. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const files=['data/catalog.js','lib/civil_time.js','lib/sample.js','lib/event_search.js','lib/astro.js','lib/geom.js','lib/precess.js','lib/sunmoon.js','lib/planets.js','lib/find_engine.js','lib/daycycle.js'];
const sources=files.map(read);
const program=sources.join('\n');
const fixture=`
  (()=>{
    if (typeof state !== 'undefined' || typeof document !== 'undefined' || typeof window !== 'undefined') throw Error('UI present');
    const A=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
    const B=createEarthObserver({latitudeDeg:-33,longitudeEastDeg:151});
    const M=createMoonObserver({latitudeDeg:15,longitudeEastDeg:22});
    const site=createFindContext(A), remote=createFindContext(B), lunar=createFindContext(M);
    const starCtx=createFindContext(A,(name,d)=>name==='fixture' ? {ra:10,dec:20}:null);
    const sun={kind:'body',name:'sun'},moon={kind:'body',name:'moon'},star={kind:'star',name:'fixture'};
    const t=Date.parse('2026-06-21T12:00:00Z');
    const spec={op:'altitude',target:sun};
    const x=evalValueIn(spec,t,site),y=evalValueIn(spec,t,remote),z=evalValueIn(spec,t,site);
    const moonAlt=evalValueIn({op:'altitude',target:moon},t,remote);
    const lunarSun=evalValueIn(spec,t,lunar);
    const starAlt=evalValueIn({op:'altitude',target:star},t,starCtx);
    const hour=evalValueIn({op:'hour-angle',target:star},t,starCtx);
    const geo={op:'minimum',observer:'geocentric',value:{op:'angular-separation',a:sun,b:moon},search:{maxDays:45,stepSec:43200},accept:{op:'disc-overlap',front:'b',fromBody:'earth'}};
    const from=new Date('2026-08-01T00:00:00Z');
    const g1=findEventIn(geo,from,site),g2=findEventIn(geo,from,lunar);
    const local={...geo,observer:'local',accept:{op:'disc-overlap',front:'b'},classify:{op:'disc-coverage'}};
    const q=createFindContext(createEarthObserver({latitudeDeg:64.15,longitudeEastDeg:-21.94}));
    const e=findEventIn(local,from,q),kind=e&&classifyEventIn(local,e,q);
    const sunrise=findEventIn({op:'crossing',value:spec,target:SUN_RISE_ALT_DEG,direction:'increasing',search:{maxDays:1,stepSec:600}},t,remote);
    const day=сутки(B,new Date(t));
    const mars=evalValueIn({op:'ecliptic-longitude-rate',target:{kind:'planet',name:'Mars'}},t,site);
    const node=evalValueIn({op:'ecliptic-latitude',target:moon},t,site);
    const longitude=evalValueIn({op:'solar-longitude'},t,site);
    // Context owns input fields, including the lunar pole.
    const original=site.observer.latitudeDeg,pole=lunar.observer.pole.ra;
    A.latitudeDeg=0; M.pole={ra:0,dec:0};
    if (site.observer.latitudeDeg!==original || lunar.observer.pole.ra!==pole || !Object.isFrozen(lunar.observer.pole)) throw Error('context not a value');
    return {x,y,z,moonAlt,lunarSun,starAlt,hour,g1:+g1,g2:+g2,e:+e,kind,sunrise:+sunrise,day:day.daylightSeconds,mars,node,longitude};
  })()`;
function lab(instrument=''){
  const context=vm.createContext({});
  vm.runInContext(program+'\n'+instrument,context,{filename:'headless-sources.js'});
  const value=JSON.parse(JSON.stringify(vm.runInContext(fixture,context,{filename:'headless-fixture.js'})));
  return {context,value};
}
const plain=lab();
const r=plain.value;
assert.equal(r.x,r.z);assert.ok(Math.abs(r.x-r.y)>10);assert.equal(r.g1,r.g2);
assert.ok(r.g1>0&&r.sunrise>t0()&&r.e>0);assert.ok(['partial','annular','total'].includes(r.kind));
assert.ok(r.day>8*3600&&r.day<12*3600);
for(const k of ['moonAlt','lunarSun','starAlt','hour','mars','node','longitude'])assert.ok(Number.isFinite(r[k]),k);
function t0(){return Date.parse('2026-06-21T12:00:00Z');}
console.log('PASS headless actual engine, Earth/Moon/geo, crossing/minimum/accept/classify, star resolver and value ownership');
console.log(JSON.stringify(r));
if(process.argv.includes('--trace')){
  const require=createRequire(import.meta.url);
  const acorn=require('internal/deps/acorn/acorn/dist/acorn');
  const vertices=sources.flatMap((s,i)=>acorn.parse(s,{ecmaVersion:'latest',locations:true}).body.filter(n=>n.type==='FunctionDeclaration').map(n=>({name:n.id.name,file:files[i],line:n.loc.start.line})));
  const instrument=`
    const traceStack=[], traceEdges=new Map();
    function wrapTrace(name, f){return function(...args){
      const parent=traceStack.at(-1)||'<fixture>', edge=parent+' -> '+name;
      traceEdges.set(edge,(traceEdges.get(edge)||0)+1);traceStack.push(name);
      try{return f.apply(this,args);}finally{traceStack.pop();}
    };}
    ${vertices.map(({name})=>`${name}=wrapTrace(${JSON.stringify(name)},${name});`).join('\n')}
    for(const [k,v] of Object.entries(ЗНАЧЕНИЯ))v.eval=wrapTrace('value:'+k,v.eval);
    for(const [k,v] of Object.entries(ПРИЁМКА))ПРИЁМКА[k]=wrapTrace('accept:'+k,v);
    for(const [k,v] of Object.entries(ВИДЫ))ВИДЫ[k]=wrapTrace('classify:'+k,v);
    globalThis.traceResult=()=>Object.fromEntries(traceEdges);
  `;
  const traced=lab(instrument);
  assert.deepEqual(traced.value,r);
  const edges=vm.runInContext('traceResult()',traced.context);
  const used=new Set(Object.keys(edges).flatMap(k=>k.split(' -> ')));
  console.log(JSON.stringify({instrumented:vertices.length,observedVertices:used.size,observedEdges:Object.keys(edges).length,vertices:vertices.filter(v=>used.has(v.name)),edges},null,2));
}
