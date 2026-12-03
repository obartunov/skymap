#!/usr/bin/env python3
"""Разрезает skymap.html на дерево исходников и собирает обратно.

Однофайловость — свойство поставки, а не разработки. Поэтому:
  src/, data/, lib/, app/   — исходники, каждый со своим делом
  build.py                  — склеивает dist/skymap.html

Склейка простая, конкатенацией: весь код живёт в одной области видимости
и ссылается друг на друга по именам, поэтому модули ES тут потребовали бы
переписать перекрёстные ссылки. Конкатенация сохраняет семантику один в
один, а порядок задан списком ORDER.

Проверка сборки: собранный файл обязан пройти все стенды из tests/.
"""
import os, re, sys, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC  = os.path.join(ROOT, "skymap.html")   # для режима split, если понадобится заново

# ── как режем: (файл, заголовок раздела в исходнике) ────────────────
# Порядок здесь же задаёт порядок склейки.
ORDER = [
 ("data/catalog.js",   None),          # каталоги, вынесенные из кода
 ("data/places.js",    None),          # места для выбора точки наблюдения
 ("data/places_moon.js", None),      # места на Луне: селенографические координаты
 ("data/events.js",     None),       # библиотека явлений: рецепты, а не даты
 ("data/comets.js",     None),       # каталог комет: появления и их решения
 ("data/bsc.js",       None),          # метаданные звёзд из BSC5
 ("data/clusters.js",  None),          # звёздные скопления из OpenNGC
 ("data/amend.js",     None),          # поправки к BSC после 1991 года
 ("data/lore.js",      None),          # народные заметки к объектам
 ("data/folk.js",      None),          # народные названия неба
 ("data/conbnd.js",    None),          # границы созвездий (таблица Роман)
 ("data/dso.js",       None),          # галактики и туманности из OpenNGC
 ("data/wmm.js",       None),          # всемирная магнитная модель (склонение)
 ("lib/state.js",      "Исходное состояние."),
 ("app/i18n.js",       "Язык: одна дверь tr()"),
 ("lib/civil_time.js", "Местное среднее солнечное время"),
 ("lib/trail.js",      "Семантическая история следа"),
 ("lib/sample.js",     "Выборка: значения параметра и вычисление."),
 ("lib/event_search.js", "Численный поиск событий"),
 ("lib/astro.js",      "Астрономия"),
 ("lib/magnetic.js",   "Магнитное склонение: компас против истинного севера"),
 ("lib/moonlab.js",    "Лаборатория поворота месяца: учебная Луна на эклиптике"),
 ("lib/geom.js",       "Камера и проекция"),
 ("lib/panorama.js",   "Панорама горизонта: развёртка азимута"),
 ("lib/latlab.js",     "Перенос наблюдателя по широте"),
 ("lib/experiment.js", "Описание опыта"),
 ("lib/precess.js",    "Единая система координат."),
 ("lib/stellar.js",    None),          # общий BSC и собственные движения
 ("app/render.js",     "Отрисовка"),
 ("app/labels.js",     "Расстановка подписей."),
 ("app/sky_bright.js", "Яркость неба. Одна модель на всё"),
 ("app/comet_view.js",  "Натуральный вид кометы: поле показа"),
 ("lib/sunmoon.js",    "Солнце и Луна."),
 ("lib/planets.js",    "Планеты. Метод Шлютера"),
 ("lib/find_engine.js", "Ядро поиска событий: явный наблюдатель"),
 ("lib/daycycle.js",   "Сутки: светлая и тёмная части, границы дня"),
 ("app/search.js",     "Поиск ярких объектов."),
 ("app/objects.js",    "Поиск объектов и состояние найденного"),
 ("app/events.js",     "Библиотека явлений: рецепты и поиск сроков."),
 ("app/phenomena.js",  "Толкователь описаний явлений"),
 ("app/panorama.js",   "Панорама горизонта: рисование"),
 ("app/latitude.js",   "Ползунок широты"),
 ("app/experiment.js", "Оболочка опыта"),
 ("app/find.js",       "Поиск сроков: условие данными"),
 ("app/lifecycle.js",  "Жизненный цикл явления: владение по областям"),
 ("app/scene.js",      "Сцена наблюдения: ссылка на это небо"),
 ("app/clusters.js",   "Звёздные скопления."),
 ("app/dso.js",        "Галактики и туманности."),
 ("app/constel.js",    "Созвездие по координатам."),
 ("app/starinfo.js",   "Метаданные звёзд из BSC5."),
 ("app/milkyway.js",   "Млечный Путь."),
 ("app/showers.js",    "Метеорные потоки."),
 ("app/holes.js",      "Чёрные дыры."),
 ("app/supernovae.js", "Галактические сверхновые."),
 ("app/sky_frame.js",  "Композиция кадра и публикация"),
 ("app/hud.js",        "Показания"),
 ("app/input.js",      "Управление: тянуть"),
 ("app/panel.js",      "Панель"),
 ("app/earth.js",      "Земля: выбор точки наблюдения"),
 ("app/analemma.js",   "Аналемма: годовой навигатор даты"),
 ("app/youngmoon.js",  "Ближайший молодой месяц: дата, а не фаза"),
 ("app/daynight.js",   "Полоса суток: чтение DayCycle, не орган времени"),
 ("app/dayfan.js",     "Соседние суточные дуги: сравнение, а не след"),
 ("app/shot.js",       "Снимок карты."),
 ("app/time.js",       "Время. Ползунок ходит"),
 ("app/sound.js",     "Редкий удар чаши во время хода."),
 ("app/timenav.js",   "Ось времени внизу экрана (проба)"),
 ("app/boot.js",       "Старт"),
]

def split():
    s = open(SRC, encoding="utf-8").read()
    style = s[s.index("<style>")+7 : s.index("</style>")]
    banner = s[: s.index("<!DOCTYPE")]
    # разметка: от <!DOCTYPE до <script>, минус <style>…</style>
    head = s[s.index("<!DOCTYPE") : s.index("<script>")]
    markup = head.replace("<style>"+style+"</style>", "@@STYLE@@")
    js = s[s.index("<script>")+8 : s.rindex("</script>")]
    js = js.replace("</script>", "").replace("<script>", "")

    # позиции заголовков разделов
    heads = [(m.start(), m.group(1)) for m in re.finditer(r"/\* ═{20,}\n   ([^\n]+)", js)]
    heads += [(m.start(), m.group(1)) for m in re.finditer(r"/\* ── ([^\n]+?) ──", js)]
    heads.sort()

    def find(title):
        if title is None:
            return None
        for pos, t in heads:
            if t.startswith(title[:28]):
                return pos
        raise SystemExit(f"раздел не найден: {title!r}")

    marks = [(find(t), f) for f, t in ORDER if t is not None]
    marks.sort()
    out = {}
    # всё до первого раздела — упакованные каталоги звёзд, границ и фигур
    out["data/embedded.js"] = js[:marks[0][0]]
    for i, (pos, fname) in enumerate(marks):
        end = marks[i+1][0] if i+1 < len(marks) else len(js)
        out[fname] = js[pos:end]

    # Каталоги, попавшие внутрь кода, выносим в data/: смешивать данные и
    # алгоритмы в одном файле — ровно то, от чего мы уходим.
    DATA_CONSTS = ["MWDATA", "SHOWERS", "HOLES", "SNE",
                   "NAMED_STARS", "DEEPSKY", "CONSTEL", "PLANETS"]
    for fname in list(out):
        body = out[fname]
        moved = []
        for name in DATA_CONSTS:
            m = re.search(r"^(/\*(?:[^*]|\*(?!/))*\*/\s*)?const " + name +
                          r"\s*=\s*[\[\"](?:.|\n)*?\];?\n", body, re.M)
            if not m:
                continue
            moved.append(m.group(0))
            body = body[:m.start()] + body[m.end():]
        if moved:
            out[fname] = body
            out.setdefault("data/catalog.js", "")
            out["data/catalog.js"] += "".join(moved)

    for rel, text in [("src/index.html", markup), ("src/style.css", style),
                      ("src/banner.txt", banner)] + list(out.items()):
        path = os.path.join(ROOT, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, "w", encoding="utf-8").write(text)
    print(f"разрезано на {len(out)+3} файлов")
    for rel in ["src/index.html", "src/style.css", "data/embedded.js"] + [f for f, _ in ORDER]:
        p = os.path.join(ROOT, rel)
        print(f"  {rel:24s} {os.path.getsize(p)/1024:8.1f} КБ")

# ── Комментарии остаются в дереве, но не едут в поставку ─────────────
#
# Треть собранного файла — объяснения решений: 402 КБ блочных комментариев
# в коде, 25 КБ в стилях, 16 КБ в разметке. Человеку на телефоне они не
# нужны ни разу, а из исходников убирать их нельзя: это и есть история
# того, почему сделано так.
#
# Резать регулярками нельзя. В JS есть строки, шаблоны и литералы
# регулярных выражений, и внутри любого из них может стоять /* или //:
# «https://example.org» регулярка приняла бы за начало комментария и
# съела бы остаток строки. Поэтому идём посимвольно и различаем, где
# находимся. Это не минификатор: имена, пробелы и переносы не трогаются
# вовсе — только вырезаются комментарии.

# Литерал регулярного выражения от деления отличается по тому, что стояло
# ПЕРЕД косой чертой: после значения (имя, число, скобка) это деление,
# после оператора или ключевого слова — начало литерала.
СЛОВА_ПЕРЕД_РЕГЭКСПОМ = {
    "return", "typeof", "instanceof", "in", "of", "new", "delete", "void",
    "throw", "case", "do", "else", "yield", "await",
}

def безКомментариевJS(src):
    вых = []
    i, n = 0, len(src)
    последнее = ""          # последний значимый символ
    слово = ""              # и последнее слово — ради `return /re/`
    while i < n:
        c = src[i]
        if c in "\"'":                                   # строка в кавычках
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            вых.append(src[i:j+1]); i = j + 1; последнее = "s"; слово = ""; continue
        if c == "`":                                     # шаблон, внутри может быть ${...}
            j = i + 1
            глубина = 0
            while j < n:
                if src[j] == "\\": j += 2; continue
                if глубина == 0 and src[j] == "`": break
                if src[j] == "$" and j+1 < n and src[j+1] == "{": глубина += 1; j += 2; continue
                if глубина and src[j] == "}": глубина -= 1
                j += 1
            вых.append(src[i:j+1]); i = j + 1; последнее = "s"; слово = ""; continue
        if c == "/" and i+1 < n and src[i+1] == "*":      # блочный комментарий
            j = src.index("*/", i+2) + 2
            # переводы строк сохраняем: номера строк в сообщениях об
            # ошибках должны остаться теми же, что в исходнике
            вых.append("\n" * src.count("\n", i, j))
            i = j; continue
        if c == "/" and i+1 < n and src[i+1] == "/":      # строчный комментарий
            j = src.find("\n", i)
            i = n if j < 0 else j; continue
        if c == "/" and (последнее in "=(,:[!&|?{};+-*%~^<>" or последнее == ""
                         or слово in СЛОВА_ПЕРЕД_РЕГЭКСПОМ):   # литерал регулярки
            j = i + 1
            вКлассе = False
            while j < n:
                if src[j] == "\\": j += 2; continue
                if src[j] == "[": вКлассе = True
                elif src[j] == "]": вКлассе = False
                elif src[j] == "/" and not вКлассе: break
                elif src[j] == "\n": break                # незакрытый — значит было деление
                j += 1
            вых.append(src[i:j+1]); i = j + 1; последнее = "s"; слово = ""; continue
        if c.isalnum() or c in "_$": слово += c
        elif not c.isspace(): слово = ""
        if not c.isspace(): последнее = c
        вых.append(c); i += 1
    return "".join(вых)

def безКомментариевCSS(src):
    вых = []; i = 0; n = len(src)
    while i < n:
        c = src[i]
        if c in "\"'":
            j = i + 1
            while j < n and src[j] != c:
                j += 2 if src[j] == "\\" else 1
            вых.append(src[i:j+1]); i = j + 1; continue
        if c == "/" and i+1 < n and src[i+1] == "*":
            j = src.index("*/", i+2) + 2
            вых.append("\n" * src.count("\n", i, j)); i = j; continue
        вых.append(c); i += 1
    return "".join(вых)

def безКомментариевHTML(src):
    return re.sub(r"<!--(?!\[if).*?-->", "", src, flags=re.S)

def build(outdir="dist", release=False):
    T = lambda *a: os.path.join(ROOT, *a)
    banner = open(T("src/banner.txt"), encoding="utf-8").read()
    markup = open(T("src/index.html"), encoding="utf-8").read()
    style  = open(T("src/style.css"),  encoding="utf-8").read()
    parts  = [open(T("data/embedded.js"), encoding="utf-8").read()]
    # явления описаны данными: json остаётся json и в дереве, и в сборке
    описания = open(T("data/phenomena.json"), encoding="utf-8").read()
    parts.append("window.PHENOMENA = " + описания.strip() + ";\n")
    # Звук едет ВНУТРИ файла: карта остаётся одним автономным документом
    # и на телефоне без сети звучит так же, как с ней.
    #
    # Имя, кодек и длительность НЕ зашиты: сборщик берёт единственный
    # звуковой файл из assets/ и подставляет его тип по расширению.
    # Заменить звук — значит положить туда другой файл, и только.
    import base64, glob
    ЗВУКИ = {".ogg": "audio/ogg", ".oga": "audio/ogg", ".mp3": "audio/mpeg",
             ".m4a": "audio/mp4", ".wav": "audio/wav", ".opus": "audio/ogg"}
    найдено = [p for p in sorted(glob.glob(T("assets/*")))
               if os.path.splitext(p)[1].lower() in ЗВУКИ]
    if len(найдено) != 1:
        raise SystemExit(f"в assets/ должен лежать ровно один звук, найдено {len(найдено)}")
    путь = найдено[0]
    тип = ЗВУКИ[os.path.splitext(путь)[1].lower()]
    звук = base64.b64encode(open(путь, "rb").read()).decode()
    parts.append(f'window.BOWL_SOUND = "data:{тип};base64,{звук}";\n')
    print(f"  звук: {os.path.basename(путь)} — {os.path.getsize(путь)/1024:.1f} КБ, {тип}")
    # Земля едет тем же путём, что и звук: единственная картинка из
    # assets/ уходит внутрь файла. Карта остаётся автономной — на телефоне
    # без сети Земля открывается так же, как с ней, и запросов в сеть у
    # неё нет ни одного.
    КАРТИНКИ = {".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg"}
    видно = [p for p in sorted(glob.glob(T("assets/*")))
             if os.path.splitext(p)[1].lower() in КАРТИНКИ]
    if len(видно) != 1:
        raise SystemExit(f"в assets/ должна лежать ровно одна картинка, найдено {len(видно)}")
    путьЗ = видно[0]
    типЗ = КАРТИНКИ[os.path.splitext(путьЗ)[1].lower()]
    земля = base64.b64encode(open(путьЗ, "rb").read()).decode()
    parts.append(f'window.EARTH_MAP = "data:{типЗ};base64,{земля}";\n')
    print(f"  Земля: {os.path.basename(путьЗ)} — {os.path.getsize(путьЗ)/1024:.1f} КБ, {типЗ}")
    for f, _ in ORDER:
        parts.append(open(T(f), encoding="utf-8").read())
    # Отметка сборки — видимая, в панели. Без неё нельзя отличить свежий
    # файл от вчерашнего: телефон сохраняет новый рядом со старым, ярлык
    # ведёт на прежний, и правка «не работает» без всякой причины.
    import subprocess, datetime
    try:
        хеш = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT,
                             capture_output=True, text=True).stdout.strip() or "-"
    except Exception:
        хеш = "-"
    когда = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
    markup = markup.replace("@@BUILD@@", f"{когда} · {хеш}")
    js = "".join(parts)
    if release:
        б = lambda t: len(t.encode("utf-8"))
        было = б(js) + б(style) + б(markup)
        js, style, markup = (безКомментариевJS(js), безКомментариевCSS(style),
                             безКомментариевHTML(markup))
        # banner НЕ трогаем нарочно: это происхождение карты и ссылка на
        # astronet.ru, по которой она сделана. Единственный комментарий,
        # который обязан доехать до человека.
        print(f"  комментарии сняты: {(было - б(js) - б(style) - б(markup))/1024:.1f} КБ")
    html = banner + markup.replace("@@STYLE@@", "<style>"+style+"</style>") \
         + "<script>\n" + js + "</script>\n</body>\n</html>\n"
    os.makedirs(os.path.join(ROOT, outdir), exist_ok=True)
    dst = os.path.join(ROOT, outdir, "skymap.html")
    open(dst, "w", encoding="utf-8").write(html)
    print(f"собрано {dst} — {os.path.getsize(dst)/1024:.1f} КБ")
    return dst

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "split":
        split()
    else:
        build(release="release" in sys.argv[1:])
