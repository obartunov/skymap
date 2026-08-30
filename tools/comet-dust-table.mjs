/* Таблицы COMETS-1B: позиционные углы и сетка β × время выброса.
   Инструмент измерения, а не стенд: он ничего не утверждает, он печатает
   числа, на которые ссылается HANDOFF. Стенд держит границы, эта дверь
   позволяет их перемерить.

     node tools/comet-dust-table.mjs

   PA считаются от ОДНОГО начала — мгновенного ядра, и опираются на
   направление взгляда. Смешивать запаздывающие и мгновенные положения в
   одной таблице нельзя: на суточной пыли это даёт десятки градусов. */

import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return () => new Proxy(
    { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
      dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext'
        ? () => new Proxy({ canvas: {} }, { get: () => () => ({ addColorStop(){} }), set: () => true })
        : () => {}), set: () => true });
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={cometApparition,cometNucleusState,cometHeliocentric,cometVelocity,
  cometGeocentric,cometIonTailDirection,cometDustParticle,cometDustGrid,
  COMET_DUST_BETAS,COMET_DUST_AGES};`;
new Function(src)();
const P = globalThis.__p, D = Math.PI/180;

const дл = v => Math.hypot(Math.hypot(v.x, v.y), v.z);
const норм = v => { const r = дл(v); return { x: v.x/r, y: v.y/r, z: v.z/r }; };
function земля(jd){
  const T = (jd - 2451545.0)/36525, eps = 23.43929111*D;
  const L = ((280.46646 + 36000.76983*T) % 360)*D, g = ((357.52911 + 35999.05029*T) % 360)*D;
  const lam = L + (1.914602*Math.sin(g) + 0.019993*Math.sin(2*g))*D;
  const R = 1.000001018*(1 - 0.016708634**2)/(1 + 0.016708634*Math.cos(g + (lam - L)));
  return { x: -R*Math.cos(lam), y: -R*Math.sin(lam)*Math.cos(eps), z: -R*Math.sin(lam)*Math.sin(eps) };
}
function PA(g, в){
  const u = норм(g);
  const с = норм({ x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z });
  const в2 = норм({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  const пр = в.x*u.x + в.y*u.y + в.z*u.z;
  const p = { x: в.x - пр*u.x, y: в.y - пр*u.y, z: в.z - пр*u.z };
  return ((Math.atan2(p.x*в2.x + p.y*в2.y + p.z*в2.z, p.x*с.x + p.y*с.y + p.z*с.z)/D) % 360 + 360) % 360;
}

function таблица(id, ап, jd, подпись){
  const о = P.cometApparition(id, ап).apparition.orbit;
  const E = земля(jd), g = P.cometGeocentric(о, jd, E), я = P.cometNucleusState(о, jd);
  const от = т => ({ x: т.x - я.x, y: т.y - я.y, z: т.z - я.z });
  const угол = т => Math.acos(Math.max(-1, Math.min(1,
    норм(g).x*норм({x:т.x-E.x,y:т.y-E.y,z:т.z-E.z}).x +
    норм(g).y*норм({x:т.x-E.x,y:т.y-E.y,z:т.z-E.z}).y +
    норм(g).z*норм({x:т.x-E.x,y:т.y-E.y,z:т.z-E.z}).z)))/D;
  console.log(`\n${подпись}   JD ${jd}   r=${g.sunDistance.toFixed(4)} AU  Δ=${g.distance.toFixed(4)} AU`);
  console.log('  ионный хвост          PA ' + PA(g, P.cometIonTailDirection(о, jd)).toFixed(1).padStart(6) + '°');
  console.log('  движение ядра         PA ' + PA(g, P.cometVelocity(о, jd)).toFixed(1).padStart(6) + '°');
  for (const t of [10, 20, 40]){
    const с = от(P.cometHeliocentric(о, jd - t));
    console.log(`  путь ядра, −${String(t).padStart(2)} сут    PA ` + PA(g, с).toFixed(1).padStart(6) +
                '°   ' + угол(P.cometHeliocentric(о, jd - t)).toFixed(2).padStart(6) + '° от ядра');
  }
  const сетка = P.cometDustGrid(о, jd, {});
  console.log('\n  сетка β × время выброса — PA° / удаление от ядра°');
  console.log('   возраст' + сетка.betas.map(b => `β=${b}`.padStart(14)).join(''));
  for (let j = 0; j < сетка.ages.length; j++){
    const строка = сетка.betas.map((b, i) => {
      const ч = сетка.nodes[i][j];
      return (PA(g, от(ч)).toFixed(0) + '°/' + угол(ч).toFixed(2) + '°').padStart(14);
    }).join('');
    console.log(`  −${String(сетка.ages[j]).padStart(2)} сут` + строка);
  }
}

{
  /* Полдень UT у обоих объектов — одна условность на всю таблицу. У
     NEOWISE это ровно момент оракула разведки; у Хейла — Боппа оракула
     нет, и день взят из появления. Кадр в comet-dust-shot идёт на focus
     появления (полночь UT) — другой момент, и его JD печатается рядом. */
  таблица('C/2020 F3', '2020', 2459050.0, 'C/2020 F3 (NEOWISE), 19.07.2020 12:00 UT');
  таблица('C/1995 O1', '1997', 2450540.0, 'C/1995 O1 (Хейла — Боппа), 01.04.1997 12:00 UT');
}
console.log('\nсиндина = строка одного β поперёк возрастов; синхрона = столбец одного');
console.log('возраста поперёк β. Это разные срезы ОДНОЙ сетки, а не две кривые.');
