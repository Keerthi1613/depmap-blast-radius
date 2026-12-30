const { calculateBlastRadius } = require('../services/blastRadius');

describe('calculateBlastRadius - comprehensive scenarios', () => {
  const svc = (id, name, owner = 'Team', tier = 1) => ({
    _id: id.toString(),
    name,
    owner,
    tier,
  });

  const dep = (source, target) => ({
    source: source.toString(),
    target: target.toString(),
  });

  test('chain A -> B -> C reaches B (direct) and C (indirect)', () => {
    const services = [svc('A', 'Service A', 'Team A'), svc('B', 'Service B', 'Team B'), svc('C', 'Service C', 'Team C')];
    const dependencies = [dep('A', 'B'), dep('B', 'C')];

    const result = calculateBlastRadius('A', services, dependencies);
    expect(result.directCount).toBe(1);
    expect(result.indirectCount).toBe(1);
    expect(result.impactedServices.map((s) => s.serviceId)).toEqual(['B', 'C']);
  });

  test('branch A -> B and A -> C reaches both as direct', () => {
    const services = [svc('A', 'Service A', 'Team A'), svc('B', 'Service B', 'Team B'), svc('C', 'Service C', 'Team C')];
    const dependencies = [dep('A', 'B'), dep('A', 'C')];

    const result = calculateBlastRadius('A', services, dependencies);
    expect(result.directCount).toBe(2);
    expect(result.indirectCount).toBe(0);
  });

  test('cycle A -> B -> A does not loop infinitely', () => {
    const services = [svc('A', 'Service A', 'Team A'), svc('B', 'Service B', 'Team B')];
    const dependencies = [dep('A', 'B'), dep('B', 'A')];

    const result = calculateBlastRadius('A', services, dependencies);
    expect(result.directCount).toBe(1);
    expect(result.impactedServices[0].serviceId).toBe('B');
  });

  test('isolated node returns no impacted services', () => {
    const services = [svc('A', 'Service A'), svc('B', 'Service B')];
    const result = calculateBlastRadius('A', services, []);
    expect(result.impactedServices).toEqual([]);
  });
});
