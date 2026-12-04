// Registers the service worker that lets the app open without a connection.
// It is only built into production (`dist/sw.js`, written by
// `scripts/prerender.ts`), so development is never served stale files.

const env = (import.meta as { env?: { PROD?: boolean } }).env;

export function registerServiceWorker(): void {
  if (!env?.PROD || !("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Unsupported or blocked (private mode, old browser): the site still
      // works online exactly as before.
    });
  });
}
