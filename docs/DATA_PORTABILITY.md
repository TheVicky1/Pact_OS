# PACT Data Portability: Export Formats & Restore Validation

This document describes PACT OS's zero-dependency data export and restore
pipeline: the canonical JSON backup schema, the per-domain CSV files packed
into a ZIP bundle by a custom pure-TypeScript ZIP builder, and the Zod import
validation rules that guard every restore.

> [!NOTE]
> The modules below are the read-only reference for this document:
> [`src/lib/export/serializer.ts`](../src/lib/export/serializer.ts),
> [`src/lib/export/importer.ts`](../src/lib/export/importer.ts),
> [`src/lib/export/zip.ts`](../src/lib/export/zip.ts), and
> [`src/lib/validations/import.ts`](../src/lib/validations/import.ts).
> The export endpoint lives in
> [`src/app/api/user/export/route.ts`](../src/app/api/user/export/route.ts).
> Nothing in this document changes runtime behavior.

---

## 1. Export Formats

`GET /api/user/export` exports the authenticated user's complete account data
in one of two formats, selected by the `format` query parameter:

| Format | `format` value | Response | Filename |
| --- | --- | --- | --- |
| JSON (default) | `json` (or omitted) | `application/json; charset=utf-8` | `pact-os-export-<userId>-<timestamp>.json` |
| CSV / ZIP bundle | `csv` or `zip` | `application/zip` | `pact-os-export-<userId>-<timestamp>.zip` |

The timestamp in the filename is an ISO 8601 string with `:` and `.`
replaced by `-`. Responses carry `Cache-Control: no-store, no-cache,
must-revalidate, private` (plus `Pragma: no-cache` and `Expires: 0`), so
backups are never cached by browsers or proxies.

### Access control

The endpoint requires a signed-in Supabase session (`401` otherwise) and
enforces strict tenant isolation: if the request carries a `user_id` query
parameter that does not match the authenticated user, it is rejected with
`403`. An export can only ever contain the requesting user's own data.

### Why the ZIP builder is hand-written

`src/lib/export/zip.ts` implements ZIP packaging in pure TypeScript with
**zero third-party npm dependencies** — the file has no imports at all. It
writes standard PKZip structures directly (`createZipArchive`):

- Local file headers (signature `0x04034b50`, version needed 2.0), one per file.
- A central directory (signature `0x02014b50`) and an end-of-central-directory
  record (signature `0x06054b50`).
- Entries use the **Store method (compression method 0)** — files are stored
  uncompressed, so a bundle is readable by any ZIP tool without a decompressor.
- CRC-32 is computed per file from a hand-rolled table (`computeCrc32`).
- Filenames are UTF-8 (general purpose bit flag `0x0800`).

A dependency-free builder keeps the export path auditable and avoids pulling a
compression library into the server bundle for a format that is only a
container here. The trade-off is deliberate: bundles are larger than a
deflate-compressed archive, but every byte is produced by code in this repo.

---

## 2. JSON Backup Payload Schema

The JSON export is produced by `serializeUserAccountJson` in
[`src/lib/export/serializer.ts`](../src/lib/export/serializer.ts). It is a
single pretty-printed (2-space) JSON document with schema version
`2026-09-11.pact.v1` (`EXPORT_SCHEMA_VERSION`).

### Top-level metadata

| Field | Type | Notes |
| --- | --- | --- |
| `schema_version` | string | Always `2026-09-11.pact.v1` for exports produced by this version. Required on import. |
| `exported_at` | string | ISO 8601 timestamp of the export. |
| `user_id` | string | The exporting user's id. Rebound to the importing user on restore. |
| `profile` | object | `id`, `full_name`, `email`, `timezone` (defaults to `UTC`), `created_at`, `updated_at`. |
| `onboarding` | object | `status` (defaults to `completed`), `step` (defaults to `3`), `data`, `completed_at`. |

### Exported entity sections

The payload carries 18 entity sections, covering the 19 user-owned domains
the export route queries (25 Supabase queries in parallel, ordered by
`created_at`, `deadline_at`, or `updated_at` where relevant):

| Section | Contents |
| --- | --- |
| `goals` | Goal records. |
| `projects` | Project records (reference `goal_id`). |
| `tasks` | Task records (reference `project_id`, `goal_id`). |
| `commitments` | Task accountability commitments. |
| `verification_sessions` | Accountability verification sessions. |
| `waivers` | Accountability waivers. |
| `accountability_events` | Accountability events. |
| `consequence_definitions` | Consequence definitions. |
| `calendar_events` | Calendar events. |
| `google_calendar_sync` | Google Calendar sync state, or `null`. Sanitized on export (below). |
| `finance` | Object with `categories`, `transactions`, `recurring_transactions`, `budgets`. |
| `notifications` | Notification records. |
| `notification_channels` | Notification channel configs. Sanitized on export (below). |
| `integrations` | Object with `external_providers`. Sanitized on export (below). |
| `external_proof_evidence` | External proof evidence records. |
| `focus_sessions` | Focus session records. |
| `habits` | Object with `habits`, `occurrences`, `routine_templates`, `routine_items`. |
| `weekly_reviews` | Weekly review records. |

### What export sanitization strips

Before serialization, three sanitizers remove secrets that must never leave
the account in a backup file:

| Sanitizer | Strips |
| --- | --- |
| `sanitizeGoogleCalendarSync` | `access_token`, `refresh_token` from the Google Calendar sync state. |
| `sanitizeExternalProviders` | `access_token`, `token_expires_at` from each external provider record. |
| `sanitizeNotificationChannels` | `secret_key`, `webhook_secret` from each notification channel config. |

A restored backup therefore never re-imports a live credential: integrations
must be re-connected after restore.

### Backward compatibility

`schema_version` is the versioning hook for the whole payload. Contributors
adding a new exported domain must keep every existing section's shape stable
in the same schema version, and bump `EXPORT_SCHEMA_VERSION` when a section's
shape changes, so older backups stay distinguishable from newer ones. The
importer requires `schema_version` to be present (see §4) but does not reject
unknown versions today — the version string exists so tooling can tell
payloads apart.

---

## 3. CSV / ZIP Bundle

With `?format=csv` (or `?format=zip`), the route calls
`buildDomainCsvFiles` and packs the result with `createZipArchive`. The bundle
contains one RFC 4180 CSV file per domain (header row, `\r\n` line endings,
values quoted and double-quote-escaped when they contain a comma, quote, or
newline), for a total of 23 files:

| File | Domain |
| --- | --- |
| `profile.csv` | Exporting user's profile (single row). |
| `goals.csv` | Goals. |
| `projects.csv` | Projects. |
| `tasks.csv` | Tasks. |
| `commitments.csv` | Commitments. |
| `accountability_events.csv` | Accountability events. |
| `verification_sessions.csv` | Verification sessions. |
| `waivers.csv` | Waivers. |
| `consequence_definitions.csv` | Consequence definitions. |
| `calendar_events.csv` | Calendar events. |
| `finance_categories.csv` | Finance categories. |
| `finance_transactions.csv` | Finance transactions. |
| `finance_recurring_transactions.csv` | Recurring finance transactions. |
| `finance_budgets.csv` | Finance budgets. |
| `notifications.csv` | Notifications. |
| `external_proof_evidence.csv` | External proof evidence. |
| `integrations_metadata.csv` | External provider metadata (sanitized: no tokens). |
| `focus_sessions.csv` | Focus sessions. |
| `habits.csv` | Habits. |
| `habit_occurrences.csv` | Habit occurrences. |
| `routine_templates.csv` | Routine templates. |
| `routine_items.csv` | Routine items. |
| `weekly_reviews.csv` | Weekly reviews. |

The exact column list of each file is fixed per domain in
`buildDomainCsvFiles` ([`serializer.ts`](../src/lib/export/serializer.ts)).
The CSV bundle is a one-way, human-readable export: unlike the JSON backup,
CSV files are **not** re-importable — restore only accepts the JSON archive
(see §4).

---

## 4. Import & Restore Guardrails

Restores go through
[`src/lib/export/importer.ts`](../src/lib/export/importer.ts) and the Zod
schemas in [`src/lib/validations/import.ts`](../src/lib/validations/import.ts).
Every uploaded backup passes three gates, in order, before any data is
written.

### Gate 1 — Parse

`parseAndValidateBackupJson` rejects:

- Empty input (`Empty backup JSON provided.`).
- Malformed JSON (`JSON syntax error: …` with the parser's message).

### Gate 2 — Schema validation

The parsed payload must satisfy `userAccountBackupSchema`:

- `schema_version`: required, non-empty string.
- `exported_at`: required ISO 8601 datetime string (a non-empty string is
  also accepted).
- `user_id`: required, non-empty string.
- Every entity section is optional and defaults to an empty array (or an
  empty `finance` / `integrations` / `habits` object with empty collections),
  so a minimal backup with only the three metadata fields still parses.
- Individual entity records are free-form (`z.record(z.string(),
  z.unknown())`) — the schema validates the archive envelope, not each
  record's fields.

A failed check returns `Schema validation failed: <path>: <message>; …`
naming the offending field path. The reported `schemaVersion` is the
payload's own `schema_version`, surfaced so callers can log which backup
format was accepted.

### Gate 3 — Sanitize & reconcile

`sanitizeImportRecord` strips six forbidden keys from **every** record before
it is stored, and rebinds `user_id` to the importing user:

`access_token`, `refresh_token`, `token_secret`, `password_hash`,
`secret_key`, `webhook_secret`.

`reconcileEntityGraph` then rebuilds the relational graph across all 19
domains:

- Every entity id is remapped to a fresh `randomUUID()` by default, so
  imported rows can never collide with ids that already exist in the target
  account.
- Foreign keys follow the remap (`project.goal_id` → new goal id,
  `task.project_id` / `task.goal_id`, `commitment.task_id` /
  `commitment.source_consequence_id`, verification-session and waiver
  `commitment_id`, finance `category_id` /
  `recurring_transaction_id`, habit `habit_id`, routine `template_id`, and so
  on), preserving the full relational hierarchy.
- Missing or non-string ids are replaced with a fresh UUID instead of failing
  the import.
- The result reports per-domain counts, a `totalEntitiesCount`, a
  `remappedIdsCount`, the `idMap` (old id → new id), and any `warnings`.

Restore options (`importOptionsSchema`):

| Option | Default | Notes |
| --- | --- | --- |
| `conflictStrategy` | `skip_existing` | `skip_existing` / `overwrite` / `merge`. |
| `remapUserId` | `true` | Rebind all records to the importing user and remap ids. |
| `targetUserId` | — | Optional UUID of the importing user. |
| `validateForeignKeys` | `true` | Validate foreign-key integrity during reconciliation. |

### What the guardrails do not do

- They do not restore credentials: secrets are stripped on export (§2) and
  again on import (Gate 3), so integrations must be re-connected.
- They do not validate per-record field shapes beyond the envelope schema —
  an entity record with an unexpected field passes validation and is stored
  as-is (minus forbidden keys).
- They do not reject an unknown `schema_version` — see the backward
  compatibility note in §2.

---

## 5. Verification

The export/import pipeline is covered by
[`tests/data-import-restore.test.ts`](../tests/data-import-restore.test.ts)
(JSON parsing and validation, record sanitization, relational-graph
reconciliation and foreign-key integrity, and a full round-trip from
`serializeUserAccountJson` through `parseAndValidateBackupJson` to
`reconcileEntityGraph`) and
[`tests/onboarding-data-portability.test.ts`](../tests/onboarding-data-portability.test.ts).
Run them with:

```bash
node scratch/run-tests.mjs data-import-restore
node scratch/run-tests.mjs onboarding-data-portability
```

Documentation-only checks for this file:

```bash
node scratch/check-links.mjs   # 0 broken relative links
node scratch/secret-scan.mjs   # 0 secret findings
```

This change is documentation-only: no runtime code was modified. See also
[`docs/DATA_MODEL.md`](./DATA_MODEL.md) for the relational schemas behind
the exported sections, [`docs/SECURITY.md`](./SECURITY.md) for the zero-trust
boundaries the export endpoint enforces,
[`docs/LOCAL_FIRST_STORAGE.md`](./LOCAL_FIRST_STORAGE.md) for the client-side
storage tiers, and [`docs/TESTING.md`](./TESTING.md) for the test matrix.
