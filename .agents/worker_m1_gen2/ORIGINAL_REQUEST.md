## 2026-06-10T01:51:52Z

Your working directory is /home/sarthak/Documents/netagent/.agents/worker_m1_gen2/.
Your identity is worker_m1_gen2.
Your mission is to implement the bug fixes and enhancements for Milestone 1 (Active Scanner Backend).
Please review the Gen 2 Explorer analysis reports at:
- /home/sarthak/Documents/netagent/.agents/explorer_m1_1_gen2/analysis.md
- /home/sarthak/Documents/netagent/.agents/explorer_m1_2_gen2/analysis.md
- /home/sarthak/Documents/netagent/.agents/explorer_m1_3_gen2/analysis.md

Implement the following fixes:
1. **Test Session Mismatch**: Implement a `SessionLocalProxy` in `backend/app/database.py` or configure dynamic testing session rebinding (e.g. using `SessionLocal.configure(bind=engine)` or setting a sessionmaker override proxy) to ensure the background task `run_background_scan` uses the in-memory SQLite database instead of the physical file database during test execution. Add the corresponding `autouse` override fixture in `backend/tests/conftest.py`.
2. **Connection Starvation**: Refactor `run_background_scan` in `backend/app/main.py` to use a disconnected transaction pattern: open DB session, verify/create status, close session; then run the slow network socket scan; then open a new DB session, write results, set status to completed/failed, and close session.
3. **SQLite Concurrency & Busy Timeout**: Add `"timeout": 30` to the `connect_args` of `create_engine` in `backend/app/database.py` so that SQLite commits under contention wait for lock releases.
4. **Socket Close Safety & FD Exhaustion Throttling**: Refactor `scan_single_port` in `backend/app/scanner.py` using `try...finally` to guarantee that the socket writer is always closed and closed-awaited. Capture `OSError` with `EMFILE`/`ENFILE` (too many open files) and retry connection attempts with exponential backoff.
5. **IPv6 Support & CIDR Subnet Parsing**: Replace `socket.gethostbyname` with protocol-independent `socket.getaddrinfo(..., family=socket.AF_UNSPEC)`. Use Python's `ipaddress` module to parse CIDR target inputs and expand hosts range, allowing multiple hosts to be scanned. Update the POST endpoint target verification to handle CIDR subnets.
6. **HTTP Banner Preservation**: Refactor the HTTP probe banner grabbing to parse the HTTP response headers and extract the `Server:` header instead of discarding it.

Run all tests, including `tests/test_scans.py`, `tests/test_stress.py`, and `tests/test_adversarial.py`. Ensure they pass completely. Report results and output paths in `handoff.md` in your working directory.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
