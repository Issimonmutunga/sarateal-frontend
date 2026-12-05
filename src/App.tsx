import "./styles/base.css";
import "./styles/shell.css";
import "./styles/flows.css";
import "./styles/explore.css";
import "./styles/records.css";
import "./styles/pages.css";
import "./styles/community.css";
import "./styles/motion.css";

import { Suspense, lazy, useEffect, useState } from "react";

import { DifferenceSection } from "./components/DifferenceSection";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { HeroSection } from "./components/HeroSection";
import { HowToSection } from "./components/HowToSection";
import { MissionSection } from "./components/MissionSection";
import { NotFoundPage } from "./components/NotFoundPage";
import { OfflineNotice } from "./components/OfflineNotice";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { DEFAULT_TAB, tabFromHash, type Route } from "./lib/journey";
import { PRIVACY, TERMS } from "./lib/legal";
import { NOT_FOUND, ROUTE_META, type RoutePath } from "./lib/seo";

// Each page beyond the landing page is its own chunk, so a first-time
// visitor on a slow connection only downloads what they open.
const STMOIWorkspace = lazy(() =>
  import("./components/stmoi/STMOIWorkspace").then((module) => ({ default: module.STMOIWorkspace })),
);
const AboutPage = lazy(() => import("./components/AboutPage").then((module) => ({ default: module.AboutPage })));
const DevelopersPage = lazy(() =>
  import("./components/DevelopersPage").then((module) => ({ default: module.DevelopersPage })),
);
const LegalPage = lazy(() => import("./components/LegalPage").then((module) => ({ default: module.LegalPage })));

const ROUTE_PATHS: Record<Exclude<Route, "notfound">, RoutePath> = {
  home: "/",
  app: "/app",
  developers: "/developers",
  about: "/about",
  terms: "/terms",
  privacy: "/privacy",
};

const PAGE_BY_PATH: Record<string, Route> = {
  "/": "home",
  "/index.html": "home",
  "/app": "app",
  "/about": "about",
  "/developers": "developers",
  "/terms": "terms",
  "/privacy": "privacy",
};

function parseRoute(location: { pathname: string; hash: string }): Route {
  const pathname = location.pathname.replace(/(\.html|\/)$/, "") || "/";
  const page = PAGE_BY_PATH[location.pathname] ?? PAGE_BY_PATH[pathname];

  // Real pages win over a stale hash: `/about#/app/matches` is the About
  // page, never the workspace — one active nav entry at a time.
  if (page && page !== "home") {
    return page;
  }

  if (!page) {
    return "notfound";
  }

  // Links from before the site had real paths: `/#/app/matches` and friends.
  if (location.hash === "#/about") {
    return "about";
  }

  if (location.hash === "#/developers") {
    return "developers";
  }

  if (location.hash.startsWith("#/app")) {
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
  const title = route === "notfound" ? NOT_FOUND.title : ROUTE_META[ROUTE_PATHS[route]].title;

  useEffect(() => {
    document.title = title;
  }, [title]);

  // Scroll reveal. Pages beyond the landing page load a moment after the
  // route changes, so new nodes are picked up as they are added: otherwise a
  // lazily loaded page would stay hidden for good.
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = still
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target.classList.add("is-revealed");
                observer?.unobserve(entry.target);
              }
            }
          },
          { threshold: 0.15 },
        );

    const collect = () => {
      document.querySelectorAll("[data-reveal]:not(.is-revealed)").forEach((node) => {
        if (observer) {
          observer.observe(node);
        } else {
          node.classList.add("is-revealed");
        }
      });
    };

    collect();

    const added = new MutationObserver(collect);

    added.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      added.disconnect();
    };
  }, []);

  return (
    <div className={route === "app" ? "site is-app" : "site"}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader route={route} />
      <OfflineNotice />

      <ErrorBoundary resetKey={route}>
        <Suspense fallback={<main className="app-shell" id="main" aria-busy="true" />}>

      {route === "home" && (
        <main className="app-shell home-shell" id="main">
          <HeroSection />
          <HowToSection />
          <DifferenceSection />
          <MissionSection />
        </main>
      )}

      {route === "app" && (
        <main className="app-shell" id="main">
          <STMOIWorkspace initialTab={tabFromHash(window.location.hash) ?? DEFAULT_TAB} />
        </main>
      )}

      {route === "developers" && (
        <main className="app-shell" id="main">
          <DevelopersPage />
        </main>
      )}

      {route === "about" && (
        <main className="app-shell" id="main">
          <AboutPage />
        </main>
      )}

      {(route === "terms" || route === "privacy") && (
        <main className="app-shell" id="main">
          <LegalPage doc={route === "terms" ? TERMS : PRIVACY} />
        </main>
      )}

      {route === "notfound" && (
        <main className="app-shell" id="main">
          <NotFoundPage />
        </main>
      )}
        </Suspense>
      </ErrorBoundary>

      <SiteFooter route={route} />
    </div>
  );
}

export default App;
