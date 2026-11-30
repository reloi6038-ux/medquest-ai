'use strict';

const { app, request, connect, disconnect, clearAll, createUser, loginAs, bearer } = require('./helpers');

beforeAll(async () => { await connect(); });
afterAll(async () => { await disconnect(); });
beforeEach(async () => { await clearAll(); });

describe('Auth', () => {
  test('register creates user and returns tokens', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'new@test.local', fullName: 'New User', password: 'SecurePass123',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('new@test.local');
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
  });

  test('register with weak password returns 422', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'weak@test.local', fullName: 'Weak', password: 'short',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('duplicate email returns 409', async () => {
    await createUser({ email: 'dup@test.local' });
    const res = await request(app).post('/api/auth/register').send({
      email: 'dup@test.local', fullName: 'Dup', password: 'SecurePass123',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('login succeeds with valid credentials', async () => {
    await createUser({ email: 'login@test.local' });
    const token = await loginAs('login@test.local');
    expect(token).toBeTruthy();
  });

  test('login with wrong password returns 401', async () => {
    await createUser({ email: 'wrongpw@test.local' });
    const res = await request(app).post('/api/auth/login').send({
      email: 'wrongpw@test.local', password: 'WrongPass999',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('suspended user cannot login', async () => {
    await createUser({ email: 'susp@test.local', isSuspended: true });
    const res = await request(app).post('/api/auth/login').send({
      email: 'susp@test.local', password: 'SecurePass123',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  test('GET /api/auth/me requires token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me returns user with valid token', async () => {
    await createUser({ email: 'me@test.local' });
    const token = await loginAs('me@test.local');
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('me@test.local');
  });

  test('refresh rotates and detects reuse', async () => {
    await createUser({ email: 'ref@test.local' });
    const login = await request(app).post('/api/auth/login').send({ email: 'ref@test.local', password: 'SecurePass123' });
    const rt = login.body.data.refreshToken;

    const r1 = await request(app).post('/api/auth/refresh').send({ refreshToken: rt });
    expect(r1.status).toBe(200);
    expect(r1.body.data.refreshToken).not.toBe(rt);

    // Reuse the original refresh token -> 401 REFRESH_REUSE
    const r2 = await request(app).post('/api/auth/refresh').send({ refreshToken: rt });
    expect(r2.status).toBe(401);
  });

  test('logout revokes refresh token', async () => {
    await createUser({ email: 'lo@test.local' });
    const login = await request(app).post('/api/auth/login').send({ email: 'lo@test.local', password: 'SecurePass123' });
    const token = login.body.data.accessToken;
    const rt = login.body.data.refreshToken;

    const out = await request(app).post('/api/auth/logout').set(bearer(token));
    expect(out.status).toBe(200);

    const r = await request(app).post('/api/auth/refresh').send({ refreshToken: rt });
    expect(r.status).toBe(401);
  });
});