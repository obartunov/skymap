#!/usr/bin/env python3
"""Проверка библиотеки явлений (data/events.js).

Главное свойство записи: в ней НЕТ ДАТ. Хранится правило поиска срока и
настройки карты; срок вычисляется движком на лету, поэтому библиотека не
устаревает. Проверяем это и внутреннюю связность записей.
"""
import json, re, sys

src = open("data/events.js", encoding="utf-8").read()
bad = 0
def check(ok, msg):
    global bad
    if not ok: print("  ПРОВАЛ", msg); bad += 1

тело = src[src.index("window.EVENTS = ["):]
ids   = re.findall(r'id:\s*"([^"]+)"', тело)
names = re.findall(r'name:\s*"([^"]+)"', тело)
notes = re.findall(r'note:\s*((?:"[^"]*"\s*\+?\s*)+)', тело)
finds = re.findall(r'find:\s*\{([^}]*)\}', тело)

print(f"записей: {len(ids)}")
check(len(ids) >= 1, "библиотека пуста")
check(len(ids) == len(set(ids)), "повторяющиеся имена записей")
check(len(names) == len(ids), "у записи нет названия")
check(len(finds) == len(ids), "у записи нет правила поиска срока")

# ни одной зашитой даты: год из четырёх цифр рядом с точками или дефисами
даты = re.findall(r"\b(19|20|21)\d\d[-./]\d\d?[-./]\d\d?\b", тело)
check(not даты, f"в записях зашиты даты: {даты[:3]}")

# описание должно объяснять, а не называть
for n in notes:
    текст = "".join(re.findall(r'"([^"]*)"', n))
    check(len(текст) > 120, f"описание короче 120 знаков: {текст[:40]}…")

# правило поиска обязано называть свой вид и тело
for f in finds:
    check('kind:' in f, f"в правиле нет вида: {f.strip()[:40]}")
    if 'kind: "now"' not in f:
        check('planet:' in f, f"в правиле нет тела: {f.strip()[:40]}")

# известные виды правил — те, что умеет app/events.js
известные = {"retrograde", "now"}
for k in re.findall(r'kind:\s*"([^"]+)"', тело):
    check(k in известные, f"вид правила «{k}» не реализован в app/events.js")

print("ошибок нет" if not bad else f"ошибок: {bad}")
sys.exit(1 if bad else 0)
