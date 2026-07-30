#!/usr/bin/env python3
"""Крупнейшие города мира -> строки «город» в data/places.js.

Города свыше миллиона жителей из GeoNames (пакет geonamescache).
Без них в списке мест были только столицы, центры регионов России,
вершины и обсерватории, и крупнейшие города мира — Кейптаун, Сидней,
Сан-Паулу — отсутствовали. По южному полушарию это било сильнее всего:
там столица почти нигде не главный город.

Русское имя вписано руками только у крупнейших: кириллица в поле
alternatenames GeoNames для городов негодна — там «Ёганесбург»,
«Сиднеи», «Мелбурн», «Рио де Жанеиро». У остальных показывается
латинское имя: верное английское лучше исковерканного русского.
Таблица имён — данные, поэтому она здесь, рядом с правилом отбора, а не
в чьей-то памяти.

Запуск:
  tools/places_cities.py            — показать, что получится
  tools/places_cities.py --write    — вписать в data/places.js
Повторный запуск ничего не дублирует: города, уже стоящие в файле,
пропускаются.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
LIMIT = 1_000_000

RU = {
 "Cape Town":"Кейптаун","Johannesburg":"Йоханнесбург","Durban":"Дурбан",
 "Sydney":"Сидней","Melbourne":"Мельбурн","Brisbane":"Брисбен","Perth":"Перт",
 "Adelaide":"Аделаида","Auckland":"Окленд",
 "São Paulo":"Сан-Паулу","Rio de Janeiro":"Рио-де-Жанейро","Belo Horizonte":"Белу-Оризонти",
 "Salvador":"Салвадор","Fortaleza":"Форталеза","Porto Alegre":"Порту-Алегри","Curitiba":"Куритиба",
 "Buenos Aires":"Буэнос-Айрес","Córdoba":"Кордова","Rosario":"Росарио",
 "Montevideo":"Монтевидео","Valparaíso":"Вальпараисо",
 "Dar es Salaam":"Дар-эс-Салам","Nairobi":"Найроби","Luanda":"Луанда","Kinshasa":"Киншаса",
 "Lima":"Лима","Santiago":"Сантьяго","Jakarta":"Джакарта","Surabaya":"Сурабая",
 "New York City":"Нью-Йорк","Los Angeles":"Лос-Анджелес","Chicago":"Чикаго",
 "Houston":"Хьюстон","San Francisco":"Сан-Франциско","Boston":"Бостон","Seattle":"Сиэтл",
 "Toronto":"Торонто","Montréal":"Монреаль","Vancouver":"Ванкувер",
 "Barcelona":"Барселона","Milan":"Милан","Munich":"Мюнхен","Hamburg":"Гамбург",
 "Frankfurt am Main":"Франкфурт","Marseille":"Марсель","Lyon":"Лион",
 "Saint Petersburg":"Санкт-Петербург","Novosibirsk":"Новосибирск",
 "Istanbul":"Стамбул","Izmir":"Измир","Shanghai":"Шанхай","Guangzhou":"Гуанчжоу",
 "Shenzhen":"Шэньчжэнь","Hong Kong":"Гонконг","Osaka":"Осака","Kyoto":"Киото",
 "Yokohama":"Иокогама","Busan":"Пусан","Mumbai":"Мумбаи","Kolkata":"Калькутта",
 "Chennai":"Ченнаи","Bangalore":"Бангалор","Hyderabad":"Хайдарабад",
 "Karachi":"Карачи","Lahore":"Лахор","Chittagong":"Читтагонг",
 "Alexandria":"Александрия","Casablanca":"Касабланка","Lagos":"Лагос","Ibadan":"Ибадан",
 "Kano":"Кано","Chelyabinsk":"Челябинск","Yekaterinburg":"Екатеринбург",
 "Almaty":"Алматы","Tashkent":"Ташкент","Baku":"Баку","Tbilisi":"Тбилиси",
 "Guayaquil":"Гуаякиль","Medellín":"Медельин","Cali":"Кали","Barranquilla":"Барранкилья",
 "Maracaibo":"Маракайбо","Guadalajara":"Гвадалахара","Monterrey":"Монтеррей","Puebla":"Пуэбла",
}


def rows():
    import geonamescache
    gc = geonamescache.GeonamesCache()
    src = open(os.path.join(ROOT, "data", "places.js"), encoding="utf-8").read()
    have_en = set(re.findall(r'\["[^"]*","([^"]*)",', src))
    have_ru = set(re.findall(r'\["([^"]*)",', src))
    out = []
    for c in sorted(gc.get_cities().values(), key=lambda x: -x["population"]):
        if c["population"] < LIMIT:
            break
        en = c["name"]
        ru = RU.get(en, en)
        if en in have_en or ru in have_ru:
            continue                       # уже есть как столица или центр региона
        have_en.add(en); have_ru.add(ru)
        out.append((ru, en, round(c["latitude"], 3), round(c["longitude"], 3)))
    return out, src


def main():
    out, src = rows()
    named = sum(1 for r in out if r[0] != r[1])
    south = [r for r in out if r[2] < 0]
    print(f"городов к добавлению {len(out)}, с русским именем {named}, "
          f"южнее экватора {len(south)}")
    if "--write" not in sys.argv:
        print("для записи: tools/places_cities.py --write")
        return
    if not out:
        print("нечего добавлять — все уже в файле")
        return
    body = "\n".join(f'["{ru}","{en}",{la},{lo},"город"],' for ru, en, la, lo in out)
    anchor = '["Майкоп","Maykop",'
    if src.count(anchor) != 1:
        sys.exit("не найдено место вставки в data/places.js")
    open(os.path.join(ROOT, "data", "places.js"), "w", encoding="utf-8").write(
        src.replace(anchor, body + "\n" + anchor))
    print("вписано в data/places.js")


if __name__ == "__main__":
    main()
