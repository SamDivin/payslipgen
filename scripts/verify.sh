#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
npm ci --no-audit --no-fund
npm run build
npm run typecheck
npm test
if [ -n "${ADMIN_DATABASE_URL:-}" ]; then npm run test:postgres; fi
npm audit --audit-level=moderate
