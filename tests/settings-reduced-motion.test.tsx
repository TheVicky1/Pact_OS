import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreferencesSettingsCard } from '@/features/settings/components/preferences-settings-card';
import { FORCE_REDUCED_MOTION_KEY } from '@/hooks/use-prefers-reduced-motion';
import { MotionPreferenceSync } from '@/lib/ui/motion-preference-sync';

vi.mock('@/features/settings/actions', () => ({
  updateWorkspacePreferencesAction: vi.fn(),
}));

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
  cleanup();
  localStorageValues.delete(FORCE_REDUCED_MOTION_KEY);
  document.documentElement.removeAttribute('data-reduced-motion');
});

describe('PreferencesSettingsCard reduced-motion control', () => {
  it('stores the local override from the Accessibility setting', () => {
    render(
      <>
        <MotionPreferenceSync />
        <PreferencesSettingsCard preferences={{ fontScale: '100%' }} />
      </>,
    );

    const control = screen.getByRole('switch', { name: /Always reduce motion/ });
    expect(control).not.toBeChecked();

    fireEvent.click(control);

    expect(control).toBeChecked();
    expect(window.localStorage.getItem(FORCE_REDUCED_MOTION_KEY)).toBe('true');
    expect(document.documentElement).toHaveAttribute('data-reduced-motion');
  });
});
