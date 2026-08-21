/* ПЕРВЫЙ RED к договору панорамы горизонта.
 *
 * Лежит в tools/, а не в tests/: часть его требований СЕЙЧАС не
 * выполнима, а `make check` гоняет tests/*.mjs целиком — красный стенд
 * в tests/ уронил бы гейт. Когда появится panorama projection, разделы
 * B и C переедут в tests/panorama.mjs.
 *
 * Что доказывается:
 *   A. Астрономия и trace исправны: sun.day даёт точки восхода и захода
 *      с высотой 0 и настоящими азимутами.
 *   B. При взгляде на юг (Горизонт по умолчанию: az=180, alt=0) оба
 *      ТОЧНЫХ конца дуги лежат дальше угла отсечения проекции и
 *      отбрасываются ДО рисования; крайние реально видимые точки стоят
 *      на высоте около 4°.
 *   C. Увеличение здесь ничего не решает: отсечение считается по
 *      направлению в системе камеры и от zoom не зависит вовсе.
 *
 * Ни астрономия, ни камера, ни cut не трогаются: стенд только меряет.
 */
import fs from 'fs';
import { видДляСтенда } from '../tests/lib/вид.mjs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: String(s).length*7 });
    return (...a) => {}; },
  set: () => true });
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
/* Экранная точка берётся у НАСТОЯЩЕГО владельца — горизонтальнаяТочка,
   той же дверью рисуются линия горизонта и стороны света. Своей копии
   формулы отсечения стенд не заводит. */
src += `\nglobalThis.__p={state,cam,rebuildFrame,кадр:()=>frame,setInputViewport,
        createEarthObserver,путиОписания,горизонтальнаяТочка};`;
new Function(src)();
const P = globalThis.__p;
const К = () => P.кадр();
const вид = видДляСтенда(P);

let провалов = 0, красных = 0;
const факт = (c, m) => { if (!c){ провалов++; console.log('  ПРОВАЛ ' + m); } };
const требование = (c, m) => { if (!c){ красных++; console.log('  RED ' + m); }
                               else console.log('  зелено ' + m); };

/* ── Фикстура ────────────────────────────────────────────────────── */
const МИГ = new Date(Date.UTC(2026, 7, 22, 9, 0));      // 22.08.2026, полдень МСК
const место = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });

console.log('Фикстура: Москва 55.8333N 37.6167E, 22 августа 2026, Горизонт, взгляд на юг.\n');

/* ── A. Astronomy sun.day исправна ───────────────────────────────── */
console.log('A. semantic trace (sun.day):');
const trace = P.путиОписания("sun.day", { observer: место, instant: МИГ })[0].trace;
факт(trace.segments.length === 1, `сегментов ${trace.segments.length}, ждали 1`);
const S = trace.segments[0].samples;
const восход = S[0].position, заход = S[S.length - 1].position;
факт(Math.abs(восход.altitude) < 0.01 && Math.abs(заход.altitude) < 0.01,
     `концы не на горизонте: ${восход.altitude.toFixed(4)}° и ${заход.altitude.toFixed(4)}°`);
const верх = Math.max(...S.map(s => s.position.altitude));
console.log(`  восход az ${восход.azimuth.toFixed(2)}°, заход az ${заход.azimuth.toFixed(2)}°,`
          + ` кульминация ${верх.toFixed(2)}°, точек ${S.length}`);
console.log(`  дуга занимает ${(заход.azimuth - восход.azimuth).toFixed(2)}° по кругу горизонта`);

/* ── B. Оба конца отсечены проекцией ─────────────────────────────── */
console.log('\nB. Горизонт, az=180°, alt=0°, увеличение 1 (значения по умолчанию):');
вид(412, 850, 2, { top: 96, bot: 206 });                 // телефонный кадр
P.state.observer.latitudeDeg = 55.8333; P.state.observer.longitudeEastDeg = 37.6167;
P.cam.date = МИГ;
P.cam.dome = true; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 0; P.cam.zoom = 1;
P.rebuildFrame();

const cut = К().xf.cut;
const cutDeg = Math.acos(Math.max(-1, Math.min(1, cut)))*180/Math.PI;
console.log(`  cut = ${cut} → предел ${cutDeg.toFixed(2)}° от оси взгляда`);

/* угол между направлением и осью взгляда: та же величина, по которой
   решает отсечение (v.y = косинус этого угла) */
const D = Math.PI/180;
const уголОтОси = (azDeg, altDeg) => {
  const A = (azDeg + 180)*D, c = Math.cos(altDeg*D);
  const v = К().xf.horizontalToCamera({ x: Math.sin(A)*c, y: Math.cos(A)*c,
                                        z: Math.sin(altDeg*D) }, { x:0, y:0, z:0 });
  return { deg: Math.acos(Math.max(-1, Math.min(1, v.y)))*180/Math.PI, y: v.y };
};
const наЭкране = (azDeg, altDeg) => {
  const p = P.горизонтальнаяТочка(К(), azDeg, altDeg);   // null = отсечено проекцией
  if (!p) return { отсечено: true };
  const vp = К().viewport;
  return { отсечено: false, x: p.x, y: p.y,
           вКадре: p.x >= 0 && p.x <= vp.width && p.y >= 0 && p.y <= vp.height };
};

for (const [имя, п] of [["восход", восход], ["заход", заход]]){
  const у = уголОтОси(п.azimuth, п.altitude), э = наЭкране(п.azimuth, п.altitude);
  console.log(`  ${имя}: az ${п.azimuth.toFixed(2)}°, alt ${п.altitude.toFixed(3)}°`
            + ` → ${у.deg.toFixed(2)}° от оси (cos ${у.y.toFixed(3)}),`
            + ` ${э.отсечено ? 'ОТСЕЧЁН до рисования' : `экран (${э.x.toFixed(0)}, ${э.y.toFixed(0)})`}`);
  факт(у.deg > cutDeg && э.отсечено,
       `${имя} обязан быть отсечён: ${у.deg.toFixed(2)}° против предела ${cutDeg.toFixed(2)}°`);
}

/* крайние точки дуги, которые проекция всё-таки пропускает */
/* Пределов ДВА, и путать их нельзя: отсечение проекции (точка не
   рисуется вовсе) и край холста (точка нарисована за экраном). */
const прошлиCut = S.filter(s => !наЭкране(s.position.azimuth, s.position.altitude).отсечено);
const вКадре    = S.filter(s => наЭкране(s.position.azimuth, s.position.altitude).вКадре);
факт(прошлиCut.length > 0, "видимых точек дуги нет вовсе");
факт(вКадре.length > 0, "в кадре нет ни одной точки дуги");
const кр = (a) => [a[0].position, a[a.length - 1].position];
const [пCut, зCut] = кр(прошлиCut), [пКадр, зКадр] = кр(вКадре);
console.log(`  прошли отсечение: ${прошлиCut.length} из ${S.length}, крайние alt`
          + ` ${пCut.altitude.toFixed(2)}° (az ${пCut.azimuth.toFixed(1)}°) и`
          + ` ${зCut.altitude.toFixed(2)}° (az ${зCut.azimuth.toFixed(1)}°)`);
console.log(`  попали в кадр:    ${вКадре.length} из ${S.length}, крайние alt`
          + ` ${пКадр.altitude.toFixed(2)}° (az ${пКадр.azimuth.toFixed(1)}°) и`
          + ` ${зКадр.altitude.toFixed(2)}° (az ${зКадр.azimuth.toFixed(1)}°)`);
факт(пCut.altitude > 0.5 && зCut.altitude > 0.5,
     `крайние прошедшие отсечение высоты ${пCut.altitude.toFixed(2)}° и ${зCut.altitude.toFixed(2)}°`);
факт(пКадр.altitude > пCut.altitude && зКадр.altitude > зCut.altitude,
     `край холста обязан быть строже отсечения`);

console.log('\n  крайняя видимая ВЫСОТА при разных кадрах и увеличениях:');
console.log('    кадр            zoom   первая в кадре   последняя в кадре');
for (const [w, hh, ins] of [[412, 850, {top:96, bot:206}], [850, 412, {top:96, bot:140}],
                            [1040, 728, {top:112, bot:148}]])
  for (const z of [0.6, 1, 2]){
    вид(w, hh, 2, ins);
    P.cam.zoom = z; P.rebuildFrame();
    const в = S.filter(s => наЭкране(s.position.azimuth, s.position.altitude).вКадре);
    const текст = в.length
      ? `${в[0].position.altitude.toFixed(2)}°`.padStart(15) +
        `${в[в.length-1].position.altitude.toFixed(2)}°`.padStart(20)
      : '        нет точек в кадре';
    console.log(`    ${String(w)+'×'+String(hh)}`.padEnd(20) + String(z).padStart(4) + текст);
  }
вид(412, 850, 2, { top: 96, bot: 206 });
P.cam.zoom = 1; P.rebuildFrame();

/* ── C. Увеличение не решает ─────────────────────────────────────── */
console.log('\nC. То же при других увеличениях (отсечение считается по направлению):');
for (const z of [0.4, 0.6, 1, 2, 4, 8]){
  P.cam.zoom = z; P.rebuildFrame();
  const в = уголОтОси(восход.azimuth, восход.altitude);
  const э1 = наЭкране(восход.azimuth, восход.altitude);
  const э2 = наЭкране(заход.azimuth, заход.altitude);
  console.log(`  zoom ${String(z).padStart(3)}: восход ${в.deg.toFixed(2)}° от оси,`
            + ` восход ${э1.отсечено ? 'отсечён' : 'виден'}, заход ${э2.отсечено ? 'отсечён' : 'виден'}`);
  факт(э1.отсечено && э2.отсечено, `zoom ${z}: конец дуги вдруг прошёл отсечение`);
}
P.cam.zoom = 1; P.rebuildFrame();

/* ── D. Сколько азимута влезает в кадр по линии горизонта ────────── */
console.log('\nD. Полуразмах азимута на линии горизонта (нужно 111.37° и 110.99°):');
for (const [w, hh, ins] of [[412, 850, {top:96, bot:206}], [850, 412, {top:96, bot:140}],
                            [1040, 728, {top:112, bot:148}]])
  for (const z of [0.4, 0.6, 1]){
    вид(w, hh, 2, ins);
    P.cam.zoom = z; P.rebuildFrame();
    let лучший = 0;
    for (let d = 0; d <= 130; d += 0.05){
      const л = наЭкране(180 - d, 0), п = наЭкране(180 + d, 0);
      if (л.вКадре && п.вКадре) лучший = d; else break;
    }
    console.log(`    ${(w+'×'+hh).padEnd(10)} zoom ${String(z).padStart(4)}:`
              + ` ±${лучший.toFixed(1)}°`);
  }
вид(412, 850, 2, { top: 96, bot: 206 });
P.cam.zoom = 1; P.rebuildFrame();

/* ── Требование B (панорама): сейчас невыполнимо ─────────────────── */
console.log('\nТребование «прямой горизонт + вся дуга» на нынешней проекции:');
{
  const линия = (az) => P.горизонтальнаяТочка(К(), az, 0);
  const юг = линия(180);
  for (const [имя, п] of [["восход", восход], ["заход", заход]]){
    const э = наЭкране(п.azimuth, п.altitude);
    требование(!э.отсечено && э.вКадре, `${имя} внутри кадра`);
    требование(!э.отсечено && юг && Math.abs(э.y - юг.y) < 1,
               `${имя} на строке горизонта (y как у точки юга ${юг ? юг.y.toFixed(0) : '—'})`);
  }
}

console.log(`\nизмерения: провалов ${провалов}; требований панорамы не выполнено ${красных}`);
if (провалов) { console.log('ДИАГНОЗ НЕ ПОДТВЕРЖДЁН'); process.exit(1); }
console.log(красных ? 'RED: диагноз подтверждён, требование панорамы не выполняется'
                    : 'требование выполняется — панорама уже есть?');
