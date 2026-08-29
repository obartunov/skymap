/* deriveFrame: кадр — чистая функция состояния и окна.
   Три контракта, прибитые здесь:
     1) детерминизм — одно состояние даёт побитно один кадр;
     2) чистота — вывод кадра не трогает ни state, ни view;
     3) адаптер честен — rebuildFrame переписывает во view ровно то,
        что возвращает deriveFrame.
   Небесная часть — frame.sky (computeSkyState): Солнце, яркость,
   предел величин, лунная засветка; эталон физики — pyephem. */

import { readFileSync } from 'fs';
import * as свояФС from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return () => new Proxy(
    { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
      dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext'
        ? () => new Proxy({ canvas: {} }, { get: (t3, k3) => k3 in t3 ? t3[k3]
            : (k3 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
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
  .replace('window.SKYDATA', 'globalThis.SKYDATA')
  .replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={localSkyField,airMassAt,atmosphericColumn,shadowBoundaryDeg,
  state,cam,opt,deriveFrame,rebuildFrame,setInputViewport,setSkyViewPreset};`;
new Function(src)();
const P = globalThis.__p;

let fails = 0, былоПровалов = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === былоПровалов) console.log('  ok    ' + t); былоПровалов = fails; };
const вид = видДляСтенда(P, must);
вид(1200, 1200, 1, { top: 0, bot: 0 });

/* Опора — КГО, 22 августа 2026, 16:10:10 UTC: тот кадр, по которому
   снят наблюдательный оракул. Это ОРАКУЛ СТРУКТУРЫ, а не значений:
   высоты зон в градусах здесь константами стенда НЕ становятся. */
const КГО = { sunAltDeg: -2.173, sunAzDeg: 288.4 };
const АНТИ = (КГО.sunAzDeg + 180)%360;
const поле = (az, alt, доп) => P.localSkyField(az, alt, { ...КГО, ...доп });

/* F1. КАМЕРЫ В ПОЛЕ НЕТ. */
{
  P.cam.dome = true; P.cam.azimuthNorthDeg = 10; P.cam.altitudeDeg = 5; P.cam.fov = 60;
  const A = поле(АНТИ, 6);
  P.cam.dome = false; P.cam.azimuthNorthDeg = 250; P.cam.altitudeDeg = 70; P.cam.fov = 120;
  вид(700, 1900, 3, { top: 100, bot: 200 });
  const B = поле(АНТИ, 6);
  must(JSON.stringify(A) === JSON.stringify(B), 'поле изменилось от камеры и окна');
  ok('поле не зависит ни от камеры, ни от окна');
}

/* F2/F3. ОДНА ВЫСОТА: воздушная масса одна, освещённость разная. */
{
  const alt = 6, точки = [0, 45, 90, 180].map(d => поле((АНТИ + d)%360, alt));
  const X = точки.map(f => f.airMass);
  must(X.every(v => v === X[0]), `воздушная масса зависит от азимута: ${X.join(' ')}`);
  const осв = точки.map(f => f.illumination);
  must(осв[0] < осв[1] && осв[1] < осв[2] && осв[2] <= осв[3],
       `освещённость не растёт от антисолнечного направления: ${осв.map(v=>v.toFixed(3)).join(' ')}`);
  must(осв[3] - осв[0] > 0.1, 'азимутальная разница освещённости ничтожна');
  ok(`X ${X[0].toFixed(3)} при всех азимутах; освещённость ${осв.map(v=>v.toFixed(2)).join(' → ')}`);
}

/* F4. ДИФФУЗНОЕ ЕСТЬ ТАМ, ГДЕ ПРЯМОГО НЕТ. Это и есть Horizon Band:
   ниже геометрической тени прямого света нет вовсе, а небо светится. */
{
  const низ = [0.5, 1, 2].map(a => поле(АНТИ, a));
  must(низ.every(f => f.direct === 0), 'у горизонта в тени появилось прямое рассеяние');
  must(низ.every(f => f.diffuse > 0), 'диффузная составляющая обнулилась вместе с прямой');
  const верх = поле(АНТИ, 20);
  must(низ[0].diffuse > верх.diffuse*1.5,
       `диффузное не усиливается к плотному низу: ${низ[0].diffuse.toFixed(1)} против ${верх.diffuse.toFixed(1)}`);
  must(верх.direct > 0, 'высоко над тенью прямого рассеяния нет');
  ok(`у горизонта direct=0, diffuse ${низ[0].diffuse.toFixed(0)}; на 20° direct>0, diffuse ${верх.diffuse.toFixed(0)}`);
}

/* F5. ВРЕМЯ: структура едет вверх, а не меняет прозрачность. Порогов и
   полос вида «если sunAlt=−2, центр пояса 7°» в коде быть не должно. */
{
  const край = (sunAltDeg) => {
    for (let a = 0.5; a <= 30; a += 0.5)
      if (поле(АНТИ, a, { sunAltDeg }).direct > 1e-3) return a;
    return null;
  };
  const края = [-1, -2, -3, -4].map(край);
  must(края.every(v => v !== null), `край прямого света не найден: ${края.join(' ')}`);
  must(края.every((v, i) => i === 0 || v > края[i-1]),
       `край не поднимается с погружением Солнца: ${края.join(' → ')}`);
  ok(`край прямого света едет вверх: ${края.map(v=>v.toFixed(1)+'°').join(' → ')} при sunAlt −1…−4°`);
}

/* Покраснение: максимум ПОКРАСНЕВШЕГО прямого сигнала лежит ВЫШЕ
   перехода тени, а не на самой геометрической границе. Само отношение
   покраснения у границы насыщено (там от синего почти ничего не
   доходит), поэтому судить надо по сигналу, а не по отношению. */
{
  const граница = P.shadowBoundaryDeg(КГО.sunAltDeg, 0, 8);
  let лучшая = null, лучшее = -1;
  for (const a of [4, 6, 8, 10, 12, 15, 20, 25]){
    const f = поле(АНТИ, a), v = f.direct*f.solarReddening;
    if (v > лучшее){ лучшее = v; лучшая = a; }
  }
  must(лучшая > граница, `максимум покрасневшего сигнала на ${лучшая}°, а граница ${граница.toFixed(2)}°`);
  const уГраницы = поле(АНТИ, Math.round(граница));
  must(уГраницы.solarReddening > поле(АНТИ, 20).solarReddening,
       'покраснение не убывает с высотой');
  ok(`максимум покрасневшего сигнала на ${лучшая}° против границы тени ${граница.toFixed(1)}°`);
}

/* F6. БЕЗ АТМОСФЕРЫ ПОЛЯ НЕТ — и решается это здесь, а не в показе. */
{
  const f = поле(АНТИ, 6, { air: false });
  must(f.air === false && f.direct === 0 && f.diffuse === 0
       && f.illumination === 0 && f.airMass === 0 && f.solarReddening === 0,
       'на теле без атмосферы поле не нейтрально: ' + JSON.stringify(f));
  ok('без атмосферы поле нейтрально');
}

/* F7. ПОКАЗ В ПОЛЕ НЕ ВХОДИТ. Проверка структурная, по исходнику: ни
   shadowWeight, ни кадр, ни камера, ни xf не должны упоминаться в теле
   localSkyField. */
{
  const н = src.indexOf('function localSkyField');
  const тело = src.slice(н, src.indexOf('\n}', н));
  must(н > 0, 'localSkyField не найден в собранном исходнике');
  for (const чужое of ['shadowWeight', 'frame', 'cam.', 'xf', 'display', 'ctx', 'canvas', 'magnitudeLimit']){
    must(!тело.includes(чужое), `в теле поля встречается «${чужое}» — показ протёк в физику`);
  }
  ok('в теле поля нет ни показа, ни камеры, ни кадра');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nлокальное поле: договор держится');
process.exit(fails ? 1 : 0);
