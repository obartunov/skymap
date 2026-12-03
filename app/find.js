/* Application adapter. Only this boundary may choose the displayed site.
   Explicit observers bypass UI state; each operation owns a context. */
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

function resolveFindStar(name, date){
  const entry = searchMatch(name)[0];
  return entry && entry.ra !== undefined ? звездаНаДату(entry, date) : null;
}
function контекстПоиска(observer = наблюдательПоказа(state)){
  return createFindContext(observer, resolveFindStar);
}
function evalValue(spec, t, observer){ return evalValueIn(spec, t, контекстПоиска(observer)); }
function findEvent(spec, from, observer){ return findEventIn(spec, from, контекстПоиска(observer)); }
function findCrossingInstant(spec, from, observer){ return findCrossingInstantIn(spec, from, контекстПоиска(observer)); }
function observableInstant(spec, t, observer){ return observableInstantIn(spec, t, контекстПоиска(observer)); }
function classifyEvent(spec, t, observer){ return classifyEventIn(spec, t, контекстПоиска(observer)); }
function гдеНаНебе(target, t, observer){ return гдеНаНебеIn(target, t, контекстПоиска(observer)); }
function дискиВМиг(a, b, t, observer){ return дискиВМигIn(a, b, t, контекстПоиска(observer)); }
