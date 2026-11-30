import { useMemo } from "react";

import { useLiveDexie } from "../../hooks/useDexie";
import { db, type DemandRecord, type SupplyRecord } from "../../lib/db";
import { summarize, useReceiptStatuses } from "../../lib/receipts";
import { openSignIn, useSession } from "../../lib/session";
import { ReceiptBadge } from "./ReceiptBadge";

export type LedgerKind = "supply" | "demand";

const NO_RECORDS: Array<SupplyRecord | DemandRecord> = [];

export function RecordLedger({ kind }: { kind: LedgerKind }) {
  const { value: records = NO_RECORDS } = useLiveDexie<Array<SupplyRecord | DemandRecord>>(
    () => (kind === "supply" ? db.supplies.toArray() : db.demands.toArray()),
    [kind],
  );
  const statuses = useReceiptStatuses(kind, records);
  const counts = summarize(statuses);
  const { session } = useSession();
  const sorted = useMemo(
    () => [...records].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [records],
  );

  return (
    <div className="workspace-panel">
      {records.length === 0 ? (
        <div className="empty-state start-here">
          <div>
            <h3>{kind === "supply" ? "Nothing listed for sale yet." : "Nothing listed as wanted yet."}</h3>
            <p>{kind === "supply" ? "Add produce you have to sell — it takes under a minute." : "Add produce you're looking for — it takes under a minute."}</p>
          </div>
          <a className="btn btn-primary btn-sm" href={`#/app/enter?kind=${kind}`}>
            {kind === "supply" ? "Add produce for sale" : "Add what I need"}
          </a>
        </div>
      ) : (
        <>
          <div className="ledger-toolbar">
            <p className="muted">
              {records.length} {kind} record{records.length === 1 ? "" : "s"} · {counts.verified} verified
              {counts.changed + counts.invalid > 0 && ` · ${counts.changed + counts.invalid} edited after signing`}
            </p>
            <a className="btn btn-primary btn-sm" href={`#/app/enter?kind=${kind}`}>
              {kind === "supply" ? "Add produce for sale" : "Add what I need"}
            </a>
          </div>
          {!session && counts.unsigned > 0 && (
            <p className="trust-nudge">
              <span>Sign in so Sarateal can check and sign your records. Signed records are trusted by others when you share them.</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={openSignIn}>
                Sign in
              </button>
            </p>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Location</th>
                  <th>Window</th>
                  <th>Trust</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((record) => {
                  const windowStart = "availableFrom" in record ? record.availableFrom : record.neededFrom;

                  return (
                    <tr key={record.id}>
                      <td>{record.productName}</td>
                      <td>
                        {record.quantity} {record.unit}
                      </td>
                      <td>{record.marketName || record.county}</td>
                      <td className="muted">{windowStart}</td>
                      <td>
                        <ReceiptBadge status={record.id !== undefined ? statuses.get(record.id) : undefined} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
