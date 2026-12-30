import { useState } from 'react';
import { inputStyle, toolBtnStyle } from './shared.js';

export default function ServiceModal({ service, onSave, onClose }) {
  const [form, setForm] = useState({
    name: service.name,
    owner: service.owner,
    environment: service.environment,
    tier: service.tier,
  });
  const [saving, setSaving] = useState(false);
  const bind = (key) => ({
    style: inputStyle,
    'aria-label': key,
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    await onSave(form);
    setSaving(false);
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000a', display: 'grid', placeItems: 'center', zIndex: 50 }}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 8, width: 300, padding: 16, background: 'var(--panel)', border: '1px solid var(--line)', color: 'var(--text)' }}>
        <strong>Edit Service</strong>
        <input {...bind('name')} required />
        <input {...bind('owner')} required />
        <select {...bind('environment')}>
          {['Prod', 'Staging', 'Dev'].map((v) => <option key={v}>{v}</option>)}
        </select>
        <select {...bind('tier')}>
          {['Critical', 'High', 'Standard'].map((v) => <option key={v}>{v}</option>)}
        </select>
        <button style={toolBtnStyle} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        <button type="button" style={toolBtnStyle} onClick={onClose}>Cancel</button>
      </form>
    </div>
  );
}
