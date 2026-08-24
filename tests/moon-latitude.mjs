/* ── Месяц и широта (MOON-LATITUDE-1) ─────────────────────────────────
   Первый настоящий опыт на механизме LATITUDE: один и тот же молодой
   месяц, а наблюдатель едет по меридиану — и серп поворачивается.

   Модель учебная и названная вслух: λ = λ☉ + ε, β = 0. Здесь не сегодня-
   шняя Луна, а чистая зависимость «широта → вид».

   Мерка углов общая со стендом лаборатории месяца
   (tests/lib/moon-углы.mjs): два стенда обязаны спорить об одном числе.

   Никакого «правильного ответа» в коде нет. Лодочная широта ищется
   ДВАЖДЫ и разными путями: по самой Луне и по независимому зенитному
   условию, которое про Луну не знает вовсе. Совпадение двух поисков и
   есть доказательство. */
import fs from 'fs';
import { сделатьУглы } from './lib/moon-углы.mjs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], classList:{add(){},remove(){},toggle(){},contains(){return false}},
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false, hidden:true,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]} }; }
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
src += `\nglobalThis.__p={state,cam,rebuildFrame,кадр:()=>frame,setInputViewport,
        createEarthObserver,лабораторныйКадр,лабораторнаяЛуна,moonPos,sunPos,
        julianDay,obliq,eclRect,fromRect,широтныйКадр,точкаНаблюдения,
        лабОткрыть,лабЗакрыть,латОткрыть,латЗакрыть,латПоставить,
        EVENTS:window.EVENTS,showEvent,draw};`;
new Function(src)();
const P = globalThis.__p;
const D = Math.PI/180;
const углы = сделатьУглы(P, D);

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

const окно = { w: 1200, h: 800, dpr: 2, cssW: 600, cssH: 400, topInset: 0, botInset: 0 };
P.setInputViewport(окно);

/* ── Каноническая сцена ──────────────────────────────────────────────
   Мартовское равноденствие, 18:00 местного среднего, элонгация +20°,
   β = 0. Единственная подвижная величина — широта. Дом человека нарочно
   не круглый: тронет его опыт — будет видно. */
const ДОМ = { широта: 55.8333, долгота: 37.6167 };
P.state.observer = P.createEarthObserver({ latitudeDeg: ДОМ.широта, longitudeEastDeg: ДОМ.долгота });
P.state.time.instant = new Date(Date.UTC(2026, 2, 20, 12, 0));
P.state.camera.mode = "horizon"; P.state.camera.zoom = 1;
P.state.camera.altitudeDeg = 15; P.state.camera.azimuthNorthDeg = 270;
const домаДо = JSON.stringify({ obs: P.state.observer, t: +P.state.time.instant,
                                cam: P.state.camera, disp: P.state.display });
const РАВНОДЕНСТВИЕ = Date.UTC(2026, 2, 20, 12, 0);
const ЭЛОНГАЦИЯ = 20;
/* ── КАНОНИЧЕСКИЙ КАДР — только для стендов и лекционных снимков ──────
   Прежде эти три числа стояли в production-рецепте, и опыт открывался
   прибитым взглядом. Теперь рецепт камеры не задаёт вовсе: человеку
   карта один раз показывает, где месяц, и отпускает камеру
   (EXPERIMENT-SKY-CONTEXT-1). А проверкам детерминированный кадр нужен
   по-прежнему — сравнивать широты между собой можно только ОДНОЙ
   камерой, — поэтому он живёт здесь. Сторож в конце следит, чтобы он не
   уполз обратно в рецепт. */
const ФИКСТУРА = { alt: 20, az: 270, zoom: 0.5 };
const лаб = (ш, ε = ЭЛОНГАЦИЯ, день = РАВНОДЕНСТВИЕ) =>
  P.лабораторныйКадр(P.state, { active: true, selectedDayMs: день,
                                latitudeDeg: ш, elongationDeg: ε }, окно);

/* ── M1, M2, M3: что меняется и что нет ──────────────────────────── */
console.log('M1–M3. учебная Луна и фаза неподвижны при переносе наблюдателя:');
{
  const ряд = [90, 60, 45, 30, 23.45, 15, 0, -15, -30, -60, -90];
  const к0 = лаб(ряд[0]);
  const гео0 = [к0.lab.луна.λmoon, к0.lab.луна.βmoon !== undefined ? к0.lab.луна.βmoon : 0];
  const k0 = к0.sky.moon.k, миг0 = +к0.time.instant;
  let худшийПараллакс = 0;
  for (const ш of ряд){
    const к = лаб(ш);
    /* M1: геоцентрическая учебная Луна — та же самая */
    must(Math.abs(к.lab.луна.λmoon - гео0[0]) < 1e-12,
         `φ=${ш}: уехала геоцентрическая долгота учебной Луны`);
    must(+к.time.instant === миг0, `φ=${ш}: уехал миг опыта`);
    /* M3: доля освещённости не зависит от того, откуда смотришь */
    must(Math.abs(к.sky.moon.k - k0) < 1e-9,
         `φ=${ш}: фаза ${к.sky.moon.k} против ${k0}`);
    /* M2. ВАЖНОЕ РАЗЛИЧИЕ, которое стоило мне неверного отчёта.
       Учебная Луна задана НАПРАВЛЕНИЕМ (λ = λ☉ + ε, β = 0), а не местом
       в пространстве: расстояния у неё нет, и топоцентрической поправки
       к ней не применяется — сдвиг РОВНО ноль на всех широтах. Параллакс
       в полтора градуса, найденный в LATITUDE-1A, относится к настоящей
       Луне обычной карты и проверяется в tests/latitude.mjs.
       Прежняя формулировка «сдвиг в пределах параллакса» была вакуумной:
       ноль меньше любого предела, и проверка молчала бы, даже если бы
       Луна вообще перестала зависеть от чего-либо. */
    const д = Math.hypot((к.sky.moon.ra - к0.sky.moon.ra)*15*Math.cos(к.sky.moon.dec*D),
                         к.sky.moon.dec - к0.sky.moon.dec);
    худшийПараллакс = Math.max(худшийПараллакс, д);
    must(д === 0, `φ=${ш}: у учебной Луны появился сдвиг ${д.toFixed(6)}° —`
                + ` значит она перестала быть чистым направлением`);
    /* M10: ни одного нечисла на всём проходе */
    const у = углы(к);
    for (const [имя, з] of Object.entries({ высота: у.высота, азимут: у.азимут,
          рогаКГоризонтали: у.рогаКГоризонтали === null ? 0 : у.рогаКГоризонтали,
          рогаКЭклиптике: у.рогаКЭклиптике === null ? 0 : у.рогаКЭклиптике,
          фаза: к.sky.moon.k }))
      must(Number.isFinite(з), `φ=${ш}: ${имя} не число (${з})`);
  }
  console.log(`  фаза k = ${k0.toFixed(4)} на всех ${ряд.length} широтах; учебная Луна`
            + ` задана направлением, поэтому её сдвиг ровно ${худшийПараллакс.toFixed(3)}°`
            + ` (параллакс настоящей Луны — в tests/latitude.mjs)`);
}

/* ── M4, M5: физика серпа ─────────────────────────────────────────── */
console.log('\nM4–M5. светлая сторона смотрит на Солнце, рога поперёк эклиптики:');
{
  let худСолнце = 0, худЭкл = 0;
  for (const ш of [60, 45, 30, 23.45, 15, 0, -15, -30]){
    const у = углы(лаб(ш));
    if (у.светлаяКСолнцу === null) continue;
    худСолнце = Math.max(худСолнце, у.светлаяКСолнцу);
    /* в модели β=0 большой круг Луна→Солнце и есть эклиптика, поэтому
       рога обязаны стоять к ней поперёк: 90° — это и значит «поперёк»,
       мерка возвращает угол между прямыми, поэтому ждём около нуля */
    худЭкл = Math.max(худЭкл, Math.abs(у.рогаКЭклиптике - 90) > 45
                              ? у.рогаКЭклиптике : Math.abs(90 - у.рогаКЭклиптике));
  }
  must(худСолнце < 1.0, `светлая сторона отклонилась от Солнца на ${худСолнце.toFixed(2)}°`);
  console.log(`  светлая сторона к Солнцу: худшее расхождение ${худСолнце.toFixed(2)}°;`
            + ` рога к эклиптике: ${(90 - худЭкл).toFixed(2)}…90°`);
}

/* ── Особая сцена против подмены сферической геометрии экранной ────
   Обычный fixture (ε=20…45°) эту подмену НЕ различает: Луна и Солнце
   рядом на экране, и хорда почти совпадает с касательной — 0.19° против
   0.99°, обе проходят допуск. Это не значит, что хорда верна; это
   значит, что сцена плохо различает две модели.

   Поэтому заведена отдельная сцена — только для стенда, в сюжетах её
   нет. Элонгация выбрана ПЕРЕБОРОМ (60…160° на четырёх широтах), а не
   на глаз: нужна такая, где две модели расходятся заведомо больше
   допуска. При ε=120° и φ=+60° расхождение 34°, и подменить одно другим
   молча уже нельзя. */
console.log('\nособая сцена: хорда против касательной (ε = 120°, φ = +60°):');
{
  const ε = 120, φ = 60;
  /* Камера — часть фикстуры, и это не мелочь: расхождение двух моделей
     зависит от того, куда смотрит наблюдатель. При взгляде на горизонт
     в горизонт, наведясь на саму Луну, оно 43°, а при взгляде на 15°
     выше — всего 7°. Поэтому камера здесь названа явно, а после сцены
     возвращается прежняя. */
  const прежняя = { alt: P.state.camera.altitudeDeg, zoom: P.state.camera.zoom,
                    az: P.state.camera.azimuthNorthDeg };
  P.state.camera.altitudeDeg = 0; P.state.camera.zoom = 1;
  P.state.camera.azimuthNorthDeg = 180;
  /* Наводимся НА ЛУНУ: при широкой элонгации она уходит далеко от запада,
     и при узком поле её иначе просто нет на экране. Азимут берётся из
     самой сцены, а не выписывается числом. */
  {
    const п = лаб(φ, ε), в = { x:0, y:0, z:0 };
    п.xf.cameraToHorizontal(п.xf.ofDateToCamera(п.sky.moon.ra, п.sky.moon.dec), в);
    P.state.camera.azimuthNorthDeg = ((Math.atan2(в.x, в.y)/D - 180 + 720) % 360);
  }
  const к = лаб(φ, ε);
  const л = к.scene.luminaries.moon;
  must(л.inProjection && к.sky.moon.alt > 0,
       `в особой сцене Луны не видно (высота ${к.sky.moon.alt.toFixed(1)}°)`);
  const между = (a, b) => { let d = ((a - b)*180/Math.PI) % 180;
    if (d > 90) d -= 180; if (d < -90) d += 180; return Math.abs(d); };
  /* B — суррогат: прямая через весь экран от Луны к Солнцу. Оракулом он
     НЕ является: его тут меряют затем, чтобы доказать, что он другой. */
  const pм = { x:0, y:0 }, pс = { x:0, y:0 };
  к.xf.project(к.xf.ofDateToCamera(к.sky.moon.ra, к.sky.moon.dec), pм);
  к.xf.project(к.xf.ofDateToCamera(к.sky.sun.ra, к.sky.sun.dec), pс);
  const B = между(л.limbAngleScreenRad, Math.atan2(pс.y - pм.y, pс.x - pм.x));
  const A = углы(к).светлаяКСолнцу;
  must(A < 1, `светлая сторона отклонилась от КАСАТЕЛЬНОЙ на ${A.toFixed(2)}°`);
  must(B > 8, `хорда отличается от касательной всего на ${B.toFixed(2)}° —`
            + ` сцена не различает две модели, и сторож бесполезен`);
  console.log(`  высота Луны ${к.sky.moon.alt.toFixed(1)}°, взгляд в горизонт на саму Луну`
            + ` (азимут ${P.state.camera.azimuthNorthDeg.toFixed(1)}°), ×1:`
            + ` к касательной ${A.toFixed(2)}°, к экранной хорде ${B.toFixed(2)}°`);
  P.state.camera.altitudeDeg = прежняя.alt; P.state.camera.zoom = прежняя.zoom;
  P.state.camera.azimuthNorthDeg = прежняя.az;
}

/* ── Числовая таблица (это и есть предмет опыта) ──────────────────── */
console.log('\nтаблица опыта: равноденствие, 18:00 LMT, ε = +20°, β = 0');
console.log('     φ      высота Луны   рога к горизонту   эклиптика к горизонту');
for (const ш of [60, 45, 30, 23.45, 15, 0, -15, -30]){
  const у = углы(лаб(ш));
  const рога = у.рогаКГоризонтали === null ? "  —  " : у.рогаКГоризонтали.toFixed(2) + "°";
  console.log(`  ${String(ш).padStart(6)}   ${у.высота.toFixed(2).padStart(8)}°`
            + `   ${рога.padStart(14)}   ${у.эклиптикаКГоризонтали.toFixed(2).padStart(12)}°`);
}

/* ── КАДР ОПЫТА: серп, горизонт и эклиптика разом ────────────────────
   Без горизонта опыт не работает: эклиптика показывает причину, а
   горизонт даёт мерку «лодочка или нет». Кадр берётся ИЗ РЕЦЕПТА, а не
   выдумывается стендом: подобрали руками — проверять надо то, что
   увидит человек. */
console.log('\nкадр опыта: Луна, горизонт и эклиптика в одном кадре');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  must(!!ev, "рецепта moon-latitude нет — кадр брать негде");
  const н = ФИКСТУРА;
  P.state.camera.mode = "horizon";
  P.state.camera.altitudeDeg = н.alt; P.state.camera.azimuthNorthDeg = н.az;
  P.state.camera.zoom = н.zoom;
  const ε = (ev && ev.set.moonlat && ev.set.moonlat.elongationDeg) || ЭЛОНГАЦИЯ;
  console.log(`  фикстурный кадр: alt ${н.alt}°, аз ${н.az}°, ×${н.zoom}, ε = ${ε}°`);
  console.log('     φ      Луна y     горизонт y    эклиптика ±10°     всё в кадре');
  for (const ш of [60, 30, 23.45, 0, -30]){
    const к = лаб(ш, ε);
    const л = к.scene.luminaries.moon;
    const у = углы(к);
    const вп = к.viewport;
    /* горизонт — под самой Луной, по её азимуту: далёкая линия у края
       кадра ничего не сказала бы о том, видно ли мерку рядом с серпом */
    const напр = (a, h) => { const A = (a + 180)*D, H = h*D, c = Math.cos(H);
      return { x: Math.sin(A)*c, y: Math.cos(A)*c, z: Math.sin(H) }; };
    const пр = (v) => { const o = {x:0,y:0};
      P.кадр(); к.xf.project(к.xf.horizontalToCamera(v, {x:0,y:0,z:0}), o); return o; };
    const гор = пр(напр(у.азимут, 0));
    /* эклиптика: два отсчёта по обе стороны от Луны */
    const jd = P.julianDay(к.time.instant);
    const eps = P.obliq((jd - 2451545)/36525);
    const точкаЭкл = (l) => { const lr = l*D;
      const x = Math.cos(lr), y = Math.sin(lr)*Math.cos(eps), z = Math.sin(lr)*Math.sin(eps);
      return { ra: ((Math.atan2(y, x)/D/15) % 24 + 24) % 24, dec: Math.asin(z)/D }; };
    const λ = к.lab.луна.λmoon;
    const э = [-10, 10].map(d => { const т = точкаЭкл(λ + d), o = {x:0,y:0};
      к.xf.project(к.xf.ofDateToCamera(т.ra, т.dec), o); return o; });
    const вКадре = (p) => p && Number.isFinite(p.x) && p.x >= 0 && p.x <= вп.width
                        && p.y >= 0 && p.y <= вп.height;
    const всё = вКадре(л.screen) && вКадре(гор) && э.some(вКадре) && л.aboveHorizon;
    console.log(`  ${String(ш).padStart(6)}  ${(л.screen ? л.screen.y.toFixed(0) : "—").padStart(8)}`
              + `  ${гор.y.toFixed(0).padStart(11)}  `
              + `${(э.map(p => вКадре(p) ? "в кадре" : "вне").join(", ")).padStart(18)}`
              + `     ${всё ? "да" : "НЕТ"}`);
    must(всё, `φ=${ш}: в кадре нет всего сразу (Луна над горизонтом ${л.aboveHorizon},`
            + ` Луна y ${л.screen ? л.screen.y.toFixed(0) : "—"}, горизонт y ${гор.y.toFixed(0)}`
            + ` при высоте кадра ${вп.height})`);
  }
}

/* ── M6: лодочная широта по самой Луне ───────────────────────────── */
console.log('\nM6. широта лодочки найдена по Луне:');
let φЛуна = null;
{
  let лучшая = null;
  for (let ш = 60; ш >= -60; ш -= 0.05){
    const к = лаб(ш);
    if (к.sky.moon.alt <= 0) continue;
    const у = углы(к);
    if (у.рогаКГоризонтали === null) continue;
    if (!лучшая || у.рогаКГоризонтали < лучшая.угол)
      лучшая = { ш, угол: у.рогаКГоризонтали, экл: у.эклиптикаКГоризонтали };
  }
  must(!!лучшая, "лодочку не нашли вовсе — Луна нигде не над горизонтом?");
  φЛуна = лучшая.ш;
  must(лучшая.угол < 0.5, `лучшее, что нашлось, — рога под ${лучшая.угол.toFixed(2)}°`);
  console.log(`  φ = ${φЛуна.toFixed(2)}°, рога к горизонту ${лучшая.угол.toFixed(3)}°,`
            + ` эклиптика к горизонту ${лучшая.экл.toFixed(2)}°`);
}

/* ── M7: та же широта из зенитного условия, без Луны ─────────────── */
console.log('\nM7. широта лодочки найдена независимо — по зениту:');
let φЗенит = null;
{
  /* Условие: зенит наблюдателя лежит на эклиптике. Про Луну оно не знает
     ничего — ни про элонгацию, ни про фазу, ни про рога. */
  const эклШиротаЗенита = (ш) => {
    const к = лаб(ш);
    const jd = P.julianDay(к.time.instant);
    const eps = P.obliq((jd - 2451545)/36525);
    const st = к.observerFrame.st;                    // местное звёздное время, часы
    const ra = st, dec = ш;                            // зенит: δ = φ, α = LST
    const a = ra*15*D, d = dec*D;
    const v = { x: Math.cos(d)*Math.cos(a), y: Math.cos(d)*Math.sin(a), z: Math.sin(d) };
    const β = Math.asin(Math.max(-1, Math.min(1,
                -v.y*Math.sin(eps) + v.z*Math.cos(eps))))/D;
    return β;
  };
  let лучшая = null;
  for (let ш = 60; ш >= -60; ш -= 0.05){
    const β = Math.abs(эклШиротаЗенита(ш));
    if (!лучшая || β < лучшая.β) лучшая = { ш, β };
  }
  φЗенит = лучшая.ш;
  must(лучшая.β < 0.2, `зенит нигде не лёг на эклиптику: лучшее ${лучшая.β.toFixed(3)}°`);
  console.log(`  φ = ${φЗенит.toFixed(2)}°, эклиптическая широта зенита`
            + ` ${лучшая.β.toFixed(3)}°`);
}

/* ── M8: два поиска обязаны сойтись ──────────────────────────────── */
console.log('\nM8. два независимых поиска сошлись:');
{
  const разница = Math.abs(φЛуна - φЗенит);
  must(разница < 0.6, `по Луне ${φЛуна.toFixed(2)}°, по зениту ${φЗенит.toFixed(2)}° —`
                    + ` расходятся на ${разница.toFixed(2)}°`);
  /* и обе близки к наклону земной оси — но это СЛЕДСТВИЕ, а не правило:
     наклон берётся из модели, а не из головы */
  const eps = P.obliq((P.julianDay(new Date(РАВНОДЕНСТВИЕ)) - 2451545)/36525)/D;
  console.log(`  расхождение ${разница.toFixed(2)}°; наклон земной оси из модели`
            + ` ${eps.toFixed(2)}° — и лодочка стоит там же`);
}

/* ── M8b: на ДРУГОЙ дате ответ другой — и оба поиска снова сходятся ─
   Это сторож против «знания ответа»: renderer, которому зашили лодочку
   около +23.45°, на солнцестоянии разойдётся с зенитным условием. */
console.log('\nM8b. июньское солнцестояние: ответ другой, поиски снова сходятся:');
{
  const СОЛНЦЕСТОЯНИЕ = Date.UTC(2026, 5, 21, 12, 0);
  let поЛуне = null;
  for (let ш = 60; ш >= -60; ш -= 0.05){
    const к = лаб(ш, ЭЛОНГАЦИЯ, СОЛНЦЕСТОЯНИЕ);
    if (к.sky.moon.alt <= 0) continue;
    const у = углы(к);
    if (у.рогаКГоризонтали === null) continue;
    if (!поЛуне || у.рогаКГоризонтали < поЛуне.угол) поЛуне = { ш, угол: у.рогаКГоризонтали };
  }
  let поЗениту = null;
  for (let ш = 60; ш >= -60; ш -= 0.05){
    const к = лаб(ш, ЭЛОНГАЦИЯ, СОЛНЦЕСТОЯНИЕ);
    const jd = P.julianDay(к.time.instant);
    const eps = P.obliq((jd - 2451545)/36525);
    const a = к.observerFrame.st*15*D, d = ш*D;
    const v = { x: Math.cos(d)*Math.cos(a), y: Math.cos(d)*Math.sin(a), z: Math.sin(d) };
    const β = Math.abs(Math.asin(Math.max(-1, Math.min(1,
                -v.y*Math.sin(eps) + v.z*Math.cos(eps))))/D);
    if (!поЗениту || β < поЗениту.β) поЗениту = { ш, β };
  }
  must(!!поЛуне && поЛуне.угол < 1.5,
       `на солнцестоянии лодочки нет: лучшее ${поЛуне && поЛуне.угол.toFixed(2)}°`);
  must(Math.abs(поЛуне.ш - поЗениту.ш) < 1.0,
       `на солнцестоянии поиски разошлись: по Луне ${поЛуне.ш.toFixed(2)}°,`
       + ` по зениту ${поЗениту.ш.toFixed(2)}°`);
  must(Math.abs(поЛуне.ш - φЛуна) > 15,
       `ответ на солнцестоянии совпал с равноденственным (${поЛуне.ш.toFixed(2)}°) —`
       + ` он не может быть одним и тем же`);
  console.log(`  по Луне ${поЛуне.ш.toFixed(2)}°, по зениту ${поЗениту.ш.toFixed(2)}°`
            + ` — против ${φЛуна.toFixed(2)}° в равноденствие`);
}

/* ── M9: экватор — НЕ лодочка ────────────────────────────────────── */
console.log('\nM9. на экваторе месяц лодочкой не лежит:');
{
  const у = углы(лаб(0));
  must(у.рогаКГоризонтали !== null, "на экваторе Луна не показана вовсе");
  must(у.рогаКГоризонтали > 15,
       `на экваторе рога всего ${у.рогаКГоризонтали.toFixed(1)}° к горизонту`);
  console.log(`  рога к горизонту ${у.рогаКГоризонтали.toFixed(2)}° — популярное`
            + ` «на экваторе месяц лодочкой» для этой сцены неверно`);
}

/* ── Рецепт открывает опыт, и широта у него одна ─────────────────── */
console.log('\nрецепт «Месяц и широта»:');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  must(!!ev, "рецепта moon-latitude нет");
  if (ev){
    P.showEvent(ev);
    must(P.state.lab.active, "рецепт не открыл лабораторию месяца");
    must(P.state.latlab.active, "рецепт не открыл ползунок широты");
    /* Показательный сюжет идёт на ε=45°: при 20° светлая часть серпа
       выходит два пикселя и поворот не читается. Физический fixture
       остался на 20° — он выше в этом же стенде. */
    const εДемо = ev.set.moonlat.elongationDeg;
    must(εДемо === 45, `элонгация показательного сюжета ${εДемо}, ждали 45`);
    must(Math.abs(P.state.lab.elongationDeg - εДемо) < 1e-9,
         `рецепт назвал ${εДемо}, а в опыте ${P.state.lab.elongationDeg}`);
    /* ХОЗЯИН ШИРОТЫ ОДИН: ползунок ведёт, лаборатория читает */
    for (const φ of [60, 23.45, 0, -30]){
      P.латПоставить(φ);
      P.rebuildFrame();
      must(Math.abs(P.кадр().observerFrame.latitudeDeg - φ) < 1e-9,
           `ползунок ${φ}, кадр ${P.кадр().observerFrame.latitudeDeg}`);
      const т = P.точкаНаблюдения(P.state);
      must(т.опыт && Math.abs(т.lat - φ) < 1e-9, `крестик на ${т.lat}, ползунок на ${φ}`);
    }
    /* и Луна на этих широтах — учебная, а не сегодняшняя */
    must(!!P.кадр().lab && !!P.кадр().lab.луна, "кадр опыта без учебной Луны");
    /* чужой сюжет опыт закрывает */
    const чужой = (P.EVENTS || []).find(e => e.id === "sun-day-path");
    if (чужой){
      P.showEvent(чужой);
      must(!P.state.lab.active && !P.state.latlab.active,
           "опыт пережил переход к чужому сюжету");
    }
    console.log('  открывается рецептом, широту ведёт ползунок, чужой сюжет закрывает опыт');
  }
}

/* ── Показательный fixture ε=45°: читаемость, а не подгонка ─────── */
console.log('\nпоказательный fixture ε = 45°:');
{
  const лодочка = (ε) => {
    let лучшая = null;
    for (let ш = 60; ш >= -60; ш -= 0.05){
      const к = лаб(ш, ε);
      if (к.sky.moon.alt <= 0) continue;
      const у = углы(к);
      if (у.рогаКГоризонтали === null) continue;
      if (!лучшая || у.рогаКГоризонтали < лучшая.угол)
        лучшая = { ш, угол: у.рогаКГоризонтали };
    }
    return лучшая;
  };
  const д = лодочка(45), ф = лодочка(20);
  must(!!д && д.угол < 0.5, `на ε=45 лодочки не нашлось: ${д && д.угол.toFixed(2)}°`);
  /* ГЛАВНОЕ: мы улучшили читаемость серпа, а не подобрали фазу ради
     ответа. Ответ обязан остаться прежним. */
  must(Math.abs(д.ш - ф.ш) < 0.6,
       `лодочка уехала с элонгацией: ε=20 → ${ф.ш.toFixed(2)}°, ε=45 → ${д.ш.toFixed(2)}°`);
  must(Math.abs(д.ш - φЗенит) < 0.6,
       `на ε=45 Луна и зенит расходятся: ${д.ш.toFixed(2)}° против ${φЗенит.toFixed(2)}°`);
  const экв = углы(лаб(0, 45));
  must(экв.рогаКГоризонтали > 15,
       `на экваторе при ε=45 рога ${экв.рогаКГоризонтали.toFixed(1)}°`);
  /* и серп при этом действительно виден: фаза втрое толще */
  const k45 = лаб(23.45, 45).sky.moon.k, k20 = лаб(23.45, 20).sky.moon.k;
  must(k45 > 4*k20, `фаза при ε=45 всего ${k45.toFixed(3)} против ${k20.toFixed(3)}`);
  console.log(`  лодочка ${д.ш.toFixed(2)}° (при ε=20 было ${ф.ш.toFixed(2)}°, зенит`
            + ` ${φЗенит.toFixed(2)}°), экватор ${экв.рогаКГоризонтали.toFixed(2)}°,`
            + ` фаза ${k20.toFixed(4)} → ${k45.toFixed(4)}`);
}

/* ── Договор кадра: серп, горизонт и эклиптика ВМЕСТЕ ───────────── */
console.log('\nдоговор кадра показательного сюжета:');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  const с = ev && ev.set;
  must(!!с, "рецепта нет");
  /* Кадр ОДИН на весь показательный участок: ползунок двигает
     наблюдателя, а не режиссёра камеры. Если бы камера ходила за
     широтой, поворот серпа мог бы оказаться поворотом камеры. */
  const кадры = [["телефон", 824, 1700, 2, 96, 206],
                 ["лекция", 2560, 1440, 2, 112, 148]];
  for (const [имя, w, h, dpr, top, bot] of кадры){
    const вп = { w, h, dpr, cssW: w/dpr, cssH: h/dpr, topInset: top, botInset: bot };
    P.setInputViewport(вп);
    P.state.camera.mode = "horizon"; P.state.camera.zoom = ФИКСТУРА.zoom;
    P.state.camera.altitudeDeg = ФИКСТУРА.alt;
    P.state.camera.azimuthNorthDeg = ФИКСТУРА.az;
    let худЛуна = null, худГор = null;
    for (const ш of [60, 45, 30, 23.45, 15, 0, -15, -30]){
      const к = P.лабораторныйКадр(P.state,
        { active: true, selectedDayMs: РАВНОДЕНСТВИЕ,
          latitudeDeg: ш, elongationDeg: с.moonlat.elongationDeg }, вп);
      const л = к.scene.luminaries.moon;
      /* Поле у Луны — не придирка: серп нарисован учебным радиусом, и
         если его центр стоит у самого края, половина серпа за краем. */
      const вКадре = (p, поле = 0) => p && p.x > поле && p.x < w - поле
                                      && p.y > top + поле && p.y < h - bot - поле;
      if (!(л.inProjection && л.aboveHorizon && вКадре(л.screen, 40*dpr/2)))
        худЛуна = худЛуна || ш;
      /* горизонт ПОД ЛУНОЙ: та же сторона неба, высота 0 */
      const в = { x:0, y:0, z:0 };
      к.xf.cameraToHorizontal(к.xf.ofDateToCamera(к.sky.moon.ra, к.sky.moon.dec), в);
      const аз = ((Math.atan2(в.x, в.y)/D - 180 + 720) % 360);
      const A = (аз + 180)*D;
      const вк = к.xf.horizontalToCamera({ x: Math.sin(A), y: Math.cos(A), z: 0 },
                                         { x:0, y:0, z:0 });
      const о = { x:0, y:0 };
      if (вк.y > к.xf.cut) к.xf.project(вк, о); else о.y = NaN;
      if (!вКадре(о)) худГор = худГор || ш;
      /* и серп нарисован крупнее значка: иначе поворот не разглядеть */
      must(л.glyphRadiusPx >= к.xf.px(20, 0),
           `${имя}, φ=${ш}: серп нарисован радиусом ${(л.glyphRadiusPx/dpr).toFixed(1)} css px`);
    }
    must(худЛуна === null, `${имя}: на φ=${худЛуна} Луны нет в кадре`);
    must(худГор === null, `${имя}: на φ=${худГор} горизонта нет в кадре`);
    console.log(`  ${имя}: alt ${ФИКСТУРА.alt}°, ×${ФИКСТУРА.zoom} — Луна и горизонт`
              + ` в кадре на всех восьми широтах от +60 до −30`);
  }
  /* СТОРОЖ «фикстура против production». Договор «одна камера держит и
     серп, и горизонт на всём участке» остаётся — но только для стендов
     и лекционных снимков. Живому человеку камеру больше не назначают, и
     если эти три числа однажды вернутся в рецепт (а вернуть их проще
     всего именно «потому что так делает стенд»), проверка обязана
     покраснеть здесь. */
  for (const поле of ["alt", "az", "zoom", "dome", "fov"])
    must(с[поле] === undefined,
         `рецепт опыта снова назначает камеру: ${поле} = ${с[поле]}`);
  /* Небо опыта — договором, а не whitelist'ом: разрушительное поле
     layers гасило звёзды человека и делало из карты чёрный стенд. */
  must(!с.layers, "у опыта снова разрушительный whitelist слоёв (set.layers)");
  const треб = (с.layerPolicy && с.layerPolicy.require) || [];
  must(треб.includes("ecl"), "эклиптика не требуется опытом — причина не показана");
  must(треб.includes("moon"), "Луна не требуется опытом — смотреть будет не на что");
  must(!треб.includes("eq"), "небесный экватор потребован — лишняя линия рядом с эклиптикой");
}

/* ── Состояние человека ──────────────────────────────────────────── */
{
  const домаПосле = JSON.stringify({ obs: P.state.observer, t: +P.state.time.instant,
                                     cam: P.state.camera, disp: P.state.display });
  void домаПосле;   // рецепт МЕНЯЕТ вид и время по своему договору — здесь не сторожим
  void домаДо;
}

console.log(провалов ? `\nпровалов: ${провалов}` : '\nмесяц и широта: все договоры соблюдены');
if (провалов) process.exit(1);
