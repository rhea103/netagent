# Handoff Report - reviewer_m1_2

## 1. Observation

- **Observation 1 (Database Mismatch - main.py)**:
  In `backend/app/main.py`, lines 25-26, the background task uses `SessionLocal`:
  ```python
  def run_background_scan(scan_id: int, target: str, profile: str):
      db = SessionLocal()
  ```
  `SessionLocal` is imported from `.database`, which is configured with `SQLALCHEMY_DATABASE_URL = "sqlite:///./netagent.db"`.

- **Observation 2 (Test Session - conftest.py & test_scans.py)**:
  In `backend/tests/conftest.py`, lines 9-15:
  ```python
  SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
  engine = create_engine(
      SQLALCHEMY_DATABASE_URL,
      connect_args={"check_same_thread": False}
  )
  TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
  ```
  And in `backend/tests/test_scans.py`, lines 60-78:
  ```python
  async def test_create_scan_success(client, db_session):
      ...
          response = await client.post("/api/scans", json={"target": "127.0.0.1", "profile": "quick"})
          ...
          scan_id = data["id"]
          
          run_background_scan(scan_id, "127.0.0.1", "quick")
          
          scan = db_session.query(models.Scan).filter(models.Scan.id == scan_id).first()
          assert scan.status == "completed"
  ```
  Here, the client and `db_session` fixture operate on the in-memory database (`TestingSessionLocal`).

- **Observation 3 (Database Connection Leak)**:
  In `backend/app/main.py`, lines 25-63, `db = SessionLocal()` is called at the beginning, then `scanner.execute_scan(target, profile)` is executed, and only then is the database transaction committed or rolled back, keeping the database session open during the entire scanning period.

- **Observation 4 (Pytest Command Timeout)**:
  Running `pytest tests/` in the `/home/sarthak/Documents/netagent/backend/` directory resulted in a terminal permission prompt timeout:
  `Encountered error in step execution: Permission prompt for action 'command' on target 'pytest tests/' timed out waiting for user response.`

---

## 2. Logic Chain

- **Step 1**: The integration test `test_create_scan_success` creates a scan inside the in-memory database (`sqlite:///:memory:`) using the overridden `get_db` dependency.
- **Step 2**: The test calls `run_background_scan(scan_id, ...)` directly.
- **Step 3**: `run_background_scan` invokes `SessionLocal()`, which opens a connection to the production file database `netagent.db` instead of the test database.
- **Step 4**: `run_background_scan` queries the scan table by `scan_id` (from the test db) in `netagent.db`.
- **Step 5**: Because `netagent.db` is empty or doesn't have a matching scan record, the query returns `None`.
- **Step 6**: `run_background_scan` hits the `if not db_scan: return` statement and terminates early.
- **Step 7**: The scan status in the test database remains `"running"`.
- **Step 8**: The test assertion `assert scan.status == "completed"` fails, causing the integration test suite to fail.

---

## 3. Caveats

- The test suite could not be run directly due to the automated execution environment requiring interactive permission for terminal commands. However, the static analysis of the import and session instantiation paths is conclusive.
- No other external dependencies or modules (like the passive sniffing or AI explainer modules) were tested, as they are out of scope for Milestone 1.

---

## 4. Conclusion

The Milestone 1 backend implementation contains a critical correctness flaw in its integration testing database isolation (failing `test_create_scan_success`), and a major database architectural issue (retaining SQLAlchemy connections while running slow socket operations, which will starve the API connection pool). As a result, the verdict is **REQUEST_CHANGES**.

---

## 5. Verification Method

- **Command to run**:
  Run the test suite from the backend directory:
  ```bash
  pytest tests/
  ```
- **Expected Result**:
  Without the proposed monkeypatch fix, `test_create_scan_success` fails with `AssertionError: assert 'running' == 'completed'`.
- **Mitigation/Patch Validation**:
  Add an autouse fixture in `backend/tests/conftest.py` to patch `SessionLocal` to return `db_session`. When patched, run `pytest tests/` again to confirm all tests pass successfully.
