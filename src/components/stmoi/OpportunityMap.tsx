import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { cellBounds, cellWidthKm, dotsFor, groupForZoom } from "../../lib/cells";
import { BASEMAP, MAP_COLORS, MAP_VIEW } from "../../lib/mapTheme";
import { usePeopleCells } from "../../lib/presence";
import { productIconSvg } from "../../lib/productIcons";
import { useWhereabouts } from "../../lib/whereabouts";
import { PeopleOnMapControl } from "./PeopleOnMapControl";

import type { OpportunityCell } from "../../engine/types";
import type { EntrySignal } from "../../engine/types";
import type { County, Market } from "../../types/api";

interface OpportunityMapProps {
  cells: OpportunityCell[];
  counties: County[];
  markets: Market[];
  selectedLocation: string | null;
  onSelect: (location: string | null) => void;
}

interface LocationBucket {
  locationName: string;
  latitude: number;
  longitude: number;
  cells: OpportunityCell[];
  bestSignal: EntrySignal;
  bestOpportunity: number;
}

const PIN_MIN = 34;
const PIN_MAX = 58;
// Roughly 15 km: closer places would overlap at the country-wide zoom.
const NEAR_DEGREES = 0.14;

function clamp(value: number | null | undefined): number {
  return Math.max(0, Math.min(100, value ?? 0));
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// The crop shown on the pin: best signal first, then highest opportunity.
function leadCell(bucket: LocationBucket): OpportunityCell {
  return [...bucket.cells].sort(
    (a, b) =>
      SIGNAL_RANK[a.entrySignal] - SIGNAL_RANK[b.entrySignal] || clamp(b.opportunity) - clamp(a.opportunity),
  )[0];
}

// Pin encoding: icon = crop, size = opportunity, ring colour = entry
// signal, ring arc = confidence (a full ring is 100).
function pinMarkup(bucket: LocationBucket, lead: OpportunityCell, size: number, selected: boolean, labelled: boolean): string {
  const confidence = Math.round(clamp(lead.confidence));
  const iconSize = Math.round(size * 0.48);
  const extra = bucket.cells.length - 1;

  return [
    `<div class="om-pin is-${lead.entrySignal}${selected ? " is-selected" : ""}" style="--pin:${size}px">`,
    '<svg class="om-pin-ring" viewBox="0 0 44 44" aria-hidden="true">',
    '<circle class="om-pin-track" cx="22" cy="22" r="19.5" pathLength="100"/>',
    `<circle class="om-pin-arc" cx="22" cy="22" r="19.5" pathLength="100" stroke-dasharray="${confidence} 100"/>`,
    "</svg>",
    `<span class="om-pin-face">${productIconSvg(lead.productName, { size: iconSize, wash: false })}</span>`,
    extra > 0 ? `<span class="om-pin-more">+${extra}</span>` : "",
    labelled ? `<span class="om-pin-label">${esc(lead.productName)}</span>` : "",
    "</div>",
  ].join("");
}

function tooltipMarkup(bucket: LocationBucket): string {
  const rows = [...bucket.cells]
    .sort((a, b) => clamp(b.opportunity) - clamp(a.opportunity))
    .slice(0, 5)
    .map(
      (cell) =>
        `<span class="om-tip-row">${productIconSvg(cell.productName, { size: 16, wash: false })}` +
        `<span class="om-tip-name">${esc(cell.productName)}</span>` +
        `<span class="om-tip-num">${cell.opportunity === null ? "—" : Math.round(cell.opportunity)}</span>` +
        `<span class="om-tip-num is-conf">${Math.round(clamp(cell.confidence))}</span></span>`,
    )
    .join("");

  return (
    `<strong class="om-tip-place">${esc(bucket.locationName)}</strong>` +
    '<span class="om-tip-head"><span></span><span></span><span>Opp.</span><span>Conf.</span></span>' +
    rows
  );
}

const SIGNAL_RANK: Record<EntrySignal, number> = {
  "strong-entry": 0,
  promising: 1,
  avoid: 2,
  "insufficient-data": 3,
};

function countyLookup(counties: County[]): Map<string, [number, number]> {
  const lookup = new Map<string, [number, number]>();

  for (const county of counties) {
    if (county.latitude != null && county.longitude != null) {
      lookup.set(county.name, [county.latitude, county.longitude]);
    }
  }

  return lookup;
}

export function OpportunityMap({
  cells,
  counties,
  markets,
  selectedLocation,
  onSelect,
}: OpportunityMapProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const peopleRef = useRef<L.LayerGroup | null>(null);
  const people = usePeopleCells();
  const whereabouts = useWhereabouts();
  const [zoom, setZoom] = useState<number>(MAP_VIEW.zoom);

  const locations = useMemo<LocationBucket[]>(() => {
    const countyCoords = countyLookup(counties);
    const buckets = new Map<string, LocationBucket>();

    for (const cell of cells) {
      let latitude = cell.latitude;
      let longitude = cell.longitude;

      if (latitude === null || longitude === null) {
        const coord = countyCoords.get(cell.county);

        if (coord) {
          latitude = coord[0];
          longitude = coord[1];
        }
      }

      if (latitude === null || longitude === null) {
        continue;
      }

      const existing = buckets.get(cell.locationName);

      if (existing) {
        existing.cells.push(cell);

        if (SIGNAL_RANK[cell.entrySignal] < SIGNAL_RANK[existing.bestSignal]) {
          existing.bestSignal = cell.entrySignal;
        }

        existing.bestOpportunity = Math.max(existing.bestOpportunity, cell.opportunity ?? 0);
      } else {
        buckets.set(cell.locationName, {
          locationName: cell.locationName,
          latitude,
          longitude,
          cells: [cell],
          bestSignal: cell.entrySignal,
          bestOpportunity: cell.opportunity ?? 0,
        });
      }
    }

    return [...buckets.values()];
  }, [cells, counties]);

  const referenceMarkets = useMemo(
    () =>
      markets.filter((market) => market.latitude != null && market.longitude != null),
    [markets],
  );

  useEffect(() => {
    if (rootRef.current === null) {
      return;
    }

    const map = L.map(rootRef.current, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
      minZoom: MAP_VIEW.minZoom,
      maxZoom: MAP_VIEW.maxZoom,
    }).setView(MAP_VIEW.center, MAP_VIEW.zoom);

    L.tileLayer(BASEMAP.url, BASEMAP.options).addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    L.control.scale({ position: "bottomright", imperial: false, maxWidth: 110 }).addTo(map);

    // Drawing order, bottom to top: basemap, market dots, people, pins.
    // People sit under the pins so the thing to act on stays on top.
    map.createPane("people").style.zIndex = "450";

    map.on("click", () => onSelect(null));
    map.on("zoomend", () => setZoom(map.getZoom()));

    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    peopleRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      peopleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const layer = layerRef.current;

    if (layer === null) {
      return;
    }

    layer.clearLayers();

    for (const market of referenceMarkets) {
      L.circleMarker([market.latitude as number, market.longitude as number], {
        radius: 3,
        weight: 1,
        color: MAP_COLORS.market.stroke,
        fill: true,
        fillColor: MAP_COLORS.market.fill,
        fillOpacity: 0.6,
      })
        .bindTooltip(market.name, { direction: "top", offset: [0, -6] })
        .addTo(layer);
    }

    // Label only the strongest few (and the selected one) to keep the map calm.
    const labelled = new Set(
      [...locations]
        .sort((a, b) => b.bestOpportunity - a.bestOpportunity)
        .slice(0, 3)
        .map((bucket) => bucket.locationName),
    );

    // Places that share (almost) the same coordinates would hide each other:
    // fan them out around the point instead of stacking them.
    const groups: LocationBucket[][] = [];

    for (const bucket of locations) {
      const near = groups.find(
        (group) =>
          Math.abs(group[0].latitude - bucket.latitude) < NEAR_DEGREES &&
          Math.abs(group[0].longitude - bucket.longitude) < NEAR_DEGREES,
      );

      if (near) {
        near.push(bucket);
      } else {
        groups.push([bucket]);
      }
    }

    const offsets = new Map<string, [number, number]>();

    for (const group of groups) {
      group.forEach((bucket, index) => {
        if (group.length === 1) {
          offsets.set(bucket.locationName, [0, 0]);
          return;
        }

        const angle = (index / group.length) * Math.PI * 2 - Math.PI / 2;
        const radius = 18 + group.length * 4;

        offsets.set(bucket.locationName, [Math.cos(angle) * radius, Math.sin(angle) * radius]);
      });
    }

    for (const bucket of locations) {
      const lead = leadCell(bucket);
      const isSelected = bucket.locationName === selectedLocation;
      const size = Math.round(PIN_MIN + (clamp(bucket.bestOpportunity) / 100) * (PIN_MAX - PIN_MIN));
      const [dx, dy] = offsets.get(bucket.locationName) ?? [0, 0];
      const icon = L.divIcon({
        className: "om-pin-wrap",
        html: pinMarkup(bucket, lead, size, isSelected, isSelected || labelled.has(bucket.locationName)),
        iconSize: [size, size],
        iconAnchor: [size / 2 - dx, size / 2 - dy],
      });

      const marker = L.marker([bucket.latitude, bucket.longitude], {
        icon,
        keyboard: true,
        title: `${bucket.locationName}: ${lead.productName}`,
        zIndexOffset: isSelected ? 1000 : Math.round(bucket.bestOpportunity),
      }).addTo(layer);

      marker.bindTooltip(tooltipMarkup(bucket), {
        direction: "top",
        offset: [dx, dy - size / 2 - 4],
        className: "om-tooltip",
      });

      marker.on("click", () => {
        onSelect(bucket.locationName);
      });
    }
  }, [locations, referenceMarkets, selectedLocation, onSelect]);

  // People online. Each published square gets a faint outline (the honest
  // unit: "somewhere in here") and one dot per person, placed by a fixed
  // pattern that comes from the square's name, not from where anyone is.
  useEffect(() => {
    const layer = peopleRef.current;

    if (layer === null) {
      return;
    }

    layer.clearLayers();

    const boundsOf = (cell: string): L.LatLngBoundsExpression => {
      const bounds = cellBounds(cell);

      return [
        [bounds.south, bounds.west],
        [bounds.north, bounds.east],
      ];
    };

    // Zoomed out, a 5 km square is a speck and its dots would pile up into
    // one blob, so squares are grouped until each is big enough to read.
    for (const { cell, count } of groupForZoom(people, zoom)) {
      const width = Math.max(1, Math.round(cellWidthKm(cell)));
      const few = count === 0;
      const label = few
        ? `A few people online in this area (about ${width} km wide)`
        : `About ${count} people online in this area (about ${width} km wide)`;

      L.rectangle(boundsOf(cell), {
        pane: "people",
        weight: 1,
        color: MAP_COLORS.people.outline,
        dashArray: few ? "3 4" : undefined,
        fill: true,
        fillColor: MAP_COLORS.people.dot,
        fillOpacity: few ? 0.05 : 0.03,
      })
        .bindTooltip(label, { sticky: true, direction: "top" })
        .addTo(layer);

      for (const [latitude, longitude] of dotsFor(cell, count)) {
        L.circleMarker([latitude, longitude], {
          pane: "people",
          radius: 3,
          weight: 1.5,
          color: MAP_COLORS.people.halo,
          fill: true,
          fillColor: MAP_COLORS.people.dot,
          fillOpacity: 1,
          interactive: false,
        }).addTo(layer);
      }
    }

    // The square this device is sharing, so the person can see exactly how
    // much they are giving away.
    if (whereabouts.cell !== null) {
      L.rectangle(boundsOf(whereabouts.cell), {
        pane: "people",
        weight: 2,
        color: MAP_COLORS.people.dot,
        fill: false,
        interactive: true,
      })
        .bindTooltip("You are counted somewhere in this square", { sticky: true, direction: "top" })
        .addTo(layer);
    }
  }, [people, whereabouts.cell, zoom]);

  const showSquare = (cell: string) => {
    const bounds = cellBounds(cell);

    mapRef.current?.fitBounds(
      [
        [bounds.south, bounds.west],
        [bounds.north, bounds.east],
      ],
      { padding: [60, 60], maxZoom: MAP_VIEW.maxZoom },
    );
  };

  useEffect(() => {
    const map = mapRef.current;

    if (map === null) {
      return;
    }

    if (selectedLocation !== null) {
      const bucket = locations.find((item) => item.locationName === selectedLocation);

      if (bucket) {
        map.setView([bucket.latitude, bucket.longitude], Math.max(6, map.getZoom()), { animate: true });
      }

      return;
    }

    let coords: Array<[number, number]> = locations.map(
      (bucket): [number, number] => [bucket.latitude, bucket.longitude],
    );

    if (coords.length === 0) {
      coords = referenceMarkets.map(
        (market): [number, number] => [market.latitude as number, market.longitude as number],
      );
    }

    if (coords.length > 0) {
      map.fitBounds(L.latLngBounds(coords), { padding: [24, 24], maxZoom: 6.5 });
    }
  }, [locations, referenceMarkets, selectedLocation]);

  return (
    <div className="om-frame">
      <div className="om-stage">
        <div className="opportunity-map-canvas" ref={rootRef} />
        <MapKey />
      </div>
      <PeopleOnMapControl
        peopleShown={people.reduce((total, entry) => total + entry.count, 0)}
        areasShown={people.length}
        onShowSquare={showSquare}
      />
    </div>
  );
}

// How to read a pin. Samples are drawn with the same markup as real pins.
function MapKey() {
  const sample = (signal: EntrySignal, confidence: number, size: number) => (
    <span className={`om-pin is-${signal} is-sample`} style={{ "--pin": `${size}px` } as React.CSSProperties} aria-hidden="true">
      <svg className="om-pin-ring" viewBox="0 0 44 44">
        <circle className="om-pin-track" cx="22" cy="22" r="19.5" pathLength={100} />
        <circle className="om-pin-arc" cx="22" cy="22" r="19.5" pathLength={100} strokeDasharray={`${confidence} 100`} />
      </svg>
      <span className="om-pin-face" dangerouslySetInnerHTML={{ __html: productIconSvg("Maize", { size: Math.round(size * 0.48), wash: false }) }} />
    </span>
  );

  return (
    <aside className="om-key" aria-label="How to read the map">
      <div className="om-key-item">
        {sample("promising", 70, 30)}
        <span>
          <strong>Icon</strong> the crop
        </span>
      </div>
      <div className="om-key-item">
        <span className="om-key-sizes" aria-hidden="true">
          {sample("avoid", 60, 22)}
          {sample("avoid", 60, 32)}
        </span>
        <span>
          <strong>Size</strong> opportunity
        </span>
      </div>
      <div className="om-key-item">
        <span className="om-key-sizes" aria-hidden="true">
          {sample("strong-entry", 25, 28)}
          {sample("strong-entry", 90, 28)}
        </span>
        <span>
          <strong>Ring</strong> confidence
        </span>
      </div>
      <div className="om-key-item om-key-signals">
        <span className="om-key-dot is-strong-entry" /> Good
        <span className="om-key-dot is-promising" /> Promising
        <span className="om-key-dot is-avoid" /> Weak
        <span className="om-key-dot is-insufficient-data" /> Thin data
      </div>
      <div className="om-key-item">
        <span className="om-key-person" aria-hidden="true" />
        <span>
          <strong>Dot</strong> someone online, placed roughly
        </span>
      </div>
    </aside>
  );
}