#!/usr/bin/env python3
"""Солнце и Луна: положение, фаза, позиционный угол светлого края.
Ряды по Meeus, усечённые до точности, заведомо избыточной для карты
(один пиксель при 1000 px на 180 градусов это ~0.2 град)."""
import math

D2R = math.pi/180
sin, cos = math.sin, math.cos


def jd_of(y, m, d, ut=0.0):
    if m <= 2:
        y, m = y-1, m+12
    a = y//100
    b = 2 - a + a//4
    return int(365.25*(y+4716)) + int(30.6001*(m+1)) + d + b - 1524.5 + ut/24.0


def obliquity(T):
    return (23.439291 - 0.0130042*T - 1.64e-7*T*T)*D2R


def sun(jd):
    """-> ra (часы), dec (град), R (а.е.), долгота (град)"""
    T = (jd-2451545.0)/36525
    L0 = 280.46646 + 36000.76983*T + 0.0003032*T*T
    M = (357.52911 + 35999.05029*T - 0.0001537*T*T)*D2R
    C = ((1.914602 - 0.004817*T - 1.4e-5*T*T)*sin(M)
         + (0.019993 - 0.000101*T)*sin(2*M)
         + 0.000289*sin(3*M))
    lam = (L0 + C) % 360
    v = M + C*D2R
    e = 0.016708634 - 0.000042037*T
    R = 1.000001018*(1-e*e)/(1+e*cos(v))
    eps = obliquity(T)
    lr = lam*D2R
    ra = math.atan2(cos(eps)*sin(lr), cos(lr)) % (2*math.pi)
    dec = math.asin(sin(eps)*sin(lr))
    return ra/D2R/15, dec/D2R, R, lam


def moon(jd):
    """-> ra (часы), dec (град), расстояние (км), широта (град)"""
    T = (jd-2451545.0)/36525
    Lp = 218.3164477 + 481267.88123421*T - 0.0015786*T*T
    D = (297.8501921 + 445267.1114034*T - 0.0018819*T*T)*D2R
    M = (357.5291092 + 35999.0502909*T - 0.0001536*T*T)*D2R
    Mp = (134.9633964 + 477198.8675055*T + 0.0087414*T*T)*D2R
    F = (93.2720950 + 483202.0175233*T - 0.0036539*T*T)*D2R

    lon = (Lp
           + 6.288774*sin(Mp)
           + 1.274027*sin(2*D-Mp)
           + 0.658314*sin(2*D)
           + 0.213618*sin(2*Mp)
           - 0.185116*sin(M)
           - 0.114332*sin(2*F)
           + 0.058793*sin(2*D-2*Mp)
           + 0.057066*sin(2*D-M-Mp)
           + 0.053322*sin(2*D+Mp)
           + 0.045758*sin(2*D-M)
           - 0.040923*sin(M-Mp)
           - 0.034720*sin(D)
           - 0.030383*sin(M+Mp)
           + 0.015327*sin(2*D-2*F)
           - 0.012528*sin(Mp+2*F)
           + 0.010980*sin(Mp-2*F)
           + 0.010675*sin(4*D-Mp)
           + 0.010034*sin(3*Mp)
           + 0.008548*sin(4*D-2*Mp))
    lat = (5.128122*sin(F)
           + 0.280602*sin(Mp+F)
           + 0.277693*sin(Mp-F)
           + 0.173237*sin(2*D-F)
           + 0.055413*sin(2*D-Mp+F)
           + 0.046271*sin(2*D-Mp-F)
           + 0.032573*sin(2*D+F)
           + 0.017198*sin(2*Mp+F)
           + 0.009266*sin(2*D+Mp-F)
           + 0.008822*sin(2*Mp-F)
           + 0.008216*sin(2*D-M-F)
           + 0.004324*sin(2*D-2*Mp-F))
    dist = (385000.56
            - 20905.355*cos(Mp)
            - 3699.111*cos(2*D-Mp)
            - 2955.968*cos(2*D)
            - 569.925*cos(2*Mp)
            + 246.158*cos(2*D-2*Mp)
            - 152.138*cos(2*D-M-Mp)
            - 170.733*cos(2*D+Mp)
            - 204.586*cos(2*D-M)
            - 129.620*cos(M)
            + 108.743*cos(D)
            + 104.755*cos(M+Mp))

    eps = obliquity(T)
    lr, br = (lon % 360)*D2R, lat*D2R
    ra = math.atan2(sin(lr)*cos(eps) - math.tan(br)*sin(eps), cos(lr)) % (2*math.pi)
    dec = math.asin(sin(br)*cos(eps) + cos(br)*sin(eps)*sin(lr))
    return ra/D2R/15, dec/D2R, dist, lat


AU_KM = 149597870.7


def phase(jd):
    """-> k (освещённая доля 0..1), chi (позиционный угол светлого края, град)"""
    sra, sdec, R, _ = sun(jd)
    mra, mdec, dist, _ = moon(jd)
    sa, sd = sra*15*D2R, sdec*D2R
    ma, md = mra*15*D2R, mdec*D2R
    # элонгация
    cos_psi = sin(sd)*sin(md) + cos(sd)*cos(md)*cos(sa-ma)
    psi = math.acos(max(-1, min(1, cos_psi)))
    Rk = R*AU_KM
    i = math.atan2(Rk*sin(psi), dist - Rk*cos_psi)
    k = (1 + cos(i))/2
    chi = math.atan2(cos(sd)*sin(sa-ma),
                     sin(sd)*cos(md) - cos(sd)*sin(md)*cos(sa-ma))
    return k, chi/D2R % 360


if __name__ == "__main__":
    print("=== Солнце: контрольные точки года ===")
    for lbl, (y, m, d) in [("равноденствие ~20.03", (2026, 3, 20)),
                           ("солнцестояние ~21.06", (2026, 6, 21)),
                           ("равноденствие ~23.09", (2026, 9, 23)),
                           ("солнцестояние ~21.12", (2026, 12, 21))]:
        ra, dec, R, lam = sun(jd_of(y, m, d, 12))
        print(f"  {lbl}:  RA {ra:6.3f}ч  Dec {dec:+6.2f}°  λ {lam:7.3f}°  R {R:.5f} а.е.")

    ra, dec, R, lam = sun(jd_of(2026, 7, 29, 15.68))
    print(f"\n  29.07.2026 15:41 UT:  RA {ra:.3f}ч  Dec {dec:+.2f}°  (должно быть Лев, ~8.5ч +18°)")

    print("\n=== Луна: диапазоны за год (шаг 0.37 сут) ===")
    lats, dists, ks = [], [], []
    j0 = jd_of(2026, 1, 1)
    for n in range(1000):
        j = j0 + n*0.37
        _, _, dist, lat = moon(j)
        k, _ = phase(j)
        lats.append(lat); dists.append(dist); ks.append(k)
    print(f"  широта      {min(lats):+6.2f} … {max(lats):+6.2f}°   (предел ±5.3°)")
    print(f"  расстояние  {min(dists):.0f} … {max(dists):.0f} км   (356400 … 406700)")
    print(f"  фаза k      {min(ks):.4f} … {max(ks):.4f}          (0 … 1)")

    print("\n=== синодический период по новолуниям ===")
    prev, news = None, []
    j = jd_of(2026, 1, 1)
    while j < jd_of(2027, 1, 1):
        k, _ = phase(j)
        if prev is not None and prev[1] < 0.02 and k > prev[1]:
            news.append(prev[0])
        prev = (j, k)
        j += 0.02
    gaps = [news[i+1]-news[i] for i in range(len(news)-1)]
    if gaps:
        print(f"  найдено новолуний: {len(news)}, средний интервал "
              f"{sum(gaps)/len(gaps):.4f} сут   (синодический месяц 29.5306)")

    print("\n=== фаза и позиционный угол, июль 2026 ===")
    for d in range(1, 32, 3):
        k, chi = phase(jd_of(2026, 7, d, 21))
        bar = "#"*int(k*24)
        print(f"  {d:2d}.07  k={k:.3f}  χ={chi:6.1f}°  |{bar:<24}|")
