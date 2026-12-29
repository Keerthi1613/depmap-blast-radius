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

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [rawServices, setRawServices] = useState([]);
  const [rawDeps, setRawDeps] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [blastIds, setBlastIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadGraph() {
      try {
        const [srvRes, depRes] = await Promise.all([
          axios.get(`${API_BASE}/services`),
          axios.get(`${API_BASE}/dependencies`),
        ]);
        setRawServices(srvRes.data || []);
        setRawDeps(depRes.data || []);
      } catch (err) {
        console.error(err);
        setError('Could not load data from http://localhost:5000/api. Is the backend running?');
      } finally {
        setLoading(false);
      }
    }
    loadGraph();
  }, []);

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

      try {
        const res = await axios.get(`${API_BASE}/services/${srv._id}/blast-radius`);
        const affected = res.data?.affectedServices || res.data?.blastRadius || res.data || [];
        const ids = new Set(
          affected.map((item) => (typeof item === 'string' ? item : item._id || item.id))
        );
        ids.delete(srv._id);
        setBlastIds(ids);
      } catch {
        // Fallback: compute downstream blast radius directly from loaded edges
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
          fitView
        >
          <Background color="#334155" gap={20} />
          <Controls />
          <MiniMap nodeColor="#3b82f6" style={{ background: '#1e293b' }} />
        </ReactFlow>
      </div>

      {/* Right Sidebar: Service & Blast Radius Inspector */}
      <div
        style={{
          width: 300,
          background: '#1e293b',
          borderLeft: '1px solid #334155',
          padding: 20,
          overflowY: 'auto',
        }}
      >
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Blast Radius Inspector</h2>

        {!selectedService ? (
          <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
            Click any service node on the graph to inspect its metadata and highlight its blast
            radius.
          </p>
        ) : (
          <div>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{selectedService.name}</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                Owner: <strong style={{ color: '#e2e8f0' }}>{selectedService.owner}</strong>
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>
                Env: <strong style={{ color: '#e2e8f0' }}>{selectedService.environment}</strong> •
                Tier:{' '}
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
          </div>
        )}
      </div>
    </div>
  );
}