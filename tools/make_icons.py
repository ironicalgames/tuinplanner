"""Maakt de PNG-iconen (zonder extra bibliotheken) op basis van hetzelfde
ontwerp als icons/icon.svg. Gebruik: python tools/make_icons.py"""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "icons"


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def in_rrect(x, y, x0, y0, w, h, r):
    if not (x0 <= x <= x0 + w and y0 <= y <= y0 + h):
        return False
    cx = min(max(x, x0 + r), x0 + w - r)
    cy = min(max(y, y0 + r), y0 + h - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def shapes(full_bleed):
    # (test, kleur) in een 512-coördinatenstelsel, van onder naar boven.
    bg_r = 0 if full_bleed else 112
    return [
        (lambda x, y: in_rrect(x, y, 0, 0, 512, 512, bg_r), "#f6f1e7"),
        (lambda x, y: in_rrect(x, y, 67, 67, 378, 378, 33), "#9e9277"),
        (lambda x, y: in_rrect(x, y, 77, 77, 358, 358, 23), "#e9e0cc"),
        (lambda x, y: in_rrect(x, y, 104, 104, 140, 200, 14), "#c9a47a"),
        (lambda x, y: in_rrect(x, y, 268, 104, 140, 120, 14), "#a9cf8f"),
        (lambda x, y: (x - 338) ** 2 + (y - 330) ** 2 <= 62 ** 2, "#9cc9dc"),
        (lambda x, y: in_rrect(x, y, 104, 330, 140, 78, 14), "#5f8f4e"),
        (lambda x, y: (x - 150) ** 2 + (y - 170) ** 2 <= 22 ** 2, "#5b7f4a"),
        (lambda x, y: (x - 198) ** 2 + (y - 236) ** 2 <= 18 ** 2, "#b8613f"),
        (lambda x, y: (x - 160) ** 2 + (y - 262) ** 2 <= 14 ** 2, "#f3c76b"),
    ]


def render(size, full_bleed):
    items = [(t, hex_rgb(c)) for t, c in shapes(full_bleed)]
    ss = 3  # supersampling voor zachte randen
    rows = []
    for py in range(size):
        row = bytearray([0])  # filter: none
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    x = (px + (sx + .5) / ss) * 512 / size
                    y = (py + (sy + .5) / ss) * 512 / size
                    col = None
                    for test, c in reversed(items):
                        if test(x, y):
                            col = c
                            break
                    if col:
                        acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2]; acc[3] += 255
            n = ss * ss
            a = acc[3] / 255
            if a:
                row += bytes([round(acc[0] / a), round(acc[1] / a), round(acc[2] / a), round(acc[3] / n)])
            else:
                row += bytes([0, 0, 0, 0])
        rows.append(bytes(row))
    return png(size, size, b"".join(rows))


def png(w, h, raw):
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    # Apple maakt zelf afgeronde hoeken: daarom zonder transparante rand.
    (OUT / "apple-touch-icon.png").write_bytes(render(180, full_bleed=True))
    (OUT / "icon-192.png").write_bytes(render(192, full_bleed=False))
    (OUT / "icon-512.png").write_bytes(render(512, full_bleed=False))
    print("Iconen gemaakt in", OUT)
