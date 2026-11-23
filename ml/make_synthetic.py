"""Make a fake dataset so the whole pipeline can be tested before real photos exist.

Each "note" is a coloured rectangle with the value written on it. The model it
trains is useless on real money; it only proves train -> export -> app works.
Never ship it. Usage: python make_synthetic.py && python prepare.py --init && python prepare.py
"""
import random

from PIL import Image, ImageDraw

from common import LABELS, RAW

COLOURS = {"n5": (140, 90, 160), "n10": (200, 90, 60), "n20": (80, 150, 90), "n50": (70, 110, 170),
           "n100": (120, 140, 180), "n200": (90, 160, 80), "n500": (110, 120, 150), "n1000": (170, 120, 70)}


def main(notes_per_class=6, shots=4):
    rnd = random.Random(0)
    for label in LABELS:
        d = RAW / label
        d.mkdir(parents=True, exist_ok=True)
        for k in range(notes_per_class):
            for s in range(shots):
                bg = tuple(rnd.randint(20, 235) for _ in range(3))
                im = Image.new("RGB", (320, 320), bg)
                if label != "no_note":
                    dr = ImageDraw.Draw(im)
                    c = tuple(max(0, min(255, v + rnd.randint(-25, 25))) for v in COLOURS[label])
                    dr.rectangle([30, 90, 290, 230], fill=c, outline=(0, 0, 0), width=3)
                    dr.text((60, 140), label[1:], fill=(255, 255, 255))
                im = im.rotate(rnd.choice([0, 90, 180, 270]) + rnd.uniform(-15, 15))
                im.save(d / f"{label}_{k:03d}_{s}.jpg", quality=85)
    print(f"Synthetic photos written to {RAW}")


if __name__ == "__main__":
    main()
