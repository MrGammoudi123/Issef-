import { useState } from "react";
import type { Experience } from "../core/Experience";
import { loveLetter } from "../content/loveLetter";

const ANGLES: [string, number, number][] = [
  ["9oddem", 0, 0],
  ["ysar", -0.7, 0.05],
  ["ymin", 0.7, 0.05],
  ["men fou9", 0, 0.65],
];

export default function PhotoBar({ x }: { x: Experience }) {
  const [shot, setShot] = useState<string | null>(null);
  const take = (o: "portrait" | "landscape") => {
    const url = x.capture(o);
    setShot(url);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jnina-gift-${o}.png`;
    a.click();
  };
  return (
    <div className="controls photo">
      {shot && (
        <div className="preview">
          {/* long-press to save where downloads are blocked (some iOS and in-app browsers) */}
          <img src={shot} alt="taswira" />
          <button onClick={() => setShot(null)}>{loveLetter.ui.close}</button>
        </div>
      )}
      <div className="bottom">
        <div className="chips">
          {ANGLES.map(([label, az, el]) => (
            <button key={label} onClick={() => x.angle(az, el)}>
              {label}
            </button>
          ))}
        </div>
        <div className="chips">
          <button onClick={() => take("portrait")}>◉ Portrait</button>
          <button onClick={() => take("landscape")}>◉ Paysage</button>
          <button onClick={() => x.setPhoto(false)}>✕</button>
        </div>
      </div>
    </div>
  );
}
