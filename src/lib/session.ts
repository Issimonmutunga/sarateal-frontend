// Optional phone sign-in. Records never need it; it unlocks signed receipts
// and the live community. The phone number itself is never stored here: the
// server returns a signed token and a pseudonymous member id.

import { useEffect, useState } from "react";

import { ApiError, fetchFromApi, postToApi } from "./api";
import { db } from "./db";

export interface Session {
  token: string;
  memberId: string;
  expiresAt: number;
}

export interface OtpChallenge {
  challenge: string;
  expires_in: number;
  sent_to: string;
  delivery: "sms" | "console";
  dev_code?: string;
}

export const SESSION_EVENT = "sarateal:session";
export const SIGN_IN_EVENT = "sarateal:sign-in";

const SESSION_KEY = "session";
const NAME_KEY = "communityName";

export function openSignIn(): void {
  window.dispatchEvent(new Event(SIGN_IN_EVENT));
}

function isLive(session: Session | undefined | null): session is Session {
  return Boolean(session && session.expiresAt * 1000 > Date.now() + 60_000);
}

export async function getSession(): Promise<Session | null> {
  const record = await db.settings.get(SESSION_KEY);
  const session = record?.value as Session | undefined;

  return isLive(session) ? session : null;
}

async function saveSession(session: Session | null): Promise<void> {
  if (session) {
    await db.settings.put({ key: SESSION_KEY, value: session });
  } else {
    await db.settings.delete(SESSION_KEY);
  }

  window.dispatchEvent(new Event(SESSION_EVENT));
}

export async function requestCode(phone: string): Promise<OtpChallenge> {
  return postToApi<OtpChallenge>("/auth/otp/request", { phone });
}

export async function confirmCode(challenge: string, code: string): Promise<Session> {
  const body = await postToApi<{ token: string; member_id: string; expires_at: number }>(
    "/auth/otp/verify",
    { challenge, code },
  );
  const session = { token: body.token, memberId: body.member_id, expiresAt: body.expires_at };

  await saveSession(session);

  return session;
}

export async function signOut(): Promise<void> {
  await saveSession(null);
}

// Drop a token the server no longer accepts (expired, or the secret rotated).
export async function checkSession(): Promise<Session | null> {
  const session = await getSession();

  if (!session) {
    return null;
  }

  try {
    await fetchFromApi("/auth/me", session.token);
    return session;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await saveSession(null);
      return null;
    }

    return session;
  }
}

export async function getCommunityName(): Promise<string> {
  const record = await db.settings.get(NAME_KEY);

  return typeof record?.value === "string" ? record.value : "";
}

export async function saveCommunityName(name: string): Promise<void> {
  await db.settings.put({ key: NAME_KEY, value: name.trim() });
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9 _.-]{1,19}$/;

export function useSession(): { session: Session | null; name: string; ready: boolean } {
  const [state, setState] = useState<{ session: Session | null; name: string; ready: boolean }>({
    session: null,
    name: "",
    ready: false,
  });

  useEffect(() => {
    let mounted = true;

    const load = () =>
      void Promise.all([getSession(), getCommunityName()]).then(([session, name]) => {
        if (mounted) {
          setState({ session, name, ready: true });
        }
      });

    load();
    window.addEventListener(SESSION_EVENT, load);

    return () => {
      mounted = false;
      window.removeEventListener(SESSION_EVENT, load);
    };
  }, []);

  return state;
}

export function shortMemberTag(memberId: string): string {
  return memberId.slice(-4);
}
