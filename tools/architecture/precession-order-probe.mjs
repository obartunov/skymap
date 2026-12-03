/* Negative control for I2: same input after different previous dates.
 * Diagnostic only: intentionally remains outside tests/*.mjs until fixed. */
import fs from 'node:fs';
import vm from 'node:vm';
const read=f=>fs.readFileSync(new URL('../../'+f,import.meta.url),'utf8');
const files=['lib/civil_time.js','lib/astro.js','lib/geom.js','lib/precess.js'];
const c=vm.createContext({});
vm.runInContext(files.map(read).join('\n'),c);
const result=vm.runInContext(`(()=>{
  const o=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
  const t=new Date('2026-06-22T00:00:00Z');
  deriveSkyContext(new Date('2026-06-21T12:00:00Z'),o);
  const near=deriveSkyContext(t,o), a=Array.from(near.prec);
  deriveSkyContext(new Date('2000-01-01T12:00:00Z'),o);
  const after=deriveSkyContext(t,o), b=Array.from(after.prec);
  return {near_jd:near.precJd,after_jd:after.precJd,max_matrix_element_delta:Math.max(...a.map((x,i)=>Math.abs(x-b[i]))),nearAlt:horizontalIn(near,10,20,false).alt,afterAlt:horizontalIn(after,10,20,false).alt};
})()`,c);
console.log(JSON.stringify(result));
console.log(result.max_matrix_element_delta===0?'GREEN: same matrix':'RED: order-dependent precession');
