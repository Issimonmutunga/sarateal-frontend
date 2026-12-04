import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);

  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** A quiet reminder that the app still works offline, and what does not. */
export function OfflineNotice() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  if (online) {
    return null;
  }

  return (
    <p className="offline-notice" role="status">
      <strong>You're offline.</strong> Your records are saved on this device. Weather, sign-in and the community
      come back when you reconnect.
    </p>
  );
}
