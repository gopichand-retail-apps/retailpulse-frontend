import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken, onSessionRejected, reportSessionRejected, setAccessToken } from './session';

afterEach(() => {
  setAccessToken(null);
});

describe('in-memory session', () => {
  it('holds the token only in memory and never in browser storage', () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    setAccessToken('token-a');

    expect(getAccessToken()).toBe('token-a');
    expect(local).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });

  it('tells listeners when the server rejects the token that is current', () => {
    const listener = vi.fn();
    const stop = onSessionRejected(listener);
    setAccessToken('token-a');

    reportSessionRejected('token-a', 'SESSION_EXPIRED');

    expect(listener).toHaveBeenCalledWith('SESSION_EXPIRED');
    expect(getAccessToken()).toBeNull();
    stop();
  });

  it('ignores a rejection that belongs to an earlier session', () => {
    const listener = vi.fn();
    const stop = onSessionRejected(listener);
    setAccessToken('token-b');

    reportSessionRejected('token-a', 'SESSION_EXPIRED');

    expect(listener).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('token-b');
    stop();
  });

  it('ignores a rejection when nobody is signed in', () => {
    const listener = vi.fn();
    const stop = onSessionRejected(listener);

    reportSessionRejected('token-a', 'AUTH_REQUIRED');

    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it('stops notifying a listener once it unsubscribes', () => {
    const listener = vi.fn();
    onSessionRejected(listener)();
    setAccessToken('token-a');

    reportSessionRejected('token-a', 'AUTH_REQUIRED');

    expect(listener).not.toHaveBeenCalled();
  });
});
