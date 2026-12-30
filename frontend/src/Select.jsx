import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const RANK = ['Critical', 'High', 'Standard', 'Low'];

export default function Select({ label, value, options, onChange, placeholder = 'Select...' }) {
  const [box, setBox] = useState(null); // popover position; null = closed
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const trigger = useRef(null);
  const menu = useRef(null);

  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const shown = items
    .filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => RANK.indexOf(a.group) - RANK.indexOf(b.group));
  const selected = items.find((o) => o.value === value);

  const close = () => { setBox(null); setQuery(''); };
  const pick = (v) => { onChange(v); close(); trigger.current.focus(); };
  const toggle = () => {
    if (box) return close();
    const r = trigger.current.getBoundingClientRect();
    const width = Math.max(r.width, 230);
    const up = window.innerHeight - r.bottom < 300 && r.top > window.innerHeight - r.bottom;
    setActive(0);
    setBox({ width, left: Math.min(r.left, window.innerWidth - width - 8), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  };

  // The popover lives in <body> so panels and modals can never clip it.
  useEffect(() => {
    if (!box) return undefined;
    const outside = (e) => !menu.current?.contains(e.target) && !trigger.current.contains(e.target) && close();
    window.addEventListener('mousedown', outside);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('mousedown', outside); window.removeEventListener('resize', close); };
  }, [box]);

  useEffect(() => { menu.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const onKeyDown = (e) => {
    if (!box) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % (shown.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[active]) pick(shown[active].value);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.stopPropagation();
      close();
      trigger.current.focus();
    }
  };

  return (
    <div className="select" onKeyDown={onKeyDown}>
      <button ref={trigger} type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={Boolean(box)} onClick={toggle}>
        <span className={selected?.value ? undefined : 'placeholder'}>{selected?.value ? selected.label : placeholder}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {box && createPortal(
        <div ref={menu} className="pop" style={box}>
          <input autoFocus aria-label="Search options" placeholder="Type to filter..." value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} />
          <div role="listbox">
            {shown.map((o, i) => (
              <div key={o.value}>
                {o.group && o.group !== shown[i - 1]?.group && <small>{o.group}</small>}
                <button type="button" role="option" tabIndex={-1} aria-selected={o.value === value} className={i === active ? 'active' : undefined} onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}>
                  <span>{o.label}</span>
                  {o.value === value && <span aria-hidden="true">✓</span>}
                </button>
              </div>
            ))}
            {!shown.length && <p>Nothing matches “{query}”.</p>}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
