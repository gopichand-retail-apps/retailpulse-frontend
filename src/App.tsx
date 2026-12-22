import { useState } from 'react';
import { ModelFallbackBanner } from './components/ModelFallbackBanner';
import { SignInView } from './components/SignInView';
import { Workspace } from './components/Workspace';
import { useAppSettings } from './hooks/use-app-settings';
import { useSession } from './hooks/use-session';
import { useWorkspaceView } from './hooks/use-workspace-view';
import './App.css';
import './navigation-drawer.css';
import './sign-in.css';

function App() {
  const { model, usingBundledModel, retryingModel, retryModel, offline, theme, setTheme } = useAppSettings();
  const session = useSession(model);
  const viewState = useWorkspaceView();
  const [seenSubjectId, setSeenSubjectId] = useState<string | null>(null);

  if (!model) {
    return (
      <main className="bootstrap-screen" role="status" aria-busy="true">
        <span className="loading-spinner" aria-hidden="true" />
      </main>
    );
  }

  const { subject } = session;
  const banner = usingBundledModel ? (
    <ModelFallbackBanner model={model} retrying={retryingModel} onRetry={retryModel} />
  ) : null;
  if (!subject) {
    return (
      <>
        {banner}
        <SignInView
          model={model}
          theme={theme}
          readiness={session.readiness}
          notice={session.notice}
          error={session.error}
          busy={session.busy}
          onSubmit={(credentials) => void session.signIn(credentials)}
          onRetry={session.recheck}
        />
      </>
    );
  }

  // The same person signing back in after a 401 keeps their place; someone else starts clean.
  if (seenSubjectId !== subject.id) {
    setSeenSubjectId(subject.id);
    if (seenSubjectId !== null) viewState.reset();
  }

  return (
    <>
      {banner}
      <Workspace
        key={subject.id}
        model={model}
        subject={subject}
        offline={offline}
        theme={theme}
        setTheme={setTheme}
        viewState={viewState}
        onSignOut={() => {
          viewState.reset();
          void session.signOut();
        }}
      />
    </>
  );
}

export default App;
