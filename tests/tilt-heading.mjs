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
src += `\nglobalThis.__p={cam,orient,альфаОтСевера,направлениеВзгляда,ЕСТЬ_АБСОЛЮТНОЕ,
  подписатьсяНаДатчик,отписатьсяОтДатчика,ТЕКСТЫ_НАКЛОНА,
  жив:()=>датчикЖив,отвечал:()=>датчикОтвечал,
  сказали:()=>сказалиПроНаправление,
  скажи:()=>{сказалиПроНаправление=true;
    note(tr(ЕСТЬ_АБСОЛЮТНОЕ?ТЕКСТЫ_НАКЛОНА.безнаправления:ТЕКСТЫ_НАКЛОНА.безсевера),7000);},
  сообщение:()=>({текст:document.getElementById("note").textContent,
                  скрыто:!!document.getElementById("note").hidden}),
  сброс:()=>{датчикЖив=false;датчикОтвечал=false;сказалиПроНаправление=false;},
  магнитноеСклонение,state};`;
new Function(src)();
const P = globalThis.__p;

let провалов = 0;
const must = (c, m) => { if (!c){ console.error("  ПРОВАЛ " + m); провалов++; } };

/* 1. Источник направления назван явно: карта берёт alpha ТОЛЬКО оттуда,
      где он отсчитан от севера. */
must(P.альфаОтСевера({ webkitCompassHeading: 42, alpha: 300 }) === 318,
     "Safari: курс компаса не переведён в alpha (360 − курс)");
must(P.альфаОтСевера({ type: "deviceorientationabsolute", alpha: 90 }) === 90,
     "абсолютное событие: alpha берётся как есть");
must(P.альфаОтСевера({ type: "deviceorientation", absolute: true, alpha: 90 }) === 90,
     "обычное событие с absolute=true тоже даёт север");
must(P.альфаОтСевера({ type: "deviceorientation", alpha: 90 }) === null,
     "ОТНОСИТЕЛЬНОЕ событие приняли за сторону света");
must(P.альфаОтСевера({ type: "deviceorientation", absolute: false, alpha: 90 }) === null,
     "absolute=false приняли за сторону света");
must(P.альфаОтСевера({ type: "deviceorientationabsolute", alpha: null }) === null,
     "пустой alpha приняли за сторону света");

/* 1а. НАПРАВЛЕНИЕ ВЗГЛЯДА. Здесь и была беда альбома: азимут считался из
       одного alpha, высота из одного beta, а это верно ТОЛЬКО при
       gamma ≈ 0, то есть в портрете стоймя. Повернул телефон набок — и
       стороны света уехали.

       Короткая запись (третий столбец матрицы со знаком минус) сверяется
       с ЧЕСТНЫМ перемножением трёх матриц Z-X'-Y''. Экономить работу
       можно, проверять — только длинным путём. */
{
  const D2R = Math.PI/180;
  const умн = (A, B) => A.map((стр, i) => [0,1,2].map(j =>
    стр[0]*B[0][j] + стр[1]*B[1][j] + стр[2]*B[2][j]));
  const Rz = (t) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0,0,1]];
  const Rx = (t) => [[1,0,0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
  const Ry = (t) => [[Math.cos(t), 0, Math.sin(t)], [0,1,0], [-Math.sin(t), 0, Math.cos(t)]];
  const честно = (a, b, g) => {
    const R = умн(умн(Rz(a*D2R), Rx(b*D2R)), Ry(g*D2R));
    const v = [-R[0][2], -R[1][2], -R[2][2]];          // R·(0,0,−1)
    return { az: Math.atan2(v[0], v[1])/D2R, alt: Math.asin(Math.max(-1, Math.min(1, v[2])))/D2R };
  };
  let худшее = 0;
  for (let i = 0; i < 400; i++){
    const a = (i*37) % 360, b = ((i*53) % 360) - 180, g = ((i*29) % 180) - 90;
    const наш = P.направлениеВзгляда(a, b, g), ждём = честно(a, b, g);
    const dAz = Math.abs(((наш.az - ждём.az + 540) % 360) - 180);
    const dAlt = Math.abs(наш.alt - ждём.alt);
    худшее = Math.max(худшее, dAlt, Math.cos(наш.alt*D2R) > 0.02 ? dAz : 0);
  }
  must(худшее < 1e-9, `короткая запись разошлась с матрицами на ${худшее}`);

  /* Физические опоры, в которых нельзя ошибиться. */
  const о = (a,b,g) => P.направлениеВзгляда(a,b,g);
  const близко = (x, y, доп=1e-6) => Math.abs(x - y) < доп;
  must(близко(о(0,90,0).alt, 0) && близко(о(0,90,0).az, 0),
       "портрет стоймя при alpha 0 — не горизонт на севере");
  must(близко(о(0,180,0).alt, 90), "портрет, поднятый в зенит, — не зенит");
  must(близко(о(0,0,0).alt, -90), "плашмя экраном вверх — не взгляд под ноги");
  must(близко(((о(90,90,0).az % 360) + 360) % 360, 270),
       `alpha 90 в портрете дал азимут ${о(90,90,0).az}`);

  /* И ГЛАВНОЕ: тот же физический взгляд, но телефон повёрнут набок.
     Альбом получается поворотом ВОКРУГ ЛИНИИ ВЗГЛЯДА — крен, — и
     азимут с высотой от него меняться не имеют права. */
  const кренить = (a, b, g, угол) => {
    /* поворот прибора вокруг собственной оси −Z на угол: Z-X'-Y'' с
       добавленным вращением вокруг Z прибора равносилен перемножению */
    const R = умн(умн(умн(Rz(a*D2R), Rx(b*D2R)), Ry(g*D2R)), Rz(угол*D2R));
    const v = [-R[0][2], -R[1][2], -R[2][2]];
    return { az: Math.atan2(v[0], v[1])/D2R, alt: Math.asin(Math.max(-1,Math.min(1,v[2])))/D2R };
  };
  for (const [a,b,g] of [[0,90,0],[90,120,0],[210,150,0],[45,100,0]]){
    const прямо = о(a,b,g);
    for (const угол of [90, -90, 180]){
      const набок = кренить(a,b,g,угол);
      must(близко(набок.alt, прямо.alt, 1e-9) &&
           близко(((набок.az - прямо.az + 540) % 360) - 180, 0, 1e-9),
           `крен на ${угол}° сдвинул взгляд: ${прямо.az.toFixed(3)}/${прямо.alt.toFixed(3)} → `
         + `${набок.az.toFixed(3)}/${набок.alt.toFixed(3)}`);
    }
  }
}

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
  /* Компас телефона показывает МАГНИТНЫЙ север, карта считает азимут от
     ИСТИННОГО, и между ними склонение. Этот стенд про ПОВОРОТ — про то,
     что три угла события разбираются как один поворот, — поэтому
     склонение он берёт готовым у его хозяина и прибавляет к ожидаемому.
     Проверка самой поправки живёт отдельно (tests/magnetic.mjs), а
     проверка того, что она вообще применяется, — в стенде панели. */
  const скл = P.магнитноеСклонение(P.state.observer.latitudeDeg,
                                   P.state.observer.longitudeEastDeg, P.cam.date);
  const отСевера = (a) => ((a % 360) + 540) % 360 - 180;
  P.orient({ type: "deviceorientationabsolute", alpha: 90, beta: 90 });
  must(Math.abs(отСевера(P.cam.azimuthNorthDeg - 270 - скл)) < 1e-9,
       `абсолютное событие дало азимут ${P.cam.azimuthNorthDeg}, `
       + `ждали 270 плюс склонение ${скл.toFixed(2)}°`);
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

  /* АЛЬБОМ. Тот же физический взгляд — спиной на север, горизонт, — но
     телефон повёрнут набок. Азимут и высота обязаны остаться теми же.
     Прежние формулы («азимут из alpha, высота из beta») давали здесь
     270° и минус девяносто: стороны света уезжали ровно на поворот
     телефона, а карта в портрете при этом была верна. */
  P.cam.dome = false;
  for (const [имя, a, b, g] of [["левым боком вниз", 90, 0, -90],
                                ["правым боком вниз", 270, 0, 90]]){
    P.orient({ type: "deviceorientationabsolute", alpha: a, beta: b, gamma: g });
    must(Math.abs(отСевера(P.cam.azimuthNorthDeg - скл)) < 1e-6,
         `альбом (${имя}): азимут ${P.cam.azimuthNorthDeg}, а взгляд на север `
         + `(со склонением ${скл.toFixed(2)}°)`);
    must(Math.abs(P.cam.altitudeDeg) < 1e-6,
         `альбом (${имя}): высота ${P.cam.altitudeDeg}, а взгляд в горизонт`);
  }
  /* и подъём к небу из альбома тоже работает */
  P.orient({ type: "deviceorientationabsolute", alpha: 90, beta: 0, gamma: -135 });
  must(P.cam.altitudeDeg > 40 && P.cam.altitudeDeg < 50,
       `альбом, поднятый на 45°: высота ${P.cam.altitudeDeg}`);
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
