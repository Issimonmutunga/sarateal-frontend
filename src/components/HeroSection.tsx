import { useReturningUser } from "../hooks/useReturningUser";
import { HERO, HERO_TILES, HOW_TO } from "../lib/seo";
import { AppIcon } from "./AppIcon";

function Lines({ text }: { text: string }) {
  const lines = text.split("\n");

  return (
    <>
      {lines.map((line, index) => (
        <span key={index} className="hero-line">
          {line}
          {index < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  );
}

export function HeroSection() {
  const returning = useReturningUser();

  return (
    <section className="home-hero" id="hero" data-reveal>
      <div className="home-hero-copy">
        {returning && (
          <a className="welcome-back" href="/app">
            Welcome back — continue to your workspace
            <AppIcon name="arrow" size={15} />
          </a>
        )}
        <h1>
          <Lines text={HERO.headline} />
        </h1>
        <p className="home-hero-text">{HERO.text}</p>
        <div className="hero-paths">
          <a className="btn btn-primary" href={HERO.primaryCta.href}>
            {HERO.primaryCta.label}
          </a>
          <a className="btn btn-secondary" href={HERO.secondaryCta.href}>
            {HERO.secondaryCta.label}
          </a>
        </div>
        <a className="hero-watch" href="#how">
          <span className="hero-watch-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
          {HOW_TO.watchLabel}
        </a>
      </div>

      <div className="hero-tiles">
        {HERO_TILES.map((tile) => (
          <a key={tile.title} className="hero-tile" href={tile.href}>
            <span className="hero-tile-stage" aria-hidden="true">
              <img src={tile.photo} alt="" width={640} height={480} decoding="async" />
              <span className="hero-tile-icon">
                <AppIcon name={tile.icon} size={18} />
              </span>
            </span>
            <span className="hero-tile-text">
              <strong>{tile.title}</strong>
              <span>{tile.caption}</span>
            </span>
            <span className="hero-tile-go" aria-hidden="true">
              <AppIcon name="arrow" size={15} />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
