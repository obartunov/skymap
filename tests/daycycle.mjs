/* ── Сутки: светлая часть, тёмная часть и полярные случаи ─────────────
 *
 * Одна дверь на всё дерево. Своей астрономии у неё нет: порог восхода,
 * пересечения и граница местных суток — существующие. Здесь сторожится
 * СМЫСЛ: что считается днём, что ночью и что происходит там, где восхода
 * не бывает вовсе.
 *
 * Числа нарочно не «красивые». В равноденствие день выходит длиннее
 * двенадцати часов — это договор восхода (рефракция и радиус диска
 * внутри SUN_RISE_ALT_DEG), и подгонять его нельзя: стенд требует
 * ИМЕННО такого поведения.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){return false} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return {x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "none", visibility: "hidden", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,сутки,createEarthObserver,setInputViewport,rebuildFrame,
        SUN_RISE_ALT_DEG,evalValue,сНаблюдателем,путиОписания,местнаяПолночь};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });

const наб = (φ, λ = 37.6167) => P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: λ });
const день = (м, д, год = 2026) => new Date(Date.UTC(год, м, д, 12, 0));
const часы = (с) => (с/3600).toFixed(2);
const высота = (t, о) => P.сНаблюдателем(о, () =>
  P.evalValue({ op: "altitude", target: { kind: "body", name: "sun" } }, +t));

/* ── S1: равноденствие — почти поровну, но не ровно ─────────────────── */
console.log('S1. равноденствие: день и ночь почти равны:');
{
  const с = P.сутки(наб(55.8333), день(2, 20));
  must(с.kind === "normal", `род суток ${с.kind}`);
  must(Math.abs(с.daylightSeconds/3600 - 12) < 0.35,
       `день ${часы(с.daylightSeconds)} ч — это не «почти двенадцать»`);
  must(с.daylightSeconds/3600 > 12,
       `день ${часы(с.daylightSeconds)} ч не длиннее двенадцати — договор восхода потерян`);
  must(Math.abs(с.daylightSeconds + с.nightSeconds - 86400) < 1e-6,
       "день и ночь не складываются в сутки");
  console.log(`  φ=55.8, 20 марта: день ${часы(с.daylightSeconds)} ч, ночь`
            + ` ${часы(с.nightSeconds)} ч (не ровно 12 — воздух и диск Солнца)`);
}

/* ── S2, S3: лето против зимы и зеркало полушарий ───────────────────── */
console.log('\nS2, S3. лето против зимы, север против юга:');
{
  const сЛето = P.сутки(наб(55.8333), день(5, 21));
  const сЗима = P.сутки(наб(55.8333), день(11, 21));
  const юЛето = P.сутки(наб(-33), день(5, 21));
  const юЗима = P.сутки(наб(-33), день(11, 21));
  must(сЛето.daylightSeconds > сЗима.daylightSeconds + 6*3600,
       `север: июнь ${часы(сЛето.daylightSeconds)} против декабря ${часы(сЗима.daylightSeconds)}`);
  must(юЗима.daylightSeconds > юЛето.daylightSeconds + 3*3600,
       `юг: декабрь ${часы(юЗима.daylightSeconds)} не длиннее июня ${часы(юЛето.daylightSeconds)}`
     + " — «июнь = лето» зашито в дерево");
  console.log(`  φ=+55.8: июнь ${часы(сЛето.daylightSeconds)} ч, декабрь ${часы(сЗима.daylightSeconds)} ч`);
  console.log(`  φ=−33  : июнь ${часы(юЛето.daylightSeconds)} ч, декабрь ${часы(юЗима.daylightSeconds)} ч`);
}

/* ── S4, S5, S6: солнцестояние стоит, равноденствие бежит ───────────── */
console.log('\nS4, S5, S6. «Солнце остановилось» — числом:');
{
  const дл = (м, д) => P.сутки(наб(55.8333), день(м, д)).daylightSeconds/3600;
  const полдень = (м, д) => { const о = наб(55.8333);
    const п = P.местнаяПолночь(о, день(м, д));
    let лучш = -90;
    for (let ч = 8; ч <= 16; ч += 0.25) лучш = Math.max(лучш, высота(new Date(п + ч*3600e3), о));
    return лучш; };
  const размах = (а) => Math.max(...а) - Math.min(...а);
  const сС = размах([-6,-3,0,3,6].map(k => полдень(5, 21+k)));
  const сР = размах([-6,-3,0,3,6].map(k => полдень(2, 20+k)));
  const дС = размах([-6,-3,0,3,6].map(k => дл(5, 21+k)));
  const дР = размах([-6,-3,0,3,6].map(k => дл(2, 20+k)));
  must(сС < сР/5, `полуденная высота: у солнцестояния ${сС.toFixed(2)}°, у равноденствия ${сР.toFixed(2)}°`);
  must(дС < дР/5, `длина дня: у солнцестояния ${дС.toFixed(2)} ч, у равноденствия ${дР.toFixed(2)} ч`);
  console.log(`  ±6 суток: полуденная высота ${сС.toFixed(2)}° против ${сР.toFixed(2)}°;`
            + ` длина дня ${дС.toFixed(2)} ч против ${дР.toFixed(2)} ч`);
}

/* ── S7, S8: полярные сутки — результат, а не пропуск данных ────────── */
console.log('\nS7, S8. полярный день и полярная ночь:');
{
  const пд = P.сутки(наб(70), день(5, 21));
  const пн = P.сутки(наб(70), день(11, 21));
  must(пд.kind === "polar-day", `21 июня на φ=70 род суток ${пд.kind}`);
  must(пд.sunrise === null && пд.sunset === null, "в полярный день выдуманы восход и заход");
  must(пд.daylightSeconds === 86400 && пд.nightSeconds === 0,
       `полярный день: светлого ${часы(пд.daylightSeconds)} ч, тёмного ${часы(пд.nightSeconds)} ч`);
  must(пн.kind === "polar-night", `21 декабря на φ=70 род суток ${пн.kind}`);
  must(пн.sunrise === null && пн.sunset === null, "в полярную ночь выдуманы восход и заход");
  must(пн.daylightSeconds === 0 && пн.nightSeconds === 86400,
       `полярная ночь: светлого ${часы(пн.daylightSeconds)} ч`);
  /* Та же геометрия подтверждает классификацию: суточная дорога целиком
     над горизонтом или целиком под ним. */
  const дорога = (о, дата) => {
    const п = P.путиОписания("sun.day", { observer: о, instant: дата })[0].trace.samples
      .map(в => в.position.altitude);
    return { мин: Math.min(...п), макс: Math.max(...п), n: п.length };
  };
  const дл = дорога(наб(70), день(5, 21)), дн = дорога(наб(70), день(11, 21));
  must(дл.мин > 0, `полярный день: дорога опускается до ${дл.мин.toFixed(1)}°`);
  must(дн.макс < 0, `полярная ночь: дорога поднимается до ${дн.макс.toFixed(1)}°`);
  console.log(`  φ=70, 21 июня: сутки целиком светлые, дорога ${дл.мин.toFixed(1)}…${дл.макс.toFixed(1)}°`);
  console.log(`  φ=70, 21 декабря: сутки целиком тёмные, дорога ${дн.мин.toFixed(1)}…${дн.макс.toFixed(1)}°`);
}

/* ── S9: длина дня меряется ТЕМ ЖЕ порогом, что и восход ───────────── */
console.log('\nS9. второй конвенции восхода в дереве нет:');
{
  const о = наб(55.8333);
  const с = P.сутки(о, день(2, 20));
  const вВосход = высота(с.sunrise, о), вЗаход = высота(с.sunset, о);
  must(Math.abs(вВосход - P.SUN_RISE_ALT_DEG) < 0.02,
       `в миг восхода Солнце на ${вВосход.toFixed(3)}°, а порог ${P.SUN_RISE_ALT_DEG}`);
  must(Math.abs(вЗаход - P.SUN_RISE_ALT_DEG) < 0.02,
       `в миг захода Солнце на ${вЗаход.toFixed(3)}°`);
  console.log(`  восход и заход берутся ровно на ${P.SUN_RISE_ALT_DEG}°`
            + ` (замерено ${вВосход.toFixed(3)}° и ${вЗаход.toFixed(3)}°)`);
}

/* ── S10: сутки принадлежат МЕСТНОМУ дню, а не Гринвичу ────────────── */
console.log('\nS10. сутки местные:');
{
  const запад = P.сутки(наб(55.8333, -120), день(5, 21));
  const восток = P.сутки(наб(55.8333, 120), день(5, 21));
  must(Math.abs(запад.daylightSeconds - восток.daylightSeconds) < 300,
       `на одной широте долгота изменила длину дня на`
     + ` ${Math.abs(запад.daylightSeconds - восток.daylightSeconds)/60} мин`);
  must(Math.abs(запад.dayStartMs - восток.dayStartMs) > 10*3600e3,
       "местная полночь на разных долготах совпала — сутки считаются по Гринвичу");
  console.log(`  λ=−120 и λ=+120: день ${часы(запад.daylightSeconds)} и`
            + ` ${часы(восток.daylightSeconds)} ч, полуночи расходятся на`
            + ` ${((восток.dayStartMs - запад.dayStartMs)/3600e3).toFixed(1)} ч`);
}

/* ── D7: полярный случай различается ПОРОГОМ, а не нулём ───────────── */
console.log('\nD7. на границе полярной ночи решает порог восхода, а не нуль:');
{
  /* Замером найден день, где Солнце поднимается ВЫШЕ порога восхода, но
     НИЖЕ истинного нуля: φ=66.6, 21 декабря 2026 — наибольшая высота
     −0.036°. По договору восхода это обычные сутки с коротким днём; по
     нулю их сочли бы полярной ночью. Проба стоит именно здесь: на
     φ=70 в июне и декабре оба правила согласны, и там она была бы
     вакуумной (проверено красной пробой — подмена порога нулём стенд не
     роняла). */
  const о = наб(66.6, 0);
  const дата = день(11, 21);
  const пн = +P.местнаяПолночь(о, дата);
  let макс = -99;
  for (let ч = 0; ч < 24; ч += 0.25) макс = Math.max(макс, высота(пн + ч*3600e3, о));
  must(макс > P.SUN_RISE_ALT_DEG && макс < 0,
       `проба вакуумна: наибольшая высота ${макс.toFixed(4)}° вне полосы`
     + ` (${P.SUN_RISE_ALT_DEG}…0°)`);
  const с = P.сутки(о, дата);
  must(с.kind === "normal", `род суток «${с.kind}», а Солнце над порогом восхода поднимается`);
  must(с.sunrise && с.sunset, "восход и заход не найдены, хотя порог пересечён");
  must(с.daylightSeconds > 0 && с.daylightSeconds < 4*3600,
       `светлого ${часы(с.daylightSeconds)} ч — не похоже на короткий день у полярного круга`);
  console.log(`  φ=66.6, 21 декабря: наибольшая высота ${макс.toFixed(4)}° —`
            + ` выше порога, но ниже нуля; сутки «${с.kind}», светлого`
            + ` ${часы(с.daylightSeconds)} ч`);
}

/* ── D6: одно СОБЫТИЕ, но разные системы координат ─────────────────── */
console.log('\nD6. сутки и дуга — одно событие; экран сверяется отдельно:');
{
  const о = наб(55.809, 39.007);
  const дата = new Date(Date.UTC(2030, 7, 24, 12, 0));
  const с = P.сутки(о, дата);
  const выборки = P.путиОписания("sun.day", { observer: о, instant: дата })[0].trace.samples;
  const начало = +выборки[0].parameter, конец = +выборки[выборки.length-1].parameter;
  /* СМЫСЛ: мгновения совпадают. Это и есть договор — у восхода один
     хозяин, и дуга кончается там же, где кончается светлый день. */
  must(Math.abs(начало - +с.sunrise)/1000 < 1,
       `начало дуги ${new Date(начало).toISOString()} против восхода`
     + ` ${с.sunrise.toISOString()}`);
  must(Math.abs(конец - +с.sunset)/1000 < 1,
       `конец дуги против захода: ${(Math.abs(конец - +с.sunset)/1000).toFixed(2)} с`);
  /* КООРДИНАТЫ: истинная высота центра в этот миг НИЖЕ нуля — ровно на
     порог. Это не зазор и не дефект: порог восхода и есть событие по
     ИСТИННОЙ высоте центра, в котором уже учтены рефракция и радиус
     диска. Требовать, чтобы траектория центра при этом лежала на линии
     истинного горизонта, значило бы завести вторую поправку ради
     красивой картинки — и следующий, увидев щель между кружком Солнца и
     концом дуги, добавил бы третью. Показ (рефракция, диск) живёт своим
     уровнем и сверяется своими проверками. */
  const вН = выборки[0].position.altitude, вК = выборки[выборки.length-1].position.altitude;
  must(Math.abs(вН - P.SUN_RISE_ALT_DEG) < 0.01 && Math.abs(вК - P.SUN_RISE_ALT_DEG) < 0.01,
       `концы дуги на ${вН.toFixed(3)}° и ${вК.toFixed(3)}°, а порог ${P.SUN_RISE_ALT_DEG}°`);
  must(вН < 0, "истинная высота центра в миг восхода не ниже нуля — договор порога потерян");
  console.log(`  событие одно (расхождение ${(Math.abs(начало - +с.sunrise)/1000).toFixed(3)} с),`
            + ` истинная высота центра ${вН.toFixed(4)}° — ниже нуля, и это верно`);
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nсутки: все договоры соблюдены');
if (провалов) process.exit(1);
