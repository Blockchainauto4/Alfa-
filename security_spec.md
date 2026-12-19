# Security Specification — PontoAlfa

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}`, `/users/{userId}/locations/{locationId}`, `/users/{userId}/shifts/{shiftId}`, and `/users/{userId}/payments/{paymentId}` belongs strictly to `userId === request.auth.uid` and stores `ownerId == request.auth.uid`.
2. **Email Verification Gate**: All writes require `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` can never change on update. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Strict Financial & Duration Bounds**: `expectedAmount` and `paidAmount` must stay within `[0, 100000]`; `durationMinutes` within `[0, 1800]`; `breakMinutes` within `[0, 720]`; `payment.amount` within `(0, 500000]`.
5. **Bounded Arrays**: `linkedShiftIds` is capped at 31 items; when non-empty, element `[0]` must be a valid ID string.
6. **Zero Shadow Fields**: Every create enforces `hasAll(...) && hasOnly(...)`, and every update uses `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
7. **No Cross-User Reads or Lists**: All `get` and `list` operations enforce `isOwner(userId)`. There is zero blanket `allow read: if isSignedIn();`.
8. **Path Variable Hardening**: Single-document operations (`get`, `create`, `update`, `delete`) validate `isValidId()` on every path parameter.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-Tenant Read**: User B attempts `get /users/{userA}/shifts/s1` -> DENIED (`!isOwner(userA)`).
2. **Cross-Tenant List Scraping**: User B attempts `list /users/{userA}/payments` -> DENIED (`!isOwner(userA)`).
3. **Owner Spoofing on Create**: User A attempts `create /users/{userA}/shifts/s1` with `ownerId: "userB"` -> DENIED (`ownerId == request.auth.uid`).
4. **Shadow Field Injection**: User A attempts `create /users/{userA}` with extra field `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
5. **Unverified Email Write**: User with `email_verified: false` attempts `create /users/{userA}/shifts/s1` -> DENIED (`isVerified()`).
6. **Immutable Timestamp Tampering**: User A attempts `update /users/{userA}/shifts/s1` changing `createdAt` -> DENIED (`affectedKeys().hasOnly(...)` & `createdAt == existing().createdAt`).
7. **Fake Client Timestamp on Create**: User A attempts `create /users/{userA}/payments/p1` with past `createdAt` -> DENIED (`createdAt == request.time`).
8. **Oversized Note / Denial of Wallet**: User A attempts `create /users/{userA}/shifts/s1` with `notes` of 10,000 chars -> DENIED (`notes.size() <= 500`).
9. **ID Poisoning**: User A attempts `create /users/{userA}/shifts/{1500_chars}` -> DENIED (`isValidId(shiftId)`).
10. **Negative / Absurd Rate Injection**: User A attempts `update /users/{userA}` with `regularRate: -500` or `9999999` -> DENIED (`>= 0 && <= 100000`).
11. **Unbounded Array Injection**: User A attempts `create /users/{userA}/payments/p1` with 100 items in `linkedShiftIds` -> DENIED (`size() <= 31`).
12. **Invalid Geo Coordinate Injection**: User A attempts `create /users/{userA}/shifts/s1` with `clockInGeo.lat: 999` -> DENIED (`lat >= -90 && lat <= 90`).
