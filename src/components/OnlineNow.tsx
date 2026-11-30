import { usePresence } from "../lib/presence";
import { AppIcon } from "./AppIcon";

interface OnlineNowProps {
  variant?: "pill" | "line";
  // Where "say hello" leads; null hides the link (e.g. already in the community).
  href?: string | null;
}

// "N people here now · M in the community", with a way to reach them.
export function OnlineNow({ variant = "line", href = "/app#/app/community" }: OnlineNowProps) {
  const counts = usePresence();

  if (!counts) {
    return null;
  }

  const here = Math.max(counts.active, 1);
  const people = `${here} ${here === 1 ? "person" : "people"} here now`;

  if (variant === "pill") {
    return (
      <a className="online-now is-pill" href={href ?? "#/app/community"} title={`${people}. ${counts.inCommunity} in the community. Say hello.`}>
        <span className="online-now-dot" aria-hidden="true" />
        <span className="online-now-count">{here}</span>
        <span className="online-now-label">online</span>
      </a>
    );
  }

  return (
    <p className="online-now is-line">
      <span className="online-now-dot" aria-hidden="true" />
      <span>
        {people}
        {counts.inCommunity > 0 && (
          <>
            {" · "}
            {counts.inCommunity} in the community
          </>
        )}
      </span>
      {href && (
        <a className="text-link" href={href}>
          <AppIcon name="chat" size={16} wash={false} />
          Say hello
        </a>
      )}
    </p>
  );
}
