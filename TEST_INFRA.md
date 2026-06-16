# E2E Test Infra: NetAgent

## Test Philosophy
- Opaque-box, requirement-driven. No dependency on implementation design.
- Methodology: Category-Partition + Boundary Value Analysis (BVA) + Pairwise Combinatorial Testing + Real-World Workload Testing.
- Target endpoints and UI are exercised externally without mocking the production database or internal classes.

## Feature Inventory
| # | Feature | Source (requirement) | Tier 1 | Tier 2 | Tier 3 |
|---|---------|---------------------|:------:|:------:|:------:|
| 1 | Active Network Scanning | ORIGINAL_REQUEST §R1 | 5      | 5      | ✓      |
| 2 | Passive Traffic Analysis (PCAP) | ORIGINAL_REQUEST §R2 | 5      | 5      | ✓      |
| 3 | Passive Live Capture | ORIGINAL_REQUEST §R2 | 5      | 5      | ✓      |
| 4 | AI Threat Explanation | ORIGINAL_REQUEST §R3 | 5      | 5      | ✓      |
| 5 | Dashboard UI/API Integration | ORIGINAL_REQUEST §R4 | 5      | 5      | ✓      |

## Test Architecture
- **Test Runner**: Python-based test runner using `pytest`. Can be executed using `pytest tests_e2e/` or a custom python script wrapper `python tests_e2e/run_tests.py`.
- **UI Interaction**: Playwright (via `pytest-playwright` plugin or direct playwright API) to automate browser actions against the frontend web app.
- **API Client**: Python `httpx` or `requests` to call FastAPI REST endpoints.
- **Mock Server**: A standalone mock FastAPI server in `tests_e2e/mock_server.py` that implements the FastAPI endpoints and serves a static copy of the dashboard, allowing offline/independent E2E test verification.
- **Directory Layout**:
  ```
  tests_e2e/
  ├── run_tests.py         # Entrypoint script to run the test suite
  ├── mock_server.py       # Mock FastAPI server for E2E validation
  ├── conftest.py          # Pytest fixtures (API client, browser settings)
  ├── test_active_scan.py  # Active scanning test cases (Tiers 1 & 2)
  ├── test_passive_pcap.py # Passive PCAP analysis test cases (Tiers 1 & 2)
  ├── test_live_capture.py # Live capture test cases (Tiers 1 & 2)
  ├── test_ai_explain.py   # AI threat explainer test cases (Tiers 1 & 2)
  ├── test_dashboard.py    # Dashboard integration & UI test cases (Tiers 1 & 2)
  ├── test_tier3_cross.py  # Cross-feature combinations (Tier 3)
  ├── test_tier4_scenarios.py # Real-world application scenarios (Tier 4)
  └── test_data/           # Sample PCAP files for test ingestion
  ```

## Real-World Application Scenarios (Tier 4)
| # | Scenario | Features Exercised | Complexity |
|---|----------|--------------------|------------|
| 1 | Full Security Assessment Cycle | Scan discovery, live capture start, PCAP import, AI explainer for alert, Dashboard refresh | High |
| 2 | Threat Hunting on Uploaded PCAP | PCAP upload, validation of port scan alerts, trigger targeted scan on target IP, check dashboard overview | High |
| 3 | Active Recon & AI Remediation | Scan subnet, discover host with open HTTP port, request AI explainer for vulnerability, apply suggested fix | High |
| 4 | Live Intrusion Alert Response | Start live capture, simulate alert injection, retrieve live dashboard update, request AI explanation | High |
| 5 | Off-line Ollama Graceful Degradation | Request AI explanation with Ollama server stopped, verify UI/API returns clean error messages without crash | Medium |

## Coverage Thresholds
- **Tier 1: Feature Coverage**: ≥5 per feature = 25+ tests
- **Tier 2: Boundary & Corner Cases**: ≥5 per feature = 25+ tests
- **Tier 3: Cross-Feature Combinations**: ≥5 tests covering major feature interactions (pairwise)
- **Tier 4: Real-World Application**: ≥5 application-level scenarios
- **Total Minimum**: 60 test cases
