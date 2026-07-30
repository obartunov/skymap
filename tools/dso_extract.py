#!/usr/bin/env python3
"""Галактики и туманности из OpenNGC -> data/dso.js.

Скопления лежат отдельно (data/clusters.js): у них своя форма и свой
порядок отбора. Здесь — всё остальное, что видно в бинокль и небольшую
трубу: галактики, планетарные и диффузные туманности, области HII,
остатки сверхновых до 10-й величины.

Русские имена берутся из готового списка DEEPSKY в data/catalog.js по
обозначению: там они уже выверены. Своих имён не выдумываем.

Размер и вытянутость берутся из OpenNGC (большая и малая оси,
позиционный угол): Туманность Андромеды занимает три градуса и кружком
не изображается.

Запуск: tools/dso_extract.py [каталог с NGC.csv и addendum.csv]


ИЗВЕСТНЫЙ ПРОБЕЛ (величины протяжённых объектов).
  Берётся только V-величина: подстановка B смешала бы две фотометрии, а
  величина решает видимость. Но у OpenNGC для многих ярких туманностей
  V нет вовсе, а у части галактик она неправдоподобна. Из-за этого мимо
  выборки проходят, в частности:
      NGC 3372  туманность Киля  — V нет, B = 3.0, размер два градуса;
                это едва ли не главное украшение южного неба;
      NGC 7000  Северная Америка — V нет, B = 4.0;
      NGC 1499  Калифорния       — V нет, B = 5.0;
      NGC 2238  Розетка          — V нет, B = 6.0;
      NGC 253   галактика Скульптора — V = 11.11 при B = 7.94, то есть
                V явно ошибочна (для спирали B-V около 0.9).
  Всего ярче 8-й величины по B и без V — двадцать объектов.
  Следствие: карта не показывает несколько самых заметных туманностей,
  и сильнее всего это бьёт по южному небу.
  Закрывается либо источником с интегральными величинами протяжённых
  объектов, либо явным хранением того, в какой полосе измерена величина.
  Пока не закрыто.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from clusters_extract import desig, dms, fetch, hms  # noqa: E402

import csv, io  # noqa: E402

KINDS = {"G": "галактика", "PN": "планетарная туманность", "Neb": "туманность",
         "HII": "область HII", "SNR": "остаток сверхновой"}
MAGLIM = 10.0


# обозначение в OpenNGC для объектов, названных в DEEPSKY по-другому
ALIAS = {"Большое Магелланово облако": "ESO056-115",
         "Малое Магелланово облако": "NGC292"}


def ru_names():
    """Русские имена из DEEPSKY.

    В списке они записаны тремя способами: «Имя (M31)», «M8 Лагуна» и
    просто «M33». Обозначение вынимается из любого, а само имя — то, что
    от строки осталось; если не осталось ничего, имени нет и подписывать
    нечем."""
    txt = open(os.path.join(ROOT, "data", "catalog.js"), encoding="utf-8").read()
    body = re.search(r"const DEEPSKY = \[\n(.*?)\];", txt, re.S).group(1)
    out = {}
    for ln in body.split("\n"):
        ln = ln.strip().rstrip(",")
        if not ln.startswith("["):
            continue
        name = json.loads(ln)[0]
        if name in ALIAS:
            out[ALIAS[name]] = name
            continue
        m = re.search(r"\b(M|NGC|IC)\s*(\d+)\b", name)
        if not m:
            continue
        key = f"{m.group(1)}{int(m.group(2))}"
        rest = re.sub(r"\(?\b(M|NGC|IC)\s*\d+\b\)?", "", name).strip(" ()")
        if rest:
            out[key] = rest
    return out


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    rows = []
    for name in ("NGC.csv", "addendum.csv"):
        rows += list(csv.DictReader(io.StringIO(fetch(name, folder)), delimiter=";"))
    ru = ru_names()
    out, named = [], 0
    for r in rows:
        if r["Type"] not in KINDS or not r["RA"].strip():
            continue
        s = r["V-Mag"].strip()
        if not s:
            continue
        v = float(s)
        if v > MAGLIM:
            continue
        d = desig(r)
        maj = float(r["MajAx"]) if r["MajAx"].strip() else 0.0
        mi = float(r["MinAx"]) if r["MinAx"].strip() else maj
        pa = float(r["PosAng"]) if r["PosAng"].strip() else 0.0
        nm = ru.get(d, "")
        if nm:
            named += 1
        out.append([nm, d, round(hms(r["RA"]), 4), round(dms(r["Dec"]), 3),
                    round(v, 1), round(maj, 1), round(mi, 1), round(pa), r["Type"]])
    out.sort(key=lambda x: x[4])
    kinds = {}
    for o in out:
        kinds[o[8]] = kinds.get(o[8], 0) + 1

    body = ",\n".join(json.dumps(o, ensure_ascii=False) for o in out)
    js = f'''/* Галактики и туманности из OpenNGC до {MAGLIM:.0f}-й величины.
   Скопления лежат отдельно, в data/clusters.js: у них своя форма и свой
   отбор. Русские имена взяты из списка DEEPSKY в data/catalog.js по
   обозначению — своих не выдумываем. Размер и вытянутость (большая и
   малая оси, позиционный угол) из OpenNGC: Туманность Андромеды
   занимает три градуса и кружком не изображается.
   Проверка — tools/dso_check.py.
   Поля: имя ru (может быть пусто), обозначение, RA(ч), Dec(град),
   величина, большая ось и малая в угловых минутах, позиционный угол,
   тип OpenNGC. */
const DSO = [
{body}];
'''
    open(os.path.join(ROOT, "data", "dso.js"), "w", encoding="utf-8").write(js)
    print("объектов " + str(len(out)) + ": " +
          ", ".join(f"{KINDS[k]} {v}" for k, v in sorted(kinds.items())))
    print(f"  с русским именем {named}, южнее -30°: {sum(1 for o in out if o[3] < -30)}")
    print(f"data/dso.js: {len(js)/1024:.1f} КБ")


if __name__ == "__main__":
    main()
