# Handoff Report: PCAP Generation for Passive Traffic Analysis (R2)

## 1. Observation
- **PCAP Ingestion Endpoint**: As defined in `/home/sarthak/Documents/netagent/PROJECT.md` at lines 86-88:
  ```
  - POST `/api/alerts/analyze-pcap`: Upload and analyze a PCAP file.
    - Request: multipart/form-data with `file`.
    - Response: Structured analysis report with a list of alerts generated.
  ```
- **Backend Dependency**: `/home/sarthak/Documents/netagent/PROJECT.md` at line 7 states:
  ```
  - Passive Analysis Module: Uses Scapy to sniff live packets or parse PCAP files, flagging anomalies (port scans, DDoS, signature-based detections).
  ```
- **Local Environment Constraints**: We could not verify external package availability dynamically because terminal command execution requires manual user approval, which was not obtained.

## 2. Logic Chain
- Since the passive analysis backend uses Scapy, Scapy will be present in the backend runtime.
- However, the E2E testing environment (specifically during the setup or worker phase) might run in an isolated environment without backend dependencies installed.
- Therefore, relying solely on Scapy for generating PCAPs programmatically in the test-runner environment is risky.
- To solve this, we can design a script that uses Python's standard `struct` and `socket` modules to write valid PCAP binary files directly.
- The binary PCAP structure (Global Header + Packet Headers + Packet Payload) is simple and easily replicable in pure Python.
- Committing a Python generator script (`tests_e2e/generate_test_pcaps.py`) instead of binary PCAP files allows for clean git diffs, parameterized traffic properties, and easy maintenance.

## 3. Caveats
- Since we could not run commands, we did not verify Scapy's behavior on the specific python interpreter installed.
- The pure-Python `PCAPBuilder` uses hardcoded header structures. If IP or TCP protocols change to IPv6 or if UDP checksum validation is enforced strictly by the backend library, the pure-Python builder would need to be updated to compute those checksums/headers. Currently, UDP checksum is set to `0` (disabled) and IPv4 header checksum is fully computed.

## 4. Conclusion
We recommend implementing a hybrid E2E test data setup strategy:
1. Provide a generator script `tests_e2e/generate_test_pcaps.py` that outputs `tests_e2e/test_data/mock_traffic.pcap`.
2. The generator script attempts to import `scapy`. If available, it uses Scapy's high-level packet builder; otherwise, it falls back to a zero-dependency `PCAPBuilder` utilizing Python's `struct` module.
3. The generated PCAP will simulate a chronological network flow: normal ARP, normal DNS query, normal HTTP handshake, a multi-port TCP SYN port scan (anomaly), and a query to a blacklisted C2 domain (anomaly).

## 5. Verification Method
- **Verification Commands**: Once the backend is implemented, run the E2E test runner or execution script, e.g.:
  ```bash
  python3 tests_e2e/generate_test_pcaps.py
  ```
- **Files to Inspect**: Verify that the file `tests_e2e/test_data/mock_traffic.pcap` is successfully created and contains exactly 16 packets. This can be validated using `tshark` or `tcpdump`:
  ```bash
  tcpdump -r tests_e2e/test_data/mock_traffic.pcap
  ```
- **Invalidation Conditions**: The generator is invalid if the generated PCAP is corrupt, has invalid checksums for IP/TCP, or if the backend analyzer fails to parse it.
