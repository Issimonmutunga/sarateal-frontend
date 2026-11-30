// Self-hosted, open-licence fonts (SIL OFL), bundled with the app.
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/fraunces/soft.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/flows.css";
import "./styles/explore.css";
import "./styles/records.css";
import "./styles/pages.css";
import "./styles/community.css";

import { useEffect, useState } from "react";

import { AboutPage } from "./components/AboutPage";
import { DevelopersPage } from "./components/DevelopersPage";
import { HeroSection } from "./components/HeroSection";
import { LegalPage } from "./components/LegalPage";
import { MissionSection } from "./components/MissionSection";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { STMOIWorkspace } from "./components/stmoi/STMOIWorkspace";
import { tabFromHash, type Route } from "./lib/journey";
import { PRIVACY, TERMS } from "./lib/legal";
import { ROUTE_META, type RoutePath } from "./lib/seo";

const ROUTE_PATHS: Record<Route, RoutePath> = {
  home: "/",
  app: "/app",
  developers: "/developers",
  about: "/about",
  terms: "/terms",
  privacy: "/privacy",
};

function parseRoute(location: { pathname: string; hash: string }): Route {
  // Real pages win over a stale hash: `/about#/app/matches` is the About
  // page, never the workspace — one active nav entry at a time.
  if (location.pathname === "/about" || location.hash === "#/about") {
    return "about";
  }

  if (location.pathname === "/terms") {
    return "terms";
  }

  if (location.pathname === "/privacy") {
    return "privacy";
  }

  if (location.pathname === "/developers" || location.hash === "#/developers") {
    return "developers";
  }

  if (location.pathname === "/app" || location.hash.startsWith("#/app")) {
    return "app";
  }

  return "home";
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location));

    window.addEventListener("popstate", onChange);
    window.addEventListener("hashchange", onChange);

    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  return route;
}

function App() {
  const route = useRoute();
  const routeMeta = ROUTE_META[ROUTE_PATHS[route]];

  useEffect(() => {
    document.title = routeMeta.title;
  }, [routeMeta.title]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelectorAll("[data-reveal]").forEach((node) => node.classList.add("is-revealed"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15 },
    );

    const targets = document.querySelectorAll("[data-reveal]");

    targets.forEach((node) => observer.observe(node));

    return () => observer.disconnect();
  }, [route]);

  return (
    <div className={route === "app" ? "site is-app" : "site"}>
      <SiteHeader route={route} />

      {route === "home" && (
        <main className="app-shell home-shell">
          <HeroSection />
          <MissionSection />
        </main>
      )}

      {route === "app" && (
        <main className="app-shell">
          <STMOIWorkspace initialTab={tabFromHash(window.location.hash) ?? "overview"} />
        </main>
      )}

      {route === "developers" && (
        <main className="app-shell">
          <DevelopersPage />
        </main>
      )}

      {route === "about" && (
        <main className="app-shell">
          <AboutPage />
        </main>
      )}

      {(route === "terms" || route === "privacy") && (
        <main className="app-shell">
          <LegalPage doc={route === "terms" ? TERMS : PRIVACY} />
        </main>
      )}

      <SiteFooter route={route} />
    </div>
  );
}

export default App;
