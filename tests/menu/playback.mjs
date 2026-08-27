/* Ход времени: шаг, удержание, скорость, мигание, ось.

   Вынесено из tests/menu.mjs как есть (TEST-SPLIT, Stage 2): проверки,
   их порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, rateChips, els, flushTimers, сброс, frames } from './lib/fake-dom.mjs';
import { P, вид, checked, пуск, setSpan, fire, check, must, отметитьПровал } from './lib/harness.mjs';
/* ── ход ── */
check("выборка по движению", "шаг растягивается там, где светило еле ползёт", () => {
  /* Аналемма собиралась ровным шагом в пять суток, и выходила неправда:
     за сутки её точка проходит от 0.05° у солнцестояний до 0.40° у
     равноденствий — разница восьмикратная. У петель точки слипались, а
     на прямых участках зияли дыры.

     Хуже того: прыжок в два градуса — это сорок экранных пикселей, и
     правило «быстрое тело мельтешит» прятало Солнце совсем. Спрятанное
     Солнце не оставляет точки следа, и половина восьмёрки не рисовалась
     вовсе. Проверяем оба следствия. */
  const было = { дата: P.cam.date, шаг: P.state.playback.sampleStepSec,
                 движ: P.state.playback.sampleMotion, идёт: P.state.playback.running };
  P.state.playback.sampleStepSec = 5*86400;
  P.state.playback.sampleMotion = { body: "sun", degrees: 1.5, minDays: 3, maxDays: 15 };
  P.state.playback.direction = 1;
  const сут = (мс) => { P.cam.date = new Date(мс); P.rebuildFrame();
                        return P.шагВыборкиСек()/86400; };
  const уРавноденствия = сут(Date.UTC(2026, 2, 20, 9, 0));
  const уСолнцестояния = сут(Date.UTC(2026, 5, 21, 9, 0));
  must(Number.isInteger(уРавноденствия) && Number.isInteger(уСолнцестояния),
       `шаг не целыми сутками: ${уРавноденствия} и ${уСолнцестояния}`);
  must(уРавноденствия >= 3 && уРавноденствия <= 6,
       `у равноденствия шаг ${уРавноденствия} суток — слишком грубо`);
  must(уСолнцестояния > уРавноденствия*2,
       `у солнцестояния шаг ${уСолнцестояния}, у равноденствия ${уРавноденствия} — не растянулся`);
  must(уСолнцестояния <= 15, `шаг ${уСолнцестояния} суток вышел за предел`);
  /* УЗЛОВЫЕ ДНИ. Равноденствия и солнцестояния — концы и перекрестье
     восьмёрки, и перепрыгнуть их нельзя: без них у аналеммы нет ни
     верхней точки, ни нижней, ни середины. Шаг, подобранный по
     движению, обязан укоротиться до узла — даже короче обычного
     предела: лишний снимок через сутки не потеря, а пропущенное
     равноденствие — потеря.

     Проходим год так же, как это делает показ, и смотрим, попал ли
     снимок в каждый из четырёх дней. */
  const сдвиг = (P.state.observer.longitudeEastDeg/360)*86400000;
  const вСутки = (мс) => Math.floor((мс + сдвиг)/86400000);
  const узлы = P.узловыеДни(2026).map(вСутки);
  must(узлы.length === 4, `узловых дней найдено ${узлы.length}`);
  const попали = new Set();
  let t = Date.UTC(2026, 0, 1, 9, 0), снимков = 0;
  while (t < Date.UTC(2027, 0, 1) && снимков < 400){
    P.cam.date = new Date(t); P.rebuildFrame();
    if (узлы.includes(вСутки(t))) попали.add(вСутки(t));
    t += P.шагВыборкиСек()*1000; снимков++;
  }
  must(попали.size === 4, `в узловые дни попало ${попали.size} снимков из четырёх`);
  must(снимков > 40 && снимков < 110, `за год ${снимков} снимков — не похоже на аналемму`);
  /* Без просьбы «по движению» шаг остаётся ровным — прежнее поведение. */
  P.state.playback.sampleMotion = null;
  must(P.шагВыборкиСек() === 5*86400, "ровный шаг сломан");
  P.cam.date = было.дата; P.state.playback.sampleStepSec = было.шаг;
  P.state.playback.sampleMotion = было.движ; P.state.playback.running = было.идёт;
  P.rebuildFrame();
  return `у равноденствия ${уРавноденствия} сут, у солнцестояния ${уСолнцестояния}, `
       + `все четыре узловых дня сняты`;
});

check("navSpanNow", "полоса подросла — кадр обязан прийти", () => {
  /* Выбор звёздных суток дописывает под ось строку «−3м 43с по солнечным
     часам», и полоса становится выше: на телефоне 103 → 120 пикселей.
     Раскладка от этого пересчитывается прямо из кадра, а пересчёт
     физически СТИРАЕТ холст — и если следующий кадр никто не позвал, на
     экране остаётся чернота. Ровно это и было видно: выбрал звёздные
     сутки — чёрный экран, вернул обычные — снова чёрный.

     Проверяем не пиксели, а причину: после изменения высоты полосы в
     очереди кадров обязана лежать просьба о новом кадре.

     Кадры надо ПРОГОНЯТЬ, а не выбрасывать: просьба помечена флагом
     «уже просили», и выброшенный колбэк оставил бы флаг поднятым
     навсегда — следующие просьбы молча не пришли бы. */
  const прогнать = () => { while (frames.length) frames.pop()(0); };
  const высота = (h) => { els["timedock"].offsetHeight = h; };
  const былаСкрыта = els["timedock"].hidden;
  els["timedock"].hidden = false;
  высота(103); P.draw(); прогнать();            // высота устоялась
  сброс("frames");
  высота(120); P.draw();                        // полоса подросла
  const попросили = frames.length;
  прогнать();
  must(попросили >= 1,
       "полоса подросла, холст пересчитан и стёрт, а кадра никто не попросил");
  /* И наоборот: высота прежняя — просьбы быть не должно, иначе кадры
     пошли бы без конца, каждый прося следующий. */
  сброс("frames"); P.draw();
  const лишние = frames.length; прогнать();
  must(лишние === 0, `высота не менялась, а кадров попросили ${лишние}`);
  сброс("frames"); высота(103); P.draw();
  const обратно = frames.length; прогнать();
  must(обратно >= 1, "полоса уменьшилась, а кадра никто не попросил");
  /* Возвращаем полосу как было, чтобы соседние проверки считали свои
     отступы от прежней величины. */
  высота(0); els["timedock"].hidden = былаСкрыта; P.draw(); прогнать(); сброс("frames");
  return "изменение высоты полосы просит кадр, неизменная — нет";
});

check("navStep", "‹ и ›: нажатие переносит, удержание показывает", () => {
  /* Один прибор вместо двух. Прежде внизу стояли ход со своим масштабом и
     эпоха со своим шагом лет; теперь величина одна — выбранный Δt.
     Короткое нажатие переносит ровно на него, долгое показывает, что за
     него меняется: малый промежуток ходом, крупный миганием. */
  checked.add("navPrev"); checked.add("navNext");
  if (P.playing()) пуск();
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1h"));
  const t0 = Date.UTC(2026, 6, 30, 21, 0);
  P.cam.date = new Date(t0);
  fire("navNext","click");
  must(P.cam.date.getTime() - t0 === 3600000,
       `нажатие дало ${(P.cam.date.getTime() - t0)/60000} мин вместо часа`);
  fire("navPrev","click");
  must(P.cam.date.getTime() === t0, "нажатие назад не вернуло в тот же миг");

  /* Короткое нажатие пальцем — ровно один шаг, и никакого хода. */
  fire("navNext","pointerdown"); fire("navNext","pointerup");
  must(P.cam.date.getTime() - t0 === 3600000 && !P.playing(),
       "короткое нажатие дало не ровно шаг");
  P.cam.date = new Date(t0);

  /* Долгое — ход, и он не удваивается шагом: фильм не начинается прыжком. */
  сброс("frames");
  fire("navNext","pointerdown"); flushTimers();
  must(P.playing() && P.state.playback.direction > 0, "удержание не пустило ход");
  let f = frames.pop(); f(0); f = frames.pop(); f(500);
  const находу = P.cam.date.getTime();
  must(находу > t0 && находу - t0 < 3600000,
       `за удержание время прошло ${(находу - t0)/60000} мин — похоже на шаг, а не на ход`);
  fire("navNext","pointerup");
  must(!P.playing(), "отпустил, а ход идёт");

  сброс("frames");
  fire("navPrev","pointerdown"); flushTimers();
  must(P.playing() && P.state.playback.direction < 0, "удержание «‹» не увело время назад");
  fire("navPrev","pointerup");

  /* Крупный промежуток фильмом не показывают: за сто лет между кадрами
     небо меняется меньше, чем видно глазу. Показывают миганием. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "100y"));
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  P.opt.cmp = false; P.setCmpDate(null);
  fire("navNext","pointerdown"); flushTimers();
  must(P.state.time.blink, "на крупном промежутке удержание не замигало");
  must(!P.playing(), "крупный промежуток пошёл фильмом");
  const м = P.state.time.blink;
  const δлет = Math.abs(new Date(м.a).getUTCFullYear() - new Date(м.b).getUTCFullYear());
  must(δлет === 100, `мигаем между эпохами в ${δлет} лет`);
  fire("navNext","pointerup");
  must(!P.state.time.blink, "отпустил, а мигание идёт");
  must(P.cam.date.getUTCFullYear() === 2026,
       `после удержания остались в ${P.cam.date.getUTCFullYear()} — удержание переносит, а должно показывать`);

  /* Старой модели — двух приборов времени, хода со своим масштабом и
     отдельной эпохи — в разметке не остаётся вовсе. Кнопка хода при этом
     законна: она пускает ТО ЖЕ время тем же startPlay, а не заводит
     второй прибор (PLAY-0). */
  must(!/id="navBack"|id="epochPick"|id="epochBack"|id="epochFwd"|id="epochBlink"|id="epochNow"|id="epochList"|id="epochFree"/.test(html),
       "органы прежней модели времени остались в разметке");
  must(!/id="play"|id="playBack"|id="spanPick"/.test(html),
       "кнопки хода вернулись в панель — это второе место для одной величины");
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "нажатие — точный шаг, удержание — ход или мигание по величине Δt";
});
check("время рядом с градусами", "порядок показаний", () => {
  /* Направление, час и звёздное время — одной строкой; подстрочник с
     высотой и полем идёт под ними. Порядок закреплён: строкой ниже
     показания налезали на поисковую строку панели, которая начинается
     сразу под шапкой. Ползунка в шапке нет — время тянут на нижней оси.
     Даты в шапке тоже нет: она стоит внизу, у оси, и повторять её здесь
     значит занимать место дважды сказанным. */
  must(/class="dir num" id="runTime"/.test(html),
       "время не тем же классом, что градусы — значит и не тем же кеглем");
  const at = s => html.indexOf(s);
  const line = ['id="hudDir"','id="runTime"','id="hudSt"'];
  must(!/id="runDate"/.test(html), "дата вернулась в шапку — она уже есть на оси");
  must(!/id="runBar"/.test(html), "ползунок вернулся в шапку — это второй орган времени");
  for (let i = 1; i < line.length; i++)
    must(at(line[i]) > at(line[i-1]), `${line[i]} стоит раньше ${line[i-1]}`);
  for (const s of line)
    must(at(s) < at('id="hudSub"'), `${s} оказался ниже подстрочника`);
  /* все четверо обязаны лежать внутри одной строки .top */
  const top = html.indexOf('<div class="top">');
  const topEnd = html.indexOf('id="hudSub"');
  for (const s of line)
    must(at(s) > top && at(s) < topEnd, `${s} вне строки .top`);
  return "направление, час и звёздное время — одной строкой, даты и ползунка в шапке нет";
});
check("место показа времени", "дата и время в шапке", () => {
  /* просили справа от градусов, в одной строке — значит внутри шапки,
     после показаний направления и перед кнопкой полного экрана */
  const bar = html.indexOf('<div id="topbar">');
  const barEnd = html.indexOf('</div>', html.indexOf('id="hudSub"'));
  const run = html.indexOf('id="run"');
  const hud = html.indexOf('id="hud"');
  const fs = html.indexOf('id="fsTop"');
  must(bar >= 0 && run > bar, "показ времени вне шапки");
  must(run > hud, "показ времени стоит раньше показаний направления");
  must(run < fs, "показ времени оказался после кнопки полного экрана");
  must(!/#run\{[^}]*position:fixed/.test(html),
       "показ времени всё ещё позиционируется отдельно от шапки");
  return "в шапке, справа от градусов";
});
check("navBar-вид", "ось времени видна и не лежит на небе", () => {
  /* Прежде ползунок суток лежал прямо на карте, и его ручка читалась как
     пятно на куполе. Ось живёт своей полосой внизу, с фоном и границей,
     поэтому от неба она отделена не тенями, а самой полосой. */
  must(!/#runBar/.test(html), "стили ползунка шапки остались, а его самого нет");
  const dock = /#timedock\{([^}]*)\}/.exec(html);
  must(dock, "правил для #timedock нет");
  must(/position:fixed/.test(dock[1]) && /bottom:/.test(dock[1]),
       `ось не прибита к низу: ${dock[1]}`);
  must(/background:/.test(dock[1]) && /border-top:/.test(dock[1]),
       "у оси нет ни фона, ни границы — она сольётся с небом");
  const track = /#timedock #navTrack\{([^}]*)\}/.exec(html);
  must(track, "правил для дорожки времени нет");
  const высота = track && /height:(\d+)px/.exec(track[1]);
  must(высота && +высота[1] >= 36,
       `зона захвата дорожки ${высота ? высота[1] : "?"} px — под палец мало`);
  const thumb = /#timedock #navThumb\{([^}]*)\}/.exec(html);
  const размер = thumb && /width:(\d+)px/.exec(thumb[1]);
  must(размер && +размер[1] >= 20, `ручка ${размер ? размер[1] : "?"} px — мала для пальца`);
  return `полоса внизу с фоном и границей, захват ${высота[1]} px, ручка ${размер[1]} px`;
});
/* Четыре опорные даты года: кнопка ставит ДАТУ и ничего больше, год
   берётся у нынешней даты карты, а не «сегодняшний». Проверки написаны
   ЧЕТЫРЬМЯ строками, а не циклом: опись читает их по началу строки
   `check("id", "имя"`, и собранное в цикле имя ей не видно. */
function опорная(id, мес, день){
  P.cam.date = new Date(Date.UTC(2031, 7, 27, 20, 17));
  const ч = P.cam.date.getUTCHours(), м = P.cam.date.getUTCMinutes();
  const кам = JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
                               alt: P.state.camera.altitudeDeg });
  const ш = P.state.observer.latitudeDeg;
  fire(id, "click");
  const п = { y: P.cam.date.getUTCFullYear(), mo: P.cam.date.getUTCMonth(),
              d: P.cam.date.getUTCDate() };
  must(п.y === 2031, `год ${п.y}, а карта стояла в 2031`);
  must(п.mo === мес && п.d === день, `дата ${п.mo+1}-${п.d}, ждали ${мес+1}-${день}`);
  must(P.cam.date.getUTCHours() === ч && P.cam.date.getUTCMinutes() === м, "час карты уехал");
  must(JSON.stringify({ az: P.state.camera.azimuthNorthDeg,
                        alt: P.state.camera.altitudeDeg }) === кам, "камера тронута");
  must(P.state.observer.latitudeDeg === ш, "широта тронута");
  return `${п.y}-${п.mo+1}-${п.d}, час на месте`;
}
check("markMar", "опорная дата: около 20 марта", () => опорная("markMar", 2, 20));
check("markJun", "опорная дата: около 21 июня", () => опорная("markJun", 5, 21));
check("markSep", "опорная дата: около 22 сентября", () => опорная("markSep", 8, 22));
check("markDec", "опорная дата: около 21 декабря", () => опорная("markDec", 11, 21));

check("youngMoon", "«Молодой месяц» ведёт дату, а не фазу", () => {
  /* Кнопка стоит у ДАТЫ и меняет только её: фаза Луны не ручка, она
     следствие даты, и час карты должен пережить переход — иначе сценарий
     «выбрать день, потом найти закат» ломается на первом же шаге. */
  P.cam.date = new Date(Date.UTC(2026, 8, 23, 20, 17));
  const ч = P.cam.date.getHours(), м = P.cam.date.getMinutes();
  const было = P.cam.date.toISOString().slice(0, 10);
  fire("youngMoon", "click");
  must(P.cam.date.toISOString().slice(0, 10) !== было, "дата не изменилась");
  must(P.cam.date.getHours() === ч && P.cam.date.getMinutes() === м,
       `час уехал: ${ч}:${м} → ${P.cam.date.getHours()}:${P.cam.date.getMinutes()}`);
  const ε = P.evalValue({ op: "angular-separation", a: { kind: "body", name: "sun" },
                          b: { kind: "body", name: "moon" } }, +P.cam.date);
  return `${было} → ${P.cam.date.toISOString().slice(0,10)}, расхождение ${ε.toFixed(0)}°`;
});
check("nowBtn", "«Когда» ставит нынешний миг целиком", () => {
  /* Прежде подписей-кнопок было две — «Дата» ставила число, «Время» час.
     После слияния строк делить стало нечего: миг один, и кнопка одна.
     Проверяем обе половины разом, иначе легко получить кнопку, которая
     ставит час и забывает число. */
  P.cam.date = new Date(Date.UTC(2020, 0, 1, 3, 7));
  fire("nowBtn", "click");
  const n = new Date();
  must(P.cam.date.getFullYear() === n.getFullYear()
       && P.cam.date.getMonth() === n.getMonth()
       && P.cam.date.getDate() === n.getDate(),
       `дата осталась ${P.cam.date.toISOString().slice(0, 10)}`);
  must(Math.abs(P.cam.date.getHours()*60 + P.cam.date.getMinutes()
                - (n.getHours()*60 + n.getMinutes())) <= 1,
       `время ${P.cam.date.getHours()}:${P.cam.date.getMinutes()}`);
  /* И поля остаются РАЗДЕЛЬНЫМИ: строка одна, а записи у них свои. */
  must(/id="date"[\s\S]*?id="time"/.test(html), "поля даты и времени слились в одно");
  must(/<div class="pair when">/.test(html), "поля не поставлены в одну строку");
  P.cam.date = new Date(Date.UTC(2026, 6, 29, 21, 6));
  return "одна кнопка ставит и число, и час; поля порознь";
});
check("run", "показ даты и времени над картой", () => {
  const box = document.getElementById("run");
  must(!box.hidden, "показ спрятан");
  if (P.playing()) пуск();
  P.cam.date = new Date(2026, 7, 13, 23, 45, 7);
  P.syncTimeInputs();
  /* Дата со днём недели ушла вниз, к оси времени: в шапке остались час и
     звёздное время, а дату здесь повторять незачем. */
  P.rebuildFrame(); P.draw();
  const d = els["navHere"].textContent;
  const t = document.getElementById("runTime").textContent;
  must(d.includes("13 августа 2026"), `дата на оси «${d}»`);
  must(d.includes("четверг"), `нет дня недели: «${d}»`);
  must(t === "23:45", `время «${t}» — секунды не нужны`);
  must(/^S \d/.test(els["hudSt"].textContent),
       `в шапке рядом с часом не звёздное время: «${els["hudSt"].textContent}»`);
  /* и на ходу остаётся, и после остановки не пропадает */
  сброс("frames"); пуск();
  must(!box.hidden, "при ходе показ пропал");
  const f = frames.pop(); f(0);
  пуск();
  must(!box.hidden, "после остановки показ пропал");
  return `${d}, ${t}`;
});
checked.add("runBar");
checked.add("span");
/* runBar больше нет: время тянут на нижней оси */
for (const r of rateChips){
  try {
    setSpan(r);
    /* промежуток проходит за постоянное экранное время: скорость — это
       промежуток, делённый на него, а не число из разметки */
    must(Math.abs(P.playRate() - r/20) < 1,
         `playRate = ${P.playRate()}, ожидалось ${r/20} (промежуток за 20 с)`);
    console.log(`  ok    промежуток ${r} с за экранное время`);
  } catch(e){ отметитьПровал(`промежуток ${r}: ${e.message}`); }
}
setSpan(3600);            // возвращаем умолчание
