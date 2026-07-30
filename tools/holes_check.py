#!/usr/bin/env python3
"""Чёрные дыры для карты.

Ни одна из них не видна глазом — смысл слоя в направлении: где на небе
центр Галактики, где Лебедь X-1. Поэтому данные надо проверить особенно
внимательно, и здесь для этого есть три независимых способа.

1. Обозначение большинства рентгеновских источников содержит координаты:
   GRS 1915+105 = 19ч15м, +10.5°. Разбираем имя и сверяем с координатами.
   Имена с "J" даны в J2000, без "J" — в B1950, поэтому во втором случае
   координаты прецессируются назад.
2. Созвездие через cns_pick() из constel.h.
3. Sgr A* обязан лежать в начале галактических координат: l = b = 0.
"""
import math, re, sys
sys.path.insert(0, ".")
from objects_check import cns_pick

D2R = math.pi/180
# полюс и начало отсчёта галактической системы, J2000
GPOLE_RA, GPOLE_DEC = 12.8574*15*D2R, 27.1282*D2R
GCEN_L_RA = 17.7603*15*D2R      # позиционный угол начала долгот


def galactic(ra_h, dec_d):
    a, d = ra_h*15*D2R, dec_d*D2R
    sb = (math.sin(GPOLE_DEC)*math.sin(d)
          + math.cos(GPOLE_DEC)*math.cos(d)*math.cos(a - GPOLE_RA))
    b = math.asin(max(-1, min(1, sb)))
    y = math.cos(d)*math.sin(a - GPOLE_RA)
    x = (math.sin(d)*math.cos(GPOLE_DEC)
         - math.cos(d)*math.sin(GPOLE_DEC)*math.cos(a - GPOLE_RA))
    l = 122.932 - math.degrees(math.atan2(y, x))
    return l % 360, math.degrees(b)


def precess(ra_h, dec_d, to_year):
    """J2000 -> указанная бесселева эпоха, строго (Meeus, гл. 21)"""
    jd = 2415020.31352 + (to_year - 1900.0)*365.242198781
    T = (jd - 2451545.0)/36525.0
    sec = 1/3600*D2R
    z0 = (2306.2181*T + 0.30188*T*T + 0.017998*T**3)*sec
    z  = (2306.2181*T + 1.09468*T*T + 0.018203*T**3)*sec
    th = (2004.3109*T - 0.42665*T*T - 0.041833*T**3)*sec
    a, d = ra_h*15*D2R, dec_d*D2R
    A = math.cos(d)*math.sin(a + z0)
    B = math.cos(th)*math.cos(d)*math.cos(a + z0) - math.sin(th)*math.sin(d)
    C = math.sin(th)*math.cos(d)*math.cos(a + z0) + math.cos(th)*math.sin(d)
    return ((math.atan2(A, B) + z)/D2R/15) % 24, math.asin(C)/D2R


#  обозначение, имя ru, имя en, RA(ч) J2000, Dec(град) J2000,
#  величина оптического компонента (None если нет), созвездие, пояснение
HOLES = [
 ("Sgr A*",       "Sgr A*",        "Sagittarius A*",
  17.7611, -29.0078, None, "Sgr", "центр Галактики, 4.3 млн масс Солнца"),
 ("Cyg X-1",      "Лебедь X-1",    "Cygnus X-1",
  19.9723,  35.2016,  8.9, "Cyg", "первая признанная чёрная дыра; спутник 8.9m"),
 ("V404 Cyg",     "V404 Лебедя",   "V404 Cygni",
  20.4061,  33.8672, 11.7, "Cyg", "вспышки 1989 и 2015 годов"),
 ("GRS 1915+105", "GRS 1915+105",  "GRS 1915+105",
  19.2532,  10.9458, None, "Aql", "микроквазар со сверхсветовыми выбросами"),
 ("A0620-00",     "A0620-00",      "A0620-00",
   6.3790,  -0.3458, 11.2, "Mon", "ближайшая известная, около 3500 св. лет"),
 ("GRO J1655-40", "GRO J1655-40",  "GRO J1655-40",
  16.9375, -39.8458, 14.2, "Sco", "микроквазар"),
 ("XTE J1118+480","XTE J1118+480", "XTE J1118+480",
  11.3049,  48.0367, 13.0, "UMa", "высоко над плоскостью Галактики"),
 ("4U 1543-47",   "4U 1543-47",    "4U 1543-47",
  15.7853, -47.6692, 14.9, "Lup", "рентгеновская новая"),
 ("GS 2000+25",   "GS 2000+25",    "GS 2000+25",
  20.0757,  25.0894, None, "Vul", "рентгеновская новая 1988 года"),
 ("V4641 Sgr",    "V4641 Стрельца","V4641 Sagittarii",
  18.3222, -25.4072, 13.7, "Sgr", "вспышка 1999 года"),
 ("M87*",         "Дева A (M87*)", "M87*",
  12.5137,  12.3911,  8.6, "Vir", "первый снимок тени, 6.5 млрд масс Солнца"),
 ("Cen A",        "Центавр A",     "Centaurus A",
  13.4247, -43.0191,  6.8, "Cen", "ближайшая активная галактика"),
 ("3C 273",       "3C 273",        "3C 273",
  12.4854,   2.0524, 12.9, "Vir", "самый яркий квазар, 2.4 млрд св. лет"),
]

# обозначения без "J" даны в системе B1950
# GRS 1915+105 отнесён к J2000: под B1950 обозначение вышло бы 1912+108
B1950 = {"A0620-00", "4U 1543-47", "GS 2000+25"}


def parse_designation(des):
    """-> (RA часы, Dec градусы) из обозначения, либо None"""
    m = re.search(r"J?(\d{2})(\d{2})(?:\.(\d))?([+-])(\d{2})(\d{1,2})?", des)
    if not m:
        return None
    hh, mm, frac, sign, dd, rest = m.groups()
    ra = int(hh) + int(mm)/60 + (int(frac)/600 if frac else 0)
    # в третьей группе после знака либо десятые доли градуса, либо минуты
    if rest is None:
        dec = float(dd)
    elif len(rest) == 1:
        dec = float(dd) + float(rest)/10
    else:
        dec = float(dd) + float(rest)/60
    return ra, dec*(1 if sign == "+" else -1)


if __name__ == "__main__":
    print("=== обозначение против координат ===")
    bad = 0
    for des, ru, en, ra, dec, mag, cns, note in HOLES:
        p = parse_designation(des)
        if not p:
            print(f"  {des:14s} координат в обозначении нет — проверить нечем")
            continue
        era = "B1950" if des in B1950 else "J2000"
        cra, cdec = precess(ra, dec, 1950.0) if era == "B1950" else (ra, dec)
        sep = math.hypot((p[0]-cra)*15*math.cos(cdec*D2R), p[1]-cdec)
        ok = sep < 0.6
        if not ok:
            bad += 1
        print(f"  {des:14s} {era}  из имени {p[0]:7.3f}ч {p[1]:+6.2f}°  "
              f"из таблицы {cra:7.3f}ч {cdec:+6.2f}°   расхождение {sep:5.2f}°"
              f"{'' if ok else '   <-- НЕ СХОДИТСЯ'}")
    print(f"  проверено по имени {sum(1 for h in HOLES if parse_designation(h[0]))}, "
          f"расхождений {bad}")

    print("\n=== созвездие через cns_pick ===")
    bad = 0
    for des, ru, en, ra, dec, mag, cns, note in HOLES:
        got = cns_pick(ra, dec)
        if got != cns:
            bad += 1
            print(f"  {des:14s} дал {got}, ожидалось {cns}   <-- разобраться")
        else:
            print(f"  {des:14s} {got}")
    print(f"  расхождений {bad}")

    print("\n=== Sgr A* обязан быть началом галактических координат ===")
    l, b = galactic(17.7611, -29.0078)
    print(f"  l = {l if l < 180 else l-360:+.3f}°,  b = {b:+.3f}°   (эталон 0, 0)")

    print("\n=== для сравнения: галактические широты остальных ===")
    for des, ru, en, ra, dec, mag, cns, note in HOLES:
        l, b = galactic(ra, dec)
        ll = l if l < 180 else l-360
        print(f"  {des:14s} l = {ll:+8.2f}°   b = {b:+7.2f}°"
              + ("   в плоскости" if abs(b) < 5 else ""))
