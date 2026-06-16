# Milestone 1: Verification Issues Analysis & Fix Recommendations

This report provides a detailed analysis of the seven issues identified during the verification of the initial Milestone 1 implementation of the NetAgent backend. It proposes concrete design changes and code-level recommendations to resolve each issue.

---

## 1. Test Database Session Mismatch in Unit Tests

### Root Cause
In `backend/app/main.py` (lines 25-26), the background worker `run_background_scan` directly instantiates `SessionLocal()` to establish its database session:
```python
def run_background_scan(scan_id: int, target: str, profile: str):
    db = SessionLocal()
```
In `backend/tests/conftest.py`, the test suite configures dependency overrides on the FastAPI app's dependency injection system for `get_db`. However, because `run_background_scan` runs as a standard background task outside the context of a FastAPI route dependency chain, it bypasses these dependency overrides and calls `SessionLocal()` directly. Since `SessionLocal` in `app/database.py` is hardcoded to use the physical SQLite database (`sqlite:///./netagent.db`), any writes or updates performed by the background worker are committed to the physical database instead of the in-memory test database (`sqlite:///:memory:`). As a result, assertions in unit tests checking the status of scans in the test database fail (they remain `"running"` instead of `"completed"`).

### Recommendation
Introduce a session factory proxy wrapper pattern for `SessionLocal` in `app/database.py`. This wrapper acts as a callable (preserving backward compatibility with `SessionLocal()`) but allows dynamically overriding the underlying session maker in the test environment (e.g. within `tests/conftest.py` via an autouse fixture).

### Proposed Changes

#### `backend/app/database.py`
Replace the direct assignment of `SessionLocal` with a proxy class that supports overrides:

```python
# Before:
# SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# After:
_SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class SessionLocalProxy:
    def __init__(self):
        self._override = None

    def set_override(self, sessionmaker_instance):
        self._override = sessionmaker_instance

    def __call__(self, *args, **kwargs):
        if self._override is not None:
            return self._override(*args, **kwargs)
        return _SessionLocal(*args, **kwargs)

SessionLocal = SessionLocalProxy()
```

#### `backend/tests/conftest.py`
Add a global autouse fixture that overrides the session maker proxy with `TestingSessionLocal` for all tests:

```python
@pytest.fixture(autouse=True)
def override_db_session_local():
    from app.database import SessionLocal
    SessionLocal.set_override(TestingSessionLocal)
    yield
    SessionLocal.set_override(None)
```

---

## 2. Database Connection Starvation in `run_background_scan`

### Root Cause
In `backend/app/main.py` (lines 25-63), `run_background_scan` obtains a database session at the very beginning of the function and holds it open while executing the slow network scan:
```python
def run_background_scan(scan_id: int, target: str, profile: str):
    db = SessionLocal()
    try:
        db_scan = db.query(models.Scan).filter(...)
        ...
        results = scanner.execute_scan(target, profile) # Slow network I/O (10-20+ seconds)
        ...
```
Because connection pooling is used, holding the database session during the long-running socket scan keeps the connection checked out from the pool. If multiple scans are executed concurrently, the database connection pool (often default size 5-10) becomes starved. Consequently, subsequent API requests from users (such as fetching scan history) block indefinitely, causing timeouts or Denial-of-Service.

### Recommendation
Close the database session before launching the network port scan. Fetch the record, release the database connection immediately, perform the network scan, and then open a new session to record results and update the scan status.

### Proposed Changes

#### `backend/app/main.py`
Refactor `run_background_scan` to dynamically acquire and release sessions:

```python
def run_background_scan(scan_id: int, target: str, profile: str):
    # Phase 1: Verify scan existence and ensure status is set to running
    db = SessionLocal()
    try:
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not db_scan:
            return
        if db_scan.status != "running":
            db_scan.status = "running"
            db.commit()
    except Exception:
        return
    finally:
        db.close()  # Release connection back to pool during scan

    # Phase 2: Run slow socket scan
    try:
        results = scanner.execute_scan(target, profile)
        scan_error = None
    except Exception as e:
        results = None
        scan_error = e

    # Phase 3: Open a new connection to save results and update status
    db = SessionLocal()
    try:
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not db_scan:
            return

        if scan_error is not None:
            db_scan.status = "failed"
            db_scan.completed_at = datetime.datetime.utcnow()
            db_scan.error_message = str(scan_error)
            db.commit()
            return

        # Persist results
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
        # Fallback error recording
        try:
            db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
            if db_scan:
                db_scan.status = "failed"
                db_scan.completed_at = datetime.datetime.utcnow()
                db_scan.error_message = f"Failed to persist results: {e}"
                db.commit()
        except Exception:
            pass
    finally:
        db.close()  # Release connection
```

---

## 3. SQLite Connection Busy Timeout (Locking/Concurrency)

### Root Cause
SQLite defaults to throwing a `database is locked` error immediately when there is write contention (e.g. concurrent database commits from multiple background workers). While WAL (Write-Ahead Logging) mode is enabled in `app/database.py`, SQLite still needs to obtain exclusive write locks during commits. Since no `busy_timeout` is configured on the engine, the backend fails instantly under high load instead of waiting for a lock to clear.

### Recommendation
Configure a `timeout` in `connect_args` on the SQLAlchemy engine. Setting this to 30 seconds ensures SQLite waits for locks to clear before raising a lock error.

### Proposed Changes

#### `backend/app/database.py`
Update `create_engine` to include the `timeout` parameter:

```python
# Before:
# engine = create_engine(
#     SQLALCHEMY_DATABASE_URL,
#     connect_args={"check_same_thread": False}
# )

# After:
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={
        "check_same_thread": False,
        "timeout": 30  # Wait up to 30 seconds for SQLite locks to clear
    }
)
```

---

## 4. File Descriptor/Socket Exhaustion & Close Safety

### Root Causes
1. **Lack of Guaranteed Close**: In `app/scanner.py` (lines 18-52), if an unhandled exception or task cancellation occurs during banner reading or probing, the `writer.close()` and `await writer.wait_closed()` calls may be bypassed. This causes socket file descriptors to remain open, leading to fd leaks.
2. **FD Exhaustion**: Under highly concurrent scans or multiple concurrent targets, the number of open sockets can exceed the Linux system limit (default 1024), throwing `OSError: [Errno 24] Too many open files`. Currently, this is swallowed in `except (asyncio.TimeoutError, ConnectionRefusedError, OSError):` and returns `None`, falsely reporting open ports as closed.

### Recommendation
1. Wrap the entire connection and read/write cycle in a robust `try...finally` block to ensure that if `writer` is created, it is ALWAYS closed.
2. Specifically capture `OSError` with `errno.EMFILE` or `errno.ENFILE` and implement a retry mechanism with exponential backoff (e.g., retrying 3 times) to gracefully wait for other sockets to close.

### Proposed Changes

#### `backend/app/scanner.py`
Refactor `scan_single_port` to handle file descriptor safety:

```python
import errno

async def scan_single_port(target_ip: str, port: int, semaphore: asyncio.Semaphore, timeout: float = 1.0) -> dict | None:
    async with semaphore:
        writer = None
        try:
            # 1. Connection with FD exhaustion retry
            backoff = 0.1
            for attempt in range(3):
                try:
                    conn_coro = asyncio.open_connection(target_ip, port)
                    reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
                    break
                except OSError as e:
                    if e.errno in (errno.EMFILE, errno.ENFILE) and attempt < 2:
                        await asyncio.sleep(backoff)
                        backoff *= 2
                        continue
                    return None
                except (asyncio.TimeoutError, ConnectionRefusedError):
                    return None

            # 2. Read Banner
            banner = None
            try:
                banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                if banner_bytes:
                    banner = banner_bytes.decode("utf-8", errors="ignore").strip()
            except (asyncio.TimeoutError, OSError):
                pass

            # 3. HTTP Probe
            if not banner and port in [80, 443, 8080]:
                try:
                    writer.write(b"HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
                    await writer.drain()
                    banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                    if banner_bytes:
                        raw_banner = banner_bytes.decode("utf-8", errors="ignore").strip()
                        banner = parse_http_banner(raw_banner)
                except Exception:
                    pass

            # 4. Identify Service
            try:
                service = socket.getservbyport(port, "tcp")
            except OSError:
                service = COMMON_PORTS.get(port, "unknown")

            # 5. Check Vulnerabilities
            vulnerabilities = []
            if port == 21:
                vulnerabilities.append("Insecure protocol: FTP sends credentials in plaintext.")
            elif port == 23:
                vulnerabilities.append("Insecure protocol: Telnet transmits data in plaintext.")
            elif port == 80:
                vulnerabilities.append("Unencrypted HTTP web server detected. Consider forcing HTTPS (port 443).")
            elif port == 445:
                vulnerabilities.append("Exposed SMB service. Ensure system is patched against EternalBlue (CVE-2017-0143).")
            elif port in [3306, 5432]:
                vulnerabilities.append("Database service exposed to network. Vulnerable to brute-force authentication attacks.")
            elif port == 3389:
                vulnerabilities.append("Remote Desktop Protocol (RDP) exposed. Recommended to restrict access via firewall or VPN.")

            if banner:
                banner_lower = banner.lower()
                if "ssh-1.99" in banner_lower:
                    vulnerabilities.append("Legacy Protocol: Target allows outdated SSHv1 connection.")
                if "vsftpd 2.3.4" in banner_lower:
                    vulnerabilities.append("vsFTPd 2.3.4 Backdoor vulnerability detected (CVE-2011-2523)")
                if "openssh_5." in banner_lower or "openssh_6." in banner_lower:
                    vulnerabilities.append("Potential outdated OpenSSH version detected. May be vulnerable to known exploits.")

            vuln_str = " | ".join(vulnerabilities) if vulnerabilities else None

            return {
                "port": port,
                "protocol": "TCP",
                "state": "open",
                "status": "open",
                "service": service,
                "banner": banner,
                "vulnerability": vuln_str,
                "vulnerabilities": vuln_str
            }
        finally:
            # Safe socket close guaranteed in finally block
            if writer:
                try:
                    writer.close()
                    await writer.wait_closed()
                except Exception:
                    pass
```

---

## 5. IPv6 Target Support and CIDR Range Parsing

### Root Causes
1. **IPv6 Support**: In `app/scanner.py` and `app/main.py`, the system uses `socket.gethostbyname` to validate and resolve the target host. `socket.gethostbyname` only supports IPv4. When provided an IPv6 target or an IPv6-only hostname, it throws a `gaierror`, causing 400 Bad Request responses or internal scanner crashes.
2. **CIDR Subnet Resolution**: While Pydantic schemas allow forward slashes (e.g. `192.168.1.0/24`), `socket.gethostbyname` fails when attempting to resolve a network block as a hostname.

### Recommendation
1. Replace `socket.gethostbyname` with `socket.getaddrinfo(..., family=socket.AF_UNSPEC)` to support protocol-independent address lookup (supporting both IPv4 and IPv6).
2. Utilize Python's standard `ipaddress` module to parse CIDR targets. If the target contains a valid CIDR subnet, unpack it into individual IP addresses and iterate the scanning coordinator over the parsed addresses.

### Proposed Changes

#### `backend/app/scanner.py`
Update `resolve_target` and parsing/routing structure:

```python
import ipaddress

def get_ips_from_target(target: str) -> list[str]:
    try:
        # Check if the target is a CIDR network block
        network = ipaddress.ip_network(target, strict=False)
        if network.num_addresses == 1:
            return [str(network.network_address)]
        return [str(ip) for ip in network.hosts()]
    except ValueError:
        # Fall back to returning single host/IP
        return [target]

def resolve_target(target: str) -> str:
    try:
        # Protocol-independent host resolution (IPv4 & IPv6)
        addr_info = socket.getaddrinfo(target, None, family=socket.AF_UNSPEC)
        # return the IP address (first element of sockaddr tuple)
        return addr_info[0][4][0]
    except socket.gaierror as e:
        raise ValueError(f"Failed to resolve target '{target}': {e}")
```

Update `execute_scan` to scan all IPs within a CIDR range or fallback to single:
```python
def execute_scan(target: str, profile: str) -> list[dict]:
    ips = get_ips_from_target(target)
    
    resolved_ips = []
    for ip in ips:
        try:
            resolved_ips.append(resolve_target(ip))
        except ValueError:
            continue

    if profile == "quick":
        ports = [21, 22, 23, 25, 53, 80, 110, 111, 135, 139, 143, 443, 445, 993, 995, 1723, 3306, 3389, 5432, 8080]
    elif profile == "full":
        ports = list(range(1, 1025))
    else:  # targeted
        ports = [21, 22, 23, 25, 80, 443, 445, 3306, 3389, 5432, 8080]

    new_loop = asyncio.new_event_loop()
    try:
        results = new_loop.run_until_complete(scan_coordinator_multiple(resolved_ips, ports))
    finally:
        new_loop.close()

    return results

async def scan_coordinator_multiple(target_ips: list[str], ports: list[int], max_concurrency: int = 150) -> list[dict]:
    semaphore = asyncio.Semaphore(max_concurrency)
    tasks = []
    for ip in target_ips:
        for port in ports:
            # Capture results for each ip-port combination
            tasks.append(scan_single_port(ip, port, semaphore))
    results = await asyncio.gather(*tasks)
    
    # Prepend IP to service or banner if scanning multiple IPs to help distinguish results
    formatted_results = []
    for ip, r in zip([t.args[0] for t in tasks], results):
        if r is not None:
            if len(target_ips) > 1:
                r["banner"] = f"[{ip}] {r['banner']}" if r.get("banner") else f"[{ip}] (open)"
            formatted_results.append(r)
            
    return formatted_results
```

#### `backend/app/main.py`
Update host verification logic to handle CIDR format:

```python
    # 1. Resolve/verify host or network validity
    try:
        # Check if CIDR format
        ipaddress.ip_network(payload.target, strict=False)
    except ValueError:
        # Otherwise, verify hostname resolution (supports IPv4/IPv6)
        try:
            socket.getaddrinfo(payload.target, None)
        except socket.gaierror:
            raise HTTPException(
                status_code=400,
                detail=f"Could not resolve host: {payload.target}"
            )
```

---

## 6. HTTP Banner Truncation / Preserving `Server` Header

### Root Cause
In `app/scanner.py` (lines 35-43), the scanner reads up to 512 bytes of the response payload, but splits the string by `\r\n` and takes only the first line:
```python
                    if "\r\n" in banner:
                        banner = banner.split("\r\n")[0]
```
This discards the remaining headers (e.g. `Server: Apache/2.4.41 (Ubuntu)`), preventing the vulnerability scanner engine from identifying outdated/vulnerable software versions.

### Recommendation
Instead of discarding the entire payload after the first line, parse the headers to extract the `Server` header value. Combine the HTTP Status line with the `Server` header value (e.g. `HTTP/1.1 200 OK | Server: nginx/1.18.0`) to keep the payload clean and complete.

### Proposed Changes

#### `backend/app/scanner.py`
Add the `parse_http_banner` helper function:

```python
def parse_http_banner(raw_banner: str) -> str:
    if not raw_banner:
        return ""
    lines = raw_banner.split("\r\n")
    status_line = lines[0] if lines else ""
    server_header = ""
    for line in lines[1:]:
        if line.lower().startswith("server:"):
            server_header = line.strip()
            break
    if server_header:
        return f"{status_line} | {server_header}"
    return status_line
```
Update the HTTP probe logic in `scan_single_port` to use this helper:
```python
            # Try HTTP probe if silent
            if not banner and port in [80, 443, 8080]:
                try:
                    writer.write(b"HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
                    await writer.drain()
                    banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                    if banner_bytes:
                        raw_banner = banner_bytes.decode("utf-8", errors="ignore").strip()
                        banner = parse_http_banner(raw_banner)
                except Exception:
                    pass
```
