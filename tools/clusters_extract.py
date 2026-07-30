#!/usr/bin/env python3
"""Звёздные скопления из OpenNGC -> data/clusters.js.

ИЗВЕСТНЫЙ ДЕФЕКТ ДАННЫХ (величины шаровых скоплений).
  Величины шаровых в OpenNGC расходятся с каталогом Харриса
  (Harris 1996, издание 2010, physics.mcmaster.ca/~harris/mwgc.dat)
  до 1.4 величины: омега Центавра V_t=3.68 против 5.33 в OpenNGC,
  M22 5.10 против 6.17, NGC 3201 6.75 против 8.24.
  Следствие: самые яркие шаровые выходят на карте слабее, чем в
  действительности, и раньше гаснут при светлом небе; NGC 3201 вообще
  не попадает в выборку до 8-й величины.
  Закрывается подстановкой V_t Харриса для типа GCl — отдельная
  задача, требующая загрузки mwgc.dat. До тех пор величины шаровых
  считать приблизительными; рассеянных это не касается.

Источник: mattiaverga/OpenNGC (NGC.csv и addendum.csv) — сводка NGC/IC и
внекаталожных объектов с типом, величиной, размером и координатами.
Берём рассеянные (OCl), шаровые (GCl) и скопления с туманностью (Cl+N)
до 8-й величины: это то, что видно глазом и в бинокль. Гиады и
Волосы Вероники величины в OpenNGC не имеют — они слишком рассыпаны,
их суммарный блеск вписан руками (обе видны глазом целиком).

Обозначение: номер Мессье, иначе NGC/IC, иначе имя каталога. Русские
имена есть лишь у известных — остальные обозначением и опознаются.

Запуск: tools/clusters_extract.py [каталог с NGC.csv и addendum.csv]
Без пути файлы берутся из сети.
"""
import csv, io, json, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
BASE = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/"
KINDS = {"OCl": "рассеянное", "GCl": "шаровое", "Cl+N": "с туманностью"}
MAGLIM = 8.0

# Русские имена: только там, где у OpenNGC есть собственное имя объекта
# (поле Common names) — иначе имя пришлось бы выдумывать. Значение —
# русская передача этого имени; clusters_check требует, чтобы у каждого
# ключа имя в источнике было. Скопления без имени опознаются
# обозначением, ему перевод не нужен.
RU = {
 "M45": "Плеяды", "C041": "Гиады", "Mel111": "Волосы Вероники",
 "M44": "Ясли", "M6": "Бабочка", "M7": "Скопление Птолемея",
 "M11": "Дикая утка", "M13": "Скопление Геркулеса",
 "NGC869": "h Персея", "NGC884": "хи Персея",
 "NGC104": "47 Тукана", "NGC5139": "Омега Центавра",
 "NGC2264": "Рождественская ёлка", "NGC3532": "Колодец желаний",
 "NGC457": "Совиное", "NGC2301": "Большая птица",
 "NGC2360": "Скопление Каролины", "NGC3766": "Жемчужное",
 "NGC4609": "Скопление Угольного Мешка", "NGC6819": "Лисья голова",
 "IC2391": "Скопление омикрон Парусов", "IC5146": "Кокон",
 "NGC1980": "Низ Меча", "NGC1981": "Верх Меча",
 "M42": "Туманность Ориона", "NGC6087": "Скопление S Наугольника",
 "IC2944": "Туманность лямбда Центавра",
}
# суммарный блеск рассыпанных скоплений (в OpenNGC величины нет)
MAG_MANUAL = {"C041": 0.5, "Mel111": 1.8}


def fetch(name, folder=None):
    if folder:
        return open(os.path.join(folder, name), encoding="utf-8").read()
    with urllib.request.urlopen(BASE + name, timeout=60) as f:
        return f.read().decode("utf-8")


def desig(row):
    if row["M"].strip():
        return "M" + str(int(row["M"]))
    n = row["Name"].strip()
    m = re.fullmatch(r"(NGC|IC)(\d+)([A-Za-z]?)", n)
    return f"{m.group(1)}{int(m.group(2))}{m.group(3)}" if m else n


def vmag(row):
    d = desig(row)
    if d in MAG_MANUAL:
        return MAG_MANUAL[d], True
    # только V: подстановка B-величины молча смешивала бы две фотометрии
    # (у шаровых B-V около единицы), а величина здесь решает видимость
    s = row["V-Mag"].strip()
    if s:
        try:
            return float(s), False
        except ValueError:
            pass
    return None, False


def hms(s):
    h, m, sec = s.split(":")
    return int(h) + int(m)/60 + float(sec)/3600


def dms(s):
    sg = -1 if s.strip()[0] == "-" else 1
    d, m, sec = s.strip().lstrip("+-").split(":")
    return sg*(int(d) + int(m)/60 + float(sec)/3600)


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else None
    rows = []
    for name in ("NGC.csv", "addendum.csv"):
        rows += list(csv.DictReader(io.StringIO(fetch(name, folder)), delimiter=";"))
    out, skipped = [], 0
    for r in rows:
        if r["Type"] not in KINDS or not r["RA"].strip():
            continue
        v, manual = vmag(r)
        if v is None:
            skipped += 1
            continue
        if v > MAGLIM:
            continue
        d = desig(r)
        size = float(r["MajAx"]) if r["MajAx"].strip() else 0.0
        out.append([RU.get(d, ""), d, round(hms(r["RA"]), 4), round(dms(r["Dec"]), 3),
                    round(v, 1), round(size, 1), r["Type"]])
    # ярче — раньше: так отрисовка и подписи достаются главным
    out.sort(key=lambda x: x[4])
    kinds = {}
    for c in out:
        kinds[c[6]] = kinds.get(c[6], 0) + 1

    body = ",\n".join(json.dumps(c, ensure_ascii=False) for c in out)
    js = f'''/* Звёздные скопления из OpenNGC (mattiaverga/OpenNGC, сводка NGC/IC
   и внекаталожных объектов): рассеянные, шаровые и с туманностью до
   {MAGLIM:.0f}-й величины — то, что видно глазом и в бинокль. Величина у Гиад
   и Волос Вероники вписана руками: в OpenNGC её нет, они слишком
   рассыпаны. Русские имена — только у известных, остальные опознаются
   обозначением. Проверка — tools/clusters_check.py.
   Поля: имя ru (может быть пусто), обозначение, RA(ч), Dec(град),
   величина, большая ось в угловых минутах, тип OpenNGC. */
const CLUSTERS = [
{body}];
'''
    open(os.path.join(ROOT, "data", "clusters.js"), "w", encoding="utf-8").write(js)
    named = sum(1 for c in out if c[0])
    print(f"скоплений {len(out)}: " + ", ".join(f"{KINDS[k]} {v}" for k, v in sorted(kinds.items())))
    print(f"  с русским именем {named}, без величины пропущено {skipped}")
    print(f"data/clusters.js: {len(js)/1024:.1f} КБ")


if __name__ == "__main__":
    main()
