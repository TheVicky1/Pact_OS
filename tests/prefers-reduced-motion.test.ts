/**
 * Unit tests for the usePrefersReducedMotion hook's initial render and updates.
 * The mounted-hook test exercises the production subscription; helper tests
 * separately cover the query-reading and event-handling functions.
 */

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import type { ReducedMotionQueryList } from '../src/hooks/use-prefers-reduced-motion';
import assert from 'node:assert/strict';
import {
  FORCE_REDUCED_MOTION_KEY,
  REDUCED_MOTION_QUERY,
  readInitialReducedMotion,
  setForceReducedMotionPreference,
  subscribeToReducedMotion,
  useForceReducedMotionPreference,
  usePrefersReducedMotion,
} from '../src/hooks/use-prefers-reduced-motion';

const originalMatchMedia = window.matchMedia;
const localStorageValues = new Map<string, string>();

beforeEach(() => {
  localStorageValues.clear();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => localStorageValues.get(key) ?? null,
      setItem: (key: string, value: string) => localStorageValues.set(key, String(value)),
      removeItem: (key: string) => localStorageValues.delete(key),
      clear: () => localStorageValues.clear(),
      key: (index: number) => Array.from(localStorageValues.keys())[index] ?? null,
      get length() {
        return localStorageValues.size;
      },
    } as Storage,
  });
});

afterEach(() => {
  localStorageValues.delete(FORCE_REDUCED_MOTION_KEY);
  if (originalMatchMedia) {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
  } else {
    delete (window as Partial<Window>).matchMedia;
  }
  vi.restoreAllMocks();
});

describe('usePrefersReducedMotion', () => {
  it('reports the reduced-motion preference during the first mounted render', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const valuesObservedDuringRender: boolean[] = [];
    const { result } = renderHook(() => {
      const value = usePrefersReducedMotion();
      valuesObservedDuringRender.push(value);
      return value;
    });

    assert.equal(valuesObservedDuringRender[0], true);
    assert.equal(result.current, true);
  });

  it('updates the mounted hook when the OS preference changes and removes its listener on unmount', () => {
    const query = new FakeQueryList(false);
    const addListener = vi.spyOn(query, 'addEventListener');
    const removeListener = vi.spyOn(query, 'removeEventListener');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => query),
    });

    const { result, unmount } = renderHook(() => usePrefersReducedMotion());
    assert.equal(result.current, false);

    const listener = addListener.mock.calls[0]?.[1];
    assert.ok(listener, 'the mounted hook subscribes to the media query');

    act(() => query.setMatches(true));
    assert.equal(result.current, true);

    act(() => query.setMatches(false));
    assert.equal(result.current, false);

    unmount();
    assert.equal(removeListener.mock.calls.length, 1);
    assert.equal(removeListener.mock.calls[0]?.[1], listener);
  });

  it('lets the Settings override enable reduced motion when the OS preference is off', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { result } = renderHook(() => usePrefersReducedMotion());
    assert.equal(result.current, false);

    act(() => setForceReducedMotionPreference(true));
    assert.equal(result.current, true);
  });

  it('reflects and clears the explicit Settings override', () => {
    const { result } = renderHook(() => useForceReducedMotionPreference());
    assert.equal(result.current, false);

    act(() => setForceReducedMotionPreference(true));
    assert.equal(result.current, true);

    act(() => setForceReducedMotionPreference(false));
    assert.equal(result.current, false);
  });

  it('keeps the in-memory override when storage reads work but writes fail', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('storage is full');
    });

    const { result } = renderHook(() => useForceReducedMotionPreference());
    act(() => setForceReducedMotionPreference(true));
    assert.equal(result.current, true);
  });
});

/** Fake MediaQueryList: holds listeners and fires them when `matches` changes. */
class FakeQueryList implements ReducedMotionQueryList {
  private listeners = new Set<(event: { matches: boolean }) => void>();

  constructor(public matches: boolean) {}

  addEventListener(
    _type: 'change',
    listener: (event: { matches: boolean }) => void,
  ): void {
    this.listeners.add(listener);
  }

  removeEventListener(
    _type: 'change',
    listener: (event: { matches: boolean }) => void,
  ): void {
    this.listeners.delete(listener);
  }

  /** Simulates the OS preference changing and fires change listeners. */
  setMatches(matches: boolean): void {
    this.matches = matches;
    for (const listener of [...this.listeners]) listener({ matches });
  }
}

describe('REDUCED_MOTION_QUERY', () => {
  it('is the standard prefers-reduced-motion reduce media query', () => {
    assert.equal(REDUCED_MOTION_QUERY, '(prefers-reduced-motion: reduce)');
  });
});

describe('readInitialReducedMotion (usePrefersReducedMotion initial value)', () => {
  it('returns false when there is no window (SSR)', () => {
    assert.equal(readInitialReducedMotion(undefined), false);
  });

  it('returns false when matchMedia is unavailable', () => {
    assert.equal(readInitialReducedMotion({}), false);
  });

  it('queries the reduced-motion media query and returns its match synchronously', () => {
    const queries: string[] = [];
    const win = {
      matchMedia: (q: string) => {
        queries.push(q);
        return { matches: true };
      },
    };
    assert.equal(readInitialReducedMotion(win), true);
    assert.deepEqual(queries, [REDUCED_MOTION_QUERY]);
  });

  it('returns false when the preference is not set', () => {
    const win = { matchMedia: () => ({ matches: false }) };
    assert.equal(readInitialReducedMotion(win), false);
  });
});

describe('subscribeToReducedMotion', () => {
  it('reports the initial preference immediately', () => {
    const seen: boolean[] = [];
    subscribeToReducedMotion(new FakeQueryList(true), (v) => seen.push(v));
    assert.deepEqual(seen, [true]);
  });

  it('reports false when the user does not prefer reduced motion', () => {
    const seen: boolean[] = [];
    subscribeToReducedMotion(new FakeQueryList(false), (v) => seen.push(v));
    assert.deepEqual(seen, [false]);
  });

  it('reports each change event from the media query list', () => {
    const query = new FakeQueryList(false);
    const seen: boolean[] = [];
    subscribeToReducedMotion(query, (v) => seen.push(v));

    query.setMatches(true);
    query.setMatches(false);

    assert.deepEqual(seen, [false, true, false]);
  });

  it('stops reporting after unsubscribe', () => {
    const query = new FakeQueryList(false);
    const seen: boolean[] = [];
    const unsubscribe = subscribeToReducedMotion(query, (v) => seen.push(v));

    unsubscribe();
    query.setMatches(true);

    assert.deepEqual(seen, [false]);
  });
});
