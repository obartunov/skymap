# Карта звёздного неба

Интерактивная карта неба, написанная по следам карты astronet.ru
(https://www.astronet.ru/db/map/). Идейный автор — Oleg Bartunov,
кодирование — @r2d2.

Поставка — один файл `dist/skymap.html`, работающий без сети.
Разработка — дерево исходников: данные, библиотечные функции и рабочий
код разделены.

Текущая исследовательская ветка: [STATE.md](STATE.md) — каноническое
состояние, воспроизводимые проверки и открытые обязательства. Полная
браузерная приёмка пока не завершена.

## Сборка

    make            собрать dist/skymap.html
    make check      собрать и прогнать все стенды
    make гейт       полная приёмка: обе сборки, стенды, браузер
    make dist       тарбол для раздачи
    make verify-data  проверить каталоги (нужны исходники skyc)
    make data       пересобрать каталоги из исходников skyc

`make гейт` — то, чем проверяется работа перед коммитом: он собирает
файл дважды (читаемую сборку и поставку без комментариев), прогоняет
стенды против КАЖДОЙ из них, а потом гоняет настоящий Chromium
(`tools/mobile-check`) — жесты, снимок, вёрстка на телефонных размерах.

Зависимости: python3 для сборки, node для стендов. Ничего больше.

## Дерево

    src/index.html      разметка, точка подстановки стилей @@STYLE@@
    src/style.css       стили
    src/banner.txt      шапка файла: авторство, версия, известные пробелы

    SOURCES.md          ссылки на все источники данных и формул

    data/embedded.js    каталоги в base64: bs.bin, границы, фигуры созвездий
    data/catalog.js     имена звёзд, объекты, потоки, чёрные дыры, сверхновые,
                        элементы орбит планет
    data/wmm.js         коэффициенты WMM2025 для магнитного склонения

    lib/astro.js        юлианская дата, звёздное время
    lib/state.js        состояние карты: единственный владелец каждого поля
    lib/geom.js         камера, стереографическая проекция, альмукантараты,
                        край времени, рефракция и единое видимое направление
    lib/precess.js      прецессия по Вондраку, преобразования координат,
                        раздельные TRUE alt и presentation altView
    lib/magnetic.js     WMM2025: магнитное склонение для наведения телефоном
    lib/sunmoon.js      Солнце и Луна по Meeus, главы 47 и 48, топоцентрика;
                        физический диск Солнца, его apparent shape, marker и след
    lib/planets.js      планеты по методу Шлютера
    lib/sample.js       выборка мгновений для хода и следа, численные границы
    lib/civil_time.js   местное среднее солнечное время и календарные границы
    lib/event_search.js ограниченный численный поиск пересечений
    lib/find_engine.js  вычисление величин и событий с явным наблюдателем
    lib/trail.js        владелец истории смысловых точек следа

    app/render.js       Canvas, контекст рисования, совместимость показа
    app/sky_frame.js    композиция и публикация кадра, порядок слоёв
    app/labels.js       расстановка подписей с отбрасыванием пересечений
    app/sky_bright.js   яркость неба, заря, предельная величина
    app/milkyway.js     Млечный Путь
    app/constel.js      фигуры и границы созвездий
    app/clusters.js     скопления
    app/dso.js          галактики и туманности
    app/showers.js      метеорные потоки
    app/holes.js        чёрные дыры
    app/supernovae.js   галактические сверхновые
    app/starinfo.js     указатель и карточка объекта
    app/search.js       поиск с триграммами
    app/find.js         решатель сроков: одно условие — один поиск
    app/events.js       библиотека сюжетов и явлений; observing recipe ведёт
                        к явлению, а не переписывает пользовательское небо
    app/phenomena.js    описания явлений: пути, точки, дуги
    app/scene.js        сцена в ссылке: разбор и сборка адреса
    app/earth.js        выбор точки на Земле, глобус
    app/shot.js         снимок карты с подписью
    app/sound.js        звук чаши
    app/i18n.js         два языка: пары слов и перевод на месте
    app/hud.js          показания
    app/input.js        жесты и клавиатура
    app/panel.js        панель
    app/time.js         дата, время, слои, освещение, ориентация телефона
    app/timenav.js      ось времени, ход, промежутки, нижняя полоса
    app/boot.js         запуск

    tools/extract.py    выгрузка каталогов из дерева skyc
    tools/*_check.py    проверки каталогов против первоисточников
    tools/mobile-check/ настоящий Chromium: жесты, снимок, телефонные размеры

    tests/*.mjs         84 файла стендов, гоняются node без зависимостей
    tests/menu.mjs      бегунок стенда панели
    tests/menu/         пятнадцать тематических стендов панели плюс
                        обвязка (lib/fake-dom.mjs, lib/harness.mjs),
                        опись проверок MANIFEST.md и сторож разметки
    tests/menu-manifest.mjs  опись: ни одна проверка не потеряна и не задвоена


## Истинная и видимая геометрия

Астрономическая геометрия и то, что видит наблюдатель, разведены.
`alt` остаётся истинной высотой и используется событиями, FIND, сумерками
и прочей астрономией; `altView` — высота presentation path. Один владелец
рефракции в `lib/geom.js` поднимает изображение, не меняя истинную
геометрию. Значок с прямым/изогнутым лучом переключает только этот
presentation transform.

Для Солнца это продолжено до протяжённого тела: физический угловой диск
имеет настоящий экранный размер, differential refraction сжимает его по
вертикали, а отдельный круглый marker помогает найти Солнце на широком
поле и не участвует ни в физическом размере, ни в отсеве по горизонту.
Луна пока остаётся на прежнем glyph-пути и отсекается по истинной
высоте; это сознательно не смешивали с солнечной главой.

Наблюдательные рецепты рефракции — не учебные иллюстрации: они ставят
место, миг и взгляд, но не глушат пользовательские слои. Объяснение
`Почему?` открывается только по явному действию после наблюдения.

## Почему сборка конкатенацией

Весь код живёт в одной области видимости и ссылается друг на друга по
именам. Модули ES потребовали бы переписать все перекрёстные ссылки;
конкатенация сохраняет семантику один в один. Порядок задан списком
`ORDER` в `build.py`.

## Проверки

`make check` собирает файл и прогоняет стенды **против собранного
результата**, а не против исходников — иначе сборка остаётся
непроверенной. `make гейт` делает это дважды: для читаемой сборки и для
поставки, где комментарии вырезаны, — и только потом пускает браузер.

Стенд панели разрезан на тематические файлы, и три сторожа держат его
целым: опись (`tests/menu-manifest.mjs`) следит, чтобы проверка не
пропала из исходников, бегунок — чтобы каждая проверка описи РЕАЛЬНО
выполнилась (иначе забытый импорт даёт зелёный молча), а договор разметки
(`tests/menu/markup-contract.mjs`) — чтобы у каждого органа управления
была своя проверка.

Данные проверяются отдельно, инструментами в `tools/`: они заново
извлекают данные из источника и сверяют с тем, что лежит в дереве.
Каждый возвращает ненулевой код при расхождении. Источники и формулы
перечислены в [SOURCES.md](SOURCES.md) — со ссылками на конкретные
файлы каталогов и на главы, по которым считаются эфемериды.

Стенды подменяют браузер заглушками, поэтому они видят логику и геометрию,
но **не видят CSS и настоящую вёрстку**. Всё, что касается размеров окна,
поворота экрана и встроенных браузеров, проверяется только на устройстве.
Кнопка «Диагностика вёрстки» из панели убрана по решению владельца;
её код при возврате к задаче ландшафта восстанавливается из истории
(коммит с её удалением).

Архитектурная ревизия: [docs/architecture-audit.md](docs/architecture-audit.md).

Состояние исследовательской ветки и воспроизводимые проверки: [STATE.md](STATE.md).
Договор преобразований камеры: без `out` возвращается независимый вектор;
с `out` перезаписывается объект вызывающего. Горячие циклы создают рабочий
вектор вне цикла (`createCameraVector()`). См. [граф обязательств](docs/research/obligations.md).

### Science API (research, ARCH-AUDIT-8)

`make science` builds the autonomous `dist/skymap-science.mjs` ES module for SkyCraft; the single-HTML build remains unchanged as a delivery format. JSON requests contain observer, instant, stable catalog target, operation and exact model fingerprint. See [Science API contract and replay](docs/science-api.md). This is a feasibility API, not full scientific/browser acceptance.

### SkyCraft: Uranus discovery (research, SKYCRAFT-URANUS-001)

`make uranus` produces a standalone historical wide-field experiment in `dist/skycraft-uranus.html`, an independent calculation module and versioned request/result JSON. Compare nine nights in 1781, identify a moving object among real catalogue stars, then reveal the historical answer. This is not a telescope reconstruction; the existing Science API epoch guard is unchanged. See [research notes and numerical evidence](docs/research/uranus-discovery.md).

### SkyCraft: orbit determination (research only)

`SKYCRAFT-URANUS-002` is a standalone Python/SciPy feasibility experiment, not part of the production Science API. Fit circular, parabolic and unrestricted two-body orbits to anonymous synthetic angular observations; compare Gauss preliminary candidates, held-out predictions and finite likelihood profiles. See [report](docs/research/uranus-orbit.md) and [protocol checkpoint](STATE.md). Reproduce with `sh tools/skycraft/orbit2/reproduce.sh /tmp/orbit2` using the pinned already available environment; produces JSON evidence and an offline teacher-facing HTML viewer. No changes to the historical date guard or original UI.
