import { useState } from "react";
import { Choice } from "./Choice";

// Produced by model/benchmark.py on 43 patches from six X-rays.
const RESULTS = [
  { input: "Blurred, noisy and compressed", rows: [{ name: "Plain resize", psnr: 31.17, ssim: 0.737, lpips: 0.671 }, { name: "General network", psnr: 33.09, ssim: 0.803, lpips: 0.373 }, { name: "X-ray network", psnr: 33.06, ssim: 0.798, lpips: 0.344 }] },
  { input: "Compressed only", rows: [{ name: "Plain resize", psnr: 34.47, ssim: 0.822, lpips: 0.486 }, { name: "General network", psnr: 33.18, ssim: 0.809, lpips: 0.321 }, { name: "X-ray network", psnr: 34.25, ssim: 0.817, lpips: 0.326 }] },
  { input: "Clean, only shrunk", rows: [{ name: "Plain resize", psnr: 37.42, ssim: 0.879, lpips: 0.33 }, { name: "General network", psnr: 34.05, ssim: 0.837, lpips: 0.283 }, { name: "X-ray network", psnr: 35.07, ssim: 0.832, lpips: 0.32 }] },
];
const SCORES = [
  { id: "lpips", name: "Visual error", unit: "LPIPS, lower is better", digits: 3, from: 0, to: 0.7, ticks: [0, 0.2, 0.4, 0.6] },
  { id: "psnr", name: "Pixel accuracy", unit: "PSNR in dB, higher is better", digits: 2, from: 30, to: 38, ticks: [30, 32, 34, 36, 38] },
  { id: "ssim", name: "Structure", unit: "SSIM, higher is better", digits: 3, from: 0.7, to: 0.9, ticks: [0.7, 0.75, 0.8, 0.85, 0.9] },
] as const;
type Score = (typeof SCORES)[number];

export function Results() {
  const [score, setScore] = useState<Score>(SCORES[0]);
  const at = (v: number) => `${((v - score.from) / (score.to - score.from)) * 100}%`;
  return (
    <figure className="results">
      <Choice label="Score" options={[...SCORES]} value={score.id} onChange={(id) => setScore(SCORES.find((s) => s.id === id)!)} />
      <div className="chart" role="img" aria-label={`Chart of ${score.name} for each method. The table below has the same numbers.`}>
        {RESULTS.map(({ input, rows }) => (
          <div key={input} className="chart-group">
            <b>{input}</b>
            {rows.map((r) => (
              <div key={r.name} className={`chart-row ${r.name === "X-ray network" ? "ours" : ""}`} title={`${r.name}, ${input.toLowerCase()}: ${r[score.id].toFixed(score.digits)}`}>
                <span>{r.name}</span>
                <div className="track">
                  {score.ticks.map((t) => <i key={t} style={{ left: at(t) }} />)}
                  {score.from === 0 && <em style={{ width: at(r[score.id]) }} />}
                  <u style={{ left: at(r[score.id]) }} />
                </div>
                <span className="value">{r[score.id].toFixed(score.digits)}</span>
              </div>
            ))}
          </div>
        ))}
        <div className="chart-row axis"><span /><div className="track">{score.ticks.map((t) => <span key={t} style={{ left: at(t) }}>{t}</span>)}</div><span /></div>
      </div>
      <figcaption><b>Figure 2.</b> {score.unit}. Averages over 43 patches from six X-rays, at four times enlargement.</figcaption>
      <details>
        <summary>All the numbers in a table</summary>
        <div className="table">
          <table>
            <caption><b>Table 1.</b> The best in each group is bold.</caption>
            <thead><tr><th scope="col">Method</th>{SCORES.map((s) => <th key={s.id} scope="col">{s.unit}</th>)}</tr></thead>
            {RESULTS.map(({ input, rows }) => (
              <tbody key={input}>
                <tr className="group"><th colSpan={4} scope="rowgroup">{input}</th></tr>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    {SCORES.map((s) => {
                      const all = rows.map((o) => o[s.id]);
                      const text = r[s.id].toFixed(s.digits);
                      return <td key={s.id}>{r[s.id] === (s.id === "lpips" ? Math.min(...all) : Math.max(...all)) ? <b>{text}</b> : text}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </details>
    </figure>
  );
}
