# Notifications

PACT defines notification payloads in `src/lib/notifications/delivery.ts` and notification types in `src/types/notifications.ts`. In-app delivery calls the `create_notification` Supabase RPC. The dispatcher can also queue delivery through other channels.

## Payload

`NotificationPayload` requires `userId`, `type`, `title`, and `body`. `actionUrl`, `idempotencyKey`, and `metadata` are optional. For example, a caller can construct this payload.

```ts
import type { NotificationPayload } from '@/lib/notifications/delivery';

const payload: NotificationPayload = {
  userId: 'example-user',
  type: 'task_deadline_approaching',
  title: 'Task due soon',
  body: 'Review your upcoming task.',
  actionUrl: '/app',
  idempotencyKey: 'task-123-deadline',
};
```

The in-app RPC receives the fields as `p_user_id`, `p_type`, `p_title`, `p_body`, `p_action_url`, `p_idempotency_key`, and `p_metadata`. Delivery results include `success` and `isConfigured` so callers can distinguish configuration failures.

```mermaid
flowchart TD
  A[NotificationPayload] --> B[Dispatch]
  B --> C[In-app RPC]
  B --> D[Configured secondary channels]
  C --> E[Delivery results]
  D --> E
```

## Web push and VAPID

The device schema accepts `web_push` as a platform, but the current mobile push module provides a provider integration point and does not implement browser subscription or VAPID delivery. The following is a proposed setup for a browser integration.

Generate a VAPID public/private key pair on the server. Keep the private key in server-side secret storage and expose only the public key to the browser. Register a service worker, request notification permission after a user gesture, and pass the decoded public key as `applicationServerKey` to `pushManager.subscribe`. Store the resulting subscription securely for the authenticated user. Remove expired subscriptions when the push provider reports them gone.

```mermaid
flowchart LR
  A[Browser permission] --> B[Service worker subscription]
  B --> C[Authenticated subscription storage]
  C --> D[Server sends with VAPID private key]
  D --> E[Service worker push event]
```

## Quiet hours

The notification dispatcher currently orders pending items by priority and creation time and retries failures with backoff. It has no quiet-hours evaluator. A future channel filter should evaluate the recipient's local time and configured schedule before delivery, including windows that cross midnight. Define how critical notifications and daylight-saving transitions are handled before implementing the filter.

For example, a proposed 22:00–07:00 window would defer a normal notification at 23:00 until the next local 07:00. A window from 09:00 to 17:00 would apply only within that same day.

```mermaid
flowchart TD
  A[Pending notification] --> B{Within quiet hours?}
  B -->|No| C[Deliver through enabled channels]
  B -->|Yes| D[Apply configured priority policy]
  D --> E[Defer until local window ends when required]
```
