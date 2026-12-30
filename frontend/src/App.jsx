import { formatShort, formatLong, nextHour, plusOneHour, tonight8, tomorrow9 } from './dates.js';
import DepMapLogo from './DepMapLogo.jsx';
import { useEffect, useState, useCallback, useMemo } from 'react';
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

import { tierColors, inputStyle, getRiskLevel , localImpact, toolBtnStyle } from './shared.js';
import Toolbar from './Toolbar.jsx';
import InspectorPanel from './InspectorPanel.jsx';
import ServiceModal from './ServiceModal.jsx';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Pure helper: BFS downstream blast radius from a service id
function computeBlastRadius(startId, deps) {
  const visited = new Set();
  const queue = [startId];
  while (queue.length > 0) {
    const curr = queue.shift();
    for (const dep of deps) {
      const s = typeof dep.source === 'object' ? dep.source._id : dep.source;
      const t = typeof dep.target === 'object' ? dep.target._id : dep.target;
      if (s === curr && !visited.has(t) && t !== startId) {
        visited.add(t);
        queue.push(t);
      }
    }
  }
  return visited;
}

// Pure helper: DFS check if adding source -> target creates a cycle
function wouldCreateCycle(sourceId, targetId, deps) {
  if (sourceId === targetId) return true;
  const visited = new Set();
  const stack = [targetId];
  while (stack.length > 0) {
    const curr = stack.pop();
    if (curr === sourceId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const dep of deps) {
      const s = typeof dep.source === 'object' ? dep.source._id : dep.source;
      const t = typeof dep.target === 'object' ? dep.target._id : dep.target;
      if (s === curr && !visited.has(t)) stack.push(t);
    }
  }
  return false;
}

// Pure helper: arrange nodes into left-to-right columns by dependency depth
function computeAutoLayout(services, deps) {
  const inDegree = new Map();
  const adj = new Map();
  for (const s of services) {
    inDegree.set(s._id, 0);
    adj.set(s._id, []);
  }
  for (const d of deps) {
    const src = typeof d.source === 'object' ? d.source._id : d.source;
    const tgt = typeof d.target === 'object' ? d.target._id : d.target;
    if (adj.has(src) && inDegree.has(tgt)) {
      adj.get(src).push(tgt);
      inDegree.set(tgt, inDegree.get(tgt) + 1);
    }
  }

  const level = new Map();
  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      level.set(id, 0);
      queue.push(id);
    }
  }
  while (queue.length > 0) {
    const u = queue.shift();
    for (const v of adj.get(u) || []) {
      const nextLvl = (level.get(u) ?? 0) + 1;
      if (!level.has(v) || nextLvl > level.get(v)) {
        level.set(v, nextLvl);
      }
      inDegree.set(v, inDegree.get(v) - 1);
      if (inDegree.get(v) === 0) queue.push(v);
    }
  }

  const columns = new Map();
  for (const s of services) {
    const col = level.get(s._id) ?? 0;
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(s._id);
  }

  const positions = new Map();
  for (const [col, ids] of columns.entries()) {
    ids.forEach((id, rowIdx) => {
      positions.set(id, {
        x: 120 + col * 260,
        y: 120 + rowIdx * 130,
      });
    });
  }
  return positions;
}

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [rawServices, setRawServices] = useState([]);
  const [rawDeps, setRawDeps] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [hidden, setHidden] = useState([]);
  const [impact, setImpact] = useState(null);
  const [editing, setEditing] = useState(false);
  const [blastIds, setBlastIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [sidebarTab, setSidebarTab] = useState('inspect'); // 'inspect' | 'manage' | 'notices'

  // Auth (RBAC) state
  const [token, setToken] = useState(() => localStorage.getItem('depmap_token') || '');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginReason, setLoginReason] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const isAdmin = localStorage.getItem('depmap_role') === 'admin' && Boolean(token);

  // Search, Filter & Undo Layout state
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('All');
  const [ownerFilter, setOwnerFilter] = useState('All');
  const [prevPositions, setPrevPositions] = useState(null);

  // Add Service form state
  const [newName, setNewName] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newEnv, setNewEnv] = useState('Prod');
  const [newTier, setNewTier] = useState('Standard');

  // Add Dependency form state
  const [depSource, setDepSource] = useState('');
  const [depTarget, setDepTarget] = useState('');
  const [depType, setDepType] = useState('sync');

  // Change Notices state
  const [noticeServiceId, setNoticeServiceId] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeWindow, setNoticeWindow] = useState(nextHour);
  const [notices, setNotices] = useState([]);
  const [copiedId, setCopiedId] = useState(null);

  const showToast = (msg) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(''), 3000);
  };

  // Auth header helper for protected API calls
  const authHeaders = useCallback(
    () => (token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    [token]
  );

  // Prompt Admin Login modal with a friendly reason message
  const requireAdminAction = (reason) => {
    if (isAdmin) return true;
    setLoginReason(reason);
    setLoginError('');
    setShowLoginModal(true);
    return false;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, {
        email: loginEmail.trim(),
        password: loginPassword,
      });
      const jwt = res.data.token;
      localStorage.setItem('depmap_token', jwt);
      localStorage.setItem('depmap_role', 'admin');
      setToken(jwt);
      setShowLoginModal(false);
      setLoginPassword('');
      setLoginReason('');
      showToast('Logged in as Admin! Edit controls unlocked.');
    } catch (err) {
      setLoginError(err.response?.data?.message || 'Invalid email or password.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    window.location.reload();
    setToken('');
    if (sidebarTab === 'manage') setSidebarTab('inspect');
    showToast('Switched to Viewer (Read-Only) mode.');
  };

  // Handle expired/invalid token responses automatically
  const handleAuthError = (err, fallbackMsg) => {
    if (err.response?.status === 403) {
      showToast('403: your role cannot make this change.');
      return;
    }
    if (err.response?.status === 401) {
      localStorage.removeItem('depmap_token');
      setToken('');
      setLoginReason('Your Admin session expired. Please log in again to continue.');
      setShowLoginModal(true);
      return;
    }
    setError(err.response?.data?.message || fallbackMsg);
  };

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

  // Unique owners for dropdown filter (auto-updates when services change)
  const uniqueOwners = useMemo(
    () => [...new Set(rawServices.map((s) => s.owner).filter(Boolean))].sort(),
    [rawServices]
  );

  // Compute Single Point of Failure (SPOF)
  const spofStats = useMemo(() => {
    if (rawServices.length === 0) return null;
    let worst = null;
    let maxImpact = -1;
    for (const srv of rawServices) {
      const impact = computeBlastRadius(srv._id, rawDeps).size;
      if (impact > maxImpact) {
        maxImpact = impact;
        worst = srv;
      }
    }
    return worst ? { service: worst, impact: maxImpact } : null;
  }, [rawServices, rawDeps]);

  const hasFilter =
    searchQuery.trim() !== '' || tierFilter !== 'All' || ownerFilter !== 'All';

  const matchingIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return new Set(
      rawServices
        .filter((s) => {
          const matchesTier = tierFilter === 'All' || s.tier === tierFilter;
          const matchesOwner = ownerFilter === 'All' || s.owner === ownerFilter;
          const matchesQuery =
            !q ||
            s.name.toLowerCase().includes(q) ||
            (s.owner || '').toLowerCase().includes(q);
          return matchesTier && matchesOwner && matchesQuery;
        })
        .map((s) => s._id)
    );
  }, [rawServices, searchQuery, tierFilter, ownerFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setTierFilter('All');
    setOwnerFilter('All');
  };

  // Build React Flow nodes & edges
  useEffect(() => {
    const flowNodes = rawServices.map((srv, idx) => {
      const isSelected = selectedService?._id === srv._id;
      const isImpacted = blastIds.has(srv._id);
      const isMatch = matchingIds.has(srv._id);
      const dimmed = !isSelected && !isImpacted && (selectedService ? true : hasFilter && !isMatch);

      const borderColor = isSelected
        ? 'var(--amber)'
        : isImpacted
        ? 'var(--red)'
        : tierColors[srv.tier] || 'var(--muted)';

      return {
        id: srv._id,
        position: srv.position || { x: 150 + (idx % 3) * 240, y: 120 + Math.floor(idx / 3) * 160 },
        data: {
          label: (
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{srv.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text)', marginTop: 2 }}>
                {srv.tier} • {srv.owner || 'Unassigned'}
              </div>
              {isImpacted && !isSelected && (
                <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 4, fontWeight: 600 }}>
                  IMPACTED
                </div>
              )}
            </div>
          ),
        },
        style: {
          background: isSelected ? 'var(--panel)' : isImpacted ? 'var(--panel)' : 'var(--panel)',
          color: 'var(--text)',
          border: `1px solid ${isSelected || isImpacted ? borderColor : 'var(--line)'}`,
          borderLeft: `3px solid ${tierColors[srv.tier] || 'var(--muted)'}`,
          borderRadius: 10,
          padding: 10,
          minWidth: 165,
          opacity: dimmed ? 0.25 : 1,
          transition: 'opacity 0.2s ease',
                  },
      };
    });

    const flowEdges = rawDeps.map((dep) => {
      const sourceId = typeof dep.source === 'object' ? dep.source._id : dep.source;
      const targetId = typeof dep.target === 'object' ? dep.target._id : dep.target;
      const isEdgeSelected = selectedEdge?._id === dep._id;
      const inFocus = (id) => id === selectedService?._id || blastIds.has(id);
      const isHighlighted =
        isEdgeSelected ||
        Boolean(selectedService && inFocus(sourceId) && inFocus(targetId));

      return {
        id: dep._id,
        source: sourceId,
        target: targetId,
        label: dep.type || '',
        hidden: hidden.includes(dep.type || 'sync'),
        animated: false,
        style: {
          stroke: isEdgeSelected ? 'var(--amber)' : isHighlighted ? 'var(--red)' : 'var(--muted)',
          strokeWidth: isEdgeSelected ? 3.5 : isHighlighted ? 2.5 : 1.5,
          strokeDasharray: dep.type === 'async' ? '6 4' : undefined,
          opacity: selectedService && !isHighlighted ? 0.15 : dep.type === 'db' && !isHighlighted ? 0.5 : 1,
          cursor: 'pointer',
        },
        labelStyle: { fill: 'var(--text)', fontSize: 10 },
        labelBgStyle: { fill: 'var(--bg)' },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isEdgeSelected ? 'var(--amber)' : isHighlighted ? 'var(--red)' : 'var(--muted)',
        },
      };
    });

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [
    hidden,
    rawServices,
    rawDeps,
    selectedService,
    selectedEdge,
    blastIds,
    matchingIds,
    hasFilter,
    setNodes,
    setEdges,
  ]);

  const handleNodeClick = useCallback(
    async (_, node) => {
      const srv = rawServices.find((s) => s._id === node.id);
      if (!srv) return;
      setSelectedEdge(null);
      setSelectedService(srv);
      setSidebarTab('inspect');
      setImpact(null);

      try {
        const res = await axios.get(`${API_BASE}/services/${srv._id}/blast-radius`);
        const affected = res.data?.affectedServices || res.data?.blastRadius || res.data || [];
        const ids = new Set(
          affected.map((item) => (typeof item === 'string' ? item : item._id || item.id))
        );
        ids.delete(srv._id);
        const fromApi = res.data.impactedServices;
        setImpact({
          id: srv._id,
          list: fromApi ?? localImpact(srv._id, rawServices, rawDeps),
          local: !fromApi,
        });
        setBlastIds(ids);
      } catch (err) {
        handleAuthError(err, 'Could not load impact paths.');
        setBlastIds(computeBlastRadius(srv._id, rawDeps));
      }
    },
    [rawServices, rawDeps]
  );

  const handleEdgeClick = useCallback(
    (_, edge) => {
      const dep = rawDeps.find((d) => d._id === edge.id);
      if (!dep) return;
      setSelectedService(null);
      setBlastIds(new Set());
      setSelectedEdge(dep);
      setSidebarTab('inspect');
    },
    [rawDeps]
  );

  const handleNodeDragStop = useCallback(
    async (_, node) => {
      const newPos = { x: Math.round(node.position.x), y: Math.round(node.position.y) };
      setRawServices((prev) =>
        prev.map((s) => (s._id === node.id ? { ...s, position: newPos } : s))
      );
      if (!isAdmin) return; // Viewers can rearrange locally, only Admins persist to DB
      try {
        await axios.patch(`${API_BASE}/services/${node.id}`, { position: newPos }, authHeaders());
      } catch (err) {
        handleAuthError(err, 'Could not save node position.');
      }
    },
    [isAdmin, authHeaders]
  );

  const handleAutoLayout = async () => {
    const backup = new Map(rawServices.map((s) => [s._id, s.position]));
    setPrevPositions(backup);

    const positions = computeAutoLayout(rawServices, rawDeps);
    setRawServices((prev) =>
      prev.map((s) => ({ ...s, position: positions.get(s._id) || s.position }))
    );

    if (!isAdmin) {
      showToast('Auto-layout preview applied (Admin login required to save).');
      return;
    }

    showToast('Auto-layout applied! Click Undo Layout to revert.');
    await Promise.allSettled(
      rawServices.map((s) => {
        const pos = positions.get(s._id);
        if (!pos) return Promise.resolve();
        return axios.patch(`${API_BASE}/services/${s._id}`, { position: pos }, authHeaders());
      })
    );
  };

  const handleUndoLayout = async () => {
    if (!prevPositions) return;
    setRawServices((prev) =>
      prev.map((s) => ({ ...s, position: prevPositions.get(s._id) || s.position }))
    );
    if (isAdmin) {
      await Promise.allSettled(
        rawServices.map((s) => {
          const pos = prevPositions.get(s._id);
          if (!pos) return Promise.resolve();
          return axios.patch(`${API_BASE}/services/${s._id}`, { position: pos }, authHeaders());
        })
      );
    }
    setPrevPositions(null);
    showToast('Previous layout restored!');
  };

  const handleExportJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      services: rawServices,
      dependencies: rawDeps,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `depmap-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Snapshot exported as JSON.');
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    if (!requireAdminAction('Admin login required to add a new service.')) return;
    if (!newName.trim()) return;
    try {
      await axios.post(
        `${API_BASE}/services`,
        {
          name: newName.trim(),
          owner: newOwner.trim() || 'Unassigned',
          environment: newEnv,
          tier: newTier,
          position: {
            x: 220 + Math.round(Math.random() * 240),
            y: 150 + Math.round(Math.random() * 160),
          },
        },
        authHeaders()
      );
      setNewName('');
      setNewOwner('');
      setNewTier('Standard');
      setError('');
      showToast('Service added.');
      await fetchGraph();
    } catch (err) {
      handleAuthError(err, 'Failed to add service.');
    }
  };

  const handleDeleteService = async (id) => {
    if (!requireAdminAction('Admin login required to delete a service.')) return;
    try {
      await axios.delete(`${API_BASE}/services/${id}`, authHeaders());
      setSelectedService(null);
      setBlastIds(new Set());
      showToast('Service deleted.');
      await fetchGraph();
    } catch (err) {
      handleAuthError(err, 'Failed to delete service.');
    }
  };

  const handleAddDependency = async (e) => {
    e.preventDefault();
    if (!requireAdminAction('Admin login required to add a dependency.')) return;
    if (!depSource || !depTarget) return;
    if (wouldCreateCycle(depSource, depTarget, rawDeps)) {
      setError('Blocked: adding this dependency would create a circular dependency loop (cycle).');
      return;
    }
    try {
      await axios.post(
        `${API_BASE}/dependencies`,
        {
          source: depSource,
          target: depTarget,
          type: depType,
        },
        authHeaders()
      );
      setDepSource('');
      setDepTarget('');
      setError('');
      showToast('Dependency connected.');
      await fetchGraph();
    } catch (err) {
      handleAuthError(err, 'Failed to add dependency.');
    }
  };

  const handleDeleteDependency = async (id) => {
    if (!requireAdminAction('Admin login required to delete a dependency.')) return;
    try {
      await axios.delete(`${API_BASE}/dependencies/${id}`, authHeaders());
      setSelectedEdge(null);
      showToast('Dependency deleted.');
      await fetchGraph();
    } catch (err) {
      handleAuthError(err, 'Failed to delete dependency.');
    }
  };

  const toNotice = (n) => ({
    id: n._id,
    serviceName: n.sourceServiceName,
    title: n.summary,
    window: n.plannedFor ? formatShort(n.plannedFor) : 'TBD',
    windowLong: n.plannedFor ? formatLong(n.plannedFor) : 'TBD',
    risk: getRiskLevel(n.impactedServices.length),
    impactedNames: n.impactedServices.map((s) => s.name),
    ownersToNotify: n.ownersToNotify,
    createdAt: formatShort(n.createdAt),
  });

  useEffect(() => {
    axios
      .get(`${API_BASE}/notices`)
      .then((res) => setNotices(res.data.map(toNotice)))
      .catch(() => setError('Could not load change notices.'));
  }, []);

  const handleCreateNotice = async (e) => {
    e.preventDefault();
    if (!noticeServiceId || !noticeTitle.trim()) return;
    try {
      const res = await axios.post(`${API_BASE}/notices`, {
        sourceServiceId: noticeServiceId,
        summary: noticeTitle.trim(),
        plannedFor: noticeWindow ? new Date(noticeWindow).toISOString() : null,
      });
      setNotices((prev) => [toNotice(res.data), ...prev]);
      setNoticeTitle('');
      setNoticeWindow(nextHour());
      showToast('Change notice saved.');
    } catch (err) {
      handleAuthError(err, 'Failed to save notice.');
    }
  };

  const copyAlertText = (notice) => {
    const text = [
      `[${notice.risk.label} RISK] Change Notice: ${notice.title}`,
      `Target Service: ${notice.serviceName}`,
      `Window: ${notice.windowLong}`,
      `Blast Radius (${notice.impactedNames.length}): ${
        notice.impactedNames.length ? notice.impactedNames.join(', ') : 'None'
      }`,
      `Owners to Notify: ${
        notice.ownersToNotify.length ? notice.ownersToNotify.join(', ') : 'None'
      }`,
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopiedId(notice.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearSelection = () => {
    setSelectedService(null);
    setSelectedEdge(null);
    setBlastIds(new Set());
  };

  const getServiceName = (ref) => {
    const id = typeof ref === 'object' ? ref._id : ref;
    return rawServices.find((s) => s._id === id)?.name || id;
  };

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
        Loading DepMap...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', position: 'relative' }}>
      {/* Main Graph Canvas */}
      <div style={{ flex: 1, position: 'relative' }}>
        {/* Top-Left Title + SPOF KPI */}
        <div
          style={{
            position: 'absolute',
            top: 14,
            left: 14,
            zIndex: 10,
            background: 'var(--panel)',
            border: '1px solid var(--line)',
            borderRadius: 10,
            padding: '10px 14px',
            minWidth: 210,
          }}
        >
          <DepMapLogo />
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {rawServices.length} services • {rawDeps.length} dependencies
          </div>
          {spofStats && spofStats.impact > 0 && (
            <div
              style={{
                marginTop: 8,
                paddingTop: 8,
                borderTop: '1px solid var(--line)',
                fontSize: 11,
                color: 'var(--red)',
              }}
            >
              <strong>Highest-impact service:</strong> {spofStats.service.name} ({spofStats.impact} downstream)
            </div>
          )}
        </div>

        <Toolbar {...{ handleAutoLayout, handleExportJSON, handleLogout, handleUndoLayout, hasFilter, isAdmin, ownerFilter, prevPositions, rawServices, resetFilters, searchQuery, setOwnerFilter, setSearchQuery, setTierFilter, tierFilter, uniqueOwners }} />
        {/* Error Banner */}
        {error && (
          <div
            style={{
              position: 'absolute',
              top: 104,
              left: 14,
              zIndex: 10,
              background: 'var(--red)',
              color: 'var(--red)',
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
              maxWidth: 340,
            }}
          >
            {error}
          </div>
        )}

        {/* Toast Notification */}
        {noticeMsg && (
          <div
            style={{
              position: 'absolute',
              bottom: 18,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10,
              background: 'var(--strong)',
              color: 'var(--on-strong)',
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {noticeMsg}
          </div>
        )}

        <ReactFlow
          nodesDraggable={isAdmin}
          nodesConnectable={isAdmin}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          onEdgeClick={handleEdgeClick}
          onNodeDragStop={handleNodeDragStop}
          fitView
        >
          <Background color="var(--grid)" gap={20} />
          <Controls />
          <MiniMap nodeColor="var(--muted)" style={{ background: 'var(--panel)' }} />
        </ReactFlow>
        <div className="legend">
          {[['sync', 'solid'], ['async', 'dashed'], ['db', 'muted']].map(([type, look]) => (
            <button
              key={type}
              aria-pressed={!hidden.includes(type)}
              onClick={() => setHidden((h) => (h.includes(type) ? h.filter((t) => t !== type) : [...h, type]))}
            >
              {type} · {look}
            </button>
          ))}
          <span>Arrow: a change flows this way</span>
        </div>
      </div>

      {/* Right Sidebar */}
      <div
        style={{
          width: 330,
          background: 'var(--panel)',
          borderLeft: '1px solid var(--line)',
          padding: 16,
          overflowY: 'auto',
        }}
      >
        {/* Tabs */}
        <div style={{ display: 'flex', gap: 5, marginBottom: 16 }}>
          <button
            onClick={() => setSidebarTab('inspect')}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'inspect' ? 'var(--strong)' : 'var(--bg)',
              color: sidebarTab === 'inspect' ? 'var(--on-strong)' : 'var(--text)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Inspector
          </button>

          {isAdmin && (<button
            onClick={() => {
              if (!requireAdminAction('Admin login required to manage services and dependencies.')) {
                return;
              }
              setSidebarTab('manage');
            }}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'manage' ? 'var(--strong)' : 'var(--bg)',
              color: sidebarTab === 'manage' ? 'var(--on-strong)' : 'var(--text)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isAdmin ? '+ Manage' : 'Manage'}
          </button>)}

          <button
            onClick={() => setSidebarTab('notices')}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'notices' ? 'var(--strong)' : 'var(--bg)',
              color: sidebarTab === 'notices' ? 'var(--on-strong)' : 'var(--text)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Notices
          </button>
        </div>

        <InspectorPanel {...{ blastIds, clearSelection, getServiceName, handleDeleteDependency, handleDeleteService, impact, isAdmin, rawServices, selectedEdge, selectedService, setEditing, sidebarTab }} />
        {/* TAB 2: MANAGE GRAPH (ADMIN) */}
        {sidebarTab === 'manage' && isAdmin && (
          <div style={{ display: 'grid', gap: 18 }}>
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
                  background: 'var(--strong)',
                  color: 'var(--on-strong)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add Service
              </button>
            </form>

            <form onSubmit={handleAddDependency} style={{ display: 'grid', gap: 8 }}>
              <h3 style={{ fontSize: 14 }}>Add Dependency (Cycle-Safe)</h3>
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
                  background: 'var(--strong)',
                  color: 'var(--on-strong)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Connect Services
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: CHANGE NOTICES */}
        {sidebarTab === 'notices' && (
          <div style={{ display: 'grid', gap: 16 }}>
            {isAdmin && (
            <form onSubmit={handleCreateNotice} style={{ display: 'grid', gap: 8 }}>
              <h3 style={{ fontSize: 14 }}>Generate Change Notice</h3>
              <select
                style={inputStyle}
                value={noticeServiceId}
                onChange={(e) => setNoticeServiceId(e.target.value)}
                required
              >
                <option value="">Select target service...</option>
                {rawServices.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                style={inputStyle}
                placeholder="Planned change (e.g. Schema v2 migration)"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                required
              />
              <input
                style={inputStyle}
                type="datetime-local"
                aria-label="Planned for"
                value={noticeWindow}
                onChange={(e) => setNoticeWindow(e.target.value || nextHour())}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" style={toolBtnStyle} onClick={() => setNoticeWindow(plusOneHour(noticeWindow))}>+1 hour</button>
                <button type="button" style={toolBtnStyle} onClick={() => setNoticeWindow(tonight8())}>Tonight 8 PM</button>
                <button type="button" style={toolBtnStyle} onClick={() => setNoticeWindow(tomorrow9())}>Tomorrow 9 AM</button>
              </div>
              <button
                type="submit"
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: 'var(--amber)',
                  color: 'var(--bg)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Generate Alert
              </button>
            </form>
            )}

            {notices.length > 0 && (
              <div style={{ display: 'grid', gap: 10 }}>
                {notices.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      background: 'var(--bg)',
                      border: `1px solid ${n.risk.color}`,
                      borderRadius: 8,
                      padding: 10,
                      fontSize: 12,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: n.risk.color }}>
                        {n.risk.label} RISK
                      </span>
                      <span style={{ color: 'var(--muted)', fontSize: 11 }}>{n.createdAt}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div>
                    <div style={{ color: 'var(--muted)', marginTop: 2 }}>
                      {n.serviceName} • {n.window}
                    </div>
                    <div style={{ marginTop: 6, color: 'var(--text)' }}>
                      <strong>Owners to notify:</strong>{' '}
                      {n.ownersToNotify.length ? n.ownersToNotify.join(', ') : 'None'}
                    </div>
                    <button
                      onClick={() => copyAlertText(n)}
                      style={{
                        marginTop: 8,
                        width: '100%',
                        padding: '6px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'var(--line)',
                        color: 'var(--text)',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {copiedId === n.id ? 'Copied!' : 'Copy Alert for Slack / Email'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {editing && selectedService && (
        <ServiceModal
          service={selectedService}
          onClose={() => setEditing(false)}
          onSave={async (changes) => {
            try {
              const res = await axios.patch(`${API_BASE}/services/${selectedService._id}`, changes);
              setSelectedService(res.data);
              setEditing(false);
              showToast('Service updated.');
              await fetchGraph();
            } catch (err) {
              setEditing(false);
              handleAuthError(err, 'Failed to update service.');
            }
          }}
        />
      )}
    </div>
  );
}