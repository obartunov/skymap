#!/usr/bin/env python3
"""Независимая проверка двух замечаний обзора:
   1. статические слои в J2000, движущиеся тела в координатах даты;
   2. Луна геоцентрическая, без топоцентрического параллакса.
"""
import math, sys
sys.path.insert(0, ".")
from objects_check import STARS_NAMED
from ephem_check import moon as moon_geo, sun as sun_geo, jd_of

D2R = math.pi/180
RE_KM = 6378.14


def prec_matrix(jd):
    """J2000 -> средний экватор и равноденствие даты (IAU 1976, Meeus гл. 21)"""
    T = (jd - 2451545.0)/36525.0
    sec = 1/3600*D2R
    z0 = (2306.2181*T + 0.30188*T*T + 0.017998*T**3)*sec
    z  = (2306.2181*T + 1.09468*T*T + 0.018203*T**3)*sec
    th = (2004.3109*T - 0.42665*T*T - 0.041833*T**3)*sec
    cz0, sz0 = math.cos(z0), math.sin(z0)
    cz,  sz  = math.cos(z),  math.sin(z)
    ct,  st  = math.cos(th), math.sin(th)
    return [
        cz0*ct*cz - sz0*sz,  -sz0*ct*cz - cz0*sz,  -st*cz,
        cz0*ct*sz + sz0*cz,  -sz0*ct*sz + cz0*cz,  -st*sz,
        cz0*st,              -sz0*st,               ct,
    ]


def apply_m(M, v):
    return (M[0]*v[0]+M[1]*v[1]+M[2]*v[2],
            M[3]*v[0]+M[4]*v[1]+M[5]*v[2],
            M[6]*v[0]+M[7]*v[1]+M[8]*v[2])


def to_vec(ra_h, dec_d):
    a, d = ra_h*15*D2R, dec_d*D2R
    return (math.cos(d)*math.cos(a), math.cos(d)*math.sin(a), math.sin(d))


def to_radec(v):
    return (math.atan2(v[1], v[0])/D2R/15) % 24, math.asin(max(-1, min(1, v[2])))/D2R


def sep(ra1, d1, ra2, d2):
    v1, v2 = to_vec(ra1, d1), to_vec(ra2, d2)
    c = sum(a*b for a, b in zip(v1, v2))
    return math.degrees(math.acos(max(-1, min(1, c))))


def gmst_hours(jd):
    T = (jd - 2451545.0)/36525
    g = (280.46061837 + 360.98564736629*(jd - 2451545.0)
         + 0.000387933*T*T - T**3/38710000)
    return (g % 360)/15


def topo_moon(jd, lat, lon_east, height_m=150.0):
    """геоцентрическую Луну -> топоцентрическую"""
    ra, dec, dist, _ = moon_geo(jd)
    phi = lat*D2R
    u = math.atan(0.99664719*math.tan(phi))
    h = height_m/RE_KM/1000
    rsp = 0.99664719*math.sin(u) + h*math.sin(phi)
    rcp = math.cos(u) + h*math.cos(phi)
    lst = (gmst_hours(jd) + lon_east/15) % 24
    th = lst*15*D2R
    obs = (rcp*math.cos(th), rcp*math.sin(th), rsp)
    r = dist/RE_KM
    v = to_vec(ra, dec)
    topo = (v[0]*r - obs[0], v[1]*r - obs[1], v[2]*r - obs[2])
    n = math.sqrt(sum(x*x for x in topo))
    return to_radec(tuple(x/n for x in topo)) + (ra, dec)


if __name__ == "__main__":
    print("=== 1. сдвиг J2000 -> координаты даты, 29.07.2026 ===")
    jd = jd_of(2026, 7, 29, 21.1)
    M = prec_matrix(jd)
    offs = []
    for name, ra, dec, cns in STARS_NAMED:
        ra2, dec2 = to_radec(apply_m(M, to_vec(ra, dec)))
        offs.append((sep(ra, dec, ra2, dec2), name))
    offs.sort()
    import statistics
    print(f"  звёзд {len(offs)}:  среднее {statistics.mean(o for o,_ in offs):.3f}°, "
          f"минимум {offs[0][0]:.3f}° ({offs[0][1]}), "
          f"максимум {offs[-1][0]:.3f}° ({offs[-1][1]})")
    print(f"  при масштабе 0.2°/пиксель это до {offs[-1][0]/0.2:.1f} пикселя")

    print("\n  проверка матрицы против скалярной прецессии (та сверена на границах 1875):")
    from objects_check import precess_to_1875
    jd1875 = 2405889.258
    M1875 = prec_matrix(jd1875)
    worst = 0
    for name, ra, dec, cns in STARS_NAMED[:20]:
        r1, d1 = precess_to_1875(ra, dec)
        r2, d2 = to_radec(apply_m(M1875, to_vec(ra, dec)))
        worst = max(worst, sep(r1, d1, r2, d2)*3600)
    print(f"  худшее расхождение матрицы и скалярной формулы: {worst:.2f}\"")

    print("\n=== 2. Луна: геоцентрическая против топоцентрической, Москва, июль 2026 ===")
    lat, lon = 55.8333, 37.6167
    ds = []
    for h in range(0, 24*31):
        j = jd_of(2026, 7, 1, 0.0) + h/24
        tra, tdec, gra, gdec = topo_moon(j, lat, lon)
        ds.append(sep(gra, gdec, tra, tdec)*60)
    ds.sort()
    print(f"  сдвиг: среднее {statistics.mean(ds):.1f}', "
          f"95-й процентиль {ds[int(.95*len(ds))]:.1f}', максимум {ds[-1]:.1f}'")
    print(f"  то есть до {ds[-1]/60:.2f}° — почти градус")

    print("\n  для сравнения, планеты (Марс в противостоянии, расстояние 0.5 а.е.):")
    au_re = 149597870.7/RE_KM
    print(f"  максимальный параллакс = arcsin(1/{0.5*au_re:.0f}) = "
          f"{math.degrees(math.asin(1/(0.5*au_re)))*3600:.1f}\" — на карте незаметно")
