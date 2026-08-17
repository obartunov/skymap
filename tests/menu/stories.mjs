/* Явления и наблюдательные сюжеты: объяснение по вопросу, рецепты
   рефракции, овальное Солнце, поднятая звезда, показ общим каналом.

   Выделено из tests/menu/main.mjs (TEST-SPLIT, Stage 4): проверки, их
   порядок и их ожидания те же. Запускает всё tests/menu.mjs. */
import { els, сброс, arcs, texts, strokes, radii, ovals, fills } from './lib/fake-dom.mjs';
import { P, К, вид, ВИД, opt0, frame, fire, check, must } from './lib/harness.mjs';
check("why", "объяснение — только по вопросу, и никогда само", () => {
  /* Договор наблюдательной истории: сперва увидеть, потом спросить.
     Механизм общий: кнопка есть у тех рецептов, у которых написано
     explain, и ни у кого больше. */
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  const кн = els.why, карт = els.explain;
  const сОбъяснением = рецепт("sun-flattened-at-horizon");
  const безОбъяснения = рецепт("star-meridian-transit");
  must(сОбъяснением.explain && !безОбъяснения.explain,
       "пробы не годятся: у обоих сюжетов одинаково с объяснением");
  /* Механизм не солнечный: у звезды за горизонтом объяснение своё, про
     МЕСТО, а не про форму — одна дверь, разная физика. */
  const звезда = рецепт("star-below-horizon");
  must(звезда.explain && /изображение/.test(звезда.explain.ru)
                      && !/сплюснут/.test(звезда.explain.ru),
       "у звезды за горизонтом объяснение не своё");
  P.showEvent(звезда);
  fire("why", "click");
  must(!els.explain.hidden && /изгибает свет/.test(els.explain.textContent),
       `объяснение звезды не раскрылось: «${els.explain.textContent}»`);

  P.showEvent(безОбъяснения);
  must(кн.hidden && карт.hidden, "у сюжета без объяснения появилась кнопка");

  P.showEvent(сОбъяснением);
  must(!кн.hidden, "у сюжета с объяснением кнопки нет");
  must(карт.hidden, "объяснение раскрылось само — сперва наблюдение, потом вопрос");
  must(/Почему/.test(кн.textContent), `на кнопке «${кн.textContent}»`);

  /* Нажатие раскрывает текст и НЕ трогает наблюдение. */
  const снимок = () => JSON.stringify({ миг: +P.state.time.instant, alt: P.cam.altitudeDeg,
                                        az: P.cam.azimuthNorthDeg, шир: P.state.observer.latitudeDeg,
                                        вид: К().flat.refract });
  const было = снимок();
  fire("why", "click");
  must(!карт.hidden && /Атмосфера поднимает/.test(карт.textContent),
       `объяснение не раскрылось: «${карт.textContent}»`);
  must(снимок() === было, `вопрос сдвинул сцену: ${было} → ${снимок()}`);

  /* С раскрытым объяснением ВИД/ГЕО продолжает работать. */
  P.setRefraction(false);
  const сжатие = К().scene.luminaries.sun.verticalScaleView;
  must(!карт.hidden, "переключение ВИД/ГЕО закрыло объяснение");
  must(сжатие === 1, `в ГЕО сжатие ${сжатие}`);
  P.setRefraction(true);

  /* Язык переписывает слова, не трогая раскрытости. */
  P.setLang("en");
  must(!карт.hidden && /atmosphere lifts/i.test(карт.textContent),
       `по-английски объяснение: «${карт.textContent}»`);
  must(/Hide/.test(кн.textContent),
       `объяснение раскрыто, а на кнопке по-английски «${кн.textContent}»`);
  P.setLang("ru");

  /* Другая история — чужое объяснение исчезает. */
  P.showEvent(безОбъяснения);
  must(кн.hidden && карт.hidden, "объяснение пережило переход к другому сюжету");
  /* И та же история заново начинается с наблюдения. */
  P.showEvent(сОбъяснением);
  must(!кн.hidden && карт.hidden, "повторный показ открыл объяснение сразу");
  return "есть только у рецепта с explain, раскрывается по нажатию, сцену не трогает";
});
check("sky", "«иначе не выходит» — только там, где час выбирала карта", () => {
  /* Хвост объясняет ВЫНУЖДЕННОСТЬ: час нашёл bestHour, выше в эти дни
     тело не поднимается. У сцены с прибитым мигом причина обратная —
     автор поставил тело низко нарочно, чтобы на него смотрели. Прежде
     оба сюжета о рефракции получали чужое объяснение. */
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  const сказано = () => (document.getElementById("note").textContent || "");
  const хвост = /иначе не выходит/;
  for (const id of ["star-below-horizon", "sun-flattened-at-horizon"]){
    const ев = рецепт(id);
    must(ев && ев.find.kind === "at", `${id}: проба не годится, миг не прибит`);
    P.showEvent(ев);
    must(!хвост.test(сказано()), `${id}: чужое объяснение высоты — «${сказано()}»`);
  }
  /* Встречная проба: там, где час выбирала карта и тело вышло низким,
     объяснение обязано остаться — иначе правка убила бы его вовсе. */
  /* Мурманск в январе: дуга дня — час выбирала карта, и Солнце там в
     свой лучший час не поднимается выше десяти градусов. Объяснение
     уместно и обязано остаться. */
  const ш = 68.97;
  P.cam.lat = ш; P.state.observer.latitudeDeg = ш;
  P.cam.date = new Date(Date.UTC(2026, 0, 15));
  P.showEvent(рецепт("sun-day-arc"));
  const сказал = сказано();
  P.cam.lat = 55.83; P.state.observer.latitudeDeg = 55.83;
  must(хвост.test(сказал),
       `в Мурманске зимой Солнце низко, а объяснения нет — правка убила его вовсе: «${сказал}»`);
  return "у прибитого мига хвоста нет, у выбранного часа (дуга дня в Мурманске) остался";
});
check("sky", "рецепт рефракции ведёт к явлению, а не переписывает небо", () => {
  /* Рецепт — руководство к наблюдению, а не постановщик сцены. Небо уже
     содержит явление; строить вместо него учебную картинку значит
     показывать свою иллюстрацию. Поэтому оба рефракционных рецепта
     задают только место, миг, направление и увеличение — а слои и
     освещение остаются те, какие выбрал человек. */
  const рецепты = ["star-below-horizon", "sun-flattened-at-horizon"]
    .map(id => (P.EVENTS || []).find(e => e.id === id));
  must(рецепты.every(Boolean), "рефракционные рецепты не нашлись");
  for (const ев of рецепты){
    must(!ев.set.layers, `${ев.id}: рецепт всё ещё гасит слои`);
    must(ев.set.day === undefined, `${ев.id}: рецепт всё ещё переставляет освещение`);
    must(ев.explain, `${ев.id}: у сюжета нет объяснения`);
  }
  /* Наблюдаемо: ставим НЕОБЫЧНОЕ небо и смотрим, переживёт ли оно показ. */
  const слои = ["stars", "fig", "mw", "nam", "pl", "grad"];
  const было = {};
  for (const к of слои){ P.opt[к] = (к === "mw" || к === "fig"); было[к] = P.opt[к]; }
  const светБыло = P.state.display.lighting;   // «как видно» или «всегда ночь»
  for (const ев of рецепты){
    P.showEvent(ев);
    for (const к of слои)
      must(P.opt[к] === было[к], `${ев.id}: слой ${к} переставлен рецептом`);
    must(P.state.display.lighting === светБыло,
         `${ев.id}: освещение переставлено рецептом`);
  }
  /* И сюжет о звезде обязан привести туда, где явление ВИДНО: у самой
     линии, а не где-нибудь выше. Считаем звёзды, которые воздух
     поднимает через горизонт, — их должно быть не меньше двух в кадре,
     иначе переключать нечего. */
  P.showEvent(рецепты[0]);
  const к = К();
  let поднятых = 0, ярчайшая = 99;
  for (let i = 0; i < P.STARS.n; i++){
    if (P.STARS.mag[i] > P.state.display.magnitudeLimit) continue;
    const v = к.xf.j2000ToCamera(P.starRAAt(i, к.time.yearsFromJ2000),
                                 P.starDecAt(i, к.time.yearsFromJ2000));
    if (!(v.alt < 0 && v.altView > 0) || v.y <= к.xf.cut) continue;
    const q = к.xf.project(v, {x:0,y:0});
    if (q.x < 0 || q.x > к.layout.w || q.y < 0 || q.y > к.layout.h) continue;
    поднятых++; ярчайшая = Math.min(ярчайшая, P.STARS.mag[i]);
  }
  must(поднятых >= 2, `в кадре только ${поднятых} поднятых звёзд — переключать нечего`);
  must(ярчайшая <= 2.5, `ярчайшая из поднятых ${ярчайшая}ᵐ — её не разглядеть`);
  return `слои и освещение переживают оба сюжета; у звезды в кадре ${поднятых} поднятых, ярчайшая ${ярчайшая.toFixed(1)}ᵐ`;
});
check("sky", "поднятую воздухом звезду можно не только видеть, но и нажать", () => {
  /* Слой звёзд рисует по altView с 812ca27, а указатель отбирал по
     истинной — в полосе от нуля до −0.57° звезда была нарисована, но
     карточки не давала. Сюжет про Альферац спотыкался именно об это. */
  const рецепт = (P.EVENTS || []).find(e => e.id === "star-below-horizon");
  P.showEvent(рецепт);
  const к = К();
  const цель = P.SEARCH_INDEX
    ? P.SEARCH_INDEX.find(e => e.name === "Альферац") : null;
  must(цель, "Альферац не нашёлся в указателе поиска");
  if (!цель) return "нет цели";
  const v = к.xf.j2000ToCamera(цель.ra, цель.dec);
  must(v.alt < 0 && v.altView > 0,
       `проба не годится: истинная ${Math.asin(v.alt)/P.D2R}°, видимая ${Math.asin(v.altView)/P.D2R}°`);
  const p = к.xf.project(v, {x:0,y:0});
  const показ = { frame: к, display: P.state.display, labelBoxes: [] };
  const о = P.pickObjectAt(p.x, p.y, показ);
  must(о && о.kind === "звезда", `в месте нарисованной звезды указатель нашёл ${JSON.stringify(о)}`);
  /* и в ГЕО той же звезды на экране нет — значит и ловить нечего */
  P.setRefraction(false);
  const кГ = К(), vГ = кГ.xf.j2000ToCamera(цель.ra, цель.dec);
  const pГ = кГ.xf.project(vГ, {x:0,y:0});
  const оГ = P.pickObjectAt(pГ.x, pГ.y, { frame: кГ, display: P.state.display, labelBoxes: [] });
  P.setRefraction(true);
  must(!оГ || оГ.kind !== "звезда", `в ГЕО звезда под горизонтом всё же ловится: ${JSON.stringify(оГ)}`);
  return "в ВИД карточка открывается, в ГЕО ловить нечего";
});
check("sky", "овальное Солнце: сюжет сравнивает форму, и только форму", () => {
  /* Сторож фикстуры REFRACTION-SUN-OBSERVE. Прибита не дата, а СМЫСЛ
     сцены: если завтра эфемериды, размер знака или правило видимости
     сдвинутся, сюжет обязан упасть здесь, а не тихо стать плохим.

     Ребёнок должен сравнивать ровно одно — форму. Значит в ОБОИХ
     режимах весь диск выше горизонта (иначе к форме примешается доля
     над горизонтом), знак погашен обычным правилом SUN-SCALE (иначе
     круглый указатель вокруг овального Солнца), тело крупное, а между
     переключениями не двигаются ни камера, ни миг, ни место. */
  const рецепт = (P.EVENTS || []).find(e => e.id === "sun-flattened-at-horizon");
  must(рецепт, "рецепта овального Солнца нет в библиотеке");
  if (!рецепт) return "нет рецепта";
  P.showEvent(рецепт);
  const кадр1 = К(), s = кадр1.sky.sun, сц = кадр1.scene.luminaries.sun;
  const r = s.angRadiusDeg, F = h => h + P.рефракцияГрад(h);
  must(s.alt - r > 0.1,
       `нижний край истинного диска на ${(s.alt-r).toFixed(3)}° — в ГЕО его срежет земля`);
  must(F(s.alt - r) > 0.1,
       `нижний край видимого диска на ${F(s.alt-r).toFixed(3)}° — в ВИД его срежет земля`);
  must(s.alt - r >= -1, "диск вышел за область модели рефракции");
  must(сц.verticalScaleView > 0.86 && сц.verticalScaleView < 0.90,
       `сжатие ${сц.verticalScaleView.toFixed(4)} — вне 0.86…0.90, эффект не тот`);
  must(сц.markerAlpha === 0,
       `знак не погас сам (сила ${сц.markerAlpha}) — вокруг овала будет круг`);
  must(сц.bodyRadiusPx > 40,
       `тело ${сц.bodyRadiusPx.toFixed(1)} px — форму не разглядеть`);
  const поле = 4*Math.atan((Math.max(кадр1.layout.w, кадр1.layout.h)/2)/кадр1.flat.K)/P.D2R;
  must(поле > 4 && поле < 12, `поле ${поле.toFixed(1)}° — сцена не та`);
  must(сц.screen.y > сц.bodyRadiusPx*2 && сц.screen.y < кадр1.layout.h - сц.bodyRadiusPx*2,
       `Солнце у самой кромки холста: y ${сц.screen.y.toFixed(0)} из ${кадр1.layout.h}`);
  /* переключение меняет ТОЛЬКО геометрию Солнца */
  const снимок = () => ({ alt: P.cam.altitudeDeg, az: P.cam.azimuthNorthDeg,
                          миг: +P.state.time.instant, шир: P.state.observer.latitudeDeg });
  const было = снимок();
  P.setRefraction(false);
  const кадр2 = К(), сцГ = кадр2.scene.luminaries.sun;
  const стало = снимок();
  must(JSON.stringify(было) === JSON.stringify(стало),
       `переключение сдвинуло сцену: ${JSON.stringify(было)} → ${JSON.stringify(стало)}`);
  must(сцГ.verticalScaleView === 1, `в ГЕО сжатие ${сцГ.verticalScaleView}`);
  must(Math.abs(сцГ.bodyRadiusPx - сц.bodyRadiusPx) < 0.5,
       `поперечник тела поехал: ${сц.bodyRadiusPx.toFixed(2)} → ${сцГ.bodyRadiusPx.toFixed(2)}`);
  must(сцГ.screen.y > сц.screen.y + 1,
       `в ГЕО Солнце обязано быть НИЖЕ: ${сц.screen.y.toFixed(1)} → ${сцГ.screen.y.toFixed(1)}`);
  P.setRefraction(true);
  return `центр ${s.alt.toFixed(3)}°, сжатие ${сц.verticalScaleView.toFixed(3)}, тело ${(2*сц.bodyRadiusPx).toFixed(0)} px, `
       + `знак ${сц.markerAlpha}, подъём ${(сцГ.screen.y - сц.screen.y).toFixed(0)} px`;
});
check("явление показывается общим каналом", "рецепт называет явление, слоёв solar/seasons нет", () => {
  /* Явление больше не слой: рецепт говорит phenomenon, канал отдаёт пути,
     а список слоёв снова только про звёзды, эклиптику и светила. Рецепт
     без этого слова гасит показанное прежде — иначе дуга Солнца пережила
     бы переход к чужой сцене. */
  const пути = () => P.путиЯвления(P.state.observer, К().time.instant);
  const рецепт = id => (P.EVENTS || []).find(e => e.id === id);
  must(!("solar" in P.opt) && !("seasons" in P.opt),
       `в списке слоёв остались ключи явлений: ${Object.keys(P.opt).filter(k=>/solar|seasons/.test(k))}`);
  const год = рецепт("sun-seasons"), день = рецепт("sun-day-path"), чужое = рецепт("sun-arcs");
  must(год && день && чужое, "рецепты не найдены");
  P.showEvent(год);   const n4 = пути().length;
  must(n4 === 4, `«Солнце за год» дало ${n4} путей`);
  P.showEvent(день);  const n1 = пути().length;
  must(n1 === 1, `«Солнце за день» дало ${n1} путей`);
  P.showEvent(чужое); const n0 = пути().length;
  must(n0 === 0, `рецепт без явления оставил ${n0} путей на небе`);
  /* И канал доходит до холста: при том же кадре четвёрка дуг обязана
     добавить штрихов. Без этого проверка молчала бы, даже если бы слой
     перестали звать вовсе — а такая правка однажды и прошла незамеченной. */
  P.showEvent(год);
  const сЯвлением = frame().strokes;
  P.setPhenomenon(null);
  const без = frame().strokes;
  must(сЯвлением - без === 4, `четвёрка дуг дала ${сЯвлением - без} штрихов вместо 4`);
  /* и восьмёрка тем же каналом: один путь — один штрих */
  const аналемма = рецепт("analemma");
  must(аналемма && аналемма.set.phenomenon === "sun-analemma", "рецепт аналеммы не зовёт явление");
  P.showEvent(аналемма);
  const сВосьмёркой = frame().strokes;
  must(пути().length === 1, `аналемма дала ${пути().length} путей`);
  P.setPhenomenon(null);
  must(сВосьмёркой - frame().strokes === 1,
       `восьмёрка дала ${сВосьмёркой - frame().strokes} штрихов вместо 1`);
  /* И явление, которое НЕ зовёт ни один рецепт: описание из файла доходит
     до холста тем же путём — это и есть проверка данных как источника. */
  P.setPhenomenon("sun.latitude-ladder");
  const сЛестницей = frame().strokes;
  P.setPhenomenon(null);
  const без2 = frame().strokes;
  must(пути().length === 0, "канал не погас");
  must(сЛестницей - без2 === 5,
       `лестница широт дала ${сЛестницей - без2} штрихов вместо пяти`);
  /* И явление, добавленное одной правкой описаний, тоже доходит до холста.
     Оно показывается ТОЧКАМИ, а не линией: у ряда восходов Луны все точки
     лежат на высоте ноль, и ломаная через них слилась бы с самой линией
     горизонта. Поэтому здесь считаются не штрихи, а заливки — по одной на
     точку. */
  P.setPhenomenon("moon.rise-points-month");
  const сЛуной = frame();
  const штриховЛуна = сЛуной.strokes, заливокЛуна = сЛуной.fills;
  P.setPhenomenon(null);
  const без3 = frame();
  must(штриховЛуна - без3.strokes === 0,
       `ряд восходов нарисован линией: ${штриховЛуна - без3.strokes} штрихов`);
  must(заливокЛуна - без3.fills >= 25,
       `ряд восходов дал ${заливокЛуна - без3.fills} точек, а восходов около тридцати`);
  /* Стенд не оставляет за собой чужую сцену: рецепты меняют время, слои,
     камеру и посуточную выборку, и следующие проверки не должны это
     разгребать. */
  for (const k in opt0) P.opt[k] = opt0[k];
  P.state.playback.sampleStepSec = 0;
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.syncT(); P.rebuildFrame();
  return `год ${n4}, день ${n1}, чужой рецепт гасит канал; на холсте +${сЯвлением - без} штрихов`;
});
check("sky", "под горизонтом светила нет ни на холсте, ни в подписях", () => {
  /* Договор границы. Раньше он был про истинную высоту центра: alt = −ε
     — светила нет вовсе, alt = +ε — есть диск и подпись. Третьей
     возможности (приглушённый призрак ниже линии) нет и не будет.

     С REFRACTION-HORIZON-CULL граница переехала — и это перемена
     СМЫСЛА, а не порога. Солнце участвует в рисовании, когда над
     горизонтом есть видимая часть ДИСКА, то есть когда поднят воздухом
     его верхний край. Центр при этом ещё под горизонтом, и астрономия
     это подтверждает: sky.sun.up остаётся false. Проверяем три
     состояния — глубоко под горизонтом пусто, в полосе «край взошёл»
     диск есть при up === false, выше нуля всё как было. */
  P.setBodyEarth(); P.state.observer.offset = null;
  P.cam.lat = 55.83; P.cam.longitudeEastDeg = 37.62;
  P.cam.dome = true; P.cam.altitudeDeg = 10; P.cam.azimuthNorthDeg = 60;
  P.opt.sun = true; P.opt.nam = true; P.opt.trail = false;
  const высотаВ = (d) => { P.cam.date = d; P.rebuildFrame();
                           return К().sky.sun.alt; };
  /* восход 29 июля в Москве — между 00 и 04 UT */
  let низ = new Date(Date.UTC(2026,6,29,0,0)), верх = new Date(Date.UTC(2026,6,29,4,0));
  must(высотаВ(низ) < 0 && высотаВ(верх) > 0, "проба не годится: восход не в вилке");
  for (let i = 0; i < 40; i++){
    const сер = new Date((низ.getTime() + верх.getTime())/2);
    if (высотаВ(сер) < 0) низ = сер; else верх = сер;
  }
  /* сотая доля градуса высоты — это около двух секунд времени */
  /* «Нарисовано Солнце» меряем разностью: тот же кадр со слоем Солнца и
     без него. Так в счёт не попадут ни планеты, ни стороны света, ни
     что угодно ещё того же размера. */
  const кадр = (сдвигСек) => {
    const alt = высотаВ(new Date(верх.getTime() + сдвигСек*1000));
    сброс("radii"); сброс("ovals"); сброс("texts"); P.draw();
    const сДугами = radii.length + ovals.length,
          сТекстами = texts.filter(s => /Солнце/.test(s)).length;
    P.opt.sun = false; сброс("radii"); сброс("ovals"); сброс("texts"); P.draw(); P.opt.sun = true;
    const диски = сДугами - (radii.length + ovals.length);
    const подписи = сТекстами - texts.filter(s => /Солнце/.test(s)).length;
    const марки = К().scene.luminaries.sun;
    return { alt, диски, подписи, glyph: марки.glyph, hiddenReason: марки.hiddenReason,
             up: К().sky.sun.up, aboveHorizon: марки.aboveHorizon,
             метки: P.deriveLuminaryMarks(К().scene.luminaries, P.state.display)
                     .filter(m => m.entityId === "sun").length };
  };
  /* Отступ в секундах под нужную высоту: около 0.002° в секунду на этой
     широте, но считаем делением пополам, а не множителем. */
  const сдвигДля = (цель) => {
    let a = -3600, b = 600;
    for (let i = 0; i < 40; i++){
      const c = (a + b)/2;
      if (высотаВ(new Date(верх.getTime() + c*1000)) < цель) a = c; else b = c;
    }
    return (a + b)/2;
  };
  const глубоко = кадр(сдвигДля(-1.2));   // весь диск ниже: не видно ничего
  const полоса  = кадр(сдвигДля(-0.5));   // край поднят воздухом, центр ещё внизу
  const над     = кадр(+20);
  must(глубоко.alt < -1.1 && глубоко.alt > -1.3, `глубокая проба на ${глубоко.alt.toFixed(3)}°`);
  must(полоса.alt < -0.4 && полоса.alt < 0, `полоса на ${полоса.alt.toFixed(3)}° — не под горизонтом`);
  must(над.alt > 0 && над.alt < 0.2, `над горизонтом высота ${над.alt.toFixed(3)}° — не ε`);
  must(глубоко.диски === 0, `при ${глубоко.alt.toFixed(3)}° на холсте ${глубоко.диски} дуг Солнца`);
  must(глубоко.подписи === 0, `при ${глубоко.alt.toFixed(3)}° на холсте подпись Солнца`);
  must(глубоко.метки === 0, `при ${глубоко.alt.toFixed(3)}° марка Солнца в списке подписей`);
  must(глубоко.glyph === "hidden" && глубоко.hiddenReason === "below-horizon",
       `при ${глубоко.alt.toFixed(3)}° сцена дала «${глубоко.glyph}»`);
  /* Вот она, новая семантика: тело под горизонтом, а изображение видно. */
  must(полоса.диски >= 1, `при ${полоса.alt.toFixed(3)}° верхний край взошёл, а диска нет`);
  must(полоса.подписи >= 1, `при ${полоса.alt.toFixed(3)}° нет подписи Солнца`);
  must(полоса.glyph === "disc", `в полосе сцена дала «${полоса.glyph}»`);
  must(полоса.up === false && полоса.aboveHorizon === false,
       "астрономия поехала: в полосе Солнце объявлено над горизонтом");
  must(над.диски >= 1, `при ${над.alt.toFixed(3)}° Солнце не нарисовано`);
  must(над.подписи >= 1, `при ${над.alt.toFixed(3)}° нет подписи Солнца`);
  must(над.метки === 1, `при ${над.alt.toFixed(3)}° марок Солнца ${над.метки}`);
  must(над.glyph === "disc", `при ${над.alt.toFixed(3)}° сцена дала «${над.glyph}»`);
  P.cam.date = new Date(Date.UTC(2026,6,29,21,6));
  P.cam.altitudeDeg = 30; P.cam.azimuthNorthDeg = 180; P.rebuildFrame();
  return `${глубоко.alt.toFixed(3)}° — пусто, ${полоса.alt.toFixed(3)}° — край взошёл (up=false), `
       + `${над.alt.toFixed(3)}° — диск и подпись`;
});
