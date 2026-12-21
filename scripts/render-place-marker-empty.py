from PIL import Image, ImageFilter

OUT = r"c:\apps\petto\client\assets\images"
PIN_SRC = r"c:\apps\petto\client\assets\images\place-marker-mask.png"
FRAME_W = 46
FRAME_H = 54
SHADOW_PAD = 10
SHADOW_OFFSET_X = 0
SHADOW_OFFSET_Y = 1
SHADOW_BLUR = 5


def pin_mask():
    src = Image.open(PIN_SRC).convert("RGBA")
    mask = Image.new("L", src.size)
    mask.putdata([pixel[3] for pixel in src.getdata()])
    return mask


def render(scale, filename):
    mask = pin_mask().resize((FRAME_W * scale, FRAME_H * scale), Image.Resampling.LANCZOS)
    pad = round(SHADOW_PAD * scale)
    width = FRAME_W * scale + pad * 2
    height = FRAME_H * scale + pad * 2
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    shadow_mask = Image.new("L", (width, height), 0)
    shadow_mask.paste(mask, (pad + round(SHADOW_OFFSET_X * scale), pad + round(SHADOW_OFFSET_Y * scale)))
    shadow_mask = shadow_mask.filter(ImageFilter.GaussianBlur(max(0.6, SHADOW_BLUR * scale * 0.5)))
    shadow_px = [(0, 0, 0, int(alpha * (0x1A / 255))) for alpha in shadow_mask.getdata()]
    shadow.putdata(shadow_px)
    img = Image.alpha_composite(img, shadow)

    fill = Image.new("RGBA", mask.size, (255, 255, 255, 255))
    fill.putalpha(mask)
    img.paste(fill, (pad, pad), fill)

    path = f"{OUT}\\{filename}"
    img.save(path, "PNG")
    print(filename, width, height)


render(1, "place-marker-empty.png")
render(2, "place-marker-empty@2x.png")
render(3, "place-marker-empty@3x.png")
