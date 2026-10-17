"""把 Codex 生成的角色图处理成游戏可用的透明底帧。

用法:
  python tools/prep_sheet.py assets/gen/witch-walk.png --frames 4 --prefix walk
  python tools/prep_sheet.py assets/gen/witch-idle.png --frames 1 --prefix idle

做三件事:
  1. 近白背景转透明（带 1px 羽化，避免白边）
  2. 自动切分帧：优先按“整列全空”切，切不出就等分
  3. 每帧裁到内容、按脚底对齐、居中放进统一画布，输出 assets/<prefix>-N.png
"""
import argparse
import pathlib
import sys

from PIL import Image, ImageChops

WHITE_CUT = 244          # 高于这个亮度视为背景
FEATHER = 2              # 边缘羽化像素


def to_alpha(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = min(r, g, b)
            if m >= WHITE_CUT:
                px[x, y] = (r, g, b, 0)
            elif m >= WHITE_CUT - 14:
                # 半透明羽化，压掉白边
                k = (WHITE_CUT - m) / 14
                px[x, y] = (r, g, b, int(a * k))
    return im


def columns_empty(im: Image.Image):
    a = im.getchannel("A")
    w, h = im.size
    data = a.tobytes()
    empty = []
    for x in range(w):
        col = data[x::w]
        empty.append(max(col) < 8)
    return empty


def segments(im: Image.Image, frames: int):
    empty = columns_empty(im)
    w = len(empty)
    # 找连续的非空区间
    runs = []
    start = None
    for x in range(w):
        if not empty[x] and start is None:
            start = x
        elif empty[x] and start is not None:
            runs.append((start, x))
            start = None
    if start is not None:
        runs.append((start, w))
    # 合并被小空隙切碎的块
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] < im.width * 0.02:
            merged[-1] = (merged[-1][0], r[1])
        else:
            merged.append(list(r))
    merged = [tuple(m) for m in merged]

    if len(merged) == frames:
        return merged, "按空白列切分"
    if len(merged) > frames:
        # 取最宽的 frames 个
        merged.sort(key=lambda r: r[1] - r[0], reverse=True)
        merged = sorted(merged[:frames])
        return merged, f"切出 {len(merged)} 个主要区域（原 {len(runs)} 段）"
    # 兜底：等分
    step = w / frames
    return [(int(i * step), int((i + 1) * step)) for i in range(frames)], "等分兜底"


def bbox(im: Image.Image):
    return im.getchannel("A").getbbox()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--frames", type=int, default=4)
    ap.add_argument("--prefix", default="walk")
    ap.add_argument("--out", default="assets")
    args = ap.parse_args()

    src = Image.open(args.src)
    print(f"源图: {src.size[0]}x{src.size[1]}")
    im = to_alpha(src)

    segs, how = segments(im, args.frames)
    print(f"切分: {how} -> {len(segs)} 段")

    crops = []
    for x0, x1 in segs:
        part = im.crop((x0, 0, x1, im.height))
        bb = bbox(part)
        if not bb:
            print("  空帧，跳过")
            continue
        crops.append(part.crop(bb))
    if not crops:
        sys.exit("没有可用内容")

    cw = max(c.width for c in crops)
    ch = max(c.height for c in crops)
    pad = 6
    out_dir = pathlib.Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    for i, c in enumerate(crops):
        canvas = Image.new("RGBA", (cw + pad * 2, ch + pad * 2), (0, 0, 0, 0))
        ox = (canvas.width - c.width) // 2
        oy = canvas.height - pad - c.height       # 脚底对齐
        canvas.paste(c, (ox, oy), c)
        path = out_dir / f"{args.prefix}-{i}.png"
        canvas.save(path)
        print(f"  {path}  {canvas.width}x{canvas.height}")

    # 预览条
    strip = Image.new("RGBA", (cw * len(crops) + pad * 2 * len(crops), ch + pad * 2), (18, 14, 30, 255))
    for i, c in enumerate(crops):
        strip.paste(c, (i * (cw + pad * 2) + (cw - c.width) // 2, ch - c.height + pad), c)
    prev = out_dir / f"{args.prefix}-preview.png"
    strip.save(prev)
    print(f"预览: {prev}")


if __name__ == "__main__":
    main()
