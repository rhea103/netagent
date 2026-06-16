# Scope: E2E Testing Track

## Architecture
- Opaque-box, requirement-driven E2E test suite running against the FastAPI backend and React frontend.
- Standard python-based test runner using `pytest` and `httpx`/`requests` for API endpoints, and `playwright` for frontend UI integration.
- Configurable base URLs via environment variables (`BACKEND_URL`, `FRONTEND_URL`).

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| E1 | Test Infra & Runner Setup | Create `TEST_INFRA.md` at project root; implement test runner and basic harness in `tests_e2e/` | None | DONE |
| E2 | Tier 1: Feature Coverage | Implement 25+ tests (5 per feature) in `tests_e2e/` for all 5 core features | E1 | IN_PROGRESS |
| E3 | Tier 2: Boundary & Edge | Implement 25+ tests (5 per feature) in `tests_e2e/` covering limits and error cases | E2 | PLANNED |
| E4 | Tier 3 & 4: Combo & Real-World | Implement 5+ Tier 3 tests, 5+ Tier 4 tests, and write `TEST_READY.md` at project root | E3 | PLANNED |

## Interface Contracts
- The test suite uses the endpoints defined in `PROJECT.md`:
  - Active Scan: POST `/api/scans`, GET `/api/scans`, GET `/api/scans/{id}`
  - Passive Traffic: POST `/api/alerts/capture`, POST `/api/alerts/analyze-pcap`, GET `/api/alerts`
  - AI Explanation: POST `/api/explain`
- The frontend will be verified via Playwright UI actions (button clicks, form inputs, route navigations) on corresponding views.
