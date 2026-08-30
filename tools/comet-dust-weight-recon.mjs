/* COMET-DUST-WEIGHT-RECON. Исследовательский стенд. Разведка.

   Production renderer не трогается ни на строку: геометрия берётся
   публичными дверями (cometDustGrid, cometGeocentric), веса — из
   tools/dust-weight.mjs, метрики считаются в углах вокруг ядра. Ни
   проекции на экран, ни тональной кривой здесь нет и быть не должно:
   presentation в физические метрики не входит.

   Поле СТРОИТСЯ ОДИН РАЗ. Разные q и разные истории выброса — это разные
   МЕРЫ на одном и том же наборе точек. Если бы q двигал точки, вся
   разведка была бы бессмысленной, и стенд tests/comet-weight-recon.mjs
   проверяет это побитно.

     node tools/comet-dust-weight-recon.mjs                */

import { readFileSync } from 'fs';
import { toPolar, radialProfile, crossProfile, dustReconWeight,
         grainRadiusMicron, Q_РАВНЫХ_ВЕСОВ } from './dust-weight.mjs';

const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const пустышка = () => new Proxy(
  { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
    dataset: {}, querySelectorAll: () => [], children: [] },
  { get: (t, k) => k in t ? t[k] : (k === 'getContext'
      ? () => new Proxy({ canvas: {} }, { get: (t2, k2) => k2 in t2 ? t2[k2]
          : (k2 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
      : () => {}), set: () => true });
global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return пустышка;
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 1, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={cometApparition,cometDustGrid,cometGeocentric,cometIonTailDirection,
  cometHeliocentric,cometSyndynes,cometSynchrones};`;
new Function(src)();
const P = globalThis.__p;
const D = Math.PI/180;

/* Земля тем же грубым решением, что и в кометных стендах. */
function земля(jd){
  const T = (jd - 2451545.0)/36525, eps = 23.43929111*D;
  const L = ((280.46646 + 36000.76983*T) % 360)*D, g = ((357.52911 + 35999.05029*T) % 360)*D;
  const lam = L + (1.914602*Math.sin(g) + 0.019993*Math.sin(2*g))*D;
  const R = 1.000001018*(1 - 0.016708634**2)/(1 + 0.016708634*Math.cos(g + (lam - L)));
  return { x: -R*Math.cos(lam), y: -R*Math.sin(lam)*Math.cos(eps), z: -R*Math.sin(lam)*Math.sin(eps) };
}

/* ── ГЕОМЕТРИЯ. Один раз, без всяких весов. ─────────────────────────── */
export const ГРАНИЦЫ = { betaMin: 0.005, betaMax: 1.0, ageMax: 30, nBeta: 120, nAge: 240 };
export function геометрия(id, ап, jd, гр = ГРАНИЦЫ){
  const о = P.cometApparition(id, ап).apparition.orbit;
  const E = земля(jd);
  const betas = [], ages = [];
  for (let i = 0; i < гр.nBeta; i++)
    betas.push(гр.betaMin*Math.pow(гр.betaMax/гр.betaMin, i/(гр.nBeta - 1)));
  for (let j = 1; j <= гр.nAge; j++) ages.push(гр.ageMax*Math.pow(j/гр.nAge, 1.5));
  const сетка = P.cometDustGrid(о, jd, { betas, ages });
  const g = P.cometGeocentric(о, jd, E);
  const н = v => { const r = Math.hypot(Math.hypot(v.x, v.y), v.z);
                   return { x: v.x/r, y: v.y/r, z: v.z/r }; };
  const образцы = [];
  for (const ряд of сетка.nodes) for (const ч of ряд)
    образцы.push({ dir: н({ x: ч.x - E.x, y: ч.y - E.y, z: ч.z - E.z }),
                   beta: ч.beta, age: ч.age });
  return { орбита: о, jd, head: н(g), ion: P.cometIonTailDirection(о, jd),
           samples: образцы, границы: гр,
           sunDistance: g.sunDistance, distance: g.distance };
}
/* МЕРА на готовой геометрии. Точки не двигаются — меняются только веса. */
export function мера(поле, { q = 3, release } = {}){
  return поле.samples.map(о =>
    ({ dir: о.dir, beta: о.beta, age: о.age,
       weight: dustReconWeight(о.beta, о.age, { q, release }) }));
}

if (import.meta.url === `file://${process.argv[1]}`){
  const jd = 2459050.0;                       // NEOWISE, 19.07.2020 12:00 UT
  const поле = геометрия('C/2020 F3', '2020', jd);
  const гр = поле.границы;
  console.log(`COMET-DUST-WEIGHT-RECON — C/2020 F3, JD ${jd}, ` +
              `r=${поле.sunDistance.toFixed(4)} AU, Δ=${поле.distance.toFixed(4)} AU`);
  console.log(`геометрия одна на все меры: ${поле.samples.length} образцов, ` +
              `β ∈ [${гр.betaMin}, ${гр.betaMax}] (зерно ` +
              `${grainRadiusMicron(гр.betaMax).toFixed(2)}…${grainRadiusMicron(гр.betaMin).toFixed(0)} мкм), ` +
              `возраст до ${гр.ageMax} сут`);
  console.log(`dI/dlogβ ∝ β^(q−3); равные веса натурального вида = q ${Q_РАВНЫХ_ВЕСОВ}.\n` +
              `ОБРЕЗАНИЕ β СУЩЕСТВЕННО: при q<3 вклад набирается на МАЛОМ β (крупные\n` +
              `зёрна, старая ветвь), при q>3 — на БОЛЬШОМ (мелкие, молодая ветвь);\n` +
              `край диапазона решает не меньше физики.`)

  const кольца = [0.5, 1, 2, 3, 5, 7, 10, 14, 19, 25];
  const qСписок = [2.5, 3.0, 3.5, 4.0];
  console.log('\n1) ХРЕБЕТ И РАСКРЫТИЕ ВЕЕРА при разных q (история выброса постоянная)');
  console.log('   r,°     ' + qСписок.map(q => `q=${q.toFixed(1)}`.padStart(20)).join(''));
  console.log('           ' + qСписок.map(() => 'PA°  ширина° ПШПВ°'.padStart(20)).join(''));
  const профили = qСписок.map(q => radialProfile(toPolar(поле.head, мера(поле, { q })), кольца));
  for (let i = 0; i + 1 < кольца.length; i++){
    const строка = профили.map(п => {
      const с = п[i];
      return (с.empty ? '—' : `${с.ridgePA.toFixed(0)}${с.bimodal ? '*' : ' '} ` +
        `${с.fanWidthDeg.toFixed(2)} ${с.fwhmPA.toFixed(0)}`).padStart(20);
    }).join('');
    console.log(`  ${кольца[i].toFixed(1)}–${кольца[i+1].toFixed(1)}`.padEnd(11) + строка);
  }
  console.log('   * — на кольце ДВА горба: молодая пыль большого β и старая малого.');
  console.log('\n2) РАДИАЛЬНЫЙ ПРОФИЛЬ вдоль хребта: поверхностная плотность веса');
  console.log('   r,°     ' + qСписок.map(q => `q=${q.toFixed(1)}`.padStart(13)).join(''));
  for (let i = 0; i + 1 < кольца.length; i++){
    const строка = профили.map(п => (п[i].empty ? '—' : п[i].surface.toExponential(2)).padStart(13)).join('');
    console.log(`  ${кольца[i].toFixed(1)}–${кольца[i+1].toFixed(1)}`.padEnd(11) + строка);
  }
  console.log('\n3) ПОПЕРЕЧНЫЙ ПРОФИЛЬ на кольце 5–7°: доля веса по PA от хребта');
  for (const q of qСписок){
    const c = crossProfile(toPolar(поле.head, мера(поле, { q })), 5, 7, 2);
    const i0 = Math.round(c.ridgePA/2);
    const ряд = [-6, -4, -2, 0, 2, 4, 6].map(d =>
      (c.bins[((i0 + d/2) % 180 + 180) % 180]/c.peak).toFixed(2)).join(' ');
    console.log(`   q=${q.toFixed(1)}  хребет PA ${c.ridgePA.toFixed(0)}°  [−6…+6° от хребта] ${ряд}`);
  }
  console.log('\n4) ИСТОРИЯ ВЫБРОСА — ОТДЕЛЬНАЯ РУЧКА (q=3.5 у всех трёх)');
  console.log('   r,°     ' + ['constant', 'decay τ=6', 'impulse 12±2'].map(s => s.padStart(15)).join(''));
  const истории = [{ kind: 'constant' }, { kind: 'decay', tau: 6 },
                   { kind: 'impulsive', at: 12, tau: 2 }];
  const пИст = истории.map(h => radialProfile(toPolar(поле.head, мера(поле, { q: 3.5, release: h })), кольца));
  for (let i = 0; i + 1 < кольца.length; i++){
    const строка = пИст.map(п => (п[i].empty ? '—' : п[i].surface.toExponential(2)).padStart(15)).join('');
    console.log(`  ${кольца[i].toFixed(1)}–${кольца[i+1].toFixed(1)}`.padEnd(11) + строка);
  }
  console.log('\n5) ЧТО ЧЕМ УПРАВЛЯЕТ (одна цифра на каждое утверждение)');
  const ш = q => radialProfile(toPolar(поле.head, мера(поле, { q })), [5, 7])[0];
  const и = h => radialProfile(toPolar(поле.head, мера(поле, { q: 3.5, release: h })), кольца);
  const кольцо = qСписок.map(q => ш(q));
  console.log(`   q 2.5→4.0 ПЕРЕБРАСЫВАЕТ хребет на кольце 5–7° с ветви на ветвь: ` +
              `PA ${кольцо.map(с => с.ridgePA.toFixed(0)).join('° → ')}°`);
  console.log(`   раскрытие веера там же: ` +
              `${кольцо.map(с => с.fanWidthDeg.toFixed(2)).join(' → ')} градуса поперёк`);
  const дальн = (п) => п[7].surface/п[2].surface;
  console.log(`   история выброса меняет спад по радиусу (19–25° к 2–3°): ` +
              `constant ${дальн(пИст[0]).toExponential(1)}, ` +
              `decay ${дальн(пИст[1]).toExponential(1)}, ` +
              `impulse ${дальн(пИст[2]).toExponential(1)}`);
  console.log('\nФотографии здесь нет и не будет: PHOTO-RECON отдельно, первая дата\n' +
              'ограничивает параметры, следующая идёт holdout.');
}
