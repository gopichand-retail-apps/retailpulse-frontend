/**
 * Starts the API for the empty-install browser tests: the default profile (no demo data, no sample sales) with
 * exactly one owner profile, created the way an operator would, through `profile:create`. The passphrase comes
 * from RETAILPULSE_DEMO_PASSPHRASE (generated per run by playwright.config.ts) and is piped on stdin, never
 * passed as an argument. The database is a temporary file that is removed when the API stops.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const backend = resolve(process.cwd());
const passphrase = process.env.RETAILPULSE_DEMO_PASSPHRASE;
if (!passphrase) throw new Error('RETAILPULSE_DEMO_PASSPHRASE must be set for the empty-install API.');

const directory = mkdtempSync(join(tmpdir(), 'retailpulse-e2e-empty-'));
process.env.RETAILPULSE_DB_PATH = join(directory, 'retailpulse.sqlite');
delete process.env.RETAILPULSE_PROFILE;

const created = spawnSync(
  process.execPath,
  ['src/profile-create.mjs', '--id', 'owner-demo', '--name', 'Demo owner', '--role', 'owner'],
  { cwd: backend, env: process.env, input: `${passphrase}\n`, encoding: 'utf8' },
);
if (created.status !== 0) {
  process.stderr.write(`profile:create failed (exit ${created.status}): ${created.stderr}\n`);
  process.exit(1);
}

process.on('exit', () => {
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch {
    // Windows can keep the file locked for a moment after the API closes; the OS temp folder is cleaned later.
  }
});

await import(pathToFileURL(join(backend, 'src', 'main.mjs')).href);
