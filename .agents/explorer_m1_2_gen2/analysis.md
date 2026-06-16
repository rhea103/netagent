# Milestone 1: Issue Analysis and Fix Recommendations

This report presents a detailed analysis and specific, actionable recommendations for addressing the verification issues identified in the initial Milestone 1 implementation.

---

## 1. Test Database Session Mismatch
### Problem Analysis
In `app/main.py`, the background runner `run_background_scan` directly instantiates `SessionLocal()` imported from `app.database`.
During unit tests, FastAPI's HTTP route dependencies are overridden via `app.dependency_overrides[get_db] = override_get_db`, redirecting HTTP endpoints to an in-memory SQLite database (`sqlite:///:memory:`). However, because `run_background_scan` runs in a background thread outside the FastAPI request context and calls `SessionLocal()` directly, it connects to the physical production SQLite database (`sqlite:///./netagent.db`).
This causes a test session mismatch: test assertions query the in-memory database and fail because the background scan updates are written to the physical database.

### Proposed Fix Strategy
Use SQLAlchemy's built-in `sessionmaker.configure()` capability inside the test suite's `conftest.py` to dynamically rebind the global `SessionLocal` import to the testing engine. This ensures that any code inside the app importing and calling `SessionLocal()` automatically routes to the test database during testing, without changing the production application logic.

#### Implementation Steps
In `backend/tests/conftest.py`:
```python
# conftest.py
# (After creating the test engine)

from app.database import SessionLocal, Base

# Reconfigure the global SessionLocal sessionmaker to use the testing engine
SessionLocal.configure(bind=engine)

@pytest.fixture(name="db_session")
def db_session_fixture():
    # Setup test tables in the in-memory database
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()  # Uses the reconfigured sessionmaker
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
```

---

## 2. Database Connection Pool Starvation
### Problem Analysis
`run_background_scan` keeps the database session open during the entire execution of `scanner.execute_scan(target, profile)`. Active port scans can take 10–20 seconds (or more), meaning the database connection is held checked-out from the SQLAlchemy pool for this entire duration. Under high parallel load, this exhausts the pool, causing subsequent API requests to hang and timeout (Denial-of-Service).

### Proposed Fix Strategy
Re-architect the background runner to follow a **disconnected execution** model:
1. Open a brief session to check/update scan state.
2. Close the session during the long-running socket scan.
3. Open a new session to commit final scan results and mark the scan as completed/failed.

#### Implementation Code Sketch
```python
# app/main.py
def run_background_scan(scan_id: int, target: str, profile: str):
    # Phase 1: Verify scan entry exists in DB and release connection
    db = SessionLocal()
    try:
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not db_scan:
            return
    finally:
        db.close()

    # Phase 2: Execute network scan (No active DB connection held)
    results = None
    error = None
    try:
        results = scanner.execute_scan(target, profile)
    except Exception as e:
        error = e

    # Phase 3: Open a new session to record results and update status
    db = SessionLocal()
    try:
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not db_scan:
            return

        if error:
            db_scan.status = "failed"
            db_scan.completed_at = datetime.datetime.utcnow()
            db_scan.error_message = str(error)
        else:
            for r in results:
                db_result = models.ScanResult(
                    scan_id=scan_id,
                    port=r["port"],
                    protocol=r["protocol"],
                    state=r["state"],
                    status=r["status"],
                    service=r.get("service"),
                    banner=r.get("banner"),
                    vulnerability=r.get("vulnerability"),
                    vulnerabilities=r.get("vulnerabilities")
                )
                db.add(db_result)
            db_scan.status = "completed"
            db_scan.completed_at = datetime.datetime.utcnow()
        db.commit()
    except Exception as e:
        db.rollback()
        # Fallback to mark as failed in case of db saving failure
        try:
            db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
            if db_scan:
                db_scan.status = "failed"
                db_scan.completed_at = datetime.datetime.utcnow()
                db_scan.error_message = f"Failed to persist results: {str(e)}"
                db.commit()
        except Exception:
            db.rollback()
    finally:
        db.close()
```

---

## 3. SQLite Connection Busy Timeout
### Problem Analysis
When multiple background workers perform concurrent writes to SQLite under high load, SQLite raises a `database is locked` error because it fails immediately on write conflicts. No `busy_timeout` is currently configured.

### Proposed Fix Strategy
Configure `connect_args={"timeout": 30}` on the SQLAlchemy engine. This instructs the SQLite driver to wait for up to 30 seconds for locks to clear before raising a locking exception.

#### Implementation Steps
In `backend/app/database.py`:
```python
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={
        "check_same_thread": False,
        "timeout": 30  # Wait up to 30 seconds for lock clearance
    }
)
```

---

## 4. Socket Writer Close Safety & File Descriptor Exhaustion
### Problem Analysis
1. **Socket Leakage**: In `app/scanner.py`, if an exception (such as task cancellation) is raised during banner reading or HTTP probing, the code exits before calling `writer.close()`, leaking a file descriptor.
2. **FD Starvation**: When the process runs out of FDs (Linux limit 1024), `asyncio.open_connection` raises an `OSError` with `errno = 24` (`EMFILE`). The scanner currently swallows all `OSErrror`s and returns `None` (open port is reported as closed), leading to false negatives.

### Proposed Fix Strategy
1. **Ensure Close Safety**: Wrap the connection lifetime in a robust `try...finally` structure.
2. **Implement Retry / Throttling for EMFILE**: Explicitly catch `EMFILE` (Too many open files) and `ENFILE` (Too many open files in system) errors, pause briefly to let other connections close, and retry with exponential backoff.

#### Implementation Code Sketch
```python
# app/scanner.py
import errno

async def scan_single_port(target_ip: str, port: int, semaphore: asyncio.Semaphore, timeout: float = 1.0) -> dict | None:
    async with semaphore:
        reader = None
        writer = None
        max_retries = 3
        backoff = 0.1
        
        # 1. Establish connection with FD-exhaustion retry logic
        for attempt in range(max_retries):
            try:
                conn_coro = asyncio.open_connection(target_ip, port)
                reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
                break
            except OSError as e:
                # Handle FD exhaustion specifically
                if e.errno in (errno.EMFILE, errno.ENFILE) and attempt < max_retries - 1:
                    await asyncio.sleep(backoff)
                    backoff *= 2
                    continue
                return None  # Normal connection failure or retry exhaustion
            except (asyncio.TimeoutError, ConnectionRefusedError):
                return None

        # 2. Connection established: perform checks and guarantee cleanup in finally block
        try:
            banner = None
            try:
                banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                if banner_bytes:
                    banner = banner_bytes.decode("utf-8", errors="ignore").strip()
            except (asyncio.TimeoutError, OSError):
                pass

            # Try HTTP probe if silent
            if not banner and port in [80, 443, 8080]:
                try:
                    writer.write(b"HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
                    await writer.drain()
                    banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                    if banner_bytes:
                        # HTTP Banner Extraction (see Section 6)
                        banner = extract_http_server_header(banner_bytes)
                except Exception:
                    pass

            # Return success dictionary
            try:
                service = socket.getservbyport(port, "tcp")
            except OSError:
                service = COMMON_PORTS.get(port, "unknown")
            
            # Vulnerability checks ...
            return {
                "port": port,
                "protocol": "TCP",
                "state": "open",
                "status": "open",
                "service": service,
                "banner": banner,
                # ... vulnerabilities metadata ...
            }
        finally:
            # Guarantee close
            if writer:
                try:
                    writer.close()
                    await writer.wait_closed()
                except Exception:
                    pass
```

---

## 5. IPv6 Target Support and CIDR Parsing
### Problem Analysis
1. **IPv6**: Pydantic allows valid IPv6 addresses in target validation, but `socket.gethostbyname` used in the resolver only supports IPv4, causing crashes or resolution errors for IPv6 inputs.
2. **CIDR Subnets**: CIDR blocks (e.g. `192.168.1.0/24`) pass Pydantic validation, but resolving them via `socket.gethostbyname` fails.

### Proposed Fix Strategy
1. **Protocol-independent Resolution**: Use `socket.getaddrinfo` (supporting both IPv4 and IPv6) instead of `socket.gethostbyname`.
2. **CIDR Parsing**: Use Python's standard `ipaddress` module to parse CIDR targets into individual IP addresses, expanding them to be scanned.

#### Implementation Code Sketch
```python
# app/scanner.py
import ipaddress
import socket

def resolve_and_expand_target(target: str) -> list[str]:
    """
    Validates target and expands hostnames, IPv4, IPv6, or CIDR blocks
    into a list of target IP addresses.
    """
    # 1. CIDR block
    if "/" in target:
        try:
            network = ipaddress.ip_network(target, strict=False)
            return [str(ip) for ip in network.hosts()]
        except ValueError as e:
            raise ValueError(f"Invalid CIDR network range: {e}")

    # 2. Individual IP
    try:
        ip = ipaddress.ip_address(target)
        return [str(ip)]
    except ValueError:
        pass

    # 3. Hostname resolution (supporting IPv4 and IPv6)
    try:
        # family=AF_UNSPEC returns both IPv4 and IPv6 addresses
        addr_infos = socket.getaddrinfo(target, None, family=socket.AF_UNSPEC, type=socket.SOCK_STREAM)
        ips = list(set(info[4][0] for info in addr_infos))
        if not ips:
            raise ValueError("No addresses resolved")
        return ips
    except socket.gaierror as e:
        raise ValueError(f"Failed to resolve target '{target}': {e}")
```

In `app/main.py`, replace `socket.gethostbyname(payload.target)` with a validation call to `resolve_and_expand_target(payload.target)`. If a `ValueError` is raised, return HTTP 400.

---

## 6. HTTP Banner Preservation (Server Header Extraction)
### Problem Analysis
The scanner currently splits the HTTP HEAD response on `\r\n` and takes only the first line (`HTTP/1.1 200 OK`). This discards the `Server:` header which is essential for identifying software versions and running vulnerability signatures.

### Proposed Fix Strategy
Parse the HTTP response headers in `banner_bytes` to extract the value of the `Server` header. If the header is present, use its value as the banner; otherwise, fall back to the first line (HTTP status line).

#### Implementation Steps
```python
def extract_http_server_header(banner_bytes: bytes) -> str | None:
    raw_banner = banner_bytes.decode("utf-8", errors="ignore").strip()
    lines = raw_banner.split("\r\n")
    if not lines:
        return None
        
    for line in lines:
        if line.lower().startswith("server:"):
            # Split on the first colon and strip whitespace
            return line.split(":", 1)[1].strip()
            
    # Fallback to status line if no Server header is found
    return lines[0].strip()
```
This preserves detailed banner payloads (such as `Apache/2.4.41` or `nginx/1.18.0`) so that downstream signature checks function correctly.
