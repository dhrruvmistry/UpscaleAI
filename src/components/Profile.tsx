import { useMemo, useState } from "react";
import { rowOf } from "../lib/analysis";

const [W, H] = [800, 200];
type Line = { name: string; className: string; image: HTMLCanvasElement };

/** Brightness across one row of the image, for each version. All images must be the same size. */
export function Profile({ lines, at, onChange }: { lines: Line[]; at: number; onChange: (at: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const rows = useMemo(() => lines.map((l) => ({ ...l, values: rowOf(l.image, at / 100) })), [lines, at]);
  const length = rows[0].values.length;
  const path = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${((i / (length - 1)) * W).toFixed(1)} ${(H - (v / 255) * H).toFixed(1)}`).join("");
  const index = hover === null ? null : Math.round(hover * (length - 1));
  return (
    <div className="profile">
      <label className="slider wide">
        <span>Row <b>{Math.round((at / 100) * lines[0].image.height)} of {lines[0].image.height}</b></span>
        <input type="range" min={0} max={100} step={0.5} value={at} onChange={(e) => onChange(Number(e.target.value))} />
      </label>
      <svg
        viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Brightness from left to right along the chosen row"
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setHover(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))); }}
        onPointerLeave={() => setHover(null)}
      >
        {[0.25, 0.5, 0.75].map((p) => <line key={p} className="grid" x1="0" x2={W} y1={H * p} y2={H * p} />)}
        {rows.map((r) => <path key={r.name} className={r.className} d={path(r.values)} />)}
        {hover !== null && <line className="cross" x1={hover * W} x2={hover * W} y1="0" y2={H} />}
      </svg>
      <ul>
        {rows.map((r) => <li key={r.name} className={r.className}>{r.name}{index !== null && <b> {Math.round(r.values[index])}</b>}</li>)}
        <li className="scale">{index === null ? "Black at the bottom, white at the top. Point at the chart for values." : `${index} pixels from the left`}</li>
      </ul>
    </div>
  );
}
