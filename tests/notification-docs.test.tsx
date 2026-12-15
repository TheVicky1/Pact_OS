import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('notification documentation', () => {
  it('covers the payload, proposed web push setup, and quiet hours', () => {
    expect(existsSync('docs/NOTIFICATIONS.md'), 'Notification documentation missing').toBe(true);
    const doc = readFileSync('docs/NOTIFICATIONS.md', 'utf8');
    const delivery = readFileSync('src/lib/notifications/delivery.ts', 'utf8');
    for (const section of ['## Payload', '## Web push and VAPID', '## Quiet hours']) {
      expect(doc).toContain(section);
    }
    for (const field of ['userId', 'type', 'title', 'body', 'actionUrl', 'idempotencyKey', 'metadata']) {
      expect(delivery).toContain(field);
      expect(doc).toContain(field);
    }
    expect(doc.match(/```mermaid/g)).toHaveLength(3);
  });
});
