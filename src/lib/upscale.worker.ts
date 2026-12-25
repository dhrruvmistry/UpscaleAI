import * as ort from "onnxruntime-web/webgpu";
import { cutTile, isGray, planTiles, TILE, trimTile } from "./tiles";

export type Model = "xray" | "general";
export type Job = { id: string; model: Model; width: number; height: number; pixels: Uint8ClampedArray };
export type ToWorker = { type: "run"; job: Job } | { type: "cancel" };
export type FromWorker =
  | { type: "loading"; part: number }
  | { type: "tile"; x: number; y: number; w: number; h: number; pixels: Uint8ClampedArray<ArrayBuffer>; done: number; total: number }
  | { type: "done"; device: "gpu" | "cpu"; ms: number }
  | { type: "cancelled" }
  | { type: "error"; message: string };

const send = (message: FromWorker, transfer: Transferable[] = []) => self.postMessage(message, { transfer });
const sessions = new Map<Model, Promise<{ session: ort.InferenceSession; device: "gpu" | "cpu" }>>();
let cancelled = false;

/** Downloads a network once and keeps it in the browser's cache for later visits. */
async function fetchModel(model: Model) {
  const url = `/models/${model}.onnx`;
  const cache = await caches.open("upscaleai-models-v1").catch(() => null);
  const saved = await cache?.match(url);
  if (saved) return new Uint8Array(await saved.arrayBuffer());

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error("The network couldn't be downloaded. Check your connection and try again.");
  const size = Number(response.headers.get("content-length")) || 33_755_145;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    send({ type: "loading", part: Math.min(1, (got += value.length) / size) });
  }
  const blob = new Blob(chunks);
  await cache?.put(url, new Response(blob)).catch(() => undefined);
  return new Uint8Array(await blob.arrayBuffer());
}

async function open(model: Model) {
  const bytes = await fetchModel(model);
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  const adapter = await gpu?.requestAdapter().catch(() => null);
  // The networks are stored in half precision, which not every graphics chip supports.
  if (adapter?.features.has("shader-f16")) {
    try {
      return { session: await ort.InferenceSession.create(bytes, { executionProviders: ["webgpu"] }), device: "gpu" as const };
    } catch (error) {
      console.warn("Falling back to the processor:", error);
    }
  }
  return { session: await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }), device: "cpu" as const };
}

async function run({ model, width, height, pixels }: Job) {
  if (!sessions.has(model)) sessions.set(model, open(model));
  const { session, device } = await sessions.get(model)!.catch((error) => {
    sessions.delete(model);
    throw error;
  });

  const tiles = planTiles(width, height);
  const gray = isGray(pixels);
  const start = performance.now();
  for (const [i, tile] of tiles.entries()) {
    if (cancelled) return send({ type: "cancelled" });
    const image = new ort.Tensor("float32", cutTile(pixels, width, height, tile), [1, 3, TILE, TILE]);
    const { upscaled } = await session.run({ image });
    const out = trimTile((await upscaled.getData()) as Float32Array, tile, gray);
    upscaled.dispose();
    send({ type: "tile", x: tile.x * 4, y: tile.y * 4, w: tile.w * 4, h: tile.h * 4, pixels: out, done: i + 1, total: tiles.length }, [out.buffer]);
    await new Promise((next) => setTimeout(next)); // lets a cancel message in
  }
  send({ type: "done", device, ms: performance.now() - start });
}

function listen({ data }: MessageEvent<ToWorker>) {
  if (data.type === "cancel") {
    cancelled = true;
    return;
  }
  cancelled = false;
  run(data.job).catch((error) => {
    console.error(error);
    send({ type: "error", message: error instanceof Error && error.message.startsWith("The network") ? error.message : "The network stopped unexpectedly. Reload the page, or try a smaller image." });
  });
}

// ONNX Runtime starts its helper threads by loading this same file, and they need their messages left alone.
if (!self.name.startsWith("em-pthread")) self.onmessage = listen;
