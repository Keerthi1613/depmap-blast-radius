import Select from './Select.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function Toolbar({
  onImport,
  handleAutoLayout,
  handleExportJSON,
  handleLogout,
  handleUndoLayout,
  hasFilter,
  isAdmin,
  ownerFilter,
  prevPositions,
  rawServices,
  resetFilters,
  searchQuery,
  setOwnerFilter,
  setSearchQuery,
  setTierFilter,
  tierFilter,
  uniqueOwners,
}) {
  return (
    <>
      {/* Top-Center Filters */}
      <div className="topbar filters">
        <Select
          label="Search service"
          placeholder="Search service..."
          value={searchQuery}
          onChange={setSearchQuery}
          options={[
            { value: '', label: 'All services' },
            ...rawServices.map((x) => ({ value: x.name, label: x.name, group: x.tier })),
          ]}
        />

        <Select
          label="ownerFilter"
          value={ownerFilter}
          onChange={setOwnerFilter}
          options={[{ value: 'All', label: 'All Owners' }, ...uniqueOwners]}
        />

        <Select
          label="tierFilter"
          value={tierFilter}
          onChange={setTierFilter}
          options={[
            { value: 'All', label: 'All Tiers' },
            { value: 'Critical', label: 'Critical' },
            { value: 'High', label: 'High' },
            { value: 'Standard', label: 'Standard' },
            { value: 'Low', label: 'Low' },
          ]}
        />

        {hasFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="tool-btn tool-btn--danger"
          >
            Reset
          </button>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="topbar actions">
        {isAdmin && (
          <button
            type="button"
            onClick={handleAutoLayout}
            className="tool-btn tool-btn--layout"
            title="Organize left to right"
          >
            Auto-Layout
          </button>
        )}

        {isAdmin && prevPositions && (
          <button
            type="button"
            onClick={handleUndoLayout}
            className="tool-btn tool-btn--amber"
            title="Restore positions from before Auto-Layout"
          >
            Undo Layout
          </button>
        )}

        <button
          type="button"
          onClick={handleExportJSON}
          className="tool-btn tool-btn--export"
          title="Download topology JSON"
        >
          Export JSON
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={onImport}
            className="tool-btn tool-btn--import"
          >
            Git import
          </button>
        )}
      </div>

      {/* Top-Right Utilities */}
      <div className="utils">
        <ThemeToggle />
        <button type="button" onClick={handleLogout} className="ghost signout-btn">
          Sign out
        </button>
      </div>
    </>
  );
}