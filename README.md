# UpscaleAI

A neural network that makes small, noisy X-ray images four times larger and cleaner. It runs entirely in the browser, so images never leave the device.

This is a research project, not a medical device. **Don't use it for diagnosis.** The network guesses detail that isn't in the input, so it can hide something real or draw something that was never there.

![The home page: a hand X-ray, half poor copy and half network output](docs/home.png)

## What it does

- Upscales PNG, JPEG, WebP and uncompressed DICOM images, one or many at a time
- Offers two networks: one fine-tuned on X-rays, and the general Real-ESRGAN network for comparison
- Compares before and after with a slider or side by side, with zoom, brightness, contrast and invert
- Maps what the network changed, and plots brightness along any row
- Has a lab where you add blur, noise and compression to an X-ray, then watch the network repair it
- Magnifies one spot in four versions at once: poor copy, both networks and the original
- Saves the result, or a labelled comparison for a report
- Has a test mode that shrinks your image, upscales it, and scores the result against the original
- Keeps results in your browser until you delete them. There is no account and no server.

![The lab: an original X-ray, a damaged copy, and the network's repair](docs/lab.png)

![A knee X-ray upscaled in the browser, with the viewing controls](docs/result.png)

## Results

Scores are averages over 43 patches from six public X-rays, enlarged four times. LPIPS measures visual error, so lower is better. For PSNR and SSIM, higher is better.

| Input | Method | LPIPS | PSNR (dB) | SSIM |
|---|---|---|---|---|
| Blurred, noisy and compressed | Plain resize | 0.671 | 31.17 | 0.737 |
| | General network | 0.373 | **33.09** | **0.803** |
| | X-ray network | **0.344** | 33.06 | 0.798 |
| Compressed only | Plain resize | 0.486 | **34.47** | **0.822** |
| | General network | **0.321** | 33.18 | 0.809 |
| | X-ray network | 0.326 | 34.25 | 0.817 |
| Clean, only shrunk | Plain resize | 0.330 | **37.42** | **0.879** |
| | General network | **0.283** | 34.05 | 0.837 |
| | X-ray network | 0.320 | 35.07 | 0.832 |

The X-ray network helps most on poor copies, where it roughly halves the visual error of plain resizing. On clean images, plain resizing scores better on PSNR and SSIM. The network also smooths away fine bone texture. Six X-rays is a small test, so treat these numbers as an indication, not proof.

## How it works

The network is an RRDBNet with 23 blocks and 16.7 million parameters, the [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) design fine-tuned on X-rays. It was converted from PyTorch to half-precision ONNX, which cut the file from 128 MB to 34 MB.

In the browser, a web worker runs it with ONNX Runtime on the graphics chip through WebGPU, or on the processor when WebGPU isn't available. Images are split into overlapping 160-pixel tiles, and the overlaps are discarded so the joins don't show. A 266 × 478 image takes about 5 seconds on an Apple M4.

The site is built with React, TypeScript and Vite.

## Run it

You need Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

`npm test` runs the unit tests, and `npm run build` makes the production site in `dist`.

## Reproduce the results

The scripts in `model/` need Python and the PyTorch weights. The general weights, `RealESRGAN_x4plus.pth`, come from the [Real-ESRGAN releases](https://github.com/xinntao/Real-ESRGAN/releases). The original PyTorch file for the X-ray network, `net_g_latest.pth`, is too large for this repository. Its converted version is `public/models/xray.onnx`.

```sh
cd model
pip install -r requirements.txt
python export_onnx.py net_g_latest.pth ../public/models/xray.onnx
python benchmark.py net_g_latest.pth RealESRGAN_x4plus.pth path/to/xrays
python make_figures.py net_g_latest.pth RealESRGAN_x4plus.pth path/to/xrays ../public
```

## Credits

Made by Dhruv Mistry. The network was fine-tuned as a team research project at KJ Somaiya Institute of Technology, Mumbai.

The general network is Real-ESRGAN by Xintao Wang and others, under the BSD 3-Clause licence. The example X-rays are by Mikael Häggström, M.D., released into the public domain (CC0) on Wikimedia Commons.
