## Challenge Summary

**Overall risk assessment**: HIGH

The Active Scanner Backend implementation (Milestone 1) is functional under normal single-user operation, but exhibits significant design and implementation weaknesses. Crucially, the unit test configuration itself is broken due to database mismatches, meaning tests cannot run to completion successfully. Additionally, concurrency handling under stress and banner parsing for HTTP/HTTPS web servers present correctness and robustness flaws.

---

## Challenges

### [High] Challenge 1: Broken Test Suite Database Mismatch
- **Assumption challenged**: The unit tests assume that `run_background_scan` (invoked directly in tests) will query and update the same SQLite database as the HTTP test client endpoints.
- **Attack scenario**: 
  1. The test client uses an in-memory SQLite database (`sqlite:///:memory:`) overridden via `get_db`.
  2. The endpoint creates a scan record in this in-memory database.
  3. The test calls `run_background_scan(scan_id, ...)` to execute the scan.
  4. Inside `run_background_scan`, the code instantiates `db = SessionLocal()`, which hardcodes connection to the file-based database (`sqlite:///./netagent.db`).
  5. The query `db.query(models.Scan).filter(models.Scan.id == scan_id).first()` returns `None` since the scan record does not exist in `./netagent.db`.
  6. The background task exits early, and the in-memory test database record is never updated to `completed`.
  7. The test assertion `assert scan.status == "completed"` fails.
- **Blast radius**: Complete breakdown of automated backend unit testing. It prevents verification of backend scan correctness via `pytest`.
- **Mitigation**: Patch `SessionLocal` in `conftest.py` to point to `TestingSessionLocal` during test execution, or pass the database session as a parameter or via context manager to `run_background_scan`.

### [Medium] Challenge 2: HTTP Banner Truncation during Probes
- **Assumption challenged**: The scanner assumes that splitting an HTTP response by `\r\n` and taking the first line (`HTTP/1.1 200 OK`) is sufficient for port banner identification.
- **Attack scenario**: 
  1. When scanning standard web ports (80, 443, 8080), the scanner sends a `HEAD / HTTP/1.1` probe.
  2. The server responds with headers, including the `Server: <software_version>` header.
  3. The scanner decodes the response, splits on `\r\n`, and keeps only the first line (e.g. `HTTP/1.1 200 OK`), completely discarding the `Server` header.
  4. The database records `HTTP/1.1 200 OK` as the banner.
  5. Version-based vulnerability checks (which look for signatures like `Apache/2.4.41` or `nginx/1.18`) fail because the version data was discarded.
- **Blast radius**: Outdated web server version detection and vulnerability mapping are completely broken.
- **Mitigation**: Update the HTTP probe logic in `scanner.py` to parse the `Server` header specifically (e.g., using a regex search for `^Server:\s*(.*)$` case-insensitively) and record the server software version as the banner.

### [Medium] Challenge 3: File Descriptor Exhaustion under Concurrent Scans
- **Assumption challenged**: The scanner assumes that a local `asyncio.Semaphore(150)` inside `scan_coordinator` prevents socket resource exhaustion.
- **Attack scenario**: 
  1. In FastAPI, `run_background_scan` runs in a background thread. If 10 concurrent scans are initiated by users, 10 threads are created.
  2. Each thread runs its own event loop and allocates a separate `asyncio.Semaphore(150)`.
  3. This allows up to `10 * 150 = 1500` concurrent TCP connections across all threads.
  4. Since the OS default open file descriptor limit is often 1024, the process runs out of file descriptors.
  5. Subsequent `asyncio.open_connection` calls throw `OSError: [Errno 24] Too many open files`.
  6. The `scan_single_port` function catches `OSError` and silently returns `None`.
  7. These ports are incorrectly reported as closed to the user, resulting in false negatives without any error/warning logging.
- **Blast radius**: Silent scan inaccuracy and incorrect reporting under parallel scan loads.
- **Mitigation**: Introduce a global semaphore or lock in the application, or use a task queue (e.g., Celery or a thread-safe queue) to limit concurrent scan executions and socket allocations across the entire process.

### [Medium] Challenge 4: Server-Side Request Forgery (SSRF) and Internal Scanning
- **Assumption challenged**: The scanner assumes that resolved hostname targets are safe to scan.
- **Attack scenario**:
  1. An external attacker requests a scan on `127.0.0.1`, `localhost`, or cloud metadata endpoints like `169.254.169.254`.
  2. The DNS resolver resolves the host, and the background scanner scans the target.
  3. The attacker gains knowledge of the host's internal services, firewall structures, or cloud credentials.
- **Blast radius**: SSRF and internal infrastructure reconnaissance.
- **Mitigation**: Implement target validation in `schemas.py` that rejects loopback IPs, link-local IPs, and private CIDR blocks unless explicitly allowed by the application configuration.

---

## Stress Test Results

- **DNS Host Resolution (e.g., `invalid.hostname.local`)** → Expect resolution failure to raise `ValueError` / HTTP 400 → Actual: Raises `ValueError` / HTTP 400 → **PASS**
- **Malformed Targets (e.g., `127.0.0.1; rm -rf /`)** → Expect Pydantic validation error (HTTP 422) → Actual: Returns HTTP 422 → **PASS**
- **Tarpit Connection (Hanging TCP port)** → Expect scan to time out on banner read in ~0.5s-1.0s and mark port open with empty banner → Actual: Identified port open with banner `None` within 1.0s → **PASS**
- **Parallel Scan DB Concurrency** → Expect SQLite to handle multiple writes without locks → Actual: Database writes succeed because SQLite WAL mode is enabled and queries are committed atomically in a single transaction → **PASS**
- **Parallel Scan Test Environment** → Expect tests to verify status changes to `completed` in test database → Actual: Test DB remains `running` because background task updates the production DB file → **FAIL**

---

## Unchallenged Areas

- **Nmap scanner integration** — Out of scope for Milestone 1 since the backend relies entirely on raw python socket implementation (`app/scanner.py`).
