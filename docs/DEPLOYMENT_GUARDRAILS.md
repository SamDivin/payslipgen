# Deployment guardrails

- Seeded users are a demo identity system, not production provisioning. Configure real identity, rotate secrets and use least-privilege database roles before handling real data.
- PostgreSQL 17 integration suites pass, but a reviewed migration process, backup/restore drills, monitoring, TLS and load testing remain deployment requirements.
- Next.js assets are local static exports; hashed bootstrap scripts satisfy CSP. Do not add unsafe-inline JavaScript to work around a stale export; rebuild it instead.
- Database triggers protect application operations, not a privileged database owner who can drop them or truncate tables.
- Payroll rules are illustrative, not legal advice; support replies stay in the demo database, not external email. Read the repository-specific README before deploying.
- Git history dates are retrospective curriculum labels. GitHub PR/Issue activity uses actual server-assigned timestamps. No achievement badge is promised.
