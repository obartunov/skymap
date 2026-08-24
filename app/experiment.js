/* ── Оболочка опыта: вопрос, ручка, что держится ──────────────────────

   Оболочка ЧИТАЕТ описание (lib/experiment.js) и строится по нему. Ветки
   «если это опыт про широту» здесь нет: подставили описание с другой
   ручкой — оболочка собралась вокруг неё. Так первый общий интерфейс не
   зашит под Луну, и следующий опыт — «меняем дату» — не потребует
   изобретать интерфейс заново.

   Своего состояния астрономии оболочка не заводит. Единственное, что
   она делает с физикой, — двигает разрешённый описанием параметр
   существующей дверью. Что держится, она только ПОКАЗЫВАЕТ: строка
   «зафиксировано» не редактируется нарочно, иначе опыт превратился бы в
   панель настроек и перестал быть опытом.

   Скрытие постоянных органов идёт СПИСКОМ ИЗ ОПИСАНИЯ, в одну дверь и
   в обе стороны: спрятали при входе, вернули при выходе. Ручных
   `foo.hidden = true` по рецептам быть не должно — следующий опыт
   забыл бы вернуть чужое. */

const опШелл  = document.getElementById("expShell");
const опВопрос= document.getElementById("expTitle");
const опПодзаг= document.getElementById("expSub");
const опДержим= document.getElementById("expHold");
const опСлед  = document.getElementById("expTrail");
const опСтереть = document.getElementById("expClear");
const опСначала = document.getElementById("expReset");
const опВыход = document.getElementById("expExit");
const опРучка = document.getElementById("expVary");
const опРучкаИмя = document.getElementById("expVaryName");
const опРучкаЗнач = document.getElementById("expVaryValue");
const опПодвал = document.getElementById("expFoot");

/* Что сейчас открыто и с чего опыт начался: это состояние СЕАНСА, а не
   человека и не показа. */
let опСпец = null, опНачало = null;

function опЗначение(){
  if (!опСпец) return null;
  return опСпец.vary.kind === "observer.latitude"
    ? state.latlab.latitudeDeg
    : (state.experiment ? state.experiment.value : null);
}
/* Единственная дверь изменения. Что разрешено менять — сказано в
   описании; всё прочее оболочка не трогает вовсе. */
function опПоставить(v){
  if (!опСпец) return;
  const р = опСпец.vary;
  const знач = Math.max(р.min, Math.min(р.max, v));
  if (р.kind === "observer.latitude") латПоставить(знач);
  else { state.experiment = { ...(state.experiment || {}), value: знач }; renderNow(); }
  опОбновить();
}

function опОбновить(){
  if (!опСпец) return;
  const ручка = ручкаОпыта(опСпец.vary.kind);
  const v = опЗначение();
  опРучкаИмя.textContent = tr(ручка.заголовок);
  опРучкаЗнач.textContent = Number.isFinite(v) ? ручка.подпись(v) : "—";
  if (опРучка && !опРучка.hidden && опРучка.value !== String(v)) опРучка.value = String(v);
  опСлед.setAttribute("aria-pressed", String(!!opt.trail));
  const кадр = frame || {};
  const о = кадр.observerFrame || state.observer;
  const л = state.lab || {};
  опДержим.textContent = tr({ ru: "Зафиксировано: ", en: "Held: " }) + держимСтроки(опСпец, {
    дата: кадр.time ? форматДняОпыта(кадр.time.instant) : "—",
    час: "18:00",
    долгота: `${(о.longitudeEastDeg || 0).toFixed(1)}°`,
    элонгация: л.elongationDeg,
    широта: Number.isFinite(v) ? ручкаОпыта("observer.latitude").подпись(v) : "—",
  }).join(" · ");
}
/* День опыта словами — теми же названиями месяцев, какими подписана ось
   времени: второго списка месяцев в дереве быть не должно. */
function форматДняОпыта(миг){
  const d = new Date(миг);
  return state.ui.lang === "en"
    ? `${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCDate()}`
    : `${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`;
}

/* Высота нижнего блока оболочки в css-пикселях — безопасная область для
   всего, что рисуется на небе снизу (сейчас это врезка Земли). Меряется
   по разметке, а не задаётся числом: строка «зафиксировано» переносится
   на телефоне, и высота меняется сама. */
function опНизPx(){
  if (!опСпец || опШелл.hidden) return 0;
  const r = опПодвал.getBoundingClientRect ? опПодвал.getBoundingClientRect() : null;
  const h = r && r.height ? r.height : 0;
  return h ? h + 12 : 0;                 // плюс просвет между блоком и врезкой
}

function опПрименитьПолитику(вкл){
  if (!опСпец) return;
  for (const id of скрытьВОпыте(опСпец)){
    const э = document.getElementById(id);
    if (!э) continue;
    if (вкл){ э.dataset.скрытОпытом = "1"; э.hidden = true; }
    else if (э.dataset.скрытОпытом){ delete э.dataset.скрытОпытом; э.hidden = false; }
  }
}

function опОткрыть(спец){
  if (!спец) return;
  опСпец = спец;
  опШелл.hidden = false;
  опВопрос.textContent = tr(спец.title);
  опПодзаг.textContent = спец.subtitle ? tr(спец.subtitle) : "";
  const ручка = ручкаОпыта(спец.vary.kind);
  /* Вертикальная ручка широты уже есть на карте и остаётся ею; для
     любого другого рода параметра оболочка даёт свою. Семантика одна,
     представление зависит от рода — так и договорено. */
  const своя = ручка.presentation !== "вертикальный";
  опРучка.hidden = !своя;
  if (своя){
    опРучка.min = String(спец.vary.min); опРучка.max = String(спец.vary.max);
    опРучка.step = String(спец.vary.step || 1);
    опРучка.value = String(опЗначение() ?? спец.vary.min);
  }
  опПрименитьПолитику(true);
  опНачало = { значение: опЗначение(), след: !!opt.trail };
  опОбновить();
}

function опЗакрыть(){
  if (!опСпец) return;
  опПрименитьПолитику(false);
  опШелл.hidden = true;
  опСпец = null; опНачало = null;
}

/* «Сначала» — один возврат к началу СЕАНСА, а не три отдельных сброса.
   Место человека при этом не трогается: его опыт не менял ни разу. */
function опСначалаЖать(){
  if (!опСпец || !опНачало) return;
  опПоставить(опНачало.значение);
  trailEngine.clear("опыт: сначала");
  draw();
  опОбновить();
}

опСлед.addEventListener("click", () => { setLayer("trail", !opt.trail); опОбновить(); });
опСтереть.addEventListener("click", () => { trailEngine.clear("опыт: очистить"); draw(); });
опСначала.addEventListener("click", опСначалаЖать);
/* Выход — одна дверь: оболочка закрывается, опыт заканчивается, органы
   возвращаются. Место и время человека при этом не трогаются: опыт их и
   не менял. */
/* Камера при выходе НЕ откатывается: человек сам привёл её туда, где
   она стоит, и возвращать его к тому, что он видел до опыта, значило бы
   отнять сделанное. Возвращаются только слои, которые опыт потребовал
   для себя, — и ровно они (вернутьСлоиОпыта). */
function опВыйти(){
  опЗакрыть();
  if (state.lab && state.lab.active) лабЗакрыть();
  if (state.latlab && state.latlab.active) латЗакрыть();
  setPhenomenon(null);
  вернутьСлоиОпыта();
  syncToggles();
  draw();
}
опВыход.addEventListener("click", опВыйти);
опРучка.addEventListener("input", () => опПоставить(parseFloat(опРучка.value)));
