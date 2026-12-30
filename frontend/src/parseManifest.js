// Accepts {services, dependencies} JSON, or the services/depends_on part of docker-compose.
export function parseManifest(text) {
  if (text.trim().startsWith('{')) {
    const j = JSON.parse(text);
    return { nodes: (j.services || []).filter((s) => s.name), edges: j.dependencies || [] };
  }
  const nodes = [], edges = [];
  let inServices = false, level = 0, current, depends = 0;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.search(/\S/);
    const body = line.trim();
    if (indent === 0) { inServices = body === 'services:'; level = 0; continue; }
    if (!inServices) continue;
    level ||= indent;
    if (indent === level) { current = body.replace(/:.*$/, ''); nodes.push({ name: current }); depends = 0; continue; }
    if (body.startsWith('depends_on:')) {
      depends = indent;
      const inline = body.match(/\[(.*)\]/)?.[1];
      inline?.split(',').forEach((d) => edges.push({ source: d.trim().replace(/["']/g, ''), target: current }));
    } else if (depends && (indent > depends || (indent === depends && body.startsWith('-')))) {
      const d = body.match(/^-\s*["']?([\w.-]+)/) || (indent === depends + 2 && body.match(/^([\w.-]+):$/));
      if (d) edges.push({ source: d[1], target: current });
    } else depends = 0;
  }
  return { nodes, edges };
}
