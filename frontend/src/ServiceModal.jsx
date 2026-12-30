import Select from './Select.jsx';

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
        <Select label="environment" value={form.environment} onChange={(v) => setForm({ ...form, environment: v })} options={['Prod', 'Staging', 'Dev']} />
        <Select label="tier" value={form.tier} onChange={(v) => setForm({ ...form, tier: v })} options={['Critical', 'High', 'Standard']} />
        <button style={toolBtnStyle} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        <button type="button" style={toolBtnStyle} onClick={onClose}>Cancel</button>
      </form>
    </div>
  );
}


