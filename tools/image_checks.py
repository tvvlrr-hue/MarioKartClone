#!/usr/bin/env python3
"""Read PNG screenshots with the standard library and measure them.

  python tools/image_checks.py shot.png [more.png]                 print brightness, spread and magenta share
  python tools/image_checks.py --diff base.png new.png --mask x,y,w,h   share of pixels that changed
"""
import argparse, json, struct, sys, zlib


def load_png(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a PNG")
    pos, idat, pal, w, h, depth, ctype, inter = 8, b"", b"", 0, 0, 0, 0, 0
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        if kind == b"IHDR":
            w, h, depth, ctype, _, _, inter = struct.unpack(">IIBBBBB", body)
        elif kind == b"PLTE":
            pal = body
        elif kind == b"IDAT":
            idat += body
        pos += 12 + n
    if depth != 8 or inter or ctype not in (0, 2, 3, 4, 6):
        raise ValueError(f"{path}: only 8-bit non-interlaced PNG is supported")
    bpp = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    raw, stride, prev, rows, p = zlib.decompress(idat), w * bpp, bytearray(w * bpp), [], 0
    for _ in range(h):
        f, line = raw[p], bytearray(raw[p + 1:p + 1 + stride])
        p += 1 + stride
        if f == 1:
            for i in range(bpp, stride): line[i] = (line[i] + line[i - bpp]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride): line[i] = (line[i] + (((line[i - bpp] if i >= bpp else 0) + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a, b, c = (line[i - bpp] if i >= bpp else 0), prev[i], (prev[i - bpp] if i >= bpp else 0)
                q = a + b - c
                pa, pb, pc = abs(q - a), abs(q - b), abs(q - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line

    def px(x, y):
        o = x * bpp
        r = rows[y]
        if ctype in (0, 4): return r[o], r[o], r[o]
        if ctype == 3:
            k = r[o] * 3
            return pal[k], pal[k + 1], pal[k + 2]
        return r[o], r[o + 1], r[o + 2]
    return w, h, px


def stats(path, samples=40000):
    w, h, px = load_png(path)
    step = max(1, int((w * h / samples) ** .5))
    n = s = s2 = mag = 0
    colours = set()
    for y in range(0, h, step):
        for x in range(0, w, step):
            r, g, b = px(x, y)
            l = .2126 * r + .7152 * g + .0722 * b
            n += 1; s += l; s2 += l * l
            mag += r > 200 and b > 200 and g < 60
            colours.add((r >> 4, g >> 4, b >> 4))
    m = s / n
    sd = max(0., s2 / n - m * m) ** .5
    return {"width": w, "height": h, "luma_mean": round(m, 2), "luma_stddev": round(sd, 2),
            "magenta_ratio": round(mag / n, 5), "distinct_colours": len(colours),
            "blank": sd < 2.0 or len(colours) < 4}


def diff(a, b, masks=(), threshold=24):
    wa, ha, pa = load_png(a)
    wb, hb, pb = load_png(b)
    if (wa, ha) != (wb, hb):
        raise ValueError("images differ in size")
    n = ch = 0
    for y in range(0, ha, 2):
        for x in range(0, wa, 2):
            if any(mx <= x < mx + mw and my <= y < my + mh for mx, my, mw, mh in masks):
                continue
            n += 1
            ch += max(abs(i - j) for i, j in zip(pa(x, y), pb(x, y))) > threshold
    return ch / max(1, n)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("files", nargs="+"); p.add_argument("--diff", action="store_true")
    p.add_argument("--mask", action="append", default=[], help="x,y,w,h area to ignore")
    a = p.parse_args()
    if a.diff:
        if len(a.files) != 2: sys.exit("--diff needs exactly two images")
        print(json.dumps({"changed_ratio": round(diff(*a.files, masks=[tuple(map(int, m.split(","))) for m in a.mask]), 5)}))
    else:
        for f in a.files: print(json.dumps({"file": f, **stats(f)}))
