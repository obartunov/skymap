/* Требование к уточнению: общий решатель обязан бить в миг события, а не
   в узел выборки.

   ── Откуда это требование ────────────────────────────────────────────
   Когда-то солнечные пути имели два своих решателя: пересечениеГоризонта
   (деление пополам) и вершина (золотое сечение). При них стоял
   комментарий, объяснявший, зачем они: «без него событие промахивается
   на полшага выборки, а при десятиминутном шаге это полтора градуса по
   азимуту».

   Функции удалены — общий find.js делает то же самое и не хуже (замер
   ниже). Но ИСТОРИЯ должна была пережить удаление: числа из неё —
   единственное, что объясняет, почему у решателя вообще есть уточнение
   и почему его нельзя выбросить ради простоты. Поэтому она здесь, и
   здесь же проверяется.

   Замер, на котором принято решение (заход Солнца, пять мест от Кито до
   Тромсё, четыре опорные даты года):
       старое деление пополам        ошибка < 0.01 с
       общий find.js                 ошибка < 0.35 с при шаге 600, 1800
                                     и 3600 с — грубость выборки на неё
                                     не влияет
       промах по азимуту у общего    < 0.0015°
       кульминация: вершина() и findExtremum — одно золотое сечение,
       расхождение по высоте порядка 1e-13°
   Секунда времени у горизонта — это около 0.004° азимута; ошибка общего
   решателя на порядок меньше толщины линии. */
import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

class FakeCtx { constructor(){ this.canvas = {}; } measureText(){ return { width: 7 }; }
  createRadialGradient(){ return { addColorStop(){} }; }
  createLinearGradient(){ return { addColorStop(){} }; } }
for (const m of ["save","restore","beginPath","closePath","moveTo","lineTo","arc","ellipse",
                 "rect","fill","stroke","fillRect","fillText","strokeText","clip","translate",
                 "rotate","scale","setTransform","clearRect","drawImage","setLineDash"])
  FakeCtx.prototype[m] = function(){};
const L = {};
const mk = (id) => ({ id, dataset:{}, style:{ setProperty(){}, removeProperty(){} }, value:'',
  textContent:'', innerHTML:'', children:[], hidden:false, checked:false, disabled:false,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){ return false; } },
  clientWidth:390, clientHeight:780, width:0, height:0,
  addEventListener(e,f){ (L[id] ||= {})[e] = f; }, removeEventListener(){},
  setAttribute(){}, removeAttribute(){}, getAttribute(){ return null; },
  getContext: () => new FakeCtx(), setPointerCapture(){}, blur(){}, focus(){},
  closest(){ return null; }, appendChild(){}, querySelector(){ return null; },
  querySelectorAll(){ return []; },
  getBoundingClientRect: () => ({ left:0, top:0, width:390, height:780, right:390, bottom:780 }) });
const els = {}; const cvs = mk('sky');
global.document = { getElementById: id => id === 'sky' ? cvs : (els[id] ||= mk(id)),
  createElement: () => mk('x'), body: mk('body'), documentElement: mk('html'),
  addEventListener(){}, querySelector(){ return null; }, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
Object.defineProperty(global, 'isSecureContext', { value: true, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};

let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA','globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,setInputViewport,findEvent,createEarthObserver,
  deriveSkyContext,horizontalIn,sunSeen,julianDay,findExtremum,SUN_RISE_ALT_DEG,порогВысоты,рефракцияГрад,createMoonObserver,
  setInputViewport,rebuildFrame,deriveFrame,кадр:()=>frame,ofDateToCamera,
  EVENTS:window.EVENTS,showEvent,state,cam,setRefraction,project};`;
new Function(src)();
const P = globalThis.__p;
P.setInputViewport({ w:1170, h:2340, cssW:390, cssH:780, dpr:3, topInset:0, botInset:0 });

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };

const СОЛНЦЕ = { kind: "body", name: "sun" };
const место = (мс) => {
  const д = new Date(мс);
  const ctx = P.deriveSkyContext(д, P.state.observer);
  const s = P.sunSeen(P.julianDay(д), P.state.observer);
  return P.horizontalIn(ctx, s.ra, s.dec, true);
};
const alt = (мс) => место(мс).alt;
const встать = (ш, д) => {
  P.state.observer = P.createEarthObserver({ latitudeDeg: ш, longitudeEastDeg: д });
  P.cam.lat = ш; P.cam.longitudeEastDeg = д;
};
/* Эталон — то же деление пополам, но до миллисекунды: не «истина
   природы», а предел самого метода. Разница с ним и есть потеря от
   грубости, а не от астрономии. */
const эталон = (a, b) => {
  let л = a, п = b;
  while (п - л > 1){
    const c = (л + п)/2;
    if ((alt(c) < 0) === (alt(л) < 0)) л = c; else п = c;
  }
  return (л + п)/2;
};
const заход = (t0, шагСек) => {
  const с = P.findEvent({ op: "crossing", value: { op: "altitude", target: СОЛНЦЕ },
    target: 0, direction: "decreasing",
    search: { stepSec: шагСек, maxDays: 2 } }, new Date(t0));
  return с ? +с : null;
};

const места = [["Кито", -0.18, -78.47], ["Москва", 55.75, 37.62],
               ["Мурманск", 68.97, 33.08], ["Ушуайя", -54.8, -68.3]];
const даты = [["равноденствие март", Date.UTC(2026,2,20)],
              ["солнцестояние июнь", Date.UTC(2026,5,21)],
              ["равноденствие сентябрь", Date.UTC(2026,8,22)],
              ["солнцестояние декабрь", Date.UTC(2026,11,21)]];

/* 1. Уточнение работает и НЕ зависит от грубости выборки. Это и есть то
      свойство, ради которого когда-то держали свой решатель. */
{
  let худшая = 0, худшийAz = 0, случаев = 0;
  for (const [имя, ш, д] of места){
    for (const [когда, t0] of даты){
      встать(ш, д);
      let a = null;
      for (let t = t0; t < t0 + 30*3600000; t += 600000)
        if (alt(t) > 0 && alt(t + 600000) <= 0){ a = t; break; }
      if (a === null) continue;                    // полярный день или ночь
      const эт = эталон(a, a + 600000);
      for (const шаг of [600, 1800, 3600]){
        const н = заход(t0, шаг);
        must(н !== null, `${имя}, ${когда}, шаг ${шаг} с: захода не нашли вовсе`);
        if (н === null) continue;
        худшая = Math.max(худшая, Math.abs(н - эт)/1000);
        худшийAz = Math.max(худшийAz, Math.abs(место(н).az - место(эт).az));
        случаев++;
      }
    }
  }
  must(случаев >= 30, `проверено всего ${случаев} случаев — мало`);
  must(худшая < 1.0, `худшая ошибка мига ${худшая.toFixed(2)} с, а уточнение обещает секунду`);
  must(худшийAz < 0.01, `худший промах по азимуту ${худшийAz.toFixed(4)}°`);
  console.log(`  заход: ${случаев} случаев, худшая ошибка ${худшая.toFixed(2)} с, `
            + `азимут ${худшийAz.toFixed(4)}°`);
}

/* 2. А вот ЧЕГО СТОИТ ОТКАЗ ОТ УТОЧНЕНИЯ. Числа из старого комментария:
      узел выборки промахивается на полшага, и у горизонта это градусы.
      Проверка живая: если однажды уточнение выбросят ради простоты,
      здесь станет видно, что именно потеряно. */
{
  let худшийПромах = 0, худшийУзелAz = 0;
  for (const [имя, ш, д] of места){
    for (const [когда, t0] of даты){
      встать(ш, д);
      let a = null;
      for (let t = t0; t < t0 + 30*3600000; t += 600000)
        if (alt(t) > 0 && alt(t + 600000) <= 0){ a = t; break; }
      if (a === null) continue;
      const эт = эталон(a, a + 600000);
      худшийПромах = Math.max(худшийПромах, Math.abs(a + 600000 - эт)/60000);
      худшийУзелAz = Math.max(худшийУзелAz, Math.abs(место(a + 600000).az - место(эт).az));
    }
  }
  must(худшийПромах > 3, `узел выборки промахивается всего на ${худшийПромах.toFixed(1)} мин — `
     + "проба не показывает того, ради чего держат уточнение");
  must(худшийУзелAz > 0.5, `узел выборки даёт ${худшийУзелAz.toFixed(2)}° по азимуту, `
     + "а история говорила о полутора градусах");
  console.log(`  без уточнения было бы: до ${худшийПромах.toFixed(1)} мин `
            + `и ${худшийУзелAz.toFixed(2)}° по азимуту`);
}

/* 3. Кульминация. Своя вершина() была золотым сечением — и общий
      findExtremum ровно им же и является. Проверяется, что общий доводит
      до предела метода: высота в найденном миге не хуже эталонной. */
{
  let худшаяВысота = 0;
  for (const [имя, ш, д] of места){
    встать(ш, д);
    for (const [когда, t0] of [даты[1], даты[3]]){
      const около = t0 + (12 - д/15)*3600000;
      const a = около - 3*3600000, b = около + 3*3600000;
      const наш = P.findExtremum({ from: a, to: b, step: 600000,
                                   evaluate: alt, mode: "max" }).parameter;
      /* эталон — то же сечение, но вдесятеро больше итераций */
      let л = a, п = b; const φ = (Math.sqrt(5) - 1)/2;
      for (let k = 0; k < 200; k++){
        const c = п - (п - л)*φ, e = л + (п - л)*φ;
        if (alt(c) > alt(e)) п = e; else л = c;
      }
      const эт = (л + п)/2;
      худшаяВысота = Math.max(худшаяВысота, Math.abs(alt(эт) - alt(наш)));
    }
  }
  must(худшаяВысота < 1e-6,
       `кульминация общего решателя ниже эталона на ${худшаяВысота.toExponential(2)}°`);
  console.log(`  кульминация: разница высот до ${худшаяВысота.toExponential(1)}°`);
}

/* 4. ПОРОГ ВОСХОДА. Стандартное определение: истинная высота ЦЕНТРА
      Солнца −0°50′, где 16′ — радиус диска (восходом считают появление
      верхнего края), а 34′ — средняя рефракция у горизонта.

      Порог задан на истинную высоту, и рефракции в координатах карты от
      него не появляется: положение светила остаётся геометрическим.
      Затмение не должно менять свою геометрию из-за атмосферы, а вот
      виден ли восход — должно. */
{
  must(Math.abs(P.SUN_RISE_ALT_DEG + 0.8333) < 1e-9,
       `порог восхода стал ${P.SUN_RISE_ALT_DEG}°`);
  must(P.порогВысоты("sunrise") === P.SUN_RISE_ALT_DEG,
       "порог по имени «sunrise» разошёлся с владельцем в астрономии");
  must(P.порогВысоты(0) === 0 && P.порогВысоты(-6) === -6,
       "числовой порог перестал быть числом — сумерки поехали бы");
  /* Сколько это стоит по времени — числа, ради которых всё и делалось. */
  const пары = [];
  for (const [имя, ш, д] of [["Москва", 55.75, 37.62], ["Петербург", 59.94, 30.31]]){
    встать(ш, д);
    for (const t0 of [Date.UTC(2026,2,20), Date.UTC(2026,5,21), Date.UTC(2026,11,21)]){
      let a = null;
      for (let t = t0; t < t0 + 30*3600000; t += 600000)
        if (alt(t) > 0 && alt(t + 600000) <= 0){ a = t; break; }
      if (a === null) continue;
      const г = эталон(a, a + 600000);
      let л = a, п = a + 3600000;
      while (п - л > 1){ const c = (л + п)/2;
        if (alt(c) > P.SUN_RISE_ALT_DEG) л = c; else п = c; }
      пары.push({ имя, мин: ((л + п)/2 - г)/60000 });
    }
  }
  const мск = пары.filter(x => x.имя === "Москва").map(x => x.мин);
  const спб = пары.filter(x => x.имя === "Петербург").map(x => x.мин);
  must(мск.every(м => м > 5 && м < 10), `Москва: сдвиг ${мск.map(м=>м.toFixed(1)).join(", ")} мин`);
  must(Math.max(...спб) > Math.max(...мск),
       "к северу сдвиг обязан расти, а он не растёт");
  console.log(`  порог восхода: Москва ${мск.map(м=>м.toFixed(1)).join("/")} мин, `
            + `Петербург ${спб.map(м=>м.toFixed(1)).join("/")} мин позже геометрического нуля`);
}

/* 5. И САМОЕ ВАЖНОЕ: около 67° порог меняет не время, а САМ ОТВЕТ.
      Расчётные дни полярной ночи по геометрическому нулю оказываются
      днями с восходом по стандартному определению. Маленький угол
      качественно меняет явление — это и проверяется. */
{
  const максЗаСутки = (t0) => {
    let м = -90;
    for (let t = t0; t < t0 + 24*3600000; t += 600000) м = Math.max(м, alt(t));
    return м;
  };
  const ночей = (ш, порог) => {
    встать(ш, 33.08);
    let n = 0;
    for (let д = 0; д < 100; д++){
      const t0 = Date.UTC(2026, 10, 1) + д*86400000;
      if (максЗаСутки(t0) <= порог) n++;
    }
    return n;
  };
  const г67 = ночей(67.0, 0), п67 = ночей(67.0, P.SUN_RISE_ALT_DEG);
  must(г67 > 15, `живость: по геометрии на 67° всего ${г67} ночей`);
  must(п67 === 0, `на 67° со стандартным порогом осталось ${п67} дней полярной ночи`);
  const г69 = ночей(68.97, 0), п69 = ночей(68.97, P.SUN_RISE_ALT_DEG);
  must(г69 - п69 >= 6 && п69 > 0,
       `Мурманск: ${г69} → ${п69} дней, ждали заметно меньше, но не ноль`);
  console.log(`  полярная ночь: 67° ${г67} → ${п67} суток, Мурманск ${г69} → ${п69}`);
}

/* 6. РЕФРАКЦИЯ: видимое положение отдельно от истинного.

   Атмосфера поднимает изображение — это про ПОКАЗ. Астрономия остаётся
   истинной: события, «над горизонтом» и следы считаются по настоящей
   высоте, и −0.8333° из REFRACTION-1 уже содержит стандартную рефракцию
   в самом определении восхода. Пустить видимую высоту обратно в решатель
   значило бы учесть атмосферу дважды. */
{
  /* Числа сверяются с разведкой REFRACTION-STUDY, а не с самой формулой:
     самосогласованность ничего не доказывает. */
  const таблица = [[-0.833, -0.213], [0, 0.483], [1, 1.362], [5, 5.161],
                   [10, 10.090], [45, 45.017], [90, 90.000]];
  for (const [и, ждём] of таблица){
    const в = и + P.рефракцияГрад(и);
    must(Math.abs(в - ждём) < 0.002,
         `истинная ${и}° дала видимую ${в.toFixed(3)}°, разведка обещала ${ждём}°`);
  }
  /* Инварианты. */
  must(P.рефракцияГрад(90) === 0 || Math.abs(P.рефракцияГрад(90)) < 1e-4,
       `в зените поправка ${P.рефракцияГрад(90)}°`);
  let прежняя = Infinity;
  for (const h of [0, 1, 2, 5, 10, 20, 45, 80]){
    const r = P.рефракцияГрад(h);
    must(r > 0, `на ${h}° поправка ${r} — атмосфера обязана поднимать`);
    must(r < прежняя, `на ${h}° поправка ${r} не меньше, чем выше по высоте`);
    прежняя = r;
  }
  /* Область применимости названа и держится: ниже −2° поправки нет
     вовсе, между −2° и −1° она сводится к нулю — это продолжение для
     рисунка, а не модель атмосферы. */
  must(P.рефракцияГрад(-2) === 0 && P.рефракцияГрад(-5) === 0 && P.рефракцияГрад(-40) === 0,
       "ниже −2° формула всё ещё что-то считает");
  must(P.рефракцияГрад(-1.5) > 0 && P.рефракцияГрад(-1.5) < P.рефракцияГрад(-1),
       "спад между −2° и −1° не работает");
  must(P.рефракцияГрад(-10) === 0 && P.рефракцияГрад(-90) === 0,
       "глубоко под горизонтом формула ожила — а она там опускает тело");
  console.log(`  рефракция: у горизонта +${(P.рефракцияГрад(0)*60).toFixed(1)}', `
            + `на 10° +${(P.рефракцияГрад(10)*60).toFixed(1)}', в зените 0`);
}

/* 7. ГРАНИЦА. Истинная высота остаётся истинной, азимут не меняется, а
      без воздуха видимое равно истинному в точности. */
{
  const окно = { w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3, topInset: 0, botInset: 0 };
  P.setInputViewport(окно);
  встать(55.75, 37.62);
  P.state.camera.mode = "horizon";
  P.state.camera.azimuthNorthDeg = 270; P.state.camera.altitudeDeg = 10;
  P.state.time.instant = new Date(Date.UTC(2026, 7, 3, 18, 0));
  P.rebuildFrame();
  /* Звезда у самого горизонта: у неё нет ни диска, ни порога восхода —
     чище всего видно, что сделал слой. Берём точку в 0.2° над горизонтом
     и считаем её экранное место с воздухом и без. */
  const к = P.кадр();
  const ст = P.state.observer;
  /* Точку берём НИЗКУЮ: высоко рефракция меньше угловой минуты и в
     пикселях не видна. Ищем по кадру ту, что стоит около горизонта. */
  let проба = null;
  for (let ra = 0; ra < 24 && !проба; ra += 0.5)
    for (let dec = -80; dec <= 80; dec += 5){
      к.flat.refract = false;
      const т = P.ofDateToCamera(ra, dec);
      const h = Math.asin(Math.max(-1, Math.min(1, т.alt)))/Math.PI*180;
      if (h > 0.1 && h < 1.5){ проба = [ra, dec]; break; }
    }
  must(проба, "живость: в кадре не нашлось точки у горизонта");
  const снять = (воздух) => { к.flat.refract = воздух; return { ...P.ofDateToCamera(проба[0], проба[1]) }; };
  const б = снять(false), в = снять(true);
  must(Math.abs(б.alt - в.alt) < 1e-15,
       `истинная высота изменилась воздухом: ${б.alt} против ${в.alt}`);
  must(Math.abs(б.x - в.x) > 1e-9 || Math.abs(б.y - в.y) > 1e-9 || Math.abs(б.z - в.z) > 1e-9,
       "воздух не сдвинул экранное место вовсе — слой не работает");
  к.flat.refract = true;
  console.log("  граница: истинная высота та же, экранное место сдвинуто");
}

/* 8. БЕЗ ВОЗДУХА — БУКВАЛЬНО ТО ЖЕ. На Луне атмосферы нет, и картинка
      обязана совпасть с прежней до последней цифры. */
{
  const окно = { w: 1170, h: 2340, cssW: 390, cssH: 780, dpr: 3, topInset: 0, botInset: 0 };
  P.state.observer = P.createMoonObserver({ latitudeDeg: 8.5, longitudeEastDeg: 31.4 });
  P.state.camera.mode = "horizon";
  P.state.camera.azimuthNorthDeg = 90; P.state.camera.altitudeDeg = 5;
  P.rebuildFrame();
  const к = P.кадр();
  must(к.flat.air === false && к.flat.refract === false,
       "у лунного наблюдателя завёлся воздух");
  const было = [];
  for (const [ra, dec] of [[6, 20], [12, -10], [18, 60], [0, 0]]){
    const т = P.ofDateToCamera(ra, dec);
    было.push([т.x, т.y, т.z, т.alt]);
  }
  к.flat.refract = true;                   // нарочно: что было бы с рефракцией
  const стало = [];
  for (const [ra, dec] of [[6, 20], [12, -10], [18, 60], [0, 0]]){
    const т = P.ofDateToCamera(ra, dec);
    стало.push([т.x, т.y, т.z, т.alt]);
  }
  к.flat.refract = false;
  const разошлось = было.filter((б, i) => б.some((з, j) => з !== стало[i][j])).length;
  must(разошлось > 0, "живость: воздух не меняет ничего даже там, где должен");
  const снова = [];
  for (const [ra, dec] of [[6, 20], [12, -10], [18, 60], [0, 0]]){
    const т = P.ofDateToCamera(ra, dec);
    снова.push([т.x, т.y, т.z, т.alt]);
  }
  must(было.every((б, i) => б.every((з, j) => з === снова[i][j])),
       "без воздуха картинка не совпала с прежней до последней цифры");
  console.log("  Луна: без воздуха видимое равно истинному побитно");
  встать(55.75, 37.62);
}

/* 9. ИСТОРИЯ «Можно ли видеть звезду, которая уже за горизонтом?».
      Числовой договор сюжета один и главный: в стартовой сцене истинная
      высота звезды ОТРИЦАТЕЛЬНА, а видимая ПОЛОЖИТЕЛЬНА. Если это
      перестанет быть так, показывать станет нечего — и противоречие,
      ради которого сюжет существует, исчезнет молча. */
{
  const ев = (P.EVENTS || []).find(e => e.id === "star-below-horizon");
  must(ев, "сюжета про звезду за горизонтом нет вовсе");
  if (ев){
    P.showEvent(ев);
    const ctx = P.deriveSkyContext(P.cam.date, P.state.observer);
    const зв = { ra: 0.1398, dec: 29.09 };                 // Альферац
    const истинная = P.horizontalIn(ctx, зв.ra, зв.dec, true).alt;
    const видимая = истинная + P.рефракцияГрад(истинная);
    /* Сторож защищает САМ ПАРАДОКС, а не знак числа. Прежний порог
       «истинная < 0» пропускал сцену в миг геометрического касания, где
       высота ровно ноль и показывать нечего: красная проба это и
       вскрыла. Нужен запас с обеих сторон — тело заметно ЗА
       геометрическим горизонтом и заметно НАД видимым. */
    must(истинная < -0.2,
         `истинная высота ${истинная.toFixed(3)}° — звезда недостаточно глубоко зашла`);
    must(видимая > 0.1,
         `видимая высота ${видимая.toFixed(3)}° — над горизонтом её почти не видно`);
    must(видимая - истинная > 0.4,
         `поправка всего ${(видимая-истинная).toFixed(3)}° — разницы не разглядеть`);
    must(истинная > -0.5, `звезда слишком глубоко: ${истинная.toFixed(3)}°`);
    /* Сцена начинается с «как видно»: иначе ребёнок войдёт уже в
       геометрию и увидеть будет нечего. */
    must(P.state.display.refraction === true, "сюжет открылся в геометрии, а не в виде");
    /* И место с полем те, что задуманы. */
    must(Math.abs(P.cam.lat - 59.94) < 0.01, `место сцены ${P.cam.lat}`);
    /* Прежде здесь стояло «поле не шире 10°», и это было требование к
       ПОСТАНОВКЕ. Рецепт больше не строит сцену: он приводит в ту
       обстановку, в которой явление и замечают, — купол, увеличение
       около трёх, горизонт у нижней кромки. Поэтому сторож проверяет не
       поле, а то, ради чего поле и задавалось: сдвиг на экране должен
       быть заметен. На широком поле явление читается не смещением одной
       звезды, а тем, что у горизонта их становится больше. */
    const место = () => { P.rebuildFrame();
      return P.project(P.ofDateToCamera(зв.ra, зв.dec), {x:0,y:0}).y; };
    P.setRefraction(true);  const yВид = место();
    P.setRefraction(false); const yГео = место();
    P.setRefraction(true);  P.rebuildFrame();
    must(yГео - yВид > 10,
         `звезда поднялась всего на ${(yГео-yВид).toFixed(1)} px — этого не разглядеть`);
    /* Сдвиг в пикселях телефона: полградуса при поле 10° это около
       двадцати, то есть видно без всякого прищуривания. */
    /* Порога в пикселях здесь нет намеренно: он зависит от окна и поля
       и ломался бы от любой перекладки. Договор сюжета — в градусах. */
    console.log(`  сюжет: истинная ${истинная.toFixed(3)}°, видимая ${видимая.toFixed(3)}° — `
              + `звезда за горизонтом и видна`);
  }
}

/* 9б. ПИКСЕЛЬ ЗВЕЗДЫ. Весь сюжет держится на том, что звезда, которой
   геометрически нет над горизонтом, НАРИСОВАНА. Прежде отсев звёзд
   спрашивал истинную высоту и выбрасывал её: карта считала видимое
   место верно, а пиксель не клала. Теперь отсев спрашивает ту же
   высоту, по которой рисует.

   Истина при этом не меняется НИ РАЗУ: v.alt отрицателен в обоих
   положениях переключателя, меняется только v.altView. */
{
  const ев = (P.EVENTS || []).find(e => e.id === "star-below-horizon");
  if (ев){
    P.showEvent(ев);
    const зв = { ra: 0.1398, dec: 29.09 };
    const снять = () => {
      P.rebuildFrame();
      const v = P.ofDateToCamera(зв.ra, зв.dec);
      return { alt: v.alt, altView: v.altView, y: v.y };
    };
    P.setRefraction(true);
    const видно = снять();
    P.setRefraction(false);
    const гео = снять();
    P.setRefraction(true);
    must(видно.alt < 0 && гео.alt < 0,
         `истинная высота поменялась переключателем: ${видно.alt} против ${гео.alt}`);
    must(Math.abs(видно.alt - гео.alt) < 1e-15, "истина дрогнула — граница протекла");
    must(видно.altView > 0, `«как видно»: altView ${видно.altView} — звезду отсеют`);
    must(гео.altView < 0, `«геометрически»: altView ${гео.altView} — звезда останется`);
    must(Math.abs(гео.altView - гео.alt) < 1e-15,
         "без рефракции altView разошлась с alt");
    console.log(`  пиксель: как видно altView ${видно.altView.toFixed(5)} (звезда есть), `
              + `геометрически ${гео.altView.toFixed(5)} (нет), истинная ${видно.alt.toFixed(5)} обе`);
  }
}

/* 9в. Без атмосферы altView равна alt в точности: изгибать нечему. */
{
  P.state.observer = P.createMoonObserver({ latitudeDeg: 8.5, longitudeEastDeg: 31.4 });
  P.state.camera.mode = "horizon";
  P.rebuildFrame();
  let проверено = 0;
  for (const [ra, dec] of [[6, 20], [12, -10], [18, 60], [0, 0], [3, -45]]){
    const v = P.ofDateToCamera(ra, dec);
    must(v.altView === v.alt, `на Луне altView ${v.altView} против alt ${v.alt}`);
    проверено++;
  }
  must(проверено === 5, "живость: ни одной точки не проверено");
  встать(55.75, 37.62);
  console.log("  без атмосферы: altView равна alt в точности");
}

/* 10. ПЕРЕКЛЮЧАТЕЛЬ показа не трогает ничего, кроме места на экране. */
{
  /* Возвращаем ту же сцену: предыдущая проба уводила наблюдателя на Луну,
     а сравнивать надо там, где рефракция вообще работает. */
  const ев10 = (P.EVENTS || []).find(e => e.id === "star-below-horizon");
  if (ев10) P.showEvent(ев10);
  P.setRefraction(true);
  P.rebuildFrame();
  const к1 = P.кадр();
  const небо1 = { уровень: к1.sky.level, заря: к1.sky.twilight };
  const в1 = P.ofDateToCamera(0.1398, 29.09);
  const alt1 = в1.alt, y1 = в1.y;
  P.setRefraction(false);
  P.rebuildFrame();
  const к2 = P.кадр();
  const в2 = P.ofDateToCamera(0.1398, 29.09);
  must(Math.abs(в2.alt - alt1) < 1e-15,
       "переключатель изменил ИСТИННУЮ высоту — атмосфера протекла в астрономию");
  must(Math.abs(в2.y - y1) > 1e-6, "переключатель не сдвинул звезду вовсе");
  must(к2.sky.level === небо1.уровень,
       `яркость неба поехала: ${небо1.уровень} → ${к2.sky.level}`);
  must(String(к2.sky.twilight) === String(небо1.заря),
       `сумерки поехали: ${небо1.заря} → ${к2.sky.twilight}`);
  must(P.state.observer.air === true, "переключатель отнял у Земли атмосферу");
  P.setRefraction(true);
  console.log("  переключатель: сдвинул звезду, не тронул ни зарю, ни истинную высоту");
}

console.log(провалов ? `\nТочность решателя: ПРОВАЛОВ ${провалов}`
                     : "\nТочность решателя: уточнение бьёт в миг события");
if (провалов) process.exit(1);
