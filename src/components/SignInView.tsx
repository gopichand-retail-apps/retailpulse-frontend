import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChartNoAxesCombined } from 'lucide-react';
import { copy } from '../lib/presentation';
import type { PublicModel, ThemeMode } from '../lib/types';

export type SignInReadiness = 'checking' | 'ready' | 'no-profiles' | 'unreachable';

interface SignInViewProps {
  model: PublicModel;
  readiness: SignInReadiness;
  /** A calm explanation shown above the form, for example that the last session ended. */
  notice: string | null;
  /** The reason the last attempt failed, already mapped to model copy. */
  error: string | null;
  busy: boolean;
  theme?: ThemeMode;
  onSubmit: (credentials: { profileId: string; passphrase: string }) => void;
  onRetry: () => void;
}

export function SignInView({
  model,
  readiness,
  notice,
  error,
  busy,
  theme = 'light',
  onSubmit,
  onRetry,
}: SignInViewProps) {
  return (
    <div className="app-shell sign-in-shell" data-theme={theme}>
      <main className="sign-in-panel">
        <span className="brand-lockup sign-in-brand">
          <span className="brand-mark">
            <ChartNoAxesCombined size={21} aria-hidden="true" />
          </span>
          <span className="brand-wordmark">{model.app.name}</span>
        </span>
        <SignInBody
          model={model}
          readiness={readiness}
          notice={notice}
          error={error}
          busy={busy}
          onSubmit={onSubmit}
          onRetry={onRetry}
        />
      </main>
    </div>
  );
}

function SignInBody(props: Omit<SignInViewProps, 'theme'>) {
  const { model, readiness, onRetry } = props;
  if (readiness === 'checking') {
    return (
      <p className="sign-in-status" role="status" aria-busy="true">
        <span className="loading-spinner" aria-hidden="true" />
        {copy(model, 'signInChecking')}
      </p>
    );
  }
  if (readiness === 'unreachable') {
    return (
      <>
        <h1>{copy(model, 'signInTitle')}</h1>
        <p className="inline-error" role="alert">
          {copy(model, 'signInUnavailable')}
        </p>
        <button type="button" className="button button-secondary" onClick={onRetry}>
          {copy(model, 'signInRetry')}
        </button>
      </>
    );
  }
  if (readiness === 'no-profiles') {
    return (
      <>
        <h1>{copy(model, 'noProfilesTitle')}</h1>
        <p>{copy(model, 'noProfilesBody')}</p>
        <pre className="sign-in-command">
          <code>{copy(model, 'noProfilesCommand')}</code>
        </pre>
        <p className="sign-in-note">{copy(model, 'noProfilesNote')}</p>
      </>
    );
  }
  return <SignInForm {...props} />;
}

function SignInForm({
  model,
  notice,
  error,
  busy,
  onSubmit,
}: Omit<SignInViewProps, 'theme' | 'readiness' | 'onRetry'>) {
  const [profileId, setProfileId] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const passphraseField = useRef<HTMLInputElement>(null);
  const isComplete = profileId.trim() !== '' && passphrase !== '';

  // After a refused attempt the passphrase is cleared (never kept for a retry) and focus goes back to it.
  const [reportedError, setReportedError] = useState<string | null>(null);
  if (error !== reportedError) {
    setReportedError(error);
    if (error) setPassphrase('');
  }
  useEffect(() => {
    if (error) passphraseField.current?.focus();
  }, [error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isComplete && !busy) onSubmit({ profileId: profileId.trim(), passphrase });
  }

  return (
    <>
      <h1>{copy(model, 'signInTitle')}</h1>
      <p>{copy(model, 'signInDescription')}</p>
      {notice ? (
        <p className="notice notice-pending" role="status">
          {notice}
        </p>
      ) : null}
      <form className="sign-in-form" onSubmit={submit} aria-busy={busy}>
        <label className="filter-control">
          <span>{copy(model, 'signInProfile')}</span>
          <input
            type="text"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={busy}
            value={profileId}
            onChange={(event) => setProfileId(event.target.value)}
          />
        </label>
        <label className="filter-control">
          <span>{copy(model, 'signInPassphrase')}</span>
          <input
            ref={passphraseField}
            type="password"
            name="password"
            autoComplete="current-password"
            required
            disabled={busy}
            aria-describedby={error ? 'sign-in-error' : undefined}
            aria-invalid={error ? true : undefined}
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
        </label>
        {error ? (
          <p id="sign-in-error" className="inline-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="button button-primary" disabled={busy}>
          {copy(model, busy ? 'signInBusy' : 'signInSubmit')}
        </button>
      </form>
    </>
  );
}
