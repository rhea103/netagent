# Handoff Report - explorer_m1_1 (Milestone 1 Active Scanner Backend)

## 1. Observation
We observed the requirements for Milestone 1 from the project documentation in `/home/sarthak/Documents/netagent/PROJECT.md`. Specifically:
- **Milestone Description (Lines 44)**:
  `| M1 | Active Scanner Backend | FastAPI endpoints for triggering and retrieving scans; socket scanning implementation; sqlite persistence | None | PLANNED |`
- **Active Scan Endpoints Contracts (Lines 52-74)**:
  - `POST /api/scans`: Trigger a new scan. Request body: `{"target": "127.0.0.1", "profile": "quick"}`. Response status and initial metadata.
  - `GET /api/scans`: Retrieve scan history list.
  - `GET /api/scans/{id}`: Retrieve detailed results for a scan, including open ports list, services, vulnerabilities.
- **Code Layout Structure (Lines 109-121)**:
  - `backend/app/main.py`
  - `backend/app/database.py`
  - `backend/app/models.py`
  - `backend/app/schemas.py`
  - `backend/app/scanner.py`
- We also confirmed via directory listing and file searches that there are no pre-existing source files (greenfield project).

## 2. Logic Chain
1. Based on the greenfield status (observed in file searches), the implementation must construct the entire backend directory structure and individual files from scratch.
2. Based on the target/profile requirement in `POST /api/scans` (observed in line 52-60 of `PROJECT.md`), we must perform input validation on targets (either IPv4/IPv6 addresses or domains) and profiles (`quick`, `full`, `targeted`) using Pydantic validator decorators.
3. Based on the asynchronous nature of port scanning (which takes time to run), the API must return a `running` status immediately (observed in line 67 of `PROJECT.md`). Thus, a background task execution pattern is necessary. We propose utilizing FastAPI's native `BackgroundTasks` feature to queue scans without blocking the main event loop.
4. Based on the requirement to perform port scanning and host discovery (observed in lines 6, 44, 74 of `PROJECT.md`), Python's native `socket` library should be used. However:
   - ICMP ping-based host discovery requires raw sockets (`socket.SOCK_RAW`), which necessitates root privileges.
   - Running web/dashboard backends as root is insecure and violates security best practices.
   - Therefore, we reason that host discovery should be performed via TCP connect ping (to common ports like 80, 443, 22), or skipped entirely.
5. Based on port scanning performance requirements, sequential socket scanning would be too slow. Therefore, utilizing `asyncio.open_connection` combined with `asyncio.Semaphore` provides a non-blocking, concurrent, and highly efficient TCP connect scan implementation in user-space.

## 3. Caveats
- **UDP Port Scanning**: UDP scans are notoriously slow and unreliable in user-space socket connections without root permissions (since receiving ICMP Port Unreachable packets requires raw socket access). Therefore, we assumed the port scanner will focus exclusively on TCP ports.
- **Root Privileges for Host Discovery**: We assumed the application is to be run under a standard, non-privileged user. Thus, raw ICMP ping and raw TCP SYN scanning (stealth scan) are excluded in favor of user-space TCP connect scans.
- **Target Resolution**: Domain targets will be resolved to IP addresses using `socket.gethostbyname()`. If a domain resolves to multiple IPs, only the first resolved IP is scanned.

## 4. Conclusion
We have compiled a comprehensive design strategy in `analysis.md` which includes:
- SQLAlchemy models and DDL for `scans` and `scan_results` tables.
- Pydantic request/response schemas.
- FastAPI endpoint definitions utilizing `BackgroundTasks`.
- An asynchronous TCP connect scanner implementation in `scanner.py` using `asyncio.Semaphore` to manage concurrency.
- A rule-based vulnerability heuristics engine mapping port numbers and greeting banners to common vulnerability alerts.

The next step is implementation by the implementer agent.

## 5. Verification Method
The proposed design can be verified after implementation via the following:
1. **Mocked Unit Tests**: Run pytest tests inside `backend/tests/` that mock `asyncio.open_connection` and check that the scanner accurately processes open/closed ports, banner grabbing, and persists results correctly in a temporary SQLite database.
2. **API Endpoint Testing**: Run `uvicorn app.main:app` and verify endpoints via `curl` requests (demonstrated in Section 5 of `analysis.md`) to assert response schemas match the contract in `PROJECT.md`.
3. **Database Integrity**: Connect to the generated SQLite database file `netagent.db` and query `scans` and `scan_results` tables to check data consistency.
