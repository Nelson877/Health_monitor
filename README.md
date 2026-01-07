# Health Monitor Service

A simple health check service that monitors 3 external endpoints and exposes comprehensive health metrics.

## Quick Start

### Installation

```bash
npm install
```

### Run All Services

```bash
# Terminal 1: Start mock services (Database, Auth, API Gateway)
node mock-services.js

# Terminal 2: Start health monitor
node server.js
```

### Check Health Status

```bash
# Full health report with metrics
curl http://localhost:3000/health

# Simplified status view
curl http://localhost:3000/status

# Service info
curl http://localhost:3000/
```

## Testing Service Failures

### Bring a service down:
```bash
curl -X POST http://localhost:4000/toggle/3001/down
```

### Verify detection:
```bash
curl http://localhost:3000/health
# Watch for Database status to change to DOWN
# Overall status will change to DEGRADED
```

### Bring it back up:
```bash
curl -X POST http://localhost:4000/toggle/3001/up
```

## Port Reference

- **3000**: Health Monitor Service
- **3001**: Mock Database Service
- **3002**: Mock Auth Service  
- **3003**: Mock API Gateway Service
- **4000**: Admin Control Panel (toggle service health)

## Example Response

```json
{
  "status": "HEALTHY",
  "timestamp": "2026-01-07T10:30:45.123Z",
  "lastCheckTime": "2026-01-07T10:30:45.123Z",
  "uptime": 245.567,
  "services": {
    "Database": {
      "status": "UP",
      "statusCode": 200,
      "responseTime": 12
    },
    "Auth Service": {
      "status": "UP",
      "statusCode": 200,
      "responseTime": 8
    },
    "API Gateway": {
      "status": "UP",
      "statusCode": 200,
      "responseTime": 15
    }
  },
  "metrics": {
    "totalServices": 3,
    "healthyServices": 3,
    "degradedServices": 0,
    "downServices": 0
  }
}
```

## Files

- **server.js** - Main health monitor service
- **mock-services.js** - Mock services for testing
- **ANALYSIS.md** - Detailed analysis of failure scenarios and production detection strategy

See [ANALYSIS.md](ANALYSIS.md) for comprehensive documentation on production detection strategies.
