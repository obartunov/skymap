/* Trace actual standalone calculation execution, not a timing benchmark.
 * Run node --expose-internals tools/architecture/science-api-trace.mjs
 * after python tools/skycraft/build-uranus.py. All top-level function declarations are wrapped;
 * indirect callback dispatch is observed through wrapped callees. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const acorn=createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
const moduleUrl=new URL('../../dist/skycraft-uranus.mjs',import.meta.url);
const src=fs.readFileSync(moduleUrl,'utf8');
const plain=await import(moduleUrl);
const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'module'});
const names=ast.body.filter(n=>n.type==='FunctionDeclaration').map(n=>n.id.name);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sky-api-trace-'));
try {
 const traceSource=src+`\nconst __stack=[],__edges=new Map();
function __wrap(n,f){return function(...args){const k=(__stack.at(-1)||'<consumer>')+' -> '+n;__edges.set(k,(__edges.get(k)||0)+1);__stack.push(n);try{return f.apply(this,args);}finally{__stack.pop();}};}
${names.map(n=>`${n}=__wrap(${JSON.stringify(n)},${n});`).join('\n')}
export function traceReport(){return Object.fromEntries([...__edges.entries()].sort());}
`;
 const f=path.join(tmp,'science-traced.mjs');fs.writeFileSync(f,traceSource);
 const trace=await import(pathToFileURL(f).href);
 const request=plain.uranusRequest(), input=JSON.stringify(request);
 const result=plain.runUranusExperiment(input);assert.deepEqual(trace.runUranusExperiment(input),result);
 const edges=trace.traceReport();assert.equal(edges['<consumer> -> runUranusExperiment'],1);assert.ok(Object.keys(edges).some(k=>k.endsWith(' -> planetPos')));assert.ok(Object.keys(edges).some(k=>k.endsWith(' -> stellarJ2000At')));
 assert.deepEqual(plain.runUranusExperiment(input),result);
 console.log(JSON.stringify({model:plain.scienceModel,experiment:request.experiment,wrappedFunctions:names.length,paths:Object.keys(edges).length,calls:Object.values(edges).reduce((a,b)=>a+b,0),edges,traceOnOffEqual:true},null,2));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
