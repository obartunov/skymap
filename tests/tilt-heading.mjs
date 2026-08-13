/* Откуда карта берёт сторону света.

   Проверяется не датчик — его в стенде нет и подделать его честно
   нечем, — а РАЗВИЛКА: какое событие даёт азимут, какое не даёт ни при
   каких обстоятельствах, и что человеку говорят в каждом отказе.

   Цена ошибки здесь несимметрична. Отказ виден: небо не двигается, и
   человек читает причину. А принятый за азимут ОТНОСИТЕЛЬНЫЙ угол не
   виден никак — карта просто показывает не ту сторону света, и понять
   это можно лишь по настоящему небу. Поэтому главная проверка ниже —
   что относительное событие азимут НЕ меняет. */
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
const подписки = {};
global.window = { devicePixelRatio: 3, DeviceOrientationEvent: function(){},
  ondeviceorientationabsolute: null };
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
Object.defineProperty(global, 'isSecureContext', { value: true, configurable: true });
global.addEventListener = (и, f) => { (подписки[и] ||= []).push(f); };
global.removeEventListener = (и, f) => { подписки[и] = (подписки[и]||[]).filter(g => g !== f); };
global.matchMedia = () => ({ matches: true });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};

let src = (blocks[0] + "\n" + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA','globalThis.SKYDATA');
src += `\nglobalThis.__p={cam,orient,ориентацияОтСевера,ЕСТЬ_АБСОЛЮТНОЕ,
  подписатьсяНаДатчик,отписатьсяОтДатчика,ТЕКСТЫ_НАКЛОНА,
  безНаправления:()=>датчикБезНаправления,безСевера:()=>датчикБезСевера,
  отвечал:()=>датчикОтвечал,
  сброс:()=>{датчикОтвечал=false;датчикБезНаправления=false;датчикБезСевера=false;}};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };

/* 1. Источник направления назван явно. */
must(P.ориентацияОтСевера({ webkitCompassHeading: 42, alpha: 300 }) === 42,
     "Safari: сторону света берут не у компаса");
must(P.ориентацияОтСевера({ type: "deviceorientationabsolute", alpha: 90 }) === 270,
     "абсолютное событие: azimuth = 360 − alpha");
must(P.ориентацияОтСевера({ type: "deviceorientation", absolute: true, alpha: 90 }) === 270,
     "обычное событие с absolute=true тоже даёт север");
must(P.ориентацияОтСевера({ type: "deviceorientation", alpha: 90 }) === null,
     "ОТНОСИТЕЛЬНОЕ событие приняли за сторону света");
must(P.ориентацияОтСевера({ type: "deviceorientation", absolute: false, alpha: 90 }) === null,
     "absolute=false приняли за сторону света");
must(P.ориентацияОтСевера({ type: "deviceorientationabsolute", alpha: null }) === null,
     "пустой alpha приняли за сторону света");

/* 2. Главное: относительное событие НЕ двигает азимут карты. Ошибка
      здесь не видна человеку — карта просто показывает не ту сторону. */
{
  P.cam.azimuthNorthDeg = 123;
  P.сброс();
  P.orient({ type: "deviceorientation", alpha: 90, beta: 45 });
  must(P.cam.azimuthNorthDeg === 123,
       `относительное событие сдвинуло азимут на ${P.cam.azimuthNorthDeg}`);
  must(P.отвечал() === false, "относительное событие сочли ответом датчика");
  must(P.безСевера() === true, "не отметили, что севера нет");
  must(P.безНаправления() === false, "спутали «нет севера» с «компас молчит»");
}

/* 3. Абсолютное событие азимут двигает — и высоту тоже. */
{
  P.cam.dome = true;
  P.сброс();
  P.orient({ type: "deviceorientationabsolute", alpha: 90, beta: 45 });
  must(Math.abs(P.cam.azimuthNorthDeg - 270) < 1e-9,
       `абсолютное событие дало азимут ${P.cam.azimuthNorthDeg}`);
  must(Math.abs(P.cam.altitudeDeg - 45) < 1e-9,
       `наклон 45 дал высоту ${P.cam.altitudeDeg}`);
  must(P.отвечал() === true, "ответ датчика не засчитан");
}

/* 4. Два разных отказа — два разных объяснения. Совет про восьмёрку
      уместен ТОЛЬКО когда абсолютное событие есть, а компас в нём
      молчит: иначе он посылает человека калибровать исправный компас. */
{
  P.сброс();
  P.orient({ type: "deviceorientationabsolute", alpha: null, beta: 30 });
  must(P.безНаправления() === true && P.безСевера() === false,
       "молчащий компас не отличили от отсутствия севера");
  must(/восьмёркой/.test(P.ТЕКСТЫ_НАКЛОНА.безнаправления.ru),
       "в тексте про молчащий компас нет совета калибровать");
  must(!/восьмёркой/.test(P.ТЕКСТЫ_НАКЛОНА.безсевера.ru),
       "браузеру без севера советуют водить восьмёркой — совет не по адресу");
  must(/север/.test(P.ТЕКСТЫ_НАКЛОНА.безсевера.ru),
       "текст про отсутствие севера не говорит о севере");
}

/* 5. Подписка идёт на ОБА события, когда абсолютное есть, и отписка —
      тоже на оба: иначе после отпускания датчик продолжал бы двигать
      карту. */
{
  must(P.ЕСТЬ_АБСОЛЮТНОЕ === true, "живость: в стенде абсолютное событие не объявлено");
  P.подписатьсяНаДатчик();
  must((подписки["deviceorientationabsolute"]||[]).length === 1,
       "не подписались на абсолютное событие");
  must((подписки["deviceorientation"]||[]).length === 1,
       "не подписались на обычное событие");
  P.отписатьсяОтДатчика();
  must((подписки["deviceorientationabsolute"]||[]).length === 0 &&
       (подписки["deviceorientation"]||[]).length === 0,
       "после отписки слушатели остались");
}

/* 6. И в сборке видно, что абсолютное событие спрашивают: без него на
      Android стороны света не бывает вовсе. */
must(/deviceorientationabsolute/.test(html), "в сборке нет абсолютного события");

console.log(провалов ? `\nСторона света: ПРОВАЛОВ ${провалов}` : "\nСторона света: источник назван верно");
if (провалов) process.exit(1);
