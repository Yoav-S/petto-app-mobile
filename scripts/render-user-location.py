from PIL import Image, ImageDraw, ImageFilter

OUT = r"c:\apps\petto\client\assets\images"
# Figma user location: 50×50 halo #00474133, 20×20 dot #004741 with 2.5 #F6F7F9 border,
# shadow 0 6.25 12.5 #00000033.


def shadow(base, box, offset, blur, alpha):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    draw.ellipse((x0, y0 + offset, x1, y1 + offset), fill=(0, 0, 0, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(max(0.6, blur)))
    return Image.alpha_composite(base, layer)


def render(scale, filename):
    halo = 50 * scale
    # Room for the downward dot shadow outside the 50 circle.
    pad = round(14 * scale)
    size = round(halo + pad * 2)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cx = size / 2
    cy = size / 2

    halo_box = (cx - halo / 2, cy - halo / 2, cx + halo / 2, cy + halo / 2)
    draw = ImageDraw.Draw(img)
    draw.ellipse(halo_box, fill=(0, 71, 65, 0x33))

    dot = 20 * scale
    border = 2.5 * scale
    outer = dot + border * 2
    outer_box = (cx - outer / 2, cy - outer / 2, cx + outer / 2, cy + outer / 2)
    img = shadow(img, outer_box, 6.25 * scale, 12.5 * scale, 0x33)
    draw = ImageDraw.Draw(img)
    draw.ellipse(outer_box, fill=(246, 247, 249, 255))
    draw.ellipse(
        (cx - dot / 2, cy - dot / 2, cx + dot / 2, cy + dot / 2),
        fill=(0, 71, 65, 255),
    )

    path = f"{OUT}\\{filename}"
    img.save(path, "PNG")
    print(filename, size)


render(1, "user-location.png")
render(2, "user-location@2x.png")
render(3, "user-location@3x.png")
