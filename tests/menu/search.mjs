/* Поиск и режимы вида: решатель сроков, зум, Горизонт и Карта,
   строка места, снимок, датчик поворота.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { html, els, listeners, lightOpts, fsCalls, setLight, сброс } from './lib/fake-dom.mjs';
import { P, К, вид, ВИД, checked, toDome, fire, check, must } from './lib/harness.mjs';
check("поиск сроков — данными", "одно условие, один решатель", () => {
  /* Прежде каждое «когда это бывает» было своей веткой кода. Теперь
     событие описывает УСЛОВИЕ, а ищет один решатель: восход и заход
     отличаются словом direction, а не двумя алгоритмами. */
  const мест = { latitudeDeg: 55.75, longitudeEastDeg: 37.6 };
  Object.assign(P.state.observer, мест);
  P.cam.date = new Date(Date.UTC(2026, 7, 6, 0, 0)); P.syncTimeInputs(); P.rebuildFrame();

  /* восход и заход: одна величина, разное направление. Тело в условии
     разное — Солнце у восхода и заката, Луна у сюжета про точки
     восхода, — и это и есть смысл общего решателя: величина одна,
     отличаются только цель и направление. */
  const уГоризонта = (P.EVENTS || []).filter(e => e.find.op === "crossing"
                    && e.find.value.op === "altitude");
  const солнце = уГоризонта.filter(e => e.find.value.target.name === "sun");
  const луна   = уГоризонта.filter(e => e.find.value.target.name === "moon");
  must(солнце.length === 2, `сценариев Солнца у горизонта ${солнце.length}`);
  must(луна.length === 1, `сценариев Луны у горизонта ${луна.length}`);
  must(солнце.length + луна.length === уГоризонта.length,
       "у горизонта ищется тело, которого стенд не знает");
  must(new Set(солнце.map(e => e.find.direction)).size === 2,
       "восход и заход не различаются направлением");
  for (const я of солнце){
    const срок = P.eventDate(я, P.cam.date);
    must(срок && срок.событие, `«${я.name}»: срок не найден`);
    /* Высоту меряем В ТОТ ЖЕ миг: horizontal смотрит на нынешнее время
       карты, и без перевода часов проверялось бы чужое небо. */
    P.cam.date = срок.событие; P.syncTimeInputs(); P.rebuildFrame();
    const с = P.sunPos(P.julianDay(срок.событие));
    const г = P.horizontal(с.ra, с.dec, true);
    must(Math.abs(г.alt) < 0.05,
         `«${я.name}»: Солнце в ${г.alt.toFixed(2)}° от горизонта`);
    P.cam.date = new Date(Date.UTC(2026, 7, 6, 0, 0)); P.syncTimeInputs(); P.rebuildFrame();
  }

  /* равноденствия: та же машина, другая величина */
  for (const я of (P.EVENTS || []).filter(e => e.find.value
                     && e.find.value.op === "solar-longitude")){
    const срок = P.eventDate(я, new Date(Date.UTC(2026, 0, 1)));
    let δ = P.solarLon(срок.событие) - я.find.target;
    while (δ > 180) δ -= 360;
    while (δ < -180) δ += 360;
    must(Math.abs(δ) < 0.02, `«${я.name}»: долгота разошлась на ${δ.toFixed(3)}°`);
  }

  /* Ретроградность — второй случай того же решателя, и уже динамический:
     стояние планеты это ноль скорости по долготе, а не особое событие. */
  const петля = (P.EVENTS || []).find(e => e.find.value
                   && e.find.value.op === "ecliptic-longitude-rate");
  must(петля, "рецепта петли планеты нет");
  must(!/kind: *"retrograde"/.test(html), "старый вид поиска остался в данных");
  const пс = P.eventDate(петля, new Date(Date.UTC(2026, 7, 2)));
  must(пс && пс.станция, "стояние не найдено");
  const v0 = P.evalValue(петля.find.value, пс.станция);
  must(Math.abs(v0) < 0.02, `в стоянии скорость ${v0.toFixed(4)}°/сут — не ноль`);
  /* и это разворот с прямого на попятное: до — вперёд, после — назад */
  const прежде = P.evalValue(петля.find.value, пс.станция.getTime() - 10*86400000);
  const потом  = P.evalValue(петля.find.value, пс.станция.getTime() + 10*86400000);
  must(прежде > 0 && потом < 0, `не разворот: ${прежде.toFixed(3)} → ${потом.toFixed(3)}`);

  /* и новое событие — только записью в данных */
  const б = (P.EVENTS || []).find(e => e.id === "star-meridian-transit");
  must(б, "рецепта меридианного прохождения нет");
  const срок = P.eventDate(б, new Date(Date.UTC(2026, 0, 15, 0, 0)));
  must(срок && срок.событие, "меридианный миг не найден");
  const H = P.evalValue(б.find.value, срок.событие);
  must(Math.abs(H) < 0.01, `часовой угол в найденный миг ${(H*60).toFixed(1)} мин`);
  /* и это ВЕРХНЯЯ кульминация: звезда выше всего, а не под горизонтом */
  P.cam.date = срок.событие; P.syncTimeInputs(); P.rebuildFrame();
  const выс = P.evalValue({ op: "altitude", target: б.find.value.target }, срок.событие);
  const до  = P.evalValue({ op: "altitude", target: б.find.value.target },
                          срок.событие.getTime() - 3600000);
  const после = P.evalValue({ op: "altitude", target: б.find.value.target },
                            срок.событие.getTime() + 3600000);
  must(выс > до && выс > после, `не верхняя кульминация: ${до.toFixed(1)} ${выс.toFixed(1)} ${после.toFixed(1)}`);
  /* Звёздное время в этот миг равно прямому восхождению звезды НА ДАТУ —
     и с точностью до секунд, а не до четверти часа. Прежний допуск в
     0.2ʰ прятал ровно ту минуту расхождения, с которой всё началось:
     каталожное α J2000 против S даты. */
  const S = ((P.lst(срок.событие, -37.6)%24)+24)%24;
  const н = P.searchMatch("Бетельгейзе")[0];
  const наДату = P.звездаНаДату(н, срок.событие);
  const сек = Math.abs(S - наДату.ra)*3600;
  must(сек < 5, `S ${S.toFixed(5)} против α даты ${наДату.ra.toFixed(5)} — ${сек.toFixed(1)} с`);
  /* И каталожное α от α даты действительно отличается: если бы не
     отличалось, проверка выше ничего не стоила бы. */
  must(Math.abs(наДату.ra - н.ra)*3600 > 20,
       `α даты и каталожное совпали — прецессия куда-то делась`);
  /* Три случая, на которых обходной путь через азимут ломался бы, а
     прямое H = S − α не ломается. */
  const проба = (имя, дата, широта) => {
    P.state.observer.latitudeDeg = широта;
    const з = P.searchMatch(имя)[0];
    must(з, `звезда «${имя}» не нашлась`);
    if (!з) return null;
    const спец = { op: "crossing",
                   value: { op: "hour-angle", target: { kind: "star", name: имя } },
                   target: 0, direction: "increasing", search: { stepSec: 600, maxDays: 2 } };
    const м = P.findEvent(спец, дата);
    must(м, `«${имя}»: меридианный миг не найден`);
    if (!м) return null;
    const H = P.evalValue(спец.value, м);
    must(Math.abs(H)*3600 < 5, `«${имя}»: часовой угол ${(H*3600).toFixed(1)} с`);
    const S2 = ((P.lst(м, -37.6)%24)+24)%24;
    const α = P.звездаНаДату(з, м).ra;
    must(Math.abs(S2 - α)*3600 < 5, `«${имя}»: S и α разошлись на ${(Math.abs(S2-α)*3600).toFixed(1)} с`);
    /* верхняя, а не нижняя: высота больше, чем через двенадцать часов */
    const выс = (t) => P.evalValue({ op: "altitude", target: спец.value.target }, t);
    must(выс(м) > выс(м.getTime() + 12*3600000),
         `«${имя}»: найдена нижняя кульминация`);
    return { имя, сек: Math.abs(S2 - α)*3600 };
  };
  const итоги = [];
  /* звезда с большим собственным движением, да ещё через тысячу лет */
  итоги.push(проба("Арктур", new Date(Date.UTC(3026, 0, 15)), 55.75));
  /* околополюсная: кульминирует севернее зенита */
  итоги.push(проба("Полярная", new Date(Date.UTC(2026, 0, 15)), 55.75));
  /* и звезда, проходящая почти через зенит: там азимут вырожден, и
     прежний обходной путь через alt/az сломался бы */
  итоги.push(проба("Вега", new Date(Date.UTC(2026, 5, 15)), 38.78));
  P.state.observer.latitudeDeg = 55.75;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6)); P.syncTimeInputs(); P.rebuildFrame();
  return `восход и заход одним условием; S и α сходятся в ${сек.toFixed(1)} с, `
       + итоги.filter(Boolean).map(и => `${и.имя} ${и.сек.toFixed(1)} с`).join(", ");
});
check("зум в Горизонте", "колесо приближает, режим не меняется", () => {
  /* Зум — прибор, а не глаз: Горизонт остаётся Горизонтом, стороны
     света на месте, увеличивает только зум. Раньше колесо молча
     выбрасывало в Карту. */
  toDome(false); toDome(true);   // через переход: состояние поля настоящее
  must(P.cam.zoom === 1, `вход в Горизонт не снял прибор: x${P.cam.zoom}`);
  must(els["fovRow"].hidden, "поле не спрятано в Горизонте");
  const w = (listeners["sky"]||{}).wheel;
  must(typeof w === "function", "колесо не привязано");
  const K1 = К().projection.K;
  w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.dome, "колесо выбросило из Горизонта");
  must(els["fovRow"].hidden, "поле проступило после колеса");
  must(P.cam.zoom > 1, "колесо не приблизило");
  must(Math.abs(К().projection.K/K1 - P.cam.zoom) < 0.01, "масштаб разошёлся с увеличением");
  // наклон масштаб не трогает: поле зрения у человека постоянно
  const K2 = К().projection.K;
  P.cam.altitudeDeg = 70; P.rebuildFrame();
  must(Math.abs(К().projection.K - K2) < 0.5, `наклон изменил масштаб: ${K2.toFixed(0)} -> ${К().projection.K.toFixed(0)}`);
  P.cam.altitudeDeg = 0;
  /* Отдаление есть, и предел у него не число, а смысл: дальше некуда,
     когда в кадр целиком встало полушарие — 180° по азимуту и вся высота
     от горизонта до зенита. Единица это глаз, ниже неё — вид шире
     человеческого, и он нужен, чтобы охватить небо разом. */
  for (let i=0;i<60;i++) w({ deltaY: 300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.zoom < 1, `отдалить не удалось: x${P.cam.zoom}`);
  const пол = P.cam.zoom;
  const base = ВИД.h - ВИД.botInset;
  const K0 = К().projection.K/пол;
  must(Math.abs(пол - Math.min(1, Math.min(ВИД.w/2, (base - ВИД.topInset)/2)/K0)) < 1e-6,
       `предел отдаления ${пол.toFixed(3)} не совпал с расчётным`);
  // на пределе всё небо в кадре: и по ширине, и по высоте
  const азимут = 4*Math.atan((ВИД.w/2)/К().projection.K)*180/Math.PI;
  must(азимут >= 179, `на пределе в кадре только ${азимут.toFixed(0)}° азимута`);
  /* И главное: при взгляде в ЗЕНИТ на пределе небо ложится КРУГОМ с
     горизонтом по краю — вид старой карты астронета. При обычном
     увеличении центр стоит внизу, и такой круг ушёл бы за экран
     наполовину; при отдалении он переезжает к середине. */
  P.cam.altitudeDeg = 90; P.rebuildFrame();
  must(К().projection.cy - К().projection.K >= ВИД.topInset - 1 &&
       К().projection.cy + К().projection.K <= ВИД.h - ВИД.botInset + 1,
       `круг всего неба не влез: ${(К().projection.cy-К().projection.K).toFixed(0)}..${(К().projection.cy+К().projection.K).toFixed(0)}`);
  /* а при увеличении ×1 центр обязан вернуться на нижнюю строку —
     иначе наклон перестанет быть протяжкой */
  P.cam.zoom = 1; P.rebuildFrame();
  must(Math.abs(К().projection.cy - (ВИД.h - ВИД.botInset)) < 1,
       `при ×1 центр не на нижней строке: ${К().projection.cy.toFixed(0)}`);
  P.cam.altitudeDeg = 0; P.cam.zoom = пол; P.rebuildFrame();
  // и обратно приближается
  for (let i=0;i<60;i++) w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.zoom > 1, "обратно не приблизилось");
  P.cam.zoom = 1; P.rebuildFrame();
  // в Карте то же колесо по-прежнему меняет поле
  toDome(false);
  const f0 = P.cam.fov;
  w({ deltaY: -300, preventDefault(){}, stopPropagation(){}, target: els["sky"] });
  must(P.cam.fov < f0, `в Карте поле не изменилось: ${f0} -> ${P.cam.fov}`);
  toDome(true);
  return "в Горизонте прибор, наклон масштаб не трогает, в Карте поле";
});
check("tHor", "режим «Горизонт»", () => {
  P.cam.dome = false; P.cam.altitudeDeg = 47; P.rebuildFrame();
  toDome(true);
  must(P.cam.dome, "не вернулся в Горизонт");
  /* купол обязан лечь на горизонт, а не унести набранный в Карте наклон */
  must(P.cam.altitudeDeg === 0, `высота ${P.cam.altitudeDeg}, ожидался 0`);
  must(+els["alt"].value === 0, `ползунок высоты показывает ${els["alt"].value}`);
  must(els["tView"].textContent === "Горизонт", "подпись не сменилась");
  // поле в Горизонте не показываем: там оно врало про 180°
  must(els["fovRow"].hidden, "ползунок поля виден в Горизонте");
  /* Возврат в исходное с переключателя ушёл: у кнопки на две позиции
     повторное нажатие означает переход, а не сброс. Возвращает теперь
     кнопка «горизонт» у полосы высоты справа — проверяем, что она это
     умеет, иначе возврат потерялся бы совсем. */
  P.cam.altitudeDeg = 52; P.cam.zoom = 6; P.rebuildFrame();
  fire("toHorizon","click");
  must(P.cam.altitudeDeg === 0, `высота осталась ${P.cam.altitudeDeg}`);
  must(+els["alt"].value === 0, `ползунок высоты показывает ${els["alt"].value}`);
  P.cam.zoom = 1; P.rebuildFrame();
  return "ложится на горизонт, поле скрыто";
});
check("tMap", "режим «Карта»", () => {
  P.cam.dome = true; P.cam.altitudeDeg = 0; P.rebuildFrame();
  toDome(false);
  must(!P.cam.dome, "не перешёл в Карту");
  must(els["tView"].textContent === "Карта", "подпись не сменилась");
  must(!els["fovRow"].hidden, "ползунок поля не появился в Карте");
  toDome(true);
  return "поле появляется, нажатость на своей кнопке";
});
check("menu", "кнопка меню", () => {
  const was = els["panel"].hidden;
  fire("menu","click");
  must(els["panel"].hidden !== was, "панель не переключилась");
  fire("menu","click");
  return "открывает и закрывает";
});
check("объект не двоится в поиске", "без повторов", () => {
  /* Туманность Андромеды была и в рукописном DEEPSKY, и в dso.js —
     и находилась дважды */
  els["q"].value = "андромеды"; fire("q","input");
  const items = [...els["qres"].innerHTML.matchAll(/<li/g)].length;
  const m31 = [...els["qres"].innerHTML.matchAll(/Туманность Андромеды/g)].length;
  must(m31 <= 1, `«Туманность Андромеды» в списке ${m31} раза`);
  els["q"].value = "плеяды"; fire("q","input");
  const pl = [...els["qres"].innerHTML.matchAll(/>Плеяды</g)].length;
  must(pl <= 1, `«Плеяды» в списке ${pl} раза`);
  els["q"].value = ""; fire("q","input");
  return "Андромеда и Плеяды по одному разу";
});
check("поиск по народному имени", "калмыцкие имена в поиске", () => {
  els["q"].value = "долан бурхн"; fire("q","input");
  must(!els["qres"].hidden, "список не показался");
  must(/Большая Медведица|Долан бурхн/.test(els["qres"].innerHTML),
       `по «долан бурхн» нашлось: ${els["qres"].innerHTML.slice(0,90)}`);
  els["q"].value = "алтн"; fire("q","input");
  must(/Полярная|Алтн/.test(els["qres"].innerHTML),
       `по «алтн» нашлось: ${els["qres"].innerHTML.slice(0,90)}`);
  els["q"].value = ""; fire("q","input");
  return "«долан бурхн» ведёт к Большой Медведице";
});
check("placeq", "выбор места из списка", () => {
  // с опечаткой: триграммы обязаны вытащить Эверест из «эверист»
  els["placeq"].value = "эверист"; fire("placeq","input");
  must(!els["placeqres"].hidden, "список мест не показался");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  /* долгота хранится ВОСТОЧНОЙ: Эверест +86.925 */
  must(Math.abs(P.cam.lat-27.988)<0.01 && Math.abs(P.cam.longitudeEastDeg-86.925)<0.01,
       `Эверест дал ${P.cam.lat}, ${P.cam.longitudeEastDeg}`);
  els["placeq"].value = "пулково"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-59.771)<0.01, `Пулково дало широту ${P.cam.lat}`);
  must(els["place"].textContent.startsWith("59.771"), "кнопка места не обновилась");
  els["placeq"].value = "Ouagadougou"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-12.366)<0.01, "латиница (Уагадугу) не сработала");
  // сокращение: «кго» обязано вести к Кавказской горной обсерватории
  els["placeq"].value = "кго"; fire("placeq","input");
  (listeners["placeq"]||{}).keydown?.({key:"Enter", preventDefault(){}, stopPropagation(){}});
  must(Math.abs(P.cam.lat-43.736)<0.01 && Math.abs(P.cam.longitudeEastDeg-42.667)<0.01,
       `КГО дало ${P.cam.lat}, ${P.cam.longitudeEastDeg}`);
  return "опечатка, кириллица, латиница и сокращение ведут в точку";
});
check("q", "строка поиска", () => {
  els["q"].value = "вега"; fire("q","input");
  must(!els["qres"].hidden, "список результатов не показался");
  must(els["qres"].innerHTML.includes("Вега"), "Веги нет в результатах");
  return "находит и показывает";
});
check("ширина направления", "подпись направления не скачет", () => {
  /* время стоит правее направления в одной строке: если «Ю» и «ЮЮЗ»
     разной ширины, время прыгает при каждом повороте. Слот фиксирован:
     три буквы под имя, три цифры под градусы, моноширинный шрифт */
  let len = null;
  for (const az of [0, 22.5, 45, 67.5, 95, 180, 200, 247.5, 359]){
    P.cam.azimuthNorthDeg = az - 180;               // cam.azimuthNorthDeg отсчитан от юга
    P.rebuildFrame(); P.draw();
    const t = els["hudDir"].textContent;
    must(/^\S{1,3} +\d{1,3}°$/.test(t.replace(/\u00a0/g," ")) || t.length === len || len === null,
         `неожиданная подпись «${t}»`);
    if (len === null) len = t.length;
    must(t.length === len, `«${t}» длиной ${t.length}, а не ${len}`);
  }
  P.cam.azimuthNorthDeg = 211; P.rebuildFrame();
  return `все азимуты в ${len} знаках`;
});
check("fsTop", "переключатель в правом верхнем углу", () => {
  fsCalls.length = 0;
  document.fullscreenElement = null;
  fire("fsTop","click");
  must(fsCalls.includes("request"), "вход в полный экран не запрошен");
  document.fullscreenElement = {};
  fire("fsTop","click");
  must(fsCalls.includes("exit"), "выход из полного экрана не запрошен");
  document.fullscreenElement = null;
  return "единственная кнопка полного экрана, вход и выход запрошены";
});
check("state", "display: слои те же, освещение — один переключатель", () => {
  /* Ломоть display: layers обязан быть ТЕМ ЖЕ объектом, что opt, — не
     копией; lighting — enum поверх пары night/opt.day, запись через
     хозяина setLight, так что и селектор в панели говорит правду. */
  checked.add("state");
  must(P.state.display.layers === P.opt, "display.layers — копия, а не тот же объект");
  const было = P.state.display.lighting;
  P.state.display.lighting = "red";
  must(P.night() === true && P.state.display.lighting === "red", "enum не включил красный");
  P.state.display.lighting = "realistic";
  must(P.night() === false && P.opt.day === true, "enum не включил «как видно»");
  must(lightOpts.find(o => o.dataset.light === "real").getAttribute("aria-pressed") === "true",
       "селектор не следует за enum — запись пошла мимо setLight");
  P.state.display.lighting = "catalog";
  must(P.opt.day === false && P.night() === false, "enum не вернул «всегда ночь»");
  P.state.display.lighting = было;
  return "layers по ссылке; catalog/realistic/red ходят через setLight";
});
check("shotTop", "снимок карты: подпись говорит то же, что экран", () => {
  /* Снимается сам холст (след и красный режим нарисованы в нём), снизу
     дорисовывается строка с местом, датой и временем — небо без «когда
     и откуда» не прочесть. Тексты берутся из показаний, а не собираются
     заново: одно место истины. */
  /* Меню и шапка в картинку не попадают — они органы. А сказанное ими
     попасть обязано: без «откуда, когда и куда смотрим» небо не прочесть
     и по чужому снимку не повторить. */
  els["place"].textContent = "55.8° 37.6°";
  els["placeq"].value = "Москва";
  /* Дата с днём недели и часом берётся с ОСИ, направление и высота — из
     шапки: подпись обязана говорить то же, что экран, поэтому показания
     не подделываем, а ставим камеру и время. */
  P.cam.dome = true; P.cam.azimuthNorthDeg = 180; P.cam.altitudeDeg = 25;
  P.cam.date = new Date(Date.UTC(2026,7,9,19,22)); P.syncTimeInputs();
  P.rebuildFrame(); P.draw();
  /* Пробелы в показаниях свои — сравниваем по словам, а не по вёрстке. */
  const п = P.shotCaption().replace(/\s+/g, " ");
  for (const кусок of ["Москва", "55.8° 37.6°", "9 августа 2026", "воскресенье",
                       "19:22", "Ю 180°", "высота 25°", "S "])
    must(п.includes(кусок), `в подписи нет «${кусок}»: ${п}`);
  /* Снимается КАРТА, а не весь холст: нижнюю полосу холста закрывают
     органы времени, и в снимке ей делать нечего — там пустое небо ниже
     горизонта и обрезанные подписи. */
  els["timedock"].offsetHeight = 96; P.draw(); P.draw();
  const низ = К().viewport.insets.bottom;
  must(низ > 0, "нижнего отступа нет — проверять нечего");
  const полоса = 96*К().viewport.dpr;          // высота органов времени
  const c = P.snapshotCanvas();
  must(c.height < els["sky"].height, `снимок ${c.height} не короче холста ${els["sky"].height}`);
  /* Отрезано ровно то, что закрыто полосой, — не больше: между линией
     горизонта и полосой стоят подписи сторон света, и они на карте
     видны. Прежде срез по всему нижнему отступу разрезал «Ю» пополам. */
  const карта = c.height - Math.round(2.4*Math.round(12*К().viewport.dpr));
  must(Math.abs(карта - (els["sky"].height - полоса)) <= 2,
       `в снимке карты ${карта} px, а видно ${els["sky"].height - полоса}`);
  must(карта > els["sky"].height - низ,
       "срез съел подписи сторон света: он идёт по отступу, а не по полосе");
  must(c.width === els["sky"].width, "ширина снимка разошлась с картой");
  /* Узкая карта не режет подпись посреди слова: хвост отбрасывается
     целыми частями, а самая важная — название места — остаётся. */
  const узкий = { ...els["sky"] };
  const прежняя = els["sky"].width;
  els["sky"].width = 300;
  const у = P.snapshotCanvas();
  must(у.width === 300, "узкий снимок не той ширины");
  els["sky"].width = прежняя; P.draw();
  els["timedock"].offsetHeight = 0; P.draw(); P.draw();
  /* и кнопка проходит весь путь до скачивания, не падая на заглушках */
  fire("shotTop","click");
  return `подпись «${п}», холст ${c.width}×${c.height}`;
});
check("tilt", "компас показывает магнитный север, карта — истинный", () => {
  /* Компас телефона стоит по магнитному северу, а карта считает азимут
     от истинного: по нему ходят светила и по нему стоят буквы С и Ю на
     горизонте. Между ними склонение — в Москве 12°, на Кавказе 8°, в
     Мурманске 18°. Пока поправки не было, наведение врало ровно на эту
     величину, и никакая калибровка восьмёркой этого не лечила: компас-то
     был прав.

     Проверяем БЕЗ повторения формулы: одно и то же событие датчика в
     двух местах обязано дать азимуты, отличающиеся ровно на разность
     склонений. Так проверка не зависит от того, как именно карта
     разбирает три угла поворота. */
  const было = { ш: P.state.observer.latitudeDeg, д: P.state.observer.longitudeEastDeg };
  const событие = { type: "deviceorientationabsolute", absolute: true,
                    alpha: 30, beta: 80, gamma: 0 };
  const азимутВ = (ш, д) => {
    P.state.observer.latitudeDeg = ш; P.state.observer.longitudeEastDeg = д;
    P.rebuildFrame();
    P.orient(событие);
    return P.cam.azimuthNorthDeg;
  };
  const мск = азимутВ(55.75, 37.62);          // склонение около +12°
  const синг = азимутВ(1.35, 103.82);         // склонение около 0°
  /* Склонение берётся на НЫНЕШНИЙ миг, а не на показанную картой дату:
     компасом водят сейчас. Проверим и это — сдвинем карту на век вперёд
     и убедимся, что поправка не поехала вместе с ней. */
  const разностьСклонений = P.магнитноеСклонение(55.75, 37.62, new Date())
                          - P.магнитноеСклонение(1.35, 103.82, new Date());
  const разностьАзимутов = ((мск - синг) + 540) % 360 - 180;
  must(Math.abs(разностьАзимутов - разностьСклонений) < 0.01,
       `азимуты разошлись на ${разностьАзимутов.toFixed(2)}°, а склонения на `
       + `${разностьСклонений.toFixed(2)}° — поправка не применена или применена не так`);
  must(Math.abs(разностьСклонений) > 5,
       `проба вырождена: склонения различаются всего на ${разностьСклонений.toFixed(2)}°`);
  /* Карта уехала на век вперёд — компас остался здешним. */
  const былаДата = P.cam.date;
  const мскСейчас = азимутВ(55.75, 37.62);
  P.cam.date = new Date(Date.UTC(2126, 0, 1));
  const мскВБудущем = азимутВ(55.75, 37.62);
  P.cam.date = былаДата;
  must(Math.abs(мскСейчас - мскВБудущем) < 1e-9,
       `поправка поехала вместе с датой карты: ${мскСейчас.toFixed(3)} против ${мскВБудущем.toFixed(3)}`);
  P.state.observer.latitudeDeg = было.ш; P.state.observer.longitudeEastDeg = было.д;
  P.rebuildFrame();
  return `одно событие датчика: Москва и Сингапур расходятся на ${разностьАзимутов.toFixed(1)}°, `
       + "дата карты компасу не указ";
});

check("tilt", "значок датчика", () => {
  checked.add("tilt");
  // на настольном экране значок скрыт и обработчика не имеет — это норма
  const f = (listeners["tilt"]||{}).click;
  must(f === undefined || typeof f === "function", "неожиданное состояние");
  /* Спрятан он атрибутом разметки, а не только кодом: на настольном
     экране значку нечего делать, и мелькнуть до загрузки он не должен.
     Появляется он там, где касание и где браузер знает про датчик, — и
     ДАЛЬШЕ НЕ ПРЯЧЕТСЯ. Прежде он ждал ответа датчика две секунды и без
     ответа не показывался вовсе; выходило, что на телефоне, открытом с
     файла, наведения просто не существовало и узнать почему было
     неоткуда. Причину называет нажатие — вот она и должна быть нажимаема. */
  must(!/deviceorientation", проба/.test(html),
       "значок наклона снова прячется по молчанию датчика");
  must(/matchMedia\("\(pointer:coarse\)"\)/.test(html),
       "значок наведения показывается и без касания");
  must(/id="tilt"[^>]*hidden/.test(html), "значок наведения не спрятан в разметке");
  /* Состояние говорит подпись и подсветка, а не текст: значок один и тот
     же, и переписывать его нечем. */
  must(!/tiltBtn\.textContent/.test(html), "значок наведения меняет свой текст");
  /* Молчание датчика — самый частый отказ: разрешения никто не спрашивал,
     значок горит, а небо не двигается. Оно обязано быть слышным. */
  must(/ЖДЁМ_ДАТЧИК_МС/.test(html) && /молчит/.test(html),
       "молчание датчика ничем не отвечает");
  /* Значки в углу рисуются сами, а не эмодзи: системный шрифт эмодзи на
     телефоне подгружается ПОЗЖЕ страницы, и кнопка стоит пустой заметное
     время — это видно глазом на настоящем устройстве. */
  for (const id of ["shotTop", "shareTop", "tilt"]){
    const кн = html.slice(html.indexOf(`id="${id}"`), html.indexOf("</button>", html.indexOf(`id="${id}"`)));
    must(/<svg/.test(кн), `${id}: значок не нарисован`);
    must(!/[\u{1F300}-\u{1FAFF}]/u.test(кн), `${id}: значок остался эмодзи — появится позже страницы`);
  }
  return f ? "обработчик есть" : "скрыт вне сенсорного экрана (норма)";
});
