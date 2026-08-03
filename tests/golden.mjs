/* Эталонные сцены: полный путь «гражданское время и место → пиксель»
   прибит ЧИСЛАМИ. Шесть сцен из документа цели; «сейчас» заменено
   фиксированной датой — эталон обязан быть воспроизводим. Для каждой
   сцены записаны экранные координаты опорных звёзд, взятые через тот же
   конвейер, каким рисует карта (каталог → собственные движения →
   прецессия → камера → проекция). Допуск 0.75 px: он ловит и лишнюю
   прецессию (11.9 px), и знак долготы (сотни px), и слом проекции, но
   прощает последнюю цифру плавающей точки.

   Экран всюду 2000×1400, dpr 2 — как в остальных стендах.

   Эталоны сняты на голове d5aaa78 (после исправления эклиптики и
   перехода на азимут от севера и восточную долготу). Если стенд
   покраснел — сперва спроси, КАКОЙ движок ты менял, а потом уже
   правь числа. */

import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById') return () => new Proxy({ style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false }, dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext' ? () => new Proxy({ canvas: {} }, { get: (t3, k3) => k3 in t3 ? t3[k3] : (k3 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true }) : () => {}), set: () => true });
  if (k === 'createElement') return global.document.getElementById;
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} }, classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};

let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '').replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={cam,view,body,observer,MOON_BODY,setBodyEarth,moonOffset,updateView,updateSky,
        julianDay,sunSeen,moonSeen,horizontal,project,j2000ToCamera,ofDateToCamera,
        SEARCH_INDEX,resolve,toCamStar:(e)=>{const c=resolve(e);return c.now?ofDateToCamera(c.ra,c.dec):j2000ToCamera(c.ra,c.dec);}};`;
new Function(src)();
const P = globalThis.__p;
P.view.w = 2000; P.view.h = 1400;
/* загрузочный код успевает прочитать несуществующие размеры окна и
   затоптать отступы NaN-ом — возвращаем нули явно */
P.view.topInset = 0; P.view.botInset = 0;

let fails = 0;
function звезда(имя){
  const e = P.SEARCH_INDEX.find(x => x.name === имя);
  if (!e) throw new Error(`в указателе нет «${имя}»`);
  return e;
}
function точка(имя){
  const p = { x: 0, y: 0 };
  P.project(P.toCamStar(звезда(имя)), p);
  return p;
}
function сцена(титул, установка, эталоны){
  P.setBodyEarth(); P.observer.offset = null;
  установка();
  P.updateView(); P.updateSky();
  console.log(`\n${титул}:`);
  for (const [имя, ex, ey] of эталоны){
    const p = точка(имя);
    const d = Math.hypot(p.x - ex, p.y - ey);
    const ok = d <= 0.75;
    if (!ok) fails++;
    console.log(`  ${ok ? 'ok   ' : 'ПРОВАЛ'} ${имя.padEnd(10)} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})` +
                (ok ? '' : ` — эталон (${ex}, ${ey}), расхождение ${d.toFixed(2)} px`));
  }
}

/* 1. Фото КГО: 17.07.2021 00:07:53 MSK = 16.07.2021 21:07:53 UT.
      Горизонт, взгляд на ЮЮЗ — Млечный Путь над Эльбрусом. */
сцена('КГО, ночь снимка 17.07.2021', () => {
  P.cam.lat = 43.7361; P.cam.longitudeEastDeg = 42.6675;
  P.cam.date = new Date(Date.UTC(2021, 6, 16, 21, 7, 53));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 202; P.cam.altitudeDeg = 20; P.cam.zoom = 1;
}, [
  ['Антарес', 1237.56, 1541.26], ['Вега', 1156.41, 567.84], ['Альтаир', 786.65, 923.93], ['Денеб', 815.34, 303.14],
]);

/* 2. Москва, фиксированный вечер, Горизонт, юг. */
сцена('Москва, 03.08.2026 21:00 MSK', () => {
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  P.cam.date = new Date(Date.UTC(2026, 7, 3, 18, 0, 0));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 25; P.cam.zoom = 1;
}, [
  ['Вега', 775.8, 766.26], ['Альтаир', 510.73, 1177.3], ['Арктур', 1592.29, 1025.79],
]);

/* 3. Вид в зенит (Карта). */
сцена('Зенит над Москвой', () => {
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  P.cam.date = new Date(Date.UTC(2026, 7, 3, 18, 0, 0));
  P.cam.dome = false; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 89; P.cam.fov = 90; P.cam.zoom = 1;
}, [
  ['Вега', 675.33, 998.73], ['Денеб', 286.79, 639.93],
]);

/* 4. Карта, широкое поле. */
сцена('Карта, поле 130°', () => {
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  P.cam.date = new Date(Date.UTC(2026, 7, 3, 18, 0, 0));
  P.cam.dome = false; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 30; P.cam.fov = 130; P.cam.zoom = 1;
}, [
  ['Антарес', 1155.66, 1014.17], ['Альтаир', 458.06, 511.88], ['Денеб', 387.83, -136.6],
]);

/* 5. Век вперёд: прецессия и собственные движения. Арктур — самая
      быстрая из ярких (−1.1″/год по склонению). */
сцена('Москва, 03.08.2126', () => {
  P.cam.lat = 55.8333; P.cam.longitudeEastDeg = 37.6167;
  P.cam.date = new Date(Date.UTC(2126, 7, 3, 18, 0, 0));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 25; P.cam.zoom = 1;
}, [
  ['Вега', 763.63, 763.6], ['Арктур', 1572.88, 1034.15],
]);

/* 6. Луна как место: Море Спокойствия, Земля в небе. */
сцена('Море Спокойствия, 03.08.2026', () => {
  Object.assign(P.body, P.MOON_BODY); P.observer.offset = P.moonOffset;
  P.cam.lat = 0.674; P.cam.longitudeEastDeg = 23.473;
  P.cam.date = new Date(Date.UTC(2026, 7, 3, 18, 0, 0));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 270; P.cam.altitudeDeg = 40; P.cam.zoom = 1;
}, [
  ['Вега', 2524.77, 641.8], ['Антарес', 893.98, 240.32],
]);

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nвсе эталоны сошлись');
process.exit(fails ? 1 : 0);
