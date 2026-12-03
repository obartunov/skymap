/* Conservative source inventory; Node 22 bundled Acorn, no npm deps.
 * Run: node --expose-internals tools/architecture/inventory.cjs
 * Zero-use names are candidates, not proofs: dynamic references/HTML/tests matter.
 */
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const root = path.resolve(__dirname, '../..');
const files = ['lib','app'].flatMap(dir => fs.readdirSync(path.join(root,dir)).filter(n=>n.endsWith('.js')).sort().map(n=>`${dir}/${n}`));
const source = f=>fs.readFileSync(path.join(root,f),'utf8');
const counts = new Map(), owners = new Map(), refs = new Map(), definitions = [], duplicateBodies = new Map();
function walk(n, fn){ if (!n || typeof n !== 'object') return; if (n.type) fn(n); for (const v of Object.values(n)){ if (Array.isArray(v)) v.forEach(x=>walk(x,fn)); else if(v && typeof v==='object') walk(v,fn); } }
for (const f of files){
  const src=source(f), tree=acorn.parse(src,{ecmaVersion:'latest',locations:true});
  refs.set(f,new Set());
  for (const n of tree.body){
    const names=n.type==='FunctionDeclaration' && n.id ? [n.id.name] : n.type==='VariableDeclaration' ? n.declarations.filter(d=>d.id.type==='Identifier').map(d=>d.id.name) : [];
    for(const name of names) { if(!owners.has(name)) owners.set(name,[]); owners.get(name).push(f); definitions.push({name,file:f,line:n.loc.start.line,kind:n.type}); }
    if(n.type==='FunctionDeclaration' && n.id){
      const norm=JSON.stringify(n.body,(k,v)=>['start','end','loc','raw'].includes(k)?undefined:v);
      if(!duplicateBodies.has(norm)) duplicateBodies.set(norm,[]);
      duplicateBodies.get(norm).push(`${f}:${n.loc.start.line}:${n.id.name}`);
    }
  }
  walk(tree,n=>{ if(n.type==='Identifier'){counts.set(n.name,(counts.get(n.name)||0)+1);refs.get(f).add(n.name);} });
}
function recursive(dir){ return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.name==='node_modules'||e.name==='__pycache__'?[]:e.isDirectory()?recursive(`${dir}/${e.name}`):[`${dir}/${e.name}`]); }
const other=['src/index.html',...recursive('data'),...recursive('tests'),...recursive('tools').filter(f=>!f.startsWith('tools/architecture/'))].filter(f=>/\.(js|mjs|cjs|html|py)$/.test(f)).map(source).join('\n');
const candidates=definitions.filter(d=>d.kind==='FunctionDeclaration'&&counts.get(d.name)===1).map(d=>({...d,otherTextReference:other.includes(d.name)}));
const dependencies=Object.fromEntries(files.map(f=>[f,[...new Set([...refs.get(f)].flatMap(n=>owners.get(n)||[]).filter(x=>x!==f))].sort()]));
console.log(JSON.stringify({files:files.length,topLevelDefinitions:definitions.length,duplicateNames:[...owners].filter(([,v])=>v.length>1),exactDuplicateFunctionBodies:[...duplicateBodies.values()].filter(v=>v.length>1),candidates,dependencies},null,2));
