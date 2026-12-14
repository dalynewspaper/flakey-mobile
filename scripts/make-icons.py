#!/usr/bin/env python3
"""
Generates Flakey's app icon, Android adaptive icon layers, splash marks and
favicon from one mark: an Instrument Serif italic "f" with a lime full stop.

    python3 scripts/make-icons.py

Run it from the repo root after `npm install` (it reads the font from
node_modules). Needs Pillow. Writes to assets/images/.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "node_modules/@expo-google-fonts/instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic.ttf"
OUT = ROOT / "assets/images"

BLACK = (0, 0, 0, 255)
WHITE = (255, 255, 255, 255)
LIME = (212, 255, 58, 255)  # #D4FF3A, the app's accent
CLEAR = (0, 0, 0, 0)

SS = 4  # supersampling factor for smooth edges


def draw_mark(size: int, mark_height: float, ink, dot, background=CLEAR, dot_ring=None) -> Image.Image:
    """Draw "f." centred in a size x size canvas; mark_height is a fraction of the canvas."""
    big = size * SS

    # Render the f alone, slightly emboldened so its thin strokes survive at
    # small sizes, then measure its actual ink.
    probe = ImageFont.truetype(str(FONT), 1000)
    pl, pt, pr, pb = probe.getbbox("f")
    font_px = int(1000 * (mark_height * big) / (pb - pt))
    font = ImageFont.truetype(str(FONT), font_px)
    stroke = max(1, int(font_px * 0.012))
    glyph = Image.new("L", (font_px * 2, font_px * 2), 0)
    ImageDraw.Draw(glyph).text((font_px // 2, font_px // 4), "f", font=font, fill=255, stroke_width=stroke, stroke_fill=255)
    gl, gt, gr, gb = glyph.getbbox()
    glyph = glyph.crop((gl, gt, gr, gb))
    gw, gh = glyph.size

    # The full stop sits on the baseline just right of the stem's foot,
    # not after the hook at the top of the f.
    foot = glyph.crop((0, int(gh * 0.9), gw, gh)).getbbox()
    foot_right = foot[2] if foot else gw
    dot_d = gh * 0.15
    gap = gh * 0.13
    dot_left = foot_right + gap
    group_right = max(gw, dot_left + dot_d)

    # Centre the whole "f." group.
    ox = (big - group_right) / 2
    oy = (big - gh) / 2

    img = Image.new("RGBA", (big, big), background)
    ink_layer = Image.new("RGBA", glyph.size, ink)
    img.paste(ink_layer, (int(ox), int(oy)), glyph)

    d = ImageDraw.Draw(img)
    dot_box = [ox + dot_left, oy + gh - dot_d, ox + dot_left + dot_d, oy + gh]
    if dot_ring:
        ring = dot_d * 0.09
        d.ellipse([dot_box[0] - ring, dot_box[1] - ring, dot_box[2] + ring, dot_box[3] + ring], fill=dot_ring)
    d.ellipse(dot_box, fill=dot)

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    # iOS / store icon: opaque, square (the OS rounds the corners).
    icon = draw_mark(1024, 0.62, WHITE, LIME, background=BLACK)
    icon.convert("RGB").save(OUT / "icon.png")

    # Android adaptive icon: the mark must fit the central 66% safe zone.
    draw_mark(1024, 0.42, WHITE, LIME).save(OUT / "android-icon-foreground.png")
    Image.new("RGB", (1024, 1024), BLACK[:3]).save(OUT / "android-icon-background.png")
    # Themed (monochrome) icon: Android tints it, so one solid colour.
    draw_mark(1024, 0.42, WHITE, WHITE).save(OUT / "android-icon-monochrome.png")

    # Splash marks on transparent backgrounds: black ink for light mode,
    # white for dark. On white the lime dot gets a fine black ring to hold its edge.
    draw_mark(1024, 0.8, BLACK, LIME, dot_ring=BLACK).save(OUT / "splash-icon.png")
    draw_mark(1024, 0.8, WHITE, LIME).save(OUT / "splash-icon-dark.png")

    # Web favicon.
    icon.resize((48, 48), Image.LANCZOS).save(OUT / "favicon.png")

    print("Wrote icon, Android layers, splash marks and favicon to", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
