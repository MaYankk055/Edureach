"""Generate PWA icons: brown notebook cover with a white name label and an ink-blue E."""
import sys
from PIL import Image, ImageDraw

KRAFT, LABEL, INK, RULE, MARGIN = "#7a4e24", "#ffffff", "#1f3a93", "#cfddf3", "#c9362e"

def icon(size: int, safe: float) -> Image.Image:
    s = size * 4  # supersample for smooth edges
    img = Image.new("RGB", (s, s), KRAFT)
    d = ImageDraw.Draw(img)
    pad = s * (1 - safe) / 2  # maskable icons keep content in the central safe zone
    w = s - 2 * pad
    x0, y0, x1, y1 = pad + w * 0.14, pad + w * 0.18, pad + w * 0.86, pad + w * 0.82
    d.rounded_rectangle((x0, y0, x1, y1), radius=w * 0.09, fill=LABEL, outline=INK, width=int(w * 0.03))
    lw = max(2, int(w * 0.012))
    for i in range(1, 5):
        y = y0 + (y1 - y0) * i / 5
        d.line((x0 + w * 0.05, y, x1 - w * 0.05, y), fill=RULE, width=lw)
    mx = x0 + w * 0.17
    d.line((mx, y0 + w * 0.03, mx, y1 - w * 0.03), fill=MARGIN, width=int(w * 0.018))
    # Letter E from rectangles
    ex, ey, eh, ew, st = x0 + w * 0.27, y0 + w * 0.13, (y1 - y0) - w * 0.26, w * 0.3, w * 0.085
    d.rectangle((ex, ey, ex + st, ey + eh), fill=INK)
    d.rectangle((ex, ey, ex + ew, ey + st), fill=INK)
    d.rectangle((ex, ey + eh / 2 - st / 2, ex + ew * 0.85, ey + eh / 2 + st / 2), fill=INK)
    d.rectangle((ex, ey + eh - st, ex + ew, ey + eh), fill=INK)
    return img.resize((size, size), Image.LANCZOS)

out = sys.argv[1]
icon(192, 1.0).save(f"{out}/icon-192.png", optimize=True)
icon(512, 1.0).save(f"{out}/icon-512.png", optimize=True)
icon(512, 0.8).save(f"{out}/maskable-512.png", optimize=True)
icon(180, 1.0).save(f"{out}/apple-touch-icon.png", optimize=True)
