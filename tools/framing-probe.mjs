/* Разведка кадра для опыта «Месяц и широта» (MOON-LATITUDE-1P, п. 3).
   Меряет, что влезает в кадр при разных взгляде и увеличении. Ничего не
   чинит: только числа, по которым потом выбирается framing. */
/* ── Месяц и широта (MOON-LATITUDE-1) ─────────────────────────────────
   Первый настоящий опыт на механизме LATITUDE: один и тот же молодой
   месяц, а наблюдатель едет по меридиану — и серп поворачивается.

   Модель учебная и названная вслух: λ = λ☉ + ε, β = 0. Здесь не сегодня-
   шняя Луна, а чистая зависимость «широта → вид».

   Мерка углов общая со стендом лаборатории месяца
   (tests/lib/moon-углы.mjs): два стенда обязаны спорить об одном числе.

   Никакого «правильного ответа» в коде нет. Лодочная широта ищется
   ДВАЖДЫ и разными путями: по самой Луне и по независимому зенитному
   условию, которое про Луну не знает вовсе. Совпадение двух поисков и
   есть доказательство. */
import fs from 'fs';
import { сделатьУглы } from '../tests/lib/moon-углы.mjs';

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
src += `\nglobalThis.__p={state,cam,rebuildFrame,кадр:()=>frame,setInputViewport,
        createEarthObserver,лабораторныйКадр,лабораторнаяЛуна,moonPos,sunPos,
        julianDay,obliq,eclRect,fromRect,широтныйКадр,точкаНаблюдения,
        лабОткрыть,лабЗакрыть,латОткрыть,латЗакрыть,латПоставить,
        EVENTS:window.EVENTS,showEvent,draw};`;
new Function(src)();
const P = globalThis.__p;
const углы = сделатьУглы(P, D);

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

const окно = { w: 1200, h: 800, dpr: 2, cssW: 600, cssH: 400, topInset: 0, botInset: 0 };
P.setInputViewport(окно);
const D = Math.PI/180;
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.state.time.instant = new Date(Date.UTC(2026, 2, 20, 12, 0));
P.state.camera.mode = "horizon";
const РАВНОДЕНСТВИЕ = Date.UTC(2026, 2, 20, 12, 0);
const КАДРЫ = [["телефон 412×850", 824, 1700, 2, 96, 206],
               ["лекция 1280×720", 2560, 1440, 2, 112, 148]];
const ШИРОТЫ = [60, 45, 30, 23.45, 15, 0, -15, -30];
const лаб = (ш, ε, окно) => P.лабораторныйКадр(P.state,
  { active: true, selectedDayMs: РАВНОДЕНСТВИЕ, latitudeDeg: ш, elongationDeg: ε }, окно);

function проба(имяКадра, окно, alt, zoom, ε){
  P.state.camera.altitudeDeg = alt; P.state.camera.zoom = zoom;
  P.state.camera.azimuthNorthDeg = 270;
  let всеВидны = true, худЛуна = "", отчёт = [];
  for (const ш of ШИРОТЫ){
    const к = лаб(ш, ε, окно);
    const у = углы(к);
    const л = к.scene.luminaries.moon;
    const вКадре = (p) => p && p.x >= 0 && p.x <= окно.w && p.y >= окно.topInset
                                        && p.y <= окно.h - окно.botInset;
    /* горизонт под Луной: та же дверь, что рисует линию горизонта */
    const напр = (a, h) => { const A = (a + 180)*D, H = h*D, c = Math.cos(H);
      return { x: Math.sin(A)*c, y: Math.cos(A)*c, z: Math.sin(H) }; };
    const пр = (v) => { const o = {x:0,y:0};
      const cam = к.xf.horizontalToCamera(v, {x:0,y:0,z:0});
      if (cam.y <= к.xf.cut) return null;
      к.xf.project(cam, o); return o; };
    const гор = пр(напр(у.азимут, 0));
    const луна = л && л.inProjection ? л.screen : null;
    const эклВыше = пр(напр(у.азимут, Math.min(89, у.высота + 20)));
    const ок = вКадре(луна) && вКадре(гор) && !!эклВыше;
    if (!ок){ всеВидны = false; худЛуна += ` φ${ш}`; }
    отчёт.push({ ш, лунаY: луна ? (луна.y/окно.dpr).toFixed(0) : "—",
                 горY: гор ? (гор.y/окно.dpr).toFixed(0) : "—",
                 высота: у.высота.toFixed(1), ок });
  }
  return { всеВидны, худЛуна, отчёт };
}

for (const [имя, w, h, dpr, top, bot] of КАДРЫ){
  const окно = { w, h, dpr, cssW: w/dpr, cssH: h/dpr, topInset: top, botInset: bot };
  P.setInputViewport(окно);
  console.log(`\n${имя}  (полезная высота ${((h-top-bot)/dpr).toFixed(0)} css px)`);
  console.log('  alt  zoom   всё видно   где нет');
  for (const alt of [4, 8, 10, 12, 15, 20])
    for (const zoom of [0.8, 1, 1.2, 1.6, 2]){
      const р = проба(имя, окно, alt, zoom, 45);
      console.log(`  ${String(alt).padStart(3)}  ${String(zoom).padStart(4)}   `
                + `${р.всеВидны ? "да " : "нет"}        ${р.худЛуна}`);
    }
  /* подробности лучшего из найденных */
  for (const [alt, zoom] of [[10, 1], [12, 1.2]]){
    const р = проба(имя, окно, alt, zoom, 45);
    console.log(`  --- alt ${alt}, zoom ${zoom}: φ / высота Луны / y Луны / y горизонта (css)`);
    for (const о of р.отчёт)
      console.log(`      ${String(о.ш).padStart(6)}  ${о.высота.padStart(5)}°  `
                + `${String(о.лунаY).padStart(5)}  ${String(о.горY).padStart(5)}  ${о.ок ? "" : "← вне кадра"}`);
  }
}
