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
