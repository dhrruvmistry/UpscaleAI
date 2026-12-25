/** The four stages, drawn with the hand sample: 366 by 520 pixels, so three columns and four rows of tiles. */
export function Method() {
  const [w, h, core] = [366, 520, 136];
  const columns = [core, core * 2];
  const rows = [core, core * 2, core * 3];
  return (
    <figure className="method">
      <ol>
        <li>
          <div className="plate"><img src="/samples/hand.png" width={w} height={h} alt="Small, noisy hand X-ray" loading="lazy" /></div>
          <b>Small image</b><p>A poor copy, 366 × 520 pixels.</p>
        </li>
        <li>
          <div className="plate">
            <img src="/samples/hand.png" width={w} height={h} alt="The same X-ray divided into twelve tiles" loading="lazy" />
            <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
              <rect className="overlap" x={core - 12} y={core - 12} width={core + 24} height={core + 24} />
              {columns.map((x) => <line key={x} x1={x} x2={x} y1="0" y2={h} />)}
              {rows.map((y) => <line key={y} y1={y} y2={y} x1="0" x2={w} />)}
            </svg>
          </div>
          <b>Overlapping tiles</b><p>Each tile sees 12 pixels past its edges, so the joins don&apos;t show.</p>
        </li>
        <li>
          <div className="plate net">
            <svg viewBox="0 0 366 520" role="img" aria-label="The network: 23 blocks in a row with a shortcut around them, then two doublings in size">
              <path d="M40 150 V70 H258 V150" />
              {Array.from({ length: 23 }, (_, i) => <rect key={i} x={30 + i * 10} y="170" width="6" height="180" />)}
              <rect className="up" x="272" y="130" width="22" height="260" />
              <rect className="up" x="306" y="80" width="30" height="360" />
              <text x="30" y="385">23 blocks</text><text x="336" y="475" textAnchor="end">2× then 2×</text>
            </svg>
          </div>
          <b>Network</b><p>16.7 million parameters. The blocks clean up, then two steps each double the size.</p>
        </li>
        <li>
          <div className="plate"><img src="/figures/hand-tall.webp" width={w} height={h} alt="The finished hand X-ray, clean and sharp" loading="lazy" /></div>
          <b>Finished image</b><p>Tiles rejoined at 1464 × 2080 pixels.</p>
        </li>
      </ol>
      <figcaption><b>Figure 3.</b> What happens to an image in your browser.</figcaption>
    </figure>
  );
}
