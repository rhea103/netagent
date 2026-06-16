# Handoff Report - Empirical Verification of Active Scanner Backend

## 1. Observation
- In `/home/sarthak/Documents/netagent/backend/app/main.py` (lines 25-27), the background task `run_background_scan` directly instantiates the database session using `SessionLocal()`:
  ```python
  def run_background_scan(scan_id: int, target: str, profile: str):
      db = SessionLocal()
      try:
  ```
  Where `SessionLocal` is imported from `backend/app/database.py`, hardcoded to `sqlite:///./netagent.db`.
- In `/home/sarthak/Documents/netagent/backend/tests/conftest.py` (lines 9-15), the test environment uses an in-memory SQLite database:
  ```python
  SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
  engine = create_engine(
      SQLALCHEMY_DATABASE_URL,
      connect_args={"check_same_thread": False}
  )
  TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
  ```
- In `/home/sarthak/Documents/netagent/backend/tests/test_scans.py` (lines 76-79), unit tests execute `run_background_scan` directly and assert changes on the test's `db_session` (which uses `TestingSessionLocal` / in-memory DB):
  ```python
          run_background_scan(scan_id, "127.0.0.1", "quick")
          
          scan = db_session.query(models.Scan).filter(models.Scan.id == scan_id).first()
          assert scan.status == "completed"
  ```
- In `/home/sarthak/Documents/netagent/backend/app/scanner.py` (lines 39-43), the HTTP banner probe splits the response and retains only the first line:
  ```python
                  banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                  if banner_bytes:
                      banner = banner_bytes.decode("utf-8", errors="ignore").strip()
                      if "\r\n" in banner:
                          banner = banner.split("\r\n")[0]
  ```
- In `/home/sarthak/Documents/netagent/backend/app/scanner.py` (lines 18-24), `scan_single_port` handles connection failure and `OSError` by returning `None`:
  ```python
          try:
              conn_coro = asyncio.open_connection(target_ip, port)
              reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
          except (asyncio.TimeoutError, ConnectionRefusedError, OSError):
              return None
  ```
- I attempted to execute tests using `pytest` and `python verify.py` in `/home/sarthak/Documents/netagent/backend/`, but the terminal commands timed out waiting for user response:
  ```
  Permission prompt for action 'command' on target 'python verify.py' timed out waiting for user response.
  ```

---

## 2. Logic Chain
- **Broken Unit Test DB (High)**:
  1. The test endpoint POST request creates a scan record in the in-memory database (`db_session` from `conftest.py`).
  2. The test calls `run_background_scan(scan_id, ...)` synchronously to execute the mock scan.
  3. `run_background_scan` instantiates `SessionLocal()` which points to `sqlite:///./netagent.db` (real DB).
  4. The background task queries `models.Scan` in `./netagent.db` (which is empty or lacks the scan with `scan_id`) and returns `None` (exits early).
  5. The scan status remains `running` in the in-memory test database.
  6. The test assertion `assert scan.status == "completed"` fails.
- **HTTP Banner Truncation (Medium)**:
  1. For port 80/443/8080, an HTTP `HEAD / HTTP/1.1` request is sent.
  2. The response contains headers (including `Server:`).
  3. The code splits on `\r\n` and takes only the first line (`HTTP/1.1 200 OK`).
  4. Outdated web server software version strings are discarded, rendering version-based vulnerability checks for HTTP/HTTPS useless.
- **File Descriptor Exhaustion (Medium)**:
  1. Concurrent scans each run in a separate thread.
  2. Each scan schedules tasks with `asyncio.Semaphore(150)`.
  3. Under high concurrency (e.g. 10 concurrent scans), up to 1500 socket descriptors are requested simultaneously.
  4. On systems with a default open file limit of 1024, `asyncio.open_connection` throws `OSError` (too many open files).
  5. Since `scan_single_port` catches `OSError` and silently returns `None`, open ports are silently reported as closed.

---

## 3. Caveats
- Direct test execution outputs could not be verified in the shell due to interactive permission timeouts in the subagent environment.
- I wrote comprehensive test scripts in `backend/tests/test_stress.py` and `backend/verify.py` to allow the main agent or the user to run the tests and observe the failures directly.

---

## 4. Conclusion
- The backend active scanner is correctly designed with asyncio and SQLite WAL mode, making database writes thread-safe.
- However, the project's testing environment is critically broken because background tasks bypass the dependency overrides and write to the production database file rather than the in-memory test database.
- Correctness and vulnerability detection are limited by the truncation of HTTP banners and the risk of silent port scanning failure under high concurrency due to file descriptor limits.

---

## 5. Verification Method
1. Run the test suite:
   ```bash
   cd /home/sarthak/Documents/netagent/backend
   pytest tests/test_scans.py tests/test_stress.py
   ```
   *Expected outcome*: `test_create_scan_success` in `test_scans.py` and `test_parallel_scans_concurrency` in `test_stress.py` will fail or exhibit the db mismatch unless `SessionLocal` is patched.
2. Run the reproduction script:
   ```bash
   cd /home/sarthak/Documents/netagent/backend
   python reproduce_test_bug.py
   ```
   *Expected outcome*: Will output `FAILURE/CONFIRMED BUG: Scan status remains 'running'.` demonstrating the DB isolation gap.
