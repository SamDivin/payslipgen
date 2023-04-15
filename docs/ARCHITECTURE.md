# Architecture and acceptance boundaries

An exact-decimal payroll studio: progressive illustrative tax bands, employee/employer pension lines, pay-date-selected rule versions and immutable finalized payslips.

## Domain guarantees

- A run pins the **latest rule version effective on its pay date**, never the current date or the newest future version.
- Rule versions are append-only. Published versions cannot be edited or deleted.
- Decimal.js performs all payroll arithmetic at 40-digit precision, with half-even integer-RWF rounding. API amounts are decimal strings, not binary floating-point money.
- Every payslip stores the employee identity, original rules and itemized results plus a canonical-key-order SHA-256 snapshot digest.
- Finalized periods and payslips are database-locked. Later salary changes or new rule versions cannot rewrite their history.
- Run creation is idempotent by payload hash and protected against duplicate-period races. Only ADMIN can finalize; PAYROLL can prepare drafts.
- An independent Python Decimal oracle agrees on **524 salary/rule combinations**, including thresholds, zero, rounding and a 999,999,999,999-RWF salary.

**Tax and pension brackets are illustrative training inputs, not current Rwanda tax law or advice.** Printed payslips are not legally certified. Browser Print / Save as PDF produces the selected itemized statement; no binary PDF library is embedded.

## Demo walkthrough

Sign in as Sam Divin (`sam`, ADMIN) or Inès Keza (`ines`, PAYROLL) using `demo-progress2023`. Create April 2023, inspect each employee's snapshot, then finalize as ADMIN. Create July 2023 to see the different effective version. Tax-version publication and salary maintenance are ADMIN API operations rather than hidden UI forms.
## Runtime and deployment

The UI is a real Next.js 16 App Router static export, served locally by a NestJS 11 application. All scripts, styles, fonts and illustrations are self-contained. CSP uses hashes of Next's generated inline bootstrap scripts rather than allowing arbitrary inline JavaScript. Rebuild before starting after frontend changes.

The API uses scrypt-hashed **seeded demo identities**, opaque one-hour sessions, HttpOnly/SameSite cookies for browsers and bearer tokens for native/API clients. State-changing cookie requests require `X-Requested-With: progression`; mismatched browser origins are rejected. Session tokens are hashed in the database. Demo users are not an external identity provider. Change `DEMO_PASSWORD` before creating a fresh database if needed. Existing passwords do not silently change on restart.

Without configuration, PGlite runs an ephemeral embedded PostgreSQL database. Set `DATABASE_PATH` to a writable directory for persistent PGlite, or `DATABASE_URL` for the real PostgreSQL adapter (`pg.Pool`, bounded connections, BEGIN/COMMIT/ROLLBACK and SQL row/table locks). The same integration suites were run against embedded PGlite **and a real PostgreSQL 17.12 instance**. Use a dedicated database per service. Do not point destructive test fixtures at production data.

The Compose manifest provides PostgreSQL 17 with a named data volume, a readiness check and this service. It requires a URL-safe `DB_PASSWORD` in your shell. Container execution itself was not tested in this sandbox. Use `DEMO_AUTH_ENABLED=true` explicitly to allow seeded demo auth when NODE_ENV is production; real production use still requires a real identity provider, least-privilege database roles, retention/backup policy, monitoring, TLS and an independent security review.

## Verification

```sh
npm run build
npm run typecheck
npm test
# Optional: uses CREATE/DROP DATABASE privileges on a local test server only:
ADMIN_DATABASE_URL=postgresql://user:password@localhost:5432/postgres npm run test:postgres
npm audit --audit-level=moderate
```

`test:postgres` creates a uniquely named temporary database, runs the suite against it, then drops it. Domain tests do not validate regulatory certification, scale or production identity integration. PostgreSQL triggers reject application-level UPDATE/DELETE operations but do not defend against a database owner altering triggers or truncating tables.

Git dates in this curriculum are retrospective reconstructions, not contemporaneous work records. Intermediate prefix snapshots may not build. GitHub Issue and PR events use real server-assigned dates.

## Migration and privilege boundary

The checked-in SQL uses idempotent CREATE statements and trigger replacements; it is a baseline schema, not a versioned migration runner. Apply schema changes through a reviewed migration workflow for durable production data. The provided database connection owns its demo schema; least-privilege role separation and off-system audit retention remain deployment work.
