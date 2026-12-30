import ThemeToggle from './ThemeToggle.jsx';
import { inputStyle, toolBtnStyle } from './shared.js';

export default function Toolbar({ handleAutoLayout, handleExportJSON, handleLogout, handleUndoLayout, hasFilter, isAdmin, ownerFilter, prevPositions, rawServices, resetFilters, searchQuery, setOwnerFilter, setSearchQuery, setTierFilter, tierFilter, uniqueOwners }) {
  return (
    <>
      {/* Top-Right Search, Filters, Auth Badge & Toolbar */}
        <div
          className="topbar"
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
            background: 'var(--panel)',
            border: '1px solid var(--line)',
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
              style={{ ...toolBtnStyle, borderColor: 'var(--red)', color: 'var(--red)' }}
            >
              Reset
            </button>
          )}

          {isAdmin && (<button onClick={handleAutoLayout} style={toolBtnStyle} title="Organize left to right">
            Auto-Layout
          </button>)}

          {isAdmin && prevPositions && (<button
              onClick={handleUndoLayout}
              style={{ ...toolBtnStyle, borderColor: 'var(--amber)', color: 'var(--amber)' }}
              title="Restore positions from before Auto-Layout"
            >
              Undo Layout
            </button>
          )}

          <button onClick={handleExportJSON} style={toolBtnStyle} title="Download topology JSON">
            Export JSON
          </button>

          <ThemeToggle />
          <button onClick={handleLogout} style={toolBtnStyle}>Sign out</button>
        </div>
    </>
  );
}
