# Milestone 1: Issues Identified in Verification

The following issues were identified by the Reviewer and Challenger agents during the verification of the initial Milestone 1 implementation. These must be resolved in the next iteration.

## 1. Test Database Session Mismatch (Critical)
- **Problem**: In `backend/app/main.py`, the background scan execution runner `run_background_scan` instantiates `SessionLocal()` directly, which connects to the physical file-based SQLite database (`sqlite:///./netagent.db`). However, the unit tests inside `backend/tests/` instantiate and configure an in-memory SQLite database (`sqlite:///:memory:`). This mismatch causes unit tests triggering a scan to query and assert on a different database than the background worker thread. As a result, the test suite asserts failures on scan statuses.
- **Remedy**: We need to configure a mechanism to inject or override the database session maker/factory inside `main.py` when running tests. A clean approach is to allow monkeypatching/patching of `SessionLocal` or configuring a global database config override in the tests environment.

## 2. Database Connection Starvation (Major)
- **Problem**: The database session is opened at the beginning of `run_background_scan` and kept open for the entire duration of the slow network socket scan. Because scans can take upwards of 10-20 seconds under high concurrent load or full profile configurations, holding database connections blocks them from returning to the pool. This easily leads to SQLAlchemy pool exhaustion and Denial-of-Service for subsequent dashboard API HTTP requests.
- **Remedy**: Release/close the database session during the network scanning period. Fetch the scan record, set it to "running", close the database session, execute the network scan, and then open a new session to record results and mark the scan status as "completed" or "failed".

## 3. SQLite Connection Busy Timeout (Major)
- **Problem**: SQLite defaults to failing immediately with a `database is locked` error when there is write contention. While WAL mode is enabled, concurrent background commits under stress/high parallel scan triggers can still raise locking errors because no `busy_timeout` is configured on the engine.
- **Remedy**: Configure `connect_args={"timeout": 30}` (or equivalent SQLAlchemy engine configurations) to ensure SQLite waits for locks to clear before failing.

## 4. File Descriptor/Socket Exhaustion (Medium)
- **Problem**: In `scanner.py`, `scan_single_port` establishes TCP connections but catches exceptions and returns. If a task is cancelled or fails unexpectedly, the writer close is not protected by a `finally` block, which can leak socket file descriptors. Under highly concurrent scans, this can exceed Linux system per-process FD limits (default 1024), throwing `OSError: [Errno 24] Too many open files` and silently reporting open ports as closed.
- **Remedy**: Wrap socket connections in a robust `try...finally` block to guarantee socket writer close and wait. In `scanner.py`, throttle socket connection concurrency system-wide or safely capture `OSError` (Errno 24) to gracefully retry or handle exhaustion instead of swallowing it as a closed port.

## 5. IPv6 Target Support Gap (Medium)
- **Problem**: Pydantic validation allows valid IPv6 addresses in `target`, but the resolution code inside `scanner.py`/`main.py` uses `socket.gethostbyname` which only supports IPv4. This causes the application to crash or return a 400 bad request error for valid IPv6 targets.
- **Remedy**: Use a resolver that handles both IPv4 and IPv6, or use `socket.getaddrinfo` which is protocol-independent.

## 6. CIDR Subnet Format Resolution Failure (Medium)
- **Problem**: Validation allows forward slashes for CIDR subnet blocks (e.g. `192.168.1.0/24`), but the code tries to resolve it as a single hostname using `socket.gethostbyname`, causing it to fail.
- **Remedy**: Parse CIDR targets into individual IP addresses using Python's standard `ipaddress` module, and iterate scanning over the range or handle subnet formats properly in the scan logic.

## 7. HTTP Banner Truncation (Minor)
- **Problem**: In the HTTP probe logic, the scanner reads data from the socket, splits by `\r\n` and takes only the first line (`HTTP/1.1 200 OK`). This discards key headers like `Server:` which contain crucial software version info for the vulnerability signatures engine.
- **Remedy**: Keep the raw response bytes or parse the HTTP headers to look for the `Server` header in the payload, rather than truncating on the first line.
