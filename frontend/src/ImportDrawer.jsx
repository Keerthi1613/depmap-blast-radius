import { useState } from 'react';
import axios from 'axios';
import { parseManifest } from './parseManifest.js';

export default function ImportDrawer({ api, services, onClose, onDone }) {
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const preview = (source) => {
    try {
      const d = parseManifest(source);
      setDraft(d.nodes.length ? d : null);
      setStatus(d.nodes.length ? '' : 'No services found.');
    } catch { setDraft(null); setStatus('Could not parse that manifest.'); }
  };

  // Plain fetch on purpose: the axios interceptor would send our token to GitHub.
  const loadRepo = async () => {
    const m = url.match(/github\.com\/([\w.-]+)\/([\w.-]+?)(\.git)?\/?$/);
    if (!m) return setStatus('Enter a public GitHub repo URL.');
    for (const file of ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml']) {
      const res = await fetch(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/${file}`).catch(() => null);
      if (res?.ok) { const t = await res.text(); setText(t); return preview(t); }
    }
    setStatus('No compose file found at the repo root.');
  };

  const save = async () => {
    setBusy(true);
    const ids = new Map(services.map((s) => [s.name, s._id]));
    let added = 0, failed = 0;
    for (const [i, n] of draft.nodes.entries()) {
      if (ids.has(n.name)) continue;
      try {
        const { data } = await axios.post(`${api}/services`, {
          name: n.name, owner: n.owner || 'Unassigned', environment: n.environment || 'Prod',
          tier: n.tier || 'Standard', position: { x: (i % 4) * 240, y: 420 + Math.floor(i / 4) * 130 },
        });
        ids.set(n.name, data._id); added += 1;
      } catch { failed += 1; }
    }
    for (const e of draft.edges) {
      try {
        await axios.post(`${api}/dependencies`, { source: ids.get(e.source), target: ids.get(e.target), type: e.type || 'sync' });
      } catch { failed += 1; }
    }
    await onDone(`Imported ${added} new services. ${failed} items skipped (duplicate, cycle or invalid).`);
    onClose();
  };

  const rename = (i, owner) => setDraft({ ...draft, nodes: draft.nodes.map((n, j) => (j === i ? { ...n, owner } : n)) });
  const drop = (name) => setDraft({ nodes: draft.nodes.filter((n) => n.name !== name), edges: draft.edges.filter((e) => e.source !== name && e.target !== name) });

  return (
    <div className="overlay end" onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}>
      <aside className="drawer" role="dialog" aria-label="Git import">
        <h3>Git import (preview)</h3>
        <input autoFocus placeholder="https://github.com/owner/repo" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button onClick={loadRepo}>Load compose file</button>
        <input type="file" accept=".yml,.yaml,.json" onChange={async (e) => { const f = e.target.files[0]; if (f) { const t = await f.text(); setText(t); preview(t); } }} />
        <textarea rows="7" placeholder="Or paste docker-compose.yml / service JSON" value={text} onChange={(e) => setText(e.target.value)} />
        <button onClick={() => preview(text)}>Preview</button>
        {status && <p role="status">{status}</p>}
        {draft && (
          <>
            <small>{draft.nodes.length} services, {draft.edges.length} dependencies. Existing names are reused.</small>
            {draft.nodes.map((n, i) => (
              <div className="row" key={n.name}>
                <code>{n.name}</code>
                <input aria-label={`Owner of ${n.name}`} placeholder="Owner" value={n.owner || ''} onChange={(e) => rename(i, e.target.value)} />
                <button aria-label={`Remove ${n.name}`} onClick={() => drop(n.name)}>×</button>
              </div>
            ))}
            {draft.edges.map((e) => <code key={`${e.source}>${e.target}`}>{e.source} → {e.target}</code>)}
          </>
        )}
        <div className="actions">
          <button disabled={busy} onClick={onClose}>Cancel</button>
          <button className="primary" disabled={!draft || busy} onClick={save}>{busy ? 'Saving...' : 'Confirm and save'}</button>
        </div>
      </aside>
    </div>
  );
}
