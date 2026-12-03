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
                   "drawImage","clearRect","setLineDash","radii","setTransform","scale"])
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
  src += `\nglobalThis.__p={state,cam,opt,солнечныйСдвигЗаОборот,EARTH_BODY,SID_DAY,SID_DAY_МС,сдвинутьНаШаг,ШАГИ,createEarthObserver,createMoonObserver,currentScene,encodeScene,decodeScene,applyScene,
          currentSceneUrl,applySceneFromLocation,кадр:()=>frame,syncTimeInputs,показания,
          navPage,navPosition,navScrub,setNavSpan,navSpan,navSpanLabel,ШАГИ,
          navGrab,navRelease,
          parseTimeSpan,startPlay,stopPlay,setSpan,playing:()=>state.playback.running,
          lst,showEvent,setTimeScale,блинкШагом,крупныйШаг,разобратьШаг,startBlink,stopBlink,ШАГИ,navSpanLabel,tr,setLang,formatDuration,setTimeStep,stepTime,шагПодпись,сдвинутьНаШаг,
          EVENTS:window.EVENTS,opt,cmpDate:()=>state.time.comparisonInstant,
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

/* 16. Рука перехватывает ход немедленно и ставит точный миг. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setTimeScale(P.ШАГИ.find(x => x.id === "6h"));
  P.setNavSpan({ value: 1, unit: "day" });
  P.startPlay();
  крутить([0, 5000]);
  P.navGrab(); P.navScrub(0.25); P.navRelease();
  must(!P.playing(), "рука не остановила ход");
  must(Math.abs(P.navPosition(P.cam.date, null) - 0.25) < 0.02,
       "после перехвата миг не тот, куда поставила рука");
  console.log(`  перехват рукой: ход встал, миг ровно под пальцем`);
}

/* 17. Назад — то же самое, зеркально: ход идёт и не кончается сам. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  P.cam.date = new Date(Date.UTC(2026, 0, 1));
  P.setTimeScale(P.ШАГИ.find(x => x.id === "6h"));
  P.state.playback.direction = -1;
  P.startPlay();
  крутить([0, 15000]);
  must(P.cam.date.getTime() < Date.UTC(2026, 0, 1), "назад время пошло вперёд");
  const назад = Date.UTC(2026, 0, 1) - P.cam.date.getTime();
  крутить([30000, 45000]);
  must(Date.UTC(2026, 0, 1) - P.cam.date.getTime() > назад,
       "ход назад остановился сам, хотя его никто не останавливал");
  P.stopPlay();
  P.state.playback.direction = 1;
  console.log(`  назад: путь и конец зеркальны`);
}

/* 19. Прибор: одна величина Δt. Удержание идёт ходом, пока не отпустят;
   нажатие переносит ровно на промежуток, без хода и промежуточных
   кадров. Крупный шаг вдобавок отмечает прежнюю эпоху. */
{
  const { P, прокрутить: крутить } = поднять(undefined, "UTC");
  /* Масштаб хода — одно слово, и оно же окно ручной оси. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1y"));
  must(P.navSpan().unit === "year", "масштаб хода не задал окно оси");
  must(P.state.playback.spanSec === 31557600, "масштаб хода не задал ход");
  /* И плана в состоянии нет вовсе: старая машина «пройти столько-то за
     столько-то» удалена, а не спрятана. */
  must(!("plan" in P.state.playback), "план вернулся в состояние хода");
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
    const п = P.ШАГИ.find(x => x.id === метка);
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

  const зв = прогон("sid");
  must(зв.снимков >= 8 && зв.снимков <= 16,
       `за десять секунд показа ${зв.снимков} снимков — ритм не тот`);
  must(Math.abs(зв.δфаза) < 0.01,
       `звёздные сутки: звёздное время уехало на ${(зв.δфаза*60).toFixed(1)} мин — звёзды не стоят`);
  const ждём = -зв.снимков*(24 - 86164.0905/3600);
  must(Math.abs(зв.δчасы - ждём) < 0.05,
       `звёздные сутки: часы ушли на ${(зв.δчасы*60).toFixed(0)} мин, ждали ${(ждём*60).toFixed(0)}`);

  /* И только они идут снимками: у обычных суток выборки нет вовсе. */
  const сут = P.ШАГИ.find(x => x.id === "1d");
  must(!сут.sample, "у обычных суток появилась выборка — снимки вместо хода");
  must(!P.ШАГИ.some(x => /солнечн|apparent/i.test(JSON.stringify(x.подпись))),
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
  P.setTimeScale(P.ШАГИ.find(x => x.id === "sid"));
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
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  P.stepTime(+1);
  must((P.cam.date - Date.UTC(2026, 7, 9, 21, 0))/1000 === 86400,
       `суточный шаг ${(P.cam.date - Date.UTC(2026,7,9,21,0))/1000} с`);
  must(P.cam.date.getUTCHours() === 21, "часы после суточного шага уехали");

  /* Подпись обязана говорить выбранное: у «суток» и «з.суток» окно одно,
     и по величине их не различить. */
  must(P.navSpanLabel() === "сутки", `подпись «${P.navSpanLabel()}»`);
  P.setTimeScale(P.ШАГИ.find(x => x.id === "sid"));
  must(P.navSpanLabel() === "з.сутки", `после звёздных суток подпись «${P.navSpanLabel()}»`);
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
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

/* ── Звёздные сутки: один владелец на всех ────────────────────────────
   Период вращения Земли был записан четырьмя независимыми литералами —
   в органах времени и трижды в оси. Четыре копии одного физического
   числа, которые нечему держать вместе: разошлись бы молча.

   Теперь он один и живёт в физике тела (lib/geom.js, EARTH_BODY), рядом
   с таким же периодом Луны. Проверяется не «значение равно 86164090.5»
   — это была бы пятая копия, — а что ВСЕ потребители берут его из
   одного места и что шаг остаётся прежним. */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  /* физика тела говорит одно и то же и наблюдателю, и оси */
  const земной = P.EARTH_BODY.rotationPeriodMs;
  must(Math.abs(земной - 86164090.5) < 1e-6,
       `звёздные сутки стали ${земной} мс`);
  must(P.SID_DAY === земной, "time.js взял период не у физики тела");
  must(P.SID_DAY_МС === земной, "ось времени взяла период не у физики тела");
  const набл = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
  must(набл.rotationPeriodMs === земной, "земной наблюдатель не знает своего периода");
  /* и шаг «з.сутки» остаётся тем же: 23:56:04.09 */
  const шаг = P.ШАГИ.find(ш => ш.id === "sid");
  const t0 = Date.UTC(2026, 7, 13, 16, 13);
  const дт = +P.сдвинутьНаШаг(new Date(t0), шаг.step, +1) - t0;
  must(дт === Math.round(земной), `шаг «з.сутки» стал ${дт} мс вместо ${Math.round(земной)}`);
  const ч = Math.floor(дт/3600000), м = Math.floor((дт % 3600000)/60000), с = (дт % 60000)/1000;
  must(ч === 23 && м === 56 && Math.abs(с - 4.09) < 0.01,
       `шаг вышел ${ч}:${м}:${с.toFixed(2)}, ждали 23:56:04.09`);
  /* дрейф солнечных часов за шаг — прежний */
  const сдвиг = P.солнечныйСдвигЗаОборот(t0, набл);
  must(Math.abs(сдвиг.оборотМс - земной) < 1e-6, "сдвиг считается по чужому обороту");
  console.log(`  звёздные сутки: один владелец, шаг ${ч}ч ${м}м ${с.toFixed(2)}с`);
}

/* ── Насколько уезжают солнечные часы за оборот ───────────────────────
   Шаг «звёздные сутки» двигает абсолютное время вперёд, а часы на оси —
   назад: небо вернулось, Солнце ушло. Величина считается АСТРОНОМИЕЙ —
   часовой угол Солнца в t и в t плюс оборот, — а не вычитанием суток из
   периода вращения. Разница видна: вычитание дало бы одно и то же число
   круглый год, а на деле оно ходит от 3м34с в сентябре до 4м26с в
   декабре. Средние 3м56с — лишь одно значение из этого хода. */
{
  const { P } = поднять(undefined, "Europe/Moscow");
  const мск = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
  const секунд = (t, о) => -P.солнечныйСдвигЗаОборот(t, о).градусы/15*3600;
  /* Знак: солнечные часы ОТСТАЮТ, сдвиг отрицателен. */
  must(P.солнечныйСдвигЗаОборот(Date.UTC(2026,7,13,16,13), мск).градусы < 0,
       "сдвиг вышел положительным — часы должны отставать");
  /* Ход по году: минимум в сентябре, максимум в декабре, и средние 3м56с
     где-то между. Числа из настоящей астрономии, а не из константы. */
  const сент = секунд(Date.UTC(2026, 8, 16, 12), мск);
  const дек  = секунд(Date.UTC(2026, 11, 22, 12), мск);
  const нояб = секунд(Date.UTC(2026, 10, 3, 12), мск);
  must(сент > 200 && сент < 220, `сентябрь: ${сент.toFixed(1)} с, ждали около 215`);
  must(дек > 255 && дек < 275, `декабрь: ${дек.toFixed(1)} с, ждали около 266`);
  must(Math.abs(нояб - 236) < 6, `начало ноября: ${нояб.toFixed(1)} с, ждали около 236`);
  must(дек - сент > 40, `ход за год всего ${(дек-сент).toFixed(1)} с — величина будто прибита`);
  /* От места сдвиг не зависит: это про Солнце и оборот, а не про широту. */
  const кито = P.createEarthObserver({ latitudeDeg: -0.18, longitudeEastDeg: -78.47 });
  must(Math.abs(секунд(Date.UTC(2026,7,13,16,13), кито)
              - секунд(Date.UTC(2026,7,13,16,13), мск)) < 0.5,
       "сдвиг зависит от места, а не должен");
  /* Луна: своё число, и оно НЕ близко к земному — никакой константы. */
  const луна = P.createMoonObserver({ latitudeDeg: 8.5, longitudeEastDeg: 31.4 });
  const л = P.солнечныйСдвигЗаОборот(Date.UTC(2026,7,13,16,13), луна);
  must(Math.abs(л.градусы) > 20 && Math.abs(л.градусы) < 30,
       `Луна: сдвиг ${л.градусы.toFixed(2)}°, ждали около −25°`);
  must(Math.abs(л.оборотМс - 2360591500) < 1e7, `оборот Луны ${(л.оборотМс/86400000).toFixed(2)} сут`);
  console.log(`  сдвиг солнечных часов: сентябрь ${сент.toFixed(0)} с, ноябрь ${нояб.toFixed(0)} с, `
            + `декабрь ${дек.toFixed(0)} с; Луна ${л.градусы.toFixed(1)}°`);
}

console.log(fails ? `\nитог: ПРОВАЛОВ ${fails}` : '\nось времени: слушается');
if (fails) process.exit(1);
