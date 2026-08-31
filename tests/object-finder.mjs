/* OBJECT-FINDER-1: «нашёл» и «увижу отсюда» — разные утверждения.

   Стенд держит ровно эту границу. Поиск обязан работать независимо от
   даты, места, слоёв и камеры; состояние найденного обязано называть
   ПРИЧИНУ, а не сводиться к visible: true/false.

   Порядок проверок не случаен. Прежде чем спрашивать «над горизонтом
   ли», стенд доказывает, что выбран нужный объект, нужное появление,
   что эфемерида посчиталась и что время с наблюдателем действительно
   применены. Иначе исчезновение кометы легко принять за работу
   горизонта, хотя она пропала раньше и по другой причине. */

import { readFileSync } from 'fs';
const html = readFileSync(new URL('../dist/skymap.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

global.document = new Proxy({}, { get: (t, k) => {
  if (k === 'getElementById' || k === 'createElement') return () => new Proxy(
    { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
      dataset: {}, querySelectorAll: () => [], children: [] },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : (k2 === 'getContext'
        ? () => new Proxy({ canvas: {} }, { get: (t3, k3) => k3 in t3 ? t3[k3]
            : (k3 === 'measureText' ? () => ({ width: 7 }) : () => ({ addColorStop(){} })), set: () => true })
        : () => {}), set: () => true });
  if (k === 'querySelectorAll') return () => [];
  if (k === 'body') return new Proxy({ style: { setProperty(){}, removeProperty(){} },
    classList: { add(){}, remove(){}, toggle(){}, contains: () => false } },
    { get: (t2, k2) => k2 in t2 ? t2[k2] : () => {}, set: () => true });
  return () => {};
}, set: () => true });
global.window = { devicePixelRatio: 2, DeviceOrientationEvent: null };
global.innerWidth = 1000; global.innerHeight = 800;
Object.defineProperty(global, 'navigator', { value: { geolocation: null }, configurable: true });
global.addEventListener = () => {}; global.removeEventListener = () => {}; global.matchMedia = () => ({ matches: false });
global.atob = s => Buffer.from(s, 'base64').toString('binary');
global.TextDecoder = (await import('util')).TextDecoder;
global.setTimeout = () => 0; global.requestAnimationFrame = () => 0; global.cancelAnimationFrame = () => {};
let src = (blocks[0] + '\n' + blocks[1]).replace(/^"use strict";/m, '')
  .replace('window.SKYDATA', 'globalThis.SKYDATA').replace('window.BSCDATA', 'globalThis.BSCDATA');
src += `\nglobalThis.__p={COMETS,searchCatalog,canonicalComet,cometObservation,nearestApparition,
  ПРИЧИНЫ,ЭФЕМЕРИДА,observationReason,selectComet,точкаНаблюдения,широтныйКадр,наблюдательПоказа,goToApparition,cometCardRows,cometApparition,state,cam,opt,deriveFrame,setInputViewport,goToApparition};`;
new Function(src)();
const P = globalThis.__p;
let fails = 0, было = 0;
const must = (c, m) => { if (!c){ fails++; console.log('  ПРОВАЛ ' + m); } };
const ok = (t) => { if (fails === было) console.log('  ok    ' + t); было = fails; };

const МЕСТА = {
  Москва:    { latitudeDeg: 55.75, longitudeEastDeg: 37.62 },
  КГО:       { latitudeDeg: 43.74, longitudeEastDeg: 42.67 },
  Сидней:    { latitudeDeg: -33.87, longitudeEastDeg: 151.21 },
  Полюс:     { latitudeDeg: 89.9, longitudeEastDeg: 0 },
};
const наблюдатель = (имя) => Object.assign(
  { body: 'earth', air: true, pole: null, spin: null, rotationPeriodMs: null, offset: null },
  МЕСТА[имя]);

/* ── D1. ПОИСК НЕ ЗАВИСИТ ОТ ДАТЫ ─────────────────────────────────────
   Борисов в 2026 году наблюдению недоступен вовсе. Найтись он обязан. */
{
  for (const д of ['2026-08-30T12:00:00Z', '1900-01-01T00:00:00Z', '2200-06-01T00:00:00Z']){
    P.cam.date = new Date(д); P.state.time.instant = P.cam.date;
    const р = P.searchCatalog('Борисов');
    must(р.some(e => e.kind === 'комета' && e.comet === '2I'),
         `на ${д.slice(0, 10)} «Борисов» не нашёлся`);
  }
  ok('D1: поиск не зависит от даты — Борисов находится и в 2026, и в 1900, и в 2200');
}

/* ── D2. И ОТ НАБЛЮДАТЕЛЯ ─────────────────────────────────────────────
   Место меняет, ВИДНО ли объект, но не то, СУЩЕСТВУЕТ ли он. */
{
  const слепки = [];
  for (const имя of Object.keys(МЕСТА)){
    Object.assign(P.state.observer, наблюдатель(имя));
    слепки.push(P.searchCatalog('Борисов').map(e => e.name + '/' + (e.comet || '')).join('|'));
  }
  must(new Set(слепки).size === 1, `поиск зависит от места: ${new Set(слепки).size} разных ответов`);
  ok(`D2: поиск не зависит от места — четыре точки от Сиднея до полюса дали один ответ`);
}

/* ── D3. И ОТ СЛОЯ ────────────────────────────────────────────────────
   Слой отвечает на вопрос «рисовать ли кометы», а не «существуют ли». */
{
  const до = P.searchCatalog('Борисов').map(e => e.name).join('|');
  P.opt.comets = false;
  const после = P.searchCatalog('Борисов').map(e => e.name).join('|');
  P.opt.comets = true;
  must(до === после, 'выключенный слой комет изменил результат поиска');
  ok('D3: выключенный слой комет не меняет поиск');
}

/* ── D4. АЛИАСЫ ВЕДУТ К ОДНОМУ ОБЪЕКТУ ────────────────────────────────
   Пять написаний — одна запись каталога, а не пять. */
{
  const имена = ['2I', 'Borisov', 'Борисов', '2I/Borisov', 'C/2019 Q4'];
  const ид = имена.map(P.canonicalComet);
  must(new Set(ид).size === 1 && ид[0] === '2I',
       `алиасы разошлись: ${имена.map((n, i) => n + '→' + ид[i]).join(', ')}`);
  for (const [n, ожид] of [['Галлей', '1P'], ['1P/Halley', '1P'], ['Halley', '1P'],
                           ['NEOWISE', 'C/2020 F3'], ['Hale-Bopp', 'C/1995 O1'],
                           ['Оумуамуа', '1I'], ['67P', '67P']])
    must(P.canonicalComet(n) === ожид, `«${n}» дало ${P.canonicalComet(n)}, а не ${ожид}`);
  /* И записей в каталоге по-прежнему шесть, а не двадцать. */
  must(P.COMETS.length === 6, `в каталоге ${P.COMETS.length} объектов — алиасы стали записями`);
  ok(`D4: пять написаний Борисова дают один 2I; каталог остался из ${P.COMETS.length} объектов`);
}

/* ── S. ДОСТИЖИМОСТЬ СОСТОЯНИЯ ────────────────────────────────────────
   Прежде чем судить о горизонте, доказываем, что дошли куда собирались.
   Иначе «кометы не видно» может означать что угодно на любом из шагов. */
{
  const дата = new Date(Date.UTC(2019, 11, 29, 0, 0));
  const о = P.cometObservation('2I', null, дата, наблюдатель('КГО'));
  must(о, 'состояние не построилось вовсе');
  must(о.object.id === '2I', `выбран объект ${о.object.id}`);
  must(о.apparition.id === '2019', `выбрано появление ${о.apparition.id}`);
  must(о.ephemeris.status === 'valid', `эфемерида ${о.ephemeris.status}`);
  must(typeof о.ephemeris.ra === 'number' && typeof о.ephemeris.dec === 'number',
       'эфемерида без координат');
  must(о.localGeometry && typeof о.localGeometry.altitude === 'number',
       'местной геометрии нет');
  /* Время применено: сдвинь на полгода — координаты обязаны уехать. */
  const др = P.cometObservation('2I', '2019', new Date(Date.UTC(2019, 8, 29)), наблюдатель('КГО'));
  must(др.ephemeris.status !== 'valid' || Math.abs(др.ephemeris.ra - о.ephemeris.ra) > 0.5,
       'смена даты не изменила эфемериду — время не применено');
  /* Наблюдатель применён: другое место — другая высота при той же эфемериде. */
  const сид = P.cometObservation('2I', '2019', дата, наблюдатель('Сидней'));
  must(Math.abs(сид.ephemeris.ra - о.ephemeris.ra) < 1e-9,
       'место изменило ЭФЕМЕРИДУ — наблюдатель протёк в гелиоцентрику');
  must(Math.abs(сид.localGeometry.altitude - о.localGeometry.altitude) > 5,
       'место не изменило высоту — наблюдатель не применён');
  ok(`достижимость: объект 2I, появление 2019, эфемерида valid, ` +
     `высота КГО ${о.localGeometry.altitude.toFixed(1)}° против Сиднея ${сид.localGeometry.altitude.toFixed(1)}°`);
}

/* ── V. ДОСТИЖИМОСТЬ ЗНАЧЕНИЯ ─────────────────────────────────────────
   Нужен случай, где смена МЕСТА действительно переводит объект через
   горизонт. Случай, где обе точки дали одинаковую высоту, ничего не
   доказывает. Объект, гелиоцентрика и появление при этом те же. */
{
  const дата = new Date(Date.UTC(2019, 11, 29, 0, 0));
  const a = P.cometObservation('2I', '2019', дата, наблюдатель('Сидней'));
  const b = P.cometObservation('2I', '2019', дата, наблюдатель('Москва'));
  must(a.object.id === b.object.id && a.apparition.id === b.apparition.id,
       'объект или появление разошлись между наблюдателями');
  must(Math.abs(a.ephemeris.ra - b.ephemeris.ra) < 1e-9 &&
       Math.abs(a.ephemeris.dec - b.ephemeris.dec) < 1e-9,
       'эфемерида разошлась — значит наблюдатель влез не туда');
  must(a.localGeometry.altitude > 0 && b.localGeometry.altitude < 0,
       `горизонт не пересечён: Сидней ${a.localGeometry.altitude.toFixed(1)}°, ` +
       `Москва ${b.localGeometry.altitude.toFixed(1)}°`);
  must(a.localGeometry.aboveHorizon === true && b.localGeometry.aboveHorizon === false,
       'признак aboveHorizon не следует за высотой');
  must(P.observationReason(b).key === 'below_horizon',
       `из Москвы причина ${P.observationReason(b).key}, а не below_horizon`);
  ok(`значение достижимо: одна эфемерида, Сидней ${a.localGeometry.altitude.toFixed(1)}° над, ` +
     `Москва ${b.localGeometry.altitude.toFixed(1)}° под горизонтом`);
}

/* ── R. ПРИЧИНЫ НЕ СХЛОПНУТЫ ──────────────────────────────────────────
   Ни visible: true/false, ни перечисления, сворачивающего геометрию и
   небо в «наблюдаемость». Состояние держит факты, слова выводит
   отдельная дверь — и каждая причина обязана быть достижима. */
{
  const виды = new Set();
  const дата2026 = new Date(Date.UTC(2026, 7, 30, 12));
  /* вне интервала решения */
  const вне = P.cometObservation('2I', '2019', дата2026, наблюдатель('КГО'));
  must(вне.ephemeris.status === 'degraded', `в 2026 эфемерида ${вне.ephemeris.status}`);
  must(вне.localGeometry === null, 'вне интервала показана местная геометрия');
  must(P.observationReason(вне).key === 'outside_solution',
       `вне интервала причина ${P.observationReason(вне).key}`);
  виды.add(P.observationReason(вне).key);
  /* решения нет вовсе */
  const нет = P.cometObservation('1P', '2061', дата2026, наблюдатель('КГО'));
  must(нет.ephemeris.status === 'unavailable', `у 2061 эфемерида ${нет.ephemeris.status}`);
  must(нет.apparition.available === false && нет.apparition.blocked, 'причина блокировки не сохранена');
  must(P.observationReason(нет).key === 'no_solution', 'у 2061 причина не no_solution');
  виды.add('no_solution');
  /* ниже горизонта, светло и тёмное небо — на реальных мигах */
  for (const [ид, ап, д, м] of [
        ['2I', '2019', new Date(Date.UTC(2019, 11, 29)), 'Москва'],
        ['C/2020 F3', '2020', new Date(Date.UTC(2020, 6, 19, 12)), 'Москва'],
        ['C/2020 F3', '2020', new Date(Date.UTC(2020, 6, 19, 0)), 'Москва']]){
    const о = P.cometObservation(ид, ап, д, наблюдатель(м));
    const пр = P.observationReason(о);
    виды.add(пр.key);
    must(пр.ru && пр.en, `${ид}: причина ${пр.key} не названа на двух языках`);
  }
  must(виды.size >= 4, `достижимо всего ${виды.size} причины: ${[...виды].join(', ')}`);
  for (const в of виды) must(P.ПРИЧИНЫ.includes(в), `причина ${в} вне словаря`);
  /* Факты остаются РАЗДЕЛЬНЫМИ: причину можно пересчитать из них, но в
     самом состоянии никакого свёрнутого суждения нет. */
  const о = P.cometObservation('C/2020 F3', '2020', new Date(Date.UTC(2020, 6, 19)), наблюдатель('Москва'));
  must(!('observability' in о) && !('visible' in о),
       'в состоянии снова появилось свёрнутое суждение о видимости');
  must(typeof о.localGeometry.aboveHorizon === 'boolean' &&
       typeof о.observing.sunAltitude === 'number' &&
       typeof о.observing.solarElongation === 'number',
       'независимые факты не выложены порознь');
  ok(`причины порознь: достижимы ${[...виды].sort().join(', ')}, ` +
     `состояние держит факты, а не суждение`);
}

/* ── B. ЯРКОСТЬ НЕ ЗАЯВЛЯЕТСЯ ─────────────────────────────────────────
   Фотометрической модели кометы у нас нет. Значит «видна» и «слишком
   слаба» мы не говорим НИКОГДА — ни при каком месте и ни в какой миг.
   Значения в словаре объявлены, но не выдаются: словарь описывает
   вопрос, а не наши сегодняшние умения. */
{
  let проверено = 0;
  for (const c of P.COMETS) for (const a of c.apparitions){
    if (!a.available) continue;
    for (const сдвиг of [-40, -5, 0, 5, 40]) for (const м of Object.keys(МЕСТА)){
      const д = new Date(((a.referenceTime + сдвиг) - 2440587.5)*86400000);
      const о = P.cometObservation(c.id, a.id, д, наблюдатель(м));
      проверено++;
      must(о.photometry === 'not_modelled',
           `${c.id}/${a.id} из ${м}: фотометрия объявлена посчитанной`);
      const пр = P.observationReason(о);
      must(P.ПРИЧИНЫ.includes(пр.key), `причина ${пр.key} вне словаря`);
      must(!/не видн|невидим|not visible/i.test(пр.ru + пр.en),
           `${c.id}/${a.id} из ${м}: сказано «не видна» — это фотометрия, которой нет`);
      if (пр.key === 'dark_sky')
        must(/яркость не оценена/.test(пр.ru), 'тёмное небо выдано за видимость');
    }
  }
  must(P.ЭФЕМЕРИДА.length === 3 && P.ПРИЧИНЫ.length === 5, 'словари подрезаны');
  ok(`яркость не заявлена ни разу на ${проверено} сочетаниях объекта, мига и места`);
}

/* ── N. КУДА ПЕРЕЙТИ ──────────────────────────────────────────────────
   Человека нельзя оставить в 2026 году перед пустым экраном: если миг не
   относится ни к одному появлению, надо назвать ближайшее. */
{
  const н = P.nearestApparition('2I', new Date(Date.UTC(2026, 7, 30)));
  must(н && н.apparition === '2019', `ближайшее появление Борисова: ${н && н.apparition}`);
  const г = P.nearestApparition('1P', new Date(Date.UTC(1950, 0, 1)));
  must(г && (г.apparition === '1910' || г.apparition === '1986'),
       `у Галлея выбрано ${г && г.apparition}`);
  must(P.nearestApparition('1P', new Date(Date.UTC(2050, 0, 1))).apparition === '1986',
       'к 2050 ближайшим оказалось не 1986 — а 2061 у нас без решения');
  ok(`переход назван: Борисов → 2019, Галлей из 2050 → 1986 (2061 без решения не предлагается)`);
}

/* ── U. НАЙТИ ДИНАМИЧЕСКИЙ ОБЪЕКТ ─────────────────────────────────────
   Борисов СЕГОДНЯ. Прежний путь вёл записи каталога через постоянные
   координаты; у кометы их нет, пока не назван миг, и попытка навестись
   дала бы undefined. Проверяем весь срез: запрос → объект → состояние →
   объяснение и названное появление, куда можно перейти. */
{
  P.setInputViewport({ w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 }, { top: 0, bot: 0 });
  Object.assign(P.state.observer, наблюдатель('КГО'));
  P.cam.date = new Date(Date.UTC(2026, 7, 30, 21, 0));
  P.state.time.instant = P.cam.date;
  const попадание = P.searchCatalog('Борисов').find(e => e.kind === 'комета');
  must(попадание && попадание.comet === '2I', 'Борисов не нашёлся сегодня');
  const было = { дата: +P.cam.date, аз: P.cam.azimuthNorthDeg };
  const р = P.selectComet(попадание.comet);
  must(р, 'выбор кометы ничего не вернул — это и есть прежнее «ничего»');
  must(р.observation.object.id === '2I', 'выбран не тот объект');
  must(р.observation.ephemeris.status === 'degraded',
       `сегодня эфемерида ${р.observation.ephemeris.status}`);
  must(р.reason && р.reason.key === 'outside_solution' && р.reason.ru,
       'причина не объяснена словами');
  must(р.goTo && р.goTo.apparition === '2019', `предложено появление ${р.goTo && р.goTo.apparition}`);
  /* Найти — не значит уехать: время и камера не тронуты. */
  must(+P.cam.date === было.дата, 'поиск сам перенёс время');
  must(P.cam.azimuthNorthDeg === было.аз, 'поиск навёл камеру в никуда');
  /* А в свой год — тот же путь доводит до наводки на обычном небе. */
  P.cam.date = new Date(Date.UTC(2019, 11, 29, 0, 0));
  P.state.time.instant = P.cam.date;
  const р2 = P.selectComet('Борисов');
  must(р2.observation.ephemeris.status === 'valid', 'в 2019 эфемерида не valid');
  must(р2.reason.key === 'below_horizon' || р2.reason.key === 'dark_sky' ||
       р2.reason.key === 'bright_sky', `причина ${р2.reason.key} не про местную геометрию`);
  must(P.state.display.comet && P.state.display.comet.id === '2I',
       'комета не выбрана на обычном небе');
  must(!р2.goTo, 'внутри своего появления предлагается куда-то перейти');
  ok(`срез пройден: «Борисов» в 2026 → 2I, эфемерида degraded, ` +
     `объяснено «${р.reason.ru}», названо появление 2019; в 2019 — ${р2.reason.key}`);
}

/* ── A. ПЕРЕХОД К ПОЯВЛЕНИЮ ───────────────────────────────────────────
   Кнопка ставит ОБЫЧНОЕ время сцены и больше ничего. Если после перехода
   в состоянии заведётся собственное время кометы или принудительное
   появление, весь смысл потеряется: «перешёл к появлению» станет особым
   режимом вместо обычной даты. */
{
  Object.assign(P.state.observer, наблюдатель('Сидней'));
  P.cam.date = new Date(Date.UTC(2026, 7, 30, 21, 0));
  P.state.time.instant = P.cam.date;
  const доНабл = JSON.stringify(P.state.observer);
  /* Рекурсивный СЛЕПОК ФОРМЫ состояния: прежняя проверка смотрела только
     ключи верхнего уровня, и вложенное state.display.comet.time прошло бы
     насквозь. */
  const пути = (о, префикс = '') => {
    const р = [];
    if (!о || typeof о !== 'object') return р;
    for (const k of Object.keys(о)){
      р.push(префикс + k);
      const v = о[k];
      if (v && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v))
        р.push(...пути(v, префикс + k + '.'));
    }
    return р;
  };
  const формаДо = new Set(пути(P.state));
  const р = P.goToApparition('Борисов', '2019');
  must(р, 'переход к появлению ничего не вернул');
  /* A1: обычное время сцены изменилось. */
  must(P.cam.date.getUTCFullYear() === 2019 && +P.state.time.instant === +P.cam.date,
       `A1: время сцены ${P.cam.date.toISOString().slice(0, 10)}`);
  /* A2: никакого своего времени у кометы не завелось — НИГДЕ в дереве. */
  const новые = пути(P.state).filter(п => !формаДо.has(п));
  const РАЗРЕШЕНО = new Set(['display.comet.id', 'display.comet.apparition']);
  must(новые.every(п => РАЗРЕШЕНО.has(п)),
       `A2: в состоянии появились пути ${новые.filter(п => !РАЗРЕШЕНО.has(п)).join(', ')}`);
  const ЗАПРЕТ = /comet.*(time|mode|historical)|(time|mode|historical).*comet|forcedApparition|apparitionTime/i;
  for (const п of пути(P.state))
    must(!ЗАПРЕТ.test(п.split('.').pop()) && !ЗАПРЕТ.test(п),
         `A2: в состоянии завёлся путь ${п}`);
  /* A3: наблюдатель не тронут. */
  must(JSON.stringify(P.state.observer) === доНабл, 'A3: переход подвинул наблюдателя');
  /* A4: состояние пересчитано для ТОГО ЖЕ наблюдателя, а не взято из каталога. */
  must(р.observation.ephemeris.status === 'valid', 'A4: эфемерида после перехода не valid');
  const свежее = P.cometObservation('2I', '2019', P.cam.date, P.state.observer);
  must(Math.abs(свежее.localGeometry.altitude - р.observation.localGeometry.altitude) < 1e-9,
       'A4: карточка показывает не то, что даёт пересчёт');
  /* A5: тот же опорный миг, разные места — разный ответ про горизонт при
     ОДНОЙ гелиоцентрике. */
  const сид = р.observation;
  Object.assign(P.state.observer, наблюдатель('Москва'));
  const мск = P.cometObservation('2I', '2019', P.cam.date, P.state.observer);
  must(Math.abs(сид.ephemeris.ra - мск.ephemeris.ra) < 1e-9 &&
       Math.abs(сид.ephemeris.dec - мск.ephemeris.dec) < 1e-9,
       'A5: эфемерида разошлась между местами — наблюдатель влез в гелиоцентрику');
  must(сид.localGeometry.aboveHorizon === true && мск.localGeometry.aboveHorizon === false,
       `A5: Сидней ${сид.localGeometry.altitude.toFixed(1)}°, Москва ${мск.localGeometry.altitude.toFixed(1)}°`);
  must(P.observationReason(мск).key === 'below_horizon', 'A5: из Москвы причина не below_horizon');
  ok(`переход обычным временем: 2026 → ${P.cam.date.toISOString().slice(0, 10)}, ` +
     `Сидней ${сид.localGeometry.altitude.toFixed(1)}° над, Москва ${мск.localGeometry.altitude.toFixed(1)}° под`);
}

/* ── C. КАРТОЧКА ГОВОРИТ О НЫНЕШНЕМ МИГЕ ──────────────────────────────
   Строки собираются заново на каждый показ. Сохранённый текст после
   перехода рассказывал бы о прошлом мгновении — и человек решил бы, что
   переход не сработал. */
{
  Object.assign(P.state.observer, наблюдатель('Сидней'));
  P.cam.date = new Date(Date.UTC(2026, 7, 30, 21, 0));
  P.state.time.instant = P.cam.date;
  const до = P.cometCardRows('2I');
  const текст = р => JSON.stringify(р);
  must(текст(до).includes('вне интервала'), 'в 2026 карточка не объяснила причину');
  must(!текст(до).includes('высота'), 'в 2026 карточка показала высоту без эфемериды');
  const кнопка = до.find(r => r.act);
  must(кнопка && кнопка.act === 'comet:2I:2019', `кнопки перехода нет: ${кнопка && кнопка.act}`);
  P.goToApparition('2I', '2019');
  const после = P.cometCardRows('2I');
  must(текст(после) !== текст(до), 'карточка не пересобралась после перехода');
  must(текст(после).includes('высота') && текст(после).includes('элонгация'),
       'после перехода нет местной геометрии');
  must(текст(после).includes('Яркость кометы не моделируется'),
       'строка о немоделируемой яркости пропала — «высота +34°» прочтётся как «видно»');
  must(!после.some(r => r.act), 'внутри своего появления осталась кнопка перехода');
  Object.assign(P.state.observer, наблюдатель('Москва'));
  const мск = P.cometCardRows('2I');
  must(текст(мск).includes('ниже горизонта'), 'из Москвы карточка не назвала горизонт');
  ok('карточка пересобирается: 2026 объясняет и предлагает переход, 2019 — местная геометрия');
}

/* ── F. КАДР НЕ ХРАНИТ ПРЕЖНЮЮ КОМЕТУ ─────────────────────────────────
   Найденный дефект: выбрали NEOWISE, поискали Борисова на дате, которую
   его решение не покрывает, — карточка про Борисова, а на небе висит
   NEOWISE, да ещё на экстраполяции. Человек читает подпись и верит
   картинке.

   Договор НЕ «карточка и кадр про одно»: для Борисова в 2026 карточка
   обязана говорить о Борисове, а кадр обязан не содержать кометы.
   Требуй мы равенства — пришли бы к тому, чтобы всё-таки нарисовать
   экстраполированного Борисова.

       выбрана B → в кадре { B, ничего }, и НИКОГДА прежняя A.

   Смотрим в САМ КАДР, а не в состояние: состояние можно поправить и
   мимо кадра. */
{
  const окно = { w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 };
  P.setInputViewport(окно, { top: 0, bot: 0 });
  Object.assign(P.state.observer, наблюдатель('Москва'));
  const вКадре = () => { const к = P.deriveFrame(P.state, окно).comet; return к ? к.id : null; };

  /* A действительна и в кадре. */
  P.cam.date = new Date(Date.UTC(2020, 6, 19, 0)); P.state.time.instant = P.cam.date;
  P.selectComet('NEOWISE');
  must(вКадре() === 'C/2020 F3', `A не попала в кадр: ${вКадре()}`);

  /* A действительна → B действительна: кадр меняется A → B. */
  P.cam.date = new Date(Date.UTC(2019, 11, 29, 0)); P.state.time.instant = P.cam.date;
  const б = P.selectComet('Борисов');
  must(б.observation.ephemeris.status === 'valid', 'B в свой год не valid');
  must(вКадре() === '2I', `кадр не переехал на B: ${вКадре()}`);

  /* A действительна → B недоступна: кадр меняется A → ничего. */
  P.cam.date = new Date(Date.UTC(2020, 6, 19, 0)); P.state.time.instant = P.cam.date;
  P.selectComet('NEOWISE');
  must(вКадре() === 'C/2020 F3', 'подготовка: A снова в кадре');
  P.cam.date = new Date(Date.UTC(2026, 7, 30, 21)); P.state.time.instant = P.cam.date;
  const р = P.selectComet('Борисов');
  must(р.observation.object.id === '2I', 'карточка не про B');
  must(р.reason.key === 'outside_solution', `причина ${р.reason.key}`);
  must(вКадре() !== 'C/2020 F3', 'в кадре осталась ПРЕЖНЯЯ комета — старое состояние');
  must(вКадре() !== '2I', 'нарисована экстраполированная B — подлог вместо отказа');
  must(вКадре() === null, `в кадре ${вКадре()}, а должно быть пусто`);
  ok('кадр не хранит прежнюю комету: A→B меняет кадр, A→недоступная B очищает его');
}

/* ── O. ОДНА ДВЕРЬ ПЕРЕХОДА ───────────────────────────────────────────
   Дверь, до которой доходят только стенды, проверенной не является:
   она кажется покрытой ровно потому, что её держат живой тесты. */
{
  const fs = await import('fs');
  const исходники = ['search.js', 'objects.js', 'panel.js', 'time.js', 'starinfo.js']
    .map(f => fs.readFileSync(new URL('../app/' + f, import.meta.url), 'utf8'));
  const весь = исходники.join('\n');
  must(!/function\s+goToComet\b/.test(весь), 'вторая дверь перехода вернулась');
  const дверей = (весь.match(/function\s+goToApparition\b/g) || []).length;
  must(дверей === 1, `дверей перехода ${дверей}`);
  /* И до неё доходит production, а не только стенд. */
  must(/goToApparition\(/.test(fs.readFileSync(new URL('../app/starinfo.js', import.meta.url), 'utf8')),
       'к двери перехода не ходит ни один production-путь');
  /* Имя двери карточки — производственное, а не «для стенда». */
  must(!/ДляСтенда/.test(весь), 'production зовёт дверь с именем «для стенда»');
  ok('одна дверь перехода, до неё доходит карточка; имён «для стенда» в production нет');
}

/* ── P. ОТВЕТ ДОЛЖНО БЫТЬ ВИДНО И МОЖНО НАЖАТЬ ────────────────────────
   Дефект, найденный в браузере, а не стендом: результата поиска было не
   найти. Три причины, и каждая своя:

     карточка — подсказка при наведении и гаснет от движения мыши;
     #card{pointer-events:none} — кнопка внутри не нажимается ВООБЩЕ;
     строку под шапкой hud() переписывает на каждом кадре.

   Прежние проверки этого не видели, потому что звали cometCardRows и
   обработчик действия НАПРЯМУЮ — то есть проверяли дверь, а не путь до
   неё. Ровно то, от чего предостерегает PRODUCTION REACHABILITY. */
{
  const fs = await import('fs');
  const стиль = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
                  .replace(/\s+/g, '');
  const обычная = /(?<![\w.#\-\]])#card\{([^}]*)\}/.exec(стиль);
  must(обычная && /pointer-events:none/.test(обычная[1]),
       'подсказка при наведении перестала быть сквозной');
  const закреп = /#card\.pinned\{([^}]*)\}/.exec(стиль);
  must(закреп && /pointer-events:auto/.test(закреп[1]),
       'закреплённая карточка не принимает нажатий — кнопка внутри мертва');
  const стар = fs.readFileSync(new URL('../app/starinfo.js', import.meta.url), 'utf8');
  must(/закрепитьКарточку/.test(стар), 'двери закрепления нет');
  must(/if \(закреплена\) return;/.test(стар),
       'наведение мышью снова стирает закреплённую карточку');
  must(/закреплена && !afterTouch/.test(стар) || /!закреплена && !afterTouch/.test(стар),
       'уход указателя снова гасит закреплённую карточку');
  /* И искатель зовёт именно закрепление, а не мимолётную подсказку. */
  const об = fs.readFileSync(new URL('../app/objects.js', import.meta.url), 'utf8');
  must(/закрепитьКарточку\(/.test(об), 'искатель показывает мимолётную карточку');
  must(!/showInfoCard\(/.test(об), 'искатель снова зовёт подсказку при наведении');
  /* Мимолётных сообщений в искателе не осталось: строку под шапкой hud()
     переписывает на каждом кадре, записка уходит сама. */
  const вр = fs.readFileSync(new URL('../app/time.js', import.meta.url), 'utf8');
  const ветка = вр.slice(вр.indexOf('if (e.kind === "комета")'), вр.indexOf('const h=aimAt(e)'));
  must(!/hudSub/.test(ветка), 'ответ поиска снова уходит в строку, которую переписывает hud()');
  must(!/note\(/.test(ветка), 'ответ поиска снова уходит в исчезающую записку');
  ok('ответ закреплён: подсказка сквозная, закреплённая нажимается, наведение её не стирает');
}

/* ── Y. ПОЯВЛЕНИЕ ВЫБИРАЕТСЯ ПО МИГУ ──────────────────────────────────
   Найдено в браузере: стоя в марте 1986 года, человек ищет Галлея и
   получает карточку про появление 1910 с «вне интервала», а комета
   исчезает с неба. Ответ был не про то появление, в котором человек
   стоит. Причина: выбиралось ПЕРВОЕ доступное по порядку в каталоге. */
{
  const в1986 = new Date(Date.UTC(1986, 2, 21, 0, 0));
  const о = P.cometObservation('1P', null, в1986, наблюдатель('Москва'));
  must(о.apparition.id === '1986', `в марте 1986 выбрано появление ${о.apparition.id}`);
  must(о.ephemeris.status === 'valid', `эфемерида ${о.ephemeris.status}`);
  const в1910 = new Date(Date.UTC(1910, 3, 29, 0, 0));
  must(P.cometObservation('1P', null, в1910, наблюдатель('Москва')).apparition.id === '1910',
       'в 1910 выбрано не то появление');
  /* Явно названное появление сильнее мига: спросили 1910 — отвечаем про
     1910, пусть и «вне интервала». */
  must(P.cometObservation('1P', '1910', в1986, наблюдатель('Москва')).ephemeris.status === 'degraded',
       'явно названное появление подменено подходящим по мигу');
  /* Вне всех окон — ближайшее, и карточка честно говорит «вне интервала». */
  const вне = P.cometObservation('1P', null, new Date(Date.UTC(2026, 0, 1)), наблюдатель('Москва'));
  must(вне.ephemeris.status === 'degraded' && вне.apparition.id === '1986',
       `вне окон выбрано ${вне.apparition.id}/${вне.ephemeris.status}`);
  /* И весь путь целиком: в 1986 поиск «Галлей» доводит комету до КАДРА. */
  const окно = { w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 };
  P.setInputViewport(окно, { top: 0, bot: 0 });
  Object.assign(P.state.observer, наблюдатель('Москва'));
  P.cam.date = в1986; P.state.time.instant = P.cam.date;
  const р = P.selectComet('Галлей');
  must(р.observation.apparition.id === '1986', 'поиск привёл не к тому появлению');
  must(P.deriveFrame(P.state, окно).comet &&
       P.deriveFrame(P.state, окно).comet.id === '1P', 'комета не дошла до кадра');
  /* А из Москвы она в этот миг под горизонтом — и это надо СКАЗАТЬ, а не
     оставить человека искать её глазами на карте. */
  must(р.reason.key === 'below_horizon', `причина ${р.reason.key}`);
  must(р.observation.localGeometry.altitude < 0, 'высота не отрицательна');
  const строки = JSON.stringify(P.cometCardRows('1P'));
  must(строки.includes('ниже горизонта') && строки.includes('азимут'),
       'карточка не сказала ни про горизонт, ни куда смотреть');
  ok(`появление по мигу: в 1986 выбрано 1986, комета в кадре, ` +
     `из Москвы ${р.observation.localGeometry.altitude.toFixed(1)}° — сказано «${р.reason.ru}»`);
}

/* ── Ш. ПЕРЕНОС ПО ШИРОТЕ ─────────────────────────────────────────────
   Найдено в браузере: небо при переносе по широте едет, а карточка стоит.
   Причина — два разных наблюдателя: кадр собирался для широты ползунка,
   а карточка читала state.observer, то есть место человека.

   Этим переносом как раз и выбирают место для наблюдения, так что ответ
   «высота −16.4°» на любой широте делал орган бессмысленным. */
{
  const окно = { w: 900, h: 900, cssW: 900, cssH: 900, dpr: 1 };
  P.setInputViewport(окно, { top: 0, bot: 0 });
  Object.assign(P.state.observer, наблюдатель('Москва'));
  P.cam.date = new Date(Date.UTC(1986, 2, 21, 0, 0)); P.state.time.instant = P.cam.date;
  P.selectComet('Галлей');
  P.state.latlab = P.state.latlab || {};
  const высотаКарточки = () => {
    const с = P.cometCardRows('1P').find(r => r.k && r.k.ru === 'высота');
    return с ? parseFloat(с.v) : null;
  };
  /* Ползунок закрыт — наблюдатель показа это человек. */
  P.state.latlab.active = false;
  must(P.наблюдательПоказа(P.state).latitudeDeg === P.state.observer.latitudeDeg,
       'без переноса наблюдатель показа разошёлся с человеком');
  const дома = высотаКарточки();
  must(дома !== null && дома < 0, `дома высота ${дома}`);
  /* Ползунок открыт — карточка обязана ехать за небом. */
  const ряд = [];
  for (const φ of [20, 0, -20, -60]){
    P.state.latlab.active = true; P.state.latlab.latitudeDeg = φ;
    must(P.точкаНаблюдения(P.state).lat === φ, `кадр не взял широту ${φ}`);
    must(P.наблюдательПоказа(P.state).latitudeDeg === φ, `карточка не взяла широту ${φ}`);
    ряд.push(высотаКарточки());
  }
  must(ряд.every((в, i) => i === 0 || в > ряд[i-1]),
       `высота не растёт к югу: ${ряд.join(', ')}`);
  must(ряд[ряд.length-1] > 0 && дома < 0,
       `перенос не переводит через горизонт: дома ${дома}, на −60° ${ряд[ряд.length-1]}`);
  /* Место человека при этом НЕ меняется: опыт его не трогает. */
  must(P.state.observer.latitudeDeg === 55.75, 'перенос по широте изменил место человека');
  /* И причина едет тоже, а не только число. */
  P.state.latlab.latitudeDeg = -60;
  const строки = JSON.stringify(P.cometCardRows('1P'));
  must(!строки.includes('ниже горизонта'), 'на −60° карточка всё ещё говорит про горизонт');
  P.state.latlab.active = false;
  ok(`перенос по широте: дома ${дома}°, дальше ${ряд.join('° → ')}° — карточка едет за небом`);
}

/* ── К. СЛОВО «КОМЕТА» ────────────────────────────────────────────────
   Имена комет в каталоге короткие — «Галлея», «Борисова», — и человек,
   набравший «комета», не находил НИЧЕГО. Слово-род теперь такой же
   вариант имени, как обозначение. */
{
  const р = P.searchCatalog('комета');
  must(р.length > 0, '«комета» не находит ничего');
  must(р.every(e => e.kind === 'комета'), 'в ответе на «комета» есть не кометы');
  must(р.length >= 5, `на «комета» нашлось всего ${р.length}`);
  must(P.searchCatalog('Комета').length === р.length, 'регистр меняет ответ');
  /* И это не сломало обычный поиск по имени. */
  must(P.canonicalComet('Борисов') === '2I', 'поиск по имени сломался');
  must(P.searchCatalog('созвездие').every(e => e.kind === 'созвездие'),
       'слово-род работает не для всех');
  ok(`«комета» находит ${р.length} объектов, «созвездие» — созвездия`);
}

/* ── С. ССЫЛКА НЕСЁТ ВЫБРАННУЮ КОМЕТУ ─────────────────────────────────
   Найдено в браузере: получатель приходит по ссылке на верную дату и в
   верное место — и кометы нет. Она была видимым состоянием неба, а в
   сцену не входила вовсе. */
{
  const fs = await import('fs');
  const сц = fs.readFileSync(new URL('../app/scene.js', import.meta.url), 'utf8');
  must(/comet: state\.display\.comet/.test(сц), 'сцена не несёт выбранную комету');
  must(/key: "c"/.test(сц), 'в схеме ссылки нет поля кометы');
  must(/recoverable/.test(сц.slice(сц.indexOf('key: "c"') - 400, сц.indexOf('key: "c"') + 80)),
       'комета в ссылке объявлена atomic — негодное имя отвергло бы всю ссылку');
  must(/selectComet\(sc\.comet\.id\)/.test(сц),
       'ссылка ставит комету записью в состояние, а не своей дверью');
  ok('ссылка несёт выбранную комету: поле recoverable, ставится через selectComet');
}

console.log(fails ? `\nПРОВАЛОВ: ${fails}` : '\nпоиск и видимость: границы держатся');
process.exit(fails ? 1 : 0);
