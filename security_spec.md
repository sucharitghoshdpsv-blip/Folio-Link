# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. `public_hub/main` is publicly readable (`get` only; no collection listing) and writable strictly by a verified owner admin (`isOwnerAdmin()`), always enforcing `updatedAt == request.time`, exact key/size constraints, and a strictly validated `security` map (`fullSiteLocked`, 64-hex `passcodeHash`, bounded `hint`, `isDefaultDemoCode`).
2. `gallery_photos/{photoId}` items are readable only when `resource.data.visible == true || isOwnerAdmin()`. Public visitors can only increment/decrement `likes` by exactly `1` on visible photos via a strict `like_reaction` action branch; all structural edits, creates, and deletes require `isOwnerAdmin()`.
3. `subscribers/{subscriberId}` is PII-isolated: anyone can create a validated new subscriber record (`source == 'bio_hub'`, strict email regex and `subscribedAt == request.time`), while `get`, `list`, `update`, and `delete` are strictly restricted to `isOwnerAdmin()`.
4. `collab_inquiries/{inquiryId}` is PII-isolated: anyone can create a new inquiry with `status == 'new'` and `submittedAt == updatedAt == request.time`; only `isOwnerAdmin()` can read, list, triage (`status` `'new'`/`'reviewed'`), or delete inquiries.
5. `owner_private/{docId}` (including synced scrypt `studioAuth` hash+salt), `owner_digest/{docId}`, and `admins/{uid}` are strictly owner/admin only (`isOwnerAdmin()`), preventing credential exposure, digest note leaks, self-escalation, or analytics scraping.

## 2. Adversarial Payloads (Expected: `PERMISSION_DENIED`)
1. Writing `public_hub/main` (including `security.fullSiteLocked` or `security.passcodeHash`) with an unverified or non-owner Google account.
2. Injecting a shadow field `{ isAdmin: true }` into `public_hub/main`, `gallery_photos/{id}`, or `owner_digest/weekly`.
3. Creating `gallery_photos/{id}` with an `imageUrl` using `data:image/svg+xml`, non-base64 characters/whitespace in a `data:image/...;base64,` payload, `javascript:`, or exceeding 300,000 chars.
4. Updating `gallery_photos/{id}` as a visitor to change `title` or `imageUrl` while pretending to like a photo.
5. Updating `gallery_photos/{id}` as a visitor to jump `likes` from `10` to `99999` in one write.
6. Spoofing `owner_private/analytics` or `owner_digest/weekly` `get` or `list` as an anonymous or non-owner user.
7. Creating `admins/{myUid}` with `role: 'owner'` to self-assign admin privileges.
8. Reading/listing `/subscribers` as a signed-in non-owner user to harvest emails.
9. Reading `/collab_inquiries` as a non-owner user to leak brand budgets and contact emails.
