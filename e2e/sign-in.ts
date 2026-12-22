import { expect, type Page } from '@playwright/test';

/**
 * The passphrase is generated per run by playwright.config.ts and handed to the API through its environment.
 * It is read here, typed into the form like a person would, and never written to a log or a file.
 */
function passphrase(): string {
  const value = process.env.RETAILPULSE_DEMO_PASSPHRASE;
  if (!value) throw new Error('RETAILPULSE_DEMO_PASSPHRASE is not set; run the suite through playwright.config.ts.');
  return value;
}

export async function signIn(page: Page, profileId = 'owner-demo') {
  await page.getByLabel('Profile ID').fill(profileId);
  await page.getByLabel('Passphrase').fill(passphrase());
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** The token lives in memory only, so a reload always returns to the sign-in screen. */
export async function reloadAndSignIn(page: Page, profileId = 'owner-demo') {
  await page.reload();
  await signIn(page, profileId);
}

export async function openWorkspace(page: Page, heading: string, expectedDataMode: string, profileId = 'owner-demo') {
  await page.goto('/');
  await signIn(page, profileId);
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  await expect(page.locator('.app-shell')).toHaveAttribute('data-mode', expectedDataMode);
}
