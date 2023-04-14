# Architecture and acceptance boundaries

An exact-decimal payroll studio: progressive illustrative tax bands, employee/employer pension lines, pay-date-selected rule versions and immutable finalized payslips.

## Domain guarantees

- A run pins the **latest rule version effective on its pay date**, never the current date or the newest future version.
- Rule versions are append-only. Published versions cannot be edited or deleted.
- Decimal.js performs all payroll arithmetic at 40-digit precision, with half-even integer-RWF rounding. API amounts are decimal strings, not binary floating-point money.
- Every payslip stores the employee identity, original rules and itemized results plus a canonical-key-order SHA-256 snapshot digest.
- Finalized periods and payslips are database-locked. Later salary changes or new rule versions cannot rewrite their history.
