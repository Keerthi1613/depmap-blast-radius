
import { useState } from 'react';
import { tierColors, toolBtnStyle } from './shared.js';

function CopyImpact({ list }) {
  const [status, setStatus] = useState('Copy');
  const owners = [...new Set(list.map((i) => i.owner).filter(Boolean))];
  const text = `Owners to notify: ${owners.join(', ')}\n${list.map((i) => i.path.join(' → ')).join('\n')}`;
  const copy = () =>
    navigator.clipboard
      .writeText(text)
      .then(() => setStatus('Copied'), () => setStatus('Failed'))
      .finally(() => setTimeout(() => setStatus('Copy'), 1500));

  return (
    <button type="button" className="copy-btn" onClick={copy} title="Copy owners and paths">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        {status === 'Copied' ? (
          <path d="M4 12l5 5L20 6" />
        ) : (
          <path d="M9 9h11v11H9zM15 9V4H4v11h5" />
        )}
      </svg>
      {status}
    </button>
  );
}

function ImpactList({ list }) {
  return [...list]
    .sort((x, y) => x.path.length - y.path.length)
    .map(({ id, path }) => {
      const hops = path.length - 1;
      return (
        <div className="impact-card" key={id}>
          <span className="hop">{hops} {hops === 1 ? 'hop' : 'hops'}</span>
          <ol className="crumbs">
            {path.map((name, i) => (
              <li key={`${i}-${name}`} className={i === hops ? 'hit' : i > 0 ? 'mid' : undefined}>
                <span>{name}</span>
              </li>
            ))}
          </ol>
        </div>
      );
    });
}

export default function InspectorPanel({ blastIds, clearSelection, getServiceName, handleDeleteDependency, handleDeleteService, impact, isAdmin, rawServices, selectedEdge, selectedService, setEditing, sidebarTab }) {
  return (
    <>
      {/* TAB 1: INSPECTOR */}
        {sidebarTab === 'inspect' && (
          <>
            <h2 style={{ fontSize: 15, marginBottom: 10 }}>Blast Radius Inspector</h2>
            {selectedService && isAdmin && (
              <button style={toolBtnStyle} onClick={() => setEditing(true)}>Edit Service</button>
            )}
            {selectedService && impact?.id === selectedService._id && (
              <section style={{ margin: '10px 0', fontSize: 12 }}>
                <div className="impact-head">
                  <strong>Why is this affected?</strong>
                  {impact.list.length > 0 && <CopyImpact list={impact.list} />}
                </div>
                {impact.local && <p>Paths computed in the browser: the API is running an older build.</p>}
                {impact.list.length === 0 && <p>Nothing depends on this service.</p>}
                <ImpactList list={impact.list} />
              </section>
            )}

            {selectedEdge ? (
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                  Dependency Selected
                </div>
                <div
                  style={{
                    background: 'var(--bg)',
                    border: '1px solid var(--line)',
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
                  <div style={{ color: 'var(--muted)', marginTop: 4 }}>
                    Type: {selectedEdge.type || 'sync'}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {isAdmin && (<button
                    onClick={() => handleDeleteDependency(selectedEdge._id)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--red)',
                      background: isAdmin ? 'var(--panel)' : 'transparent',
                      color: 'var(--red)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAdmin ? 'Delete Dependency' : 'Delete Dependency'}
                  </button>)}
                  <button
                    onClick={clearSelection}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: 'none',
                      background: 'var(--line)',
                      color: 'var(--text)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : !selectedService ? (
              <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                Click any <strong>service node</strong> to inspect its blast radius, or click any{' '}
                <strong>arrow</strong> to inspect or delete a dependency.
              </p>
            ) : (
              <div>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{selectedService.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                    Owner: <strong style={{ color: 'var(--text)' }}>{selectedService.owner}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Env: <strong style={{ color: 'var(--text)' }}>{selectedService.environment}</strong>{' '}
                    • Tier:{' '}
                    <strong style={{ color: tierColors[selectedService.tier] || 'var(--text)' }}>
                      {selectedService.tier}
                    </strong>
                  </div>
                </div>

                <div
                  style={{
                    background: 'var(--bg)',
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 14,
                  }}
                >
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>
                    Impacted Services ({blastIds.size})
                  </div>
                  {blastIds.size === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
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
                              background: 'var(--panel)',
                              border: '1px solid var(--red)',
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
                      background: 'var(--strong)',
                      color: 'var(--on-strong)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Clear Selection
                  </button>
                  {isAdmin && (<button
                    onClick={() => handleDeleteService(selectedService._id)}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--red)',
                      background: 'transparent',
                      color: 'var(--red)',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isAdmin ? 'Delete Service' : 'Delete Service'}
                  </button>)}
                </div>
              </div>
            )}
          </>
        )}
    </>
  );
}


