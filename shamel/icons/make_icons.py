"""يرسم أيقونات التطبيق (192 / 512 / maskable / apple-touch) بنفس ألوان الواجهة."""
import os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
BOLT = [(36, 8), (18, 36), (30, 36), (26, 56), (46, 26), (34, 26)]
BG = (7, 11, 22)
AMBER = (255, 183, 3)
AMBER2 = (255, 214, 102)


def make(size, maskable=False):
    S = size * 4
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, S, S], fill=BG)
        scale = S / 64 * 0.72
        off = S * 0.14
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 14 / 64), fill=BG)
        scale = S / 64
        off = 0
    grid = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = S / 8
    for i in range(1, 8):
        gd.line([(i * step, 0), (i * step, S)], fill=(255, 255, 255, 10), width=max(1, S // 256))
        gd.line([(0, i * step), (S, i * step)], fill=(255, 255, 255, 10), width=max(1, S // 256))
    mask = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(mask)
    if maskable:
        md.rectangle([off, off, S - off, S - off], fill=255)
    else:
        md.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 14 / 64), fill=255)
    img.paste(Image.alpha_composite(img, grid), (0, 0), mask)

    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    pts = [(off + x * scale, off + y * scale) for x, y in BOLT]
    ImageDraw.Draw(glow).polygon(pts, fill=(255, 183, 3, 150))
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.05))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    d.polygon(pts, fill=AMBER)
    d.line(pts + [pts[0]], fill=AMBER2, width=max(1, int(S * 0.012)))
    return img.resize((size, size), Image.LANCZOS)


def main():
    for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, False),
                             ('icon-maskable-512.png', 512, True), ('apple-touch-icon.png', 180, False)]:
        im = make(size, mask)
        path = os.path.join(HERE, name)
        if name == 'apple-touch-icon.png':
            flat = Image.new('RGB', (size, size), BG)
            flat.paste(im, (0, 0), im)
            flat.save(path, optimize=True)
        else:
            im.save(path, optimize=True)
        print('wrote', path)


if __name__ == '__main__':
    main()
