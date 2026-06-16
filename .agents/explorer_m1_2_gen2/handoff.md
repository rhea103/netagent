# Handoff Report: Milestone 1 Verification Analysis

## 1. Observation
- **Test Database Session Mismatch**:
  In `backend/app/main.py:26`, `run_background_scan` instantiates `db = SessionLocal()`.
  In `backend/tests/conftest.py:20-25`, tests use `TestingSessionLocal` representing an in-memory SQLite database (`sqlite:///:memory:`).
  Because `run_background_scan` runs in a separate thread/scope, it writes to `netagent.db` rather than the in-memory test database, causing test assertions in `tests/test_scans.py` and `tests/test_stress.py` to fail or mismatched statuses to occur.
- **Connection Starvation**:
  In `backend/app/main.py:26-63`, the `db = SessionLocal()` connection is instantiated at line 26 and is not closed until the `finally` block at line 63. During this time, the slow function `scanner.execute_scan` is executed at line 34, holding the database connection checked-out from the pool for up to 10–20 seconds.
- **SQLite Concurrency Locking**:
  In `backend/app/database.py:6-9`, the SQLite engine is created as:
  ```python
  engine = create_engine(
      SQLALCHEMY_DATABASE_URL,
      connect_args={"check_same_thread": False}
  )
  ```
  No `timeout` value is specified in `connect_args`, leaving SQLite with its default immediate fail behavior under write conflicts.
- **Socket Writer Close Safety & FD Exhaustion**:
  In `backend/app/scanner.py:18-51`, the socket reader and writer are established. If any cancellation or unexpected exception is raised during reading or probing, the execution skips the close block (lines 47-51) because there is no wrapping `finally` block.
  Additionally, line 23:
  ```python
  except (asyncio.TimeoutError, ConnectionRefusedError, OSError):
  ```
  swallows file descriptor limit errors (like `OSError` with `errno.EMFILE` 24) silently, returning `None` and reporting ports as closed.
- **IPv6 and CIDR Resolution Gaps**:
  `backend/app/main.py:76` uses `socket.gethostbyname(payload.target)` and `backend/app/scanner.py:14` uses `socket.gethostbyname(target)`. Both fail on valid IPv6 targets like `::1` and CIDR blocks like `192.168.1.0/24`.
- **HTTP Banner Truncation**:
  In `backend/app/scanner.py:43`, the scanner truncates the HTTP response:
  ```python
  banner = banner.split("\r\n")[0]
  ```
  This discards all HTTP headers including `Server:`, preventing the signatures engine from detecting software versions.

## 2. Logic Chain
- **Test Db Mismatch**: `run_background_scan` queries the session maker `SessionLocal` defined in `app/database.py`. In order for tests to query the same DB, the `SessionLocal` maker must be reconfigured to the in-memory test engine. Applying `SessionLocal.configure(bind=engine)` inside `conftest.py` solves this dynamically without modifying production imports.
- **Starvation**: Keeping DB sessions open during synchronous or asynchronous sleep/network I/O is a primary driver of connection pool starvation. Committing/closing the session before starting the network scan and opening a new session to record results completely decouples DB transaction lifetime from network latency.
- **Locking**: SQLite locks the whole database for writes. Under concurrency, parallel writes collide. Specifying `timeout=30` (or `PRAGMA busy_timeout=30000`) instructs the driver to wait rather than fail.
- **FD Exhaustion**: Sockets are system resources with per-process limit `ulimit -n` (typically 1024). Not utilizing `finally` guarantees leaks upon task cancel/failure. Detecting `EMFILE` and retrying with exponential backoff handles temporary fd starvation gracefully.
- **IPv6/CIDR**: Hostname resolution must be protocol-agnostic. `socket.getaddrinfo` handles both IPv4 and IPv6. CIDR blocks must be parsed with `ipaddress.ip_network` and expanded before scanning.
- **HTTP Banner**: Downstream vulnerability signatures search for specific software versions (e.g. `Apache/2.4.41`). Looking for the `Server:` header line in the HTTP response and using its value as the banner satisfies both UI cleanliness and signature match requirements.

## 3. Caveats
- Host name resolution using `socket.getaddrinfo` with `socket.AF_UNSPEC` might return multiple records (both IPv4 and IPv6) for a single host. The scanning logic should handle these address records appropriately (either scanning one or all of them).
- Large CIDR ranges (e.g., `/16` or `/8`) will expand into thousands/millions of IPs. The backend should ideally limit the size of allowed subnets in the API validator to prevent massive CPU/FD starvation.

## 4. Conclusion
The initial Milestone 1 implementation contains critical bugs related to database session isolation in tests, database connection starvation, and SQLite locking, along with medium-severity bugs in target resolution and banner parsing. These can be solved cleanly with:
1. Reconfiguring `SessionLocal` using `.configure(bind=engine)` in `conftest.py`.
2. Decoupling database session lifetimes in `run_background_scan`.
3. Adding `"timeout": 30` to `connect_args` in `create_engine`.
4. Using `try...finally` for socket closes and `errno.EMFILE` checking/retrying.
5. Implementing `ipaddress` parsing and `socket.getaddrinfo` resolution.
6. Extracting the `Server:` header from HTTP HEAD response payloads.

## 5. Verification Method
- Execute the test suite via `pytest` (specifically `pytest tests/test_scans.py` and `pytest tests/test_stress.py`).
- Run the reproduction script `python3 reproduce_test_bug.py` to verify the DB session mismatch is fixed.
- Check database lock and connection starvation resilience by running stress tests (`test_parallel_db_writes_stress` and `test_parallel_scans_concurrency`).
