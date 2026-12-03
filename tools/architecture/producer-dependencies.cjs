/* Conservative source audit, not a proof of purity or a complete JS call
 * graph. Node bundled Acorn. Run with --expose-internals.
 * Collect actual AST identifiers/calls in top-level function declarations
 * and top-level function-valued variables. Exclude parameter/local bindings
 * at function scope (block shadowing/indirect calls may be missed). Report
 * all direct candidate ambient references and a shortest direct-call path
 * from each producer root. Verify candidates by source and runtime probes. */
const fs=require('node:fs');
const path=require('node:path');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const root=path.resolve(__dirname,'../..');
const files=['lib','app'].flatMap(dir=>fs.readdirSync(path.join(root,dir)).filter(n=>n.endsWith('.js')).sort().map(n=>`${dir}/${n}`));
const ambient=new Set(['state','cam','frame','opt','ctx','rawCtx','inputVp','presented','target','playRate','night','nightLevel','trailEngine','trailWipe','drawnView','_быстрые','labelScale','document','window','navigator','localStorage','requestAnimationFrame']);
const records=new Map();
const fn=n=>n&&['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type);
function children(n){return Object.entries(n).flatMap(([k,v])=>k==='loc'?[]:Array.isArray(v)?v.filter(x=>x?.type).map(x=>[k,x]):v?.type?[[k,v]]:[]);}
function bind(p,s){if(!p)return;if(p.type==='Identifier')s.add(p.name);else if(p.type==='RestElement')bind(p.argument,s);else if(p.type==='AssignmentPattern')bind(p.left,s);else if(p.type==='ArrayPattern')p.elements.forEach(x=>bind(x,s));else if(p.type==='ObjectPattern')p.properties.forEach(x=>bind(x.type==='RestElement'?x.argument:x.value,s));}
function locals(n){const s=new Set();for(const p of n.params)bind(p,s);if(n.id)bind(n.id,s);
 function visit(x){if(fn(x)){if(x.type==='FunctionDeclaration')bind(x.id,s);return;}if(x.type==='VariableDeclarator')bind(x.id,s);if(x.type==='CatchClause')bind(x.param,s);if(x.type==='ClassDeclaration')bind(x.id,s);for(const [,v]of children(x))visit(v);}
 visit(n.body);return s;}
for(const file of files){const s=fs.readFileSync(path.join(root,file),'utf8'),tree=acorn.parse(s,{ecmaVersion:'latest',locations:true});
 for(const n of tree.body){const defs=n.type==='FunctionDeclaration'?[[n.id.name,n]]:n.type==='VariableDeclaration'?n.declarations.filter(d=>d.id.type==='Identifier'&&fn(d.init)).map(d=>[d.id.name,d.init]):[];
  for(const [name,node]of defs){const refs=new Map(),calls=new Set();
   function walk(x,scope,parent,key){if(fn(x)){const ns=new Set([...scope,...locals(x)]);for(const p of x.params)walk(p,ns,x,'params');walk(x.body,ns,x,'body');return;}
    if(x.type==='Identifier'&&!scope.has(x.name)){
     const property=parent&&((parent.type==='MemberExpression'&&key==='property'&&!parent.computed)||(parent.type==='Property'&&key==='key'&&!parent.computed&&!parent.shorthand)||(parent.type==='VariableDeclarator'&&key==='id')||(parent.type==='LabeledStatement'&&key==='label'));
     if(!property&&ambient.has(x.name)){if(!refs.has(x.name))refs.set(x.name,new Set());refs.get(x.name).add(x.loc.start.line);}
     if(!property&&parent?.type==='CallExpression'&&key==='callee')calls.add(x.name);
    }
    for(const [k,v]of children(x))walk(v,scope,x,k);
   }
   walk(node,new Set());records.set(name,{file,line:node.loc.start.line,direct:Object.fromEntries([...refs].map(([n,l])=>[n,[...l]])),calls:[...calls].sort()});
  }
 }
}
const extra=new Set(['collectLabelMarks','buildHitTargets','buildFigureHitTargets','pickObjectAt','objectInfo','starInfo','resolveFindStar','resolve','drawTarget','drawShowers','renderCanvas','renderState','snapshotDisplay','evalValueIn','findEventIn','activeShowers','traceSpec','createFindContext','starRAAt','starDecAt','horizontalIn','buildTrace']);
const roots=[...records.keys()].filter(n=>/^(derive|compute|draw.*Layer)/.test(n)||extra.has(n)).sort();
const results=roots.map(name=>{const queue=[[name]],seen=new Set(),paths=[];while(queue.length){const p=queue.shift(),n=p.at(-1);if(seen.has(n))continue;seen.add(n);const r=records.get(n);if(!r)continue;if(Object.keys(r.direct).length)paths.push({path:p,anchor:`${r.file}:${r.line}`,refs:r.direct});for(const c of r.calls)if(records.has(c)&&!seen.has(c))queue.push([...p,c]);}return {name,anchor:`${records.get(name).file}:${records.get(name).line}`,reachable:seen.size,paths};});
console.log(JSON.stringify({method:'Conservative direct-call paths; defaults included even if callers pass explicit values. Function-wide binding approximation, no indirect/member-call resolution; constants, mutation and runtime scope need separate review.',files:files.length,functions:records.size,roots:results,allAmbientFunctions:[...records].filter(([,r])=>Object.keys(r.direct).length).map(([name,r])=>({name,...r}))},null,2));
