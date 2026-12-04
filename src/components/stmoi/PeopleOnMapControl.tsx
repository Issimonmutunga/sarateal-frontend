import { useState } from "react";

import { cellWidthKm } from "../../lib/cells";
import { hideMeFromMap, showMeOnMap, useWhereabouts } from "../../lib/whereabouts";
import { AppIcon } from "../AppIcon";

interface PeopleOnMapControlProps {
  /** People drawn as dots right now (areas with only "a few" add nothing). */
  peopleShown: number;
  areasShown: number;
  onShowSquare?: (cell: string) => void;
}

/**
 * The line under a map that says who is on it and lets the person join or
 * leave. Nobody is on the map unless they choose to be here.
 */
export function PeopleOnMapControl({ peopleShown, areasShown, onShowSquare }: PeopleOnMapControlProps) {
  const whereabouts = useWhereabouts();
  const [choosing, setChoosing] = useState(false);
  const sharing = whereabouts.mode !== "off" && whereabouts.cell !== null;

  const summary =
    areasShown === 0
      ? "Nobody is showing on the map right now."
      : peopleShown === 0
        ? "A few people are online, shown as shaded areas."
        : `About ${peopleShown} ${peopleShown === 1 ? "person" : "people"} online on the map.`;

  const choose = (mode: "near" | "wide") => {
    setChoosing(false);
    void showMeOnMap(mode);
  };

  return (
    <div className="om-people" aria-live="polite">
      <p className="om-people-summary">
        <span className="om-key-person" aria-hidden="true" />
        <span>
          <strong>{summary}</strong>{" "}
          <span className="muted">Dots are placed roughly, never on a person's real spot.</span>
        </span>
      </p>

      {sharing ? (
        <div className="om-people-actions">
          <span className="om-people-state">
            <AppIcon name="check" size={14} />
            You are shown in a square about {Math.max(1, Math.round(cellWidthKm(whereabouts.cell as string)))} km wide
          </span>
          {onShowSquare && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onShowSquare(whereabouts.cell as string)}>
              See my square
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void hideMeFromMap()}>
            Stop showing me
          </button>
        </div>
      ) : choosing ? (
        <div className="om-people-choices" role="group" aria-label="How closely to show you">
          <button type="button" className="om-people-choice" onClick={() => choose("near")}>
            <strong>My area</strong>
            <span>A square about 5 km wide</span>
          </button>
          <button type="button" className="om-people-choice" onClick={() => choose("wide")}>
            <strong>My wider region</strong>
            <span>A square about 80 km wide</span>
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChoosing(false)}>
            Cancel
          </button>
          <p className="om-people-note muted">
            Your phone works out the square and sends only the square. Your exact spot never leaves the phone, and you
            only appear once enough other people are in the same square.
          </p>
        </div>
      ) : (
        <div className="om-people-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setChoosing(true)} disabled={whereabouts.busy}>
            <AppIcon name="pin" size={14} />
            {whereabouts.busy ? "Finding your area…" : "Show me on the map"}
          </button>
        </div>
      )}

      {whereabouts.problem && <p className="om-people-problem">{whereabouts.problem}</p>}
    </div>
  );
}
