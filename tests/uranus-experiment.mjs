/* Scoped historical experiment, independent replay and presentation adapter.
 * No browser, fake DOM used only after scientific checks. */
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm';
import {fileURLToPath,pathToFileURL} from 'node:url'; import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url)), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'skycraft-uranus-'));
try {
 const mod=path.join(tmp,'uranus.mjs');execFileSync('python3',[path.join(root,'tools/skycraft/build-uranus.py'),mod]);
 const uri=pathToFileURL(mod).href,{uranusRequest,runUranusExperiment,runScience,scienceSchema,scienceModel}=await import(uri);
 const request=uranusRequest(), input=JSON.stringify(request), result=runUranusExperiment(input), target=result.targetId;
 assert.equal(result.frames.length,9);assert.equal(result.objects.length,12);assert.equal(result.objects.filter(p=>p.source==='planet:uranus').length,1);assert.equal(result.objects.find(p=>p.id===target).source,'planet:uranus');assert.deepEqual(result.request,request);
 const child=`import fs from 'node:fs';import {runUranusExperiment} from ${JSON.stringify(uri)};if(['window','document','CanvasRenderingContext2D','state'].some(k=>k in globalThis))throw Error('UI dependency');console.log(JSON.stringify(runUranusExperiment(fs.readFileSync(0,'utf8'))));`;
 const replay=()=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',child],{input,encoding:'utf8'}));assert.deepEqual(replay(),result);assert.deepEqual(replay(),result);
 const get=(f,id=target)=>f.points.find(p=>p.id===id);
 for(const f of result.frames){assert.equal(f.points.length,12);assert.equal(new Set(f.points.map(p=>p.id)).size,12);assert.deepEqual(f.points.map(p=>p.id),result.frames[0].points.map(p=>p.id));assert.ok(f.targetTruth.altDeg>0);assert.ok(f.targetTruth.meanDiameterArcsec>3&&f.targetTruth.meanDiameterArcsec<4);for(const p of f.points){assert.ok(Math.hypot(p.xArcmin,p.yArcmin)<211);assert.ok(Number.isFinite(p.displacementArcmin));assert.ok(!('source' in p)&&!('kind' in p));if(p.id!==target)assert.ok(p.displacementArcmin<0.01);}}
 assert.ok(get(result.frames[1]).displacementArcmin>2.8);assert.ok(Math.abs(get(result.frames.at(-1)).displacementArcmin-50.28622)<.0001);
 const oracle=JSON.parse(fs.readFileSync(path.join(root,'docs/research/evidence/uranus/oracle.json')));
 assert.equal(oracle.rows.length,9);for(let i=0;i<9;i++){const f=result.frames[i],ref=oracle.rows[i];assert.equal(f.instant,ref.instant);assert.ok(Math.abs(get(f).displacementArcmin-ref.oracleDisplacementArcmin)<oracle.budget.relativeDisplacementArcmin);}
 assert.ok(oracle.widePositionPass&&oracle.displacementPass&&!oracle.eyepiecePositionPass);
 // The production historical guard remains in force; no blanket relaxation.
 assert.throws(()=>runScience(JSON.stringify({schema:scienceSchema,model:scienceModel,observer:request.observer,instant:request.instants[0],query:{op:'observe',target:'planet:uranus'}})),/1800/);
 for(const r of [{...request,model:'other'},{...request,experiment:'other'},{...request,instants:[...request.instants].reverse()},{...request,field:{...request.field,radiusDeg:1}},{...request,observer:{...request.observer,latitudeDeg:0}},{...request,extra:1}])assert.throws(()=>runUranusExperiment(JSON.stringify(r)),/scoped/);
 const owned=runUranusExperiment(input);owned.frames[0].points[0].xArcmin=999;owned.request.field.radiusDeg=1;assert.deepEqual(runUranusExperiment(input),result);
 // Interleave with normal science request to exercise the shared cache.
 runScience(JSON.stringify({schema:scienceSchema,model:scienceModel,observer:request.observer,instant:'2026-03-13T22:40:00.000Z',query:{op:'observe',target:'hr:2491'}}));assert.deepEqual(runUranusExperiment(input),result);
 const html=path.join(tmp,'uranus.html');execFileSync('python3',[path.join(root,'tools/skycraft/uranus-view.py'),html],{input:JSON.stringify(result)});
 const source=fs.readFileSync(html,'utf8'),payload=source.match(/<script type="application\/json" id="data">([^]*?)<\/script>/)[1], script=source.match(/<script>\n([^]*?)<\/script>/)[1];assert.equal(JSON.parse(payload).frames.length,9);assert.ok(!/<script[^>]+src=/.test(source));
 // Exercise the real inline JS with a minimal DOM contract. No claim about
 // rendering, accessibility, touch behavior or actual browser policy.
 class Element {constructor(){this.children=[];this.handlers={};this.value='';this.textContent='';this.checked=false;this.hidden=false;this.disabled=false;this.attrs={};} append(...nodes){this.children.push(...nodes);} replaceChildren(...nodes){this.children=nodes;} setAttribute(k,v){this.attrs[k]=v;} addEventListener(k,f){this.handlers[k]=f;} fire(k){this.handlers[k]?.({});}}
 const nodes=Object.fromEntries([...source.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));nodes.data.textContent=payload;nodes.answer.hidden=true;
 vm.runInNewContext(script,{document:{getElementById:k=>nodes[k],createElement:()=>new Element(),createElementNS:()=>new Element()}});
 assert.equal(nodes.objects.children.length,12);assert.equal(nodes.date.children.length,9);assert.ok(nodes.check.disabled&&nodes.answer.hidden);
 nodes.next.fire('click');nodes.compare.checked=true;nodes.compare.fire('change');assert.equal(nodes.reference.children.length,12);nodes.choice.value=target;nodes.choice.fire('change');assert.match(nodes.measure.textContent,/2\.94/);nodes.check.fire('click');assert.match(nodes.feedback.textContent,/Верно/);assert.ok(nodes.answer.hidden);nodes.reveal.fire('click');assert.equal(nodes.answer.hidden,false);assert.equal(nodes.powers.children.length,3);assert.match(nodes.disk.textContent,/3\.69/);
 console.log('PASS scoped nine-night experiment: independent process replay, fixed field, 11 stars vs moving target, oracle displacement, production date guard, 6 negative controls, output ownership/cache interleave, UI adapter (mock DOM)');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
