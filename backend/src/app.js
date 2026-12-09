const os = require('os');
const express = require('express');
const cors = require('cors');
const { register, httpRequests, httpDuration, tasksCreated } = require('./metrics');

const APP_VERSION = process.env.APP_VERSION || 'v1';

/**
 * Builds the Express app. The storage layer ("repo") is injected so the
 * API can run against PostgreSQL in production and in-memory in tests.
 */
function createApp(repo) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Prometheus instrumentation: count + time every request
  app.use((req, res, next) => {
    const end = httpDuration.startTimer();
    res.on('finish', () => {
      const route = req.route ? req.baseUrl + req.route.path : req.path;
      const labels = { method: req.method, route, status: String(res.statusCode) };
      httpRequests.inc(labels);
      end(labels);
    });
    next();
  });

  app.get('/api/health', async (req, res) => {
    try {
      await repo.ping();
      res.json({ status: 'ok', db: 'up' });
    } catch (err) {
      res.status(503).json({ status: 'degraded', db: 'down', error: err.message });
    }
  });

  // Which pod / version answered? Handy to demo scaling and rolling updates.
  app.get('/api/info', (req, res) => {
    res.json({ app: 'StudyMate Lite', version: APP_VERSION, hostname: os.hostname() });
  });

  app.get('/api/tasks', async (req, res, next) => {
    try {
      res.json(await repo.list());
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/tasks', async (req, res, next) => {
    try {
      const title = (req.body.title || '').trim();
      const course = (req.body.course || 'General').trim();
      if (!title) return res.status(400).json({ error: 'title is required' });
      if (title.length > 200) return res.status(400).json({ error: 'title is too long' });
      const task = await repo.create({ title, course });
      tasksCreated.inc();
      res.status(201).json(task);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid id' });
      if (typeof req.body.done !== 'boolean') {
        return res.status(400).json({ error: 'done must be a boolean' });
      }
      const task = await repo.update(id, { done: req.body.done });
      if (!task) return res.status(404).json({ error: 'task not found' });
      res.json(task);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/tasks/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid id' });
      const removed = await repo.remove(id);
      if (!removed) return res.status(404).json({ error: 'task not found' });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}

module.exports = { createApp };
