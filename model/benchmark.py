"""Reproduce Table 1: compare both networks with plain resizing on a folder of X-rays.

    python benchmark.py net_g_latest.pth RealESRGAN_x4plus.pth path/to/xrays
"""
import io
import os
import sys
from pathlib import Path

import lpips
import numpy as np
import torch
from PIL import Image, ImageFilter
from skimage.metrics import peak_signal_noise_ratio, structural_similarity

from net import load

SIZE = 512
device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"


def tensor(image):
    return torch.from_numpy(np.asarray(image) / 255.0).float().permute(2, 0, 1)[None]


def upscale(model, image):
    with torch.no_grad():
        out = model(tensor(image).to(device))[0].clamp(0, 1)
    return Image.fromarray((out.permute(1, 2, 0).cpu().numpy() * 255).round().astype("uint8"))


def jpeg(image, quality):
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality)
    return Image.open(buffer).convert("RGB")


def shrink(image):
    return image.resize((image.width // 4, image.height // 4), Image.BICUBIC)


def poor_copy(image):
    small = np.asarray(shrink(image.filter(ImageFilter.GaussianBlur(2.5))).convert("L")).astype(float)
    small += np.random.default_rng(0).normal(0, 8, small.shape)
    return jpeg(Image.fromarray(small.clip(0, 255).astype("uint8")).convert("RGB"), 50)


def patches(folder):
    for path in sorted(Path(folder).glob("*.jpg")):
        image = Image.open(path).convert("RGB")
        for y in range(0, image.height - SIZE + 1, SIZE):
            for x in range(0, image.width - SIZE + 1, SIZE):
                patch = image.crop((x, y, x + SIZE, y + SIZE))
                if np.asarray(patch.convert("L")).std() >= 18:  # skip empty background
                    yield patch


def main(xray, general, folder):
    networks = {"X-ray network": load(xray).to(device), "General network": load(general).to(device)}
    # The weights inside the lpips package use an old format that PyTorch refuses by default.
    os.environ["TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD"] = "1"
    visual_error = lpips.LPIPS(net="alex", verbose=False)
    del os.environ["TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD"]
    originals = list(patches(folder))
    copies = {"Blurred, noisy and compressed": poor_copy, "Compressed only": lambda p: jpeg(shrink(p), 40), "Clean, only shrunk": shrink}
    for name, make in copies.items():
        print(f"\n{name} ({len(originals)} patches)")
        scores = {}
        for original in originals:
            small = make(original)
            results = {"Plain resize": small.resize(original.size, Image.BICUBIC)}
            results |= {n: upscale(m, small) for n, m in networks.items()}
            truth = np.asarray(original.convert("L"))
            for method, image in results.items():
                gray = np.asarray(image.convert("L"))
                with torch.no_grad():
                    error = visual_error(tensor(image) * 2 - 1, tensor(original) * 2 - 1).item()
                scores.setdefault(method, []).append((error, peak_signal_noise_ratio(truth, gray), structural_similarity(truth, gray)))
        for method, rows in scores.items():
            error, psnr, ssim = np.mean(rows, axis=0)
            print(f"  {method:16} LPIPS {error:.3f}  PSNR {psnr:.2f}  SSIM {ssim:.3f}")


if __name__ == "__main__":
    main(*sys.argv[1:])
