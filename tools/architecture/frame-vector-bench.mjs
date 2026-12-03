/* Compare actual kernels, identical source/configuration except patch. No
 * browser claims. Hot path: reuse one buffer; sum keeps output observable. */
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const base=process.argv[2];if(!base)throw Error('baseline commit required');
const files=['lib/civil_time.js','lib/astro.js','lib/geom.js','lib/precess.js'];
const load=old=>files.map(f=>old?execFileSync('git',['show',`${base}:${f}`],{encoding:'utf8'}):fs.readFileSync(f,'utf8')).join('\n');
const fixture=`
const obs=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
const f=Object.assign(deriveSkyContext(new Date('2026-07-29T21:06:00Z'),obs),{A11:1,A12:0,A21:0,A22:1,A23:0,A31:0,A32:0,A33:1,refract:false});
const p={x:0,y:0,z:0,alt:0,altView:0};
const ra=Float64Array.from({length:4096},(_,i)=>(i*0.381)%24),dec=Float64Array.from({length:4096},(_,i)=>(i*0.293)%180-90);
return (refract,n)=>{f.refract=refract;let sum=0;const start=performance.now();for(let i=0;i<n;i++){const v=_j2000ToCamera(ra[i%4096],dec[i%4096],f,p);sum+=v.x+v.altView;}return {ms:performance.now()-start,sum};};`;
const run={baseline:new Function('performance',load(true)+'\n'+fixture)(performance),candidate:new Function('performance',load(false)+'\n'+fixture)(performance)};
const N=200000,median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)],result={};
for(const refract of [false,true]){
 for(const f of Object.values(run))f(refract,N);
 const reps={baseline:[],candidate:[]};
 for(let i=0;i<7;i++)for(const k of i%2?['candidate','baseline']:['baseline','candidate'])reps[k].push(run[k](refract,N));
 if(new Set(Object.values(reps).flat().map(x=>x.sum)).size!==1)throw Error('numeric mismatch');
 const b=median(reps.baseline.map(x=>x.ms)),c=median(reps.candidate.map(x=>x.ms));result[refract?'refracted':'geometric']={baselineMs:b,candidateMs:c,ratio:c/b,deltaNsPerCall:(c-b)*1e6/N,reps};
}
console.log(JSON.stringify({node:process.version,baseline:execFileSync('git',['rev-parse',base],{encoding:'utf8'}).trim(),callsPerRun:N,result},null,2));
