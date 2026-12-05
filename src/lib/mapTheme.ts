// Map styling shared by every Leaflet map. Colours mirror the CSS tokens in
// src/styles/base.css (Leaflet paints SVG paths, so it can't read CSS vars).

// Standard OpenStreetMap tiles (no API key). base.css washes them out to a
// pale grey with a CSS filter: the basemap is the ground, and everything
// Sarateal draws on it (pins, people) is the figure.
export const BASEMAP = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  options: {
    maxZoom: 15,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
};

export const MAP_COLORS = {
  signal: {
    "strong-entry": { fill: "#1f7a3d", stroke: "#0f4a23" },
    promising: { fill: "#b07c00", stroke: "#6e4d00" },
    avoid: { fill: "#8a8a8a", stroke: "#4d4d4d" },
    "insufficient-data": { fill: "#b3261e", stroke: "#6f1711" },
  },
  market: { fill: "rgba(0, 0, 0, 0.25)", stroke: "rgba(0, 0, 0, 0.55)" },
  selected: "#000000",
  // People online: solid black with a white halo so a dot reads on any tile.
  people: { dot: "#000000", halo: "#ffffff", outline: "rgba(0, 0, 0, 0.28)" },
  // The person looking at the map: the same ink, bigger, with a ring.
  you: { dot: "#000000", ring: "rgba(0, 0, 0, 0.45)" },
} as const;

// The map never zooms in past the size of the squares people are counted
// in: a closer view would suggest a precision the data does not have.
export const MAP_VIEW = {
  center: [-0.4, 37.4] as [number, number],
  zoom: 6,
  minZoom: 4,
  maxZoom: 11,
} as const;
