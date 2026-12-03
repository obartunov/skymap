/* ── Выборка (P1b) ────────────────────────────────────────────────────
   Самый маленький кирпич будущего языка явлений: готовые значения
   параметра и чистая функция вычисления дают упорядоченные выборки.

   Он НЕ знает ничего: ни Солнца, ни времени, ни наблюдателя, ни
   астрономии, ни горизонта, ни проекции, ни сцены, ни рисования.
   Варьировать можно что угодно — миг, широту, длину волны, строку.

   Договор, который стоит держать целиком:
     порядок    — ровно входной, без сортировки: позже он станет
                  порядком точек траектории, и «улучшение» сортировкой
                  молча превратит путь в кашу;
     вход       — не меняется; значения и захваченные объекты чужие;
     состояние  — между вызовами не хранится, кэша нет вовсе;
     ошибка     — остаётся ошибкой: исключение вычисления пробрасывается,
                  а не превращается в «негодную точку». Негодные ДАННЫЕ
                  явление опишет само, когда до этого дойдёт; сбой
                  расчёта — другое.
     вызовов    — ровно одно вычисление на значение.

   Генератор значений (range/step) сюда не входит: выборка потребляет
   готовый список, а домен строится отдельно. Тогда позже
   «домен → значения → выборка» окажется чистой композицией. */
function sampleValues(values, evaluate){
  const out = [];
  for (let i = 0; i < values.length; i++)
    out.push({ parameter: values[i], value: evaluate(values[i], i) });
  return out;
}

/* ── Траектория (P1c) ────────────────────────────────────────────────
   Упорядоченные выборки получают смысл пути: где объект был при этих
   значениях параметра и какие части последовательности образуют
   непрерывно показываемую траекторию.

   describe(sample) → { position, status, reason? } — вот всё, что знает
   о СМЫСЛЕ конкретного явления. Здесь же не должно быть ни Солнца, ни
   горизонта, ни времени: «скрыт» и почему скрыт решает описатель.

   Три состояния и только три: visible, hidden, invalid. Причина
   (reason) сохраняется как есть и ни во что не превращается — список
   причин принадлежит явлениям, а не этому коду.

   Разрывы ТОЛЬКО семантические. Ни край экрана, ни скачок координат, ни
   шов азимута сюда не относятся: 359° и 1° — физически соседние точки,
   и разорвать их значило бы поселить в траектории знание о проекции.
   Экранные разрывы добавит слой проекции, у которого есть камера.

   Все выборки сохраняются целиком, включая скрытые: по ним потом
   считают величины, ищут события и меняют правило видимости. В
   сегменты попадают лишь непрерывно видимые куски.

   Исключение описателя пробрасывается: invalid — это нормальный
   семантический ответ, а сбой расчёта — другое. */
function buildTrace(samples, describe){
  const out = { samples: [], segments: [] };
  let текущий = null;
  for (const выборка of samples){
    const о = describe(выборка);
    const точка = { parameter: выборка.parameter, value: выборка.value,
                    position: о.position === undefined ? null : о.position,
                    status: о.status,
                    reason: о.reason === undefined ? null : о.reason };
    out.samples.push(точка);
    if (точка.status === "visible"){
      if (!текущий){ текущий = { samples: [] }; out.segments.push(текущий); }
      текущий.samples.push(точка);
    } else текущий = null;
  }
  return out;
}

/* ── Границы (P1f) ───────────────────────────────────────────────────
   Два численных механизма, и оба уже трижды написаны в дереве руками:
   пересечение уровня и экстремум. Здесь они собраны в общее ядро,
   которое НЕ знает ни Солнца, ни высоты, ни горизонта, ни долготы —
   только скалярную функцию от числа.

   Разведка существующих искателей (F0): sunHorizonMoment и
   eclipticNodeMoment идут по суткам шагом 4 минуты, solarLongitudeDate —
   по году шагом в сутки; уточнение у всех троих одинаковое, деление
   пополам 24 раза; направление есть у первых двух. Отсюда и договор.

   Грубый проход и уточнение разведены намеренно: искать корень сразу на
   годовом промежутке — значит требовать от решателя догадливости.
   Вызывающая сторона знает масштаб своей задачи и задаёт шаг.

   Семантика однозначна: возвращается ПЕРВОЕ пересечение в порядке
   обхода. Не ближайшее, не любое — первое.

   Отсутствие решения — обычный ответ { found: false }, а не исключение:
   у полярного дня восхода нет, и это не поломка. А вот нечисло от
   вычисления — именно поломка, и она падает. Смешивать нельзя. */
/* Reject invalid domains before evaluating a caller's function. A step
   that cannot advance the floating-point parameter is not a search step. */
function validateSearchDomain(from, to, step){
  if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isFinite(step)
      || to < from || step <= 0 || (from < to && from + step <= from))
    throw new RangeError("invalid search domain: finite from <= to and advancing step > 0 required");
}

function findCrossing({ from, to, step, evaluate, level = 0, direction = "either" }){
  validateSearchDomain(from, to, step);
  const подходит = (было, стало) =>
    direction === "rising"  ? (было < level && стало >= level) :
    direction === "falling" ? (было >= level && стало < level) :
                              ((было < level) !== (стало < level));
  const значение = (x) => {
    const v = evaluate(x);
    if (!Number.isFinite(v))
      throw new Error(`findCrossing: вычисление дало ${v} при ${x}`);
    return v;
  };
  let x0 = from, v0 = значение(x0);
  if (v0 === level && direction !== "falling")
    return { found: true, parameter: x0, value: v0, bracket: [x0, x0] };
  while (x0 < to){
    const x1 = Math.min(x0 + step, to), v1 = значение(x1);
    if (подходит(v0, v1)){
      let л = x0, п = x1;
      for (let k = 0; k < 24; k++){
        const с = (л + п)/2;
        if ((значение(с) < level) === (v0 < level)) л = с; else п = с;
      }
      const x = (л + п)/2;
      return { found: true, parameter: x, value: значение(x), bracket: [x0, x1] };
    }
    if (x1 === x0) break;
    x0 = x1; v0 = v1;
  }
  return { found: false, reason: "no-crossing" };
}

/* Экстремум: грубым проходом находим лучшую точку и её соседей, затем
   золотое сечение — так же, как это уже сделано для кульминации.
   Вершина пологая, и брать её прямо из прохода значило бы ошибиться на
   минуты. */
function findExtremum({ from, to, step, evaluate, mode = "max" }){
  validateSearchDomain(from, to, step);
  const лучше = (a, b) => mode === "max" ? a > b : a < b;
  const значение = (x) => {
    const v = evaluate(x);
    if (!Number.isFinite(v))
      throw new Error(`findExtremum: вычисление дало ${v} при ${x}`);
    return v;
  };
  let лучшийX = from, лучшийV = значение(from), прежний = from;
  let левее = from, правее = Math.min(from + step, to);
  for (let x = Math.min(from + step, to); прежний < to; x = Math.min(x + step, to)){
    if (x <= прежний) throw new RangeError("findExtremum: step no longer advances");
    const v = значение(x);
    if (лучше(v, лучшийV)){ лучшийV = v; лучшийX = x; левее = прежний;
                            правее = Math.min(x + step, to); }
    прежний = x;
  }
  let a = левее, b = правее;
  const φ = (Math.sqrt(5) - 1)/2;
  for (let k = 0; k < 40; k++){
    const c = b - (b - a)*φ, d = a + (b - a)*φ;
    if (лучше(значение(c), значение(d))) b = d; else a = c;
  }
  const x = (a + b)/2, v = значение(x);
  return лучше(v, лучшийV) ? { found: true, parameter: x, value: v }
                           : { found: true, parameter: лучшийX, value: лучшийV };
}
