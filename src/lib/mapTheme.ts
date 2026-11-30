// Map styling shared by every Leaflet map. Colours mirror the CSS tokens in
// src/styles/base.css (Leaflet paints SVG paths, so it can't read CSS vars).

// Standard OpenStreetMap tiles (no API key). base.css darkens them with a
// CSS filter so they sit inside the moss theme.
export const BASEMAP = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  options: {
    maxZoom: 15,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
};

export const MAP_COLORS = {
  signal: {
    "strong-entry": { fill: "#a9cd96", stroke: "#d6e6cb" },
    promising: { fill: "#d4b26b", stroke: "#ebd9b0" },
    avoid: { fill: "#a5a291", stroke: "#d0cdbf" },
    "insufficient-data": { fill: "#d98d79", stroke: "#eccabf" },
  },
  market: { fill: "rgba(236, 230, 216, 0.3)", stroke: "rgba(236, 230, 216, 0.45)" },
  selected: "#e8dcba",
} as const;
