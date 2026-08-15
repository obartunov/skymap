/* Одна правка высоты на две двери в камеру.

   REFRACTION-2 положил подъём внутрь экваториальной двери, и другого
   пути к нему не было. Протяжённому телу этого мало: верх и низ
   солнечного диска задаются в горизонтальных координатах — тот же
   азимут, h ± радиус, — и добраться до подъёма они могли бы только
   через ra/dec, то есть через параллактический угол, заведённый ради
   чужой двери.

   Стенд проверяет не астрономию. Он проверяет, что горизонтальная
   дверь показа пользуется ТЕМ ЖЕ преобразованием, а не своей копией
   формулы: копии разошлись бы молча, и искать расхождение пришлось бы
   по пикселям. */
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
src += `\nglobalThis.__p={state,cam,setInputViewport,rebuildFrame,кадр:()=>frame,
  ofDateToCamera,createEarthObserver,createMoonObserver,рефракцияГрад,D2R};`;
new Function(src)();
const P = globalThis.__p;
P.setInputViewport({ w:1170, h:2340, cssW:390, cssH:780, dpr:3, topInset:0, botInset:0 });

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };
const D2R = P.D2R;

const встать = (ш, д, дата) => {
  P.state.observer = P.createEarthObserver({ latitudeDeg: ш, longitudeEastDeg: д });
  P.cam.lat = ш; P.cam.longitudeEastDeg = д;
  P.state.camera.mode = "horizon";
  P.state.camera.azimuthNorthDeg = 180; P.state.camera.altitudeDeg = 10;
  P.cam.date = дата;
  P.rebuildFrame();
  return P.кадр();
};

/* Истинное горизонтальное направление точки — обратным поворотом кадра.
   Матрица A ортонормирована (это поворот), поэтому обратная ей —
   транспонированная. Так стенд получает вход горизонтальной двери, не
   повторяя перевод из экваториальных координат: повтори он его — и
   проверял бы собственную копию, а не дверь. */
const вГоризонт = (f, v) => ({
  x: v.x*f.A11 + v.y*f.A21 + v.z*f.A31,
  y: v.x*f.A12 + v.y*f.A22 + v.z*f.A32,
  z:            v.y*f.A23 + v.z*f.A33 });
const высотаГрад = (g) => Math.asin(Math.max(-1, Math.min(1, g.z/Math.hypot(g.x,g.y,g.z))))/D2R;
const азимутГрад = (g) => Math.atan2(g.y, g.x)/D2R;

/* 1. ДВА ПУТИ К ОДНОЙ ТОЧКЕ. Экваториальный (as is) и горизонтальный
      через новую дверь обязаны дать один вектор камеры. */
{
  const к = встать(55.75, 37.62, new Date(Date.UTC(2026, 7, 3, 18, 0, 0)));
  const цели = [-0.7, 0, 1, 10];
  const найдено = new Map();
  к.flat.refract = false;
  for (let ra = 0; ra < 24 && найдено.size < цели.length; ra += 0.05)
    for (let dec = -89; dec <= 89; dec += 0.5){
      const h = высотаГрад(вГоризонт(к.flat, P.ofDateToCamera(ra, dec)));
      for (const ц of цели)
        if (!найдено.has(ц) && Math.abs(h - ц) < 0.02) найдено.set(ц, [ra, dec, h]);
    }
  must(найдено.size === цели.length,
       `в кадре нашлись не все опорные высоты: ${[...найдено.keys()].join(", ")}`);

  const out = {x:0, y:0, z:0};
  for (const [ц, [ra, dec, hИст]] of найдено){
    к.flat.refract = false;
    const истинный = { ...P.ofDateToCamera(ra, dec) };
    const g = вГоризонт(к.flat, истинный);            // ИСТИННОЕ направление
    к.flat.refract = true;
    const путьA = { ...P.ofDateToCamera(ra, dec) };   // экваториальная дверь
    к.xf.horizontalViewToCamera(g, out);              // горизонтальная дверь
    const рас = Math.max(Math.abs(путьA.x - out.x),
                         Math.abs(путьA.y - out.y),
                         Math.abs(путьA.z - out.z));
    must(рас < 1e-12, `h=${ц}°: пути разошлись на ${рас}`);

    /* и то же самое по смыслу: азимут тот же, высота поднята ровно на R */
    const видимый = вГоризонт(к.flat, out);
    const dAz = Math.abs(азимутГрад(видимый) - азимутГрад(g));
    const ждём = hИст + P.рефракцияГрад(hИст);
    must(dAz < 1e-10, `h=${ц}°: азимут уехал на ${dAz}°`);
    must(Math.abs(высотаГрад(видимый) - ждём) < 1e-9,
         `h=${ц}°: видимая высота ${высотаГрад(видимый)}°, ждали ${ждём}°`);
  }
  console.log("  две двери, одна точка: ok на высотах " + [...найдено.keys()].join(", ") + "°");
}

/* 2. ПОКАЗ ВЫКЛЮЧЕН — ДВЕРИ СОВПАДАЮТ ПОБИТНО. Не «почти»: без подъёма
      новая дверь обязана быть прежней, иначе она завела бы свой
      округлительный путь там, где его не было. */
{
  const к = встать(68.97, 33.08, new Date(Date.UTC(2026, 1, 14, 6, 30, 0)));
  к.flat.refract = false;
  const a = {x:0,y:0,z:0}, b = {x:0,y:0,z:0};
  let сверено = 0;
  for (let аз = 0; аз < 360; аз += 11)
    for (const h of [-30, -2, -1, -0.5, 0, 0.5, 5, 45, 89.999]){
      const c = Math.cos(h*D2R);
      const g = { x: Math.sin(аз*D2R)*c, y: Math.cos(аз*D2R)*c, z: Math.sin(h*D2R) };
      к.xf.horizontalToCamera(g, a);
      к.xf.horizontalViewToCamera(g, b);
      must(Object.is(a.x,b.x) && Object.is(a.y,b.y) && Object.is(a.z,b.z),
           `показ выключен, а двери разошлись: аз ${аз}° h ${h}°`);
      сверено++;
    }
  console.log(`  показ выключен: двери совпали побитно, ${сверено} направлений`);
}

/* 3. БЕЗ ВОЗДУХА — ТО ЖЕ САМОЕ. На Луне поднимать нечему, и это
      свойство МЕСТА, а не переключателя показа. */
{
  P.state.observer = P.createMoonObserver({ latitudeDeg: 8.5, longitudeEastDeg: 31.4 });
  P.state.camera.mode = "horizon";
  P.state.camera.azimuthNorthDeg = 90; P.state.camera.altitudeDeg = 5;
  P.rebuildFrame();
  const к = P.кадр();
  must(к.flat.air === false && к.flat.refract === false,
       "на Луне кадр всё же считает воздух: air=" + к.flat.air + " refract=" + к.flat.refract);
  const a = {x:0,y:0,z:0}, b = {x:0,y:0,z:0};
  for (let аз = 0; аз < 360; аз += 17)
    for (const h of [-1, 0, 0.3, 20]){
      const c = Math.cos(h*D2R);
      const g = { x: Math.sin(аз*D2R)*c, y: Math.cos(аз*D2R)*c, z: Math.sin(h*D2R) };
      к.xf.horizontalToCamera(g, a);
      к.xf.horizontalViewToCamera(g, b);
      must(Object.is(a.x,b.x) && Object.is(a.y,b.y) && Object.is(a.z,b.z),
           `без воздуха двери разошлись: аз ${аз}° h ${h}°`);
    }
  console.log("  без воздуха: двери совпали побитно");
  P.state.observer = P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.62 });
  P.rebuildFrame();
}

/* 4. ОДНА РЕАЛИЗАЦИЯ НА ВСЮ СБОРКУ. Сторож не про красоту: вторая
      копия формулы — это расхождение, которое стенды заметят не раньше,
      чем оно доедет до пикселей. */
{
  const формул = (html.match(/1\.02\/Math\.tan/g) || []).length;
  must(формул === 1, `формула Сэмундсона встречается в сборке ${формул} раз, а должна один`);
  console.log("  реализация подъёма в сборке одна");
}

if (провалов){ console.error(`\nПРОВАЛОВ: ${провалов}`); process.exit(1); }
console.log("apparent-altitude: ok");
