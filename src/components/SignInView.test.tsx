import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../lib/presentation';
import { model } from '../test/fixtures';
import { SignInView } from './SignInView';

afterEach(cleanup);

const idle = { readiness: 'ready', notice: null, error: null, busy: false } as const;

function renderView(overrides: Partial<Parameters<typeof SignInView>[0]> = {}) {
  const onSubmit = vi.fn();
  const onRetry = vi.fn();
  render(<SignInView model={model} {...idle} onSubmit={onSubmit} onRetry={onRetry} {...overrides} />);
  return { onSubmit, onRetry };
}

describe('SignInView', () => {
  it('offers labelled profile and passphrase fields that allow password managers and pasting', () => {
    renderView();

    const profile = screen.getByLabelText(copy(model, 'signInProfile'));
    const passphrase = screen.getByLabelText(copy(model, 'signInPassphrase'));
    expect(screen.getByRole('heading', { level: 1, name: copy(model, 'signInTitle') })).toBeVisible();
    expect(profile).toHaveAttribute('autocomplete', 'username');
    expect(passphrase).toHaveAttribute('type', 'password');
    expect(passphrase).toHaveAttribute('autocomplete', 'current-password');
    expect(passphrase).not.toHaveAttribute('maxlength', '0');
    expect(screen.getByRole('button', { name: copy(model, 'signInSubmit') })).toBeEnabled();
  });

  it('submits the typed profile and passphrase with the keyboard', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderView();

    await user.type(screen.getByLabelText(copy(model, 'signInProfile')), 'manager-harbor');
    await user.type(screen.getByLabelText(copy(model, 'signInPassphrase')), 'typed passphrase{Enter}');

    expect(onSubmit).toHaveBeenCalledWith({ profileId: 'manager-harbor', passphrase: 'typed passphrase' });
  });

  it('does not submit while a field is empty', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderView();

    await user.click(screen.getByRole('button', { name: copy(model, 'signInSubmit') }));
    await user.type(screen.getByLabelText(copy(model, 'signInProfile')), 'owner-demo');
    await user.click(screen.getByRole('button', { name: copy(model, 'signInSubmit') }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('announces a failed sign-in, keeps the profile, clears the passphrase and returns focus to it', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = render(<SignInView model={model} {...idle} onSubmit={onSubmit} onRetry={vi.fn()} />);
    await user.type(screen.getByLabelText(copy(model, 'signInProfile')), 'owner-demo');
    await user.type(screen.getByLabelText(copy(model, 'signInPassphrase')), 'wrong passphrase{Enter}');

    rerender(<SignInView model={model} {...idle} error="Not correct." onSubmit={onSubmit} onRetry={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Not correct.');
    expect(screen.getByLabelText(copy(model, 'signInProfile'))).toHaveValue('owner-demo');
    expect(screen.getByLabelText(copy(model, 'signInPassphrase'))).toHaveValue('');
    expect(screen.getByLabelText(copy(model, 'signInPassphrase'))).toHaveFocus();
  });

  it('disables the form while signing in', () => {
    renderView({ busy: true });

    expect(screen.getByRole('button', { name: copy(model, 'signInBusy') })).toBeDisabled();
    expect(screen.getByLabelText(copy(model, 'signInProfile'))).toBeDisabled();
  });

  it('tells a returning user their session ended', () => {
    renderView({ notice: copy(model, 'signInSessionEnded') });

    expect(screen.getByRole('status')).toHaveTextContent(copy(model, 'signInSessionEnded'));
  });

  it('shows an explicit no-profiles state with the command to run, and no form', () => {
    renderView({ readiness: 'no-profiles' });

    expect(screen.getByRole('heading', { level: 1, name: copy(model, 'noProfilesTitle') })).toBeVisible();
    expect(screen.getByText(copy(model, 'noProfilesCommand'))).toBeVisible();
    expect(screen.getByText(copy(model, 'noProfilesCommand')).tagName).toBe('CODE');
    expect(screen.queryByLabelText(copy(model, 'signInPassphrase'))).not.toBeInTheDocument();
  });

  it('offers a retry when the API cannot be reached, and a busy state while checking', async () => {
    const user = userEvent.setup();
    const { onRetry } = renderView({ readiness: 'unreachable' });

    expect(screen.getByRole('alert')).toHaveTextContent(copy(model, 'signInUnavailable'));
    await user.click(screen.getByRole('button', { name: copy(model, 'signInRetry') }));
    expect(onRetry).toHaveBeenCalledOnce();

    cleanup();
    renderView({ readiness: 'checking' });
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });
});
