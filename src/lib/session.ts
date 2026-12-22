/**
 * The bearer token lives here, in this module's memory, and nowhere else: not in storage, cookies or the URL.
 * A reload therefore signs the user out. Requests read the token at call time and report which token they used,
 * so a late "rejected" reply from an earlier session can never sign out the session that replaced it.
 */
export type RejectionCode = 'AUTH_REQUIRED' | 'SESSION_EXPIRED';

type RejectionListener = (code: RejectionCode) => void;

let accessToken: string | null = null;
const listeners = new Set<RejectionListener>();

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function onSessionRejected(listener: RejectionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportSessionRejected(usedToken: string, code: RejectionCode): void {
  if (accessToken === null || accessToken !== usedToken) return;
  accessToken = null;
  for (const listener of listeners) listener(code);
}
