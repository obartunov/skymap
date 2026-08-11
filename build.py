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
 ("data/studies.js",    None),      # исследования: вопрос, попытка, объяснение
 ("data/bsc.js",       None),          # метаданные звёзд из BSC5
 ("data/clusters.js",  None),          # звёздные скопления из OpenNGC
 ("data/amend.js",     None),          # поправки к BSC после 1991 года
 ("data/lore.js",      None),          # народные заметки к объектам
 ("data/folk.js",      None),          # народные названия неба
 ("data/conbnd.js",    None),          # границы созвездий (таблица Роман)
 ("data/dso.js",       None),          # галактики и туманности из OpenNGC
 ("lib/state.js",      "Исходное состояние."),
 ("app/i18n.js",       "Язык: одна дверь tr()"),
 ("lib/sample.js",     "Выборка: значения параметра и вычисление."),
 ("lib/astro.js",      "Астрономия"),
 ("lib/geom.js",       "Камера и проекция"),
 ("lib/precess.js",    "Единая система координат."),
 ("app/render.js",     "Отрисовка"),
 ("app/labels.js",     "Расстановка подписей."),
 ("app/sky_bright.js", "Яркость неба. Одна модель на всё"),
 ("lib/sunmoon.js",    "Солнце и Луна."),
 ("lib/planets.js",    "Планеты. Метод Шлютера"),
 ("app/search.js",     "Поиск ярких объектов."),
 ("app/events.js",     "Библиотека явлений: рецепты и поиск сроков."),
 ("app/phenomena.js",  "Толкователь описаний явлений"),
 ("app/find.js",       "Поиск сроков: условие данными"),
 ("app/scene.js",      "Сцена наблюдения: ссылка на это небо"),
 ("app/study.js",      "Ход исследования"),
 ("app/clusters.js",   "Звёздные скопления."),
 ("app/dso.js",        "Галактики и туманности."),
 ("app/constel.js",    "Созвездие по координатам."),
 ("app/starinfo.js",   "Метаданные звёзд из BSC5."),
 ("app/milkyway.js",   "Млечный Путь."),
 ("app/showers.js",    "Метеорные потоки."),
 ("app/holes.js",      "Чёрные дыры."),
 ("app/supernovae.js", "Галактические сверхновые."),
 ("app/hud.js",        "Показания"),
 ("app/input.js",      "Управление: тянуть"),
 ("app/panel.js",      "Панель"),
 ("app/shot.js",       "Снимок карты."),
 ("app/time.js",       "Время. Ползунок ходит"),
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

def build(outdir="dist"):
    T = lambda *a: os.path.join(ROOT, *a)
    banner = open(T("src/banner.txt"), encoding="utf-8").read()
    markup = open(T("src/index.html"), encoding="utf-8").read()
    style  = open(T("src/style.css"),  encoding="utf-8").read()
    parts  = [open(T("data/embedded.js"), encoding="utf-8").read()]
    # явления описаны данными: json остаётся json и в дереве, и в сборке
    описания = open(T("data/phenomena.json"), encoding="utf-8").read()
    parts.append("window.PHENOMENA = " + описания.strip() + ";\n")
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
    html = banner + markup.replace("@@STYLE@@", "<style>"+style+"</style>") \
         + "<script>\n" + "".join(parts) + "</script>\n</body>\n</html>\n"
    os.makedirs(os.path.join(ROOT, outdir), exist_ok=True)
    dst = os.path.join(ROOT, outdir, "skymap.html")
    open(dst, "w", encoding="utf-8").write(html)
    print(f"собрано {dst} — {os.path.getsize(dst)/1024:.1f} КБ")
    return dst

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "split":
        split()
    else:
        build()
