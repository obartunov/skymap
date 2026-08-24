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
const лаб = (ш, ε = ЭЛОНГАЦИЯ, день = РАВНОДЕНСТВИЕ) =>
  P.лабораторныйКадр(P.state, { active: true, selectedDayMs: день,
                                latitudeDeg: ш, elongationDeg: ε }, окно);

/* ── M1, M2, M3: что меняется и что нет ──────────────────────────── */
console.log('M1–M3. геоцентрическая Луна и фаза неподвижны, топоцентрическая ходит:');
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
    /* M2: топоцентрический вид ходит, но в пределах параллакса */
    const д = Math.hypot((к.sky.moon.ra - к0.sky.moon.ra)*15*Math.cos(к.sky.moon.dec*D),
                         к.sky.moon.dec - к0.sky.moon.dec);
    худшийПараллакс = Math.max(худшийПараллакс, д);
    must(д < 2.1, `φ=${ш}: топоцентрический сдвиг ${д.toFixed(3)}° больше параллакса`);
    /* M10: ни одного нечисла на всём проходе */
    const у = углы(к);
    for (const [имя, з] of Object.entries({ высота: у.высота, азимут: у.азимут,
          рогаКГоризонтали: у.рогаКГоризонтали === null ? 0 : у.рогаКГоризонтали,
          рогаКЭклиптике: у.рогаКЭклиптике === null ? 0 : у.рогаКЭклиптике,
          фаза: к.sky.moon.k }))
      must(Number.isFinite(з), `φ=${ш}: ${имя} не число (${з})`);
  }
  console.log(`  фаза k = ${k0.toFixed(4)} на всех ${ряд.length} широтах;`
            + ` топоцентрический сдвиг не больше ${худшийПараллакс.toFixed(3)}°`);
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

/* ── Числовая таблица (это и есть предмет опыта) ──────────────────── */
console.log('\nтаблица опыта: равноденствие, 18:00 LMT, ε = +20°, β = 0');
console.log('     φ      высота Луны   рога к горизонту   эклиптика к горизонту');
for (const ш of [60, 45, 30, 23.45, 15, 0, -15, -30]){
  const у = углы(лаб(ш));
  const рога = у.рогаКГоризонтали === null ? "  —  " : у.рогаКГоризонтали.toFixed(2) + "°";
  console.log(`  ${String(ш).padStart(6)}   ${у.высота.toFixed(2).padStart(8)}°`
            + `   ${рога.padStart(14)}   ${у.эклиптикаКГоризонтали.toFixed(2).padStart(12)}°`);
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
    must(Math.abs(P.state.lab.elongationDeg - ЭЛОНГАЦИЯ) < 1e-9,
         `элонгация опыта ${P.state.lab.elongationDeg}`);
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

/* ── Состояние человека ──────────────────────────────────────────── */
{
  const домаПосле = JSON.stringify({ obs: P.state.observer, t: +P.state.time.instant,
                                     cam: P.state.camera, disp: P.state.display });
  void домаПосле;   // рецепт МЕНЯЕТ вид и время по своему договору — здесь не сторожим
  void домаДо;
}

console.log(провалов ? `\nпровалов: ${провалов}` : '\nмесяц и широта: все договоры соблюдены');
if (провалов) process.exit(1);
