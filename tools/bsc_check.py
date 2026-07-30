#!/usr/bin/env python3
"""Проверка data/bsc.js против BSC5.

Соответствие восстанавливается заново (bsc_extract.match) и сверяется с
тем, что лежит в data/bsc.js: те же HR, те же спектры, те же
обозначения. Отдельно — эталонные звёзды: Сириус, Вега, Бетельгейзе,
Полярная, Ригель, Альдебаран. Их HR, обозначение, спектр и параллакс
берутся из BSC, а величина и место — из нашего упакованного каталога,
так что проверка ловит и сдвиг соответствия, и порчу упаковки.

Запуск: tools/bsc_check.py [путь к bsc5.dat]
Без пути и без сети проверка сообщает об этом и не притворяется пройденной.
"""
import base64, os, re, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from bsc_extract import BAYER, load_bsc, load_ours, match   # noqa: E402

FAIL = 0
GREEK = ["альфа","бета","гамма","дельта","эпсилон","дзета","эта","тета","йота",
         "каппа","лямбда","мю","ню","кси","омикрон","пи","ро","сигма","тау",
         "ипсилон","фи","хи","пси","омега"]

# эталон: HR -> (обозначение, спектр, параллакс в mas, Vmag каталога).
# Величина сверяется с bs.bin с допуском 0.06: там она хранится с
# точностью 0.1 (Альдебаран 0.85 в BSC лежит как 0.8).
REF = {
    2491: ("9Alp CMa",  "A1Vm",       375, -1.46),
    7001: ("3Alp Lyr",  "A0Va",       123,  0.03),
    2061: ("58Alp Ori", "M1-2Ia-Iab",   5,  0.50),
     424: ("1Alp UMi",  "F7:Ib-II",     7,  2.02),
    1713: ("19Bet Ori", "B8Ia:",       13,  0.12),
    1457: ("87Alp Tau", "K5+III",      48,  0.85),
}


def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok


def load_packed():
    txt = open(os.path.join(HERE, "..", "data", "bsc.js"), encoding="utf-8").read()
    g = lambda k: base64.b64decode(re.search(rf'{k}: "([^"]*)"', txt).group(1))
    cns = re.search(r'cns: "([^"]*)"', txt).group(1).split(",")
    cnsLat = re.search(r'cnsLat: "([^"]*)"', txt).group(1).split(",")
    # HR: зигзаг-варинт по разностям
    raw, hrs, acc, shift, prev = g("hr"), [], 0, 0, 0
    for byte in raw:
        acc |= (byte & 0x7f) << shift
        if byte & 0x80:
            shift += 7
            continue
        z = (acc >> 1) ^ -(acc & 1)
        prev += z
        hrs.append(prev)
        acc, shift = 0, 0
    sp = list(struct.unpack(f"<{len(g('sp'))//2}H", g("sp")))
    spTab = g("spTab").decode("utf-8").split("\n")
    nmraw = g("name")
    cnt = struct.unpack_from("<H", nmraw, 0)[0]
    names = {}
    for k in range(cnt):
        i, packed, fnum = struct.unpack_from("<HHB", nmraw, 2 + 5*k)
        names[i] = (packed & 31, (packed >> 5) & 15, packed >> 9, fnum)
    praw = g("plx")
    pcnt = struct.unpack_from("<H", praw, 0)[0]
    plx = {}
    for k in range(pcnt):
        i, v = struct.unpack_from("<HH", praw, 2 + 4*k)
        plx[i] = v
    flraw = g("flags")
    flags = [(flraw[i//4] >> (2*(i % 4))) & 3 for i in range(len(hrs))]
    return dict(hr=hrs, sp=sp, spTab=spTab, names=names, plx=plx,
                flags=flags, cns=cns, cnsLat=cnsLat)


def designation(p, cns):
    bi, su, ci, fnum = p
    out = []
    if bi:
        out.append(GREEK[bi-1] + (f"({su})" if su else ""))
    if fnum:
        out.append(str(fnum))
    if ci:
        out.append(cns[ci-1])
    return " ".join(out)


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else None
    try:
        bsc = load_bsc(path)
    except OSError as e:
        print(f"bsc5.dat недоступен ({e}) — сверка не выполнена")
        sys.exit(1)
    ours = load_ours()
    P = load_packed()

    print("=== строение ===")
    n = len(ours)
    check(len(P["hr"]) == n, f"HR-ов {len(P['hr'])}, звёзд {n}")
    check(len(P["sp"]) == n, f"спектров {len(P['sp'])}, звёзд {n}")
    check(len(set(P["hr"])) == n, "HR повторяются")
    check(len(P["cns"]) == 88, f"кодов созвездий {len(P['cns'])}, ожидалось 88")
    check(len(P["cnsLat"]) == 88, f"латинских имён {len(P['cnsLat'])}, ожидалось 88")
    check(len(set(P["cnsLat"])) == 88, "латинские имена повторяются")
    check(all(0 <= s < len(P["spTab"]) for s in P["sp"]), "индекс спектра вне таблицы")
    print(f"  звёзд {n}, спектров различных {len(P['spTab'])}, "
          f"обозначений {len(P['names'])}, параллаксов {len(P['plx'])}")

    print("=== соответствие восстанавливается заново ===")
    pair = match(ours, bsc)
    check(len(pair) == n, f"сопоставлено {len(pair)} из {n}")
    bad = dm = dp = 0
    dmax = vmax = 0.0
    for i in range(n):
        if i not in pair:
            continue
        hr, d, dv = pair[i]
        dmax = max(dmax, d); vmax = max(vmax, dv)
        if P["hr"][i] != hr:
            bad += 1
            continue
        b = bsc[hr]
        if P["spTab"][P["sp"][i]] != b["sp"]:
            dm += 1
        want = b["plx"].replace("+", "")
        want = int(round(float(want)*1000)) if want and float(want) > 0 else 0
        if P["plx"].get(i, 0) != want:
            dp += 1
    check(bad == 0, f"HR расходится у {bad} звёзд")
    check(dm == 0, f"спектр расходится у {dm} звёзд")
    check(dp == 0, f"параллакс расходится у {dp} звёзд")
    print(f"  невязки сопоставления: место до {dmax*3600:.0f}\", "
          f"величина до {vmax:.2f} (квантование bs.bin: 36\" и 0.05)")
    check(dmax*3600 <= 60, f"позиционная невязка {dmax*3600:.0f}\" больше минуты")
    check(vmax <= 0.15, f"невязка величины {vmax:.2f} больше квантования")

    print("=== обозначения и флаги против BSC ===")
    dn = df = 0
    for i in range(n):
        hr = P["hr"][i]
        b = bsc[hr]
        bi = BAYER.index(b["bay"]) + 1 if b["bay"] in BAYER else 0
        su = int(b["sup"]) if b["sup"].isdigit() else 0
        fnum = int(b["flam"]) if b["flam"].isdigit() else 0
        ci = P["cns"].index(b["cns"]) + 1 if b["cns"] in P["cns"] else 0
        want = (bi, su, ci, min(255, fnum))
        got = P["names"].get(i, (0, 0, 0, 0))
        if got != want:
            dn += 1
        wf = (1 if b["mult"] else 0) | (2 if b["var"] else 0)
        if P["flags"][i] != wf:
            df += 1
    check(dn == 0, f"обозначение расходится у {dn} звёзд")
    check(df == 0, f"флаги расходятся у {df} звёзд")
    print(f"  сверено обозначений и флагов: {n}")

    print("=== латинские имена созвездий против таблицы IAU ===")
    from bsc_extract import IAU, LAT_OVERRIDE
    for code, lat in zip(P["cns"], P["cnsLat"]):
        want = LAT_OVERRIDE.get(code, IAU.get(code))
        check(lat == want, f"{code}: в данных «{lat}», в таблице IAU «{want}»")
    print(f"  сверено {len(P['cns'])}; Ser показываем как Serpens, а не Serpens Caput")

    print("=== эталонные звёзды ===")
    byhr = {P["hr"][i]: i for i in range(n)}
    for hr, (nm, sp, plx, vmag) in REF.items():
        if not check(hr in byhr, f"HR {hr} нет в данных"):
            continue
        i = byhr[hr]
        b = bsc[hr]
        check(b["sp"] == sp, f"HR {hr}: спектр BSC '{b['sp']}' против эталона '{sp}'")
        check(P["spTab"][P["sp"][i]] == sp, f"HR {hr}: спектр в данных не эталонный")
        check(P["plx"].get(i, 0) == plx, f"HR {hr}: параллакс {P['plx'].get(i,0)} против {plx}")
        check(abs(float(b["v"]) - vmag) < 1e-9,
              f"HR {hr}: Vmag каталога {b['v']} против эталона {vmag}")
        check(abs(ours[i][2] - vmag) <= 0.06,
              f"HR {hr}: величина в bs.bin {ours[i][2]} против каталожной {vmag}")
        d = designation(P["names"].get(i, (0, 0, 0, 0)), P["cns"])
        print(f"  HR {hr:4d}  {d:22s} {sp:12s} параллакс {plx:3d} mas  V {ours[i][2]:+.1f}")

    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
