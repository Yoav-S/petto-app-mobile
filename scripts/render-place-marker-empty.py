from PIL import Image, ImageDraw, ImageFilter

OUT = r"c:\apps\petto\client\assets\images"
FRAME = 44
RADIUS = 10
SHADOW_PAD = 10


def render(scale, filename):
    frame = round(FRAME * scale)
    radius = RADIUS * scale
    pad = round(SHADOW_PAD * scale)
    size = frame + pad * 2
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(shadow)
    left = pad + round(1 * scale)
    top = pad + round(3 * scale)
    draw.rounded_rectangle(
        (left, top, left + frame - 1, top + frame - 1),
        radius=radius,
        fill=(0, 0, 0, 0x1A),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(max(0.6, 5 * scale * 0.5)))
    img = Image.alpha_composite(img, shadow)

    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle(
        (pad, pad, pad + frame - 1, pad + frame - 1),
        radius=radius,
        fill=(250, 251, 252, 255),
    )
    path = f"{OUT}\\{filename}"
    img.save(path, "PNG")
    print(filename, size)


render(1, "place-marker-empty.png")
render(2, "place-marker-empty@2x.png")
render(3, "place-marker-empty@3x.png")
