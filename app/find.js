/* ══════════════════════════════════════════════════════════════════
   Поиск сроков: условие данными, решатель один

   Прежде каждое «когда это бывает» было своей веткой кода: восход
   Солнца — одна, равноденствие — другая, стояние планеты — третья.
   Новое событие требовало нового алгоритма, хотя по сути все они —
   одно и то же: некоторая величина проходит через своё значение.

   Теперь событие описывает УСЛОВИЕ:

     { op: "crossing",
       value: { op: "altitude", target: { kind: "body", name: "sun" } },
       target: 0, direction: "increasing" }

   а решатель один и не знает ни Солнца, ни равноденствий: он умеет
   считать величину в заданный миг и искать, где она пересекает
   значение. Восход и заход отличаются словом direction, а не двумя
   алгоритмами.

   Три слоя разведены нарочно: рецепт (что показать и рассказать),
   явление (вычисляемая геометрия, phenomena.json) и вот этот искатель
   (условие → миг). Он ничего не знает ни о рецептах, ни об экране.
   ══════════════════════════════════════════════════════════════════ */

/* Величины. У каждой — как считать и, если она угловая, её период:
   долгота 359° и 1° отстоят на два градуса, а не на 358, и знать об
   этом должен решатель, а не автор рецепта. */
const ЗНАЧЕНИЯ = {
  /* Долгота Солнца по эклиптике — то, чем определяются равноденствия и
     солнцестояния. */
  "solar-longitude": {
    period: 360,
    eval: (t) => solarLon(new Date(t)),
  },
  /* Высота над горизонтом: восходы, заходы, кульминации по высоте. */
  "altitude": {
    period: null,
    eval: (t, spec) => гдеНаНебе(spec.target, t).alt,
  },
  /* Часовой угол: ноль — прохождение меридиана, то есть тот самый миг,
     когда объект стоит выше всего.

     Считается H = S − α, и оба непременно в ОДНОЙ системе: звёздное
     время отсчитывается от точки равноденствия ДАТЫ, поэтому и α берём
     на дату — ту же, которой пользуется геометрия карты. Возьми
     каталожное J2000 — и на Бетельгейзе разойдётся на минуту, а на
     тысячелетиях на часы. */
  "hour-angle": {
    period: 24,
    eval: (t, spec) => {
      /* Считаем часовой угол из ТОГО ЖЕ положения на небе, которое
         рисует карта: высота и азимут приходят из общей двери, а
         прецессия и собственные движения уже учтены в ней. Так снимается
         главная ловушка: взяли бы каталожное α от J2000 при звёздном
         времени даты — и разошлось бы на минуту у Бетельгейзе и на часы
         на тысячелетиях. */
      const п = гдеНаНебе(spec.target, t);
      const φ = state.observer.latitudeDeg*D2R;
      const A = п.az*D2R, h = п.alt*D2R;
      const H = Math.atan2(-Math.sin(A)*Math.cos(h),
                           Math.sin(h)*Math.cos(φ) - Math.cos(h)*Math.sin(φ)*Math.cos(A));
      return H/D2R/15;                  // часы, положительный к западу
    },
  },
  /* Скорость по долготе: ноль — стояние планеты, то есть поворот с
     прямого движения на попятное. Отдельного события «стояние» не
     нужно: это нулевое пересечение производной. Считаем разностью —
     собственной производной у нашей астрономии нет. */
  "ecliptic-longitude-rate": {
    period: null,
    eval: (t, spec) => {
      const ч = 12*3600000;
      const a = эклиптическаяДолгота(spec.target, t - ч);
      const b = эклиптическаяДолгота(spec.target, t + ч);
      let δ = b - a;
      while (δ > 180) δ -= 360;
      while (δ < -180) δ += 360;
      return δ;                       // градусов за сутки
    },
  },
  /* Широта по эклиптике: ноль — узел орбиты. */
  "ecliptic-latitude": {
    period: null,
    eval: (t, spec) => эклиптическаяШирота(spec.target, t),
  },
};

/* Цели величин: тело, планета или звезда по имени. Одна дверь на все
   величины — иначе «Солнце» в одной величине и в другой считалось бы
   по-разному. */
function экваториальныеЦели(target, t){
  const д = new Date(t);
  const jd = julianDay(д);
  if (!target || target.kind === "body"){
    const имя = (target && target.name) || "sun";
    if (имя === "sun"){ const с = sunPos(jd); return { ra: с.ra, dec: с.dec }; }
    if (имя === "moon"){ const м = moonSeen(jd, state.observer); return { ra: м.ra, dec: м.dec }; }
  }
  if (target.kind === "planet"){
    const i = PLANETS_EN.findIndex(n => n.toLowerCase() === String(target.name).toLowerCase());
    if (i >= 0){
      const q = planetPos(PLANETS[i], jd - 2451543.5, state.observer);
      return { ra: q.ra, dec: q.dec };
    }
  }
  if (target.kind === "star"){
    /* Звезду ищем тем же поиском, что и человек в строке: одно место
       истины на имена. Координаты каталожные (J2000) — прецессию и
       собственное движение приложит общий переводчик ниже. */
    const н = (typeof searchMatch === "function") ? searchMatch(target.name)[0] : null;
    if (н && н.ra !== undefined) return { ra: н.ra, dec: н.dec, j2000: true };
  }
  return { ra: 0, dec: 0 };
}
function гдеНаНебе(target, t){
  const э = экваториальныеЦели(target, t);
  const ctx = deriveSkyContext(new Date(t), state.observer);
  /* Светила и планеты считаются на дату, звёзды — из каталога J2000:
     флаг говорит переводчику, прикладывать ли прецессию. Ошибись тут — и
     найденный миг разойдётся с тем, что нарисовано. */
  return horizontalIn(ctx, э.ra, э.dec, !э.j2000);
}
function эклиптическаяДолгота(target, t){
  const э = экваториальныеЦели(target, t);
  const jd = julianDay(new Date(t));
  const eps = obliq((jd - 2451545)/36525);
  const ra = э.ra*15*D2R, dec = э.dec*D2R;
  const x = Math.cos(dec)*Math.cos(ra);
  const y = Math.cos(dec)*Math.sin(ra)*Math.cos(eps) + Math.sin(dec)*Math.sin(eps);
  return ((Math.atan2(y, x)/D2R)%360 + 360)%360;
}
function эклиптическаяШирота(target, t){
  const э = экваториальныеЦели(target, t);
  const jd = julianDay(new Date(t));
  const eps = obliq((jd - 2451545)/36525);
  const ra = э.ra*15*D2R, dec = э.dec*D2R;
  return Math.asin(Math.sin(dec)*Math.cos(eps)
                 - Math.cos(dec)*Math.sin(ra)*Math.sin(eps))/D2R;
}

/* Значение величины в миг. Наружу — одной дверью: и решатель, и стенды. */
function evalValue(spec, t){
  const в = ЗНАЧЕНИЯ[spec && spec.op];
  if (!в) return NaN;
  return в.eval(+t, spec);
}

/* Отклонение от цели с учётом периода: у угловых величин 359° и 1°
   рядом, а не в 358 градусах друг от друга. */
function отклонение(spec, t, target){
  const в = ЗНАЧЕНИЯ[spec.op];
  let δ = evalValue(spec, t) - target;
  if (в && в.period){
    const п = в.period;
    while (δ > п/2) δ -= п;
    while (δ < -п/2) δ += п;
  }
  return δ;
}

/* ── Решатель ─────────────────────────────────────────────────────────
   Грубый проход, ловля смены знака в нужную сторону, уточнение
   делением пополам. Он не знает ни Солнца, ни равноденствий: только
   величину, цель и направление. */
const ШАГ_ПОИСКА_МС = 4*60000;          // грубый шаг: четыре минуты
const ТОЧНОСТЬ_МС = 1000;               // до секунды — глазу и небу довольно

function findCrossingInstant(spec, from){
  const шаг = (spec.search && spec.search.stepSec) ? spec.search.stepSec*1000 : ШАГ_ПОИСКА_МС;
  const предел = ((spec.search && spec.search.maxDays) || 400)*86400000;
  const назад = spec.search && spec.search.direction === "past";
  const знак = назад ? -1 : 1;
  const цель = spec.target || 0;
  let t0 = +from, f0 = отклонение(spec.value, t0, цель);
  for (let t = t0 + знак*шаг; Math.abs(t - +from) <= предел; t += знак*шаг){
    const f = отклонение(spec.value, t, цель);
    const вверх = f0 < 0 && f >= 0, вниз = f0 > 0 && f <= 0;
    const годится = spec.direction === "decreasing" ? вниз
                  : spec.direction === "either" ? (вверх || вниз) : вверх;
    if (годится && Math.abs(f - f0) < (ЗНАЧЕНИЯ[spec.value.op].period || Infinity)/4){
      /* Делим пополам до секунды: дальше уточнять нечего — сцена
         строится по мигу, а не по микросекунде. */
      let a = Math.min(t0, t), b = Math.max(t0, t);
      while (b - a > ТОЧНОСТЬ_МС){
        const c = (a + b)/2;
        const fc = отклонение(spec.value, c, цель);
        const левое = отклонение(spec.value, a, цель);
        if ((левое < 0) === (fc < 0)) a = c; else b = c;
      }
      return new Date(Math.round((a + b)/2));
    }
    t0 = t; f0 = f;
  }
  return null;
}

/* Событие по описанию: op решает, что делать, и ветвиться по имени
   события здесь нельзя — только по оператору. */
function findEvent(spec, from){
  if (!spec || !spec.op) return null;
  if (spec.op === "now") return new Date(+from);
  if (spec.op === "crossing") return findCrossingInstant(spec, +from);
  return null;
}
