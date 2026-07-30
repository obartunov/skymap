#!/usr/bin/env python3
"""Проверка data/amend.js — поправок к BSC5.

Поправка имеет смысл только если известно, что именно она исправляет, и
откуда взята. Проверяется:
  строение    — шесть полей, HR целый, величина неотрицательная;
  адресность  — такой HR в каталоге есть, и звезда с ним лежит там же,
                где её ожидает поправка (сверяется с BSC по имени);
  предмет     — величина, которую поправка заменяет, действительно
                стоит в BSC5 (иначе поправка исправляет то, чего нет);
  источник    — есть название, год и ссылка; год позже 1991, иначе это
                не поправка к каталогу, а его же содержимое;
  осмысленность — новая величина заметно отличается от каталожной.

Запуск: tools/amend_check.py [путь к bsc5.dat]
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from bsc_extract import load_bsc, load_ours, match  # noqa: E402

FAIL = 0

# что поправка исправляет: HR -> (обозначение в BSC, величина BSC, новая)
# Поля BSC: номер Флемстида, байеровская буква, код созвездия.
EXPECT = {
    2061: (("58", "Alp", "Ori"), 0.50, 0),    # Бетельгейзе: величина не меняется
    5958: (("", "", ""),         2.0, 9.8),   # T CrB: в BSC блеск вспышки
}


def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load_amend():
    txt = open(os.path.join(HERE, "..", "data", "amend.js"), encoding="utf-8").read()
    body = re.search(r"const AMEND = \[\n(.*)\];", txt, re.S).group(1)
    # строки склеены из кусков через +; собираем выражение в JSON-совместимый вид
    body = re.sub(r'"\s*\+\s*"', "", body)
    rows = []
    depth, cur = 0, ""
    for ch in body:
        if ch == "[":
            depth += 1
        if depth:
            cur += ch
        if ch == "]":
            depth -= 1
            if depth == 0:
                rows.append(json.loads(cur.replace("\n", " ")))
                cur = ""
    return rows


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else None
    rows = load_amend()
    print("=== строение ===")
    check(all(len(r) == 7 for r in rows), "строка не из семи полей")
    check(all(isinstance(r[1], int) and r[1] > 0 for r in rows), "HR не целый положительный")
    check(all(isinstance(r[2], (int, float)) and r[2] >= 0 for r in rows), "величина отрицательная")
    hrs = [r[1] for r in rows]
    check(len(hrs) == len(set(hrs)), "HR повторяется")
    print(f"  поправок {len(rows)}: " + ", ".join(f"{r[0]} (HR {r[1]})" for r in rows))

    print("=== источники ===")
    for name, hr, mag, note, srcname, year, url in rows:
        check(len(note) > 40, f"{name}: пояснение слишком короткое, чтобы быть полезным")
        check(len(srcname) > 10, f"{name}: источник не назван")
        check(isinstance(year, int) and 1992 <= year <= 2100,
              f"{name}: год {year} — поправка обязана быть новее каталога 1991 года")
        check(isinstance(url, str) and url.startswith("http"), f"{name}: нет ссылки")
        print(f"  {name:12s} {srcname}, {year}")

    print("=== предмет поправки против BSC5 ===")
    try:
        bsc = load_bsc(path)
    except OSError as e:
        print(f"  bsc5.dat недоступен ({e}) — сверка не выполнена")
        sys.exit(1)
    ours = load_ours()
    pair = match(ours, bsc)
    byhr = {hr: i for i, (hr, d, dm) in pair.items()}
    for name, hr, mag, note, srcname, year, url in rows:
        if not check(hr in bsc, f"{name}: HR {hr} нет в BSC5"):
            continue
        check(hr in byhr, f"{name}: HR {hr} есть в BSC5, но не в нашем каталоге")
        b = bsc[hr]
        got = (b["flam"], b["bay"], b["cns"])
        want = EXPECT.get(hr)
        if not check(want is not None, f"{name}: поправка без записи в EXPECT — предмет не сверить"):
            continue
        check(got == want[0], f"{name}: в BSC это {got}, ожидалось {want[0]}")
        check(abs(float(b["v"]) - want[1]) < 1e-9,
              f"{name}: в BSC величина {b['v']}, поправка писана против {want[1]}")
        check(mag == want[2], f"{name}: новая величина {mag}, ожидалась {want[2]}")
        if mag:
            check(abs(mag - float(b["v"])) > 0.3,
                  f"{name}: новая величина {mag} почти равна каталожной {b['v']}")
            print(f"  {name:12s} величина {b['v']} -> {mag}")
        else:
            print(f"  {name:12s} величина не меняется, поправка поясняющая")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
