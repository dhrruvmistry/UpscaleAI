import { useEffect, useRef, useState } from "react";

const REST = 56;

/** The whole hand, poor copy on the left of the divider and the network's version on the right. */
export function Hero() {
  const [at, setAt] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? REST : 100));
  const touched = useRef(false);
  const stage = useRef<HTMLDivElement>(null);

  // One sweep on arrival shows what the network does, then the divider is yours.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      if (touched.current) return;
      start ||= now + 350;
      const t = Math.min(1, Math.max(0, (now - start) / 1500));
      setAt(100 - (100 - REST) * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const set = (value: number) => {
    touched.current = true;
    setAt(Math.min(100, Math.max(0, value)));
  };
  const move = (e: React.PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    set(((e.clientX - box.left) / box.width) * 100);
  };

  return (
    <div className="hero" id="top">
      <div
        className="hand" ref={stage}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      >
        <img src="/figures/hero-xray.webp" width="2080" height="1464" alt="Hand X-ray after the network" draggable={false} />
        <img src="/figures/hero-input.webp" width="2080" height="1464" alt="The same X-ray as a poor copy" draggable={false} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
        <div className="divider" style={{ left: `${at}%` }}><span /></div>
      </div>
      <div className="wrap opening">
        <h1>Sharper <span className="nb">X-rays</span> from poor copies</h1>
        <p className="abstract">A neural network that makes small, noisy <span className="nb">X-rays</span> four times larger and cleaner. It runs in your browser, so your images never leave your device.</p>
        <p className="actions"><a className="button" href="#try">Upscale an X-ray</a><a className="quiet" href="#lab">See it repair a damaged one</a></p>
        <label className="sweep">
          <span>Poor copy</span>
          <input type="range" min={0} max={100} value={Math.round(at)} onChange={(e) => set(Number(e.target.value))} aria-label="Divider between the poor copy and the network's version" />
          <span>Network</span>
        </label>
      </div>
      <p className="wrap authors">Dhruv Mistry, KJ Somaiya Institute of Technology, Mumbai. <b>A research project, not a medical device.</b></p>
    </div>
  );
}
