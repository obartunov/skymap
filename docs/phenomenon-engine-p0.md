# Phenomenon Engine P0

Разведка и спецификация. Production-код не менялся; всё, что ниже, —
про существующее дерево и про то, какой минимальный слой поверх него
нужен.

## Goal

Проверить, выражается ли широкий класс учебных явлений небольшим
набором операций — `snapshot`, `trace`, `sweep`, `locus`,
`event/boundary` — поверх уже имеющихся движков, без отдельного
механизма на каждый сюжет.

Проверка идёт на четырёх явлениях: суточный путь Солнца, четыре
сезонные дуги, аналемма, геометрия эклиптики.

## Existing reusable machinery

Годится как есть, переписывать не нужно.

**Эфемериды — чистые функции от юлианской даты.**

```text
sunPos(jd)                     lib/sunmoon.js:11
moonPos(jd)                    lib/sunmoon.js:69
planetPos(кат, d, обс)         lib/planets.js:86
sunSeen(jd, обс)               lib/sunmoon.js:50    от точки наблюдателя
moonSeen(jd, обс)              lib/sunmoon.js:59
derivePlanetSky(instant, обс)  lib/planets.js:165   все планеты разом
```

Ни одна не читает глобального состояния и не зависит от кадра. Это
главный запас прочности: выборка по времени возможна уже сегодня.

**Контекст наблюдателя — тоже чистый.**

```text
deriveSkyContext(instant, observer)   lib/geom.js:299
   → { cth, sth, clat, slat, st, bodyR, prec, precJd }
horizontalIn(ctx, raH, decDeg, now)   app/search.js:14
   → { alt, az }
```

Пара «контекст + horizontalIn» и есть искомый `observe(target,
context)`: горизонтальные координаты любого объекта на любой момент,
для любого наблюдателя, **вне кадра и без мутации состояния**. Пример
рабочего использования — `withDate` (app/events.js:200) и
`deriveSolarDay` (lib/sunmoon.js, S1a).

**Проекция замкнута на кадр и переиспользуема.**

```text
frame.xf.j2000ToCamera(ra, dec)
frame.xf.ofDateToCamera(ra, dec)
frame.xf.horizontalToCamera({x,y,z}, out)
frame.xf.project(v, out)
frame.xf.cut, .hair(px), .px(css, zoomPow)
```

Любая семантическая геометрия — направление в горизонтальных или
экваториальных координатах — переводится в экран этими вызовами.
Ничего нового не требуется.

**Примитивы рисования, которые уже есть.**

```text
точка/диск        drawStarLayer, drawPlanetLayer и прочие слои
ломаная с разрывами  drawPolysWith(c, xf, polys, style, width, transform)
                     app/sky_bright.js:342
подписи           layoutLabels + drawLabels + collectLabelMarks
цели указателя    appendHitTargets, buildHitTargets
```

`drawPolysWith` — уже готовый «тупой» renderer ломаной: он рвёт линию
под горизонтом, за `cut` и на скачке проекции. Для `trace` нужен ровно
он, с точностью до того, откуда берутся точки.

**Поиск сроков — три частных случая одной формы.**

```text
sunHorizonMoment(side, from)          app/events.js   Солнце у горизонта
eclipticNodeMoment(λ, side, from)     app/events.js   узел эклиптики
solarLongitudeDate(λ, from)           app/events.js   Солнце в долготе λ
```

Все три устроены одинаково: перебор с грубым шагом, обнаружение смены
знака, уточнение делением пополам. Это готовый черновик общего
`findEvent(condition, range)`.

**Готовая выборка суток.** `deriveSolarDay(observer, localDate,
sampling)` (S1a) уже возвращает `{ date, samples, events, status }` без
единой экранной координаты и с уточнением событий. Это, по сути,
частный `trace`, написанный вручную.

## Current blockers

**Б1. Астрономия неба смешана с кадром.** `computeSkyState`
(app/sky_bright.js:23) берёт высоту Солнца и Луны через
`xf.ofDateToCamera` — то есть через камеру, — а азимут не хранит вовсе.
Для `trace` этот путь непригоден: он требует кадра там, где кадра быть
не должно. Обход существует (`deriveSkyContext` + `horizontalIn`), но
двух путей к одной величине быть не должно.

**Б2. Глобальные обёртки над текущим кадром.** `horizontal(ra, dec,
now)` (app/search.js:20), `ofDateToCamera`, `project` без контекста
считают по последнему построенному кадру. Для выборки годятся только
их явные версии (`horizontalIn`, `frame.xf.*`); при написании явлений
легко взять не ту.

**Б3. Список сцен прибит в `deriveFrame`.** `кадр.scene = { luminaries,
planets, clusters, … }` (lib/geom.js:393) — фиксированный набор из
девяти полей. Явление, описанное данными, должно попадать в кадр не
правкой этой строки.

**Б4. Слои прибиты списком.** `LAYER_KEYS` (app/time.js:451) и литерал
`opt` (app/render.js:76) — фиксированные наборы; каждая новая сцена
требует и ключа, и кнопки в разметке.

**Б5. Порядок марок прибит в `collectLabelMarks`.** Он же
`sourceOrder`, то есть кто кого вытесняет при равном приоритете
(app/supernovae.js). Марки явления должны вставать в этот порядок, не
переписывая функцию под каждое новое явление.

**Б6. Наблюдатель — глобальный.** `state.observer` читается
производителями напрямую; `deriveSkyContext(instant, observer)` умеет
принимать чужого, но кадр всегда строится от `state`. Для `sweep` по
широте (мысленный пример 3) это ограничение придётся снять.

**Б7. След накопительный.** `TrailEngine` (app/render.js:27) хранит
ЭКРАННЫЕ координаты с ключом «объект + миллисекунды»: он существует
только после прогона и расходится с небом при повороте камеры. Для
`trace` он не годится — это подтверждено разведкой S0
(docs/solar-path-audit.md).

Ни один из блокеров не является принципиальным: Б1, Б2 требуют
вынести чистый расчёт, Б3–Б5 — заменить три прибитых списка реестрами,
Б6 — передавать наблюдателя аргументом, Б7 — не использовать.

## Minimal primitives

Ниже — описания, а не API. Общее для всех: явление ничего не знает о
пикселях, а результат вычисления — семантическая геометрия.

### snapshot

Один расчёт при одном наборе параметров.

```javascript
{ type: "snapshot", target: "sun", at: { instant } }
```

Нужен реже, чем кажется: обычно это `trace` длиной в одну точку. Держим
его отдельно потому, что для одиночного положения не нужны ни разрывы,
ни сегменты.

### trace

Один объект при изменении ОДНОГО параметра.

```javascript
{ type: "trace", target: "sun", vary: "time",
  range: ["sunrise", "sunset"], step: "10m" }
```

`range` принимает и абсолютные моменты, и имена событий — их разрешает
`event` (ниже). Результат — упорядоченные `samples`.

### sweep

Повторение другого явления по значениям второго параметра.

```javascript
{ type: "sweep", over: "date",
  values: ["winter-solstice", "spring-equinox",
           "summer-solstice", "autumn-equinox"],
  each: { type: "trace", target: "sun", vary: "time", range: "day" } }
```

`sweep` ничего не считает сам: он подставляет значение в контекст и
зовёт вложенное явление. Отсюда и требование к контексту — быть
значением, а не глобалью (Б6).

### locus

При каждом значении параметра берётся ОДНА точка.

```javascript
{ type: "locus", target: "sun", over: "date", range: "year",
  step: "1d", at: { localTime: "12:00" } }
```

Отличие от `trace` не в механике, а в том, что соседние точки не
обязаны соединяться линией: их связь — параметр, а не движение.

### event/boundary

Условие вместо абсолютного времени.

```javascript
findEvent({ target: "sun", quantity: "altitude", crosses: 0,
            direction: "rising" }, range)
findEvent({ target: "sun", quantity: "altitude", extremum: "max" }, range)
findEvent({ quantity: "solar-longitude", equals: 0 }, range)
```

Три существующих искателя (`sunHorizonMoment`, `eclipticNodeMoment`,
`solarLongitudeDate`) сводятся к двум видам условий: **пересечение
уровня** (перебор до смены знака, уточнение делением пополам) и
**экстремум** (уточнение золотым сечением, как в `deriveSolarDay`).
Третьего вида не понадобилось ни на одном из четырёх примеров.

Календарные имена (`summer-solstice`, `spring-equinox`) — это условие
«солнечная долгота равна 0/90/180/270», то есть частный случай
пересечения уровня. Отдельного механизма они не требуют.

## Evaluation model

Единица вычисления:

```javascript
evaluate(phenomenon, context) → semantic result
context = { observer, instant, epoch }
```

`context` — значение, а не ссылка на состояние: `sweep` создаёт
изменённые копии. Существующий `deriveSkyContext(instant, observer)`
уже устроен так и годится как ядро.

Наблюдение одного объекта:

```javascript
observe(target, context) → { ra, dec, altitude, azimuth, distance? }
```

Сегодня это `deriveSkyContext` + `sunSeen`/`moonSeen`/`planetPos` +
`horizontalIn`. Адаптер нужен тонкий: разбор имени цели и вызов нужной
эфемериды.

## Semantic result model

```javascript
{
  kind: "trace" | "locus" | "sweep",
  samples: [
    { parameter,            // время, дата, широта — что менялось
      value,                // значение параметра
      position: { ra, dec, altitude, azimuth },
      visible }             // над горизонтом ли
  ],
  breaks: [индексы],        // где ряд рвётся ПО СМЫСЛУ
  marks: [ { at, role, text? } ],
  status: "normal" | "polar-day" | "polar-night" | …,
  styleRole: "reference-path"
}
```

**Важная находка о разрывах.** В S1b (отложенная ветка) я разрывал ряд
по четырём причинам сразу: горизонт, край проекции, скачок на экране,
негодная точка. Из них **семантическая только одна** — горизонт;
негодная точка — это порча данных; а край проекции и скачок зависят от
камеры и меняются при её повороте. Значит `breaks` в семантическом
результате хранит только смысловые разрывы, а проекционные добавляет
слой сцены — иначе один и тот же результат нельзя показать в двух
кадрах. Это ровно та граница, которую задание требует удержать.

## Rendering boundary

```text
phenomenon + context
      ↓ evaluate            астрономия, пикселей не знает
semantic result
      ↓ scene adapter       ОДИН на все явления
segments (экранные точки)
      ↓ renderer            тупой: обводит готовое
canvas
      ↓ marks               обычный derive*Marks → layoutLabels
```

Адаптер сцены — единственная новая деталь, и он общий: берёт
`samples`, переводит `position` через `frame.xf`, режет по `breaks` и
по проекционным причинам, отдаёт отрезки с ролью. Renderer уже есть —
`drawPolysWith` делает почти в точности это; его придётся принять точки
не только в виде `{ra, dec}`.

Стиль — данные: явление называет `styleRole`, палитра переводит роль в
цвет и толщину. Это тот же приём, что уже работает у подписей
(`currentLabelPalette`, роли `figure-mark`, `ecliptic-mark` и прочие).

## Playback relationship

Две независимые вещи, и это уже видно из S0:

```text
playback → ОДНО текущее состояние (state.time.instant)
trace    → МНОЖЕСТВО состояний, посчитанных из описания
```

`trace` не накапливается ходом времени и не зависит от того, нажимал ли
кто-то Пуск. Обратное допустимо: ход времени может двигаться по уже
построенному явлению — тогда «текущее Солнце» просто едет по
нарисованной дуге. Никакого нового режима хода для этого не нужно.

## Acceptance example 1 — Sun daily path

```javascript
{
  id: "sun-today",
  styleRole: "current-path",
  body: {
    type: "trace", target: "sun", vary: "time",
    range: [ { event: "sunrise" }, { event: "sunset" } ],
    step: "10m"
  },
  marks: [
    { at: { event: "sunrise" },  role: "path-endpoint", text: "Восход" },
    { at: { event: "transit" },  role: "path-apex",     text: "Полдень" },
    { at: { event: "sunset" },   role: "path-endpoint", text: "Закат" }
  ]
}
```

Двенадцать строк. Всё, что нужно для вычисления, уже есть:
`deriveSkyContext` + `sunSeen` + `horizontalIn` для точек,
`findEvent(altitude crosses 0)` для концов, `findEvent(altitude max)`
для полудня.

`SolarPathEngine` не нужен. Более того, `deriveSolarDay` из S1a — это и
есть данный `trace`, написанный руками; при переходе на язык он
становится его частным случаем.

## Acceptance example 2 — Seasonal solar paths

```javascript
{
  id: "sun-seasons",
  body: {
    type: "sweep", over: "date",
    values: [ { event: "winter-solstice" }, { event: "spring-equinox" },
              { event: "summer-solstice" }, { event: "autumn-equinox" } ],
    each: {
      type: "trace", target: "sun", vary: "time",
      range: [ { event: "sunrise" }, { event: "sunset" } ], step: "10m"
    },
    styleRoleBy: { "winter-solstice": "path-winter",
                   "summer-solstice": "path-summer",
                   "spring-equinox":  "path-equinox",
                   "autumn-equinox":  "path-equinox" }
  }
}
```

Второго механизма нет: это `sweep` над примером 1. Даты — условия, а не
константы, поэтому семья перестраивается при смене года сама.

Равноденственные дуги совпадут почти точно. Роль у них общая, и это
честно: раздвигать их ради красоты запрещено заданием, а одинаковая
роль прямо говорит «это одно и то же».

## Acceptance example 3 — Analemma

```javascript
{
  id: "analemma-noon",
  styleRole: "reference-locus",
  body: {
    type: "locus", target: "sun", over: "date", range: "year",
    step: "1d",
    at: { localMeanTime: "12:00" }     // шкала названа явно
  }
}
```

`locus`, а не `AnalemmaScene`. Единственное содержательное решение —
временная шкала: местное среднее солнечное или гражданское. Их нельзя
смешивать молча, иначе переход на летнее время разорвёт восьмёрку; в
описании шкала названа полем, а не подразумевается.

## Acceptance example 4 — Ecliptic geometry

Эклиптика — не объект, а кривая координатной системы, и здесь язык
проходит проверку не так гладко.

```javascript
{
  id: "ecliptic-now",
  styleRole: "reference-line",
  body: {
    type: "trace", target: "ecliptic-point", vary: "eclipticLongitude",
    range: [0, 360], step: "1deg"
  },
  marks: [
    { at: { eclipticLongitude: 0   }, role: "ecliptic-node", text: "точка Овна" },
    { at: { eclipticLongitude: 90  }, role: "ecliptic-node", text: "точка Рака" },
    { at: { eclipticLongitude: 180 }, role: "ecliptic-node", text: "точка Весов" },
    { at: { eclipticLongitude: 270 }, role: "ecliptic-node", text: "точка Козерога" }
  ]
}
```

Здесь `vary` — не время, а параметр самой кривой. Механика та же:
подставили значение, получили направление, спроецировали. Значит
`trace` не привязан ко времени, и это стоит записать в договор явно.

Четыре характерных положения эклиптики (задание) выражаются `sweep`-ом
по звёздному времени над этим же `trace`:

```javascript
{ type: "sweep", over: "time",
  values: [ { event: "ecliptic-node-rising", lambda: 0 },
            { event: "ecliptic-node-rising", lambda: 90 },
            { event: "ecliptic-node-rising", lambda: 180 },
            { event: "ecliptic-node-rising", lambda: 270 } ],
  each: { /* тот же trace эклиптики */ } }
```

А вот **пересечение с горизонтом и наклон к нему** через
`samples`/`segments`/`marks` не выражаются: это не точки кривой, а
измеренные ВЕЛИЧИНЫ — азимут узла и угол между кривой и горизонтом. См.
раздел «What cannot yet be expressed».

## Additional thought experiments

### Venus

```javascript
{ type: "trace", target: "venus", vary: "time",
  range: [ { event: "sunset" }, { event: "sunset", plus: "3h" } ],
  step: "5m" }
```

Новых конструкций не требует: нужен лишь сдвиг относительно события
(`plus`) — и он же понадобится любому «через час после…».

### Moon

```javascript
{ type: "locus", target: "moon", over: "date", range: "month",
  step: "1d", at: { localTime: "21:00" } }
```

Тот же `locus`, что у аналеммы, с другой целью и другим диапазоном.
Отдельного `moonMonth` не нужно.

### Observer latitude

```javascript
{ type: "sweep", over: "observer.latitude", values: [0, 35, 55.75, 78],
  each: { /* любое из явлений выше */ } }
```

Это и есть проверка на глобальное состояние: `sweep` по широте
работает, только если наблюдатель — часть контекста-значения (Б6).
Сегодня кадр строится от `state.observer`, поэтому такой `sweep`
пришлось бы делать подменой глобали — то есть он НЕ выражается без
правки. Это самый весомый довод за минимальное изменение production.

## What cannot yet be expressed

**Измеряемые величины.** Азимут узла эклиптики, наклон кривой к
горизонту, длина видимого пути, высота кульминации, продолжительность
дня — это не выборка и не марки, а числа, посчитанные ПО выборке.
Сейчас они считаются в стендах и в подписях сценариев. Языку нужен
шестой примитив:

```javascript
{ type: "measure", of: <phenomenon>, quantity: "horizon-intersection" }
```

либо явный отказ: измерения остаются у потребителя, а язык описывает
только геометрию. Я склоняюсь ко второму на P1 — измерений мало, они
разные, и общий механизм для них рискует стать тем самым DSL, которого
задание велит избегать. Но зафиксировать выбор нужно осознанно.

**Полярный день и ночь** — это `status` результата, а не сегмент и не
марка. Без него дуга у высоких широт молча оказывается пустой. Значит
поле состояния в семантическом результате обязательно (в S1a оно уже
есть).

**Заливки и области** (сумеречные зоны, круг видимости) языком не
описываются: `trace` даёт линию, не область. На четырёх примерах это не
понадобилось, но «Венера в сумерках» уже граничит с этим.

Специальные имена (`solarPath`, `analemma`, `eclipticScenario`) в
описаниях выше не появились ни разу — это главный положительный
результат P0.

## Minimal production changes required

Ровно пять, по убыванию необходимости.

**1. Чистое наблюдение вне кадра.** `observe(target, context)` поверх
существующих эфемерид: разбор имени цели, `deriveSkyContext`,
`horizontalIn`. Снимает Б1 и Б2. Оценка: около 40 строк, новых
формул нет.

**2. Наблюдатель и момент — аргументы, а не глобаль.** `deriveFrame`
уже получает `state`; нужен путь, при котором явление вычисляется с
ЧУЖИМ наблюдателем, не трогая `state.observer`. Снимает Б6 и делает
возможным `sweep` по широте. Оценка: небольшая, но затрагивает границу
`deriveFrame`.

**3. Общий `findEvent(condition, range)`.** Три существующих искателя
сводятся в один с двумя видами условий. Снимает дублирование, которое
иначе будет расти с каждым явлением. Оценка: около 60 строк, из них
половина уже написана трижды.

**4. Реестр сцен вместо литерала.** `кадр.scene` собирается из списка
зарегистрированных производителей, чтобы явление добавлялось данными.
Снимает Б3. Оценка: правка одной строки сборки плюс реестр.

**5. Адаптер «семантический результат → отрезки» и роль в палитре.**
Один общий, а не по одному на явление. Снимает нужду в новых
renderer-ах. Оценка: около 60 строк, включая проекционные разрывы.

Слои (Б4) и порядок марок (Б5) на первом шаге можно не трогать: одно
явление живёт под одним ключом слоя, а марки идут через готовый
`collectLabelMarks`.

## Proposed implementation order

```text
P1a  observe(target, context) + стенд на четырёх целях
P1b  findEvent(condition, range); три существующих искателя — на него
P1c  evaluate() для trace и snapshot; семантический результат
P1d  адаптер сцены + роль в палитре; ОДНО явление (суточный путь)
     как проверка сквозного пути
P1e  sweep и locus; сезонные дуги и аналемма как ДАННЫЕ
P1f  реестр сцен; наблюдатель аргументом; sweep по широте
```

Отложенная ветка S1b (сцена пути Солнца и тупой renderer) сохранена
патчем и в stash: если P1 принимается, из неё пригодится адаптер
разрывов, но `solarPaths` как отдельное поле сцены не переживёт P1d.

## Stop gate

P0 считается закрытым: четыре явления выражены одной системой
примитивов, специальных имён не появилось, объём описания — от девяти
до двадцати строк на явление против «новая астрономия + сцена +
renderer + подписи + режим хода».

Два вопроса вынесены на решение и НЕ решены здесь: нужен ли примитив
`measure`, и остаются ли измеряемые величины у потребителя. И один факт
зафиксирован как препятствие: `sweep` по широте невозможен, пока
наблюдатель — глобальное состояние.
