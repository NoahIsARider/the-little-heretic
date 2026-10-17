"""色键抠图：纯洋红 / 纯绿背景转透明，并做去溢色。

用法:
  python tools/chroma.py art/chroma/hunter_chroma.png --out art/chars/hunter.png
"""
import argparse
import pathlib

from PIL import Image

# 支持洋红与绿幕两种
KEYS = {
    "magenta": (255, 0, 255),
    "green": (0, 255, 0),
}


def dist(c, k):
    return ((c[0] - k[0]) ** 2 + (c[1] - k[1]) ** 2 + (c[2] - k[2]) ** 2) ** 0.5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--out", required=True)
    ap.add_argument("--key", default="magenta", choices=list(KEYS))
    ap.add_argument("--tol", type=float, default=110.0, help="低于该距离视为背景")
    args = ap.parse_args()

    key = KEYS[args.key]
    im = Image.open(args.src).convert("RGB")
    w, h = im.size
    out = Image.new("RGBA", (w, h))
    src = im.load()
    dst = out.load()

    n_bg = 0
    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y]
            d = dist((r, g, b), key)
            if d < args.tol:
                dst[x, y] = (r, g, b, 0)
                n_bg += 1
            else:
                # 去溢色：把偏向键色的通道拉回来
                if args.key == "magenta":
                    if r > g and b > g:
                        m = (r + b) / 2 - g
                        if m > 0:
                            r = int(max(0, r - m * 0.85))
                            b = int(max(0, b - m * 0.85))
                else:
                    if g > r and g > b:
                        m = g - (r + b) / 2
                        if m > 0:
                            g = int(max(0, g - m * 0.85))
                dst[x, y] = (r, g, b, 255)

    bbox = out.getbbox()
    if bbox:
        out = out.crop(bbox)
    pathlib.Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    out.save(args.out)
    pct = n_bg / (w * h) * 100
    print(f"  {args.out}  {out.width}x{out.height}  背景占 {pct:.1f}%")


if __name__ == "__main__":
    main()
