/* ══════════════════════════════════════════════════════════════════
   Толкователь описаний явлений

   Явление больше не пишется кодом. Оно описывается в data/phenomena.json
   набором готовых понятий — что вычислять (цель), по чему пробегать
   (область), что считать видимым (видимость) и как это складывать
   (оператор). Здесь только исполнение этих понятий: ни одного имени
   явления, ни одной ветки по id, ни одной формулы из данных.

   Что в данных ЗАПРЕЩЕНО и потому здесь не поддержано: имена функций,
   выражения, строки для eval, свои ключи кэша, поля под одно явление.
   Единственная ссылочная запись — «$привязка.поле»: это чтение поля,
   а не вычисление.

   Материализация и кэш не переписаны: толкователь СОБИРАЕТ из описания
   тот же объект (значения / положение / описатель / ключ), который
   замороженный движок уже умеет исполнять. Ключ кэша строится здесь по
   смысловым входам — в данных его нет и быть не может.
   ══════════════════════════════════════════════════════════════════ */

/* Ошибка описания — управляемая: кадр от неё не падает, показ гаснет,
   а человек получает внятную причину. */
function ошибкаОписания(текст){
  const e = new Error(текст); e.описание = true; return e;
}

/* Единственная ссылочная запись: чтение поля из среды. Никаких
   выражений — «$hour.instant» это среда.hour.instant и ничего больше. */
function разрешить(значение, среда){
  if (typeof значение !== "string" || значение[0] !== "$") return значение;
  let v = среда;
  for (const к of значение.slice(1).split(".")){
    if (v == null) return undefined;
    v = v[к];
  }
  return v;
}
function миг(v){ return v instanceof Date ? v.getTime() : +v; }

/* ── Цели ─────────────────────────────────────────────────────────────
   Цель отвечает на один вопрос: где она в этот миг. Тела, планеты,
   выбранная человеком звезда и точка эклиптики — всё через ту же
   астрономию, что и кадр. */
const ПЛАНЕТЫ_ПО_ИМЕНИ = { mercury:"Меркурий", venus:"Венера", mars:"Марс",
  jupiter:"Юпитер", saturn:"Сатурн", uranus:"Уран", neptune:"Нептун" };
const ВИДЫ_ЦЕЛЕЙ = ["body", "planet", "selected-star", "ecliptic-point"];

function координатыЦели(оп, среда){
  const вид = оп && оп.kind;
  if (вид === "body" && оп.name === "sun")
    return (obs, t) => ({ ...sunSeen(julianDay(t), obs), now: true });
  if (вид === "body" && оп.name === "moon")
    return (obs, t) => ({ ...moonSeen(julianDay(t), obs), now: true });
  if (вид === "body") throw ошибкаОписания(`тело «${оп.name}» не описано`);
  if (вид === "planet"){
    const P = PLANETS.find(p => p[0] === ПЛАНЕТЫ_ПО_ИМЕНИ[оп.name]);
    if (!P) throw ошибкаОписания(`планета «${оп.name}» не описана`);
    return (obs, t) => ({ ...planetPos(P, julianDay(t) - 2451543.5, obs), now: true });
  }
  if (вид === "selected-star"){
    const з = выбраннаяЦель();
    if (!з || з.ra === undefined || з.dec === undefined)
      throw ошибкаОписания("звезда не выбрана: наведись на звезду и повтори");
    /* каталожные координаты — J2000, поэтому now:false */
    return () => ({ ra: з.ra, dec: з.dec, now: false });
  }
  if (вид === "ecliptic-point"){
    const λ = разрешить(оп.longitudeDeg, среда);
    if (typeof λ !== "number") throw ошибкаОписания("точке эклиптики не дана долгота");
    return (obs, t) => {
      const eps = obliq((julianDay(t) - 2451545)/36525), l = λ*D2R;
      return { ra: ((Math.atan2(Math.sin(l)*Math.cos(eps), Math.cos(l))/D2R/15)%24+24)%24,
               dec: Math.asin(Math.sin(l)*Math.sin(eps))/D2R, now: true };
    };
  }
  throw ошибкаОписания(`цель «${вид}» не описана`);
}
function положениеЦели(оп, среда){
  const где = координатыЦели(оп, среда);
  return (observer, мс) => {
    const t = new Date(мс);
    const ctx = deriveSkyContext(t, observer);
    const к = где(observer, t);
    return horizontalIn(ctx, к.ra, к.dec, к.now);
  };
}

/* Величина для решателя границ: высота цели или долгота Солнца. */
function величинаОписания(оп, ctx, среда){
  if (!оп) throw ошибкаОписания("событию не задана величина");
  if (оп.kind === "altitude"){
    const где = положениеЦели(оп.target, среда);
    return (мс) => где(ctx.observer, мс).alt;
  }
  if (оп.kind === "solar-longitude") return (мс) => solarLon(new Date(мс));
  throw ошибкаОписания(`величина «${оп.kind}» не описана`);
}

/* ── Области ──────────────────────────────────────────────────────────
   Область даёт значения параметра и говорит, чем они являются: мигами
   («мгновение») или самими величинами («значение»), как долгота у точки
   эклиптики. Здесь же — ключ области для кэша: только смысловые входы,
   без камеры. */
const ВИДЫ_ОБЛАСТЕЙ = ["range", "local-day", "local-year-days", "local-month-days",
                       "local-day-hours", "solar-longitude-crossings",
                       "observer-latitudes", "event-series"];

function местныйМесяц(observer, instant){
  const d = new Date(instant.getTime() + сдвигДолготы(observer));
  return { год: d.getUTCFullYear(), месяц: d.getUTCMonth() };
}
function якорь(оп, ctx, среда){
  const v = разрешить(оп.anchor, среда);
  return v === undefined ? ctx.instant.getTime() : миг(v);
}

function область(оп, ctx, среда){
  const вид = оп && оп.kind;
  const наб = ctx.observer;
  if (вид === "range"){
    const out = [];
    for (let v = оп.start; v <= оп.stop; v += оп.step) out.push(v);
    return { значения: out, какПараметр: "значение",
             ключ: `range:${оп.start}:${оп.stop}:${оп.step}` };
  }
  if (вид === "local-day"){
    const а = якорь(оп, ctx, среда);
    const полночь = местнаяПолночь(наб, new Date(а));
    const шаг = оп.stepSec*1000;
    let от = полночь, до = полночь + 86400000, границы = false;
    if (оп.bounds && оп.bounds.kind === "crossing-pair"){
      const значение = величинаОписания(оп.bounds.quantity, ctx, среда);
      const общее = { from: полночь, to: полночь + 86400000,
                      step: (оп.bounds.bracketSec||240)*1000,
                      evaluate: значение, level: оп.bounds.levelDeg || 0 };
      const a = findCrossing({ ...общее, direction: "rising" });
      const b = findCrossing({ ...общее, direction: "falling" });
      if (a.found && b.found){
        от = Math.min(a.parameter, b.parameter);
        до = Math.max(a.parameter, b.parameter);
        границы = true;
      } else if (оп.bounds.noCrossing === "skip"){
        return { значения: [], какПараметр: "мгновение",
                 ключ: `day:${местныеСутки(наб, new Date(а))}:${оп.stepSec}:пусто` };
      }
      /* «full-domain» — полные сутки: полярный день и полярная ночь
         различает не выборка, а видимость каждой точки */
    }
    const out = границы ? [от] : [];
    for (let t = границы ? от + шаг : от; t < до; t += шаг) out.push(t);
    out.push(до);
    return { значения: out, какПараметр: "мгновение",
             ключ: `day:${местныеСутки(наб, new Date(а))}:${оп.stepSec}:`
                 + `${оп.bounds ? оп.bounds.levelDeg + ":" + оп.bounds.bracketSec : "-"}` };
  }
  if (вид === "local-year-days" || вид === "local-month-days"){
    const а = якорь(оп, ctx, среда);
    const час = (оп.atLocalMeanHour || 0)*3600000;
    const шаг = (оп.stepDays || 1)*86400000;
    let начало, конец, метка;
    if (вид === "local-year-days"){
      начало = началоМестногоГода(наб, new Date(а)) + час;
      конец = Date.UTC(местныйГод(наб, new Date(а)) + 1, 0, 1) - сдвигДолготы(наб);
      метка = `year:${местныйГод(наб, new Date(а))}`;
    } else {
      const м = местныйМесяц(наб, new Date(а));
      начало = Date.UTC(м.год, м.месяц, 1) - сдвигДолготы(наб) + час;
      конец  = Date.UTC(м.год, м.месяц + 1, 1) - сдвигДолготы(наб);
      метка = `month:${м.год}-${м.месяц}`;
    }
    const out = [];
    for (let t = начало; t < конец; t += шаг) out.push(t);
    return { значения: out, какПараметр: "мгновение",
             ключ: `${метка}:${оп.atLocalMeanHour||0}:${оп.stepDays||1}` };
  }
  if (вид === "local-day-hours"){
    const а = якорь(оп, ctx, среда);
    const полночь = местнаяПолночь(наб, new Date(а));
    return { значения: (оп.hours||[]).map(h => ({ hour: h, instant: полночь + h*3600000 })),
             какПараметр: "привязка",
             ключ: `hours:${местныеСутки(наб, new Date(а))}:${(оп.hours||[]).join(",")}` };
  }
  if (вид === "solar-longitude-crossings"){
    const а = якорь(оп, ctx, среда);
    const начало = началоМестногоГода(наб, new Date(а));
    const значения = (оп.values||[]).map(з => {
      const срок = findCrossing({
        from: начало, to: начало + 400*86400000, step: 86400000,
        evaluate: (мс) => {
          let р = solarLon(new Date(мс)) - з.deg;
          while (р > 180) р -= 360;
          while (р < -180) р += 360;
          return р;                       // обёртка вокруг 0/360 — дело величины
        },
        level: 0, direction: "rising" });
      return { ...з, instant: срок.found ? срок.parameter : начало };
    });
    return { значения, какПараметр: "привязка",
             ключ: `sol:${местныйГод(наб, new Date(а))}:`
                 + `${(оп.values||[]).map(з => з.deg).join(",")}` };
  }
  if (вид === "observer-latitudes"){
    return { значения: (оп.values||[]).map(з => ({ ...з })), какПараметр: "привязка",
             ключ: `lat:${(оп.values||[]).map(з => з.deg).join(",")}` };
  }
  if (вид === "event-series"){
    const внутри = область(оп.over, ctx, среда);
    const с = оп.event || {};
    const значение = величинаОписания(с.quantity, ctx, среда);
    const сдвиг = (оп.offsetSec || 0)*1000;
    const out = [];
    for (const v of внутри.значения){
      const t = внутри.какПараметр === "привязка" ? миг(v.instant) : миг(v);
      const полночь = местнаяПолночь(наб, new Date(t));
      const срок = findCrossing({ from: полночь, to: полночь + 86400000,
                                  step: (с.bracketSec || 240)*1000,
                                  evaluate: значение, level: с.levelDeg || 0,
                                  direction: с.direction || "rising" });
      if (срок.found) out.push(срок.parameter + сдвиг);
      else if (оп.onMissing !== "skip") out.push(t + сдвиг);
    }
    return { значения: out, какПараметр: "мгновение",
             ключ: `event:${внутри.ключ}:${с.levelDeg||0}:${с.direction||"rising"}:`
                 + `${оп.offsetSec||0}:${оп.onMissing||"full"}` };
  }
  throw ошибкаОписания(`область «${вид}» не описана`);
}

/* ── Видимость ──────────────────────────────────────────────────────── */
const ВИДЫ_ВИДИМОСТИ = ["altitude", "always"];
/* Порог видимости пишется числом ИЛИ ИМЕНЕМ. Имя — когда за числом
   стоит понятие, а не произвольный градус: «sunrise» это стандартные
   −0°50′ для центра Солнца, в которых сложены радиус диска и средняя
   рефракция. Держать это число в данных семью копиями значило бы завести
   семь независимых определений восхода; хозяин у него один, в
   астрономии (SUN_RISE_ALT_DEG).
   Само число берётся В МИГ ОБРАЩЕНИЯ, а не при заводе таблицы: описания
   явлений разбираются раньше, чем считается небо, и связывать их
   загрузку с порядком файлов незачем. */
const ИМЕНА_ПОРОГОВ = ["sunrise"];
function порогВысоты(зн){
  if (typeof зн === "string"){
    if (зн === "sunrise") return SUN_RISE_ALT_DEG;
    throw ошибкаОписания(`порог высоты «${зн}» не описан`);
  }
  return зн || 0;
}
function видимостьОписания(оп){
  if (!оп || оп.kind === "always")
    return (s) => ({ position: { altitude: s.value.alt, azimuth: s.value.az },
                     status: "visible", reason: null });
  if (оп.kind === "altitude")
    return видимостьПоВысоте(порогВысоты(оп.minDeg), оп.toleranceDeg || 0);
  throw ошибкаОписания(`видимость «${оп.kind}» не описана`);
}

/* ── Операторы ────────────────────────────────────────────────────────
   trace и locus для исполнения одно и то же — упорядоченная выборка,
   ставшая траекторией; разница в смысле, а не в механике, и потому в
   коде её нет. sweep пробегает внешний параметр, group складывает
   несколько путей. */
const ОПЕРАТОРЫ = ["trace", "locus", "sweep", "group"];

function путьОписания(узел, ctx, среда, метка){
  const о = область(узел.domain, ctx, среда);
  const вид = видимостьОписания(узел.visibility);
  const поЗначению = о.какПараметр === "значение";
  const опр = {
    id: метка,
    значения: () => о.значения,
    положение: () => (v) => {
      const среда2 = поЗначению ? { ...среда, sample: v } : среда;
      return положениеЦели(узел.target, среда2)(
        ctx.observer, поЗначению ? ctx.instant.getTime() : миг(v));
    },
    описатель: () => вид,
    ключ: () => "",     // ключ строит толкователь целиком, снаружи
  };
  return { trace: траекторияЯвления(опр, ctx),
           styleRole: разрешить(узел.styleRole, среда) };
}

/* Подмена контекста на время ветки: «with» меняет наблюдателя или миг,
   и это единственный способ описать «то же самое, но на другой широте»
   или «в другой час». Исходный контекст не трогается. */
function сКонтекстом(с, ctx, среда){
  if (!с) return ctx;
  let out = { observer: ctx.observer, instant: ctx.instant };
  for (const поле in с){
    const v = разрешить(с[поле], среда);
    if (поле === "instant") out.instant = new Date(миг(v));
    else if (поле.startsWith("observer."))
      out.observer = { ...out.observer, [поле.slice(9)]: v };
    else throw ошибкаОписания(`подмена «${поле}» не описана`);
  }
  return out;
}

function путиУзла(узел, ctx, среда, метка){
  const оп = узел && узел.op;
  if (оп === "trace" || оп === "locus") return [путьОписания(узел, ctx, среда, метка)];
  if (оп === "group")
    return (узел.items||[]).flatMap((и, k) => путиУзла(и, ctx, среда, `${метка}/${k}`));
  if (оп === "sweep"){
    const о = область(узел.over, ctx, среда);
    const имя = узел.as || "item";
    return о.значения.flatMap((б, k) => {
      const среда2 = { ...среда, [имя]: б };
      return путиУзла(узел.emit, сКонтекстом(узел.with, ctx, среда2), среда2, `${метка}/${k}`);
    });
  }
  throw ошибкаОписания(`оператор «${оп}» не описан`);
}

/* ── Ключ кэша ────────────────────────────────────────────────────────
   Строится ЗДЕСЬ и только здесь: имя описания, наблюдатель, все области
   со своими смысловыми входами, цели и правила видимости. Камеры в нём
   нет — от неё явление не зависит. В данных ключа нет: сочинённый
   вручную ключ однажды забыл бы про новый вход. */
function ключУзла(узел, ctx, среда){
  const части = [узел.op];
  if (узел.target) части.push(целевойКлюч(узел.target));
  if (узел.domain) части.push(область(узел.domain, ctx, среда).ключ);
  if (узел.visibility) части.push(JSON.stringify(узел.visibility));
  if (узел.with) части.push(JSON.stringify(узел.with));
  if (узел.over){
    const о = область(узел.over, ctx, среда);
    части.push(о.ключ);
    /* внутренняя ветка описывается тем же обходом; привязки уже учтены
       ключом внешней области */
    части.push(ключУзла(узел.emit, ctx, { ...среда, [узел.as || "item"]: о.значения[0] }));
  }
  if (узел.items) for (const и of узел.items) части.push(ключУзла(и, ctx, среда));
  return части.join("|");
}
function целевойКлюч(оп){
  if (оп.kind === "selected-star"){
    const з = выбраннаяЦель();
    return `star:${з ? (з.name || `${з.ra},${з.dec}`) : "нет"}`;
  }
  return `${оп.kind}:${оп.name !== undefined ? оп.name : оп.longitudeDeg}`;
}

/* ── Реестр описаний ──────────────────────────────────────────────────
   Разбор один раз при загрузке. Негодное описание НЕ регистрируется и
   называет причину: пусть его не будет в списке, чем оно уронит кадр. */
const ОПИСАНИЯ = new Map();          // id и псевдонимы → описание
const ОПИСАНИЯ_СПИСОК = [];
const ОПИСАНИЯ_ОТВЕРГНУТЫЕ = [];

function проверитьУзел(узел, путь){
  if (!узел || typeof узел !== "object") return `${путь}: узел не объект`;
  if (!ОПЕРАТОРЫ.includes(узел.op)) return `${путь}: оператор «${узел.op}» не описан`;
  if (узел.op === "trace" || узел.op === "locus"){
    if (!узел.target || !ВИДЫ_ЦЕЛЕЙ.includes(узел.target.kind))
      return `${путь}: цель «${узел.target && узел.target.kind}» не описана`;
    if (!узел.domain || !ВИДЫ_ОБЛАСТЕЙ.includes(узел.domain.kind))
      return `${путь}: область «${узел.domain && узел.domain.kind}» не описана`;
    if (узел.visibility && !ВИДЫ_ВИДИМОСТИ.includes(узел.visibility.kind))
      return `${путь}: видимость «${узел.visibility.kind}» не описана`;
    if (узел.visibility && typeof узел.visibility.minDeg === "string"
        && !ИМЕНА_ПОРОГОВ.includes(узел.visibility.minDeg))
      return `${путь}: порог высоты «${узел.visibility.minDeg}» не описан`;
    return null;
  }
  if (узел.op === "group"){
    if (!Array.isArray(узел.items) || !узел.items.length) return `${путь}: группа пуста`;
    for (let i = 0; i < узел.items.length; i++){
      const б = проверитьУзел(узел.items[i], `${путь}/${i}`);
      if (б) return б;
    }
    return null;
  }
  if (!узел.over || !ВИДЫ_ОБЛАСТЕЙ.includes(узел.over.kind))
    return `${путь}: обход «${узел.over && узел.over.kind}» не описан`;
  return проверитьУзел(узел.emit, `${путь}/emit`);
}

function загрузитьОписания(файл){
  ОПИСАНИЯ.clear(); ОПИСАНИЯ_СПИСОК.length = 0; ОПИСАНИЯ_ОТВЕРГНУТЫЕ.length = 0;
  for (const оп of (файл && файл.phenomena) || []){
    const беда = !оп.id ? "нет id"
               : ОПИСАНИЯ.has(оп.id) ? "имя занято"
               : проверитьУзел(оп.geometry, "geometry");
    if (беда){ ОПИСАНИЯ_ОТВЕРГНУТЫЕ.push({ id: оп.id || "(без имени)", беда }); continue; }
    ОПИСАНИЯ.set(оп.id, оп);
    ОПИСАНИЯ_СПИСОК.push(оп);
    for (const п of оп.aliases || []) if (!ОПИСАНИЯ.has(п)) ОПИСАНИЯ.set(п, оп);
  }
  return ОПИСАНИЯ_ОТВЕРГНУТЫЕ;
}

/* Пути описания: единственная дверь наружу. Кэш — общий, ключ смысловой. */
/* ── Чем показывать: линией или точками ───────────────────────────────
   Геометрия от этого не меняется ни на шаг: те же значения, та же
   траектория, та же проекция. Меняется одно — соединять ли соседние точки.

   Различие завелось под давлением SKY-1.4: у ряда восходов Луны ВСЕ точки
   лежат на высоте ноль, ломаная через них идёт ровно по линии горизонта
   и сливается с ней. Считалось верно, рисовалось честно, а увидеть было
   нечего. Для последовательности отдельных СОБЫТИЙ линия и не нужна: между
   вчерашним и сегодняшним восходом Луна по горизонту не ползла.

   Слово живёт в presentation описания, рядом с видом и зумом, а не в
   геометрии: это про показ. Значений ровно два, чужое — отказ, а не
   молчаливая линия. */
const ВИДЫ_ПОКАЗА = ["line", "points"];
function видПоказа(оп){
  const k = (оп.presentation && оп.presentation.kind) || "line";
  if (!ВИДЫ_ПОКАЗА.includes(k))
    throw ошибкаОписания(`неизвестный вид показа «${k}»`);
  return k;
}
function путиОписания(id, ctx){
  const оп = ОПИСАНИЯ.get(id);
  if (!оп) throw ошибкаОписания(`явление «${id}» не описано`);
  const kind = видПоказа(оп);
  const ключ = наблюдательКлюч(ctx.observer) + "|" + ключУзла(оп.geometry, ctx, { context: ctx });
  const пути = кэшированное(оп.id, ключ,
    () => путиУзла(оп.geometry, ctx, { context: ctx }, оп.id));
  return kind === "line" ? пути : пути.map(п => ({ ...п, kind }));
}

загрузитьОписания(window.PHENOMENA);
