# Administrative Account Change Log

## 2026-12-02 — Admin login email reassignment

**Operator:** automated change requested and approved by account owner (Asia/Shanghai).

### Change
Reassigned the sole administrator account's login email while keeping the existing
password unchanged.

| Field | Before | After |
| --- | --- | --- |
| Firebase Auth email | `passertech@gmail.com` | `heyamanda37@gmail.com` |
| Firestore `users/{uid}.email` | `passertech@gmail.com` | `heyamanda37@gmail.com` |
| Password | `Qfs@2026` (unchanged) | `Qfs@2026` (unchanged) |
| Role / uid / username | `admin` / `wvSzK54JvrNYqXjiBp6pszcyCp63` / `quantumadmin` | unchanged |
| Email verified | `true` | `true` (unchanged) |

### Prerequisite action
The target address `heyamanda37@gmail.com` was already in use by a **separate
member account** (`RhHZvRgeRNbmiKCnSDIGdAFksTm1`, "Andrew Williams", `role: user`).
Firebase Authentication enforces unique emails, so that account was removed first
(with the owner's explicit approval):

- Deleted Firebase Auth user `RhHZvRgeRNbmiKCnSDIGdAFksTm1`.
- Deleted Firestore document `users/RhHZvRgeRNbmiKCnSDIGdAFksTm1`.
- Preflight confirmed no orphaned data: no subcollections, no `wallets/{uid}`
  document, and zero `walletTransactions` referencing that uid.

### Scope review — all components checked
- **Database (Firestore):** `users/{adminUid}.email` updated. All other fields
  (`firstName`, `lastName`, `username`, `phoneNumber`, `createdAt`,
  `role`) left untouched.
- **Authentication (Firebase Auth):** email updated via Admin SDK; password,
  verification status, and provider (`password`) unchanged.
- **Codebase:** no hardcoded occurrence of the old admin email
  (`passertech@gmail.com`) exists anywhere in the repository.
- **Notification systems:** the only outbound email integration (Resend, in
  `app/api/auth/send-verification/route.ts`) sends member verification emails and
  does **not** target the admin address — no change required.
- **Platform settings:** `platform_settings/main` does not exist; no stored admin
  email there.
- **Audit / funding records:** the admin email on audit and funding entries is read
  dynamically from the signed-in token, so records created from now on
  automatically use the new address. Historical records retain the email that was
  valid at the time of the action and were intentionally left unchanged.

### Verification
- `auth.getUserByEmail("heyamanda37@gmail.com")` → uid `wvSzK54JvrNYqXjiBp6pszcyCp63`
  (matches the admin).
- Old email `passertech@gmail.com` → `auth/user-not-found`.
- Login test via Identity Toolkit `accounts:signInWithPassword` with the new email
  and the existing password `Qfs@2026` → HTTP `200`, correct uid,
  `email_verified: true`.

### Rollback
To revert, repeat the same process in reverse (delete the current address from an
account if needed, then set `email` back on the Auth user and the Firestore
`users/{uid}` document). The password requires no change.
