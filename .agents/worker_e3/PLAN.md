# E2E Boundary & Edge Cases Test Plan

## Goal
Add 5+ boundary and edge tests to each of the 5 E2E test files under `tests_e2e/`, ensure they connect to mock server on port 8000, and run the pytest suite successfully via `run_tests.py`.

## Step-by-Step Implementation

### Step 1: Update Mock Server (`tests_e2e/mock_server.py`)
Add validations and edge cases behavior support:
1. Active Scan validation:
   - Reject invalid/malformed IP format in `create_scan` with `HTTP 400` ("Invalid IP address format").
   - Reject invalid profiles (not quick, full, targeted) with `HTTP 400` ("Invalid scan profile").
   - Reject empty/missing targets with `HTTP 400` ("Target is required").
   - Reject very long targets (> 256 chars) with `HTTP 400` ("Input string exceeds maximum allowed length").
2. Passive PCAP validation:
   - Read upload content. If empty/zero-byte, return `HTTP 400` ("Empty PCAP file uploaded").
   - If filename or content has "corrupt", return `HTTP 400` ("Corrupt PCAP file structure").
   - If content-type is invalid (e.g. `application/pdf`), return `HTTP 400` ("Unsupported Content-Type").
   - If size > 50MB or filename has "large", return `HTTP 413` ("File size exceeds limit").
3. Live Capture validation:
   - If interface is not in `eth0`, `wlan0`, `lo`, return `HTTP 400` ("Interface [name] does not exist").
   - Support `limit` query parameters on `GET /api/alerts`.
4. AI Explain validation:
   - Handle header `X-Simulate-Ollama-Offline: true` or `source_id == 503` by returning `HTTP 503` ("Ollama service offline. Fallback explanation not available.").
   - Validate payload schemas for missing or invalid data types.

### Step 2: Update Mock Frontend (`tests_e2e/mock_frontend.html`)
Enhance front-end logic:
1. **API 500 error boundary UI message**: Add a visible banner `#error-boundary-banner` when fetch `/api/scans` or `/api/alerts` fails.
2. **Validation error prompt for malformed IPs**: Render the error message returned from `/api/scans` (like "Invalid IP address format") inside `#scan-trigger-status` in red text.
3. **Drag-and-drop file type mismatch warning**: Add drag-and-drop event listeners to `#pcap-drop-area`. If a non-pcap file is dropped, display a warning message in `#pcap-upload-status`.
4. **Live capture start failure UI notification**: Add `#capture-status-notification` div and render capture toggle errors (like "Interface eth99 does not exist").

### Step 3: Add Edge Cases to `tests_e2e/test_active_scan.py`
Add 5 tests:
1. `test_create_scan_invalid_ip`
2. `test_create_scan_invalid_profile`
3. `test_create_scan_empty_target`
4. `test_create_scan_long_string_injection`
5. `test_create_scan_concurrent_validation`

### Step 4: Add Edge Cases to `tests_e2e/test_passive_pcap.py`
Add 5 tests:
1. `test_upload_zero_byte_file`
2. `test_upload_corrupt_binary`
3. `test_upload_missing_file_field`
4. `test_upload_invalid_content_type`
5. `test_upload_excessively_large_file`

### Step 5: Add Edge Cases to `tests_e2e/test_live_capture.py`
Add 5 tests:
1. `test_start_capture_non_existent_interface`
2. `test_capture_missing_action_body`
3. `test_capture_invalid_action_string`
4. `test_capture_concurrent_starts`
5. `test_capture_alerts_query_limits`

### Step 6: Add Edge Cases to `tests_e2e/test_ai_explain.py`
Add 5 tests:
1. `test_explain_negative_scan_id`
2. `test_explain_negative_alert_id`
3. `test_explain_malformed_payload`
4. `test_explain_invalid_source_type_empty`
5. `test_explain_ollama_offline_fallback`

### Step 7: Add Edge Cases to `tests_e2e/test_dashboard.py` (Playwright UI)
Add 5 tests:
1. `test_ui_api_500_error_boundary`
2. `test_ui_mobile_tablet_viewports`
3. `test_ui_malformed_ip_validation_error`
4. `test_ui_drag_drop_type_mismatch_warning`
5. `test_ui_live_capture_start_failure`

### Step 8: Execution and Verification
Verify using `python tests_e2e/run_tests.py` and report status.
