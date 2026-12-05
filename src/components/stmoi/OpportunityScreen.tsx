import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { evidenceGapsForCell, surfaceCoverage } from "../../engine/gaps";
import { GAP_KM, proximityForCell } from "../../engine/proximity";
import type { ComponentKey, OpportunityCell } from "../../engine/types";
import { ENTRY_SIGNALS, SIGNAL_DESCRIPTIONS, SIGNAL_LABELS } from "../../engine/types";
import { useLiveDexie } from "../../hooks/useDexie";
import { db } from "../../lib/db";
import { formatKm, kmBetween, nearest } from "../../lib/distance";
import type { Point } from "../../lib/distance";
import { downloadSurfaceCsv } from "../../lib/export";
import { consumeFocusLocation } from "../../lib/focus";
import { openAppTab } from "../../lib/hash";
import { openMapLocation, turnOnMyLocation, useMyLocation } from "../../lib/myLocation";
import { usePresence } from "../../lib/presence";
import type { County, Market } from "../../types/api";
import { AppIcon } from "../AppIcon";
import { ProductIcon } from "../ProductIcon";

const OpportunityMap = lazy(() =>
  import("./OpportunityMap").then((module) => ({ default: module.OpportunityMap })),
);

const SIGNAL_CLASS: Record<OpportunityCell["entrySignal"], string> = {
  "strong-entry": "is-strong-entry",
  promising: "is-promising",
  avoid: "is-avoid",
  "insufficient-data": "is-insufficient-data",
};

const COMPONENT_LABELS: Record<ComponentKey, string> = {
  ssd: "Supply–demand",
  price: "Price",
  access: "Access",
  seasonal: "Seasonal · weather",
  competition: "Competition",
};

interface OpportunityScreenProps {
  cells: OpportunityCell[];
  loading: boolean;
  counties: County[];
  markets: Market[];
  recordCounts: { supply: number; demand: number; price: number };
  referenceReady: boolean;
}

function fmt(n: number): string {
  return new Intl.NumberFormat("en-KE").format(n);
}

function CellDetail({ cell, cells }: { cell: OpportunityCell; cells: OpportunityCell[] }) {
  const gaps = useMemo(() => evidenceGapsForCell(cell), [cell]);
  const proximity = useMemo(() => proximityForCell(cell, cells), [cell, cells]);
  const gap = cell.demandUnits - cell.supplyUnits;
  const why =
    gap > 0
      ? `${fmt(gap)} ${cell.productUnit} of unmet demand here — buyers want more than current supply.`
      : `There is enough on offer here to meet demand.`;

  return (
    <article className="cell-card detail-cell">
      <div className="cell-main">
        <div className="cell-heading">
          <h4>
            <ProductIcon name={cell.productName} size={26} /> {cell.productName}{" "}
            <span className="cell-unit">({cell.productUnit})</span>
          </h4>
          <p>{cell.county}</p>
        </div>
        <div className="cell-ranks">
          {cell.opportunity !== null ? (
            <>
              <div className="rank-metric">
                <span className="rank-metric-label">Opportunity</span>
                <div className="rank-bar">
                  <div
                    className="rank-fill bar-o"
                    style={{ width: `${Math.max(0, Math.min(100, cell.opportunity))}%` }}
                  />
                </div>
                <strong>{cell.opportunity.toFixed(0)}</strong>
              </div>
              <div className="rank-metric">
                <span className="rank-metric-label">Confidence</span>
                <div className="rank-bar">
                  <div
                    className="rank-fill bar-c"
                    style={{ width: `${Math.max(0, Math.min(100, cell.confidence))}%` }}
                  />
                </div>
                <strong>{cell.confidence.toFixed(0)}</strong>
              </div>
            </>
          ) : (
            <span className="muted">No component has 3+ real records yet.</span>
          )}
        </div>
      </div>

      <div className="cell-meta">
        <span
          className={`signal-chip ${SIGNAL_CLASS[cell.entrySignal]}`}
          title={SIGNAL_DESCRIPTIONS[cell.entrySignal]}
        >
          {SIGNAL_LABELS[cell.entrySignal]}
        </span>
        <span className="confidence-badge">
          {[
            cell.supplyEntries > 0 ? `${cell.supplyEntries} supply` : null,
            cell.demandEntries > 0 ? `${cell.demandEntries} demand` : null,
            cell.priceEntries > 0 ? `${cell.priceEntries} price` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "no records logged"}
        </span>
      </div>

      <div className="detail-numbers">
        <div className="detail-number">
          <span className="stat-value">{fmt(cell.supplyUnits)}</span>
          <span className="stat-label">supply · {cell.productUnit}</span>
        </div>
        <div className="detail-number">
          <span className="stat-value">{fmt(cell.demandUnits)}</span>
          <span className="stat-label">demand · {cell.productUnit}</span>
        </div>
        <div className="detail-number">
          <span className="stat-value">{cell.pricePoints}</span>
          <span className="stat-label">price points</span>
        </div>
      </div>

      {cell.opportunity !== null && <p className="why-note">{why}</p>}

      {cell.components.seasonal.value !== null &&
        cell.components.seasonal.note.includes("weather suitability") && (
          <p className="weather-note">
            Live weather signals are contributing to this score (seasonal component).
          </p>
        )}

      <button
        type="button"
        className="btn btn-primary flow-next match-cta"
        onClick={() => openAppTab("matches")}
      >
        Find a match →
      </button>

      {gaps.length > 0 && (
        <details className="gaps-details">
          <summary>What's missing ({gaps.filter((item) => item.blocking).length} blocking)</summary>
          <ul className="gaps-list">
            {gaps.map((item) => (
              <li key={item.component} className={`gap-line${item.blocking ? " is-blocking" : ""}`}>
                <span className="gap-component">{COMPONENT_LABELS[item.component]}</span>
                <span className="gap-text">{item.text}</span>
                <span className="gap-count">
                  {item.current} of {item.needed}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="component-details">
        <summary>Component breakdown</summary>
        <ul>
          {(Object.keys(cell.components) as Array<ComponentKey>).map((key) => {
            const component = cell.components[key];

            return (
              <li key={key}>
                <span className="component-name">{key}</span>
                <span className="component-value">
                  {component.value !== null ? `${component.value.toFixed(1)} / 100` : "—"}
                </span>
                <span className="component-conf">conf {(component.confidence * 100).toFixed(0)}%</span>
                <span className="component-note">{component.note}</span>
              </li>
            );
          })}
        </ul>
      </details>

      <details className="proximity-details">
        <summary>Distance · who is nearby and how far</summary>
        {proximity === null ? (
          <p className="proximity-note">
            Location coordinates unresolved — proximity analysis needs them.
          </p>
        ) : (
          <>
            <p className="proximity-note">
              Straight-line distances between real record locations; price counts are logged price
              points.
            </p>

            {proximity.coverage && (
              <div className="proximity-coverage">
                <div className="proximity-cov-line">
                  <span className="proximity-cov-label">Supply</span>
                  {proximity.coverage.localSupply ? (
                    <span className="proximity-cov-value">
                      logged locally at {cell.locationName}
                    </span>
                  ) : (
                    <span className="proximity-cov-value">
                      nearest {proximity.coverage.nearestSupplyMarket ?? "none"} ·{" "}
                      {proximity.coverage.kmToNearestSupply === null
                        ? "—"
                        : `${proximity.coverage.kmToNearestSupply.toFixed(0)} km`}
                    </span>
                  )}
                  {proximity.coverage.supplyGap && (
                    <span className="gap-chip is-warn">supply gap &gt; {GAP_KM} km</span>
                  )}
                </div>
                <div className="proximity-cov-line">
                  <span className="proximity-cov-label">Demand</span>
                  {proximity.coverage.kmToNearestDemand === 0 ? (
                    <span className="proximity-cov-value">
                      logged locally at {cell.locationName}
                    </span>
                  ) : (
                    <span className="proximity-cov-value">
                      nearest {proximity.coverage.nearestDemandMarket ?? "none"} ·{" "}
                      {proximity.coverage.kmToNearestDemand === null
                        ? "—"
                        : `${proximity.coverage.kmToNearestDemand.toFixed(0)} km`}
                    </span>
                  )}
                  {proximity.coverage.demandGap && (
                    <span className="gap-chip is-warn">buyer gap &gt; {GAP_KM} km</span>
                  )}
                </div>
              </div>
            )}

            <ul className="proximity-bands">
              {proximity.reach.map((band) => (
                <li key={band.radiusKm}>
                  <span className="proximity-band-radius">≤ {band.radiusKm} km</span>
                  <span className="proximity-band-value">
                    {band.markets} market{band.markets === 1 ? "" : "s"} · {fmt(band.supplyUnits)}{" "}
                    supply · {fmt(band.demandUnits)} demand · {band.pricePoints} price pt
                  </span>
                </li>
              ))}
            </ul>

            {proximity.nearby.length > 0 ? (
              <ul className="proximity-near">
                {proximity.nearby.map((place) => (
                  <li key={place.locationName}>
                    <span className="proximity-near-market">{place.locationName}</span>
                    <span className="proximity-near-meta">
                      {Math.round(place.km)} km {place.bearing} · {fmt(place.supplyUnits)} sup /{" "}
                      {fmt(place.demandUnits)} dem · arrival {place.arrivalScore.toFixed(0)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="proximity-note">
                No other location trades this product yet — you are the first.
              </p>
            )}
          </>
        )}
      </details>
    </article>
  );
}

// The list holds this many rows; on a wide screen it opens with only the
// first few, so the panel stays small and the map stays in view.
const LIST_SIZE = 8;
const LIST_FIRST = 3;

const MAP_SKELETON = (
  <div className="om-frame is-full">
    <div className="om-stage">
      <div className="opportunity-map-canvas">
        <div className="skeleton-block opportunity-map-skeleton" />
      </div>
    </div>
  </div>
);

/**
 * The main map. The map is the page: everything else floats over it as a
 * few small panels (search, three numbers, a short list) that fold away.
 */
export function OpportunityScreen({
  cells,
  loading,
  counties,
  markets,
  recordCounts,
  referenceReady,
}: OpportunityScreenProps) {
  const { value: matches = [] } = useLiveDexie(() => db.matches.toArray(), []);
  const presence = usePresence();
  const myLocation = useMyLocation();
  const me = myLocation.position;
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [signalFilter, setSignalFilter] = useState<"" | OpportunityCell["entrySignal"]>("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [focusPending, setFocusPending] = useState<string | null>(() => consumeFocusLocation());
  // The list starts open only where it leaves most of the map in view.
  const [dashOpen, setDashOpen] = useState(() => window.matchMedia("(min-width: 1280px) and (min-height: 760px)").matches);
  // A phone opens the list as a sheet that scrolls, so it shows every row.
  const [showAll, setShowAll] = useState(() => !window.matchMedia("(min-width: 1024px)").matches);
  // True when picking a place opened the panel, so closing the place folds it again.
  const [openedByPick, setOpenedByPick] = useState(false);
  const [order, setOrder] = useState<"best" | "nearest">("best");

  // The map takes over the page while this screen is up (shell.css). A
  // layout effect, so the page already has its map shape when the map
  // inside measures itself.
  useLayoutEffect(() => {
    document.documentElement.classList.add("is-map-view");

    return () => document.documentElement.classList.remove("is-map-view");
  }, []);

  // The device looks for its position only while the map is on screen.
  useEffect(() => openMapLocation(), []);

  const pick = useCallback(
    (location: string | null) => {
      setSelectedLocation(location);

      if (location !== null) {
        setFiltersOpen(false);

        if (!dashOpen) {
          setDashOpen(true);
          setOpenedByPick(true);
        }
      } else if (openedByPick) {
        setDashOpen(false);
        setOpenedByPick(false);
      }
    },
    [dashOpen, openedByPick],
  );

  useEffect(() => {
    if (focusPending === null || cells.length === 0) {
      return;
    }

    const byLocation = new Set(cells.map((cell) => cell.locationName));

    const timer = window.setTimeout(() => {
      if (byLocation.has(focusPending)) {
        pick(focusPending);
      }

      setFocusPending(null);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [focusPending, cells, pick]);

  const productsInCells = useMemo(
    () => [...new Set(cells.map((cell) => cell.productName))].sort((a, b) => a.localeCompare(b)),
    [cells],
  );

  const filteredCells = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return cells.filter((cell) => {
      const matchesQuery =
        needle.length === 0 ||
        cell.productName.toLowerCase().includes(needle) ||
        cell.locationName.toLowerCase().includes(needle) ||
        cell.county.toLowerCase().includes(needle);

      const matchesProduct = productFilter === "" || cell.productName === productFilter;

      const matchesSignal = signalFilter === "" || cell.entrySignal === signalFilter;

      return matchesQuery && matchesProduct && matchesSignal;
    });
  }, [cells, query, productFilter, signalFilter]);

  const locationCells = useMemo(() => {
    const byLocation = new Map<string, OpportunityCell[]>();

    for (const cell of filteredCells) {
      const bucket = byLocation.get(cell.locationName) ?? [];

      bucket.push(cell);
      byLocation.set(cell.locationName, bucket);
    }

    return byLocation;
  }, [filteredCells]);

  // Where a product-and-place sits: its own position, or its county's.
  const pointOf = useMemo(() => {
    const countyPoints = new Map<string, Point>();

    for (const county of counties) {
      if (county.latitude != null && county.longitude != null) {
        countyPoints.set(county.name, { latitude: county.latitude, longitude: county.longitude });
      }
    }

    return (cell: OpportunityCell): Point | null =>
      cell.latitude !== null && cell.longitude !== null
        ? { latitude: cell.latitude, longitude: cell.longitude }
        : (countyPoints.get(cell.county) ?? null);
  }, [counties]);

  const byNearest = order === "nearest" && me !== null;

  const listCells = useMemo(
    () =>
      byNearest && me !== null
        ? nearest(me, filteredCells, pointOf, LIST_SIZE).map((entry) => entry.item)
        : filteredCells.slice(0, LIST_SIZE),
    [byNearest, me, filteredCells, pointOf],
  );

  const shownCells = showAll ? listCells : listCells.slice(0, LIST_FIRST);
  const selectedCells = selectedLocation === null ? [] : (locationCells.get(selectedLocation) ?? []);
  const selectedPoint = selectedCells.length > 0 ? pointOf(selectedCells[0]) : null;
  const coverage = surfaceCoverage(cells);
  const filtersActive = query.trim() !== "" || productFilter !== "" || signalFilter !== "";

  const selectLocation = useCallback(
    (location: string | null) => {
      if (location === null || locationCells.has(location)) {
        pick(location);
      }
    },
    [locationCells, pick],
  );

  const toggleFilters = () => {
    const next = !filtersOpen;

    setFiltersOpen(next);

    if (next) {
      // On a phone the search box only appears now: put the cursor in it.
      window.setTimeout(() => searchRef.current?.focus(), 0);
    }
  };

  const clearFilters = () => {
    setQuery("");
    setProductFilter("");
    setSignalFilter("");
  };

  const distanceTo = (cell: OpportunityCell): string | null => {
    const point = me === null ? null : pointOf(cell);

    return me !== null && point !== null ? formatKm(kmBetween(me, point)) : null;
  };

  const online = presence?.active ?? null;
  const headLabel =
    `${coverage.scored} with a score, ${coverage.unblocked} ready to act` +
    (online === null ? "" : `, ${online} online`) +
    `. ${dashOpen ? "Hide" : "Show"} the list.`;

  return (
    <div className="opportunity-screen is-full">
      {/* The map is up from the first moment; scores arrive on it when they are ready. */}
      <Suspense fallback={MAP_SKELETON}>
        <OpportunityMap
          variant="full"
          cells={filteredCells}
          counties={counties}
          markets={markets}
          selectedLocation={selectedLocation}
          onSelect={selectLocation}
        />
      </Suspense>

      <button
        type="button"
        className={`map-search-toggle${filtersActive ? " has-filters" : ""}`}
        aria-expanded={filtersOpen}
        aria-label="Search and filter"
        title="Search and filter"
        onClick={toggleFilters}
      >
        <AppIcon name="search" size={19} />
      </button>

      <div className={`map-search${filtersOpen ? " is-open" : ""}`}>
        <div className="map-search-field">
          <AppIcon name="search" size={17} />
          <input
            ref={searchRef}
            type="search"
            aria-label="Search a product, market or county"
            placeholder="Search a product or market"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button
            type="button"
            className={`map-search-more${filtersActive ? " has-filters" : ""}`}
            aria-expanded={filtersOpen}
            aria-label="Filters"
            title="Filters"
            onClick={toggleFilters}
          >
            <AppIcon name="sliders" size={18} />
          </button>
        </div>

        {filtersOpen && (
          <div className="map-filters">
            {productsInCells.length > 1 && (
              <select
                aria-label="Product"
                value={productFilter}
                onChange={(event) => setProductFilter(event.target.value)}
              >
                <option value="">All products</option>
                {productsInCells.map((productItem) => (
                  <option key={productItem} value={productItem}>
                    {productItem}
                  </option>
                ))}
              </select>
            )}
            <div className="filter-chips surface-signal-chips" role="group" aria-label="Filter by signal">
              <button
                type="button"
                className={`filter-chip${signalFilter === "" ? " is-active" : ""}`}
                onClick={() => setSignalFilter("")}
              >
                All
              </button>
              {ENTRY_SIGNALS.map((signal) => (
                <button
                  key={signal}
                  type="button"
                  className={`filter-chip is-${signal}${signalFilter === signal ? " is-active" : ""}`}
                  aria-pressed={signalFilter === signal}
                  onClick={() => setSignalFilter(signalFilter === signal ? "" : signal)}
                >
                  {SIGNAL_LABELS[signal]}
                </button>
              ))}
            </div>
            <div className="map-filters-foot">
              <span className="surface-count">
                {filteredCells.length} of {cells.length} shown
              </span>
              {filtersActive && (
                <button type="button" className="text-button" onClick={clearFilters}>
                  Clear
                </button>
              )}
              {cells.length > 0 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void downloadSurfaceCsv(cells, matches)}
                >
                  <AppIcon name="download" size={15} />
                  Download spreadsheet
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <aside className={`map-dash${dashOpen ? " is-open" : ""}`} aria-label="Opportunities">
        <button
          type="button"
          className="map-dash-head"
          aria-expanded={dashOpen}
          aria-label={headLabel}
          onClick={() => {
            setDashOpen(!dashOpen);
            setOpenedByPick(false);
          }}
        >
          <span className="map-stat">
            <strong>{loading ? "–" : coverage.scored}</strong>
            <span>with a score</span>
          </span>
          <span className="map-stat">
            <strong>{loading ? "–" : coverage.unblocked}</strong>
            <span>ready to act</span>
          </span>
          <span className="map-stat">
            <strong>{online ?? "–"}</strong>
            <span>online</span>
          </span>
          <span className="map-dash-chevron" aria-hidden="true" />
        </button>

        {dashOpen && (
          <div className="map-dash-body">
            {selectedLocation === null ? (
              <>
                <div className="map-dash-title">
                  <h3>{byNearest ? "Nearest to you" : "Top opportunities"}</h3>
                  {me !== null && listCells.length > 1 && (
                    <div className="map-order" role="group" aria-label="Order of the list">
                      <button
                        type="button"
                        className="sort-button"
                        aria-pressed={!byNearest}
                        onClick={() => setOrder("best")}
                      >
                        Best
                      </button>
                      <button
                        type="button"
                        className="sort-button"
                        aria-pressed={byNearest}
                        onClick={() => setOrder("nearest")}
                      >
                        Nearest
                      </button>
                    </div>
                  )}
                </div>

                {loading && (
                  <div className="detail-skeleton">
                    <div className="skeleton-block skeleton-line" />
                    <div className="skeleton-block skeleton-line" />
                    <div className="skeleton-block skeleton-line" />
                  </div>
                )}

                {!loading && cells.length === 0 && (
                  <div className="map-empty">
                    <strong>No scores yet.</strong>
                    <p>
                      Add what you sell, want or see at the market and the best places appear here. So far:{" "}
                      {recordCounts.supply} for sale, {recordCounts.demand} wanted, {recordCounts.price} prices.
                      {referenceReady ? "" : " Market lists are still loading."}
                    </p>
                    <a className="btn btn-primary btn-sm" href="#/app/enter">
                      <AppIcon name="plus" size={15} />
                      Add a record
                    </a>
                  </div>
                )}

                {!loading && cells.length > 0 && listCells.length === 0 && (
                  <div className="map-empty">
                    <strong>Nothing matches.</strong>
                    <p>No product or place fits this search.</p>
                    <button type="button" className="text-button" onClick={clearFilters}>
                      Clear the search
                    </button>
                  </div>
                )}

                {!loading && listCells.length > 0 && (
                  <ol className="map-list">
                    {shownCells.map((cell) => {
                      const distance = distanceTo(cell);

                      return (
                        <li key={cell.key}>
                          <button type="button" className="map-row" onClick={() => selectLocation(cell.locationName)}>
                            <ProductIcon name={cell.productName} size={24} />
                            <span className="map-row-text">
                              <strong>{cell.productName}</strong>
                              <span>
                                {cell.locationName}
                                {distance !== null && <> · {distance}</>}
                              </span>
                            </span>
                            <span
                              className={`map-row-score is-${cell.entrySignal}`}
                              title={`${SIGNAL_LABELS[cell.entrySignal]}. Opportunity score out of 100.`}
                            >
                              {cell.opportunity === null ? "—" : Math.round(cell.opportunity)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {!loading && cells.length > 0 && (
                  <div className="map-dash-foot">
                    {listCells.length > LIST_FIRST && (
                      <button type="button" className="text-button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                        {showAll ? "Show fewer" : `Show all ${listCells.length}`}
                      </button>
                    )}
                    <a className="map-dash-link" href="#/app/matches" title="Good places are saved to My deals">
                      My deals
                      <AppIcon name="arrow" size={14} />
                    </a>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="map-dash-title">
                  <h3>{selectedLocation}</h3>
                  <button type="button" className="sort-button" onClick={() => selectLocation(null)}>
                    Close
                  </button>
                </div>

                {selectedPoint !== null &&
                  (me !== null ? (
                    <p className="map-distance">
                      <AppIcon name="locate" size={16} />
                      About {formatKm(kmBetween(me, selectedPoint))} from you, in a straight line.
                    </p>
                  ) : (
                    <button type="button" className="text-button map-distance" onClick={turnOnMyLocation}>
                      <AppIcon name="locate" size={16} />
                      {myLocation.finding ? "Finding where you are…" : "See how far this is from you"}
                    </button>
                  ))}

                {selectedCells.map((cell) => (
                  <CellDetail key={cell.key} cell={cell} cells={cells} />
                ))}

                {selectedCells.length === 0 && !loading && (
                  <div className="map-empty">
                    <strong>Nothing has a score here yet.</strong>
                    <p>Add records for this market to get a score.</p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
