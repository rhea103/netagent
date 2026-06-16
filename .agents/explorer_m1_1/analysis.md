# Milestone 1: Active Scanner Backend Analysis & Design Proposal

This document outlines the proposed design and implementation strategy for the Active Scanner Backend of the NetAgent platform.

---

## 1. Proposed Database Schema (SQLite)

We propose using SQLAlchemy ORM to manage the database schema. The design consists of two main tables: `scans` (to track scan jobs and metadata) and `scan_results` (to store findings such as open ports, services, banners, and detected vulnerabilities).

### Database DDL (SQLite)

```sql
-- Scans Table
CREATE TABLE scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target VARCHAR(255) NOT NULL,
    profile VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'running',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    error_message TEXT
);

-- Scan Results Table
CREATE TABLE scan_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id INTEGER NOT NULL,
    port INTEGER NOT NULL,
    protocol VARCHAR(10) NOT NULL DEFAULT 'TCP',
    status VARCHAR(50) NOT NULL DEFAULT 'open',
    service VARCHAR(100),
    banner TEXT,
    vulnerability TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(scan_id) REFERENCES scans(id) ON DELETE CASCADE
);

-- Index for fast results lookup by scan ID
CREATE INDEX idx_scan_results_scan_id ON scan_results(scan_id);
```

### SQLAlchemy Models (`models.py`)

```python
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from sqlalchemy.ext.declarative import declarative_base
from datetime import datetime

Base = declarative_base()

class Scan(Base):
    __tablename__ = "scans"

    id = Column(Integer, primary_key=True, index=True)
    target = Column(String, nullable=False)
    profile = Column(String, nullable=False)
    status = Column(String, nullable=False, default="running")  # running, completed, failed
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)

    # Relationships
    results = relationship("ScanResult", back_populates="scan", cascade="all, delete-orphan")


class ScanResult(Base):
    __tablename__ = "scan_results"

    id = Column(Integer, primary_key=True, index=True)
    scan_id = Column(Integer, ForeignKey("scans.id", ondelete="CASCADE"), nullable=False)
    port = Column(Integer, nullable=False)
    protocol = Column(String, default="TCP", nullable=False)
    status = Column(String, default="open", nullable=False)
    service = Column(String, nullable=True)
    banner = Column(Text, nullable=True)
    vulnerability = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    scan = relationship("Scan", back_populates="results")
```

---

## 2. Proposed Pydantic Schemas (`schemas.py`)

For FastAPI request validation and serialization, we define the following Pydantic schemas:

```python
from pydantic import BaseModel, Field, validator
from datetime import datetime
from typing import List, Optional
import re

class ScanBase(BaseModel):
    target: str = Field(..., example="127.0.0.1", description="Target IP address or hostname")
    profile: str = Field(..., example="quick", description="Scan profile (quick, full, targeted)")

    @validator('target')
    def validate_target(cls, v):
        # Allow common hostnames or valid IP addresses
        if not v or len(v.strip()) == 0:
            raise ValueError("Target cannot be empty")
        # Match standard IP addresses or domain names
        hostname_regex = re.compile(
            r'^(([a-zA-Z0-9]|[a-zA-Z0-9][a-zA-Z0-9\-]*[a-zA-Z0-9])\.)*([A-Za-z0-9]|[A-Za-z0-9][A-Za-z0-9\-]*[A-Za-z0-9])$'
        )
        ip_regex = re.compile(r'^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$')
        if not (ip_regex.match(v) or hostname_regex.match(v)):
            raise ValueError("Target must be a valid IP address or domain name")
        return v

    @validator('profile')
    def validate_profile(cls, v):
        allowed = {'quick', 'full', 'targeted'}
        if v not in allowed:
            raise ValueError(f"Profile must be one of: {', '.join(allowed)}")
        return v

class ScanCreate(ScanBase):
    pass

class ScanResponse(BaseModel):
    id: int
    target: str
    profile: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        orm_mode = True  # Pydantic v1
        from_attributes = True  # Pydantic v2 compatibility

class ScanResultResponse(BaseModel):
    id: int
    scan_id: int
    port: int
    protocol: str
    status: str
    service: Optional[str] = None
    banner: Optional[str] = None
    vulnerability: Optional[str] = None

    class Config:
        orm_mode = True
        from_attributes = True

class ScanDetailResponse(ScanResponse):
    results: List[ScanResultResponse] = []
    error_message: Optional[str] = None

    class Config:
        orm_mode = True
        from_attributes = True
```

---

## 3. FastAPI Endpoint Designs

The endpoints will be defined in `backend/app/main.py` (or a dedicated router file under `backend/app/routers/scans.py` as layout evolves).

### Dependency Setup (`database.py` & DB Injection)
```python
# database.py setup
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

DATABASE_URL = "sqlite:///./netagent.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

### Route Implementations

```python
from fastapi import FastAPI, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List
import socket
from datetime import datetime

from . import models, schemas, database, scanner

app = FastAPI(title="NetAgent Backend API")

@app.post("/api/scans", response_model=schemas.ScanResponse, status_code=201)
def start_scan(
    payload: schemas.ScanCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(database.get_db)
):
    """
    Triggers a new active network/port scan in the background.
    """
    # 1. Resolve host to verify DNS or IP validity
    try:
        target_ip = socket.gethostbyname(payload.target)
    except socket.gaierror:
        raise HTTPException(
            status_code=400,
            detail=f"Could not resolve host: {payload.target}"
        )
    
    # 2. Create database entry
    db_scan = models.Scan(
        target=payload.target,
        profile=payload.profile,
        status="running",
        created_at=datetime.utcnow()
    )
    db.add(db_scan)
    db.commit()
    db.refresh(db_scan)

    # 3. Add scan execution task to FastAPI BackgroundTasks
    background_tasks.add_task(
        scanner.execute_scan,
        db_scan.id,
        target_ip,
        payload.profile,
        database.SessionLocal
    )

    return db_scan


@app.get("/api/scans", response_model=List[schemas.ScanResponse])
def get_scans_history(db: Session = Depends(database.get_db)):
    """
    Retrieves the history of all scans.
    """
    return db.query(models.Scan).order_by(models.Scan.created_at.desc()).all()


@app.get("/api/scans/{id}", response_model=schemas.ScanDetailResponse)
def get_scan_details(id: int, db: Session = Depends(database.get_db)):
    """
    Retrieves detailed results for a specific scan.
    """
    db_scan = db.query(models.Scan).filter(models.Scan.id == id).first()
    if not db_scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    return db_scan
```

---

## 4. Proposed Scanning Logic (`scanner.py`)

Using Python's standard `socket` module combined with `asyncio` for highly concurrent, user-space TCP connect port scans. This ensures the application runs cross-platform without root privileges (which raw SYN scans or Nmap often require).

### Configuration & Helper Mappings
```python
# Dictionary mapping common ports to known services
COMMON_SERVICES = {
    21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp", 53: "dns",
    80: "http", 110: "pop3", 111: "rpcbind", 135: "msrpc",
    139: "netbios", 143: "imap", 443: "https", 445: "microsoft-ds",
    993: "imaps", 995: "pop3s", 1723: "pptp", 3306: "mysql",
    3389: "rdp", 5432: "postgresql", 5900: "vnc", 8080: "http-alt"
}

# Rule-based Vulnerability Scanner Heuristics
def detect_vulnerabilities(port: int, banner: str | None) -> str | None:
    vulnerabilities = []
    
    # Port specific checks
    if port == 21:
        vulnerabilities.append("Unencrypted FTP protocol active. Credentials and data sent in cleartext.")
    elif port == 23:
        vulnerabilities.append("Insecure Telnet protocol active. Remote access sessions are unencrypted.")
    elif port == 80:
        vulnerabilities.append("Unencrypted HTTP web server detected. Consider forcing HTTPS (port 443).")
    elif port == 445:
        vulnerabilities.append("Exposed SMB service. Ensure system is patched against EternalBlue (CVE-2017-0143).")
    elif port in [3306, 5432, 1433]:
        vulnerabilities.append("Database service exposed to network. Vulnerable to brute-force authentication attacks.")
    elif port == 3389:
        vulnerabilities.append("Remote Desktop Protocol (RDP) exposed. Recommended to restrict access via firewall or VPN.")

    # Banner analysis heuristics
    if banner:
        banner_lower = banner.lower()
        if "openssh" in banner_lower:
            # Check for generic outdated version patterns
            if any(ver in banner_lower for ver in ["openssh_5.", "openssh_6.", "openssh_7.0", "openssh_7.1", "openssh_7.2"]):
                vulnerabilities.append("Potential outdated OpenSSH version detected. May be vulnerable to known exploits.")
        if "apache/2.4." in banner_lower:
            vulnerabilities.append("Apache HTTP Server 2.4.x banner detected. Verify software patch levels.")

    return " | ".join(vulnerabilities) if vulnerabilities else None

def get_ports_for_profile(profile: str) -> list[int]:
    if profile == "quick":
        # Scan common ports list
        return list(COMMON_SERVICES.keys())
    elif profile == "targeted":
        # Scan standard system ports (1-1024)
        return list(range(1, 1025))
    elif profile == "full":
        # Scan all ports (1-65535)
        return list(range(1, 65536))
    return list(COMMON_SERVICES.keys())
```

### Host Discovery Caveat
> **ICMP vs TCP Ping**: Generating ICMP echo requests (traditional Ping) requires raw sockets (`socket.SOCK_RAW`), which in turn requires administrative/root privileges on most operating systems. To avoid forcing the backend server to run as root, we recommend **TCP-based host discovery** (attempting connections on standard ports like 80, 443, 22) or bypassing the host discovery step entirely and proceeding directly to port scanning the target.

### Async TCP Connect Scanner Logic
```python
import asyncio
import socket
from datetime import datetime
from . import models

async def scan_single_port(target_ip: str, port: int, semaphore: asyncio.Semaphore, timeout: float = 1.0) -> dict | None:
    """
    Attempts to establish a TCP connection to a target port using an asyncio connection.
    If the connection succeeds, it tries to read a greeting banner.
    """
    async with semaphore:
        try:
            # We use open_connection which performs DNS resolution and TCP handshake
            conn = asyncio.open_connection(target_ip, port)
            reader, writer = await asyncio.wait_for(conn, timeout=timeout)
            
            # Connection succeeded! Port is open
            banner = None
            try:
                # Perform an opportunistic banner read (max 512 bytes with 0.5s timeout)
                # Some protocols (SSH, FTP, SMTP) greet immediately.
                # Others (HTTP) require a request first (can be added as fallback if desired).
                banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
                if banner_bytes:
                    banner = banner_bytes.decode('utf-8', errors='ignore').strip()
            except (asyncio.TimeoutError, OSError):
                pass # Normal if service does not send a welcome banner
            finally:
                writer.close()
                await writer.wait_closed()
            
            # Resolve service name mapping
            service = COMMON_SERVICES.get(port)
            if not service:
                try:
                    service = socket.getservbyport(port, "tcp")
                except OSError:
                    service = "unknown"

            # Check vulnerabilities
            vulnerability = detect_vulnerabilities(port, banner)

            return {
                "port": port,
                "protocol": "TCP",
                "status": "open",
                "service": service,
                "banner": banner,
                "vulnerability": vulnerability
            }
        except (asyncio.TimeoutError, ConnectionRefusedError, OSError):
            # Port closed, filtered, or timeout reached
            return None

async def run_port_scan(target_ip: str, ports: list[int]) -> list[dict]:
    """
    Orchestrates the concurrent port scanning tasks utilizing a semaphore to limit concurrent files/connections.
    """
    # Concurrency limit (e.g., max 100 concurrent connection attempts)
    semaphore = asyncio.Semaphore(100)
    
    tasks = [
        scan_single_port(target_ip, port, semaphore, timeout=1.0) 
        for port in ports
    ]
    
    results = await asyncio.gather(*tasks)
    # Return only open ports (non-None results)
    return [res for res in results if res is not None]

def execute_scan(scan_id: int, target_ip: str, profile: str, session_factory):
    """
    Synchronous wrapper to run the async scanner loop. Designed to be run inside FastAPI BackgroundTasks.
    """
    # Create database session
    db = session_factory()
    try:
        # 1. Update status to running (redundant protection)
        scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not scan:
            return
        
        # 2. Map profile to ports
        ports = get_ports_for_profile(profile)

        # 3. Execute the asyncio event loop for the scan
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        open_ports = loop.run_until_complete(run_port_scan(target_ip, ports))
        loop.close()

        # 4. Save results to Database
        for port_info in open_ports:
            db_res = models.ScanResult(
                scan_id=scan_id,
                port=port_info["port"],
                protocol=port_info["protocol"],
                status=port_info["status"],
                service=port_info["service"],
                banner=port_info["banner"],
                vulnerability=port_info["vulnerability"]
            )
            db.add(db_res)
        
        # 5. Mark scan as completed
        scan.status = "completed"
        scan.completed_at = datetime.utcnow()
        db.commit()

    except Exception as e:
        db.rollback()
        scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if scan:
            scan.status = "failed"
            scan.completed_at = datetime.utcnow()
            scan.error_message = str(e)
            db.commit()
    finally:
        db.close()
```

---

## 5. Proposed Code Layout & Verification Suggestions

The active scanner files fit directly into the proposed `backend/app/` layout. Here is how code responsibilities are mapped:

### Backend Files breakdown
1. **`backend/app/database.py`**:
   - Connection configurations for SQLite using SQLAlchemy.
   - Declarative base setup (`Base`).
   - Dependency function `get_db()` providing a database session lifecycle.
2. **`backend/app/models.py`**:
   - Holds SQLAlchemy DB schema definition (`Scan` and `ScanResult` tables).
3. **`backend/app/schemas.py`**:
   - Holds Pydantic models for incoming payload validation and JSON serialization configurations.
4. **`backend/app/scanner.py`**:
   - Houses scanning logic: `execute_scan`, helper dictionary mappings, `scan_single_port`, and the heuristic-based vulnerability flagger.
5. **`backend/app/main.py`**:
   - Initializes `FastAPI` instance.
   - Bootstraps the SQLite database tables on startup.
   - Holds scan routes: POST `/api/scans`, GET `/api/scans`, and GET `/api/scans/{id}`.

### Verification Methods (Post-Implementation)
Once code implementation begins, verify functionality using the following steps:
1. **Unit Tests (`backend/tests/`)**:
   - Mock socket connection behavior (`mock.patch('asyncio.open_connection')`) to test successful port openings, timeouts, and connection errors without making live external network calls.
   - Test target input validation checks (e.g. valid IP addresses, invalid characters, resolved DNS domains).
   - Verify DB insertions/queries (e.g., using sqlite in-memory database configuration `sqlite:///:memory:`).
2. **Manual verification with HTTP client**:
   - Start the server: `uvicorn app.main:app --reload`
   - Trigger quick scan on localhost:
     ```bash
     curl -X POST "http://127.0.0.1:8000/api/scans" \
          -H "Content-Type: application/json" \
          -d '{"target": "127.0.0.1", "profile": "quick"}'
     ```
   - Query scan progress:
     ```bash
     curl "http://127.0.0.1:8000/api/scans"
     ```
   - Fetch detailed results:
     ```bash
     curl "http://127.0.0.1:8000/api/scans/1"
     ```
