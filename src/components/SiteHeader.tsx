import { useEffect, useState } from "react";

import { useLiveDexie } from "../hooks/useDexie";
import { useReturningUser } from "../hooks/useReturningUser";
import { useCommunity } from "../lib/community";
import { db, getRole, saveRole, type UserRole } from "../lib/db";
import {
  PRIMARY_SECTIONS,
  openHelp,
  ROLE_COPY,
  ROLE_EVENT,
  ROLE_ORDER,
  sectionById,
  sectionFor,
  sectionHref,
  tabFromHash,
  type Route,
  type SectionId,
} from "../lib/journey";
import { openSignIn, shortMemberTag, useSession } from "../lib/session";
import { AppIcon } from "./AppIcon";
import { HelpDialog } from "./HelpDialog";
import { OnlineNow } from "./OnlineNow";
import { SaratealLogo } from "./SaratealLogo";
import { SignInDialog } from "./SignInDialog";

interface SiteHeaderProps {
  route: Route;
}

function useHash(): string {
  const [hash, setHash] = useState<string>(() => window.location.hash);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);

    window.addEventListener("hashchange", onHash);

    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return hash;
}

function useRole(): [UserRole | null, (next: UserRole) => void] {
  const [role, setRole] = useState<UserRole | null>(null);

  useEffect(() => {
    const onRole = () => void getRole().then(setRole);

    onRole();
    window.addEventListener(ROLE_EVENT, onRole);

    return () => window.removeEventListener(ROLE_EVENT, onRole);
  }, []);

  const change = (next: UserRole) => {
    setRole(next);
    void saveRole(next).then(() => window.dispatchEvent(new Event(ROLE_EVENT)));
  };

  return [role, change];
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "S"
  );
}

export function SiteHeader({ route }: SiteHeaderProps) {
  const hash = useHash();
  const [role, setRole] = useRole();
  const [menuOpen, setMenuOpen] = useState(false);
  const returning = useReturningUser();
  const { session, name } = useSession();
  const community = useCommunity();
  const { value: openMatches = 0 } = useLiveDexie(
    () => db.matches.filter((match) => match.status === "open" && !match.dismissed).count(),
    [],
  );

  useEffect(() => {
    if (!menuOpen) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const inApp = route === "app";
  const activeTab = inApp ? (tabFromHash(hash) ?? "overview") : null;
  const activeSection: SectionId | null = activeTab ? sectionFor(activeTab).id : null;
  const unread =
    Object.values(community.joined).reduce((sum, room) => sum + room.unread, 0) +
    Object.values(community.threads).reduce((sum, thread) => sum + thread.unread, 0);
  const badges: Partial<Record<SectionId, number>> = { deals: openMatches, community: unread };
  const memberLabel = session ? `${name || "Member"}#${shortMemberTag(session.memberId)}` : null;
  const close = () => setMenuOpen(false);

  const sectionLink = (id: SectionId, className: string, short = false) => {
    const section = sectionById(id);
    const isActive = activeSection === id;
    const badge = badges[id] ?? 0;

    return (
      <a
        key={id}
        href={inApp ? sectionHref(id) : `/app${sectionHref(id)}`}
        className={`${className}${isActive ? " is-active" : ""}`}
        aria-current={isActive ? "page" : undefined}
        onClick={close}
      >
        <span className="nav-icon">
          <AppIcon name={section.icon} size={19} />
          {badge > 0 && (
            <span className="notif-dot" aria-label={`${badge} new`}>
              {badge > 9 ? "9+" : badge}
            </span>
          )}
          {id === "community" && community.status === "online" && <span className="nav-online-dot" aria-label="You're online" />}
        </span>
        <span className="nav-label">{short ? (section.shortLabel ?? section.label) : section.label}</span>
      </a>
    );
  };

  const account = session ? (
    <a className="account-chip is-signed-in" href="/app#/app/settings" title="Account and privacy">
      <span className="account-avatar" aria-hidden="true">
        {initials(name)}
      </span>
      <span className="account-chip-label">{memberLabel}</span>
    </a>
  ) : (
    <button type="button" className="account-chip" onClick={openSignIn}>
      <AppIcon name="phone" size={16} />
      <span className="account-chip-label">Sign in</span>
    </button>
  );

  const menuSheet = menuOpen && (
    <div className="menu-sheet-layer" role="presentation">
      <button type="button" className="menu-sheet-backdrop" aria-label="Close menu" onClick={close} />
      <aside className="menu-sheet" role="dialog" aria-label="Menu">
        <div className="menu-sheet-head">
          <SaratealLogo size="nav" />
          <button type="button" className="icon-button" aria-label="Close menu" onClick={close}>
            <AppIcon name="x" />
          </button>
        </div>
        <div className="menu-sheet-body">
          <div className="menu-section">
            <span className="menu-section-label">Go to</span>
            {PRIMARY_SECTIONS.map((id) => sectionLink(id, "menu-link"))}
            {sectionLink("settings", "menu-link")}
          </div>
          {inApp && (
            <div className="menu-section">
              <span className="menu-section-label">I am…</span>
              <div className="role-choices" role="group" aria-label="I am…">
                {ROLE_ORDER.map((candidate) => (
                  <button
                    key={candidate}
                    type="button"
                    className={`filter-chip${role === candidate ? " is-active" : ""}`}
                    aria-pressed={role === candidate}
                    onClick={() => setRole(candidate)}
                  >
                    {ROLE_COPY[candidate].short}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="menu-section">
            <span className="menu-section-label">More</span>
            <button
              type="button"
              className="menu-plain-link"
              onClick={() => {
                close();
                openHelp();
              }}
            >
              How it works
            </button>
            <a className="menu-plain-link" href="/about">
              About Sarateal
            </a>
            <a className="menu-plain-link" href="/developers">
              Developers
            </a>
            <a className="menu-plain-link" href="/terms">
              Terms of use
            </a>
            <a className="menu-plain-link" href="/privacy">
              Privacy policy
            </a>
            {inApp && (
              <a className="menu-plain-link" href="/">
                Sarateal website
              </a>
            )}
          </div>
        </div>
      </aside>
    </div>
  );

  if (!inApp) {
    return (
      <>
        <header className="site-header">
          <div className="site-header-inner">
            <a className="brand" href="/" aria-label="Sarateal home page">
              <SaratealLogo size="nav" />
            </a>
            <nav className="site-nav" aria-label="Main navigation">
              <button type="button" className="site-nav-link" onClick={openHelp}>
                How it works
              </button>
              <a href="/about" className={`site-nav-link${route === "about" ? " is-active" : ""}`}>
                About
              </a>
              <a href="/developers" className={`site-nav-link${route === "developers" ? " is-active" : ""}`}>
                Developers
              </a>
            </nav>
            <div className="site-header-actions">
              <a className="btn btn-primary btn-sm" href="/app">
                {returning ? "Go to my workspace" : "Open the app"}
              </a>
              <button
                type="button"
                className="icon-button menu-toggle"
                aria-label="Menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <AppIcon name="menu" />
              </button>
            </div>
          </div>
        </header>
        {menuSheet}
        <HelpDialog />
        <SignInDialog />
      </>
    );
  }

  return (
    <>
      <aside className="app-sidebar" aria-label="Workspace menu">
        <a className="brand" href="/" aria-label="Sarateal website">
          <SaratealLogo size="nav" />
        </a>
        <a className="btn btn-primary sidebar-add" href="#/app/enter">
          <AppIcon name="plus" size={17} />
          Add a record
        </a>
        <div className="sidebar-presence">
          <OnlineNow variant="pill" href="#/app/community" />
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {PRIMARY_SECTIONS.map((id) => sectionLink(id, "sidebar-link"))}
        </nav>
        <div className="sidebar-foot">
          {sectionLink("settings", "sidebar-link")}
          <button type="button" className="sidebar-link" onClick={openHelp}>
            <span className="nav-icon">
              <AppIcon name="help" size={19} />
            </span>
            <span className="nav-label">How it works</span>
          </button>
          <div className="sidebar-account">{account}</div>
        </div>
      </aside>

      <header className="app-topbar">
        <button type="button" className="icon-button menu-toggle" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
          <AppIcon name="menu" />
        </button>
        <a className="brand topbar-brand" href="/" aria-label="Sarateal website">
          <SaratealLogo size="nav" />
        </a>
        <div className="app-topbar-actions">
          <span className="topbar-presence">
            <OnlineNow variant="pill" href="#/app/community" />
          </span>
          <button type="button" className="icon-button" aria-label="Help: how Sarateal works" title="How it works" onClick={openHelp}>
            <AppIcon name="help" />
          </button>
          {account}
        </div>
      </header>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {sectionLink("home", "mobile-link", true)}
        {sectionLink("explore", "mobile-link", true)}
        <a className="mobile-add" href="#/app/enter" aria-label="Add a record">
          <span className="mobile-add-inner" aria-hidden="true">
            <AppIcon name="plus" />
          </span>
        </a>
        {sectionLink("deals", "mobile-link", true)}
        {sectionLink("records", "mobile-link", true)}
        {sectionLink("community", "mobile-link", true)}
      </nav>

      {menuSheet}
      <HelpDialog />
      <SignInDialog />
    </>
  );
}
