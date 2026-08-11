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
          navPage,navPosition,navScrub,setNavSpan,navSpan,navSpanLabel,ШАГИ,
          navGrab,navRelease,normalizeNavSpan,
          parseTimeSpan,parseSpan,startPlay,stopPlay,setSpan,playing:()=>state.playback.running,
          планРежим,планСпособ,мигСТойЖеФазой,lst,setPlayPlan,планПодпись,showEvent,setTimeScale,блинкШагом,крупныйШаг,разобратьШаг,startBlink,stopBlink,ШАГИ,navSpanLabel,setTimeStep,stepTime,шагПодпись,сдвинутьНаШаг,
          EVENTS:window.EVENTS,opt,cmpDate:()=>cmpDate,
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
  P.state.playback.plan = { rangeSec: 31557600, screenSec: 30 };
  P.startPlay();
  крутить([0, 10000, 20000, 30000, 30001]);
  must(!P.playing(), "ход не кончился по истечении показа");
  must(P.cam.date.getTime() === Date.UTC(2026, 0, 1) + 31557600*1000,
       `конец ${P.cam.date.toISOString()}, а просили ровно год`);
  console.log(`  конец точен: ${P.cam.date.toISOString().slice(0,10)}`);
}

/* 14б. Быстрее предела фильма не делаем: карта отмечает нынешний миг,
   переходит ровно в конечный и показывает разницу сравнением. Никаких
   промежуточных кадров, удержания фазы и подавления быстрых тел. */
{
  const { P } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.state.playback.plan = { rangeSec: 100*31557600, screenSec: 30 };
  P.startPlay();
  must(!P.playing(), "на сто лет за полминуты пущен фильм");
  must(P.cam.date.getTime() === Date.UTC(2026, 0, 1) + 100*31557600*1000,
       `перешли не в конец: ${P.cam.date.toISOString()}`);
  must(P.opt.cmp === true, "сравнение не включилось");
  must(P.cmpDate() && P.cmpDate().getUTCFullYear() === 2026,
       `отмечен не исходный миг: ${P.cmpDate()}`);
  must(P.state.playback.fastHidden === 0 || !P.state.playback.fastHidden,
       "в сравнении что-то подавлено — а показывать надо точное состояние");
  /* ручная ось после перехода жива и показывает цель */
  P.setNavSpan({ value: 100, unit: "year" });
  const стр = P.navPage(P.cam.date);
  must(P.cam.date >= стр.start && P.cam.date <= стр.end, "ось не показывает цель");
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  must(Math.abs(P.navPosition(P.cam.date, null) - 0.5) < 0.02, "ось после перехода не тянется");
  P.opt.cmp = false;
  console.log(`  сравнение: 2026 → ${new Date(Date.UTC(2126,0,1)).getUTCFullYear()}, `
            + `ось жива, ничего не подавлено`);
}

/* 15. В пределах анимации ход идёт непрерывно: удерживать фазу незачем,
   потому что быстрее года за минуту фильма мы вообще не делаем. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  P.state.playback.plan = { rangeSec: 6*3600, screenSec: 30 };
  must(P.планСпособ() === "animate" && P.планРежим().фазой === false,
       "шесть часов за полминуты — а карта не идёт непрерывно");
  P.state.playback.plan = { rangeSec: 31557600, screenSec: 60 };
  must(P.планСпособ() === "animate", "год за минуту — граница, и это ещё фильм");
  must(P.планРежим().фазой === false, "на границе анимации карта держит фазу");
  P.state.playback.plan = { rangeSec: 10*31557600, screenSec: 60 };
  must(P.планСпособ() === "compare", "десять лет за минуту — фильма уже не выходит");
  console.log(`  способ: 6 часов и год за минуту — фильм, десять лет — сравнение`);
}

/* 16. Рука перехватывает ход немедленно и ставит точный миг. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.state.playback.plan = { rangeSec: 6*3600, screenSec: 30 };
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
  P.state.playback.plan = { rangeSec: 6*3600, screenSec: 30 };
  P.state.playback.direction = -1;
  P.startPlay();
  крутить([0, 15000]);
  must(P.cam.date.getTime() < Date.UTC(2026, 0, 1), "назад время пошло вперёд");
  крутить([30000, 30001]);
  must(P.cam.date.getTime() === Date.UTC(2026, 0, 1) - 6*3600*1000,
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
  /* В приборе плана нет вовсе: ход снова непрерывный, со своим
     масштабом. Путь по плану остаётся в коде для стендов и разбора. */
  const свежая = поднять(undefined, "UTC");
  must(свежая.P.state.playback.plan === null, "прибор снова завёл план");
  P.setPlayPlan(0, 60);
  must(P.state.playback.plan.screenSec === 60 &&
       P.state.playback.plan.rangeSec === 100*31557600,
       `нуль обязан значить «не трогать»: ${JSON.stringify(P.state.playback.plan)}`);
  must(P.планПодпись(P.state.playback.plan) === "100 лет за 1 мин",
       `сказано «${P.планПодпись(P.state.playback.plan)}»`);
  console.log(`  два пути рядом: план и скорость сменяют друг друга, хозяин один`);
}

/* 19. Прибор: одна величина Δt. Удержание идёт ходом, пока не отпустят;
   нажатие переносит ровно на промежуток, без хода и промежуточных
   кадров. Крупный шаг вдобавок отмечает прежнюю эпоху. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  /* Масштаб хода — одно слово, и оно же окно ручной оси. */
  P.setTimeScale(P.ШАГИ.find(x => x.label === "год"));
  must(P.navSpan().unit === "year", "масштаб хода не задал окно оси");
  must(P.state.playback.spanSec === 31557600, "масштаб хода не задал ход");
  must(P.state.playback.plan === null, "ход снова пошёл планом");
  /* Ход идёт, пока не остановят: конца у него нет. */
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.startPlay();
  /* Кадры подряд: ход считает по прошедшему между кадрами, и разрыв
     больше четверти секунды не засчитывается целиком — так сделано
     нарочно, чтобы после свёрнутой вкладки время не прыгало. */
  крутить(Array.from({length: 60}, (_, i) => i*250));
  must(P.playing(), "ход сам остановился — а конца у него быть не должно");
  const прошло = (P.cam.date - Date.UTC(2026, 0, 1))/(31557600*1000);
  must(прошло > 0.5 && прошло < 1.2,
       `за пятнадцать секунд показа прошло ${прошло.toFixed(2)} года, ждали около трёх четвертей`);
  P.stopPlay();

  /* Крупный шаг: ни хода, ни промежуточных кадров. */
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setTimeStep({ years: 100 });
  P.stepTime(+1);
  must(!P.playing(), "шаг запустил ход");
  must(P.cam.date.getUTCFullYear() === 2126, `шаг привёл в ${P.cam.date.getUTCFullYear()}`);
  must(P.opt.cmp === true && P.cmpDate().getUTCFullYear() === 2026,
       "прежний миг не отмечен для сравнения");
  P.stepTime(+1);
  must(P.cam.date.getUTCFullYear() === 2226, "второй шаг не сделал следующие сто лет");
  P.stepTime(-1);
  must(P.cam.date.getUTCFullYear() === 2126, "шаг назад не вернул");
  P.opt.cmp = false;
  console.log(`  прибор: ход без конца, шаг веком — 2026 → 2126 → 2226 → 2126`);
}

/* 21. Компаратор эпох: снимки обязаны быть сопоставимы. Прибавь ровно
   тысячу календарных лет — и Земля повёрнута иначе; всё небо прыгает
   разом, и за этим общим сдвигом не разглядеть ни собственных движений,
   ни изменения самой картины. Второй снимок приводится к той же местной
   звёздной фазе, что и первый. */
{
  const { P } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  const фаза = (d) => ((P.lst(d, -P.state.observer.longitudeEastDeg)%24)+24)%24;
  const разница = (a, b) => { const δ = Math.abs(фаза(a) - фаза(b));
                              return Math.min(δ, 24 - δ); };
  for (const шаг of [100, 1000, 10000]){
    P.cam.date = new Date(Date.UTC(2026, 7, 9, 17, 30));
    P.setTimeStep({ years: шаг });
    const было = new Date(P.cam.date);
    P.stepTime(+1);
    must(разница(P.cam.date, было) < 0.02,
         `${шаг} лет: фазы разошлись на ${(разница(P.cam.date, было)*60).toFixed(1)} мин`);
    /* Шаг календарный: разницу считаем по годам календаря, а не делением
       на юлианский год — иначе високосные правила сами дают неделю
       расхождения на тысяче лет, и приведение тут ни при чём.
       Приведение уводит не больше чем на полсуток. */
    must(P.cam.date.getUTCFullYear() - было.getUTCFullYear() === шаг,
         `${шаг} лет: пришли в ${P.cam.date.getUTCFullYear()} из ${было.getUTCFullYear()}`);
    const сутокОтКалендаря = Math.abs(
      P.cam.date.getTime() - Date.UTC(было.getUTCFullYear() + шаг, 7, 9, 17, 30))/86400000;
    must(сутокОтКалендаря < 0.51,
         `${шаг} лет: приведение увело на ${сутокОтКалендаря.toFixed(2)} суток`);
    must(P.cmpDate() && P.cmpDate().getTime() === было.getTime(),
         `${шаг} лет: образцом стала не прежняя эпоха`);
    P.opt.cmp = false;
  }
  /* И каждый следующий шаг делает прежнюю эпоху образцом: мигаем всегда
     между двумя соседними. */
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 17, 30));
  P.setTimeStep({ years: 100 });
  P.stepTime(+1); const б1 = new Date(P.cam.date);
  P.stepTime(+1);
  must(P.cmpDate().getTime() === б1.getTime(), "образцом осталась позапрошлая эпоха");
  must(P.cam.date.getUTCFullYear() === 2226, `второй шаг привёл в ${P.cam.date.getUTCFullYear()}`);
  P.opt.cmp = false;
  console.log(`  компаратор: 100, 1000 и 10 000 лет — фаза сходится, образец соседний`);
}

/* 22. Звёздные сутки — единственный промежуток, который идёт снимками, а
   не непрерывно: оборот относительно ЗВЁЗД, 23ч56м04с. Звёзды стоят как
   вкопанные, а часы уползают почти на четыре минуты за снимок. Отдельных
   «солнечных суток» в списке нет: шаг у них тот же, что у «суток», и
   двумя строками одно и то же только путало. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  const фаза = (d) => ((P.lst(d, -37.6)%24)+24)%24;
  const часы = (d) => d.getUTCHours() + d.getUTCMinutes()/60 + d.getUTCSeconds()/3600;

  const прогон = (метка) => {
    const п = P.ШАГИ.find(x => x.full === метка || x.label === метка);
    must(п && п.sample, `в списке нет «${метка}»`);
    P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
    P.setTimeScale(п);
    must(P.state.playback.sampleStepSec === п.sample,
         `«${метка}»: шаг выборки ${P.state.playback.sampleStepSec}`);
    const было = new Date(P.cam.date);
    P.startPlay();
    /* Снимок висит на экране, а не мелькает: за секунду показа их
       считанные штуки, а не шестьдесят. */
    крутить(Array.from({length: 40}, (_, i) => i*250));
    const снимков = Math.round((P.cam.date - было)/(п.sample*1000));
    P.stopPlay();
    return { снимков, δфаза: фаза(P.cam.date) - фаза(было),
             δчасы: часы(P.cam.date) - часы(было) };
  };

  const зв = прогон("звёздные сутки");
  must(зв.снимков >= 8 && зв.снимков <= 16,
       `за десять секунд показа ${зв.снимков} снимков — ритм не тот`);
  must(Math.abs(зв.δфаза) < 0.01,
       `звёздные сутки: звёздное время уехало на ${(зв.δфаза*60).toFixed(1)} мин — звёзды не стоят`);
  const ждём = -зв.снимков*(24 - 86164.0905/3600);
  must(Math.abs(зв.δчасы - ждём) < 0.05,
       `звёздные сутки: часы ушли на ${(зв.δчасы*60).toFixed(0)} мин, ждали ${(ждём*60).toFixed(0)}`);

  /* И только они идут снимками: у обычных суток выборки нет вовсе. */
  const сут = P.ШАГИ.find(x => x.label === "сутки");
  must(!сут.sample, "у обычных суток появилась выборка — снимки вместо хода");
  must(!P.ШАГИ.some(x => x.full === "солнечные сутки"),
       "«солнечные сутки» вернулись в список — это те же сутки");
  console.log(`  звёздные сутки: часы ушли на ${(зв.δчасы*60).toFixed(0)} мин `
            + `при неподвижных звёздах, ${зв.снимков} снимков`);
}

/* 22a. Разбор промежутка словами. Шесть полей заполнять неудобно, а
   строка — одно движение; но за удобство платят строгостью разбора:
   непонятое обязано быть отказом, а не «примерно столько». */
{
  const { P } = поднять(undefined, "UTC");
  const р = (т) => P.разобратьШаг(т);
  const равно = (т, ж) => {
    const ш = р(т);
    must(ш, `«${т}» не разобрано`);
    for (const [k, v] of Object.entries(ж))
      must(ш[k] === v, `«${т}»: ${k} = ${ш[k]}, ждали ${v}`);
    for (const [k, v] of Object.entries(ш))
      if (!(k in ж)) must(!v, `«${т}»: лишнее ${k} = ${v}`);
  };
  равно("37 лет", { years: 37 });
  равно("1 год 2 месяца", { years: 1, months: 2 });
  равно("3 дня 12 часов", { days: 3, hours: 12 });
  равно("1ч30м", { hours: 1, minutes: 30 });
  равно("1:30", { hours: 1, minutes: 30 });
  равно("45 секунд", { seconds: 45 });
  равно("2 недели", { days: 14 });
  равно("1y 2mo 3d 4h 5m", { years: 1, months: 2, days: 3, hours: 4, minutes: 5 });
  равно("з.сутки", { sidereal: 1 });
  /* Дробное в точных мерах законно и раскладывается по местам. */
  равно("0.5 сут", { hours: 12 });
  равно("1.5 часа", { hours: 1, minutes: 30 });
  /* Порядок частей значения не имеет: складываем, а не читаем по шаблону. */
  равно("30м 1ч", { hours: 1, minutes: 30 });
  /* А дробного календаря не бывает — и мы это говорим отказом. */
  for (const плохое of ["", "завтра", "1.5 месяца", "полтора часа", "5", "-3 часа",
                        "1 год назад", "0 часов"])
    must(р(плохое) === null, `«${плохое}» разобрано как ${JSON.stringify(р(плохое))}`);
  console.log(`  разбор строкой: «1ч30м», «1:30», «1y 2mo 3d», «0.5 сут» → 12 ч; непонятое отвергнуто`);
}

/* 23. Шаг вместо хода. Смотреть можно и без пуска: «‹» и «›» двигают
   время ровно на выбранное, снимок за снимком. На звёздных сутках шаг
   равен им, а не календарной странице, — в этом вся разница. */
{
  const { P } = поднять(undefined, "UTC");
  Object.assign(P.state.observer, { latitudeDeg: 55.75, longitudeEastDeg: 37.6 });
  const фаза = (d) => ((P.lst(d, -37.6)%24)+24)%24;

  P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
  P.setTimeScale(P.ШАГИ.find(x => x.full === "звёздные сутки"));
  const было = new Date(P.cam.date);
  P.stepTime(+1);
  const шаг = (P.cam.date - было)/1000;
  must(Math.abs(шаг - 86164.0905) < 1,
       `шаг звёздными сутками вышел ${шаг.toFixed(0)} с`);
  must(Math.abs(фаза(P.cam.date) - фаза(было)) < 0.005,
       "после шага звёздными сутками звёзды сдвинулись");
  P.stepTime(-1);
  must(Math.abs(P.cam.date - было) < 1000, "шаг назад не вернул");

  /* Обычные сутки — ровно 24 часа, и часы стоят на месте. Время ставим
     заново: шаг туда-обратно оставляет миллисекунду округления. */
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
  P.setTimeScale(P.ШАГИ.find(x => x.label === "сутки"));
  P.stepTime(+1);
  must((P.cam.date - Date.UTC(2026, 7, 9, 21, 0))/1000 === 86400,
       `суточный шаг ${(P.cam.date - Date.UTC(2026,7,9,21,0))/1000} с`);
  must(P.cam.date.getUTCHours() === 21, "часы после суточного шага уехали");

  /* Подпись обязана говорить выбранное: у «суток» и «з.суток» окно одно,
     и по величине их не различить. */
  must(P.navSpanLabel() === "сутки", `подпись «${P.navSpanLabel()}»`);
  P.setTimeScale(P.ШАГИ.find(x => x.full === "звёздные сутки"));
  must(P.navSpanLabel() === "з.сутки", `после звёздных суток подпись «${P.navSpanLabel()}»`);
  P.setTimeScale(P.ШАГИ.find(x => x.label === "сутки"));
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
  P.stepTime(+1);
  must(P.cam.date.getUTCDate() === 10, `страница дала ${P.cam.date.toISOString()}`);
  /* И ход при шаге останавливается: рука главнее. */
  P.startPlay(); P.stepTime(+1);
  must(!P.playing(), "шаг не остановил ход");
  console.log(`  шаг вместо хода: звёздные сутки 86164 с при неподвижных звёздах, `
            + `обычные 86400 при неподвижных часах`);
}

/* 24. Шаг времени календарный, а не в секундах. Месяц и год не имеют
   постоянной длины, и складывать их в миллисекундах — врать тем сильнее,
   чем дальше эпоха. Правило на спорных датах названо вслух: нет такого
   числа в новом месяце — берём последнее существующее. */
{
  const { P } = поднять(undefined, "UTC");
  const где = (г, м, д, ч = 12) => new Date(Date.UTC(г, м, д, ч));
  const шагнуть = (от, ш, знак = 1) => {
    P.cam.date = new Date(от); P.syncTimeInputs();
    P.setTimeStep(ш);
    P.stepTime(знак);
    return P.cam.date.toISOString().slice(0, 10);
  };
  must(шагнуть(где(2026, 7, 10), { months: 1 }) === "2026-09-10",
       `10 августа + месяц = ${шагнуть(где(2026,7,10), { months: 1 })}`);
  must(шагнуть(где(2026, 7, 10), { years: 1 }) === "2027-08-10",
       "10 августа + год ушло не на то же число");
  /* Спорные даты: 29 февраля и 31 января. */
  must(шагнуть(где(2024, 1, 29), { years: 1 }) === "2025-02-28",
       `29.02.2024 + год = ${шагнуть(где(2024,1,29), { years: 1 })}`);
  must(шагнуть(где(2026, 0, 31), { months: 1 }) === "2026-02-28",
       `31.01.2026 + месяц = ${шагнуть(где(2026,0,31), { months: 1 })}`);
  must(шагнуть(где(2024, 0, 31), { months: 1 }) === "2024-02-29",
       "в високосный год 31 января + месяц дало не 29 февраля");
  must(шагнуть(где(2026, 11, 31), { months: 1 }) === "2027-01-31",
       "через новый год месяц шагает неверно");
  /* Назад — тем же правилом. */
  must(шагнуть(где(2025, 1, 28), { years: 1 }, -1) === "2024-02-28",
       "шаг назад на год сбился");
  /* Составной шаг и звёздные сутки. */
  must(шагнуть(где(2026, 7, 10), { years: 2, months: 3 }) === "2028-11-10",
       "два года три месяца сложились неверно");
  P.cam.date = где(2026, 7, 10); P.syncTimeInputs();
  P.setTimeStep({ sidereal: 1 });
  const до = new Date(P.cam.date);
  P.stepTime(+1);
  must(Math.abs((P.cam.date - до)/1000 - 86164.0905) < 1,
       `звёздные сутки шагнули ${(P.cam.date - до)/1000} с`);
  /* Подпись говорит шаг словами, а пустой шаг не двигает времени. */
  must(P.шагПодпись({ years: 2, months: 3 }) === "2 г 3 мес",
       `подпись «${P.шагПодпись({ years: 2, months: 3 })}»`);
  P.setTimeStep({});
  const стоит = new Date(P.cam.date);
  P.stepTime(+1);
  must(P.cam.date.getTime() === стоит.getTime(), "пустой шаг сдвинул время");
  console.log(`  шаг календарный: 31.01 + мес → 28.02, 29.02 + год → 28.02, `
            + `2 г 3 мес и звёздные сутки`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nось времени: слушается');
if (fails) process.exit(1);
