/* Standalone ES module, actual catalog, round trip across independent processes.
 * No fake DOM in the science processes. Scope: v1 observations/values/crossings. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'skymap-science-'));
try {
 const mod=path.join(tmp,'science.mjs');
 const build=execFileSync('python3',[path.join(root,'tools/build-science.py'),mod],{encoding:'utf8'});
 const uri=pathToFileURL(mod).href;
 const {runScience,scienceModel,scienceSchema}=await import(uri);
 const request=(observer,instant,query)=>({schema:scienceSchema,model:scienceModel,observer,instant,query});
 const earth=(latitudeDeg,longitudeEastDeg)=>({body:'earth',latitudeDeg,longitudeEastDeg});
 const moscow=earth(55.75,37.6),south=earth(-90,0),kathmandu=earth(27.72,85.32),moon={body:'moon',latitudeDeg:15,longitudeEastDeg:22};
 const date='2026-08-12T23:00:00.000Z';
 const altitude=target=>({op:'altitude',target});
 const observe=target=>({op:'observe',target});
 const crossing=(value,threshold,direction='increasing',searchDirection='future')=>({op:'crossing',value,threshold,direction,search:{maxDays:1,stepSec:600,direction:searchDirection}});
 const cases=[request(moscow,date,observe('hr:2491')),request(kathmandu,'-002999-06-21T12:00:00.000Z',observe('hr:424')),
  request(south,'2100-01-15T12:00:00.000Z',crossing(altitude('body:sun'),-0.833)),request(moon,date,observe('body:sun')),
  request(moscow,date,observe('planet:mars')),request(moscow,date,observe('body:moon')),
  request(moscow,date,{op:'value',value:altitude('body:moon')}),request(moscow,date,crossing(altitude('body:sun'),-0.833)),
  request(moscow,date,crossing(altitude('body:sun'),-0.833,'decreasing','past')),
  request(moscow,date,{op:'value',value:{op:'angular-separation',a:'hr:2491',b:'body:moon'}}),
  request(moscow,date,{op:'value',value:{op:'hour-angle',target:'hr:2491'}}),
  request(moscow,'2026-03-19T00:00:00.000Z',{...crossing({op:'solar-longitude'},0),search:{maxDays:3,stepSec:3600,direction:'future'}}),
  request(earth(-33,151),date,observe('hr:2491'))];
 const child=`import fs from 'node:fs'; import {runScience} from ${JSON.stringify(uri)};
 if (['window','document','state','CanvasRenderingContext2D'].some(k=>k in globalThis)) throw Error('UI environment');
 const input=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(input.map(x=>runScience(JSON.stringify(x)))));`;
 const replay=input=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',child],{input:JSON.stringify(input),encoding:'utf8',maxBuffer:2**21}));
 const a=replay(cases);const order=[3,0,2,1,6,5,4,12,8,7,9,10,11,0,3];const b=replay(order.map(i=>cases[i]));
 for (const [j,i] of order.entries()) assert.deepEqual(b[j],a[i],`independent replay ${i}`);
 assert.deepEqual(a.map(x=>x.request),cases);
 assert.equal(a[2].result.status,'not-found-in-sampled-window');assert.equal(a[2].result.instant,null);
 assert.equal(a[5].result.horizontalGeometric.altDeg,a[6].result.value);
 for (const i of [7,8,11]) assert.equal(a[i].result.status,'found');
 assert.ok(Date.parse(a[7].result.instant)>Date.parse(date));assert.ok(Date.parse(a[8].result.instant)<Date.parse(date));
 assert.ok(Math.abs(a[7].result.value+0.833)<.005);
 assert.ok(Math.min(Math.abs(a[11].result.value),Math.abs(a[11].result.value-360))<.0001);
 assert.notEqual(a[0].result.horizontalGeometric.altDeg,a[12].result.horizontalGeometric.altDeg);
 assert.deepEqual(a[0].result.stellarJ2000,a[12].result.stellarJ2000);
 const changed=runScience(JSON.stringify({...cases[0],instant:'2027-08-12T23:00:00.000Z'}));assert.notDeepEqual(changed.result,a[0].result);
 // Caller may edit a result; the next response must not share any mutable values.
 const x=runScience(JSON.stringify(cases[0]));x.result.equatorialOfDate.raHours=999;x.provenance.sourcesSha256={};x.request.observer.latitudeDeg=1;
 assert.deepEqual(runScience(JSON.stringify(cases[0])),a[0]);
 const invalid=[{...cases[0],model:'sha256:wrong'},{...cases[0],schema:'unknown'},
  {...cases[0],instant:'2026-08-12T23:00:00Z'},{...cases[0],instant:'2026-02-30T00:00:00.000Z'},
  {...cases[0],observer:earth(91,0)},{...cases[0],observer:earth('10',0)},
  {...cases[0],observer:{...moscow,spin:'x'}},{...cases[0],query:observe('Sirius')},
  {...cases[0],query:observe('hr:9999')},{...cases[0],query:observe('hr:02491')},
  {...cases[0],query:{op:'value',value:{op:['altitude'],target:'hr:2491'}}},
  {...cases[3],query:observe('body:moon')},{...cases[3],query:{op:'value',value:{op:'solar-longitude'}}},
  {...cases[1],query:observe('planet:mars')},{...cases[0],query:{...cases[0].query,locale:'ru'}},
  {...cases[7],query:{...cases[7].query,search:{maxDays:400,stepSec:1,direction:'future'}}},
  {...cases[7],instant:'2200-12-31T23:59:59.000Z'},
  {...cases[7],query:{...cases[7].query,search:{maxDays:1,stepSec:0,direction:'future'}}}];
 for(const c of invalid) assert.throws(()=>runScience(JSON.stringify(c)),undefined,JSON.stringify(c));
 assert.throws(()=>runScience(cases[0]));assert.throws(()=>runScience('{'));
 // Check manifest against exact source bytes, then change one source in an isolated copy.
 const manifest=a[0].provenance.sourcesSha256;assert.ok(manifest['data/embedded.js']&&manifest['data/bsc.js']&&manifest['lib/stellar.js']);
 const {createHash}=await import('node:crypto');
 for (const [f,hash] of Object.entries(manifest)) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex'),hash,f);
 const variant=path.join(tmp,'variant');
 for (const f of Object.keys(manifest)) {const dst=path.join(variant,f);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(path.join(root,f),dst);}
 fs.appendFileSync(path.join(variant,'lib/stellar.js'),'\n// independent model-version negative control\n');
 const variantModule=path.join(tmp,'variant.mjs');execFileSync('python3',[path.join(variant,'tools/build-science.py'),variantModule]);
 const altModel=await import(pathToFileURL(variantModule).href);assert.notEqual(altModel.scienceModel,scienceModel);
 assert.throws(()=>altModel.runScience(JSON.stringify(cases[0])),/fingerprint mismatch/);
 assert.deepEqual(altModel.runScience(JSON.stringify({...cases[0],model:altModel.scienceModel})).result,a[0].result);

 // UI adapter shares the same calculation with the module. Load fake DOM ONLY here,
 // after independent children have finished; it modifies global URL.
 const {blocks}=await import('./menu/lib/fake-dom.mjs');
 const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
 const ui=new Function(src+`\nreturn (()=>{const t=Date.parse(${JSON.stringify(date)}),o=createEarthObserver(${JSON.stringify(moscow)});const ctx=createFindContext(o,resolveFindStar);return {matched:SEARCH_INDEX.filter(e=>e.kind==='звезда'&&e.starIndex!==undefined).length,ambiguous:NAMED_STARS.filter(s=>namedStarMatches().get(s).length>1).length,siriusHR:BSC.hr[searchMatch('Sirius')[0].starIndex],unknown:resolveFindStar('Andromeda Galaxy',new Date(t)),star:evalValueIn({op:'altitude',target:{kind:'star',name:'Sirius'}},t,ctx),moon:evalValueIn({op:'altitude',target:{kind:'body',name:'moon'}},t,ctx),mars:evalValueIn({op:'altitude',target:{kind:'planet',name:'Mars'}},t,ctx)};})()` )();
 assert.equal(ui.ambiguous,12);assert.equal(ui.siriusHR,2491);assert.equal(ui.unknown,null);assert.ok(ui.matched>=68);
 assert.equal(ui.star,a[0].result.horizontalGeometric.altDeg);
 assert.equal(ui.moon,a[5].result.horizontalGeometric.altDeg);
 assert.equal(ui.mars,a[4].result.horizontalGeometric.altDeg);
 console.log('PASS 13 requests, 15 reordered independent process replays, 20 rejection/invalid-input checks, output ownership, changed-source model control and 3 assembled UI comparisons');
 console.log(JSON.stringify({model:scienceModel,results:a.map(x=>x.result),ui}));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
