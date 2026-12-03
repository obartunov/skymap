/* Run against a built checkout, including the original 030b711 baseline.
 * Usage: node tools/architecture/named-star-probe.mjs [checkout-root] */
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const root=process.argv[2]||fileURLToPath(new URL('../..',import.meta.url));
const {blocks}=await import(pathToFileURL(path.resolve(root,'tests/menu/lib/fake-dom.mjs')).href);
const src=(blocks[0]+'\n'+blocks[1]).replace(/^"use strict";/m,'').replace('window.SKYDATA','globalThis.SKYDATA').replace('window.BSCDATA','globalThis.BSCDATA');
const r=new Function(src+`\nreturn (()=>{
 const o=createEarthObserver({latitudeDeg:55.75,longitudeEastDeg:37.6});
 const result=[];
 for(const [name,hr,instant] of [['Sirius',2491,'2026-08-12T23:00:00Z'],['Arcturus',5340,'3026-01-15T12:00:00Z']]){
  const d=new Date(instant),jd=julianDay(d),years=(jd-2451545)/365.25,i=BSC.hr.findIndex(x=>x===hr);
  const q=resolveFindStar(name,d),expected=j2000ToOfDate(starRAAt(i,years),starDecAt(i,years),jd);
  const f=computeObserverFrame(o,d),named=horizontalIn(f,q.ra,q.dec,true),catalog=horizontalIn(f,expected.ra,expected.dec,true);
  result.push({name,hr,instant,named,catalog,deltaAltitudeDeg:named.alt-catalog.alt});
 }
 return {result,nonStarNameAccepted:!!resolveFindStar('Andromeda Galaxy',new Date('2026-08-12T23:00:00Z'))};
})()` )();
console.log(JSON.stringify(r,null,2));
