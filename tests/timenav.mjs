import fs from 'fs';
const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

/* Стенд уровня браузера: карта поднимается ЦЕЛИКОМ и с нуля, как при
   открытии файла, — со своим документом, своими обработчиками и своим
   адресом. Ссылку проверяем не разбором строки в отрыве, а вторым,
   чистым экземпляром, которому дан только адрес. */
function поднять(hash, пояс){
  if (пояс !== undefined) process.env.TZ = пояс;
  const L = {};
  class FakeCtx {
    constructor(){ this._f="#000"; this._s="#000"; this.canvas={}; this._font="12px x"; }
    get fillStyle(){return this._f} set fillStyle(v){this._f=v}
    get strokeStyle(){return this._s} set strokeStyle(v){this._s=v}
    get font(){return this._font} set font(v){this._font=v}
    measureText(t){ return {width:String(t).length*7}; }
    createRadialGradient(){ return {addColorStop(){}}; }
  }
  FakeCtx.prototype.strokeText = function(){};
  /* подписи ловим прямо с холста: «читаемо» значит нарисовано */
  FakeCtx.prototype.fillText = function(t){ (globalThis.__тексты ||= []).push(String(t)); };
  for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                   "rect","fill","stroke","fillRect","clip","translate","rotate",
                   "drawImage","clearRect","setLineDash","radii"])
    FakeCtx.prototype[m] = function(){};
  const main = new FakeCtx();
  const els = {};
  const mkEl = (id) => ({ id, dataset:{}, style:{setProperty(){},removeProperty(){}},
    value:'', textContent:'', innerHTML:'', children:[], hidden:false,
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    clientWidth:1000, clientHeight:700, width:0, height:0, disabled:false,
    addEventListener(ev,f){ (L[id] ||= {})[ev] = f; }, removeEventListener(){},
    setAttribute(){}, removeAttribute(){}, getAttribute(){return null},
    getContext:()=>new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
    closest(){return null}, appendChild(){}, querySelectorAll(){return[]} });
  const cvs = mkEl('sky'); cvs.getContext = () => main;
  global.document = { getElementById: id => id==='sky' ? cvs : (els[id] ||= mkEl(id)),
    createElement: () => mkEl('x'), body: mkEl('b'), addEventListener(){},
    querySelectorAll: () => [], documentElement:{clientWidth:1000, clientHeight:700} };
  global.window = { devicePixelRatio:2, DeviceOrientationEvent:null };
  Object.defineProperty(global, "navigator", { value:{geolocation:null}, configurable:true });
  Object.defineProperty(global, "isSecureContext", { value:true, configurable:true });
  Object.defineProperty(global, "location", {
    value: { href: "https://astronet.ru/db/map/skymap.html" + (hash || ""), hash: hash || "" },
    configurable: true, writable: true });
  global.addEventListener = () => {}; global.removeEventListener = () => {};
  global.matchMedia = () => ({matches:false});
  global.atob = s => Buffer.from(s,'base64').toString('binary');
  global.setTimeout = () => 0; global.clearTimeout = () => {};
  global.requestAnimationFrame = (f) => { globalThis.__кадр = f; return 1; };
  global.cancelAnimationFrame = () => { globalThis.__кадр = null; };
  let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m,'')
              .replace('window.SKYDATA','globalThis.SKYDATA');
  src += `\nglobalThis.__p={state,cam,opt,currentScene,encodeScene,decodeScene,applyScene,
          currentSceneUrl,applySceneFromLocation,кадр:()=>frame,syncTimeInputs,показания,
          navPage,navPosition,navScrub,navPageStep,setNavSpan,navSpan,navSpanLabel,NAV_PRESETS,
          navGrab,navRelease,normalizeNavSpan,
          parseTimeSpan,parseSpan,startPlay,stopPlay,setSpan,playing:()=>state.playback.running,
          планРежим,мигСТойЖеФазой,lst,setPlayPlan,планПодпись,showEvent,EVENTS:window.EVENTS,
          кадр:()=>frame,
          rebuildFrame,draw,note:(t)=>t,последняяЗаметка:()=>_заметка,EVENTS:window.EVENTS,
          showEvent,SCENE_LAYER_KEYS};`;
  new Function(src)();
  return { P: globalThis.__p, els, L,
           прокрутить: (кадры) => прокрутить(globalThis.__p, кадры) };
}

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ISO = (t) => new Date(+t).toISOString().replace(".000Z","Z");

/* ── Ось времени: окно, страницы, края (проба TIME-NAV) ───────────────
   Проверяется модель, а не вид: окно навигации и скорость хода —
   независимы; страницы стабильны и прижаты к календарю; край страницы
   не тупик; настоящий миг один на руку и на ход. */

/* 1. Сутки: потянул — небо поехало ровно на столько, на сколько видно */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 1, 57));      // 04:57 по часам показа
  P.setNavSpan({ value: 1, unit: "day" });
  const p = P.navPage(P.cam.date);
  must(ISO(p.start) === "2026-08-08T21:00:00Z" && ISO(p.end) === "2026-08-09T21:00:00Z",
       `страница суток ${ISO(p.start)}…${ISO(p.end)} — не местная полночь`);
  const доля = P.navPosition(P.cam.date, null);
  P.navScrub(доля + 1/24);                                  // на час вправо
  must(P.cam.date.getTime() === Date.UTC(2026, 7, 9, 2, 57),
       `час по оси дал ${ISO(P.cam.date)}`);
  console.log(`  сутки: страница от местной полуночи, час оси — час неба`);
}

/* 2. Край страницы — не тупик: за концом начинается следующая */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 20, 59));      // 23:59 показания
  P.setNavSpan({ value: 1, unit: "day" });
  P.navScrub(1 + 1/1440);                                   // потянули за край
  const ч = P.показания(P.cam.date);
  must(ч.dd === 10 && ч.h === 0 && ч.mi === 1,
       `за краем суток оказались в ${ч.dd}-м, ${ч.h}:${ч.mi}`);
  const p = P.navPage(P.cam.date);
  must(ISO(p.start) === "2026-08-09T21:00:00Z",
       `страница не перевернулась: ${ISO(p.start)}`);
  /* и назад через ту же границу */
  P.navScrub(-1/1440);
  const ч2 = P.показания(P.cam.date);
  must(ч2.dd === 9 && ч2.h === 23 && ч2.mi === 59,
       `назад за край вышло ${ч2.dd}-е ${ч2.h}:${ч2.mi}`);
  console.log(`  край: 23:59 → 00:00 следующих суток и обратно, страница переворачивается сама`);
}

/* 3. Смена масштаба мига не трогает — это зум, а не перемотка */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  P.cam.date = new Date(Date.UTC(2371, 5, 15, 9, 30));
  const было = P.cam.date.getTime();
  for (const s of [{value:1,unit:"day"}, {value:1,unit:"month"}, {value:1000,unit:"year"},
                   {value:1,unit:"day"}]){
    P.setNavSpan(s);
    must(P.cam.date.getTime() === было, `${P.navSpanLabel()} сдвинуло миг`);
  }
  console.log(`  зум времени: сутки → месяц → 1000 лет → сутки, миг побитно тот же`);
}

/* 4. Страницы прижаты к календарю, а не к сегодняшнему дню */
{
  const { P } = поднять(undefined, "UTC");
  const страница = (t, span) => { P.cam.date = new Date(t); P.setNavSpan(span);
                                  const p = P.navPage(P.cam.date);
                                  return [ISO(p.start).slice(0,10), ISO(p.end).slice(0,10)]; };
  must(страница(Date.UTC(2371,5,15), {value:1000,unit:"year"}).join("…") === "2000-01-01…3000-01-01",
       `тысяча лет: ${страница(Date.UTC(2371,5,15), {value:1000,unit:"year"}).join("…")}`);
  must(страница(Date.UTC(2371,5,15), {value:100,unit:"year"}).join("…") === "2300-01-01…2400-01-01",
       "век прижат не к круглому году");
  must(страница(Date.UTC(2371,5,15), {value:1,unit:"year"}).join("…") === "2371-01-01…2372-01-01",
       "год прижат не к 1 января");
  must(страница(Date.UTC(2371,5,15), {value:500,unit:"year"}).join("…") === "2000-01-01…2500-01-01",
       "пятьсот лет прижаты не к кратному");
  must(страница(Date.UTC(2026,7,9), {value:1,unit:"month"}).join("…") === "2026-08-01…2026-09-01",
       "месяц прижат не к первому числу");
  must(страница(Date.UTC(2026,7,9,13), {value:6,unit:"hour"}).join("…") === "2026-08-09…2026-08-09",
       "шестичасовое окно ушло из суток");
  const p6 = (P.setNavSpan({value:6,unit:"hour"}), P.cam.date = new Date(Date.UTC(2026,7,9,13)),
              P.navPage(P.cam.date));
  must(ISO(p6.start) === "2026-08-09T12:00:00Z", `шесть часов: ${ISO(p6.start)}`);
  console.log(`  страницы: 2000–3000, 2300–2400, 2371, 2000–2500, август, 12:00–18:00`);
}

/* 5. Тысяча лет: рукой попадаем в далёкий год, и карта считает именно его */
{
  const { P } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setNavSpan({ value: 1000, unit: "year" });
  P.navScrub(0.75);
  const ч = P.показания(P.cam.date);
  must(ч.y === 2750, `три четверти тысячелетия — это ${ч.y} год`);
  P.rebuildFrame(); P.draw();
  must(P.кадр().time.instant.getTime() === P.cam.date.getTime(),
       'кадр посчитан не для выбранного мига');
  console.log(`  тысяча лет: рукой в ${ч.y} год, кадр считается для него`);
}

/* 6. Своё окно: тот же разбор, что у хода, но мера остаётся мерой */
{
  const { P } = поднять(undefined, "UTC");
  must(P.parseTimeSpan("500 лет").unit === "year" && P.parseTimeSpan("500 лет").value === 500,
       "«500 лет» разобрано не годами");
  must(P.parseTimeSpan("17 месяцев").unit === "month" && P.parseTimeSpan("17 месяцев").value === 17,
       "«17 месяцев» разобрано не месяцами");
  must(P.parseTimeSpan("90 минут").unit === "minute" && P.parseTimeSpan("2 недели").value === 14,
       "минуты или недели разобраны неверно");
  must(P.parseSpan("500 лет") === P.parseTimeSpan("500 лет").sec,
       "у хода и у оси разные разборщики");
  /* календарное окно не превращается в постоянное число суток: 17
     месяцев от января 2026 кончаются в июне 2027, а не через 17×30 суток */
  P.cam.date = new Date(Date.UTC(2026, 3, 10));
  P.setNavSpan(P.parseTimeSpan("17 месяцев"));
  const p = P.navPage(P.cam.date);
  const дней = (p.end - p.start)/86400000;
  must(дней > 510 && дней < 525, `17 месяцев вышли ${дней} суток`);
  must(ISO(p.start).slice(0,7) === "2025-06" || ISO(p.start).slice(8,10) === "01",
       `окно в месяцах начато не с первого числа: ${ISO(p.start)}`);
  console.log(`  своё окно: 500 лет, 17 месяцев (${Math.round(дней)} суток — календарных), 90 минут`);
}

/* 7. Окно и скорость независимы */
{
  const { P } = поднять(undefined, "UTC");
  P.setNavSpan({ value: 1000, unit: "year" });
  P.setSpan(10*31557600);                                   // десять лет за экранную секунду
  must(P.navSpan().value === 1000 && P.navSpan().unit === "year",
       "скорость хода переставила окно оси");
  must(P.state.playback.spanSec === 10*31557600, "окно оси переставило скорость хода");
  P.setNavSpan({ value: 1, unit: "day" });
  must(P.state.playback.spanSec === 10*31557600, "смена окна сбила скорость");
  console.log(`  окно ${P.navSpanLabel()} и скорость ${P.state.playback.spanSec/31557600} лет/с — врозь`);
}

/* 8. Часы сцены держат и календарные границы */
{
  const A = поднять(undefined, "Europe/Moscow");
  A.P.cam.date = new Date(Date.UTC(2026, 7, 9, 1, 57));
  const url = A.P.currentSceneUrl();
  const B = поднять(url.slice(url.indexOf("#")), "America/Los_Angeles");
  B.P.setNavSpan({ value: 1, unit: "day" });
  const p = B.P.navPage(B.P.cam.date);
  must(ISO(p.start) === "2026-08-08T21:00:00Z",
       `в чужом поясе сутки начались в ${ISO(p.start)}, а не по часам сцены`);
  console.log(`  часы сцены: сутки считаются в UTC+3 и в браузере из Калифорнии`);
}

/* 9. Рука и ход двигают один и тот же миг */
{
  const { P } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 12, 0));
  P.setNavSpan({ value: 1, unit: "day" });
  P.startPlay();
  must(P.playing(), "ход не пошёл");
  P.navScrub(0.25);
  must(!P.playing(), "рука не остановила ход — миг тянут двое");
  const т = P.cam.date.getTime();
  must(P.показания(P.cam.date).h === 6, `четверть суток — это ${P.показания(P.cam.date).h} ч`);
  P.startPlay(); P.stopPlay();
  must(P.cam.date.getTime() === т, "остановка хода сдвинула миг");
  must(Math.abs(P.navPosition(P.cam.date, null) - 0.25) < 0.02,
       "ось показывает не тот миг, что у карты");
  console.log(`  один миг: рука гасит ход, ось и карта показывают одно`);
}

/* 10. Непрерывный жест через край — тот случай, ради которого ось и
   затевалась. Прежде страница пересчитывалась из уже сдвинутого мига, и
   каждое следующее движение пальца после перехода прыгало ещё на сутки:
   0.999 → 23:58, 1.0000 → 00:00, 1.0001 → следующие сутки, 1.0010 → ещё
   одни. Проверяется РЯД значений, а не один вызов: одиночный вызов эту
   беду не ловил. */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 12, 0));
  P.setNavSpan({ value: 1, unit: "day" });
  P.navGrab();                                   // палец лёг: страница закреплена
  const ряд = [0.999, 1.0000, 1.0001, 1.0010, 1.0100];
  const вышло = ряд.map(д => { P.navScrub(д); const ч = P.показания(P.cam.date);
                               return `${ч.dd} ${p2(ч.h)}:${p2(ч.mi)}`; });
  P.navRelease();
  const ждём = ["9 23:58", "10 00:00", "10 00:00", "10 00:01", "10 00:14"];
  must(вышло.join(" | ") === ждём.join(" | "),
       `жест через край: ${вышло.join(" | ")}\n       ждали: ${ждём.join(" | ")}`);
  /* и обратно тем же жестом — назад через ту же границу */
  P.navGrab();
  P.navScrub(-0.0001);
  const н = P.показания(P.cam.date);
  P.navRelease();
  must(н.dd === 9 && н.h === 23 && н.mi === 59, `назад вышло ${н.dd} ${н.h}:${н.mi}`);
  /* новый жест начинается от новой страницы — палец отпустили */
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  const п = P.показания(P.cam.date);
  must(п.dd === 9 && п.h === 12, `новый жест дал ${п.dd} ${п.h}:${п.mi}`);
  console.log(`  жест через край: ${вышло.join(", ")} — без прыжков на сутки`);
}
function p2(n){ return String(n).padStart(2, "0"); }

/* 11. Своё окно нормализуется: календарные меры целые, дробное уходит в
   часы, а окно длиной с историю Вселенной не принимается. */
{
  const { P } = поднять(undefined, "UTC");
  const н = (текст) => P.normalizeNavSpan(P.parseTimeSpan(текст));
  must(н("1.5 суток").unit === "hour" && н("1.5 суток").value === 36,
       `«1.5 суток» вышло ${JSON.stringify(н("1.5 суток"))}`);
  must(н("1.5 месяца").unit === "month" && Number.isInteger(н("1.5 месяца").value),
       `«1.5 месяца» вышло ${JSON.stringify(н("1.5 месяца"))}`);
  must(н("90 минут").unit === "minute" && н("90 минут").value === 90, "минуты испортились");
  must(н("500 лет").unit === "year" && н("500 лет").value === 500, "годы испортились");
  must(!н("1000000 лет"), "миллион лет принят — Date столько не держит");
  must(!н("10 секунд"), "десять секунд приняты — окно короче минуты бессмысленно");
  console.log(`  своё окно: 1.5 суток → 36 часов, календарные меры целые, пределы держатся`);
}

/* 12. Перевод часов. Часы бывают двух родов, и границы у них разные.
   25 октября 2026 в Амстердаме стрелки переводят назад: местные сутки
   длятся 25 часов. Часы устройства обязаны это знать — календарь у
   браузера есть. А сцена с заданным сдвигом нарочно живёт без перевода:
   она хранит то, чем пользовался автор, и её сутки ровно 24 часа. */
{
  const { P } = поднять(undefined, "Europe/Amsterdam");
  P.state.time.displayOffsetMin = null;                    // часы устройства
  P.cam.date = new Date(Date.UTC(2026, 9, 25, 10, 0));
  P.setNavSpan({ value: 1, unit: "day" });
  const p = P.navPage(P.cam.date);
  const часов = (p.end - p.start)/3600000;
  must(часов === 25, `в ночь перевода сутки вышли ${часов} часа, а они 25`);
  must(ISO(p.start) === "2026-10-24T22:00:00Z" && ISO(p.end) === "2026-10-25T23:00:00Z",
       `границы суток перевода: ${ISO(p.start)}…${ISO(p.end)}`);
  /* обычные сутки той же осени — ровно 24 часа */
  P.cam.date = new Date(Date.UTC(2026, 9, 20, 10, 0));
  must((P.navPage(P.cam.date).end - P.navPage(P.cam.date).start)/3600000 === 24,
       "обычные сутки перестали быть сутками");
  /* а сцена со своим сдвигом перевода не знает и знать не должна */
  P.state.time.displayOffsetMin = 120;
  P.cam.date = new Date(Date.UTC(2026, 9, 25, 10, 0));
  const c = P.navPage(P.cam.date);
  must((c.end - c.start)/3600000 === 24,
       `у сцены с заданными часами сутки стали ${(c.end - c.start)/3600000} ч`);
  P.state.time.displayOffsetMin = null;
  console.log(`  перевод часов: у часов устройства сутки перевода 25 ч, у сцены — свои 24`);
}

/* ── TIME-NAV 2: ход по плану «пройти столько-то за столько-то» ───────
   Человек говорит не «с какой скоростью», а что пройти и за сколько это
   показать. Скорость вычисляется и наружу не выходит. Проверяется
   поведение хода, а не вид меню: меню будет отдельно. */
function прокрутить(P, кадры){
  /* кадры — метки времени показа; ход берёт долю пути из НАСТОЯЩЕГО
     протёкшего времени, поэтому их частота значения иметь не должна */
  for (const ts of кадры){
    const f = globalThis.__кадр;
    if (f) { globalThis.__кадр = null; f(ts); }
  }
}

/* 13. Доля пути считается от начала и от протёкшего времени, а не от
   числа кадров: при разной частоте кадров в тот же миг показа карта
   обязана быть в том же месте пути. */
{
  /* Экземпляры поднимаем по очереди: кадры ловит общая подмена
     requestAnimationFrame, и двум картам сразу играть нельзя. */
  const прогон = (кадры) => {
    const { P, прокрутить: крутить } = поднять(undefined, "UTC");
    P.cam.date = new Date(Date.UTC(2026, 0, 1));
    P.state.playback.plan = { rangeSec: 6*3600, screenSec: 30 };
    P.startPlay();
    крутить(кадры);
    return P.cam.date.getTime();
  };
  const редко = прогон([0, 5000, 10000, 15000]);
  const часто = прогон([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000,
                        8000, 9000, 10000, 11000, 12000, 13000, 14000, 15000]);
  must(Math.abs(редко - часто) < 1000,
       `частота кадров изменила путь: ${new Date(редко).toISOString()} против ${new Date(часто).toISOString()}`);
  /* половина показа — половина пути */
  const ждём = Date.UTC(2026, 0, 1) + 0.5*6*3600*1000;
  must(Math.abs(редко - ждём) < 60000,
       `на середине показа миг ${new Date(редко).toISOString()}, ждали ${new Date(ждём).toISOString()}`);
  console.log(`  доля пути — от протёкшего времени: 4 кадра и 16 дают одно место`);
}

/* 14. Конец точен: чего бы ни делала выборка по дороге, последний миг —
   ровно тот, который просили. И ход сам останавливается. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.state.playback.plan = { rangeSec: 100*31557600, screenSec: 30 };
  P.startPlay();
  крутить([0, 10000, 20000, 30000, 30001]);
  must(!P.playing(), "ход не кончился по истечении показа");
  must(P.cam.date.getTime() === Date.UTC(2026, 0, 1) + 100*31557600*1000,
       `конец ${P.cam.date.toISOString()}, а просили ровно сто лет`);
  console.log(`  конец точен: ${P.cam.date.toISOString().slice(0,10)}`);
}

/* 15. Выборка: на коротком пути идём непрерывно, на длинном держим
   звёздную фазу — иначе суточное вращение прячет то, ради чего ход и
   затевался. Решает это карта сама, человек не выбирает. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  P.state.playback.plan = { rangeSec: 6*3600, screenSec: 30 };
  must(P.планРежим().фазой === false, "шесть часов за полминуты — а карта держит фазу");
  P.state.playback.plan = { rangeSec: 10000*31557600, screenSec: 60 };
  must(P.планРежим().фазой === true, "десять тысяч лет за минуту — а карта идёт непрерывно");

  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  const S0 = ((P.lst(P.cam.date, -37.6)%24)+24)%24;
  P.startPlay();
  крутить([0, 5000, 12000, 25000, 40000]);
  const S = ((P.lst(P.cam.date, -37.6)%24)+24)%24;
  const δ = Math.min(Math.abs(S - S0), 24 - Math.abs(S - S0));
  /* Держим фазу целым числом оборотов тела, а не «того же S». За тысячи
     лет между этими двумя величинами набегает расхождение — здесь около
     шести минут звёздного времени за шесть с половиной тысяч лет.
     ОТКУДА оно ровно берётся в нашей формуле gmst/lst, я не разбирал и
     объяснять не берусь: назвать это «прецессией» было бы догадкой, а
     звёздное время само определено через движущуюся точку равноденствия.
     Здесь закреплено НАБЛЮДАЕМОЕ расхождение: для глаза это доли градуса
     за весь показ, то есть небо не мельтешит, а полградуса за кадр было
     бы мельтешением. Источник расхождения — отдельный вопрос. */
  must(δ < 0.2, `звёздная фаза уехала на ${(δ*60).toFixed(0)} минут — небо будет мелькать`);
  must(P.cam.date.getUTCFullYear() > 2026 + 500,
       `за две трети показа прошло всего до ${P.cam.date.getUTCFullYear()} года`);
  console.log(`  выборка: коротко — непрерывно, долго — та же звёздная фаза `
            + `(ушла на ${(δ*3600).toFixed(0)} с за ${P.cam.date.getUTCFullYear()-2026} лет)`);
}

/* 16. Рука перехватывает ход немедленно и ставит точный миг. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.state.playback.plan = { rangeSec: 10000*31557600, screenSec: 60 };
  P.setNavSpan({ value: 1, unit: "day" });
  P.startPlay();
  крутить([0, 5000]);
  P.navGrab(); P.navScrub(0.25); P.navRelease();
  must(!P.playing(), "рука не остановила ход");
  must(P.state.playback.run === null, "остаток пути не забыт");
  must(Math.abs(P.navPosition(P.cam.date, null) - 0.25) < 0.02,
       "после перехвата миг не тот, куда поставила рука");
  console.log(`  перехват рукой: ход встал, миг ровно под пальцем`);
}

/* 17. Назад — то же самое, зеркально. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.state.playback.plan = { rangeSec: 1000*31557600, screenSec: 30 };
  P.state.playback.direction = -1;
  P.startPlay();
  крутить([0, 15000]);
  must(P.cam.date.getTime() < Date.UTC(2026, 0, 1), "назад время пошло вперёд");
  крутить([30000, 30001]);
  must(P.cam.date.getTime() === Date.UTC(2026, 0, 1) - 1000*31557600*1000,
       `конец назад ${P.cam.date.toISOString()}`);
  P.state.playback.direction = 1;
  console.log(`  назад: путь и конец зеркальны`);
}

/* 18. Два пути живут рядом, и хозяин у времени в каждый миг один:
   назвали план — идём планом, назвали скорость — прежним ходом. Так
   старое остаётся доступным, пока новое не проверено руками. */
{
  const { P } = поднять(undefined, "UTC");
  P.setPlayPlan(100*31557600, 30);
  must(P.state.playback.plan && P.планРежим(), "план не встал");
  /* Скорость называет РЕЦЕПТ явления, и вместе с ней снимается план:
     хозяин у времени в каждый миг один. Снимает его сам рецепт, а не
     setSpan: setSpan зовётся и при загрузке, и тогда он затирал бы
     умолчание оси. */
  const рецепт = (P.EVENTS || []).find(e => e.set && (e.set.span || e.set.sample));
  must(рецепт, "рецепта со своей скоростью не нашлось");
  P.showEvent(рецепт);
  must(P.state.playback.plan === null, "рецепт со своей скоростью не снял план");
  must(P.планРежим() === null, "после рецепта карта всё ещё идёт планом");
  /* А просто загрузка план не трогает — иначе ось обещала бы несделанное. */
  const свежая = поднять(undefined, "UTC");
  must(свежая.P.state.playback.plan, "загрузка затёрла умолчание плана");
  P.setPlayPlan(0, 60);
  must(P.state.playback.plan.screenSec === 60 &&
       P.state.playback.plan.rangeSec === 100*31557600,
       `нуль обязан значить «не трогать»: ${JSON.stringify(P.state.playback.plan)}`);
  must(P.планПодпись(P.state.playback.plan) === "100 лет за 1 мин",
       `сказано «${P.планПодпись(P.state.playback.plan)}»`);
  console.log(`  два пути рядом: план и скорость сменяют друг друга, хозяин один`);
}

/* 19. Ход по умолчанию идёт планом, а не прежней скоростью: ось
   показывает «100 лет за 30 с», и нажатие обязано делать это. Прежде
   план был пуст, ход уходил на прежний путь с последней скоростью — небо
   мельтешило, ползунок носился, а ось обещала другое. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  must(P.state.playback.plan, "плана по умолчанию нет — ось будет обещать несделанное");
  must(P.планРежим(), "по умолчанию ход идёт не планом");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.startPlay();
  крутить([0, 15000]);
  const прошло = (P.cam.date - Date.UTC(2026, 0, 1))/(31557600*1000);
  must(Math.abs(прошло - 50) < 2,
       `за половину показа прошло ${прошло.toFixed(1)} лет, ждали около пятидесяти`);
  console.log(`  умолчание: половина показа — ${прошло.toFixed(0)} лет из ста`);
}

/* 20. Быстрые движения. Мерило — не «сутки за кадр», а сколько ЭКРАННЫХ
   пикселей тело проходит между кадрами: при двадцати кадрах в секунду
   небо плавно, если объект сдвигается на пиксель, и мельтешит, если Луна
   прыгает через полэкрана. На ста годах за полминуты кадров шестьсот, а
   Луна обходит Землю больше тысячи раз — показать её движение нечем.
   Правило общее и без имён: ушло далеко несколько кадров подряд — не
   рисуем, пока не успокоится. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  P.cam.dome = false; P.cam.fov = 170; P.cam.altitudeDeg = 40;
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setPlayPlan(100*31557600, 30);
  P.startPlay();
  крутить([0, 100, 200, 300, 400, 500]);
  must(P.state.playback.fastHidden > 0,
       "на ста годах за полминуты не скрыто ни одного быстрого тела");
  const л = P.кадр().scene.luminaries;
  must(л.moon.glyph === "hidden" && л.moon.hiddenReason === "too-fast",
       `Луна на таком масштабе показана как «${л.moon.glyph}»`);
  /* Звёзды при этом никуда не делись: медленное показывать можно и нужно. */
  must(P.кадр().sky.moon && Number.isFinite(P.кадр().sky.moon.alt),
       "физика Луны пострадала — прятать надо показ, а не расчёт");

  /* Остановились — и всё возвращается само, безо всяких особых правил. */
  P.stopPlay(); P.rebuildFrame(); P.draw();
  must(P.state.playback.fastHidden === 0, "после остановки что-то осталось скрытым");
  must(P.кадр().scene.luminaries.moon.hiddenReason !== "too-fast",
       "Луна не вернулась после остановки");

  /* И на медленном ходу никто не прячется: шесть часов за полминуты —
     это плавное движение, его и показываем. */
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setPlayPlan(6*3600, 30);
  P.startPlay();
  крутить([0, 100, 200, 300, 400, 500]);
  must(P.state.playback.fastHidden === 0,
       "на шести часах за полминуты что-то спрятано, хотя движение плавное");
  P.stopPlay();
  console.log(`  быстрые движения: на ста годах Луна скрыта, на шести часах — нет, `
            + `после остановки возвращается сама`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nось времени: слушается');
if (fails) process.exit(1);
