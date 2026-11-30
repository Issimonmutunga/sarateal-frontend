import { useEffect, useState, type FormEvent } from "react";

import { useLiveDexie } from "../../hooks/useDexie";
import { goOffline } from "../../lib/community";
import { db, getOnboardingDone, getRole, saveRole, setOnboardingDone, type UserRole } from "../../lib/db";
import { openAppTab } from "../../lib/hash";
import { syncReceipts } from "../../lib/receipts";
import { NAME_PATTERN, openSignIn, saveCommunityName, shortMemberTag, signOut, useSession } from "../../lib/session";
import { AppIcon } from "../AppIcon";

const ROLE_LABELS: Record<UserRole, string> = {
  farmer: "Farmer",
  buyer: "Buyer",
  observer: "Observer",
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

export function SettingsPanel() {
  const [role, setRole] = useState<UserRole>("observer");
  const [onboardingDone, setDone] = useState(true);

  useEffect(() => {
    let mounted = true;

    void (async () => {
      const [storedRole, done] = await Promise.all([getRole(), getOnboardingDone()]);

      if (mounted) {
        setRole(storedRole ?? "observer");
        setDone(done);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const switchRole = (next: UserRole) => {
    setRole(next);
    void saveRole(next);
    openAppTab(ROLE_DEFAULT_TAB[next]);
  };

  const toggleOnboarding = () => {
    const next = !onboardingDone;

    void setOnboardingDone(next).then(() => setDone(next));
  };

  return (
    <div className="workspace-panel settings-panel">
      <AccountSection />

      <section className="settings-section">
        <h3>Your role</h3>
        <div className="role-switcher" role="group" aria-label="Your role">
          {(Object.keys(ROLE_LABELS) as UserRole[]).map((candidate) => (
            <button
              key={candidate}
              type="button"
              className={`type-button${role === candidate ? " is-active" : ""}`}
              onClick={() => switchRole(candidate)}
            >
              {ROLE_LABELS[candidate]}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h3>Onboarding</h3>
        <button type="button" className="status-button" onClick={toggleOnboarding}>
          {onboardingDone ? "Replay onboarding" : "Mark as complete"}
        </button>
      </section>

      <section className="settings-section">
        <h3>Data & system</h3>
        <div className="panel-actions">
          <a className="btn btn-secondary btn-sm" href="#/app/exports">
            Export / import
          </a>
          <a className="btn btn-secondary btn-sm" href="/developers">
            Developers
          </a>
        </div>
      </section>
    </div>
  );
}
