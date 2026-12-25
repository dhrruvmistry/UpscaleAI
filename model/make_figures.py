"""Make the opening picture, the images in Figure 1 and the sample X-rays.

    python make_figures.py net_g_latest.pth RealESRGAN_x4plus.pth path/to/xrays ../public
"""
import sys
from pathlib import Path

from PIL import Image

from benchmark import device, poor_copy, upscale
from net import load

# Left, top, right and bottom of the part of each X-ray shown in Figure 1.
CROPS = {
    "hand": (60, 260, 1340, 1220),
    "knee": (0, 480, 1067, 1280),
    "foot": (0, 160, 1061, 956),
    "chest": (320, 300, 1600, 1260),
}
SAMPLES = ["hand", "knee", "foot", "ankle"]


def trim(image):
    """Cut the sides down to a multiple of four, so shrinking by four is exact."""
    return image.crop((0, 0, image.width // 4 * 4, image.height // 4 * 4))


xray, general, folder, target = sys.argv[1:]
folder, target = Path(folder), Path(target)
xray, general = load(xray).to(device), load(general).to(device)
(target / "figures").mkdir(parents=True, exist_ok=True)
(target / "samples").mkdir(parents=True, exist_ok=True)

for name, box in CROPS.items():
    original = trim(Image.open(folder / f"{name}.jpg").convert("RGB").crop(box))
    small = poor_copy(original)
    versions = {
        "input": small.resize(original.size, Image.BICUBIC),
        "xray": upscale(xray, small),
        "general": upscale(general, small),
        "original": original,
    }
    for version, image in versions.items():
        image.save(target / "figures" / f"{name}-{version}.webp", quality=84, method=6)

# The opening picture is the whole hand on its side, with the fingers pointing left.
hand = poor_copy(trim(Image.open(folder / "hand.jpg").convert("RGB")))
for version, image in {"input": hand.resize((hand.width * 4, hand.height * 4), Image.BICUBIC), "xray": upscale(xray, hand)}.items():
    image.rotate(90, expand=True).save(target / "figures" / f"hero-{version}.webp", quality=82, method=6)
    if version == "xray":
        image.resize((732, 1040), Image.LANCZOS).save(target / "figures" / "hand-tall.webp", quality=84, method=6)

for name in SAMPLES:
    original = trim(Image.open(folder / f"{name}.jpg").convert("RGB"))
    poor_copy(original).save(target / "samples" / f"{name}.png", optimize=True)
