/* deriveFrame: кадр — чистая функция состояния и окна.
   Три контракта, прибитые здесь:
     1) детерминизм — одно состояние даёт побитно один кадр;
     2) чистота — вывод кадра не трогает ни state, ни view;
     3) адаптер честен — rebuildFrame переписывает во view ровно то,
        что возвращает deriveFrame.
   Небесная часть — frame.sky (computeSkyState): Солнце, яркость,
   предел величин, лунная засветка; эталон физики — pyephem. */

import { readFileSync } from 'fs';
import * as свояФС from 'fs';
import { видДляСтенда } from './lib/вид.mjs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return () => new Proxy(
    { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
      dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext'
        ? () => new Proxy({ canvas: {} }, { get: (t3, k3) => k3 in t3 ? t3[k3]
            : (k3 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
        : () => {}), set: () => true });
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
global.innerWidth = 1000; global.innerHeight = 800;
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={COMETS,cometApparition,cometQualityAt,cometHeliocentric,cometVelocity,
  cometGeocentric,cometIonTailDirection,cometOrbitalPath,deriveCometScene,drawCometLayer,
  state,cam,opt,deriveFrame,setInputViewport,setSkyViewPreset,goToApparition,
  cometPresentationField,drawCometNatural,cometNaturalGeometry,cometDustField};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };
const D = Math.PI/180;
/* Земля — тем же грубым решением, что и в разведке: кометам этого класса
   данных (0.5°) точнее не нужно, а зависимость от карты здесь лишняя. */
function земля(jd){
  const T = (jd - 2451545.0)/36525, eps = 23.43929111*D;
  const L = ((280.46646 + 36000.76983*T) % 360)*D, g = ((357.52911 + 35999.05029*T) % 360)*D;
  const lam = L + (1.914602*Math.sin(g) + 0.019993*Math.sin(2*g))*D;
  const R = 1.000001018*(1 - 0.016708634**2)/(1 + 0.016708634*Math.cos(g + (lam - L)));
  return { x: -R*Math.cos(lam), y: -R*Math.sin(lam)*Math.cos(eps), z: -R*Math.sin(lam)*Math.sin(eps) };
}
const норм = v => { const r = Math.hypot(Math.hypot(v.x,v.y),v.z); return {x:v.x/r,y:v.y/r,z:v.z/r}; };
function PA(g, вектор){
  const u = норм(g);
  let с = { x: -u.x*u.z, y: -u.y*u.z, z: 1 - u.z*u.z }; с = норм(с);
  const в = норм({ x: с.y*u.z - с.z*u.y, y: с.z*u.x - с.x*u.z, z: с.x*u.y - с.y*u.x });
  const пр = вектор.x*u.x + вектор.y*u.y + вектор.z*u.z;
  const p = { x: вектор.x - пр*u.x, y: вектор.y - пр*u.y, z: вектор.z - пр*u.z };
  return ((Math.atan2(p.x*в.x + p.y*в.y + p.z*в.z, p.x*с.x + p.y*с.y + p.z*с.z)/D) % 360 + 360) % 360;
}
const ЮД = (y, m, d) => { if (m <= 2){ y--; m += 12; }
  const A = Math.floor(y/100), B = 2 - A + Math.floor(A/4);
  return Math.floor(365.25*(y+4716)) + Math.floor(30.6001*(m+1)) + d + B - 1524.5; };

/* A. КАТАЛОГ — ДАННЫЕ. Появление без решения честно недоступно. */
{
  must(P.COMETS.length >= 6, 'каталог пуст');
  for (const к of P.COMETS)
    for (const a of к.apparitions)
      must(!a.available || (a.orbit && a.provenance && a.provenance.source),
           `${к.id}/${a.id}: доступное появление без решения или без провенанса`);
  must(P.cometApparition('1P', '1910') && P.cometApparition('1P', '1986'), 'у Галлея нет 1910/1986');
  must(P.cometApparition('1P', '2061') === null,
       '2061 отдаётся как доступное — решения на него у нас НЕТ');
  const г = P.COMETS.find(к => к.id === '1P').apparitions.find(a => a.id === '2061');
  must(г && г.available === false && г.blocked, '2061 не помечено как ожидающее данных');
  ok(`каталог: ${P.COMETS.length} объектов, у Галлея 1910 и 1986 доступны, 2061 — нет`);
}

/* B. NEOWISE: оракул разведки сохраняется. Десятых не требуем — разведка
   считалась на более грубых элементах. */
{
  const jd = ЮД(2020, 7, 19) + 0.5, о = P.cometApparition('C/2020 F3').apparition.orbit;
  const E = земля(jd), g = P.cometGeocentric(о, jd, E);
  const ион = P.cometIonTailDirection(о, jd), V = P.cometVelocity(о, jd);
  const paИон = PA(g, ион), paДв = PA(g, V);
  const прошлое = P.cometHeliocentric(о, jd - 10);
  const paСлед = PA(g, { x: прошлое.x - E.x - g.x, y: прошлое.y - E.y - g.y, z: прошлое.z - E.z - g.z });
  must(Math.abs(paИон - 37) < 5, `ионный хвост PA ${paИон.toFixed(1)}°, оракул ≈37°`);
  must(Math.abs(paДв - 87) < 5, `движение PA ${paДв.toFixed(1)}°, оракул ≈87°`);
  must(Math.abs(paСлед - 257) < 8, `путь ядра PA ${paСлед.toFixed(1)}°, оракул ≈257°`);
  must(Math.abs(((paИон - (paДв + 180)) % 360 + 540) % 360 - 180) > 20,
       'ионный хвост совпал с «назад по движению»');
  must(Math.abs(((paИон - paСлед) % 360 + 540) % 360 - 180) > 20,
       'ионный хвост совпал с путём ядра');
  ok(`NEOWISE 19.07.2020: ион ${paИон.toFixed(0)}°, движение ${paДв.toFixed(0)}°, путь ядра ${paСлед.toFixed(0)}°`);
}

/* C. ХВОСТ — ФИЗИЧЕСКИЙ ВЕКТОР. Камера в него не входит. */
{
  const jd = ЮД(2020, 7, 19) + 0.5, о = P.cometApparition('C/2020 F3').apparition.orbit;
  const a = P.cometIonTailDirection(о, jd);
  P.cam.azimuthNorthDeg = 12; P.cam.altitudeDeg = 70; P.cam.dome = false;
  const b = P.cometIonTailDirection(о, jd);
  must(JSON.stringify(a) === JSON.stringify(b), 'ионный хвост изменился от камеры');
  const c = P.cometIonTailDirection(о, jd + 4);
  must(JSON.stringify(a) !== JSON.stringify(c), 'ионный хвост не меняется со временем');
  ok('вектор хвоста зависит от времени и не зависит от камеры');
}

/* D. ГИПЕРБОЛА — обычная ветка, а не исключение. */
{
  const б = P.cometApparition('2I').apparition;
  must(б.orbit.e > 1, 'у Борисова e ≤ 1');
  must(б.orbit.period === undefined, 'у гиперболической орбиты завёлся период');
  const jd = б.orbit.tp;
  const c0 = P.cometHeliocentric(б.orbit, jd);
  must(Math.abs(c0.r - б.orbit.q) < 1e-6, `в перигелии r=${c0.r}, а q=${б.orbit.q}`);
  const до = P.cometHeliocentric(б.orbit, jd - 400).r, после = P.cometHeliocentric(б.orbit, jd + 400).r;
  must(до > c0.r && после > c0.r, 'гипербола не расходится в обе стороны');
  must(P.cometHeliocentric(б.orbit, jd + 4000).r > после*2, 'тело возвращается — орбита замкнулась');
  /* Решающее отличие гиперболы от вытянутого эллипса: скорость на
     бесконечности не гаснет. Если кто-то подсунет гиперболу в
     эллиптическую ветку, r ещё будет расти, а вот эта проверка упадёт. */
  const ск = (t) => { const v = P.cometVelocity(б.orbit, t, 1); return Math.hypot(Math.hypot(v.x, v.y), v.z); };
  const v1 = ск(jd + 20000), v2 = ск(jd + 100000);
  must(v2 > v1*0.8, `скорость гаснет с расстоянием (${v1.toExponential(2)} → ${v2.toExponential(2)}) — это эллипс, а не гипербола`);
  const у = P.cometApparition('1I').apparition;
  must(у.orbit.e > 1 && P.cometApparition('1I').comet.kind === 'interstellar-object',
       'Оумуамуа не помечена как не-комета');
  must(!(P.cometApparition('1I').comet.features || []).includes('ion-tail'),
       'у Оумуамуа завёлся ионный хвост');
  ok(`Борисов: e=${б.orbit.e.toFixed(3)}, r в перигелии ${c0.r.toFixed(4)} AU, уходит и не возвращается`);
}

/* E. КАЧЕСТВО ПРИНАДЛЕЖИТ РЕШЕНИЮ И МОМЕНТУ. */
{
  const п = P.cometApparition('C/2020 F3').apparition;
  must(P.cometQualityAt(п, ЮД(2020, 7, 19)) === 'coarse', 'внутри окна качество не заявлено');
  must(P.cometQualityAt(п, ЮД(2015, 1, 1)) === 'degraded', 'вне окна качество не понижено');
  ok('вне окна применимости ответ помечается degraded, а не молчит');
}

/* F. ВСЕ ДОСТУПНЫЕ ПОЯВЛЕНИЯ СЧИТАЮТСЯ. */
{
  const строки = [];
  for (const к of P.COMETS) for (const a of к.apparitions){
    if (!a.available) continue;
    const jd = a.orbit.tp, E = земля(jd), g = P.cometGeocentric(a.orbit, jd, E);
    const r = Math.hypot(Math.hypot(g.x, g.y), g.z);
    must(isFinite(r) && r > 0, `${к.id}/${a.id}: положение не посчиталось`);
    must(Math.abs(g.sunDistance - a.orbit.q) < 1e-3,
         `${к.id}/${a.id}: в перигелии r=${g.sunDistance} против q=${a.orbit.q}`);
    строки.push(`${к.id}/${a.id} Δ=${g.distance.toFixed(2)}`);
  }
  ok('в перигелии сходится у всех: ' + строки.join(', '));
}
/* G. СЦЕНА И ЭКРАН. Пять сущностей идут раздельно; слой только проектирует. */
{
  const вид = видДляСтенда(P, must);
  вид(1000, 1000, 1, { top: 0, bot: 0 });
  const окно = { w: 1000, h: 1000, cssW: 1000, cssH: 1000, dpr: 1 };
  Object.assign(P.state.observer, { body:'earth', latitudeDeg:43.7361, longitudeEastDeg:42.6675,
    air:true, pole:null, spin:null, rotationPeriodMs:null, offset:null });
  P.state.display.comet = { id: 'C/2020 F3', diagnostic: true };
  P.state.time.instant = new Date(Date.UTC(2020, 6, 19, 12));
  const кадр = P.deriveFrame(P.state, окно);
  const сц = кадр.comet;
  must(сц && сц.id === 'C/2020 F3', 'сцены кометы в кадре нет');
  must(сц.hasTail === true, 'у кометы нет хвоста');
  must(сц.path.length > 20, 'путь ядра пуст');
  /* Хвост, движение и путь — разные направления, и это видно в сцене. */
  const g = сц.head;
  const paИон = PA(g, сц.ionTail), paДв = PA(g, сц.motion);
  const paПуть = PA(g, сц.path[0]);
  must(Math.abs(paИон - 37) < 6 && Math.abs(paДв - 86) < 6,
       `сцена разошлась с оракулом: ион ${paИон.toFixed(0)}, движение ${paДв.toFixed(0)}`);
  must(Math.abs(((paИон - paПуть) % 360 + 540) % 360 - 180) > 20, 'путь ядра совпал с хвостом');
  /* Слой рисует и не выдумывает: считаем операции холста. */
  const холст = () => { const o = { дуг:0, штрихов:0, gradient:0,
    save(){}, restore(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){},
    stroke(){ o.штрихов++; }, fill(){}, arc(){ o.дуг++; },
    createLinearGradient(){ o.gradient++; return { addColorStop(){} }; } }; return o; };
  const c1 = холст(); P.drawCometLayer(c1, кадр, P.state.display);
  must(c1.штрихов >= 3 && c1.дуг >= 1, `слой почти ничего не нарисовал: ${JSON.stringify(c1)}`);
  /* Оумуамуа: тот же механизм, но без хвоста и без комы. */
  P.state.display.comet = { id: '1I' };
  P.state.time.instant = new Date(Date.UTC(2017, 8, 9, 12));
  const у = P.deriveFrame(P.state, окно);
  must(у.comet && у.comet.hasTail === false, 'Оумуамуа получила кометный хвост');
  const c2 = холст(); P.drawCometLayer(c2, у, P.state.display);
  must(c2.gradient === 0, 'Оумуамуа нарисована с хвостом');
  /* Недоступное появление не вычисляется и не рисуется. */
  P.state.display.comet = { id: '1P', apparition: '2061' };
  const н = P.deriveFrame(P.state, окно);
  must(н.comet === null, 'недоступное появление 2061 попало в сцену');
  const c3 = холст(); P.drawCometLayer(c3, н, P.state.display);
  must(c3.штрихов === 0 && c3.дуг === 0, '2061 нарисовано на экране');
  /* Гипербола: путь открыт — концы расходятся, а не смыкаются. */
  P.state.display.comet = { id: '2I', pastDays: 200, futureDays: 200, pathStepDays: 5 };
  P.state.time.instant = new Date(Date.UTC(2019, 11, 8, 12));
  const б = P.deriveFrame(P.state, окно).comet;
  const у1 = б.path[0], у2 = б.path[б.path.length-1];
  const угол = Math.acos(Math.max(-1, Math.min(1, у1.x*у2.x + у1.y*у2.y + у1.z*у2.z)))/D;
  must(угол > 20, `концы пути сошлись на ${угол.toFixed(1)}° — похоже на замкнутую кривую`);
  ok(`сцена: ион ${paИон.toFixed(0)}°, движение ${paДв.toFixed(0)}°, путь ${paПуть.toFixed(0)}°; `
     + `Оумуамуа без хвоста; 2061 не рисуется; путь Борисова открыт на ${угол.toFixed(0)}°`);
}

/* H. «ПОКАЖИ МНЕ ЭТУ КОМЕТУ»: четыре границы достижимости подряд.
   Разведка Борисова показала, что сцена с конечными числами ничего не
   доказывает: объект стоял в 60° от центра камеры при дате 2026 года. */
{
  const вид2 = видДляСтенда(P, must);
  вид2(800, 800, 1, { top: 0, bot: 0 });
  const окно2 = { w: 800, h: 800, cssW: 800, cssH: 800, dpr: 1 };
  const пиксели = (кадр, display) => {
    let штрихов = 0, заливок = 0, градиентов = 0;
    const c = { save(){}, restore(){}, beginPath(){}, closePath(){}, moveTo(){}, lineTo(){},
      stroke(){ штрихов++; }, fill(){ заливок++; }, arc(){},
      createLinearGradient(){ градиентов++; return { addColorStop(){} }; },
      set strokeStyle(v){}, set fillStyle(v){}, set lineWidth(v){}, set lineCap(v){} };
    P.drawCometLayer(c, кадр, display);
    return { штрихов, заливок, градиентов };
  };
  const строки = [];
  for (const [id, хвостНужен] of [['C/2020 F3', true], ['2I', true], ['1I', false]]){
    P.state.display.comet = { id, diagnostic: true };
    const до = P.deriveFrame(P.state, окно2);
    const р = P.goToApparition(id);
    must(р, `${id}: goToApparition ничего не вернул`);
    const после = P.deriveFrame(P.state, окно2);
    const сц = после.comet;
    must(сц.quality !== 'degraded', `${id}: после перехода качество ${сц.quality} — дата не та`);
    /* Камера: голова обязана попасть В КАДР, а не «где-то за экраном». */
    const h = сц.head;
    const ra = ((Math.atan2(h.y, h.x)*12/Math.PI) + 24) % 24;
    const dec = Math.asin(Math.max(-1, Math.min(1, h.z)))*180/Math.PI;
    const v = после.xf.j2000ToCamera(ra, dec), p = { x: 0, y: 0 };
    must(v.y > после.xf.cut, `${id}: голова за спиной камеры`);
    после.xf.project(v, p);
    must(p.x >= 0 && p.x < 800 && p.y >= 0 && p.y < 800,
         `${id}: голова вне кадра, экран (${p.x.toFixed(0)}, ${p.y.toFixed(0)})`);
    const откл = Math.acos(Math.max(-1, Math.min(1, v.y)))/D;
    must(откл < 20, `${id}: голова в ${откл.toFixed(0)}° от центра камеры`);
    /* Пиксельный оракул: слой обязан что-то нарисовать. Хвост с
       COMETS-NATURAL-PRESENTATION-1 больше не градиентная полоса, а поле
       показа, поэтому спрашиваем поле: есть ли у объекта натуральный вид
       и несёт ли он энергию. У межзвёздного объекта его нет вовсе. */
    const пик = пиксели(после, P.state.display);
    must(пик.заливок > 0, `${id}: голова не нарисована`);
    must(пик.штрихов >= 3, `${id}: путь и указатели не нарисованы (${пик.штрихов})`);
    const поле = P.cometPresentationField(после);
    const энергия = поле ? поле.total.reduce((a, b) => a + b, 0) : 0;
    must(!!сц.natural === хвостНужен && (энергия > 0) === хвостНужен,
         `${id}: натуральный вид ${сц.natural ? 'есть' : 'отсутствует'}, а ожидалось иное`);
    строки.push(`${id}: ${откл.toFixed(0)}° от центра, ${пик.штрихов} штрихов, ` +
                `хвост ${сц.natural ? 'есть' : 'нет'}`);
  }
  must(P.goToApparition('1P', '2061') === null, 'переход к недоступному появлению состоялся');
  ok('переход к комете: ' + строки.join('; '));
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nкометы: договор держится');
process.exit(fails ? 1 : 0);
