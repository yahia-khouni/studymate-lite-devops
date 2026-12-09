const request = require('supertest');
const { createApp } = require('../src/app');
const { createMemoryRepo } = require('../src/repo/memory');

describe('StudyMate Lite API', () => {
  let app;

  beforeEach(() => {
    app = createApp(createMemoryRepo());
  });

  test('GET /api/health reports ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up' });
  });

  test('GET /api/health reports 503 when the database is down', async () => {
    const broken = { ...createMemoryRepo(), ping: async () => { throw new Error('no db'); } };
    const res = await request(createApp(broken)).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.db).toBe('down');
  });

  test('GET /api/info returns version and hostname', async () => {
    const res = await request(app).get('/api/info');
    expect(res.status).toBe(200);
    expect(res.body.app).toBe('StudyMate Lite');
    expect(res.body.version).toBeDefined();
    expect(res.body.hostname).toBeDefined();
  });

  test('creates and lists tasks', async () => {
    const created = await request(app).post('/api/tasks').send({ title: 'Revise Docker', course: 'DevOps' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ id: 1, title: 'Revise Docker', course: 'DevOps', done: false });

    const list = await request(app).get('/api/tasks');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
  });

  test('defaults course to General', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Read chapter 1' });
    expect(res.body.course).toBe('General');
  });

  test('rejects a task without a title', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '   ' });
    expect(res.status).toBe(400);
  });

  test('rejects a title that is too long', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'x'.repeat(201) });
    expect(res.status).toBe(400);
  });

  test('marks a task as done', async () => {
    await request(app).post('/api/tasks').send({ title: 'K8s lab' });
    const res = await request(app).patch('/api/tasks/1').send({ done: true });
    expect(res.status).toBe(200);
    expect(res.body.done).toBe(true);
  });

  test('validates PATCH payload and ids', async () => {
    expect((await request(app).patch('/api/tasks/1').send({ done: 'yes' })).status).toBe(400);
    expect((await request(app).patch('/api/tasks/abc').send({ done: true })).status).toBe(400);
    expect((await request(app).patch('/api/tasks/99').send({ done: true })).status).toBe(404);
  });

  test('deletes a task', async () => {
    await request(app).post('/api/tasks').send({ title: 'To delete' });
    expect((await request(app).delete('/api/tasks/1')).status).toBe(204);
    expect((await request(app).delete('/api/tasks/1')).status).toBe(404);
    expect((await request(app).delete('/api/tasks/abc')).status).toBe(400);
  });

  test('returns 500 when storage fails', async () => {
    const broken = { ...createMemoryRepo(), list: async () => { throw new Error('boom'); } };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(createApp(broken)).get('/api/tasks');
    expect(res.status).toBe(500);
  });

  test('health recovers after a transient database outage', async () => {
    let up = false;
    const flaky = { ...createMemoryRepo(), ping: async () => { if (!up) throw new Error('restarting'); } };
    const flakyApp = createApp(flaky);
    expect((await request(flakyApp).get('/api/health')).status).toBe(503);
    up = true;
    expect((await request(flakyApp).get('/api/health')).status).toBe(200);
  });

  test('exposes Prometheus metrics', async () => {
    await request(app).get('/api/tasks');
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.text).toContain('http_requests_total');
    expect(res.text).toContain('studymate_tasks_created_total');
  });
});
