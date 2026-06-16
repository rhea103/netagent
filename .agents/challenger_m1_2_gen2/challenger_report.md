# Challenger Report — Active Scanner Backend (Milestone 1)

**Date**: 2026-06-10
**Agent**: challenger_m1_2_gen2
**Overall Risk Assessment**: HIGH (due to Test Suite ImportError, OOM vulnerability on large CIDRs, and thread safety issues in concurrent tests)

---

## Focus Area 1: DB Session Override, Starvation, and Locks

### Findings
1. **Critical Bug in Test Suite (`tests/test_stress.py`)**:
   - **Observation**: `tests/test_stress.py` line 11 attempts to import `TestingSessionLocal` from `app.database`.
   - **Vulnerability**: `TestingSessionLocal` is defined in `tests/conftest.py`, NOT in `app/database.py`. Running `pytest` will crash with an `ImportError` on this file, preventing the test suite from running.
2. **Correct DB Session Override Design**:
   - The application uses `SessionLocalProxy` in `app/database.py` which exposes `set_override()`.
   - The autouse fixture `override_db_session_local` in `tests/conftest.py` correctly overrides the session with `TestingSessionLocal` during testing. This works for background tasks because they share the global proxy instance.
3. **No Starvation Under Parallel Scans**:
   - In `app/main.py`, `run_background_scan` closes the database session in Phase 1 before invoking `scanner.execute_scan` (which is slow). It then opens a new session in Phase 3 to persist results.
   - This ensures that database connections are released back to the pool during the socket scanning phase, avoiding database connection starvation.
4. **Safe Database Locks and Timeout**:
   - SQLite engine is initialized with `timeout=30` and configured with `PRAGMA journal_mode=WAL` and `PRAGMA synchronous=NORMAL`. This allows concurrent readers and a single writer, with a 30-second wait before raising operational locks, preventing `database is locked` errors under normal concurrent usage.
5. **Flakiness/Concurrency Issue in `test_parallel_db_writes_stress`**:
   - The test runs 10 background threads concurrently updating database records using sessions created from `TestingSessionLocal`.
   - Since `TestingSessionLocal` uses a `StaticPool` (required for in-memory SQLite), all threads share the exact same database connection object concurrently. Since Python's `sqlite3` connection is not thread-safe, concurrent executions of transactions on the same connection can cause undefined behavior or test failures.

---

## Focus Area 2: IPv6 Address Scans

### Findings
1. **Input Validation**:
   - `schemas.ScanCreate.validate_target` validates the target with a regex: `^[a-zA-Z0-9\.\-\/:]+$`. This regex allows colons (`:`), making it compatible with IPv6 addresses.
2. **Host Resolution**:
   - `resolve_target` in `app/scanner.py` uses `socket.getaddrinfo(target, None, family=socket.AF_UNSPEC)`. This is dual-stack friendly and correctly resolves IPv6 targets (like `::1`).
3. **Graceful Failures**:
   - In `scan_single_port`, connection attempts use `asyncio.open_connection(target_ip, port)`. If IPv6 is disabled in the kernel or network environment, the connection will raise an `OSError` (e.g. `EAFNOSUPPORT` or `ENETUNREACH`).
   - The method catches `OSError` and fails gracefully by returning `None` instead of crashing the background task.

---

## Focus Area 3: CIDR Network Expansion and Scanning

### Findings
1. **Critical OOM Vulnerability (Denial of Service)**:
   - **Observation**: `get_ips_from_target` uses `list(network.hosts())` or `[str(ip) for ip in network.hosts()]` to expand CIDR blocks.
   - **Vulnerability**: If a user requests a scan for a large network (e.g., `10.0.0.0/8` which has 16.7M hosts, or an IPv6 range like `2001:db8::/64`), the backend will attempt to generate and store all IPs in memory as strings. This will consume all available memory and crash the backend process (Out of Memory).
   - There is no upper limit validation on the number of hosts or the prefix size of CIDRs in `schemas.py` or `main.py`.
2. **Design Limitation in Multi-IP Results**:
   - The `ScanResult` table lacks an `ip_address` or `host` column.
   - In multi-IP scans, the scanner attempts to distinguish results by prepending the IP to the `banner` field: `r["banner"] = f"[{ip}] {r['banner']}"`.
   - If there is no banner, it defaults to `f"[{ip}]"`. This is a fragile design workaround for representing multiple hosts in a single scan report.
3. **Task Accumulation Overhead**:
   - `scan_coordinator` generates all port scan tasks for all hosts upfront and runs them using `asyncio.gather`. For large CIDRs and/or profiles, this creates hundreds of thousands of coroutines simultaneously in memory, causing substantial CPU and memory overhead even with the semaphore concurrency limit.

---

## Focus Area 4: HTTP Banner Header Parsing and Recording

### Findings
1. **Banner Parsing Implementation**:
   - `parse_http_banner` splits the response by newline, retrieves the status line, and looks for a line starting case-insensitively with `server:`.
   - It records them in the format: `{status_line} | {server_header}`.
   - This parsing behaves correctly and conforms to HTTP specifications.
2. **HTTPS (Port 443) Banner Grabbing Limitation**:
   - The HTTP probe in `scan_single_port` sends a plaintext `HEAD / HTTP/1.1` request to port 443 without establishing a TLS session.
   - This will fail to retrieve a banner from servers that expect a TLS handshake and drop the connection, or return non-printable TLS alert data.
