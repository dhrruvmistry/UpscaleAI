import { useRef, useState } from "react";
import { Choice } from "./Choice";

const PARTS = [
  { id: "hand", name: "Hand", width: 1280, height: 960, spot: [0.44, 0.22] },
  { id: "knee", name: "Knee", width: 1064, height: 800, spot: [0.5, 0.42] },
  { id: "foot", name: "Foot", width: 1060, height: 796, spot: [0.45, 0.45] },
  { id: "chest", name: "Chest", width: 1280, height: 960, spot: [0.35, 0.35] },
];
const VERSIONS = [
  { id: "input", name: "Poor copy" },
  { id: "xray", name: "X-ray network" },
  { id: "general", name: "General network" },
  { id: "original", name: "Original film" },
];
/** Width of the magnifier as a share of the picture. */
const LENS = 0.2;

/** One spot on an X-ray, magnified in four versions at once. */
export function Figure() {
  const [part, setPart] = useState(PARTS[0]);
  const [[x, y], setSpot] = useState(PARTS[0].spot);
  const stage = useRef<HTMLDivElement>(null);
  const tall = (LENS * part.width) / part.height;
  const place = (cx: number, cy: number) => setSpot([Math.min(1 - LENS / 2, Math.max(LENS / 2, cx)), Math.min(1 - tall / 2, Math.max(tall / 2, cy))]);
  const follow = (e: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    place((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  };
  const keys: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };
  const position = `${((x - LENS / 2) / (1 - LENS)) * 100}% ${((y - tall / 2) / (1 - tall)) * 100}%`;

  return (
    <figure className="closer">
      <Choice label="X-ray" options={PARTS} value={part.id} onChange={(id) => { const next = PARTS.find((p) => p.id === id)!; setPart(next); setSpot(next.spot); }} />
      <div className="closer-grid">
        <div
          className="overview" ref={stage} style={{ aspectRatio: `${part.width} / ${part.height}` }}
          onPointerMove={(e) => (e.pointerType === "mouse" || e.currentTarget.hasPointerCapture(e.pointerId)) && follow(e)} onPointerDown={follow}
        >
          <img src={`/figures/${part.id}-original.webp`} width={part.width} height={part.height} alt={`${part.name} X-ray, original film`} draggable={false} />
          <button
            className="lens" aria-label="Magnifier. Move it with the arrow keys."
            style={{ width: `${LENS * 100}%`, height: `${tall * 100}%`, left: `${(x - LENS / 2) * 100}%`, top: `${(y - tall / 2) * 100}%` }}
            onPointerDown={(e) => stage.current!.setPointerCapture(e.pointerId)}
            onKeyDown={(e) => { const by = keys[e.key]; if (by) { e.preventDefault(); place(x + by[0], y + by[1]); } }}
          />
        </div>
        <ul className="spots">
          {VERSIONS.map((v) => (
            <li key={v.id}>
              <div role="img" aria-label={`Magnified: ${v.name}`} style={{ backgroundImage: `url(/figures/${part.id}-${v.id}.webp)`, backgroundSize: `${100 / LENS}% auto`, backgroundPosition: position }} />
              <span>{v.name}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption>
        <b>Figure 1.</b> Move over the X-ray to magnify one spot in all four versions. The poor copy was blurred, shrunk to a quarter of its size, then
        given noise and JPEG compression. The networks saw only that copy.
      </figcaption>
    </figure>
  );
}
