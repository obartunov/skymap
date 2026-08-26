/* Дата и время: поля, шапка, разбор набранного, часовой пояс места.

   Вынесено из tests/menu.mjs как есть (TEST-SPLIT, Stage 2): проверки,
   их порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, listeners, arcs } from './lib/fake-dom.mjs';
import { P, К, вид, toDome, frame, fire, slide, check, must } from './lib/harness.mjs';
/* ── дата и время ── */
check("dateOut", "у времени есть край, и за ним не NaN", () => {
  /* Шаг в сто тысяч лет, нажатый трижды, уводил время за 275760 год —
     дальше Date не считает вовсе. Дата становилась Invalid Date, и по
     всему прибору расползались NaN: «NaN:NaN» в шапке, «NaN.NaN.NaN» в
     поле даты, «NaN undefined NaN» под осью. Обратно карта не
     возвращалась: из NaN следующий шаг снова даёт NaN.

     Край стоит раньше предела Date и по делу: прецессия у нас по
     Вондраку, её область — ±200 000 лет от J2000. Дальше карта считать
     не умеет, и притворяться незачем. */
  const было = +P.state.time.instant;
  /* 250 000 год — за краем модели, но ещё в пределах самого Date:
     проверяем именно упор в модель, а не отказ от негодного значения. */
  P.cam.date = new Date(Date.UTC(250000, 0, 1));
  const далеко = +P.state.time.instant;
  must(Number.isFinite(далеко), "время ушло в NaN");
  const годы = (далеко - Date.UTC(2000,0,1,12))/(365.25*86400000);
  must(Math.abs(годы - 200000) < 1,
       `упёрлись не в край модели, а в ${годы.toFixed(0)} лет от J2000`);
  /* И назад — тем же краем. */
  P.cam.date = new Date(Date.UTC(-250000, 0, 1));
  const назад = (+P.state.time.instant - Date.UTC(2000,0,1,12))/(365.25*86400000);
  must(Math.abs(назад + 200000) < 1, `назад упёрлись в ${назад.toFixed(0)} лет`);
  /* Негодное значение не записывается вовсе: недобранная дата в поле или
     битая ссылка не должны рассыпать прибор. */
  const целое = +P.state.time.instant;
  P.cam.date = new Date(NaN);
  must(+P.state.time.instant === целое,
       "NaN записался во время — прибор рассыплется на первом же кадре");
  P.cam.date = new Date(было);
  return "край ±200 000 лет от J2000, негодное время не записывается";
});

check("toHorizon", "концы полосы высоты — кнопки", () => {
  /* По словам «зенит» и «горизонт» жмут, чтобы разом уехать к краю, а
     они были подписями и не отвечали ничем. */
  toDome(true);
  P.cam.altitudeDeg = 37; P.rebuildFrame();
  fire("toZenith","click");
  must(P.cam.altitudeDeg === 90, `«зенит» дал высоту ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 90, `ползунок показывает ${els["alt"].value}`);
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `«горизонт» дал высоту ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 0, `ползунок показывает ${els["alt"].value}`);
  /* Нажатие ловится и по pointerup: после протяжки ползунка соседний
     click браузеры иногда гасят, считая его продолжением жеста. */
  // жест указателем: pointerdown, pointerup, следом свой click
  P.cam.altitudeDeg = 42; P.rebuildFrame();
  const gesture = (id) => { for (const ev of ["pointerdown","pointerup","click"])
    (listeners[id]||{})[ev]({ target: els[id], preventDefault(){}, stopPropagation(){} }); };
  gesture("toHorizon");
  must(P.cam.altitudeDeg === 0, `жест по «горизонту» дал высоту ${P.cam.altitudeDeg}`);
  // и сразу соседняя кнопка — это второе нажатие, а не хвост первого
  gesture("toZenith");
  must(P.cam.altitudeDeg === 90, `жест по «зениту» следом дал ${P.cam.altitudeDeg}`);
  // с клавиатуры приходит один click без указателя — тоже обязан сработать
  P.cam.altitudeDeg = 42; P.rebuildFrame();
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `click с клавиатуры дал ${P.cam.altitudeDeg}`);
  /* Ползунок обязан быть заперт в своей клетке: он вылезал за отведённое
     место и накрывал нижнюю кнопку — «зенит» откликался, «горизонт» нет.
     Родные органы управления браузер рисует по-своему, порядок слоёв им
     не указ, поэтому проверяем именно обрезку, а не z-index. */
  must(/<div class="altslot"><input[^>]*id="alt"/.test(html), "ползунок не в своей клетке");
  const css = html.replace(/\s+/g, "");
  must(/\.altslot\{[^}]*overflow:hidden/.test(css), "клетка не обрезает содержимое");
  must(/\.altslot\{[^}]*min-height:0/.test(css), "клетка не даёт себя сжать");
  /* За линию в два пикселя пальцем не зацепишься. Полоса захвата обязана
     быть шириной под палец, а видимая линия рисуется фоном по её
     середине — на глаз шкала та же, но взяться есть за что. */
  const alt = /#altbarinput\[type=range\]\{([^}]*)\}/.exec(css);
  must(alt, "правил для ползунка высоты нет");
  const ширина = +/width:(\d+)px/.exec(alt[1])[1];
  must(ширина >= 28, `полоса захвата ${ширина}px — пальцем не попасть`);
  must(/background:linear-gradient/.test(alt[1]), "видимая линия не нарисована фоном");
  /* и бегунок обязан быть виден: круг под палец, а не системная чёрточка */
  for (const движок of ["-webkit-slider-thumb", "-moz-range-thumb"]){
    const t = new RegExp(`#altbarinput\\[type=range\\]::${движок}\\{([^}]*)\\}`).exec(css);
    must(t, `бегунок не задан для ${движок}`);
    const d = +/width:(\d+)px/.exec(t[1])[1];
    must(d >= 16, `бегунок ${d}px — мелковат`);
    must(/border:/.test(t[1]) && /radial-gradient/.test(t[1]),
         `бегунок для ${движок} без кольца и зрачка`);
  }
  return "зенит и горизонт: жест указателем и клавиатура";
});
check("toZenith", "фокус не остаётся на ползунке", () => {
  /* Ползунок высоты стоит вертикально, а вертикальный ползунок слушает
     ВСЕ четыре стрелки. Забрав себе фокус, он превращал «влево-вправо» в
     смену высоты вместо поворота неба. Отпустили — фокус снят. */
  const up = (globalThis.__win.pointerup || [])[0];
  must(typeof up === "function", "отпускание указателя не отслеживается");
  let blurred = false;
  up({ target: { tagName:"INPUT", type:"range", blur(){ blurred = true; } } });
  must(blurred, "фокус с ползунка не снят");
  blurred = false;
  up({ target: { tagName:"INPUT", type:"text", blur(){ blurred = true; } } });
  must(!blurred, "фокус снят с текстового поля — там он нужен");
  return "с ползунка фокус снимается, с поля нет";
});
check("набор текста", "клавиши карты молчат в полях ввода", () => {
  /* «-» в поле даты уходил в уменьшение зума и гасился preventDefault:
     год до нашей эры было не набрать вовсе — разбор его принимал, а
     руками ввести нельзя. Стрелки в любом поле вертели небо вместо
     каретки, на ползунках отменяли их собственный ход. Поле поиска
     спасалось своим stopPropagation, у остальных его не было. */
  const all = globalThis.__win.keydown || [];
  const press = (f, key, target) => {
    let stopped = false;
    f({ key, shiftKey:false, target, preventDefault(){ stopped = true; }, stopPropagation(){} });
    return stopped;
  };
  toDome(true);
  const kd = all.find(f => press(f, "-", {tagName:"BODY"}));
  must(kd, "клавиатура карты не привязана");
  // поля панели — именно те элементы, которые обязан пропускать сторож
  for (const id of ["date","placeq","mag","fov","time"])
    must(new RegExp(`<input[^>]*id="${id}"`).test(html), `#${id} не поле ввода`);
  const zWas = P.cam.zoom;
  P.cam.zoom = 4; P.rebuildFrame();          // от единицы «-» уже некуда
  const z0 = P.cam.zoom, az0 = P.cam.azimuthNorthDeg;
  must(!press(kd, "-", {tagName:"INPUT", type:"text"}), "«-» в текстовом поле перехвачен картой");
  must(P.cam.zoom === z0, `«-» в поле изменил увеличение: ${z0} -> ${P.cam.zoom}`);
  must(!press(kd, "ArrowLeft", {tagName:"INPUT", type:"text"}), "стрелка в поле перехвачена");
  must(P.cam.azimuthNorthDeg === az0, "стрелка в поле повернула небо");
  must(!press(kd, "ArrowRight", {tagName:"INPUT", type:"range"}), "стрелка на ползунке перехвачена");
  must(!press(kd, "+", {isContentEditable:true}), "«+» в редактируемом узле перехвачен");
  // а вне полей и на кнопках клавиши работают как раньше
  must(press(kd, "-", {tagName:"BODY"}), "«-» вне полей не сработал");
  must(P.cam.zoom < z0, "«-» вне полей не уменьшил увеличение");
  must(press(kd, "ArrowLeft", {tagName:"BUTTON"}), "стрелка на кнопке не сработала");
  P.cam.zoom = zWas; P.cam.azimuthNorthDeg = az0; P.rebuildFrame();
  return "в полях молчат, вне полей работают";
});
check("date", "поле «Дата»", () => {
  /* день-месяц-год, как пишут по-русски, и разделитель не важен */
  for (const [text, y, mo, dd] of [["31.12.2026", 2026, 12, 31],
                                   ["01/03/1900", 1900,  3,  1],
                                   ["5-9-2026",   2026,  9,  5],
                                   ["9 5 2026",   2026,  5,  9]]){
    slide("date", text, "change");
    must(P.cam.date.getFullYear() === y && P.cam.date.getMonth() === mo-1
      && P.cam.date.getDate() === dd, `«${text}» дало ${P.cam.date}`);
  }
  // поле показывает то же самое и тем же порядком
  must(/^\d{2}\.\d{2}\.\d{4}$/.test(els["date"].value),
       `поле показывает «${els["date"].value}», а не дд.мм.гггг`);
  must(els["date"].value === "09.05.2026", `поле показывает «${els["date"].value}»`);
  // год-месяц-день больше не принимается молча: это была бы чужая дата
  slide("date", "2026-12-31", "change");
  must(P.cam.date.getFullYear() === 2026 && P.cam.date.getMonth() === 4,
       `«2026-12-31» приняли как ${P.cam.date}`);
  /* до нашей эры: минус обязан дойти до даты, а не быть съеденным
     разделителем — жадное \D+ молча делало из -7974 год +7974 */
  slide("date", "29.07.-7974", "change");
  must(P.cam.date.getFullYear() === -7974, `«29.07.-7974» дало ${P.cam.date.getFullYear()}`);
  must(els["date"].value === "29.07.-7974", `поле показывает «${els["date"].value}»`);
  /* Десять тысяч лет назад — ради этого и заводился ход на тысячу лет.
     Поле обязано вместить такую запись целиком: maxlength=10 обрезал
     «29.07.-10000» до «29.07.-100», и набрать глубокое прошлое было
     нельзя вовсе. */
  must(/id="date"[^>]*maxlength="(1[0-9])"/.test(html)
    && +/id="date"[^>]*maxlength="(\d+)"/.exec(html)[1] >= "29.07.-999999".length,
       "в поле даты не влезает год до нашей эры");
  slide("date", "29.07.-10000", "change");
  must(P.cam.date.getFullYear() === -10000, `«29.07.-10000» дало ${P.cam.date.getFullYear()}`);
  P.rebuildFrame();
  must(Number.isFinite(К().observerFrame.st) && Number.isFinite(К().projection.K), "вид разъехался на -10000");
  must(frame().arcs > 0, "на -10000 не нарисовано ни звезды");
  /* Две цифры года принимаются БУКВАЛЬНО: год 26 — это двадцать шестой,
     а не тысяча девятьсот двадцать шестой. Прежде их отвергали из
     опасения перед конструктором Date(y,…), который годам 0…99
     достраивает век; дверь записи (сДатой) пишет через setFullYear и
     ничего не достраивает. Область разбора обязана совпадать с областью
     движка — он в этих годах считает (tests/date-parse.mjs). */
  slide("date", "29.07.26", "change");
  must(P.cam.date.getFullYear() === 26, `«29.07.26» дало ${P.cam.date.getFullYear()}`);
  slide("date", "29.07.-1", "change");
  must(P.cam.date.getFullYear() === -1, `«29.07.-1» дало ${P.cam.date.getFullYear()}`);
  slide("date", "29.07.-10000", "change");
  // мусор не двигает дату
  const keep = P.cam.date.getTime();
  slide("date", "тридцатое", "change");
  must(P.cam.date.getTime() === keep, "мусор сдвинул дату");
  slide("date", "29.07.2026", "change");
  return "дд.мм.гггг, разделитель любой";
});
check("time", "поле «Время»: точный ввод, а не ползунок", () => {
  /* Непрерывно двигать время можно только на нижней оси; сюда пишут
     конкретный час. Разделитель — мелочь, как и в дате, а вот молчаливое
     враньё недопустимо: непонятое поле возвращается к тому, что на карте,
     и говорит формат. */
  const ставим = (текст) => { els["time"].value = текст; fire("time","change");
                              return P.показания(P.cam.date); };
  const a = ставим("00:00");
  must(a.h === 0 && a.mi === 0, `«00:00» дало ${a.h}:${a.mi}`);
  const b = ставим("21:30");
  must(b.h === 21 && b.mi === 30, `«21:30» дало ${b.h}:${b.mi}`);
  for (const текст of ["4:57", "0457", "4.57"]){
    const в = ставим(текст);
    must(в.h === 4 && в.mi === 57, `«${текст}» дало ${в.h}:${в.mi}`);
  }
  const было = P.cam.date.getTime();
  ставим("25:99");
  must(P.cam.date.getTime() === было, "негодное время сдвинуло карту");
  must(els["time"].value === "04:57", `поле не вернулось к правде: «${els["time"].value}»`);
  /* и ось внизу тут же показывает тот же миг */
  ставим("06:15"); P.rebuildFrame(); P.draw();
  must(/6:15/.test(els["navHere"].textContent),
       `ось показывает «${els["navHere"].textContent}», а не 6:15`);
  return "принимает 4:57, 0457 и 4.57, врать не даёт, ось идёт следом";
});
check("navBar-один", "скруббер времени во всём приборе один", () => {
  /* Инвариант после TIME-NAV: непрерывно менять время — только осью;
     точно задать — полями даты и времени; сам собой — ход той же оси.
     Значит ползунок времени в разметке обязан быть ровно один и внутри
     полосы оси. Ползунки взгляда и предельной величины — не про время. */
  const дока = html.indexOf('id="timedock"');
  const докаКонец = html.indexOf('</div>', html.indexOf('id="navHere"'));
  /* Не про время: взгляд (az, alt), поле, увеличение, размер подписей,
     предельная величина, яркость. Список назван поимённо нарочно —
     новый ползунок времени должен ронять эту проверку, а не тихо
     попадать в исключения. */
  const неВремя = /id="(az|alt|fov|zoom|mag|lbl|dim|latSlide|expVary)"/;   /* latSlide и expVary — ручки опыта */
  const все = [...html.matchAll(/<input[^>]*type="range"[^>]*>/g)];
  const времени = все.filter(m => !неВремя.test(m[0]));
  must(времени.length === 0,
       `ползунков времени ${времени.length}: ${времени.map(m=>/id="([^"]+)"/.exec(m[0])[1]).join(", ")}`);
  /* Дорожка времени своя, а не input[type=range]: родной ползунок
     пересчитывает значение от пальца и не даёт удержать непрерывность
     при переходе через край страницы. */
  const свой = html.indexOf('id="navTrack"');
  must(свой > дока && свой < докаКонец, "дорожка времени лежит вне оси");
  must(/id="navTrack"[^>]*role="slider"/.test(html), "у дорожки нет роли ползунка");
  return "ни одного range для времени, дорожка внутри timedock";
});
