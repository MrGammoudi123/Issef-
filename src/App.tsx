import { useEffect, useRef, useState } from "react";
import type { Experience, UIState } from "./core/Experience";
import Fallback from "./fallback/Fallback";
import ExploreMenu from "./ui/ExploreMenu";
import PhotoBar from "./ui/PhotoBar";
import { loveLetter } from "./content/loveLetter";

const params = new URLSearchParams(location.search);
const FILM = params.has("film");
const MANUAL = params.has("manual");
const U = loveLetter.ui;

function hasWebGL2() {
  if (params.has("fallback")) return false;
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    __garden?: Experience;
  }
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<Experience | null>(null);
  const [ui, setUi] = useState<UIState | null>(null);
  const [fallback, setFallback] = useState(() => !hasWebGL2());

  useEffect(() => {
    if (fallback) return;
    let dead = false;
    let timer = 0;
    const el = canvas.current!;
    const lost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    el.addEventListener("webglcontextlost", lost);
    import("./core/Experience")
      .then(({ Experience }) =>
        dead
          ? null
          : Experience.create(el, stage.current!, {
              film: FILM,
              manual: MANUAL,
              tier: FILM ? "high" : undefined,
              reduced: params.has("reduced") || (!FILM && matchMedia("(prefers-reduced-motion: reduce)").matches),
            }),
      )
      .then((x) => {
        if (!x) return;
        if (dead) return x.dispose();
        engine.current = window.__garden = x;
        x.subscribe(setUi);
        timer = window.setInterval(() => x.refresh(), 200);
        const jump = Number(params.get("scene"));
        if (import.meta.env.DEV && jump > 0) x.goto(jump, 99);
      })
      .catch((err) => {
        console.warn("Garden fell back to 2D:", err);
        setFallback(true);
      });
    return () => {
      dead = true;
      clearInterval(timer);
      el.removeEventListener("webglcontextlost", lost);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [fallback]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const x = engine.current;
      const tag = (e.target as HTMLElement).tagName;
      if (!x || tag === "BUTTON" || tag === "TEXTAREA") return;
      if ((e.key === "ArrowRight" || e.key === " " || e.key === "Enter") && x.state().cta) x.sceneIndex === 0 && !x.started ? x.begin() : x.next();
      if (e.key === "ArrowLeft") x.back();
      if (e.key === "Escape") x.photo ? x.setPhoto(false) : x.secretFor >= 0 ? x.closeSecret() : x.free && x.returnToGarden();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  if (fallback) return <Fallback />;
  const x = engine.current;

  return (
    <main className={`garden ${FILM ? "film" : ""} ${ui && ui.chips.length && !ui.auto ? "has-chips" : ""}`}>
      <div className="frame">
        <canvas ref={canvas} aria-label={loveLetter.title} />
        <div className={`scrim ${ui && (ui.scene > 0 || ui.free) && !ui.photo ? "on" : ""}`} />
        <div ref={stage} className="stage" aria-live="polite" />
      </div>

      {!ui && (
        <div className="loading" aria-label="loading">
          {loveLetter.recipient[0]}
        </div>
      )}

      {ui && x && !FILM && ui.photo && <PhotoBar x={x} />}

      {ui && x && !FILM && !ui.photo && (
        <div className="controls">
          <div className="top">
            {ui.canBack && !ui.free ? (
              <button className="quiet" onClick={() => x.back()}>
                {U.back}
              </button>
            ) : ui.free ? (
              <ExploreMenu x={x} ui={ui} />
            ) : (
              <span />
            )}
            <div className="tools">
              {!ui.free && !ui.atEnd && ui.letter === "none" && (
                <button className="quiet" onClick={() => (ui.scene === 0 && !ui.started ? (x.begin(), x.toggleAuto()) : x.toggleAuto())} aria-pressed={ui.auto}>
                  {ui.auto ? U.manual : U.auto}
                </button>
              )}
              {ui.auto && !ui.free && (
                <button className="quiet" onClick={() => x.togglePause()} aria-label={ui.paused ? "resume" : "pause"}>
                  {ui.paused ? "▷" : "❚❚"}
                </button>
              )}
              <button className="quiet motion" onClick={() => x.setReduced(!ui.reduced)} aria-pressed={ui.reduced} aria-label="reduced motion" title="7araka a9al">
                {ui.reduced ? "〰̸" : "〰"}
              </button>
              <button className="quiet sound" onClick={() => x.enableSound(!ui.sound)} aria-pressed={ui.sound} aria-label="sound">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
                  {ui.sound ? <path d="M15.5 9c1.5 1.7 1.5 4.3 0 6M18 7c2.6 2.9 2.6 7.1 0 10" /> : <path d="M15.5 9.5l5 5m0-5l-5 5" />}
                </svg>
              </button>
            </div>
          </div>

          <div className="bottom">
            {ui.hint && !ui.auto && <p className="ui-hint">{ui.hint}</p>}
            {ui.chips.length > 0 && !ui.auto && (
              <div className="chips" role="group">
                {ui.chips.map((c) => (
                  <button key={c.id} className={c.done ? "done" : ""} onClick={() => x.act(c.id)} aria-label={c.id === "overview" ? "overview" : c.label}>
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {ui.secret === "available" && !ui.auto && (
              <button className="sirr" onClick={() => x.openSecret()}>
                {U.secret} {ui.world === "garden" && <small>{U.secretHint}</small>}
              </button>
            )}
            {ui.secret === "open" && (
              <button className="cta" onClick={() => x.closeSecret()}>
                {U.closeSecret}
              </button>
            )}
            {ui.letter === "offered" && !ui.auto && (
              <button className="cta" onClick={() => x.openLetter()}>
                {loveLetter.secretLetter.touch}
              </button>
            )}
            {ui.cta && ui.letter === "none" && (
              <button key={ui.cta} className={`cta ${ui.scene === 0 ? "invite" : ""}`} onClick={() => (ui.scene === 0 && !ui.started ? x.begin() : x.next())}>
                {ui.cta}
              </button>
            )}
            {ui.scene === 0 && !ui.started && ui.completed && (
              <button className="quiet" onClick={() => x.explore()}>
                {U.explore}
              </button>
            )}
            {ui.atEnd && (
              <div className="row">
                <button className="cta" onClick={() => x.explore()}>
                  {U.explore}
                </button>
                <button className="quiet" onClick={() => x.replay()}>
                  {U.replay}
                </button>
              </div>
            )}
            {ui.free && ui.focused >= 0 && (
              <button className="cta" onClick={() => x.returnToGarden()}>
                {U.back}
              </button>
            )}
            {ui.visited > 0 && !ui.atEnd && ui.letter === "none" && (
              <div className="dots" role="navigation">
                {loveLetter.chapters.map((c, i) => (
                  <button
                    key={c.id}
                    disabled={!ui.free && !(ui.visited & (1 << i))}
                    className={ui.chapter === i || ui.focused === i ? "here" : ""}
                    onClick={() => (ui.free ? x.focusRose(i) : x.goChapter(i))}
                    aria-label={c.title}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
