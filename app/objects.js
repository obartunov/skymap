/* ══════════════════════════════════════════════════════════════════
   OBJECT-FINDER-1: найти объект — это не то же самое, что увидеть его
   ══════════════════════════════════════════════════════════════════

   Три вопроса, которые до сих пор путались в одном ответе:

     существует ли объект вообще        каталог
     где он в выбранный миг             эфемерида
     поднят ли он над горизонтом ОТСЮДА местная геометрия
     можно ли его сейчас наблюдать      условия

   «Я нашёл Борисова» и «я могу сейчас увидеть Борисова из Кисловодска» —
   разные утверждения, и интерфейс обязан говорить их порознь. Поэтому
   дорога односторонняя и без коротких путей:

     searchCatalog(запрос)
        ↓
     канонический объект
        ↓
     выбор появления / орбитального решения
        ↓
     положение на выбранный миг
        ↓
     местная геометрия для наблюдателя
        ↓
     условия наблюдения
        ↓
     показ

   Функции вида searchVisibleObjects здесь нет и быть не должно: поиск,
   отфильтрованный по видимости, отвечает не на тот вопрос, который
   задали. */

/* ── ПОИСК ────────────────────────────────────────────────────────────
   Договор: результат НЕ зависит ни от даты, ни от наблюдателя, ни от
   горизонта, ни от дневного света, ни от предела величин, ни от
   включённых слоёв, ни от камеры. Указатель построен один раз из
   каталогов и с тех пор не знает о состоянии карты вовсе.

   Это отдельная дверь, а не второе имя searchMatch: у договора должно
   быть место, к которому привязан стенд, иначе однажды в поиск втечёт
   фильтр по видимости и никто этого не заметит. */
function searchCatalog(запрос){
  return searchMatch(запрос);
}
/* Канонический объект по любому его имени. Один объект — одна запись;
   «2I», «Борисов» и «C/2019 Q4» обязаны сойтись в одно. */
function canonicalComet(запрос){
  const q = String(запрос || "").trim().toLowerCase();
  if (!q) return null;
  for (const c of COMETS){
    const имена = [c.id, c.name && c.name.ru, c.name && c.name.en, ...(c.aliases || [])];
    for (const имя of имена){
      if (!имя) continue;
      const n = String(имя).toLowerCase();
      if (n === q || n.replace(/[\s/'’-]/g, "") === q.replace(/[\s/'’-]/g, "")) return c.id;
    }
  }
  const н = searchCatalog(запрос).find(e => e.kind === "комета");
  return н ? н.comet : null;
}

/* ── СОСТОЯНИЕ НАЙДЕННОГО ─────────────────────────────────────────────
   Ни одного `visible: true/false` — и ни одного перечисления, которое
   сворачивало бы геометрию и небо в «наблюдаемость».

   Такое перечисление незаметно возвращает ту же ложь, ради устранения
   которой всё и затевалось. «Над горизонтом на тёмном небе» — это не
   степень видимости, это два независимых факта плюс третий, которого мы
   не знаем:

     геометрия     доступна / нет      считаем
     небо          темно / светло      считаем
     фотометрия    ?                   НЕ считаем

   Поэтому состояние держит только факты, а слова для человека выводит
   отдельная дверь observationReason. Добавится потом поглощение,
   Луна, поверхностная яркость — они лягут рядом фактами, и ни одно
   перечисление не придётся переименовывать.

     ephemeris.status
       valid        миг внутри окна, для которого решение принято
       degraded     положение считается, но окно уже позади или впереди
       unavailable  решения на это появление нет вовсе

     localGeometry.aboveHorizon
     observing.sunAltitude, observing.solarElongation

   Фотометрической модели кометы у нас нет и вида она не подаёт:
   photometry всегда "not_modelled". Total magnitude и поверхностная
   яркость — разные величины, кома размазана по площади, хвост тем
   более, активность вспыхивает. Поэтому «комета не видна» не говорится
   НИКОГДА. Стенд это проверяет. */
const ЭФЕМЕРИДА = ["valid", "degraded", "unavailable"];
/* Ключи ПРИЧИН — это то, что мы говорим человеку, а не наше суждение об
   объекте. Каждый выводится из независимых фактов выше. */
const ПРИЧИНЫ = ["no_solution", "outside_solution", "below_horizon",
                 "bright_sky", "dark_sky"];
/* Порог горизонта — геометрический ноль. Рефракция и высота площадки
   сюда не входят: это отдельный вопрос, и вносить его молча нельзя. */
const ГОРИЗОНТ_ГРАД = 0;
/* Ниже −6° Солнце даёт небо, на котором комету уже ищут. Число это
   гражданские сумерки, а не оценка яркости кометы. */
const СВЕТЛО_ГРАД = -6;

/* Слова для человека, выведенные из фактов. Ни одного «не видна». */
function observationReason(с){
  if (!с) return null;
  if (с.ephemeris.status === "unavailable")
    return { key: "no_solution",
             ru: "для этой даты нет принятого орбитального решения",
             en: "no accepted orbital solution for this date" };
  if (с.ephemeris.status === "degraded")
    return { key: "outside_solution",
             ru: "положение вне интервала, для которого принято это решение",
             en: "position outside the interval this solution is accepted for" };
  if (!с.localGeometry.aboveHorizon)
    return { key: "below_horizon", ru: "сейчас ниже горизонта",
             en: "below the horizon now" };
  if (с.observing.sunAltitude > СВЕТЛО_ГРАД)
    return { key: "bright_sky", ru: "над горизонтом, но небо ещё слишком светлое",
             en: "above the horizon, but the sky is still too bright" };
  return { key: "dark_sky", ru: "над горизонтом, небо тёмное; яркость не оценена",
           en: "above the horizon, sky is dark; brightness not estimated" };
}

/* Полное состояние кометы для ВЫБРАННЫХ мига и наблюдателя.
   Ни камеры, ни слоёв, ни экрана здесь нет. */
function cometObservation(id, apparitionId, дата, наблюдатель){
  /* Каталог спрашивается НАПРЯМУЮ, а не через cometApparition. Та дверь
     отказывает по появлению без решения — и правильно делает: небу
     нечего рисовать. Но искателю нужно как раз описать этот случай
     словами, а не исчезнуть вместе с ним. */
  const к = COMETS.find(x => x.id === id);
  if (!к) return null;                        // такого объекта нет вовсе
  const jd = julianDay(дата);
  /* Появление выбирается по МИГУ, а не по порядку в каталоге. Прежде
     стояло find(a => a.available) — первое доступное, — и, стоя в 1986
     году, человек искал Галлея и получал карточку про 1910 с «вне
     интервала». Комета при этом честно исчезала с неба: рисовать
     экстраполяцию нельзя. Ответ был не про то появление, в котором
     человек стоит.

     Порядок такой: сначала то, чьё окно содержит миг; если ни одно не
     содержит — ближайшее по опорному мигу, и карточка скажет, что мы
     не в его интервале. */
  const ап = apparitionId
    ? к.apparitions.find(a => a.id === apparitionId)
    : (к.apparitions.find(a => a.available && a.window &&
                               jd >= a.window[0] && jd <= a.window[1])
       || (() => {
            const б = nearestApparition(к.id, дата);
            return б ? к.apparitions.find(a => a.id === б.apparition) : null;
          })()
       || к.apparitions.find(a => a.available) || к.apparitions[0]);
  if (!ап) return null;
  const объект = { id: к.id, name: к.name, kind: к.kind,
                   features: к.features || [], aliases: к.aliases || [] };
  const появление = { id: ап.id, label: ап.label, available: !!ап.available,
                      window: ап.window || null, blocked: ап.blocked || null };
  const ответ = { object: объект, apparition: появление,
                  ephemeris: { status: "unavailable", jd: null },
                  localGeometry: null, observing: null,
                  photometry: "not_modelled" };
  if (!ап.available) return ответ;
  const п = cometApparition(id, ап.id);
  ответ.ephemeris.jd = jd;
  const кач = cometQualityAt(п.apparition, jd);
  if (кач === "degraded"){
    /* Положение посчиталось бы, но окно применимости решения уже позади
       или ещё впереди. Показывать такое молча — значит выдавать
       экстраполяцию за эфемериду. */
    ответ.ephemeris.status = "degraded";
    return ответ;
  }
  ответ.ephemeris.status = "valid";
  const сц = deriveCometScene(дата, { id: к.id, apparition: ап.id });
  if (!сц){ ответ.ephemeris.status = "unavailable"; return ответ; }
  const ra = ((Math.atan2(сц.head.y, сц.head.x)*12/Math.PI) + 24) % 24;
  const dec = Math.asin(Math.max(-1, Math.min(1, сц.head.z)))*180/Math.PI;
  Object.assign(ответ.ephemeris, { ra, dec, quality: сц.quality,
                                   sunDistance: сц.sunDistance, distance: сц.distance });
  const ctx = deriveSkyContext(дата, наблюдатель);
  const h = horizontalIn(ctx, ra, dec, false);
  ответ.localGeometry = { altitude: h.alt, azimuth: h.az,
                          aboveHorizon: h.alt > ГОРИЗОНТ_ГРАД };
  const S = sunSeen(jd, наблюдатель);
  const hs = horizontalIn(ctx, S.ra, S.dec, true);
  /* Элонгация — угол комета–Солнце, каким его видит наблюдатель. Она не
     решает ничего сама по себе, но без неё «над горизонтом» ничего не
     говорит о том, можно ли туда смотреть. */
  const D = Math.PI/180;
  const уг = (ra1, d1, ra2, d2) => {
    const a1 = ra1*15*D, a2 = ra2*15*D, b1 = d1*D, b2 = d2*D;
    return Math.acos(Math.max(-1, Math.min(1,
      Math.sin(b1)*Math.sin(b2) + Math.cos(b1)*Math.cos(b2)*Math.cos(a1 - a2))))/D;
  };
  ответ.observing = { sunAltitude: hs.alt, solarElongation: уг(ra, dec, S.ra, S.dec) };
  return ответ;
}
/* Появление, к которому стоит перейти, если выбранный миг не относится
   ни к одному. Никакой оценки «лучшее»: ближайшее по времени из тех, у
   которых есть решение. */
function nearestApparition(id, дата){
  const c = COMETS.find(x => x.id === id);
  if (!c) return null;
  const jd = julianDay(дата);
  let лучшее = null, ближе = Infinity;
  for (const a of c.apparitions){
    if (!a.available) continue;
    const f = a.referenceTime || (a.window ? (a.window[0] + a.window[1])/2 : null);
    if (f === null) continue;
    const d = Math.abs(f - jd);
    if (d < ближе){ ближе = d; лучшее = a; }
  }
  return лучшее ? { apparition: лучшее.id, jd: лучшее.referenceTime, daysAway: ближе } : null;
}

/* НАБЛЮДАТЕЛЬ ПОКАЗА — тот же, из которого собран КАДР, а не тот, что
   записан у человека. Когда открыт перенос по широте, небо считается для
   широты ползунка, и карточка обязана считаться для неё же.

   Прежде карточка читала state.observer напрямую: небо ехало с полюса на
   полюс, а «высота −16.4°» стояла как вкопанная. Именно этим переносом
   человек и выбирает место для наблюдения — а ответ ему давали про
   Москву. Дверь одна и та же, что у крестика на карте Земли, поэтому
   разъехаться они не могут. */
function наблюдательПоказа(){
  const т = (typeof точкаНаблюдения === "function") ? точкаНаблюдения(state) : null;
  if (!т || т.lat === state.observer.latitudeDeg) return state.observer;
  return createEarthObserver({ latitudeDeg: т.lat, longitudeEastDeg: т.lon });
}

/* ── ВЫБРАТЬ НАЙДЕННОЕ ────────────────────────────────────────────────
   Динамический объект нельзя вести тем же путём, что запись каталога с
   постоянными координатами: у кометы координат нет, пока не назван миг.
   Поэтому ветка отдельная:

     попадание поиска → канонический объект
        → состояние на ТЕКУЩИЕ миг и наблюдателя
        → наводка либо объяснение

   Чего эта дверь НЕ делает: не переносит время. Найти объект и уехать в
   2019 год — разные действия, и второе человек должен выбрать сам. */
function selectComet(id){
  const кид = canonicalComet(id) || id;
  const о = cometObservation(кид, null, cam.date, наблюдательПоказа());
  if (!о) return null;
  const причина = observationReason(о);
  const куда = о.ephemeris.status === "valid" ? null : nearestApparition(кид, cam.date);
  /* ВЫБОР МЕНЯЕТСЯ ВСЕГДА, даже когда рисовать нечего. Иначе выходит
     самое скверное: карточка рассказывает про Борисова, а на небе
     продолжает висеть выбранный до него NEOWISE — да ещё на
     экстраполяции. Человек прочтёт подпись и поверит картинке.

     Договор такой:

       выбрана комета B
         кадр содержит B либо не содержит выбранной кометы вовсе,
         но НИКОГДА не прежнюю A.

     Именно так, а не «карточка и кадр про одно»: для Борисова в 2026
     карточка ОБЯЗАНА говорить о Борисове, а кадр столь же обязан не
     содержать кометы. Требуй мы равенства — пришли бы к тому, чтобы
     всё-таки нарисовать экстраполированного Борисова, то есть ровно к
     подлогу, которого избегаем. */
  if (о.ephemeris.status === "valid"){
    state.display.comet = Object.assign({}, state.display.comet,
                                        { id: кид, apparition: о.apparition.id });
    const h = horizontalIn(deriveSkyContext(cam.date, наблюдательПоказа()),
                           о.ephemeris.ra, о.ephemeris.dec, false);
    навестиНаНебо(h.az, h.alt);
  } else {
    state.display.comet = null;               // рисовать нечего — и не рисуем
  }
  renderNow();
  /* Результат выбора — общий механизм карточки, а не свой блок: поиск
     общий, значит и ответ на него один. */
  /* Карточку ЗАКРЕПЛЯЕМ. Обычная гаснет от движения мыши и не принимает
     нажатий — для подсказки при наведении это верно, для ответа на
     поиск смертельно: объяснение исчезало раньше, чем его прочтут, а
     кнопка перехода не нажималась вовсе. */
  if (typeof закрепитьКарточку === "function")
    закрепитьКарточку({ kind: "комета", comet: кид, entityId: "comet:" + кид });
  return { observation: о, reason: причина, goTo: куда };
}

/* ── ПЕРЕХОД К ПОЯВЛЕНИЮ ──────────────────────────────────────────────
   Кнопка ставит ОБЫЧНОЕ время сцены и больше ничего. Никакого
   собственного времени кометы, никакого «исторического режима», никакого
   принудительного появления: после перехода в состоянии не должно
   остаться ни одного признака, которого не было бы, набери человек эту
   дату руками.

     кнопка → обычное время → обычная астрономия → положение → наводка

   Наблюдателя не трогаем вовсе. Переход к появлению и доступность
   объекта отсюда — разные утверждения, и второе обязано пересчитаться
   для ТОГО ЖЕ места, а не приехать готовым из каталога. */
function goToApparition(id, apparitionId){
  const кид = canonicalComet(id) || id;
  const к = COMETS.find(x => x.id === кид);
  if (!к) return null;
  const ап = к.apparitions.find(a => a.id === apparitionId) ||
             к.apparitions.find(a => a.available);
  if (!ап || !ап.available || !ап.referenceTime) return null;
  stopPlay();
  cam.date = new Date((ап.referenceTime - 2440587.5)*86400000);
  state.time.instant = cam.date;
  syncTimeInputs();
  /* Дальше — обычный путь: состояние считается заново для нынешнего
     наблюдателя, и только потом камера. */
  const р = selectComet(кид);
  return р;
}

/* ── КАРТОЧКА НАЙДЕННОГО ──────────────────────────────────────────────
   Комета отличается от звезды не местом в интерфейсе, а тем, какие у неё
   данные и какие действия. Поэтому карточка та же, что у всех, — меняется
   её содержимое.

   Строки собираются ИЗ ФАКТОВ состояния и пересчитываются при каждом
   показе: сохранить текст и показать его после перехода значило бы
   рассказывать о прошлом мгновении. */
function cometCardRows(id, apparitionId){
  const кид = canonicalComet(id) || id;
  const о = cometObservation(кид, apparitionId || null, cam.date, наблюдательПоказа());
  if (!о) return [];
  const пр = observationReason(о);
  const вид = о.object.kind === "interstellar-comet"
      ? { ru: "Межзвёздная комета", en: "Interstellar comet" }
      : о.object.kind === "interstellar-object"
      ? { ru: "Межзвёздный объект", en: "Interstellar object" }
      : о.object.kind === "periodic"
      ? { ru: "Периодическая комета", en: "Periodic comet" }
      : { ru: "Комета", en: "Comet" };
  const rows = [{ head: о.object.name, sub: вид }];
  rows.push({ note: пр });
  if (о.localGeometry){
    rows.push({ k: { ru: "высота", en: "altitude" },
                v: `${о.localGeometry.altitude.toFixed(1)}°` });
    rows.push({ k: { ru: "азимут", en: "azimuth" },
                v: `${о.localGeometry.azimuth.toFixed(0)}°` });
    rows.push({ k: { ru: "Солнце", en: "Sun" },
                v: `${о.observing.sunAltitude.toFixed(0)}°` });
    rows.push({ k: { ru: "элонгация", en: "elongation" },
                v: `${о.observing.solarElongation.toFixed(0)}°` });
    /* Строка, которую нельзя выкидывать: без неё «высота +34.9°» легко
       читается как «видно». */
    rows.push({ note: { ru: "Яркость кометы не моделируется.",
                        en: "Comet brightness is not modelled." } });
  }
  if (о.apparition.label)
    rows.push({ k: { ru: "появление", en: "apparition" }, v: наЯзыке(о.apparition.label) });
  if (о.ephemeris.status !== "valid"){
    const куда = nearestApparition(кид, cam.date);
    if (куда) rows.push({ act: "comet:" + кид + ":" + куда.apparition,
                          action: { ru: "Перейти к появлению", en: "Go to apparition" } });
  }
  return rows;
}
