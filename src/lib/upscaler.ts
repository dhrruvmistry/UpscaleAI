import { context, makeCanvas, pixelsOf } from "./image";
import { SCALE } from "./tiles";
import type { FromWorker, Model, ToWorker } from "./upscale.worker";

export type { Model };
export type Progress = { stage: "loading" | "working"; part: number; output?: HTMLCanvasElement };
export type Result = { output: HTMLCanvasElement; device: "gpu" | "cpu"; ms: number };

let worker: Worker | null = null;
const post = (message: ToWorker, transfer: Transferable[] = []) => worker?.postMessage(message, transfer);

// The page has one worker, so runs wait their turn.
let turn: Promise<unknown> = Promise.resolve();

/** Runs one image through a network, painting each finished tile as it arrives. Resolves to null if cancelled. */
export function upscale(input: HTMLCanvasElement, model: Model, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<Result | null> {
  const mine = turn.then(() => (signal?.aborted ? null : run(input, model, onProgress, signal)));
  turn = mine.catch(() => undefined);
  return mine;
}

function run(input: HTMLCanvasElement, model: Model, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<Result | null> {
  worker ??= new Worker(new URL("./upscale.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const output = makeCanvas(input.width * SCALE, input.height * SCALE);
  const ctx = context(output);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(input, 0, 0, output.width, output.height);
  onProgress({ stage: "loading", part: 0 });

  const stop = () => post({ type: "cancel" });
  signal?.addEventListener("abort", stop);
  return new Promise<Result | null>((resolve, reject) => {
    w.onerror = () => {
      worker = null;
      reject(new Error("The network couldn't start in this browser. Try an up-to-date Chrome, Edge or Safari."));
    };
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "loading") onProgress({ stage: "loading", part: data.part });
      if (data.type === "tile") {
        ctx.putImageData(new ImageData(data.pixels, data.w, data.h), data.x, data.y);
        onProgress({ stage: "working", part: data.done / data.total, output });
      }
      if (data.type === "done") resolve({ output, device: data.device, ms: data.ms });
      if (data.type === "cancelled") resolve(null);
      if (data.type === "error") reject(new Error(data.message));
    };
    const { data, width, height } = pixelsOf(input);
    post({ type: "run", job: { id: crypto.randomUUID(), model, width, height, pixels: data } }, [data.buffer]);
  }).finally(() => signal?.removeEventListener("abort", stop));
}
