import { Figure } from "./components/Figure";
import { Hero } from "./components/Hero";
import { Lab } from "./components/Lab";
import { Method } from "./components/Method";
import { Results } from "./components/Results";
import { Workbench } from "./components/Workbench";

const REPO = "https://github.com/dhrruvmistry/UpscaleAI";

export function App() {
  return (
    <>
      <header className="masthead wrap">
        <a className="name" href="#top"><img src="/icon.svg" alt="" width="28" height="28" />UpscaleAI</a>
        <nav aria-label="Sections">
          <a href="#closer">Look closer</a><a href="#lab">Lab</a><a href="#try">Upscale</a><a href="#results">Results</a><a href="#method">Method</a><a href={REPO}>Code</a>
        </nav>
      </header>

      <main>
        <Hero />

        <section id="closer" className="wrap">
          <div className="intro">
            <h2>Look closer</h2>
            <p>From a distance both networks look close to the original. Up close you can see what they recover, and what they lose.</p>
          </div>
          <Figure />
        </section>

        <section id="lab" className="dark">
          <div className="wrap">
            <div className="intro">
              <h2>Damage an <span className="nb">X-ray,</span> then repair it</h2>
              <p>Add blur, noise and compression yourself. The network sees only the damaged copy, a quarter of the original size, and has to rebuild the rest.</p>
            </div>
            <Lab />
          </div>
        </section>

        <section id="try" className="wrap">
          <div className="intro">
            <h2>Upscale your own image</h2>
            <p>The first run downloads about 41 MB, which your browser then keeps. A small X-ray takes a few seconds on a recent laptop, and longer on a phone or an older computer.</p>
          </div>
          <Workbench />
        </section>

        <section id="results" className="tint">
          <div className="wrap split">
            <div className="prose">
              <h2>Results</h2>
              <p>
                We made poor copies of public X-rays and measured how close each method came to the original. On copies that were blurred, noisy and
                compressed, the X-ray network roughly halved the visual error of plain resizing.
              </p>
              <p>
                On images that were only shrunk, plain resizing wins on pixel accuracy and structure. Those scores reward matching each pixel, and
                networks like this one trade some of that for sharper edges. If your image is already clean, you may not need the network at all.
              </p>
              <p>Six X-rays is a small test. Treat these numbers as an indication, not proof.</p>
            </div>
            <Results />
          </div>
        </section>

        <section id="method" className="wrap">
          <div className="intro">
            <h2>How it works</h2>
            <p>
              The network uses the <a href="https://github.com/xinntao/Real-ESRGAN">Real-ESRGAN</a> design and was fine-tuned on X-rays. It learned by
              recovering high-resolution X-rays from copies that were blurred, shrunk, made noisy and compressed, while a second network tried to
              tell its output from real films.
            </p>
          </div>
          <Method />
          <h3>Training</h3>
          <dl className="facts-list">
            <div><dt>Data</dt><dd>Chest and bone X-rays covering 26 body parts</dd></div>
            <div><dt>Image size</dt><dd>About 1024 × 1024 to 3000 × 3000 pixels</dd></div>
            <div><dt>Split</dt><dd>80% training, 20% validation</dd></div>
            <div><dt>Optimiser</dt><dd>Adam, learning rate 0.0001</dd></div>
            <div><dt>Losses</dt><dd>Pixel (L1), perceptual (VGG19) and adversarial</dd></div>
            <div><dt>Second network</dt><dd>U-Net with spectral normalisation</dd></div>
          </dl>
          <div className="columns">
            <div>
              <h3>Small enough for a browser</h3>
              <p>
                The trained weights were converted to ONNX and stored in half precision, which cut the file from 128 MB to 34 MB. On a test X-ray, the
                browser&apos;s output differed from the original network&apos;s by half a grey level out of 255 on average.
              </p>
            </div>
            <div>
              <h3>Your computer does the work</h3>
              <p>
                Your graphics chip runs the network through WebGPU. If that isn&apos;t available, your processor does it more slowly. No image is
                ever sent to a server.
              </p>
            </div>
          </div>
        </section>

        <section id="limits" className="dark">
          <div className="wrap split">
            <div className="prose">
              <h2>Don&apos;t use this for diagnosis</h2>
              <p>
                The network guesses detail that isn&apos;t in the input. It can smooth away something real, such as fine bone texture or a hairline
                fracture, or draw something that was never there.
              </p>
              <p>Here the original film shows a fine mesh inside the bone. The network&apos;s version is clean and sharp, but the mesh is gone.</p>
            </div>
            <div className="pair loss">
              <figure><div role="img" aria-label="Finger bone in the original film, with a fine mesh inside" className="crop original" /><figcaption><b>Original film</b></figcaption></figure>
              <figure><div role="img" aria-label="The same bone from the X-ray network, smooth inside" className="crop xray" /><figcaption><b>X-ray network</b></figcaption></figure>
            </div>
          </div>
        </section>
      </main>

      <footer className="wrap">
        <p>
          The example X-rays were released into the public domain (CC0) on Wikimedia Commons by Mikael Häggström, M.D. The general network is
          Real-ESRGAN by Xintao Wang and others.
        </p>
        <p><a href={REPO}>Source code on GitHub</a></p>
      </footer>
    </>
  );
}
