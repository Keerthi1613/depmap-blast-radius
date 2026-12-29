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

const API_BASE = 'http://localhost:5000/api';

const tierColors = {
  Critical: '#ef4444',
  High: '#f59e0b',
  Standard: '#3b82f6',
  Low: '#10b981',
};

const inputStyle = {
  width: '100%',
  padding: '7px 9px',
  borderRadius: 6,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#f8fafc',
  fontSize: 12,
};

const toolBtnStyle = {
  padding: '7px 10px',
  borderRadius: 6,
  border: '1px solid #334155',
  background: '#1e293b',
  color: '#f8fafc',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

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

function getRiskLevel(count) {
  if (count >= 4) return { label: 'CRITICAL', color: '#ef4444', bg: '#450a0a' };
  if (count >= 2) return { label: 'HIGH', color: '#f59e0b', bg: '#451a03' };
  if (count === 1) return { label: 'MODERATE', color: '#3b82f6', bg: '#172554' };
  return { label: 'LOW', color: '#10b981', bg: '#052e16' };
}

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [rawServices, setRawServices] = useState([]);
  const [rawDeps, setRawDeps] = useState([]);
  const [selectedService, setSelectedService] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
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

  const isAdmin = Boolean(token);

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
  const [noticeWindow, setNoticeWindow] = useState('');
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
    localStorage.removeItem('depmap_token');
    setToken('');
    if (sidebarTab === 'manage') setSidebarTab('inspect');
    showToast('Switched to Viewer (Read-Only) mode.');
  };

  // Handle expired/invalid token responses automatically
  const handleAuthError = (err, fallbackMsg) => {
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
      const dimmed = hasFilter && !isMatch && !isSelected && !isImpacted;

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
          opacity: dimmed ? 0.25 : 1,
          transition: 'opacity 0.2s ease',
          boxShadow: isImpacted
            ? '0 0 14px rgba(239, 68, 68, 0.5)'
            : '0 4px 12px rgba(0, 0, 0, 0.35)',
        },
      };
    });

    const flowEdges = rawDeps.map((dep) => {
      const sourceId = typeof dep.source === 'object' ? dep.source._id : dep.source;
      const targetId = typeof dep.target === 'object' ? dep.target._id : dep.target;
      const isEdgeSelected = selectedEdge?._id === dep._id;
      const isHighlighted =
        isEdgeSelected ||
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
          stroke: isEdgeSelected ? '#facc15' : isHighlighted ? '#ef4444' : '#64748b',
          strokeWidth: isEdgeSelected ? 3.5 : isHighlighted ? 2.5 : 1.5,
          cursor: 'pointer',
        },
        labelStyle: { fill: '#e2e8f0', fontSize: 10 },
        labelBgStyle: { fill: '#0f172a' },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isEdgeSelected ? '#facc15' : isHighlighted ? '#ef4444' : '#64748b',
        },
      };
    });

    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [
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

      try {
        const res = await axios.get(`${API_BASE}/services/${srv._id}/blast-radius`);
        const affected = res.data?.affectedServices || res.data?.blastRadius || res.data || [];
        const ids = new Set(
          affected.map((item) => (typeof item === 'string' ? item : item._id || item.id))
        );
        ids.delete(srv._id);
        setBlastIds(ids);
      } catch {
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

  const handleCreateNotice = (e) => {
    e.preventDefault();
    if (!noticeServiceId || !noticeTitle.trim()) return;
    const srv = rawServices.find((s) => s._id === noticeServiceId);
    if (!srv) return;
    const impactedSet = computeBlastRadius(srv._id, rawDeps);
    const impactedServices = rawServices.filter((s) => impactedSet.has(s._id));
    const uniqueOwners = [
      ...new Set(impactedServices.map((s) => s.owner).filter((o) => o && o !== 'Unassigned')),
    ];
    const risk = getRiskLevel(impactedServices.length);

    const notice = {
      id: Date.now(),
      serviceName: srv.name,
      title: noticeTitle.trim(),
      window: noticeWindow.trim() || 'TBD',
      risk,
      impactedNames: impactedServices.map((s) => s.name),
      ownersToNotify: uniqueOwners,
      createdAt: new Date().toLocaleTimeString(),
    };
    setNotices((prev) => [notice, ...prev]);
    setNoticeTitle('');
    setNoticeWindow('');
    showToast('Change notice generated!');
  };

  const copyAlertText = (notice) => {
    const text = [
      `[${notice.risk.label} RISK] Change Notice: ${notice.title}`,
      `Target Service: ${notice.serviceName}`,
      `Window: ${notice.window}`,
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
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid #334155',
            borderRadius: 10,
            padding: '10px 14px',
            minWidth: 210,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 700 }}>DepMap</div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>
            {rawServices.length} services • {rawDeps.length} dependencies
          </div>
          {spofStats && spofStats.impact > 0 && (
            <div
              style={{
                marginTop: 8,
                paddingTop: 8,
                borderTop: '1px solid #334155',
                fontSize: 11,
                color: '#fca5a5',
              }}
            >
              <strong>SPOF:</strong> {spofStats.service.name} ({spofStats.impact} downstream)
            </div>
          )}
        </div>

        {/* Top-Right Search, Filters, Auth Badge & Toolbar */}
        <div
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            zIndex: 10,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 6,
            background: 'rgba(15, 23, 42, 0.92)',
            border: '1px solid #334155',
            borderRadius: 10,
            padding: '8px 10px',
            maxWidth: 740,
          }}
        >
          <input
            list="depmap-search-suggestions"
            style={{ ...inputStyle, width: 145 }}
            placeholder="Search service..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <datalist id="depmap-search-suggestions">
            {rawServices.map((s) => (
              <option key={s._id} value={s.name} />
            ))}
          </datalist>

          <select
            style={{ ...inputStyle, width: 105 }}
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="All">All Owners</option>
            {uniqueOwners.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>

          <select
            style={{ ...inputStyle, width: 95 }}
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
          >
            <option value="All">All Tiers</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Standard">Standard</option>
            <option value="Low">Low</option>
          </select>

          {hasFilter && (
            <button
              onClick={resetFilters}
              style={{ ...toolBtnStyle, borderColor: '#ef4444', color: '#fca5a5' }}
            >
              Reset
            </button>
          )}

          <button onClick={handleAutoLayout} style={toolBtnStyle} title="Organize left to right">
            Auto-Layout
          </button>

          {prevPositions && (
            <button
              onClick={handleUndoLayout}
              style={{ ...toolBtnStyle, borderColor: '#f59e0b', color: '#fde68a' }}
              title="Restore positions from before Auto-Layout"
            >
              Undo Layout
            </button>
          )}

          <button onClick={handleExportJSON} style={toolBtnStyle} title="Download topology JSON">
            Export JSON
          </button>

          {/* Role Badge + Login/Logout */}
          {isAdmin ? (
            <button
              onClick={handleLogout}
              style={{
                ...toolBtnStyle,
                background: '#064e3b',
                borderColor: '#10b981',
                color: '#a7f3d0',
              }}
              title="Switch back to Viewer mode"
            >
              Admin • Logout
            </button>
          ) : (
            <button
              onClick={() => requireAdminAction('Log in as Admin to add, edit, or delete services.')}
              style={{
                ...toolBtnStyle,
                background: '#1e3a8a',
                borderColor: '#3b82f6',
                color: '#bfdbfe',
              }}
            >
              Viewer • Admin Login
            </button>
          )}
        </div>

        {/* Error Banner */}
        {error && (
          <div
            style={{
              position: 'absolute',
              top: 104,
              left: 14,
              zIndex: 10,
              background: '#7f1d1d',
              color: '#fecaca',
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
              background: '#059669',
              color: '#fff',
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
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          onEdgeClick={handleEdgeClick}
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
          width: 330,
          background: '#1e293b',
          borderLeft: '1px solid #334155',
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
              background: sidebarTab === 'manage' ? '#3b82f6' : '#0f172a',
              color: isAdmin ? '#fff' : '#94a3b8',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {isAdmin ? '+ Manage' : '🔒 Manage'}
          </button>

          <button
            onClick={() => setSidebarTab('notices')}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 6,
              border: 'none',
              background: sidebarTab === 'notices' ? '#3b82f6' : '#0f172a',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Notices
          </button>
        </div>

        {/* TAB 1: INSPECTOR */}
        {sidebarTab === 'inspect' && (
          <>
            <h2 style={{ fontSize: 15, marginBottom: 10 }}>Blast Radius Inspector</h2>

            {selectedEdge ? (
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                  Dependency Selected
                </div>
                <div
                  style={{
                    background: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: 12,
                    fontSize: 12,
                    marginBottom: 12,
                  }}
                >
                  <div>
                    <strong>{getServiceName(selectedEdge.source)}</strong> →{' '}
                    <strong>{getServiceName(selectedEdge.target)}</strong>
                  </div>
                  <div style={{ color: '#94a3b8', marginTop: 4 }}>
                    Type: {selectedEdge.type || 'sync'}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  <button
                    onClick={() => handleDeleteDependency(selectedEdge._id)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid #ef4444',
                      background: isAdmin ? '#450a0a' : 'transparent',
                      color: '#fca5a5',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAdmin ? 'Delete Dependency' : '🔒 Delete Dependency'}
                  </button>
                  <button
                    onClick={clearSelection}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: 'none',
                      background: '#334155',
                      color: '#fff',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : !selectedService ? (
              <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5 }}>
                Click any <strong>service node</strong> to inspect its blast radius, or click any{' '}
                <strong>arrow</strong> to inspect or delete a dependency.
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
                    {isAdmin ? 'Delete Service' : '🔒 Delete Service'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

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
                  background: '#10b981',
                  color: '#fff',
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

        {/* TAB 3: CHANGE NOTICES */}
        {sidebarTab === 'notices' && (
          <div style={{ display: 'grid', gap: 16 }}>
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
                placeholder="Window (e.g. Fri 11:00 PM IST)"
                value={noticeWindow}
                onChange={(e) => setNoticeWindow(e.target.value)}
              />
              <button
                type="submit"
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#f59e0b',
                  color: '#0f172a',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Generate Alert
              </button>
            </form>

            {notices.length > 0 && (
              <div style={{ display: 'grid', gap: 10 }}>
                {notices.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      background: '#0f172a',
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
                      <span style={{ color: '#64748b', fontSize: 11 }}>{n.createdAt}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div>
                    <div style={{ color: '#94a3b8', marginTop: 2 }}>
                      {n.serviceName} • {n.window}
                    </div>
                    <div style={{ marginTop: 6, color: '#cbd5e1' }}>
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
                        background: '#334155',
                        color: '#fff',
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

      {/* Admin Login Modal */}
      {showLoginModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.78)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 100,
          }}
          onClick={() => setShowLoginModal(false)}
        >
          <form
            onSubmit={handleLogin}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 340,
              background: '#1e293b',
              border: '1px solid #334155',
              borderRadius: 12,
              padding: 20,
              display: 'grid',
              gap: 12,
              boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
            }}
          >
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: '#f8fafc' }}>
                🔒 Admin Login
              </h2>
              <p style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                {loginReason || 'Enter Admin credentials to modify the dependency graph.'}
              </p>
            </div>

            {loginError && (
              <div
                style={{
                  background: '#7f1d1d',
                  color: '#fecaca',
                  padding: '7px 10px',
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                {loginError}
              </div>
            )}

            <input
              type="email"
              style={inputStyle}
              placeholder="Admin email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              required
              autoFocus
            />
            <input
              type="password"
              style={inputStyle}
              placeholder="Admin password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              required
            />

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="submit"
                disabled={loggingIn}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#3b82f6',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {loggingIn ? 'Signing in...' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => setShowLoginModal(false)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid #334155',
                  background: 'transparent',
                  color: '#cbd5e1',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}