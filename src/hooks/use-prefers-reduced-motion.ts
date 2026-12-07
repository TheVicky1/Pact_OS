'use client';

import { useEffect, useState } from 'react';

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
 * The initial value is read synchronously on the first render so that mounted
 * animations see the correct `initial` state. Defaults to false during SSR and
 * when `matchMedia` is unavailable.
 */
export function usePrefersReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    readInitialReducedMotion(typeof window === 'undefined' ? undefined : window),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    return subscribeToReducedMotion(
      window.matchMedia(REDUCED_MOTION_QUERY),
      setPrefersReducedMotion,
    );
  }, []);

  return prefersReducedMotion;
}
