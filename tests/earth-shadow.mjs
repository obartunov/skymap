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
src += `\nglobalThis.__p={state,cam,opt,rebuildFrame,deriveFrame,drawStarsLayer,drawAntitwilightLayer,
  drawEclipticLayer,drawHorizonLineLayer,setInputViewport,setSkyViewPreset,setLight,setMagnitudeLimit,
  shadowBoundaryDeg,shadowCoversSky,shadowPresentationWeight,deriveEarthShadowBands,
  ТЕНЬ_ОБОЛОЧКИ_КМ,кадр:()=>frame};`;
new Function(src)();
const P = globalThis.__p;

let fails = 0, былоПровалов = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === былоПровалов) console.log('  ok    ' + t); былоПровалов = fails; };
const вид = видДляСтенда(P, must);
вид(1200, 1200, 1, { top: 0, bot: 0 });
const окно = { w: 1200, h: 1200, cssW: 1200, cssH: 1200, dpr: 1 };

/* G1. ГЕОМЕТРИЯ БЕЗ КАМЕРЫ. Инварианты из EARTH-SHADOW-GEOMETRY-RECON. */
{
  for (const H of P.ТЕНЬ_ОБОЛОЧКИ_КМ){
    const b = P.shadowBoundaryDeg(0, 0, H);
    must(b !== null && Math.abs(b) < 0.01, `при sunAlt=0 и H=${H} граница ${b}, а не горизонт`);
  }
  let пред = -1;
  for (const a of [-0.5,-1,-1.5,-2,-2.5,-3]){
    const b = P.shadowBoundaryDeg(a, 0, 15);
    must(b !== null && b > пред, `граница не поднялась при sunAlt=${a}: ${b} после ${пред}`);
    пред = b;
  }
  let выше = P.shadowBoundaryDeg(-2, 0, 15);
  for (const dz of [15, 30, 45, 60, 75]){
    const b = P.shadowBoundaryDeg(-2, dz, 15);
    must(b !== null && b < выше, `при Δaz=${dz} граница не опустилась: ${b} против ${выше}`);
    выше = b;
  }
  must(P.shadowBoundaryDeg(-2, 75, 15) < 0, 'дуга не уходит под горизонт по краям');
  /* Существенная зависимость от H — то, чего не было у отозванной
     плоской формулы: она давала бы 2.00 при любой оболочке. */
  const поH = P.ТЕНЬ_ОБОЛОЧКИ_КМ.map(H => P.shadowBoundaryDeg(-2, 0, H));
  must(поH.every(b => b !== null), 'при sunAlt=-2 нашлась не всякая оболочка');
  must(поH[0] - поH[поH.length-1] > 1.5,
       `разброс по оболочкам всего ${(поH[0]-поH[поH.length-1]).toFixed(2)}°`);
  must(поH.every((b,i) => i === 0 || b < поH[i-1]), 'граница не убывает с ростом H');
  ok(`sunAlt=0 → горизонт; −2° даёт ${поH.map(b=>b.toFixed(2)).join(' / ')} для ${P.ТЕНЬ_ОБОЛОЧКИ_КМ.join('/')} км`);
}

/* G1b. ОБРЫВА НЕТ. Геометрия существует всегда, а показ гаснет ПЛАВНО.
   Проверка стоит именно против «if sunAlt < −6: return»: через год такую
   строку прочли бы как «тени физически больше нет». */
{
  must(P.shadowBoundaryDeg(-8, 0, 80) > 30, 'при sunAlt=-8 геометрия исчезла');
  must(P.shadowBoundaryDeg(-12, 0, 80) === null && P.shadowCoversSky(-12, 0, 80),
       'при sunAlt=-12 оболочка 80 км не признана целиком затенённой');
  const w = (a) => P.shadowPresentationWeight(a);
  must(w(-9) > 0 && w(-12) > 0, 'огибающая показа обрублена в ноль');
  for (const a of [-3, -5, -6, -7, -8, -10]){
    const скачок = Math.abs(w(a - 0.02) - w(a + 0.02));
    must(скачок < 0.02, `у огибающей уступ при sunAlt=${a}: ${скачок.toFixed(3)}`);
  }
  must(w(-2) > w(-6) && w(-6) > w(-10), 'огибающая не убывает с глубиной сумерек');
  ok(`огибающая плавная: вес ${[-1,-2,-4,-6,-8,-10].map(a=>w(a).toFixed(2)).join(' / ')} при −1…−10°`);
}

/* G2. НЕЗАВИСИМЫЙ ОРАКУЛ. Тень накрывает зенит оболочки при
   |sunAlt| ≈ √(2H/R). Формула в производственном коде НЕ живёт — иначе
   проверка сверяла бы модель сама с собой. */
{
  const R = 6371, D = Math.PI/180;
  for (const H of [8, 15, 30, 80]){
    let a = 0;
    while (a > -20 && !P.shadowCoversSky(a, 0, H)) a -= 0.01;
    const оракул = -Math.sqrt(2*H/R)/D;
    must(Math.abs(a - оракул) < 0.06,
         `H=${H}: модель ${a.toFixed(2)}°, оракул ${оракул.toFixed(2)}°`);
  }
  ok('критическая высота Солнца сходится с √(2H/R) для четырёх оболочек');
}

/* G3. КАМЕРЫ В СМЫСЛОВОМ СЧЁТЕ НЕТ. Два разных положения камеры — те же
   полосы до последней цифры. */
{
  Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361,
    longitudeEastDeg:42.6675, air:true, pole:null, spin:null,
    rotationPeriodMs:null, offset:null });
  P.setSkyViewPreset('visible');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 16, 40));
  P.cam.dome = true; P.cam.azimuthNorthDeg = 90; P.cam.altitudeDeg = 10;
  const A = P.deriveFrame(P.state, окно).sky.earthShadow;
  P.cam.azimuthNorthDeg = 250; P.cam.altitudeDeg = 60;
  const B = P.deriveFrame(P.state, окно).sky.earthShadow;
  must(A && B, 'тени нет в кадре вовсе');
  must(JSON.stringify(A) === JSON.stringify(B), 'полосы зависят от камеры');
  ok(`камера не входит в счёт: ${A.bands.length} полос, антисолнечный азимут ${A.antiAzDeg.toFixed(1)}°`);
}

/* G4. ВОРОТА. Тень возникает из времени, места и воздуха, а не из
   галочки: своего ключа слоя у неё нет вовсе. */
{
  const холст = () => {
    const о = { globalAlpha: 1, fillStyle: '', заливок: 0,
      save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){},
      fill(){ о.заливок++; }, arc(){}, stroke(){} };
    return о;
  };
  const нарисовано = () => {
    const c = холст();
    P.drawAntitwilightLayer(c, P.deriveFrame(P.state, окно), P.state.display);
    return c.заливок;
  };
  P.cam.dome = true; P.cam.azimuthNorthDeg = 90; P.cam.altitudeDeg = 10;
  P.setSkyViewPreset('visible');
  const сТенью = нарисовано();
  must(сТенью > 0, 'в «Как видно» тень не нарисована вовсе');
  P.setSkyViewPreset('learning');
  must(нарисовано() === 0, 'в учебном виде тень всё равно рисуется');
  P.setSkyViewPreset('visible');
  P.state.observer.air = false;
  must(нарисовано() === 0, 'на теле без атмосферы тень всё равно рисуется');
  P.state.observer.air = true;
  P.cam.dome = false;
  must(нарисовано() === 0, 'в Карте тень рисуется, хотя milestone — только Горизонт');
  P.cam.dome = true;
  must(нарисовано() === сТенью, 'после возврата ворот тень не вернулась');
  ok(`ворота держат: ${сТенью} заливок в «Как видно», 0 в учебном, без воздуха и в Карте`);
}

/* Общая мастерская для кадровых проверок: КГО, вечер 3 августа 2026,
   заход в 16:26 UT. Камера смотрит в антисолнечную сторону. */
const МЕСТО = () => Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361,
  longitudeEastDeg:42.6675, air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });
function холстСледом(){
  const о = { globalAlpha: 1, fillStyle: '', lineWidth: 1, strokeStyle: '',
    заливок: 0, точки: [], дуги: [], штрихов: 0, _p: null,
    save(){}, restore(){}, beginPath(){ о._p = null; },
    moveTo(x,y){ о.точки.push([x,y]); }, lineTo(x,y){ о.точки.push([x,y]); },
    closePath(){}, fill(){ о.заливок++; if (о._p) о.дуги.push({...о._p, a:о.globalAlpha}); },
    arc(x,y,r){ о._p = {x,y,r}; }, stroke(){ о.штрихов++; },
    ellipse(){}, rect(){}, fillRect(){}, fillText(){}, measureText(){ return {width:7}; },
    createLinearGradient(){ return { addColorStop(){} }; },
    createRadialGradient(){ return { addColorStop(){} }; } };
  return о;
}
function кадрВ(msUTC, аз){
  P.state.time.instant = new Date(msUTC);
  P.cam.dome = true; P.cam.azimuthNorthDeg = аз; P.cam.altitudeDeg = 12;
  return P.deriveFrame(P.state, окно);
}

/* T1. ГЛАВНАЯ ПРОВЕРКА: граница ДВИЖЕТСЯ вверх, а не просто густеет.
   Меряем и смысл (градусы), и пиксель (верхний край заливки). */
{
  МЕСТО(); P.setSkyViewPreset('visible');
  const моменты = [Date.UTC(2026,7,3,16,32), Date.UTC(2026,7,3,16,37), Date.UTC(2026,7,3,16,42)];
  const снято = моменты.map(ms => {
    const f = кадрВ(ms, 116);
    const т = f.sky.earthShadow;
    /* Смысловой верх — наибольшая верхняя высота у антисолнечного
       азимута, то есть граница самой низкой оболочки. */
    const смысл = Math.max(...т.bands.flatMap(b => b.samples
      .filter(s => Math.abs(((s.azDeg - т.antiAzDeg + 540)%360) - 180) < 2)
      .map(s => s.upperAltDeg)));
    const c = холстСледом();
    P.drawAntitwilightLayer(c, f, P.state.display);
    const пиксель = Math.min(...c.точки.map(p => p[1]));   // верх экрана — меньший y
    return { sunAlt: f.sky.sunAlt, смысл, пиксель, заливок: c.заливок };
  });
  must(снято[0].смысл < снято[1].смысл && снято[1].смысл < снято[2].смысл,
       `смысловая граница не поднимается: ${снято.map(s=>s.смысл.toFixed(2)).join(' → ')}`);
  must(снято[0].пиксель > снято[1].пиксель && снято[1].пиксель > снято[2].пиксель,
       `пиксельная граница не поднимается: ${снято.map(s=>s.пиксель.toFixed(0)).join(' → ')}`);
  ok('граница движется: ' + снято.map(s =>
      `${s.sunAlt.toFixed(1)}° → ${s.смысл.toFixed(1)}° (y ${s.пиксель.toFixed(0)})`).join(', '));
}

/* A1. АЗИМУТ: дуга самая высокая против Солнца и садится по сторонам.
   Проверка СМЫСЛОВАЯ — по кадру, а не по пикселям. */
{
  МЕСТО(); P.setSkyViewPreset('visible');
  const т = кадрВ(Date.UTC(2026,7,3,16,40), 116).sky.earthShadow;
  const верхПри = (dz) => {
    const цель = ((т.antiAzDeg + dz)%360 + 360)%360;
    const рядом = т.bands.flatMap(b => b.samples)
      .filter(s => Math.abs(((s.azDeg - цель + 540)%360) - 180) < 1.6);
    return рядом.length ? Math.max(...рядом.map(s => s.upperAltDeg)) : 0;
  };
  const ряд = [0, 15, 30, 45, 60, 75].map(верхПри);
  must(ряд.every((v,i) => i === 0 || v < ряд[i-1] + 1e-9),
       `дуга не убывает по азимуту: ${ряд.map(v=>v.toFixed(2)).join(' ')}`);
  must(ряд[0] > 0.5, 'против Солнца тени нет');
  must(верхПри(90) === 0 || верхПри(90) < ряд[0]/3, 'по краям дуга не садится к горизонту');
  ok(`дуга по азимуту: ${ряд.map(v=>v.toFixed(2)).join(' / ')} при Δaz 0…75°`);
}

/* P1. БЕЗОПАСНОСТЬ ПЕРЕДНЕГО ПЛАНА. Тень — фон, а не занавеска: всё, что
   рисуется ПОСЛЕ неё, обязано лечь тем же самым. Сравниваем следы
   эклиптики, линии горизонта и звёзд при тени включённой и выключенной. */
{
  МЕСТО(); P.setSkyViewPreset('visible');
  P.opt.stars = true; P.opt.ecl = true;
  const слепок = (сТенью) => {
    const f = кадрВ(Date.UTC(2026,7,3,16,37), 116);
    const c = холстСледом();
    if (сТенью) P.drawAntitwilightLayer(c, f, P.state.display);
    const фон = { заливок: c.заливок, точек: c.точки.length };
    c.точки.length = 0; c.дуги.length = 0; c.штрихов = 0;
    P.drawEclipticLayer(c, f, P.state.display);
    P.drawHorizonLineLayer(c, f, P.state.display);
    P.drawStarsLayer(c, f, P.state.display);
    return { фон, передний: JSON.stringify({ точки: c.точки, дуги: c.дуги, штрихов: c.штрихов }) };
  };
  const без = слепок(false), с = слепок(true);
  must(с.фон.заливок > 0 && без.фон.заливок === 0, 'тень не различает включение');
  must(с.передний === без.передний,
       'передний план изменился от появления тени — заливка съела уже нарисованное');
  ok(`фон ${с.фон.заливок} заливок, передний план побайтно тот же (${с.передний.length} знаков следа)`);
}

/* P2. ПОРЯДОК В САМОМ ПРИБОРЕ. Проверка выше сравнивает следы в том
   порядке, который задаёт стенд; а фоном тень будет только если и draw()
   зовёт её ДО переднего плана. Смотрим в собранный исходник. */
{
  const тело = src.slice(src.indexOf('function draw('));
  const где = (имя) => тело.indexOf(имя + '(ctx');
  const тень = где('drawAntitwilightLayer');
  must(тень > 0, 'draw() не зовёт слой тени вовсе');
  for (const после of ['drawMilkyWayLayer','drawEclipticLayer','drawEquatorLayer',
                       'drawMeridianLayer','drawFiguresLayer','drawStarsLayer',
                       'drawGroundLayer','drawHorizonLineLayer']){
    const п = где(после);
    must(п > тень, `${после} рисуется РАНЬШЕ тени — тень станет занавеской`);
  }
  ok('в draw() тень идёт до Млечного Пути, линий, звёзд, земли и горизонта');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nтень Земли: договор держится');
process.exit(fails ? 1 : 0);
