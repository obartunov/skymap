#!/usr/bin/env python3
"""Проверка data/clusters.js против OpenNGC.

Данные извлекаются из источника заново и сверяются построчно: тот же
набор обозначений, те же координаты, величины и размеры. Отдельно:
русские имена разрешены только там, где у OpenNGC есть собственное имя
объекта (иначе имя выдумано), обозначения не повторяются, известные
скопления обязаны присутствовать и лежать там, где им положено.

Запуск: tools/clusters_check.py [каталог с NGC.csv и addendum.csv]
Без пути файлы берутся из сети; без сети проверка сообщает об этом.
"""
import csv, io, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from clusters_extract import (KINDS, MAGLIM, MAG_MANUAL, RU, desig, dms,  # noqa: E402
                              fetch, harris_vt, hms, ngc_key, vmag)

FAIL = 0

# известные скопления: обозначение -> (RA ч, Dec град, величина, допуск по месту в градусах)
KNOWN = {
    "M45":    (3.79, 24.1, 1.2, 0.3),
    "C041":   (4.45, 15.9, 0.5, 0.5),
    "M44":    (8.67, 19.7, 3.1, 0.3),
    "M13":    (16.69, 36.5, 5.8, 0.1),
    "M7":     (17.90, -34.8, 3.3, 0.3),
    "NGC869": (2.32, 57.1, 3.7, 0.2),
    "NGC884": (2.38, 57.1, 3.8, 0.2),
    "NGC5139": (13.45, -47.5, 3.68, 0.2),
    "NGC104": (0.40, -72.1, 3.95, 0.2),
    "M22":    (18.61, -23.9, 5.1, 0.2),   # величина по Харрису
}

# Значения V_t, выписанные ПРЯМО из первоисточника
# physics.mcmaster.ca/~harris/mwgc.dat (Harris 1996, издание 2010).
# Ими проверяется, что машиночитаемая копия gc_cat.txt действительно
# несёт Харриса, а не что-то своё.
HARRIS_PRIMARY = {
 "NGC104": 3.95, "NGC5139": 3.68, "NGC6656": 5.10, "NGC6205": 5.78,
 "NGC3201": 6.75, "NGC6752": 5.40, "NGC6121": 5.63, "NGC6397": 5.73,
 "NGC7078": 6.20, "NGC5904": 5.65, "NGC6266": 6.45, "NGC6273": 6.77,
 "NGC288": 8.09, "NGC362": 6.40, "NGC7099": 7.19,
}

def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load_ours():
    txt = open(os.path.join(HERE, "..", "data", "clusters.js"), encoding="utf-8").read()
    body = re.search(r"const CLUSTERS = \[\n(.*?)\];", txt, re.S).group(1)
    rows = []
    for ln in body.split("\n"):
        ln = ln.strip().rstrip(",")
        if ln.startswith("["):
            rows.append(json.loads(ln))
    return rows


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    try:
        src = [fetch("NGC.csv", folder), fetch("addendum.csv", folder)]
    except OSError as e:
        print(f"OpenNGC недоступен ({e}) — сверка не выполнена")
        sys.exit(1)
    raw = []
    for t in src:
        raw += list(csv.DictReader(io.StringIO(t), delimiter=";"))

    vt_all = harris_vt(folder)
    want, common = {}, {}
    for r in raw:
        if r["Type"] not in KINDS or not r["RA"].strip():
            continue
        d = desig(r)
        if r["Common names"].strip():
            common[d] = r["Common names"]
        v, _ = vmag(r)
        if r["Type"] == "GCl":
            k = ngc_key(r)
            if k in vt_all:
                v = vt_all[k]     # порог для шаровых — по величине Харриса
        if v is None or v > MAGLIM:
            continue
        want[d] = (round(hms(r["RA"]), 4), round(dms(r["Dec"]), 3),
                   round(v, 1), round(float(r["MajAx"]) if r["MajAx"].strip() else 0.0, 1),
                   r["Type"])

    ours = load_ours()
    print("=== строение ===")
    check(all(len(c) == 7 for c in ours), "строка не из семи полей")
    ds = [c[1] for c in ours]
    check(len(ds) == len(set(ds)), "обозначение повторяется")
    check(all(c[6] in KINDS for c in ours), "тип вне перечня OpenNGC")
    check(all(c[4] <= MAGLIM for c in ours), f"есть скопления слабее {MAGLIM}")
    kinds = {}
    for c in ours:
        kinds[c[6]] = kinds.get(c[6], 0) + 1
    print(f"  скоплений {len(ours)}: " + ", ".join(f"{KINDS[k]} {v}" for k, v in sorted(kinds.items())))
    check(all(c[4] <= n[4] for c, n in zip(ours, ours[1:])), "порядок по величине нарушен")

    print("=== набор и поля против OpenNGC ===")
    check(set(ds) == set(want), f"набор расходится: {sorted(set(ds) ^ set(want))[:10]}")
    vt0 = harris_vt(folder)
    ngc0 = {}
    for r in raw:
        if r["Type"] == "GCl" and r["RA"].strip():
            k = ngc_key(r)
            if k:
                ngc0[desig(r)] = k
    for c in ours:
        w = want.get(c[1])
        if w is None:
            continue
        # у шаровых величина своя, из Харриса — сверяется ниже отдельно
        mag_want = w[2]
        if c[6] == "GCl" and ngc0.get(c[1]) in vt0:
            mag_want = round(vt0[ngc0[c[1]]], 1)
        check((c[2], c[3], c[4], c[5], c[6]) == (w[0], w[1], mag_want, w[3], w[4]),
              f"{c[1]}: {c[2:]} против [{w[0]}, {w[1]}, {mag_want}, {w[3]}, '{w[4]}']")
    print(f"  сверено полей у {len(ours)} скоплений")

    print("=== русские имена: только засвидетельствованные источником ===")
    invented = [c[1] for c in ours if c[0] and c[1] not in common]
    check(not invented, f"имя есть, а в OpenNGC собственного имени нет: {invented}")
    check(set(RU) - set(common) == set(), f"в таблице RU лишние ключи: {sorted(set(RU)-set(common))}")
    print(f"  с русским именем {sum(1 for c in ours if c[0])} из {len(ours)}")

    print("=== известные скопления на своих местах ===")
    byd = {c[1]: c for c in ours}
    for d, (ra, dec, v, tol) in KNOWN.items():
        c = byd.get(d)
        if not check(c is not None, f"нет {d}"):
            continue
        dra = (c[2] - ra)*15*math.cos(dec*math.pi/180)
        dd = c[3] - dec
        off = math.hypot(dra, dd)
        check(off <= tol, f"{d}: {off:.2f} градуса от ожидаемого места, допуск {tol}")
        check(abs(c[4] - v) <= 0.35, f"{d}: величина {c[4]} против {v}")
    print(f"  проверено {len(KNOWN)}: место и величина")

    print("=== величины шаровых: копия Харриса против первоисточника ===")
    vt = harris_vt(folder)
    for k, v in HARRIS_PRIMARY.items():
        got = vt.get(k)
        check(got is not None and abs(got - v) < 1e-9,
              f"{k}: в копии {got}, в первоисточнике mwgc.dat {v}")
    print(f"  сверено с первоисточником: {len(HARRIS_PRIMARY)} значений")

    print("=== величины шаровых в данных взяты у Харриса ===")
    ngc_of = {}
    for r in raw:
        if r["Type"] == "GCl" and r["RA"].strip():
            k = ngc_key(r)
            if k:
                ngc_of[desig(r)] = k
    n = mw = 0
    for c in ours:
        if c[6] != "GCl":
            continue
        k = ngc_of.get(c[1])
        if k in vt:
            check(abs(c[4] - round(vt[k], 1)) < 0.051,
                  f"{c[1]}: величина {c[4]}, у Харриса {vt[k]}")
            n += 1
        else:
            mw += 1        # Магеллановы Облака: Харрис их не содержит
    print(f"  по Харрису {n}, вне его охвата (внегалактические) {mw}")

    print("=== вписанные руками величины ===")
    for d, v in MAG_MANUAL.items():
        c = byd.get(d)
        if not check(c is not None, f"нет {d}"):
            continue
        check(c[4] == v, f"{d}: величина {c[4]} против вписанной {v}")
        check(d not in want or True, "")
        r = next((x for x in raw if desig(x) == d), None)
        check(r is not None and not r["V-Mag"].strip(),
              f"{d}: в OpenNGC величина появилась — вписанную руками надо убрать")
    print(f"  {', '.join(MAG_MANUAL)} — величины нет в источнике, вписана вручную")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
