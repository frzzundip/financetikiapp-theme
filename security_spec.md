# Security Specification — TIKI FinanceHub

## 1. Data Invariants
1. **Default Deny**: Every collection path is denied by default (`match /{document=**} { allow read, write: if false; }`).
2. **Email Verification Gate**: All authenticated reads and writes require `request.auth.token.email_verified == true`.
3. **Admin Bootstrap & Non-Self-Promotion**:
   - The authoritative admin check uses `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrap email `frzznaim@gmail.com`.
   - Regular users (`karyawan`) cannot create an `/admins/{uid}` record or modify `role` / `isActive` on their `/users/{uid}` document.
4. **PII Isolation**:
   - `email` is stored exclusively inside `/users/{userId}/private/info`, readable only by the owner (`request.auth.uid == userId`) or an Admin.
   - `/users/{userId}` holds no PII and can be read only by its owner or an Admin; listing all users is Admin-only.
5. **Relational Integrity on Transactions**:
   - Every transaction created in `/transactions/{transactionId}` MUST reference an existing menu document in `/menus/{menuId}` via `exists()`.
   - `createdBy` must equal `request.auth.uid` on creation and is immutable on update.
   - `createdAt` must equal `request.time` on creation and remain immutable on update.
   - `updatedAt` must equal `request.time` on every write.
6. **Terminal State Locking on Verified Transactions**:
   - Once an Admin sets a transaction's `status` to `'terverifikasi'`, Karyawan cannot edit or delete that transaction; only Admin can adjust or remove it.
7. **Dynamic Menu Protection**:
   - Only Admin can create, update, reorder, archive, or delete `/menus/{menuId}`.
   - Karyawan can only list menus where `isActive == true`.
8. **Strict Key & Size Guards**:
   - Every write enforces `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update, plus string `.size()`, numeric ranges, and regex ID guards (`^[a-zA-Z0-9_\\-]+$`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promotion to Admin**: Karyawan sends `PATCH /users/{uid}` with `{ "role": "admin" }`. -> `PERMISSION_DENIED`.
2. **Fake Admin Record**: Karyawan sends `PUT /admins/{uid}` with `{ "uid": uid, "grantedBy": uid }`. -> `PERMISSION_DENIED`.
3. **Email Spoof Attack**: Unverified account with email `frzznaim@gmail.com` and `email_verified: false` tries to list `/users`. -> `PERMISSION_DENIED`.
4. **PII Cross-Read**: Karyawan A tries `GET /users/{karyawanB}/private/info`. -> `PERMISSION_DENIED`.
5. **Orphan Transaction**: User submits transaction with `"menuId": "menu_tidak_ada"`. -> `PERMISSION_DENIED` (`exists()` fails).
6. **Shadow Field Injection**: User submits transaction with extra field `"isApprovedByCEO": true`. -> `PERMISSION_DENIED` (`hasOnly()` fails).
7. **Identity Spoofing**: Karyawan A creates transaction with `"createdBy": "uid_karyawan_B"`. -> `PERMISSION_DENIED`.
8. **Negative/Zero Amount Poisoning**: User submits transaction with `"amount": -500000` or `"amount": 0`. -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User creates transaction with `"createdAt": "2020-01-01T00:00:00Z"`. -> `PERMISSION_DENIED` (`!= request.time`).
10. **Verified Record Tampering**: Karyawan tries to edit or delete a transaction whose `status == "terverifikasi"`. -> `PERMISSION_DENIED`.
11. **Menu Hijacking**: Karyawan tries to create/update a menu in `/menus/{menuId}`. -> `PERMISSION_DENIED`.
12. **Oversized ID/Description Poisoning**: User passes a 2KB document ID or 5KB description string. -> `PERMISSION_DENIED`.
