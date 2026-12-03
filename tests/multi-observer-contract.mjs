/* ARCH-AUDIT-7: exercise the assembled application through an explicit
 * multi-observer input matrix. Audit tool emits per-producer evidence; a
 * regression must be a nonzero exit, not merely a different digest. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const report=JSON.parse(execFileSync(process.execPath,[new URL('../tools/architecture/multi-observer-audit.mjs',import.meta.url).pathname],{encoding:'utf8'}));
assert.equal(report.cases.length,4);
for(const c of report.cases){
  assert.equal(c.counts.planets,7,c.name);assert.equal(c.counts.stars,32,c.name);
  assert.ok(c.counts.comet&&c.counts.marks>0,c.name);
  for(const k of ['value','moon','star'])assert.ok(Number.isFinite(c.science[k]),c.name+': '+k);
  assert.deepEqual(c.retainedDiff,[],c.name+' retained frame');
  assert.deepEqual(c.freshDiff,[],c.name+' explicit fresh frame');
}
assert.ok(report.cases[0].counts.meteor>=3);
assert.ok(report.cases[0].counts.trail>0);
assert.notEqual(report.cases[0].science.value,report.cases[1].science.value);
assert.equal(report.cases[2].science.ev,null,'polar-day negative control');
console.log('PASS four interleaved observers: physics, scene, marks, hit targets, retained and fresh frame, negative control');
