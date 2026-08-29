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
src += `\nglobalThis.__p={state,cam,opt,rebuildFrame,deriveFrame,drawStarsLayer,STARS,setInputViewport,
  setSkyViewPreset,текущийВидНеба,звёздныйПрофильПереключить,setLight,setMagnitudeLimit,
  currentScene,encodeScene,decodeScene,applyScene,LAYER_KEYS,кадр:()=>frame};`;
new Function(src)();
const P = globalThis.__p;

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
/* «ok» печатается ТОЛЬКО если в этом разделе не было провалов: строка
   «ok» под строкой «ПРОВАЛ» читается как зелёная проверка и однажды уже
   ввела бы в заблуждение при красной пробе. */
let былоПровалов = 0;
const ok = (текст) => {
  if (fails === былоПровалов) console.log('  ok    ' + текст);
  былоПровалов = fails;
};
const вид = видДляСтенда(P, must);
вид(2000, 2000, 1, { top: 0, bot: 0 });
const окно = { w: 2000, h: 2000, cssW: 2000, cssH: 2000, dpr: 1 };
const пара = () => `${P.state.display.lighting}+${P.state.display.starProfile}`;

/* P5. УМОЛЧАНИЕ. Стоит ПЕРВЫМ и до любого пресета: сеанс здесь один, и
   после первого переключения умолчание уже не спросить. Оно намеренно
   учебное: ребёнок, открывший карту днём, должен увидеть звёздное небо,
   а не пустой светлый купол, о котором ещё надо догадаться. */
{
  must(пара() === 'catalog+learning', `умолчание сеанса ${пара()}`);
  must(P.текущийВидНеба() === 'learning', 'умолчание не опознано как учебный вид');
  ok('умолчание сеанса — учебный вид: catalog + learning');
}

/* P1. ПРЕСЕТ СТАВИТ ПАРУ, откуда бы ни начинали. */
{
  P.setLight('real');                       // нарочно смешанная пара
  must(пара() === 'realistic+learning', `подготовка дала ${пара()}`);
  P.setSkyViewPreset('learning');
  must(пара() === 'catalog+learning', `учебный пресет дал ${пара()}`);
  P.setSkyViewPreset('visible');
  must(пара() === 'realistic+eye', `«как видно» дал ${пара()}`);
  must(P.setSkyViewPreset('нетакого') === null, 'неизвестное имя не отвергнуто');
  must(пара() === 'realistic+eye', 'неизвестное имя всё-таки тронуло оси');
  ok('пресет ставит согласованную пару целиком');
}

/* P2. НЕТ СКРЫТОГО СВЯЗЫВАНИЯ. Пресет — команда «поставь пару сейчас», а
   не правило «впредь эти поля ходят вместе». Смешанная пара законна. */
{
  P.setSkyViewPreset('visible');
  P.звёздныйПрофильПереключить('learning');
  must(пара() === 'realistic+learning', `после смены профиля ${пара()}`);
  must(P.текущийВидНеба() === null, 'смешанная пара выдана за известный режим');
  P.rebuildFrame();
  must(пара() === 'realistic+learning', 'кадр «починил» пару обратно');
  ok('смешанная пара законна и никем не чинится');
}

/* P3. ПРЕСЕТ НЕ ТРОГАЕТ ЧУЖОГО. Нарочно пачкаем всё, что рядом. */
{
  P.opt.fig = false; P.opt.figNam = true; P.opt.stars = true;
  P.setMagnitudeLimit(6.5);
  P.cam.azimuthNorthDeg = 137; P.cam.altitudeDeg = 21; P.cam.dome = false; P.cam.fov = 90;
  P.cam.date = new Date(Date.UTC(2031, 2, 20, 5, 40));
  P.state.time.instant = new Date(Date.UTC(2031, 2, 20, 5, 40));
  Object.assign(P.state.observer, { latitudeDeg: 43.7361, longitudeEastDeg: 42.6675 });
  const снимок = () => JSON.stringify({
    слои: P.LAYER_KEYS.map(k => !!P.opt[k]),
    предел: P.state.display.magnitudeLimit,
    камера: [P.cam.azimuthNorthDeg, P.cam.altitudeDeg, P.cam.fov, !!P.cam.dome],
    дата: +P.cam.date, миг: +P.state.time.instant,
    место: [P.state.observer.latitudeDeg, P.state.observer.longitudeEastDeg],
    рефракция: P.state.display.refraction,
    след: JSON.stringify(P.state.display.trail),
  });
  const до = снимок();
  P.setSkyViewPreset('visible');
  must(снимок() === до, '«как видно» тронул чужое состояние');
  P.setSkyViewPreset('learning');
  must(снимок() === до, 'учебный пресет тронул чужое состояние');
  ok('пресет меняет ровно две оси, остальное нетронуто');
}

/* P4. СЦЕНА НЕ НОРМАЛИЗУЕТСЯ. Ссылка везёт две настоящие оси (light и
   sp), а не имя пресета: иначе четыре законные комбинации перестали бы
   воспроизводиться у получателя. */
{
  P.setLight('real');
  P.звёздныйПрофильПереключить('learning');
  must(пара() === 'realistic+learning', 'подготовка сцены не удалась');
  const строка = P.encodeScene(P.currentScene());
  P.setSkyViewPreset('learning');
  must(пара() === 'catalog+learning', 'сброс перед применением не удался');
  const разбор = P.decodeScene(строка);
  must(!разбор.error, `сцена не разобралась: ${разбор.error || ''}`);
  P.applyScene(разбор.scene);
  must(пара() === 'realistic+learning', `сцена приведена к пресету: ${пара()}`);
  ok('сцена везёт две оси и не нормализуется пресетом');
}

/* P6. НАБЛЮДАЕМОЕ СЛЕДСТВИЕ, а не только флаги: смотрим ВЫХОД слоя
   звёзд. Астрономия у режимов одна — меняется лишь то, различимо ли
   светило на фоне неба. */
{
  Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361,
    longitudeEastDeg:42.6675, air:true, pole:null, spin:null,
    rotationPeriodMs:null, offset:null });
  P.cam.dome = false; P.cam.fov = 120;
  P.cam.azimuthNorthDeg = 0; P.cam.altitudeDeg = 43.7;
  P.opt.stars = true;
  P.setMagnitudeLimit(5.0);
  const холст = () => {
    const д = [];
    const o = { globalAlpha: 1, fillStyle: '', _p: null,
      save(){}, restore(){}, beginPath(){ o._p = null; },
      arc(x,y,r){ o._p = {x,y,r}; }, fill(){ if (o._p) д.push({ ...o._p, a: o.globalAlpha }); },
      moveTo(){}, lineTo(){}, stroke(){}, closePath(){} };
    return { c: o, д };
  };
  const снять = (когда, режим) => {
    P.state.time.instant = new Date(когда);
    P.setSkyViewPreset(режим);
    const кадр = P.deriveFrame(P.state, окно);
    const х = холст();
    P.drawStarsLayer(х.c, кадр, P.state.display);
    return { звёзд: х.д.length, mlim: кадр.sky.mlim, sunAlt: кадр.sky.sunAlt };
  };
  const ПОЛДЕНЬ = Date.UTC(2026, 7, 3, 9, 20);
  const у = снять(ПОЛДЕНЬ, 'learning'), в = снять(ПОЛДЕНЬ, 'visible');
  must(Math.abs(у.sunAlt - в.sunAlt) < 1e-9, 'у режимов разошлась астрономия Солнца');
  must(у.звёзд > 100, `днём в учебном виде звёзд ${у.звёзд}`);
  must(в.звёзд === 0, `днём в «как видно» осталось звёзд: ${в.звёзд}`);
  must(в.mlim < 0 && у.mlim === 5.0, `предел: учебный ${у.mlim}, «как видно» ${в.mlim}`);

  const СУМЕРКИ = Date.UTC(2026, 7, 3, 1, 30);       // Солнце −5.6°
  const у2 = снять(СУМЕРКИ, 'learning'), в2 = снять(СУМЕРКИ, 'visible');
  must(в2.звёзд > 0, 'в гражданские сумерки «как видно» не показало ни одной звезды');
  must(в2.звёзд < у2.звёзд, `сумерки: ${в2.звёзд} против ${у2.звёзд} в учебном`);

  const НОЧЬ = Date.UTC(2026, 7, 3, 21, 20);
  const у3 = снять(НОЧЬ, 'learning'), в3 = снять(НОЧЬ, 'visible');
  must(у3.звёзд > 0 && в3.звёзд > 0, 'ночью звёзды пропали в одном из режимов');
  ok(`полдень ${у.звёзд}→${в.звёзд}, сумерки ${у2.звёзд}→${в2.звёзд}, `
     + `ночь ${у3.звёзд}→${в3.звёзд} звёзд`);
}

/* P7. «СВОЙ ВИД» — СТАТУС, А НЕ ПРЕСЕТ. Обозначение выводится из пары;
   операции «применить свой вид» быть не должно, применять там нечего.
   Проверяем и то, что дверь не расширилась незаметно: имён ровно два. */
{
  P.setSkyViewPreset('visible');
  P.звёздныйПрофильПереключить('learning');          // законная смешанная пара
  must(P.текущийВидНеба() === null, 'смешанная пара названа известным режимом');
  for (const имя of ['custom', 'свой', 'Свой вид', 'none', '', null, undefined]){
    must(P.setSkyViewPreset(имя) === null, `дверь приняла имя «${имя}»`);
    must(пара() === 'realistic+learning', `имя «${имя}» тронуло оси`);
  }
  /* И обратный конец: из «своего вида» человек обязан выйти в НАСТОЯЩИЙ
     пресет, а не остаться в промежутке. */
  must(P.setSkyViewPreset('learning') === 'learning', 'выход из своего вида не сработал');
  must(пара() === 'catalog+learning', `выход дал ${пара()}`);
  ok('«свой вид» только выводится: дверь знает ровно два имени');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nвид неба: пресеты держат договор');
process.exit(fails ? 1 : 0);
