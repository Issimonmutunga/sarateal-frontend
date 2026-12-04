import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { useLiveDexie } from "../../hooks/useDexie";
import { goOffline } from "../../lib/community";
import { db, getRole, saveRole, type UserRole } from "../../lib/db";
import { openAppTab } from "../../lib/hash";
import { openHelp } from "../../lib/journey";
import { cellWidthKm } from "../../lib/cells";
import { syncReceipts } from "../../lib/receipts";
import { NAME_PATTERN, openSignIn, saveCommunityName, shortMemberTag, signOut, useSession } from "../../lib/session";
import { hideMeFromMap, useWhereabouts } from "../../lib/whereabouts";
import { AppIcon } from "../AppIcon";

const ROLE_LABELS: Record<UserRole, string> = {
  farmer: "I sell produce",
  buyer: "I buy produce",
  observer: "Just looking",
};

const ROLE_DEFAULT_TAB: Record<UserRole, string> = {
  farmer: "supply",
  buyer: "demand",
  observer: "opportunity",
};

function NameForm({ initial }: { initial: string }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState<string | null>(null);

  const saveName = (event: FormEvent) => {
    event.preventDefault();

    if (!NAME_PATTERN.test(draft.trim())) {
      setSaved("Use 2–20 letters or numbers. Spaces, dots and dashes are fine.");
      return;
    }

    void saveCommunityName(draft).then(() => setSaved("Saved. It applies next time you go online."));
  };

  return (
    <>
      <form className="account-name" onSubmit={saveName}>
        <label className="signin-field">
          <span>Community name</span>
          <input value={draft} maxLength={20} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. Mama Mboga" />
        </label>
        <button type="submit" className="btn btn-secondary btn-sm">
          Save
        </button>
      </form>
      {saved && <p className="muted">{saved}</p>}
    </>
  );
}

function AccountSection() {
  const { session, name } = useSession();
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const { value: receipts = [] } = useLiveDexie(() => db.receipts.toArray(), []);
  const { value: recordTotal = 0 } = useLiveDexie(
    async () => (await db.supplies.count()) + (await db.demands.count()) + (await db.prices.count()),
    [],
  );
  const signed = receipts.filter((receipt) => receipt.ok).length;
  const refused = receipts.filter((receipt) => !receipt.ok).length;

  const signNow = () => {
    setSyncNote("Checking…");
    syncReceipts()
      .then((issued) => setSyncNote(issued > 0 ? `${issued} record${issued === 1 ? "" : "s"} signed.` : "Everything that can be signed is signed."))
      .catch((error: unknown) => setSyncNote(error instanceof Error ? error.message : "Couldn't reach the server."));
  };

  if (!session) {
    return (
      <section className="settings-section account-card">
        <div className="account-head">
          <span className="account-icon">
            <AppIcon name="phone" size={20} />
          </span>
          <div>
            <h3>You're not signed in</h3>
            <p className="muted">
              Everything works without an account. Signing in with your phone lets Sarateal check and sign your records,
              and lets you join the live community.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openSignIn}>
          Sign in with phone
        </button>
      </section>
    );
  }

  return (
    <section className="settings-section account-card">
      <div className="account-head">
        <span className="account-icon is-on">
          <AppIcon name="shield" size={20} />
        </span>
        <div>
          <h3>Signed in</h3>
          <p className="muted">
            Member tag <strong>#{shortMemberTag(session.memberId)}</strong> · until{" "}
            {new Date(session.expiresAt * 1000).toLocaleDateString()}. Your phone number isn't stored anywhere.
          </p>
        </div>
      </div>

      <NameForm key={name} initial={name} />

      <div className="account-trust">
        <div>
          <strong>
            {signed} of {recordTotal}
          </strong>{" "}
          records signed
          {refused > 0 && <span className="muted"> · {refused} couldn't be vouched for (check Records)</span>}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={signNow}>
          Sign my records now
        </button>
      </div>
      {syncNote && <p className="muted">{syncNote}</p>}

      <button
        type="button"
        className="text-button account-signout"
        onClick={() => {
          goOffline();
          void signOut();
        }}
      >
        <AppIcon name="logout" size={15} /> Sign out on this device
      </button>
    </section>
  );
}

/** One setting: what it is on the left, the control on the right. */
function SettingRow({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-row-text">
        <strong>{title}</strong>
        {note && <span>{note}</span>}
      </div>
      {children && <div className="setting-row-control">{children}</div>}
    </div>
  );
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);

    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
}

function DataSection() {
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { value: counts } = useLiveDexie(
    async () => ({
      supplies: await db.supplies.count(),
      demands: await db.demands.count(),
      prices: await db.prices.count(),
      deals: await db.matches.count(),
    }),
    [],
  );
  const total = counts ? counts.supplies + counts.demands + counts.prices + counts.deals : 0;

  // Only what the person entered: reference data, role and sign-in stay.
  const eraseRecords = async () => {
    try {
      await db.transaction("rw", [db.supplies, db.demands, db.prices, db.matches, db.matchEvents, db.trash, db.receipts], async () => {
        await Promise.all([
          db.supplies.clear(),
          db.demands.clear(),
          db.prices.clear(),
          db.matches.clear(),
          db.matchEvents.clear(),
          db.trash.clear(),
          db.receipts.clear(),
        ]);
      });
      setNote("Your records were erased from this device.");
    } catch {
      setNote("Couldn't erase the records. Nothing was changed.");
    }

    setConfirming(false);
  };

  return (
    <section className="settings-section" aria-labelledby="settings-data">
      <h3 id="settings-data">Your data</h3>
      <SettingRow
        title="Records on this device"
        note={
          counts
            ? `${counts.supplies} for sale · ${counts.demands} wanted · ${counts.prices} prices · ${counts.deals} deals`
            : "Counting…"
        }
      >
        <a className="btn btn-secondary btn-sm" href="#/app/supply">
          View records
        </a>
      </SettingRow>
      <SettingRow title="Back up or restore" note="Save a copy as a file, or bring records in from another phone.">
        <a className="btn btn-secondary btn-sm" href="#/app/exports">
          Backup &amp; restore
        </a>
      </SettingRow>
      <SettingRow
        title="Erase my records"
        note="Removes every record and deal from this device. Back up first: this cannot be undone."
      >
        {confirming ? (
          <span className="setting-confirm">
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void eraseRecords()}>
              Yes, erase {total}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={total === 0}
            onClick={() => {
              setNote(null);
              setConfirming(true);
            }}
          >
            Erase records
          </button>
        )}
      </SettingRow>
      {note && (
        <p className="muted" role="status">
          {note}
        </p>
      )}
    </section>
  );
}

export function SettingsPanel() {
  const [role, setRole] = useState<UserRole>("observer");
  const online = useOnline();
  const whereabouts = useWhereabouts();
  const offlineReady = "serviceWorker" in navigator && navigator.serviceWorker.controller !== null;

  useEffect(() => {
    let mounted = true;

    void getRole().then((storedRole) => {
      if (mounted) {
        setRole(storedRole ?? "observer");
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const switchRole = (next: UserRole) => {
    setRole(next);
    void saveRole(next);
  };

  return (
    <div className="workspace-panel settings-panel">
      <AccountSection />

      <section className="settings-section" aria-labelledby="settings-role">
        <h3 id="settings-role">How you use Sarateal</h3>
        <SettingRow title="Your role" note="Decides what Home shows first. Change it any time.">
          <div className="role-switcher" role="group" aria-label="Your role">
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((candidate) => (
              <button
                key={candidate}
                type="button"
                className={`type-button${role === candidate ? " is-active" : ""}`}
                aria-pressed={role === candidate}
                onClick={() => switchRole(candidate)}
              >
                {ROLE_LABELS[candidate]}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow title="Your starting screen" note="Go to the screen that fits your role.">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openAppTab(ROLE_DEFAULT_TAB[role])}>
            Open it
          </button>
        </SettingRow>
      </section>

      <DataSection />

      <section className="settings-section" aria-labelledby="settings-help">
        <h3 id="settings-help">Help</h3>
        <SettingRow title="How Sarateal works" note="A short guide to records, the two scores and deals.">
          <button type="button" className="btn btn-secondary btn-sm" onClick={openHelp}>
            Open guide
          </button>
        </SettingRow>
        <SettingRow title="About the method" note="How opportunity and confidence are worked out.">
          <a className="btn btn-secondary btn-sm" href="/about">
            Read more
          </a>
        </SettingRow>
      </section>

      <section className="settings-section" aria-labelledby="settings-privacy">
        <h3 id="settings-privacy">Privacy</h3>
        <SettingRow
          title="Where your records live"
          note="On this device only. Sarateal has no copy unless you choose to share or sign a record."
        />
        <SettingRow title="Privacy policy">
          <a className="btn btn-secondary btn-sm" href="/privacy">
            Read
          </a>
        </SettingRow>
        <SettingRow title="Terms of use">
          <a className="btn btn-secondary btn-sm" href="/terms">
            Read
          </a>
        </SettingRow>
      </section>

      <section className="settings-section" aria-labelledby="settings-map">
        <h3 id="settings-map">People on the map</h3>
        <SettingRow
          title="Show me on the map"
          note={
            whereabouts.mode === "off"
              ? "Off. Nobody can see you on the map. You can turn it on from the map on Home or Opportunities."
              : `On. You are counted in a square about ${Math.max(1, Math.round(cellWidthKm(whereabouts.cell ?? "")))} km wide. Your exact spot never leaves this device.`
          }
        >
          {whereabouts.mode === "off" ? (
            <span className="setting-status">Off</span>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void hideMeFromMap()}>
              Stop showing me
            </button>
          )}
        </SettingRow>
      </section>

      <section className="settings-section" aria-labelledby="settings-about">
        <h3 id="settings-about">This device</h3>
        <SettingRow
          title="Connection"
          note={online ? "Online. Weather and live signals are up to date." : "Offline. Your records still work; live signals wait for a connection."}
        >
          <span className={`setting-status${online ? " is-on" : ""}`}>{online ? "Online" : "Offline"}</span>
        </SettingRow>
        <SettingRow
          title="Offline use"
          note={offlineReady ? "The app is saved on this device and opens without a connection." : "Not saved for offline use yet. It is set up after your first visit on the live site."}
        >
          <span className={`setting-status${offlineReady ? " is-on" : ""}`}>{offlineReady ? "Ready" : "Not yet"}</span>
        </SettingRow>
      </section>
    </div>
  );
}
