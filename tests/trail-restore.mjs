/* ── След: снимок и возврат ────────────────────────────────────────────
 *
 * Низкоуровневая обратимость, и только она: `snapshot()` ↔ `restore()`.
 * Кто и когда решает вернуть след — вопрос жизненного цикла явления и
 * здесь не решается; ссылку след тоже пока не переносит.
 *
 * Точка следа — смысловое положение на небе, а не пиксель. Поэтому и
 * снимок хранит смысл: тела, мгновения, параметры, векторы. Экранные
 * места вычисляются заново из кадра, и после возврата след обязан
 * перепроецироваться, а не остаться фотографией старого экрана.
 */
import fs from 'fs';

const h = fs.readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = new Proxy({}, { get: (t, k) => {
    if (k === 'canvas') return {};
    if (k === 'createRadialGradient') return () => ({ addColorStop(){} });
    if (k === 'measureText') return s => ({ width: 7 });
    return () => {}; }, set: () => true });
function mkEl(id){ return { id, dataset:{}, style:{setProperty(){},removeProperty(){}}, value:'',
  textContent:'', innerHTML:'', children:[], hidden:true,
  classList:{ add(){}, remove(){}, toggle(){}, contains(){return false} },
  clientWidth:1040, clientHeight:800, width:0, height:0, disabled:false,
  addEventListener(){}, removeEventListener(){}, setAttribute(){}, removeAttribute(){},
  getAttribute(){return null}, getContext:()=>ctx, setPointerCapture(){}, closest(){return null},
  appendChild(){}, querySelectorAll(){return[]},
  getBoundingClientRect(){ return {x:0,y:0,left:0,top:0,right:0,bottom:0,width:0,height:0}; } }; }
const els = {};
global.document = { getElementById: id => (els[id] ||= mkEl(id)), createElement: () => mkEl('x'),
  body: mkEl('b'), addEventListener(){}, querySelectorAll: () => [] };
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
Object.defineProperty(global, "navigator", { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {};
global.matchMedia = () => ({ matches: false });
global.getComputedStyle = () => ({ display: "none", visibility: "hidden", opacity: "1" });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
            .replace('window.SKYDATA', 'globalThis.SKYDATA');
src += `\nglobalThis.__p={state,cam,opt,trailEngine,rebuildFrame,кадр:()=>frame,setInputViewport,
        draw,createEarthObserver};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (усл, что) => { if (!усл){ console.log(`  ПРОВАЛ ${что}`); провалов++; } };

P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
P.state.observer = P.createEarthObserver({ latitudeDeg: 55.8333, longitudeEastDeg: 37.6167 });
P.cam.date = new Date(Date.UTC(2026, 7, 26, 21, 0));
P.rebuildFrame();

/* Точки делаем руками: стенд про хранилище, а не про то, кто их родил. */
const точка = (id, тело, п, x, y, z) => ({ id, entityId: тело,
  parameter: { kind: "time", value: п }, instantMs: п,
  sky: { x, y, z }, styleRole: "primary" });
const U = [точка("moon@1", "moon", 1000, 0.1, 0.2, 0.3),
           точка("moon@2", "moon", 2000, 0.2, 0.2, 0.3),
           точка("moon@3", "moon", 3000, 0.3, 0.2, 0.3)];
const P_ЯВЛ = [точка("sun@1", "sun", 5000, 0.9, 0.1, 0.1),
               точка("sun@2", "sun", 6000, 0.8, 0.1, 0.1)];
const слепок = (сн) => JSON.stringify([...сн].sort((a,b)=>a.id<b.id?-1:1));

/* ── T1: пользовательский след переживает явление ───────────────────── */
console.log('T1. след человека переживает явление, след явления исчезает:');
{
  P.trailEngine.clear(); P.trailEngine.append(U);
  const S = P.trailEngine.snapshot();
  /* Явление живёт своей жизнью: чистит и пишет своё. */
  P.trailEngine.clear(); P.trailEngine.append(P_ЯВЛ);
  P.trailEngine.restore(S);
  const после = P.trailEngine.snapshot();
  must(после.length === U.length, `точек ${после.length}, а было ${U.length}`);
  must(слепок(после) === слепок(U), "вернулся не тот след");
  must(!после.some(т => т.entityId === "sun"), "след явления пережил возврат");
  const ids = после.map(т => т.id).sort().join(",");
  must(ids === "moon@1,moon@2,moon@3", `имена точек ${ids}`);
  console.log(`  вернулись те же три точки (${ids}), солнечных нет`);
}

/* ── T2: возврат ЗАМЕНЯЕТ, а не подмешивает ─────────────────────────── */
console.log('\nT2. возврат заменяет содержимое:');
{
  P.trailEngine.clear(); P.trailEngine.append(U);
  const S = P.trailEngine.snapshot();
  P.trailEngine.append(P_ЯВЛ);                       // теперь {U, P}
  must(P.trailEngine.snapshot().length === 5, "проба вакуумна: следа явления нет");
  P.trailEngine.restore(S);
  const после = P.trailEngine.snapshot();
  must(после.length === 3, `после возврата ${после.length} точек — дописали, а не заменили`);
  console.log(`  было {U, P} = 5 точек, после возврата ${после.length}`);
}

/* ── T3: снимок принадлежит звавшему ────────────────────────────────── */
console.log('\nT3. снимок не меняется вслед за движком:');
{
  P.trailEngine.clear(); P.trailEngine.append(U);
  const S = P.trailEngine.snapshot();
  const был = слепок(S);
  /* Глубокая порча нынешнего следа — и точек, и вложенных векторов. */
  const живые = P.trailEngine.snapshot();
  for (const т of живые){ т.entityId = "испорчено"; if (т.sky) т.sky.x = 999; }
  P.trailEngine.append([точка("moon@4", "moon", 4000, 0.4, 0.2, 0.3)]);
  P.trailEngine.clear();
  must(слепок(S) === был, "снимок поехал вслед за движком — это окно, а не снимок");
  P.trailEngine.restore(S);
  must(слепок(P.trailEngine.snapshot()) === был, "из снимка вернулось не то, что снимали");
  console.log(`  порча ${живые.length} точек и вложенных векторов снимка не коснулась`);
}

/* ── T4: повторный возврат ничего не удваивает ──────────────────────── */
console.log('\nT4. возврат идемпотентен:');
{
  P.trailEngine.clear(); P.trailEngine.append(U);
  const S = P.trailEngine.snapshot();
  P.trailEngine.restore(S); const R1 = P.trailEngine.snapshot();
  P.trailEngine.restore(S); const R2 = P.trailEngine.snapshot();
  must(слепок(R1) === слепок(R2) && R1.length === 3,
       `два возврата дали ${R1.length} и ${R2.length} точек`);
  console.log(`  два возврата подряд дают одно и то же (${R1.length} точек)`);
}

/* ── T5: пустой снимок опустошает по-настоящему ─────────────────────── */
console.log('\nT5. пустой снимок опустошает, а не прячет:');
{
  P.trailEngine.clear();
  const пусто = P.trailEngine.snapshot();
  P.trailEngine.append(U); P.trailEngine.append(P_ЯВЛ);
  must(P.trailEngine.snapshot().length === 5, "проба вакуумна: следа нет");
  P.trailEngine.restore(пусто);
  const после = P.trailEngine.snapshot();
  must(после.length === 0, `после пустого снимка осталось ${после.length} точек`);
  /* И новая точка ложится первой, а не шестой: буфер действительно пуст. */
  P.trailEngine.append([точка("moon@9", "moon", 9000, 0.5, 0.5, 0.5)]);
  must(P.trailEngine.snapshot().length === 1, "в опустошённом следе нашлись прежние точки");
  console.log(`  пустой снимок оставил 0 точек, следующая легла первой`);
}

/* ── T6: вернулся СМЫСЛ, и он перепроецируется ──────────────────────── */
console.log('\nT6. после возврата след пересчитывается под новый кадр:');
{
  P.trailEngine.clear(); P.trailEngine.append(U);
  const S = P.trailEngine.snapshot();
  P.trailEngine.clear(); P.trailEngine.restore(S);
  const экран = (к) => P.trailEngine.snapshot().map(т => {
    const v = к.xf.horizontalToCamera(т.sky, {x:0,y:0,z:0}), о = {x:0,y:0};
    к.xf.project(v, о); return о;
  });
  P.rebuildFrame();
  const было = экран(P.кадр());
  P.setInputViewport({ w: 900, h: 1600, dpr: 2, cssW: 450, cssH: 800, topInset: 112, botInset: 254 });
  P.cam.azimuthNorthDeg = (P.state.camera.azimuthNorthDeg + 25) % 360;
  P.rebuildFrame();
  const стало = экран(P.кадр());
  const небоТоЖе = слепок(P.trailEngine.snapshot()) === слепок(U);
  const сдвиг = Math.max(...стало.map((т,i) => Math.hypot(т.x - было[i].x, т.y - было[i].y)));
  must(небоТоЖе, "смысловые точки изменились от смены кадра");
  must(сдвиг > 5, `экранные места не пересчитались (сдвиг ${сдвиг.toFixed(1)} px)`);
  console.log(`  небо то же, экранные места переехали на ${сдвиг.toFixed(0)} px`);
  P.setInputViewport({ w: 1200, h: 2000, dpr: 2, cssW: 600, cssH: 1000, topInset: 112, botInset: 254 });
}

console.log(провалов ? `\nпровалов: ${провалов}`
                     : '\nслед: снимок и возврат обратимы');
if (провалов) process.exit(1);
