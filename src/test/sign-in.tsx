import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { copy } from '../lib/presentation';
import { model } from './fixtures';
import { demoPassphrase } from './mock-api';

type User = ReturnType<typeof userEvent.setup>;

/** Fills the sign-in form the way a person does. Each call uses the one passphrase the mock API accepts. */
export async function signInThroughForm(user: User, profileId = 'owner-demo', passphrase = demoPassphrase) {
  // Pasting is how a password manager fills the form, and keeps every test from typing the passphrase key by key.
  await user.click(await screen.findByLabelText(copy(model, 'signInProfile')));
  await user.paste(profileId);
  await user.click(screen.getByLabelText(copy(model, 'signInPassphrase')));
  await user.paste(passphrase);
  await user.keyboard('{Enter}');
}

/** Renders the app and signs in, resolving once the workspace has replaced the sign-in screen. */
export async function renderSignedIn(profileId = 'owner-demo') {
  const user = userEvent.setup();
  const view = render(<App />);
  await signInThroughForm(user, profileId);
  await screen.findByRole('button', { name: copy(model, 'signOut') });
  return { user, view };
}
