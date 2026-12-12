import React from 'react';
import { render, screen } from '@testing-library/react';
import assert from 'node:assert/strict';
import { afterEach, describe, it, vi } from 'vitest';

vi.mock('framer-motion', async () => {
  const ReactModule = await import('react');
  const serialize = (value: unknown) =>
    typeof value === 'boolean' ? String(value) : JSON.stringify(value) ?? 'undefined';
  type MotionProps = {
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: { duration?: number; [key: string]: unknown };
    children?: React.ReactNode;
    [key: string]: unknown;
  };
  const MotionDiv = ReactModule.forwardRef<HTMLDivElement, MotionProps>((props, ref) => {
    const { initial, animate: _animate, exit, transition, children, ...domProps } = props;
    return ReactModule.createElement(
      'div',
      {
        ...(domProps as React.HTMLAttributes<HTMLDivElement>),
        ref,
        'data-motion-initial': serialize(initial),
        'data-motion-exit': serialize(exit),
        'data-motion-duration': String(
          (transition as { duration?: number } | undefined)?.duration ?? '',
        ),
      },
      children as React.ReactNode,
    );
  });
  MotionDiv.displayName = 'MotionDiv';

  return {
    motion: { div: MotionDiv },
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});

import { Modal } from '../src/components/ui/modal';

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  if (originalMatchMedia) {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
  } else {
    delete (window as Partial<Window>).matchMedia;
  }
  vi.restoreAllMocks();
});

describe('Modal reduced-motion behavior', () => {
  it('disables backdrop and dialog entrance and transform exit motion', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const { container } = render(
      React.createElement(Modal, {
        isOpen: true,
        onClose: vi.fn(),
        title: 'Reduced motion dialog',
        children: 'Dialog content',
      }),
    );

    const dialog = screen.getByRole('dialog');
    const backdrop = container.querySelector('[aria-hidden="true"]');
    assert.ok(backdrop);

    for (const element of [dialog, backdrop]) {
      assert.equal(element.getAttribute('data-motion-initial'), 'false');
      assert.equal(element.getAttribute('data-motion-duration'), '0');
      const exit = JSON.parse(element.getAttribute('data-motion-exit') ?? '{}') as Record<string, unknown>;
      assert.equal(exit.opacity, 0);
      assert.equal('scale' in exit, false);
      assert.equal('y' in exit, false);
    }
  });
});
