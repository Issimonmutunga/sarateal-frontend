import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  NAME_PATTERN,
  SIGN_IN_EVENT,
  confirmCode,
  getCommunityName,
  requestCode,
  saveCommunityName,
  type OtpChallenge,
} from "../lib/session";
import { AppIcon } from "./AppIcon";

type Step = "phone" | "code" | "name" | "done";

export function SignInDialog() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOpen = () => {
      setStep("phone");
      setCode("");
      setError(null);
      setChallenge(null);
      setOpen(true);
    };

    window.addEventListener(SIGN_IN_EVENT, onOpen);

    return () => window.removeEventListener(SIGN_IN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("keydown", onKey);
    firstField.current?.focus();

    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  if (!open) {
    return null;
  }

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setChallenge(await requestCode(phone));
      setCode("");
      setStep("code");
    });
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();

    if (!challenge) return;

    void run(async () => {
      await confirmCode(challenge.challenge, code);
      const existing = await getCommunityName();

      setName(existing);
      setStep(existing ? "done" : "name");
    });
  };

  const submitName = (event: FormEvent) => {
    event.preventDefault();

    if (!NAME_PATTERN.test(name.trim())) {
      setError("Use 2–20 letters or numbers. Spaces, dots and dashes are fine.");
      return;
    }

    void run(async () => {
      await saveCommunityName(name);
      setStep("done");
    });
  };

  return (
    <div className="help-layer" role="presentation">
      <button type="button" className="help-backdrop" aria-label="Close sign in" onClick={() => setOpen(false)} />
      <div className="help-dialog signin-dialog" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <div className="help-head">
          <h2 id="signin-title">
            {step === "phone" && "Sign in with your phone"}
            {step === "code" && "Enter the code"}
            {step === "name" && "What should people call you?"}
            {step === "done" && "You're signed in"}
          </h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => setOpen(false)}>
            <AppIcon name="x" />
          </button>
        </div>

        {step === "phone" && (
          <form className="signin-form" onSubmit={submitPhone}>
            <p className="signin-lead">
              Signing in is optional. It lets Sarateal vouch for your records and lets you talk with other
              farmers and buyers.
            </p>
            <label className="signin-field">
              <span>Phone number</span>
              <span className="signin-input">
                <AppIcon name="phone" size={18} />
                <input
                  ref={firstField}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0712 345 678"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
              </span>
            </label>
            <ul className="signin-promises">
              <li>
                <AppIcon name="lock" size={16} />
                Your number is never shown to anyone, and Sarateal doesn't keep it.
              </li>
              <li>
                <AppIcon name="shield" size={16} />
                Your records still stay on this device.
              </li>
            </ul>
            {error && <p className="signin-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary signin-submit" disabled={busy || phone.trim().length < 9}>
              {busy ? "Sending…" : "Send me a code"}
            </button>
          </form>
        )}

        {step === "code" && challenge && (
          <form className="signin-form" onSubmit={submitCode}>
            <p className="signin-lead">
              We sent a 6-digit code to <strong>{challenge.sent_to}</strong>. It expires in{" "}
              {Math.round(challenge.expires_in / 60)} minutes.
            </p>
            {challenge.dev_code && (
              <p className="signin-dev">
                Development server: SMS is off, your code is <strong>{challenge.dev_code}</strong>.
              </p>
            )}
            <label className="signin-field">
              <span>Code</span>
              <input
                ref={firstField}
                className="signin-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                required
              />
            </label>
            {error && <p className="signin-error" role="alert">{error}</p>}
            <div className="signin-actions">
              <button type="button" className="text-button" onClick={() => setStep("phone")}>
                Use a different number
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || code.length !== 6}>
                {busy ? "Checking…" : "Sign in"}
              </button>
            </div>
          </form>
        )}

        {step === "name" && (
          <form className="signin-form" onSubmit={submitName}>
            <p className="signin-lead">
              This is how you'll appear in the community. Use a nickname if you like. A short tag is added so nobody
              can pretend to be you.
            </p>
            <label className="signin-field">
              <span>Display name</span>
              <input
                ref={firstField}
                maxLength={20}
                placeholder="e.g. Mama Mboga"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </label>
            {error && <p className="signin-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary signin-submit" disabled={busy}>
              Continue
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="signin-form">
            <p className="signin-lead">
              Your new records will now be checked and signed, so others can trust them. You can join the live
              community whenever you like.
            </p>
            <div className="signin-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                Close
              </button>
              <a className="btn btn-primary" href="/app#/app/community" onClick={() => setOpen(false)}>
                <AppIcon name="chat" size={16} />
                Open the community
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
