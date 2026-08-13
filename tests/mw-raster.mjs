/* Стенд правила растеризации Млечного Пути.

   Правило простое, но у него две РАЗНЫЕ величины, и путать их нельзя:
   предел полезного разрешения (выше него картинка не лучше) и порог
   окупаемости отдельного холста (ниже него склейка дороже выигрыша).
   Проверяются граничные случаи настоящих экранов, а не круглые числа. */
import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

class FakeCtx { constructor(){ this.canvas = {}; } measureText(t){ return { width: 7 }; }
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
src += `\nglobalThis.__p={mwRasterTarget,drawMilkyWayLayer,MW_MAX_WIDTH,MW_OFFSCREEN_MIN_REDUCTION,
  state,deriveFrame,setInputViewport};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };
const кадр = (cssW, backingW, backingH) =>
  ({ viewport: { width: backingW, height: backingH }, layout: { cssW } });

/* 1. Величины названы по отдельности и не сведены в одно число. */
must(P.MW_MAX_WIDTH === 1024, `предел разрешения ${P.MW_MAX_WIDTH}`);
must(Math.abs(P.MW_OFFSCREEN_MIN_REDUCTION - 1.4) < 1e-9,
     `порог окупаемости ${P.MW_OFFSCREEN_MIN_REDUCTION}`);

/* 2. Граничные случаи настоящих экранов. Уменьшение считается от
      АППАРАТНОЙ ширины: она и есть то, что растеризуется. */
const случаи = [
  ["телефон 390 dpr3",      390,  1170, 2340, "отдельный", 390,  3.000],
  ["MacBook Retina 1440",  1440,  2880, 1800, "отдельный", 1024, 2.813],
  ["4K без Retina",        3840,  3840, 2160, "отдельный", 1024, 3.750],
  ["окно 1200 dpr1",       1200,  1200,  800, "прямо",     null, 1.172],
  ["окно 1440 dpr1",       1440,  1440,  900, "отдельный", 1024, 1.406],
  ["дешёвый 360 dpr1",      360,   360,  740, "прямо",     null, 1.000],
];
for (const [имя, cssW, bw, bh, ждём, ширина, уменьшение] of случаи){
  const ц = P.mwRasterTarget(кадр(cssW, bw, bh));
  const вышло = ц ? "отдельный" : "прямо";
  must(вышло === ждём, `${имя}: ${вышло}, ждали «${ждём}» (уменьшение ${уменьшение})`);
  if (!ц) continue;
  must(ц.w === ширина, `${имя}: ширина мишени ${ц.w}, ждали ${ширина}`);
  /* высота — тем же отношением, а не своим счётом: мишень не имеет права
     искажать геометрию кадра */
  must(ц.h === Math.round(bh * ц.scale), `${имя}: высота ${ц.h} не по отношению ширины`);
  must(Math.abs(ц.w/bw - ц.scale) < 1e-9, `${имя}: масштаб разошёлся с шириной`);
  must(Math.abs(bw/ц.w - уменьшение) < 0.01,
       `${имя}: уменьшение вышло ${(bw/ц.w).toFixed(3)}, ждали ${уменьшение}`);
}

/* 3. Ровно на пороге. 1.4 — «окупается», значит порог включительный;
      чуть ниже — уже нет. Проверяется обеими сторонами, иначе знак
      сравнения можно перепутать и не заметить. */
must(P.mwRasterTarget(кадр(1024, Math.ceil(1024*1.4), 1000)) !== null,
     "ровно на пороге 1.4 отдельный холст не завёлся");
must(P.mwRasterTarget(кадр(1024, Math.floor(1024*1.4) - 1, 1000)) === null,
     "чуть ниже порога всё равно завёлся отдельный холст");

/* 4. Решение пересчитывается на КАЖДЫЙ кадр, а не запоминается. Поворот
      экрана, смена размера окна и переезд на монитор с другим DPR идут
      одним и тем же путём — через viewport кадра, — поэтому проверяется
      именно переключение туда и обратно без застрявших размеров. */
{
  const ряд = [
    ["MacBook", кадр(1440, 2880, 1800), 1024],
    ["внешний 4K", кадр(3840, 3840, 2160), 1024],
    ["окно 1200 dpr1", кадр(1200, 1200, 800), null],
    ["телефон портрет", кадр(390, 1170, 2340), 390],
    ["телефон альбом", кадр(780, 2340, 1170), 780],
    ["окно 1200 dpr1", кадр(1200, 1200, 800), null],
  ];
  for (const [имя, к, ждём] of ряд){
    const ц = P.mwRasterTarget(к);
    must((ц ? ц.w : null) === ждём, `переход → ${имя}: мишень ${ц ? ц.w : "прямо"}, ждали ${ждём}`);
    if (ц) must(ц.h === Math.round(к.viewport.height * ц.scale),
                `переход → ${имя}: высота застряла (${ц.h})`);
  }
}

/* 5. Отказы стоят ПЕРЕД выбором мишени: с погашенным слоем не должно
      быть ни холста, ни склейки — иначе экономия обернулась бы лишней
      работой там, где рисовать вообще нечего. */
{
  const счёт = () => { const с = { n:0, save(){}, restore(){}, globalCompositeOperation:'',
    set globalAlpha(v){}, get globalAlpha(){ return 1; }, drawImage(){ с.n++; } }; return с; };
  const к = { viewport:{ width:1170, height:2340 }, layout:{ cssW:390 },
              sky:{ level:0 }, render:{ quality:"still" }, flat:{ w:1170, h:2340, K:600 },
              xf:{ j2000ToCamera:()=>({ alt:-1, y:-1 }), cut:0, project:()=>{} } };
  const х = счёт();
  P.drawMilkyWayLayer(х, к, { layers:{ mw:false } });
  must(х.n === 0, "погашенный слой всё-таки склеился");
  const д = счёт();
  P.drawMilkyWayLayer(д, { ...к, sky:{ level:1 } }, { layers:{ mw:true }, lighting:"catalog" });
  must(д.n === 0, "днём слой всё-таки склеился");
}

console.log(провалов ? `\nMW растр: ПРОВАЛОВ ${провалов}` : "\nMW растр: правило держится");
if (провалов) process.exit(1);
