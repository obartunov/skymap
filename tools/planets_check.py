#!/usr/bin/env python3
"""Положения планет методом Шлютера: гелиоцентрические элементы орбит
с линейным ходом плюс возмущения для Юпитера, Сатурна и Урана.

Проверяется независимо от источника:
  * третий закон Кеплера — a^3/T^2 должно быть 1 при a в а.е., T в годах;
  * Солнце по этим же элементам против Солнца по Meeus, которое уже
    сверено с равноденствиями и солнцестояниями;
  * пределы элонгации Меркурия и Венеры;
  * пределы геоцентрических расстояний.
"""
import math
D2R = math.pi/180
sin = lambda x: math.sin(x*D2R)
cos = lambda x: math.cos(x*D2R)
rev = lambda x: x % 360.0

# N долгота восходящего узла, i наклонение, w аргумент перигелия,
# a большая полуось (а.е.), e эксцентриситет, M средняя аномалия
ELEM = {
    "Меркурий": (lambda d: 48.3313 + 3.24587e-5*d, lambda d: 7.0047 + 5.00e-8*d,
                 lambda d: 29.1241 + 1.01444e-5*d, lambda d: 0.387098,
                 lambda d: 0.205635 + 5.59e-10*d, lambda d: 168.6562 + 4.0923344368*d),
    "Венера":   (lambda d: 76.6799 + 2.46590e-5*d, lambda d: 3.3946 + 2.75e-8*d,
                 lambda d: 54.8910 + 1.38374e-5*d, lambda d: 0.723330,
                 lambda d: 0.006773 - 1.302e-9*d, lambda d: 48.0052 + 1.6021302244*d),
    "Марс":     (lambda d: 49.5574 + 2.11081e-5*d, lambda d: 1.8497 - 1.78e-8*d,
                 lambda d: 286.5016 + 2.92961e-5*d, lambda d: 1.523688,
                 lambda d: 0.093405 + 2.516e-9*d, lambda d: 18.6021 + 0.5240207766*d),
    "Юпитер":   (lambda d: 100.4542 + 2.76854e-5*d, lambda d: 1.3030 - 1.557e-7*d,
                 lambda d: 273.8777 + 1.64505e-5*d, lambda d: 5.20256,
                 lambda d: 0.048498 + 4.469e-9*d, lambda d: 19.8950 + 0.0830853001*d),
    "Сатурн":   (lambda d: 113.6634 + 2.38980e-5*d, lambda d: 2.4886 - 1.081e-7*d,
                 lambda d: 339.3939 + 2.97661e-5*d, lambda d: 9.55475,
                 lambda d: 0.055546 - 9.499e-9*d, lambda d: 316.9670 + 0.0334442282*d),
    "Уран":     (lambda d: 74.0005 + 1.3978e-5*d, lambda d: 0.7733 + 1.9e-8*d,
                 lambda d: 96.6612 + 3.0565e-5*d, lambda d: 19.18171 - 1.55e-8*d,
                 lambda d: 0.047318 + 7.45e-9*d, lambda d: 142.5905 + 0.011725806*d),
    "Нептун":   (lambda d: 131.7806 + 3.0173e-5*d, lambda d: 1.7700 - 2.55e-7*d,
                 lambda d: 272.8461 - 6.027e-6*d, lambda d: 30.05826 + 3.313e-8*d,
                 lambda d: 0.008606 + 2.15e-9*d, lambda d: 260.2471 + 0.005995147*d),
}


def day_number(y, m, D, ut=0.0):
    """d = 0.0 в полночь 2000 Jan 0 (то есть 1999 Dec 31 00:00 UT)"""
    return (367*y - 7*(y + (m+9)//12)//4 + 275*m//9 + D - 730530) + ut/24.0


def kepler(M, e):
    """эксцентрическая аномалия, градусы"""
    E = M + (180/math.pi)*e*sin(M)*(1 + e*cos(M))
    for _ in range(12):
        dE = (E - (180/math.pi)*e*sin(E) - M) / (1 - e*cos(E))
        E -= dE
        if abs(dE) < 1e-10:
            break
    return E


def sun_rect(d):
    """Солнце: прямоугольные экл. координаты Земли->Солнце, плюс r и долгота"""
    w = 282.9404 + 4.70935e-5*d
    e = 0.016709 - 1.151e-9*d
    M = rev(356.0470 + 0.9856002585*d)
    E = M + (180/math.pi)*e*sin(M)*(1 + e*cos(M))
    x = cos(E) - e
    y = sin(E)*math.sqrt(1 - e*e)
    r = math.hypot(x, y)
    v = math.degrees(math.atan2(y, x))
    lon = rev(v + w)
    return r*cos(lon), r*sin(lon), r, lon, M


def helio(name, d):
    N, i, w, a, e, M = (f(d) for f in ELEM[name])
    N, i, w, M = rev(N), i, rev(w), rev(M)
    E = kepler(M, e)
    xv = a*(cos(E) - e)
    yv = a*math.sqrt(1 - e*e)*sin(E)
    r = math.hypot(xv, yv)
    v = math.degrees(math.atan2(yv, xv))
    u = v + w
    xh = r*(cos(N)*cos(u) - sin(N)*sin(u)*cos(i))
    yh = r*(sin(N)*cos(u) + cos(N)*sin(u)*cos(i))
    zh = r*(sin(u)*sin(i))
    lon = rev(math.degrees(math.atan2(yh, xh)))
    lat = math.degrees(math.atan2(zh, math.hypot(xh, yh)))
    return lon, lat, r, M


def perturb(name, d, lon, lat, r):
    Mj = rev(19.8950 + 0.0830853001*d)
    Ms = rev(316.9670 + 0.0334442282*d)
    Mu = rev(142.5905 + 0.011725806*d)
    if name == "Юпитер":
        lon += (-0.332*sin(2*Mj - 5*Ms - 67.6) - 0.056*sin(2*Mj - 2*Ms + 21)
                + 0.042*sin(3*Mj - 5*Ms + 21) - 0.036*sin(Mj - 2*Ms)
                + 0.022*cos(Mj - Ms) + 0.023*sin(2*Mj - 3*Ms + 52)
                - 0.016*sin(Mj - 5*Ms - 69))
    elif name == "Сатурн":
        lon += (0.812*sin(2*Mj - 5*Ms - 67.6) - 0.229*cos(2*Mj - 4*Ms - 2)
                + 0.119*sin(Mj - 2*Ms - 3) + 0.046*sin(2*Mj - 6*Ms - 69)
                + 0.014*sin(Mj - 3*Ms + 32))
        lat += (-0.020*cos(2*Mj - 4*Ms - 2) + 0.018*sin(2*Mj - 6*Ms - 49))
    elif name == "Уран":
        lon += (0.040*sin(Ms - 2*Mu + 6) + 0.035*sin(Ms - 3*Mu + 33)
                - 0.015*sin(Mj - Mu + 20))
    return lon, lat, r


def geocentric(name, d):
    """-> ra (часы), dec (град), геоцентрическое расстояние (а.е.), элонгация"""
    lon, lat, r, _ = helio(name, d)
    lon, lat, r = perturb(name, d, lon, lat, r)
    xh = r*cos(lon)*cos(lat)
    yh = r*sin(lon)*cos(lat)
    zh = r*sin(lat)
    xs, ys, rs, slon, _ = sun_rect(d)
    xg, yg, zg = xh + xs, yh + ys, zh
    obl = 23.4393 - 3.563e-7*d
    xe = xg
    ye = yg*cos(obl) - zg*sin(obl)
    ze = yg*sin(obl) + zg*cos(obl)
    ra = rev(math.degrees(math.atan2(ye, xe)))/15
    dec = math.degrees(math.atan2(ze, math.hypot(xe, ye)))
    dist = math.sqrt(xg*xg + yg*yg + zg*zg)
    elong = math.degrees(math.acos(max(-1, min(1,
              (rs*rs + dist*dist - r*r)/(2*rs*dist)))))
    return ra, dec, dist, elong


def sun_radec(d):
    xs, ys, rs, lon, _ = sun_rect(d)
    obl = 23.4393 - 3.563e-7*d
    xe, ye, ze = xs, ys*cos(obl), ys*sin(obl)
    return rev(math.degrees(math.atan2(ye, xe)))/15, \
           math.degrees(math.atan2(ze, math.hypot(xe, ye))), rs


if __name__ == "__main__":
    print("=== третий закон Кеплера: a^3 / T^2 (должно быть ~1) ===")
    for name, fs in ELEM.items():
        a = fs[3](0.0)
        rate = {"Меркурий": 4.0923344368, "Венера": 1.6021302244,
                "Марс": 0.5240207766, "Юпитер": 0.0830853001,
                "Сатурн": 0.0334442282, "Уран": 0.011725806,
                "Нептун": 0.005995147}[name]
        T = 360.0/rate/365.25
        print(f"  {name:9s} a={a:9.5f}  T={T:9.3f} лет   a^3/T^2 = {a**3/T**2:.4f}")

    print("\n=== Солнце: элементы Шлютера против Meeus (уже сверенного) ===")
    import sys
    sys.path.insert(0, ".")
    from ephem_check import sun as meeus_sun, jd_of
    worst = 0.0
    for (y, m, D) in [(2026,1,15),(2026,3,20),(2026,6,21),(2026,9,23),
                      (2026,12,21),(2027,5,2),(2030,8,11),(2020,2,29)]:
        d = day_number(y, m, D, 12.0)
        ra1, dec1, r1 = sun_radec(d)
        ra2, dec2, r2, _ = meeus_sun(jd_of(y, m, D, 12.0))
        dra = ((ra1-ra2+12) % 24 - 12)*15*math.cos(dec1*D2R)
        sep = math.hypot(dra, dec1-dec2)*60
        worst = max(worst, sep)
        print(f"  {D:02d}.{m:02d}.{y}  расхождение {sep:5.2f}'   Δr {abs(r1-r2)*1e5:5.1f}e-5 а.е.")
    print(f"  худшее: {worst:.2f} угловых минут")

    print("\n=== пределы элонгации (шаг 2 сут, 2020-2035) ===")
    d0 = day_number(2020, 1, 1)
    for name, lo_hi in [("Меркурий", "17.9 … 27.8"), ("Венера", "45.4 … 47.1"),
                        ("Марс", "0 … 180"), ("Юпитер", "0 … 180")]:
        es = [geocentric(name, d0 + k*2)[3] for k in range(2900)]
        # максимумы элонгации для внутренних планет
        mx = [es[i] for i in range(1, len(es)-1) if es[i] > es[i-1] and es[i] >= es[i+1]]
        if name in ("Меркурий", "Венера"):
            print(f"  {name:9s} максимумы {min(mx):5.1f} … {max(mx):5.1f}°   (справочно {lo_hi})")
        else:
            print(f"  {name:9s} элонгация {min(es):5.1f} … {max(es):5.1f}°")

    print("\n=== геоцентрическое расстояние, 2020-2035 ===")
    ref = {"Меркурий": "0.55 … 1.45", "Венера": "0.26 … 1.74", "Марс": "0.37 … 2.68",
           "Юпитер": "3.95 … 6.46", "Сатурн": "7.99 … 11.09"}
    for name in ("Меркурий", "Венера", "Марс", "Юпитер", "Сатурн"):
        ds = [geocentric(name, d0 + k*2)[2] for k in range(2900)]
        print(f"  {name:9s} {min(ds):5.2f} … {max(ds):5.2f} а.е.   (справочно {ref[name]})")

    print("\n=== положения на 29.07.2026 15:41 UT ===")
    d = day_number(2026, 7, 29, 15.68)
    for name in ELEM:
        ra, dec, dist, el = geocentric(name, d)
        print(f"  {name:9s} RA {ra:6.3f}ч  Dec {dec:+6.2f}°  Δ {dist:6.3f} а.е.  элонгация {el:5.1f}°")
