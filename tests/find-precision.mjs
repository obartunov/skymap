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
  deriveSkyContext,horizontalIn,sunSeen,julianDay,findExtremum,SUN_RISE_ALT_DEG,порогВысоты};`;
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

console.log(провалов ? `\nТочность решателя: ПРОВАЛОВ ${провалов}`
                     : "\nТочность решателя: уточнение бьёт в миг события");
if (провалов) process.exit(1);
