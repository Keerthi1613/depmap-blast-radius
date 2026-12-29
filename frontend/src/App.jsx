import { useEffect, useState, useCallback } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import axios from 'axios';

const API_BASE = 'http://localhost:5000/api';

const tierColors = {
  Critical: '#ef4444',
  High: '#f59e0b',
  Standard: '#3b82f6',
  Low: '#10b981',
};

const inputStyle = {
  width: '100%',
  padding: '6px 8px',
  borderRadius: 6,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#f8fafc',
  fontSize: 12,
};

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [rawServices, setRawServices] = useState([]);
  const [rawDeps, setRawDeps] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [blastIds, setBlastIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sidebarTab, setSidebarTab] = useState('inspect'); // 'inspect' | 'manage'

  // Add Service form state
  const [newName, setNewName] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newEnv, setNewEnv] = useState('Prod');
  const [newTier, setNewTier] = useState('Standard');

  // Add Dependency form state
  const [depSource, setDepSource] = useState('');
  const [depTarget, setDepTarget] = useState('');
  const [depType, setDepType] = useState('sync');

  const fetchGraph = useCallback(async () => {
    try {
      const [srvRes, depRes] = await Promise.all([
        axios.get(`${API_BASE}/services`),
        axios.get(`${API_BASE}/dependencies`),
      ]);
      setRawServices(srvRes.data || []);
      setRawDeps(depRes.data || []);
      setError('');
    } catch (err) {
      console.error(err);
      setError('Could not load data from http://localhost:5000/api. Is the backend running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGraph();
  }, [fetchGraph]);

  // Build React Flow nodes and edges whenever data or blast radius changes
  useEffect(() => {
    const flowNodes = rawServices.map((srv, idx) => {
      const isSelected = selectedService?._id === srv._id;
      const isImpacted = blastIds.has(srv._id);
      const borderColor = isSelected
        ? '#facc15'
        : isImpacted
        ? '#ef4444'
        : tierColors[srv.tier] || '#64748b';

      return {
        id: srv._id,
        position: srv.position || { x: 150 + (idx % 3) * 240, y: 120 + Math.floor(idx / 3) * 160 },
        data: {
          label: (
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{srv.name}</div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
                {srv.tier} • {srv.owner || 'Unassigned'}
              </div>
              {isImpacted && !isSelected && (
                <div style={{ fontSize: 10, color: '#fca5a5', marginTop: 4, fontWeight: 600 }}>
                  IMPACTED
                </div>
              )}
            </div>
          ),
        },
        style: {
          background: isSelected ? '#1e293b' : isImpacted ? '#450a0a' : '#1e293b',
          color: '#f8fafc',
          border: `2px solid ${borderColor}`,
          borderRadius: 10,
          padding: 10,
          minWidth: 165,
          boxShadow: isImpacted
            ? '0 0 14px rgba(239, 68, 68, 0.5)'
            : '0 4px 12px rgba(0, 0, 0, 0.35)',
        },
      };
    });

    const flowEdges = rawDeps.map((dep) => {
      const sourceId = typeof dep.source === 'object' ? dep.source._id : dep.source;
      const targetId = typeof dep.target === 'object' ? dep.target._id : dep.target;
      const isHighlighted =
        blastIds.has(sourceId) ||
        blastIds.has(targetId) ||
        selectedService?._id === sourceId ||
        selectedService?._id === targetId;

      return {
        id: dep._id,
        source: sourceId,
        target: targetId,
        label: dep.type || '',
        animated: isHighlighted,
        style: {
          stroke: isHighlighted ? '#ef4444' : '#64748b',
          strokeWidth: isHighlighted ? 2.5 : 1.5,
        },
        labelStyle: { fill: '#e2e8f0', fontSize: 10 },
        labelBgStyle: { fill: '#0f172a' },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHighlighted ? '#ef4444' : '#64748b',
        },
      };
    });

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [rawServices, rawDeps, selectedService, blastIds, setNodes, setEdges]);

  const handleNodeClick = useCallback(
    async (_, node) => {
      const srv = rawServices.find((s) => s._id === node.id);
      if (!srv) return;
      setSelectedService(srv);
      setSidebarTab('inspect');

      try {
        const res = await axios.get(`${API_BASE}/services/${srv._id}/blast-radius`);
        const affected = res.data?.affectedServices || res.data?.blastRadius || res.data || [];
        const ids = new Set(
          affected.map((item) => (typeof item === 'string' ? item : item._id || item.id))
        );
        ids.delete(srv._id);
        setBlastIds(ids);
      } catch {
        const visited = new Set();
        const queue = [srv._id];
        while (queue.length > 0) {
          const curr = queue.shift();
          for (const dep of rawDeps) {
            const s = typeof dep.source === 'object' ? dep.source._id : dep.source;
            const t = typeof dep.target === 'object' ? dep.target._id : dep.target;
            if (s === curr && !visited.has(t) && t !== srv._id) {
              visited.add(t);
              queue.push(t);
            }
          }
        }
        setBlastIds(visited);
      }
    },
    [rawServices, rawDeps]
  );

  // Save dragged node position to MongoDB
  const handleNodeDragStop = useCallback(async (_, node) => {
    const newPos = { x: Math.round(node.position.x), y: Math.round(node.position.y) };
    setRawServices((prev) =>
      prev.map((s) => (s._id === node.id ? { ...s, position: newPos } : s))
    );
    try {
      await axios.patch(`${API_BASE}/services/${node.id}`, { position: newPos });
    } catch {
      try {
        await axios.put(`${API_BASE}/services/${node.id}`, { position: newPos });
      } catch (err) {
        console.warn('Could not persist node position:', err?.message);
      }
    }
  }, []);

  const handleAddService = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await axios.post(`${API_BASE}/services`, {
        name: newName.trim(),
        owner: newOwner.trim() || 'Unassigned',
        environment: newEnv,
        tier: newTier,
        position: { x: 250 + Math.round(Math.random() * 200), y: 150 + Math.round(Math.random() * 150) },
      });
      setNewName('');
      setNewOwner('');
      setNewTier('Standard');
      await fetchGraph();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add service.');
    }
  };

  const handleDeleteService = async (id) => {
    try {
      await axios.delete(`${API_BASE}/services/${id}`);
      setSelectedService(null);
      setBlastIds(new Set());
      await fetchGraph();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete service.');
    }
  };

  const handleAddDependency = async (e) => {
    e.preventDefault();
    if (!depSource || !depTarget || depSource === depTarget) return;
    try {
      await axios.post(`${API_BASE}/dependencies`, {
        source: depSource,
        target: depTarget,
        type: depType,
      });
      setDepSource('');
      setDepTarget('');
      await fetchGraph();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add dependency.');
    }
  };

  const clearSelection = () => {
    setSelectedService(null);
    setBlastIds(new Set());
  };

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
        Loading DepMap...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%' }}>
      {/* Main Graph Canvas */}
      <div style={{ flex: 1, position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            top: 14,
            left: 14,
            zIndex: 10,
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid #334155',
            borderRadius: 10,
            padding: '10px 16px',
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 700 }}>DepMap</div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            {rawServices.length} services • {rawDeps.length} dependencies
          </div>
        </div>

        {error && (
          <div
            style={{
              position: 'absolute',
              top: 76,
              left: 14,
              zIndex: 10,
              background: '#7f1d1d',
              color: '#fecaca',
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
            }}
          >
            {error}
          </div>
        )}

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          onNodeDragStop={handleNodeDragStop}
          fitView
        >
          <Background color="#334155" gap={20} />
          <Controls />
          <MiniMap nodeColor="#3b82f6" style={{ background: '#1e293b' }} />
        </ReactFlow>
      </div>

      {/* Right Sidebar */}
      <div
        style={{
          width: 310,
          background: '#1e293b',
          borderLeft: '1px solid #334155',
          padding: 16,
          overflowY: 'auto',
        }}
      >
        {/* Tabs */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
          <button
            onClick={() => setSidebarTab('inspect')}
            style={{
              flex: 1,
              padding: '7px 10px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'inspect' ? '#3b82f6' : '#0f172a',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Inspector
          </button>
          <button
            onClick={() => setSidebarTab('manage')}
            style={{
              flex: 1,
              padding: '7px 10px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'manage' ? '#3b82f6' : '#0f172a',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + Manage Graph
          </button>
        </div>

        {sidebarTab === 'inspect' ? (
          <>
            <h2 style={{ fontSize: 15, marginBottom: 10 }}>Blast Radius Inspector</h2>

            {!selectedService ? (
              <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
                Click any service node on the graph to inspect its metadata and highlight its blast
                radius. Drag nodes to rearrange them.
              </p>
            ) : (
              <div>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{selectedService.name}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                    Owner: <strong style={{ color: '#e2e8f0' }}>{selectedService.owner}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Env: <strong style={{ color: '#e2e8f0' }}>{selectedService.environment}</strong>{' '}
                    • Tier:{' '}
                    <strong style={{ color: tierColors[selectedService.tier] || '#e2e8f0' }}>
                      {selectedService.tier}
                    </strong>
                  </div>
                </div>

                <div
                  style={{
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
                    Impacted Services ({blastIds.size})
                  </div>
                  {blastIds.size === 0 ? (
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      No downstream services impacted.
                    </div>
                  ) : (
                    <ul style={{ listStyle: 'none', display: 'grid', gap: 6 }}>
                      {rawServices
                        .filter((s) => blastIds.has(s._id))
                        .map((s) => (
                          <li
                            key={s._id}
                            style={{
                              fontSize: 13,
                              background: '#450a0a',
                              border: '1px solid #ef4444',
                              borderRadius: 6,
                              padding: '6px 10px',
                            }}
                          >
                            {s.name}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  <button
                    onClick={clearSelection}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: 'none',
                      background: '#3b82f6',
                      color: '#fff',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Clear Selection
                  </button>
                  <button
                    onClick={() => handleDeleteService(selectedService._id)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid #ef4444',
                      background: 'transparent',
                      color: '#fca5a5',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Delete Service
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            {/* Add Service Form */}
            <form onSubmit={handleAddService} style={{ display: 'grid', gap: 8 }}>
              <h3 style={{ fontSize: 14 }}>Add Service</h3>
              <input
                style={inputStyle}
                placeholder="Service name (e.g. Cart API)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <input
                style={inputStyle}
                placeholder="Owner (e.g. Keerthi)"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <select
                  style={inputStyle}
                  value={newEnv}
                  onChange={(e) => setNewEnv(e.target.value)}
                >
                  <option value="Prod">Prod</option>
                  <option value="Staging">Staging</option>
                  <option value="Dev">Dev</option>
                </select>
                <select
                  style={inputStyle}
                  value={newTier}
                  onChange={(e) => setNewTier(e.target.value)}
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Standard">Standard</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <button
                type="submit"
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#10b981',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add Service
              </button>
            </form>

            {/* Add Dependency Form */}
            <form onSubmit={handleAddDependency} style={{ display: 'grid', gap: 8 }}>
              <h3 style={{ fontSize: 14 }}>Add Dependency</h3>
              <select
                style={inputStyle}
                value={depSource}
                onChange={(e) => setDepSource(e.target.value)}
                required
              >
                <option value="">Source service...</option>
                {rawServices.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                style={inputStyle}
                value={depTarget}
                onChange={(e) => setDepTarget(e.target.value)}
                required
              >
                <option value="">Target (downstream) service...</option>
                {rawServices.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                style={inputStyle}
                value={depType}
                onChange={(e) => setDepType(e.target.value)}
              >
                <option value="sync">sync</option>
                <option value="async">async</option>
                <option value="db">db</option>
              </select>
              <button
                type="submit"
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#3b82f6',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Connect Services
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}