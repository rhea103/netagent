# Milestone 1: Active Scanner Backend Analysis & Proposed Design

This document details the analysis and proposed implementation strategy for the **Active Scanner Backend** (Milestone 1) of the NetAgent project.

---

## 1. Proposed Database Schema (SQLite)

We propose using SQLite via SQLAlchemy (ORM) to manage persistence. The schema is optimized for tracking scan requests, current status, and associated findings.

### Entity Relationship Diagram (Conceptual)
```
+------------------+          +------------------------+
|      scans       |          |      scan_results      |
+------------------+          +------------------------+
| id (PK)          |1      1..*| id (PK)                |
| target           |----------| scan_id (FK)           |
| profile          |          | port                   |
| status           |          | protocol               |
| created_at       |          | state                  |
| completed_at     |          | service                |
+------------------+          | banner                 |
                              | vulnerabilities        |
                              +------------------------+
```

### Table 1: `scans`
Stores metadata about each scan execution.

| Column Name | SQLite Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique identifier for the scan. |
| `target` | `TEXT` | `NOT NULL` | Target IP, host name, or subnet (e.g., `127.0.0.1`, `scanme.nmap.org`, `192.168.1.0/24`). |
| `profile` | `TEXT` | `NOT NULL` | The scan configuration: `quick`, `full`, or `targeted`. |
| `status` | `TEXT` | `NOT NULL` | State of the scan: `pending`, `running`, `completed`, `failed`. |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Timestamp when the scan was requested. |
| `completed_at` | `DATETIME` | `NULLABLE` | Timestamp when the scan completed or failed. |

### Table 2: `scan_results`
Stores the individual port scan findings.

| Column Name | SQLite Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique identifier for the result. |
| `scan_id` | `INTEGER` | `FOREIGN KEY` references `scans(id)` ON DELETE CASCADE, `NOT NULL` | Relates the port finding back to the scan request. |
| `port` | `INTEGER` | `NOT NULL` | Port number (1–65535). |
| `protocol` | `TEXT` | `NOT NULL` | Protocol used, e.g. `TCP` or `UDP`. |
| `state` | `TEXT` | `NOT NULL` | State of the port, e.g., `open`, `closed`, `filtered`. |
| `service` | `TEXT` | `NULLABLE` | Detected service name (e.g., `ssh`, `http`, `mysql`). |
| `banner` | `TEXT` | `NULLABLE` | Raw text banner response grabbed from the open port. |
| `vulnerabilities` | `TEXT` | `NULLABLE` | JSON string or text indicating suspected vulnerabilities based on banner/port. |

---

## 2. FastAPI Endpoints Design

FastAPI routes should validate request parameters and leverage background threads or asynchronous tasks to avoid blocking the main server thread.

### Request/Response Schemas (Pydantic)

```python
from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional

class ScanCreate(BaseModel):
    target: str = Field(..., description="Target IP address, hostname, or CIDR network", example="127.0.0.1")
    profile: str = Field("quick", description="Scan profile: quick, full, or targeted", example="quick")
    ports: Optional[str] = Field(None, description="Comma-separated ports/ranges (only for 'targeted')", example="22,80,443,8000-8100")

class ScanResponse(BaseModel):
    id: int
    target: str
    profile: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True  # Pydantic v2 support (formerly orm_mode = True)

class ScanResultResponse(BaseModel):
    id: int
    scan_id: int
    port: int
    protocol: str
    state: str
    service: Optional[str] = None
    banner: Optional[str] = None
    vulnerabilities: Optional[str] = None

    class Config:
        from_attributes = True

class ScanDetailResponse(ScanResponse):
    results: List[ScanResultResponse] = []
```

### Endpoints Specification

#### 1. Start Scan: `POST /api/scans`
- **Request Body**: `ScanCreate`
- **Validation Rules**:
  - `target` must be a valid IPv4/IPv6 address, standard domain hostname, or valid CIDR range (parsed via `ipaddress`).
  - `profile` must be one of `["quick", "full", "targeted"]`.
  - If `profile` is `targeted`, `ports` must be provided and follow a valid comma-separated format.
- **Workflow**:
  1. Insert a record into the `scans` table with `status="running"`.
  2. Instantiate a `BackgroundTasks` object.
  3. Start the background scan task (e.g., `background_tasks.add_task(run_active_scan, scan_id, target, profile, ports, db)`).
  4. Return a `201 Created` status with the `ScanResponse` JSON.

#### 2. Get Scan History: `GET /api/scans`
- **Query Params**:
  - `limit`: int (default `50`)
  - `offset`: int (default `0`)
- **Workflow**:
  1. Query `scans` table ordered by `created_at` DESC.
  2. Return a list of `ScanResponse` objects.

#### 3. Get Detailed Results: `GET /api/scans/{id}`
- **Path Param**: `id` (integer)
- **Workflow**:
  1. Retrieve the scan metadata from the `scans` table. If not found, return `404 Not Found`.
  2. Query `scan_results` matching `scan_id=id`.
  3. Construct and return `ScanDetailResponse`.

---

## 3. Proposed Scanning Logic

The scanning module should be self-contained and implemented using Python's standard `socket` library.

### Port Ranges Configuration
- **`quick` profile**: Scan top 100 most common ports (e.g., 21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 993, 995, 1723, 3306, 3389, 5900, 8080, 8443).
- **`full` profile**: Scan ports 1 to 65535.
- **`targeted` profile**: Scan specific ports parsed from user input (e.g., `parse_ports("80,443,8000-8080")`).

### Port Parsing Helper
```python
def parse_ports(ports_str: str) -> List[int]:
    ports = []
    for part in ports_str.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            try:
                start, end = map(int, part.split("-"))
                if 1 <= start <= end <= 65535:
                    ports.extend(range(start, end + 1))
            except ValueError:
                pass  # Skip malformed ranges
        else:
            try:
                p = int(part)
                if 1 <= p <= 65535:
                    ports.append(p)
            except ValueError:
                pass  # Skip malformed ports
    return sorted(list(set(ports)))
```

### Async / Concurrent Port Scanner implementation
A single-threaded, sequential scan on 65535 ports would take hours due to timeouts. To make scanning fast and non-blocking, we recommend an asynchronous TCP connect scanner using `asyncio` with a `Semaphore` limit to control resource consumption.

```python
import asyncio
import socket
from typing import Optional, Dict, Any

async def scan_single_port(ip: str, port: int, sem: asyncio.Semaphore, timeout: float = 1.0) -> Optional[Dict[str, Any]]:
    async with sem:
        try:
            # Attempt TCP handshake with a short timeout
            reader, writer = await asyncio.wait_for(
                asyncio.open_connection(ip, port),
                timeout=timeout
            )
            
            # Port is open!
            banner = None
            try:
                # Attempt to read banner if the service sends it first (e.g. SSH, FTP, SMTP)
                data = await asyncio.wait_for(reader.read(1024), timeout=0.5)
                if data:
                    banner = data.decode("utf-8", errors="ignore").strip()
            except (asyncio.TimeoutError, ConnectionError):
                # No data sent spontaneously, try sending basic HTTP request or probe
                try:
                    writer.write(b"HEAD / HTTP/1.0\r\n\r\n")
                    await writer.drain()
                    data = await asyncio.wait_for(reader.read(1024), timeout=0.5)
                    if data:
                        banner = data.decode("utf-8", errors="ignore").strip()
                except Exception:
                    pass  # Fail gracefully, no banner found

            # Resolve service name if possible
            try:
                service = socket.getservbyport(port, "tcp")
            except OSError:
                service = "unknown"

            # Check for vulnerability indicators based on banner signatures (for AI explaining later)
            vulnerabilities = None
            if banner:
                if "vsFTPd 2.3.4" in banner:
                    vulnerabilities = "vsFTPd 2.3.4 Backdoor vulnerability detected (CVE-2011-2523)"
                elif "SSH-2.0-OpenSSH" in banner:
                    # Generic hint
                    vulnerabilities = "SSH service detected. Check for configuration weaknesses or brute force."

            return {
                "port": port,
                "protocol": "TCP",
                "state": "open",
                "service": service,
                "banner": banner,
                "vulnerabilities": vulnerabilities
            }
        except (ConnectionRefusedError, asyncio.TimeoutError, OSError):
            return None
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
```

### High-Level Coordinator Function
```python
import ipaddress

async def execute_scan(scan_id: int, target: str, ports: List[int], db_session_maker):
    # Resolve target hostname if needed
    try:
        # Standardize target to IP address (supports IP inputs or hostname resolution)
        target_ip = socket.gethostbyname(target)
    except socket.gaierror:
        # Handle lookup failures by marking scan as failed
        update_scan_status(scan_id, "failed", db_session_maker)
        return

    # Concurrency throttler (100 simultaneous probes to prevent file descriptor limit errors)
    sem = asyncio.Semaphore(100)
    tasks = [scan_single_port(target_ip, port, sem) for port in ports]
    
    # Run scans concurrently
    results = await asyncio.gather(*tasks)
    
    # Filter out closed ports
    open_ports = [r for r in results if r is not None]

    # Save to Database
    save_scan_results(scan_id, open_ports, db_session_maker)
```

---

## 4. Proposed Code Layout

The project structure will follow the standard modular design outlined in `PROJECT.md` within the `backend/` directory:

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py            # FastAPI main router, endpoints declarations & Lifespan handler
│   ├── database.py        # SQLAlchemy engine, session maker, base declarative model
│   ├── models.py          # SQLAlchemy models (Scan, ScanResult)
│   ├── schemas.py         # Pydantic schemas for request/response validation
│   └── scanner.py         # Asynchronous socket scanner logic & helper routines
├── requirements.txt       # Dependencies (fastapi, uvicorn, sqlalchemy, pydantic, etc.)
└── tests/
    ├── __init__.py
    ├── conftest.py        # Shared test fixtures (temp SQLite DB, test client)
    └── test_scanner.py    # Test cases for endpoints and port parser
```

### Implementation Steps Recommendation
1. **Database Setup**: Define models using SQLAlchemy Declarative base in `models.py`. Set up connection strings to SQLite in `database.py`.
2. **Schema validation**: Create corresponding Pydantic models in `schemas.py`.
3. **Endpoint implementation**: Establish routing in `main.py`. Test endpoint responsiveness using mock/empty lists.
4. **Scanning logic integration**: Implement the concurrent socket-based scan in `scanner.py`, plugging it into FastAPI's `BackgroundTasks` within the POST handler.
5. **Testing**: Write unit tests in `tests/test_scanner.py` using `httpx.AsyncClient` to mock or verify port scanner behavior.
