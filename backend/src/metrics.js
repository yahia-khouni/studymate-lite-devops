const client = require('prom-client');

const register = new client.Registry();
register.setDefaultLabels({ app: 'studymate-lite-backend' });
client.collectDefaultMetrics({ register });

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.05, 0.1, 0.3, 0.5, 1, 2],
  registers: [register],
});

const tasksCreated = new client.Counter({
  name: 'studymate_tasks_created_total',
  help: 'Number of study tasks created',
  registers: [register],
});

module.exports = { register, httpRequests, httpDuration, tasksCreated };
