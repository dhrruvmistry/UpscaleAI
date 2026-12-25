import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { changeMap, FULL, sheet } from "../lib/analysis";
import { forget, forgetAll, loadSaved, save } from "../lib/history";
import { applyLook, download, lookFilter, PLAIN, pixelsOf, prepare, readImage, resize, toBlob, type Look } from "../lib/image";
import { psnr, ssim } from "../lib/metrics";
import { upscale, type Model } from "../lib/upscaler";
import { Compare, Picture } from "./Compare";
import { Choice } from "./Choice";
import { Profile } from "./Profile";

type Item = {
  id: string;
  name: string;
  model: Model;
  status: "waiting" | "loading" | "working" | "done" | "failed";
  source?: Blob;
  test: boolean;
  part: number;
  note?: string;
  error?: string;
  ms?: number;
  device?: "gpu" | "cpu";
  input?: HTMLCanvasElement;
  output?: HTMLCanvasElement;
  original?: HTMLCanvasElement;
};

const NETWORKS: { id: Model; name: string }[] = [{ id: "xray", name: "X-ray" }, { id: "general", name: "General photo" }];
const ZOOMS = [{ id: "0", name: "Fit" }, { id: "0.5", name: "50%" }, { id: "1", name: "100%" }];
const SAMPLES = ["hand", "knee", "foot", "ankle"];

export function Workbench() {
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<string>();
  const [model, setModel] = useState<Model>("xray");
  const [test, setTest] = useState(false);
  const [over, setOver] = useState(false);
  const busy = useRef(false);
  const running = useRef<AbortController>(null);
  const deleted = useRef(new Set<string>());
  const [problem, setProblem] = useState("");
  const settings = useRef({ model, test });
  useEffect(() => { settings.current = { model, test }; }, [model, test]);

  const change = useCallback((id: string, next: Partial<Item>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...next } : i))), []);

  const add = useCallback((files: { name: string; blob: Blob }[]) => {
    if (!files.length) return;
    const fresh = files.map(({ name, blob }): Item => ({ id: crypto.randomUUID(), name, source: blob, ...settings.current, status: "waiting", part: 0 }));
    setItems((all) => [...fresh, ...all]);
    setSelected(fresh[0].id);
  }, []);

  // Bring back earlier results saved in this browser.
  useEffect(() => {
    loadSaved()
      .then(async (saved) => {
        const back = await Promise.all(saved.map(async (s): Promise<Item> => ({
          id: s.id, name: s.name, model: s.model, ms: s.ms, device: s.device, status: "done", part: 1, test: Boolean(s.original),
          input: await readImage(s.input), output: await readImage(s.output), original: s.original && (await readImage(s.original)),
        })));
        setItems((all) => [...all, ...back.filter((b) => !all.some((i) => i.id === b.id))]);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => add([...(e.clipboardData?.files ?? [])].map((f) => ({ name: f.name || "Pasted image", blob: f })));
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [add]);

  // Work through the queue one image at a time, oldest first.
  useEffect(() => {
    const next = items.findLast((i) => i.status === "waiting");
    if (busy.current || !next) return;
    busy.current = true;
    const stop = (running.current = new AbortController());
    (async () => {
      try {
        const { input, original, shrunk } = prepare(await readImage(next.source!), next.test);
        change(next.id, { status: "loading", input, original, note: shrunk ? `Shrunk to ${input.width} × ${input.height} first, because the original is already large.` : undefined });
        const result = await upscale(input, next.model, (p) => change(next.id, { status: p.stage, part: p.part, ...(p.output && { output: p.output }) }), stop.signal);
        if (!result) return setItems((all) => all.filter((i) => i.id !== next.id));
        change(next.id, { ...result, status: "done", source: undefined });
        const [a, b, c] = await Promise.all([toBlob(input), toBlob(result.output), original && toBlob(original)]);
        if (deleted.current.has(next.id)) return;
        await save({ id: next.id, name: next.name, model: next.model, at: Date.now(), ms: result.ms, device: result.device, input: a, output: b, original: c })
          .catch(() => change(next.id, { note: "Not kept for your next visit: this browser's storage is full or switched off." }));
        // Deleted while it was being saved: take it back out.
        if (deleted.current.has(next.id)) await forget(next.id);
      } catch (error) {
        change(next.id, { status: "failed", error: error instanceof Error ? error.message : "Something went wrong." });
      } finally {
        busy.current = false;
        setItems((all) => [...all]);
      }
    })();
  }, [items, change]);

  // An image leaves the list only once its saved copy is really gone.
  const notDeleted = () => setProblem("This browser's storage couldn't be reached, so saved copies may remain. To remove them, clear this site's data in your browser settings.");
  const remove = async (item: Item) => {
    if (item.status === "loading" || item.status === "working") return running.current?.abort();
    deleted.current.add(item.id);
    await forget(item.id).catch(notDeleted);
    setItems((all) => all.filter((i) => i.id !== item.id));
  };
  const clear = async () => {
    const gone = new Set(items.map((i) => i.id));
    items.forEach((i) => deleted.current.add(i.id));
    if (items.some((i) => i.status === "loading" || i.status === "working")) running.current?.abort();
    await forgetAll().catch(notDeleted);
    setItems((all) => all.filter((i) => !gone.has(i.id)));
  };
  const sample = async (name: string) => {
    const response = await fetch(`/samples/${name}.png`);
    add([{ name: `${name[0].toUpperCase()}${name.slice(1)} sample`, blob: await response.blob() }]);
  };

  const current = items.find((i) => i.id === selected) ?? items[0];

  return (
    <div className="bench">
      <div className="settings">
        <Choice label="Network" options={NETWORKS} value={model} onChange={(id) => setModel(id as Model)} />
        <label className="check">
          <input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} />
          <span>Test the network<small>Shrinks your image four times first, then scores the result against the original.</small></span>
        </label>
      </div>

      <div className="add">
      <label
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files].map((f) => ({ name: f.name, blob: f }))); }}
      >
        <input
          type="file" multiple accept="image/*,.dcm,application/dicom"
          onChange={(e) => { add([...(e.target.files ?? [])].map((f) => ({ name: f.name, blob: f }))); e.target.value = ""; }}
        />
        <span className="button">Choose images</span>
        <span>or drop or paste them here. PNG, JPEG, WebP or DICOM.</span>
      </label>
      <div>
      <p className="samples">No X-ray to hand? Try one of these.</p>
      <div className="thumbs">
        {SAMPLES.map((s) => <button key={s} onClick={() => sample(s)}><img src={`/samples/${s}.png`} alt="" loading="lazy" />{s}</button>)}
      </div>
      </div>
      </div>

      {current && <Viewer key={current.id} item={current} onCancel={() => remove(current)} />}

      {problem && <p role="alert">{problem}</p>}
      {items.length > 0 && (
        <section className="shelf" aria-label="Your images">
          <div className="shelf-head">
            <h3>Your images</h3>
            <button className="text" onClick={clear}>Delete all</button>
          </div>
          <ul>
            {items.map((item) => (
              <li key={item.id} aria-current={item.id === current?.id || undefined}>
                <button className="pick" onClick={() => setSelected(item.id)}>
                  <b>{item.name}</b>
                  <span>{describe(item)}</span>
                </button>
                <button className="text" onClick={() => remove(item)} aria-label={`${item.status === "loading" || item.status === "working" ? "Cancel" : "Delete"} ${item.name}`}>
                  {item.status === "loading" || item.status === "working" ? "Cancel" : "Delete"}
                </button>
              </li>
            ))}
          </ul>
          <p>Kept in this browser only, until you delete them. Nothing is uploaded.</p>
        </section>
      )}
    </div>
  );
}

const describe = (i: Item) =>
  i.status === "waiting" ? "Waiting"
  : i.status === "loading" ? (i.part ? `Downloading the network, ${Math.round(i.part * 100)}%` : "Starting")
  : i.status === "working" ? `${Math.round(i.part * 100)}% done`
  : i.status === "failed" ? "Couldn't be processed"
  : `${i.output!.width} × ${i.output!.height}, ${i.model === "xray" ? "X-ray network" : "general network"}`;

type Ready = Item & { input: HTMLCanvasElement; output: HTMLCanvasElement };
const VIEWS = [{ id: "slider", name: "Slider" }, { id: "sides", name: "Side by side" }, { id: "change", name: "Change map" }];

function Viewer({ item, onCancel }: { item: Item; onCancel: () => void }) {
  const { input, output, status } = item;
  if (status === "failed") return <p className="error" role="alert">{item.name}: {item.error}</p>;
  if (!input || !output) return <p className="status" role="status">{item.name}: {describe(item)}{status !== "waiting" && <progress value={item.part} />}</p>;
  if (status === "done") return <Finished item={{ ...item, input, output }} />;
  return (
    <div className="viewer">
      <Compare
        width={output.width} height={output.height} alt={item.name} version={item.part}
        before={{ label: "Before", image: input }} after={{ label: `Working, ${Math.round(item.part * 100)}%`, image: output }}
      />
      <p className="status" role="status">Each tile sharpens as it finishes. <progress value={item.part} /><button className="text" onClick={onCancel}>Cancel</button></p>
    </div>
  );
}

function Finished({ item }: { item: Ready }) {
  const [look, setLook] = useState<Look>(PLAIN);
  const [zoom, setZoom] = useState("0");
  const [against, setAgainst] = useState("input");
  const [view, setView] = useState("slider");
  const [profile, setProfile] = useState(false);
  const [row, setRow] = useState(50);
  const { input, output, original } = item;

  const plain = useMemo(() => resize(input, output.width, output.height), [input, output]);
  const usesOriginal = against === "original" && original;
  const before = usesOriginal ? { label: "Original", image: original } : { label: "Before", image: input };
  const after = { label: "After", image: output };
  const map = useMemo(() => (view === "change" ? changeMap(output, usesOriginal || plain) : null), [view, output, usesOriginal, plain]);
  const lines = useMemo(() => [
    { name: "Before", className: "s-before", image: plain },
    { name: "After", className: "s-after", image: output },
    ...(original ? [{ name: "Original", className: "s-original", image: original }] : []),
  ], [plain, output, original]);

  const base = item.name.replace(/\.[^.]+$/, "");
  const parts = [{ label: "Before", image: plain }, { label: `After, ${item.model === "xray" ? "X-ray" : "general"} network`, image: output }, ...(original ? [{ label: "Original", image: original }] : [])];
  return (
    <div className="viewer">
      <div className="controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        {view === "slider" && <Choice label="Zoom" options={ZOOMS} value={zoom} onChange={setZoom} />}
        {original && <Choice label="Compare with" options={[{ id: "input", name: "Shrunken copy" }, { id: "original", name: "Original" }]} value={against} onChange={setAgainst} />}
      </div>
      {view === "slider" && (
        <Compare width={output.width} height={output.height} alt={item.name} filter={lookFilter(look)} zoom={Number(zoom)} version={2} before={before} after={after} line={profile ? row : undefined} />
      )}
      {view === "sides" && (
        <div className="pair">
          {[before, after].map((side) => (
            <figure key={side.label}><div style={{ filter: lookFilter(look) }}><Picture image={side.image} alt={`${item.name}: ${side.label}`} /></div><figcaption><b>{side.label}</b></figcaption></figure>
          ))}
        </div>
      )}
      {map && (
        <div className="change">
          <div className="film"><Picture image={map} alt={`${item.name}: where the ${usesOriginal ? "result differs from the original" : "network changed the image"}`} /></div>
          <p className="key"><span>No difference</span><i /><span>{FULL} grey levels or more</span></p>
          <p className="facts">{usesOriginal ? "Where the result still differs from your original." : "What the network changed, compared with plain resizing. Edges and noise light up most."}</p>
        </div>
      )}
      <p className="facts">
        {input.width} × {input.height} to {output.width} × {output.height} in {(item.ms! / 1000).toFixed(1)} seconds on your {item.device === "gpu" ? "graphics chip" : "processor"}. {item.note}
      </p>
      <div className="controls">
        {view !== "change" && (
          <>
            <Slider label="Brightness" value={look.brightness} onChange={(brightness) => setLook({ ...look, brightness })} />
            <Slider label="Contrast" value={look.contrast} onChange={(contrast) => setLook({ ...look, contrast })} />
            <label className="check"><input type="checkbox" checked={look.invert} onChange={(e) => setLook({ ...look, invert: e.target.checked })} /><span>Invert</span></label>
          </>
        )}
        <label className="check"><input type="checkbox" checked={profile} onChange={(e) => setProfile(e.target.checked)} /><span>Brightness profile</span></label>
      </div>
      {profile && <Profile lines={lines} at={row} onChange={setRow} />}
      {original && <Scores plain={plain} output={output} original={original} />}
      <div className="actions">
        <button className="button" onClick={async () => download(await toBlob(applyLook(output, look)), `${base}-4x.png`)}>Download PNG</button>
        <button className="button second" onClick={async () => download(await toBlob(sheet(parts.map((p) => ({ ...p, image: applyLook(p.image, look) })), output.width, output.height)), `${base}-comparison.png`)}>Download comparison</button>
        {look !== PLAIN && <button className="text" onClick={() => setLook(PLAIN)}>Reset brightness and contrast</button>}
      </div>
    </div>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span>{label} <b>{value}%</b></span>
      <input type="range" min={40} max={220} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Scores({ plain, output, original }: { plain: HTMLCanvasElement; output: HTMLCanvasElement; original: HTMLCanvasElement }) {
  const [rows] = useState(() => {
    const truth = pixelsOf(original);
    return [
      { name: "Plain resize", image: pixelsOf(plain) },
      { name: "Network", image: pixelsOf(output) },
    ].map(({ name, image }) => ({ name, psnr: psnr(truth, image), ssim: ssim(truth, image) }));
  });
  return (
    <div className="table">
      <table>
        <caption>Closeness to your original, pixel by pixel. Higher is better.</caption>
        <thead><tr><th scope="col">Method</th><th scope="col">PSNR (dB)</th><th scope="col">SSIM</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}><th scope="row">{r.name}</th><td>{r.psnr.toFixed(2)}</td><td>{r.ssim.toFixed(3)}</td></tr>
          ))}
        </tbody>
      </table>
      <p>On clean images, plain resizing often wins here. These scores reward exact pixels, not sharpness.</p>
    </div>
  );
}
