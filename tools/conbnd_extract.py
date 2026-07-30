#!/usr/bin/env python3
"""Границы созвездий -> data/conbnd.js.

Таблица Н. Роман (Roman N. G. Identification of a Constellation From
Position. PASP 99, 695, 1987; каталог VizieR VI/42): 357 полос в
равноденствии B1875, по которым созвездие определяется для любой точки.
Порядок строк значим и сохраняется как есть.

Машиночитаемая копия берётся из модуля Astro::Coord::Constellations
(github.com/dkechag/Astro-Coord-Constellations): в нём таблица встроена
в исходник как массив Perl. Верность копии проверяется не доверием к
зеркалу, а сверкой результата с 3141 звездой, у которой созвездие
известно из обозначения BSC, — tools/conbnd_check.py.

Запуск: tools/conbnd_extract.py [путь к Constellations.pm]
Без пути файл берётся из сети.
"""
import os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
SRC = ("https://raw.githubusercontent.com/dkechag/Astro-Coord-Constellations/"
       "master/lib/Astro/Coord/Constellations.pm")


def fetch(path=None):
    if path:
        return open(path, encoding="utf-8").read()
    with urllib.request.urlopen(SRC, timeout=60) as f:
        return f.read().decode("utf-8")


def main():
    txt = fetch(sys.argv[1] if len(sys.argv) > 1 else None)
    body = txt[txt.index("my @boundary_table = ("):]
    body = body[:body.index("\n);")]
    rows = re.findall(r"\[\s*([\d.]+),\s*([\d.]+),\s*([-\d.]+),\s*'(\w+)'\s*\]", body)
    if len(rows) != 357:
        sys.exit(f"строк {len(rows)}, у Роман 357 — источник изменился")
    lines = ",\n".join(f'[{float(lo):g},{float(hi):g},{float(dec):g},"{con}"]'
                       for lo, hi, dec, con in rows)
    js = '''/* Границы созвездий для опознания по координатам.

   Таблица Н. Роман (Roman N. G. Identification of a Constellation From
   Position. PASP 99, 695, 1987; каталог VizieR VI/42): 357 полос,
   покрывающих всё небо. Порядок строк значим — идут сверху вниз по
   склонению, и созвездием считается первая полоса, в которую точка
   попала. Координаты полос даны в равноденствии B1875, поэтому точку
   перед поиском надо привести к нему.

   Файл порождается tools/conbnd_extract.py, править руками нечего.
   Верность проверяется независимо: tools/conbnd_check.py опознаёт по
   этой таблице 3141 звезду, у которой созвездие известно из обозначения
   BSC, и требует полного совпадения.

   Поля: RA от, RA до (часы B1875), склонение не ниже (градусы B1875),
   код созвездия. */
const CONBND = [
''' + lines + '];\n'
    open(os.path.join(ROOT, "data", "conbnd.js"), "w", encoding="utf-8").write(js)
    print(f"полос {len(rows)}, созвездий {len({r[3] for r in rows})}, "
          f"{len(js)/1024:.1f} КБ")


if __name__ == "__main__":
    main()
