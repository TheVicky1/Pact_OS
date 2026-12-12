'use client';

import { useSyncExternalStore } from 'react';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
export const FORCE_REDUCED_MOTION_KEY = 'pact.force-reduced-motion';
const MOTION_PREFERENCE_CHANGE_EVENT = 'pact:motion-preference-change';
let inMemoryForceReducedMotion = false;
let failedToPersistForceReducedMotion = false;

/**
 * Minimal structural shape of a `MediaQueryList`. Described locally so the
 * subscription logic can be unit tested with a plain `EventTarget`-based fake
 * instead of a real browser.
 */
export interface ReducedMotionQueryList {
  matches: boolean;
  addEventListener(type: 'change', listener: (event: { matches: boolean }) => void): void;
  removeEventListener(type: 'change', listener: (event: { matches: boolean }) => void): void;
}

/**
 * Reports the current reduced-motion preference to `onChange` immediately and
 * again on every `change` event from the media query list.
 *
 * @returns A function that removes the listener.
 */
export function subscribeToReducedMotion(
  query: ReducedMotionQueryList,
  onChange: (prefersReducedMotion: boolean) => void,
): () => void {
  const listener = (event: { matches: boolean }) => onChange(event.matches);

  onChange(query.matches);
  query.addEventListener('change', listener);

  return () => {
    query.removeEventListener('change', listener);
  };
}

/**
 * Reads the initial reduced-motion preference from a window-like object.
 * Returns false when there is no window (SSR) or no `matchMedia`.
 */
export function readInitialReducedMotion(
  win: { matchMedia?: (query: string) => { matches: boolean } } | undefined,
): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false;
  return win.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Returns true when the user's OS or explicit Settings preference asks for
 * reduced motion. Uses useSyncExternalStore so the server snapshot is `false`
 * and matches the hydration pass before the client preference is applied.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToStore,
    getClientSnapshot,
    getServerSnapshot,
  );
}

/** Whether the user has explicitly enabled reduced motion in Settings. */
export function useForceReducedMotionPreference(): boolean {
  return useSyncExternalStore(
    subscribeToPreference,
    getForcedPreferenceSnapshot,
    getServerSnapshot,
  );
}

/** Persist the local reduced-motion override and notify mounted subscribers. */
export function setForceReducedMotionPreference(force: boolean): void {
  if (typeof window === 'undefined') return;
  inMemoryForceReducedMotion = force;

  try {
    if (force) window.localStorage.setItem(FORCE_REDUCED_MOTION_KEY, 'true');
    else window.localStorage.removeItem(FORCE_REDUCED_MOTION_KEY);
    failedToPersistForceReducedMotion = false;
  } catch {
    failedToPersistForceReducedMotion = true;
    // The OS preference remains available if storage is disabled.
  }

  window.dispatchEvent(new Event(MOTION_PREFERENCE_CHANGE_EVENT));
}

function subscribeToStore(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const query =
    typeof window.matchMedia === 'function'
      ? window.matchMedia(REDUCED_MOTION_QUERY)
      : undefined;
  const listener = () => onStoreChange();
  query?.addEventListener('change', listener);
  window.addEventListener('storage', listener);
  window.addEventListener(MOTION_PREFERENCE_CHANGE_EVENT, listener);
  return () => {
    query?.removeEventListener('change', listener);
    window.removeEventListener('storage', listener);
    window.removeEventListener(MOTION_PREFERENCE_CHANGE_EVENT, listener);
  };
}

function subscribeToPreference(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  window.addEventListener('storage', onStoreChange);
  window.addEventListener(MOTION_PREFERENCE_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(MOTION_PREFERENCE_CHANGE_EVENT, onStoreChange);
  };
}

function getClientSnapshot(): boolean {
  return (
    getForcedPreferenceSnapshot() ||
    readInitialReducedMotion(typeof window === 'undefined' ? undefined : window)
  );
}

function getForcedPreferenceSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  if (failedToPersistForceReducedMotion) return inMemoryForceReducedMotion;

  try {
    return window.localStorage.getItem(FORCE_REDUCED_MOTION_KEY) === 'true';
  } catch {
    return inMemoryForceReducedMotion;
  }
}

function getServerSnapshot(): boolean {
  return false;
}
