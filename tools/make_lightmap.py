"""从白天背景里提取窗户/灯光的亮点，生成夜色用的灯光图层。

用法: python tools/make_lightmap.py
输出: art/lightmap.png（黑底白光，和背景同尺寸）
"""
import pathlib

from PIL import Image, ImageFilter

BG = pathlib.Path("art/village-bg-day.png")
OUT = pathlib.Path("art/lightmap.png")


def main():
    im = Image.open(BG).convert("RGB")
    W, H = im.size
    px = im.load()
    mask = Image.new("L", (W, H), 0)
    mp = mask.load()

    hits = 0
    for y in range(int(H * 0.26), int(H * 0.88)):
        for x in range(W):
            r, g, b = px[x, y]
            mx = max(r, g, b)
            # 暖色亮点：够亮、偏黄橙、不是天空的蓝
            if mx > 150 and r >= g - 6 and b < r - 25 and (r + g) > 2.1 * b:
                mp[x, y] = 255
                hits += 1

    mask = mask.filter(ImageFilter.GaussianBlur(9))
    light = Image.merge("RGB", (mask, mask, mask)).filter(ImageFilter.GaussianBlur(4))
    light.save(OUT)
    print(f"{OUT}  {W}x{H}  命中 {hits} 像素")


if __name__ == "__main__":
    main()
