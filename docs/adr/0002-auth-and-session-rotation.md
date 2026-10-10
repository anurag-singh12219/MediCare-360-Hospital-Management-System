# ADR 0002: Authentication Architecture, Token Rotation, and Session Family Reuse Detection

## Status

Accepted

## Context

The legacy application suffered from fragmented and vulnerable authentication:

- Clerk was used for patients, while a custom JWT was stored directly in `localStorage` for doctors (vulnerable to XSS extraction).
- No token rotation or revocation mechanism existed; compromised tokens remained indefinitely valid until expiry.
- Frontend packages bundled `bcryptjs` directly into client code.

## Decision

We engineered a unified, high-security authentication and RBAC engine:

1. **Short-Lived Access Tokens**:
   - 15-minute lifespan, signed with `JWT_ACCESS_SECRET`.
   - Kept in memory on client applications (never in `localStorage`).
2. **Rotating Refresh Tokens with Session Families**:
   - 7-day lifespan, signed with `JWT_REFRESH_SECRET`.
   - Stored hashed (SHA-256) in MongoDB `Session` collection with TTL indexing.
   - Delivered strictly via `httpOnly`, `secure`, `sameSite: "strict"` cookie scoped to `/api/v1/auth`.
   - **Rotation**: Every `/refresh` call invalidates the presented refresh token and issues a new token pair with an incremented version counter within the same `family`.
   - **Reuse Detection**: If an already-rotated or revoked token is replayed (indicating token theft), the server immediately revokes **all** sessions within the entire `family` and emits an `AUTH_REFRESH_REUSE_DETECTED` audit log.
3. **Password Security**:
   - Bcrypt with 12 salt rounds on server-side only.
   - Forced password change (`mustChangePassword: true`) for staff created by administrators.
4. **Audit Trail**:
   - Immutable audit logs for all login successes, failures, registration, and security incidents.

## Consequences

### Positive

- XSS vulnerability eliminated (tokens cannot be extracted via JavaScript).
- Token replay attacks are detected immediately and neutralize the attacker's and victim's session family.
- Compliance with healthcare data security best practices and India's DPDP Act principles.

### Negative / Tradeoffs

- Requires client-side refresh interceptor logic to transparently refresh access tokens before/on 401.
