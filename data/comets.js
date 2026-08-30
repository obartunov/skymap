/* Каталог комет: ДАННЫЕ, а не код. Добавление объекта не требует правки
   астрономического движка.

   Три уровня разделены намеренно: личность, ПОЯВЛЕНИЕ с решением и его
   провенансом, и учебные метки, которые на положение не влияют.

   Элементы взяты из сырых ответов JPL SBDB (API 1.3, full-prec), сверенных
   по sha256; провенанс каждого решения — рядом с ним. Измеренная точность
   класса «статические оскулирующие элементы + два тела» около 0.5°:
   этого хватает голове и хвосту в десятки градусов, но это НЕ эфемерида.

   Появление без решения помечается available:false и НЕ показывается.
   Распространять чужое решение на его даты запрещено.

   presentation — КАЛИБРОВКА ПОКАЗА, и ничем иным она не является. Эти
   числа не участвуют ни в орбитальной механике, ни в динамике пыли, ни
   в положении, ни в направлении хвостов: всё это приходит из решения.
   Калибровка задаёт только то, чего у нас пока нет физической модели, —
   насколько велика кома, насколько силён и широк пылевой отклик,
   насколько заметен ионный хвост и как далеко тянуть показ:

     comaScale      угловой масштаб комы, градусы
     dustStrength   вес пылевого вклада относительно комы
     dustBreadth    угловая мягкость отдельной пылинки, градусы
     ionStrength    вес ионного вклада относительно комы
     naturalExtent  до какого возраста пыли тянуть показ, сутки

   Абсолютной звёздной величины здесь нет и быть не должно: вопрос
   «видно ли это глазом» требует активности, r, Δ, фазовой функции и
   яркости неба — другой слой и другой milestone. Пока договор такой:
   геометрия хвоста физически обусловлена, относительная яркость —
   калибровка показа.

   referenceTime — ОПОРНЫЙ МИГ появления, выбранный заранее и вручную.
   Это не «лучшее время наблюдения» и не утверждение о видимости: такое
   утверждение потребовало бы критерия наблюдаемости, которого у нас нет.
   Это просто хороший учебный момент — комета в характерном состоянии, а
   наше решение в это время надёжно. Выводить его из перигелия, из
   наибольшей высоты, из яркости или из наименьшего расстояния НЕЛЬЗЯ:
   каждый такой выбор тащит за собой дополнительную физику, которую мы
   тогда молча заявим.

   aliases — ИМЕНА ОДНОГО И ТОГО ЖЕ объекта, а не отдельные записи
   каталога. У кометы их всегда несколько: обозначение, имя открывателя,
   старое временное обозначение до подтверждения орбиты. «2I», «Борисов»
   и «C/2019 Q4» обязаны приводить к одному объекту, а не к трём. */
const COMETS = [
  { id: "C/2020 F3", name: { ru: "NEOWISE", en: "NEOWISE" }, kind: "long-period",
    features: ["naked-eye", "ion-tail", "dust-tail"],
    aliases: ["C/2020 F3", "2020 F3", "NEOWISE", "Неовайз", "комета NEOWISE"],
    presentation: { comaScale: 0.25, dustStrength: 1.0,  dustBreadth: 0.35, ionStrength: 0.22, naturalExtent: 26 },
    apparitions: [{ id: "2020", available: true, referenceTime: 2459049.5, label: { ru: "2020", en: "2020" },
      window: [2458940, 2459120],
      orbit: { q: 0.2946512493809196, e: 0.9991780262531292, i: 128.9375027594809,
               node: 61.01042818536988, peri: 37.2786584481257, tp: 2459034.178898044365,
               epoch: 2459036.5, equinox: "J2000" },
      provenance: { source: "JPL SBDB", orbitId: "31", soln: "2024-07-30",
                    ephemeris: "DE441", spk: "1003667", quality: "coarse" } }] },
  { id: "C/1995 O1", name: { ru: "Хейла — Боппа", en: "Hale-Bopp" }, kind: "long-period",
    features: ["naked-eye", "ion-tail", "dust-tail", "two-tails", "long-visibility"],
    aliases: ["C/1995 O1", "1995 O1", "Hale-Bopp", "Hale–Bopp", "Хейл-Бопп", "Хейла — Боппа", "Хейла-Боппа"],
    presentation: { comaScale: 0.55, dustStrength: 1.3,  dustBreadth: 0.50, ionStrength: 0.26, naturalExtent: 85 },
    apparitions: [{ id: "1997", available: true, referenceTime: 2450539.5, label: { ru: "1997", en: "1997" },
      window: [2450300, 2450800],
      orbit: { q: 0.890537663547794, e: 0.9949810027633206, i: 89.28759424740302,
               node: 282.7334213961641, peri: 130.4146670659176, tp: 2450537.134907143944,
               epoch: 2459837.5, equinox: "J2000" },
      provenance: { source: "JPL SBDB", orbitId: "226", soln: "2022-08-01",
                    ephemeris: "DE441", spk: "1000132", quality: "coarse" } }] },
  { id: "2I", name: { ru: "Борисова", en: "Borisov" }, kind: "interstellar-comet",
    features: ["interstellar", "hyperbolic-orbit", "ion-tail", "dust-tail", "one-pass"],
    aliases: ["2I", "2I/Borisov", "Borisov", "Борисов", "Борисова", "C/2019 Q4"],
    presentation: { comaScale: 0.06, dustStrength: 0.30, dustBreadth: 0.04, ionStrength: 0.07, naturalExtent: 30 },
    apparitions: [{ id: "2019", available: true, referenceTime: 2458846.5, label: { ru: "2019—2020", en: "2019-2020" },
      window: [2458700, 2459000],
      orbit: { q: 2.006520878500843, e: 3.356475782676596, i: 44.05264247909138,
               node: 308.1477292269942, peri: 209.1236864378081, tp: 2458826.052845906059,
               epoch: 2458853.5, equinox: "J2000" },
      provenance: { source: "JPL SBDB", orbitId: "54", soln: "2024-06-24",
                    ephemeris: "DE441", spk: "1003639", quality: "coarse" } }] },
  { id: "1P", name: { ru: "Галлея", en: "Halley" }, kind: "periodic",
    features: ["periodic", "historical", "future", "ion-tail", "dust-tail"],
    aliases: ["1P", "1P/Halley", "Halley", "Галлей", "Галлея", "комета Галлея"],
    presentation: { comaScale: 0.35, dustStrength: 0.90, dustBreadth: 0.35, ionStrength: 0.30, naturalExtent: 30 },
    apparitions: [
      { id: "1910", available: true, referenceTime: 2418790.5, label: { ru: "1910", en: "1910" },
        window: [2418700, 2418900],
        orbit: { q: 0.587208, e: 0.967302, i: 162.2186, node: 58.5629, peri: 111.7371,
                 tp: 2418781.6785, epoch: 2418800.5, equinox: "J2000" },
        provenance: { source: "JPL SBDB alt_orbits", orbitId: "SAO/1910",
                      spk: "1000036", quality: "coarse", note: "историческое решение SAO" } },
      { id: "1986", available: true, referenceTime: 2446510.5, label: { ru: "1986", en: "1986" },
        window: [2446300, 2446700],
        orbit: { q: 0.5748638313743413, e: 0.9679359956953211, i: 162.1905300439129,
                 node: 59.09894720612437, peri: 112.2414314637764, tp: 2446469.973616146677,
                 epoch: 2439875.5, equinox: "J2000" },
        provenance: { source: "JPL SBDB", orbitId: "75", soln: "2025-11-21",
                      spk: "1000036", quality: "coarse",
                      note: "у решения есть негравитационные A1, A2, S0 — здесь НЕ учтены" } },
      /* Появление 2061 существует, но решения на него у нас нет. Каталог
         обязан сказать «не знаю», а не распространять решение 1986 года
         через 75 лет и три негравитационных параметра. */
      { id: "2061", available: false, label: { ru: "2061", en: "2061" },
        blocked: "ждём fixture Horizons на это появление" }] },
  { id: "67P", name: { ru: "Чурюмова — Герасименко", en: "Churyumov-Gerasimenko" },
    kind: "periodic", features: ["periodic", "spacecraft", "dust-tail"],
    aliases: ["67P", "67P/Churyumov-Gerasimenko", "Чурюмов — Герасименко", "Чурюмова — Герасименко", "Герасименко"],
    presentation: { comaScale: 0.05, dustStrength: 0.25, dustBreadth: 0.10, ionStrength: 0.03, naturalExtent: 8 },
    apparitions: [{ id: "2015", available: true, referenceTime: 2457270.5, label: { ru: "2015", en: "2015" },
      window: [2457100, 2457500],
      orbit: { q: 1.243265641416762, e: 0.6409081306555051, i: 7.040294906760007,
               node: 50.13557380441372, peri: 12.79824973415729, tp: 2457247.588657863465,
               epoch: 2457305.5, equinox: "J2000" },
      provenance: { source: "JPL SBDB", orbitId: "K213/6", soln: "2024-02-01",
                    ephemeris: "DE441", spk: "1000012", quality: "coarse" } }] },
  /* Не комета: тот же орбитальный механизм, но никаких хвостов и комы. */
  { id: "1I", name: { ru: "Оумуамуа", en: "'Oumuamua" }, kind: "interstellar-object",
    features: ["interstellar", "hyperbolic-orbit", "one-pass", "no-tail"],
    aliases: ["1I", "1I/'Oumuamua", "Oumuamua", "Оумуамуа", "Умуамуа"],
    apparitions: [{ id: "2017", available: true, referenceTime: 2458018.5, label: { ru: "2017", en: "2017" },
      window: [2457950, 2458150],
      orbit: { q: 0.2559115812959116, e: 1.201133796102373, i: 122.7417062847286,
               node: 24.59690955523242, peri: 241.8105360304898, tp: 2458006.007321375231,
               epoch: 2458080.5, equinox: "J2000" },
      provenance: { source: "JPL SBDB", orbitId: "16", soln: "2018-06-26",
                    ephemeris: "DE431", spk: "50788063", quality: "coarse" } }] },
];
