import { useEffect, useRef, useState, type ReactNode } from "react";

type Side = { label: string; image: string | HTMLCanvasElement };
type Props = { before: Side; after: Side; width: number; height: number; alt: string; filter?: string; zoom?: number; version?: number; line?: number; children?: ReactNode };

/** Draws a canvas that is still being painted, or a plain image. */
export function Picture({ image, alt, version }: { image: Side["image"]; alt: string; version?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (typeof image === "string" || !canvas.current) return;
    canvas.current.width = image.width;
    canvas.current.height = image.height;
    canvas.current.getContext("2d")!.drawImage(image, 0, 0);
  }, [image, version]);
  return typeof image === "string" ? <img src={image} alt={alt} draggable={false} /> : <canvas ref={canvas} role="img" aria-label={alt} />;
}

/** Two versions of one image with a divider to drag between them. */
export function Compare({ before, after, width, height, alt, filter, zoom = 0, version, line, children }: Props) {
  const [at, setAt] = useState(50);
  const stage = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    setAt(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  };
  // Zoomed in, a drag on the image scrolls it, so only the handle moves the divider.
  const drag = {
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      move(e);
    },
    onPointerMove: (e: React.PointerEvent) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e),
  };

  return (
    <div className="compare">
      <div className="film">
        <div
          ref={stage} className={`stage ${zoom ? "zoomed" : ""}`} {...(zoom ? {} : drag)}
          style={{ aspectRatio: `${width} / ${height}`, ...(zoom ? { width: width * zoom } : { maxWidth: `min(100%, calc(76vh * ${width / height}))` }) }}
        >
          <div className="layer" style={{ filter }}><Picture image={after.image} alt={`${alt}: ${after.label}`} version={version} /></div>
          <div className="layer" style={{ filter, clipPath: `inset(0 ${100 - at}% 0 0)` }}><Picture image={before.image} alt={`${alt}: ${before.label}`} /></div>
          {line !== undefined && <div className="row-line" style={{ top: `${line}%` }} />}
          <div className="divider" style={{ left: `${at}%` }} {...(zoom ? drag : {})}><span /></div>
        </div>
      </div>
      <div className="sides">
        <span>{before.label}</span>
        <input type="range" min={0} max={100} step={1} value={Math.round(at)} onChange={(e) => setAt(Number(e.target.value))} aria-label={`Divider between ${before.label} and ${after.label}`} />
        <span>{after.label}</span>
      </div>
      {children}
    </div>
  );
}
