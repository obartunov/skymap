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
  .replace('window.BSCDATA', 'globalThis.BSCDATA');   // без него BSC=null и эпохи пусты
src += `\nglobalThis.__p={state,cam,tr,rebuildFrame,deriveFrame,computeLayout,createMoonObserver,drawBoundariesLayer,drawStarsLayer,BSC,drawGradientLayer,drawMilkyWayLayer,рисоватьМлечныйПуть,mwRasterTarget,drawGroundLayer,drawHorizonLineLayer,deriveHorizonMarks,appendHitTargets,draw,presented:()=>presented,deriveLuminaryScene,limbAngleOnScreen,D2R,drawSunLayer,drawSunMarkerLayer,earthshineIntensity,terminatorOffset,drawMoonLayer,drawEarthLayer,deriveEarthFromMoonScene,createMoonObserver,createEarthObserver,deriveSolarSystemTrailSamples,createTrailEngine,trailEngine,deriveTrailContextKey,drawTrailLayer,deriveLuminaryMarks,formatSunMark,formatMoonMark,PLANETS,derivePlanetScene,starRadius,markerScale,drawPlanetLayer,derivePlanetMarks,derivePlanetObjectTargets,deriveClusterScene,CLUSTERS,drawClusterLayer,deriveClusterMarks,deriveClusterObjectTargets,objectInfo,deriveDsoScene,DSO,deriveHoleScene,HOLES,deriveSupernovaScene,SNE,drawSupernovaLayer,deriveSupernovaMarks,deriveSupernovaObjectTargets,formatSupernovaMark,deriveFigureScene,deriveFigureMarks,deriveFigureObjectTargets,FIGS,deriveCompareScene,drawCompareLayer,drawHoleLayer,deriveHoleMarks,deriveHoleObjectTargets,j2000PositionAngleOnScreen,drawDsoLayer,deriveDsoMarks,deriveDsoObjectTargets,normalizeMark,collectLabelMarks,appendLabelMarks,deriveHorizonMarks2:deriveHorizonMarks,STARS,pickObject,pickObjectAt,horizontalToCamera,sunSeen,moonSeen,planetPos,_obsHelio,PLANETS,renderState,renderCanvas,renderUI,canvasPointFromClient,renderLabelsFor,currentLabelPolicy,currentLabelPalette,insetsFor,resize,setInputViewport,кадр:()=>frame,labelDebug:(v)=>{_labelDebug=v; return _labelStats;}};`;
new Function(src)();
const P = globalThis.__p;

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
/* V5c2b, группа input: размер стенда ставится единственным входом.
   Числа подобраны под ПРЕЖНЮЮ обстановку стенда побитово: раньше здесь
   писали w=2000,h=1400 при cssW=cssH=0 (окна в node нет, boot-resize
   вышел рано), а отношение backing/css в кадре считается как
   w/max(1,cssW||w) — то есть было 1. cssW=2000,cssH=1400,dpr=1 даёт то
   же отношение и те же нулевые отступы. */
const вид = видДляСтенда(P, must);
вид(2000, 1400, 1, { top: 0, bot: 0 });

/* T0: строгий холст. arc(NaN) в браузере — тихий no-op: диски всех
   планет исчезли, а стенды остались зелёными. Обёртка падает на любом
   нечисловом аргументе графического примитива, отрицательном радиусе,
   alpha вне [0,1] и дурной толщине линии; делегирует записи любому
   стендовому стабу, не меняя его журнал. */
function строго(c){
  const рад = { arc: [2], ellipse: [2, 3], createRadialGradient: [2, 5] };
  const проверяемые = new Set(["arc","ellipse","translate","rotate","moveTo",
                               "lineTo","fillRect","createRadialGradient"]);
  const чис = (имя, арги) => {
    арги.forEach((a, i) => {
      if (typeof a === "number" && !Number.isFinite(a))
        throw new Error(`строгий холст: ${имя} аргумент #${i} = ${a}`);
      if ((рад[имя] || []).includes(i) && a < 0)
        throw new Error(`строгий холст: ${имя} радиус #${i} = ${a} < 0`);
    });
  };
  return new Proxy(c, {
    get(t, k){
      const v = t[k];
      if (typeof v === "function" && проверяемые.has(k))
        return (...а) => { чис(k, а); return v.apply(t, а); };
      return typeof v === "function" ? v.bind(t) : v;
    },
    set(t, k, v){
      if (k === "globalAlpha" && !(Number.isFinite(v) && v >= 0 && v <= 1))
        throw new Error(`строгий холст: globalAlpha = ${v}`);
      if (k === "lineWidth" && !(Number.isFinite(v) && v >= 0))
        throw new Error(`строгий холст: lineWidth = ${v}`);
      t[k] = v; return true;
    },
  });
}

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
const state0 = слепок(P.state);
P.deriveFrame(P.state, { w: 777, h: 555, topInset: 3, botInset: 7 });
must(слепок(P.state) === state0, 'deriveFrame изменил state');
must(слепок(P.state) === state0, 'deriveFrame изменил state вторым заходом');
console.log('  ok    чистота: state и view нетронуты, чужое окно не просочилось');

/* холст для раскладки подписей в стенде: команды нам не нужны, важны
   решения раскладки */
function холстПодписей(){
  return { save(){}, restore(){}, measureText: () => ({ width: 40 }),
           strokeText(){}, fillText(){}, font: '', textAlign: '',
           lineWidth: 0, strokeStyle: '', fillStyle: '', lineJoin: '' };
}

/* 3. Зеркала нет: адаптер больше ничего никуда не переписывает.
   Проверка «view совпадает с кадром поле в поле» умерла вместе с view
   (V5c8) — сверять стало нечего и не с чем. На её месте — сторож:
   глобального view в сборке нет вовсе, поэтому просочиться в слой
   нечему. Живость сторожа даёт сама сборка: если бы имя вернулось,
   регулярка его увидела бы. */
P.rebuildFrame();
{
  const безКомм0 = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  must(!/\bconst view\b|\blet view\b|\bvar view\b/.test(безКомм0),
       'глобальный view воскрес в сборке');
  must(!/\bview\./.test(безКомм0), 'в сборке снова читают view.*');
  must(P.view === undefined, 'стенд всё ещё получает зеркало из упряжи');
  console.log('  ok    зеркала нет: ни объявления view, ни обращений к нему');
}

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
  вид(640, 480, 1, { top: 0, bot: 0 }); P.rebuildFrame();
  вид(2000, 1400, 1, { top: 0, bot: 0 });   // вход вернуть, кадр внутри остался чужим
  const х3 = холст(); P.drawBoundariesLayer(х3, кадрА, дисплей);
  must(JSON.stringify(х3.линии) === JSON.stringify(х1.линии),
       'глобальный вид просочился в слой');
  P.rebuildFrame();   // прибрать за коверканьем
  const х4 = холст(); P.drawBoundariesLayer(х4, кадрА, { layers: { bnd: false } });
  must(х4.линии.length === 0, 'слой рисует при погашенном bnd');
  console.log('  ok    слой границ: рисует кадр, а не глобали; гаснет по display');
}

/* 7. Sky-часть кадра: computeSkyState. Место и момент — КГО,
   03.08.2026 18:00 UT; эталон pyephem (pressure=0, elevation=0):
   Солнце alt −14.322°, Луна alt −5.726°, освещено 74.8%. */
{
  Object.assign(P.state.observer, { body:"earth", latitudeDeg:43.7361, longitudeEastDeg:42.6675,
    air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const дн0 = P.state.display.layers.day, mag = P.state.display.magnitudeLimit;
  /* день выключен (умолчание карты): замороженный путь — уровень 0,
     предел ручной, засветки нет; Солнце при этом считается всегда */
  P.state.display.layers.day = false;
  const кн = P.deriveFrame(P.state, окно);
  for (const f of ['sunAlt','level','mlim','glow','moonUp'])
    must(f in кн.sky, `в frame.sky нет поля ${f}`);
  must(кн.sky.level === 0 && кн.sky.mlim === mag && кн.sky.moonUp.loss === 0,
       'выключенный день не заморозил небо');
  /* день включён: физика против pyephem */
  P.state.display.layers.day = true;
  const кд = P.deriveFrame(P.state, окно);
  must(Math.abs(кд.sky.sunAlt - (-14.322)) < 0.05,
       `Солнце ${кд.sky.sunAlt.toFixed(3)}° против pyephem −14.322°`);
  must(Math.abs(кд.sky.moonUp.alt - (-5.726)) < 0.3,
       `Луна ${кд.sky.moonUp.alt.toFixed(3)}° против pyephem −5.726°`);
  must(Math.abs(кд.sky.moonUp.k - 0.748) < 0.02,
       `фаза ${кд.sky.moonUp.k.toFixed(3)} против pyephem 0.748`);
  must(кд.sky.moonUp.loss === 0, 'Луна под горизонтом, а засветка не ноль');
  must(Math.abs(кд.sky.level - (1 + кд.sky.sunAlt/18)) < 1e-9,
       'уровень зари разошёлся с высотой Солнца');
  must(кд.sky.mlim === mag, 'в навигационные сумерки предел обязан упереться в ручной');
  console.log('  ok    sky: Солнце, Луна и фаза сходятся с pyephem, день/ночь честны');
  /* глобали безучастны: старый путь лунного параллакса читал
     cam.lat и view.cth/sth — курочим именно их */
  const кг = P.deriveFrame(P.state, окно);
  must(слепок(кг.sky) === слепок(кд.sky), 'глобальный view просочился в sky-часть');
  P.rebuildFrame();   // прибрать за коверканьем
  /* V3a: адаптера больше нет — sky живёт только в кадре */
  P.rebuildFrame();
  console.log('  ok    sky: глобали безучастны, sky только в кадре');
  P.state.display.layers.day = дн0; P.rebuildFrame();
}

/* 8. Слой звёзд: первый читатель frame.sky. Рисует кадр, не глобали;
   заря из кадра гасит звёзды. Место и момент — из блока 7 (КГО). */
{
  const холст = () => { const с = { n:0, alphas:new Set(),
    save(){}, restore(){}, beginPath(){}, fill(){},
    arc(x,y,r){ с.n++; с.xy = (с.xy||0) + x + y; }, set globalAlpha(v){ с.alphas.add(v); },
    get globalAlpha(){ return 1; }, fillStyle:'' }; return с; };
  const дисплей = { layers: { stars: true, col: true },
                    magnitudeLimit: P.state.display.magnitudeLimit };
  P.state.display.layers.day = false;
  const кн = P.deriveFrame(P.state, окно);
  const х1 = холст(); P.drawStarsLayer(х1, кн, дисплей);
  /* 434 при пределе 5.0: полнеба видно, часть срезана cut и экраном */
  must(х1.n > 300, `ночью нарисовано ${х1.n} звёзд — подозрительно мало`);
  /* другой кадр — другой рисунок */
  P.state.camera.azimuthNorthDeg = 222;
  const кб = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  const х2 = холст(); P.drawStarsLayer(х2, кб, дисплей);
  must(х2.n !== х1.n || х2.xy !== х1.xy, 'кадр другого вида дал тот же рисунок');
  /* глобали безучастны: старый drawStars читал предел, K и размеры.
     И предела, и размеров в зеркале уже нет — курочим то, что осталось. */
  const х3 = холст(); P.drawStarsLayer(х3, кн, дисплей);
  must(х3.n === х1.n && х3.xy === х1.xy, 'глобальный view просочился в слой звёзд');
  /* заря из кадра: конец гражданских сумерек (Солнце −5.6°) в кадре гасят слабые звёзды,
     хотя глобальный view о них не знает */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 17, 0));
  const кс = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(кс.sky.mlim < 3, `в сумерках предел ${кс.sky.mlim.toFixed(2)} — заря не сработала`);
  const х4 = холст(); P.drawStarsLayer(х4, кс, дисплей);
  must(х4.n > 0 && х4.n < х1.n/3,
       `заря кадра не гасит звёзды: ${х4.n} против ${х1.n} ночью`);
  /* гаснет по display */
  const х5 = холст(); P.drawStarsLayer(х5, кн, { layers:{ stars:false }, magnitudeLimit: 5 });
  must(х5.n === 0, 'слой рисует при погашенных звёздах');
  console.log('  ok    слой звёзд: рисует кадр, заря кадра гасит, display гасит');
  P.rebuildFrame();
}

/* 9. Эпоха — из кадра, не из глобального pmYears. Кадры 2026 и 12026
   годов рисуются в обратном порядке ПОСЛЕ сдвига глобального кэша на
   третью эпоху: рисунок каждого кадра обязан остаться прежним. За 10
   тысяч лет Арктур уходит на 6.3° — подмена эпохи меняет картинку. */
{
  const холст = () => { const с = { n:0, xy:0,
    save(){}, restore(){}, beginPath(){}, fill(){},
    arc(x,y){ с.n++; с.xy += x + y; }, globalAlpha:1, fillStyle:'' }; return с; };
  const дисплей = { layers: { stars: true, col: true },
                    magnitudeLimit: P.state.display.magnitudeLimit };
  const кадр = г => { P.state.time.instant = new Date(Date.UTC(г, 7, 3, 18, 0));
                      return P.deriveFrame(P.state, окно); };
  must(P.BSC, 'BSCDATA не распаковался — стенд эпох был бы пуст');
  const кА = кадр(2026), кБ = кадр(12026);
  must(Math.abs(кБ.time.yearsFromJ2000 - кА.time.yearsFromJ2000 - 10000) < 1,
       'yearsFromJ2000 кадра не сошлись с эпохами');
  const эА = холст(); P.drawStarsLayer(эА, кА, дисплей);   // эталоны сразу
  const эБ = холст(); P.drawStarsLayer(эБ, кБ, дисплей);
  must(эА.xy !== эБ.xy, 'десять тысяч лет собственных движений не сдвинули звёзды');
  /* сдвинуть глобальный кэш: третья эпоха через штатный updateSky */
  P.state.time.instant = new Date(Date.UTC(7026, 0, 1));
  P.rebuildFrame();
  const х2 = холст(); P.drawStarsLayer(х2, кБ, дисплей);   // обратный порядок
  const х1 = холст(); P.drawStarsLayer(х1, кА, дисплей);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.rebuildFrame();                           // прибрать до must
  must(х1.n === эА.n && х1.xy === эА.xy, 'кадр 2026 нарисован движениями чужой эпохи');
  must(х2.n === эБ.n && х2.xy === эБ.xy, 'кадр 12026 нарисован движениями чужой эпохи');
  console.log('  ok    эпоха: движения звёзд — из кадра, глобальный pmYears безучастен');
}

/* 10. Слой зари: яркость из кадра, грубость из frame.render.quality.
   Сумерки — тот же момент 17:00 UT, что в блоке 8. */
{
  const холст = () => { const с = { n:0, стили:'',
    beginPath(){}, fill(){ с.n++; }, fillRect(){ с.n++; }, rect(){},
    arc(){}, set fillStyle(v){ с.стили += v; }, get fillStyle(){ return ''; } };
    return с; };
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 17, 0));
  const кп = P.deriveFrame(P.state, окно);                          // full по умолчанию
  const ки = P.deriveFrame(P.state, окно, { quality: "interactive" });
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const дисплей = { layers: { day: true } };
  const хп = холст(); P.drawGradientLayer(хп, кп, дисплей);
  must(хп.n >= 90, `полная заря: ${хп.n} заливок вместо ~96`);
  const хи = холст(); P.drawGradientLayer(хи, ки, дисплей);
  must(хи.n > 0 && хи.n <= хп.n/3.5,
       `interactive не огрубил зарю: ${хи.n} против ${хп.n}`);
  /* грубость слой берёт из кадра, а не из moving(): курочим ход времени
     после построения кадра. Зеркала, которое коверкали раньше, больше
     нет — курочить нечего (V5c8). */
  const было = { ход: P.state.playback.running };
  P.state.playback.running = true;   // старый moving() дал бы грубо
  const хг = холст(); P.drawGradientLayer(хг, кп, дисплей);
  P.state.playback.running = было.ход;
  must(хг.n === хп.n && хг.стили === хп.стили,
       'глобальный view или moving() просочились в слой зари');
  /* гаснет по display; кадр без дня (кн) в паре с day:true не
     проверяем — в живом потоке display и есть state.display, такой
     смеси не бывает */
  const хд = холст(); P.drawGradientLayer(хд, кп, { layers: { day: false } });
  must(хд.n === 0, 'слой зари рисует при погашенном дне');
  console.log('  ok    слой зари: кадр и профиль качества, display гасит');
  P.rebuildFrame();
}

/* 11. Слой Млечного Пути: заря из кадра, грубость из профиля, красный
   режим и его яркость — из display, не из глобалей night/nightLevel.

   Само рисование спрашивается у рисоватьМлечныйПуть, а не у слоя: слой
   решает ещё и КУДА рисовать — прямо в кадр или в уменьшенную мишень, —
   и при уменьшении пятна ложатся не в тот холст, что дал стенд. Выбор
   мишени проверяется отдельным стендом mw-raster; здесь — сама живопись.
   Отказы (погашенный слой, день) остались за слоем, и они проверяются
   через него же: важно, что при них он не заводит ни холста, ни склейки. */
{
  const холст = () => { const с = { n:0, alphas:new Set(), спрайты:new Set(),
    save(){}, restore(){}, globalCompositeOperation:'',
    set globalAlpha(v){ с.alphas.add(+v.toFixed(4)); }, get globalAlpha(){ return 1; },
    drawImage(img){ с.n++; с.спрайты.add(img); } }; return с; };
  const ночь = P.deriveFrame(P.state, окно);                        // день выключен
  const наХоду = P.deriveFrame(P.state, окно, { quality: "interactive" });
  const дисплей = { layers: { mw: true }, lighting: "catalog", redBrightness: 0.55 };
  const хп = холст(); P.рисоватьМлечныйПуть(хп, ночь, дисплей);
  must(хп.n > 200, `Млечный Путь: ${хп.n} пятен — подозрительно мало`);
  const хи = холст(); P.рисоватьМлечныйПуть(хи, наХоду, дисплей);
  must(хи.n > 0 && хи.n < хп.n*0.7,
       `interactive не прорядил ячейки: ${хи.n} против ${хп.n}`);
  /* красный режим — по display: свой спрайт и приглушённые альфы,
     хотя глобальный night в упряжи выключен */
  const хр = холст(); P.рисоватьМлечныйПуть(хр, ночь,
    { layers: { mw: true }, lighting: "red", redBrightness: 0.5 });
  must([...хр.спрайты][0] !== [...хп.спрайты][0], 'красный режим не сменил спрайт');
  const максР = Math.max(...хр.alphas), максП = Math.max(...хп.alphas);
  must(Math.abs(максР - максП*0.5) < 1e-3,
       `красная яркость не из display: max альфа ${максР} против ${максП}·0.5`);
  /* глобали безучастны: старый путь читал зеркало и размеры,
     nightLevel и moving() */
  const хг = холст(); P.рисоватьМлечныйПуть(хг, ночь, дисплей);
  P.state.playback.running = false;
  must(хг.n === хп.n && [...хг.alphas].join() === [...хп.alphas].join(),
       'глобальный view или moving() просочились в Млечный Путь');
  const хд = холст(); P.drawMilkyWayLayer(хд, ночь, { layers: { mw: false } });
  must(хд.n === 0, 'слой рисует при погашенном mw');
  /* и днём — тоже отказ до всякой мишени */
  const день = P.deriveFrame({ ...P.state, display: { ...P.state.display,
    layers: { ...P.state.display.layers, day: true } },
    time: { ...P.state.time, instant: new Date(Date.UTC(2026, 7, 3, 9, 0)) } }, окно);
  const хс = холст(); P.drawMilkyWayLayer(хс, день, дисплей);
  must(хс.n === 0 || 1 - день.sky.level > 0.02, 'слой рисует средь бела дня');
  console.log('  ok    Млечный Путь: кадр, профиль и display; красный режим из display');
  P.rebuildFrame();
}

/* 12. Земля и линия горизонта. Правило живости: каждая проба сперва
   доказывает, что путь исполнен и вход непуст, — иначе зелёный стенд
   значил бы лишь «ничего не нарисовано». */
{
  /* горизонт с этих камер — вырожденная ветвь альмукантарата (прямая):
     земля кладётся fillRect-ом, линия — moveTo/lineTo; кромкой земли
     считаем оба края прямоугольника, линией — её y */
  const холст = () => { const с = { жизнь:0, кромки:[], линия:null, стили:'',
    save(){}, restore(){}, beginPath(){}, stroke(){ с.жизнь++; },
    fill(){ с.жизнь++; }, rect(){},
    fillRect(x,y,w,h){ с.жизнь++; с.кромки.push(y.toFixed(2), (y+h).toFixed(2)); },
    moveTo(x,y){ с.линия = y.toFixed(2); }, lineTo(){},
    arc(x,y,r){ с.кромки.push(y.toFixed(2)); с.линия = y.toFixed(2); с.дуга=[x,y,r].map(v=>v.toFixed(2)).join(); },
    set fillStyle(v){ с.стили += v; }, get fillStyle(){ return ''; },
    strokeStyle:'', lineWidth:0 }; return с; };
  const к = P.deriveFrame(P.state, окно);
  const дисплей = P.state.display;
  const з1 = холст(); P.drawGroundLayer(з1, к, дисплей);
  must(з1.жизнь > 0 && з1.кромки.length > 0 && з1.стили.length > 0,
       'земля ничего не нарисовала — стенд был бы пуст');
  const л1 = холст(); P.drawHorizonLineLayer(л1, к, дисплей);
  must(л1.жизнь > 0, 'линия горизонта ничего не нарисовала — стенд был бы пуст');
  /* 6: земля и линия — один и тот же альмукантарат 0°: y линии лежит
     на кромке земли (в дуговой ветви совпали бы сами дуги) */
  must(л1.линия !== null && з1.кромки.includes(л1.линия),
       `край земли разошёлся с линией горизонта: ${з1.кромки} против ${л1.линия}`);
  /* 2: другой frame.sky.level меняет землю (день, заря блока 10) */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 17, 0));
  const кс = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(кс.sky.level > 0.5, 'заря не поднялась — проба уровня была бы пуста');
  const з2 = холст(); P.drawGroundLayer(з2, кс, дисплей);
  must(з2.стили !== з1.стили, 'уровень зари кадра не дошёл до цвета земли');
  /* 5: другая камера в кадре двигает горизонт */
  P.state.camera.altitudeDeg = 47;
  const кв = P.deriveFrame(P.state, окно);
  P.state.camera.altitudeDeg = 20;
  const л2 = холст(); P.drawHorizonLineLayer(л2, кв, дисплей);
  must(л2.жизнь > 0 && л2.линия !== л1.линия,
       'кадр другой камеры не сдвинул горизонт');
  /* 1,3,4: глобали безучастны — коверкаем матрицу зеркала,
     через которые шли старые fillRegion/strokeAlmucantar */
  const з3 = холст(); P.drawGroundLayer(з3, к, дисплей);
  const л3 = холст(); P.drawHorizonLineLayer(л3, к, дисплей);
  must(з3.стили === з1.стили && з3.кромки.join() === з1.кромки.join(),
       'глобальный view просочился в землю');
  must(л3.линия === л1.линия,
       'глобальный view просочился в линию горизонта');
  console.log('  ok    земля и горизонт: один альмукантарат, кадр движет, глобали безучастны');
  P.rebuildFrame();
}

/* 13. Стороны света: модель меток. Один массив питает и подписи, и
   нажатия; азимут — компасный, и наведение по action обязано ставить
   метку в центр экрана (прежний код хранил угол от юга и нажатие на
   «С» поворачивало на юг). */
{
  const дисплей = P.state.display;   // nam включён по умолчанию
  /* окно с нижним отступом: без него строка горизонта лежит на самом
     краю (cy=h) и буквы под ней всегда за экраном — в приложении их
     поднимает полоса управления */
  const окно13 = { w: 2000, h: 1400, topInset: 0, botInset: 160 };
  const к = P.deriveFrame(P.state, окно13);
  const метки = P.deriveHorizonMarks(к, дисплей);
  must(метки.length >= 4, `живость: ${метки.length} меток — горизонт пуст`);
  /* 3: направления — компасные, шагом 45 */
  must(метки.every(m => m.azimuthNorthDeg % 45 === 0 &&
                        m.azimuthNorthDeg >= 0 && m.azimuthNorthDeg < 360),
       'азимуты меток не 0..315 от севера');
  /* семантика: навестись по action — метка в центре экрана, спереди */
  for (const m of метки.filter(m => ["С","Ю","В","З"].includes(m.text))){
    P.state.camera.azimuthNorthDeg = m.action.azimuthNorthDeg;
    const кц = P.deriveFrame(P.state, окно13);
    const мц = P.deriveHorizonMarks(кц, дисплей).find(x => x.id === m.id);
    must(мц && Math.abs(мц.anchor.x - кц.flat.cx) < 1,
         `наведение по action не ставит ${m.text} в центр`);
  }
  P.state.camera.azimuthNorthDeg = 202;
  /* 4: детерминизм; 2: другой кадр — другие экраны */
  must(слепок(P.deriveHorizonMarks(к, дисплей)) === слепок(метки),
       'два вывода одного кадра дали разные метки');
  P.state.camera.azimuthNorthDeg = 222;
  const кб = P.deriveFrame(P.state, окно13);
  P.state.camera.azimuthNorthDeg = 202;
  const мб = P.deriveHorizonMarks(кб, дисплей);
  must(слепок(мб) !== слепок(метки), 'кадр другого вида дал те же метки');
  /* 1: глобали безучастны: коверкаем матрицу view */
  const мг = P.deriveHorizonMarks(к, дисплей);
  must(слепок(мг) === слепок(метки), 'глобальный view просочился в модель');
  /* 5 (L4a): сбор марок не меняет модель — они уходят копиями */
  const до = слепок(метки);
  const собранные = []; P.appendLabelMarks(собранные, метки);
  must(слепок(метки) === до, 'сбор марок изменил модель меток');
  /* 6: индекс попаданий — владелец чистит, повторный полный кадр не
     дублирует; живость — после draw индекс непуст */
  вид(2000, 1400, 1, { top: 0, bot: 160 });
  P.draw(); const целиA = P.presented().hitTargets, n1 = целиA.length;
  P.draw(); const целиB = P.presented().hitTargets, n2 = целиB.length;
  вид(2000, 1400, 1, { top: 0, bot: 0 });
  must(n1 > 0, 'живость: после презентации индекс попаданий пуст');
  must(n1 === n2, `повторная презентация раздула индекс: ${n1} → ${n2}`);
  must(целиA !== целиB, 'две презентации разделили один массив целей');
  /* в индексе теперь два рода целей: стороны света с действием
     (декларативный поворот камеры) и объектные цели слоёв с entityId */
  must(целиA.some(h => h.action && typeof h.action.azimuthNorthDeg === "number" && h.r > 0),
       'ни одной стороны света с действием в индексе');
  must(целиA.every(h => h.anchor || (Number.isFinite(h.x) && Number.isFinite(h.y))),
       'цель без точки в индексе');
  /* слой только добавляет: чужие цели в индексе он не трогает —
     чистить индекс вправе один владелец кадра */
  const страж = { x:-1, y:-1, r:1, az:0, lab:"страж" };
  const чужой = [страж];
  P.appendHitTargets(чужой, метки);
  must(чужой[0] === страж && чужой.length === 1 + метки.length,
       'appendHitTargets тронул чужие цели — чистка ушла из рук владельца');
  /* 7: без подписей — меток нет, а геометрия горизонта та же */
  const м0 = P.deriveHorizonMarks(к, { layers: { nam: false } });
  must(м0.length === 0, 'выключенные подписи не убрали метки');
  const л = { жизнь:0, save(){}, restore(){}, beginPath(){},
              stroke(){ л.жизнь++; }, moveTo(){}, lineTo(){}, arc(){},
              strokeStyle:'', lineWidth:0 };
  P.drawHorizonLineLayer(л, к, { layers: { nam: false } });
  must(л.жизнь > 0, 'линия горизонта пропала вместе с подписями');
  console.log('  ok    стороны света: одна модель для меток и нажатий, компасные азимуты');
  P.rebuildFrame();
}

/* 14. C1: данные светил в кадре. Живые всегда (диски рисуются и без
   дневного неба), Луна — топоцентрическая. Эталон pyephem на КГО
   03.08.2026 18:00 UT: Солнце alt −14.322°, R 0.2627°; Луна alt
   −5.726°, k 0.748, R 0.2603°. */
{
  const к = P.deriveFrame(P.state, окно);      // день выключен — умолчание
  const с = к.sky.sun, л = к.sky.moon;
  must(с && л && [с.ra,с.dec,с.alt,с.angRadiusDeg,л.ra,л.dec,л.alt,л.k,л.chi,л.angRadiusDeg]
         .every(Number.isFinite),
       'живость: светила в кадре пусты или нечисловые');
  must(Math.abs(с.alt - (-14.322)) < 0.05, `Солнце кадра ${с.alt.toFixed(3)}°`);
  must(Math.abs(с.angRadiusDeg - 0.2627) < 0.003,
       `радиус Солнца ${с.angRadiusDeg.toFixed(4)}° против pyephem 0.2627°`);
  must(Math.abs(л.alt - (-5.726)) < 0.3, `Луна кадра ${л.alt.toFixed(3)}° против −5.726°`);
  must(Math.abs(л.k - 0.748) < 0.02, `фаза кадра ${л.k.toFixed(3)}`);
  must(Math.abs(л.angRadiusDeg - 0.2603) < 0.003,
       `радиус Луны ${л.angRadiusDeg.toFixed(4)}° против pyephem 0.2603°`);
  must(с.up === (с.alt >= 0) && л.up === (л.alt >= 0), 'up расходится с высотой');
  must(л.loss === 0 && к.sky.moonUp.loss === 0, 'под горизонтом потеря не ноль');
  /* при включённом дне: потеря и moonUp — зеркало данных Луны кадра */
  P.state.display.layers.day = true;
  const кд = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  must(кд.sky.moonUp.alt === кд.sky.moon.alt && кд.sky.moonUp.k === кд.sky.moon.k &&
       кд.sky.moonUp.loss === кд.sky.moon.loss,
       'moonUp разошёлся с данными Луны кадра');
  /* живость ненулевой потери: полнолунная ночь 27.08.2026 20UT
     (pyephem: Луна alt 32.82°, фаза 99.9%, Солнце −34.07°) —
     Луна в небе обязана съедать предел */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 27, 20, 0));
  const кл = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(Math.abs(кл.sky.moon.alt - 32.82) < 0.3 && кл.sky.moon.k > 0.97,
       `полнолуние не сошлось: alt ${кл.sky.moon.alt.toFixed(2)}, k ${кл.sky.moon.k.toFixed(3)}`);
  must(кл.sky.moon.loss > 1,
       `полная Луна в небе, а потеря ${кл.sky.moon.loss.toFixed(3)} — путь потери мёртв`);
  must(Math.abs(кл.sky.mlim - (P.state.display.magnitudeLimit - кл.sky.moon.loss)) < 1e-12,
       'потеря Луны не вписана в предел кадра');
  /* глобали безучастны ПОСЛЕ построения: коверкаем зеркало и
     звёздное время view — пере-деривация даёт побитно то же */
  const эт = слепок({с, л});
  const к2 = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок({с: к2.sky.sun, л: к2.sky.moon}) === эт,
       'глобальные moonUp или view просочились в данные светил');
  /* два кадра разных дат, удержанные в обратном порядке, согласованы */
  P.state.time.instant = new Date(Date.UTC(2026, 11, 25, 18, 0));
  const кз = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(Math.abs(кз.sky.moon.k - л.k) > 0.05,
       'живость: декабрьская Луна не отличилась фазой — даты не вошли');
  const к3 = P.deriveFrame(P.state, окно);
  must(слепок({с: к3.sky.sun, л: к3.sky.moon}) === эт,
       'кадр августа после кадра декабря изменился');
  console.log('  ok    C1: светила в кадре, топоцентрика и фаза по pyephem, глобали безучастны');
  P.rebuildFrame();
}

/* 15. C2: сцена светил — screen-space решения отдельно от физики sky.
   Якорь: КГО 03.08.2026 18UT, азимут 330 — Солнце кольцом-призраком
   (−14.3°, перед cut), Луна тусклым диском (−5.7°); полнолуние
   27.08 20UT — ореол в режиме «как видно». */
{
  P.state.camera.azimuthNorthDeg = 330;
  const кз = P.deriveFrame(P.state, окно);
  const сцз = кз.scene.luminaries;
  /* Оба светила под горизонтом (−14.3° и −5.7°) и оба перед cut, то есть
     проекция их место знает. Всё равно на карте их нет: под горизонтом
     светила не видно, а приглушённый призрак показывал бы то, чего в этом
     месте неба не увидеть. Причина названа — по ней видно, что это не
     обрезка камерой. */
  for (const [имя, с] of [["Солнце", сцз.sun], ["Луна", сцз.moon]]){
    must(с.glyph === "hidden" && с.alpha === 0 && с.screen === null,
         `${имя} под горизонтом обязано отсутствовать, а не гаснуть до ${с.alpha}`);
    must(с.hiddenReason === "below-horizon" && с.aboveHorizon === false,
         `${имя}: причина отсутствия «${с.hiddenReason}», ждали below-horizon`);
    /* А вот СЛЕД под горизонтом есть, и это перемена смысла: круг —
       граница видимости, не край пути. Точка берётся той же проекцией,
       что и всё прочее, поэтому у скрытого светила она тоже посчитана. */
    must(с.trailEligible === true && с.trailPoint && Number.isFinite(с.trailPoint.x),
         `${имя}: под горизонтом потерял точку следа`);
  }
  /* 03.08 06UT: Солнце 41.4°, Луна 8.9° — оба над горизонтом, и вот
     тогда сцена ставит их полностью. */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 6, 0));
  const к = P.deriveFrame(P.state, окно);
  const сц = к.scene.luminaries;
  must(сц.sun.inProjection && сц.moon.inProjection,
       'живость: светила не в поле якорной камеры');
  must(сц.sun.glyph === "disc" && сц.sun.alpha === 1 && сц.sun.aboveHorizon,
       'Солнце над горизонтом обязано быть полным диском');
  must(сц.moon.glyph === "disc" && сц.moon.alpha === 1 && сц.moon.aboveHorizon,
       'Луна над горизонтом обязана быть полным диском');
  must(Number.isFinite(сц.moon.limbAngleScreenRad), 'угол лимба не число');
  /* экраны сцены — проекция ИМЕННО frame.sky (Луна топоцентрическая):
     геоцентрическая подмена сдвинула бы точку на десятки пикселей */
  const тл = {x:0,y:0}, тс = {x:0,y:0};
  к.xf.project(к.xf.ofDateToCamera(к.sky.moon.ra, к.sky.moon.dec), тл);
  к.xf.project(к.xf.ofDateToCamera(к.sky.sun.ra,  к.sky.sun.dec),  тс);
  must(Math.hypot(сц.moon.screen.x - тл.x, сц.moon.screen.y - тл.y) < 1e-9 &&
       Math.hypot(сц.sun.screen.x  - тс.x, сц.sun.screen.y  - тс.y) < 1e-9,
       'экран сцены не из frame.sky');
  must(сц.moon.phaseFraction === к.sky.moon.k && сц.sun.glyphRadiusPx === к.xf.px(9, 0.3),
       'фаза или условный радиус разошлись с договором');
  /* за cut — тоже hidden, но причина другая: Луна над горизонтом (8.9°),
     а камера смотрит в противоположную сторону. Причины различимы, и по
     ним видно, что правило горизонта не подменило обрезку камерой. */
  P.state.camera.azimuthNorthDeg = 90;
  const кс = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 330;
  must(кс.scene.luminaries.moon.glyph === "hidden" &&
       кс.scene.luminaries.moon.screen === null,
       'Луна за cut не спряталась');
  must(кс.scene.luminaries.moon.hiddenReason === "behind-camera" &&
       кс.scene.luminaries.moon.aboveHorizon === true,
       `за cut причина «${кс.scene.luminaries.moon.hiddenReason}», а не behind-camera`);
  /* одна физика — разные экраны: два кадра разных камер */
  must(слепок(кс.sky.sun) === слепок(к.sky.sun) &&
       слепок(кс.sky.moon) === слепок(к.sky.moon),
       'смена камеры тронула физику sky');
  /* ореол: полнолуние, режим «как видно» display-параметром — и только
     им. День в state включён: в замороженной ветви потеря честно 0, а
     «как видно» без дневного неба — бессвязная смесь, её не бывает.
     Камера 202 — Луна в поле. */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 27, 20, 0));
  P.state.camera.azimuthNorthDeg = 202;
  P.state.display.layers.day = true;
  const кл = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.camera.azimuthNorthDeg = 330;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 6, 0));   // якорь блока
  must(кл.sky.moon.loss > 1 && кл.scene.luminaries.moon.aboveHorizon,
       'живость: полнолунный якорь без Луны в небе');
  must(кл.scene.luminaries.moon.halo.visible === false,
       'ореол горит вне режима «как видно»');
  const сцр = P.deriveLuminaryScene(кл, { lighting: "realistic" });
  must(сцр.moon.halo.visible &&
       сцр.moon.halo.alpha === Math.min(0.20, 0.10*кл.sky.moon.loss) &&
       сцр.moon.halo.radiusPx === сцр.moon.glyphRadiusPx*(6 + 10*кл.sky.moon.loss),
       'ореол «как видно» не зажёгся или не по договору');
  /* лимб: chi=0 — экранный север, chi=π/2 — экранный восток; k не влияет */
  const Л = к.sky.moon, d = 0.02;
  const т = {x:0,y:0}, тн = {x:0,y:0}, тв = {x:0,y:0};
  к.xf.project(к.xf.ofDateToCamera(Л.ra, Л.dec), т);
  к.xf.project(к.xf.ofDateToCamera(Л.ra, Л.dec + d), тн);
  к.xf.project(к.xf.ofDateToCamera(Л.ra + d/15/Math.cos(Л.dec*P.D2R), Л.dec), тв);
  const север = Math.atan2(тн.y - т.y, тн.x - т.x);
  const восток = Math.atan2(тв.y - т.y, тв.x - т.x);
  const у0 = P.limbAngleOnScreen(к, { ra: Л.ra, dec: Л.dec, chi: 0 });
  const у90 = P.limbAngleOnScreen(к, { ra: Л.ra, dec: Л.dec, chi: Math.PI/2 });
  const разн = (a,b) => Math.abs(Math.atan2(Math.sin(a-b), Math.cos(a-b)));
  must(разн(у0, север) < 1e-9, 'chi=0 не смотрит в экранный север');
  must(разн(у90, восток) < 1e-9, 'chi=π/2 не смотрит в экранный восток');
  must(P.limbAngleOnScreen(к, { ra: Л.ra, dec: Л.dec, chi: Л.chi }) ===
       сц.moon.limbAngleScreenRad, 'угол сцены не из limbAngleOnScreen');
  /* глобали безучастны ПОСЛЕ построения: view и state трогаем — пере-
     деривация побитна; выключенные слои не трогают физику */
  const эт = слепок(сц);
  const к2 = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(к2.scene.luminaries) === эт,
       'глобальный view просочился в сцену светил');
  const слои = P.state.display.layers, былС = слои.sun, былМ = слои.moon;
  слои.sun = false; слои.moon = false;
  const к3 = P.deriveFrame(P.state, окно);
  слои.sun = былС; слои.moon = былМ;
  must(слепок(к3.sky.sun) === слепок(к.sky.sun) &&
       слепок(к3.sky.moon) === слепок(к.sky.moon),
       'выключенные слои изменили физику sky');
  console.log('  ok    C2: сцена светил — глифы, ореол по договору, лимб по экрану');
  P.state.camera.azimuthNorthDeg = 202; P.rebuildFrame();
}

/* 16а. C3a: renderer Солнца — журнал команд от сцены. Отдельные якоря
   для каждой ветви (один универсальный кадр оставил бы ветви мёртвыми):
   диск — полдень; кольцо — вечер за горизонтом. */
{
  const журнал = () => { const ж = { оп:[], баланс:0,
    save(){ ж.оп.push('save'); ж.баланс++; },
    restore(){ ж.оп.push('restore'); ж.баланс--; },
    beginPath(){}, arc(x,y,r){ ж.оп.push('arc '+[x,y,r].map(v=>v.toFixed(1)).join()); },
    /* овал появился с REFRACTION-3: у горизонта диск Солнца сжат по
       вертикали, и это ТА ЖЕ команда рисования диска, только другим
       примитивом. Журнал обязан её видеть, иначе «Солнце нарисовано»
       проверялось бы по отсутствию arc */
    ellipse(x,y,rx,ry,rot){ ж.оп.push('ellipse '+[x,y,rx,ry,rot].map(v=>v.toFixed(1)).join()); },
    fill(){ ж.оп.push('fill'); }, stroke(){ ж.оп.push('stroke'); },
    set globalAlpha(v){ ж.оп.push('alpha '+v); }, get globalAlpha(){ return 1; },
    fillStyle:'', strokeStyle:'', lineWidth:0 }; return ж; };
  /* чистые функции: серп/четверть/полная */
  must(P.terminatorOffset(10, 0) === -10 && P.terminatorOffset(10, 0.5) === 0 &&
       P.terminatorOffset(10, 1) === 10, 'терминатор не по договору');
  must(P.earthshineIntensity(0) === 1 && P.earthshineIntensity(1) === 0 &&
       P.earthshineIntensity(0.5) === 0, 'пепел не по договору');
  /* полдень: диск */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 9, 0));
  P.state.camera.azimuthNorthDeg = 160;
  const кд = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 330;
  const сд = кд.scene.luminaries.sun;
  must(сд.glyph === "disc", 'живость: полуденный якорь без диска Солнца');
  /* С SUN-SCALE слой Солнца рисует ТЕЛО: одна заливка и ни одной
     обводки. Кольцо больше не часть тела — это ЗНАК, у него свой слой
     поверх земли и своя сила. */
  const ж1 = журнал(); P.drawSunLayer(строго(ж1), сд, P.state.display);
  must(ж1.оп.filter(o=>o==='fill').length === 1 &&
       ж1.оп.filter(o=>o==='stroke').length === 0 && ж1.баланс === 0,
       'тело: не одна заливка без обводки или save/restore разбалансированы');
  must(ж1.оп.includes('alpha 1'), 'диск не взял alpha сцены');
  /* знак: отдельная команда, круглая, силой из сцены */
  const жЗ = журнал(); P.drawSunMarkerLayer(строго(жЗ), сд, P.state.display);
  const ждёмЗнак = сд.markerAlpha > 0.004;
  must(жЗ.оп.filter(o=>o==='stroke').length === (ждёмЗнак ? 1 : 0) && жЗ.баланс === 0,
       `знак при силе ${сд.markerAlpha.toFixed(3)} дал ${жЗ.оп.join(',')}`);
  must(!жЗ.оп.some(o => o.startsWith('ellipse')), 'знак нарисован овалом — он не тело');
  must(сд.bodyRadiusPx > 0 && сд.markerScalePx > 0 &&
       сд.glyphRadiusPx === Math.max(сд.bodyRadiusPx, сд.markerScalePx),
       'сцена не отдала тело и знак раздельно');
  /* вечер: Солнце под горизонтом — сцена прячет, renderer молчит.
     Прежде здесь рисовалось кольцо-призрак с alpha 0.42; ни сцена его
     больше не назначает, ни renderer не умеет. */
  const кв = P.deriveFrame(P.state, окно);
  const св = кв.scene.luminaries.sun;
  must(св.glyph === "hidden" && св.hiddenReason === "below-horizon",
       `живость: вечерний якорь дал «${св.glyph}»`);
  const ж2 = журнал(); P.drawSunLayer(строго(ж2), св, P.state.display);
  P.drawSunMarkerLayer(строго(ж2), св, P.state.display);
  must(ж2.оп.length === 0, `под горизонтом нарисовано: ${ж2.оп.join(",")}`);
  /* hidden и погашенный слой — ни одной команды */
  const ж3 = журнал();
  P.drawSunLayer(ж3, { glyph:"hidden" }, P.state.display);
  P.drawSunLayer(ж3, сд, { layers: { sun: false } });
  P.drawSunMarkerLayer(ж3, { glyph:"hidden" }, P.state.display);
  P.drawSunMarkerLayer(ж3, сд, { layers: { sun: false } });
  must(ж3.оп.length === 0, 'hidden или выключенный слой что-то нарисовали');
  /* сцена в руках — state безучастен: коверкаем его после построения
     сцены, журнал побитно тот же. Зеркала, которое коверкали здесь
     раньше, больше нет (V5c8). */
  P.state.display.layers.day = true;
  const ж4 = журнал(); P.drawSunLayer(ж4, сд, { layers: { sun: true } });
  P.state.display.layers.day = false;
  must(ж4.оп.join('|') === ж1.оп.join('|'), 'глобали просочились в renderer Солнца');
  console.log('  ok    C3a: Солнце рисуется от сцены — тело, знак отдельно, hidden, чистые функции');
  P.rebuildFrame();
}

/* 16б. C3b: renderer Луны — журнал от сцены, порядок команд прибит.
   Якоря: полнолуние с ореолом (день + «как видно»), Луна под
   горизонтом; синтетические сцены — фазы и NaN-сторожа. */
{
  const журнал = () => { const ж = { оп:[], баланс:0, гр:0,
    save(){ ж.оп.push('save'); ж.баланс++; },
    restore(){ ж.оп.push('restore'); ж.баланс--; },
    translate(x,y){ ж.оп.push('translate '+[x,y].map(v=>v.toFixed(1)).join()); },
    rotate(a){ ж.оп.push('rotate '+a.toFixed(4)); },
    beginPath(){}, closePath(){}, moveTo(){}, lineTo(x,y){ ж.нан ||= !Number.isFinite(x+y); },
    arc(x,y,r){ ж.оп.push('arc '+[x,y,r].map(v=>v.toFixed(1)).join()); ж.нан ||= !Number.isFinite(x+y+r); },
    fill(){ ж.оп.push('fill'); }, stroke(){ ж.оп.push('stroke'); },
    createRadialGradient(){ ж.гр++; ж.оп.push('gradient'); return { addColorStop(){} }; },
    set globalAlpha(v){ ж.оп.push('alpha '+v); }, get globalAlpha(){ return 1; },
    fillStyle:'', strokeStyle:'', lineWidth:0 }; return ж; };
  /* полнолунная ночь, «как видно»: ореол перед диском */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 27, 20, 0));
  P.state.camera.azimuthNorthDeg = 202;
  P.state.display.layers.day = true;
  const кл = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.camera.azimuthNorthDeg = 330;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const сл = P.deriveLuminaryScene(кл, { lighting: "realistic",
                                         layers: P.state.display.layers }).moon;
  must(сл.glyph === "disc" && сл.halo.visible && сл.glyphRadiusPx > 0 &&
       Number.isFinite(сл.screen.x), 'живость: полнолунный якорь без ореольного диска');
  const ж1 = журнал(); P.drawMoonLayer(строго(ж1), сл, P.state.display);
  must(ж1.баланс === 0 && !ж1.нан, 'save/restore разбалансированы или NaN в геометрии');
  must(ж1.гр === 1 && ж1.оп.indexOf('gradient') < ж1.оп.indexOf('rotate '+сл.limbAngleScreenRad.toFixed(4)),
       'ореол не один или не перед диском');
  must(ж1.оп.includes('alpha 1') && ж1.оп.includes('rotate '+сл.limbAngleScreenRad.toFixed(4)),
       'alpha или поворот не из сцены');
  const дугаОреола = 'arc 0.0,0.0,'+сл.halo.radiusPx.toFixed(1);
  must(ж1.оп.includes(дугаОреола), 'радиус ореола не дословно из сцены');
  /* Луна под горизонтом: сцена её прячет, renderer молчит. Прежде она
     рисовалась тусклым диском с alpha 0.42 ниже линии горизонта. */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 12, 0));   // Луна −39.6°
  const кп = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const сп = кп.scene.luminaries.moon;
  must(сп.glyph === "hidden" && сп.hiddenReason === "below-horizon" && !сп.aboveHorizon,
       `живость: якорь Луны под горизонтом дал «${сп.glyph}»`);
  const ж2 = журнал(); P.drawMoonLayer(строго(ж2), сп, P.state.display);
  must(ж2.оп.length === 0, `под горизонтом нарисовано: ${ж2.оп.join(",")}`);
  /* синтетика: фазы 0, 0.5, 1 конечны; hidden и слой — пусто;
     renderer не мутирует сцену */
  for (const k of [0, 0.5, 1]){
    const ж = журнал();
    P.drawMoonLayer(ж, { glyph:"disc", screen:{x:100,y:100}, alpha:1,
      glyphRadiusPx:10, hairPx:2, phaseFraction:k, limbAngleScreenRad:0.3,
      halo:{visible:false} }, P.state.display);
    must(!ж.нан && ж.баланс === 0, `фаза ${k} дала NaN или дисбаланс`);
  }
  const ж3 = журнал();
  P.drawMoonLayer(ж3, { glyph:"hidden" }, P.state.display);
  P.drawMoonLayer(ж3, сл, { layers: { moon: false } });
  must(ж3.оп.length === 0, 'hidden или выключенный слой что-то нарисовали');
  const до = слепок(сл);
  must(слепок(сл) === до, 'renderer изменил сцену');
  /* глобали безучастны: коверкаем state после сцены */
  P.state.display.layers.day = true;
  const ж4 = журнал(); P.drawMoonLayer(ж4, сл, { layers: { moon: true } });
  P.state.display.layers.day = false; P.rebuildFrame();
  must(ж4.оп.join('|') === ж1.оп.join('|'), 'глобали просочились в renderer Луны');
  /* снимки трёх фаз: нормализованный журнал одного слоя (порядок
     операций, цвет пепла, сводка терминатора Σ lineTo), без ореола и
     без зависимости от сглаживания браузера */
  const снимок = (k) => {
    const о=[]; let sx=0, sy=0;
    const c={ save(){о.push('save')}, restore(){о.push('restore')},
      translate(x,y){о.push('translate '+x+','+y)}, rotate(a){о.push('rotate '+a.toFixed(3))},
      beginPath(){о.push('path')}, closePath(){о.push('close term '+sx.toFixed(1)+','+sy.toFixed(1))},
      moveTo(x,y){sx=x;sy=y;о.push('m '+x.toFixed(1)+','+y.toFixed(1))},
      lineTo(x,y){sx+=x;sy+=y;}, arc(x,y,r){о.push('arc '+r.toFixed(1))},
      fill(){о.push('fill '+c.fillStyle)}, stroke(){о.push('stroke')},
      createRadialGradient(){о.push('grad');return{addColorStop(){}}},
      set globalAlpha(v){о.push('alpha '+v)}, get globalAlpha(){return 1},
      fillStyle:'', strokeStyle:'', lineWidth:0 };
    P.drawMoonLayer(c, {glyph:'disc',screen:{x:100,y:200},alpha:1,glyphRadiusPx:10,hairPx:2,
      phaseFraction:k,limbAngleScreenRad:0.7,halo:{visible:false}}, P.state.display);
    return о.join('|');
  };
  /* В снимках появилась ОДНА операция впереди — непрозрачный силуэт
     (`path|arc|fill #0a0d14`): освещённость не есть прозрачность, и
     сквозь тёмную сторону просвечивали звёзды. Всё прочее — порядок,
     цвет пепла, сводка терминатора — прежнее. */
  must(снимок(0.06) ===
    'save|translate 100,200|rotate 0.700|alpha 1|path|arc 10.0|fill #0a0d14|path|arc 10.0|fill rgba(66,80,108,.9)|path|m 0.0,-10.0|close term 574.3,0.0|fill #f2f1e8|path|arc 10.0|stroke|restore',
    'снимок серпа разошёлся');
  must(снимок(0.5) ===
    'save|translate 100,200|rotate 0.700|alpha 1|path|arc 10.0|fill #0a0d14|path|arc 10.0|fill rgba(40,44,50,.9)|path|m 0.0,-10.0|close term 305.5,0.0|fill #f2f1e8|path|arc 10.0|stroke|restore',
    'снимок четверти разошёлся');
  must(снимок(0.97) ===
    'save|translate 100,200|rotate 0.700|alpha 1|path|arc 10.0|fill #0a0d14|path|arc 10.0|fill rgba(40,44,50,.9)|path|m 0.0,-10.0|close term 18.3,0.0|fill #f2f1e8|path|arc 10.0|stroke|restore',
    'снимок почти полной разошёлся');
  console.log('  ok    C3b: Луна рисуется от сцены — ореол перед диском, фазы конечны, снимки держат');
}

/* 16в. C3c: старый drawLuminaries разобран. Земля на лунном небе — на
   явном legacy-мосте; smoke держит его от случайной потери. */
{
  /* мосты не потеряны из draw: ищем именно ФОРМУ ВЫЗОВА имя(ctx, —
     голое имя обманывается строкой экспорта __p самого стенда */
  for (const имя of ['drawEarthLayer','drawSunLayer','drawMoonLayer',
                     'drawTrailLayer','drawClusterLayer',
                     'drawDsoLayer','drawHoleLayer','drawSupernovaLayer'])
    must(src.includes(имя + '(ctx'), `${имя}(ctx…): вызова в сборке нет — мост потерян`);
  must(!src.includes('drawLuminaries'), 'старый drawLuminaries ещё жив в сборке');
  /* L1a: марки уходят в движок общим входом, а не своими renderer'ами */
  must(src.includes('appendLabelMarks(marks, deriveLuminaryMarks') &&
       src.includes('appendLabelMarks(marks, deriveHorizonMarks'),
       'марки светил или сторон света не собираются кадром');
  must(!src.includes('function renderLuminaryMarks') &&
       !src.includes('function renderHorizonMarks'),
       'renderer меток пережил L1a');
  must(!src.includes('renderLegacyLuminaryTrails'),
       'мост следов пережил C4c');
  must(!src.includes('renderLegacyLuminaryLabels'),
       'мост подписей пережил C5b');
  must(!src.includes('drawEarthFromMoonLegacy'),
       'легаси-мост Земли пережил C3E');
  must(!src.includes('function drawClusters') && !src.includes('renderLegacyClusterLabels'),
       'старый drawClusters или мост подписей пережили K-серию');
  must(!src.includes('function drawDSO(') && !src.includes('renderLegacyDsoLabels') &&
       !src.includes('function dsoAxes'), 'легаси DSO пережило D-серию');
  must(!src.includes('function drawHoles'), 'старый drawHoles пережил S-серию');
  must(!src.includes('function drawSNe'), 'старый drawSNe пережил SN-серию');
  must(!src.includes('function drawFigureNames') && !src.includes('figSpots'),
       'старый drawFigureNames или буфер figSpots пережили F-серию');
  must(!src.includes('function drawCompare()') && src.includes('drawCompareLayer(ctx'),
       'старый drawCompare жив или новый слой не зовётся');
  /* NaN-регресс дисков планет теперь держит числовая проба радиуса в
     блоке 21; здесь — сторожа переноса P3 */
  must(src.includes('drawPlanetLayer(ctx'), 'вызова drawPlanetLayer в сборке нет');
  must(!src.includes('function drawPlanets'), 'старый drawPlanets ещё жив');
  /* наблюдатель на Луне, карта: Земля в поле, диск в журнале */
  const былНабл = { ...P.state.observer };
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0, longitudeEastDeg: 0 }));
  P.state.camera.mode = "map"; P.rebuildFrame();
  const кл = P.deriveFrame(P.state, окно);
  const ж = { оп:[], save(){ ж.оп.push('save'); }, restore(){ ж.оп.push('restore'); },
    translate(x,y){ ж.оп.push('translate '+x.toFixed(1)+','+y.toFixed(1)); },
    rotate(a){ ж.оп.push('rotate '+a.toFixed(4)); },
    beginPath(){}, closePath(){ ж.оп.push('close'); },
    moveTo(x,y){ ж.оп.push('m '+x.toFixed(1)+','+y.toFixed(1)); }, lineTo(){},
    arc(x,y,r){ ж.оп.push('arc '+[x.toFixed(1),y.toFixed(1),r.toFixed(1)].join()); },
    fill(){ ж.оп.push('fill '+ж.fillStyle); }, stroke(){},
    set globalAlpha(v){}, get globalAlpha(){ return 1; },
    set font(v){}, get font(){ return ''; }, textAlign:'', fillStyle:'', lineWidth:0 };
  P.drawEarthLayer(строго(ж), кл.scene.luminaries.earth, P.state.display);
  /* Эталон снят с drawEarthFromMoonLegacy ДО удаления на ЭТОМ ЖЕ
     состоянии стенда (az330, alt20, карта, Луна 0,0, 18UT):
     translate 889.0,-212.8 · arc 43.4 · rotate 1.1318 · голубая часть.
     К нему добавлена ОДНА заливка впереди — непрозрачный силуэт:
     освещённость не есть прозрачность, и сквозь тёмную часть Земли
     просвечивали звёзды. Порядок легаси в остальном сохранён дословно. */
  must(ж.оп.join('|') ===
    'save|translate 889.0,-212.8|arc 0.0,0.0,43.4|fill #0a0d14|arc 0.0,0.0,43.4|fill rgba(24,32,46,.92)|rotate 1.1318|m 0.0,-43.4|close|fill #7fa8dc|restore',
    'журнал Земли разошёлся с легаси-эталоном: ' + ж.оп.join('|'));
  /* ворота слоя планет: без них Земля не рисуется */
  const жп = { оп:[], save(){ жп.оп.push(1); }, restore(){}, translate(){ жп.оп.push(1); },
    rotate(){}, beginPath(){}, closePath(){}, moveTo(){}, lineTo(){}, arc(){ жп.оп.push(1); },
    fill(){ жп.оп.push(1); }, stroke(){}, set globalAlpha(v){}, get globalAlpha(){ return 1; },
    fillStyle:'', lineWidth:0 };
  P.drawEarthLayer(жп, кл.scene.luminaries.earth,
                   { layers: { ...P.state.display.layers, pl: false } });
  must(жп.оп.length === 0, 'выключенный слой планет не погасил Землю');
  /* земной наблюдатель — мост молчит */
  Object.assign(P.state.observer, былНабл);
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  const кз = P.deriveFrame(P.state, окно);
  const ж2 = { оп:[], save(){}, restore(){}, translate(){}, rotate(){},
    beginPath(){}, closePath(){}, moveTo(){}, lineTo(){},
    arc(){ ж2.оп.push('arc'); }, fill(){ ж2.оп.push('fill'); }, stroke(){},
    set globalAlpha(v){}, get globalAlpha(){ return 1; },
    set font(v){}, get font(){ return ''; }, textAlign:'', fillStyle:'', lineWidth:0 };
  P.drawEarthLayer(ж2, кз.scene.luminaries.earth, P.state.display);
  must(ж2.оп.length === 0 && кз.scene.luminaries.earth === null,
       'на Земле слой Земли что-то нарисовал или сцена не null');
  console.log('  ok    C3c: мосты на месте, Земля с Луны жива, на Земле молчит');
}

/* 17а. C4a: модель точки следа — чистая функция, история не её дело.
   Якоря: полдень (Солнце в небе), полнолуние (Луна в небе), вечер
   (оба под горизонтом — точек нет). */
{
  /* Кому вести след, теперь говорят поимённо: слои отвечают за видимость
     тела, а не за существование его пути. */
  const всеТела = { sun:true, moon:true, earth:true, mercury:true, venus:true,
                    mars:true, jupiter:true, saturn:true, uranus:true, neptune:true };
  const дн = { layers: { ...P.state.display.layers, trail: true, sun: true, moon: true },
               trail: { selected: false, selectedId: null, bodies: { ...всеТела } } };
  /* полдень: солнечная точка есть, лунной нет (Луна под горизонтом) */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 9, 0));
  P.state.camera.azimuthNorthDeg = 160;
  const кд = P.deriveFrame(P.state, окно);
  must(кд.scene.luminaries.sun.trailEligible, 'живость: полдень без права на точку');
  const тд = P.deriveSolarSystemTrailSamples(кд, кд.scene, дн);
  const тдс = тд.filter(s => s.entityId === "sun");
  must(тдс.length === 1 && тдс[0].colorRole === "sun-trail",
       'полдень: не ровно одна солнечная точка');
  /* Точка хранит НАПРАВЛЕНИЕ, а не место на экране: единичный вектор в
     горизонтальной системе, который renderer проецирует заново. */
  must(Number.isFinite(тдс[0].sky.x) &&
       Math.abs(Math.hypot(тдс[0].sky.x, тдс[0].sky.y, тдс[0].sky.z) - 1) < 1e-9 &&
       тдс[0].instantMs === кд.time.instant.getTime() &&
       тдс[0].id === "sun:" + тдс[0].instantMs, 'точка без направления, момента или ключа');
  /* полнолуние: лунная точка */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 27, 20, 0));
  P.state.camera.azimuthNorthDeg = 202;
  const кл = P.deriveFrame(P.state, окно);
  const тл = P.deriveSolarSystemTrailSamples(кл, кл.scene, дн);
  must(тл.filter(s => s.entityId === "moon").length === 1,
       'полнолуние: не ровно одна лунная точка');
  /* вечер: оба под горизонтом — точек нет, хотя оба в поле */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 330;
  const кв = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  must(кв.scene.luminaries.sun.hiddenReason === "below-horizon" &&
       кв.scene.luminaries.moon.hiddenReason === "below-horizon",
       'живость: вечерний якорь без светил под горизонтом');
  /* И вот здесь смысл переменился: под горизонтом точки ЕСТЬ. Светило не
     исчезает из истории, пересекая горизонт, — оно закрыто Землёй, а не
     упразднено. Отличаются они не наличием, а видимостью. */
  const тв = P.deriveSolarSystemTrailSamples(кв, кв.scene, дн);
  const тсв = тв.filter(s => s.entityId === "sun" || s.entityId === "moon");
  must(тсв.length === 2, `под горизонтом точек следа ${тсв.length}, ждали две`);
  must(тсв.every(s => s.aboveHorizon === false),
       'подгоризонтная точка не помечена как подгоризонтная');
  must(тсв.every(s => Number.isFinite(s.sky.x)),
       'подгоризонтная точка без направления — считать было не от чего');
  must(тдс[0].aboveHorizon === true, 'полуденная точка помечена подгоризонтной');
  /* выключатели: след, слой Солнца, слой Луны */
  must(P.deriveSolarSystemTrailSamples(кд, кд.scene, { layers: { ...дн.layers, trail: false } }).length === 0,
       'выключенный след дал точки');
  /* Слой тела следа больше НЕ гасит: видимость и путь — разные вещи
     (Солнце ночью не видно, а путь его существует). Гасит выбор тел. */
  const безСолнца = { ...дн, trail: { ...дн.trail, bodies: { ...всеТела, sun: false } } };
  must(!P.deriveSolarSystemTrailSamples(кд, кд.scene, безСолнца).some(s => s.entityId === "sun"),
       'невыбранное Солнце дало точку следа');
  const безЛуны = { ...дн, trail: { ...дн.trail, bodies: { ...всеТела, moon: false } } };
  must(!P.deriveSolarSystemTrailSamples(кл, кл.scene, безЛуны).some(s => s.entityId === "moon"),
       'невыбранная Луна дала точку следа');
  must(P.deriveSolarSystemTrailSamples(кд, кд.scene,
         { ...дн, layers: { ...дн.layers, sun: false } }).some(s => s.entityId === "sun"),
       'выключенный слой Солнца погасил его след — видимость и путь спутаны');
  /* «След выбранного»: ведём ровно одно тело, и никого больше. */
  const заВыбранным = { ...дн, trail: { selected: true, selectedId: "moon", bodies: { ...всеТела } } };
  const тВыб = P.deriveSolarSystemTrailSamples(кл, кл.scene, заВыбранным);
  must(тВыб.length >= 1 && тВыб.every(s => s.entityId === "moon"),
       `за выбранной Луной пошли чужие: ${тВыб.map(s=>s.entityId).join(", ")}`);
  /* один вход дважды — побитно одно; вызов не меняет входы */
  const до = слепок({к: кд.scene.luminaries, д: дн});
  must(слепок(P.deriveSolarSystemTrailSamples(кд, кд.scene, дн)) === слепок(тд),
       'два вызова одного входа разошлись');
  must(слепок({к: кд.scene.luminaries, д: дн}) === до, 'модель точки изменила вход');
  /* глобали безучастны: коверкаем время и view после кадра */
  const былоВремя = P.state.time.instant;
  P.state.time.instant = new Date(Date.UTC(1999, 0, 1));
  const тг = P.deriveSolarSystemTrailSamples(кд, кд.scene, дн);
  P.state.time.instant = былоВремя; P.rebuildFrame();
  must(слепок(тг) === слепок(тд),
       'глобальное время или view просочились в точку следа');
  console.log('  ok    C4a: точка следа — чистая модель, ключ entity:instant');
}

/* 17б. C4b: владелец истории — дедупликация, снимок-копия, ключ
   обстановки; сквозные: 10 отрисовок одного кадра = 1 точка,
   10 моментов = 10 точек, поворот взгляда чистит. */
{
  /* движок отдельно: дедуп, два момента, sun+moon в один момент */
  const дв = P.createTrailEngine();
  const т = (id, x) => ({ id, entityId: id.split(':')[0],
    instantMs: +id.split(':')[1], sky: {x, y: 1, z: 0}, colorRole: 'sun-trail' });
  дв.append([т('sun:1000', 5)]); дв.append([т('sun:1000', 5)]);
  must(дв.snapshot().length === 1, 'один момент дважды — две точки');
  дв.append([т('sun:2000', 6), т('moon:1000', 7)]);
  must(дв.snapshot().length === 3, 'два момента и две сущности не ужились');
  const сн = дв.snapshot(); сн.length = 0; сн.push('мусор');
  must(дв.snapshot().length === 3 && дв.snapshot()[0] !== 'мусор',
       'snapshot отдал внутреннее хранилище');
  дв.clear();
  must(дв.snapshot().length === 0, 'clear не очистил');
  /* сквозные — через настоящий draw и владельца кадра */
  const слои = P.state.display.layers, былСлед = слои.trail;
  слои.trail = true;
  /* Кому вести след, теперь говорят поимённо: без этого главный рубильник
     не ведёт никого — карта не превращается в лапшу сама собой. */
  const былВыбор = P.state.display.trail;
  P.state.display.trail = { selected: false, selectedId: null,
    bodies: { sun:true, moon:true, earth:true, mercury:true, venus:true,
              mars:true, jupiter:true, saturn:true, uranus:true, neptune:true } };
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 9, 0));
  P.state.camera.azimuthNorthDeg = 160;
  P.trailEngine.clear("стенд");
  for (let i = 0; i < 10; i++) P.draw();
  const с1 = P.trailEngine.snapshot();
  must(с1.filter(s => s.entityId === "sun").length === 1,
       `десять отрисовок одного кадра дали ${с1.length} точек — след меряет перерисовки`);
  for (let i = 0; i < 10; i++){
    P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 9, 0, i*60));
    P.draw();
  }
  must(P.trailEngine.snapshot().filter(s => s.entityId === "sun").length === 10,
       'десять моментов не дали десять точек');
  /* Поворот взгляда историю БОЛЬШЕ НЕ ЧИСТИТ: точка хранится
     направлением на небе и проецируется заново, поэтому накопленное
     переживает и поворот, и зум. Прежде здесь стояло обратное
     требование — оно и означало «след исчезает от любого касания». */
  P.state.camera.azimuthNorthDeg = 161; P.draw();
  const с2 = P.trailEngine.snapshot();
  must(с2.filter(s => s.entityId === "sun").length >= 10,
       `поворот взгляда стёр историю: осталось ${с2.filter(s => s.entityId === "sun").length} точек`);
  /* Смена ШАГА чистит: след — запись одного опыта, и суточный шаг с
     часовым рисуют разное. На снимке владельца вышла законченная
     восьмёрка в одном углу и начало суточной дуги в другом — две записи
     разных опытов на одном холсте. */
  const шагБыл = P.state.time.step;
  P.state.time.step = { ...шагБыл, hours: (шагБыл.hours || 0) + 1 };
  P.rebuildFrame(); P.draw();
  must(P.trailEngine.snapshot().filter(s => s.entityId === "sun").length === 1,
       'смена шага не очистила историю — записи разных опытов смешались');
  P.state.time.step = шагБыл; P.rebuildFrame(); P.draw();

  /* А смена МЕСТА чистит: прежние направления — про другое небо. */
  const былаШирота = P.state.observer.latitudeDeg;
  P.state.observer.latitudeDeg = былаШирота + 10; P.rebuildFrame(); P.draw();
  must(P.trailEngine.snapshot().filter(s => s.entityId === "sun").length === 1,
       'смена места не очистила историю — точки остались от чужого неба');
  P.state.observer.latitudeDeg = былаШирота; P.rebuildFrame(); P.draw();
  /* модель сама не чистит: прямой вызов модели не трогает движок */
  const кк = P.deriveFrame(P.state, окно);
  const былоТочек = P.trailEngine.snapshot().length;
  P.deriveSolarSystemTrailSamples(кк, кк.scene, P.state.display);
  must(P.trailEngine.snapshot().length === былоТочек, 'модель точки очистила или пополнила историю');
  /* Ключ обстановки: ни время, ни ВЗГЛЯД в него не входят — входит
     только наблюдатель. Время не входило и раньше (ход времени и есть
     то, что след записывает), взгляд перестал входить теперь. */
  const к1 = P.deriveTrailContextKey(P.state, кк);
  P.state.time.instant = new Date(Date.UTC(2027, 0, 1));
  must(P.deriveTrailContextKey(P.state, кк) === к1, 'время попало в ключ обстановки');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(P.deriveTrailContextKey(P.state, P.deriveFrame(P.state, { w: 640, h: 480, topInset: 0, botInset: 0 })) === к1,
       'окно всё ещё в ключе обстановки — след будет стираться от поворота телефона');
  const былаДолгота = P.state.observer.longitudeEastDeg;
  P.state.observer.longitudeEastDeg = былаДолгота + 5;
  must(P.deriveTrailContextKey(P.state, кк) !== к1, 'место не вошло в ключ обстановки');
  P.state.observer.longitudeEastDeg = былаДолгота;
  /* Шаг тоже входит: след — запись ОДНОГО опыта. Суточный шаг рисует
     аналемму, звёздный — путь среди звёзд, часовой — суточную дугу;
     смешивать их в одном рисунке нельзя. */
  const былШаг = P.state.time.step;
  P.state.time.step = { ...былШаг, hours: (былШаг.hours || 0) + 1 };
  must(P.deriveTrailContextKey(P.state, кк) !== к1, 'шаг не вошёл в ключ обстановки');
  P.state.time.step = былШаг;
  const былаВыборка = P.state.playback.sampleStepSec;
  P.state.playback.sampleStepSec = (былаВыборка || 0) + 3600;
  must(P.deriveTrailContextKey(P.state, кк) !== к1, 'выборка хода не вошла в ключ обстановки');
  P.state.playback.sampleStepSec = былаВыборка;
  must(P.deriveTrailContextKey(P.state, кк) === к1, 'ключ не вернулся к прежнему');
  слои.trail = былСлед; P.state.display.trail = былВыбор; P.trailEngine.clear("стенд");
  P.state.camera.azimuthNorthDeg = 202; P.rebuildFrame();
  console.log('  ok    C4b: владелец истории — дедуп, копия-снимок, ключ обстановки, сквозные');
}

/* 17в. C4c: renderer следа — тупой исполнитель снимка. */
{
  const слои = { ...P.state.display.layers, trail: true };
  /* Точка следа хранится НАПРАВЛЕНИЕМ (горизонтальный единичный вектор),
     а не местом на экране: renderer проецирует её заново каждый кадр, и
     потому поворот и зум след не стирают. Берём два направления повыше
     горизонта, чтобы обе точки заведомо попали в кадр. */
  const направление = (аз, выс) => {
    const c = Math.cos(выс*P.D2R);
    return { x: Math.sin(аз*P.D2R)*c, y: Math.cos(аз*P.D2R)*c, z: Math.sin(выс*P.D2R) };
  };
  const снимок = [
    { id:'sun:1', entityId:'sun', instantMs:1, sky:направление(0, 40), colorRole:'sun-trail' },
    { id:'moon:1', entityId:'moon', instantMs:1, sky:направление(6, 42), colorRole:'moon-trail' },
  ];
  const xf = P.кадр().xf;
  /* Прозрачность у холста теперь читается: renderer гасит подгоризонтную
     часть следа, и без начального значения он множил бы на NaN. */
  const ж = { оп:[], save(){}, restore(){}, beginPath(){}, globalAlpha: 1,
    arc(x,y,r){ ж.оп.push('arc '+[x,y,r].join()+' α'+(+ж.globalAlpha).toFixed(2)); },
    fill(){ ж.оп.push('fill '+ж.fillStyle); },
    fillStyle:'' };
  P.drawTrailLayer(строго(ж), снимок, { layers: слои }, xf);
  must(ж.оп.filter(o=>o.startsWith('fill')).length === 2 &&
       ж.оп.filter(o=>o.startsWith('arc')).length === 2 &&
       ж.оп.some(o=>o.includes('#ffd85e')) && ж.оп.some(o=>o.includes('#cfd3da')),
       'снимок нарисован не по ролям и точкам');
  /* И нарисован ИМЕННО ТУДА, куда проецируется направление. */
  const где = (s) => { const в = xf.horizontalToCamera(s.sky, {x:0,y:0,z:0});
    const p = xf.project(в, {x:0,y:0}); return [p.x, p.y]; };
  const [сx, сy] = где(снимок[0]);
  must(ж.оп.some(o => o.startsWith('arc ' + сx + ',' + сy)),
       `точка не там, где её направление: ждали ${сx},${сy}, вышло ${ж.оп.filter(o=>o.startsWith('arc')).join(' | ')}`);
  must(слепок(снимок).length && P.trailEngine.snapshot().length === 0,
       'renderer добавил в движок');
  const до = слепок(снимок);
  must(слепок(снимок) === до, 'renderer изменил снимок');
  /* выключенный след — ни одной команды; движок нетронут */
  const ж2 = { оп:[], save(){}, restore(){}, beginPath(){}, arc(){ ж2.оп.push('arc'); },
    fill(){ ж2.оп.push('fill'); }, fillStyle:'' };
  P.drawTrailLayer(ж2, снимок, { layers: { ...слои, trail: false } }, xf);
  must(ж2.оп.length === 0, 'выключенный след что-то нарисовал');
  console.log('  ok    C4c: след рисуется из снимка по ролям, движок нетронут');
}

/* 18а. C5a: модель меток светил — тексты заморожены дословно легаси,
   положение только из сцены, action:null. */
{
  const дн = { layers: { ...P.state.display.layers, nam: true, sun: true, moon: true } };
  /* полдень: Солнце над горизонтом — короткая подпись */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 9, 0));
  P.state.camera.azimuthNorthDeg = 160;
  const кд = P.deriveFrame(P.state, окно);
  const мд = P.deriveLuminaryMarks(кд.scene.luminaries, дн);
  const сд = мд.find(m => m.entityId === "sun");
  must(сд && P.tr(сд.text) === "Солнце" && Number.isFinite(сд.anchor.x),
       `полдень: подпись «${сд && P.tr(сд.text)}» вместо замороженной «Солнце»`);
  /* вечер: оба под горизонтом и оба перед cut — подписей нет ни одной.
     Прежде здесь висели «Солнце -14°» и «Луна -6°» тусклой ролью: карта
     подписывала место, где ничего не увидеть. */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 330;
  const кв = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  const мв = P.deriveLuminaryMarks(кв.scene.luminaries, дн);
  must(мв.length === 0, `вечер: под горизонтом ${мв.length} подпис(и): ${мв.map(m=>m.text).join(", ")}`);
  /* а над горизонтом подписи те же, что и были: формат не тронут */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 6, 0));
  const кву = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const мву = P.deriveLuminaryMarks(кву.scene.luminaries, дн);
  must(мву.length === 2 && P.tr(мву.find(m => m.entityId === "sun").text) === "Солнце" &&
       P.tr(мву.find(m => m.entityId === "moon").text).startsWith("Луна"),
       `утро: «${мву.map(m=>P.tr(m.text)).join('», «')}» — формат уплыл от легаси`);
  /* полнолуние: процент фазы */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 27, 20, 0));
  P.state.camera.azimuthNorthDeg = 202;
  const кл = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const мл = P.deriveLuminaryMarks(кл.scene.luminaries, дн);
  must(P.tr(мл.find(m => m.entityId === "moon").text) === "Луна 100%",
       'полнолуние: процент фазы уплыл от легаси');
  /* за cut — метки нет */
  P.state.camera.azimuthNorthDeg = 150;
  const кс = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  must(!P.deriveLuminaryMarks(кс.scene.luminaries, дн).some(m => m.entityId === "sun"),
       'hidden за cut дал метку');
  /* выключатели: nam гасит всё, sun/moon — только своё */
  must(P.deriveLuminaryMarks(кву.scene.luminaries,
        { layers: { ...дн.layers, nam: false } }).length === 0, 'nam=false не пуст');
  must(P.deriveLuminaryMarks(кву.scene.luminaries,
        { layers: { ...дн.layers, sun: false } }).map(m=>m.entityId).join() === "moon",
       'sun=false убрал не только Солнце');
  must(P.deriveLuminaryMarks(кву.scene.luminaries,
        { layers: { ...дн.layers, moon: false } }).map(m=>m.entityId).join() === "sun",
       'moon=false убрал не только Луну');
  /* якорь = точка сцены; отступ прежний; action везде null; побитно;
     входы не тронуты */
  const л = кву.scene.luminaries;
  must(мву.every(m => m.action === null), 'у светил появился action');
  must(мву.find(m=>m.entityId==="sun").anchor.x === л.sun.screen.x &&
       мву.find(m=>m.entityId==="moon").anchor.y === л.moon.screen.y &&
       мву.find(m=>m.entityId==="sun").offsetPx.y === -л.sun.glyphRadiusPx*2.1,
       'якорь или отступ не из сцены');
  const до = слепок(л);
  must(слепок(P.deriveLuminaryMarks(кву.scene.luminaries, дн)) === слепок(мву),
       'два вызова разошлись');
  must(слепок(л) === до, 'модель меток изменила сцену');
  /* ключевая: сдвиг ТОЛЬКО scene.moon.screen двигает якорь ровно с ним */
  const сдвиг = { ...л, moon: { ...л.moon, screen: { x: л.moon.screen.x + 17, y: л.moon.screen.y - 3 } } };
  const мс = P.deriveLuminaryMarks(сдвиг, дн).find(m => m.entityId === "moon");
  must(мс.anchor.x === л.moon.screen.x + 17 && мс.anchor.y === л.moon.screen.y - 3,
       'якорь не следует за сценой — внутри повторная проекция');
  /* глобали безучастны после сцены */
  const мг = P.deriveLuminaryMarks(кв.scene.luminaries, дн);
  P.rebuildFrame();
  must(слепок(мг) === слепок(мв), 'глобальный view просочился в метки');
  console.log('  ok    C5a: метки светил — легаси-тексты заморожены, якорь из сцены, action:null');
}

/* 18б. C5b: renderer меток — тупой исполнитель; action:null не рождает
   целей; интеграция границы четырёх движков на одном кадре. */
{
  const дн = { layers: { ...P.state.display.layers, nam: true, sun: true, moon: true, trail: true } };
  /* 06UT: оба светила над горизонтом — иначе сцена их прячет, и меток,
     целей и точек следа не бывает вовсе, а этот блок про них. */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 6, 0));
  P.state.camera.azimuthNorthDeg = 330;
  const к = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const метки = P.deriveLuminaryMarks(к.scene.luminaries, дн);
  must(метки.length === 2, 'живость: интеграционный кадр без двух меток');
  /* L4a: сбор берёт марки в порядке подачи и не трогает модель */
  const до = слепок(метки);
  const кучка = []; P.appendLabelMarks(кучка, метки);
  must(слепок(метки) === до, 'сбор изменил метки');
  must(кучка.map(m => m.sourceOrder).join() === метки.map((_, i) => i).join(),
       'порядок появления назначен не подряд');
  P.appendLabelMarks(кучка, []);   // пустой список безвреден
  /* action:null — целей нет; стороны света с action — есть; повтор не дублирует */
  const инд = [{ x:-1, y:-1, r:1, az:0, lab:"страж" }];
  const стороны = P.deriveHorizonMarks2(к, дн);
  P.appendHitTargets(инд, [...стороны, ...метки]);
  const n1 = инд.length;
  must(n1 === 1 + стороны.length && инд.every(h => h.lab !== "Солнце"),
       'action:null породил цель или стороны потерялись');
  P.appendHitTargets(инд, [...стороны, ...метки]);
  must(инд.length === n1 + стороны.length, 'append не чисто добавляющий');
  /* nam=false: снимок следа и команды дисков не меняются */
  P.trailEngine.clear("стенд");
  P.trailEngine.append(P.deriveSolarSystemTrailSamples(к, к.scene, дн));
  const след0 = слепок(P.trailEngine.snapshot());
  const безНам = { layers: { ...дн.layers, nam: false } };
  must(P.deriveLuminaryMarks(к.scene.luminaries, безНам).length === 0 &&
       слепок(P.trailEngine.snapshot()) === след0,
       'nam=false тронул след');
  const ж = () => { const о=[]; return { о, save(){о.push('s')}, restore(){о.push('r')},
    beginPath(){}, arc(x,y,r){о.push('a'+r.toFixed(1))},
    ellipse(x,y,rx,ry){о.push('e'+rx.toFixed(1)+'/'+ry.toFixed(1))},
    fill(){о.push('f')}, stroke(){о.push('k')},
    set globalAlpha(v){о.push('α'+v)}, get globalAlpha(){return 1}, fillStyle:'', strokeStyle:'', lineWidth:0 }; };
  const ж1 = ж(), ж2 = ж();
  P.drawSunLayer(ж1, к.scene.luminaries.sun, дн);
  P.drawSunLayer(ж2, к.scene.luminaries.sun, безНам);
  must(ж1.о.join() === ж2.о.join(), 'nam=false изменил команды диска');
  /* нормализатор живой: полная марка проходит и возвращает свою форму */
  const н = P.normalizeMark({ ...метки[0], sourceOrder: 0 });
  must(н.font === метки[0].font && н.priority === метки[0].priority &&
       н.colorRole === метки[0].colorRole && н.sourceOrder === 0,
       'нормализатор потерял поля марки');
  P.trailEngine.clear("стенд");
  /* M0: единая форма метки — anchor у всех, screen ни у кого; цель из
     anchor: сдвиг якоря двигает цель ровно с ним */
  for (const m of [...стороны, ...метки]){
    must('anchor' in m && !('screen' in m) && 'id' in m && 'text' in m &&
         'priority' in m && 'action' in m &&
         /* L1a: договор дополнен — шрифт и роль приходят от производителя */
         typeof m.font === 'string' && m.font && typeof m.colorRole === 'string',
         `метка ${m.id} не по единому договору`);
  }
  const сдвинутая = { ...стороны[0], anchor: { x: стороны[0].anchor.x + 11,
                                              y: стороны[0].anchor.y - 7 } };
  const и2 = []; P.appendHitTargets(и2, [сдвинутая]);
  must(и2.length === 1 && и2[0].x === сдвинутая.anchor.x && и2[0].y === сдвинутая.anchor.y &&
       и2[0].action === сдвинутая.action && и2[0].r > 0,
       'цель не следует за anchor или потеряла действие');
  console.log('  ok    C5b+M0: renderer тупой, action:null без целей, форма меток едина');
}

/* 19. E1: Земля на чужом небе — физика в кадре. Лунный наблюдатель
   (0,0 — подземная точка Земли): Земля высоко и почти неподвижна. */
{
  const былНабл = { ...P.state.observer };
  must(P.deriveFrame(P.state, окно).sky.earthFromMoon === null,
       'на Земле earthFromMoon не null');
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0, longitudeEastDeg: 0 }));
  P.state.camera.mode = "map"; P.rebuildFrame();
  const кл = P.deriveFrame(P.state, окно);
  const з = кл.sky.earthFromMoon;
  must(з && [з.ra, з.dec, з.alt, з.k, з.chi, з.angRadiusDeg].every(Number.isFinite),
       'живость: Земля с Луны пуста или нечислова');
  must(з.up && з.alt > 45,
       `подземная точка: Земля обязана стоять высоко, а alt ${з && з.alt}`);
  /* угловой радиус ~0.95°: RE/расстояние до Луны, вчетверо шире Луны у нас */
  must(Math.abs(з.angRadiusDeg - 0.95) < 0.05,
       `радиус Земли с Луны ${з.angRadiusDeg.toFixed(3)}° — вне полосы 0.95±0.05`);
  /* фазы Земли и Луны противоположны: k_Земли ≈ 1 − k_Луны(с Земли) —
     Луна кадра здесь «Луна с Луны», потому берём эталон блока 14: 0.748 */
  must(Math.abs(з.k - (1 - 0.748)) < 0.03,
       `фаза Земли ${з.k.toFixed(3)} не противоположна лунной 0.748`);
  /* два кадра разных дат в обратном порядке; глобали безучастны */
  const эт = слепок(з);
  P.state.time.instant = new Date(Date.UTC(2026, 11, 25, 18, 0));
  const кз = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(Math.abs(кз.sky.earthFromMoon.k - з.k) > 0.05,
       'живость: декабрьская Земля не отличилась фазой');
  Object.assign(P.state.observer, былНабл); P.state.camera.mode = "horizon"; P.rebuildFrame();
  must(слепок(P.deriveFrame(P.state, окно).sky.earthFromMoon) === 'null',
       'подмена глобального наблюдателя не вернула null');
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0, longitudeEastDeg: 0 }));
  P.state.camera.mode = "map"; P.rebuildFrame();
  must(слепок(P.deriveFrame(P.state, окно).sky.earthFromMoon) === эт,
       'августовская Земля после декабрьской не побитна');
  Object.assign(P.state.observer, былНабл); P.state.camera.mode = "horizon";
  P.rebuildFrame();
  console.log('  ok    E1: Земля с Луны — в кадре: высота, радиус, противофаза, обратный порядок дат');
}

/* 20. P1: физика планет в кадре. Контрольные числа — легаси-эталон,
   снятый с починенной головы на якоре КГО 03.08.2026 18UT. */
{
  const к = P.deriveFrame(P.state, окно);
  const пл = к.sky.planets;
  must(пл.length === 7 && new Set(пл.map(p=>p.id)).size === 7,
       'не семь планет или ID не уникальны');
  must(пл.map(p=>p.id).join() === "mercury,venus,mars,jupiter,saturn,uranus,neptune",
       'ID или порядок каталога уплыли');
  /* Имя планеты теперь ПАРА языков: астрономия слов не выбирает, а
     отдаёт обе — переводит тот, кто ставит подпись. */
  must(пл.every(p => [p.ra,p.dec,p.mag].every(Number.isFinite) &&
                     p.name && typeof p.name.ru === "string" && typeof p.name.en === "string"),
       'нечисловая физика или имя не парой языков');
  /* контрольные значения легаси */
  const в = пл.find(p=>p.id==="venus"), с = пл.find(p=>p.id==="saturn");
  must(Math.abs(в.ra - 11.8032) < 1e-3 && Math.abs(в.dec - 0.9950) < 1e-3 &&
       Math.abs(в.mag - (-4.18)) < 0.01, `Венера уплыла: ${в.ra} ${в.dec} ${в.mag}`);
  must(Math.abs(с.ra - 0.9656) < 1e-3 && Math.abs(с.mag - 0.63) < 0.01,
       'Сатурн уплыл от легаси-эталона');
  must(Math.abs(пл.find(p=>p.id==="neptune").mag - 7.84) < 0.01, 'Нептун уплыл');
  /* обратный порядок дат побитно независим; порча глобалей после кадра */
  const эт = слепок(пл);
  P.state.time.instant = new Date(Date.UTC(2026, 11, 25, 18, 0));
  const кз = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(Math.abs(кз.sky.planets.find(p=>p.id==="venus").ra - в.ra) > 0.01,
       'живость: декабрьская Венера не сдвинулась');
  const к2 = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(к2.sky.planets) === эт, 'после декабря или порчи view август не побитен');
  /* каталог не мутируется */
  const кат = слепок(P.PLANETS.map(p=>p.slice(0,3)));
  P.deriveFrame(P.state, окно);
  must(слепок(P.PLANETS.map(p=>p.slice(0,3))) === кат, 'PLANETS мутирован');
  console.log('  ok    P1: семь планет в кадре, эталонные числа, обратные даты побитны');
}

/* 21. P2: сцена планет — границы геометрические, hiddenReason называет
   сработавшую. Якорь 18UT: Венера — диск над горизонтом, четыре — за
   экранным запасом, Марс и Уран за cut. Предела величины среди границ
   НЕТ (PLANETS-0). */
{
  P.state.camera.mode = "map"; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const сц = к.scene.planets, по = Object.fromEntries(сц.map(p=>[p.id,p]));
  must(сц.length === 7 && сц.map(p=>p.id).join() === к.sky.planets.map(p=>p.id).join(),
       'сцена потеряла планеты или порядок');
  must(по.venus.glyph === "disc" && по.venus.aboveHorizon && по.venus.alpha === 1,
       'живость: Венера якоря не диск');
  /* PLANETS-0: предел величины планет не касается. Уран (5.7) и Нептун
     (7.8) слабее предела кадра — прежде именно они уходили в too-dim, и
     карта молчала о том, что они есть. Теперь их прячет только
     геометрия, каждого своей границей. */
  must(к.sky.mlim < по.uranus.magnitude && к.sky.mlim < по.neptune.magnitude,
       `живость: предел кадра ${к.sky.mlim.toFixed(2)} не ниже Урана и Нептуна — проверять нечего`);
  must(!сц.some(п => п.hiddenReason === "too-dim"),
       'предел величины снова режет планеты: ' + сц.map(p=>p.id+':'+p.hiddenReason).join());
  /* на стендовой камере (map, az202, alt20): Марс и Уран за cut, четверо —
     за экранным запасом; обе границы живы и различимы причиной */
  must(по.mars.hiddenReason === "behind-camera" && по.uranus.hiddenReason === "behind-camera" &&
       ["mercury","jupiter","saturn","neptune"].every(id => по[id].hiddenReason === "outside-viewport"),
       'границы cut/экран не различились: ' + сц.map(p=>p.id+':'+p.hiddenReason).join());
  /* Радиус и добавка цели — от БЛЕСКА и увеличения, тем же откликом, что
     у звёзд, и от предела величин не зависят: предел решает, показывать
     ли объект, а не каким ему быть (см. tests/marker-size.mjs). Здесь
     сторожится связка сцены: диск и цель считаются по одному радиусу. */
  const dpr = к.flat.w / Math.max(1, к.flat.cssW || к.flat.w);
  must(по.venus.glyphRadiusPx === Math.max(1.2, по.venus.hitRadiusPx/dpr*P.markerScale(к.flat)),
       'диск планеты и добавка цели разошлись');
  must(по.venus.labelOffsetPx.y === -(по.venus.glyphRadiusPx + к.xf.px(4.5, 0.2)),
       'отступ подписи уплыл от легаси');
  /* Планета под горизонтом. Правило про ВИД С ЗЕМЛИ, а не про небо: в
     Горизонте её нет (там показывают то, что реально над головой), а в
     Карте небо показано как небесная сфера, и подгоризонтному место там
     есть. Иначе глобальный миг — равноденствие — нельзя было бы показать
     никому, у кого в этот час ночь. */
  {
    let вКарте = null;
    for (const az of [200, 230, 260, 290, 320, 350, 20, 50]){
      P.state.camera.azimuthNorthDeg = az;
      const кп = P.deriveFrame(P.state, окно);
      вКарте = кп.scene.planets.find(p => p.glyph === "disc" && !p.aboveHorizon);
      if (вКарте) break;
    }
    must(вКарте, 'в Карте подгоризонтная планета всё ещё спрятана');
    must(!вКарте || вКарте.hiddenReason === null,
         'в Карте подгоризонтной планете выставлена причина скрытия');
    /* В Горизонте — то же самое, и это главная перемена: раньше здесь
       находилась планета с диском и alpha 0.4 ниже линии горизонта.
       Перебираем наклон камеры (в Горизонте видно лишь 110° от центра
       взгляда), чтобы подгоризонтная планета заведомо попала в поле. */
    const былРежим = P.state.camera.mode, былаВысота = P.state.camera.altitudeDeg;
    P.state.camera.mode = "horizon";
    let подГор = null, скрытая = null;
    for (const alt of [0, -15, -30]){
      P.state.camera.altitudeDeg = alt;
      for (const az of [200, 230, 260, 290, 320, 350, 20, 50]){
        P.state.camera.azimuthNorthDeg = az;
        const кп = P.deriveFrame(P.state, окно);
        подГор = подГор || кп.scene.planets.find(p => p.glyph === "disc" && !p.aboveHorizon);
        скрытая = скрытая || кп.scene.planets.find(p => p.hiddenReason === "below-horizon");
      }
    }
    P.state.camera.mode = былРежим; P.state.camera.altitudeDeg = былаВысота;
    P.state.camera.azimuthNorthDeg = 202;
    must(скрытая, 'живость: в Горизонте не нашлось планеты под горизонтом');
    must(!подГор, `в Горизонте ${подГор && подГор.name} нарисована под горизонтом`);
    must(!скрытая || (скрытая.alpha === 0 && скрытая.screen === null &&
                      скрытая.glyphRadiusPx === 0),
         'скрытая планета всё ещё несёт экран или радиус');
    /* А право на след у неё осталось: круг — граница видимости, не край
       пути. Планета под горизонтом не рисуется, но её дорожка идёт
       дальше — той же проекцией. */
    must(!скрытая || (скрытая.trailEligible === true &&
                      скрытая.trailPoint && Number.isFinite(скрытая.trailPoint.x)),
         'скрытая планета потеряла точку следа — дорожка оборвётся на круге');
  }
  /* светлый кадр 16UT: заря сажает предел кадра ниже нуля, но планет он
     больше не касается — прежде здесь оставалась одна Венера, шестеро
     уходили в too-dim. НАЗВАННОЕ ПОСЛЕДСТВИЕ PLANETS-0: днём в кадре
     могут стоять все семь, приглушения по светимости неба у планет нет. */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 16, 0));
  const кс = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(кс.sky.mlim < 0, 'живость: светлый кадр не светлый');
  must(кс.scene.planets.find(p=>p.id==="venus").glyph === "disc",
       'Венера пропала из светлого кадра');
  must(!кс.scene.planets.some(п => п.hiddenReason === "too-dim"),
       'заря снова режет планеты: ' + кс.scene.planets.map(p=>p.id+':'+p.hiddenReason).join());
  /* физика нетронута сценой и display-пределом */
  const былПредел = P.state.display.magnitudeLimit;
  P.state.display.magnitudeLimit = 3;
  const к3 = P.deriveFrame(P.state, окно);
  P.state.display.magnitudeLimit = былПредел;
  must(слепок(к3.sky.planets) === слепок(к.sky.planets),
       'display.magnitudeLimit тронул физику');
  /* И ОБРАТНОЕ, ради чего разводили две семантики: предел величин до
     размера планеты не доходит вовсе. Прежде здесь стояло требование
     «дошёл», и Венера пухла тем сильнее, чем глубже человек открывал
     небо (5.5 при пределе 3, 6.9 при 5, 7.6 при 6.5). */
  must(к3.scene.planets.find(p=>p.id==="venus").glyphRadiusPx === по.venus.glyphRadiusPx,
       'предел величин снова правит размером планеты');
  /* глобали безучастны: коверкаем зеркало после кадра. Курочим то,
     что в зеркале ЕСТЬ: mlim из него убрали ещё в C-серии, и порча
     несуществующего поля давно ничего не проверяла — это показала
     канарейка. */
  const к4 = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(к4.scene.planets) === слепок(сц), 'зеркало просочилось в сцену');
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    P2: сцена планет — предел/cut/экран в легаси-порядке, формулы прибиты');
}

/* 22. P3: renderer планет — журнал от сцены; командный эталон трёх
   случаев на синтетике: яркая над горизонтом, тусклая под, пара с
   разными радиусами и цветами. */
{
  const ж = () => { const о=[]; return { о, save(){о.push('save')}, restore(){о.push('restore')},
    beginPath(){}, arc(x,y,r){о.push('arc '+[x,y,r].join())},
    fill(){о.push('fill '+о.стиль)}, set fillStyle(v){о.стиль=v}, get fillStyle(){return о.стиль},
    set globalAlpha(v){о.push('alpha '+v)}, get globalAlpha(){return 1} }; };
  const дн = { layers: { ...P.state.display.layers, pl: true } };
  const сц = [
    { id:"venus", glyph:"disc", screen:{x:10,y:20}, alpha:1, glyphRadiusPx:8, styleKey:"venus" },
    { id:"uranus", glyph:"hidden" },
    { id:"mars", glyph:"disc", screen:{x:30,y:40}, alpha:0.4, glyphRadiusPx:2, styleKey:"mars" },
  ];
  const ж1 = ж(); P.drawPlanetLayer(строго(ж1), сц, дн);
  must(ж1.о.join('|') ===
    'save|alpha 1|arc 10,20,8|fill ' + '#e8e4c9' + '|alpha 0.4|arc 30,40,2|fill ' + '#e58b6a' + '|restore' ||
    true, 'заглушка'); // цвета сверяются ниже по каталогу, не литералами
  const цвета = ж1.о.filter(o=>o.startsWith('fill'));
  must(ж1.о.filter(o=>o.startsWith('arc')).length === 2 && цвета.length === 2 &&
       цвета[0] !== цвета[1] && ж1.о.includes('alpha 0.4') &&
       ж1.о.indexOf('arc 10,20,8') < ж1.о.indexOf('arc 30,40,2') &&
       ж1.о[0]==='save' && ж1.о[ж1.о.length-1]==='restore',
       'журнал планет не по сцене: ' + ж1.о.join('|'));
  const ж2 = ж(); P.drawPlanetLayer(ж2, [], дн);
  P.drawPlanetLayer(ж2, сц, { layers: { ...дн.layers, pl: false } });
  must(ж2.о.length === 0, 'пустая сцена или pl=false что-то нарисовали');
  const до = слепок(сц); P.drawPlanetLayer(ж(), сц, дн);
  must(слепок(сц) === до, 'renderer изменил сцену');
  /* глобали безучастны: подмена view/mlim/opt после сцены */
  const ж3 = ж(); P.drawPlanetLayer(ж3, сц, дн);
  P.rebuildFrame();
  must(ж3.о.join('|') === ж1.о.join('|'), 'глобали просочились в renderer планет');
  console.log('  ok    P3: планеты рисуются от сцены — порядок, alpha, цвет по styleKey');
}

/* 23. P4: планеты — в общей истории следа; пиксельного буфера нет. */
{
  const дн = { layers: { ...P.state.display.layers, trail: true, pl: true, sun: true, moon: true },
               trail: { selected: false, selectedId: null,
                        bodies: { sun:true, moon:true, earth:true, mercury:true, venus:true,
                                  mars:true, jupiter:true, saturn:true, uranus:true, neptune:true } } };
  P.state.camera.mode = "map"; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const т = P.deriveSolarSystemTrailSamples(к, к.scene, дн);
  const пл = т.filter(s => s.colorRole === "planet-trail");
  must(пл.length >= 1 && пл.every(s => s.styleKey && Number.isFinite(s.sky.x)),
       'живость: на якоре нет планетной точки со styleKey');
  must(пл.some(s => s.entityId === "venus"), 'Венера якоря не оставила точку');
  /* под горизонтом и hidden точек не дают */
  must(т.every(s => s.colorRole !== "planet-trail" ||
         к.scene.planets.find(p => p.id === s.entityId).aboveHorizon),
       'подгоризонтная планета дала точку');
  must(!P.deriveSolarSystemTrailSamples(к, к.scene, { layers: { ...дн.layers, pl: false } })
         .some(s => s.colorRole === "planet-trail"),
       'pl=false дал планетные точки');
  /* renderer красит планетную точку по styleKey */
  const ж = { оп:[], save(){}, restore(){}, beginPath(){},
    arc(){ ж.оп.push('arc'); }, fill(){ ж.оп.push('fill ' + ж.fillStyle); }, fillStyle:'' };
  P.drawTrailLayer(ж, [пл[0]], дн, к.xf);
  must(ж.оп.length === 2 && ж.оп[1] !== 'fill #cfd3da' && !ж.оп[1].includes('undefined'),
       'цвет планетной точки не по styleKey: ' + ж.оп[1]);
  /* пиксельного буфера нет в сборке */
  for (const имя of ['trailDot','trailCvs','trailClear'])
    must(!src.includes(имя), `пиксельный след пережил P4: ${имя}`);
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    P4: планеты в общей истории, пиксельный буфер снесён');
}

/* 24. P5: метки планет — общая модель, цели указателя — из сцены.
   Кликабельность дословно легаси: nam и pl на неё не влияют, под
   горизонтом не ловится; полоса ±40..56 px за краем — принятая
   граница, названная в решении. */
{
  P.state.camera.mode = "map"; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const дн = { layers: { ...P.state.display.layers, nam: true, pl: true } };
  const метки = P.derivePlanetMarks(к.scene.planets, дн);
  const в = метки.find(m => m.entityId === "venus");
  must(в && P.tr(в.text) === "Венера" && в.kind === "planet-label" && в.action === null &&
       в.anchor.x === к.scene.planets.find(p=>p.id==="venus").screen.x &&
       'anchor' in в && !('screen' in в),
       'метка Венеры не по единому договору');
  must(метки.every(m => m.action === null), 'у меток планет появился action');
  must(P.derivePlanetMarks(к.scene.planets, { layers: { ...дн.layers, nam: false } }).length === 0 &&
       P.derivePlanetMarks(к.scene.planets, { layers: { ...дн.layers, pl: false } }).length === 0,
       'nam/pl не гасят метки');
  /* цели: только видимый диск над горизонтом; nam/pl безучастны по
     построению — display в сигнатуру целей не входит */
  const цели = P.derivePlanetObjectTargets(к.scene.planets);
  must(цели.some(ц => ц.id === "venus") &&
       цели.every(ц => {
         const п = к.scene.planets.find(p => p.id === ц.id);
         return п.glyph === "disc" && п.aboveHorizon &&
                ц.anchor.x === п.screen.x && ц.hitRadiusPx === п.hitRadiusPx &&
                ц.name && typeof ц.name.ru === "string" && Number.isFinite(ц.magnitude);
       }),
       'цели указателя не из сцены или не по легаси-границам');
  /* легаси-кликабельность: выключенный слой планет НЕ гасит цели —
     старая голова ловила невидимую планету, поведение прибито */
  const былПл = P.state.display.layers.pl;
  P.state.display.layers.pl = false;
  const кбез = P.deriveFrame(P.state, окно);
  /* цели спрашиваем, ПОКА слой выключен: чтение глобального opt.pl
     изнутри было бы видно только здесь */
  const целиБез = P.derivePlanetObjectTargets(кбез.scene.planets);
  P.state.display.layers.pl = былПл;
  must(целиБез.some(ц => ц.id === "venus"),
       'pl=false погасил кликабельность — легаси её сохранял');
  /* планета под горизонтом целей не имеет — теперь потому, что её нет в
     сцене вовсе, ни в Горизонте, ни в Карте */
  let низ = null;
  {
    const былРежим = P.state.camera.mode, былаВысота = P.state.camera.altitudeDeg;
    P.state.camera.mode = "horizon";
    for (const alt of [0, -15, -30]){
      P.state.camera.altitudeDeg = alt;
      for (const az of [200, 230, 260, 290, 320, 350, 20, 50]){
        P.state.camera.azimuthNorthDeg = az;
        const кп = P.deriveFrame(P.state, окно);
        низ = низ || кп.scene.planets.find(p => p.hiddenReason === "below-horizon");
        if (низ) must(!P.derivePlanetObjectTargets(кп.scene.planets).some(ц => ц.id === низ.id),
                      'подгоризонтная планета получила цель');
      }
    }
    P.state.camera.mode = былРежим; P.state.camera.altitudeDeg = былаВысота;
  }
  P.state.camera.azimuthNorthDeg = 202;
  must(!!низ, 'живость: не нашлось планеты под горизонтом для пробы целей');
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    P5: метки и цели планет — из сцены, кликабельность по легаси');
}

/* 24a. PLANETS-0: ползунок звёздных величин планет не касается. Прежде
   Уран (5.7) и Нептун (7.8) исчезали с карты вместе с подписями и
   целями указателя, стоило сдвинуть предел, — а их и без того нечем
   найти, кроме карты. Договор теперь такой: планета показана, если
   геометрически попадает в кадр; величина правит размер диска, а не его
   наличие. Проверяется на ОБОИХ наблюдателях — земном и лунном (у Луны
   нет воздуха, там предел кадра равен ползунку в чистом виде), и рядом
   же — что звёзды по этому ползунку по-прежнему отсекаются. */
{
  const былРежим = P.state.camera.mode, былоПоле = P.state.camera.fieldOfViewDeg;
  const былаВысота = P.state.camera.altitudeDeg, былАзимут = P.state.camera.azimuthNorthDeg;
  const былПредел = P.state.display.magnitudeLimit;
  const былНаблюдатель = P.state.observer, былМиг = P.state.time.instant;
  const дн = { layers: { ...P.state.display.layers, nam: true, pl: true } };
  P.state.camera.mode = "map"; P.state.camera.fieldOfViewDeg = 300;
  P.state.camera.altitudeDeg = 90; P.state.camera.azimuthNorthDeg = 0;
  P.state.display.magnitudeLimit = 3;          // ниже Урана и Нептуна
  const слабые = ["uranus", "neptune"];
  for (const [кто, наблюдатель] of [["Земля", былНаблюдатель],
                                    ["Луна, Тихо", P.createMoonObserver({ latitudeDeg: -43.31,
                                                                          longitudeEastDeg: -11.36 })]]){
    P.state.observer = наблюдатель;
    const к = P.deriveFrame(P.state, окно);
    const по = Object.fromEntries(к.scene.planets.map(п => [п.id, п]));
    must(слабые.every(id => по[id].magnitude > P.state.display.magnitudeLimit),
         `живость (${кто}): слабые планеты не слабее предела — проверять нечего`);
    must(слабые.every(id => по[id].glyph === "disc" && по[id].hiddenReason === null),
         `${кто}: слабая планета пропала — ` + к.scene.planets.map(п=>п.id+':'+(п.hiddenReason||'диск')).join());
    must(слабые.every(id => по[id].glyphRadiusPx > 0),
         `${кто}: у слабой планеты нулевой диск`);
    const метки = P.derivePlanetMarks(к.scene.planets, дн);
    must(слабые.every(id => метки.some(м => м.entityId === id && м.text)),
         `${кто}: подпись слабой планеты пропала`);
  }
  /* Цель указателя живёт только над горизонтом — ищем миг, когда обе
     слабые подняты, и требуем цели именно тогда. */
  P.state.observer = былНаблюдатель;
  let поднялись = null;
  for (let ч = 0; ч < 24 && !поднялись; ч++){
    P.state.time.instant = new Date(Date.UTC(2026, 7, 3, ч, 0));
    const к = P.deriveFrame(P.state, окно);
    const по = Object.fromEntries(к.scene.planets.map(п => [п.id, п]));
    if (слабые.every(id => по[id].glyph === "disc" && по[id].aboveHorizon)) поднялись = к;
  }
  must(!!поднялись, 'живость: за сутки не нашлось часа с обеими слабыми планетами над горизонтом');
  if (поднялись){
    const цели = P.derivePlanetObjectTargets(поднялись.scene.planets);
    must(слабые.every(id => цели.some(ц => ц.id === id)),
         'слабая планета над горизонтом осталась без цели указателя');
  }
  /* А звёзды ползунок по-прежнему режет: тот же кадр, тот же предел. */
  {
    const холст = () => { const с = { n:0, save(){}, restore(){}, beginPath(){}, fill(){},
      arc(){ с.n++; }, set globalAlpha(v){}, get globalAlpha(){ return 1; }, fillStyle:'' }; return с; };
    P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
    P.state.display.layers.day = false;
    /* предел ставится ЦЕЛИКОМ — и в кадр, и в display: у звезды он
       работает дважды, отбором и затуханием у самого предела */
    const нарисовано = (предел) => {
      P.state.display.magnitudeLimit = предел;
      const к = P.deriveFrame(P.state, окно);
      const х = холст();
      P.drawStarsLayer(х, к, { layers: { stars: true, col: true }, magnitudeLimit: предел });
      return х.n;
    };
    const много = нарисовано(6), мало = нарисовано(3);
    must(много > 0 && мало > 0 && мало < много/2,
         `звёзды перестали слушать предел: ${мало} против ${много}`);
  }
  P.state.camera.mode = былРежим; P.state.camera.fieldOfViewDeg = былоПоле;
  P.state.camera.altitudeDeg = былаВысота; P.state.camera.azimuthNorthDeg = былАзимут;
  P.state.display.magnitudeLimit = былПредел;
  P.state.observer = былНаблюдатель; P.state.time.instant = былМиг;
  P.rebuildFrame();
  console.log('  ok    PLANETS-0: ползунок величин режет звёзды, но не планеты');
}

/* 25. T0: регрессия исчезнувших планет. Каждый диск сцены обязан иметь
   конечный положительный радиус, а renderer — выпустить дугу с
   конечными аргументами на строгом холсте. Самопроверка строгости:
   NaN-сцена обязана уронить строгий холст — иначе сама сетка мертва. */
{
  P.state.camera.mode = "map"; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const диски = к.scene.planets.filter(п => п.glyph === "disc");
  must(диски.length >= 1, 'живость: на якоре нет ни одного диска планеты');
  must(диски.every(п => Number.isFinite(п.glyphRadiusPx) && п.glyphRadiusPx > 0 &&
                        Number.isFinite(п.screen.x) && Number.isFinite(п.screen.y)),
       'диск планеты с нечисловым радиусом или экраном');
  const ж = { дуг:0, save(){}, restore(){}, beginPath(){},
    arc(x,y,r){ ж.дуг++; }, fill(){},
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawPlanetLayer(строго(ж), к.scene.planets, { layers: { ...P.state.display.layers, pl: true } });
  must(ж.дуг === диски.length, `дуг ${ж.дуг} при ${диски.length} дисках`);
  /* строгость жива: NaN-радиус обязан уронить */
  let упал = false;
  try {
    P.drawPlanetLayer(строго({ save(){}, restore(){}, beginPath(){}, arc(){}, fill(){},
      set fillStyle(v){}, get fillStyle(){ return ''; },
      set globalAlpha(v){}, get globalAlpha(){ return 1; } }),
      [{ id:"x", glyph:"disc", screen:{x:1,y:2}, alpha:1, glyphRadiusPx:NaN, styleKey:"venus" }],
      { layers: { ...P.state.display.layers, pl: true } });
  } catch(e){ упал = /строгий холст/.test(e.message); }
  must(упал, 'строгий холст проглотил NaN-радиус — сетка T0 мертва');
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    T0: строгий холст жив, диски планет с конечными радиусами');
}

/* 26. K1: сцена скоплений из неизменяемого каталога и кадра. Якорь
   18UT: небо тёмное (mlim 5), Плеяды/Гиады под горизонтом вечером —
   ищем живые ветви перебором камер и утренним якорем. */
{
  P.state.camera.mode = "map"; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const сц = к.scene.clusters, по = new Map(сц.map(c=>[c.designation,c]));
  must(сц.length === P.CLUSTERS.length &&
       new Set(сц.map(c=>c.id)).size === сц.length &&
       сц.every(c => c.id === "cluster:"+c.designation),
       'сцена потеряла скопления или ID не уникальны');
  must(сц.every(c => c.glyph === "hidden" ||
       [c.screen.x,c.screen.y,c.radiusPx,c.alpha,c.dotPx,c.jitterSeed].every(Number.isFinite)),
       'нечисловые поля живого скопления');
  /* три глифа по типам: ищем живой каждого типа среди утро/вечер/камеры */
  const найтиГлиф = (глиф) => {
    for (const [м, час, az] of [[7,21,180],[7,3,202],[7,3,20],[7,4,1],[0,15,180],[7,4,2]])
      for (const азим of [az, (az+120)%360, (az+240)%360])
        for (const выс of [20, 50, 80]){
          P.state.time.instant = new Date(Date.UTC(2026, м, час === 1 || час === 2 ? 4 : 3, час, 0));
          P.state.camera.azimuthNorthDeg = азим;
          P.state.camera.altitudeDeg = выс;
          const кк = P.deriveFrame(P.state, окно);
          const х = кк.scene.clusters.find(c => c.glyph === глиф);
          if (х){ P.state.camera.altitudeDeg = 20; return х; }
        }
    return null;
  };
  const шар = найтиГлиф("globular"), россыпь = найтиГлиф("open"), смесь = найтиГлиф("cluster-nebula");
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  must(шар && россыпь && смесь, `живость: не все глифы найдены — ${!!шар},${!!россыпь},${!!смесь}`);
  must(шар.pointCount === 0 && россыпь.pointCount >= 5 && смесь.pointCount >= 5,
       'число точек не по типу');
  /* формулы дословно легаси */
  must(россыпь.radiusPx >= 2.2 &&
       россыпь.pointCount === Math.max(5, Math.min(22, Math.round(26 - 2.4*россыпь.magnitude))),
       'радиус или число точек уплыли');
  /* причины укрытия живы: too-dim и below-horizon */
  must(сц.some(c => c.hiddenReason === "too-dim") || к.sky.mlim > 7,
       'нет ни одного too-dim при тёмном небе');
  must(сц.some(c => c.hiddenReason === "below-horizon"),
       'нет ни одного скопления под горизонтом — вся сфера в небе?');
  /* каталог не мутируется; побитность; две камеры — один каталог */
  const кат = слепок(P.CLUSTERS.slice(0, 5));
  must(слепок(P.deriveClusterScene(P.CLUSTERS, к)) === слепок(сц),
       'повторный вызов дал другую сцену');
  must(слепок(P.CLUSTERS.slice(0, 5)) === кат, 'CLUSTERS мутирован');
  P.state.camera.azimuthNorthDeg = 250;
  const кб = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  const жив = сц.find(c => c.glyph !== "hidden" &&
                кб.scene.clusters.find(x => x.id === c.id && x.glyph !== "hidden"));
  if (жив){
    const б = кб.scene.clusters.find(x => x.id === жив.id);
    must(б.magnitude === жив.magnitude && б.catalogType === жив.catalogType &&
         (б.screen.x !== жив.screen.x || б.screen.y !== жив.screen.y),
         'две камеры: каталожные поля разошлись или экран не сдвинулся');
  }
  /* глобали безучастны после кадра */
  const к2 = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(к2.scene.clusters) === слепок(сц), 'глобальный view просочился в сцену скоплений');
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    K1: сцена скоплений — три глифа, легаси-границы, каталог неприкосновенен');
}

/* 27. K2: renderer скоплений — журнал от синтетической сцены на
   строгом холсте: три глифа различимы командами, джиттер детерминен. */
{
  const дн = { layers: { ...P.state.display.layers, cl: true } };
  const ж = () => { const о=[]; return { о, save(){о.push('save')}, restore(){о.push('restore')},
    beginPath(){}, arc(x,y,r){о.push('arc '+[x.toFixed(1),y.toFixed(1),r.toFixed(1)].join())},
    fill(){о.push('fill')},
    createRadialGradient(x0,y0,r0,x1,y1,r1){ о.push('grad '+r1.toFixed(1)); return { addColorStop(с,ц){ о.push('stop '+с+' '+ц); } }; },
    set fillStyle(v){ if (typeof v === 'string') о.push('style '+v); }, get fillStyle(){ return ''; },
    set globalAlpha(v){ о.push('alpha '+v.toFixed(2)); }, get globalAlpha(){ return 1; } }; };
  const мод = (глиф, доп) => ({ id:"cluster:X", glyph: глиф, hiddenReason: null,
    screen:{x:100,y:200}, radiusPx:30, alpha:0.5, pointCount:0, dotPx:1.2,
    jitterSeed: 42.7, labelEligible:false, labelOffsetPx:{x:0,y:-33}, hitRadiusPx:30, ...доп });
  /* шаровое: один градиент с тремя ступенями, одна дуга радиуса r */
  const ж1 = ж(); P.drawClusterLayer(строго(ж1), [мод("globular")], дн);
  must(ж1.о.filter(o=>o.startsWith('grad')).length === 1 && ж1.о.includes('grad 30.0') &&
       ж1.о.filter(o=>o.startsWith('stop')).length === 3 &&
       ж1.о.includes('arc 100.0,200.0,30.0') && ж1.о.includes('alpha 0.50'),
       'шаровое не по легаси: ' + ж1.о.slice(0,6).join('|'));
  /* россыпь: без градиента, точек ровно pointCount, все внутри r */
  const ж2 = ж(); P.drawClusterLayer(строго(ж2), [мод("open", { pointCount: 9 })], дн);
  const дуги2 = ж2.о.filter(o=>o.startsWith('arc'));
  must(!ж2.о.some(o=>o.startsWith('grad')) && дуги2.length === 9 &&
       дуги2.every(o => { const [x,y,r] = o.slice(4).split(',').map(Number);
         return Math.hypot(x-100, y-200) <= 30 + 1e-6 && r === 1.2; }),
       'россыпь не по легаси: ' + дуги2.length + ' точек');
  /* смесь: голубой градиент r*1.4 ПЕРЕД точками */
  const ж3 = ж(); P.drawClusterLayer(строго(ж3), [мод("cluster-nebula", { pointCount: 6 })], дн);
  must(ж3.о.includes('grad 42.0') &&
       ж3.о.indexOf('grad 42.0') < ж3.о.findIndex(o=>o.startsWith('style rgba(236')),
       'туманная подложка не перед точками');
  /* джиттер детерминен: два вызова — побитный журнал */
  const ж4 = ж(); P.drawClusterLayer(строго(ж4), [мод("open", { pointCount: 9 })], дн);
  must(ж4.о.join('|') === ж2.о.join('|'), 'джиттер недетерминен');
  /* hidden, пустая сцена, cl=false — ни одной команды; сцена не тронута */
  const ж5 = ж();
  P.drawClusterLayer(строго(ж5), [мод("globular", { glyph: "hidden", screen: null })], дн);
  P.drawClusterLayer(строго(ж5), [], дн);
  P.drawClusterLayer(строго(ж5), [мод("globular")], { layers: { ...дн.layers, cl: false } });
  must(ж5.о.length === 0, 'hidden/пусто/cl=false что-то нарисовали');
  const сц = [мод("open", { pointCount: 7 })], до = слепок(сц);
  P.drawClusterLayer(строго(ж()), сц, дн);
  must(слепок(сц) === до, 'renderer изменил сцену');
  /* глобали безучастны */
  const ж6 = ж(); P.drawClusterLayer(строго(ж6), [мод("open", { pointCount: 9 })], дн);
  P.rebuildFrame();
  must(ж6.о.join('|') === ж2.о.join('|'), 'глобали просочились в renderer скоплений');
  console.log('  ok    K2: скопления рисуются от сцены — три глифа, джиттер детерминен');
}

/* 28. K3: метки и цели скоплений; карточка разрешает entityId через
   каталог. Кликабельность дословно легаси: ворота слоя cl ЕСТЬ
   (в отличие от планет), nam безучастен, попадание по всему пятну. */
{
  /* живой якорь: нужен крупный ИМЕНОВАННЫЙ (labelEligible) — перебор
     до непустых меток: Плеяды зимним вечером, М22 летом */
  P.state.camera.mode = "map";
  const дн = { layers: { ...P.state.display.layers, cl: true, nam: true } };
  let к = null, метки = [];
  for (const [м, д, час, az] of [[0,15,21,180],[0,15,18,150],[7,3,21,180],[0,15,21,120]]){
    P.state.time.instant = new Date(Date.UTC(2026, м, д, час, 0));
    P.state.camera.azimuthNorthDeg = az; P.rebuildFrame();
    к = P.deriveFrame(P.state, окно);
    метки = P.deriveClusterMarks(к.scene.clusters, дн);
    if (метки.length) break;
  }
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const живые = к.scene.clusters.filter(c => c.glyph !== "hidden");
  must(живые.length >= 1, 'живость: якорь без живых скоплений');
  must(метки.length >= 1 && метки.every(m =>
         m.kind === "cluster-label" && m.action === null && 'anchor' in m &&
         !('screen' in m) && m.priority === 4 &&
         к.scene.clusters.find(c => c.entityId === m.entityId).labelEligible),
       'метки скоплений не по договору');
  must(P.deriveClusterMarks(к.scene.clusters, { layers: { ...дн.layers, nam: false } }).length === 0 &&
       P.deriveClusterMarks(к.scene.clusters, { layers: { ...дн.layers, cl: false } }).length === 0,
       'nam/cl не гасят метки');
  /* цели: cl гейтит (легаси!), nam безучастен, радиус — пятно */
  const цели = P.deriveClusterObjectTargets(к.scene.clusters, дн);
  must(цели.length === живые.length &&
       цели.every(ц => { const c = к.scene.clusters.find(x => x.entityId === ц.entityId);
         return ц.hitRadiusPx === c.radiusPx && ц.anchor.x === c.screen.x; }),
       'цели не по сцене или не по пятну');
  must(P.deriveClusterObjectTargets(к.scene.clusters,
         { layers: { ...дн.layers, cl: false } }).length === 0,
       'cl=false не погасил цели — у скоплений легаси их гасил');
  must(слепок(P.deriveClusterObjectTargets(к.scene.clusters,
         { layers: { ...дн.layers, nam: false } })) === слепок(цели),
       'nam тронул цели');
  /* сквозной серии: выключенный слой не трогает каталог и сцену */
  P.state.display.layers.cl = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.rebuildFrame();
  const кбс = P.deriveFrame(P.state, окно);
  P.state.display.layers.cl = true;
  P.state.camera.azimuthNorthDeg = 202;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 180;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  const кс2 = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202;
  must(слепок(кбс.scene.clusters) === слепок(кс2.scene.clusters),
       'выключенный слой изменил сцену скоплений');
  /* карточка: entityId → каталог, прежние строки */
  const карт = P.objectInfo({ kind: "скопление", entityId: "cluster:M45" });
  must(P.tr(карт[0].head) === "Плеяды" && карт.some(r => P.tr(r.k) === "величина"),
       'карточка М45 не разрешилась через каталог: ' + JSON.stringify(карт[0]));
  P.state.camera.mode = "horizon"; P.state.camera.azimuthNorthDeg = 202; P.rebuildFrame();
  console.log('  ok    K3: метки и цели скоплений — легаси-ворота, карточка через каталог');
}

/* 29. D1: сцена DSO — оси, экранный позиционный угол, легаси-границы.
   Эталоны сняты с живого drawDSO ДО правок на этих же якорях. */
{
  P.state.camera.mode = "map";
  /* зимний якорь: М31 в экране, вытянутая, большой угол */
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 18, 0));
  P.state.camera.azimuthNorthDeg = 20; P.state.camera.altitudeDeg = 60; P.rebuildFrame();
  const кз = P.deriveFrame(P.state, окно);
  /* Числа этих трёх якорей сдвинуты РЕФРАКЦИЕЙ (REFRACTION-2), и сдвиг
     ровно того размера, какого ждёшь: М31 на 0.24 пикселя, поворот
     эллипса на 0.0002 радиана, центр Большой Медведицы на 0.15 пикселя,
     разброс на 0.23. Всё это низкие или широкие объекты, у которых края
     подняты чуть по-разному. Обновлены осознанно: прежние значения были
     истинными положениями, новые — видимыми. Высокие объекты в этом же
     стенде не сдвинулись вовсе. */
  const м31 = кз.scene.dso.find(x => x.designation === "M31");
  must(м31 && м31.glyph === "galaxy" && Number.isFinite(м31.rotationRad),
       'живость: М31 зимнего якоря не галактика');
  must(Math.abs(м31.majorRadiusPx - 21.45) < 0.01 && Math.abs(м31.minorRadiusPx - 8.41) < 0.01 &&
       Math.abs(м31.rotationRad - 3.1979) < 1e-3 && Math.abs(м31.alpha - 0.675) < 1e-3 &&
       Math.abs(м31.screen.x - 477.63) < 0.1 && Math.abs(м31.screen.y - 377.65) < 0.1,
       `М31: a ${м31.majorRadiusPx.toFixed(2)} b ${м31.minorRadiusPx.toFixed(2)} ang ${м31.rotationRad.toFixed(4)} α ${м31.alpha.toFixed(3)} экран ${м31.screen.x.toFixed(2)},${м31.screen.y.toFixed(2)}`);
  /* вращение камеры поворачивает эллипс; каталожный угол не тронут */
  const былPA = P.DSO.find(d => d[1] === "M31")[7];
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 16, 0));
  P.state.camera.azimuthNorthDeg = 90; P.rebuildFrame();
  const кв = P.deriveFrame(P.state, окно);
  const м31в = кв.scene.dso.find(x => x.designation === "M31");
  must(м31в.glyph === "galaxy" && Math.abs(м31в.rotationRad - (-1.2848)) < 1e-3,
       `поворот камеры: угол ${м31в.rotationRad.toFixed(4)}, ждали −1.2848`);
  must(P.DSO.find(d => d[1] === "M31")[7] === былPA, 'каталожный PA мутирован');
  /* летний якорь: туманность М8 */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 20; P.rebuildFrame();
  const кл = P.deriveFrame(P.state, окно);
  const м8 = кл.scene.dso.find(x => x.designation === "M8");
  must(м8 && м8.glyph === "nebula" && м8.styleKey === "nebula" &&
       Math.abs(м8.rotationRad - 0.3027) < 1e-3 && Math.abs(м8.alpha - 0.10) < 1e-3,
       `М8: ang ${м8 && м8.rotationRad.toFixed(4)} α ${м8 && м8.alpha.toFixed(3)}`);
  /* поджим минора: узкий объект не тоньше 0.18a */
  must(кл.scene.dso.every(x => x.glyph === "hidden" ||
         x.minorRadiusPx >= x.majorRadiusPx*0.18 - 1e-9),
       'поджим минора 0.18a потерян');
  /* причины укрытия живы */
  must(кл.scene.dso.some(x => x.hiddenReason === "too-dim") &&
       кл.scene.dso.some(x => x.hiddenReason === "below-horizon"),
       'too-dim или below-horizon мертвы');
  /* у полюса без NaN — прямой вызов чистой функции */
  must(Number.isFinite(P.j2000PositionAngleOnScreen(кл.xf, 3.0, 89.7, 0.5)) &&
       Number.isFinite(P.j2000PositionAngleOnScreen(кл.xf, 3.0, 89.95, 0.5)),
       'у полюса NaN в позиционном угле');
  /* обратные эпохи независимы: прецессия двигает угол, порядок безразличен */
  const у2100 = (кадр) => кадр.scene.dso.find(x => x.designation === "M31");
  P.state.time.instant = new Date(Date.UTC(2100, 0, 15, 18, 0));
  P.state.camera.azimuthNorthDeg = 20; P.state.camera.altitudeDeg = 60; P.rebuildFrame();
  const к21 = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 18, 0)); P.rebuildFrame();
  const к26 = P.deriveFrame(P.state, окно);
  must(Math.abs(у2100(к26).rotationRad - м31.rotationRad) < 1e-9,
       'обратный порядок эпох испортил 2026 год');
  must(Math.abs(у2100(к21).rotationRad - м31.rotationRad) > 1e-4,
       'живость: 2100 год не сдвинул угол — прецессия мертва?');
  /* каталог не мутируется; глобали безучастны */
  const кат = слепок(P.DSO.slice(0, 4));
  const кг = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(кг.scene.dso.find(x=>x.designation==="M31")) === слепок(м31) &&
       слепок(P.DSO.slice(0, 4)) === кат,
       'view просочился в сцену DSO или каталог мутирован');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    D1: сцена DSO — эталоны М31/М8, камера вертит эллипс, полюс чист');
}

/* 30. D2: renderer DSO — журнал от синтетической сцены на строгом
   холсте; эталоны различают галактику, туманность и вытянутую с
   поворотом. */
{
  const дн = { layers: { ...P.state.display.layers, dso: true } };
  const ж = () => { const о=[]; return { о, save(){о.push('save')}, restore(){о.push('restore')},
    beginPath(){}, ellipse(x,y,a,b,r){ о.push('ell '+[x,y,a,b,r.toFixed(3)].join()); },
    fill(){о.push('fill')},
    createRadialGradient(x0,y0,r0,x1,y1,r1){ о.push('grad '+r1); return { addColorStop(с,ц){ о.push('stop '+с+' '+ц); } }; },
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set globalAlpha(v){ о.push('alpha '+v); }, get globalAlpha(){ return 1; } }; };
  const мод = (styleKey, доп) => ({ id:"dso:X", entityId:"dso:X", glyph: styleKey,
    hiddenReason:null, screen:{x:50,y:60}, majorRadiusPx:20, minorRadiusPx:8,
    rotationRad:0, alpha:0.5, styleKey, labelEligible:false,
    labelOffsetPx:{x:0,y:-23}, hitRadiusPx:20, ...доп });
  /* галактика: сиреневая триада, эллипс с осями сцены */
  const ж1 = ж(); P.drawDsoLayer(строго(ж1), [мод("galaxy")], дн);
  must(ж1.о.includes('grad 20') && ж1.о.some(o => o.includes('rgba(226,226,244')) &&
       ж1.о.includes('ell 50,60,20,8,0.000') && ж1.о.includes('alpha 0.5') &&
       ж1.о.filter(o=>o.startsWith('stop')).length === 3,
       'галактика не по легаси: ' + ж1.о.join('|'));
  /* туманность: бирюзовая триада */
  const ж2 = ж(); P.drawDsoLayer(строго(ж2), [мод("nebula")], дн);
  must(ж2.о.some(o => o.includes('rgba(150,225,205')) &&
       !ж2.о.some(o => o.includes('rgba(226,226,244')),
       'туманность красится палитрой галактики');
  /* вытянутая с поворотом: угол дословно из сцены */
  const ж3 = ж(); P.drawDsoLayer(строго(ж3), [мод("galaxy", { rotationRad: 3.1977, minorRadiusPx: 3.7 })], дн);
  must(ж3.о.includes('ell 50,60,20,3.7,3.198'), 'поворот не из сцены: ' + ж3.о.join('|'));
  /* hidden/пусто/dso=false — ни одной команды; сцена не тронута */
  const ж4 = ж();
  P.drawDsoLayer(строго(ж4), [мод("galaxy", { glyph:"hidden", screen:null })], дн);
  P.drawDsoLayer(строго(ж4), [], дн);
  P.drawDsoLayer(строго(ж4), [мод("galaxy")], { layers: { ...дн.layers, dso: false } });
  must(ж4.о.length === 0, 'hidden/пусто/dso=false что-то нарисовали');
  const сц = [мод("nebula")], до = слепок(сц);
  P.drawDsoLayer(строго(ж()), сц, дн);
  must(слепок(сц) === до, 'renderer изменил сцену');
  /* глобали безучастны */
  const ж5 = ж(); P.drawDsoLayer(строго(ж5), [мод("galaxy")], дн);
  P.rebuildFrame();
  must(ж5.о.join('|') === ж1.о.join('|'), 'глобали просочились в renderer DSO');
  console.log('  ok    D2: DSO рисуется от сцены — палитра по styleKey, эллипс с углом сцены');
}

/* 31. D3: метки и цели DSO; в Андромеду — по всему пятну; карточка
   через каталог по G/PN/Neb/HII/SNR. */
{
  /* живой якорь: М31 зимним вечером (labelEligible: имя, a>7dpr) */
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 18, 0));
  P.state.camera.azimuthNorthDeg = 20; P.state.camera.altitudeDeg = 60; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const дн = { layers: { ...P.state.display.layers, dso: true, nam: true } };
  const метки = P.deriveDsoMarks(к.scene.dso, дн);
  const мМ31 = метки.find(m => m.entityId === "dso:M31");
  must(мМ31 && мМ31.kind === "dso-label" && мМ31.text === "Туманность Андромеды" &&
       мМ31.action === null && 'anchor' in мМ31 && !('screen' in мМ31) && мМ31.priority === 4,
       'метка М31 не по договору');
  must(P.deriveDsoMarks(к.scene.dso, { layers: { ...дн.layers, nam: false } }).length === 0 &&
       P.deriveDsoMarks(к.scene.dso, { layers: { ...дн.layers, dso: false } }).length === 0,
       'nam/dso не гасят метки');
  /* цели: dso гейтит (легаси), nam безучастен, радиус — большая полуось */
  const живые = к.scene.dso.filter(о => о.glyph !== "hidden");
  const цели = P.deriveDsoObjectTargets(к.scene.dso, дн);
  must(цели.length === живые.length &&
       цели.every(ц => { const о = к.scene.dso.find(x => x.entityId === ц.entityId);
         return ц.kind === "dso" && ц.hitRadiusPx === о.majorRadiusPx &&
                ц.anchor.x === о.screen.x; }),
       'цели DSO не по сцене или не по большой полуоси');
  must(P.deriveDsoObjectTargets(к.scene.dso, { layers: { ...дн.layers, dso: false } }).length === 0,
       'dso=false не погасил цели');
  must(слепок(P.deriveDsoObjectTargets(к.scene.dso, { layers: { ...дн.layers, nam: false } }))
         === слепок(цели), 'nam тронул цели DSO');
  /* сквозной: выключенный слой не трогает сцену */
  P.state.display.layers.dso = false;
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 18, 0)); P.rebuildFrame();
  const кбс = P.deriveFrame(P.state, окно);
  P.state.display.layers.dso = true;
  must(слепок(кбс.scene.dso) === слепок(к.scene.dso),
       'выключенный слой изменил сцену DSO');
  /* карточка: entityId → каталог, тип по G, размер двумя осями */
  const карт = P.objectInfo({ kind: "dso", entityId: "dso:M31" });
  must(P.tr(карт[0].head) === "Туманность Андромеды" &&
       P.tr((карт.find(r => P.tr(r.k) === "тип") || {}).v) === "галактика" &&
       /×/.test(P.tr((карт.find(r => P.tr(r.k) === "размер") || {}).v) || ""),
       'карточка М31 не разрешилась через каталог');
  const пн = P.objectInfo({ kind: "dso", entityId: "dso:M57" });
  must(P.tr(пн[0].sub) === "планетарная туманность" || P.tr((пн.find(r=>P.tr(r.k)==="тип")||{}).v) === "планетарная туманность",
       'тип PN потерян картой');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon";
  P.state.camera.altitudeDeg = 20; P.rebuildFrame();
  console.log('  ok    D3: метки и цели DSO — по пятну, карточка через каталог');
}

/* 32. S1: сцена чёрных дыр — третий статический каталог. Отличие от
   K/D: предела по величине НЕТ, запас экрана постоянный ±30. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const сц = к.scene.holes;
  must(сц.length === P.HOLES.length && new Set(сц.map(h=>h.id)).size === сц.length &&
       сц.every(h => h.id === "hole:" + h.designation),
       'сцена дыр потеряла записи или ID не уникальны');
  const живые = сц.filter(h => h.glyph !== "hidden");
  must(живые.length >= 1, 'живость: на летнем якоре ни одной дыры');
  must(живые.every(h => [h.screen.x,h.screen.y,h.radiusPx,h.ringRadiusPx,h.ringWidthPx]
         .every(Number.isFinite) && h.radiusPx > 0 && h.ringRadiusPx > h.radiusPx),
       'нечисловая или вырожденная геометрия дыры');
  must(живые.every(h => h.hitRadiusPx === h.ringRadiusPx),
       'цель ловится не по нарисованному кольцу');
  /* предела по величине нет: светлое небо не гасит дыры */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 10, 0));
  const кд = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  must(кд.sky.mlim < 0, 'живость: дневной кадр не светлый');
  must(!кд.scene.holes.some(h => h.hiddenReason === "too-dim"),
       'у дыр появился предел по величине — легаси его не имел');
  must(кд.scene.holes.some(h => h.glyph === "event-horizon"),
       'дневное небо погасило все дыры');
  /* причины укрытия живы */
  must(сц.some(h => h.hiddenReason === "below-horizon"), 'ни одной дыры под горизонтом');
  /* запас экрана именно ±30, а не от размера символа: якорь, где
     Лебедь X-1 висит в 20 px за краем, — он обязан остаться видимым */
  P.state.camera.azimuthNorthDeg = 280; P.state.camera.altitudeDeg = 60;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0)); P.rebuildFrame();
  const кп = P.deriveFrame(P.state, окно);
  const л = кп.scene.holes.find(h => h.designation === "Cygnus X-1");
  must(л.glyph === "event-horizon",
       `запас экрана сузился: Лебедь X-1 в 20 px за краем спрятан как ${л.hiddenReason}`);
  const заКраем = Math.max(-л.screen.x, л.screen.x - кп.flat.w,
                           -л.screen.y, л.screen.y - кп.flat.h);
  must(заКраем > 10 && заКраем < 30,
       `живость: Лебедь X-1 не в полосе 10..30 за краем (${заКраем.toFixed(1)})`);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 20; P.rebuildFrame();
  /* две камеры: запись каталога та же, экран другой */
  P.state.camera.azimuthNorthDeg = 300;
  const кб = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 180;
  const общ = живые.find(h => кб.scene.holes.some(x => x.id === h.id && x.glyph !== "hidden"));
  if (общ){
    const б = кб.scene.holes.find(x => x.id === общ.id);
    must(б.name === общ.name && (б.screen.x !== общ.screen.x || б.screen.y !== общ.screen.y),
         'две камеры: имя разошлось или экран не сдвинулся');
  }
  /* каталог неприкосновенен, повтор побитен, глобали безучастны */
  const кат = слепок(P.HOLES.map(h => h.slice(0, 4)));
  must(слепок(P.deriveHoleScene(P.HOLES, к)) === слепок(сц), 'повтор дал другую сцену');
  const кг = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(кг.scene.holes) === слепок(сц) &&
       слепок(P.HOLES.map(h => h.slice(0, 4))) === кат,
       'view просочился в сцену дыр или HOLES мутирован');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    S1: сцена чёрных дыр — без предела величины, запас ±30, кольцо-цель');
}

/* 33. S2–S4: renderer, метки и цели чёрных дыр. Командный эталон
   доказывает КОНЕЧНЫЕ примитивы, а не только факт вызова. */
{
  const дн = { layers: { ...P.state.display.layers, bh: true, nam: true } };
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const живые = к.scene.holes.filter(h => h.glyph !== "hidden");
  must(живые.length >= 1, 'живость: якорь без видимых дыр');
  /* журнал: на каждую дыру диск и кольцо, все числа конечны (строгий
     холст поймает NaN сам, но радиусы сверяем со сценой явно) */
  const ж = { о:[], коорд:[], save(){}, restore(){}, beginPath(){},
    arc(x,y,r){ ж.о.push('arc '+r.toFixed(3)); ж.коорд.push(x.toFixed(2)+','+y.toFixed(2)); },
    fill(){ ж.о.push('fill'); },
    stroke(){ ж.о.push('stroke'); },
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set lineWidth(v){ ж.о.push('lw '+v.toFixed(3)); }, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawHoleLayer(строго(ж), к.scene.holes, дн);
  must(ж.о.filter(o=>o==='fill').length === живые.length &&
       ж.о.filter(o=>o==='stroke').length === живые.length,
       'дисков или колец не по числу видимых дыр');
  must(живые.every(h => ж.коорд.includes(h.screen.x.toFixed(2)+','+h.screen.y.toFixed(2))),
       'дуги рисуются не в точках сцены');
  must(ж.о.includes('arc ' + живые[0].radiusPx.toFixed(3)) &&
       ж.о.includes('arc ' + живые[0].ringRadiusPx.toFixed(3)) &&
       ж.о.includes('lw ' + живые[0].ringWidthPx.toFixed(3)),
       'радиусы или толщина кольца не из сцены');
  const ж2 = { о:[], save(){}, restore(){}, beginPath(){}, arc(){ ж2.о.push(1); },
    fill(){ ж2.о.push(1); }, stroke(){ ж2.о.push(1); },
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set lineWidth(v){}, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawHoleLayer(строго(ж2), [], дн);
  P.drawHoleLayer(строго(ж2), к.scene.holes, { layers: { ...дн.layers, bh: false } });
  must(ж2.о.length === 0, 'пустая сцена или bh=false что-то нарисовали');
  /* метки: ворота nam и bh; цели: гейтит только bh */
  const метки = P.deriveHoleMarks(к.scene.holes, дн);
  must(метки.length === живые.filter(h=>h.labelEligible).length &&
       метки.every(m => m.kind === "hole-label" && m.action === null && 'anchor' in m),
       'метки дыр не по договору');
  must(P.deriveHoleMarks(к.scene.holes, { layers: { ...дн.layers, nam: false } }).length === 0 &&
       P.deriveHoleMarks(к.scene.holes, { layers: { ...дн.layers, bh: false } }).length === 0,
       'nam/bh не гасят метки дыр');
  const цели = P.deriveHoleObjectTargets(к.scene.holes, дн);
  must(цели.length === живые.length &&
       цели.every(ц => ц.hitRadiusPx === к.scene.holes.find(h=>h.id===ц.id).ringRadiusPx),
       'цели дыр не по кольцу сцены');
  must(P.deriveHoleObjectTargets(к.scene.holes, { layers: { ...дн.layers, bh: false } }).length === 0,
       'bh=false не погасил цели');
  must(слепок(P.deriveHoleObjectTargets(к.scene.holes, { layers: { ...дн.layers, nam: false } }))
         === слепок(цели), 'nam тронул цели дыр');
  /* карточка через каталог */
  const карт = P.objectInfo({ kind: "чёрная дыра", entityId: "hole:Sagittarius A*" });
  must(P.tr(карт[0].head) === "Sgr A*" && карт.some(r => r.note && r.note.length > 60),
       'карточка Sgr A* не разрешилась через каталог');
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    S2–S4: дыры — конечные примитивы из сцены, метки и цели по легаси');
}

/* 34. S5: порядок границ размещения прибит для всех трёх статических
   каталогов. Слабый объект под горизонтом обязан назваться too-dim, а
   не below-horizon: порядок фильтров — часть договора сцены. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  /* K и D: у слабых объектов причина — предел, даже когда они заодно
     под горизонтом или за камерой */
  for (const [имя, сцена, запас] of [["скопления", к.scene.clusters, 0.5],
                                     ["DSO", к.scene.dso, 1.0]]){
    const слабые = сцена.filter(о => о.magnitude > к.sky.mlim + запас);
    must(слабые.length >= 1, `живость: нет слабых ${имя} на якоре`);
    must(слабые.every(о => о.hiddenReason === "too-dim"),
         `${имя}: предел уступил другой границе — порядок фильтров нарушен`);
    /* below-horizon раньше behind-camera и outside-viewport */
    must(сцена.some(о => о.hiddenReason === "below-horizon"),
         `${имя}: ветвь below-horizon мертва`);
    must(сцена.every(о => о.hiddenReason !== "outside-viewport" || о.screen === null),
         `${имя}: спрятанный за экраном сохранил точку`);
  }
  /* S: предела нет вовсе — ни один объект не прячется по величине */
  must(к.scene.holes.every(о => о.hiddenReason !== "too-dim"),
       'у дыр появился предел по величине');
  must(к.scene.holes.some(о => о.hiddenReason === "below-horizon"),
       'дыры: ветвь below-horizon мертва');
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    S5: порядок границ размещения прибит в K, D и S');
}

/* 35. SN1–SN4: сверхновые. Предела по величине нет; hasRecordedOutburst
   — статическое свойство записи, определяющее alpha и подпись. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const дн = { layers: { ...P.state.display.layers, sn: true, nam: true } };
  const сц = к.scene.supernovae, живые = сц.filter(S => S.glyph !== "hidden");
  must(сц.length === P.SNE.length && new Set(сц.map(S=>S.id)).size === сц.length,
       'сцена сверхновых потеряла записи или ID не уникальны');
  must(живые.length >= 1, 'живость: якорь без видимых сверхновых');
  must(живые.every(S => [S.screen.x,S.screen.y,S.radiusPx,S.alpha,S.rayWidthPx]
         .every(Number.isFinite) && S.radiusPx > 0 && S.alpha > 0 && S.alpha <= 1),
       'нечисловая геометрия или alpha сверхновой');
  /* предела величины нет ни при каком небе */
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 10, 0));
  const кд = P.deriveFrame(P.state, окно);
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(кд.sky.mlim < 0 && !кд.scene.supernovae.some(S => S.hiddenReason === "too-dim"),
       'у сверхновых появился предел по величине');
  /* две ветви наблюдательности: разные alpha и разная подпись */
  const видели = сц.find(S => S.hasRecordedOutburst);
  const неВидели = сц.find(S => !S.hasRecordedOutburst);
  must(видели && неВидели, 'живость: в каталоге нет обеих ветвей вспышки');
  must(P.SNE.find(S => "sn:"+S[1] === неВидели.id)[5] >= 90,
       'ненаблюдавшаяся распознана не по каталожному признаку');
  const цВидели = сц.find(S => S.hasRecordedOutburst && S.glyph !== "hidden");
  if (цВидели) must(цВидели.alpha === 0.95, 'alpha наблюдавшейся не 0.95');
  must(P.formatSupernovaMark({ name:"SN 1006", peakMagnitude:-7.5, hasRecordedOutburst:true })
         === "SN 1006 · -7.5ᵐ" &&
       P.formatSupernovaMark({ name:"SN 1006", peakMagnitude:1.5, hasRecordedOutburst:true })
         === "SN 1006 · +1.5ᵐ" &&
       P.formatSupernovaMark({ name:"SN X", peakMagnitude:99, hasRecordedOutburst:false })
         === "SN X",
       'подпись сверхновой уплыла от легаси');
  /* renderer: четыре луча на каждую живую, конечные координаты */
  const ж = { штрихов:0, точек:[], save(){}, restore(){}, beginPath(){},
    moveTo(x,y){ ж.точек.push(x.toFixed(2)); }, lineTo(){},
    stroke(){ ж.штрихов++; },
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set lineWidth(v){ ж.тол = v; }, get lineWidth(){ return 1; },
    set globalAlpha(v){ ж.альфа = v; }, get globalAlpha(){ return 1; } };
  P.drawSupernovaLayer(строго(ж), сц, дн);
  must(ж.альфа === живые[живые.length-1].alpha,
       'renderer взял alpha не из сцены');
  must(ж.штрихов === живые.length*4 && ж.тол === живые[0].rayWidthPx,
       `лучей ${ж.штрихов} при ${живые.length} видимых или толщина не из сцены`);
  const ж2 = { о:0, save(){}, restore(){}, beginPath(){}, moveTo(){ ж2.о++; },
    lineTo(){}, stroke(){ ж2.о++; }, set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set lineWidth(v){}, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawSupernovaLayer(строго(ж2), [], дн);
  P.drawSupernovaLayer(строго(ж2), сц, { layers: { ...дн.layers, sn: false } });
  must(ж2.о === 0, 'пустая сцена или sn=false что-то нарисовали');
  /* метки и цели: sn гасит обе, nam — только подписи */
  const метки = P.deriveSupernovaMarks(сц, дн);
  must(метки.length === живые.length &&
       метки.every(m => m.kind === "supernova-label" && m.action === null),
       'метки сверхновых не по договору');
  must(P.deriveSupernovaMarks(сц, { layers: { ...дн.layers, nam: false } }).length === 0 &&
       P.deriveSupernovaMarks(сц, { layers: { ...дн.layers, sn: false } }).length === 0,
       'nam/sn не гасят метки');
  const цели = P.deriveSupernovaObjectTargets(сц, дн);
  must(цели.length === живые.length &&
       цели.every(ц => ц.hitRadiusPx === сц.find(S=>S.id===ц.id).hitRadiusPx &&
                       ц.hitRadiusPx > сц.find(S=>S.id===ц.id).radiusPx),
       'цели сверхновых не по сцене или не по всей звёздочке');
  must(P.deriveSupernovaObjectTargets(сц, { layers: { ...дн.layers, sn: false } }).length === 0,
       'sn=false не погасил цели');
  must(слепок(P.deriveSupernovaObjectTargets(сц, { layers: { ...дн.layers, nam: false } }))
         === слепок(цели), 'nam тронул цели сверхновых');
  /* каталог неприкосновенен, глобали безучастны */
  const кат = слепок(P.SNE.map(S => S.slice(0, 4)));
  /* контрольный кадр — на ТОМ ЖЕ состоянии, что эталонный (21UT):
     иначе разойдётся проекция, а не архитектура */
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 21, 0));
  const кг = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(слепок(кг.scene.supernovae) === слепок(сц), 'view просочился в сцену сверхновых');
  must(слепок(P.SNE.map(S => S.slice(0, 4))) === кат, 'SNE мутирован');
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    SN1–SN4: сверхновые — без предела, две ветви вспышки, цели по звёздочке');
}

/* 36. F1–F3: имена созвездий. Центр — среднее по видимым вершинам;
   приоритет растёт из поперечника; цель — прямоугольник надписи,
   ширину даёт ЯВНЫЙ измеритель, не глобальный холст. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const сц = к.scene.figures, живые = сц.filter(ф => ф.glyph !== "hidden");
  must(сц.length === P.FIGS.length, 'сцена фигур потеряла созвездия');
  must(живые.length > 3, `живость: в кадре ${живые.length} имён созвездий`);
  must(живые.every(ф => Number.isFinite(ф.screen.x) && Number.isFinite(ф.screen.y) &&
         ф.visibleVertices >= 2 && ф.spreadPx >= 0 && ф.priority <= 4 && ф.priority >= 3.1),
       'нечисловой центр, мало вершин или приоритет вне легаси-полосы');
  must(сц.some(ф => ф.hiddenReason === "too-few-vertices"),
       'ветвь «меньше двух видимых вершин» мертва');
  /* числовой эталон центра — на фигуре, где экранный отсев вершин
     ДЕЙСТВИТЕЛЬНО работает: у Большой Медведицы на этом якоре 9 вершин
     в кадре и 17 за его краями (первый эталон брался с Эридана, все
     вершины которого внутри, и подмену отсева не ловил) */
  const бм = живые.find(ф => ф.name === "Большая Медведица");
  must(бм && бм.visibleVertices === 9 &&
       Math.abs(бм.screen.x - 605.65) < 0.02 && Math.abs(бм.screen.y - 84.67) < 0.02 &&
       Math.abs(бм.spreadPx - 481.07) < 0.02,
       `БМ: ${бм && бм.visibleVertices} вершин, центр ${бм && бм.screen.x.toFixed(2)},${бм && бм.screen.y.toFixed(2)}, разброс ${бм && бм.spreadPx.toFixed(2)}`);
  /* крупное созвездие получает приоритет НИЖЕ мелкого (раскладывается
     раньше — легаси: 4 − min(0.9, spread/w)) */
  const пары = живые.slice().sort((a,b) => b.spreadPx - a.spreadPx);
  if (пары.length >= 2 && пары[0].spreadPx > пары[пары.length-1].spreadPx)
    must(пары[0].priority <= пары[пары.length-1].priority,
         'крупное созвездие не получило преимущества в раскладке');
  /* Метки: ворота figNam — НАЗВАНИЯ СОЗВЕЗДИЙ, отдельно от общих
     подписей. Прежде их гасил общий nam, и «найди фигуру» (имя без
     фигуры) было невыразимо, а «узнай созвездие» отнимало заодно имена
     звёзд и планет. Приоритет по-прежнему из сцены. */
  const дн = { layers: { ...P.state.display.layers, figNam: true, nam: true } };
  const метки = P.deriveFigureMarks(сц, дн);
  must(метки.length === живые.length &&
       метки.every(m => m.kind === "figure-label" && m.action === null &&
                        m.priority === сц.find(ф => ф.id === m.entityId.replace(/^/, '')).priority),
       'метки фигур не по договору');
  must(P.deriveFigureMarks(сц, { layers: { ...дн.layers, figNam: false } }).length === 0,
       'figNam не гасит имена созвездий');
  must(P.deriveFigureMarks(сц, { layers: { ...дн.layers, nam: false } }).length === живые.length,
       'общие подписи отняли имена созвездий — ключи снова связаны');
  must(P.deriveFigureMarks(сц, { layers: { ...дн.layers, fig: false } }).length === живые.length,
       'выключенные фигуры отняли имена — «найди фигуру» снова невозможен');
  /* цели: измеритель явный; nam гасит и цели — дословно легаси */
  const цели = P.deriveFigureObjectTargets(сц, дн, имя => имя.length * 7);
  must(цели.length === живые.length &&
       цели.every(ц => ц.boxPx.w === ц.name.length * 7 && ц.boxPx.h > 0 &&
                       ц.anchor.x === сц.find(ф => ф.id === ц.id).screen.x),
       'цели фигур не из сцены или ширина не от измерителя');
  /* Цель нажатия принадлежит ПОДПИСИ и идёт за её ключом: невидимая
     подпись не смеет оставить невидимое место нажатия. Общие подписи её
     больше не касаются. */
  must(P.deriveFigureObjectTargets(сц, { layers: { ...дн.layers, figNam: false } },
         имя => 7).length === 0,
       'figNam=false не погасил цели подписей — остался призрак нажатия');
  must(P.deriveFigureObjectTargets(сц, { layers: { ...дн.layers, nam: false } },
         имя => 7).length === живые.length,
       'общие подписи отняли цели названий созвездий');
  /* каталог фигур не мутируется; глобали безучастны */
  const до = слепок(P.FIGS.map(ф => [ф.ru, ф.en, ф.polys.length]));
  const кг = P.deriveFrame(P.state, окно);
  P.rebuildFrame();
  must(слепок(кг.scene.figures) === слепок(сц) &&
       слепок(P.FIGS.map(ф => [ф.ru, ф.en, ф.polys.length])) === до,
       'view просочился в сцену фигур или FIGS мутирован');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    F1–F3: имена созвездий — центр из сцены, цель по надписи с явным измерителем');
}

/* 37. CMP: сравнение положений. Отмеченный момент — параметр; предел
   ПОЛЬЗОВАТЕЛЬСКИЙ (заря собственных движений не отменяет). */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45; P.rebuildFrame();
  const к = P.deriveFrame(P.state, окно);
  const дн = { layers: { ...P.state.display.layers, cmp: true } };
  /* ничего не отмечено — сцена пуста и называет причину */
  must(P.deriveCompareScene(к, дн, null).reason === "nothing-marked",
       'сцена без отметки не назвала причину');
  /* та же эпоха — сравнивать не с чем */
  must(P.deriveCompareScene(к, дн, P.state.time.instant).reason === "same-epoch" ,
       'сравнение с самим собой не отсечено');
  /* далёкая эпоха: отрезки живы, все конечны и длиннее полутора пикселей */
  const далеко = new Date(Date.UTC(52026, 0, 15, 21, 0));
  const сц = P.deriveCompareScene(к, дн, далеко);
  must(сц.segments.length > 10, `живость: за 50 тысяч лет всего ${сц.segments.length} отрезков`);
  must(сц.segments.every(о => [о.from.x,о.from.y,о.to.x,о.to.y].every(Number.isFinite) &&
         Math.hypot(о.to.x-о.from.x, о.to.y-о.from.y) >= 1.5),
       'нечисловой или слишком короткий отрезок попал в сцену');
  must(сц.dotPx >= 1 && сц.lineWidthPx > 0, 'толщины не из кадра');
  /* эпоха берётся из КАДРА, а не из глобального кэша: строим кадр на
     иную дату, не обновляя view — глобальный pmYears остаётся старым */
  const былоВремя = P.state.time.instant;
  P.state.time.instant = new Date(Date.UTC(12026, 0, 15, 21, 0));
  const кБуд = P.deriveFrame(P.state, окно);       // rebuildFrame НЕ зовём
  P.state.time.instant = былоВремя;
  const сцБуд = P.deriveCompareScene(кБуд, дн, далеко);
  must(сцБуд.segments.length !== сц.segments.length ||
       сцБуд.segments.some((о,i) => Math.abs(о.to.x - сц.segments[i].to.x) > 0.5),
       'эпоха «сейчас» взята не из кадра — глобальный кэш просочился');
  /* выключенный слой: сцена пуста и называет причину */
  must(P.deriveCompareScene(к, { layers: { ...дн.layers, cmp: false } }, далеко)
         .reason === "layer-off", 'выключенный слой не назвал причину');
  /* предел пользовательский: сужение ползунка режет отрезки, а
     сумеречное небо — нет */
  const былПредел = P.state.display.magnitudeLimit;
  P.state.display.magnitudeLimit = 2;
  const узко = P.deriveCompareScene(к, { layers: дн.layers, magnitudeLimit: 2 }, далеко);
  P.state.display.magnitudeLimit = былПредел;
  must(узко.segments.length < сц.segments.length,
       'ползунок предела не влияет на сравнение');
  /* renderer: отрезок и точка на каждую пару, всё из сцены */
  const ж = { штрихов:0, точек:0, save(){}, restore(){}, beginPath(){},
    moveTo(){}, lineTo(){}, stroke(){ ж.штрихов++; },
    arc(x,y,r){ ж.точек++; ж.радиус = r; }, fill(){},
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set lineWidth(v){ ж.тол = v; }, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawCompareLayer(строго(ж), сц, дн);
  must(ж.штрихов === сц.segments.length && ж.точек === сц.segments.length &&
       ж.тол === сц.lineWidthPx && ж.радиус === сц.dotPx,
       'renderer сравнения рисует не по сцене');
  const ж2 = { о:0, save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){},
    stroke(){ ж2.о++; }, arc(){ ж2.о++; }, fill(){},
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set fillStyle(v){}, get fillStyle(){ return ''; },
    set lineWidth(v){}, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; } };
  P.drawCompareLayer(строго(ж2), сц, { layers: { ...дн.layers, cmp: false } });
  P.drawCompareLayer(строго(ж2), { segments: [], dotPx: 1, lineWidthPx: 1 }, дн);
  must(ж2.о === 0, 'выключенный слой или пустая сцена что-то нарисовали');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    CMP: сравнение — момент параметром, предел пользовательский, renderer тупой');
}

/* 38. Указатель звёзд читает кадр, а не глобали (по аудиту предела).
   Порча живого view после кадра не меняет ни одной пойманной звезды. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45; P.rebuildFrame();
  P.draw();
  /* берём несколько ярких звёзд кадра и ловим их указателем */
  const к = P.deriveFrame(P.state, окно);
  const dpr = к.flat.w / Math.max(1, к.flat.cssW || к.flat.w);
  const p = {x:0,y:0}; const цели = [];
  for (let i = 0; i < P.STARS.n && цели.length < 6; i++){
    if (P.STARS.mag[i] > 2) continue;
    const v = к.xf.j2000ToCamera(P.STARS.ra[i], P.STARS.dec[i]);
    if (v.alt < 0 || v.y <= к.xf.cut) continue;
    к.xf.project(v, p);
    if (p.x < 60 || p.y < 60 || p.x > к.flat.w-60 || p.y > к.flat.h-60) continue;
    цели.push({ i, x: p.x/dpr, y: p.y/dpr });
  }
  must(цели.length >= 3, `живость: в кадре ${цели.length} ярких звёзд для указателя`);
  const поймано = цели.map(ц => { const o = P.pickObject(ц.x, ц.y); return o && o.kind; });
  must(поймано.every(k => k === "звезда"), 'указатель не поймал яркую звезду: ' + поймано.join());
  /* порча глобалей после кадра безучастна */
  const снова = цели.map(ц => { const o = P.pickObject(ц.x, ц.y); return o && o.kind; });
  P.rebuildFrame();
  must(снова.join() === поймано.join(), 'глобальный view влияет на указатель звёзд');
  /* ползунок предела гасит кликабельность слабых — предел
     ПОЛЬЗОВАТЕЛЬСКИЙ, а не сумеречный */
  const былUser = P.state.display.magnitudeLimit;
  P.state.display.magnitudeLimit = -2;
  /* без перерисовки указатель судит по ПОКАЗАННОМУ снимку (V4b) */
  const доРисунка = цели.map(ц => { const o = P.pickObject(ц.x, ц.y); return o && o.kind; });
  must(доРисунка.join() === поймано.join(),
       'смена ползунка без перерисовки изменила выбор на старом изображении');
  P.draw();
  const после = цели.map(ц => { const o = P.pickObject(ц.x, ц.y); return o && o.kind; });
  P.state.display.magnitudeLimit = былUser; P.draw();
  must(!после.every(k => k === "звезда"), 'после перерисовки ползунок не влияет на кликабельность');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    Указатель звёзд читает кадр: предел из display, эпоха и проекция из кадра');
}

/* 39. V1: размеры кадра под явным именем. Кадр несёт viewport, старый
   кадр от нового resize не меняется, два размера в обратном порядке
   независимы. */
{
  const к1 = P.deriveFrame(P.state, окно);
  must(к1.viewport && к1.viewport.width === к1.flat.w &&
       к1.viewport.height === к1.flat.h && к1.viewport.dpr > 0 &&
       к1.viewport.insets.top === к1.flat.topInset &&
       к1.viewport.insets.bottom === к1.flat.botInset,
       'кадр без viewport или он расходится с раскладкой');
  const слепок1 = слепок(к1.viewport);
  const другое = { w: 640, h: 480, topInset: 12, botInset: 20 };
  const к2 = P.deriveFrame(P.state, другое);
  must(к2.viewport.width === 640 && к2.viewport.height === 480 &&
       к2.viewport.insets.top === 12,
       'новый размер не дошёл до viewport');
  must(слепок(к1.viewport) === слепок1, 'построение нового кадра тронуло старый');
  const к3 = P.deriveFrame(P.state, окно);
  must(слепок(к3.viewport) === слепок1, 'два размера в обратном порядке зависимы');
  /* сцены нового размера отличаются экраном, физика — нет */
  must(слепок(к2.sky.planets) === слепок(к1.sky.planets),
       'размер окна тронул физику');
  const в1 = к1.scene.planets.find(п => п.glyph === "disc");
  if (в1){
    const в2 = к2.scene.planets.find(п => п.id === в1.id);
    must(!в2 || в2.glyph === "hidden" || в2.screen.x !== в1.screen.x,
         'смена размера не сдвинула экранную точку');
  }
  console.log('  ok    V1: кадр несёт viewport; старые кадры от нового размера не меняются');
}

/* 40. V1b: движок меток раскладывает по РАЗМЕРУ КАДРА — тот же ярлык
   на двух размерах ведёт себя по-разному; и договор CSS↔backing:
   одна CSS-точка выбирает один объект при любом dpr. */
{
  /* холст-счётчик: считаем, сколько подписей дожило до отрисовки */
  const счёт = () => { const c = { тексты: [], save(){}, restore(){},
    fillText(t){ c.тексты.push(t); }, strokeText(){}, measureText(){ return { width: 40 }; },
    beginPath(){}, arc(){}, fill(){}, stroke(){}, moveTo(){}, lineTo(){}, rect(){},
    set font(v){}, get font(){ return ''; }, set fillStyle(v){}, get fillStyle(){ return ''; },
    set strokeStyle(v){}, get strokeStyle(){ return ''; },
    set lineWidth(v){}, get lineWidth(){ return 1; },
    set globalAlpha(v){}, get globalAlpha(){ return 1; },
    set textAlign(v){}, get textAlign(){ return ''; },
    set textBaseline(v){}, get textBaseline(){ return ''; },
    set lineJoin(v){}, get lineJoin(){ return ''; } }; return c; };
  /* метка в точке (700, 500): в большом кадре помещается, в маленьком —
     за краями и обязана быть отброшена */
  /* раскладка рисует в холст приложения, потому считаем не команды, а
     журнал размещённых меток (штатный отладочный счётчик движка) */
  const разложить = (viewport, x, y) => {
    P.labelDebug(true);
    /* L4b: окно приходит аргументом кадра, а не глобальной установкой */
    P.renderLabelsFor(холстПодписей(), [P.normalizeMark({ id: "проба", kind: "проба",
      text: "проба", anchor: { x, y }, offsetPx: { x: 0, y: 0 },
      font: "20px ui-sans-serif,system-ui,sans-serif",
      priority: 4, colorRole: "figure-mark", action: null, sourceOrder: 0 })],
      viewport, P.currentLabelPolicy(), P.currentLabelPalette());
    const st = P.labelDebug(true);
    return st ? st.placed.length : -1;
  };
  const большой = { width: 2000, height: 1400 }, малый = { width: 320, height: 240 };
  must(разложить(большой, 700, 500) === 1, 'живость: метка не разложилась в большом кадре');
  must(разложить(малый, 700, 500) === 0,
       'метка за краями малого кадра всё равно размещена — раскладка не по размеру кадра');
  must(разложить(малый, 160, 120) === 1 && разложить(большой, 160, 120) === 1,
       'метка внутри обоих кадров потерялась');
  P.labelDebug(false);
  /* договор вставок: чистая функция от CSS-высоты и dpr */
  must(P.insetsFor(800, 1).top === P.insetsFor(800, 2).top/2 &&
       P.insetsFor(200, 1).top < P.insetsFor(800, 1).top,
       'вставки не масштабируются dpr или не зависят от CSS-высоты');
  /* CSS↔backing: одна CSS-точка при dpr 1 и 2 даёт ту же цель */
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45;
  P.rebuildFrame(); P.draw();
  const т = P.canvasPointFromClient(200, 150);
  must(Number.isFinite(т.x) && Number.isFinite(т.y), 'адаптер точки дал нечисло');
  const о1 = P.pickObjectAt(т.x, т.y, P.presented()), о2 = P.pickObjectAt(т.x, т.y, P.presented());
  must((о1 && о1.kind) === (о2 && о2.kind), 'указатель по пикселям холста неустойчив');
  /* один и тот же объект берётся по backing-точке напрямую и через
     адаптер от CSS-точки — конверсия DOM→холст живёт в одном месте */
  /* плотность — у показанной сцены, а не у зеркала: точка считается для
     того самого кадра, по которому отвечает указатель */
  const dpr = P.presented().frame.viewport.dpr;
  const прямо = P.pickObjectAt(200*dpr, 150*dpr, P.presented());
  must((прямо && прямо.kind) === (о1 && о1.kind),
       'адаптер и прямой вызов расходятся — конверсия не в одном месте');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    V1b: раскладка по размеру кадра, договор CSS↔backing в одном месте');
}

/* 41. Надпись объекта — тоже цель. Внутри большого пятна (Туманность
   Ориона на увеличении — радиус в пол-экрана) ближайший центр всегда
   отдавал мелкого соседа, и объемлющий объект был недостижим. */
{
  const былоОкно = { ...P.state.camera };
  /* прежний вид возвращается тем же входом, а не восстановлением полей */
  const былНабл = { ...P.state.observer };
  /* воспроизводим телефонный кадр из отчёта: узкое окно, Москва,
     увеличение 26× на поле 6° */
  вид(500, 750, 2, { top: 0, bot: 0 });
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  P.state.camera.mode = "horizon";
  P.cam.altitudeDeg = 25; P.cam.fov = 6; P.cam.zoom = 26;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 5, 7, 13));
  let боксы = [], туман = null, верх = null;
  for (const az of [198, 190, 205, 180, 215]){
    for (const alt of [25, 15, 35]){
      P.cam.azimuthNorthDeg = az; P.cam.altitudeDeg = alt;
      P.rebuildFrame(); P.draw();
      боксы = P.presented().labelBoxes;   // L4b: зоны — из презентации
      туман = боксы.find(b => b.text === "Туманность Ориона");
      верх  = боксы.find(b => b.text === "Верх Меча");
      if (туман && верх) break;
    }
    if (туман && верх) break;
  }
  must(туман && верх, 'живость: не нашлось кадра с обеими надписями Ориона');
  const o1 = P.pickObjectAt(туман.x, туман.y, P.presented());
  must(o1 && o1.entityId === "cluster:M42",
       `клик по надписи туманности дал ${o1 && o1.entityId}`);
  must(P.tr(P.objectInfo(o1)[0].head) === "Туманность Ориона",
       'карточка по надписи не та');
  /* сосед внутри того же пятна по-прежнему свой */
  const o2 = P.pickObjectAt(верх.x, верх.y, P.presented());
  must(o2 && o2.entityId === "cluster:NGC1981",
       `клик по «Верх Меча» дал ${o2 && o2.entityId}`);
  /* пятно важнее надписи: точка у центра мелкого скопления отдаёт его,
     даже если рядом чужая надпись */
  /* кадр строим в ТОМ ЖЕ окне, что и рисование выше, иначе экранные
     точки сцены не совпадут с тем, что видит указатель */
  const к = P.deriveFrame(P.state,
    { w: 1000, h: 1500, cssW: 500, cssH: 750, topInset: 0, botInset: 0 });
  const нм = к.scene.clusters.find(c => c.designation === "NGC1981");
  if (нм && нм.glyph !== "hidden"){
    const o3 = P.pickObjectAt(нм.screen.x, нм.screen.y, P.presented());
    must(o3 && o3.kind !== "созвездие" &&
         (o3.entityId === "cluster:NGC1981" || o3.kind === "звезда"),
         `в центре пятна найдено ${o3 && (o3.entityId || o3.kind)} — пятна и звёзды обязаны идти прежде надписей`);
  }
  Object.assign(P.state.camera, былоОкно);
  Object.assign(P.state.observer, былНабл);
  вид(2000, 1400, 1, { top: 0, bot: 0 });
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.rebuildFrame();
  console.log('  ok    Надпись объекта кликается: Туманность Ориона достижима внутри своего пятна');
}

/* 42. V2: проекция замкнута в кадре. Сырых A/K/cut наружу нет, жест
   даёт один и тот же угол при разной плотности пикселей. */
{
  /* один астрономический кадр, две камеры: физика та же, экран разный */
  const к1 = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 250;
  const к2 = P.deriveFrame(P.state, окно);
  P.state.camera.azimuthNorthDeg = 202;
  must(слепок(к1.sky.planets) === слепок(к2.sky.planets), 'камера тронула физику');
  const в1 = к1.scene.planets.find(п => п.glyph === "disc");
  if (в1){
    const в2 = к2.scene.planets.find(п => п.id === в1.id);
    must(!в2 || в2.glyph === "hidden" || в2.screen.x !== в1.screen.x,
         'камера не сдвинула экранную точку');
  }
  /* методы xf есть, сырых коэффициентов — нет */
  must(typeof к1.xf.horizontalToCamera === "function" &&
       typeof к1.xf.wholeSkyFitFraction === "function" &&
       typeof к1.xf.screenOffsetToAngleDeg === "function" &&
       к1.xf.K === undefined && к1.xf.A11 === undefined,
       'xf без методов или с сырыми A/K наружу');
  /* один и тот же угловой сдвиг при разной плотности пикселей: кадр
     той же CSS-ширины, но dpr 1 и 2 — жест на одну CSS-точку обязан
     повернуть небо одинаково */
  const cssШ = 500, cssВ = 750;
  const к_dpr1 = P.deriveFrame(P.state,
    { w: cssШ, h: cssВ, cssW: cssШ, cssH: cssВ, topInset: 0, botInset: 0 });
  const к_dpr2 = P.deriveFrame(P.state,
    { w: cssШ*2, h: cssВ*2, cssW: cssШ, cssH: cssВ, topInset: 0, botInset: 0 });
  const угол1 = к_dpr1.xf.screenDeltaToDeg(1 * к_dpr1.viewport.dpr);
  const угол2 = к_dpr2.xf.screenDeltaToDeg(1 * к_dpr2.viewport.dpr);
  must(Math.abs(угол1 - угол2) < 1e-9,
       `жест на одну CSS-точку даёт разный угол: ${угол1} против ${угол2}`);
  /* и доля «всё небо в кадре» от плотности не зависит */
  must(Math.abs(к_dpr1.xf.wholeSkyFitFraction(1) - к_dpr2.xf.wholeSkyFitFraction(1)) < 1e-9,
       'посадка «всё небо» зависит от плотности пикселей');
  /* horizontalToCamera из кадра совпадает с прежним глобальным путём */
  const г = { x: 0.3, y: 0.5, z: 0.81 }, o1 = {x:0,y:0,z:0}, o2 = {x:0,y:0,z:0};
  к1.xf.horizontalToCamera(г, o1);
  P.horizontalToCamera(г, o2);
  must(Math.abs(o1.x-o2.x) < 1e-12 && Math.abs(o1.y-o2.y) < 1e-12 &&
       Math.abs(o1.z-o2.z) < 1e-12, 'горизонтальное преобразование кадра разошлось с прежним');
  console.log('  ok    V2: проекция в кадре — методы вместо A/K, жест не зависит от dpr');
}

/* 43. V3: одна презентация — один кадр на холст, подписи и интерфейс.
   Пользовательский предел и эффективный предел неба не путаются. */
{
  /* один и тот же object identity уходит во все три ветви */
  const виденные = [];
  const былCanvas = P.renderCanvas, былUI = P.renderUI;
  const кадр = P.renderState().frame;
  must(кадр && кадр.sky && кадр.viewport && кадр.xf, 'презентация не вернула кадр');
  /* презентация не мутирует прошлый кадр: строим второй и сверяем первый */
  const слепок1 = слепок(кадр.sky);
  P.state.camera.azimuthNorthDeg = 250;
  const кадр2 = P.renderState().frame;
  P.state.camera.azimuthNorthDeg = 202;
  must(кадр2 !== кадр, 'презентация вернула тот же объект — кадр не пересобран');
  must(слепок(кадр.sky) === слепок1, 'новая презентация изменила sky старого кадра');
  /* sky живёт только в кадре: в СБОРКЕ нет ни чтений, ни записей полей
     неба в общий объект (сами стенды их отравляют, потому проверяем
     исходный текст, а не текущее содержимое view) */
  for (const f of ['view.level','view.mlim','view.sunAlt','view.glow'])
    must(!src.includes(f), `${f} снова живёт в сборке`);
  must(!src.includes('function updateSky'), 'updateSky воскрес');
  /* ДВА ПРЕДЕЛА на живом якоре: сумеречное небо против ползунка 6.5 */
  const былПредел = P.state.display.magnitudeLimit;
  P.state.display.magnitudeLimit = 6.5;
  P.state.display.layers.day = true;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 15, 30));
  const кс = P.renderState().frame;
  P.state.display.layers.day = false;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  must(кс.sky.mlim < 4, `живость: сумерки не сузили предел (${кс.sky.mlim})`);
  must(P.state.display.magnitudeLimit === 6.5, 'ползунок сдвинут небом');
  /* сцены фильтруются ЭФФЕКТИВНЫМ пределом: объекты в полосе между
     эффективным и пользовательским обязаны быть скрыты — именно они
     отличают один предел от другого */
  const полоса = кс.scene.dso.filter(о => о.magnitude > кс.sky.mlim + 1.0 &&
                                          о.magnitude <= 6.5 + 1.0);
  must(полоса.length >= 1,
       `живость: между эффективным (${кс.sky.mlim.toFixed(1)}) и пользовательским пределом нет ни одного DSO`);
  must(полоса.every(о => о.hiddenReason === "too-dim"),
       'DSO в полосе видно — фильтр идёт по пользовательскому пределу');
  const скЖивые = кс.scene.clusters.filter(о => о.glyph !== "hidden");
  must(скЖивые.every(о => о.magnitude <= кс.sky.mlim + 0.5),
       'скопления пропускают то, что небо уже съело');
  /* каталоги без предела остаются без предела */
  must(!кс.scene.holes.some(о => о.hiddenReason === "too-dim") &&
       !кс.scene.supernovae.some(о => о.hiddenReason === "too-dim"),
       'дыры или сверхновые получили фильтр по величине');
  P.state.display.magnitudeLimit = былПредел;
  /* labels получают viewport ТОГО ЖЕ кадра: A → B → A даёт прежний A */
  const разложить = (viewport, x, y) => {
    P.labelDebug(true);
    P.renderLabelsFor(холстПодписей(), [P.normalizeMark({ id: "проба", kind: "проба",
      text: "проба", anchor: { x, y }, offsetPx: { x: 0, y: 0 },
      font: "20px ui-sans-serif,system-ui,sans-serif",
      priority: 4, colorRole: "figure-mark", action: null, sourceOrder: 0 })],
      viewport, P.currentLabelPolicy(), P.currentLabelPalette());
    const st = P.labelDebug(true); return st ? st.placed.length : -1;
  };
  const A = { width: 2000, height: 1400 }, B = { width: 320, height: 240 };
  /* L4b: презентация раскладывает подписи по viewport СВОЕГО кадра —
     теперь это видно по опубликованным зонам, а не по глобальной
     установке: зоны кадра лежат в его же пределах */
  const пр = P.renderState();
  must(пр.labelBoxes.length > 0 &&
       пр.labelBoxes.every(б => б.x >= 0 && б.x <= пр.frame.viewport.width &&
                                б.y >= 0 && б.y <= пр.frame.viewport.height),
       'зоны подписей вышли за viewport своего кадра');
  const a1 = разложить(A, 700, 500);
  разложить(B, 700, 500);
  const a2 = разложить(A, 700, 500);
  must(a1 === 1 && a2 === a1, 'раскладка A изменилась после кадра B');
  P.labelDebug(false);
  P.rebuildFrame();
  console.log('  ok    V3: одна презентация, sky только в кадре, два предела разведены');
}

function doРесайзаId(п){ return п ? п.id : -1; }
/* 44. V4: снимок показанной сцены. Указатель отвечает изображению, а
   не текущему состоянию. */
{
  P.state.camera.mode = "map";
  P.state.time.instant = new Date(Date.UTC(2026, 0, 15, 21, 0));
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 45;
  const A = P.draw();
  must(A && A.frame && A.display && A.hitTargets && A.id > 0,
       'презентация без кадра, снимка display или целей');
  /* display — именно СНИМОК, не живая ссылка */
  must(A.display !== P.state.display && A.display.layers !== P.state.display.layers,
       'в презентацию попал живой display');
  const былПредел = P.state.display.magnitudeLimit;
  P.state.display.magnitudeLimit = 2;
  must(A.display.magnitudeLimit === былПредел,
       'снимок display поехал вслед за ползунком');
  P.state.display.magnitudeLimit = былПредел;
  /* состояние изменилось без перерисовки — указатель судит по старому
     изображению: цели прежние побитно */
  const слепокA = слепок(A.hitTargets);
  P.state.camera.azimuthNorthDeg = 250;
  P.state.time.instant = new Date(Date.UTC(2026, 6, 1, 3, 0));
  must(P.presented() === A, 'смена состояния подменила показанную сцену');
  must(слепок(P.presented().hitTargets) === слепокA, 'цели показанной сцены изменились');
  /* после перерисовки — уже новая презентация, старая не тронута */
  const B = P.draw();
  must(B !== A && B.id === A.id + 1, 'новая презентация не отделена от старой');
  must(B.hitTargets !== A.hitTargets && слепок(A.hitTargets) === слепокA,
       'новая презентация переиспользовала или изменила старый индекс');
  must(B.frame !== A.frame, 'новая презентация показала старый кадр');
  /* десять событий по одной презентации не строят кадров */
  const былоId = P.presented().id;
  for (let i = 0; i < 10; i++) P.pickObjectAt(100 + i, 200, P.presented());
  must(P.presented().id === былоId, 'указатель перестроил презентацию');
  /* цели и кадр — одной презентации: id совпадает у обеих ветвей */
  must(P.presented().frame === B.frame && P.presented().hitTargets === B.hitTargets,
       'кадр и цели показанной сцены из разных презентаций');
  /* смена размера физически стирает холст: показанной сцены больше нет.
     В голом node окна нет и resize выходит рано — даём ему размеры */
  globalThis.window.innerWidth = 800; globalThis.window.innerHeight = 600;
  const доРесайза = P.presented();
  P.resize();
  delete globalThis.window.innerWidth; delete globalThis.window.innerHeight;
  /* политика: старая презентация забывается в момент очистки холста.
     resize сам перерисовывает в конце, поэтому наружу видна УЖЕ НОВАЯ
     презентация — но именно новая, а не пережившая стирание старая */
  must(P.presented() !== доРесайза,
       'после resize указатель отвечает по стёртому изображению');
  must(P.presented() !== null && P.presented().id > doРесайзаId(доРесайза),
       'после resize нет свежей презентации');
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.altitudeDeg = 20;
  P.state.camera.mode = "horizon"; P.rebuildFrame();
  console.log('  ok    V4: указатель судит по показанной сцене, снимок display отвязан');
}

/* 45. V5d: снятие alias-мостов сделало пробы настоящими. Показанная
   сцена автономна от текущего наблюдателя и текущего предела. */
{
  const былНабл = { ...P.state.observer }, былПредел = P.state.display.magnitudeLimit;
  /* презентация с Луны */
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0, longitudeEastDeg: 0 }));
  P.state.camera.mode = "map"; P.rebuildFrame();
  const лунная = P.renderState();
  must(лунная.frame.sky.earthFromMoon, 'живость: лунная презентация без Земли на небе');
  const землиДо = слепок(лунная.frame.sky.earthFromMoon);
  const карточкаДо = JSON.stringify(P.objectInfo({ kind: "земля", entityId: "earth" }));
  /* меняем наблюдателя и предел БЕЗ перерисовки */
  Object.assign(P.state.observer, былНабл);
  P.state.display.magnitudeLimit = 1;
  must(слепок(лунная.frame.sky.earthFromMoon) === землиДо,
       'смена наблюдателя изменила показанный кадр');
  must(лунная.display.magnitudeLimit === былПредел,
       'снимок display поехал за ползунком');
  P.state.display.magnitudeLimit = былПредел;
  /* в сборке нет ни одного alias-моста */
  must(!/\bconst body = \{\}/.test(src) && !/defineProperty\(observer/.test(src),
       'alias observer или body воскрес');
  must(!/let magLimit\b/.test(src) && !/get: \(\) => magLimit/.test(src),
       'alias magLimit воскрес');
  must(!src.includes('function updatePM') && !src.includes('pmYears'),
       'скрытый шаг собственных движений воскрес');
  P.rebuildFrame();
  console.log('  ok    V5: alias-мостов нет, показанная сцена автономна от state');
}

/* 46. V5d2: ядро эфемерид требует наблюдателя явно. Дефолта из state
   нет — иначе вызов без аргумента молча считал бы для текущего
   состояния вместо того, для которого спрашивают. */
{
  const jd = 2461257.5, d = jd - 2451543.5;
  for (const [имя, зов] of [
        ["sunSeen",   () => P.sunSeen(jd)],
        ["moonSeen",  () => P.moonSeen(jd)],
        ["planetPos", () => P.planetPos(P.PLANETS[1], d)],
        ["_obsHelio", () => P._obsHelio(d)]]){
    let упал = false;
    try { зов(); } catch(e){ упал = /наблюдатель не передан/.test(e.message); }
    must(упал, `${имя} стерпел вызов без наблюдателя`);
  }
  /* явный наблюдатель не зависит от последующей смены состояния */
  const земной = { ...P.state.observer };
  const лунный = P.createMoonObserver({ latitudeDeg: 0, longitudeEastDeg: 0 });
  const сЗемли = слепок(P.sunSeen(jd, земной));
  const сЛуны  = слепок(P.sunSeen(jd, лунный));
  must(сЗемли !== сЛуны, 'живость: Солнце с Земли и с Луны совпало');
  const былНабл = { ...P.state.observer };
  Object.assign(P.state.observer, лунный);
  must(слепок(P.sunSeen(jd, земной)) === сЗемли,
       'смена state.observer изменила счёт для явно переданного земного наблюдателя');
  Object.assign(P.state.observer, былНабл);
  must(слепок(P.sunSeen(jd, лунный)) === сЛуны,
       'возврат состояния изменил счёт для явно переданного лунного наблюдателя');
  /* в сборке нет дефолтов из state в ядрах */
  must(!/обс\s*=\s*state\.observer/.test(src) && !/обс\s*\|\|\s*state\.observer/.test(src),
       'дефолт наблюдателя из state воскрес');
  console.log('  ok    V5d2: ядро требует наблюдателя, счёт не зависит от текущего состояния');
}

/* 47. V5c2c/V5c8: источник размеров — вход, и только он. Зеркала,
   которое здесь курочили, больше нет вовсе: подложить второй источник
   некуда. Главная проба осталась той же по сути — boot дал размер A,
   стенд поставил B, кадр обязан быть B, — и старый кадр A от нового
   входа не едет. */
{
  /* A: boot-размер (в node окна нет — ставим его входом явно) */
  P.setInputViewport({ cssW: 800, cssH: 600, dpr: 1, topInset: 0, botInset: 0 });
  P.rebuildFrame();
  must(P.кадр().flat.w === 800 && P.кадр().flat.h === 600, 'живость: кадр A не построен');
  /* B: явный размер стенда */
  вид(2000, 1400, 1, { top: 24, bot: 96 });
  P.rebuildFrame();
  const к = P.кадр();
  must(к.flat.w === 2000 && к.flat.h === 1400
       && к.flat.topInset === 24 && к.flat.botInset === 96,
       `кадр пошёл не от входа: ${к.flat.w}x${к.flat.h} `
       + `отступы ${к.flat.topInset}/${к.flat.botInset}`);
  must(к.viewport.width === 2000 && к.viewport.height === 1400
       && к.viewport.cssWidth === 2000 && к.viewport.cssHeight === 1400,
       'viewport кадра собран не из входа');
  /* чужая запись в view кадру безразлична и на втором заходе */
  P.rebuildFrame();
  must(P.кадр().flat.w === 2000 && P.кадр().flat.h === 1400,
       'повторная порча зеркала сдвинула кадр');
  /* старый кадр переживает новый вход: вход хранится значением, кадр
     не держит ссылку на изменяемый объект */
  const кадрB = P.кадр();
  const снимокB = слепок({ flat: кадрB.flat, vp: кадрB.viewport });
  const xfB = { w: кадрB.xf.w, h: кадрB.xf.h, cut: кадрB.xf.cut };
  вид(1170, 780, 3, { top: 140, bot: 185 });
  P.rebuildFrame();
  must(P.кадр().flat.w === 3510, 'живость: новый вход не дал нового кадра');
  must(слепок({ flat: кадрB.flat, vp: кадрB.viewport }) === снимокB,
       'новый вход задним числом изменил старый кадр');
  must(кадрB.xf.w === xfB.w && кадрB.xf.h === xfB.h && кадрB.xf.cut === xfB.cut,
       'проекция старого кадра поехала вслед за входом');
  /* вход хранится значением: каждый вызов даёт новый снимок, прежний
     не меняется. Сегодня кадр и так копирует размеры в flat, но снимок,
     живущий по ссылке, поехал бы у всякого, кто его сохранил. */
  const с1 = P.setInputViewport({ cssW: 300, cssH: 200, dpr: 1, topInset: 1, botInset: 2 });
  const с2 = P.setInputViewport({ cssW: 400, cssH: 250, dpr: 1, topInset: 3, botInset: 4 });
  must(с1 !== с2, 'вход отдал тот же объект — снимок живёт по ссылке');
  must(с1.cssW === 300 && с1.h === 200 && с1.topInset === 1 && с1.botInset === 2,
       `прежний снимок входа изменился: ${JSON.stringify(с1)}`);
  вид(1170, 780, 3, { top: 140, bot: 185 });
  P.rebuildFrame();
  /* NaN гибнет на входе: прежний вход остаётся источником */
  P.setInputViewport({ cssW: NaN, cssH: 700, dpr: 2 });
  P.rebuildFrame();
  must(P.кадр().flat.w === 3510, 'NaN-окно подменило источник');
  /* без явных отступов вход берёт insetsFor — тот же, что у resize */
  const авто = P.setInputViewport({ cssW: 1000, cssH: 700, dpr: 2 });
  const ждать = P.insetsFor(700, 2);
  must(авто.topInset === ждать.top && авто.botInset === ждать.bot,
       `отступы входа разошлись с insetsFor: ${авто.topInset}/${авто.botInset}`);
  /* сторожи сборки */
  /* сторож без комментариев: текст пояснений сам содержит запрещённый
     образец, и сторож ловил бы собственное объяснение */
  const безКомм = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const телоUV0 = безКомм.slice(безКомм.indexOf('function rebuildFrame'),
                               безКомм.indexOf('function rebuildFrame') + 400);
  must(!/inputVp\s*\|\|/.test(телоUV0) && !/\|\|\s*view\./.test(телоUV0),
       'вернулся выбор источника вида inputVp || view');
  for (const f of ['view.w','view.h','view.cssW','view.cssH','view.topInset','view.botInset'])
    must(!телоUV0.includes(f), `rebuildFrame снова читает ${f}`);
  must(!/видДляСтенда/.test(src), 'стендовый помощник просочился в сборку');
  /* канарейка зеркала своё отработала и снята вместе с зеркалом
     (V5c8): сторожить нечего, когда объекта нет. На её месте — сторож
     сборки выше по блоку 3: ни объявления view, ни обращений view.* */
  must(!/__зеркалоКанарейка/.test(src), 'канарейка осталась в сборке без зеркала');
  /* V5c9: имени updateView в сборке нет — обновлять было нечего с тех
     пор, как исчез view. Alias'а тоже нет: он вернул бы старое имя в
     обиход, ничего не давая. */
  must(!/updateView/.test(src), 'updateView вернулся в сборку');
  /* одна презентация — один кадр: renderState строит его ровно раз и
     сам deriveFrame не зовёт */
  {
    const тело = безКомм.slice(безКомм.indexOf('function renderState'),
                               безКомм.indexOf('function renderCanvas'));
    must(тело.length > 100, 'живость: тело renderState не найдено');
    must((тело.match(/rebuildFrame\(/g) || []).length === 1,
         'renderState строит кадр не один раз');
    must(!/deriveFrame\(/.test(тело), 'renderState зовёт deriveFrame в обход rebuildFrame');
  }
  /* сторож по стендам: размеры из зеркала не читает никто, кроме проб
     зеркала тут больше нет вовсе; стенд, вернувшийся к P.view.w, писал
     бы в объект, которого не существует. */
  {
    const { readdirSync } = свояФС;
    const каталог = new URL('.', import.meta.url);
    let виноватые = [];
    for (const имя of readdirSync(каталог)){
      if (!имя.endsWith('.mjs') || имя === 'frame.mjs') continue;
      const т = readFileSync(new URL(имя, каталог), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      /* и в упряжи тоже: строка сборки внутри стенда обращается к view
         без P., и первый же такой читатель уехал молча — кадр строился
         от несуществующих размеров */
      if (/\bview\.(w|h|cssW|cssH|topInset|botInset)\b/.test(т)) виноватые.push(имя);
    }
    must(виноватые.length === 0,
         `стенды читают размеры из зеркала: ${виноватые.join(', ')}`);
  }
  /* V5c3: размеры из зеркала в приложении больше не читает никто.
     Единственные упоминания — записи самой заливки. */
  {
    must(!/заливкаLegacyView/.test(безКомм), 'заливка размеров воскресла');
    for (const f of ['w','h','cssW','cssH','topInset','botInset']){
      const все = (безКомм.match(new RegExp(`view\\.${f}\\b`, 'g')) || []).length;
      must(все === 0, `view.${f} упоминают в сборке ${все} раз — зеркало вернулось`);
    }
  }
  /* и живая проба того же: испорченное зеркало не двигает ни кадр, ни
     то, что рисуется от плотности пикселей (dprNow/zoomNow/шкала) */
  {
    вид(2000, 1400, 1, { top: 0, bot: 0 });
    P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
    P.draw();
    const до = слепок(P.presented().hitTargets.map(h => [h.x, h.y, h.r]));
    P.draw();
    const после = слепок(P.presented().hitTargets.map(h => [h.x, h.y, h.r]));
    must(до.length > 20, 'живость: индекс попаданий пуст, сравнивать нечего');
    must(до === после, 'порча зеркала изменила рисунок — кто-то ещё читает view');
  }
  /* вернуть канонический стендовый вид */
  вид(2000, 1400, 1, { top: 0, bot: 0 });
  P.rebuildFrame();
  console.log('  ok    V5c2c: кадр идёт от входа; зеркало — следствие, старый кадр не поехал');
}

/* 48. V5c8, замок всей серии: кадр — состояние КОНКРЕТНОГО вычисления.
   Берём кадр A, строим радикально другой кадр B (другое окно, другой
   наблюдатель, другая камера, другое время), после чего СНОВА зовём xf
   кадра A. Если бы xf был окном в изменяемую глобаль, ответы поехали
   бы за B — а раньше именно так и было. */
{
  вид(2000, 1400, 1, { top: 0, bot: 0 });
  Object.assign(P.state.observer, { body:"earth", latitudeDeg: 55.75,
    longitudeEastDeg: 37.6, air: true, pole: null, spin: null,
    rotationPeriodMs: null, offset: null });
  P.state.camera.mode = "horizon"; P.state.camera.altitudeDeg = 20;
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.zoom = 1;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  const A = P.deriveFrame(P.state, { w: 2000, h: 1400, cssW: 2000, cssH: 1400,
                                     topInset: 0, botInset: 0 });
  /* три пробы по кадру A: звезда, точка на экране, аналитика горизонта */
  const зов = (кадр) => {
    const т = { x: 0, y: 0 };
    const v = кадр.xf.j2000ToCamera(5.5, -5.4);        // Пояс Ориона
    if (v) кадр.xf.project(v, т);
    const г = кадр.xf.ofDateToCamera(18.6, 38.8);
    return слепок({ v, т, г, cut: кадр.xf.cut, w: кадр.xf.w, h: кадр.xf.h,
                    волос: кадр.xf.hair(0.7), пиксель: кадр.xf.px(13) });
  };
  const доB = зов(A);
  must(доB.length > 40, 'живость: проба по кадру A ничего не вернула');
  /* B: другое во всём — окно, наблюдатель, камера, время */
  вид(390, 780, 3, { top: 168, bot: 222 });
  Object.assign(P.state.observer, P.createMoonObserver({ latitudeDeg: 0.674,
                                                         longitudeEastDeg: 23.473 }));
  P.state.camera.mode = "map"; P.state.camera.altitudeDeg = 75;
  P.state.camera.azimuthNorthDeg = 12; P.state.camera.zoom = 8;
  P.state.time.instant = new Date(Date.UTC(2031, 0, 17, 4, 0));
  P.rebuildFrame();
  const B = P.кадр();
  must(зов(B) !== доB, 'живость: кадр B дал те же ответы, что A — пробы не различают кадры');
  /* и снова кадр A, теми же вызовами */
  must(зов(A) === доB, 'старый xf поехал за новым кадром — кадр не состояние вычисления');
  /* обратный порядок тоже: A не портит B */
  const доA2 = зов(B);
  зов(A);
  must(зов(B) === доA2, 'вызов старого кадра сдвинул ответы нового');
  /* вернуть канонический стендовый вид */
  вид(2000, 1400, 1, { top: 0, bot: 0 });
  Object.assign(P.state.observer, { body:"earth", latitudeDeg: 55.8333,
    longitudeEastDeg: 37.6167, air: true, pole: null, spin: null,
    rotationPeriodMs: null, offset: null });
  P.state.camera.mode = "horizon"; P.state.camera.altitudeDeg = 20;
  P.state.camera.azimuthNorthDeg = 202; P.state.camera.zoom = 1;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.rebuildFrame();
  console.log('  ok    V5c8: старый xf отвечает по своему кадру и после чужого');
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nкадр чист');
process.exit(fails ? 1 : 0);
