// One source of truth for how a person moves through the workspace.
// Twelve tools collapse into four plain-language sections; anything that
// used to be its own sidebar entry now lives as a tab inside a section.

import type { IconName } from "../components/AppIcon";
import type { UserRole } from "./db";

export type Tab =
  | "overview"
  | "markets"
  | "opportunity"
  | "matches"
  | "signals"
  | "insights"
  | "supply"
  | "demand"
  | "prices"
  | "exports"
  | "sensitivity"
  | "enter"
  | "community"
  | "settings";

export type Route = "home" | "app" | "developers" | "about" | "terms" | "privacy" | "notfound";

export type SectionId = "home" | "explore" | "deals" | "records" | "community" | "settings" | "add";

export interface SectionTab {
  id: Tab;
  label: string;
}

export interface Section {
  id: SectionId;
  label: string;
  shortLabel?: string;
  icon: IconName;
  title: string;
  sub: string;
  tabs: SectionTab[];
}

export const SECTIONS: Section[] = [
  {
    id: "home",
    label: "Home",
    icon: "home",
    title: "Home",
    sub: "Your next steps and best opportunities.",
    tabs: [{ id: "overview", label: "Home" }],
  },
  {
    id: "explore",
    label: "Opportunities",
    shortLabel: "Explore",
    icon: "converge",
    title: "Opportunities",
    sub: "Where to sell or buy — based on real records.",
    tabs: [
      { id: "opportunity", label: "Map" },
      { id: "insights", label: "Top picks" },
      { id: "markets", label: "All markets" },
      { id: "signals", label: "Weather & changes" },
    ],
  },
  {
    id: "deals",
    label: "My deals",
    shortLabel: "Deals",
    icon: "bag",
    title: "My deals",
    sub: "Good opportunities land here. Track each one from first contact to a closed deal.",
    tabs: [{ id: "matches", label: "Deals" }],
  },
  {
    id: "records",
    label: "Records",
    icon: "book",
    title: "Records",
    sub: "Everything you have added on this device.",
    tabs: [
      { id: "supply", label: "For sale" },
      { id: "demand", label: "Wanted" },
      { id: "prices", label: "Prices" },
      { id: "exports", label: "Backup & restore" },
    ],
  },
  {
    id: "community",
    label: "Community",
    shortLabel: "Talk",
    icon: "chat",
    title: "Community",
    sub: "Talk with farmers and buyers who are online right now. Nothing is saved.",
    tabs: [{ id: "community", label: "Live" }],
  },
  {
    id: "settings",
    label: "Settings",
    icon: "user",
    title: "Settings",
    sub: "Your account, privacy and preferences.",
    tabs: [
      { id: "settings", label: "Account & privacy" },
      { id: "sensitivity", label: "Scoring rules (advanced)" },
    ],
  },
  {
    id: "add",
    label: "Add",
    icon: "plus",
    title: "Add a record",
    sub: "",
    tabs: [{ id: "enter", label: "Add" }],
  },
];

// In the order a person actually moves: see where things stand, find an
// opportunity, follow the deal, talk to people, then look after the records.
export const PRIMARY_SECTIONS: SectionId[] = ["home", "explore", "deals", "community", "records"];

export interface NextStep {
  title: string;
  body: string;
  cta: string;
  href: string;
}

/** Where each screen leads, so no screen is a dead end. */
export const NEXT_STEP: Partial<Record<Tab, NextStep>> = {
  opportunity: {
    title: "Found a good place?",
    body: "Good opportunities are saved to My deals, ready for you to call and agree a price.",
    cta: "Go to My deals",
    href: "#/app/matches",
  },
  insights: {
    title: "See them on the map",
    body: "The map shows where each pick is and who is online nearby.",
    cta: "Open the map",
    href: "#/app/opportunity",
  },
  markets: {
    title: "Which of these is worth the trip?",
    body: "The map scores each place from your records and the weather.",
    cta: "Open the map",
    href: "#/app/opportunity",
  },
  signals: {
    title: "See what this changes",
    body: "Weather and price changes feed straight into the scores on the map.",
    cta: "Open the map",
    href: "#/app/opportunity",
  },
  matches: {
    title: "Want to ask around first?",
    body: "Farmers and buyers who are online right now are in the community.",
    cta: "Open the community",
    href: "#/app/community",
  },
  community: {
    title: "Heard a price or an offer?",
    body: "Write it down while it is fresh. Each record makes your scores more sure.",
    cta: "Add a record",
    href: "#/app/enter",
  },
  supply: {
    title: "See where this could sell",
    body: "Your records are scored against every market on the map.",
    cta: "Find opportunities",
    href: "#/app/opportunity",
  },
  demand: {
    title: "See where to source it",
    body: "Your records are scored against every market on the map.",
    cta: "Find opportunities",
    href: "#/app/opportunity",
  },
  prices: {
    title: "See what these prices mean",
    body: "Prices you log sharpen the scores for the same product and county.",
    cta: "Find opportunities",
    href: "#/app/opportunity",
  },
};

export const ALL_TABS: Tab[] = SECTIONS.flatMap((section) => section.tabs.map((tab) => tab.id));

export function sectionFor(tab: Tab): Section {
  return SECTIONS.find((section) => section.tabs.some((entry) => entry.id === tab)) ?? SECTIONS[0];
}

export function sectionById(id: SectionId): Section {
  return SECTIONS.find((section) => section.id === id) ?? SECTIONS[0];
}

export function sectionHref(id: SectionId): string {
  return `#/app/${sectionById(id).tabs[0].id}`;
}

/** Where the app opens when the address names no screen: the main map. */
export const DEFAULT_TAB: Tab = "opportunity";

export function tabFromHash(hash: string): Tab | null {
  const match = /^#\/app\/([a-z]+)/.exec(hash);

  if (!match) {
    return null;
  }

  return ALL_TABS.find((tab) => tab === match[1]) ?? null;
}

export function roleFromHash(hash: string): UserRole | null {
  const match = /[?&]role=(farmer|buyer|observer)/.exec(hash);

  return match ? (match[1] as UserRole) : null;
}

export const ROLE_COPY: Record<UserRole, { label: string; short: string; body: string; icon: IconName }> = {
  farmer: {
    label: "I sell produce",
    short: "Seller",
    body: "Farmer, trader or co-op. Find where buyers need what you grow.",
    icon: "box",
  },
  buyer: {
    label: "I buy produce",
    short: "Buyer",
    body: "Shop, school, processor or trader. Find where to source supply.",
    icon: "cart",
  },
  observer: {
    label: "I'm just looking",
    short: "Explorer",
    body: "Browse markets, prices and opportunities. No records needed.",
    icon: "search",
  },
};

export const ROLE_ORDER: UserRole[] = ["farmer", "buyer", "observer"];

export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();

  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const HOME_SUB: Record<UserRole, string> = {
  farmer: "Here's where your produce could sell best.",
  buyer: "Here's where you could source what you need.",
  observer: "Here's what's happening in the markets.",
};

export function homeSubtitle(role: UserRole | null): string {
  return role ? HOME_SUB[role] : "Your next steps and best opportunities.";
}

export const ROLE_EVENT = "sarateal:role";
export const HELP_EVENT = "sarateal:help";

export function openHelp(): void {
  window.dispatchEvent(new Event(HELP_EVENT));
}
