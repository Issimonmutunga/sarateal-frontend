import { MISSION } from "../lib/seo";
import { OnlineNow } from "./OnlineNow";
import { SitePhoto } from "./SitePhoto";

export function MissionSection({ showPresence = true, showPhoto = true }: { showPresence?: boolean; showPhoto?: boolean }) {
  return (
    <section className="mission" id="mission" aria-labelledby="mission-title" data-reveal>
      <h2 id="mission-title" className="mission-statement">
        {MISSION.statement}
      </h2>
      <p className="mission-body">{MISSION.body}</p>
      {showPhoto && <SitePhoto photo={MISSION.photo} />}
      <ol className="mission-principles">
        {MISSION.principles.map((principle, index) => (
          <li key={principle.title}>
            <span className="mission-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <strong>{principle.title}</strong>
            <span>{principle.body}</span>
          </li>
        ))}
      </ol>
      {showPresence && <OnlineNow />}
    </section>
  );
}
