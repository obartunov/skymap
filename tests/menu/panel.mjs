/* Поиск в шапке, места (включая лунные), освещение, яркость и
   служебные договоры панели — стиль и единственная дверь для стендов.
   След тоже здесь: он выбирается в панели, а не значком.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, listeners, setLight } from './lib/fake-dom.mjs';
import { P, opt0, checked, fire, slide, check, must } from './lib/harness.mjs';
check("q", "верхний поиск подсказывает про строку «Место»", () => {
  /* Полей два, и это сбивает: наверху ищутся объекты неба, в строке
     «Место» — точки на Земле и на Луне. Набрав «Тихо» наверху, человек
     не находит ничего и решает, что лунных мест нет вовсе. */
  els["note"].textContent = "";
  els["q"].value = "тихо"; fire("q","input");
  must(/место/i.test(els["note"].textContent), `сказано: «${els["note"].textContent}»`);
  must(/Тихо/.test(els["note"].textContent), "не названо, какое именно место нашлось");
  // а на настоящий объект неба подсказки нет: он и так найдётся
  els["note"].textContent = "";
  els["q"].value = "сириус"; fire("q","input");
  must(!/строке «Место»/.test(els["note"].textContent),
       `на звезду сказано лишнее: «${els["note"].textContent}»`);
  // и подсказка в поле места теперь называет Луну
  must(/Луне/.test(html.match(/id="placeq"[^>]*placeholder="([^"]*)"/)[1]),
       "подсказка поля места молчит про Луну");
  /* И ни одной адресной приметы: Chrome на Android узнаёт адресные поля
     по id, name и подсказке — и вешает под таким полем свою панель
     автозаполнения, которая накрывает пол-экрана поверх карты ровно
     тогда, когда человек задаёт место. autocomplete="off" эту эвристику
     не снимает; её снимает отсутствие примет. */
  const н = html.indexOf('id="placeq"');
  const полеМеста = html.slice(html.lastIndexOf("<input", н), html.indexOf(">", html.indexOf("aria-autocomplete", н)));
  for (const примета of ["city", "town", "address", "adres", "street", "zip", "postal", "Город", "Адрес"])
    must(!полеМеста.includes(примета), `в поле места осталась адресная примета «${примета}»`);
  must(/autocomplete="off"/.test(полеМеста) && /type="search"/.test(полеМеста),
       "поле места перестало быть поисковым");
  /* «Тихо» наверху находит СВЕРХНОВУЮ Тихо — законный объект. Подсказка
     обязана появиться и тогда: иначе человек видит сверхновую и решает,
     что кратера нет вовсе. Именно так и вышло у владельца. */
  must(P.searchMatch("тихо").length > 0, "сверхновая Тихо перестала находиться");
  // а на случайное частичное совпадение записка не мельтешит
  els["note"].textContent = "";
  els["q"].value = "ор"; fire("q","input");
  must(!/строке «Место»/.test(els["note"].textContent),
       `на «ор» сказано лишнее: «${els["note"].textContent}»`);
  els["q"].value = "";
  return "на «тихо» подсказывает даже при найденной сверхновой, на «сириус» и «ор» молчит";
});
check("полюса", "высота светила равна его склонению", () => {
  /* На полюсе небо устроено особенно: оно не восходит и не заходит,
     а вращается вокруг зенита. Высота любого светила там равна его
     склонению и за сутки не меняется — это и есть проверка, что широта
     ±90° обрабатывается верно, а не вырождается. */
  const наМесто = (q) => { els["placeq"].value = q; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}}); };
  наМесто("северный полюс");
  must(Math.abs(P.cam.lat - 90) < 1e-9, `широта ${P.cam.lat}`);
  const проба = (часы) => {
    P.cam.date = new Date(Date.UTC(2026, 0, 25, часы, 0));   // Солнце в Козероге
    P.rebuildFrame();
    const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
    const h = P.horizontal(S.ra, S.dec, true);
    return { alt: h.alt, dec: S.dec };
  };
  const утро = проба(3), день = проба(12), ночь = проба(21);
  /* высота = склонение, и она не зависит от часа */
  for (const [имя, p] of [["3ч", утро], ["12ч", день], ["21ч", ночь]])
    must(Math.abs(p.alt - p.dec) < 0.6,
         `${имя}: высота Солнца ${p.alt.toFixed(1)}°, склонение ${p.dec.toFixed(1)}° — на полюсе они равны`);
  must(Math.abs(утро.alt - ночь.alt) < 0.6,
       `за сутки высота Солнца изменилась с ${утро.alt.toFixed(1)}° на ${ночь.alt.toFixed(1)}°`);
  /* и оно НЕ ВСТАЁТ вовсе: в Козероге склонение около −20°, полярная ночь.
     Ровно ради такого случая светила и рисуются под горизонтом. */
  must(день.alt < -10, `в полярную ночь Солнце на высоте ${день.alt.toFixed(1)}°`);
  // южный полюс: то же по знаку наоборот — там в это время полярный день
  наМесто("южный полюс");
  must(Math.abs(P.cam.lat + 90) < 1e-9, `широта ${P.cam.lat}`);
  P.cam.date = new Date(Date.UTC(2026, 0, 25, 12, 0));
  P.rebuildFrame();
  const S = P.sunSeen(P.julianDay(P.cam.date), P.state.observer);
  const юг = P.horizontal(S.ra, S.dec, true);
  must(юг.alt > 10, `на южном полюсе в январе Солнце на ${юг.alt.toFixed(1)}° — там полярный день`);
  наМесто("москва");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.rebuildFrame();
  return `на полюсе высота равна склонению (${день.alt.toFixed(1)}° при ${день.dec.toFixed(1)}°), полярная ночь и день на месте`;
});
check("места на Луне", "«Луна, Тихо» находится наравне с городами", () => {
  /* Лунные места идут тем же триграммным поиском, что и земные, и выбор
     переставляет не только координаты, но и ТЕЛО: у Луны своя ось, своё
     вращение и нет воздуха. */
  const было = { lat: P.cam.lat, lon: P.cam.longitudeEastDeg };
  /* «тхо» — пропущенная буква. Симметричная похожесть даёт 0.286 при
     пороге 0.3, то есть промах на четырнадцать тысячных; берём его
     покрытием запроса, как word_similarity в pg_trgm. */
  for (const запрос of ["тихо", "луна, тихо", "tycho", "тихго", "тхо"]){
    els["placeq"].value = запрос; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
    must(Math.abs(P.cam.lat - (-43.31)) < 0.01,
         `«${запрос}» дало широту ${P.cam.lat.toFixed(2)}, а у Тихо −43.31`);
    must(Math.abs(P.cam.longitudeEastDeg - (-11.36)) < 0.01,
         `«${запрос}» дало долготу ${P.cam.longitudeEastDeg.toFixed(2)}`);
    must(P.state.observer.body === "moon", `«${запрос}»: тело осталось ${P.state.observer.body}`);
    must(P.state.observer.air === false, "на Луне включена атмосфера");
    must(P.state.observer.offset, "наблюдатель не переставлен на Луну");
    // и небо там чёрное при любом Солнце
    P.opt.day = true; P.rebuildFrame();
    must(P.sky().level === 0, `на Луне светлый фон ${P.sky().level}`);
    // вернуться на Землю тем же полем
    els["placeq"].value = "москва"; fire("placeq","input");
    (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
    must(P.state.observer.body === "earth" && !P.state.observer.offset, "возврат на Землю не сработал");
  }
  /* Покрытие не должно превращать поиск в решето: бессмысленный набор
     обязан не находить ничего, а осмысленный — своё место. */
  for (const [запрос, ждём] of [["ччч", null], ["ыва", null],
                                ["мсква", "Москва"], ["коперник", "Луна, Коперник"]]){
    const r = P.placeMatch(запрос);
    if (ждём === null) must(r.length === 0, `«${запрос}» нашло ${r.length}: ${r.slice(0,3).map(p=>p[0])}`);
    else must(r[0] && r[0][0] === ждём, `«${запрос}» дало ${r[0] && r[0][0]}, а не ${ждём}`);
  }
  P.cam.lat = было.lat; P.cam.longitudeEastDeg = было.lon; P.rebuildFrame();
  return "тихо, tycho, тхо и опечатки ведут на Луну; мусор не находит ничего";
});
check("lightPick", "как показано небо — один выбор из трёх", () => {
  /* «Всегда ночь», «Как видно» и «Ночной режим» исключают друг друга:
     красный режим красит карту в красное, и звёзды при этом обязаны быть
     видны — то есть он несовместим с «как видно». Раньше это были два
     независимых органа, и красный экран включался вместе с «как видно» —
     сочетание, в котором смотреть нечего. */
  must(!/id="tLight"|id="tNight"/.test(html), "прежние отдельные кнопки остались");
  must(/<details class="drop pick" id="lightPick">/.test(html), "выбора освещения нет");
  must(/data-light="night"[^>]*aria-pressed="true"/.test(html), "в разметке по умолчанию не «Всегда ночь»");
  /* хозяин значения — код; разметка лишь показывает его, и разъехаться
     они не должны */
  must(opt0.day === false, `в коде при загрузке opt.day = ${opt0.day}`);
  /* «Ночной режим» назван своим цветом: он красит карту, и подпись обязана
     сказать об этом прежде, чем его нажмут */
  must(/data-light="red"/.test(html) && /class="t red" data-light="red"/.test(html),
       "«Ночной режим» не выделен цветом");
  must(/\.picklist\.t\.red\{color:#/.test(html.replace(/\s+/g,"")), "красный цвет подписи не задан");

  P.cam.date = new Date(Date.UTC(2026,6,29,10,0));   // полдень
  setLight("night"); P.rebuildFrame();
  must(P.opt.day === false && P.night() === false, "«Всегда ночь» не встала");
  must(P.sky().mlim >= 5 - 1e-9, `в полдень предел ${P.sky().mlim} — звёзд не видно`);

  setLight("real"); P.rebuildFrame();
  must(P.opt.day === true && P.night() === false, "«Как видно» не встала");
  must(P.sky().mlim < 0, `в полдень предел ${P.sky().mlim} — Солнце не учтено`);

  setLight("red"); P.rebuildFrame();
  must(P.night() === true, "ночной режим не включился");
  must(P.opt.day === false, "красный режим оставил дневное освещение — звёзд не видно");
  must(!els["dimRow"].hidden, "яркость не появилась вместе с красным");
  must(els["lightNow"].textContent === "Ночной режим", `на кнопке «${els["lightNow"].textContent}»`);

  setLight("night"); P.rebuildFrame();
  must(P.night() === false && els["dimRow"].hidden, "яркость осталась после выхода");
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  return "три положения, красный подписан цветом, яркость только при нём";
});
check("dim", "яркость ночного режима", () => {
  /* Красная карта должна гаснуть до полной темноты: наблюдатель бережёт
     адаптацию глаза. Тот же множитель гасит и панель — иначе при тусклой
     карте меню начинает слепить само. */
  setLight("red");
  slide("dim", 20);
  must(Math.abs(P.nightLevel() - 0.2) < 1e-9, `яркость ${P.nightLevel()}`);
  must(els["dimOut"].textContent === "20%", `подпись «${els["dimOut"].textContent}»`);
  slide("dim", 55);
  setLight("night");
  return "гасит карту и панель одним множителем";
});
check("extra", "«Дополнительно» прячет редкое", () => {
  /* Спектральный цвет, шкала величин и размер подписей — то, что трогают
     едва ли не раз за всё время; на виду им не место. */
  must(/<details class="drop" id="extra">/.test(html), "блока «Дополнительно» нет");
  must(!/<details[^>]*id="extra"[^>]*\bopen\b/.test(html), "раскрыт при загрузке");
  // и то, что внутри, по-прежнему работает
  const was = P.opt.col;
  fire("tCol","click");
  must(P.opt.col !== was, "спектральный цвет не переключается");
  fire("tCol","click");
  return "редкие органы спрятаны, но живы";
});
check("проба", "дверь для стендов одна, и она только читает", () => {
  /* Браузерным проверкам нужно знать внутреннее состояние — зум Земли,
     нарисованные города, накопленный след. Прежде это отдавалось семью
     отдельными именами в window, и каждый следующий заход добавлял бы
     свои: поверхность production-глобалей росла бы вечно.

     Дверь одна. Проверяется здесь не то, что она работает (это делают
     сами браузерные стенды), а что она ОДНА и что через неё нельзя
     менять карту. */
  const глобали = [...html.matchAll(/window\.(__[A-Za-zА-Яа-я_$][\w$А-Яа-я]*)/g)]
                    .map(m => m[1]);
  const чужие = [...new Set(глобали)].filter(и => и !== "__проба");
  must(чужие.length === 0, `в поставке снова завелись двери: ${чужие.join(", ")}`);
  must(глобали.includes("__проба"), "двери для стендов нет вовсе");
  /* Дверь есть и в ЧИТАЕМОЙ, и в поставке: браузерная проверка должна
     смотреть на тот файл, который отдают людям. */
  must(/Object\.freeze\(\{/.test(html), "дверь не заморожена — через неё можно писать");
  /* Читалки, а не сохранённые значения: в тексте двери стоят get, а не
     присваивания состоянию. */
  must(/get zoom\(\)/.test(html) && /get trail\(\)/.test(html),
       "дверь отдаёт копии вместо читалок — значит может отстать от состояния");
  return `одна дверь, ${[...new Set(глобали)].length} имя в window`;
});

check("стиль", "переменные стиля объявлены, а не выдуманы", () => {
  /* Неизвестная var() в CSS не «подставляет ничего» — она делает ВСЁ
     объявление недействительным: фон уходит в прозрачный, рамка — в цвет
     текста. Ошибка не видна ни в сборке, ни в стендах на состояние, а на
     экране орган исчезает. Так и вышло с ночным режимом: var(--spec-M),
     переменной с таким именем нет вовсе, и нажатый значок пропадал —
     как раз в красном режиме, где его и ищут.

     Проверка общая: всякая var(--имя), у которой НЕТ запасного значения,
     обязана быть где-то объявлена. С запасом (var(--dock-h, 56px)) —
     законно: такие ставятся из кода. */
  /* Комментарии выбрасываются ДО разбора: в читаемой сборке они остаются,
     и упоминание переменной в объяснении («прежде здесь стоял
     var(--spec-M)») стенд принимал за живое обращение. Проверка молчала
     только потому, что гоняли её на поставке, где комментариев нет. */
  const css = html.slice(html.indexOf("<style"), html.indexOf("</style>"))
                  .replace(/\/\*[\s\S]*?\*\//g, " ");
  const объявлены = new Set([...css.matchAll(/(--[A-Za-z0-9-]+)\s*:/g)].map(m => m[1]));
  const безЗапаса = new Set([...css.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*\)/g)].map(m => m[1]));
  const сЗапасом  = new Set([...css.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*,/g)].map(m => m[1]));
  const потеряны = [...безЗапаса].filter(и => !объявлены.has(и));
  must(потеряны.length === 0, `переменные без объявления: ${потеряны.join(", ")}`);
  /* живость: проверка что-то видит вообще */
  must(объявлены.size >= 6 && безЗапаса.size >= 6,
       `нечего проверять: объявлено ${объявлены.size}, использовано ${безЗапаса.size}`);
  return `${объявлены.size} объявлено, ${безЗапаса.size} без запаса, ${сЗапасом.size} с запасом`;
});

check("trSel", "кому вести след — выбирают поимённо", () => {
  /* Прежде выключатель был один: включил след — повело сразу все тела,
     какие показаны, и карта превращалась в лапшу. Теперь тела названы, а
     слои к следу отношения не имеют: видимость тела и существование его
     пути — разные вещи.

     Проверяется проводка: выбор тела снимает «след выбранного» (два
     разных ответа на один вопрос держать нельзя), выбранный объект
     запоминается тем, что человек тронул, и след ведётся ровно у
     названных. */
  for (const id of ["trSun","trMoon","trMercury","trVenus","trMars",
                    "trJupiter","trSaturn","trUranus","trNeptune"]) checked.add(id);
  const н = () => P.state.display.trail;
  /* Начинаем с чистого набора: тела мог включить кто-то из предыдущих
     проверок, и тогда «чужих следов нет» доказывалось бы на удачу. */
  for (const т of Object.keys(P.state.display.trail.bodies)) P.setTrailBody(т, false);
  P.setTrailSelected(true);
  must(н().selected === true, "режим «след выбранного» не встал");
  must(els["trSel"].getAttribute("aria-pressed") === "true", "кнопка не показывает режим");
  must(els["trSun"].disabled === true, "в режиме выбранного список тел остался живым");
  /* тронули тело на карте — след поехал за ним */
  P.state.display.trail.selectedId = null;
  /* Тронутое запоминается. Берём НАСТОЯЩИЕ цели кадра: карточка
     показывается только тому, о ком есть что сказать, и выдуманный
     огрызок она законно отвергает. */
  P.opt.pl = true; P.opt.moon = true; P.opt.sun = true; P.opt.cl = true; P.syncT();
  P.cam.dome = false; P.cam.date = new Date(Date.UTC(2026, 6, 29, 21, 6));
  P.rebuildFrame(); P.draw();
  const ТЕЛА = ["sun","moon","mercury","venus","mars","jupiter","saturn","uranus","neptune"];
  const цели = ТЕЛА.map(id => ({ kind: "тело", entityId: id, name: id }));
  must(цели.length >= 2, `тел всего ${цели.length} — трогать нечего`);
  P.showInfoCard(цели[0], 10, 10);
  must(н().selectedId === цели[0].entityId,
       `после касания выбран «${н().selectedId}», ждали «${цели[0].entityId}»`);
  P.showInfoCard(цели[1], 10, 10);
  must(н().selectedId === цели[1].entityId, "выбор не переехал на другое тело");
  /* СТАРАЯ ИСТОРИЯ НЕ ОСТАЁТСЯ. Тронул одно тело, накопил дорожку,
     тронул другое — точек первого быть не должно. Смесь двух дорожек
     читается как одна траектория, и это хуже отсутствия следа: она врёт
     про движение. Через панель чистка была всегда, через касание — нет;
     теперь у обоих путей один хозяин. */
  P.opt.trail = true; P.syncT();
  P.setTrailSelected(true);
  const копить = (id, сколько) => {
    P.showInfoCard(цели.find(ц => ц.entityId === id), 10, 10);
    for (let i = 0; i < сколько; i++){
      P.cam.date = new Date(+P.cam.date + 3600000);
      P.state.time.instant = P.cam.date;
      P.rebuildFrame(); P.draw();
    }
    return P.trailSnapshot();
  };
  const луна = копить("moon", 6);
  must(луна.length >= 2 && луна.every(т => т.entityId === "moon"),
       `история Луны: ${луна.length} точек, тела ${[...new Set(луна.map(т=>т.entityId))].join(",")}`);
  const марс = копить("mars", 6);
  must(марс.every(т => т.entityId === "mars"),
       `после касания Марса осталась чужая история: ${[...new Set(марс.map(т=>т.entityId))].join(", ")}`);
  const венера = копить("venus", 6);
  must(венера.every(т => т.entityId === "venus"),
       `после касания Венеры осталась чужая история: ${[...new Set(венера.map(т=>т.entityId))].join(", ")}`);
  /* И тот же договор у пути через панель — семантика одна на оба. */
  P.setTrailSelected(false); P.setTrailBody("moon", true);
  for (let i = 0; i < 4; i++){
    P.cam.date = new Date(+P.cam.date + 3600000);
    P.state.time.instant = P.cam.date; P.rebuildFrame(); P.draw();
  }
  must(P.trailSnapshot().every(т => т.entityId === "moon"),
       "выбор через панель оставил чужую историю");
  P.setTrailBody("moon", false); P.setTrailSelected(true);
  P.opt.trail = false; P.syncT();
  /* И след идёт ровно за выбранным: назвали Луну — ведётся Луна и никто
     больше, даже если на небе есть и Солнце, и планеты. */
  P.state.display.trail.selectedId = "moon";
  P.opt.trail = true; P.syncT();
  P.rebuildFrame(); P.draw();
  const проба = P.deriveSolarSystemTrailSamples(P.кадр(), P.кадр().scene, P.state.display);
  must(проба.every(т => т.entityId === "moon"),
       `за выбранной Луной пошли чужие следы: ${проба.map(т=>т.entityId).join(", ")}`);
  P.opt.trail = false; P.syncT();
  /* назвали тело руками — режим выбранного снялся сам */
  fire("trVenus", "click");
  must(н().selected === false, "выбор тела не снял режим «след выбранного»");
  must(н().bodies.venus === true, "Венера не включилась");
  must(els["trVenus"].getAttribute("aria-pressed") === "true", "кнопка Венеры не нажата");
  must(Object.entries(н().bodies).filter(([, вкл]) => вкл).map(([и]) => и).join() === "venus",
       `вместе с Венерой включились чужие тела: ${Object.entries(н().bodies)
         .filter(([, вкл]) => вкл).map(([и]) => и).join(", ")}`);
  fire("trVenus", "click");
  must(н().bodies.venus === false, "Венера не выключилась");
  P.setTrailSelected(true);
  fire("resetLayers", "click");
  return "тела названы поимённо, выбранный запоминается касанием";
});
