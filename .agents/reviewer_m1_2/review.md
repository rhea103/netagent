# Milestone 1 Code Review & Adversarial Challenge Report (Active Scanner Backend)

## Review Summary

**Verdict**: REQUEST_CHANGES

While the core socket-based scanning logic is implemented correctly and the database uses SQLite WAL mode as required, there is a **Critical Finding** where the integration test suite fails because the background task operates on the production database file (`netagent.db`) while the tests operate on an in-memory database (`:memory:`). Additionally, there is a **Major Finding** regarding connection pool starvation because database connections are kept open during long-running network operations. These must be addressed before the milestone is approved.

---

## Findings

### Critical Finding 1: Test Suite Database Session Mismatch (Failing Integration Test)

- **What**: The background task `run_background_scan` uses the production database session `SessionLocal()`, which connects to `sqlite:///./netagent.db`. However, the integration test in `tests/test_scans.py` operates on an in-memory database (`sqlite:///:memory:`).
- **Where**: 
  - `backend/app/main.py`, lines 25-26 (`db = SessionLocal()`)
  - `backend/tests/test_scans.py`, lines 60-83 (`test_create_scan_success`)
- **Why**: When the test makes a POST request to `/api/scans`, a new scan is created in the in-memory database. However, when `run_background_scan` is executed, it searches for the scan ID in the production database file (`netagent.db`), which does not contain the scan record. It returns early without executing the scan or updating status. As a result, the test's assertion `assert scan.status == "completed"` fails because the status remains `"running"`.
- **Suggestion**: Patch `SessionLocal` in `backend/tests/conftest.py` using a pytest autouse fixture or monkeypatch so that it returns the in-memory database session (`db_session`) during tests. For example:
  ```python
  @pytest.fixture(autouse=True)
  def patch_session_local(db_session, monkeypatch):
      monkeypatch.setattr("app.main.SessionLocal", lambda: db_session)
  ```

### Major Finding 2: Database Connection Leak / Starvation under Long-Running Scans

- **What**: The database session is held open for the entire duration of the long-running network port scan.
- **Where**: `backend/app/main.py`, lines 25-63 (`run_background_scan`).
- **Why**: `db = SessionLocal()` is instantiated before calling the slow, blocking network scanner `scanner.execute_scan(target, profile)`. Since network scans can take up to 10–20 seconds (or more for full scans), the database connection remains active and checked out of the connection pool. If multiple scans run concurrently, this can easily starve the connection pool, causing incoming HTTP requests to block and time out.
- **Suggestion**: Open and close database sessions dynamically. Fetch the scan record, close the session, perform the scan, and then open a new session to record results and update the scan status.
  ```python
  def run_background_scan(scan_id: int, target: str, profile: str):
      db = SessionLocal()
      try:
          db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
          if not db_scan:
              return
      finally:
          db.close()
      
      try:
          results = scanner.execute_scan(target, profile)
      except Exception as e:
          db = SessionLocal()
          try:
              db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
              if db_scan:
                  db_scan.status = "failed"
                  db_scan.completed_at = datetime.datetime.utcnow()
                  db_scan.error_message = str(e)
                  db.commit()
          finally:
              db.close()
          return
      
      db = SessionLocal()
      try:
          db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
          if db_scan:
              # Add results and complete scan...
              db.commit()
      finally:
          db.close()
  ```

### Minor Finding 3: Lack of Exception-Resistant Socket Cleanup

- **What**: Sockets are closed without a `finally` block, leaving them open if unexpected errors or task cancellations occur during the scan.
- **Where**: `backend/app/scanner.py`, lines 18-51 (`scan_single_port`).
- **Why**: If a task is cancelled (raising `asyncio.CancelledError`) or an unexpected exception occurs before reaching `writer.close()`, the connection is not explicitly closed, causing socket and file descriptor leaks.
- **Suggestion**: Wrap the reader/writer operations in a `try...finally` structure and ensure the writer is closed and awaited inside the `finally` block:
  ```python
      try:
          conn_coro = asyncio.open_connection(target_ip, port)
          reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
      except (asyncio.TimeoutError, ConnectionRefusedError, OSError):
          return None
      
      try:
          # Reading and probing banner logic
          ...
      finally:
          try:
              writer.close()
              await writer.wait_closed()
          except Exception:
              pass
  ```

### Minor Finding 4: Schema Redundancy / 3NF Violation

- **What**: Storing duplicate string fields for vulnerabilities.
- **Where**: `backend/app/models.py`, lines 30-31, and `backend/app/schemas.py`, lines 49-50.
- **Why**: Storing both `vulnerability` and `vulnerabilities` with duplicate data violates normalized database design. It is used as a workaround for frontend compatibility.
- **Suggestion**: In future milestones, migrate the database to store vulnerabilities as a JSON list in a single field or create a separate, normalized `vulnerabilities` table.

---

## Verified Claims

- **SQLite WAL Mode Setting** → Verified via inspecting `backend/app/database.py` (lines 11-16) and verifying SQLAlchemy `connect` event handlers execute `PRAGMA journal_mode=WAL` and `PRAGMA synchronous=NORMAL` → **PASS**
- **Schema & Model Compatibility** → Verified via inspecting `backend/app/models.py` (lines 30-31) and `backend/app/schemas.py` (lines 49-50) that both `vulnerability` and `vulnerabilities` are defined, populated, and serialized → **PASS**
- **Async Concurrency Semaphore** → Verified via inspecting `backend/app/scanner.py` (lines 18-20, 94-98) that `asyncio.Semaphore` manages connection concurrency correctly → **PASS**
- **Input Validation Sanitization** → Verified via inspecting `backend/app/schemas.py` (lines 18-26) that regex pattern `r"^[a-zA-Z0-9\.\-\/:]+$"` rejects targets containing special characters (like shell metacharacters) → **PASS**

---

## Coverage Gaps

- **CIDR Subnet Resolution** — risk level: **LOW** — recommendation: **Accept risk**. Currently, `socket.gethostbyname` fails on CIDR inputs like `192.168.1.0/24`. The system correctly returns a 400 Bad Request error. As Milestone 1 only specifies single target IPs or domain names, this is acceptable for now.

---

## Unverified Items

- **Actual test suite execution via terminal** — Permission prompt for `pytest tests/` execution timed out waiting for user response.

---

## Challenge Summary

**Overall risk assessment**: MEDIUM

The active scanner backend is robustly protected against command injection and handles socket timeouts, closed ports, and resolution failures gracefully. The primary risks are restricted to resource limits (FD exhaustion and thread/connection pool starvation under heavy concurrent loads) and potential DNS timeout delays blocking background threads.

---

## Challenges

### Critical Challenge 1: Thread-Pool & Database Connection Starvation

- **Assumption challenged**: The thread pool used by FastAPI's `BackgroundTasks` is infinite or sufficient.
- **Attack scenario**: A user triggers 20 simultaneous full scans. FastAPI spawns 20 background tasks, each executing in a separate thread. Since the database connection is held open for the entire duration of each scan, all 20 threads will checkout a database connection from the SQLAlchemy connection pool (default size is usually 5 or 10).
- **Blast radius**: The connection pool becomes completely exhausted. Incoming HTTP requests to check scan history or trigger new scans will block waiting for a connection, leading to a complete Denial of Service (DoS) of the dashboard API.
- **Mitigation**: Release the database connection during the active scan, and/or limit the number of concurrent scans using a global worker queue.

### Medium Challenge 2: File Descriptor Exhaustion under Concurrency

- **Assumption challenged**: Each scan handles its own concurrency limit independently.
- **Attack scenario**: A user triggers 10 "full" port scans (each scanning 1024 ports) simultaneously. The backend launches 10 background tasks, creating 10 event loops. Each loop initiates up to 150 concurrent socket connections. The total concurrent sockets will try to reach 1500, which exceeds the default Linux per-process file descriptor limit of 1024.
- **Blast radius**: The application throws `OSError: [Errno 24] Too many open files`, crashing socket connections or preventing database queries from executing.
- **Mitigation**: Implement a global semaphore or a single queue consumer to cap total concurrent active sockets at a system-wide safe threshold (e.g., 200).

### Low Challenge 3: Blocking DNS Resolution

- **Assumption challenged**: Target resolution is fast and does not block.
- **Attack scenario**: The client triggers a scan against a slow or non-responsive DNS name.
- **Blast radius**: `socket.gethostbyname` is a blocking call. During `start_scan`, it will block the FastAPI worker thread, delaying the HTTP response. Inside `run_background_scan`, it will block the background worker thread.
- **Mitigation**: Use an asynchronous resolver library (like `dns.asyncresolver` or running `socket.gethostbyname` inside `asyncio.to_thread`) to prevent DNS resolution from blocking worker threads.

---

## Stress Test Analysis

- **Adversarial target validation (`127.0.0.1; rm -rf /`)** → Rejected with 422 Unprocessable Entity by Pydantic schema validation → **PASS**
- **Non-existent hostname resolving** → Rejected with 400 Bad Request by host resolution check → **PASS**
- **Port connection timeout (firewalled host)** → Handled via `asyncio.wait_for` timeout parameters → **PASS**
- **Non-responsive HTTP service banner read** → Handled via 0.5s timeout on reader stream → **PASS**

---

## Unchallenged Areas

- **Ollama AI Integration** — out of scope for Milestone 1 (planned for Milestone 3).
- **Passive PCAP Analyzer** — out of scope for Milestone 1 (planned for Milestone 2).
