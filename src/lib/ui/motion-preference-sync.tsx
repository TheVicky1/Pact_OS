'use client';

import { useEffect } from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';

/** Applies the effective motion preference to CSS transitions across the app. */
export function MotionPreferenceSync() {
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    document.documentElement.toggleAttribute('data-reduced-motion', prefersReducedMotion);
  }, [prefersReducedMotion]);

  return null;
}
