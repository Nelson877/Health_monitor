# Health Check Service Analysis

## Overview

This is a simple health monitoring service that:
- Monitors 3 external services (Database, Auth Service, API Gateway)
- Exposes a `/health` endpoint with detailed metrics
- Performs periodic health checks every 10 seconds
- Returns overall system status and individual service statuses

## Project Structure

```
health-monitor/
├── server.js           # Main health monitor service
├── mock-services.js    # Mock services for testing
├── package.json        # Node.js dependencies
└── ANALYSIS.md        # This file
```

## Architecture

### Health Monitor Service (Port 3000)

**Monitored Services:**
- Database (http://localhost:3001/health)
- Auth Service (http://localhost:3002/health)
- API Gateway (http://localhost:3003/health)

**Endpoints:**
- `GET /health` - Comprehensive health report with metrics
- `GET /status` - Simplified status view
- `GET /` - Service information

### Health Check Response Structure

```json
{
  "status": "HEALTHY|DEGRADED|UNHEALTHY",
  "timestamp": "2026-01-07T10:30:45.123Z",
  "lastCheckTime": "2026-01-07T10:30:45.123Z",
  "uptime": 245.567,
  "services": {
    "Database": {
      "name": "Database",
      "status": "UP|DOWN|DEGRADED",
      "statusCode": 200,
      "responseTime": 45,
      "timestamp": "2026-01-07T10:30:45.123Z"
    },
    ...
  },
  "metrics": {
    "totalServices": 3,
    "healthyServices": 3,
    "degradedServices": 0,
    "downServices": 0
  }
}
```

---

## What Happens When One Service Goes Down

### Immediate Effects (0-10 seconds)

1. **Detection Latency**: The health check runs every 10 seconds. The service failure might not be detected immediately—there's a maximum 10-second window before detection.

2. **Health Monitor Behavior**:
   - The service probe fails with either:
     - **Connection refused** (if service is completely down)
     - **Timeout** (if service is hanging, 3-second timeout)
     - **Non-200 status code** (if service responds but is degraded)
   - Service marked as `DOWN` or `DEGRADED`
   - Overall system status changes to `DEGRADED` or `UNHEALTHY`

### Example: Database Service Goes Down

**Before:**
```json
{
  "status": "HEALTHY",
  "metrics": {
    "healthyServices": 3,
    "downServices": 0
  }
}
```

**After (next health check):**
```json
{
  "status": "DEGRADED",
  "services": {
    "Database": {
      "status": "DOWN",
      "error": "connect ECONNREFUSED 127.0.0.1:3001"
    },
    "Auth Service": { "status": "UP" },
    "API Gateway": { "status": "UP" }
  },
  "metrics": {
    "healthyServices": 2,
    "degradedServices": 0,
    "downServices": 1
  }
}
```

### Timeline

| Time | Event |
|------|-------|
| T+0s | Database crashes |
| T+0s - T+10s | Requests to database fail (app degraded but not detected) |
| T+10s | Health check runs, detects failure |
| T+10s | Status changes to `DEGRADED` |
| T+10s+ | Monitoring/alerting systems notified |

---

## Production Detection Strategy

### 1. **Proactive Health Check Monitoring**

- Monitor the `/health` endpoint itself with an uptime monitoring service (DataDog, Prometheus, New Relic)
- Alert when status changes from `HEALTHY` to `DEGRADED`/`UNHEALTHY`
- Set alert thresholds:
  - **Critical**: All 3 services down (status: UNHEALTHY)
  - **Warning**: 1+ services down (status: DEGRADED)
  - **Info**: Individual service response times > 2 seconds

### 2. **Metrics Collection**

Store metrics in time-series database (InfluxDB, Prometheus):

```
health_check_latency{service="Database"}
health_check_status{service="Auth Service", status="DOWN"}
service_response_time_ms{service="API Gateway"}
overall_system_health{status="HEALTHY"}
```

### 3. **Logging & Alerting**

```javascript
// On service status change
if (previousStatus !== currentStatus) {
  logger.warn({
    service: serviceName,
    previous: previousStatus,
    current: currentStatus,
    timestamp: new Date(),
    impact: calculateImpact()
  });
  
  // Trigger alerting
  alerting.notify({
    severity: getSeverity(currentStatus),
    message: `${serviceName} is now ${currentStatus}`,
    escalate: true
  });
}
```

### 4. **Key Metrics to Monitor**

| Metric | Threshold | Action |
|--------|-----------|--------|
| Response Time | > 3000ms | Alert as "DEGRADED" |
| Failed Probes | 2 consecutive | Alert as "DOWN" |
| Recovery Time | Depends on service | Trigger incident if > 5 min |
| Downtime Duration | > 60s | Escalate to on-call |

### 5. **Detection Improvements**

**Current Limitation**: 10-second detection window
- **Reduce check interval** to 5 seconds for critical services
- **Implement exponential backoff** for flaky services
- **Use circuit breaker pattern** for failing endpoints

**Improved Check Pattern**:
```
Normal: Check every 10s
Service fails: Check every 3s (faster detection)
Service recovering: Check every 5s (confirm stability)
Service recovered: Return to 10s
```

### 6. **Root Cause Analysis**

When a service is detected as down:

1. **Check service logs**: Did it crash? Out of memory? Unhandled exception?
2. **Check infrastructure**: Network connectivity, disk space, CPU usage
3. **Check dependencies**: Did a dependency fail first? (cascading failure)
4. **Check recent deployments**: Did a recent deploy introduce a bug?

### 7. **Alert Routing**

```
UNHEALTHY (all services down)
  → PagerDuty (immediate page to on-call)
  → Slack #incidents (critical alert)
  
DEGRADED (1-2 services down)
  → Slack #alerts (warning)
  → Email to team
  
DEGRADED (response time > 3s)
  → Slack #perf-alerts (performance warning)
  → Dashboard highlight
```

### 8. **Dashboard Visualization**

Display in real-time:
- Status timeline (when did services go down/up)
- Response time trend (detect slowdown before failure)
- Individual service health cards
- System health gauge
- Recent incidents/changes

---

## Advanced Features to Add

### Circuit Breaker Pattern
Stop probing a service if it's consistently down to avoid wasted resources:
```javascript
if (consecutiveFailures > 5) {
  // Stop checking for 60 seconds
  skipChecks = true;
  retryAfter = 60000;
}
```

### Dependency Graph
Track service dependencies to understand cascading failures:
```
API Gateway → Auth Service
API Gateway → Database
Auth Service → Database
```

### SLA Tracking
Calculate uptime percentages:
```
Database: 99.95% uptime (2.16 minutes downtime/month)
Auth Service: 99.90% uptime (4.32 minutes downtime/month)
API Gateway: 99.99% uptime (0.43 minutes downtime/month)
```

### Synthetic Transactions
Instead of just health checks, run actual test transactions:
```
1. Login (tests Auth Service + Database)
2. Fetch user profile (tests API Gateway + Auth)
3. Update settings (tests all three services)
```

---

## Testing the Service

### Setup
```bash
npm install
node mock-services.js &      # Start mock services
node server.js &              # Start health monitor
```

### Test Endpoints
```bash
# Check overall health
curl http://localhost:3000/health

# Simplified status
curl http://localhost:3000/status

# Toggle service down (via admin panel)
curl -X POST http://localhost:4000/toggle/3001/down

# Verify detection
curl http://localhost:3000/health
# Should show Database as DOWN

# Bring service back up
curl -X POST http://localhost:4000/toggle/3001/up
```

---

## Key Takeaways

1. **Detection Latency**: Health checks have inherent delay (10 seconds by default)—set appropriate expectations with SLAs

2. **Cascading Failures**: When one service goes down, others might quickly follow—monitor the health monitor itself

3. **False Positives**: Network blips might trigger temporary DOWN status—use multiple consecutive failures before alerting

4. **Recovery Validation**: Verify service is truly healthy before removing alert—don't trust single successful health check

5. **Actionability**: Alert only on conditions that require human action—too many alerts cause fatigue

6. **Context Matters**: Include related metrics (logs, CPU, memory) in alerts, not just status changes

