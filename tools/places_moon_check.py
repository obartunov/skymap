#!/usr/bin/env python3
"""Проверка лунных мест (data/places_moon.js).

Координаты селенографические: широта от лунного экватора, долгота от
нулевого меридиана, смотрящего на Землю, на восток положительна.
Источник — Gazetteer of Planetary Nomenclature МАС через сводки,
перепечатывающие её (Fourmilab, статьи Википедии со ссылкой на реестр).

Проверяем то, что можно проверить не заглядывая в тот же источник:
внутреннюю согласованность, попадание в допустимые пределы и то, что
видимая сторона отделена от далёкой правильно.
"""
import json, re, sys, math

src = open("data/places_moon.js", encoding="utf-8").read()
строки = src[src.index("PLACES_MOON = ["):].split("\n")
rows = []
for s_ in строки:
    s_ = re.sub(r"//.*", "", s_).strip()
    if not s_.startswith("["): continue
    rows.append(json.loads(s_.rstrip(",")))
bad = 0
def check(ok, msg):
    global bad
    if not ok: print("  ПРОВАЛ", msg); bad += 1

print(f"лунных мест: {len(rows)}")
check(len(rows) >= 10, "мест меньше десяти — список бесполезен")

имена, латиница = set(), set()
для_видимой = 0
for r in rows:
    ru, en, lat, lon = r[0], r[1], r[2], r[3]
    check(isinstance(lat, (int, float)) and -90 <= lat <= 90, f"{ru}: широта {lat}")
    check(isinstance(lon, (int, float)) and -180 <= lon <= 180, f"{ru}: долгота {lon}")
    check(ru not in имена, f"{ru}: повтор имени")
    check(en not in латиница, f"{en}: повтор латинского имени")
    имена.add(ru); латиница.add(en)
    if abs(lon) <= 90: для_видимой += 1

check(для_видимой >= len(rows) - 3, "слишком много мест на далёкой стороне")
print(f"на видимой стороне: {для_видимой} из {len(rows)}")

# центр видимой стороны обязан быть ровно в нуле: он и определяет систему
центр = [r for r in rows if abs(r[2]) < 1e-9 and abs(r[3]) < 1e-9]
check(len(центр) == 1, "нет ровно одной точки (0, 0) — центра видимой стороны")

# Тихо, Коперник и Платон — самые узнаваемые; их места известны на глаз по
# любой карте Луны: Тихо южнее экватора, Платон севернее, Коперник близко
# к экватору и западнее нулевого меридиана
по_имени = {r[0]: r for r in rows}
for имя, знак, что in [("Тихо", -1, "южнее экватора"), ("Платон", +1, "севернее экватора")]:
    r = по_имени.get(имя)
    check(r is not None, f"нет места {имя}")
    if r: check(math.copysign(1, r[2]) == знак, f"{имя} не {что}: широта {r[2]}")
k = по_имени.get("Коперник")
if k: check(abs(k[2]) < 20 and k[3] < 0, f"Коперник не там: {k[2]}, {k[3]}")

print("ошибок нет" if not bad else f"ошибок: {bad}")
sys.exit(1 if bad else 0)
