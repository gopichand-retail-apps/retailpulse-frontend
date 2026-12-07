import { useCallback, useEffect, useState } from 'react';
import { ApiError, getHealth, getMe, signIn as requestSignIn, signOut as requestSignOut } from '../lib/api';
import { copy } from '../lib/presentation';
import { onSessionRejected, setAccessToken } from '../lib/session';
import type { PublicModel, Subject } from '../lib/types';
import type { SignInReadiness } from '../components/SignInView';

export interface SessionState {
  /** Null while signed out. */
  subject: Subject | null;
  readiness: SignInReadiness;
  /** Why the last session ended, shown calmly above the sign-in form. */
  notice: string | null;
  /** Why the last sign-in attempt failed, already mapped to model copy. */
  error: string | null;
  busy: boolean;
  signIn: (credentials: { profileId: string; passphrase: string }) => Promise<void>;
  signOut: () => Promise<void>;
  recheck: () => void;
}

/**
 * Owns who is signed in. The token itself lives in lib/session (memory only); this hook holds the subject the
 * server reported and the sign-in screen's state. A rejected token from any request signs out here, once.
 */
export function useSession(model: PublicModel | null): SessionState {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [readiness, setReadiness] = useState<SignInReadiness>('checking');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkVersion, setCheckVersion] = useState(0);

  useEffect(() => {
    if (!model) return;
    return onSessionRejected(() => {
      setSubject(null);
      setError(null);
      setReadiness('checking');
      setNotice(copy(model, 'signInSessionEnded'));
    });
  }, [model]);

  useEffect(() => {
    if (!model || subject) return;
    const controller = new AbortController();
    void getHealth(model, controller.signal)
      .then((health) => {
        if (!controller.signal.aborted) setReadiness(health.profilesConfigured ? 'ready' : 'no-profiles');
      })
      .catch(() => {
        if (!controller.signal.aborted) setReadiness('unreachable');
      });
    return () => controller.abort();
  }, [model, subject, checkVersion]);

  const signIn = useCallback(
    async (credentials: { profileId: string; passphrase: string }) => {
      if (!model) return;
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const session = await requestSignIn(model, credentials);
        setAccessToken(session.accessToken);
        const me = await getMe(model);
        setSubject(me.subject);
      } catch (failure) {
        setAccessToken(null);
        if (failure instanceof ApiError && failure.code === 'NO_PROFILES_CONFIGURED') setReadiness('no-profiles');
        setError(failure instanceof ApiError ? failure.message : copy(model, 'signInUnavailable'));
      } finally {
        setBusy(false);
      }
    },
    [model],
  );

  const signOut = useCallback(async () => {
    if (!model) return;
    try {
      await requestSignOut(model);
    } catch {
      // The server session expires on its own; this browser forgets the token either way.
    }
    setAccessToken(null);
    setSubject(null);
    setError(null);
    setNotice(null);
    setReadiness('checking');
  }, [model]);

  const recheck = useCallback(() => {
    setReadiness('checking');
    setCheckVersion((version) => version + 1);
  }, []);

  return { subject, readiness, notice, error, busy, signIn, signOut, recheck };
}
