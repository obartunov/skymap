/* ── Обычное небо внутри опыта (EXPERIMENT-SKY-CONTEXT-1) ─────────────
 *
 * Договор, который здесь сторожится:
 *
 *   НЕБО принадлежит человеку. Опыт не гасит скопом ничего: звёзды,
 *   Млечный Путь, фигуры остаются такими, какими человек их себе
 *   настроил, а опыт лишь ТРЕБУЕТ то, без чего его не видно (Луна и
 *   эклиптика), и на выходе возвращает требуемое как было. Иначе
 *   ползунок широты выглядит ручкой вращения Луны — а он переносит
 *   наблюдателя, и перестраиваться обязано ВСЁ небо.
 *
 *   Камера в этом коммите ещё принадлежит рецепту; её владение —
 *   следующая ступень.
 *
 * Астрономии здесь нет: физика учебной Луны заморожена и проверяется в
 * tests/moon-latitude.mjs. Здесь — владение небом и камерой.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
/* Холст записывает: слоям нужен настоящий вызов, а проверке — места
   нарисованного. «Объявлено» здесь не годится в принципе: ровно этот
   класс дефекта (слой включён, а на экране пусто) мы и ловим. */
const записи = { arcs: [] };
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'arc') return (x, y, r) => { записи.arcs.push({ x, y, r }); };
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], classList:{add(){},remove(){},toggle(){},contains(){return false}},
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false, hidden:true,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]}, getBoundingClientRect(){ return {x:0,y:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,LAYER_KEYS,rebuildFrame,кадр:()=>frame,setInputViewport,
        createEarthObserver,moonSeen,julianDay,horizontalIn,setZoom,setRefraction,syncToggles,
        drawStarsLayer,snapshotDisplay,trailEngine,draw,
        латПоставить,опВыйти,опСначалаЖать,EVENTS:window.EVENTS,showEvent};`;
new Function(src)();
const P = globalThis.__p;
const D = Math.PI/180;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

const ОКНО = { w: 1200, h: 800, dpr: 2, cssW: 600, cssH: 400, topInset: 0, botInset: 0 };
P.setInputViewport(ОКНО);
const ДОМ = { широта: 55.8333, долгота: 37.6167 };
P.state.observer = P.createEarthObserver({ latitudeDeg: ДОМ.широта, longitudeEastDeg: ДОМ.долгота });
const ОПЫТ = () => (P.EVENTS || []).find(e => e.id === "moon-latitude");

/* Небо человека «по умолчанию», от которого начинается каждая проверка. */
const УМОЛЧАНИЕ = { stars: true, mw: true, cl: true, dso: true, pl: true,
                    fig: true, ecl: true, moon: true, sun: true, nam: true };
function поставитьНебо(набор){
  for (const k of P.LAYER_KEYS) P.opt[k] = false;
  for (const k in набор) P.opt[k] = набор[k];
  P.opt.trail = false;
}
function снимокНеба(){
  const с = {}; for (const k of P.LAYER_KEYS) с[k] = !!P.opt[k]; return с;
}
function камера(){
  return { az: P.state.camera.azimuthNorthDeg, alt: P.state.camera.altitudeDeg,
           zoom: P.state.camera.zoom, mode: P.state.camera.mode };
}
function поставитьКамеру(az, alt, zoom, mode = "horizon"){
  P.state.camera.mode = mode;
  P.state.camera.azimuthNorthDeg = az; P.state.camera.altitudeDeg = alt;
  P.state.camera.zoom = zoom;
}
/* Направление на небе от кадра: {alt, az} той же дверью, что и наведение. */
const направление = (к, ra, dec) => P.horizontalIn(к.flat, ra, dec, true);
const разностьУглов = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
/* Настоящая Луна ТОГО ЖЕ мига и того же наблюдателя. */
function настоящаяЛуна(к){
  const jd = P.julianDay(к.time.instant);
  return P.moonSeen(jd, к.lab ? к.lab.состояние.observer : P.state.observer);
}
/* Экранные места звёзд: рисуем настоящим слоем на записывающий холст. */
function звёзды(к, display){
  записи.arcs = [];
  P.drawStarsLayer(ctx, к, display || P.snapshotDisplay(P.state.display));
  return записи.arcs.slice();
}
/* Внутри ли холста экранная точка (запас — чтобы «в проекции» не сошло
   за «видно»: половина серпа за краем нам не годится). */
const вХолсте = (p, поле = 0) => !!p && p.x > поле && p.x < ОКНО.w - поле
                                 && p.y > поле && p.y < ОКНО.h - поле;
function лунаНаЭкране(){
  const к = P.кадр();
  const л = к.scene.luminaries.moon;
  return { сцена: л, точка: л && (л.screen || null) };
}

/* Запуск опыта «как у человека»: тем же showEvent, что и кнопка. */
function запустить(){ P.showEvent(ОПЫТ()); P.rebuildFrame(); return P.кадр(); }

/* ── S4: полюс мира идёт за широтой опыта ───────────────────────────── */
console.log('\nS4. в production-кадре опыта высота полюса равна широте:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  запустить();
  let худ = 0;
  const ряд = [60, 30, 23.45, 0, -30, -60];
  for (const φ of ряд){
    P.латПоставить(φ);
    P.rebuildFrame();
    const п = направление(P.кадр(), 0, 90);      // северный полюс мира
    худ = Math.max(худ, Math.abs(п.alt - φ));
    must(Math.abs(P.кадр().observerFrame.latitudeDeg - φ) < 1e-9,
         `φ=${φ}: кадр построен для широты ${P.кадр().observerFrame.latitudeDeg}`);
  }
  must(худ < 0.001, `высота полюса разошлась с широтой на ${худ.toFixed(4)}°`);
  console.log(`  ${ряд.join(", ")}: расхождение не больше ${худ.toFixed(6)}°`);
}

/* ── S5: звёзды опыта — те же обычные звёзды того же кадра ──────────── */
console.log('\nS5. второго звёздного пути у опыта нет:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  P.setRefraction(false);          // лаборатория считает без воздуха; сравниваем честно
  запустить();
  const φ = 23.45;
  P.латПоставить(φ);
  P.rebuildFrame();
  const вОпыте = звёзды(P.кадр());
  const мигОпыта = new Date(+P.кадр().time.instant);
  const камОпыта = камера();
  P.опВыйти();
  /* Обычная карта, поставленная в те же условия руками. */
  P.state.observer = P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: ДОМ.долгота });
  P.state.time.instant = мигОпыта;
  поставитьКамеру(камОпыта.az, камОпыта.alt, камОпыта.zoom, камОпыта.mode);
  P.rebuildFrame();
  const обычные = звёзды(P.кадр());
  let худ = 0;
  for (let i = 0; i < Math.min(вОпыте.length, обычные.length); i++)
    худ = Math.max(худ, Math.hypot(вОпыте[i].x - обычные[i].x, вОпыте[i].y - обычные[i].y));
  must(вОпыте.length > 0, "в опыте не нарисовано ни одной звезды");
  must(вОпыте.length === обычные.length,
       `звёзд в опыте ${вОпыте.length}, на обычной карте ${обычные.length}`);
  must(худ < 1e-6, `экранные места звёзд разошлись на ${худ.toFixed(6)} px`);
  console.log(`  φ=${φ}: ${вОпыте.length} звёзд, расхождение мест ${худ.toFixed(9)} px`);
  P.state.observer = P.createEarthObserver({ latitudeDeg: ДОМ.широта, longitudeEastDeg: ДОМ.долгота });
}

/* ── S6: небо человека опыт не гасит ────────────────────────────────── */
console.log('\nS6. обычное небо остаётся на экране:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  const до = снимокНеба();
  запустить();
  const нарисовано = звёзды(P.кадр());
  const после = снимокНеба();
  must(нарисовано.length > 0,
       "после запуска опыта не нарисовано ни одной звезды — небо погашено");
  for (const k of ["stars", "mw", "cl", "dso", "pl", "fig"])
    must(после[k] === до[k], `опыт тронул слой ${k}: ${до[k]} → ${после[k]}`);
  must(после.moon === true && после.ecl === true,
       "опыт не потребовал того, без чего его не видно");
  console.log(`  ${нарисовано.length} звёзд на экране; слои человека`
            + ` (${["stars","mw","cl","dso","pl","fig"].join(", ")}) не тронуты`);
}

/* ── S7: Луна одна, и она учебная ───────────────────────────────────── */
console.log('\nS7. на небе опыта одна Луна, и это учебная:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  const к = запустить();
  const наст = настоящаяЛуна(к);
  const разн = Math.hypot((к.sky.moon.ra - наст.ra)*15*Math.cos(наст.dec*D),
                          к.sky.moon.dec - наст.dec);
  must(к.sky.moon.elongationDeg === 45, "в кадре опыта не учебная Луна");
  must(разн > 10, `учебная и настоящая Луна в этом мигу совпали (${разн.toFixed(2)}°)`);
  /* Нарисованная Луна — та же самая, что в кадре: второго рисовальщика и
     отдельного «спрятать настоящую» в дереве быть не должно. */
  const л = лунаНаЭкране();
  const своё = { x: 0, y: 0 };
  к.xf.project(к.xf.ofDateToCamera(к.sky.moon.ra, к.sky.moon.dec), своё);
  must(л.точка && Math.hypot(л.точка.x - своё.x, л.точка.y - своё.y) < 1e-6,
       "нарисованная Луна не совпала с учебной из кадра");
  P.опВыйти();
  P.rebuildFrame();
  const п = P.кадр();
  const наст2 = P.moonSeen(P.julianDay(п.time.instant), P.state.observer);
  must(п.sky.moon.elongationDeg === undefined, "после выхода в кадре осталась учебная Луна");
  must(Math.abs(п.sky.moon.ra - наст2.ra) < 0.5,
       "после выхода настоящая Луна не вернулась на своё место");
  console.log(`  расхождение учебной и настоящей ${разн.toFixed(2)}°;`
            + ` после выхода в кадре настоящая`);
}

/* ── S8: слои человека после выхода — как были ──────────────────────── */
console.log('\nS8. после выхода небо человека возвращается:');
{
  const пресеты = [
    ["A — обычное небо", { stars: true, mw: true, pl: true, fig: true, sun: true, nam: true }],
    ["B — человек всё погасил", { sun: true }],
  ];
  for (const [имя, набор] of пресеты){
    поставитьНебо(набор);
    поставитьКамеру(0, 20, 1);
    const до = снимокНеба();
    запустить();
    const внутри = снимокНеба();
    must(внутри.moon === true && внутри.ecl === true, `${имя}: опыт не потребовал своего`);
    for (const k of P.LAYER_KEYS)
      if (k !== "moon" && k !== "ecl" && k !== "trail")
        must(внутри[k] === до[k], `${имя}: опыт тронул чужой слой ${k}`);
    P.опВыйти();
    const после = снимокНеба();
    for (const k of P.LAYER_KEYS)
      if (k !== "trail") must(после[k] === до[k], `${имя}: слой ${k} не вернулся (${до[k]} → ${после[k]})`);
    console.log(`  ${имя}: внутри звёзды ${внутри.stars ? "вкл" : "выкл"},`
              + ` Луна и эклиптика включены; после выхода всё как было`);
  }
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nобычное небо внутри опыта: все договоры соблюдены');
if (провалов) process.exit(1);
