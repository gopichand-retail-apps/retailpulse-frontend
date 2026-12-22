import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { copy } from './lib/presentation';
import { contentModel, model } from './test/fixtures';
import { createApiFetch, type ModelFailure } from './test/mock-api';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const failures: Array<[string, ModelFailure]> = [
  ['a server error', 'server'],
  ['a reply that is not JSON', 'not-json'],
  ['JSON that is not a content model', 'invalid'],
  ['a network error', 'network'],
];

describe('content model fallback (RP-R4)', () => {
  it.each(failures)(
    'renders the app from the bundled model, with a polite banner, after %s',
    async (_name, failure) => {
      vi.stubGlobal('fetch', createApiFetch({ modelFailure: failure }));

      render(<App />);

      expect(await screen.findByRole('heading', { level: 1, name: copy(model, 'signInTitle') })).toBeVisible();
      const banner = screen.getByText(copy(model, 'modelFallbackNotice'));
      expect(banner.closest('[role="status"]')).not.toBeNull();
      expect(screen.getByRole('button', { name: copy(model, 'modelFallbackRetry') })).toBeVisible();
      expect(screen.queryByText('CONTENT_MODEL_UNAVAILABLE')).toBeNull();
    },
  );

  it('refetches on Retry and swaps in the fresh model, removing the banner', async () => {
    const behavior: { modelFailure?: ModelFailure; model?: typeof contentModel } = { modelFailure: 'server' };
    vi.stubGlobal('fetch', createApiFetch(behavior));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(copy(model, 'modelFallbackNotice'));

    const fresh = structuredClone(contentModel);
    fresh.messages.signInTitle = 'Welcome back to the freshly loaded copy';
    behavior.modelFailure = undefined;
    behavior.model = fresh;
    await user.click(screen.getByRole('button', { name: copy(model, 'modelFallbackRetry') }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome back to the freshly loaded copy' }),
    ).toBeVisible();
    expect(screen.queryByText(copy(model, 'modelFallbackNotice'))).toBeNull();
  });

  it('keeps the banner and the bundled copy when Retry fails again', async () => {
    vi.stubGlobal('fetch', createApiFetch({ modelFailure: 'network' }));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(copy(model, 'modelFallbackNotice'));

    await user.click(screen.getByRole('button', { name: copy(model, 'modelFallbackRetry') }));

    expect(await screen.findByRole('button', { name: copy(model, 'modelFallbackRetry') })).toBeEnabled();
    expect(screen.getByText(copy(model, 'modelFallbackNotice'))).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: copy(model, 'signInTitle') })).toBeVisible();
  });

  it('shows no banner when the model loads normally', async () => {
    vi.stubGlobal('fetch', createApiFetch());

    render(<App />);

    await screen.findByRole('heading', { level: 1, name: copy(model, 'signInTitle') });
    expect(screen.queryByText(copy(model, 'modelFallbackNotice'))).toBeNull();
  });
});
