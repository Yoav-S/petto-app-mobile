import math
from PIL import Image, ImageDraw, ImageFilter

OUT = r"c:\apps\petto\client\assets\images"
FILL = (0, 71, 65, 255)  # #004741
DOT = (246, 247, 249, 255)  # #F6F7F9

# Soft outer glow room for CSS shadow 0 1.23 2.47 #00000033 (logical px).
SHADOW_PAD = 4
CURRENT_CONTENT = 48


def soft_circle(size, rgb, alpha, edge=1.25):
    """Filled circle with smooth coverage AA."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cx = (size - 1) / 2
    cy = (size - 1) / 2
    radius = size / 2 - 0.5
    r, g, b = rgb
    px = img.load()
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - cx, y - cy)
            if d <= radius - edge:
                a = alpha
            elif d >= radius + edge:
                a = 0
            else:
                t = (radius + edge - d) / (2 * edge)
                t = t * t * (3 - 2 * t)
                a = int(round(alpha * t))
            if a > 0:
                px[x, y] = (r, g, b, a)
    return img


def outer_only_shadow(size, offset_y, blur, alpha, pad):
    """
    CSS box-shadow for a translucent circle: soft shade outside the rim only.
    Without punching the interior, the shadow shows through the 0.1 fill and
    looks like a dried dark disk.
    """
    disk = soft_circle(size, (0, 0, 0), alpha, edge=1.0)
    canvas = Image.new("RGBA", (size + pad * 2, size + pad * 2), (0, 0, 0, 0))
    canvas.paste(disk, (pad, pad + round(offset_y)), disk)
    canvas = canvas.filter(ImageFilter.GaussianBlur(radius=max(0.9, blur * 0.7)))

    # Punch the solid circle interior so shadow stays on the outer falloff.
    mask = soft_circle(size, (0, 0, 0), 255, edge=0.6)
    punch = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    punch.paste(mask, (pad, pad), mask)
    # Where punch is opaque, clear shadow alpha.
    out = canvas.copy()
    cp = canvas.load()
    pp = punch.load()
    op = out.load()
    w, h = canvas.size
    for y in range(h):
        for x in range(w):
            if pp[x, y][3] > 200:
                r, g, b, a = cp[x, y]
                op[x, y] = (r, g, b, 0)
    return out


def draw_pin(draw, left, top, width, height, fill, hole):
    """Classic map pin inside the 24×24 slot: ~18×22 with a white center hole."""
    pin_w = width * 18 / 24
    pin_h = height * 22 / 24
    inset_x = left + (width - pin_w) / 2
    inset_y = top + (height - pin_h) / 2
    cx = inset_x + pin_w / 2
    head = pin_w
    head_box = (inset_x, inset_y, inset_x + pin_w - 1, inset_y + head - 1)
    tip = [
        (cx - pin_w * 0.42, inset_y + head * 0.72),
        (cx, inset_y + pin_h - 1),
        (cx + pin_w * 0.42, inset_y + head * 0.72),
    ]
    draw.polygon(tip, fill=fill)
    draw.ellipse(head_box, fill=fill)
    hole_size = width * 6 / 24
    hole_left = left + width * 9 / 24
    hole_top = top + height * 7 / 24
    draw.ellipse(
        (hole_left, hole_top, hole_left + hole_size, hole_top + hole_size),
        fill=hole,
    )


def render_current(scale, filename):
    """Current branch: clean 48 halo @ 0.1 + soft outer CSS shadow + 24 pin."""
    content = round(CURRENT_CONTENT * scale)
    pad = round(SHADOW_PAD * scale)
    # Slightly airier than raw CSS blur so the rim doesn't read as a dried crust.
    img = outer_only_shadow(content, 1.23 * scale, 3.2 * scale, 0x28, pad)
    halo = soft_circle(content, (0, 71, 65), int(round(255 * 0.1)), edge=1.6 * max(1.0, scale * 0.9))
    img.alpha_composite(halo, (pad, pad))
    draw = ImageDraw.Draw(img)
    pin = round(24 * scale)
    left = pad + (content - pin) // 2
    top = pad + (content - pin) // 2
    draw_pin(draw, left, top, pin, pin, FILL, DOT)
    path = f"{OUT}\\{filename}"
    img.save(path, "PNG")
    print(filename, content + pad * 2, "current")


def render_other(scale, filename):
    """Other branches: 24 green pin only, no halo."""
    size = round(24 * scale)
    over = 4
    big = Image.new("RGBA", (size * over, size * over), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    draw_pin(draw, 0, 0, size * over, size * over, FILL, DOT)
    img = big.resize((size, size), Image.Resampling.LANCZOS)
    path = f"{OUT}\\{filename}"
    img.save(path, "PNG")
    print(filename, size, "other")


for scale, suffix in ((1, ""), (2, "@2x"), (3, "@3x")):
    render_other(scale, f"branch-pin{suffix}.png")
    render_current(scale, f"branch-pin-selected{suffix}.png")
