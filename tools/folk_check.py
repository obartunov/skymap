#!/usr/bin/env python3
"""Проверка data/folk.js — народных названий неба.

Народное имя бесполезно, если висит в пустоте: ключ обязан указывать на
объект, который карта показывает. Проверяется:
  строение    — девять полей, тип из перечня;
  адресность  — созвездие есть в CONSTEL, звезда в NAMED_STARS,
                скопление в CLUSTERS; ключ пишется ровно так, как в
                этих таблицах, иначе карточка ничего не найдёт;
  источник    — название и ссылка обязательны; год либо установлен и
                правдоподобен, либо честно нулевой;
  осмысленность — есть либо имя, либо перевод: строка без обоих пуста.

Запуск: tools/folk_check.py
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
FAIL = 0
KINDS = {"созвездие", "звезда", "скопление", "млечныйпуть"}


def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load_table(fname, varname):
    txt = open(os.path.join(ROOT, "data", fname), encoding="utf-8").read()
    body = re.search(rf"const {varname} = \[\n(.*)\];", txt, re.S).group(1)
    body = re.sub(r'"\s*\+\s*"', "", body)          # строки склеены через +
    rows, depth, cur = [], 0, ""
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


def names_of(varname, fname, col):
    txt = open(os.path.join(ROOT, "data", fname), encoding="utf-8").read()
    body = re.search(rf"const {varname} = \[\n(.*?)\];", txt, re.S).group(1)
    out = set()
    for ln in body.split("\n"):
        ln = ln.strip().rstrip(",")
        if ln.startswith("["):
            try:
                out.add(json.loads(ln)[col])
            except (json.JSONDecodeError, IndexError):
                pass
    return out


def main():
    rows = load_table("folk.js", "FOLK")
    print("=== строение ===")
    check(all(len(r) == 9 for r in rows), "строка не из девяти полей")
    check(all(r[1] in KINDS for r in rows), "тип вне перечня")
    check(all(r[3] or r[4] for r in rows), "нет ни имени, ни перевода")
    trads = sorted({r[0] for r in rows})
    print(f"  записей {len(rows)}, традиции: {', '.join(trads)}")
    noname = [r[2] or r[4] for r in rows if not r[3]]
    if noname:
        print(f"  без родного написания (ждут подтверждения): {', '.join(noname)}")

    print("=== адресность: ключ указывает на объект карты ===")
    cns = names_of("CONSTEL", "catalog.js", 0)
    stars = names_of("NAMED_STARS", "catalog.js", 0)
    cl = names_of("CLUSTERS", "clusters.js", 0)
    for r in rows:
        kind, key = r[1], r[2]
        if kind == "созвездие":
            check(key in cns, f"созвездия «{key}» нет в CONSTEL")
        elif kind == "звезда":
            check(key in stars, f"звезды «{key}» нет в NAMED_STARS")
        elif kind == "скопление":
            check(key in cl, f"скопления «{key}» нет в CLUSTERS")
        else:
            check(key == "", f"у Млечного Пути ключ должен быть пуст, а он «{key}»")
    print(f"  сверено ключей: {len(rows)}")

    print("=== источники ===")
    for r in rows:
        who = r[2] or r[4]
        check(len(r[5]) > 40, f"{who}: пояснение слишком коротко")
        check(len(r[6]) > 10, f"{who}: источник не назван")
        check(isinstance(r[7], int) and (r[7] == 0 or 1500 <= r[7] <= 2100),
              f"{who}: год {r[7]}")
        check(isinstance(r[8], str) and r[8].startswith("http"), f"{who}: нет ссылки")
        year = r[7] or "год не установлен"
        print(f"  {(r[2] or r[4]):20s} {r[6][:52]}, {year}")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
