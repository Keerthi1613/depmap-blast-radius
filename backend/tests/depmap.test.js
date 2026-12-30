const request = require('supertest');
const express = require('express');
const { calculateBlastRadius } = require('../services/blastRadius');
const errorHandler = require('../middleware/errorHandler');

describe('calculateBlastRadius', () => {
  const services = [
    { _id: '1', name: 'Auth API', owner: 'Sec' },
    { _id: '2', name: 'Orders API', owner: 'Orders' },
    { _id: '3', name: 'Email Worker', owner: 'Comms' },
    { _id: '4', name: 'Billing API', owner: 'Orders' },
  ];
  const deps = [
    { source: '1', target: '2' },
    { source: '2', target: '3' },
    { source: '1', target: '4' },
  ];

  test('computes direct and indirect counts with deduplicated owners', () => {
    const res = calculateBlastRadius('1', services, deps);
    expect(res.directCount).toBe(2);
    expect(res.indirectCount).toBe(1);
    expect(res.ownersToNotify).toEqual(['Orders', 'Comms']);
  });

  test('handles cyclic graphs without infinite loops', () => {
    const cyclicDeps = [
      { source: '1', target: '2' },
      { source: '2', target: '1' },
    ];
    const res = calculateBlastRadius('1', services, cyclicDeps);
    expect(res.directCount).toBe(1);
    expect(res.indirectCount).toBe(0);
  });

  test('handles missing startServiceId safely', () => {
    const res = calculateBlastRadius(null, services, deps);
    expect(res.directCount).toBe(0);
    expect(res.indirectCount).toBe(0);
    expect(res.impactedServices).toEqual([]);
  });
});

describe('Dependency route guards', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/dependencies', require('../routes/dependencyRoutes'));
  app.use(errorHandler);

  test('rejects unauthenticated POST with 401', async () => {
    const res = await request(app)
      .post('/api/dependencies')
      .send({ source: '6b33ad71a59e1254ce3c9a53', target: '6b33ad71a59e1254ce3c9a55' });
    expect(res.status).toBe(401);
  });

  test('rejects unauthenticated DELETE with 401', async () => {
    const res = await request(app).delete('/api/dependencies/6b33ad71a59e1254ce3c9a53');
    expect(res.status).toBe(401);
  });
});

describe('role matrix', () => {
  process.env.JWT_SECRET = 'test-secret';
  const jwt = require('jsonwebtoken');
  const Service = require('../models/Service');
  const Dependency = require('../models/Dependency');
  const Notice = require('../models/ChangeNotice');
  const app = express();
  app.use(express.json());
  for (const [p, r] of [['services', 'serviceRoutes'], ['dependencies', 'dependencyRoutes'], ['notices', 'noticeRoutes']])
    app.use(`/api/${p}`, require(`../routes/${r}`));
  app.use(errorHandler);

  const A = '6b33ad71a59e1254ce3c9a53';
  const B = '6b33ad71a59e1254ce3c9a55';
  const sign = (role, expiresIn = '1h') => jwt.sign({ role }, 'test-secret', { expiresIn });
  const query = (v) => ({ sort: async () => v, lean: async () => v, populate: async () => v });
  const writes = [
    ['post', '/api/services', { name: 'X', owner: 'Y' }],
    ['patch', `/api/services/${A}`, { owner: 'Z' }],
    ['delete', `/api/services/${A}`, null],
    ['post', '/api/dependencies', { source: A, target: B }],
    ['delete', `/api/dependencies/${A}`, null],
    ['post', '/api/notices', { sourceServiceId: A, summary: 'upgrade' }],
  ];
  const call = (method, url, body, token) => {
    const r = request(app)[method](url);
    if (token) r.set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  };

  beforeEach(() => {
    const doc = { _id: A, name: 'X', owner: 'Y' };
    jest.spyOn(Service, 'find').mockImplementation(() => query([doc]));
    jest.spyOn(Service, 'findById').mockResolvedValue(doc);
    jest.spyOn(Service, 'exists').mockResolvedValue(true);
    jest.spyOn(Service, 'create').mockResolvedValue(doc);
    jest.spyOn(Service, 'findByIdAndUpdate').mockResolvedValue(doc);
    jest.spyOn(Service, 'findByIdAndDelete').mockResolvedValue(doc);
    jest.spyOn(Dependency, 'find').mockImplementation(() => query([]));
    jest.spyOn(Dependency, 'deleteMany').mockResolvedValue({});
    jest.spyOn(Dependency, 'findByIdAndDelete').mockResolvedValue({});
    jest.spyOn(Dependency.prototype, 'save').mockResolvedValue({});
    jest.spyOn(Notice, 'find').mockImplementation(() => query([]));
    jest.spyOn(Notice, 'create').mockResolvedValue({});
  });
  afterEach(() => jest.restoreAllMocks());

  test.each(writes)('%s %s enforces roles', async (m, url, body) => {
    expect((await call(m, url, body)).status).toBe(401);
    expect((await call(m, url, body, sign('admin', -1))).status).toBe(401);
    expect((await call(m, url, body, sign('viewer'))).status).toBe(403);
    expect((await call(m, url, body, sign('admin'))).status).toBeLessThan(300);
  });

  test.each(['/api/services', '/api/dependencies', '/api/notices', `/api/services/${A}/blast-radius`])(
    'viewer can read %s',
    async (url) => {
      expect((await call('get', url, undefined, sign('viewer'))).status).toBe(200);
    }
  );

  test('blast-radius route returns impacted services with paths', async () => {
    const chain = [{ _id: A, name: 'User DB' }, { _id: B, name: 'Auth API' }, { _id: 'c', name: 'Orders API' }];
    Service.find.mockImplementation(() => query(chain));
    Dependency.find.mockImplementation(() => query([{ source: A, target: B }, { source: B, target: 'c' }]));
    const res = await call('get', `/api/services/${A}/blast-radius`, null, sign('admin'));
    expect(res.body.impactedServices.map((i) => i.path)).toEqual([
      ['User DB', 'Auth API'],
      ['User DB', 'Auth API', 'Orders API'],
    ]);
  });

  test('rejects a cycle and returns the impact path', async () => {
    Dependency.find.mockImplementation(() => query([{ source: B, target: A }]));
    expect((await call('post', '/api/dependencies', { source: A, target: B }, sign('admin'))).status).toBe(400);
    const services = [{ _id: '1', name: 'User DB' }, { _id: '2', name: 'Auth API' }];
    const res = calculateBlastRadius('1', services, [{ source: '1', target: '2' }]);
    expect(res.impactedServices[0].path).toEqual(['User DB', 'Auth API']);
  });
});
