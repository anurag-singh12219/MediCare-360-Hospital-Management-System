# ADR 0003: Slot Engine Architecture, Timezone Boundary Handling, and Bounded Catalogue Queries

## Status

Accepted

## Date

2026-10-11

## Context

In healthcare platforms like MediCare 360, doctor availability and appointment scheduling require strict correctness:

1. **Dynamic Schedule Resolution**: Doctors have differing weekly shift hours (e.g. 09:00 - 13:00, 16:00 - 20:00), varied slot durations (15, 30, 45, or 60 minutes), and scheduled rest/break times (e.g. 13:00 - 14:00 lunch).
2. **Leave Exclusions**: Doctors take full-day leaves (conferences, annual leave) and partial-day emergency leaves (surgical emergency duty, departmental meetings). Slots within leave windows must never be bookable.
3. **Timezone Pitfalls**: The platform operates in Indian Standard Time (`Asia/Kolkata`, UTC+05:30). Booking across midnight UTC without strict timezone awareness causes day-of-week calculation off-by-one errors (e.g., Sunday 02:00 IST is Saturday 20:30 UTC).
4. **Search Performance & ReDoS Defense**: The catalogue contains dozens of doctors, medical specialties, and public patient searches. Unsanitized regex queries allow catastrophic backtracking (ReDoS attacks), and unbounded catalogue queries (`limit=999999`) risk memory exhaustion and DoS.
5. **High Read Concurrency**: Slot availability queries are frequent (e.g. patients toggling dates in appointment booking UI), whereas doctor schedules and leaves change infrequently.

## Decision

### 1. Dynamic On-The-Fly Slot Engine

Rather than generating and persisting millions of empty slot documents into MongoDB for every doctor for 365 days, MediCare 360 generates slots dynamically on-the-fly:

- Doctors have weekly `AvailabilityRule` documents (`dayOfWeek`, `startTime`, `endTime`, `slotDurationMinutes`, optional `breakStart`, `breakEnd`).
- When a client queries `GET /api/v1/doctors/:id/slots?date=YYYY-MM-DD`:
  1. The target date is validated: must not be in the past, and cannot exceed a 30-day booking horizon.
  2. Day of the week is computed strictly in Indian Standard Time (`Asia/Kolkata`).
  3. Doctor's active `AvailabilityRule` for that weekday is fetched.
  4. Time slots are generated iteratively from `startTime` to `endTime` using `slotDurationMinutes`.
  5. Any slot falling within the `breakStart` - `breakEnd` window is skipped.
  6. Any slot whose time window falls in the past (if querying today's date) is marked unavailable.
  7. Any slot overlapping an approved doctor `Leave` (full-day or partial-day) is filtered out.
  8. Any slot overlapping an already confirmed appointment is marked unavailable.

### 2. Multi-Tier Redis Caching Strategy

- Generated slot maps for any `(doctorId, date)` tuple are cached in Redis under the key `slots:{doctorId}:{date}` with a 30-second TTL.
- Subsequent requests within the 30-second window are served directly from cache (sub-millisecond latency).
- When a doctor applies for leave or updates their schedule, or when an appointment is booked/cancelled, the corresponding doctor slot cache key is proactively invalidated (`CacheService.del(slots:{doctorId}:*)`).
- `CacheService` includes an automated in-memory LRU fallback in local test environments where Redis is not connected.

### 3. Bounded Catalogue Queries & ReDoS Mitigation

- All search inputs in `DoctorService`, `DepartmentService`, `PackageService`, and `ClinicalService` are strictly sanitized with `escapeRegex` (`/[.*+?^${}()|[\]\\]/g, "\\$&"`). Malicious regex payloads like `.*(((([[` are treated as literal characters and cannot trigger catastrophic backtracking.
- All catalogue listing endpoints enforce strict pagination caps:
  - Default `limit = 20`.
  - Max capped at `limit = 50` via `Math.min(50, Math.max(1, limit))`.
- All text queries are indexed in MongoDB:
  - Compound and single indexes on `Department(slug)`, `Doctor(departmentId, status, consultationFee, experienceYears)`, `Medicine(name, genericName, drugClass)`, `Interaction(drugClassA, drugClassB)`.

## Consequences

### Positive

- **Correctness**: Eliminates booking overlaps during breaks, leaves, and across timezone boundaries.
- **Performance**: High read throughput via Redis caching with sub-millisecond response times.
- **Resource Efficiency**: Zero storage overhead from millions of unbooked empty slot documents in MongoDB.
- **Security**: Complete protection against ReDoS and pagination resource exhaustion.

### Negative / Trade-offs

- If a doctor changes their schedule without invalidating cache, there is a maximum 30-second staleness window. Proactive cache invalidation on appointment creation and leave approval mitigates this.
