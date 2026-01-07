const express = require('express');
const https = require('https');
const http = require('http');

const app = express();
const PORT = process.env.PORT || 3000;

// Service endpoints to monitor
const MONITORED_SERVICES = [
  { name: 'Database', url: 'http://localhost:3001/health', timeout: 3000 },
  { name: 'Auth Service', url: 'http://localhost:3002/health', timeout: 3000 },
  { name: 'API Gateway', url: 'http://localhost:3003/health', timeout: 3000 }
];

// Store health status
let healthStatus = {};
let lastCheckTime = null;
let checkIntervalId = null;

/**
 * Perform HTTP/HTTPS request to check service health
 */
function checkServiceHealth(service) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const protocol = service.url.startsWith('https') ? https : http;
    
    const request = protocol.get(service.url, { timeout: service.timeout }, (res) => {
      const responseTime = Date.now() - startTime;
      
      if (res.statusCode === 200) {
        resolve({
          name: service.name,
          status: 'UP',
          statusCode: res.statusCode,
          responseTime: responseTime,
          timestamp: new Date().toISOString()
        });
      } else {
        resolve({
          name: service.name,
          status: 'DEGRADED',
          statusCode: res.statusCode,
          responseTime: responseTime,
          timestamp: new Date().toISOString()
        });
      }
    });

    request.on('timeout', () => {
      request.destroy();
      resolve({
        name: service.name,
        status: 'DOWN',
        error: 'Request timeout',
        responseTime: service.timeout,
        timestamp: new Date().toISOString()
      });
    });

    request.on('error', (err) => {
      resolve({
        name: service.name,
        status: 'DOWN',
        error: err.message,
        timestamp: new Date().toISOString()
      });
    });
  });
}

/**
 * Check health of all monitored services
 */
async function checkAllServices() {
  const checks = MONITORED_SERVICES.map(service => checkServiceHealth(service));
  const results = await Promise.all(checks);
  
  healthStatus = {};
  results.forEach(result => {
    healthStatus[result.name] = result;
  });
  
  lastCheckTime = new Date().toISOString();
}

/**
 * Calculate overall health status
 */
function getOverallStatus() {
  const statuses = Object.values(healthStatus).map(s => s.status);
  
  if (statuses.length === 0) return 'UNKNOWN';
  if (statuses.every(s => s === 'UP')) return 'HEALTHY';
  if (statuses.some(s => s === 'DOWN')) return 'UNHEALTHY';
  return 'DEGRADED';
}

/**
 * Health check endpoint - returns metrics and status of all services
 */
app.get('/health', (req, res) => {
  const overallStatus = getOverallStatus();
  const statusCode = overallStatus === 'HEALTHY' ? 200 : 
                     overallStatus === 'DEGRADED' ? 200 :
                     503;
  
  const response = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    lastCheckTime: lastCheckTime,
    uptime: process.uptime(),
    services: healthStatus,
    metrics: {
      totalServices: MONITORED_SERVICES.length,
      healthyServices: Object.values(healthStatus).filter(s => s.status === 'UP').length,
      degradedServices: Object.values(healthStatus).filter(s => s.status === 'DEGRADED').length,
      downServices: Object.values(healthStatus).filter(s => s.status === 'DOWN').length
    }
  };
  
  res.status(statusCode).json(response);
});

/**
 * Root endpoint for basic info
 */
app.get('/', (req, res) => {
  res.json({
    service: 'Health Monitor',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      status: '/status'
    }
  });
});

/**
 * Simplified status endpoint
 */
app.get('/status', (req, res) => {
  res.json({
    status: getOverallStatus(),
    services: Object.entries(healthStatus).map(([name, data]) => ({
      name: name,
      status: data.status
    }))
  });
});

/**
 * Start the server and health checking
 */
function startServer() {
  app.listen(PORT, () => {
    console.log(`Health Monitor Server running on http://localhost:${PORT}`);
    console.log(`Health check endpoint: http://localhost:${PORT}/health`);
    console.log(`Status endpoint: http://localhost:${PORT}/status`);
  });
}

/**
 * Initialize health checks
 */
function initializeHealthChecks() {
  console.log('Starting health checks for monitored services...');
  
  // Initial check
  checkAllServices().catch(err => console.error('Initial health check failed:', err));
  
  // Check every 10 seconds
  checkIntervalId = setInterval(() => {
    checkAllServices().catch(err => console.error('Health check failed:', err));
  }, 10000);
}

// Start the server
startServer();

// Initialize health checks after a small delay
setTimeout(() => {
  initializeHealthChecks();
}, 1000);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  if (checkIntervalId) clearInterval(checkIntervalId);
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  if (checkIntervalId) clearInterval(checkIntervalId);
  process.exit(0);
});
