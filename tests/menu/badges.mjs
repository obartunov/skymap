/* Значки правого столбика: луч рефракции, язык, глобус Земли,
   ночной режим.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, attrs, lightOpts, setLight, flushTimers } from './lib/fake-dom.mjs';
import { P, вид, checked, fire, check, must } from './lib/harness.mjs';
check("refrTop", "изогнутый луч или прямой — переключатель показа", () => {
  /* Это переключатель ПОКАЗА, а не атмосферы. Атмосфера у Земли есть
     всегда (observer.air) и человеку не подчиняется: вместе с изгибом
     лучей исчезла бы заря. А рисовать изгиб или показывать истинное
     место — выбор, и он не смеет трогать ни небо, ни события.

     Слов на кнопке больше нет: она рисует луч от звезды к глазу —
     изогнутый или прямой. Концы у обоих одни и те же, меняется только
     путь, и проверяем мы именно его. Слово осталось названием
     состояния — для голосового доступа и подсказки. */
  const было = P.state.display.refraction;
  P.setRefraction(true);
  must(P.state.display.refraction === true, "показ видимого не включился");
  const изогнутый = els["refrRay"].getAttribute("d") || "";
  must(изогнутый.includes("C") && изогнутый.startsWith("M19 6"),
       `луч не изогнут: «${изогнутый}»`);
  /* Стрелка, а не отрезок: у обоих состояний острие в конце пути. */
  must((изогнутый.match(/M5 18l/g) || []).length === 2,
       `у изогнутого луча нет острия: «${изогнутый}»`);
  /* Слова — про карту, а не про природу: свет идёт через воздух всегда,
     выбор в том, учитываем ли его мы. */
  must(/Воздух учтён/i.test(els["refrTop"].title), `подсказка «${els["refrTop"].title}»`);
  fire("refrTop", "click");
  must(P.state.display.refraction === false, "нажатие не переключило на геометрию");
  const прямой = els["refrRay"].getAttribute("d") || "";
  /* Кривой Безье в записи не осталось, а сам луч — один отрезок от
     звезды к глазу; всё, что после него, это острие стрелки. */
  must(!прямой.includes("C") && прямой.startsWith("M19 6L5 18"),
       `луч не выпрямился: «${прямой}»`);
  must(/Воздух не учтён/i.test(els["refrTop"].title), `подсказка «${els["refrTop"].title}»`);
  /* Атмосферу переключатель НЕ трогает: она свойство места. */
  must(P.state.observer.air === true, "переключатель отнял у Земли атмосферу");
  fire("refrTop", "click");
  must(P.state.display.refraction === true, "второе нажатие не вернуло вид");
  P.setRefraction(было);
  /* Долгое нажатие рассказывает, что значит знак, и НЕ переключает
     показ: иначе объяснение отменяло бы то, что объясняет. На телефоне
     это единственный способ спросить — title живёт на наведении. */
  const былоДо = P.state.display.refraction;
  const сказано = () => (document.getElementById("note").textContent || "");
  document.getElementById("note").textContent = "";
  fire("refrTop", "pointerdown");
  flushTimers();
  must(/Воздух (не )?учт[её]н/i.test(сказано()) && /сравнить/i.test(сказано()),
       `долгое нажатие сказало «${сказано()}»`);
  fire("refrTop", "pointerup");
  fire("refrTop", "click");                       // хвостовой click от жеста
  must(P.state.display.refraction === былоДо,
       "долгое нажатие переключило показ — объяснение отменило само себя");
  /* А короткое по-прежнему переключает. */
  fire("refrTop", "pointerdown"); fire("refrTop", "pointerup"); fire("refrTop", "click");
  must(P.state.display.refraction !== былоДо, "короткое нажатие перестало переключать");
  fire("refrTop", "click");
  return "луч гнётся и выпрямляется, долгое нажатие объясняет и не переключает";
});

check("langTop", "язык переключается с экрана, а не из меню", () => {
  /* Язык переключают не от нужды, а чтобы показать карту кому-то рядом,
     поэтому кнопка живёт на экране. Здесь проверяется не перевод (он в
     стенде i18n), а именно ПРОВОДКА: нажатие меняет язык туда и обратно,
     кнопка показывает нынешний ярче другого, и своего состояния у неё
     нет — показания берутся из state.ui.lang. */
  checked.add("langRu"); checked.add("langEn");
  /* Три положения выбора освещения теперь тоже названы: у них появились
     имена, потому что переводятся они по имени, как и вся панель. */
  checked.add("lightNight"); checked.add("lightReal"); checked.add("lightRed");
  checked.add("labPlace"); checked.add("capEvents"); checked.add("capLayers");
  checked.add("labMag"); checked.add("labBuild"); checked.add("capExtra");
  checked.add("labLbl"); checked.add("labFov"); checked.add("labDim");
  const был = P.state.ui.lang;
  const ярко = (id) => els[id].classList.contains("now");
  P.setLang("ru");
  must(ярко("langRu") && !ярко("langEn"), "при русском ярче не RU");
  fire("langTop", "click");
  must(P.state.ui.lang === "en", `нажатие дало язык ${P.state.ui.lang}`);
  must(ярко("langEn") && !ярко("langRu"), "при английском ярче не EN");
  fire("langTop", "click");
  must(P.state.ui.lang === "ru", `второе нажатие дало язык ${P.state.ui.lang}`);
  /* Показания идут ЗА хозяином: язык, поставленный не кнопкой, кнопка
     обязана показать. */
  P.setLang("en");
  must(ярко("langEn") && !ярко("langRu"), "кнопка не заметила смену языка мимо себя");
  /* И САМА ПАНЕЛЬ. Прежде её надписи лежали в разметке русским текстом
     мимо tr(), и английский выходил наполовину — а наполовину
     переведённый хуже непереведённого: непонятно, где кончается перевод
     и начинается недоделка. */
  P.setLang("en");
  for (const [имя, было] of [["capLayers", "Что показывать"], ["tStars", "Звёзды"],
                             ["tMw", "Млечный Путь"], ["labMag", "Звёзды до"],
                             ["lightRed", "Ночной режим"], ["earthApply", "Смотреть отсюда"]]){
    must(els[имя].textContent !== было && /^[\x20-\x7E’]+$/.test(els[имя].textContent),
         `${имя}: по-английски «${els[имя].textContent}»`);
  }
  must(els["placeq"].placeholder && !/[А-Яа-я]/.test(els["placeq"].placeholder),
       `подсказка поиска места осталась русской: «${els["placeq"].placeholder}»`);
  must(!/[А-Яа-я]/.test(attrs["fsTop"]?.["aria-label"] || ""),
       `звание полного экрана осталось русским: «${attrs["fsTop"]?.["aria-label"]}»`);
  P.setLang("ru");
  must(els["capLayers"].textContent === "Что показывать",
       `по-русски «${els["capLayers"].textContent}»`);
  P.setLang(был);
  return "нажатие меняет язык туда и обратно, панель переводится, показания идут за хозяином";
});

check("earthPick", "глобус открывает Землю, а Земля не трогает наблюдателя", () => {
  /* Три органа Земли — вход, «Отмена» и «Смотреть отсюда». Здесь
     проверяется именно проводка в панели: что вход открывает второй
     взгляд, что отмена возвращает всё как было, а перенос переставляет
     наблюдателя прежним хозяином. Сама геометрия карты и терминатор —
     в стенде earth. */
  checked.add("earthCancel"); checked.add("earthApply");
  const былаШирота = P.cam.lat, былаДолгота = P.cam.longitudeEastDeg;
  fire("earthPick", "click");
  must(els["earth"].hidden === false, "холст Земли не показался");
  must(els["earthbar"].hidden === false, "органы Земли не показались");
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "открытие Земли уже сдвинуло наблюдателя");
  must(/\d/.test(els["earthcoords"].textContent), "координаты не показаны");
  fire("earthCancel", "click");
  must(els["earth"].hidden === true && els["earthbar"].hidden === true,
       "после отмены Земля осталась на экране");
  must(P.cam.lat === былаШирота && P.cam.longitudeEastDeg === былаДолгота,
       "отмена изменила наблюдателя");
  /* Список известных мест не тронут: город остаётся быстрым выбором. */
  must(/id="placeq"/.test(html), "строка поиска места пропала");

  /* ИМЯ ИДЁТ ВМЕСТЕ С КООРДИНАТАМИ. Прежде строка имени молчала: стояла
     «Москва», человек тыкал пальцем в Гренландию — координаты менялись,
     а имя оставалось московским, и карта уверяла, что показывает Москву.
     Проверяем обе половины правила: у безымянной точки строка пустеет, у
     известного места пишется его имя. */
  els["placeq"].value = "Москва";
  fire("earthPick", "click");
  P.земляСтавь(71.5, -42.0);                          // середина Гренландии
  fire("earthApply", "click");
  must(els["placeq"].value === "",
       `после безымянной точки в строке осталось «${els["placeq"].value}»`);
  must(Math.abs(P.cam.lat - 71.5) < 1e-6, "координаты не переставились");

  els["placeq"].value = "Москва";
  fire("earthPick", "click");
  P.земляСтавь(43.7364, 42.6675, ["КГО", "CMO", 43.7364, 42.6675, "earth"]);
  fire("earthApply", "click");
  must(els["placeq"].value === "КГО",
       `у известного места в строке «${els["placeq"].value}», а не его имя`);
  P.cam.lat = былаШирота; P.cam.longitudeEastDeg = былаДолгота; els["placeq"].value = "";
  return "вход, отмена и перенос на месте; имя идёт вместе с координатами";
});

check("nightTop", "ночной режим — значком, и он не спорит с панелью", () => {
  /* Значок в правом столбике и строка выбора в панели — два органа
     ОДНОГО состояния. Хозяин один, setLight; значок только зовёт его и
     показывает, что вышло. Проверяется и возврат: он обязан вернуть тот
     вид неба, который стоял ДО красного, а не «всегда ночь» вслепую —
     иначе у смотрящего «как видно» карта после красного молча меняла бы
     режим. */
  const свет = m => lightOpts.find(o => o.dataset.light === m);
  const нажатость = () => els["nightTop"].getAttribute("aria-pressed");
  setLight("night");
  must(нажатость() === "false", "значок горит, а красного режима нет");
  fire("nightTop", "click");
  must(P.night() === true, "значок не включил красный режим");
  /* Нажатый значок обязан быть ВИДЕН: заливка берётся из объявленной
     переменной, а не из выдуманной. */
  must(/#nightTop\[aria-pressed=true\]\{[^}]*background:var\(--ink\)/.test(html.replace(/\s+/g,"")),
       "у нажатого значка ночного режима нет заливки объявленным цветом");
  must(нажатость() === "true", "значок не показывает, что включён");
  must(свет("red").getAttribute("aria-pressed") === "true",
       "панель не знает, что включён красный — органы разошлись");
  must(els["lightNow"].textContent === "Ночной режим",
       `в панели написано «${els["lightNow"].textContent}»`);
  fire("nightTop", "click");
  must(P.night() === false, "значок не выключил красный режим");
  must(нажатость() === "false", "значок остался нажатым");
  must(свет("night").getAttribute("aria-pressed") === "true", "не вернулись во «всегда ночь»");
  /* А теперь из «как видно»: возврат обязан привести обратно туда же. */
  setLight("real");
  must(P.opt.day === true, "живость: «как видно» не встало");
  fire("nightTop", "click");
  must(P.night() === true && P.opt.day === false, "красный не встал поверх «как видно»");
  fire("nightTop", "click");
  must(P.opt.day === true && свет("real").getAttribute("aria-pressed") === "true",
       "после красного вернулись не в «как видно», а куда-то ещё");
  /* И обратный путь: выбор в панели тоже двигает значок. */
  setLight("red");
  must(нажатость() === "true", "панель включила красный, а значок не заметил");
  setLight("night");
  must(нажатость() === "false", "панель выключила красный, а значок остался нажат");
  return "одно состояние на два органа, возврат — в прежний вид неба";
});
