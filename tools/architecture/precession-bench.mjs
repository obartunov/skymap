/* Comparable source-level microbenchmarks: same Node process, actual baseline
 * and working-tree functions, isolated VMs. Not a browser/frame benchmark.
 * Baseline commit (required), e.g. node ... 47b48b7. */
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const baseline=process.argv[2];if(!baseline)throw Error('baseline commit required');
const files=['lib/civil_time.js','lib/astro.js','lib/geom.js','lib/precess.js'];
const load=(old)=>files.map(f=>old?execFileSync('git',['show',`${baseline}:${f}`],{encoding:'utf8'}):fs.readFileSync(f,'utf8')).join('\n');
const body=`
 const N=10000,base=Date.parse('2026-06-22T00:00:00Z');
 const dates={same:[new Date(base)],minute:Array.from({length:4096},(_,i)=>new Date(base+i*60000)),far:[new Date(base),new Date(base+365*86400000)]};
 const o=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
 function bench(k,n){const d=dates[k];let sum=0;const start=performance.now();for(let i=0;i<n;i++){const a=deriveSkyContext(d[i%d.length],o);sum+=a.prec[1];}return {ms:performance.now()-start,sum};}
`;
const contexts=Object.fromEntries(['baseline','candidate'].map(k=>{const c=vm.createContext({performance});vm.runInContext(load(k==='baseline')+'\n'+body,c);return [k,c];}));
const all={};const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
for(const k of ['same','minute','far']){
 const runs={baseline:[],candidate:[]};
 for(const c of Object.values(contexts))vm.runInContext(`bench('${k}',N)`,c);
 for(let j=0;j<5;j++)for(const label of j%2?['candidate','baseline']:['baseline','candidate'])runs[label].push(vm.runInContext(`bench('${k}',N)`,contexts[label]));
 const b=median(runs.baseline.map(x=>x.ms)),c=median(runs.candidate.map(x=>x.ms));all[k]={baselineMs:b,candidateMs:c,deltaNsPerCall:(c-b)*100,ratio:c/b,runs};
}
console.log(JSON.stringify({node:process.version,baseline:execFileSync('git',['rev-parse',baseline],{encoding:'utf8'}).trim(),callsPerRun:10000,workloads:all},null,2));
