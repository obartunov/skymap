#!/usr/bin/env python3
"""Места для выбора точки наблюдения (data/places.js).

Проверки:
  строение    — пять полей, род из перечня, имена без повторов, широты
                и долготы в диапазонах;
  центры РФ   — канонический перечень административных центров субъектов
                обязан присутствовать целиком (ловит потерю Майкопа);
  столицы     — при установленном geonamescache: русское имя обязано
                входить в alternatenames GeoNames (исключения объявлены),
                координаты — в 0.15 градуса от города GeoNames;
  вершины     — ровно четырнадцать, гималайская и каракорумская коробки,
                попарные расстояния известных соседей;
  обсерватории— мировые против реестра astropy-data sites.json (сеть;
                без сети — пропуск с пометкой), отечественные — якоря.

Инструмент возвращает ненулевой код при провале.
"""
import json, math, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
FAIL = 0

def check(ok, what):
    global FAIL
    if not ok:
        FAIL += 1
        print(f"  ПРОВАЛ: {what}")
    return ok

def load_places():
    src = open(os.path.join(HERE, "..", "data", "places.js"), encoding="utf-8").read()
    m = re.search(r"const PLACES = \[\s*(.*?)\];", src, re.S)
    rows = []
    body = m.group(1).rstrip()
    if body.endswith("]") and not body.endswith("]]"):
        pass
    for ln in body.split("\n"):
        ln = ln.strip().rstrip(",")
        if ln.endswith("]]") and ln.count("[") < ln.count("]"):
            ln = ln[:-1]
        if ln.startswith("["):
            rows.append(json.loads(ln))
    return rows

def dist_km(a_lat, a_lon, b_lat, b_lon):
    la1, lo1, la2, lo2 = map(math.radians, (a_lat, a_lon, b_lat, b_lon))
    x = math.sin(la1)*math.sin(la2) + math.cos(la1)*math.cos(la2)*math.cos(lo1-lo2)
    return 6371*math.acos(max(-1.0, min(1.0, x)))

KINDS = {"столица", "город", "гора", "обсерватория", "полюс"}

# административные центры субъектов РФ: перечень обязан присутствовать целиком
RF_CENTERS = ["Майкоп","Горно-Алтайск","Уфа","Улан-Удэ","Махачкала","Магас","Нальчик","Элиста","Черкесск",
"Петрозаводск","Сыктывкар","Йошкар-Ола","Саранск","Якутск","Владикавказ","Казань","Кызыл","Ижевск","Абакан",
"Грозный","Чебоксары","Барнаул","Чита","Петропавловск-Камчатский","Краснодар","Красноярск","Пермь","Владивосток",
"Ставрополь","Хабаровск","Благовещенск","Архангельск","Астрахань","Белгород","Брянск","Владимир","Волгоград",
"Вологда","Воронеж","Иваново","Иркутск","Калининград","Калуга","Кемерово","Киров","Кострома","Курган","Курск",
"Санкт-Петербург","Липецк","Магадан","Мурманск","Нижний Новгород","Великий Новгород","Новосибирск",
"Омск","Оренбург","Орёл","Пенза","Псков","Ростов-на-Дону","Рязань","Самара","Саратов","Южно-Сахалинск",
"Екатеринбург","Смоленск","Тамбов","Тверь","Томск","Тула","Тюмень","Ульяновск","Челябинск","Ярославль",
"Биробиджан","Нарьян-Мар","Анадырь","Ханты-Мансийск","Салехард","Симферополь","Севастополь"]
# Москва в списке — столица; Магас ниже порога cities15000, координаты внесены руками

# русские имена, которых нет в alternatenames GeoNames (мелкие города; сверены глазами)
RU_NAME_EXCEPTIONS = {"Гитега","Уэст-Айленд","Сент-Джорджес","Сент-Хелиер","Сен-Пьер","Кокберн-Таун",
                      "Фунафути","Нгерулмуд","Магас","Мата-Уту","Порт-о-Франсе","Грютвикен",
                      "Сьюдад-де-ла-Пас","Восточный Иерусалим","Донецк","Луганск"}

PEAKS_EXPECTED = {"Mount Everest","K2","Kangchenjunga","Lhotse","Makalu","Cho Oyu","Dhaulagiri","Manaslu",
                  "Nanga Parbat","Annapurna","Gasherbrum I","Broad Peak","Gasherbrum II","Shishapangma"}
# попарные расстояния известных соседей, км (допуск в скобках)
PEAK_PAIRS = [("Mount Everest","Lhotse",3.0,1.5),("K2","Broad Peak",9.1,2.5),
              ("Gasherbrum I","Gasherbrum II",5.4,2.0),("Mount Everest","Cho Oyu",29.0,6.0)]

# отечественные обсерватории и Гринвич: якоря по известным координатам
OBS_ANCHORS = {"Royal Observatory Greenwich":(51.478,-0.002),"Pulkovo Observatory":(59.771,30.326),
  "Special Astrophysical Observatory":(43.647,41.441),"Crimean Astrophysical Observatory":(44.727,34.016),
  "Byurakan Observatory":(40.329,44.274),"Sternberg Astronomical Institute":(55.701,37.545),
  "Caucasian Mountain Observatory":(43.736,42.667)}

# отечественные обсерватории: близость к опорной точке (город GeoNames
# или известная вершина), км — независимая привязка вместо реестра,
# в котором их нет
# сокращения обсерваторий: устоявшаяся аббревиатура обязана лежать в
# русском имени (в скобках) — по ней работает поиск подстрокой.
# Английское имя не трогаем: оно ключ якорей и реестра astropy-data.
OBS_ABBR = {"Royal Observatory Greenwich":"RGO","Kitt Peak National Observatory":"KPNO",
  "Cerro Tololo Interamerican Observatory":"CTIO","Apache Point Observatory":"APO",
  "Observatoire de Haute-Provence":"OHP","Calar Alto Observatory":"CAHA",
  "Roque de los Muchachos Observatory":"ORM","South African Astronomical Observatory, SALT":"SAAO",
  "Siding Spring Observatory":"SSO","Dominion Astrophysical Observatory":"DAO",
  "Pulkovo Observatory":"ГАО","Crimean Astrophysical Observatory":"КрАО",
  "Byurakan Observatory":"БАО","Caucasian Mountain Observatory":"КГО",
  "Ussuriysk Astrophysical Observatory":"УАФО","Kourovka Observatory":"КАО",
  "Sayan Observatory (Mondy)":"ССО"}

RU_OBS_NEAR = {
  "RATAN-600 Radio Telescope":      ("город", "Зеленчукская", 15),
  "Terskol Observatory":            ("точка", (43.355, 42.439), 15),   # вершина Эльбруса
  "Zvenigorod Observatory":         ("город", "Звенигород", 15),
  "Sayan Observatory (Mondy)":      ("точка", (51.678, 100.993), 15),  # посёлок Монды (мал для GeoNames)
  "Ussuriysk Astrophysical Observatory": ("город", "Уссурийск", 40),
  "Kourovka Observatory":           ("город", "Первоуральск", 40),
  "Special Astrophysical Observatory":   ("город", "Зеленчукская", 30),
  "Caucasian Mountain Observatory": ("город", "Кисловодск", 25),
}

# соответствие en-имени ключу реестра astropy-data sites.json
ASTROPY_KEYS = {"Palomar Observatory":"Palomar","Lick Observatory":"lick","Kitt Peak National Observatory":"kpno",
  "Apache Point Observatory":"apo","McDonald Observatory":"mcdonald","Cerro Tololo Interamerican Observatory":"ctio",
  "La Silla Observatory":"lasilla","Paranal Observatory":"paranal","Las Campanas Observatory":"lco",
  "Roque de los Muchachos Observatory":"lapalma","Siding Spring Observatory":"sso","Mount Stromlo Observatory":"mso",
  "Very Large Array":"vla","Effelsberg Radio Telescope":"effelsberg","Arecibo Observatory":"ao",
  "Dominion Astrophysical Observatory":"dao","Observatoire de Haute-Provence":"ohp","Teide Observatory":"teide",
  "Mount Wilson Observatory":"mwo"}

def main():
    rows = load_places()
    by_kind = {}
    for r in rows:
        by_kind.setdefault(r[4], []).append(r)

    print("=== строение ===")
    check(all(len(r) == 5 for r in rows), "строка не из пяти полей")
    check(all(r[4] in KINDS for r in rows), "род вне перечня")
    names = [(r[0], r[4]) for r in rows]
    check(len(names) == len(set(names)), "повтор имени внутри рода")
    check(all(-90 <= r[2] <= 90 and -180 <= r[3] <= 180 for r in rows), "координаты вне диапазона")
    print(f"  строк {len(rows)}: " + ", ".join(f"{k} {len(v)}" for k, v in sorted(by_kind.items())))
    check(len(by_kind.get("столица", [])) >= 235, "столиц меньше 235")
    check(len(by_kind.get("гора", [])) == 14, "восьмитысячников не четырнадцать")
    check(len(by_kind.get("обсерватория", [])) >= 30, "обсерваторий меньше 30")

    print("=== крупнейшие города мира ===")
    got_en = {r[1] for r in rows}
    BIG = ["Cape Town", "Sydney", "Melbourne", "Johannesburg", "São Paulo",
           "Rio de Janeiro", "Auckland", "Perth", "Buenos Aires", "Lima",
           "New York City", "Shanghai", "Mumbai", "Istanbul", "Lagos"]
    miss = [n for n in BIG if n not in got_en]
    check(not miss, f"нет крупнейших городов: {miss}")
    south = [r for r in rows if r[2] < 0]
    check(len(south) >= 100, f"мест в южном полушарии {len(south)} — мало")
    print(f"  в южном полушарии {len(south)} мест из {len(rows)}")

    print("=== центры субъектов РФ: перечень целиком ===")
    got = {r[0] for r in by_kind.get("город", [])}
    missing = [n for n in RF_CENTERS if n not in got]
    check(not missing, f"нет в данных: {missing}")
    # «город» теперь несёт и центры регионов, и крупнейшие города мира,
    # поэтому перечисляем не всех лишних, а только те, что вне мирового
    # списка и потому требуют присмотра
    extra = got - set(RF_CENTERS)
    watch = [n for n in ("Донецк", "Луганск", "Пятигорск") if n in extra]
    print(f"  в перечне {len(RF_CENTERS)}, всего городов {len(got)}, "
          f"сверх перечня {len(extra)}; под присмотром: {', '.join(watch) or 'нет'}")

    print("=== вершины ===")
    peaks = {r[1]: r for r in by_kind.get("гора", [])}
    check(set(peaks) == PEAKS_EXPECTED, f"набор вершин не совпал: {set(peaks) ^ PEAKS_EXPECTED}")
    for r in peaks.values():
        him = 26 <= r[2] <= 30 and 83 <= r[3] <= 89
        kar = 35 <= r[2] <= 36.5 and 74 <= r[3] <= 77
        check(him or kar, f"{r[1]}: вне Гималаев и Каракорума ({r[2]}, {r[3]})")
    for a, b, d, tol in PEAK_PAIRS:
        if a in peaks and b in peaks:
            got_d = dist_km(peaks[a][2], peaks[a][3], peaks[b][2], peaks[b][3])
            check(abs(got_d - d) <= tol, f"{a}—{b}: {got_d:.1f} км, ожидалось {d}±{tol}")
    print(f"  коробки хребтов и {len(PEAK_PAIRS)} попарных расстояния сошлись")

    print("=== обсерватории: якоря ===")
    obs = {r[1]: r for r in by_kind.get("обсерватория", [])}
    for en, (la, lo) in OBS_ANCHORS.items():
        r = obs.get(en)
        if not check(r is not None, f"нет якорной обсерватории {en}"):
            continue
        check(abs(r[2]-la) <= 0.05 and abs(r[3]-lo) <= 0.05,
              f"{en}: ({r[2]}, {r[3]}) против якоря ({la}, {lo})")
    print(f"  якорей {len(OBS_ANCHORS)}")

    print("=== обсерватории: реестр astropy-data (нужна сеть) ===")
    try:
        with urllib.request.urlopen(
            "https://raw.githubusercontent.com/astropy/astropy-data/gh-pages/coordinates/sites.json",
            timeout=10) as f:
            sites = json.load(f)
        n = 0
        for en, key in ASTROPY_KEYS.items():
            r, s = obs.get(en), sites.get(key)
            if r is None or s is None:
                check(False, f"{en}: нет записи ({'в данных' if r is None else 'в реестре'})")
                continue
            slon = s["longitude"] - 360 if s["longitude"] > 180 else s["longitude"]  # реестр пишет 0..360
            check(abs(r[2]-s["latitude"]) <= 0.05 and abs(r[3]-slon) <= 0.05,
                  f"{en}: ({r[2]}, {r[3]}) против реестра ({s['latitude']:.3f}, {slon:.3f})")
            n += 1
        print(f"  сверено с реестром: {n}")
    except OSError as e:
        print(f"  сети нет ({e}) — сверка с реестром пропущена")

    print("=== обсерватории: сокращения ===")
    for en, ab in OBS_ABBR.items():
        r = obs.get(en)
        if not check(r is not None, f"нет обсерватории {en}"):
            continue
        check(ab in r[0], f"{en}: в русском имени «{r[0]}» нет сокращения {ab}")
    print(f"  сокращений {len(OBS_ABBR)}")

    print("=== отечественные обсерватории: привязка к опорным точкам ===")
    try:
        import geonamescache as _gnc
        _cities = list(_gnc.GeonamesCache().get_cities().values())
        _byalt = {}
        for c in _cities:
            for a in c["alternatenames"]:
                _byalt.setdefault(a, c)
    except ImportError:
        _byalt = None
    n = 0
    for en, (mode, ref, max_km) in RU_OBS_NEAR.items():
        r = obs.get(en)
        if not check(r is not None, f"нет обсерватории {en}"):
            continue
        if mode == "город":
            if _byalt is None:
                continue                       # без geonamescache город не найти
            c = _byalt.get(ref)
            if not check(c is not None, f"опорный город {ref} не найден в GeoNames"):
                continue
            d = dist_km(r[2], r[3], c["latitude"], c["longitude"])
        else:
            d = dist_km(r[2], r[3], ref[0], ref[1])
        check(d <= max_km, f"{en}: {d:.0f} км до опорной точки, допуск {max_km}")
        n += 1
    print(f"  привязано {n} из {len(RU_OBS_NEAR)}")

    print("=== столицы: GeoNames (нужен пакет geonamescache) ===")
    try:
        import geonamescache
    except ImportError:
        print("  geonamescache не установлен — сверка пропущена (pip install geonamescache)")
        geonamescache = None
    if geonamescache:
        gc = geonamescache.GeonamesCache()
        cities = list(gc.get_cities().values())
        cyr_index = {}
        for c in cities:
            for a in c["alternatenames"]:
                cyr_index.setdefault(a, []).append(c)
            cyr_index.setdefault(c["name"], []).append(c)
        n = unc = 0
        for r in by_kind.get("столица", []) + by_kind.get("город", []):
            ru, en, la, lo = r[0], r[1], r[2], r[3]
            bare = re.sub(r"\s*\([^)]*\)", "", ru).strip()   # «Кингстон (Ямайка)» ищем как «Кингстон»
            cands = cyr_index.get(bare, []) or cyr_index.get(ru, [])
            near = [c for c in cands if abs(c["latitude"]-la) <= 0.15 and abs(c["longitude"]-lo) <= 0.15]
            if near:
                n += 1
                continue
            if ru in RU_NAME_EXCEPTIONS:
                unc += 1
                continue
            check(False, f"{ru} ({en}): русское имя с этими координатами не подтверждено GeoNames")
        print(f"  подтверждено {n}, объявленных исключений {unc}")

    sys.exit(1 if FAIL else 0)

if __name__ == "__main__":
    main()
