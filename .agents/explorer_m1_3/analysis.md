# Milestone 1: Active Scanner Backend Analysis & Design

This document provides a detailed, production-grade design and implementation strategy for the **Active Scanner Backend (Milestone 1)** of Project NetAgent. It details the database schema, FastAPI endpoints, concurrent scanning logic, and layout suggestions, addressing reliability, scalability, and performance considerations.

---

## 1. Proposed Database Schema

To support active scans and persist results, we propose two SQLite tables: `scans` (metadata) and `scan_results` (detailed port/service findings). 

### 1.1 SQL DDL Schema
```sql
-- Enables foreign key constraints in SQLite (must be run on connection initialization)
PRAGMA foreign_keys = ON;

-- Metadata table for tracking scanning operations
CREATE TABLE scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target TEXT NOT NULL,
    profile TEXT NOT NULL CHECK(profile IN ('quick', 'full', 'targeted')),
    status TEXT NOT NULL CHECK(status IN ('running', 'completed', 'failed')),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    error_message TEXT
);

-- Detailed findings table for open ports and services
CREATE TABLE scan_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id INTEGER NOT NULL,
    port INTEGER NOT NULL,
    protocol TEXT NOT NULL DEFAULT 'TCP',
    state TEXT NOT NULL CHECK(state IN ('open', 'closed', 'filtered')),
    service TEXT,
    banner TEXT,
    vulnerabilities TEXT, -- Stored as a simple JSON string or text summary
    FOREIGN KEY(scan_id) REFERENCES scans(id) ON DELETE CASCADE
);

-- Indexes for performance optimization
CREATE INDEX idx_scans_status ON scans(status);
CREATE INDEX idx_scan_results_scan_id ON scan_results(scan_id);
```

### 1.2 SQLAlchemy Models (`backend/app/models.py`)
```python
import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Index
from sqlalchemy.orm import relationship, declarative_base

Base = declarative_base()

class Scan(Base):
    __tablename__ = "scans"

    id = Column(Integer, primary_key=True, index=True)
    target = Column(String, nullable=False)
    profile = Column(String, nullable=False)
    status = Column(String, default="running", nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)

    # Relationship to detailed results (cascade delete ensures orphans are removed)
    results = relationship("ScanResult", back_populates="scan", cascade="all, delete-orphan")

class ScanResult(Base):
    __tablename__ = "scan_results"

    id = Column(Integer, primary_key=True, index=True)
    scan_id = Column(Integer, ForeignKey("scans.id", ondelete="CASCADE"), nullable=False)
    port = Column(Integer, nullable=False)
    protocol = Column(String, default="TCP", nullable=False)
    state = Column(String, nullable=False)
    service = Column(String, nullable=True)
    banner = Column(String, nullable=True)
    vulnerabilities = Column(Text, nullable=True) # Text field containing JSON metadata

    scan = relationship("Scan", back_populates="results")

# Explicit indexing configuration
Index("idx_scans_status", Scan.status)
Index("idx_scan_results_scan_id", ScanResult.scan_id)
```

---

## 2. Proposed FastAPI Endpoints for M1

FastAPI will serve as the entry point for configuring, initiating, and monitoring scans.

### 2.1 Pydantic Validation & Serialization Schemas (`backend/app/schemas.py`)
```python
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
import datetime
import re

class ScanCreate(BaseModel):
    target: str = Field(..., description="Target IP address, subnet, or hostname")
    profile: str = Field("quick", description="Scan profile (quick, full, targeted)")

    @field_validator("profile")
    @classmethod
    def validate_profile(cls, v: str) -> str:
        if v not in {"quick", "full", "targeted"}:
            raise ValueError("profile must be 'quick', 'full', or 'targeted'")
        return v

    @field_validator("target")
    @classmethod
    def validate_target(cls, v: str) -> str:
        # Check for command injection or dangerous characters
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Target cannot be empty")
        # Ensure it contains only alphanumeric, dots, dashes, or colons
        if not re.match(r"^[a-zA-Z0-9\.\-\/]+$", cleaned):
            raise ValueError("Target contains invalid characters")
        return cleaned

class ScanResponse(BaseModel):
    id: int
    target: str
    profile: str
    status: str
    created_at: datetime.datetime
    completed_at: Optional[datetime.datetime] = None
    error_message: Optional[str] = None

    class Config:
        from_attributes = True

class ScanResultResponse(BaseModel):
    id: int
    port: int
    protocol: str
    state: str
    service: Optional[str] = None
    banner: Optional[str] = None
    vulnerabilities: Optional[str] = None

    class Config:
        from_attributes = True

class ScanDetailResponse(ScanResponse):
    results: List[ScanResultResponse]
```

### 2.2 Endpoint Details & Implementation Router (`backend/app/main.py` & routers)
Endpoints should avoid blocking the main async event loop. Since scanning takes time, the scan is triggered using FastAPI's standard `BackgroundTasks`.

```python
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session
from typing import List
from database import get_db, SessionLocal
import models
import schemas
import scanner

router = APIRouter(prefix="/api/scans", tags=["Scans"])

# Background worker context wrapper for DB sessions
def run_background_scan(scan_id: int, target: str, profile: str):
    """
    Executes scanning task within an independent database session 
    to prevent thread conflicts or context closures.
    """
    db = SessionLocal()
    try:
        # 1. Update status to running (already set by endpoint, but ensures log safety)
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if not db_scan:
            return
        
        # 2. Execute socket scanner (sync or async runner)
        # We run the async scanner loop inside our thread pool or event loop
        results = scanner.execute_scan(target, profile)
        
        # 3. Write results to scan_results table
        for r in results:
            db_result = models.ScanResult(
                scan_id=scan_id,
                port=r["port"],
                protocol=r["protocol"],
                state=r["state"],
                service=r.get("service"),
                banner=r.get("banner"),
                vulnerabilities=r.get("vulnerabilities")
            )
            db.add(db_result)
            
        db_scan.status = "completed"
        db_scan.completed_at = models.datetime.datetime.utcnow()
        db.commit()
    except Exception as e:
        db.rollback()
        db_scan = db.query(models.Scan).filter(models.Scan.id == scan_id).first()
        if db_scan:
            db_scan.status = "failed"
            db_scan.completed_at = models.datetime.datetime.utcnow()
            db_scan.error_message = str(e)
            db.commit()
    finally:
        db.close()


@router.post("", response_model=schemas.ScanResponse, status_code=status.HTTP_202_ACCEPTED)
def start_scan(
    payload: schemas.ScanCreate, 
    background_tasks: BackgroundTasks, 
    db: Session = Depends(get_db)
):
    """
    Trigger a new active network scan asynchronously in the background.
    """
    # 1. Save initial record to scans table
    db_scan = models.Scan(
        target=payload.target,
        profile=payload.profile,
        status="running"
    )
    db.add(db_scan)
    db.commit()
    db.refresh(db_scan)
    
    # 2. Queue scanner background task
    background_tasks.add_task(
        run_background_scan, 
        scan_id=db_scan.id, 
        target=payload.target, 
        profile=payload.profile
    )
    
    return db_scan


@router.get("", response_model=List[schemas.ScanResponse])
def get_scans(
    limit: int = 100, 
    offset: int = 0, 
    status: Optional[str] = None, 
    db: Session = Depends(get_db)
):
    """
    Retrieve scan history with optional status filters and pagination support.
    """
    query = db.query(models.Scan)
    if status:
        query = query.filter(models.Scan.status == status)
    return query.order_by(models.Scan.created_at.desc()).offset(offset).limit(limit).all()


@router.get("/{id}", response_model=schemas.ScanDetailResponse)
def get_scan_details(id: int, db: Session = Depends(get_db)):
    """
    Retrieve detailed scan status along with any open ports and service details.
    """
    db_scan = db.query(models.Scan).filter(models.Scan.id == id).first()
    if not db_scan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Scan record not found"
        )
    return db_scan
```

---

## 3. Proposed Scanning Logic

Standard synchronous socket scanning in Python is slow. We propose a modern, high-performance **asyncio-based TCP Connect Scanner** utilizing `asyncio.open_connection`. It implements concurrency control using `asyncio.Semaphore` to avoid file descriptor exhaustion or network flooding.

### 3.1 Socket Scanning & Host Checking Strategy
1. **Target Resolution**: Validate and resolve hostname to IP via `socket.gethostbyname()`.
2. **Host Discovery (Ping Check)**: 
   - RAW ICMP Pings require root privileges. To enable NetAgent to run as a standard non-privileged user, we propose a **User-Space TCP Discovery Check**: attempting connection to common fallback ports (e.g., 22, 80, 443) with a short timeout (1.0s). If at least one port responds or explicitly rejects connection (as opposed to timing out), the host is considered online.
3. **Port Profile Selection**:
   - `quick`: Top 20 common ports (21, 22, 23, 25, 53, 80, 110, 111, 135, 139, 143, 443, 445, 993, 995, 1723, 3306, 3389, 5900, 8080).
   - `full`: Dynamic range (e.g., 1-1024 or 1-65535, depending on settings).
   - `targeted`: Explicit common web and database administration ports.
4. **Banner Grabbing**: For open ports, attempt a read request. If the connection remains open but silent, send a dummy protocol probe (e.g., `HEAD / HTTP/1.1`) to trigger a banner.

### 3.2 Scanning Implementation (`backend/app/scanner.py`)
```python
import asyncio
import socket
import sys

# Common ports mapping for service lookup fallback
COMMON_PORTS = {
    21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp", 53: "dns", 
    80: "http", 110: "pop3", 111: "rpcbind", 135: "msrpc", 139: "netbios-ssn",
    143: "imap", 443: "https", 445: "microsoft-ds", 993: "imaps", 
    995: "pop3s", 1723: "pptp", 3306: "mysql", 3389: "ms-wbt-server", 
    5432: "postgresql", 5900: "vnc", 8080: "http-alt"
}

def resolve_target(target: str) -> str:
    """Resolves human-readable hostnames to IP addresses."""
    try:
        return socket.gethostbyname(target)
    except socket.gaierror as e:
        raise ValueError(f"Failed to resolve target '{target}': {e}")

def get_service_name(port: int) -> str:
    """Attempts mapping port to a service name using system lookup or fallback dict."""
    try:
        return socket.getservbyport(port, "tcp")
    except OSError:
        return COMMON_PORTS.get(port, "unknown")

async def scan_single_port(target_ip: str, port: int, timeout: float = 1.5) -> dict:
    """
    Attempts TCP handshake on target port. 
    Attempts service banner grabbing if connection is successful.
    """
    result = {
        "port": port,
        "protocol": "TCP",
        "state": "closed",
        "service": get_service_name(port),
        "banner": None,
        "vulnerabilities": None
    }
    
    try:
        # Async connect attempt
        conn_coro = asyncio.open_connection(target_ip, port)
        reader, writer = await asyncio.wait_for(conn_coro, timeout=timeout)
        
        # Connection succeeded: Port is open
        result["state"] = "open"
        
        # Try capturing introductory service banner
        try:
            banner_bytes = await asyncio.wait_for(reader.read(1024), timeout=1.0)
            if banner_bytes:
                result["banner"] = banner_bytes.decode("utf-8", errors="ignore").strip()
        except asyncio.TimeoutError:
            # Active probe for web services if silent
            if port in [80, 443, 8080]:
                try:
                    writer.write(b"HEAD / HTTP/1.1\r\nHost: localhost\r\n\r\n")
                    await writer.drain()
                    banner_bytes = await asyncio.wait_for(reader.read(512), timeout=1.0)
                    if banner_bytes:
                        first_line = banner_bytes.decode("utf-8", errors="ignore").split("\r\n")[0]
                        result["banner"] = first_line
                except Exception:
                    pass
        
        # Deduce simplistic vulnerability alerts based on ports/banners
        if port == 23:
            result["vulnerabilities"] = "Insecure protocol: Telnet transmits data in plaintext."
        elif port == 21:
            result["vulnerabilities"] = "Insecure protocol: FTP sends credentials in plaintext."
        elif "SSH-1.99" in (result["banner"] or ""):
            result["vulnerabilities"] = "Legacy Protocol: Target allows outdated SSHv1 connection."

        writer.close()
        await writer.wait_closed()
        
    except asyncio.TimeoutError:
        # Port didn't respond inside window -> filtered by security control/firewall
        result["state"] = "filtered"
    except Exception:
        # Refused connection -> closed port
        result["state"] = "closed"
        
    return result

async def scan_coordinator(target_ip: str, ports: list, max_concurrency: int = 150) -> list:
    """Controls the concurrency rate of outgoing connections."""
    semaphore = asyncio.Semaphore(max_concurrency)
    
    async def sem_scan(port):
        async with semaphore:
            return await scan_single_port(target_ip, port)
            
    tasks = [sem_scan(p) for p in ports]
    return await asyncio.gather(*tasks)

def execute_scan(target: str, profile: str) -> list:
    """
    Synchronous wrapper for execution within FastAPI BackgroundTasks.
    Determines ports to scan and manages the asyncio event loop execution.
    """
    resolved_ip = resolve_target(target)
    
    # 1. Profile port range mapping
    if profile == "quick":
        ports = list(COMMON_PORTS.keys())
    elif profile == "full":
        ports = list(range(1, 1025)) # Scan standard ports
    else: # targeted
        ports = [21, 22, 23, 25, 80, 443, 445, 3306, 3389, 5432, 8080]
        
    # 2. Host presence heuristic (Optional quick sanity check)
    # Check if host is online before performing exhaustive full port scans
    
    # 3. Launch async scanner
    # If a running event loop exists, run task on that loop, else run new loop.
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        
    scan_results = loop.run_until_complete(scan_coordinator(resolved_ip, ports))
    
    # Return only open or filtered ports to minimize DB bloat, 
    # but still let the backend know the status of scanned ports
    return [r for r in scan_results if r["state"] in ["open", "filtered"]]
```

---

## 4. Code Layout Suggestions

To conform to the `backend/` organization defined in `PROJECT.md`, we propose the following module details:

```
backend/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI app definition, configuration, routes, exception handling
│   ├── database.py          # SQLAlchemy engine, session maker, DB dependency provider
│   ├── models.py            # SQLAlchemy Declarative Models (Scan, ScanResult)
│   ├── schemas.py           # Pydantic Schemas for validation (ScanCreate, ScanResponse, etc.)
│   ├── scanner.py           # Core async socket network scanner, utility functions, DNS lookup
│   ├── analyzer.py          # Sniffing & PCAP stubs (ready for Milestone 2)
│   └── ai_explainer.py      # Ollama communication stubs (ready for Milestone 3)
├── requirements.txt         # Package dependencies file
└── tests/
    ├── __init__.py
    ├── conftest.py          # Test database configuration & client fixture
    └── test_scans.py        # Integration and unit tests for scan endpoints
```

### 4.1 Dependency Configuration (`backend/requirements.txt`)
```text
fastapi==0.110.0
uvicorn==0.28.0
sqlalchemy==2.0.28
pydantic==2.6.4
pydantic-settings==2.2.1
```

### 4.2 SQLite & SQLAlchemy session setup (`backend/app/database.py`)
```python
from sqlalchemy import create_base, create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

SQLALCHEMY_DATABASE_URL = "sqlite:///./netagent.db"

# connect_args resolves threading exceptions for SQLite inside background tasks
engine = create_engine(
    SQLALCHEMY_DATABASE_URL, 
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    """Request-scoped dependency for endpoint database access."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

### 4.3 SQLite Concurrency Recommendation
SQLite defaults to single-writer mode. To avoid database locks (`database is locked` error) when running scans in the background while query requests read from the database, we strongly recommend initiating WAL mode. In `database.py`, execute:
```python
from sqlalchemy import event

@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")
    cursor.close()
```
WAL mode allows read connections to proceed concurrently even while a background scanner is updating or inserting new scan results into the database, drastically improving robustness.
