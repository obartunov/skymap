/* ── TRACE-1: след знает, ПО КАКОМУ параметру он строится ─────────────

   След — не обязательно движение во времени. Это путь наблюдаемой
   величины при изменении выбранного параметра:

       TRACE цель BY параметр WHILE обстановка неизменна

   Сегодня параметров два. Обычная карта пишет ход времени: место
   наблюдателя там ОБСТАНОВКА, и смена места стирает накопленное. Опыт с
   широтой пишет другое — как одно и то же направление на небе выглядит
   для наблюдателей на разных широтах в один и тот же миг; там широта
   ПАРАМЕТР, и менять её обязано быть можно без потери следа.

   Стенд сторожит обе половины сразу: новая свобода не должна испортить
   старый договор. */
import fs from 'fs';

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
src += `\nglobalThis.__p={state,cam,opt,rebuildFrame,кадр:()=>frame,setInputViewport,draw,
        createEarthObserver,traceSpec,deriveTrailContextKey,trailEngine,
        латОткрыть,латЗакрыть,латПоставить,лабОткрыть,лабЗакрыть,
        EVENTS:window.EVENTS,showEvent,__проба:window.__проба};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };
const вид = (cssW = 600, cssH = 400) =>
  P.setInputViewport({ cssW, cssH, dpr: 2, topInset: 48, botInset: 96 });

вид();
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.cam.date = new Date(Date.UTC(2026, 2, 20, 15, 0));
P.opt.trail = true;
P.opt.moon = true;

const след = () => P.trailEngine.snapshot();
const луна = () => след().filter(т => т.entityId === "moon");
const прогон = (φ) => { P.латПоставить(φ); P.draw(); };

/* ── T1. Старый след во времени: смена места по-прежнему стирает ──── */
console.log('T1. след по ВРЕМЕНИ: смена места стирает накопленное:');
{
  P.латЗакрыть(); P.лабЗакрыть();
  P.rebuildFrame();
  must(P.кадр().trace.kind === "time", `параметр обычной карты ${P.кадр().trace.kind}`);
  P.draw();
  for (let i = 0; i < 3; i++){ P.cam.date = new Date(+P.cam.date + 3600e3); P.draw(); }
  const было = след().length;
  must(было > 1, `по времени накопилось всего ${было} точек`);
  /* Смена МЕСТА — другая обстановка для временного следа. Проверяем
     ШИРОТУ ОТДЕЛЬНО от долготы: если менять обе разом, сторож пройдёт
     и в том случае, когда широту из обстановки выбросили совсем — а это
     как раз та ошибка, от которой TRACE-1 обязан защитить. */
  P.state.observer = P.createEarthObserver({ latitudeDeg: 43.0, longitudeEastDeg: 37.6167 });
  P.draw();
  const послеШироты = след().length;
  must(послеШироты < было,
       `смена ТОЛЬКО широты оставила ${послеШироты} точек из ${было} — след не сброшен`);
  for (let i = 0; i < 3; i++){ P.cam.date = new Date(+P.cam.date + 3600e3); P.draw(); }
  const было2 = след().length;
  P.state.observer = P.createEarthObserver({ latitudeDeg: 43.0, longitudeEastDeg: 42.0 });
  P.draw();
  const послеДолготы = след().length;
  must(послеДолготы < было2,
       `смена ТОЛЬКО долготы оставила ${послеДолготы} точек из ${было2}`);
  console.log(`  накопилось ${было}, после смены широты ${послеШироты};`
            + ` затем ${было2}, после смены долготы ${послеДолготы}`);
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
}

/* ── T2, T3, T4, T5. След ПО ШИРОТЕ копится и знает своё φ ────────── */
console.log('\nT2–T5. след по ШИРОТЕ: широта — параметр, а не обстановка:');
const ШИРОТЫ = [60, 45, 30, 23.45, 15, 0, -15, -30];
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  must(!!ev, "рецепта опыта нет");
  P.showEvent(ev);
  P.opt.trail = true;
  P.trailEngine.clear("стенд");
  P.rebuildFrame();
  must(P.кадр().trace.kind === "observer.latitude",
       `параметр опыта ${P.кадр().trace.kind}`);
  const мигДо = +P.кадр().time.instant;
  const долготаДо = P.кадр().observerFrame.longitudeEastDeg;
  for (const φ of ШИРОТЫ) прогон(φ);
  const т = луна();
  must(т.length === ШИРОТЫ.length,
       `точек Луны ${т.length}, а широт прошли ${ШИРОТЫ.length}`);
  /* И прямо: обстановка опыта от широты НЕ зависит. Без этой проверки
     сторож ловил бы только последствия — а причина в ключе. */
  const ключ = (φ) => { P.латПоставить(φ); P.rebuildFrame();
    return P.deriveTrailContextKey(P.state, P.кадр(), P.кадр().trace); };
  must(ключ(60) === ключ(-30),
       "обстановка следа по широте меняется вместе с широтой — параметр попал в ключ");
  /* T3: у каждой точки свой параметр, и он равен широте КАДРА */
  for (const с of т){
    must(с.parameter && с.parameter.kind === "observer.latitude",
         `точка без параметра широты: ${JSON.stringify(с.parameter)}`);
    must(ШИРОТЫ.some(φ => Math.abs(с.parameter.value - φ) < 1e-9),
         `у точки широта ${с.parameter.value}, которой в проходе не было`);
  }
  const значения = т.map(с => с.parameter.value);
  must(new Set(значения.map(v => v.toFixed(4))).size === ШИРОТЫ.length,
       `широты точек повторяются: ${значения.join(", ")}`);
  /* T4, T5: миг и долгота держатся */
  must(т.every(с => с.instantMs === мигДо), "точки следа относятся к разным мигам");
  must(Math.abs(P.кадр().observerFrame.longitudeEastDeg - долготаДо) < 1e-12,
       "долгота уехала за время прохода");
  console.log(`  ${т.length} точек, широты ${значения.map(v => v.toFixed(2)).join(", ")};`
            + ` миг один на всех`);
}

/* ── T6. Учебная Луна за проход не менялась ──────────────────────── */
console.log('\nT6. держится и сама учебная Луна:');
{
  const λ = P.кадр().lab && P.кадр().lab.луна.λmoon;
  must(Number.isFinite(λ), "в кадре опыта нет учебной Луны");
  const было = луна().length;
  прогон(23.45);
  must(Math.abs(P.кадр().lab.луна.λmoon - λ) < 1e-12,
       "геоцентрическая долгота учебной Луны изменилась за проход");
  must(луна().length === было, "повтор той же широты удлинил след");
  console.log(`  λ учебной Луны ${λ.toFixed(4)}° неизменна; повтор широты след не удлинил`);
}

/* ── T13 (сверх списка). Обратный ход не стирает ─────────────────── */
console.log('\nобратный ход: +60 → −30 → +30 копится дальше:');
{
  const было = луна().length;
  прогон(-40); прогон(35);
  const стало = луна().length;
  must(стало === было + 2, `после обратного хода ${стало} точек против ${было}`);
  /* Повтор УЖЕ пройденной широты след не удлиняет: точка различается
     значением параметра, и та же широта — та же точка. Это не
     дедупликация ради красоты, а прямое следствие договора «ключ —
     параметр»; в порядке прохождения при этом ничего не теряется. */
  прогон(-40);
  must(луна().length === стало, `повтор широты удлинил след до ${луна().length}`);
  console.log(`  ${было} → ${стало}; повтор пройденной широты не удлиняет`);
}

/* ── T7, T8. Смена ОБСТАНОВКИ опыта стирает ──────────────────────── */
console.log('\nT7–T8. смена держащихся условий — это другой опыт:');
{
  прогон(45);
  const до = луна().length;
  must(до > 1, `перед проверкой всего ${до} точек`);
  P.state.lab.elongationDeg = 30;            // другая учебная Луна
  P.draw();
  const послеЭ = луна().length;
  must(послеЭ < до, `смена элонгации оставила ${послеЭ} точек из ${до}`);
  P.state.lab.elongationDeg = 45;
  P.trailEngine.clear("стенд");
  for (const φ of [60, 45, 30]) прогон(φ);
  const до2 = луна().length;
  P.state.lab.selectedDayMs = P.state.lab.selectedDayMs + 86400e3*30;   // другой день
  P.draw();
  const послеМ = луна().length;
  must(послеМ < до2, `смена дня опыта оставила ${послеМ} точек из ${до2}`);
  console.log(`  элонгация: ${до} → ${послеЭ}; день опыта: ${до2} → ${послеМ}`);
}

/* ── T10. Пересчёт кадра: точки смысловые, а не экранные ─────────── */
console.log('\nT10. смена размера окна не трогает смысл точек:');
{
  P.trailEngine.clear("стенд");
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  P.showEvent(ev); P.opt.trail = true;
  for (const φ of ШИРОТЫ) прогон(φ);
  const до = луна().map(с => ({ φ: с.parameter.value, x: с.sky.x, y: с.sky.y, z: с.sky.z }));
  must(до.length === ШИРОТЫ.length, `до пересчёта ${до.length} точек`);
  вид(1000, 700);                       // другое окно
  P.rebuildFrame(); P.draw();
  const после = луна().map(с => ({ φ: с.parameter.value, x: с.sky.x, y: с.sky.y, z: с.sky.z }));
  /* точка хранит НАПРАВЛЕНИЕ на небе: от размера окна оно не зависит */
  for (const т of до){
    const п = после.find(q => Math.abs(q.φ - т.φ) < 1e-9);
    must(!!п, `после пересчёта пропала точка широты ${т.φ}`);
    if (п) must(Math.abs(п.x - т.x) < 1e-12 && Math.abs(п.y - т.y) < 1e-12
                && Math.abs(п.z - т.z) < 1e-12,
                `направление точки ${т.φ}° изменилось от смены окна`);
    must(!("screen" in (луна()[0] || {})), "в точке следа завелись экранные координаты");
  }
  console.log(`  ${до.length} точек до и ${после.length} после смены окна,`
            + ` направления совпали до 1e-12`);
  вид();
}

/* ── T11. Выключенный след ничего не копит ───────────────────────── */
console.log('\nT11. След выключен — точки не копятся:');
{
  P.trailEngine.clear("стенд");
  P.opt.trail = false;
  for (const φ of [60, 30, 0]) прогон(φ);
  must(луна().length === 0, `при выключенном следе накопилось ${луна().length} точек`);
  P.opt.trail = true;
  прогон(45);
  must(луна().length > 0, "после включения след не пошёл");
  console.log('  выключенный молчит, включённый пишет');
}

/* ── T9. Смена цели ──────────────────────────────────────────────── */
console.log('\nT9. чужая цель не продолжает старый след:');
{
  P.trailEngine.clear("стенд");
  for (const φ of [60, 30]) прогон(φ);
  const луны = луна().length;
  must(луны > 0, "след Луны пуст");
  const солнца = след().filter(т => т.entityId === "sun").length;
  must(луна().every(т => т.entityId === "moon"), "в след Луны попали чужие точки");
  console.log(`  точки различаются по телу: Луна ${луны}, Солнце ${солнца}`);
}

/* ── E1…E8. Врезка Земли: вторая половина того же опыта ──────────── */
console.log('\nE1–E8. врезка Земли — второе представление того же следа:');
{
  const ev = (P.EVENTS || []).find(e => e.id === "moon-latitude");
  P.showEvent(ev); P.opt.trail = true;
  P.trailEngine.clear("стенд");
  const врезка = () => P.__проба.earth.inset;
  /* E1: один хозяин широты — ползунок, кадр и крестик врезки */
  for (const φ of ШИРОТЫ){
    прогон(φ);
    const в = врезка();
    must(!!в, `на φ=${φ} врезки нет`);
    must(Math.abs(в.marker.lat - φ) < 1e-9, `крестик врезки на ${в.marker.lat}, ползунок на ${φ}`);
    must(Math.abs(P.кадр().observerFrame.latitudeDeg - φ) < 1e-9, `кадр на другой широте`);
    /* обратная проекция самой врезки: движение не декоративное */
    must(Math.abs(в.назад.lat - φ) < 0.2,
         `обратная проекция врезки дала ${в.назад.lat.toFixed(3)} вместо ${φ}`);
  }
  /* E2: долгота держится */
  const долготы = new Set(ШИРОТЫ.map(() => врезка().marker.lon.toFixed(6)));
  must(долготы.size === 1, `долгота врезки менялась: ${[...долготы].join(", ")}`);
  /* E3: путь на Земле — из ТЕХ ЖЕ параметров следа */
  const путь = врезка().путь.map(т => т.φ);
  const небо = луна().map(с => с.parameter.value);
  must(путь.length === небо.length,
       `на Земле ${путь.length} точек, на небе ${небо.length}`);
  must(путь.every((φ, i) => Math.abs(φ - небо[i]) < 1e-12),
       "широты земного пути и небесного следа разошлись");
  console.log(`  ${путь.length} точек в обоих представлениях, широты совпадают,`
            + ` долгота одна (${врезка().marker.lon.toFixed(4)}°)`);
  /* E4: путь не зависит от числа перерисовок — только от параметров */
  const слепок = врезка().путь.map(т => т.φ).join(",");
  for (let i = 0; i < 5; i++) P.draw();          // много кадров, широта та же
  must(врезка().путь.map(т => т.φ).join(",") === слепок,
       "лишние перерисовки удлинили земной путь — он собирается не из следа");
  /* E5: обратный ход идёт по тем же точкам */
  прогон(-15); прогон(30);
  must(врезка().путь.length === луна().length,
       "после обратного хода представления разошлись");
  /* E7: очистка следа очищает оба — источник один */
  P.trailEngine.clear("стенд"); P.draw();
  /* После очистки кадр честно кладёт точку ТЕКУЩЕЙ широты — это не
     остаток прежнего опыта, а первая точка нового: след включён. */
  must(врезка().путь.length === луна().length && врезка().путь.length <= 1,
       `после очистки на Земле ${врезка().путь.length}, на небе ${луна().length}`);
  /* E6: след выключен — путей нет, а крестик всё равно едет.
     БУФЕР НАРОЧНО НЕ ЧИСТИМ: прежняя проверка сперва стирала точки и
     потому была вакуумной — она прошла бы и на карте, где врезка рисует
     старый путь поверх выключенного следа. Именно это и нашлось в
     браузере: небо молчало, а на Земле висели девять точек. */
  прогон(45);
  must(врезка().путь.length > 1, "перед проверкой выключателя следа нет вовсе");
  P.opt.trail = false;
  прогон(60); прогон(0);
  must(врезка().путь.length === 0, "при выключенном следе на Земле остался путь");
  must(Math.abs(врезка().marker.lat) < 1e-9, "крестик перестал ездить при выключенном следе");
  P.opt.trail = true;
  /* E8: смена окна — путь пересчитывается, смысл цел */
  P.trailEngine.clear("стенд");
  for (const φ of ШИРОТЫ) прогон(φ);
  const доφ = врезка().путь.map(т => т.φ);
  const доЭкран = врезка().путь.map(т => т.экран.y);
  вид(1000, 700); P.rebuildFrame(); P.draw();
  const послеφ = врезка().путь.map(т => т.φ);
  const послеЭкран = врезка().путь.map(т => т.экран.y);
  must(доφ.join(",") === послеφ.join(","), "смена окна потеряла точки земного пути");
  must(доЭкран.join(",") !== послеЭкран.join(","),
       "экранные места земного пути не пересчитались — их взяли из истории");
  console.log(`  смена окна: ${доφ.length} точек целы, экранные места пересчитаны`);
  вид();

  /* E9. ДОГОВОР О ДОЛГОТЕ, записанный так, как он есть на самом деле:
         TRACE BY latitude, context: longitude = held.
     Долгота не хранится в точке — и не должна: пока след существует,
     долгота у всех его точек ОДНА, потому что её смена заканчивает опыт
     и стирает накопленное. Отсюда и невозможность «переезда» земного
     пути: точек, переживших смену долготы, не бывает. */
  P.trailEngine.clear("стенд");
  for (const φ of [60, 30, 0]) прогон(φ);
  const былоТочек = врезка().путь.length;
  const долготаОпыта = врезка().marker.lon;
  P.state.observer = P.createEarthObserver({ latitudeDeg: P.state.observer.latitudeDeg,
                                             longitudeEastDeg: долготаОпыта + 30 });
  прогон(30);
  const послеДолготы = врезка().путь.length;
  must(былоТочек > 1, `до смены долготы точек ${былоТочек}`);
  must(послеДолготы <= 1,
       `смена долготы оставила ${послеДолготы} точек — путь пережил конец опыта`);
  must(врезка().путь.every(т => Math.abs(врезка().marker.lon - (долготаОпыта + 30)) < 1e-9),
       "путь рисуется по прежней долготе");
  console.log(`  долгота держится обстановкой: ${былоТочек} точек, после её смены`
            + ` ${послеДолготы} — опыт закончился, а не переехал`);
  P.state.observer = P.createEarthObserver({ latitudeDeg: P.state.observer.latitudeDeg,
                                             longitudeEastDeg: долготаОпыта });
  P.trailEngine.clear("стенд");
}

console.log(провалов ? `\nпровалов: ${провалов}` : '\nTRACE-1: все договоры соблюдены');
if (провалов) process.exit(1);
