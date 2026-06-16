# Milestone 1: Active Scanner Backend - Code Review Report

## Review Summary

**Verdict**: REQUEST_CHANGES

This verdict is due to a **Critical Robustness / Denial-of-Service (DoS) vulnerability** identified in the CIDR subnet scanning expansion logic. While the implementation of the database session proxy, busy timeout configuration, connection starvation fixes, and basic scanner enhancements is clean and correct, the system lacks any boundary checks or streaming handling for large CIDR blocks (e.g., `/8` in IPv4 or `/64` in IPv6). This makes it trivial to crash the backend process with an Out-of-Memory (OOM) error or hang it indefinitely.

---

## Findings

### [Critical] Finding 1: Denial of Service / Out-of-Memory (OOM) via Large CIDR Subnet Expansion
- **What**: The CIDR subnet target range scanner expands the network range into a full list of IP string representations in-memory without any limits on subnet size.
- **Where**: `app/scanner.py`, line 24 (inside `get_ips_from_target`):
  ```python
  return [str(ip) for ip in network.hosts()]
  ```
- **Why**: 
  - If a user inputs a target like `10.0.0.0/8` (approx. 16.7 million addresses) or an IPv6 target like `2001:db8::/64` (approx. $1.8 \times 10^{19}$ addresses), this list comprehension will attempt to allocate millions/billions of strings in RAM.
  - This immediately leads to an Out-of-Memory (OOM) crash of the Python process or an infinite loop/hang that blocks the background task runner indefinitely.
  - Furthermore, there is no validation in `app/schemas.py` or `app/main.py` restricting the subnet prefix length or maximum number of addresses.
- **Suggestion**:
  1. Add schema-level or endpoint-level validation to restrict the CIDR prefix size (e.g., maximum `/24` for IPv4 and `/120` for IPv6, or limit the total expanded IPs to a reasonable number like 256 or 512 hosts).
  2. Implement `get_ips_from_target` as a generator rather than returning a fully materialized list, and add a count guard before iteration.

### [Minor] Finding 2: HTTP Banner Probe Limitations over HTTPS (Port 443)
- **What**: The HTTP banner probe sends a plain HTTP `HEAD` request to port 443 over a raw TCP socket without TLS/SSL negotiation.
- **Where**: `app/scanner.py`, lines 83-90:
  ```python
  if not banner and port in [80, 443, 8080]:
      try:
          writer.write(b"HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
          await writer.drain()
          banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
  ```
- **Why**: Sending a plain text HTTP request to a TLS-enabled port (443) will result in a connection reset, TLS handshake error, or a `400 Bad Request` plain text response from the server. Consequently, the scanner will not successfully extract the true HTTPS web server banner.
- **Suggestion**: For port 443, wrap the socket connection in an SSL/TLS context (`ssl.create_default_context()`) prior to sending the HTTP payload, or accept that SSL banner extraction requires a separate TLS probe handler.

### [Minor] Finding 3: Small Read Buffer for HTTP Banners
- **What**: The HTTP probe reads only the first 512 bytes of the server's response.
- **Where**: `app/scanner.py`, line 87:
  ```python
  banner_bytes = await asyncio.wait_for(reader.read(512), timeout=0.5)
  ```
- **Why**: Many modern HTTP servers send verbose response headers (e.g., large cookies, security headers, CORS headers). If the `Server` header is positioned further down in the headers, it will exceed 512 bytes and won't be captured, resulting in missing banner data.
- **Suggestion**: Increase the read buffer to `1024` or `2048` bytes, which has negligible performance impact but increases banner extraction reliability.

### [Minor] Finding 4: Async Operations inside Finally Blocks during Cancellation
- **What**: `await writer.wait_closed()` is executed inside the `finally` block of `scan_single_port`.
- **Where**: `app/scanner.py`, lines 134-140:
  ```python
  finally:
      if writer is not None:
          try:
              writer.close()
              await writer.wait_closed()
          except Exception:
              pass
  ```
- **Why**: In `asyncio`, if the task running `scan_single_port` is cancelled externally, awaiting an async operation like `wait_closed()` in a `finally` block can suppress the `CancelledError` or propagate another exception, potentially preventing other cleanup tasks from running correctly or leaving sockets in an indeterminate state.
- **Suggestion**: While wrapping in `try...except` mitigates normal exceptions, it is safer to perform `writer.close()` and defer `wait_closed()` or handle task cancellation explicitly using `asyncio.shield` if waiting for socket closure is strictly necessary.

---

## Verified Claims

- **Claim 1 (Test Session Mismatch Fix)**: Using `SessionLocalProxy` and the `override_db_session_local` fixture ensures that test background tasks interact only with the in-memory test database, preventing writes to `netagent.db` during test execution.
  - *Verification via*: Static analysis of `app/database.py` and `tests/conftest.py`. The `SessionLocalProxy` intercepts all calls and correctly delegates to `TestingSessionLocal` when overridden.
  - *Result*: **PASS**

- **Claim 2 (DB Connection Release in Background Scans)**: Splitting `run_background_scan` into distinct phases releases the database connection during the blocking port-scanning phase, preventing pool starvation.
  - *Verification via*: Static analysis of `app/main.py`. The connection is closed (`db.close()`) in Phase 1 before running the scan and reopened in Phase 3 to save results.
  - *Result*: **PASS**

- **Claim 3 (SQLite Concurrency Configuration)**: WAL mode, synchronous=NORMAL, and a 30-second busy timeout are configured to handle concurrent write operations without database locking failures.
  - *Verification via*: Static analysis of `app/database.py` and reviewing stress tests in `tests/test_adversarial.py` (`test_parallel_db_writes_stress`).
  - *Result*: **PASS**

- **Claim 4 (Socket Writer Close Safety & EMFILE Retry)**: The scanner retries connection attempts with exponential backoff on `EMFILE`/`ENFILE` errors and cleans up socket writers safely.
  - *Verification via*: Static analysis of `app/scanner.py` (`scan_single_port`). Verified retry loops, backoff sleep, and writer teardown.
  - *Result*: **PASS**

- **Claim 5 (IPv6 Target Support)**: IPv6 targets are resolved successfully using `socket.getaddrinfo` with `AF_UNSPEC`.
  - *Verification via*: Static analysis of `app/scanner.py` and `tests/test_adversarial.py` (`test_ipv6_target_resolution_success`).
  - *Result*: **PASS**

- **Claim 6 (HTTP Banner Extraction)**: The parser extracts the HTTP Status Line and the `Server` header (case-insensitively).
  - *Verification via*: Static analysis of `app/scanner.py` (`parse_http_banner`) and `tests/test_adversarial.py` (`test_http_banner_server_extraction`).
  - *Result*: **PASS**

---

## Coverage Gaps
- **Concurrent Test Overlap**: The `SessionLocalProxy` uses a global-level override state. If tests were to run concurrently in the same process via threads/greenlets, the database scopes would bleed into each other. However, standard pytest runs tests sequentially in a single thread per process, so the current risk is **Low**. Recommendation: Accept risk, but document that tests must be run sequentially per process.
- **CIDR Expansion Denial of Service**: Highlighted in Finding 1. Risk level: **High** (Critical robustness/DoS vulnerability). Recommendation: Enforce prefix size limit validation in schemas immediately.

---

## Unverified Items
- **Actual execution of Pytest**: Due to the test command execution timing out waiting for user permission (CODE_ONLY restriction environment), the test suite was not run locally. Verification is based entirely on meticulous static code analysis and test code inspection.

---
---

## Challenge Summary (Adversarial Review)

**Overall risk assessment**: HIGH

While the implemented bug fixes are highly structured and resolve their respective target issues (connection leaks, session mismatch, busy locking), the addition of CIDR support introduces a severe, unmitigated attack surface. A malicious or accidental user request can crash the application via OOM by requesting a broad network scan.

---

## Challenges

### [Critical] Challenge 1: Out-of-Memory (OOM) via CIDR Subnet Expansion
- **Assumption challenged**: Assumes that target subnets will be small or that the memory required to store the list of target IPs is negligible.
- **Attack scenario**: An attacker submits a POST request to `/api/scans` with a payload of `{"target": "10.0.0.0/8", "profile": "quick"}` or `{"target": "2001:db8::/64", "profile": "quick"}`.
- **Blast radius**: The background task runner process runs out of RAM and is killed by the OS kernel (OOM Killer), terminating the entire FastAPI backend web service.
- **Mitigation**:
  1. Add a schema validator in `app/schemas.py` that parses the CIDR block and rejects it if the number of hosts exceeds a configured limit (e.g., 256):
     ```python
     # Example validation in app/schemas.py
     if "/" in cleaned:
         try:
             net = ipaddress.ip_network(cleaned, strict=False)
             if net.num_addresses > 256:
                 raise ValueError("Subnet size too large. Maximum supported subnet size is 256 hosts.")
         except ValueError as e:
             raise ValueError(f"Invalid CIDR subnet: {e}")
     ```
  2. Modify `get_ips_from_target` to yield IP addresses lazily as a generator, and check the count before executing:
     ```python
     def get_ips_from_target_generator(target: str):
         # yield instead of list comprehension
         ...
     ```

### [Medium] Challenge 2: Zombie Scan Statuses on App Crash/Restart
- **Assumption challenged**: Assumes that the background worker completes Phase 3 of `run_background_scan` to set the scan status to `"completed"` or `"failed"`.
- **Attack scenario**: A scan is currently running in the background. The app is restarted or crashes (e.g. due to OOM from Challenge 1, power failure, or deployment update).
- **Blast radius**: The scan status remains stuck in `"running"` forever in the database. There is no cleanup mechanism on startup to transition orphaned `"running"` scans to `"failed"`.
- **Mitigation**: Add a startup event handler in `app/main.py` that queries the database and transitions any `"running"` scans to `"failed"` with an error message like `"Scan interrupted by server shutdown"`.

### [Low] Challenge 3: Socket Descriptor Leak in Cancelled Async Tasks
- **Assumption challenged**: Assumes that the event loop cleans up the socket during task cancellation even if `await writer.wait_closed()` is interrupted.
- **Attack scenario**: A scan task containing multiple `scan_single_port` calls is cancelled while awaiting `writer.wait_closed()`.
- **Blast radius**: In older Python/asyncio versions, or if the socket closing is aborted, it could lead to file descriptors remaining open, eventually causing EMFILE errors.
- **Mitigation**: Use `asyncio.shield` to protect the cleanup phase of `wait_closed()`, or rely on Python's garbage collector to eventually close the unreferenced socket (though GC timing is non-deterministic).
