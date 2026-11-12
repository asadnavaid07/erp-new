import React, { useState } from 'react';
import {
  ShieldCheck,
  FileCheck,
  Clock,
  Archive,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Users
} from 'lucide-react';
import {
  ProcurementSettings,
  PurchaseCategory,
  RoleMatrixItem,
  updateProcurementSettings
} from '../procurementService';
import { ProcurementStatusBadge } from './ProcurementStatusBadge';

interface Props {
  settings: ProcurementSettings | null;
  categories: PurchaseCategory[];
  roles: RoleMatrixItem[];
  onRefresh: () => void;
  notify: (msg: string) => void;
}

export const ProcurementSettingsTab: React.FC<Props> = ({
  settings,
  categories,
  roles,
  onRefresh,
  notify
}) => {
  const [editing, setEditing] = useState(false);
  const [minQuotes, setMinQuotes] = useState(settings?.min_quotations_required || 3);
  const [slaHours, setSlaHours] = useState(settings?.default_approval_sla_hours || 48);
  const [retentionYears, setRetentionYears] = useState(settings?.doc_retention_years || 7);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const ok = await updateProcurementSettings({
      min_quotations_required: minQuotes,
      default_approval_sla_hours: slaHours,
      doc_retention_years: retentionYears
    });
    setSaving(false);
    if (ok) {
      notify('Procurement parameters updated successfully.');
      setEditing(false);
      onRefresh();
    } else {
      notify('Failed to update settings. Please check server logs.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Parameters Card */}
      <div style={{
        background: 'var(--surface-raised, #ffffff)',
        border: '1px solid var(--border-subtle, #e2e8f0)',
        borderRadius: '12px',
        padding: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
              SOP Governance & Compliance Parameters
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
              Core regulatory rules enforced by ARG-SOP-PRC-001 at the database layer.
            </p>
          </div>
          <div>
            {editing ? (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="button secondary"
                onClick={() => setEditing(true)}
              >
                Configure Parameters
              </button>
            )}
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '16px'
        }}>
          <div style={{
            background: 'var(--surface-sunken, #f8fafc)',
            padding: '14px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle, #e2e8f0)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <FileCheck size={18} color="#123f91" />
              <b style={{ fontSize: '13px' }}>Minimum Quotations (Clause 7.1)</b>
            </div>
            {editing ? (
              <input
                type="number"
                min="1"
                max="10"
                value={minQuotes}
                onChange={e => setMinQuotes(parseInt(e.target.value) || 3)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
              />
            ) : (
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                {settings?.min_quotations_required || 3} Quotes
              </div>
            )}
            <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '4px' }}>
              Mandatory comparative bids required before PO
            </small>
          </div>

          <div style={{
            background: 'var(--surface-sunken, #f8fafc)',
            padding: '14px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle, #e2e8f0)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Clock size={18} color="#f59e0b" />
              <b style={{ fontSize: '13px' }}>Default Stage SLA (Gap 6)</b>
            </div>
            {editing ? (
              <input
                type="number"
                min="1"
                max="168"
                value={slaHours}
                onChange={e => setSlaHours(parseInt(e.target.value) || 48)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
              />
            ) : (
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                {settings?.default_approval_sla_hours || 48} Hours
              </div>
            )}
            <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '4px' }}>
              Target approval turnaround time per stage
            </small>
          </div>

          <div style={{
            background: 'var(--surface-sunken, #f8fafc)',
            padding: '14px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle, #e2e8f0)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Archive size={18} color="#10b981" />
              <b style={{ fontSize: '13px' }}>Record Retention (Clause 15.2)</b>
            </div>
            {editing ? (
              <input
                type="number"
                min="6"
                max="20"
                value={retentionYears}
                onChange={e => setRetentionYears(parseInt(e.target.value) || 7)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
              />
            ) : (
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                {settings?.doc_retention_years || 7} Years
              </div>
            )}
            <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '4px' }}>
              Legal archive retention (SOP mandates ≥ 6 years)
            </small>
          </div>

          <div style={{
            background: 'var(--surface-sunken, #f8fafc)',
            padding: '14px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle, #e2e8f0)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <ShieldCheck size={18} color="#6366f1" />
              <b style={{ fontSize: '13px' }}>Segregation of Duties (Clause 4.1)</b>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} /> Strict Database Enforcement
            </div>
            <small style={{ color: '#64748b', fontSize: '11px', display: 'block', marginTop: '4px' }}>
              Requester ≠ Approver ≠ Payment Releaser
            </small>
          </div>
        </div>
      </div>

      {/* Purchase Categories Table */}
      <div style={{
        background: 'var(--surface-raised, #ffffff)',
        border: '1px solid var(--border-subtle, #e2e8f0)',
        borderRadius: '12px',
        padding: '20px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
              Configured Purchase Categories ({categories.length})
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
              Categories mapped to SOP asset, inventory and service completion requirements (Clause 10.1 & Clause 13).
            </p>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="recordTable" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Category Code</th>
                <th style={{ padding: '10px 14px' }}>Category Name</th>
                <th style={{ padding: '10px 14px' }}>Classification</th>
                <th style={{ padding: '10px 14px' }}>Asset Register</th>
                <th style={{ padding: '10px 14px' }}>Inventory Register</th>
                <th style={{ padding: '10px 14px' }}>Service Certificate</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {categories.map(cat => (
                <tr key={cat.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 14px', fontWeight: 600 }}>{cat.category_code}</td>
                  <td style={{ padding: '10px 14px' }}>{cat.category_name}</td>
                  <td style={{ padding: '10px 14px' }}>{cat.default_purchase_classification}</td>
                  <td style={{ padding: '10px 14px' }}>
                    {cat.requires_asset_registration ? (
                      <span style={{ color: '#059669', fontWeight: 600 }}>✓ Required (3 days)</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    {cat.requires_inventory_registration ? (
                      <span style={{ color: '#059669', fontWeight: 600 }}>✓ Required (3 days)</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    {cat.requires_service_completion_certificate ? (
                      <span style={{ color: '#123f91', fontWeight: 600 }}>✓ Form Required</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '10px 14px' }}>
                    <ProcurementStatusBadge status={cat.is_active ? 'Active' : 'Inactive'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Matrix Card */}
      <div style={{
        background: 'var(--surface-raised, #ffffff)',
        border: '1px solid var(--border-subtle, #e2e8f0)',
        borderRadius: '12px',
        padding: '20px'
      }}>
        <div style={{ marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>
            Procurement Role & Permission Matrix (Clause 4.1)
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
            Enforces strict segregation between Requisition, Approval, PO Release, and Payment Release.
          </p>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="recordTable" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Role</th>
                <th style={{ padding: '10px 14px' }}>Responsibilities</th>
                <th style={{ padding: '10px 14px' }}>Create Requisition</th>
                <th style={{ padding: '10px 14px' }}>Approve Demand</th>
                <th style={{ padding: '10px 14px' }}>Verify Vendor</th>
                <th style={{ padding: '10px 14px' }}>Issue PO</th>
                <th style={{ padding: '10px 14px' }}>Release Payment</th>
              </tr>
            </thead>
            <tbody>
              {roles.map(r => (
                <tr key={r.role} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 14px', fontWeight: 700, color: '#123f91' }}>{r.role}</td>
                  <td style={{ padding: '10px 14px', color: '#475569' }}>{r.description}</td>
                  <td style={{ padding: '10px 14px' }}>{r.can_create_requisition ? '✓ Yes' : '✕ No'}</td>
                  <td style={{ padding: '10px 14px' }}>{r.can_approve_requisition ? '✓ Yes' : '✕ No'}</td>
                  <td style={{ padding: '10px 14px' }}>{r.can_verify_vendor ? '✓ Yes' : '✕ No'}</td>
                  <td style={{ padding: '10px 14px' }}>{r.can_issue_po ? '✓ Yes' : '✕ No'}</td>
                  <td style={{ padding: '10px 14px', fontWeight: r.can_release_payment ? 700 : 400, color: r.can_release_payment ? '#059669' : '#64748b' }}>
                    {r.can_release_payment ? '✓ Yes' : '✕ No'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
