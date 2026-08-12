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
      /* Прямо по определению: H = S − α, и α непременно НА ДАТУ — той же
         дверью, которой считается положение звезды на карте. Обходной
         путь через высоту и азимут был хрупок: у зенита азимут вырожден,
         и звёзды, кульминирующие близко к нему, ломали бы поиск. */
      const э = экваториальныеЦели(spec.target, t);
      const S = lst(new Date(t), -state.observer.longitudeEastDeg);
      let H = S - э.ra;
      while (H > 12) H -= 24;
      while (H < -12) H += 24;
      return H;                         // часы, положительный к западу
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
  /* Угловое расстояние центров двух объектов. Это одна величина для
     затмений, прохождений, покрытий и обычных соединений. */
  "angular-separation": {
    period: null,
    eval: (t, spec) => угловоеРасстояние(spec.a, spec.b, t),
  },
};

/* Звезда на дату: каталог, собственное движение за прошедшие годы,
   прецессия к эпохе. Той же дверью считает и рисунок — расходиться им
   нельзя, иначе найденный миг не совпадёт с тем, что видно. */
function звездаНаДату(запись, д){
  const jd = julianDay(д);
  const лет = (jd - 2451545.0)/365.25;
  const i = запись.i;
  const ra = (i !== undefined && typeof starRAAt === "function")
    ? starRAAt(i, лет) : запись.ra;
  const dec = (i !== undefined && typeof starDecAt === "function")
    ? starDecAt(i, лет) : запись.dec;
  return j2000ToOfDate(ra, dec, jd);
}

/* Цели величин: тело, планета или звезда по имени. Одна дверь на все
   величины — иначе «Солнце» в одной величине и в другой считалось бы
   по-разному. */
/* Планета по машинному имени: одно место на оба пути — и на голые
   экваториальные координаты, и на видимый диск. Прежде один и тот же
   поиск по PLANETS_EN стоял дважды, и разойтись им ничего не мешало. */
function планетаЦели(target, jd){
  const i = PLANETS_EN.findIndex(n => n.toLowerCase() === String(target.name).toLowerCase());
  if (i < 0) return null;
  const q = planetPos(PLANETS[i], jd - 2451543.5, state.observer);
  return { i, ra:q.ra, dec:q.dec, dist:q.dist };
}

function экваториальныеЦели(target, t){
  const д = new Date(t);
  const jd = julianDay(д);
  if (!target || target.kind === "body"){
    const имя = (target && target.name) || "sun";
    if (имя === "sun"){ const с = sunPos(jd); return { ra: с.ra, dec: с.dec }; }
    if (имя === "moon"){ const м = moonSeen(jd, state.observer); return { ra: м.ra, dec: м.dec }; }
  }
  if (target.kind === "planet"){
    const п = планетаЦели(target, jd);
    if (п) return { ra: п.ra, dec: п.dec };
  }
  if (target.kind === "star"){
    /* Звезду ищем тем же поиском, что и человек в строке: одно место
       истины на имена. Дальше — общая дверь: собственное движение на
       эпоху и прецессия к дате, ровно как у нарисованной звезды. */
    const н = (typeof searchMatch === "function") ? searchMatch(target.name)[0] : null;
    if (н && н.ra !== undefined) return звездаНаДату(н, д);
  }
  /* Неизвестная цель прежде отдавала точку (0, 0) — законные координаты, и
     ошибка уходила молча: «Солнце» вместо машинного «sun» давало высоту
     около нуля, и сюжет с Солнцем в зените уверенно сообщал «тело низко над
     горизонтом». Ответ на непонятое имя — отказ, а не правдоподобное число. */
  throw new Error(`неизвестная цель: ${target && target.kind} «${target && target.name}»`);
}
function гдеНаНебе(target, t){
  const э = экваториальныеЦели(target, t);
  const ctx = deriveSkyContext(new Date(t), state.observer);
  /* Светила и планеты считаются на дату, звёзды — из каталога J2000:
     флаг говорит переводчику, прикладывать ли прецессию. Ошибись тут — и
     найденный миг разойдётся с тем, что нарисовано. */
  return horizontalIn(ctx, э.ra, э.dec, true);   // всё уже на дату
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


/* Наблюдаемая геометрия диска. Расстояния приведены к а.е., чтобы один
   и тот же front-test работал для Луны, планет и Солнца. Луна для
   земного наблюдателя топоцентрическая: без этого локальное солнечное
   затмение промахивается почти на градус. */
function дискЦели(target, t){
  const д = new Date(t), jd = julianDay(д);
  if (!target || target.kind === "body"){
    const имя = (target && target.name) || "sun";
    if (имя === "sun"){
      const q = sunSeen(jd, state.observer);
      return { ra:q.ra, dec:q.dec, distAu:q.R, radiusDeg:0.26667/q.R };
    }
    if (имя === "moon"){
      let q = moonSeen(jd, state.observer);
      if (state.observer.body === "earth")
        q = moonTopo(q, computeObserverFrame(state.observer, д));
      return { ra:q.ra, dec:q.dec, distAu:q.dist/AU_KM,
               radiusDeg:Math.atan(1737.4/q.dist)/D2R };
    }
  }
  if (target && target.kind === "planet"){
    const п = планетаЦели(target, jd);
    if (п) return { ra:п.ra, dec:п.dec, distAu:п.dist,
                    radiusDeg:Math.atan(PLANET_RADIUS_KM[п.i]/(п.dist*AU_KM))/D2R };
  }
  const q = экваториальныеЦели(target, t);
  return { ra:q.ra, dec:q.dec, distAu:Infinity, radiusDeg:0 };
}
function расстояниеМежду(A, B){
  const ar=A.ra*15*D2R, br=B.ra*15*D2R, ad=A.dec*D2R, bd=B.dec*D2R;
  const c = Math.sin(ad)*Math.sin(bd) + Math.cos(ad)*Math.cos(bd)*Math.cos(ar-br);
  return Math.acos(Math.max(-1,Math.min(1,c)))/D2R;
}
function угловоеРасстояние(a, b, t){ return расстояниеМежду(дискЦели(a,t), дискЦели(b,t)); }
function дискиВМиг(a,b,t){
  const A=дискЦели(a,t), B=дискЦели(b,t), separationDeg=расстояниеМежду(A,B);
  return { separationDeg, aRadiusDeg:A.radiusDeg, bRadiusDeg:B.radiusDeg,
           overlap: separationDeg < A.radiusDeg + B.radiusDeg,
           inner: separationDeg <= Math.abs(A.radiusDeg - B.radiusDeg),
           bInFront: B.distAu < A.distAu };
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
/* Приёмка найденного дна: годится ли этот минимум за событие. Таблица,
   как и ЗНАЧЕНИЯ, и по той же причине — решатель не должен знать ни
   затмений, ни прохождений, только имена условий.

   disc-overlap   диски пересеклись; front говорит, КТО обязан быть
                  ближе — иначе верхнее соединение сойдёт за прохождение.
   above-horizon  названное тело поднято над горизонтом наблюдателя.
                  Без него «местное затмение» перестаёт быть местным:
                  топоцентрика делает местной геометрию, а видимость —
                  нет, и из Москвы находилось затмение 12.08.2026 с
                  Солнцем на 5.8° НИЖЕ горизонта, то есть после заката.

   НАЗВАННАЯ УЗКАЯ ГРАНИЦА above-horizon: условие проверяется в НАЙДЕННЫЙ
   миг, то есть в максимум. Затмение, у которого максимум под горизонтом,
   а частная фаза захватывает восход или закат, будет пропущено. Ширить
   до «видно хоть когда-нибудь» — значит искать пересечение отрезка
   перекрытия с отрезком дня, и это отдельная задача. */
const ПРИЁМКА = {
  "disc-overlap": (spec, t, усл) => {
    const g = дискиВМиг(spec.value.a, spec.value.b, t);
    if (!g.overlap) return false;
    if (!усл.front) return true;
    return усл.front === "b" ? g.bInFront : !g.bInFront;
  },
  "above-horizon": (spec, t, усл) =>
    гдеНаНебе(усл.target, t).alt > (усл.altitudeDeg || 0),
};

function минимумПринят(spec, t){
  if (!spec.accept) return true;
  const список = Array.isArray(spec.accept) ? spec.accept : [spec.accept];
  return список.every(усл => {
    const п = ПРИЁМКА[усл && усл.op];
    return п ? п(spec, t, усл) : false;
  });
}

/* Ищем не глобальный минимум на десятилетиях, а первое локальное дно.
   Три соседних грубых отсчёта дают скобку; существующий findExtremum
   уточняет её. Если acceptance не прошёл, идём к следующему дну. */
function findMinimumInstant(spec, from){
  const step = ((spec.search && spec.search.stepSec) || 86400)*1000;
  const limit = ((spec.search && spec.search.maxDays) || 400)*86400000;
  const dir = spec.search && spec.search.direction === "past" ? -1 : 1;
  const f = t => evalValue(spec.value, t);
  let a=+from, va=f(a), b=a+dir*step, vb=f(b);
  for (let c=b+dir*step; Math.abs(c-+from)<=limit; c+=dir*step){
    const vc=f(c);
    if (vb <= va && vb <= vc){
      const lo=Math.min(a,c), hi=Math.max(a,c);
      const x=findExtremum({from:lo,to:hi,step:step,evaluate:f,mode:"min"}).parameter;
      if (минимумПринят(spec,x)) return new Date(Math.round(x));
    }
    a=b; va=vb; b=c; vb=vc;
  }
  return null;
}

function findEvent(spec, from){
  if (!spec || !spec.op) return null;
  if (spec.observerBody && state.observer.body !== spec.observerBody) return null;
  if (spec.op === "now") return new Date(+from);
  if (spec.op === "crossing") return findCrossingInstant(spec, +from);
  if (spec.op === "minimum") return findMinimumInstant(spec, +from);
  return null;
}
