/* These modules must be usable without the application's global state,
 * DOM, Canvas, or boot. Keep the smoke test in a fresh VM. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const names=['lib/sample.js','lib/civil_time.js','lib/event_search.js','lib/trail.js'];
const builder=read('build.py');
for(const file of names.concat('app/sky_frame.js')){
  assert.equal(builder.split('"'+file+'"').length-1,1,file+' must be assembled once');
}
const ctx=vm.createContext({});
vm.runInContext(names.map(read).join('\n')+`\n
  if (typeof state !== 'undefined' || typeof document !== 'undefined') throw Error('impure context');
  globalThis.P={searchTimeCrossing,findExtremum,utcDateMs,началоМестногоГода,createTrailEngine};`,ctx);
const P=ctx.P;
assert.equal(P.searchTimeCrossing({from:10,to:0,step:6,tolerance:0.0001,evaluate:t=>t-4}),4);
assert.equal(P.findExtremum({from:0,to:3,step:2,evaluate:x=>x,mode:'max'}).parameter,3);
assert.equal(P.utcDateMs(0,1,29),Date.parse('0000-02-29T00:00:00Z'));
assert.equal(P.началоМестногоГода({longitudeEastDeg:15},new Date('0042-07-01T00:00:00Z')),Date.parse('0041-12-31T23:00:00Z'));
const trail=P.createTrailEngine();trail.append([{id:'x',sky:{x:1}}]);trail.append([{id:'x',sky:{x:2}}]);
assert.equal(trail.snapshot().length,1);assert.equal(trail.snapshot()[0].sky.x,2);
const sn=read('app/supernovae.js');
assert.doesNotMatch(sn,/\b(?:latlab|renderNow|renderState|scheduleRender)\b/);
console.log('Engine isolation, one assembly slot, and supernovae ownership: PASS');
