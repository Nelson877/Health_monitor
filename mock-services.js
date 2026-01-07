const express = require('express');
const app = express();

// Simple mock services for testing
const services = {
  3001: { name: 'Database', healthy: true },
  3002: { name: 'Auth Service', healthy: true },
  3003: { name: 'API Gateway', healthy: true }
};

Object.entries(services).forEach(([port, service]) => {
  const mockApp = express();
  
  mockApp.get('/health', (req, res) => {
    if (service.healthy) {
      res.status(200).json({ 
        service: service.name, 
        status: 'healthy',
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(503).json({ 
        service: service.name, 
        status: 'unhealthy',
        error: 'Service degraded',
        timestamp: new Date().toISOString()
      });
    }
  });
  
  mockApp.listen(port, () => {
    console.log(`${service.name} mock service running on port ${port}`);
  });
  
  // Store reference for toggling health via admin endpoint
  mockApp.setServiceHealth = (healthy) => {
    service.healthy = healthy;
  };
  
  global[`service_${port}`] = mockApp;
});

// Admin endpoint to toggle service health (for testing)
const adminApp = express();

adminApp.post('/toggle/:port/:health', (req, res) => {
  const port = req.params.port;
  const health = req.params.health === 'up';
  
  if (global[`service_${port}`]) {
    global[`service_${port}`].setServiceHealth(health);
    res.json({ 
      port: port, 
      newHealth: health ? 'UP' : 'DOWN'
    });
  } else {
    res.status(404).json({ error: 'Service not found' });
  }
});

adminApp.listen(4000, () => {
  console.log('Admin control panel running on port 4000');
  console.log('Toggle service health with: POST /toggle/:port/:health');
  console.log('Example: curl -X POST http://localhost:4000/toggle/3001/down');
});
