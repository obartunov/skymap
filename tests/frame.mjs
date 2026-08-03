/* deriveFrame: кадр — чистая функция состояния и окна.
   Три контракта, прибитые здесь:
     1) детерминизм — одно состояние даёт побитно один кадр;
     2) чистота — вывод кадра не трогает ни state, ни view;
     3) адаптер честен — updateView переписывает во view ровно то,
        что возвращает deriveFrame.
   Небесная часть (updateSky) сюда вольётся при переводе слоёв (шаг 8). */

import { readFileSync } from 'fs';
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

let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '').replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,view,cam,updateView,deriveFrame,computeLayout,createMoonObserver,drawBoundariesLayer};`;
new Function(src)();
const P = globalThis.__p;
P.view.w = 2000; P.view.h = 1400; P.view.topInset = 0; P.view.botInset = 0;

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const слепок = o => JSON.stringify(o, (k, v) => typeof v === 'function' ? 'fn' : v);

P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
P.state.observer.latitudeDeg = 43.7361; P.state.observer.longitudeEastDeg = 42.6675;
P.state.camera.mode = 'horizon'; P.state.camera.azimuthNorthDeg = 202;
P.state.camera.altitudeDeg = 20; P.state.camera.zoom = 1;
const окно = { w: 2000, h: 1400, topInset: 0, botInset: 0 };

/* 1. Детерминизм */
const к1 = P.deriveFrame(P.state, окно);
const к2 = P.deriveFrame(P.state, окно);
must(слепок(к1) === слепок(к2), 'одно состояние дало разные кадры');
console.log('  ok    детерминизм: два вывода побитно равны');

/* 2. Чистота: вывод кадра не трогает ни state, ни view */
const state0 = слепок(P.state), view0 = слепок(P.view);
P.deriveFrame(P.state, { w: 777, h: 555, topInset: 3, botInset: 7 });
must(слепок(P.state) === state0, 'deriveFrame изменил state');
must(слепок(P.view) === view0, 'deriveFrame изменил view — чужое окно просочилось');
console.log('  ok    чистота: state и view нетронуты, чужое окно не просочилось');

/* 3. Адаптер: updateView кладёт во view ровно кадр */
P.updateView();
for (const [часть, поля] of [
  ['projection', ['A11','A12','A21','A22','A23','A31','A32','A33','K','cx','cy','cut']],
  ['observerFrame', ['st','cth','sth','clat','slat','bodyR']]])
  for (const f of поля)
    must(слепок(P.view[f]) === слепок(к1[часть][f]),
         `view.${f} расходится с кадром: ${P.view[f]} против ${к1[часть][f]}`);
must(P.view.prec === к1.precession.prec, 'матрица прецессии во view — не из кадра');
console.log('  ok    адаптер: view совпадает с кадром поле в поле');

/* 4. Кадр честен и для Луны: наблюдатель из конструктора, ось тела в кадре */
Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0.674, longitudeEastDeg: 23.473 }));
const л = P.deriveFrame(P.state, окно);
must(л.observerFrame.bodyR !== null, 'лунная ось не попала в кадр');
must(Math.abs(л.observerFrame.st - к1.observerFrame.st) > 1e-6, 'лунное звёздное время совпало с земным');
console.log('  ok    Луна: ось тела и своё звёздное время в кадре');

/* 5. NaN не проходит границу окна */
const г = P.computeLayout({ w: 100, h: 50, topInset: undefined, botInset: NaN });
must(г.topInset === 0 && (г.botInset === 0 || Number.isFinite(г.botInset)),
     'NaN-отступы просочились сквозь computeLayout');
console.log('  ok    отступы: NaN гибнет на границе computeLayout');

/* 6. Слой на договоре: рисует свой кадр, глобали безучастны */
{
  Object.assign(P.state.observer, { body:"earth", latitudeDeg:55.8333, longitudeEastDeg:37.6167,
    air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });
  P.state.camera.mode = 'horizon'; P.state.camera.altitudeDeg = 25; P.state.camera.azimuthNorthDeg = 180;
  const холст = () => { const линии = []; return { линии,
    strokeStyle:'', lineWidth:0, beginPath(){}, stroke(){},
    moveTo(x,y){ линии.push(['m',x.toFixed(1),y.toFixed(1)]); },
    lineTo(x,y){ линии.push(['l',x.toFixed(1),y.toFixed(1)]); } }; };
  const дисплей = { layers: { bnd: true } };
  const кадрА = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 220;
  const кадрБ = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 180;
  const х1 = холст(); P.drawBoundariesLayer(х1, кадрА, дисплей);
  const х2 = холст(); P.drawBoundariesLayer(х2, кадрБ, дисплей);
  must(х1.линии.length > 100, 'слой границ ничего не нарисовал');
  must(JSON.stringify(х1.линии) !== JSON.stringify(х2.линии),
       'кадр другого вида дал тот же рисунок — слой читает не кадр');
  /* глобали безучастны: курочим и матрицу (азимут, наклон), и раскладку
     (размеры view) — утечка любого из глобальных входов обязана всплыть */
  P.cam.azimuthNorthDeg = 77; P.cam.altitudeDeg = 3;
  P.view.w = 640; P.view.h = 480; P.updateView();
  P.view.w = 2000; P.view.h = 1400;   // размеры вернуть, view внутри остался кривым
  const х3 = холст(); P.drawBoundariesLayer(х3, кадрА, дисплей);
  must(JSON.stringify(х3.линии) === JSON.stringify(х1.линии),
       'глобальный вид просочился в слой');
  P.updateView();   // прибрать за коверканьем
  const х4 = холст(); P.drawBoundariesLayer(х4, кадрА, { layers: { bnd: false } });
  must(х4.линии.length === 0, 'слой рисует при погашенном bnd');
  console.log('  ok    слой границ: рисует кадр, а не глобали; гаснет по display');
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nкадр чист');
process.exit(fails ? 1 : 0);
