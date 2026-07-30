#!/usr/bin/env python3
"""Проверка data/conbnd.js — таблицы границ созвездий.

Опознание сверяется с независимой истиной: у 3141 звезды нашего каталога
созвездие известно из обозначения BSC («альфа CMa»), и таблица обязана
давать ровно его. Ошибка в строке таблицы, в прецессии или в порядке
полос немедленно ломает это совпадение.

Дополнительно: таблица обязана покрывать всё небо (случайные точки все
до одной опознаются) и знать ровно 88 созвездий.

Запуск: tools/conbnd_check.py [путь к bsc5.dat]
"""
import json, math, os, random, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from bsc_extract import BAYER, load_bsc, load_ours, match  # noqa: E402

FAIL = 0
D2R = math.pi/180
JD_B1875 = 2405889.25855


def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load_table():
    txt = open(os.path.join(HERE, "..", "data", "conbnd.js"), encoding="utf-8").read()
    body = re.search(r"const CONBND = \[\n(.*)\];", txt, re.S).group(1)
    return [json.loads(ln.strip().rstrip(",")) for ln in body.split("\n") if ln.strip()]


def prec_matrix(jd):
    """IAU 1976, Meeus гл. 21 — та же матрица, что в lib/precess.js."""
    T = (jd - 2451545.0)/36525.0
    s = D2R/3600
    z0 = (2306.2181*T + 0.30188*T*T + 0.017998*T**3)*s
    z = (2306.2181*T + 1.09468*T*T + 0.018203*T**3)*s
    th = (2004.3109*T - 0.42665*T*T - 0.041833*T**3)*s
    cz0, sz0 = math.cos(z0), math.sin(z0)
    cz, sz = math.cos(z), math.sin(z)
    ct, st = math.cos(th), math.sin(th)
    return [cz0*ct*cz - sz0*sz, -sz0*ct*cz - cz0*sz, -st*cz,
            cz0*ct*sz + sz0*cz, -sz0*ct*sz + cz0*cz, -st*sz,
            cz0*st,             -sz0*st,              ct]


M1875 = prec_matrix(JD_B1875)


def to_b1875(ra_h, dec_deg):
    a, d = ra_h*15*D2R, dec_deg*D2R
    x, y, z = math.cos(d)*math.cos(a), math.cos(d)*math.sin(a), math.sin(d)
    X = M1875[0]*x + M1875[1]*y + M1875[2]*z
    Y = M1875[3]*x + M1875[4]*y + M1875[5]*z
    Z = M1875[6]*x + M1875[7]*y + M1875[8]*z
    ra = math.atan2(Y, X)/D2R/15
    if ra < 0:
        ra += 24
    return ra, math.asin(max(-1.0, min(1.0, Z)))/D2R


def constellation_at(table, ra_h, dec_deg):
    ra, dec = to_b1875(ra_h, dec_deg)
    for lo, hi, dlo, con in table:
        if dec >= dlo and lo <= ra < hi:
            return con
    return ""


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else None
    table = load_table()

    print("=== строение ===")
    check(len(table) == 357, f"строк {len(table)}, у Роман 357")
    check(all(len(r) == 4 for r in table), "строка не из четырёх полей")
    check(all(0 <= r[0] < r[1] <= 24 for r in table), "интервал RA неверен")
    check(all(-90 <= r[2] <= 90 for r in table), "склонение вне диапазона")
    cons = sorted({r[3] for r in table})
    check(len(cons) == 88, f"созвездий {len(cons)}, ожидалось 88")
    # порядок значим: склонение полос не должно возрастать
    bad_order = sum(1 for a, b in zip(table, table[1:]) if b[2] > a[2])
    check(bad_order == 0, f"порядок полос нарушен в {bad_order} местах")
    print(f"  {len(table)} полос, {len(cons)} созвездий, порядок по склонению не нарушен")

    print("=== покрытие: случайная точка обязана опознаваться ===")
    random.seed(20260730)
    miss = 0
    for _ in range(20000):
        ra = random.uniform(0, 24)
        dec = math.degrees(math.asin(random.uniform(-1, 1)))
        if not constellation_at(table, ra, dec):
            miss += 1
    check(miss == 0, f"не опознано точек: {miss}")
    print("  20000 случайных точек по всему небу — все опознаны")

    print("=== сверка с обозначениями BSC ===")
    try:
        bsc = load_bsc(path)
    except OSError as e:
        print(f"  bsc5.dat недоступен ({e}) — сверка не выполнена")
        sys.exit(1)
    ours = load_ours()
    pair = match(ours, bsc)
    # Обозначение старше границ: ро Орла (HR 7724) из-за собственного
    # движения в 1992 году перешла из Орла в Дельфина — первая
    # байеровская звезда, покинувшая своё созвездие. Имя осталось
    # прежним, положение — нет, и таблица обязана давать Дельфина.
    KNOWN = {7724: ("Aql", "Del")}
    tested = wrong = 0
    examples = []
    for i, (hr, d, dm) in pair.items():
        b = bsc[hr]
        want = b["cns"]
        if not want:
            continue
        tested += 1
        got = constellation_at(table, ours[i][0], ours[i][1])
        if got == want:
            continue
        if KNOWN.get(hr) == (want, got):
            print(f"  HR {hr}: обозначение {want}, положение {got} — "
                  f"звезда ушла за границу собственным движением")
            continue
        wrong += 1
        if len(examples) < 8:
            examples.append(f"HR {hr}: таблица даёт {got}, в BSC {want}")
    check(wrong == 0, f"расхождений {wrong} из {tested}: " + "; ".join(examples))
    print(f"  сверено {tested} звёзд с известным созвездием, расхождений {wrong}")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
