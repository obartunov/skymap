/* ── Обычное небо внутри опыта (EXPERIMENT-SKY-CONTEXT-1) ─────────────
 *
 * Договор, который здесь сторожится, ровно один и состоит из двух
 * половин.
 *
 *   НЕБО принадлежит человеку. Опыт не гасит скопом ничего: звёзды,
 *   Млечный Путь, фигуры остаются такими, какими человек их себе
 *   настроил, а опыт лишь ТРЕБУЕТ то, без чего его не видно (Луна и
 *   эклиптика), и на выходе возвращает требуемое как было. Иначе
 *   ползунок широты выглядит ручкой вращения Луны — а он переносит
 *   наблюдателя, и перестраиваться обязано ВСЁ небо.
 *
 *   КАМЕРА тоже принадлежит человеку — после того, как карта один раз
 *   показала, где месяц. Наводится она на УЧЕБНУЮ Луну; настоящая в
 *   этом опыте стоит примерно в сотне градусов от неё, и это делает
 *   проверку наводки по-настоящему разоблачающей.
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
        латПоставить,опВыйти,опСначалаЖать,EVENTS:window.EVENTS,showEvent,
        нижняяПолосаCss,запросНеба,снятьЗапросНеба,ЗАПАС_ПОДПИСИ_PX};`;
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

/* ── S1: одноразовая наводка — на УЧЕБНУЮ Луну ──────────────────────── */
console.log('S1. при входе карта один раз показывает учебный месяц:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  /* Куда смотреть, чтобы месяца заведомо не было в кадре, спрашиваем у
     самого опыта: запускаем, узнаём направление, выходим и отворачиваемся
     в противоположную сторону. Прибитый азимут был бы гаданием. */
  let к = запустить();
  const учебная0 = направление(к, к.sky.moon.ra, к.sky.moon.dec);
  P.опВыйти();
  поставитьКамеру((учебная0.az + 180) % 360, 20, 1);
  const доЗапуска = камера();
  /* спиной к явлению его действительно не видно */
  P.rebuildFrame();
  к = запустить();
  const учебная = направление(к, к.sky.moon.ra, к.sky.moon.dec);
  const наст = настоящаяЛуна(к);
  const настНапр = направление(к, наст.ra, наст.dec);
  const разн = разностьУглов(учебная.az, настНапр.az);
  const л = лунаНаЭкране();
  must(вХолсте(л.точка, 40), `после входа месяца нет в холсте: ${JSON.stringify(л.точка)}`);
  must(разностьУглов(камера().az, учебная.az) < 0.5,
       `камера смотрит в ${камера().az.toFixed(1)}°, учебный месяц в ${учебная.az.toFixed(1)}°`);
  must(разн > 10, `учебная и настоящая Луна совпали по азимуту (${разн.toFixed(1)}°) —`
                + ` проверка наводки стала бы вакуумной`);
  must(разностьУглов(камера().az, настНапр.az) > 10,
       `камера наведена на НАСТОЯЩУЮ Луну (${настНапр.az.toFixed(1)}°)`);
  must(разностьУглов(доЗапуска.az, камера().az) > 10, "камера не повернулась вовсе");
  console.log(`  до входа аз ${доЗапуска.az.toFixed(1)}° → после ${камера().az.toFixed(1)}°;`
            + ` учебный месяц аз ${учебная.az.toFixed(1)}° выс ${учебная.alt.toFixed(1)}°,`
            + ` настоящая Луна аз ${настНапр.az.toFixed(1)}° — расходятся на ${разн.toFixed(1)}°`);
}

/* ── S2: увеличение и вид при входе не трогаются ────────────────────── */
console.log('\nS2. вход не трогает ни увеличения, ни вида:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 30, 0.83);
  запустить();
  must(Math.abs(камера().zoom - 0.83) < 1e-9,
       `увеличение стало ×${камера().zoom} вместо ×0.83`);
  must(камера().mode === "horizon", `вид стал «${камера().mode}»`);
  P.опВыйти();
  поставитьКамеру(0, 30, 1.7, "map");
  запустить();
  must(Math.abs(камера().zoom - 1.7) < 1e-9, `в Карте увеличение стало ×${камера().zoom}`);
  must(камера().mode === "map", `вид переключился на «${камера().mode}»`);
  console.log(`  ×0.83 в Горизонте и ×1.7 в Карте пережили вход, вид не переключался`);
}

/* ── S3: ползунок широты камеру не двигает ──────────────────────────── */
console.log('\nS3. на всём ходе ползунка камера стоит:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  запустить();
  const после = камера();
  let сдвиг = null;
  for (const φ of [60, 23.45, 0, -30]){
    P.латПоставить(φ);
    P.rebuildFrame();
    const c = камера();
    if (разностьУглов(c.az, после.az) > 1e-9 || Math.abs(c.alt - после.alt) > 1e-9
        || Math.abs(c.zoom - после.zoom) > 1e-9) сдвиг = сдвиг || φ;
  }
  must(сдвиг === null, `на φ=${сдвиг} камера уехала сама`);
  console.log(`  аз ${после.az.toFixed(1)}° выс ${после.alt.toFixed(1)}° ×${после.zoom}`
            + ` неизменны на +60 → +23.45 → 0 → −30`);
}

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

/* ── S9: пальцем можно двигать карту, и опыт не кончается ───────────── */
console.log('\nS9. поворот и увеличение опыт не ломают:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  запустить();
  P.латПоставить(30);
  P.rebuildFrame();
  P.state.camera.azimuthNorthDeg = (камера().az + 47) % 360;
  P.state.camera.altitudeDeg = 35;
  P.setZoom(2.2);
  P.draw();
  must(P.state.latlab.active && P.state.lab.active, "опыт закрылся от поворота карты");
  must(Math.abs(P.state.latlab.latitudeDeg - 30) < 1e-9,
       `широта опыта уехала на ${P.state.latlab.latitudeDeg}`);
  must(Math.abs(камера().zoom - 2.2) < 1e-9, `увеличение не приняло ×2.2`);
  must(Math.abs(P.кадр().observerFrame.latitudeDeg - 30) < 1e-9,
       "кадр перестал строиться для широты опыта");
  console.log(`  после поворота на 47° и ×2.2 опыт жив, широта ${P.state.latlab.latitudeDeg}`);
}

/* ── S10: след переживает поворот и увеличение ──────────────────────── */
console.log('\nS10. след хранит направления, а не пиксели:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  запустить();
  P.opt.trail = true;
  P.state.display.trail.bodies.moon = true;
  for (const φ of [60, 45, 30, 15, 0]){ P.латПоставить(φ); P.draw(); }
  const было = P.trailEngine.snapshot().filter(т => т.entityId === "moon");
  const наЭкранеДо = было.map(т => {
    const в = P.кадр().xf.horizontalToCamera(т.sky, {x:0,y:0,z:0}), о = {x:0,y:0};
    P.кадр().xf.project(в, о); return о; });
  P.state.camera.azimuthNorthDeg = (камера().az + 30) % 360;
  P.setZoom(1.8);
  P.draw();
  const стало = P.trailEngine.snapshot().filter(т => т.entityId === "moon");
  must(было.length >= 5, `точек следа всего ${было.length} — проверять нечего`);
  must(стало.length === было.length,
       `после поворота точек стало ${стало.length} вместо ${было.length}`);
  let худНапр = 0, сдвиг = 0;
  for (let i = 0; i < было.length; i++){
    худНапр = Math.max(худНапр, Math.hypot(стало[i].sky.x - было[i].sky.x,
                                           стало[i].sky.y - было[i].sky.y,
                                           стало[i].sky.z - было[i].sky.z));
    must(стало[i].parameter.kind === "observer.latitude",
         `точка следа помечена параметром ${стало[i].parameter.kind}`);
    const в = P.кадр().xf.horizontalToCamera(стало[i].sky, {x:0,y:0,z:0}), о = {x:0,y:0};
    P.кадр().xf.project(в, о);
    сдвиг = Math.max(сдвиг, Math.hypot(о.x - наЭкранеДо[i].x, о.y - наЭкранеДо[i].y));
  }
  must(худНапр < 1e-12, `направления точек следа изменились на ${худНапр}`);
  must(сдвиг > 1, "экранные места точек следа не пересчитались — след прибит к пикселям");
  console.log(`  ${было.length} точек: направления те же (${худНапр}),`
            + ` экранные места переехали на ${сдвиг.toFixed(0)} px`);
}

/* ── S11: «Сначала» камерой не владеет ──────────────────────────────── */
console.log('\nS11. «Сначала» возвращает опыт, а не взгляд:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(0, 20, 1);
  запустить();
  const начальная = P.state.latlab.latitudeDeg;
  P.opt.trail = true;
  P.state.display.trail.bodies.moon = true;
  P.state.camera.azimuthNorthDeg = (камера().az + 63) % 360;
  P.state.camera.altitudeDeg = 41;
  P.setZoom(1.35);
  for (const φ of [40, 20, 0, -12]){ P.латПоставить(φ); P.draw(); }
  const точекДо = P.trailEngine.snapshot().length;
  const до = камера();
  P.опСначалаЖать();
  const после = камера();
  must(Math.abs(P.state.latlab.latitudeDeg - начальная) < 1e-9,
       `широта вернулась к ${P.state.latlab.latitudeDeg}, а начиналось с ${начальная}`);
  /* «Сначала» стирает след и тут же рисует кадр — одна точка нынешнего
     положения остаться обязана, а история опыта уйти. */
  must(точекДо >= 4 && P.trailEngine.snapshot().length <= 1,
       `след не стёрт: было ${точекДо}, стало ${P.trailEngine.snapshot().length}`);
  must(разностьУглов(до.az, после.az) < 1e-9 && Math.abs(до.alt - после.alt) < 1e-9
       && Math.abs(до.zoom - после.zoom) < 1e-9,
       `камера тронута: ${JSON.stringify(до)} → ${JSON.stringify(после)}`);
  console.log(`  широта → ${P.state.latlab.latitudeDeg.toFixed(2)}, след пуст,`
            + ` камера осталась аз ${после.az.toFixed(1)}° выс ${после.alt.toFixed(1)}° ×${после.zoom}`);
}

/* ── S12: выход оставляет камеру там, куда её привёл человек ────────── */
console.log('\nS12. выход не откатывает камеру:');
{
  поставитьНебо(УМОЛЧАНИЕ);
  поставитьКамеру(10, 20, 1);
  const доВхода = камера();
  запустить();
  P.state.camera.azimuthNorthDeg = 123;
  P.state.camera.altitudeDeg = 44;
  P.setZoom(1.6);
  const своя = камера();
  P.опВыйти();
  const после = камера();
  must(разностьУглов(после.az, своя.az) < 1e-9 && Math.abs(после.alt - своя.alt) < 1e-9
       && Math.abs(после.zoom - своя.zoom) < 1e-9,
       `камера откатилась: ${JSON.stringify(своя)} → ${JSON.stringify(после)}`);
  must(разностьУглов(после.az, доВхода.az) > 10, "камера вернулась к той, что была до входа");
  must(!P.state.latlab.active && !P.state.lab.active, "опыт не закрылся");
  console.log(`  до входа аз ${доВхода.az.toFixed(1)}°, человек привёл на`
            + ` ${своя.az.toFixed(1)}° — после выхода ${после.az.toFixed(1)}°`);
}

/* ── S13: место у нижнего края неба просят, а не берут ──────────────── */
console.log('\nS13. запросы места складываются наибольшим, а не суммой:');
{
  const док = 100;
  const своё = P.нижняяПолосаCss(док);
  must(своё === док + P.ЗАПАС_ПОДПИСИ_PX,
       `без запросов полоса ${своё}, а ожидалась ось времени плюс запас подписи`);
  /* Числа здесь — свои, стендовые: проверяется сложение запросов, а не
     нынешний размер серпа (он может меняться, договор — нет). */
  P.запросНеба("проба-1", { bottomBandPx: 150, edgeClearancePx: 34 });
  must(P.нижняяПолосаCss(док) === 184, `один запрос дал ${P.нижняяПолосаCss(док)} вместо 184`);
  P.запросНеба("проба-2", { bottomBandPx: 200, edgeClearancePx: 10 });
  must(P.нижняяПолосаCss(док) === 224,
       `два запроса дали ${P.нижняяПолосаCss(док)}: полосы у одного края,`
       + ` и складывать их нельзя — берётся наибольшее`);
  P.запросНеба("проба-2", { bottomBandPx: 200, edgeClearancePx: 0 });
  must(P.нижняяПолосаCss(док) === 224,
       "запас меньше подписного отменил общий запас подписи");
  P.снятьЗапросНеба("проба-2");
  must(P.нижняяПолосаCss(док) === 184, "снятие чужого запроса не вернуло полосу");
  P.снятьЗапросНеба("проба-1");
  must(P.нижняяПолосаCss(док) === своё, "после снятия всех запросов полоса не вернулась");
  must(P.снятьЗапросНеба("проба-1") === false, "повторное снятие не должно ничего трогать");
  console.log(`  без запросов ${своё}; 150+34 → 184; плюс 200+24 → 224; после снятия ${своё}`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nобычное небо внутри опыта: все договоры соблюдены');
if (провалов) process.exit(1);
