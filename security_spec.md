# Kirenga Cargo Carriers — Security Specification

## 1. Data Invariants
1. **Protected Roles:** No authenticated user may self-assign `super_admin`, `admin`, or `staff` when creating or updating their own `/users/{userId}` document. Only the bootstrapped owner (`kirengacargocarriers@gmail.com` with `email_verified == true`), an existing `super_admin`/`admin`, or a matching verified `user_invites/{inviteId}` record created by an administrator may grant elevated roles.
2. **Account Status Enforcement:** Suspended accounts (`status == 'suspended'`) lose access to operational staff and admin actions synchronously via the live `/users/{request.auth.uid}` lookup.
3. **PII Isolation:** Sender/receiver phones, emails, and street addresses live exclusively inside `/bookings`, `/shipments`, `/customers`, and `/invoices`. Public tracking reads `/public_tracking/{trackingNumber}`, which contains zero PII and forbids collection listing by non-staff.
4. **Immutable Audit & Tracking Trails:** `/audit_logs` and `/tracking_events` are append-only (`allow update, delete: if false;`).
5. **Verified Financial State:** Only `admin`/`super_admin` or active `finance` department staff can mark a `/payments` document as `verified` or mark an `/invoices` record as `Paid`. Customers cannot alter charges, balances, or payment verification statuses.
6. **Public Booking Integrity:** Public bookings may only be created with `status == 'Booking Received'`, bounded field sizes, zero shadow fields, and server timestamps (`request.time`).
7. **Temporal & ID Integrity:** All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all `createdAt` / `updatedAt` mutations strictly equal `request.time`.
8. **Truthful Tracking Sources:** Tracking events restrict `source` strictly to `'operational_update'` or `'gps_device'`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. **Self-Elevation on User Create:** `{ "uid": "u1", "email": "attacker@example.com", "displayName": "X", "role": "super_admin", "department": "management", "status": "active", "createdAt": "server", "updatedAt": "server" }` -> Denied.
2. **Spoofed Unverified Admin Email:** `auth.token.email == "kirengacargocarriers@gmail.com"` with `auth.token.email_verified == false` attempting `/settings/integrations` write -> Denied.
3. **Role Tampering Update:** Customer updating `/users/{uid}` with `{ "role": "admin" }` -> Denied.
4. **Shadow Field Injection on Booking:** Public booking create containing `{ ..., "isPaid": true, "shippingChargeKes": 0 }` -> Denied by `hasOnly()`.
5. **PII Scraping on Public Tracking:** Unauthenticated `list` query on `/public_tracking` -> Denied.
6. **Customer Reading Another Customer's Shipment:** Customer `u2` executing `get` on `/shipments/s1` where `customerUid == "u1"` -> Denied.
7. **Forged Payment Verification:** Customer updating `/payments/p1` with `{ "status": "verified" }` -> Denied.
8. **Audit Log Deletion/Edit:** Admin or staff attempting `delete` or `update` on `/audit_logs/l1` -> Denied.
9. **Tracking Event Tampering:** Staff attempting `update` on `/tracking_events/e1` -> Denied.
10. **ID Poisoning:** Creating `/bookings/{1500_char_invalid_id}` -> Denied by `isValidId()`.
11. **Value Poisoning:** Updating `/shipments/s1` with `cargoDescription` length 50000 -> Denied by `isValidShipment()`.
12. **Integration Secrets Exposure:** Unauthenticated or customer user reading `/settings/integrations` -> Denied.
