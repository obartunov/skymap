/* Trace actual standalone calculation execution, not a timing benchmark.
 * Run node --expose-internals tools/architecture/science-api-trace.mjs
 * after make science. All top-level function declarations are wrapped;
 * indirect callback dispatch is observed through wrapped callees. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const acorn=createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
const moduleUrl=new URL('../../dist/skymap-science.mjs',import.meta.url);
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
 const earth=(latitudeDeg,longitudeEastDeg)=>({body:'earth',latitudeDeg,longitudeEastDeg});
 const d='2026-08-12T23:00:00.000Z';
 const request=(observer,instant,query)=>({schema:plain.scienceSchema,model:plain.scienceModel,observer,instant,query});
 const A=earth(55.75,37.6),B=earth(27.72,85.32),C=earth(-90,0),M={body:'moon',latitudeDeg:15,longitudeEastDeg:22};
 const cases=[request(A,d,{op:'observe',target:'hr:2491'}),request(B,'-002999-06-21T12:00:00.000Z',{op:'observe',target:'hr:424'}),request(C,'2100-01-15T12:00:00.000Z',{op:'crossing',value:{op:'altitude',target:'body:sun'},threshold:-.833,direction:'increasing',search:{maxDays:1,stepSec:600,direction:'future'}}),request(M,d,{op:'observe',target:'body:sun'}),request(A,d,{op:'observe',target:'planet:mars'}),request(A,d,{op:'observe',target:'body:moon'}),request(A,d,{op:'value',value:{op:'angular-separation',a:'hr:2491',b:'body:moon'}}),request(A,d,{op:'crossing',value:{op:'altitude',target:'body:sun'},threshold:-.833,direction:'increasing',search:{maxDays:1,stepSec:600,direction:'future'}})];
 const output=cases.map(x=>plain.runScience(JSON.stringify(x)));
 assert.deepEqual(cases.map(x=>trace.runScience(JSON.stringify(x))),output);
 const edges=trace.traceReport();assert.ok(edges['<consumer> -> runScience']===cases.length);assert.ok(Object.keys(edges).some(k=>k.endsWith(' -> stellarOfDateAt')));assert.ok(Object.keys(edges).some(k=>k.endsWith(' -> searchTimeCrossing')));
 assert.deepEqual(cases.map(x=>plain.runScience(JSON.stringify(x))),output);
 console.log(JSON.stringify({model:plain.scienceModel,wrappedFunctions:names.length,paths:Object.keys(edges).length,calls:Object.values(edges).reduce((a,b)=>a+b,0),cases:cases.length,edges,requests:cases,results:output.map(x=>x.result),traceOnOffEqual:true},null,2));
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
