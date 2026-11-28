"""Generate the Catz app icon, tray icons, and Windows/macOS icon sets."""

from pathlib import Path
import math

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
ICONS = ROOT / "src-tauri" / "icons"
ASSETS.mkdir(exist_ok=True)
ICONS.mkdir(parents=True, exist_ok=True)

S = 1024
SS = 2  # supersampling


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def gradient(size, top, bottom):
    img = Image.new("RGB", (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        img.putpixel(
            (0, y),
            tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)),
        )
    return img.resize((size, size))


def cat_head(draw, cx, cy, scale, fur, eye, whisker, holes=False):
    """Draw a front-facing cat head silhouette centered at cx/cy."""
    w = 560 * scale
    h = 520 * scale
    left = cx - w / 2
    right = cx + w / 2
    top = cy - h / 2
    bottom = cy + h / 2

    # ears
    ear_l = [
        (left + 28 * scale, top + 170 * scale),
        (left + 92 * scale, top - 58 * scale),
        (left + 250 * scale, top + 88 * scale),
    ]
    ear_r = [
        (right - 28 * scale, top + 170 * scale),
        (right - 92 * scale, top - 58 * scale),
        (right - 250 * scale, top + 88 * scale),
    ]
    draw.polygon(ear_l, fill=fur)
    draw.polygon(ear_r, fill=fur)
    draw.ellipse((left + 14 * scale, top + 120 * scale, right - 14 * scale, bottom), fill=fur)

    # inner ear
    inner = "#8f5f4c"
    draw.polygon(
        [
            (left + 78 * scale, top + 150 * scale),
            (left + 110 * scale, top + 18 * scale),
            (left + 205 * scale, top + 105 * scale),
        ],
        fill=inner,
    )
    draw.polygon(
        [
            (right - 78 * scale, top + 150 * scale),
            (right - 110 * scale, top + 18 * scale),
            (right - 205 * scale, top + 105 * scale),
        ],
        fill=inner,
    )

    # eyes (almond-ish ovals)
    eye_y = cy - 8 * scale
    for sx in (-1, 1):
        ex = cx + sx * 118 * scale
        draw.ellipse(
            (
                ex - 74 * scale,
                eye_y - 58 * scale,
                ex + 74 * scale,
                eye_y + 58 * scale,
            ),
            fill=eye,
        )
        # pupil
        draw.ellipse(
            (
                ex - 19 * scale,
                eye_y - 52 * scale,
                ex + 19 * scale,
                eye_y + 52 * scale,
            ),
            fill="#151518" if not holes else (0, 0, 0, 0),
        )
        # catchlight
        draw.ellipse(
            (
                ex - 12 * scale,
                eye_y - 30 * scale,
                ex + 4 * scale,
                eye_y - 8 * scale,
            ),
            fill=(255, 255, 255, 215),
        )

    # nose
    nose_y = cy + 94 * scale
    draw.polygon(
        [
            (cx - 22 * scale, nose_y - 8 * scale),
            (cx + 22 * scale, nose_y - 8 * scale),
            (cx, nose_y + 17 * scale),
        ],
        fill="#c47f6d",
    )
    # mouth
    draw.line(
        [(cx, nose_y + 16 * scale), (cx - 34 * scale, nose_y + 44 * scale)],
        fill=whisker,
        width=max(2, round(6 * scale)),
    )
    draw.line(
        [(cx, nose_y + 16 * scale), (cx + 34 * scale, nose_y + 44 * scale)],
        fill=whisker,
        width=max(2, round(6 * scale)),
    )

    # whiskers
    for sx, base in ((-1, left + 55 * scale), (1, right - 55 * scale)):
        for i, dy in enumerate((-20, 12, 44)):
            y0 = nose_y - 8 * scale + dy * scale
            x0 = cx + sx * 58 * scale
            x1 = cx + sx * (248 + i * 12) * scale
            draw.line(
                [(x0, y0), (x1, y0 + (i - 1) * 12 * scale)],
                fill=whisker,
                width=max(1, round(5 * scale)),
            )


def make_master():
    img = Image.new("RGBA", (S * SS, S * SS), (0, 0, 0, 0))
    bg = gradient(S * SS, (238, 243, 231), (203, 216, 194)).convert("RGBA")
    mask = rounded_mask(S * SS, 220 * SS)
    img.paste(bg, (0, 0), mask)

    d = ImageDraw.Draw(img)
    # soft halo
    halo = Image.new("RGBA", img.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.ellipse(
        (128 * SS, 170 * SS, 896 * SS, 938 * SS),
        fill=(255, 251, 241, 135),
    )
    halo = halo.filter(ImageFilter.GaussianBlur(40 * SS))
    img.alpha_composite(halo)

    cat_head(
        d,
        512 * SS,
        500 * SS,
        1.05 * SS,
        "#19171b",
        "#e5f672",
        "#b4aead",
    )

    # a tiny keyboard at the bottom grounds the icon
    kb = (218 * SS, 812 * SS, 806 * SS, 944 * SS)
    d.rounded_rectangle(kb, radius=36 * SS, fill="#2b292d")
    inner = (234 * SS, 828 * SS, 790 * SS, 928 * SS)
    d.rounded_rectangle(inner, radius=24 * SS, fill="#faf8f1")
    key_w = (inner[2] - inner[0] - 24 * SS) / 9
    for i in range(9):
        x = inner[0] + 12 * SS + i * key_w
        d.rounded_rectangle(
            (
                x + 2 * SS,
                inner[1] + 14 * SS,
                x + key_w - 6 * SS,
                inner[3] - 14 * SS,
            ),
            radius=8 * SS,
            fill="#e7dfd2",
        )
    d.rounded_rectangle(
        (inner[0] + 12 * SS, inner[1] + 14 * SS, inner[0] + 12 * SS + key_w - 6 * SS, inner[3] - 14 * SS),
        radius=8 * SS,
        fill="#d79754",
    )

    img = img.resize((S, S), Image.Resampling.LANCZOS)
    img.save(ASSETS / "icon-master.png")
    img.save(ICONS / "icon.png")


def make_tray():
    # Windows: warm circular badge with the cat head.
    size = 128
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((2, 2, size - 2, size - 2), fill=(246, 239, 226, 255))
    d.ellipse((2, 2, size - 2, size - 2), outline=(112, 141, 109, 255), width=4)
    cat_head(
        d,
        size / 2,
        size * 0.53,
        size / 580,
        "#242126",
        "#dce976",
        "#7c7168",
    )
    img.resize((32, 32), Image.Resampling.LANCZOS).save(ASSETS / "tray-win.png")

    # macOS: template image; only alpha matters.
    size = 128
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Cat head with transparent eye holes.
    cat_head(
        d,
        size / 2,
        size * 0.54,
        size / 560,
        (0, 0, 0, 255),
        (0, 0, 0, 0),
        (0, 0, 0, 255),
        holes=True,
    )
    # Whiskers read as noise at 22px; clear them and keep the silhouette.
    img.resize((44, 44), Image.Resampling.LANCZOS).save(ASSETS / "tray-mac.png")


make_master()
make_tray()
print("wrote", ASSETS / "icon-master.png")
print("wrote", ASSETS / "tray-win.png")
print("wrote", ASSETS / "tray-mac.png")
