import { RECEIPT_COPY, type ReceiptStatus } from "../../lib/receipts";
import { AppIcon } from "../AppIcon";

export function ReceiptBadge({ status }: { status: ReceiptStatus | undefined }) {
  const resolved = status ?? { state: "unsigned" as const };
  const copy = RECEIPT_COPY[resolved.state];
  const detail =
    resolved.state === "verified"
      ? `${copy.hint} Signed ${new Date(resolved.issuedAt).toLocaleString()}.`
      : resolved.state === "rejected"
        ? `${copy.hint} ${resolved.message}`
        : copy.hint;

  return (
    <span className={`receipt-badge ${copy.tone}`} title={detail}>
      <AppIcon name={resolved.state === "verified" ? "shield" : resolved.state === "unsigned" ? "lock" : "flag"} size={13} />
      {copy.label}
    </span>
  );
}
