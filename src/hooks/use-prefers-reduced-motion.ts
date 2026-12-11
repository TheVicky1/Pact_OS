'use client';

import { useSyncExternalStore } from 'react';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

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
 * Returns true when the user's OS asks for reduced motion
 * (`prefers-reduced-motion: reduce`). Updates live if the preference changes.
 * Uses useSyncExternalStore: the server snapshot is `false` so SSR and the
 * hydration pass match, and the real client value is read right after hydration.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToStore,
    getClientSnapshot,
    getServerSnapshot,
  );
}

function subscribeToStore(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  const listener = () => onStoreChange();
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

function getClientSnapshot(): boolean {
  return readInitialReducedMotion(typeof window === 'undefined' ? undefined : window);
}

function getServerSnapshot(): boolean {
  return false;
}
