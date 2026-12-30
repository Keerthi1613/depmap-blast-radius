/**
 * Computes downstream blast radius using BFS.
 * Edge convention: source -> target means "target depends on source".
 * Depth 1 = direct dependent (red), Depth >= 2 = indirect dependent (orange).
 */
function calculateBlastRadius(startServiceId, services = [], dependencies = []) {
  if (startServiceId === null || startServiceId === undefined) {
    return {
      sourceServiceId: '',
      directCount: 0,
      indirectCount: 0,
      impactedServices: [],
      ownersToNotify: [],
    };
  }

  const startId = startServiceId.toString();

  const serviceMap = new Map();
  for (const svc of services) {
    if (!svc || !svc._id) continue;
    serviceMap.set(svc._id.toString(), svc);
  }

  const adj = new Map();
  for (const dep of dependencies) {
    if (!dep || !dep.source || !dep.target) continue;
    const src = dep.source.toString();
    const tgt = dep.target.toString();
    if (!adj.has(src)) adj.set(src, []);
    adj.get(src).push(tgt);
  }

  const visited = new Set([startId]);
  const queue = [{ id: startId, depth: 0, path: [serviceMap.get(startId)?.name || startId] }];
  const impacted = [];
  const ownerSet = new Set();

  while (queue.length > 0) {
    const { id, depth, path } = queue.shift();
    const neighbors = adj.get(id) || [];

    for (const nextId of neighbors) {
      if (visited.has(nextId)) continue;
      visited.add(nextId);

      const nextDepth = depth + 1;
      const svc = serviceMap.get(nextId);
      const nextPath = [...path, svc?.name || nextId];

      if (svc) {
        impacted.push({
          id: svc._id.toString(),
          serviceId: svc._id.toString(),
          name: svc.name,
          owner: svc.owner,
          tier: svc.tier,
          depth: nextDepth,
          path: nextPath,
          impactLevel: nextDepth === 1 ? 'direct' : 'indirect',
        });
        if (svc.owner) ownerSet.add(svc.owner);
      }

      queue.push({ id: nextId, depth: nextDepth, path: nextPath });
    }
  }

  return {
    sourceServiceId: startId,
    directCount: impacted.filter((i) => i.impactLevel === 'direct').length,
    indirectCount: impacted.filter((i) => i.impactLevel === 'indirect').length,
    impactedServices: impacted,
    ownersToNotify: Array.from(ownerSet),
  };
}

module.exports = { calculateBlastRadius };