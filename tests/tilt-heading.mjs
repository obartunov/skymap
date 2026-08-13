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
  жив:()=>датчикЖив,отвечал:()=>датчикОтвечал,
  сказали:()=>сказалиПроНаправление,
  скажи:()=>{сказалиПроНаправление=true;
    note(tr(ЕСТЬ_АБСОЛЮТНОЕ?ТЕКСТЫ_НАКЛОНА.безнаправления:ТЕКСТЫ_НАКЛОНА.безсевера),7000);},
  сообщение:()=>({текст:document.getElementById("note").textContent,
                  скрыто:!!document.getElementById("note").hidden}),
  сброс:()=>{датчикЖив=false;датчикОтвечал=false;сказалиПроНаправление=false;}};`;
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
  must(P.отвечал() === false, "относительное событие сочли стороной света");
  must(P.жив() === true, "не заметили, что датчик жив");
}

/* 3. Абсолютное событие двигает азимут — и высоту.

      ВЫСОТА СЧИТАЕТСЯ ОТ ЗАДНЕЙ СТОРОНЫ телефона: человек держит его
      перед собой как окно и смотрит сквозь. Знак здесь был перевёрнут,
      и жест выходил наоборот тому, ради чего наведение и делали:
      поднимаешь телефон к небу — карта уходит под горизонт, кладёшь
      экраном вверх — показывает зенит. В куполе высота зажата снизу
      нулём, поэтому подъём к небу не менял ВООБЩЕ НИЧЕГО. */
{
  P.cam.dome = false;                    // в куполе низ зажат нулём, знак там не виден
  P.сброс();
  P.orient({ type: "deviceorientationabsolute", alpha: 90, beta: 90 });
  must(Math.abs(P.cam.azimuthNorthDeg - 270) < 1e-9,
       `абсолютное событие дало азимут ${P.cam.azimuthNorthDeg}`);
  must(Math.abs(P.cam.altitudeDeg) < 1e-9,
       `телефон стоймя дал высоту ${P.cam.altitudeDeg}, а должен горизонт`);
  for (const [beta, высота] of [[180, 90], [150, 60], [120, 30], [105, 15]]){
    P.orient({ type: "deviceorientationabsolute", alpha: 0, beta });
    must(Math.abs(P.cam.altitudeDeg - высота) < 1e-9,
         `подъём к небу: beta ${beta} дал высоту ${P.cam.altitudeDeg}, ждали ${высота}`);
  }
  /* а экраном вверх — это взгляд под ноги, и в Карте он допустим до −20 */
  P.orient({ type: "deviceorientationabsolute", alpha: 0, beta: 0 });
  must(P.cam.altitudeDeg < 0, `экраном вверх дало высоту ${P.cam.altitudeDeg}`);
  /* В куполе низ зажат нулём, но ПОДЪЁМ обязан работать и там: именно он
     и не работал. */
  P.cam.dome = true;
  P.orient({ type: "deviceorientationabsolute", alpha: 0, beta: 150 });
  must(Math.abs(P.cam.altitudeDeg - 60) < 1e-9,
       `в куполе подъём дал высоту ${P.cam.altitudeDeg}, ждали 60`);
  must(P.отвечал() === true, "сторона света не засчитана");
}

/* 4. ДИАГНОСТИКА. Здесь была беда, ради которой всё и переделано: карта
      объявляла компас неисправным по одному лишь отсутствию данных, и
      объявление не снималось, когда сторона света всё-таки приходила.

      4.1 Наклон есть, стороны света ещё нет — это НОРМАЛЬНОЕ начало, и
          тревожить человека нечем. */
{
  P.сброс();
  for (let i = 0; i < 5; i++)
    P.orient({ type: "deviceorientation", alpha: 10 + i, beta: 40, gamma: 3 });
  must(P.жив() === true && P.отвечал() === false, "живость: нужное состояние не собралось");
  must(P.сказали() === false, "по одному отсутствию направления уже пожаловались");
  must(P.сообщение().скрыто || !/компас|направлен/i.test(P.сообщение().текст),
       `на экране висит жалоба: «${P.сообщение().текст}»`);
}

/* 4.2 Сторона света пришла позже — сказанное про её отсутствие обязано
       СНЯТЬСЯ немедленно. Сообщение, противоречащее тому, что человек
       видит на экране, хуже молчания. */
{
  P.сброс();
  P.orient({ type: "deviceorientation", alpha: 30, beta: 40 });
  P.скажи();
  must(P.сказали() === true && !P.сообщение().скрыто, "живость: жалоба не показалась");
  const текстЖалобы = P.сообщение().текст;
  P.orient({ type: "deviceorientationabsolute", alpha: 200, beta: 40 });
  must(P.отвечал() === true, "сторона света не засчитана");
  must(P.сказали() === false, "жалоба осталась висеть в состоянии");
  must(P.сообщение().скрыто, `жалоба осталась на экране: «${P.сообщение().текст}»`);
  must(текстЖалобы.length > 0, "живость: жалоба была пустой");
}

/* 4.3 Чужое сообщение снятием не трогается: за ним другой разговор. */
{
  P.сброс();
  P.orient({ type: "deviceorientation", alpha: 30, beta: 40 });
  P.скажи();
  document.getElementById("note").textContent = "Небо для 55.00°, 37.00°";
  document.getElementById("note").hidden = false;
  P.orient({ type: "deviceorientationabsolute", alpha: 100, beta: 40 });
  must(!P.сообщение().скрыто && /Небо для/.test(P.сообщение().текст),
       "сняли чужое сообщение");
}

/* 4.4 Кратковременная пропажа направления не заставляет мигать: жалоба
       говорится один раз и только пока стороны света НЕ БЫЛО ни разу. */
{
  P.сброс();
  P.orient({ type: "deviceorientationabsolute", alpha: 100, beta: 40 });
  must(P.отвечал() === true, "живость: направление не пришло");
  for (let i = 0; i < 10; i++)
    P.orient({ type: "deviceorientation", alpha: 50, beta: 41 });   // без направления
  must(P.сказали() === false, "после пропажи направления замигали жалобой");
  must(P.сообщение().скрыто || !/Не удалось получить направление/.test(P.сообщение().текст),
       "после пропажи направления показали жалобу");
}

/* 4.5 Про калибровку карта не говорит НИЧЕГО: сигнала о ней ни одно из
       событий не даёт, и догадка стояла на пустом месте. */
{
  /* Смотрим САМИ ТЕКСТЫ, а не сборку целиком: в сборке «восьмёрка» есть
     законно — так называется аналемма, восьмёрка Солнца за год. */
  const слова = Object.values(P.ТЕКСТЫ_НАКЛОНА)
                  .flatMap(т => [т.ru, т.en]).join(" ");
  must(!/восьмёрк|figure eight/i.test(слова), "совет про восьмёрку остался в текстах");
  must(!/откалиброван|calibrat/i.test(слова), "утверждение про калибровку осталось в текстах");
  must(/Не удалось получить направление/.test(P.ТЕКСТЫ_НАКЛОНА.безнаправления.ru),
       "нейтрального текста про направление нет");
  /* А вот это утверждение проверяемое: браузер сам говорит, что
     абсолютного события у него нет. */
  must(/не даёт сторон света/.test(P.ТЕКСТЫ_НАКЛОНА.безсевера.ru),
       "текст про браузер без севера потерялся");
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
