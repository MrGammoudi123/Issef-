import { useState } from "react";
import type { Experience, UIState } from "../core/Experience";
import { loveLetter } from "../content/loveLetter";

const U = loveLetter.ui;

export default function ExploreMenu({ x, ui }: { x: Experience; ui: UIState }) {
  const [open, setOpen] = useState<null | "menu" | "memories" | "write">(null);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const go = (fn: () => void) => () => {
    setOpen(null);
    fn();
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = "warda-gift.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const share = () => void navigator.share?.({ text }).catch(() => undefined);

  return (
    <>
      <button className="quiet menu-button" onClick={() => setOpen(open ? null : "menu")} aria-expanded={!!open}>
        ❀ {U.menu}
      </button>
      {open && (
        <div className="sheet" role="dialog" aria-label={U.menu}>
          <button className="quiet close" onClick={() => setOpen(null)}>
            {U.close} ✕
          </button>
          {open === "menu" && (
            <>
              <div className="grid">
                {loveLetter.chapters.map((c, i) => (
                  <div key={c.id} className="chapter-row">
                    <button onClick={go(() => x.focusRose(i))}>
                      <i style={{ background: c.palette.mid }} /> {c.title}
                    </button>
                    <button className="again" onClick={go(() => x.goChapter(i))} aria-label={`replay ${c.title}`}>
                      ↻
                    </button>
                  </div>
                ))}
                <div className="chapter-row">
                  <button onClick={go(() => x.focusRose(loveLetter.chapters.length))}>
                    <i style={{ background: "#fff" }} /> El warda el bidha
                  </button>
                </div>
              </div>
              <div className="pills">
                <button onClick={go(() => x.visit("birth"))}>El farachaa</button>
                <button onClick={go(() => x.visit("heart"))}>El 9alb</button>
                <button onClick={go(() => x.visit("lake"))}>El gamra</button>
                <button onClick={go(() => x.visit("shop"))}>A7lemna</button>
                <button onClick={go(() => x.visit("mirror"))}>El mraya</button>
                <button onClick={go(() => x.goto(loveLetter.chapters.length + 2, 5))}>El bouquet</button>
                <button
                  onClick={go(() => {
                    x.goto(loveLetter.chapters.length + 2, 5);
                    x.offerLetter();
                  })}
                >
                  {U.letter}
                </button>
                <button onClick={go(() => x.setRealtime(!ui.realtime))} aria-pressed={ui.realtime}>
                  {ui.realtime ? "✓ " : ""}
                  {U.realtime}
                </button>
                <button onClick={go(() => x.setPhoto(true))}>{U.photo}</button>
                <button onClick={() => setOpen("memories")}>{U.memories}</button>
                <button onClick={() => setOpen("write")}>{U.write}</button>
                <button onClick={go(() => x.replay())}>{U.replay}</button>
              </div>
            </>
          )}
          {open === "memories" && (
            <ul className="memories">
              {x.progress.memories.length === 0 && <li>{U.memoriesEmpty}</li>}
              {x.progress.memories.map((m) => (
                <li key={m.id} className={m.kind}>
                  <span>{m.kind === "quote" ? `“${m.text}”` : m.text}</span>
                  <small>{m.date ? m.date.split("-").reverse().join("/") : m.kind === "secret" ? "sirr" : m.kind === "crystal" ? "crystal" : "mel 7kayetna"}</small>
                </li>
              ))}
            </ul>
          )}
          {open === "write" && (
            <div className="write">
              <textarea value={text} maxLength={600} placeholder="Ekteb li 7ajtek…" onChange={(e) => (setText(e.target.value), setSaved(false))} />
              <p>{U.localNote}</p>
              <div className="pills">
                <button
                  disabled={!text.trim()}
                  onClick={() => {
                    x.plantLetter(text.trim());
                    setSaved(true);
                  }}
                >
                  {saved ? "✓ Warda jdida fel jnina" : U.save}
                </button>
                <button disabled={!text.trim()} onClick={download}>
                  {U.export}
                </button>
                {typeof navigator.share === "function" && (
                  <button disabled={!text.trim()} onClick={share}>
                    {U.share}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
