import { useLiveDexie } from "../../hooks/useDexie";
import { db, type PriceRecord } from "../../lib/db";
import { useReceiptStatuses } from "../../lib/receipts";
import { AppIcon } from "../AppIcon";

interface PricePoint {
  key: string;
  productName: string;
  unit: string;
  locationName: string;
  price: number;
  currency: string;
  observedOn: string;
  count: number;
  verified: number;
}

const NO_PRICES: PriceRecord[] = [];

export function PricesPanel() {
  const { value: prices = NO_PRICES } = useLiveDexie(() => db.prices.toArray(), []);
  const statuses = useReceiptStatuses("price", prices);

  const latest = new Map<string, PricePoint>();

  for (const record of prices) {
    const key = `${record.productId}::${record.marketName || record.county}`;
    const existing = latest.get(key);
    const verified = record.id !== undefined && statuses.get(record.id)?.state === "verified" ? 1 : 0;

    if (!existing) {
      latest.set(key, {
        key,
        productName: record.productName,
        unit: record.unit,
        locationName: record.marketName || record.county,
        price: record.price,
        currency: record.currency,
        observedOn: record.observedOn,
        count: 1,
        verified,
      });
      continue;
    }

    existing.count += 1;
    existing.verified += verified;

    if (Date.parse(record.observedOn) > Date.parse(existing.observedOn)) {
      existing.price = record.price;
      existing.unit = record.unit;
      existing.currency = record.currency;
      existing.observedOn = record.observedOn;
    }
  }

  const rows = [...latest.values()].sort((a, b) => b.observedOn.localeCompare(a.observedOn));

  return (
    <div className="workspace-panel">
      {rows.length === 0 && (
        <div className="empty-state start-here">
          <div>
            <h3>No price records yet.</h3>
            <p>Log prices to fill this board.</p>
          </div>
          <a className="btn btn-primary btn-sm" href="#/app/enter?kind=price">
            Add a price
          </a>
        </div>
      )}

      {rows.length > 0 && (
        <div className="price-big-grid">
          {rows.slice(0, 12).map((row) => (
            <div className="price-big-card" key={row.key}>
              <span className="stat-value">{new Intl.NumberFormat("en-KE").format(row.price)}</span>
              <span className="stat-label">
                {row.currency}/{row.unit}
              </span>
              <span className="price-big-meta">
                {row.productName} · {row.locationName}
              </span>
              <span className="price-big-meta muted">
                {row.count} observation{row.count === 1 ? "" : "s"} · latest {new Date(row.observedOn).toLocaleDateString()}
              </span>
              <span className={`price-trust${row.verified > 0 ? " is-verified" : ""}`}>
                <AppIcon name={row.verified > 0 ? "shield" : "lock"} size={13} />
                {row.verified} of {row.count} verified
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
