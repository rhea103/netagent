# Challenger Report: Active Scanner Backend (Milestone 1)

**Date**: 2026-06-09  
**Assessor**: challenger_m1_1  
**Target Module**: Active Scanner Backend (`backend/app/`)

---

## Executive Summary
An adversarial review and stress-testing analysis of the Active Scanner Backend was performed. While the core scanning logic works correctly for single IPv4 hosts under low load, several correctness, compatibility, and scalability issues were identified:
1. **Critical Correctness Bug**: Silent suppression of file descriptor (FD) exhaustion (`OSError` with errno 24), leading to open ports being incorrectly reported as closed.
2. **Compatibility Gap**: IPv6 targets pass Pydantic schema validation but fail during DNS resolution because the backend relies on `socket.gethostbyname` (IPv4-only).
3. **Specification Deviation**: CIDR targets (ranges) pass Pydantic validation but fail to resolve, violating the `PROJECT.md` claim of supporting range scans.
4. **Scalability Bottleneck**: Database connections are held open during the entire duration of the network port scans, risking database connection pool starvation under concurrent load.
5. **Database Lock Risk**: Lack of `busy_timeout` configuration on the SQLite engine, exposing the system to potential `database is locked` operational failures under high write contention.

A suite of automated adversarial tests has been written to `backend/tests/test_adversarial.py` to reproduce and verify these edge cases.

---

## Detailed Findings

### 1. Silent File Descriptor (FD) Exhaustion (Critical Correctness)
- **Location**: `backend/app/scanner.py` (lines 18-24)
- **Mechanics**:
  ```python
  async def scan_single_port(target_ip: str, port: int, semaphore: asyncio.Semaphore, timeout: float = 1.0) -> dict | None:
      async with semaphore:
          try:
              conn_coro = asyncio.open_connection(target_ip, port)
              reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
          except (asyncio.TimeoutError, ConnectionRefusedError, OSError):
              return None
  ```
- **Vulnerability**: If the system runs out of file descriptors (e.g. under high scan load, or low `ulimit` constraints), `asyncio.open_connection` raises `OSError: [Errno 24] Too many open files`. Since `OSError` is caught globally, the scanner silently returns `None` (treating the port as closed).
- **Impact**: Open ports will be silently reported as closed. Under stress, the scanner yields false negatives instead of raising an error or logging the resource exhaustion.
- **Verification Test**: `test_scan_single_port_fd_exhaustion_behavior` in `backend/tests/test_adversarial.py`.

### 2. IPv6 Resolution Failure (Compatibility / Correctness)
- **Location**: `backend/app/schemas.py` (line 24), `backend/app/scanner.py` (line 14), `backend/app/main.py` (line 77)
- **Mechanics**:
  The regex `^[a-zA-Z0-9\.\-\/:]+$` allows colons (`:`), permitting valid IPv6 targets. However, target resolution is performed via `socket.gethostbyname(target)`.
- **Vulnerability**: `socket.gethostbyname` only resolves IPv4 addresses. Passing an IPv6 address (e.g., `::1` or `2001:db8::1`) or an IPv6-only hostname causes `socket.gaierror` to be raised.
- **Impact**: IPv6 scans are rejected at the REST API with a `400 Bad Request` ("Could not resolve host") or fail inside the background worker, preventing scan completion.
- **Verification Test**: `test_ipv6_target_resolution_failure` in `backend/tests/test_adversarial.py`.

### 3. CIDR Range Resolution Failure (Specification Deviation)
- **Location**: `backend/app/schemas.py` (line 24) vs `backend/app/scanner.py` (line 14)
- **Mechanics**:
  `PROJECT.md` states the active scanner module scans "IPs/ranges". The schema validator permits forward slashes `/`, allowing inputs like `192.168.1.0/24`. However, `socket.gethostbyname` fails on CIDR notation, raising `socket.gaierror`.
- **Impact**: CIDR ranges cannot be scanned and are rejected by the API as unresolvable. The backend is restricted to single hostnames or single IPs.
- **Remediation**: Either update the schema to reject `/` and update specifications, or implement target range expansion in the backend.

### 4. Database Connection Starvation (Scalability)
- **Location**: `backend/app/main.py` (lines 25-63)
- **Mechanics**:
  ```python
  def run_background_scan(scan_id: int, target: str, profile: str):
      db = SessionLocal()
      try:
          ...
          results = scanner.execute_scan(target, profile)
          ...
  ```
- **Vulnerability**: The database session `db` is opened *before* running `scanner.execute_scan(target, profile)` and is not closed until the task completes.
- **Impact**: The database connection is held active during the entire slow network scanning process (which could take minutes for "full" profiles). This consumes connection pool capacity. With SQLAlchemy's default pool size of 5 (and max overflow 10), triggering more than 15 concurrent scans will cause new scans (and potentially other API requests relying on DB connections) to block/starve.
- **Remediation**: Execute `scanner.execute_scan` outside the database transaction, opening/closing database connections only for brief CRUD operations.

### 5. Database Lock Risk (Concurrency / Robustness)
- **Location**: `backend/app/database.py` (lines 6-9)
- **Mechanics**:
  ```python
  engine = create_engine(
      SQLALCHEMY_DATABASE_URL,
      connect_args={"check_same_thread": False}
  )
  ```
- **Vulnerability**: The SQLite engine lacks a configured `timeout` parameter.
- **Impact**: If multiple parallel scans finish and attempt to commit results to the database simultaneously, SQLite will raise a `sqlite3.OperationalError: database is locked` after its default short wait.
- **Verification Test**: `test_parallel_db_writes_stress` in `backend/tests/test_adversarial.py`.
- **Remediation**: Pass `"timeout": 30` to `connect_args` in `create_engine`.

---

## Test Execution Results

> **Note**: Terminal command executions (`pytest` and `python3 run_tests.py`) timed out waiting for user approval. As a result, the live test suite could not be run.
> However, the adversarial test suite has been successfully written to `backend/tests/test_adversarial.py` and a test runner script to `backend/run_tests.py`. Both are ready to run as soon as command execution permissions are obtained.

### Written Test Coverage
The newly added test suite covers:
- **`test_ipv6_target_resolution_failure`**: Asserts that valid IPv6 targets under schema regex fail during socket resolution.
- **`test_scan_single_port_fd_exhaustion_behavior`**: Mocks `asyncio.open_connection` returning `OSError(24)` to verify the silent drop of open ports.
- **`test_slow_tcp_response_timeout`**: Verifies that ports with slow banner read do not block the scanner and complete gracefully.
- **`test_parallel_db_writes_stress`**: Spawns multiple worker threads writing results concurrently to verify database contention.
