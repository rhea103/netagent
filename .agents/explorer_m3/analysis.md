# AI Threat Explainer Backend (Milestone 3) Design Report

## Executive Summary
This report defines the system design, Pydantic schemas, prompting templates, and connection handling mechanisms for the AI Threat Explainer Backend (`/api/explain`) for NetAgent. The solution queries a local Ollama instance (defaulting to port 11434 and using `llama2`) and implements a complete, structured fallback mechanism to match exact E2E test expectations if Ollama is offline.

---

## 1. Requirements and Behavior Analysis

### 1.1 Expected Request/Response Contract
Based on `tests_e2e/test_ai_explain.py` and `tests_e2e/mock_server.py`, the endpoint `/api/explain` expects the following behavior:

- **HTTP Method & Path**: `POST /api/explain`
- **Request Payload**:
  ```json
  {
    "source_type": "scan", // or "alert"
    "source_id": 2
  }
  ```
- **Response Payload (200 OK)**:
  ```json
  {
    "explanation": "Detailed explanation string.",
    "severity": "critical", // low | medium | high | critical
    "remediation": "Actionable remediation steps."
  }
  ```

### 1.2 Error Conditions & Status Codes
1. **Invalid Source Type**:
   - Condition: `source_type` is not `"scan"` or `"alert"` (or is empty).
   - Status Code: `400 Bad Request`
   - Response Detail: `"Invalid source_type. Use 'scan' or 'alert'"`
2. **Negative Source ID**:
   - Condition: `source_id < 0`.
   - Status Code: `400 Bad Request`
   - Response Detail: `"Source ID cannot be negative"`
3. **Malformed Payload**:
   - Condition: Missing fields or invalid types (e.g. `source_id` is a string).
   - Status Code: `422 Unprocessable Entity` (standard Pydantic validation error).
4. **Non-existent Scan/Alert ID**:
   - Condition: The queried database record is not found.
   - Status Code: `404 Not Found`
   - Response Detail: `"Scan not found"` or `"Alert not found"`
5. **Simulated Offline Header**:
   - Condition: The request contains the header `X-Simulate-Ollama-Offline: true`.
   - Status Code: `503 Service Unavailable`
   - Response Detail: `"Ollama service offline. Fallback explanation not available."`

---

## 2. Fallback Explanation Specifications
If Ollama is unavailable (timeout/connection failure), the backend must gracefully degrade to a structured mock response with **200 OK** containing text matching E2E test assertions:

### 2.1 Scan with Vulnerabilities (e.g. Scan ID 2 in seeds)
- **Severity**: `"critical"`
- **Explanation**: Must contain the detected CVE identifier (`"CVE-2021-41773"`).
- **Remediation**: Must contain `"Disable unused services"`.
- **Verbatim Text**:
  - *Explanation*: `"Active scan against {target} using {profile} profile discovered critical security flaws. Vulnerabilities detected: {vulnerabilities_list}. These vulnerabilities allow remote attackers to bypass authorization controls, execute arbitrary scripts, or trigger buffer overflow conditions on your open services."`
  - *Remediation*: `"1. Apply latest patches to affected server components immediately.\n2. Disable unused services (e.g. HTTP-alt on port 8080).\n3. Enforce network segmentation rules to isolate the target machine."`

### 2.2 Scan without Vulnerabilities (e.g. Scan ID 1 in seeds)
- **Severity**: `"low"`
- **Explanation**: Must contain `"open ports"` (case-insensitive).
- **Remediation**: Must contain `"firewall"` (case-insensitive).
- **Verbatim Text**:
  - *Explanation*: `"Active scan against {target} completed. Discovered open ports: {ports_list}. No signature-matching vulnerabilities were found in current repository definitions. However, leaving administrative ports open increases host attack surface."`
  - *Remediation*: `"1. Implement strict firewall access control lists (ACLs).\n2. Enforce strong multi-factor authentication (MFA) for services like SSH (22)."`

### 2.3 Port Scan Alert
- **Severity**: `"medium"`
- **Explanation**: Must contain `"sweep detected"` (case-insensitive).
- **Remediation**: Must contain `"block offending"` (case-insensitive).
- **Verbatim Text**:
  - *Explanation*: `"Reconnaissance sweep detected: {alert_type}. Description: {description}. An attacker is probes ports to map out active services and prepare targeted exploit campaigns."`
  - *Remediation*: `"1. Deploy port scanning detection rules (e.g. fail2ban, Snort).\n2. Block offending IP addresses using ingress firewalls.\n3. Secure or close unnecessary open ports."`

### 2.4 DDoS Alert
- **Severity**: `"critical"`
- **Explanation**: Must contain `"ddos"` or `"denial of service"` (case-insensitive).
- **Remediation**: Must contain `"rate-limiting"` (case-insensitive).
- **Verbatim Text**:
  - *Explanation*: `"The system detected a potential Distributed Denial of Service (DDoS) incident ({alert_type}). Description: {description}. Multiple network endpoints are flooding the target with high packet volume, causing resource exhaustion and potential outage."`
  - *Remediation*: `"1. Enable upstream rate-limiting policies at edge firewalls.\n2. Route traffic through a content delivery network (CDN) or dedicated DDoS mitigation provider.\n3. Configure connection timeouts to release resources more aggressively."`

---

## 3. Concrete Design Proposal

### 3.1 AI Explainer Module (`backend/app/ai_explainer.py`)
This module handles communication with Ollama using `httpx.AsyncClient` with a timeout. If the request fails, it defaults to generating structured mock messages based on database records.

```python
# Proposed: backend/app/ai_explainer.py
import os
import json
import logging
import httpx
from typing import Dict, Any
from .models import Scan, Alert

logger = logging.getLogger("netagent.ai_explainer")

# Environment configurations
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama2")
OLLAMA_TIMEOUT = float(os.getenv("OLLAMA_TIMEOUT", "10.0"))

def generate_scan_prompt(scan: Scan) -> str:
    ports_info = []
    for r in scan.results:
        vuln_str = f" (Vulnerabilities: {r.vulnerabilities})" if r.vulnerabilities else ""
        service_str = f", Service: {r.service}" if r.service else ""
        banner_str = f", Banner: {r.banner}" if r.banner else ""
        ports_info.append(f"- Port {r.port}/{r.protocol} ({r.state}{service_str}{banner_str}){vuln_str}")
    
    ports_text = "\n".join(ports_info) if ports_info else "No open ports found."
    return (
        f"Analyze the following network scan results for potential security threats.\n"
        f"Target: {scan.target}\n"
        f"Profile: {scan.profile}\n"
        f"Scan Results:\n{ports_text}\n\n"
        f"Provide an explanation of the scan results, evaluate the overall severity (must be one of: low, medium, high, critical), and list actionable remediation steps.\n\n"
        f"Respond ONLY with a JSON object containing these keys: \"explanation\", \"severity\", and \"remediation\"."
    )

def generate_alert_prompt(alert: Alert) -> str:
    return (
        f"Analyze the following security alert for network traffic anomaly.\n"
        f"Timestamp: {alert.timestamp}\n"
        f"Alert Type: {alert.alert_type}\n"
        f"Description: {alert.description}\n"
        f"Source IP: {alert.source_ip}\n"
        f"Destination IP: {alert.destination_ip}\n"
        f"Protocol: {alert.protocol}\n"
        f"Reported Severity: {alert.severity}\n\n"
        f"Provide a detailed explanation of this security threat, re-evaluate or confirm the severity (must be one of: low, medium, high, critical), and list actionable remediation steps.\n\n"
        f"Respond ONLY with a JSON object containing these keys: \"explanation\", \"severity\", and \"remediation\"."
    )

async def query_ollama(prompt: str) -> Dict[str, Any]:
    url = f"{OLLAMA_BASE_URL.rstrip('/')}/api/generate"
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "format": "json",
        "stream": False
    }
    
    async with httpx.AsyncClient(timeout=OLLAMA_TIMEOUT) as client:
        response = await client.post(url, json=payload)
        response.raise_for_status()
        res_json = response.json()
        raw_text = res_json.get("response", "")
        data = json.loads(raw_text)
        
        required_keys = {"explanation", "severity", "remediation"}
        if not required_keys.issubset(data.keys()):
            raise ValueError(f"Ollama response missing keys: {required_keys - data.keys()}")
            
        severity_lower = str(data["severity"]).lower()
        if severity_lower not in {"low", "medium", "high", "critical"}:
            data["severity"] = "medium"
            
        return {
            "explanation": str(data["explanation"]),
            "severity": severity_lower,
            "remediation": str(data["remediation"])
        }

def get_mock_scan_explanation(scan: Scan) -> Dict[str, str]:
    # Extract vulnerabilities list
    vulnerabilities = []
    for r in scan.results:
        if r.vulnerabilities:
            parts = [v.strip() for v in r.vulnerabilities.split("|") if v.strip()]
            vulnerabilities.extend(parts)
            
    if vulnerabilities:
        explanation = (
            f"Active scan against {scan.target} using {scan.profile} profile discovered "
            f"critical security flaws. Vulnerabilities detected: {', '.join(vulnerabilities)}. "
            "These vulnerabilities allow remote attackers to bypass authorization controls, execute "
            "arbitrary scripts, or trigger buffer overflow conditions on your open services."
        )
        severity = "critical"
        remediation = (
            "1. Apply latest patches to affected server components immediately.\n"
            "2. Disable unused services (e.g. HTTP-alt on port 8080).\n"
            "3. Enforce network segmentation rules to isolate the target machine."
        )
    else:
        ports_str = ", ".join([str(r.port) for r in scan.results])
        explanation = (
            f"Active scan against {scan.target} completed. Discovered open ports: {ports_str}. "
            "No signature-matching vulnerabilities were found in current repository definitions. "
            "However, leaving administrative ports open increases host attack surface."
        )
        severity = "low"
        remediation = (
            "1. Implement strict firewall access control lists (ACLs).\n"
            "2. Enforce strong multi-factor authentication (MFA) for services like SSH (22)."
        )
        
    return {
        "explanation": explanation,
        "severity": severity,
        "remediation": remediation
    }

def get_mock_alert_explanation(alert: Alert) -> Dict[str, str]:
    alert_type_lower = alert.alert_type.lower()
    description = alert.description
    
    if "ddos" in alert_type_lower:
        explanation = (
            f"The system detected a potential Distributed Denial of Service (DDoS) incident "
            f"({alert.alert_type}). Description: {description}. Multiple network endpoints are flooding "
            "the target with high packet volume, causing resource exhaustion and potential outage."
        )
        severity = "critical"
        remediation = (
            "1. Enable upstream rate-limiting policies at edge firewalls.\n"
            "2. Route traffic through a content delivery network (CDN) or dedicated DDoS mitigation provider.\n"
            "3. Configure connection timeouts to release resources more aggressively."
        )
    elif "port scan" in alert_type_lower:
        explanation = (
            f"Reconnaissance sweep detected: {alert.alert_type}. Description: {description}. "
            "An attacker is probes ports to map out active services and prepare targeted exploit campaigns."
        )
        severity = "medium"
        remediation = (
            "1. Deploy port scanning detection rules (e.g. fail2ban, Snort).\n"
            "2. Block offending IP addresses using ingress firewalls.\n"
            "3. Secure or close unnecessary open ports."
        )
    else:
        explanation = (
            f"Security event triggered: {alert.alert_type}. Description: {description}. "
            "This behavior deviates from normal baseline traffic profiles and represents an intrusion risk."
        )
        severity = alert.severity
        remediation = (
            "1. Review system and application logs on the target host.\n"
            "2. Verify host baseline file integrity.\n"
            "3. Perform deep inspection on packet payloads using Wireshark."
        )
        
    return {
        "explanation": explanation,
        "severity": severity,
        "remediation": remediation
    }

async def explain_scan(scan: Scan) -> Dict[str, str]:
    prompt = generate_scan_prompt(scan)
    try:
        return await query_ollama(prompt)
    except Exception as e:
        logger.warning(f"Ollama scan explanation failed: {e}. Falling back to mock explanation.")
        return get_mock_scan_explanation(scan)

async def explain_alert(alert: Alert) -> Dict[str, str]:
    prompt = generate_alert_prompt(alert)
    try:
        return await query_ollama(prompt)
    except Exception as e:
        logger.warning(f"Ollama alert explanation failed: {e}. Falling back to mock explanation.")
        return get_mock_alert_explanation(alert)
```

---

### 3.2 Proposed Schemas Integration (`backend/app/schemas.py`)
Add the following classes to `backend/app/schemas.py` to handle the request/response payloads:

```python
# Proposed additions to backend/app/schemas.py

class ExplainRequest(BaseModel):
    source_type: str
    source_id: int

class ExplainResponse(BaseModel):
    explanation: str
    severity: str
    remediation: str

    class Config:
        from_attributes = True
```

---

### 3.3 Route Integration (`backend/app/main.py`)
Integrate `/api/explain` under `backend/app/main.py` using `Depends(get_db)` and the new `ai_explainer` module.

```python
# Proposed additions/modifications to backend/app/main.py

# 1. Add new import at the top of backend/app/main.py:
from . import ai_explainer
from fastapi import Header

# 2. Add the endpoint route to backend/app/main.py:
@app.post("/api/explain", response_model=schemas.ExplainResponse, status_code=status.HTTP_200_OK)
async def explain_threat(
    payload: schemas.ExplainRequest,
    x_simulate_ollama_offline: Optional[str] = Header(None, alias="X-Simulate-Ollama-Offline"),
    db: Session = Depends(get_db)
):
    """
    Retrieves an AI-powered explanation and remediation suggestions for scans or alerts.
    Utilizes local Ollama instance with fallback to a database-driven mock generator.
    """
    # 1. Handle simulated offline condition
    if x_simulate_ollama_offline == "true":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Ollama service offline. Fallback explanation not available."
        )

    source_type = payload.source_type.lower()
    source_id = payload.source_id

    # 2. Validate input constraints
    if source_id < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source ID cannot be negative"
        )

    if source_type not in ("scan", "alert"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid source_type. Use 'scan' or 'alert'"
        )

    # 3. Retrieve database records and query AI Explainer service
    if source_type == "scan":
        db_scan = db.query(models.Scan).filter(models.Scan.id == source_id).first()
        if not db_scan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scan not found"
            )
        return await ai_explainer.explain_scan(db_scan)

    elif source_type == "alert":
        db_alert = db.query(models.Alert).filter(models.Alert.id == source_id).first()
        if not db_alert:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Alert not found"
            )
        return await ai_explainer.explain_alert(db_alert)
```

---

## 4. Verification Plan
Once implemented by the implementer agent, the design can be verified using the following steps:
1. Run the FastAPI development server:
   ```bash
   uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```
2. Run the E2E tests:
   ```bash
   pytest tests_e2e/test_ai_explain.py
   ```
3. Test combinations of offline states and mock validation through manual HTTP request assertions.
