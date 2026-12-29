/** The whole story without WebGL: letter-roses drawn in 2D canvas, every message and memory. */
import { useEffect, useRef, useState } from "react";
import { loveLetter, quotes, type QuoteId } from "../content/loveLetter";
import { elapsedSince, zonedInstant } from "../core/time";

const L = loveLetter;
const q = (id: QuoteId) => ({ quote: (quotes[id] as { text: string }).text });

function Rose({ colors, text, closed }: { colors: { deep: string; mid: string; light: string }; text: string; closed?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext("2d")!;
    g.clearRect(0, 0, 440, 440);
    let c = 0;
    const rings = closed ? 5 : 9;
    for (let ring = rings; ring >= 1; ring--) {
      const petals = 5;
      for (let p = 0; p < petals; p++) {
        const a0 = (p / petals) * Math.PI * 2 + ring * 0.7;
        const R = (ring / rings) * (closed ? 130 : 205);
        const grad = g.createRadialGradient(220, 220, 0, 220, 220, R);
        grad.addColorStop(0, colors.deep);
        grad.addColorStop(1, colors.mid);
        g.fillStyle = grad;
        g.globalAlpha = closed ? 0.35 : 1;
        g.beginPath();
        g.moveTo(220, 220);
        g.quadraticCurveTo(220 + Math.cos(a0) * R * 1.25, 220 + Math.sin(a0) * R * 1.25, 220 + Math.cos(a0 + 0.75) * R, 220 + Math.sin(a0 + 0.75) * R);
        g.quadraticCurveTo(220 + Math.cos(a0 + 1.4) * R * 1.2, 220 + Math.sin(a0 + 1.4) * R * 1.2, 220, 220);
        g.fill();
        g.globalAlpha = 1;
        g.fillStyle = colors.light;
        g.font = `italic ${8 + ring}px Georgia`;
        for (let k = 0.1; k < 1.45 && !closed; k += 13 / R) {
          g.save();
          g.translate(220 + Math.cos(a0 + k) * R * 0.93, 220 + Math.sin(a0 + k) * R * 0.93);
          g.rotate(a0 + k + Math.PI / 2);
          g.fillText(text[c++ % text.length], 0, 0);
          g.restore();
        }
      }
    }
  }, [colors, text, closed]);
  return <canvas ref={ref} width={440} height={440} aria-hidden="true" />;
}

type Line = string | { quote: string };

export default function Fallback() {
  const [page, setPage] = useState(0);
  const [secret, setSecret] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const [c0, c1, c2, c3, c4, c5, c6] = L.chapters;
  const lines: Line[][] = [
    L.opening.lines,
    [...c0.narration, "01 · 09 · 2026"],
    [c1.narration[0], q("warda"), ...c1.narration.slice(1)],
    [...c2.narration, "Bibi · rou7i · M3ak · Dima · Far7a · N7ebek", q("sbah"), q("wjhk"), q("tfarhedt"), q("hninWqwi"), q("wakti")],
    [q("gamra"), ...c3.narration, q("rouhGamra"), L.moon.constellation],
    [q("maktba1"), q("maktba2"), q("maktba3"), ...c4.narration, L.shop.sign, L.shop.notebook.join(" "), L.shop.calculator, L.shop.receipt.join(" · ")],
    [...c5.narration, ...L.mirror.fragments.map((f) => `${f.title} — ${f.text}`), L.mirror.crystal],
    [q("akther1"), q("akther2"), ...c6.narration],
    L.unwritten.narration,
    [...L.finale.lines, L.finale.signature],
    [...L.secretLetter.opening, ...L.secretLetter.lines, L.secretLetter.hint, "E · Y · A"],
  ];
  const chapter = page >= 1 && page <= 7 ? L.chapters[page - 1] : null;
  const last = page === lines.length - 1;
  const start = zonedInstant(L.startDate, L.startTime, L.timeZone);
  const e = start === null ? null : elapsedSince(start, now);
  const palette = chapter?.palette ?? (page === 8 ? L.unwritten.palette : c0.palette);
  return (
    <main className="fallback">
      <p className="hint">{L.ui.fallback}</p>
      <Rose colors={palette} closed={page === 8} text={(lines[page].map((l) => (typeof l === "string" ? l : l.quote)).join(" ") + " ").replace(/\n/g, " ")} />
      {chapter && <h1 className="title">{chapter.title}</h1>}
      <section aria-live="polite">
        {secret && chapter ? (
          <p className="secret-text">{chapter.secretMessage}</p>
        ) : (
          lines[page].map((l, i) => (
            <p key={`${page}-${i}`} className={typeof l === "string" ? "" : "quote"} style={{ whiteSpace: "pre-line" }}>
              {typeof l === "string" ? l : l.quote}
            </p>
          ))
        )}
      </section>
      {page === 7 && e && !e.future && (
        <>
          <p className="counter-heading">{L.counter.heading}</p>
          <p>
            {e.days} {L.counter.labels.days} · {e.hours} {L.counter.labels.hours} · {e.minutes} {L.counter.labels.minutes} · {e.seconds} {L.counter.labels.seconds}
          </p>
          <div className="lights" aria-label={`${e.days + 1}`}>
            {Array.from({ length: e.days + 1 }, (_, i) => (
              <i key={i} title={`${L.counter.dayLabel} ${i + 1}`} />
            ))}
          </div>
        </>
      )}
      {chapter && (
        <button className="sirr" onClick={() => setSecret(!secret)}>
          {secret ? L.ui.closeSecret : L.ui.secret}
        </button>
      )}
      <div className="row">
        {page > 0 && (
          <button onClick={() => (setPage(page - 1), setSecret(false))}>{L.ui.back}</button>
        )}
        <button className="cta" onClick={() => (setPage(last ? 0 : page + 1), setSecret(false))}>
          {last ? L.ui.replay : L.ui.next}
        </button>
      </div>
    </main>
  );
}
