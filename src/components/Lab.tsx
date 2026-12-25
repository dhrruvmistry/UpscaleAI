import { useEffect, useRef, useState } from "react";
import { damage, type Damage } from "../lib/damage";
import { context, makeCanvas, pixelsOf, resize } from "../lib/image";
import { psnr, ssim } from "../lib/metrics";
import { upscale, type Model } from "../lib/upscaler";
import { Choice } from "./Choice";
import { Picture } from "./Compare";

/** 544 pixels shrink to 136, which is exactly one tile for the network. */
const SIZE = 544;
const CROPS = [
  { id: "hand", name: "Hand", x: 330, y: 60 },
  { id: "knee", name: "Knee", x: 260, y: 100 },
  { id: "foot", name: "Foot", x: 250, y: 120 },
  { id: "chest", name: "Chest", x: 180, y: 120 },
];
const LEVELS: { id: string; name: string; damage: Damage }[] = [
  { id: "light", name: "Light", damage: { blur: 0.8, noise: 3, quality: 75 } },
  { id: "medium", name: "Medium", damage: { blur: 2.5, noise: 8, quality: 50 } },
  { id: "heavy", name: "Heavy", damage: { blur: 3.5, noise: 18, quality: 25 } },
];
const NETWORKS = [{ id: "xray", name: "X-ray" }, { id: "general", name: "General photo" }];

type Shot = { original: HTMLCanvasElement; small: HTMLCanvasElement; plain: HTMLCanvasElement };
type Fixed = { shot: Shot; model: Model; image: HTMLCanvasElement };

/** Spoil an X-ray yourself, then see how much the network gets back. */
export function Lab() {
  const [crop, setCrop] = useState(CROPS[0]);
  const [model, setModel] = useState<Model>("xray");
  const [amount, setAmount] = useState<Damage>(LEVELS[1].damage);
  const [shot, setShot] = useState<Shot>();
  const [fixed, setFixed] = useState<Fixed>();
  const [live, setLive] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const originals = useRef(new Map<string, HTMLCanvasElement>());

  useEffect(() => {
    let stale = false;
    (async () => {
      let original = originals.current.get(crop.id);
      if (!original) {
        const image = new Image();
        image.src = `/figures/${crop.id}-original.webp`;
        await image.decode();
        original = makeCanvas(SIZE, SIZE);
        context(original).drawImage(image, -crop.x, -crop.y);
        originals.current.set(crop.id, original);
      }
      const small = await damage(original, amount);
      if (!stale) setShot({ original, small, plain: resize(small, SIZE, SIZE) });
    })().catch(() => !stale && setError("The X-ray couldn't be loaded. Reload the page to try again."));
    return () => { stale = true; };
  }, [crop, amount]);

  // After the first repair, later changes are repaired as soon as the sliders rest.
  useEffect(() => {
    if (!live || !shot) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const result = await upscale(shot.small, model, (p) => {
          if (!stop.signal.aborted) setStatus(p.stage === "loading" && p.part ? `Downloading the network, ${Math.round(p.part * 100)}%` : "Repairing");
        }, stop.signal);
        if (stop.signal.aborted) return;
        if (result) setFixed({ shot, model, image: result.output });
        setStatus("");
      } catch (e) {
        if (stop.signal.aborted) return;
        setStatus("");
        setLive(false);
        setError(e instanceof Error ? e.message : "The repair stopped unexpectedly.");
      }
    }, 250);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [live, shot, model]);

  const ready = fixed && fixed.shot === shot && fixed.model === model;
  const level = LEVELS.find((l) => l.damage.blur === amount.blur && l.damage.noise === amount.noise && l.damage.quality === amount.quality)?.id ?? "";

  return (
    <div className="lab">
      <div className="lab-controls">
        <Choice label="X-ray" options={CROPS} value={crop.id} onChange={(id) => setCrop(CROPS.find((c) => c.id === id)!)} />
        <Choice label="Damage" options={LEVELS} value={level} onChange={(id) => setAmount(LEVELS.find((l) => l.id === id)!.damage)} />
        <Choice label="Network" options={NETWORKS} value={model} onChange={(id) => setModel(id as Model)} />
      </div>
      <div className="knobs">
        <Knob label="Blur" value={amount.blur} max={5} step={0.1} show={`${amount.blur.toFixed(1)} px`} onChange={(blur) => setAmount({ ...amount, blur })} />
        <Knob label="Noise" value={amount.noise} max={30} step={1} show={`${amount.noise} grey levels`} onChange={(noise) => setAmount({ ...amount, noise })} />
        <Knob label="Compression" value={100 - amount.quality} max={95} step={5} show={amount.quality === 100 ? "none" : `JPEG quality ${amount.quality}`} onChange={(v) => setAmount({ ...amount, quality: 100 - v })} />
      </div>
      <div className="panels">
        <Panel label="Original" image={shot?.original} note="What the repair is scored against" />
        <Panel label="Damaged" image={shot?.plain} truth={shot?.original} />
        <Panel label="Repaired" image={fixed?.image} truth={ready ? shot?.original : undefined} faded={!ready} note={status || (live ? "Repairing" : "")}>
          {!live && (
            <div className="start">
              <button className="button" disabled={!shot} onClick={() => { setError(""); setLive(true); }}>Repair it</button>
              <span>The first run downloads about 41 MB.</span>
            </div>
          )}
        </Panel>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function Panel({ label, image, truth, faded, note, children }: { label: string; image?: HTMLCanvasElement; truth?: HTMLCanvasElement; faded?: boolean; note?: string; children?: React.ReactNode }) {
  const [a, b] = image && truth ? [pixelsOf(truth), pixelsOf(image)] : [];
  return (
    <figure className="panel">
      <div className={faded ? "faded" : ""}>{image && <Picture image={image} alt={`${label} X-ray`} />}{children}</div>
      <figcaption><b>{label}</b><span role={note ? "status" : undefined}>{a && b ? `PSNR ${psnr(a, b).toFixed(1)} dB, SSIM ${ssim(a, b).toFixed(3)}` : note}</span></figcaption>
    </figure>
  );
}

function Knob({ label, value, max, step, show, onChange }: { label: string; value: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span>{label} <b>{show}</b></span>
      <input type="range" min={0} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
