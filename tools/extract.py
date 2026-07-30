#!/usr/bin/env python3
"""
Extract skymap source data into a compact payload for the browser prototype.

Sources (unchanged originals):
  /astrodata/sky_chart/dat/bs.bin      6-byte records, see skyc.c:400-412
  /astrodata/sky_chart/dat/conbnd.bin  4-byte records, see skyc.c:371-378
  sky_chart/constel.h                  ConFig[] arrays, see constel.h:1741-1745

Output: data.js  (plain JS, embeddable in a single-file page)
"""
import base64, json, re, struct, sys, os

SKY = "/astrodata/sky_chart"
SRC = "/home/claude/sky/myproject-1.0/sky_chart"

BS_COUNT = 9094      # skyc.c:26
CBND     = 13046     # skyc.c:25


def read_stars():
    """bs.bin: u16 ra (24h/65536), s16 dec (/360), s8 mag*10, u8 spectral."""
    raw = open(f"{SKY}/dat/bs.bin", "rb").read()
    out = []
    for i in range(BS_COUNT):
        b = raw[i * 6:i * 6 + 6]
        if len(b) < 6:
            break
        ra = 24.0 * (b[0] + 256 * b[1]) / 65536.0
        d = b[2] + 256 * b[3]
        dec = (d - 65536.0) / 360.0 if d > 32768 else d / 360.0
        mag = struct.unpack("b", bytes([b[4]]))[0]      # signed, magnitude*10
        spec = b[5]
        out.append((ra, dec, mag, spec))
    return out


def read_boundaries():
    """conbnd.bin: u16 ra (24h/65536), s16 dec (90*x/32400).

    NB: skyc.c:371-378 loops i=0..13045 but stores at index (i-1), so record 0
    is written out of bounds and the displayed sequence is records 1..13045.
    We reproduce that by skipping record 0, so the polylines match the CGI.
    Segments are separated by near-zero (ra,dec) sentinels (skyc.c:2266).
    """
    raw = open(f"{SKY}/dat/conbnd.bin", "rb").read()
    pts = []
    for i in range(1, CBND):
        b = raw[i * 4:i * 4 + 4]
        if len(b) < 4:
            break
        ra = 24.0 * (b[0] + 256 * b[1]) / 65536.0
        d = b[2] + 256 * b[3]
        dec = 90.0 * ((d - 65536.0) / 32400.0) if d > 32767 else 90.0 * (d / 32400.0)
        pts.append((ra, dec))

    segs, cur = [], []
    for ra, dec in pts:
        if ra * ra + dec * dec < 0.05:          # sentinel -> break polyline
            if len(cur) > 1:
                segs.append(cur)
            cur = []
        else:
            cur.append((ra, dec))
    if len(cur) > 1:
        segs.append(cur)
    return segs


def read_names():
    """constel.h:146 cns_namemap[] и :238 cns_namemap_ru[] (KOI8-R).
       Формат записи: 'And: Andromeda', отображается с +5 (skyc.c:793)."""
    raw = open(f"{SRC}/constel.h", "rb").read()
    def grab(marker):
        i = raw.index(marker)
        j = raw.index(b"};", i)
        return [b for b in re.findall(rb'"([^"]*)"', raw[i:j])]
    en = [b.decode("latin-1")[5:] for b in grab(b"cns_namemap[")]
    ru = [b.decode("koi8-r")[5:]  for b in grab(b"cns_namemap_ru[")]
    assert len(en) == len(ru) == 89, (len(en), len(ru))
    return en, ru


def read_figmap():
    """constel.h:3124 figmap[] задаёт порядок id -> массив фигур.
       Он идёт по аббревиатуре (Aql перед Aqr), а сами массивы объявлены
       по полному имени (Aquarius перед Aquila) — по файловому порядку
       сопоставлять нельзя."""
    text = open(f"{SRC}/constel.h", encoding="latin-1").read()
    i = text.index("static ConFig *figmap[")
    j = text.index("};", i)
    return re.findall(r"_(\w+)_figs", text[i:j])


def read_figures():
    """constel.h ConFig[]: drawcode 0=move 1=line 2=dashed -1=end.
       ra in hours*1800, dec in degrees*60."""
    text = open(f"{SRC}/constel.h", encoding="latin-1").read()
    en, ru = read_names()
    order = read_figmap()
    bodies = {m.group(1): m.group(2) for m in
              re.finditer(r"static ConFig _(\w+)_figs\[\]\s*=\s*\{(.*?)\n\};",
                          text, re.S)}
    figs = []
    for idx, key in enumerate(order):
        body = bodies[key]
        rows = re.findall(r"\{\s*(-?\d+)\s*,\s*(\d+)\s*,\s*(-?\d+)\s*\}", body)
        polys, cur = [], []
        for code, ra, dec in rows:
            code, ra, dec = int(code), int(ra), int(dec)
            if code < 0:
                break
            ra_h, dec_d = ra / 1800.0, dec / 60.0
            if code == 0:                       # move to
                if len(cur) > 1:
                    polys.append(cur)
                cur = [(ra_h, dec_d)]
            else:                               # 1 = line, 2 = dashed
                cur.append((ra_h, dec_d))
        if len(cur) > 1:
            polys.append(cur)
        figs.append({"n": ru[idx], "en": en[idx], "p": polys})
    return figs


def q(v, k):
    return int(round(v * k))


def main():
    stars = read_stars()
    bounds = read_boundaries()
    figs = read_figures()

    # stars -> flat Int16 triples (ra*1000, dec*100, mag*10) + spectral byte
    sb = bytearray()
    for ra, dec, mag, spec in stars:
        sb += struct.pack("<hhbB", q(ra, 1000), q(dec, 100),
                          max(-128, min(127, mag)), min(6, spec // 10))

    def pack_polys(polys):
        out = bytearray()
        out += struct.pack("<H", len(polys))
        for p in polys:
            out += struct.pack("<H", len(p))
            for ra, dec in p:
                out += struct.pack("<hh", q(ra, 1000), q(dec, 100))
        return out

    bb = pack_polys(bounds)
    fb = bytearray()
    fb += struct.pack("<H", len(figs))
    for f in figs:
        for key in ("n", "en"):
            nm = f[key].encode("utf-8")
            fb += struct.pack("<B", len(nm)) + nm
        fb += pack_polys(f["p"])

    js = (
        "// generated by extract.py - do not edit\n"
        "window.SKYDATA = {\n"
        f"  stars: \"{base64.b64encode(bytes(sb)).decode()}\",\n"
        f"  bounds: \"{base64.b64encode(bytes(bb)).decode()}\",\n"
        f"  figures: \"{base64.b64encode(bytes(fb)).decode()}\"\n"
        "};\n"
    )
    open("/home/claude/skymap-proto/data.js", "w").write(js)

    print(f"stars      {len(stars):6d}  -> {len(sb)/1024:7.1f} KB")
    print(f"boundaries {len(bounds):6d} polylines, "
          f"{sum(len(p) for p in bounds):6d} pts -> {len(bb)/1024:7.1f} KB")
    print(f"figures    {len(figs):6d} constellations, "
          f"{sum(len(p) for f in figs for p in f['p']):6d} pts -> {len(fb)/1024:7.1f} KB")
    print(f"data.js    {os.path.getsize('/home/claude/skymap-proto/data.js')/1024:7.1f} KB (base64)")


if __name__ == "__main__":
    main()
