#!/usr/bin/env python3
"""Проверка data/dso.js против OpenNGC.

Данные извлекаются из источника заново и сверяются построчно: тот же
набор, те же координаты, величины, оси и углы. Отдельно:
  русские имена   — только те, что есть в списке DEEPSKY: своих не
                    выдумываем, и подпись не должна разойтись со старым
                    списком;
  известные       — Туманность Андромеды, Магеллановы Облака, Лагуна,
                    Кольцо и Гантель обязаны присутствовать, лежать где
                    положено и иметь правдоподобный размер;
  разделение      — скопления лежат в clusters.js и сюда попадать не
                    должны, иначе объект нарисуется дважды.

Запуск: tools/dso_check.py [каталог с NGC.csv и addendum.csv]
"""
import csv, io, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from clusters_extract import desig, dms, fetch, hms  # noqa: E402
from dso_extract import KINDS, MAGLIM, ru_names  # noqa: E402

FAIL = 0

# обозначение -> (RA ч, Dec град, величина, большая ось в минутах, допуск по месту)
KNOWN = {
    "M31":        (0.712, 41.27, 3.4, 178, 0.2),
    "ESO056-115": (5.393, -69.76, 0.3, 646, 0.4),   # Большое Магелланово
    "NGC292":     (0.879, -72.83, 2.3, 300, 0.3),   # Малое Магелланово
    "M8":         (18.06, -24.38, 5.8, 45, 0.2),
    "M57":        (18.89, 33.03, 8.8, 1.3, 0.2),
    "M27":        (19.99, 22.72, 7.4, 6.7, 0.2),
    "M42":        None,                              # у OpenNGC это Cl+N — в скоплениях
}


def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load(fname, varname):
    txt = open(os.path.join(ROOT, "data", fname), encoding="utf-8").read()
    body = re.search(rf"const {varname} = \[\n(.*?)\];", txt, re.S).group(1)
    return [json.loads(ln.strip().rstrip(",")) for ln in body.split("\n") if ln.strip()]


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    try:
        raw = []
        for name in ("NGC.csv", "addendum.csv"):
            raw += list(csv.DictReader(io.StringIO(fetch(name, folder)), delimiter=";"))
    except OSError as e:
        print(f"OpenNGC недоступен ({e}) — сверка не выполнена")
        sys.exit(1)

    ours = load("dso.js", "DSO")
    clusters = {c[1] for c in load("clusters.js", "CLUSTERS")}

    print("=== строение ===")
    check(all(len(o) == 9 for o in ours), "строка не из девяти полей")
    check(all(o[8] in KINDS for o in ours), "тип вне перечня")
    check(all(o[4] <= MAGLIM for o in ours), f"есть объекты слабее {MAGLIM}")
    check(all(o[6] <= o[5] or o[5] == 0 for o in ours), "малая ось больше большой")
    check(all(0 <= o[7] <= 180 for o in ours), "позиционный угол вне 0..180")
    ds = [o[1] for o in ours]
    check(len(ds) == len(set(ds)), "обозначение повторяется")
    kinds = {}
    for o in ours:
        kinds[o[8]] = kinds.get(o[8], 0) + 1
    print(f"  объектов {len(ours)}: " + ", ".join(f"{KINDS[k]} {v}" for k, v in sorted(kinds.items())))
    print(f"  южнее -30°: {sum(1 for o in ours if o[3] < -30)}")

    print("=== скопления сюда не попали ===")
    both = sorted(set(ds) & clusters)
    check(not both, f"объект и в скоплениях, и здесь — нарисуется дважды: {both}")
    print(f"  пересечений с clusters.js нет ({len(clusters)} скоплений)")

    print("=== набор и поля против OpenNGC ===")
    want = {}
    for r in raw:
        if r["Type"] not in KINDS or not r["RA"].strip():
            continue
        s = r["V-Mag"].strip()
        if not s or float(s) > MAGLIM:
            continue
        maj = float(r["MajAx"]) if r["MajAx"].strip() else 0.0
        mi = float(r["MinAx"]) if r["MinAx"].strip() else maj
        pa = float(r["PosAng"]) if r["PosAng"].strip() else 0.0
        want[desig(r)] = (round(hms(r["RA"]), 4), round(dms(r["Dec"]), 3),
                          round(float(s), 1), round(maj, 1), round(mi, 1), round(pa), r["Type"])
    check(set(ds) == set(want), f"набор расходится: {sorted(set(ds) ^ set(want))[:8]}")
    for o in ours:
        w = want.get(o[1])
        if w:
            check(tuple(o[2:]) == w, f"{o[1]}: {o[2:]} против {list(w)}")
    print(f"  сверено полей у {len(ours)} объектов")

    print("=== русские имена только из DEEPSKY ===")
    ru = ru_names()
    for o in ours:
        if o[0]:
            check(ru.get(o[1]) == o[0], f"{o[1]}: имя «{o[0]}» не из списка DEEPSKY")
    print(f"  с именем {sum(1 for o in ours if o[0])}: " +
          ", ".join(o[0] for o in ours if o[0]))

    print("=== известные объекты на своих местах ===")
    byd = {o[1]: o for o in ours}
    for d, exp in KNOWN.items():
        if exp is None:
            check(d not in byd, f"{d} должен лежать в скоплениях, а он здесь")
            continue
        o = byd.get(d)
        if not check(o is not None, f"нет {d}"):
            continue
        ra, dec, mag, maj, tol = exp
        off = math.hypot((o[2]-ra)*15*math.cos(math.radians(dec)), o[3]-dec)
        check(off <= tol, f"{d}: {off:.2f}° от ожидаемого места")
        check(abs(o[4]-mag) <= 0.35, f"{d}: величина {o[4]} против {mag}")
        check(abs(o[5]-maj) <= max(2.0, maj*0.05), f"{d}: большая ось {o[5]}′ против {maj}′")
    print(f"  проверено {sum(1 for v in KNOWN.values() if v)}: место, величина, размер")

    print("=== рукописный DEEPSKY покрыт целиком ===")
    # он больше не идёт ни в поиск, ни под указатель — иначе объект
    # находится дважды; но остаётся источником русских имён, поэтому
    # каждая его запись обязана иметь пару в dso.js или clusters.js
    txt = open(os.path.join(ROOT, "data", "catalog.js"), encoding="utf-8").read()
    body = re.search(r"const DEEPSKY = \[\n(.*?)\];", txt, re.S).group(1)
    deep = [json.loads(ln.strip().rstrip(",")) for ln in body.split("\n")
            if ln.strip().startswith("[")]
    cl_rows = load("clusters.js", "CLUSTERS")
    orphan = []
    for d in deep:
        near = any(abs(d[2]-x[2]) < 0.05 and abs(d[3]-x[3]) < 0.5
                   for x in ours + cl_rows)
        if not near:
            orphan.append(d[0])
    check(not orphan, f"в DEEPSKY есть объекты, которых больше нигде нет: {orphan}")
    print(f"  все {len(deep)} записи имеют пару в dso.js или clusters.js")

    print("=== известный пробел: яркие объекты без V-величины ===")
    lost = []
    for r in raw:
        if r["Type"] not in KINDS or not r["RA"].strip():
            continue
        v, b = r["V-Mag"].strip(), r["B-Mag"].strip()
        if v or not b:
            continue
        try:
            bb = float(b)
        except ValueError:
            continue
        if bb <= 8:
            lost.append((desig(r), bb, r["Common names"].split(",")[0]))
    lost.sort(key=lambda x: x[1])
    print(f"  ярче 8 величины по B и без V — {len(lost)}, поэтому в данные не попали:")
    for d, b, nm in lost[:6]:
        print(f"    {d:10s} B={b:4.1f}  {nm}")
    check(len(lost) <= 25, f"пробел вырос до {len(lost)} объектов — источник изменился")
    print("  среди них туманность Киля: главный южный объект карта не рисует")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
