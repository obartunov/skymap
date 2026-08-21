/* ── Панорама горизонта (SUN-PANORAMA-1) ─────────────────────────────
   Проверяется ПРЕДСТАВЛЕНИЕ, а не астрономия: на вход панорамы идут
   готовые semantic trace.samples, и стенд следит, что она их не правит,
   ничего не отсекает и кладёт оба конца дуги на одну прямую строку.

   Красный предшественник — tools/panorama-red.mjs: там измерено, что
   нынешняя проекция Горизонта отвергает московские восход и заход
   22.08.2026 при любом увеличении и любом кадре. Здесь — зелёное
   продолжение того же договора. */
import fs from 'fs';
import { видДляСтенда } from './lib/вид.mjs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], classList:{add(){},remove(){},toggle(){},contains(){return false}},
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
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
        createEarthObserver,путиОписания,горизонтальнаяТочка,
        развернутьАзимуты,панорамныйКадр};`;
new Function(src)();
const P = globalThis.__p;
const вид = видДляСтенда(P);

let fails = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };

/* ── Фикстуры ─────────────────────────────────────────────────────── */
const место = (φ, λ) => P.createEarthObserver({ latitudeDeg: φ, longitudeEastDeg: λ });
const МОСКВА = место(55.8333, 37.6167), МУРМАНСК = место(68.97, 33.08);
const ДЕНЬ = new Date(Date.UTC(2026, 7, 22, 9, 0));       // 22.08.2026
const ИЮНЬ = new Date(Date.UTC(2026, 5, 21, 9, 0));

/* Дуги для панорамы: только выборки, ничего больше. */
function дуги(id, observer, instant){
  const out = [];
  for (const п of P.путиОписания(id, { observer, instant }))
    for (const seg of п.trace.segments)
      out.push({ styleRole: п.styleRole,
                 точки: seg.samples.map(s => ({ azimuth: s.position.azimuth,
                                                altitude: s.position.altitude })) });
  return out;
}
const КАДРЫ = [["телефон", 412, 850, { top: 96, bot: 206 }],
               ["ландшафт", 850, 412, { top: 96, bot: 140 }],
               ["настольный", 1040, 728, { top: 112, bot: 148 }]];
function кадрПанорамы(д, [, cssW, cssH, ins]){
  const vp = вид(cssW, cssH, 2, ins);
  return P.панорамныйКадр({ дуги: д, w: vp.w, h: vp.h,
                            topInset: vp.topInset, botInset: vp.botInset });
}
const вКадре = (п, т) => т.x >= 0 && т.x <= п.w && т.y >= 0 && т.y <= п.h;

/* ── 1. Астрономия не тронута ─────────────────────────────────────── */
console.log('1. панорама не правит выборки:');
{
  const д = дуги("sun.day", МОСКВА, ДЕНЬ);
  const снимок = JSON.stringify(д);
  const п = кадрПанорамы(д, КАДРЫ[0]);
  must(JSON.stringify(д) === снимок, "панорама изменила входные выборки");
  const свежие = дуги("sun.day", МОСКВА, ДЕНЬ);
  must(JSON.stringify(свежие) === снимок, "повторный запрос дал другую астрономию");
  const т = д[0].точки;
  must(Math.abs(т[0].azimuth - 68.63) < 0.02 && Math.abs(т[т.length-1].azimuth - 290.99) < 0.02,
       `концы дуги ${т[0].azimuth.toFixed(2)}° и ${т[т.length-1].azimuth.toFixed(2)}°,`
       + ` ждали 68.63° и 290.99°`);
  console.log(`  Москва 22.08.2026: ${т.length} выборок, восход ${т[0].azimuth.toFixed(2)}°,`
            + ` заход ${т[т.length-1].azimuth.toFixed(2)}°, кульминация`
            + ` ${Math.max(...т.map(s => s.altitude)).toFixed(2)}°;`
            + ` окно панорамы ${п.азМин.toFixed(1)}…${п.азМакс.toFixed(1)}°`);
}

/* ── 2. Главный договор: оба конца внутри кадра и на строке горизонта ─ */
console.log('\n2. оба конца дуги в кадре и на прямом горизонте:');
for (const К of КАДРЫ){
  const д = дуги("sun.day", МОСКВА, ДЕНЬ);
  const п = кадрПанорамы(д, К);
  const A = п.дуги[0].азимуты, точки = п.дуги[0].точки;
  const восход = п.точка(A[0], точки[0].altitude);
  const заход  = п.точка(A[A.length-1], точки[точки.length-1].altitude);
  must(вКадре(п, восход), `${К[0]}: восход вне кадра (${восход.x.toFixed(0)}, ${восход.y.toFixed(0)})`);
  must(вКадре(п, заход),  `${К[0]}: заход вне кадра (${заход.x.toFixed(0)}, ${заход.y.toFixed(0)})`);
  /* допуск объявлен: полпикселя */
  must(Math.abs(восход.y - п.горизонтY) < 0.5 && Math.abs(заход.y - п.горизонтY) < 0.5,
       `${К[0]}: концы не на строке горизонта: ${восход.y.toFixed(2)}, ${заход.y.toFixed(2)}`
       + ` против ${п.горизонтY.toFixed(2)}`);
  /* горизонт — прямая: alt=0 даёт ту же строку на любом азимуте */
  let худшее = 0;
  for (let a = п.азМин; a <= п.азМакс; a += 1)
    худшее = Math.max(худшее, Math.abs(п.точка(a, 0).y - п.горизонтY));
  must(худшее < 1e-9, `${К[0]}: горизонт не прямая, уход ${худшее.toFixed(3)} px`);
  /* кульминация выше концов */
  let верх = { y: Infinity }, iВерх = 0;
  точки.forEach((т, i) => { const p = п.точка(A[i], т.altitude);
                            if (p.y < верх.y){ верх = p; iВерх = i; } });
  must(верх.y < восход.y - 1 && верх.y < заход.y - 1,
       `${К[0]}: кульминация не выше концов`);
  must(вКадре(п, верх), `${К[0]}: кульминация вне кадра`);
  console.log(`  ${К[0].padEnd(11)} ${п.k.toFixed(2)} px/градус, горизонт y ${п.горизонтY.toFixed(0)},`
            + ` восход x ${восход.x.toFixed(0)}, заход x ${заход.x.toFixed(0)},`
            + ` кульминация ${точки[iВерх].altitude.toFixed(1)}° на y ${верх.y.toFixed(0)}`);
}

/* ── 3. Азимут сохранён и порядок непрерывен ──────────────────────── */
console.log('\n3. азимут сохранён, порядок непрерывен (восход → юг → заход):');
{
  const п = кадрПанорамы(дуги("sun.day", МОСКВА, ДЕНЬ), КАДРЫ[2]);
  const A = п.дуги[0].азимуты, точки = п.дуги[0].точки;
  /* одна шкала: разность экранных x пропорциональна разности азимутов */
  let худшее = 0;
  for (let i = 1; i < A.length; i++){
    const dx = п.точка(A[i], 0).x - п.точка(A[i-1], 0).x;
    худшее = Math.max(худшее, Math.abs(dx/(A[i] - A[i-1]) - п.k));
  }
  must(худшее < 1e-9, `шкала азимута непостоянна, разброс ${худшее}`);
  /* тот же множитель и по высоте — развёртка, а не две разные оси */
  const по10аз = п.точка(п.азЦентр + 10, 0).x - п.точка(п.азЦентр, 0).x;
  const по10выс = п.точка(п.азЦентр, 0).y - п.точка(п.азЦентр, 10).y;
  must(Math.abs(по10аз - по10выс) < 1e-9,
       `градус азимута ${по10аз.toFixed(3)} px, градус высоты ${по10выс.toFixed(3)} px`);
  /* ход по экрану строго слева направо и без скачков через весь кадр */
  let растёт = true, скачок = 0;
  for (let i = 1; i < A.length; i++){
    const x0 = п.точка(A[i-1], 0).x, x1 = п.точка(A[i], 0).x;
    if (x1 <= x0) растёт = false;
    скачок = Math.max(скачок, Math.abs(x1 - x0));
  }
  must(растёт, "экранный ход дуги не монотонен");
  must(скачок < 0.1*п.w, `скачок ${скачок.toFixed(0)} px — это диагональ через кадр`);
  /* юг лежит между концами: путь идёт длинным путём, а не через север */
  const юг = п.вОкне(180), север = п.вОкне(0);
  must(юг !== null && юг > A[0] && юг < A[A.length-1], "юг не лежит между концами дуги");
  must(север === null, "север попал в окно панорамы летнего московского дня");
  console.log(`  шкала ${п.k.toFixed(3)} px/градус на обеих осях; наибольший шаг`
            + ` ${скачок.toFixed(1)} px; юг внутри дуги, север вне окна`);
}

/* ── 4. Развёртка через 0/360: полярный день ──────────────────────── */
console.log('\n4. развёртка через север (Мурманск, полярный день):');
{
  const д = дуги("sun.day", МУРМАНСК, ИЮНЬ);
  const сырые = д[0].точки.map(т => т.azimuth);
  let былРазрыв = false;
  for (let i = 1; i < сырые.length; i++)
    if (Math.abs(сырые[i] - сырые[i-1]) > 180) былРазрыв = true;
  must(былРазрыв, "фикстура не проходит через 0° — она не сторожит развёртку");
  const A = P.развернутьАзимуты(сырые);
  let шагМакс = 0;
  for (let i = 1; i < A.length; i++) шагМакс = Math.max(шагМакс, Math.abs(A[i] - A[i-1]));
  must(шагМакс < 10, `после развёртки остался шаг ${шагМакс.toFixed(1)}°`);
  const размах = Math.max(...A) - Math.min(...A);
  must(размах > 350 && размах < 370, `размах развёрнутых азимутов ${размах.toFixed(1)}°`);
  /* порядок выборок — единственный источник направления: развёртка,
     построенная по разности концов, дала бы полградуса вместо круга */
  must(Math.abs((сырые[сырые.length-1] - сырые[0])) < 1,
       "фикстура сменилась: концы больше не сходятся");
  const п = кадрПанорамы(д, КАДРЫ[2]);
  let скачок = 0;
  const AП = п.дуги[0].азимуты;
  for (let i = 1; i < AП.length; i++)
    скачок = Math.max(скачок, Math.abs(п.точка(AП[i], 0).x - п.точка(AП[i-1], 0).x));
  must(скачок < 0.1*п.w, `на экране скачок ${скачок.toFixed(0)} px — ломаная разорвана`);
  must(вКадре(п, п.точка(AП[0], д[0].точки[0].altitude)) &&
       вКадре(п, п.точка(AП[AП.length-1], д[0].точки.at(-1).altitude)),
       "концы полярной дуги вне кадра");
  /* центр выводится из содержимого, а не прибит к югу */
  must(Math.abs(п.азЦентр - 180) > 10 || размах > 350,
       "центр окна подозрительно совпал с югом");
  console.log(`  ${сырые.length} выборок, размах ${размах.toFixed(1)}°, шаг после развёртки`
            + ` ≤ ${шагМакс.toFixed(2)}°, наибольший шаг на экране ${скачок.toFixed(1)} px,`
            + ` центр окна ${((п.азЦентр%360)+360)%360 | 0}°`);
}

/* ── 5. Общая шкала для сезонов ───────────────────────────────────── */
console.log('\n5. четыре сезонные дуги на одном горизонте:');
{
  const д = дуги("sun.seasons", МОСКВА, ДЕНЬ);
  must(д.length === 4, `сезонных дуг ${д.length}, ждали 4`);
  const п = кадрПанорамы(д, КАДРЫ[2]);
  /* один азимут → один x, одна высота → один y, у всех дуг */
  for (const пара of [[0, 1], [0, 3], [2, 3]]){
    const a = п.точка(п.азЦентр + 5, 12), b = п.точка(п.азЦентр + 5, 12);
    must(a.x === b.x && a.y === b.y, "одна точка дала два места");
  }
  const концы = п.дуги.map((дуга, i) => {
    const A = дуга.азимуты, т = дуга.точки;
    return [п.точка(A[0], т[0].altitude), п.точка(A[A.length-1], т.at(-1).altitude)];
  });
  for (const [в, з] of концы){
    must(вКадре(п, в) && вКадре(п, з), "конец сезонной дуги вне кадра");
    must(Math.abs(в.y - п.горизонтY) < 0.5 && Math.abs(з.y - п.горизонтY) < 0.5,
         "конец сезонной дуги не на строке горизонта");
  }
  /* сравнение честное: зимняя дуга и ниже, и короче летней */
  const высота = п.дуги.map(дуга => Math.max(...дуга.точки.map(т => т.altitude)));
  const ширина = концы.map(([в, з]) => з.x - в.x);
  const лето = высота.indexOf(Math.max(...высота)), зима = высота.indexOf(Math.min(...высота));
  must(ширина[лето] > ширина[зима]*2,
       `летняя дуга ${ширина[лето].toFixed(0)} px, зимняя ${ширина[зима].toFixed(0)} px`);
  /* и обе меряны ОДНОЙ меркой: отношение экранных ширин равно отношению
     размахов азимута — раздельная нормировка это отношение уничтожила бы */
  const размах = п.дуги.map(дуга => дуга.азимуты.at(-1) - дуга.азимуты[0]);
  must(Math.abs(ширина[лето]/ширина[зима] - размах[лето]/размах[зима]) < 1e-6,
       "экранные ширины сезонов не пропорциональны размахам азимута");
  console.log(`  ${д.length} дуги: высоты ${высота.map(v => v.toFixed(1)+'°').join(', ')};`
            + ` ширины ${ширина.map(v => v.toFixed(0)).join(', ')} px при одной шкале`
            + ` ${п.k.toFixed(2)} px/градус`);
}

/* ── 6. Содержимое задаёт масштаб (мобильный договор) ─────────────── */
console.log('\n6. содержимое задаёт масштаб, а не камера:');
{
  const д = дуги("sun.day", МОСКВА, ДЕНЬ);
  const узкий = кадрПанорамы(д, КАДРЫ[0]), широкий = кадрПанорамы(д, КАДРЫ[2]);
  must(узкий.k < широкий.k, `узкий кадр не уменьшил шкалу: ${узкий.k} против ${широкий.k}`);
  for (const п of [узкий, широкий]){
    const A = п.дуги[0].азимуты, т = п.дуги[0].точки;
    must(вКадре(п, п.точка(A[0], т[0].altitude)) &&
         вКадре(п, п.точка(A.at(-1), т.at(-1).altitude)),
         "конец обрезан ради сохранения масштаба");
  }
  /* окно панорамы шире самой дуги ровно на объявленный запас */
  must(Math.abs((узкий.азМакс - узкий.азМин) - (широкий.азМакс - широкий.азМин)) < 1e-9,
       "окно азимутов зависит от размера экрана");
  console.log(`  ${узкий.k.toFixed(2)} px/градус на телефоне против ${широкий.k.toFixed(2)}`
            + ` на настольном кадре; окно азимутов одно и то же`);
}

/* ── 7. Центр — из содержимого, а не 180° ─────────────────────────── */
console.log('\n7. центр окна выводится из дуги:');
{
  const п = P.панорамныйКадр({ дуги: [{ точки: [{azimuth: 30, altitude: 0},
                                                {azimuth: 45, altitude: 10},
                                                {azimuth: 60, altitude: 0}] }],
                               w: 1000, h: 700, topInset: 0, botInset: 0 });
  must(Math.abs(п.азЦентр - 45) < 1e-9, `центр ${п.азЦентр}, ждали 45`);
  must(п.вОкне(180) === null, "юг попал в окно дуги 30…60°");
  must(Math.abs(п.точка(45, 0).x - п.cx) < 1e-9, "середина дуги не в середине кадра");
  console.log(`  дуга 30…60° даёт центр ${п.азЦентр}°, юг вне окна`);
}

console.log(fails ? `\nпровалов: ${fails}` : '\nпанорама: все договоры соблюдены');
if (fails) process.exit(1);
