'use strict';

const { app, request, connect, disconnect } = require('./helpers');

beforeAll(async () => { await connect(); });
afterAll(async () => { await disconnect(); });

describe('Health & Root', () => {
  test('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.dependencies.db).toBe('connected');
  });

  test('GET / returns platform info', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('MedQuest AI');
  });

  test('GET /api/does-not-exist returns 404 JSON', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});