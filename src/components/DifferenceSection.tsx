import { DIFFERENCE } from "../lib/seo";
import { AppIcon } from "./AppIcon";

function Meter({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="difference-meter">
      <span className="difference-meter-label">{label}</span>
      <span
        className={`difference-meter-track is-${tone}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <span style={{ width: `${value}%` }} />
      </span>
      <span className="difference-meter-value" aria-hidden="true">
        {value}
      </span>
    </div>
  );
}

export function DifferenceSection() {
  const { example } = DIFFERENCE;

  return (
    <section className="difference" id="different" aria-labelledby="difference-title">
      <h2 id="difference-title" className="mission-statement">
        {DIFFERENCE.heading}
      </h2>
      <p className="mission-body">{DIFFERENCE.body}</p>

      <figure className="difference-example" data-reveal>
        <figcaption>
          <span className="difference-example-caption">{example.caption}</span>
          <strong>{example.heading}</strong>
        </figcaption>
        <ul className="difference-cards">
          {example.cards.map((card) => (
            <li key={card.evidence} className={`difference-card is-${card.tone}`}>
              <span className="difference-card-evidence">{card.evidence}</span>
              <Meter label={example.opportunityLabel} value={card.opportunity} tone="opportunity" />
              <Meter label={example.confidenceLabel} value={card.confidence} tone={card.tone} />
              <strong className="difference-card-signal">{card.signal}</strong>
              <span className="difference-card-advice">{card.advice}</span>
            </li>
          ))}
        </ul>
        <p className="difference-footnote">{example.footnote}</p>
      </figure>

      <ol className="difference-list">
        {DIFFERENCE.points.map((point, index) => (
          <li key={point.title} className="difference-row" data-reveal>
            <span className="mission-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3>{point.title}</h3>
            <p className="difference-usual">
              <span className="difference-tag">{DIFFERENCE.usualLabel}</span>
              {point.usual}
            </p>
            <p className="difference-here">
              <span className="difference-tag">{DIFFERENCE.hereLabel}</span>
              {point.here}
            </p>
          </li>
        ))}
      </ol>

      <a className="btn btn-secondary" href={DIFFERENCE.cta.href}>
        {DIFFERENCE.cta.label}
        <AppIcon name="arrow" size={15} />
      </a>
    </section>
  );
}
