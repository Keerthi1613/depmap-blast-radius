
export const tierColors = {
  Critical: 'var(--red)',
  High: 'var(--amber)',
  Standard: 'var(--muted)',
  Low: 'var(--muted)',
};

export const inputStyle = {
  width: '100%',
  padding: '7px 9px',
  borderRadius: 6,
  border: '1px solid var(--line)',
  background: 'var(--bg)',
  color: 'var(--text)',
  fontSize: 12,
};

export const toolBtnStyle = {
  padding: '7px 10px',
  borderRadius: 6,
  border: '1px solid var(--line)',
  background: 'var(--panel)',
  color: 'var(--text)',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export function getRiskLevel(count) {
  if (count >= 4) return { label: 'CRITICAL', color: 'var(--red)', bg: 'var(--panel)' };
  if (count >= 2) return { label: 'HIGH', color: 'var(--amber)', bg: 'var(--panel)' };
  if (count === 1) return { label: 'MODERATE', color: 'var(--muted)', bg: 'var(--panel)' };
  return { label: 'LOW', color: 'var(--muted)', bg: 'var(--panel)' };
}


// Used only when the API response has no impactedServices (an outdated backend).
export function localImpact(startId, services, deps) {
  const byId = new Map(services.map((s) => [s._id, s]));
  const idOf = (ref) => String(ref?._id ?? ref);
  const queue = [{ id: startId, path: [byId.get(startId)?.name] }];
  const seen = new Set([startId]);
  const impacted = [];
  for (let i = 0; i < queue.length; i += 1) {
    for (const dep of deps) {
      const next = idOf(dep.target);
      if (idOf(dep.source) !== queue[i].id || seen.has(next) || !byId.has(next)) continue;
      seen.add(next);
      const { name, owner, tier } = byId.get(next);
      const path = [...queue[i].path, name];
      queue.push({ id: next, path });
      impacted.push({ id: next, name, owner, tier, path });
    }
  }
  return impacted;
}


