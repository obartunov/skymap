/* Оболочка опыта (EXPERIMENT-UI-1).

   Проверяется, что оболочка строится ПО ОПИСАНИЮ и не заведена под
   широту: те же проверки прогоняются со вторым, ненастоящим описанием,
   у которого другая ручка. Астрономии здесь нет — она в
   tests/experiment.mjs и в замороженных стендах опыта. */
import { els } from './lib/fake-dom.mjs';
import { P, fire, check, must } from './lib/harness.mjs';

const опыт = () => (P.EVENTS || []).find(e => e.id === "moon-latitude");

check("expTitle", "оболочка показывает вопрос опыта, а не имя механизма", () => {
  P.setMenu(true);
  P.showEvent(опыт());
  /* P5: выбор сюжета — законченное действие, меню закрывается само.
     Третье касание ☰ было чистой служебной работой. */
  must(els["panel"].hidden === true, "меню осталось открытым после запуска опыта");
  must(els["expShell"].hidden === false, "оболочка не открылась");
  must(/Почему месяц поворачивается/.test(els["expTitle"].textContent),
       `в заголовке «${els["expTitle"].textContent}»`);
  must(P.state.latlab.active, "опыт открыт без ручки широты");
  return els["expTitle"].textContent;
});

check("expVaryValue", "главная ручка — та, что названа в описании", () => {
  const спец = P.описаниеОпыта(опыт());
  must(спец.vary.kind === "observer.latitude", `в описании ручка ${спец.vary.kind}`);
  P.латПоставить(-33.5);
  P.опОбновить();
  must(/33\.5°\s*ю/.test(els["expVaryValue"].textContent),
       `значение «${els["expVaryValue"].textContent}»`);
  must(Math.abs(P.state.latlab.latitudeDeg + 33.5) < 1e-9, "ручка разошлась с опытом");
  /* U3: крестик врезки читает то же значение */
  must(Math.abs(P.точкаНаблюдения(P.state).lat + 33.5) < 1e-9, "крестик на другой широте");
  return `${els["expVaryName"].textContent} ${els["expVaryValue"].textContent}`;
});

check("expHold", "что держится — показано словами и не редактируется", () => {
  const было = JSON.stringify({ φ: P.state.latlab.latitudeDeg,
                                ε: P.state.lab.elongationDeg,
                                λ: P.state.observer.longitudeEastDeg });
  const текст = els["expHold"].textContent;
  must(/Зафиксировано/.test(текст), `строка «${текст}»`);
  must(/долгота/.test(текст) && /элонгация/.test(текст), `строка «${текст}»`);
  must(!/moon\.elongation|localMeanTime|longitude:/.test(текст),
       "в строке видны внутренние имена полей");
  /* U2: строка ЧИТАЕТСЯ, а не редактируется — у неё нет ни обработчиков,
     ни полей ввода. Это не украшение: как только «зафиксировано» станет
     редактируемым, опыт превратится в панель настроек. */
  must(!els["expHold"]._on, "у строки «зафиксировано» появились обработчики");
  must(JSON.stringify({ φ: P.state.latlab.latitudeDeg,
                        ε: P.state.lab.elongationDeg,
                        λ: P.state.observer.longitudeEastDeg }) === было,
       "условия опыта изменились сами");
  return текст;
});

check("expTrail", "След и Очистить ведут оба представления разом", () => {
  P.opt.trail = false; P.опОбновить();
  fire("expTrail", "click");
  must(P.opt.trail === true, "След не включился");
  must(els["expTrail"].getAttribute("aria-pressed") === "true", "кнопка не отметилась");
  for (const φ of [40, 20, 0]){ P.латПоставить(φ); P.rebuildFrame(); P.draw(); }
  const луны = () => P.trailEngine.snapshot()
    .filter(т => т.parameter && т.parameter.kind === "observer.latitude"
                 && т.entityId === "moon").length;
  const небо = луны();
  must(небо > 1, `точек следа Луны ${небо}`);
  return `накопили ${небо}`;
});

check("expClear", "«Очистить» стирает след одним источником для обоих видов", () => {
  const луны = () => P.trailEngine.snapshot()
    .filter(т => т.parameter && т.parameter.kind === "observer.latitude"
                 && т.entityId === "moon").length;
  must(луны() > 1, "перед очисткой следа нет — проверять нечего");
  fire("expClear", "click");
  P.draw();
  const после = луны();
  must(после <= 1, `после «Очистить» осталось ${после} точек`);
  return `после очистки ${после}`;
});

check("expReset", "«Сначала» возвращает начало опыта, не трогая место человека", () => {
  const местоДо = JSON.stringify(P.state.observer);
  const началоφ = P.state.observer.latitudeDeg;
  P.латПоставить(-70); P.rebuildFrame(); P.draw();
  fire("expReset", "click");
  must(Math.abs(P.state.latlab.latitudeDeg - началоφ) < 1e-9,
       `после возврата широта ${P.state.latlab.latitudeDeg}, начинали с ${началоφ}`);
  must(JSON.stringify(P.state.observer) === местоДо, "место человека изменилось");
  const точек = P.trailEngine.snapshot()
    .filter(т => т.parameter && т.parameter.kind === "observer.latitude"
                 && т.entityId === "moon").length;
  must(точек <= 1, `после возврата осталось ${точек} точек следа`);
  return `вернулись на ${P.state.latlab.latitudeDeg.toFixed(2)}°`;
});

check("expExit", "выход возвращает обычную карту и спрятанные органы", () => {
  const политика = P.скрытьВОпыте(P.описаниеОпыта(опыт()));
  must(политика.length > 0, "у опыта нет политики скрытия — проверять нечего");
  for (const id of политика)
    must(els[id] && els[id].hidden === true, `орган ${id} остался виден в опыте`);
  fire("expExit", "click");
  must(els["expShell"].hidden === true, "оболочка не закрылась");
  must(!P.state.latlab.active && !P.state.lab.active, "опыт остался открыт");
  for (const id of политика)
    must(els[id] && els[id].hidden === false, `орган ${id} не вернулся после выхода`);
  return `${политика.length} органа спрятано и возвращено`;
});

check("expVary", "своя ручка появляется только там, где её просит описание", () => {
  P.showEvent(опыт());
  must(els["expVary"].hidden === true,
       "для широты появилась вторая ручка — на карте уже есть вертикальная");
  return "у широты своя вертикальная ручка, второй нет";
});

check("expShell", "оболочка не зашита под широту: другое описание — другая ручка", () => {
  /* Второе описание НЕНАСТОЯЩЕЕ и живёт только здесь: астрономии за ним
     нет. Оно нужно ровно для одного вопроса — построится ли оболочка
     вокруг другой ручки. Если нет, обобщение ложное. */
  P.опОткрыть({ id: "проба", title: { ru: "Проба", en: "Probe" },
                observe: ["moon"],
                vary: { kind: "moon.elongation", min: 0, max: 180, step: 1 },
                hold: ["observer.latitude", "date", "localMeanTime"],
                show: ["horizon"], trace: { parameter: "moon.elongation" },
                ui: { hideGlobalControls: ["shotTop"] } });
  must(els["expShell"].hidden === false, "оболочка не открылась по другому описанию");
  must(els["expVary"].hidden === false, "своя ручка не появилась для другого параметра");
  must(els["expVary"].min === "0" && els["expVary"].max === "180",
       `пределы ручки ${els["expVary"].min}…${els["expVary"].max}`);
  els["expVary"].value = "37"; fire("expVary", "input");
  must(P.state.experiment && Math.abs(P.state.experiment.value - 37) < 1e-9,
       "значение чужого параметра не дошло");
  must(/широта/.test(els["expHold"].textContent),
       `в «зафиксировано» нет широты: «${els["expHold"].textContent}»`);
  P.опЗакрыть();
  return "оболочка построилась вокруг элонгации";
});
