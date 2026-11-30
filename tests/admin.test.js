'use strict';

const { app, request, connect, disconnect, clearAll, createUser, loginAs, bearer } = require('./helpers');

let adminToken, playerToken;

beforeAll(async () => {
  await connect();
  await clearAll();
  await createUser({ email: 'admin@adm.test', role: 'admin' });
  await createUser({ email: 'player@adm.test', role: 'player' });
  adminToken = await loginAs('admin@adm.test');
  playerToken = await loginAs('player@adm.test');
});

afterAll(async () => { await disconnect(); });

describe('Admin routes', () => {
  test('non-admin gets 403 on all admin routes', async () => {
    for (const path of ['/api/admin/users', '/api/admin/stats', '/api/admin/logs']) {
      const res = await request(app).get(path).set(bearer(playerToken));
      expect(res.status).toBe(403);
    }
  });

  test('unauthenticated gets 401', async () => {
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
  });

  test('admin can list users and stats', async () => {
    const users = await request(app).get('/api/admin/users').set(bearer(adminToken));
    expect(users.status).toBe(200);
    expect(users.body.data.users.length).toBeGreaterThanOrEqual(2); // admin + player
    const emails = users.body.data.users.map((u) => u.email);
    expect(emails).toContain('admin@adm.test');
    expect(emails).toContain('player@adm.test');

    const stats = await request(app).get('/api/admin/stats').set(bearer(adminToken));
    expect(stats.status).toBe(200);
    // `users.total` counts only players — there is 1 player in this suite.
    expect(stats.body.data.overview.users.total).toBeGreaterThanOrEqual(1);
  });

  test('admin cannot suspend self', async () => {
    const User = require('../models/User');
    const admin = await User.findOne({ email: 'admin@adm.test' });
    const res = await request(app).post(`/api/admin/users/${admin._id}/suspend`).set(bearer(adminToken))
      .send({ suspended: true });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SELF_SUSPEND');
  });

  test('suspended player gets ACCOUNT_SUSPENDED on login', async () => {
    const User = require('../models/User');
    const player = await User.findOne({ email: 'player@adm.test' });
    await request(app).post(`/api/admin/users/${player._id}/suspend`).set(bearer(adminToken))
      .send({ suspended: true });

    const res = await request(app).post('/api/auth/login').send({ email: 'player@adm.test', password: 'SecurePass123' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');

    await request(app).post(`/api/admin/users/${player._id}/suspend`).set(bearer(adminToken))
      .send({ suspended: false });
  });
});