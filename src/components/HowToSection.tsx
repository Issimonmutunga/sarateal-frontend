import { useEffect, useRef, useState, type CSSProperties } from "react";

import { HOW_TO } from "../lib/seo";
import { AppIcon } from "./AppIcon";

function PlayGlyph({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" aria-hidden="true">
      {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l11-6.5z" />}
    </svg>
  );
}

/**
 * One small picture of the app per line, drawn in markup so it stays sharp
 * and matches the real screens. Decorative: the line beside it says the same.
 */
function HowToArt({ index }: { index: number }) {
  switch (index) {
    case 0:
      return (
        <div className="howto-art howto-art-route" aria-hidden="true">
          <span className="howto-art-place">
            <AppIcon name="box" size={18} />
            Your harvest
          </span>
          <span className="howto-art-road">
            <AppIcon name="arrow" size={16} />
          </span>
          <span className="howto-art-place is-best">
            <AppIcon name="pin" size={18} />
            The market that needs it
          </span>
        </div>
      );
    case 1:
      return (
        <div className="howto-art" aria-hidden="true">
          <span className="howto-art-card is-picked">
            <AppIcon name="box" size={20} />
            <strong>I sell</strong>
            <small>Farmer or trader</small>
          </span>
          <span className="howto-art-card">
            <AppIcon name="cart" size={20} />
            <strong>I buy</strong>
            <small>Shop, school, kitchen</small>
          </span>
        </div>
      );
    case 2:
      return (
        <div className="howto-art howto-art-form" aria-hidden="true">
          <span className="howto-art-field">
            <small>Produce</small>
            <strong>Tomatoes</strong>
          </span>
          <span className="howto-art-field">
            <small>Quantity</small>
            <strong>40 crates</strong>
          </span>
          <span className="howto-art-field">
            <small>Price seen</small>
            <strong>KSh 3,200</strong>
          </span>
          <span className="howto-art-save">
            <AppIcon name="check" size={14} />
            Saved on this phone
          </span>
        </div>
      );
    case 3:
      return (
        <div className="howto-art howto-art-scores" aria-hidden="true">
          <span className="howto-art-meter">
            <small>How good it looks</small>
            <span className="howto-art-track">
              <span style={{ width: "82%" }} />
            </span>
            <strong>82</strong>
          </span>
          <span className="howto-art-meter is-sure">
            <small>How sure Sarateal is</small>
            <span className="howto-art-track">
              <span style={{ width: "64%" }} />
            </span>
            <strong>64</strong>
          </span>
        </div>
      );
    case 4:
      return (
        <ol className="howto-art howto-art-track-deal" aria-hidden="true">
          {["Matched", "Called", "Agreed", "Delivered"].map((stage, position) => (
            <li key={stage} className={position < 3 ? "is-done" : ""}>
              <span>{position < 3 ? <AppIcon name="check" size={13} /> : position + 1}</span>
              {stage}
            </li>
          ))}
        </ol>
      );
    default:
      return (
        <div className="howto-art" aria-hidden="true">
          <span className="howto-art-card">
            <AppIcon name="lock" size={20} />
            <strong>Private</strong>
            <small>Records stay on your phone</small>
          </span>
          <span className="howto-art-card">
            <AppIcon name="phone" size={20} />
            <strong>Works offline</strong>
            <small>No signal needed</small>
          </span>
        </div>
      );
  }
}

/**
 * A silent walk-through in words. Short lines appear one after another,
 * once, then it rests on the last one; the matching step lights up beside them. The progress tick under the
 * line is the clock (a CSS animation), so with reduced motion nothing moves
 * by itself and the steps simply act as buttons.
 */
export function HowToSection() {
  const screenRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [inView, setInView] = useState(false);

  const { slides, steps } = HOW_TO;
  const slide = slides[index];
  const running = inView && !paused && !hovering && !finished;

  // Wait until the walk-through is on screen, and rest when it is not.
  useEffect(() => {
    const node = screenRef.current;

    if (!node) {
      return;
    }

    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 });

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  // Plays through once and stops on the last line.
  const next = () => {
    if (index === slides.length - 1) {
      setFinished(true);
    } else {
      setIndex(index + 1);
    }
  };

  const show = (position: number) => {
    setFinished(false);
    setIndex(position);
  };

  const toggle = () => {
    if (finished) {
      show(0);
      setPaused(false);
    } else {
      setPaused((current) => !current);
    }
  };

  return (
    <section className="howto" id="how" aria-labelledby="howto-title">
      <h2 id="howto-title" className="mission-statement">
        {HOW_TO.heading}
      </h2>
      <p className="mission-body">{HOW_TO.body}</p>

      <div className="howto-stage" data-reveal>
        <div
          ref={screenRef}
          className={`howto-screen${running ? "" : " is-paused"}`}
          style={{ "--slide-time": `${HOW_TO.slideSeconds}s` } as CSSProperties}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
        >
          <span className="howto-screen-label" key={`label-${index}`}>
            {slide.step === null ? "Sarateal" : `Step ${slide.step + 1} of ${steps.length}`}
          </span>

          <HowToArt index={index} key={`art-${index}`} />

          <p className="howto-line" key={index}>
            {slide.text.split(" ").map((word, position) => (
              <span key={position}>
                <span className="howto-word" style={{ animationDelay: `${position * 70}ms` }}>
                  {word}
                </span>{" "}
              </span>
            ))}
          </p>

          <div className="howto-bar">
            <button
              type="button"
              className="howto-toggle"
              onClick={toggle}
              aria-label={finished ? "Play the walk-through again" : paused ? "Continue the walk-through" : "Pause the walk-through"}
            >
              <PlayGlyph playing={!paused && !finished} />
            </button>
            <div className="howto-ticks">
              {slides.map((entry, position) => (
                <button
                  key={entry.text}
                  type="button"
                  className={`howto-tick${position === index ? " is-active" : position < index ? " is-done" : ""}`}
                  onClick={() => show(position)}
                  aria-label={`Show part ${position + 1} of ${slides.length}`}
                  aria-current={position === index ? "step" : undefined}
                >
                  <span>
                    <span onAnimationEnd={position === index ? next : undefined} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <ol className="howto-steps">
          {steps.map((step, position) => {
            const target = slides.findIndex((entry) => entry.step === position);
            const status =
              slide.step === position ? " is-active" : slide.step !== null && position < slide.step ? " is-done" : "";

            return (
              <li key={step.title} className={`howto-step${status}`}>
                <button
                  type="button"
                  className="howto-step-button"
                  onClick={() => show(Math.max(0, target))}
                  aria-current={slide.step === position ? "step" : undefined}
                >
                  <span className="howto-step-number" aria-hidden="true">
                    {position + 1}
                  </span>
                  <span className="howto-step-text">
                    <strong>{step.title}</strong>
                    <span>{step.body}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="howto-foot">
        <a className="btn btn-primary" href={HOW_TO.cta.href}>
          {HOW_TO.cta.label}
          <AppIcon name="arrow" size={15} />
        </a>
      </div>
    </section>
  );
}
