#!/usr/bin/env python3
"""Метаданные звёзд из BSC5 (Yale Bright Star Catalogue, V/50).

Упакованный каталог data/embedded.js — это и есть BSC: 9094 записи из
9096 звёздных записей каталога. Соответствие восстанавливается не по
порядку записей (он в bs.bin не HR-овый), а однозначным позиционным
сопоставлением: кандидаты в пределах 0.03 градуса, вес — расстояние
плюс расхождение величины, назначение один к одному по возрастанию
веса. Величина в bs.bin хранится с точностью 0.1, координаты — 0.001h
и 0.01 градуса, поэтому невязки обязаны укладываться в квантование;
это и проверяет tools/bsc_check.py.

Раскладка байтов файла catalog (V/50 ReadMe, отсчёт с единицы):
  1-4 HR, 5-14 Name, 26-31 HD, 32-37 SAO, 44 Multiple, 52-60 VarID,
  76-90 RA/Dec J2000, 103-107 Vmag, 110-114 B-V, 128-147 SpType,
  149-154 pmRA, 155-160 pmDE, 162-166 Parallax.
Поле Name: 3 знака номера Флемстида, 3 знака байеровской буквы,
1 знак надстрочного индекса, 3 знака кода созвездия.

Запуск: tools/bsc_extract.py [путь к bsc5.dat]
Без пути файл берётся из сети (зеркало на GitHub).
"""
import base64, json, math, os, re, struct, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
MIRROR = "https://raw.githubusercontent.com/WA6YDQ/YaleStar/master/bsc5.dat"

BAYER = ["Alp","Bet","Gam","Del","Eps","Zet","Eta","The","Iot","Kap","Lam","Mu",
         "Nu","Xi","Omi","Pi","Rho","Sig","Tau","Ups","Phi","Chi","Psi","Ome"]

# Код созвездия IAU -> латинское имя. Русское имя не пишется здесь руками:
# оно берётся из CONSTEL в data/catalog.js по латинскому имени, а bsc_check
# требует, чтобы каждое из 88 имён там нашлось. Змея у IAU одна («Ser»),
# в CONSTEL она разбита на голову и хвост — берём созвездие целиком.
IAU = {
 "And":"Andromeda","Ant":"Antlia","Aps":"Apus","Aql":"Aquila","Aqr":"Aquarius",
 "Ara":"Ara","Ari":"Aries","Aur":"Auriga","Boo":"Bootes","CMa":"Canis Major",
 "CMi":"Canis Minor","CVn":"Canes Venatici","Cae":"Caelum","Cam":"Camelopardalis",
 "Cap":"Capricornus","Car":"Carina","Cas":"Cassiopeia","Cen":"Centaurus",
 "Cep":"Cepheus","Cet":"Cetus","Cha":"Chamaeleon","Cir":"Circinus","Cnc":"Cancer",
 "Col":"Columba","Com":"Coma Berenices","CrA":"Corona Australis",
 "CrB":"Corona Borealis","Crt":"Crater","Cru":"Crux","Crv":"Corvus","Cyg":"Cygnus",
 "Del":"Delphinus","Dor":"Dorado","Dra":"Draco","Equ":"Equuleus","Eri":"Eridanus",
 "For":"Fornax","Gem":"Gemini","Gru":"Grus","Her":"Hercules","Hor":"Horologium",
 "Hya":"Hydra","Hyi":"Hydrus","Ind":"Indus","LMi":"Leo Minor","Lac":"Lacerta",
 "Leo":"Leo","Lep":"Lepus","Lib":"Libra","Lup":"Lupus","Lyn":"Lynx","Lyr":"Lyra",
 "Men":"Mensa","Mic":"Microscopium","Mon":"Monoceros","Mus":"Musca","Nor":"Norma",
 "Oct":"Octans","Oph":"Ophiuchus","Ori":"Orion","Pav":"Pavo","Peg":"Pegasus",
 "Per":"Perseus","Phe":"Phoenix","Pic":"Pictor","PsA":"Piscis Austrinus",
 "Psc":"Pisces","Pup":"Puppis","Pyx":"Pyxis","Ret":"Reticulum","Scl":"Sculptor",
 "Sco":"Scorpius","Sct":"Scutum","Ser":"Serpens Caput","Sex":"Sextans",
 "Sge":"Sagitta","Sgr":"Sagittarius","Tau":"Taurus","Tel":"Telescopium",
 "TrA":"Triangulum Australe","Tri":"Triangulum","Tuc":"Tucana","UMa":"Ursa Major",
 "UMi":"Ursa Minor","Vel":"Vela","Vir":"Virgo","Vol":"Volans","Vul":"Vulpecula",
}
# «Голова Змеи» — половина созвездия; в карточке звезды нужна Змея целиком.
# По той же причине латинское имя — Serpens, а не Serpens Caput: в таблице
# IAU ключ ведёт к записи CONSTEL, а показываем мы имя созвездия.
RU_OVERRIDE = {"Ser": "Змея"}
LAT_OVERRIDE = {"Ser": "Serpens"}


def constel_ru():
    """Русские имена по коду: из CONSTEL, по латинскому имени."""
    txt = open(os.path.join(ROOT, "data", "catalog.js"), encoding="utf-8").read()
    body = re.search(r"const CONSTEL = \[\n(.*?)\];", txt, re.S).group(1)
    lat = {}
    for ln in body.split("\n"):
        ln = ln.strip().rstrip(",")
        if ln.startswith("["):
            row = json.loads(ln)
            lat[row[1]] = row[0]
    out = {}
    for code, name in IAU.items():
        if name not in lat:
            sys.exit(f"латинское имя {name!r} (код {code}) не найдено в CONSTEL")
        out[code] = RU_OVERRIDE.get(code, lat[name])
    return out


def F(ln, a, b):
    return ln[a-1:b]


def load_bsc(path=None):
    if path:
        txt = open(path, encoding="latin-1").read()
    else:
        with urllib.request.urlopen(MIRROR, timeout=30) as f:
            txt = f.read().decode("latin-1")
    out = {}
    for ln in txt.split("\n"):
        if len(ln) < 100:
            continue
        hr = int(F(ln, 1, 4))
        try:
            ra = int(F(ln, 76, 77)) + int(F(ln, 78, 79))/60 + float(F(ln, 80, 83))/3600
            sg = -1 if F(ln, 84, 84) == "-" else 1
            dec = sg*(int(F(ln, 85, 86)) + int(F(ln, 87, 88))/60 + int(F(ln, 89, 90))/3600)
        except ValueError:
            continue                     # 14 незвёздных записей без координат
        v = F(ln, 103, 107).strip()
        nm = F(ln, 5, 14)
        out[hr] = dict(
            hr=hr, ra=ra, dec=dec, v=float(v) if v else None,
            hd=F(ln, 26, 31).strip(), sao=F(ln, 32, 37).strip(),
            mult=F(ln, 44, 44).strip(), var=F(ln, 52, 60).strip(),
            bv=F(ln, 110, 114).strip(), sp=F(ln, 128, 147).strip(),
            pmra=F(ln, 149, 154).strip() or None, pmde=F(ln, 155, 160).strip() or None,
            plx=F(ln, 162, 166).strip(),
            flam=nm[0:3].strip(), bay=nm[3:6].strip(),
            sup=nm[6].strip(), cns=nm[7:10].strip())
    return out


def load_ours():
    """STARS из data/embedded.js: Int16 ra*1000, Int16 dec*100, Int8 mag*10, Uint8 spec."""
    txt = open(os.path.join(ROOT, "data", "embedded.js"), encoding="utf-8").read()
    b64 = re.search(r'stars:\s*"([^"]+)"', txt).group(1)
    raw = base64.b64decode(b64)
    out = []
    for i in range(0, len(raw), 6):
        ra, dec, mag, spec = struct.unpack_from("<hhbB", raw, i)
        out.append((ra/1000, dec/100, mag/10, spec))
    return out


def match(ours, bsc):
    """Однозначное сопоставление: индекс нашей звезды -> запись BSC."""
    grid = {}
    for hr, b in bsc.items():
        grid.setdefault(int(b["dec"]//2), []).append(hr)
    cand = []
    for i, (ra, dec, mag, spec) in enumerate(ours):
        for band in (int(dec//2)-1, int(dec//2), int(dec//2)+1):
            for hr in grid.get(band, ()):
                b = bsc[hr]
                dd = b["dec"] - dec
                if abs(dd) > 0.05:
                    continue
                dra = (b["ra"] - ra)*15*math.cos(dec*math.pi/180)
                dra = (dra + 180) % 360 - 180
                d = math.hypot(dra, dd)
                if d > 0.03:
                    continue
                dm = 0 if b["v"] is None else abs(b["v"] - mag)
                cand.append((d + 0.01*dm, i, hr, d, dm))
    cand.sort()
    usedI, usedH, pair = set(), set(), {}
    for score, i, hr, d, dm in cand:
        if i in usedI or hr in usedH:
            continue
        usedI.add(i); usedH.add(hr)
        pair[i] = (hr, d, dm)
    return pair


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else None
    bsc = load_bsc(path)
    ours = load_ours()
    pair = match(ours, bsc)
    if len(pair) != len(ours):
        sys.exit(f"сопоставлено {len(pair)} из {len(ours)} — данные не совпадают с BSC")

    n = len(ours)
    spTab, spIdx = [], {}
    cnsTab, cnsIdx = [], {}
    hrs = []; sp = bytearray()
    nms = []; plxs = []; fl = bytearray(); flbits = []; pms = []
    dmax = dmmax = 0.0
    for i in range(n):
        h, d, dm = pair[i]
        b = bsc[h]
        dmax = max(dmax, d); dmmax = max(dmmax, dm)
        hrs.append(h)
        s = b["sp"]
        if s not in spIdx:
            spIdx[s] = len(spTab); spTab.append(s)
        sp += struct.pack("<H", spIdx[s])
        # имя: байер (0 нет, 1..24) в 5 битах, надстрочный (0..9) в 4,
        # созвездие (0 нет, 1..88) в 7 — вместе Uint16; номер Флемстида
        # отдельным байтом
        bi = BAYER.index(b["bay"]) + 1 if b["bay"] in BAYER else 0
        su = int(b["sup"]) if b["sup"].isdigit() else 0
        fnum = int(b["flam"]) if b["flam"].isdigit() else 0
        c = b["cns"]
        if c:
            if c not in cnsIdx:
                cnsIdx[c] = len(cnsTab) + 1; cnsTab.append(c)
            ci = cnsIdx[c]
        else:
            ci = 0
        if bi or fnum or ci:
            nms.append((i, bi | (su << 5) | (ci << 9), min(255, fnum)))
        # Собственное движение: pmRA у BSC — это мю_альфа·cos(дельта) в
        # угловых секундах за год (проверено по суммарным движениям
        # Groombridge 1830, 61 Лебедя, Арктура, Сириуса и эпсилон
        # Эридана). Держим только заметные: при 0.05"/год за три тысячи
        # лет набегает 2.5 угловой минуты, меньшее не разглядеть.
        try:
            pra, pde = float(b["pmra"]), float(b["pmde"])
        except (TypeError, ValueError):
            pra = pde = 0.0
        if math.hypot(pra, pde) >= 0.05:
            pms.append((i, int(round(pra*1000)), int(round(pde*1000))))
        p = b["plx"].replace("+", "")
        if p and float(p) > 0:
            plxs.append((i, int(round(float(p)*1000))))
        f = 0
        if b["mult"]: f |= 1
        if b["var"]:  f |= 2
        flbits.append(f)

    # HR: зигзаг-варинт по разности с предыдущим — порядок bs.bin почти
    # возрастающий по HR, поэтому разности мелкие
    hr = bytearray()
    prev = 0
    for h in hrs:
        z = h - prev; prev = h
        z = (z << 1) ^ (z >> 63) if z < 0 else z << 1
        while z >= 0x80:
            hr.append((z & 0x7f) | 0x80); z >>= 7
        hr.append(z)
    nm = bytearray(struct.pack("<H", len(nms)))
    for i, packed, fnum in nms:
        nm += struct.pack("<HHB", i, packed, fnum)
    # параллакс: пары (индекс, mas) вместо полного массива нулей
    plx = bytearray(struct.pack("<H", len(plxs)))
    for i, v in plxs:
        plx += struct.pack("<HH", i, v)
    # собственные движения — разрежённо, по 0.001"/год
    pm = bytearray(struct.pack("<H", len(pms)))
    for i, pra, pde in pms:
        pm += struct.pack("<Hhh", i, pra, pde)
    # флаги: два бита на звезду, четыре звезды в байте
    fl = bytearray()
    for k in range(0, len(flbits), 4):
        byte = 0
        for j, f in enumerate(flbits[k:k+4]):
            byte |= (f & 3) << (2*j)
        fl.append(byte)

    spBlob = "\n".join(spTab).encode("utf-8")
    parts = {"hr": hr, "sp": sp, "name": nm, "plx": plx, "pm": pm, "flags": fl,
             "spTab": spBlob}
    js = ["// generated by bsc_extract.py - do not edit",
          "/* Метаданные звёзд из BSC5 (Yale Bright Star Catalogue, V/50,",
          "   Hoffleit & Warren 1991). Поля по нашему индексу звезды:",
          "   hr, индекс спектра в spTab, упакованное имя (байеровская",
          "   буква, надстрочный индекс, номер Флемстида, код созвездия),",
          "   параллакс в mas, флаги (1 кратная, 2 переменная);",
          "   cns, cnsRu, cnsLat — коды созвездий IAU, русские имена из",
          "   CONSTEL и латинские имена IAU.",
          "   Соответствие с data/embedded.js — позиционное, один к одному;",
          f"   невязки: до {dmax*3600:.0f}\" по месту и {dmmax:.2f} по величине,",
          "   что укладывается в квантование bs.bin. Проверка — bsc_check.py. */",
          "window.BSCDATA = {"]
    for k, v in parts.items():
        js.append(f'  {k}: "{base64.b64encode(bytes(v)).decode()}",')
    ru = constel_ru()
    js.append(f'  cns: "{",".join(cnsTab)}",')
    js.append(f'  cnsRu: "{",".join(ru[c] for c in cnsTab)}",')
    # латинское имя — то, под которым созвездие значится у IAU
    js.append(f'  cnsLat: "{",".join(LAT_OVERRIDE.get(c, IAU[c]) for c in cnsTab)}"')
    js.append("};")
    out = "\n".join(js) + "\n"
    open(os.path.join(ROOT, "data", "bsc.js"), "w", encoding="utf-8").write(out)

    print(f"звёзд {n}, спектров различных {len(spTab)}, созвездий {len(cnsTab)}")
    print(f"невязки: место до {dmax*3600:.0f}\", величина до {dmmax:.2f}")
    for k, v in parts.items():
        print(f"  {k:6s} {len(v)/1024:6.1f} КБ сырых -> {len(v)*4/3/1024:6.1f} КБ base64")
    print(f"data/bsc.js: {len(out)/1024:.1f} КБ")


if __name__ == "__main__":
    main()
