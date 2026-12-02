import React from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';

export interface HrPageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  workspaceControls?: React.ReactNode;
}

export const HrPageHeader: React.FC<HrPageHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  actions,
  workspaceControls,
}) => {
  return (
    <header className="hrHeaderBar">
      <div className="hrHeaderTitles">
        {eyebrow && <span className="hrHeaderEyebrow">{eyebrow}</span>}
        <div className="hrHeaderTitleRow">
          <h1>{title}</h1>
        </div>
        {subtitle && <p className="hrHeaderSubtitle">{subtitle}</p>}
      </div>
      {(actions || workspaceControls) && (
        <div className="hrHeaderActions">
          {actions}
          {workspaceControls}
        </div>
      )}
    </header>
  );
};

export interface WorkspaceControlsProps {
  canPreviewRoles: boolean;
  persona: string;
  onPersonaChange?: (role: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export const HrWorkspaceControls: React.FC<WorkspaceControlsProps> = ({
  canPreviewRoles,
  persona,
  onPersonaChange,
  onRefresh,
  refreshing = false,
}) => {
  return (
    <div className="hrWorkspaceControls">
      {canPreviewRoles && onPersonaChange && (
        <select
          className="hrSelectCompact"
          value={persona}
          onChange={(e) => onPersonaChange(e.target.value)}
          aria-label="Preview HR Portal Role View"
          title="Switch portal view"
        >
          <option value="SUPERADMIN">View: Admin (Full Access)</option>
          <option value="HR_OFFICER">View: HR Officer</option>
          <option value="DEPT_HEAD">View: Dept Head</option>
          <option value="EMPLOYEE">View: Employee</option>
          <option value="FINANCE">View: Finance / CFO</option>
          <option value="CEO">View: Group CEO</option>
          <option value="ADMIN">View: System Admin</option>
        </select>
      )}
      {onRefresh && (
        <button
          type="button"
          className="hrBtnIcon"
          onClick={onRefresh}
          title="Refresh data"
          aria-label="Refresh HR data"
        >
          <RefreshCw size={15} className={refreshing ? 'hrSpin' : undefined} />
        </button>
      )}
    </div>
  );
};

export interface HrMetricItem {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
}

export const HrMetricStrip: React.FC<{ items: HrMetricItem[]; compact?: boolean }> = ({
  items,
  compact = false,
}) => {
  if (!items.length) return null;
  return (
    <section className={`hrMetricStrip ${compact ? 'isCompact' : ''}`} aria-label="Summary metrics">
      {items.map((item) => (
        <div key={item.label} className={`hrMetricCell tone-${item.tone || 'neutral'}`}>
          <span className="hrMetricLabel">{item.label}</span>
          <strong className="hrMetricValue">{item.value}</strong>
          {item.hint && <span className="hrMetricHint">{item.hint}</span>}
        </div>
      ))}
    </section>
  );
};

export interface HrSubNavTab {
  id: string;
  label: string;
  count?: number | string;
  icon?: React.ReactNode;
}

export const HrSubNav: React.FC<{
  tabs: HrSubNavTab[];
  activeTab: string;
  onChange: (id: string) => void;
  rightSlot?: React.ReactNode;
}> = ({ tabs, activeTab, onChange, rightSlot }) => {
  return (
    <div className="hrSubNavRow">
      <nav className="hrSubNavTabs" aria-label="Section navigation">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              className={`hrSubNavBtn ${isActive ? 'active' : ''}`}
              onClick={() => onChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && <span className="hrSubNavCount">{tab.count}</span>}
            </button>
          );
        })}
      </nav>
      {rightSlot && <div className="hrSubNavRight">{rightSlot}</div>}
    </div>
  );
};

export const HrFilterToolbar: React.FC<{
  left?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}> = ({ left, right, className = '' }) => {
  return (
    <div className={`hrFilterToolbar ${className}`.trim()}>
      <div className="hrFilterLeft">{left}</div>
      {right && <div className="hrFilterRight">{right}</div>}
    </div>
  );
};

export const HrPagination: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}> = ({ page, totalPages, totalItems, pageSize, onPageChange, onPageSizeChange }) => {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);
  return (
    <div className="hrPaginationBar">
      <span className="hrPaginationInfo">
        Showing <strong>{start}–{end}</strong> of <strong>{totalItems}</strong> records
      </span>
      <div className="hrPaginationControls">
        {onPageSizeChange && (
          <select
            className="hrSelectCompact"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Rows per page"
          >
            <option value={10}>10 / page</option>
            <option value={15}>15 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        )}
        <div className="hrPaginationBtns">
          <button
            type="button"
            className="hrBtnGhost"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
            <span>Prev</span>
          </button>
          <span className="hrPaginationPage">
            Page {page} of {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            className="hrBtnGhost"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export const HrEmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="hrEmptyState">
    <strong>{title}</strong>
    {description && <p>{description}</p>}
    {action && <div className="hrEmptyAction">{action}</div>}
  </div>
);
