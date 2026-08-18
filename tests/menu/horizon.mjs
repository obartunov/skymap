/* Горизонт: линия, стороны света, метки и всё, что жмётся у земли.

   Вынесено из tests/menu.mjs как есть (TEST-SPLIT, Stage 2): проверки,
   их порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, listeners, lightOpts, setLight, flushTimers, сброс, arcs, texts, strokes, styles, clears, radii, alphas, fills, заливок, frames } from './lib/fake-dom.mjs';
import { P, К, вид, ВИД, checked, пуск, мигать, setSpan, toDome, toReal, frame, fire, check, must, отметитьПровал, tapSky } from './lib/harness.mjs';
/* ── горизонт: рисуется всегда, метки нажимаются ── */
checked.add("horizon");
try {
  P.cam.dome = true; P.rebuildFrame();
  let bad = [];
  for (const dome of [true,false]) for (const alt of [0,15,30,45,61,75,90]){
    P.cam.dome = dome; P.cam.altitudeDeg = alt; P.rebuildFrame();
    const f = frame();
    const marks = f.texts.filter(t=>/^(С|В|Ю|З|СВ|СЗ|ЮВ|ЮЗ)$/.test(t));
    if (!f.strokes) bad.push(`${dome?"купол":"свободный"} ${alt}°: ни одной обводки`);
    if (!marks.length) bad.push(`${dome?"купол":"свободный"} ${alt}°: нет меток сторон света`);
  }
  must(!bad.length, bad.join("; "));
  console.log("  ok    горизонт рисуется на всех высотах в обоих режимах");
} catch(e){ отметитьПровал(`горизонт: ${e.message}`); }

checked.add("cardinalTap");
try {
  P.cam.dome = true; P.cam.altitudeDeg = 20; P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  const spots = P.hitSpots();
  must(spots.length >= 3, `нажимаемых меток всего ${spots.length}`);
  const target = spots.find(h=>h.text==="З") || spots[0];
  const dpr = ВИД.dpr;
  const down = {pointerId:1, clientX:target.x/dpr, clientY:target.y/dpr,
                preventDefault(){}, stopPropagation(){}};
  (listeners["sky"]||{}).pointerdown?.(down);
  (listeners["sky"]||{}).pointerup?.(down);
  flushTimers();   // одинарный тап срабатывает после задержки различения
  const got = ((P.cam.azimuthNorthDeg)%360+360)%360;
  const want = ((target.action.azimuthNorthDeg)%360+360)%360;
  must(Math.abs(got-want) < 1e-6,
       `нажатие на «${target.text}» дало азимут ${got}, ожидалось ${want}`);
  console.log(`  ok    нажатие по метке «${target.text}» разворачивает камеру`);
} catch(e){ отметитьПровал(`нажатие по метке: ${e.message}`); }

checked.add("dblTap");
try {
  const pan = document.getElementById("panel");
  /* ход запущен: если бы первый тап двойного просочился как одинарный,
     он поставил бы паузу — это и есть наблюдаемая утечка */
  if (!P.playing()) пуск();
  const was = pan.hidden;
  tapSky(2);                                   // двойной: меню переключается сразу
  must(pan.hidden === !was, `двойной тап не переключил меню (hidden ${pan.hidden})`);
  flushTimers();
  must(P.playing(), "после двойного тапа просочилось одинарное действие: ход встал");
  must(pan.hidden === !was, "отложенное действие сбило состояние меню");
  tapSky(2); flushTimers();
  must(pan.hidden === was, "повторный двойной тап не вернул меню");
  пуск();                        // вернуть ход в исходное состояние
  console.log("  ok    двойной тап по небу показывает и прячет меню");
} catch(e){ отметитьПровал(`двойной тап: ${e.message}`); }

checked.add("pauseHere");
check("небесный экватор", "вторая линия и правило вида", () => {
  /* Экватор — одна окружность склонения ноль, а не сетка: сетка отвечает
     «какие тут координаты», а сюжету нужно ПЕРЕСЕЧЕНИЕ с эклиптикой. */
  checked.add("tEq");
  must(/id="tEq"/.test(html), "кнопки экватора нет в панели");
  /* Старая экваториальная сетка (часовые круги и параллели) остаётся
     выключенной: её вызовы закомментированы, и вернуть их — значит
     ответить не на тот вопрос. Ищем ЖИВОЙ вызов, а не тело функции. */
  must(!/^\s*(if\s*\(opt\.grid|drawGrid\()/m.test(html.split("\n")
        .filter(л => !л.trim().startsWith("//")).join("\n")),
       "вернулся живой вызов экваториальной сетки — а нужна одна линия");
  P.setLayer("eq", true); P.setLayer("ecl", true);
  P.cam.dome = false; P.cam.date = new Date(Date.UTC(2027, 2, 20, 20, 21));
  const сОбеими = frame().strokes;
  P.setLayer("eq", false);
  const безЭкватора = frame().strokes;
  must(сОбеими - безЭкватора === 1, `экватор дал ${сОбеими - безЭкватора} штрихов вместо одного`);
  P.setLayer("eq", true);

  /* Правило горизонта — про ВИД, а не про небо. В Карте земля не
     закрашивает подгоризонтную половину: иначе обе линии, пересечение
     которых и есть равноденствие, скрывались бы ровно в точке
     пересечения — они рисовались и тут же закрашивались. */
  const вКарте = frame().fills;
  P.cam.dome = true; P.rebuildFrame();
  const вГоризонте = frame().fills;
  must(вГоризонте > вКарте, "земля рисуется в обоих видах — в Карте она лишняя");
  P.cam.dome = false; P.rebuildFrame();
  return "экватор — одна линия; земля только в Горизонте";
});

check("точность срока", "точный миг переживает установку сцены", () => {
  /* SKY-1.1 вскрыл, что найденный миг терялся по дороге: искатель находил
     кульминацию с точностью до секунды, а показ переставлял час «как
     удобнее смотреть». Договор: искатель говорит не только КОГДА, но и
     насколько это КОГДА обязательно. */
  const ev = P.EVENTS.find(e => e.id === "star-meridian-transit");
  P.cam.date = new Date(Date.UTC(2026, 0, 15, 20, 0));
  const срок = P.eventDate(ev);
  must(срок && срок.precision === "instant", `точность решения уравнения «${срок && срок.precision}»`);
  P.showEvent(ev);
  must(Math.abs(P.cam.date.getTime() - срок.when.getTime()) < 1000,
       `миг уехал на ${((P.cam.date - срок.when)/60000).toFixed(1)} мин`);

  /* И обратное: выбор часа НЕ убит. Рецепт, которому нужен день, говорит
     это сам, и час внутри дня по-прежнему выбирается по видимости. */
  const дуга = P.EVENTS.find(e => e.id === "sun-day-arc");
  must(дуга && дуга.find.precision === "day", "у дуги дня не объявлена дневная точность");
  P.cam.date = new Date(Date.UTC(2026, 0, 24, 3, 0));
  const дсрок = P.eventDate(дуга);
  must(дсрок.precision === "day", `точность дуги дня «${дсрок.precision}»`);
  P.showEvent(дуга);
  must(Math.abs(P.cam.date.getTime() - дсрок.when.getTime()) > 3600000,
       "час внутри дня не выбран — выбор часа убит вместе с дефектом");
  /* Показ не смотрит ни на имя явления, ни на вид условия — только на
     слово precision. Ветка по id вернула бы ту же беду другим путём. */
  must(!/event\.id\s*===|ev\.id\s*===/.test(html), "в показе появилась ветка по имени явления");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs();
  return "миг решения уравнения нетронут, час дня по-прежнему выбирается";
});

check("navCustom", "свой промежуток — строкой", () => {
  /* Шесть полей заполнять неудобно: чтобы сказать «полтора часа», человек
     трогает два поля, а остальные четыре просят нуля. Строкой это одно
     движение, и разбор обязан быть строгим: непонятое — отказ с примером,
     а не «примерно столько». */
  checked.add("navCustom"); checked.add("navFreeOk"); checked.add("navFreeText");
  const ред = els["navFree"];
  must(ред.hidden, "редактор своего промежутка открыт до нажатия");
  fire("navCustom","click");
  must(!ред.hidden, "«Свой…» не открыл редактор");
  /* Редактор занимает место списка, а не ложится поверх: два
     полупрозрачных окошка друг на друге не читаются вовсе. */
  must(els["navSpanList"].hidden, "список остался под редактором");
  /* И спрятанный список обязан исчезать на самом деле: у раскрытого
     списка своё display:flex, оно сильнее умолчания [hidden]. Правило
     прячущее обязано быть той же силы отбора — иначе редактор торчит на
     экране, хотя код его спрятал. */
  must(/\.toggles\[hidden\]\{display:none\}/.test(html),
       "нет правила, гасящего спрятанный список");
  must(/#navFree\[hidden\]/.test(html) &&
       /\.drop\.nav\[open\]\s*#navFree\[hidden\]/.test(html),
       "правило, прячущее редактор, слабее правила, его показывающего");
  /* Список из тринадцати промежутков в альбом по высоте не помещается:
     он обязан прокручиваться одной колонкой, а не складываться во вторую
     за краем окошка и не уезжать за экран. */
  const н = html.indexOf("#timedock .drop.nav[open]>.toggles{");
  const прав = html.slice(н, html.indexOf("}", н));
  must(/max-height:calc\(100vh/.test(прав) && /overflow-y:auto/.test(прав),
       `у списка нет ни предела высоты, ни прокрутки: ${прав.slice(0,80)}`);
  must(/#timedock \.drop\.nav\[open\]>\.toggles\{flex-wrap:nowrap\}/.test(html),
       "списку разрешён перенос — он сложится во второй столбец");

  const задать = (текст) => { els["navFreeText"].value = текст; fire("navFreeOk","click"); };
  /* Непонятое не принимается молча — и не принимается вовсе. */
  els["note"].textContent = "";
  const был = JSON.stringify(P.state.time.step);
  задать("завтра");
  must(JSON.stringify(P.state.time.step) === был, "непонятную строку приняли");
  must(/разобрал/i.test(els["note"].textContent), `сказано «${els["note"].textContent}»`);

  /* «1ч30м» — одно движение вместо двух полей из шести. */
  fire("navCustom","click");
  задать("1ч30м");
  must(ред.hidden, "редактор не закрылся после «Готово»");
  must(!els["navSpanList"].hidden, "список не вернулся после «Готово»");
  const t0 = Date.UTC(2026, 6, 30, 21, 0);
  P.cam.date = new Date(t0);
  fire("navNext","click");
  must(P.cam.date.getTime() - t0 === 90*60000,
       `«1ч30м» дал ${(P.cam.date.getTime() - t0)/60000} мин`);
  fire("navPrev","click");
  must(P.cam.date.getTime() === t0, "шаг назад не вернул");

  /* Части в любом числе и порядке, подпись собирается из них. */
  fire("navCustom","click");
  задать("1 год 2 месяца 3 дня 4 часа 5 минут");
  P.rebuildFrame(); P.draw();
  const п = els["navSpanNow"].textContent;
  must(/1 г/.test(п) && /2 мес/.test(п) && /3 сут/.test(п) && /4 ч/.test(п) && /5 мин/.test(п),
       `подпись своего промежутка «${п}»`);
  P.cam.date = new Date(Date.UTC(2026, 0, 31, 12, 0));
  fire("navNext","click");
  const д = P.cam.date;
  must(д.getUTCFullYear() === 2027 && д.getUTCMonth() === 3 && д.getUTCDate() === 3,
       `1 г 2 мес 3 сут от 31.01.2026 привели в ${д.toISOString().slice(0,10)}`);

  /* Окно оси не выводится из воздуха: оно заметно крупнее шага, иначе
     один нажим перебрасывает ручку через всю страницу. */
  must(P.окноДляШага({ minutes: 15 }).unit === "hour" &&
       P.окноДляШага({ days: 3 }).unit === "month" &&
       P.окноДляШага({ years: 37 }).unit === "year" &&
       P.окноДляШага({ years: 37 }).value === 100,
       "окно для своего промежутка выведено не по величине");
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs();
  return "строкой: «1ч30м», «1 год 2 месяца 3 дня…», непонятое отвергнуто";
});
check("navSpan", "промежуток одним словом — и он задаёт всё", () => {
  /* Одно слово говорит, чем шагают стрелки, какую страницу показывает ось
     и с какой скоростью идёт удержание. Второй величины, которую надо
     выбирать отдельно, в приборе нет. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1y"));
  P.rebuildFrame(); P.draw();
  must(P.navSpan().unit === "year" && P.state.playback.spanSec === 31557600,
       "слово промежутка задало не обе величины");
  must(P.state.time.step.years === 1, `шаг стрелок ${JSON.stringify(P.state.time.step)}`);
  must(els["navSpanNow"].textContent === "год", `на оси «${els["navSpanNow"].textContent}»`);
  /* Подпись говорит ВЫБРАННОЕ: у «суток» и «з.суток» окно одно, различает
     их только шаг, и по величине окна подпись восстановить нельзя. */
  P.setTimeScale(P.ШАГИ.find(x => x.id === "sid"));
  P.rebuildFrame(); P.draw();
  must(els["navSpanNow"].textContent === "з.сутки",
       `после звёздных суток на оси «${els["navSpanNow"].textContent}»`);
  /* Выбор стоит между стрелками, а не с краю: прибор читается одной строкой. */
  const полоса = html.slice(html.indexOf('id="timedock"'));
  must(полоса.indexOf('id="navPrev"') < полоса.indexOf('id="navSpanNow"') &&
       полоса.indexOf('id="navSpanNow"') < полоса.indexOf('id="navNext"'),
       "выбор промежутка стоит не между стрелками");
  /* И в приборе нет речи ни про «за сколько показать», ни про шаг. */
  const дока = html.slice(html.indexOf('id="timedock"'), html.indexOf("</div>", html.indexOf('id="navHere"')));
  must(!/за 30 с|изменение за|ч\/с|шаг:/.test(дока), `в оси осталось лишнее: ${дока.slice(0,120)}`);
  P.setTimeScale(P.ШАГИ.find(x => x.id === "1d"));
  return "одно слово задаёт шаг, окно и скорость удержания";
});
check("build", "отметка сборки видна", () => {
  /* Половина разбирательства уходила на то, что открыт вчерашний файл:
     телефон сохраняет новый рядом со старым, ярлык ведёт на прежний, и
     правка «не работает» без всякой причины. Теперь дата и хеш сборки
     видны в панели, и первый же вопрос снимается. */
  const m = /id="build">([^<]+)</.exec(html);
  must(m, "отметки сборки нет в панели");
  must(!/@@BUILD@@/.test(html), "подстановка не сработала: в файле остался образец");
  must(/\d\d\.\d\d\.\d{4}/.test(m[1]), `в отметке нет даты: «${m[1]}»`);
  must(/[0-9a-f]{7}/.test(m[1]), `в отметке нет хеша: «${m[1]}»`);
  return m[1];
});
check("рецепт ставит всё, что обещал", "и панель показывает правду", () => {
  /* Рецепт меняет слои пачками. Прежде он менял только настройки, а
     кнопки в меню оставались с прежней нажатостью: меню говорило одно,
     карта делала другое. Проверяем и то, и другое разом. */
  const ев = (P.EVENTS||[]).find(e => e.id === "analemma");
  must(ев, "нет записи об аналемме");
  // натрогаем заранее, чтобы разница была видна
  P.opt.stars = true; P.opt.bh = true; P.opt.trail = false; P.syncT();
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(ев);
  const s = ев.set;
  must(P.cam.dome === s.dome, `режим ${P.cam.dome ? "Горизонт" : "Карта"}`);
  if (s.alt !== undefined) must(Math.abs(P.cam.altitudeDeg - s.alt) < 0.5, `высота ${P.cam.altitudeDeg}`);
  if (s.az  !== undefined) must(Math.abs(P.cam.azimuthNorthDeg - s.az) < 0.5, `азимут ${P.cam.azimuthNorthDeg}`);
  if (s.zoom) must(Math.abs(P.cam.zoom - s.zoom) < 0.01, `увеличение ${P.cam.zoom}`);
  if (s.fov)  must(Math.abs(P.cam.fov - s.fov) < 1, `поле ${P.cam.fov}`);
  /* Аналемма наводится на само Солнце: прибитый взгляд оставлял его за
     краем кадра, и выходило пустое чёрное небо. Значит Солнце обязано
     быть в кадре и НАД горизонтом — его снимают днём. */
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const hs = P.horizontal(S.ra, S.dec, true);
  must(hs.alt > 10, `Солнце на высоте ${hs.alt.toFixed(1)}° — снимать нечего`);
  const v = P.j2000ToCamera(S.ra, S.dec), q = {x:0,y:0}; P.project(v, q);
  must(v.y > К().projection.cut && q.x > 0 && q.x < ВИД.w && q.y > 0 && q.y < ВИД.h,
       "Солнца нет в кадре — небо будет пустым");
  must(P.opt.trail === true, "след не включён — рисунка не будет");
  must(P.opt.day === false, "освещение честное: фон будет мигать день-ночь поверх следа");
  for (const k in s.layers) must(P.opt[k] === s.layers[k], `слой ${k}: ${P.opt[k]}`);
  /* Ничего лишнего на небе. Рецепт перечисляет слои поимённо и однажды
     забудет любой новый — в аналемме забылись метеорные потоки, и их
     радианты размазало следом по всему небу. Поэтому показ гасит ВСЕ
     слои и включает только названные: проверяем именно это, перебирая
     весь список, а не те, что вспомнил автор рецепта. */
  const оставлены = Object.keys(s.layers).filter(k => s.layers[k]);
  for (const k of ["stars","fig","bnd","ecl","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"])
    must(P.opt[k] === оставлены.includes(k),
         `слой ${k}: ${P.opt[k]}, а рецепт ${оставлены.includes(k) ? "включает" : "не называет"} его`);
  must(P.opt.met === false, "метеорные потоки остались — радианты размажет следом");
  /* И показ обязан очистить ИСТОРИЮ следа: иначе под новым рисунком
     лежал бы старый. Пиксельного буфера больше нет — история живёт в
     движке, спрашиваем его напрямую. */
  P.trailEngine.append([{ id:"страж:1", entityId:"страж", instantMs:1,
    sky:{x:0,y:1,z:0}, colorRole:"sun-trail" }]);
  P.showEvent(ев);
  must(!P.trailEngine.snapshot().some(t => t.entityId === "страж"),
       "показ не очистил историю следа — старый рисунок остался под новым");
  /* И ход обязан идти выборкой, а не прежним промежутком: рецепт задал
     снимки через пять суток — посуточно год занял бы четыре минуты.
     Показывать это на оси незачем — там речь об автопоказе, — но
     состояние обязано быть верным. */
  must(P.state.playback.sampleStepSec === 5*86400,
       `рецепт просил выборку впятеро суток, а шаг ${P.state.playback.sampleStepSec} с`);
  /* и кнопки обязаны совпасть с делом */
  for (const [id, key] of [["tStars","stars"], ["tTrail","trail"], ["tSun","sun"], ["tBh","bh"]])
    must(els[id].getAttribute("aria-pressed") === String(P.opt[key]),
         `кнопка ${id} показывает ${els[id].getAttribute("aria-pressed")}, а слой ${P.opt[key]}`);
  /* Выборка не должна залипать: показал аналемму — и обычный ход шёл
     посуточными скачками до перезагрузки. Выбор промежутка и сброс её
     снимают. */
  setSpan(3600);
  if (P.playing()) пуск();
  сброс("frames"); пуск();
  let f = frames.pop(); f(0);
  const t0 = P.cam.date.getTime();
  f = frames.pop(); f(16.7);
  const шаг = Math.abs(P.cam.date.getTime() - t0);
  пуск();
  must(шаг < 86400000/10, `после аналеммы кадр двигает время на ${(шаг/3600000).toFixed(1)} ч — выборка залипла`);
  fire("resetLayers","click");
  /* Возвращаем обстановку: показ увёл карту в Карту и в дневной час, а
     проверки ниже ждут Горизонт и ночь. Стенд обязан прибирать за собой —
     иначе рушит соседей, как это и вышло. */
  fire("resetLayers","click");
  toDome(true);
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "режим, взгляд, увеличение, след и слои встали; кнопки не врут; выборка снимается";
});

check("показ явлений", "идемпотентность, чередование, отметка", () => {
  /* Ревизия механизма показа. Три свойства, которых заплатки не давали:
     показ дважды — то же состояние; показ после показа другого явления
     не наследует ничего чужого; отметка эпохи явная и Пуском не
     перетирается. */
  const анал = P.EVENTS.find(e => e.id === "analemma");
  const марс = P.EVENTS.find(e => e.id === "mars-retro");
  const КЛЮЧИ = ["stars","fig","bnd","ecl","trail","nam","sun","moon","pl","mw","cl","dso","met","bh","sn"];
  const снимок = () => JSON.stringify({
    слои: КЛЮЧИ.map(k => !!P.opt[k]), day: !!P.opt.day,
    dome: P.cam.dome, fov: Math.round(P.cam.fov),
    alt: Math.round(P.cam.altitudeDeg), az: Math.round(P.cam.azimuthNorthDeg),
    rate: P.playRate()});
  /* показ при идущем ходе: ход обязан остановиться — сцена ставится на
     стоящем времени, пуск за пользователем */
  if (!P.playing()) пуск();
  must(P.playing(), "ход не запустился перед пробой");
  P.showEvent(анал);
  must(!P.playing(), "показ не остановил идущий ход");
  /* показ дважды с одной исходной даты — одно и то же состояние.
     Освещение заранее уводим в «Как видно»: умолчание совпадает с
     просьбой аналеммы, и без этого проверка селектора была бы пустой —
     он «показывал верно», ни разу не сдвинувшись. */
  setLight("real");
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал); const один = снимок();
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал);
  must(снимок() === один, "показ дважды даёт разное состояние");
  /* освещение рецепта идёт через хозяина setLight: селектор обязан
     показать «Всегда ночь», а не остаться с прежним. Прежде показ писал
     opt.day напрямую и панель врала. */
  must(P.opt.day === false, "аналемма не поставила «всегда ночь»");
  const свет = m => lightOpts.find(o => o.dataset.light === m);
  must(свет("night").getAttribute("aria-pressed") === "true"
    && свет("real").getAttribute("aria-pressed") === "false",
       "селектор освещения врёт после показа");
  must(els["lightNow"].textContent === "Всегда ночь",
       `на кнопке освещения «${els["lightNow"].textContent}»`);
  /* красный режим показ не снимает: ночное зрение дороже рецепта */
  setLight("red");
  P.cam.date = new Date(Date.UTC(2026, 0, 1, 9, 0));
  P.showEvent(анал);
  must(P.night() === true, "показ снял красный режим — ночное зрение потеряно");
  must(P.opt.day === false, "в красном режиме дневное освещение");
  setLight("night");
  /* чередование: после аналеммы Марс обязан получить РОВНО свои слои —
     ни следа, ни выборки, ни чего-либо ещё из чужого рецепта */
  P.cam.date = new Date(Date.UTC(2026, 7, 2, 21, 0));
  P.showEvent(марс);
  const марсовы = Object.keys(марс.set.layers).filter(k => марс.set.layers[k]);
  for (const k of КЛЮЧИ)
    must(!!P.opt[k] === марсовы.includes(k), `после аналеммы слой ${k}: ${P.opt[k]}`);
  must(P.opt.trail === false, "след аналеммы пережил показ Марса");
  /* отметка явная: сравнение включено, кнопка не врёт, дата — дата показа.
     Проверяем ДО пуска хода — ход уводит cam.date. */
  must(P.opt.cmp === true, "показ с mark не включил сравнение");
  must(P.cmpDate() && Math.abs(P.cmpDate().getTime() - P.cam.date.getTime()) < 86400000,
       "отметка не на дате показа");
  const метка = P.cmpDate().getTime();
  // выборка аналеммы не должна пережить показ Марса: кадр движется ходом
  if (P.playing()) пуск();
  сброс("frames"); пуск();
  let f = frames.pop(); f(0);
  const т0 = P.cam.date.getTime();
  /* на годовом ходу за кадр 16.7 мс набегает лишь 0.3 звёздных суток и
     движение квантуется — меряем пачкой кадров по 250 мс (кадровый
     предел step), за восемь кадров обязаны пройти целые сутки не раз */
  for (let i = 1; i <= 8; i++){ f = frames.pop(); f(i*250); }
  const шаг = Math.abs(P.cam.date.getTime() - т0);
  пуск();
  must(шаг > 86400000, `после аналеммы за 2 с хода Марс прошёл ${(шаг/86400000).toFixed(2)} сут — не годовой ход`);
  /* ход только что шёл с включённым сравнением — и отметку не тронул */
  must(P.cmpDate().getTime() === метка, "Пуск перетёр явную отметку показа");
  /* и Пуск с совсем другой даты её тоже не трогает */
  P.cam.date = new Date(P.cam.date.getTime() + 30*86400000);
  сброс("frames"); пуск(); f = frames.pop(); f(0); пуск();
  must(P.cmpDate().getTime() === метка, "Пуск перетёр явную отметку показа");
  /* прибираем за собой */
  P.opt.cmp = false;
  P.setCmpDate(null);
  fire("resetLayers","click");
  toDome(true);
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "дважды — одно; чужого не наследует; отметка явная и живучая";
});
check("быстрые действия над слоями", "только светила и сброс", () => {
  /* Чтобы показать движение Солнца, нужно погасить всё остальное — а
     лазать по списку из четырнадцати переключателей долго. И вернуться
     потом тоже надо одним нажатием. */
  checked.add("onlyLum"); checked.add("resetLayers");
  // сперва натрогаем: включим то, что по умолчанию выключено
  P.opt.bh = true; P.opt.sn = true; P.opt.trail = true; P.syncT();
  fire("onlyLum","click");
  must(P.opt.sun && P.opt.moon && P.opt.pl, "светила погашены");
  must(P.opt.nam === true, "подписи погашены — не понять, что перед тобой");
  for (const k of ["stars","fig","bnd","ecl","mw","cl","dso","met","bh","sn","trail"])
    must(P.opt[k] === false, `слой ${k} остался включённым`);
  /* нажатость на кнопках обязана совпасть с делом, иначе список врёт */
  must(els["tStars"].getAttribute("aria-pressed") === "false", "кнопка «Звёзды» врёт о состоянии");
  must(els["tSun"].getAttribute("aria-pressed") === "true", "кнопка «Светила» врёт о состоянии");
  // и сброс возвращает ровно умолчания, а не то, что было минуту назад
  fire("resetLayers","click");
  must(P.opt.stars === true && P.opt.ecl === true && P.opt.nam === true,
       "сброс не вернул включённые по умолчанию слои");
  must(P.opt.bh === false && P.opt.sn === false && P.opt.trail === false,
       "сброс не выключил то, что по умолчанию выключено");
  must(els["tEcl"].getAttribute("aria-pressed") === "true", "после сброса кнопки не обновились");
  return "всё гаснет кроме светил, сброс возвращает умолчания";
});
check("tTrail", "след: тонкая линия в своём буфере", () => {
  /* Кому вести след, теперь говорят поимённо: общий выключатель стал
     главным рубильником, а тела выбираются отдельно. По умолчанию след
     ведётся у выбранного объекта, и пока ничего не тронуто — не ведётся
     ни у кого: карта не превращается в лапшу сама собой. */
  P.setTrailSelected(false); P.setTrailBody("sun", true);
  /* След — отдельный накопительный слой: светила ставят в него тонкую
     точку, буфер подкладывается под кадр, а кадр стирается и живёт как
     обычно. Прежнее устройство «холст не стирается» рисовало след
     полноразмерными дисками — вместо тонкой линии выходила колбаса. */
  checked.add("tTrail");
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = false;
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.cam.date = new Date(Date.UTC(2026, 6, 29, 10, 0));
  for (const k of ["fig","bnd","ecl","nam","moon","pl","mw","cl","dso","met","bh","sn","trail"]) P.opt[k] = false;
  P.opt.stars = true; P.opt.sun = true; P.syncT();
  P.rebuildFrame();
  сброс("fills"); P.draw();
  const заливок = fills;
  fire("tTrail","click");
  must(P.opt.trail === true, "переключатель не включил след");
  /* главный холст со следом стирается КАЖДЫЙ кадр, как и без следа */
  сброс("fills"); P.draw();
  must(fills >= заливок, `со следом заливок ${fills} против ${заливок} — главный холст не стирается`);
  /* за телом остаётся ТОНКАЯ точка: в буфер идут дуги волосяного
     радиуса, а диск Солнца в кадре — один и полноразмерный */
  сброс("radii"); P.draw();
  const тонкие = radii.filter(r => r > 0 && r <= 3).length;
  const толстые = radii.filter(r => r > 5).length;
  must(тонкие >= 1, "точки следа в буфере нет — линия не появится");
  must(толстые >= 1, "полноразмерного диска не осталось — голова следа пропала");
  /* поворот взгляда чистит историю; ход времени — никогда, а повторный
     кадр одного момента не удлиняет след (дедупликация владельца) */
  P.cam.altitudeDeg += 10;
  P.draw();
  const после = P.trailEngine.snapshot().length;
  must(после === 1, `поворот взгляда не очистил историю следа: ${после} точек`);
  P.draw();
  must(clears === 0, "после поворота буфер чистится каждый кадр");
  P.cam.date = new Date(P.cam.date.getTime() + 3600000);
  сброс("clears"); P.draw();
  must(clears === 0, "ход времени очистил буфер — след не накопится");
  /* прицел со следом снова рисуется: он на живом слое и стирается сам */
  P.cam.altitudeDeg = 88; P.rebuildFrame();
  P.setTarget({ name: "x",
    ra: P.lst(P.cam.date, -P.cam.longitudeEastDeg), dec: P.cam.lat });
  сброс("styles"); P.draw();
  must(styles.includes("rgba(0,255,255,.85)"), "кольцо наводки пропало при следе — запрет должен быть снят");
  P.setTarget(null);
  fire("tTrail","click");
  must(P.opt.trail === false, "след не выключился");
  fire("resetLayers","click");
  P.cam.altitudeDeg = 30; P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.rebuildFrame(); P.draw();
  return "линия тонкая, диск живой, поворот чистит буфер, время — нет, прицел на месте";
});
check("следСветила", "след не обрывается горизонтом, но тускнеет", () => {
  /* Прежде здесь стояло обратное: точка следа ставилась ТОЛЬКО над
     горизонтом, и дуга дня обрывалась заходом. Это была неверная
     семантика круга. Круг в Горизонте — граница ВИДИМОСТИ, а не край
     пространства: снаружи тело не «за сферой», оно закрыто Землёй.
     Светило ночью не исчезает из истории — оно под горизонтом.

     Проверяется: точка под горизонтом СТАВИТСЯ и ставится приглушённой,
     а самого Солнца там по-прежнему нет — вид с земли не показывает
     того, чего не увидеть. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 0;
  P.cam.date = new Date(Date.UTC(2026, 6, 29, 22, 30));   // Солнце под горизонтом, на севере
  for (const k of ["stars","fig","bnd","ecl","nam","moon","pl","mw","cl","dso","met","bh","sn"]) P.opt[k] = false;
  P.opt.sun = true; P.opt.trail = true; P.syncT();
  P.setTrailSelected(false); P.setTrailBody("sun", true);
  P.rebuildFrame();
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const ночью = P.horizontal(S.ra, S.dec, true).alt;
  P.draw();                       // первый кадр: буфер чистится сам
  сброс("radii"); сброс("arcs"); сброс("alphas"); P.draw();
    const точкиНочью = radii.filter(r => r > 0 && r <= 3).length;
  const тусклыеНочью = alphas.filter(a => a > 0.2 && a < 0.6).length;
  /* кольцо = 0.8·px(9): при стендовом dpr 2 это ~15 */
  const кольцаНочью = radii.filter(r => r > 8 && r < 30).length;
  /* днём, на юге: точка обязана появиться и быть полной яркости */
  P.cam.azimuthNorthDeg = 180; P.cam.date = new Date(Date.UTC(2026, 6, 29, 10, 0));
  P.rebuildFrame(); P.draw();
  сброс("radii"); сброс("alphas"); P.draw();
  const точкиДнём = radii.filter(r => r > 0 && r <= 3).length;
  const яркиеДнём = alphas.filter(a => a > 0.9).length;
  P.opt.trail = false; P.setTrailSelected(true);
  fire("resetLayers","click");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.cam.azimuthNorthDeg = 180; P.rebuildFrame(); P.draw();
  must(ночью < -5, "проба не годится: Солнце не под горизонтом");
  must(точкиНочью >= 1, "под горизонтом точки следа нет — путь оборвался заходом");
  must(тусклыеНочью >= 1, `под горизонтом точка не приглушена: прозрачности ${alphas.join(", ")}`);
  must(кольцаНочью === 0, `под горизонтом нарисовано ${кольцаНочью} колец Солнца`);
  must(точкиДнём >= 1, "над горизонтом точка следа не ставится — линии не будет");
  must(яркиеДнём >= 1, "над горизонтом точка приглушена, а должна быть в полную силу");
  return `ночью ${точкиНочью} тусклых точек и ни одного кольца, днём ${точкиДнём} ярких`;
});
check("только светила", "звёзды гасятся, движение видно чисто", () => {
  /* Ради этого выключатель и заведён: погасив звёзды, видно чистое
     движение Солнца, Луны и планет по эклиптике — фон их больше не
     заслоняет. Проверяем, что гаснут именно звёзды, а светила остаются. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62; P.cam.dome = true; P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.opt.stars = true; P.opt.sun = true; P.opt.moon = true; P.opt.pl = true; P.opt.nam = true;
  P.rebuildFrame();
  const сЗвёздами = frame();
  fire("tStars","click");
  must(P.opt.stars === false, "переключатель не погасил звёзды");
  P.rebuildFrame();
  const безЗвёзд = frame();
  must(безЗвёзд.arcs < сЗвёздами.arcs/3,
       `дуг было ${сЗвёздами.arcs}, стало ${безЗвёзд.arcs} — звёзды не погасли`);
  /* а светила на месте: их подписи остались */
  сброс("texts"); P.draw();
  must(texts.some(t => /^(Солнце|Луна|Венера|Марс|Юпитер|Сатурн)/.test(t)),
       "вместе со звёздами пропали и светила");
  fire("tStars","click");
  must(P.opt.stars === true && frame().arcs > безЗвёзд.arcs, "звёзды не вернулись");
  return `с звёздами ${сЗвёздами.arcs} дуг, без них ${безЗвёзд.arcs}, светила на месте`;
});
check("заря", "часть режима, а не своя кнопка", () => {
  /* Скрытое сцепление: жали освещение — менялось свечение у горизонта,
     хотя «Зарю» не трогали. Теперь отдельной кнопки нет, решает режим:
     «Всегда ночь» — без свечения, «Как видно» — со свечением, каким оно
     есть в этот час. */
  must(!/id="tGrad"/.test(html), "кнопка «Заря» снова в разметке");
  /* место объявляем сами: предыдущие проверки могли увезти наблюдателя */
  P.cam.lat = 55.7558; P.cam.longitudeEastDeg = 37.6176;    // Москва
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.cam.azimuthNorthDeg = 180;
  P.cam.date = new Date(Date.UTC(2026,6,29,17,30));   // сумерки: заря есть
  toReal(false); P.rebuildFrame();
  const night = frame();
  toReal(true); P.rebuildFrame();
  must(JSON.stringify(night) !== JSON.stringify(frame()), "режим не меняет свечения");
  must(P.sky().glow > 0.01, `в сумерках свечения нет: glow ${P.sky().glow}`);
  // глубокой ночью в честном режиме зари не бывает вовсе
  /* в конце июля под Москвой ночи белые — берём декабрь, там Солнце
     уходит глубоко под горизонт по-настоящему */
  /* звёздное время считается в rebuildFrame: без него updateSky берёт
     Солнце по прошлой дате и врёт на десятки градусов */
  P.cam.date = new Date(Date.UTC(2026,11,20,22,0)); P.rebuildFrame();
  must(P.sky().sunAlt < -18, `Солнце на ${P.sky().sunAlt.toFixed(1)}° — это ещё сумерки`);
  must(P.sky().glow < 0.05, `глубокой ночью glow ${P.sky().glow.toFixed(2)} — рассвет, которого нет`);
  toReal(false);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "свечение следует за Солнцем, отдельной кнопки нет";
});
