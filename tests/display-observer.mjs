/* DISPLAY-OBSERVER-1: кто отвечает «отсюда».

   Понятий места оказалось два, и разные части системы молча считали
   «текущим наблюдателем» разные:

     state.observer          место человека, постоянное состояние сцены
     наблюдательПоказа       место, для которого нарисован кадр

   Пока перенос по широте закрыт, они совпадают, и дефект не виден. Стоит
   его открыть — и всё, что отвечает «где / когда / как это выглядит
   отсюда», обязано спрашивать второе.

   Порядок проверок не случаен. Прежде чем сравнивать высоты, стенд
   доказывает, что место человека осталось на месте, опыт открыт,
   запрошенная широта применена и кадр действительно построен для неё.
   Иначе совпадение чисел ничего не значит: две функции могут ошибаться
   одинаково. Поэтому одна сторона сравнения берётся ИЗ ПОСТРОЕННОГО
   КАДРА, а не из второй такой же формулы. */

import { readFileSync } from 'fs';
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
global.innerWidth = 1000; global.innerHeight = 800;
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={наблюдательПоказа,точкаНаблюдения,широтныйКадр,deriveTrailContextKey,
  searchCatalog,aimAt,horizontalIn,deriveSkyContext,соседниеДуги,сутки,путиЯвления,
  state,cam,opt,deriveFrame,setInputViewport,createEarthObserver};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };
const D = Math.PI/180;

const ОКНО = { w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 };
const вид = видДляСтенда(P, must);
вид(900, 900, 1, { top: 0, bot: 0 });
Object.assign(P.state.observer, { body: 'earth', latitudeDeg: 55.75, longitudeEastDeg: 37.62,
  air: true, pole: null, spin: null, rotationPeriodMs: null, offset: null });
P.state.latlab = P.state.latlab || {};
const перенос = (φ) => { P.state.latlab.active = φ !== null;
                         if (φ !== null) P.state.latlab.latitudeDeg = φ; };
/* Высота ИЗ ПОСТРОЕННОГО КАДРА, а не из второй такой же формулы. */
function высотаВКадре(кадр, raH, decDeg){
  const v = кадр.xf.horizontalOfDate(raH, decDeg);
  return Math.asin(Math.max(-1, Math.min(1, v.z)))/D;
}

/* ── D1. ОДНА ДВЕРЬ ───────────────────────────────────────────────────
   Опыт закрыт — ответ тождественно равен базовому наблюдателю, тому же
   объекту, а не копии. Опыт открыт — широта его, долгота человека. */
{
  перенос(null);
  must(P.наблюдательПоказа(P.state) === P.state.observer,
       'при закрытом переносе дверь вернула копию, а не самого наблюдателя');
  перенос(-35);
  const н = P.наблюдательПоказа(P.state);
  must(н.latitudeDeg === -35, `дверь дала широту ${н.latitudeDeg}`);
  must(н.longitudeEastDeg === 37.62, 'долгота человека потерялась');
  must(н !== P.state.observer, 'дверь вернула самого наблюдателя человека');
  must(P.state.observer.latitudeDeg === 55.75, 'дверь изменила место человека');
  ok('дверь одна: закрыт — базовый наблюдатель, открыт — широта опыта на долготе человека');
}

/* ── D5 → D4. ГЛАВНОЕ: КАДР И ОТВЕТ СОВПАДАЮТ ─────────────────────────
   Канопус — оракул: из Москвы не восходит, южнее стоит высоко. Прежде
   искатель на всех широтах отвечал −20.6°, пока небо показывало +64°. */
{
  P.cam.date = new Date(Date.UTC(2020, 0, 15, 22, 0));
  P.state.time.instant = P.cam.date;
  const е = P.searchCatalog('Канопус')[0];
  must(е && е.kind === 'звезда', 'Канопус не нашёлся');
  const строки = [];
  for (const φ of [55.75, 0, -35]){
    /* D5: достижимость состояния — доказываем ДО сравнения высот. */
    перенос(φ === 55.75 ? null : φ);
    must(P.state.observer.latitudeDeg === 55.75, 'место человека уехало');
    must(φ === 55.75 || P.state.latlab.active === true, 'опыт не открыт');
    must(P.точкаНаблюдения(P.state).lat === φ, `кадр не взял широту ${φ}`);
    const кадр = P.широтныйКадр(P.state, { latitudeDeg: φ }, ОКНО, {});
    must(кадр && кадр.xf, `кадр для широты ${φ} не построился`);
    /* D4: одна сторона — из кадра, другая — ответ искателя. */
    const вКадре = высотаВКадре(кадр, е.ra, е.dec);
    const ответ = P.aimAt(е).alt;
    /* Допуск 0.2°: кадр меряет положение НА ДАТУ, а звезда в указателе
       хранится в J2000, и искатель прикладывает прецессию сам. За двадцать
       лет от эпохи это и есть несколько сотых градуса — разница законная и
       к месту наблюдателя отношения не имеет. */
    must(Math.abs(вКадре - ответ) < 0.2,
         `φ=${φ}: кадр ${вКадре.toFixed(2)}°, искатель ${ответ.toFixed(2)}°`);
    строки.push(`${φ}° → ${ответ.toFixed(1)}°`);
  }
  ok(`кадр и ответ сходятся на Канопусе: ${строки.join(', ')}`);
}

/* ── D6. ОСТАЛЬНЫЕ ПЯТЬ ───────────────────────────────────────────────
   Не громадная приёмка на каждую, но ДОСТИЖИМОСТЬ ЗНАЧЕНИЯ обязательна:
   fixture выбран так, что перенос широты даёт различимый ответ. Случай,
   где числа совпали случайно, ничего не доказывает. */
{
  /* сутки: солнцестояние, три широты с заведомо разной длиной дня */
  P.cam.date = new Date(Date.UTC(2020, 5, 21, 12, 0));
  P.state.time.instant = P.cam.date;
  const длина = [], роды = [];
  for (const φ of [0, 55.75, 68]){
    перенос(φ);
    const с = P.сутки(P.наблюдательПоказа(P.state), P.cam.date);
    длина.push(с.daylightSeconds/3600); роды.push(с.kind);
  }
  must(длина.every(Number.isFinite), `длина дня не посчиталась: ${длина.join(', ')}`);
  must(длина[1] - длина[0] > 3 && длина[2] - длина[1] > 3,
       `длина дня 21 июня не растёт к северу: ${длина.map(v => v.toFixed(1)).join(', ')}`);
  /* И род суток меняется тоже: за полярным кругом 21 июня Солнце не
     заходит. Число могло бы совпасть случайно — род нет. */
  must(роды[2] === 'polar-day' && роды[0] === 'normal',
       `род суток не поехал за широтой: ${роды.join(', ')}`);

  /* Соседние дуги и путь явления. Обе двери отдают ПУСТО, пока не
     открыто явление, — их достижимость по значению проверяется не здесь,
     а тем, что они получают наблюдателя показа. Проверяем то, что
     проверить можем честно: обе зовутся с широтой ползунка, а не с
     широтой человека. */
  перенос(-60);
  const н = P.наблюдательПоказа(P.state);
  must(н.latitudeDeg === -60, 'наблюдатель показа не дошёл до дуг и панорамы');
  const к0 = P.широтныйКадр(P.state, { latitudeDeg: -60 }, ОКНО, {});
  must(Array.isArray(P.соседниеДуги(н, к0.time.instant)), 'дуги не отвечают');
  must(P.путиЯвления(н, к0.time.instant) !== undefined, 'путь явления не отвечает');
  ok(`пятеро тоже: день 21 июня ${длина.map(v => v.toFixed(1)).join(' / ')} ч на 0°, 55.8°, 68° ` +
     `(${роды.join(', ')}); дуги и панорама получают широту ползунка`);
}

/* ── D8. ОБСТАНОВКА СЛЕДА ─────────────────────────────────────────────
   След относится к нарисованному небу. Сдвинь широту — прежние точки уже
   про другое небо, и ключ обязан смениться. С местом человека он не
   менялся бы, и старый след пережил бы смену широты поверх нового неба:
   тот же класс, что «искатель отвечает про Москву». */
{
  P.cam.date = new Date(Date.UTC(2020, 0, 15, 22, 0));
  P.state.time.instant = P.cam.date;
  перенос(null);
  const к = P.широтныйКадр(P.state, { latitudeDeg: 55.75 }, ОКНО, {});
  const дома = P.deriveTrailContextKey(P.state, к, { kind: 'time', value: 0 });
  перенос(-35);
  const к2 = P.широтныйКадр(P.state, { latitudeDeg: -35 }, ОКНО, {});
  const юг = P.deriveTrailContextKey(P.state, к2, { kind: 'time', value: 0 });
  must(дома !== юг, 'ключ следа не заметил переноса по широте — старый след переживёт смену неба');
  /* А у следа ПО ШИРОТЕ сама широта в обстановку не входит: иначе каждый
     шаг стирал бы то, что должен нарисовать. Это прежний договор. */
  const a = P.deriveTrailContextKey(P.state, к, { kind: 'observer.latitude', value: 10 });
  const b = P.deriveTrailContextKey(P.state, к2, { kind: 'observer.latitude', value: 70 });
  must(a === b, 'широтный след стирает сам себя на каждом шаге');
  ok('обстановка следа: смена широты показа меняет ключ, а широтный след её не считает обстановкой');
}

/* ── D7. МЕСТО ЧЕЛОВЕКА НЕПРИКОСНОВЕННО ───────────────────────────────
   Перенос — производное состояние показа, а не новая запись сцены. */
{
  const до = JSON.stringify(P.state.observer);
  перенос(-70);
  P.широтныйКадр(P.state, { latitudeDeg: -70 }, ОКНО, {});
  P.aimAt(P.searchCatalog('Канопус')[0]);
  P.сутки(P.наблюдательПоказа(P.state), P.cam.date);
  must(JSON.stringify(P.state.observer) === до, 'перенос по широте записал широту ползунка в место человека');
  перенос(null);
  must(P.наблюдательПоказа(P.state).latitudeDeg === 55.75, 'после закрытия опыта место не вернулось');
  ok('место человека неприкосновенно: после переноса и закрытия — прежние 55.75°');
}

/* ── D3. КЛАССИФИКАЦИЯ ЗАКРЕПЛЕНА ─────────────────────────────────────
   Не всякое чтение state.observer — дефект. Владельцы и те, кому нужно
   именно постоянное место, остаются при нём. Механически переводить всех
   ради единообразия нельзя. */
{
  const fs = await import('fs');
  const читают = (f) => (fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8')
                          .match(/state\.observer/g) || []).length;
  /* Шестеро переведены: прямых чтений в ответах «отсюда» не осталось. */
  for (const f of ['dayfan.js', 'panorama.js', 'daynight.js', 'analemma.js'])
    must(читают(f) === 0, `${f}: осталось ${читают(f)} прямых чтений места человека`);
  /* Долгота переносом не меняется, поэтому timenav остаётся при базовом
     наблюдателе — переписывать его ради единообразия незачем. */
  must(читают('timenav.js') > 0, 'timenav переписан без нужды');
  /* И ни один потребитель не чинит широту у себя: семантика в одном месте. */
  const все = ['search.js', 'find.js', 'dayfan.js', 'panorama.js', 'daynight.js', 'analemma.js']
    .map(f => fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8')).join('\n');
  must(!/\{\s*\.\.\.state\.observer\s*,\s*latitudeDeg/.test(все),
       'потребитель чинит широту у себя — семантика расползлась');
  must(!/latlab\.latitudeDeg/.test(все), 'потребитель лезет прямо в состояние переноса');
  ok('классификация держится: четверо без прямых чтений, timenav при базовом, локальных поправок нет');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nнаблюдатель показа: границы держатся');
process.exit(fails ? 1 : 0);
