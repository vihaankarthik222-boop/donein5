# DoneIn5 Firestore Security Specification

## 1. Data Invariants

1. **Strict Ownership**: Every `/users/{userId}` document is owned exclusively by the verified Firebase Auth user whose `uid` equals `{userId}`. No user may read, list, create, modify, or delete another user's document.
2. **No Enumeration**: `list` on `/users` is denied globally so accounts cannot be scraped.
3. **No PII Storage**: Emails, phone numbers, and addresses are never stored inside `/users/{userId}`.
4. **Strict Schema & Bounds**: Only explicitly allowlisted keys are permitted on create and update. Strings, arrays, maps, and numbers enforce strict type and size bounds (`activeKits <= 200`, `completedTasks <= 2000`, `activeDays <= 3650`, `unlockedBadges <= 100`, `uid` / `activeKitId <= 128`).
5. **Immutable Identity & Timestamps**: `uid` and `createdAt` cannot change after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Verified Accounts Only**: All writes require `request.auth.token.email_verified == true`.
7. **ID Poisoning Guard**: Single-document operations validate `userId` matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
8. **Global Default Deny**: Any unmatched collection/document path is denied for both reads and writes.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack | Expected Result |
|---|--------|-----------------|
| 1 | Unauthenticated `get` on `/users/alice` | `PERMISSION_DENIED` |
| 2 | Authenticated `bob` tries `get` on `/users/alice` | `PERMISSION_DENIED` |
| 3 | Authenticated `alice` tries `list` on `/users` | `PERMISSION_DENIED` |
| 4 | Unverified email `alice` tries `create` on `/users/alice` | `PERMISSION_DENIED` |
| 5 | `alice` creates `/users/alice` with `uid: "bob"` (Identity Spoofing) | `PERMISSION_DENIED` |
| 6 | `alice` creates `/users/alice` with shadow field `isAdmin: true` (Shadow Update) | `PERMISSION_DENIED` |
| 7 | `alice` creates `/users/alice` with spoofed `createdAt` != `request.time` | `PERMISSION_DENIED` |
| 8 | `alice` creates `/users/alice` with invalid `soundscapeMode: "metal"` | `PERMISSION_DENIED` |
| 9 | `alice` creates `/users/alice` with `xp: -500` or string `xp: "999"` (Value Poisoning) | `PERMISSION_DENIED` |
| 10 | `alice` updates `/users/alice` changing immutable `uid` or `createdAt` | `PERMISSION_DENIED` |
| 11 | `alice` updates `/users/alice` injecting `activeKits` with non-map first element | `PERMISSION_DENIED` |
| 12 | `alice` attempts `get`/`create` on `/users/bad$id!` or `/admins/alice` | `PERMISSION_DENIED` |
