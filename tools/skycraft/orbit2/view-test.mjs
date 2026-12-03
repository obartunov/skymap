// Exercise actual inline script with a small DOM substitute, not a browser.
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const html=fs.readFileSync(process.argv[2],'utf8');const els=Object.fromEntries(['arc','sigma','noProfile'].map(k=>[k,{value:k==='arc'?'34':'10',hidden:false,addEventListener(e,fn){this.update=fn}}]));
const res=[...html.matchAll(/<section class="result" data-arc="(\d+)" data-sigma="(\d+)"/g)].map(m=>({dataset:{arc:m[1],sigma:m[2]}}));const prof=[...html.matchAll(/<section class="profile" data-arc="(\d+)"/g)].map(m=>({dataset:{arc:m[1]}}));
assert.equal(res.length,12);assert.equal(prof.length,3);assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(html));
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document:{getElementById:k=>els[k],querySelectorAll:s=>s==='.result'?res:prof}});
for(const a of ['7','34','182','365'])for(const s of ['1','10','60']){els.arc.value=a;els.sigma.value=s;els.arc.update();assert.deepEqual(res.filter(e=>!e.hidden).map(e=>[e.dataset.arc,e.dataset.sigma]),[[a,s]]);const show=a!=='7'&&s==='10';assert.equal(prof.filter(e=>!e.hidden).length,Number(show));assert.equal(els.noProfile.hidden,show);}
console.log('PASS 12 selector combinations; 3 profile charts; no external script; mock DOM only');
