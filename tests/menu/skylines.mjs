/* Линии неба и ось времени: экватор, меридиан, эклиптика и её точки,
   блинк-компаратор, соразмерность окна и скорости.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, attrs, classes, flushTimers, сброс, arcs, strokes, frames } from './lib/fake-dom.mjs';
import { P, К, вид, пуск, мигать, setSpan, fire, check, must, tapSky, tapAt } from './lib/harness.mjs';
check("tEq", "небесный экватор: одна окружность склонения ноль", () => {
  /* Экватор — разметка неба, как эклиптика, и стоит рядом с ней: их
     пересечение и есть точка равноденствия, врозь эти две линии смысла не
     имеют. Это ОДНА окружность, а не экваториальная сетка: сетка отвечает
     на другой вопрос — где какие координаты. */
  const списокСлоёв = html.slice(html.indexOf('id="layers"'), html.indexOf('id="extra"'));
  must(/id="tEq"/.test(списокСлоёв), "кнопки экватора нет в «Что показывать»");
  must(списокСлоёв.indexOf('id="tEq"') > списокСлоёв.indexOf('id="tEcl"'),
       "экватор стоит не рядом с эклиптикой");
  P.cam.dome = false; P.cam.fov = 120; P.cam.altitudeDeg = 20; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2027, 2, 20, 20, 21, 7));
  P.opt.eq = false; P.rebuildFrame();
  const штрихиБез = (() => { сброс("strokes"); P.draw(); return strokes; })();
  fire("tEq","click"); P.rebuildFrame();
  сброс("strokes"); P.draw();
  must(P.opt.eq === true, "кнопка не включила слой");
  must(strokes > штрихиБез, "экватор не добавил ни одного штриха");
  /* И это именно склонение ноль в координатах ДАТЫ, той же дверью, что
     эклиптика: иначе две линии разошлись бы на прецессию и пересекались
     бы не там, где Солнце в равноденствие. */
  const К0 = К();
  const наЭкваторе = (ra) => { const v = К0.xf.ofDateToCamera(ra, 0); const p = {x:0,y:0};
                               К0.xf.project(v, p); return { v, p }; };
  /* Солнце отдаётся сразу в координатах ДАТЫ — прогонять его через
     j2000ToOfDate значило бы применить прецессию второй раз. */
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  must(Math.abs(S.dec) < 0.02, `склонение Солнца ${S.dec.toFixed(3)}° — это не равноденствие`);
  const солнце = наЭкваторе(S.ra);
  must(солнце.v.alt !== undefined, "точка экватора не построилась");
  return "одна окружность δ=0 в координатах даты, рядом с эклиптикой";
});

check("tMer", "меридиан: линия север — зенит — юг и подпись со звёздным временем", () => {
  /* Меридиан — разметка неба, как эклиптика: тот круг, который каждый
     объект пересекает раз в сутки, и как раз тогда стоит выше всего.
     Подпись стоит там, где он пересекает небесный экватор: у этой точки
     склонение ноль, а прямое восхождение равно звёздному времени. */
  P.cam.dome = true; P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 180;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  /* Кнопка обязана лежать в «Что показывать», рядом с эклиптикой: обе —
     разметка неба. В «Дополнительно» её искали и не нашли. */
  const списокСлоёв = html.slice(html.indexOf('id="layers"'), html.indexOf('id="extra"'));
  must(/id="tMer"/.test(списокСлоёв), "кнопка меридиана не в «Что показывать»");
  must(списокСлоёв.indexOf('id="tMer"') > списокСлоёв.indexOf('id="tEcl"'),
       "меридиан стоит не рядом с эклиптикой");
  P.opt.nam = true; P.opt.mer = false; P.rebuildFrame(); P.draw();
  const без = P.deriveMeridianMarks(К(), P.state.display).length;
  must(без === 0, "погашенный меридиан всё равно подписан");
  const штрихиБез = (() => { сброс("strokes"); P.draw(); return strokes; })();

  fire("tMer","click"); P.rebuildFrame();
  сброс("strokes"); P.draw();
  must(strokes > штрихиБез, "меридиан не добавил ни одного штриха");

  /* линия проходит через зенит и через точку юга: берём саму ломаную */
  const куски = P.меридианТочки(К());
  must(куски.length >= 1, "меридиан не построился");
  const точки = куски.flat();
  const ц = К().flat, зенит = P.горизонтальнаяТочка(К(), 0, 90);
  const рядом = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 12*К().viewport.dpr;
  must(зенит && точки.some(p => рядом(p, зенит)), "линия не проходит через зенит");
  const юг = P.горизонтальнаяТочка(К(), 180, 0);
  must(юг && точки.some(p => рядом(p, юг)), "линия не проходит через точку юга");

  /* подпись у экватора говорит то же число, что шапка */
  const метки = P.deriveMeridianMarks(К(), P.state.display);
  must(метки.length === 1, `подписей меридиана ${метки.length}`);
  must(метки[0].text === els["hudSt"].textContent,
       `на меридиане «${метки[0].text}», в шапке «${els["hudSt"].textContent}»`);
  /* и стоит она на высоте 90° минус широта, в стороне юга */
  const экватор = P.горизонтальнаяТочка(К(), 180, 90 - 55.75);
  must(экватор && рядом(метки[0].anchor, экватор),
       "подпись не на пересечении меридиана с небесным экватором");
  /* нажатие по ней открывает ту же карточку, что число в шапке */
  P.cardHide();
  tapAt(метки[0].anchor.x, метки[0].anchor.y);
  must(P.cardShown() && P.cardShown().kind === "звёздное время",
       "нажатие по подписи меридиана не открыло карточку звёздного времени");
  P.cardHide();
  fire("tMer","click"); P.rebuildFrame(); P.draw();
  return `${куски.length} кусок линии, подпись ${метки[0].text} на высоте ${(90-55.75).toFixed(0)}°`;
});
check("навигация: соразмерность окна и скорости", "ось говорит, когда ход её обгоняет", () => {
  /* Окно оси и скорость хода независимы — и это правильно: рассматривать
     сутки, пока проходит век, законное желание. Но если за экранную
     секунду проходит больше, чем видно на оси, ручка мечется от края к
     краю и не говорит ничего. Об этом сказано один раз на пару «окно и
     скорость», а не каждый кадр. */
  P.setNavSpan({ value: 1, unit: "day" });
  setSpan(3600);
  if (P.playing()) пуск();
  els["note"].textContent = "";
  пуск(); P.rebuildFrame(); P.draw();
  must(!/мечется/.test(els["note"].textContent),
       `час в сутках — соразмерно, а сказано: «${els["note"].textContent}»`);
  /* век за секунду в суточном окне — уже нет */
  setSpan(3155760000); P.rebuildFrame(); P.draw();
  must(/мечется/.test(els["note"].textContent),
       `век в суточном окне — молчание: «${els["note"].textContent}»`);
  /* и не повторяется каждый кадр */
  els["note"].textContent = "";
  P.draw(); P.draw(); P.draw();
  must(els["note"].textContent === "", "повторяет на каждом кадре");
  /* взяли окно побольше — и сказано снова нечего */
  P.setNavSpan({ value: 1000, unit: "year" });
  els["note"].textContent = "";
  P.draw(); P.draw();
  must(!/мечется/.test(els["note"].textContent),
       `век в тысячелетнем окне — соразмерно, а сказано: «${els["note"].textContent}»`);
  пуск(); setSpan(3600); P.setNavSpan({ value: 1, unit: "day" });
  return "час в сутках молчит, век в сутках предупреждает один раз";
});
check("navStep", "быстрый ход: шаг назван, ручка не мельтешит", () => {
  /* При больших скоростях карта шагает целыми звёздными сутками — так
     звёздное небо стоит, а Солнце и планеты ползут среди него. Ради
     этого шага мы ничего не меняем; меняем ПОКАЗ: строка говорит, чем
     идём, ручка приглушается и переставляется редко, а на паузе сразу
     встаёт на точный миг. */
  P.setNavSpan({ value: 1, unit: "day" });
  if (P.playing()) пуск();
  setSpan(3600); P.draw();
  must(els["navStep"].hidden, "на остановленном ходе строка шага показана");

  /* век за секунду: ход обязан пойти квантом */
  setSpan(3155760000);
  сброс("frames"); пуск();
  let f = frames.pop(); f(0); f = frames.pop(); f(300); P.draw();
  must(P.state.playback.quantumMs > 0, "быстрый ход идёт без кванта");
  must(els["navStep"].hidden, "без плана строка автопоказа показана");
  /* приглушена — видно, что ручка не следит за мигом точно */
  must(classes.has("navThumb:тихо"), "ручка не приглушена при квантованном ходе");

  /* и не переставляется на каждом шаге */
  const где = () => els["navThumb"].style.left;
  const было = где();
  for (let i = 0; i < 5; i++){ const g = frames.pop(); if (g) g(300 + i*16); P.draw(); }
  must(где() === было, "ручка мельтешит: переставляется на каждом кадре");

  /* пауза — ручка немедленно на точном мгновении */
  пуск(); P.draw();
  const p = P.navPage(P.cam.date);
  const доля = (P.cam.date - p.start)/(p.end - p.start);
  must(Math.abs(parseFloat(где()) - доля*100) < 0.01,
       `после паузы ручка на ${где()}, а миг на ${(доля*100).toFixed(2)}%`);
  must(!classes.has("navThumb:тихо"), "после паузы ручка осталась приглушённой");
  must(els["navStep"].hidden, "после паузы строка шага осталась");
  must(P.state.playback.quantumMs === 0, "после паузы квант не снят");

  пуск(); setSpan(3600); P.draw();
  return "шаг назван, ручка тиха и редка, пауза ставит её точно";
});
check("epochBlink", "блинк-компаратор: две эпохи попеременно", () => {
  /* Прибор, которым нашли Плутон: два неба показываются в одном поле
     зрения по очереди. Сдвинувшееся прыгает и само бросается в глаза,
     неподвижное стоит — искать глазом ничего не надо. */
  if (P.playing()) пуск();
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  /* Без второй эпохи мигать нечем — и об этом сказано. */
  P.setCmpDate(null); P.opt.cmp = false;
  els["note"].textContent = "";
  мигать();
  must(!P.state.time.blink, "мигание пошло без второй эпохи");
  must(/Отметить|отметьте/i.test(els["note"].textContent),
       `сказано «${els["note"].textContent}»`);

  /* Шаг эпохи отмечает прежний миг — вот и вторая. И второй снимок
     приводится к той же местной звёздной фазе: иначе Земля окажется
     повёрнута иначе, всё небо прыгнет разом и за общим сдвигом пропадёт
     то, ради чего сравнивают. */
  P.setTimeStep({ years: 100 }); P.stepTime(+1);
  const фаза = (d) => ((P.lst(d, -P.state.observer.longitudeEastDeg)%24)+24)%24;
  const δ = Math.abs(фаза(P.cam.date) - фаза(P.cmpDate()));
  must(Math.min(δ, 24-δ) < 0.02,
       `звёздная фаза снимков разошлась на ${(Math.min(δ,24-δ)*60).toFixed(1)} мин`);
  must(Math.abs(P.cam.date.getTime() - Date.UTC(2126, 0, 1)) < 12*3600*1000,
       `приведение увело больше чем на полсуток: ${P.cam.date.toISOString()}`);
  мигать();
  const м = P.state.time.blink;
  must(м, "мигание не пошло");
  must(new Date(м.a).getUTCFullYear() === 2026 && new Date(м.b).getUTCFullYear() === 2126,
       `мигаем между ${new Date(м.a).getUTCFullYear()} и ${new Date(м.b).getUTCFullYear()}`);
  must(P.opt.cmp === false, "наложение осталось: две картинки разом читаются хуже");

  /* Кадры идут — небо меняется по очереди. */
  const годы = [];
  for (let i = 0; i <= 6; i++){
    const f = frames.pop(); if (f) f(i*400);
    годы.push(P.cam.date.getUTCFullYear());
  }
  must(new Set(годы).size === 2, `за кадры показаны годы ${[...new Set(годы)].join(", ")}`);
  must(годы.some((г, i) => i && г !== годы[i-1]), "эпоха ни разу не сменилась");

  /* Строка под осью говорит, между чем мигаем: иначе прыгающие звёзды
     выглядят поломкой. */
  P.rebuildFrame(); P.draw();
  must(/2026.*2126/.test(els["navStep"].textContent), `сказано «${els["navStep"].textContent}»`);

  /* Выходов много, и это нарочно: человек не обязан помнить, какой
     кнопкой он мигание завёл. Гасят тап по небу, строка под осью, рука на
     оси, пуск хода и смена наблюдения. */
  tapSky(1); flushTimers();
  must(!P.state.time.blink, "тап по небу не остановил мигание");
  мигать();
  must(P.state.time.blink, "мигание не пошло снова");
  fire("navStep","click");
  must(!P.state.time.blink, "строка под осью не остановила мигание");
  мигать();
  P.rebuildFrame(); P.draw();
  must(/остановить/.test(els["navStep"].textContent),
       `строка не зовёт остановиться: «${els["navStep"].textContent}»`);

  /* Рука главнее прибора: тронул ось — мигание встало. */
  P.navGrab(); P.navScrub(0.5); P.navRelease();
  must(!P.state.time.blink, "рука не остановила мигание");

  /* И смена наблюдения гасит: сравнивать два разных наблюдения нельзя. */
  P.setTimeStep({ years: 100 }); P.stepTime(+1);
  мигать();
  must(P.state.time.blink, "мигание не пошло перед пробой камеры");
  P.cam.azimuthNorthDeg = P.cam.azimuthNorthDeg + 30;
  const f2 = frames.pop(); if (f2) f2(9000);
  must(!P.state.time.blink, "поворот камеры не остановил мигание");

  /* И повторное нажатие возвращает туда, откуда начали. */
  P.cam.date = new Date(Date.UTC(2126, 0, 1)); P.syncTimeInputs();
  мигать();
  must(P.state.time.blink, "мигание не пошло второй раз");
  мигать();
  must(!P.state.time.blink, "мигание не остановилось");
  must(P.cam.date.getUTCFullYear() === 2126,
       `после остановки оказались в ${P.cam.date.getUTCFullYear()}`);
  P.opt.cmp = false; P.setCmpDate(null);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return `${[...new Set(годы)].join(" ⇄ ")}, рука гасит, возврат в исходную`;
});
check("timedock-предел", "полоса органов не съедает карту", () => {
  /* Раскрытый список или перенос строки делают полосу сколь угодно
     высокой. Однажды это уже кончилось чёрным экраном: отступ съедал всю
     высоту, купол сжимался в точку, рисовать было негде. Предел стоит в
     раскладке, а не в вёрстке: вёрстку легко сломать снова. */
  const высота = К().viewport.cssHeight, dpr = К().viewport.dpr;
  els["timedock"].offsetHeight = Math.round(высота*0.9);   // полоса во весь экран
  P.draw(); P.draw();
  const низ = К().flat.botInset;
  must(низ <= Math.round(высота*dpr*0.4) + 1,
       `отступ ${низ} при высоте ${высота*dpr} — карта задушена`);
  /* и карта всё ещё рисуется: небо не должно исчезать ни при какой полосе */
  сброс("arcs"); P.draw();
  must(arcs > 50, `на карте всего ${arcs} дуг — экран чёрный`);
  /* поле для своего значения в раскрытом списке лежит поверх, а не в
     потоке: иначе список и распирал полосу */
  const правило = html.slice(html.indexOf("[open] #navFree"),
                             html.indexOf("}", html.indexOf("[open] #navFree")));
  must(/position:absolute/.test(правило), `поле «своё» в потоке: ${правило}`);
  els["timedock"].offsetHeight = 0; P.draw(); P.draw();
  return `отступ не больше двух пятых холста, дуг ${arcs}`;
});
check("совмещение пластинок", "поле садится на место, прыгает изменившееся", () => {
  /* На компараторе две пластинки сперва совмещают по звёздному полю и
     только потом мигают. У нас та же нужда: между эпохами работает
     прецессия, и за тысячу лет всё небо съезжает градусов на
     четырнадцать — в этом общем сдвиге собственное движение звезды не
     разглядеть. Пластинка здесь камера: вторую эпоху доворачиваем так,
     чтобы опорная точка поля вернулась на своё место. */
  if (P.state.time.blink) мигать();
  P.cam.dome = false; P.cam.fov = 30; P.cam.altitudeDeg = 40;
  P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026, 7, 9, 21, 0)); P.syncTimeInputs();
  P.setTimeStep({ years: 1000 }); P.stepTime(+1);
  P.rebuildFrame(); P.draw();

  /* Где опорная точка поля на каждой пластинке — считаем сами, теми же
     каталожными местами (без собственных движений: совмещаем поле, а не
     бегущую звезду). */
  const место = (о) => { P.rebuildFrame();
    if (!о) return null;
    const v = К().xf.j2000ToCamera(о.ra, о.dec);
    const p = {x:0,y:0}; К().xf.project(v, p); return p; };
  мигать();
  const м = P.state.time.blink;
  must(м && м.сдвиг && м.сдвиг.опора, "совмещения нет");
  must(Math.abs(м.сдвиг.az) > 0.5 || Math.abs(м.сдвиг.alt) > 0.5,
       `за тысячу лет пластинка не сдвинулась вовсе: ${JSON.stringify(м.сдвиг)}`);

  /* Обе пластинки: опорная точка стоит на месте с точностью до пикселей. */
  /* Опору берём ОДНУ и ту же для обеих пластинок — ту, по которой и
     совмещали: выбери её заново на другой эпохе, и сравнивать будем
     разные звёзды. */
  const опора = м.сдвиг.опора;
  P.поставитьПластинку("a"); const A = место(опора);
  P.поставитьПластинку("b"); const B = место(опора);
  must(A && B, "опорная точка не нашлась");
  const δ = Math.hypot(A.x - B.x, A.y - B.y)/К().viewport.dpr;
  must(δ < 12, `поле не совмещено: опора разъехалась на ${δ.toFixed(0)} пикселей`);

  /* И собственный доворот не принимается за руку человека. */
  const f = frames.pop(); if (f) f(9000);
  must(P.state.time.blink, "прибор погас от собственного совмещения");

  /* Остановка возвращает камеру туда, где она стояла. */
  мигать();
  must(Math.abs(P.cam.azimuthNorthDeg - 180) < 1e-6 &&
       Math.abs(P.cam.altitudeDeg - 40) < 1e-6,
       `после остановки камера на ${P.cam.azimuthNorthDeg.toFixed(1)}°, ${P.cam.altitudeDeg.toFixed(1)}°`);
  P.opt.cmp = false; P.setCmpDate(null);
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `сдвиг пластинки ${м.сдвиг.az.toFixed(1)}° по азимуту, опора сходится в ${δ.toFixed(0)} px`;
});
check("сравнение идёт за звёздами", "погасли звёзды — нечего и сравнивать", () => {
  /* Сравнение показывает, куда уехали звёзды. Слоя «Сравнить» нет в
     списке «Что показывать», поэтому, погасив там всё, человек оставался
     с синеватыми точками неизвестно чего и не мог их убрать. */
  P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
  P.opt.stars = true; P.setTimeStep({ years: 1000 }); P.stepTime(+1);
  P.rebuildFrame(); P.draw();
  const отрезков = () => К().scene.compare.segments.length;
  must(отрезков() > 5, `при звёздах сравнение даёт ${отрезков()} отрезков`);
  P.opt.stars = false; P.rebuildFrame(); P.draw();
  must(отрезков() === 0, `звёзды погашены, а сравнение рисует ${отрезков()} отрезков`);
  must(К().scene.compare.reason === "stars-off",
       `причина «${К().scene.compare.reason}»`);
  P.opt.stars = true; P.opt.cmp = false; P.setCmpDate(null);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return "со звёздами отрезки есть, без звёзд — ни одного";
});
check("имена созвездий идут своим ключом", "фигуры и подписи развязаны", () => {
  /* ДОГОВОР ПЕРЕПИСАН. Прежде здесь требовалось: погасили фигуры — нет и
     названий, потому что независимого слоя подписей созвездий НЕ
     СУЩЕСТВОВАЛО, и их видимость вычислялась как fig && nam. Отсюда и
     правило «имя — подпись к фигуре».

     Теперь у подписей свой ключ figNam, и «имя без фигуры» — не оплошность
     рецепта, а учебный режим «найди фигуру». Рецепт, которому нужен
     определённый показ, обязан назвать ОБА ключа; не назвал — значит не
     трогает, как и всякий другой слой. */
  P.cam.dome = true; P.cam.altitudeDeg = 40; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,0,15,21,0)); P.syncTimeInputs();
  const имён = () => P.deriveFigureMarks(К().scene.figures,
                        { layers: { ...P.opt } }).length;
  P.opt.nam = true; P.opt.fig = true; P.opt.figNam = true;
  P.rebuildFrame(); P.draw();
  must(имён() > 2, `при фигурах имён созвездий ${имён()}`);
  P.opt.fig = false; P.rebuildFrame(); P.draw();
  must(имён() > 2, `выключенные фигуры отняли имена: ${имён()}`);
  P.opt.fig = true; P.opt.nam = false; P.rebuildFrame(); P.draw();
  must(имён() > 2, `общие подписи отняли имена созвездий: ${имён()}`);
  P.opt.nam = true; P.opt.figNam = false; P.rebuildFrame(); P.draw();
  must(имён() === 0, "свой выключатель перестал гасить имена созвездий");
  /* Рассказ, который слоёв НЕ называет, ключа не трогает — общее правило
     «не заявил — не трогай», в обе стороны. */
  const прозрачные = (P.EVENTS || []).filter(e => e.set && !e.set.layers && !e.set.layerPolicy);
  let проверено = 0;
  for (const р of прозрачные.slice(0, 4))
    for (const было of [true, false]){
      P.setLayer("figNam", было, "человек");
      P.showEvent(р); P.rebuildFrame();
      must(!!P.opt.figNam === было,
           `прозрачный рассказ «${р.id}» тронул названия созвездий (${было} → ${!!P.opt.figNam})`);
      проверено++;
    }
  /* А рассказ с БЕЛЫМ СПИСКОМ гасит всё незаявленное — такова его
     семантика. Но писался он, когда своего ключа у названий созвездий не
     было: их видимость считалась как fig && nam. Поэтому он получает
     ровно то небо, какое видел автор рецепта. */
  const белые = (P.EVENTS || []).filter(e => e.set && e.set.layers);
  for (const р of белые.slice(0, 6)){
    P.showEvent(р); P.rebuildFrame();
    const ждём = !!р.set.layers.fig && !!р.set.layers.nam;
    must(!!P.opt.figNam === ждём,
         `«${р.id}»: названия созвездий ${!!P.opt.figNam}, а автор видел ${ждём}`);
    проверено++;
  }
  P.opt.fig = true; P.opt.nam = true; P.opt.figNam = true;
  return `${проверено} показов: незаявленный ключ не тронут`;
});
check("высота 0 в Карте", "опустил взгляд к горизонту — это Горизонт", () => {
  /* Прижатый вид тем и отличается, что горизонт лежит внизу. Если в
     Карте взгляд опущен до нуля, человек смотрит с земли — значит это
     Горизонт, и просить его нажать ещё кнопку незачем. */
  P.cam.dome = false; P.cam.altitudeDeg = 30; P.cam.fov = 90; P.rebuildFrame();
  els["note"].textContent = "";
  P.setAltitude(15);
  must(!P.cam.dome, "на пятнадцати градусах уже переключились");
  P.setAltitude(0);
  must(P.cam.dome, "взгляд у горизонта, а вид всё ещё Карта");
  must(P.cam.altitudeDeg === 0, `после перехода высота ${P.cam.altitudeDeg}`);
  must(/Горизонт/.test(els["note"].textContent), `сказано «${els["note"].textContent}»`);
  must(els["tView"].textContent.includes("Горизонт") ||
       (attrs["tView"] || {})["aria-pressed"] !== undefined,
       "кнопка вида не пересеклась с новым режимом");

  /* Обратно человек выходит сам: иначе у нуля прибор дёргался бы. */
  P.setAltitude(0);
  must(P.cam.dome, "остались в Горизонте — так и надо");
  fire("tView","click");
  must(!P.cam.dome, "кнопка не вернула в Карту");
  must(P.cam.altitudeDeg >= 0, "в Карте высота ушла ниже нуля сама");
  /* И в Карте по-прежнему можно смотреть НИЖЕ горизонта — но только
     придя туда не сверху: правило ловит переход, а не запрещает низ. */
  P.cam.dome = false; P.cam.altitudeDeg = -5; P.rebuildFrame();
  P.setAltitude(-10);
  must(!P.cam.dome && P.cam.altitudeDeg === -10,
       `в Карте снизу нельзя опуститься: ${P.cam.dome}, ${P.cam.altitudeDeg}`);
  P.cam.dome = true; P.cam.altitudeDeg = 30; P.rebuildFrame();
  return "с 30° через 15° к нулю — переход, снизу движение свободно";
});
check("точки эклиптики названы понятно", "равноденствие и солнцестояние, а не «точка Овна»", () => {
  /* «Точка Овна» ничего не говорит и вдобавок лежит в Рыбах. На небе
     пишем то, что человек знает с детства; историческое имя и объяснение
     — в карточке. Времена года зависят от полушария, и врать ни тем, ни
     другим нельзя. */
  P.opt.ecl = true; P.opt.nam = true;
  P.cam.dome = false; P.cam.fov = 170; P.cam.altitudeDeg = 0;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  P.cam.date = new Date(Date.UTC(2026, 2, 20, 12, 0)); P.syncTimeInputs();
  P.rebuildFrame(); P.draw();
  const тексты = () => P.deriveEclipticMarks(К(), P.state.display).map(m => m.text);
  const север = тексты();
  must(север.length > 0, "точек эклиптики не видно вовсе");
  must(!север.some(т => /точка/.test(т)), `на небе осталось «${север.join(", ")}»`);
  must(север.some(т => /равноденствие/.test(т)) || север.some(т => /солнцестояние/.test(т)),
       `на небе «${север.join(", ")}»`);

  /* Южное полушарие: те же точки, другие времена года. */
  P.cam.lat = -33.9; P.rebuildFrame(); P.draw();
  const юг = тексты();
  const пара = (список, l) => (P.deriveEclipticMarks(К(), P.state.display)
                 .find(m => m.entityId === "ecliptic:" + l) || {}).text;
  P.cam.lat = 55.75; P.rebuildFrame(); P.draw();
  const весной = пара(север, 0);
  P.cam.lat = -33.9; P.rebuildFrame(); P.draw();
  const южная = пара(юг, 0);
  if (весной && южная)
    must(весной !== южная, `на обоих полушариях точка 0° названа «${весной}»`);

  /* А в карточке — и историческое имя, и когда это бывает. */
  P.cam.lat = 55.75; P.rebuildFrame();
  const карточка = P.objectInfo({ kind: "точка эклиптики", entityId: "ecliptic:0",
                                  name: "весеннее равноденствие" });
  const текст = карточка.map(r => [r.head, r.sub, r.k, r.v, r.v2, r.note]
                                  .map(P.tr).filter(Boolean).join(" ")).join(" ");
  for (const слово of ["точка Овна", "Рыб", "прецесс", "марта", "экватор"])
    must(new RegExp(слово, "i").test(текст), `в карточке нет «${слово}»`);
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `на небе: ${север.join(", ")}`;
});
check("явления названы понятно", "в списке — равноденствия и солнцестояния", () => {
  /* «Точка Овна восходит» ничего не говорит тому, кто открыл карту. И
     сами явления про опорную точку на горизонте из списка убраны: их
     видно во время равноденствий и солнцестояний, стоит чуть отодвинуться
     от Солнца, а строки в меню они занимали зря. Остались четыре
     мгновения. */
  const имена = (P.EVENTS || []).map(e => P.tr(e.name));
  must(!имена.some(н => /^Точка |точка на горизонте/.test(н)),
       `в списке остались точки: ${имена.filter(н => /Точка|точка/.test(н)).join(", ")}`);
  const мгновения = (P.EVENTS || []).filter(e => e.find && e.find.value && e.find.value.op === "solar-longitude");
  must(мгновения.length === 4, `мгновений ${мгновения.length}, ждали четыре`);
  for (const я of мгновения){
    must(/равноденствие|солнцестояние/.test(P.tr(я.name)), `«${P.tr(я.name)}» — не по-человечески`);
    must(!/восходит/.test(я.name), `в «${я.name}» осталось «восходит»`);
  }
  return мгновения.map(я => я.name).join(", ");
});
check("мгновения равноденствий", "срок вычисляется, небо показывается", () => {
  /* Равноденствие и солнцестояние — не место на небе, а миг: Солнце
     приходит в нужную долготу эклиптики. Явление обязано этот миг
     вычислить и показать небо в эту минуту. */
  const мгновения = (P.EVENTS || []).filter(e => e.find && e.find.value && e.find.value.op === "solar-longitude");
  must(мгновения.length === 4, `мгновений ${мгновения.length}, ждали четыре`);
  const итоги = [];
  for (const я of мгновения){
    P.cam.date = new Date(Date.UTC(2026, 0, 1)); P.syncTimeInputs();
    P.showEvent(я);
    const λ = P.solarLon(P.cam.date);
    let δ = λ - я.find.target;
    while (δ > 180) δ -= 360;
    while (δ < -180) δ += 360;
    must(Math.abs(δ) < 0.02,
         `«${я.name}»: долгота Солнца ${λ.toFixed(2)}°, а надо ${я.find.target}°`);
    /* Миг один на всю Землю, и у наблюдателя в эту минуту чаще всего ночь.
       Прежде подсказка просила сдвинуть время к полудню — то есть уйти от
       того самого мига, которым событие и определено. Теперь переносится
       МЕСТО: карта ставит человека туда, где в этот самый миг Солнце в
       зените. Время и найденный миг нетронуты, небо честное дневное. */
    P.rebuildFrame(); P.draw();
    must(я.set && я.set.dome === false, `«${P.tr(я.name)}»: мгновение показано куполом`);
    must(!/полудню|move the time/i.test(P.tr(я.hint) || ""),
         `«${P.tr(я.name)}»: подсказка всё ещё просит сдвинуть время`);
    must(я.set.under === "sun", `«${P.tr(я.name)}»: рецепт не ставит человека под Солнце`);
    /* Имя для астрономии — машинное. Прежде неизвестное имя молча давало
       точку (0, 0): «Солнце» вместо «sun» превращалось в высоту около
       нуля, и сюжет с Солнцем в зените сообщал «тело низко над
       горизонтом». Ответ на непонятое имя — отказ, а не правдоподобное
       число. */
    let отказ = null;
    try { P.гдеНаНебе({ kind: "body", name: "Солнце" }, +P.cam.date); }
    catch (e){ отказ = e.message; }
    must(отказ && /Солнце/.test(отказ),
         `неизвестная цель принята молча: ${отказ === null ? "без отказа" : отказ}`);
    must(Math.abs(К().sky.sun.alt - 90) < 0.5,
         `«${P.tr(я.name)}»: Солнце на ${К().sky.sun.alt.toFixed(1)}° вместо зенита`);
    const С = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    must(Math.abs(P.state.observer.latitudeDeg - С.dec) < 0.05,
         `«${P.tr(я.name)}»: широта ${P.state.observer.latitudeDeg.toFixed(2)}° `
       + `не равна склонению Солнца ${С.dec.toFixed(2)}°`);
    const было = new Date(P.cam.date);
    итоги.push(`${я.name}: ${P.cam.date.toISOString().slice(0,10)}`);
  }
  /* Сроки должны идти по календарю в правильные месяцы. */
  const месяцы = мгновения.map(я => { P.cam.date = new Date(Date.UTC(2026,0,1));
    P.showEvent(я); return P.cam.date.getUTCMonth() + 1; });
  must(месяцы.join() === "3,6,9,12", `месяцы вышли ${месяцы.join(", ")}`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return итоги.join("; ");
});
check("знак эклиптики нажимается сам", "карточка есть, даже когда подпись отброшена", () => {
  /* Знак кликался только через свою подпись, а подпись движок вправе
     отбросить — например, когда рядом Солнце. У равноденствия Солнце
     лежит на самом знаке по определению: знак виден, а нажать нечем. */
  P.opt.ecl = true; P.opt.nam = true; P.opt.stars = true;
  P.cam.dome = false; P.cam.fov = 60; P.cam.altitudeDeg = 20;
  P.cam.lat = 55.75; P.cam.longitudeEastDeg = 37.6;
  /* Берём равноденствие и смотрим на точку СОЛНЦЕСТОЯНИЯ. В сам миг
     равноденствия Солнце стоит ровно на своей точке, и указатель честно
     отдал бы Солнце; противоположная точка эклиптики тоже не годится —
     сюжет ставит человека под Солнце, и она приходится ровно под ноги
     (высота −90°). Точка в 90° от Солнца лежит у горизонта и свободна. */
  P.showEvent((P.EVENTS || []).find(e => e.id === "equinox-autumn"));
  /* Место возвращаем своё: сюжет ставит человека под Солнце, а стенд не
     про сюжет — ему нужна любая точка эклиптики, на которой нет Солнца и
     которая стоит над горизонтом. Миг оставляем как есть. */
  Object.assign(P.state.observer,
    P.createEarthObserver({ latitudeDeg: 55.75, longitudeEastDeg: 37.6 }));
  P.rebuildFrame();
  const свободная = P.эклиптическиеТочки(К())
    .filter(т => т.l !== 180)
    .map(т => ({ т, г: P.horizontal(т.ra, т.dec, true) }))
    .sort((a, b) => b.г.alt - a.г.alt)[0];
  const г = свободная.г;
  must(г.alt > 5, `все свободные точки эклиптики под горизонтом (лучшая ${г.alt.toFixed(1)}°)`);
  P.cam.azimuthNorthDeg = ((г.az % 360) + 360) % 360;
  P.cam.altitudeDeg = Math.max(-80, Math.min(80, г.alt));
  P.syncTimeInputs(); P.rebuildFrame(); P.draw();
  const осень = P.эклиптическиеТочки(К()).find(т => т.l === свободная.т.l);
  const v = К().xf.ofDateToCamera(осень.ra, осень.dec);
  must(v.alt > -90, "точка не считается");
  const p = {x:0,y:0}; К().xf.project(v, p);
  /* Спрашиваем указатель ровно там, где нарисован знак. Через тап не
     проверить: поддельный документ держит по одному обработчику на
     событие, и на холсте их два. */
  const dpr = К().viewport.dpr;
  const о = P.cardPick(p.x/dpr, p.y/dpr);
  must(о && о.kind === "точка эклиптики",
       `по знаку указатель дал «${о && о.kind}»; точка alt ${г.alt.toFixed(1)} az ${г.az.toFixed(1)}, `
     + `экран ${p.x.toFixed(0)},${p.y.toFixed(0)} при холсте ${К().xf.w}x${К().xf.h}`);
  must(о && о.entityId === `ecliptic:${свободная.т.l}`,
       `указана точка ${о && о.entityId}, а смотрели на ecliptic:${свободная.т.l}`);
  /* и погашенная эклиптика нажатий не ловит */
  P.opt.ecl = false; P.rebuildFrame(); P.draw();
  const о2 = P.cardPick(p.x/dpr, p.y/dpr);
  must(!о2 || о2.kind !== "точка эклиптики", "погашенная эклиптика всё ещё нажимается");
  P.opt.ecl = true;
  P.cam.dome = true; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncTimeInputs(); P.rebuildFrame();
  return `тап по знаку открывает карточку точки (ecliptic:${свободная.т.l}), и погашенная эклиптика нажатий не ловит`;
});
