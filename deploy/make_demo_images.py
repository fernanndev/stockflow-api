"""Draws the illustrations of the public demo (one per product, and the store logo).

    pip install pillow
    python deploy/make_demo_images.py

Only needed to CHANGE the pictures: the result is saved in app/demo_images/ and committed,
and the demo seed (app/seed_demo.py) just copies those files. They are simple flat drawings
on purpose, so nobody mistakes them for real product photos.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / "app" / "demo_images"
SIZE = 600
SCALE = 3  # drawn 3x bigger and shrunk at the end: smooth edges
S = SIZE * SCALE

FONT_FILES = [
    "C:/Windows/Fonts/arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def font(size: int) -> ImageFont.ImageFont:
    for path in FONT_FILES:
        try:
            return ImageFont.truetype(path, size * SCALE)
        except OSError:
            continue

    return ImageFont.load_default(size * SCALE)


def pts(points):
    return [(x * SCALE, y * SCALE) for x, y in points]


def box(x0, y0, x1, y1):
    return (x0 * SCALE, y0 * SCALE, x1 * SCALE, y1 * SCALE)


class Canvas:
    def __init__(self, background: str) -> None:
        self.image = Image.new("RGB", (S, S), background)
        self.draw = ImageDraw.Draw(self.image)

    def shadow(self, x0, y0, x1, y1) -> None:
        """A soft shadow on the floor, under the object."""
        layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        ImageDraw.Draw(layer).ellipse(box(x0, y0, x1, y1), fill=(15, 23, 42, 60))
        layer = layer.filter(ImageFilter.GaussianBlur(14 * SCALE))
        self.image.paste(layer, (0, 0), layer)
        self.draw = ImageDraw.Draw(self.image)

    def text(self, center, label, size, fill) -> None:
        self.draw.text(
            (center[0] * SCALE, center[1] * SCALE), label, font=font(size), fill=fill, anchor="mm"
        )

    def save(self, name: str) -> None:
        OUT.mkdir(parents=True, exist_ok=True)
        self.image.resize((SIZE, SIZE), Image.LANCZOS).save(OUT / name, optimize=True)


def tshirt() -> None:
    c = Canvas("#ccfbf1")
    c.shadow(130, 450, 470, 505)
    d = c.draw
    body = "#0f766e"
    d.polygon(pts([(205, 150), (395, 150), (400, 470), (200, 470)]), fill=body)
    d.polygon(pts([(205, 150), (120, 205), (150, 290), (205, 258)]), fill="#115e59")
    d.polygon(pts([(395, 150), (480, 205), (450, 290), (395, 258)]), fill="#115e59")
    d.ellipse(box(258, 118, 342, 186), fill="#ccfbf1")
    d.arc(box(258, 118, 342, 186), 0, 180, fill="#5eead4", width=8 * SCALE)
    d.rectangle(box(200, 400, 400, 412), fill="#5eead4")
    c.text((300, 310), "DRY FIT", 34, "#ccfbf1")
    c.save("camiseta.png")


def leggings() -> None:
    c = Canvas("#fce7f3")
    c.shadow(150, 470, 450, 520)
    d = c.draw
    d.polygon(
        pts([(205, 135), (395, 135), (410, 480), (322, 480), (300, 280), (278, 480), (190, 480)]),
        fill="#1f2937",
    )
    d.rectangle(box(205, 135, 395, 178), fill="#be185d")
    d.line(pts([(236, 200), (222, 470)]), fill="#ec4899", width=6 * SCALE)
    d.line(pts([(364, 200), (378, 470)]), fill="#ec4899", width=6 * SCALE)
    c.save("legging.png")


def tub(name: str, background: str, body: str, lid: str, label: str, accent: str, words: list) -> None:
    c = Canvas(background)
    c.shadow(140, 470, 460, 530)
    d = c.draw
    d.rounded_rectangle(box(180, 175, 420, 495), radius=36 * SCALE, fill=body)
    d.rounded_rectangle(box(168, 120, 432, 190), radius=22 * SCALE, fill=lid)
    d.rectangle(box(168, 168, 432, 182), fill=accent)
    d.rounded_rectangle(box(205, 255, 395, 420), radius=18 * SCALE, fill=label)
    for index, (word, size) in enumerate(words):
        c.text((300, 300 + index * 52), word, size, body)
    c.save(name)


def jar(name: str, background: str, body: str, lid: str, label: str, words: list) -> None:
    c = Canvas(background)
    c.shadow(170, 450, 430, 505)
    d = c.draw
    d.rounded_rectangle(box(195, 200, 405, 470), radius=30 * SCALE, fill=body)
    d.rounded_rectangle(box(185, 140, 415, 215), radius=18 * SCALE, fill=lid)
    d.rounded_rectangle(box(215, 275, 385, 410), radius=14 * SCALE, fill=label)
    for index, (word, size) in enumerate(words):
        c.text((300, 315 + index * 48), word, size, body)
    c.save(name)


def sneaker() -> None:
    c = Canvas("#dbeafe")
    c.shadow(90, 440, 520, 500)
    d = c.draw
    d.polygon(
        pts([(105, 410), (118, 285), (190, 262), (258, 325), (350, 345), (470, 372), (505, 410)]),
        fill="#2563eb",
    )
    d.polygon(pts([(118, 285), (190, 262), (214, 300), (150, 330)]), fill="#1d4ed8")
    d.polygon(pts([(258, 325), (350, 345), (420, 365), (330, 372)]), fill="#60a5fa")
    for x in (240, 280, 320):
        d.line(pts([(x, 322 + (x - 240) * 0.28), (x - 34, 356 + (x - 240) * 0.2)]), fill="#eff6ff", width=7 * SCALE)
    d.rounded_rectangle(box(92, 402, 516, 446), radius=22 * SCALE, fill="#f8fafc")
    d.rounded_rectangle(box(92, 430, 516, 446), radius=8 * SCALE, fill="#94a3b8")
    c.save("tenis.png")


def bottle() -> None:
    c = Canvas("#d1fae5")
    c.shadow(200, 470, 400, 520)
    d = c.draw
    d.rounded_rectangle(box(232, 150, 368, 495), radius=34 * SCALE, fill="#0d9488")
    d.rounded_rectangle(box(250, 82, 350, 158), radius=14 * SCALE, fill="#1f2937")
    d.rectangle(box(232, 230, 368, 250), fill="#99f6e4")
    d.rectangle(box(232, 400, 368, 420), fill="#99f6e4")
    d.rounded_rectangle(box(256, 160, 276, 480), radius=8 * SCALE, fill="#14b8a6")
    c.text((300, 330), "1L", 44, "#ccfbf1")
    c.save("garrafa.png")


def cap() -> None:
    c = Canvas("#fee2e2")
    c.shadow(130, 430, 500, 490)
    d = c.draw
    d.pieslice(box(165, 175, 435, 455), 180, 360, fill="#dc2626")
    d.rectangle(box(165, 315, 435, 330), fill="#b91c1c")
    d.ellipse(box(285, 168, 315, 198), fill="#991b1b")
    d.pieslice(box(255, 175, 345, 455), 180, 360, fill="#ef4444")
    # the brim: the lower half of an ellipse whose middle is the base of the dome (y = 315)
    d.chord(box(185, 255, 545, 375), 0, 180, fill="#991b1b")
    c.text((300, 300), "SPORT", 30, "#fee2e2")
    c.save("bone.png")


def logo() -> None:
    c = Canvas("#0f766e")
    d = c.draw
    d.rounded_rectangle(box(60, 60, 540, 540), radius=110 * SCALE, fill="#0f766e")
    d.rounded_rectangle(box(130, 170, 470, 215), radius=22 * SCALE, fill="#5eead4")
    d.rounded_rectangle(box(130, 275, 410, 320), radius=22 * SCALE, fill="#ffffff")
    d.rounded_rectangle(box(130, 380, 340, 425), radius=22 * SCALE, fill="#5eead4")
    c.save("logo.png")


if __name__ == "__main__":
    tshirt()
    leggings()
    tub("whey.png", "#e0e7ff", "#1e3a8a", "#92400e", "#e0e7ff", "#f59e0b", [("WHEY", 46), ("900g", 38)])
    jar("creatina.png", "#fef3c7", "#b45309", "#1f2937", "#fef3c7", [("CREATINA", 28), ("300g", 34)])
    jar("amendoim.png", "#ffedd5", "#9a3412", "#fdba74", "#ffedd5", [("PASTA DE", 24), ("AMENDOIM", 26)])
    sneaker()
    bottle()
    cap()
    logo()
    print("Images saved in", OUT)
