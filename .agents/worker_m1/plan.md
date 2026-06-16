# Milestone 1 Implementation Plan

## Steps

### Step 1: Create backend/requirements.txt
- **Description**: Add backend dependencies: fastapi, uvicorn, sqlalchemy, pydantic, pydantic-settings, pytest, httpx, pytest-asyncio.
- **Verification**: Run `pip install -r backend/requirements.txt` in a virtualenv or dry-run, checking compatibility.

### Step 2: Implement backend/app/database.py
- **Description**: Create SQLite database connection with WAL mode connection hook, SessionLocal, Base, and `get_db` dependency.
- **Verification**: Verify module imports without syntax/runtime errors.

### Step 3: Implement backend/app/models.py
- **Description**: Add SQLAlchemy models `Scan` and `ScanResult` conforming to the specified schema, including back-population and cascade delete-orphan options.
- **Verification**: Verify importable in Python.

### Step 4: Implement backend/app/schemas.py
- **Description**: Add Pydantic validation schemas with Pydantic v2 support (`from_attributes = True`). Clean and validate `target` and `profile`.
- **Verification**: Test schema instantiation and validation logic.

### Step 5: Implement backend/app/scanner.py
- **Description**: Create async socket-based TCP connect scanner.
  - Implement DNS resolution via `socket.gethostbyname`.
  - Implement concurrent socket scanning via `asyncio.open_connection` with `asyncio.Semaphore` (max 100 or 150 concurrency).
  - Grab banners opportunistically, sending simple probes (e.g., HTTP HEAD) to trigger banners if quiet.
  - Look up service names from `socket.getservbyport` or a fallback dictionary.
  - Assess simple vulnerability heuristics.
  - Support `quick` (top common ports), `full` (1-1024 or 1-65535, let's check requirement: explorer 3 suggests 1-1024, explorer 1 suggests 1-65535. Wait, we can scan 1-1024 for "full" or 1-65535. Since scanning 65535 ports takes too long, 1-1024 is safer and faster, but let's check if the requirements ask for 1-1024. Wait! The explorer 3 report says: `full`: list(range(1, 1025)) or 1-65535. Let's make it 1-1024 as default to avoid test timeouts, but maybe we can support configurable or 1-1024. Let's see.), and `targeted` profiles.
  - Implement background worker context wrapper for DB sessions.
- **Verification**: Run scanner functions directly under mock socket conditions to verify.

### Step 6: Implement backend/app/main.py
- **Description**: Setup FastAPI app, CORS middleware, db table creation, and the three endpoints:
  - POST `/api/scans`
  - GET `/api/scans`
  - GET `/api/scans/{id}`
- **Verification**: Run `uvicorn backend.app.main:app` and access the routes.

### Step 7: Create unit tests in backend/tests/
- **Description**: Use `pytest`, `pytest-asyncio`, and `httpx.AsyncClient` to mock out actual networking/socket calls and test API endpoints, validation, scan processing, database CRUD, and edge cases.
- **Verification**: Run `pytest backend/tests/` to verify everything works and passes.

### Step 8: Document everything in handoff.md
- **Description**: Create `handoff.md` with all five required sections (Observation, Logic Chain, Caveats, Conclusion, Verification Method).
- **Verification**: Verify files exist, run test commands to verify.
