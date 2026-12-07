import React, { useEffect, useMemo, useState } from 'react';
import { API_BASE } from '../../services/api';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileCheck,
  FileText,
  Filter,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Target,
  X,
} from 'lucide-react';
import './quality.css';
import { PrintableLetterheadModal } from '../../components/OfficialLetterhead';

interface QualityWorkspaceProps {
  path: string;
  onNavigate: (to: string) => void;
  notify: (msg: string) => void;
}

interface Inspection {
  id: number;
  inspection_no: string;
  inspection_type: string;
  item_code: string;
  item_name: string;
  batch_no: string;
  sample_size: number;
  inspected_by: string;
  inspection_date: string;
  parameters_json: string;
  status: string;
  remarks: string | null;
}

interface Template {
  id: number;
  template_code: string;
  template_name: string;
  item_category: string;
  parameters_json: string;
}

interface NonConformance {
  id: number;
  nc_code: string;
  title: string;
  defect_type: string;
  severity: string;
  department: string;
  batch_no: string;
  disposition: string;
  reported_by: string;
  status: string;
  resolution_notes: string | null;
}

interface ActionItem {
  id: number;
  action_no: string;
  action_type: string;
  nc_reference: string | null;
  root_cause: string;
  action_plan: string;
  assigned_to: string;
  target_date: string;
  status: string;
}

interface Review {
  id: number;
  review_no: string;
  review_title: string;
  review_date: string;
  chairperson: string;
  objective_score: number;
  status: string;
  summary: string;
}

interface Goal {
  id: number;
  goal_code: string;
  title: string;
  metric_name: string;
  target_value: string;
  actual_value: string;
  progress_pct: number;
  status: string;
  period: string;
}

interface Feedback {
  id: number;
  feedback_no: string;
  customer_name: string;
  feedback_type: string;
  rating: number;
  comments: string;
  status: string;
}

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: Activity },
  { key: 'quality-inspection', label: 'Quality Inspection', icon: ClipboardCheck },
  { key: 'quality-inspection-template', label: 'Inspection Templates', icon: Layers },
  { key: 'non-conformance', label: 'Non Conformance', icon: AlertTriangle },
  { key: 'quality-action', label: 'Quality Action (CAPA)', icon: ShieldCheck },
  { key: 'quality-review', label: 'Quality Review', icon: FileCheck },
  { key: 'quality-goal', label: 'Quality Goal', icon: Target },
  { key: 'quality-feedback', label: 'Quality Feedback', icon: MessageSquare },
];

export default function QualityWorkspace({ path, onNavigate, notify }: QualityWorkspaceProps) {
  // Determine active tab from path: /quality/<segment>
  const segment = path.split('/')[2] || 'dashboard';
  const activeTab = TABS.some(t => t.key === segment) ? segment : 'dashboard';

  // Data states
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState({
    total_inspections: 142,
    pass_rate_pct: 98.4,
    accepted_count: 139,
    rejected_count: 1,
    quarantined_count: 2,
    open_ncs: 2,
    pending_actions: 2,
    active_goals: 3,
    certified_standard: 'ISO 9001:2015 & OEKO-TEX Standard 100',
  });

  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [nonConformances, setNonConformances] = useState<NonConformance[]>([]);
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);

  // Search and filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Modals
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null);
  const [showNewInspectionModal, setShowNewInspectionModal] = useState(false);
  const [showNewNCModal, setShowNewNCModal] = useState(false);
  const [showNewActionModal, setShowNewActionModal] = useState(false);

  // Form states
  const [newInspItem, setNewInspItem] = useState('YRN-COT-40S');
  const [newInspName, setNewInspName] = useState('100% Combed Cotton Yarn 40s');
  const [newInspBatch, setNewInspBatch] = useState('LOT-9930');
  const [newInspType, setNewInspType] = useState('Incoming');
  const [newInspSample, setNewInspSample] = useState(25);
  const [newInspStatus, setNewInspStatus] = useState('Accepted');
  const [newInspRemarks, setNewInspRemarks] = useState('Inspected against ARG standard parameters.');

  const [newNCTitle, setNewNCTitle] = useState('');
  const [newNCDefect, setNewNCDefect] = useState('Shade Variation');
  const [newNCSeverity, setNewNCSeverity] = useState('Major');
  const [newNCDepartment, setNewNCDepartment] = useState('Weaving Shed 2');
  const [newNCBatch, setNewNCBatch] = useState('LOT-9940');
  const [newNCDisposition, setNewNCDisposition] = useState('Rework');

  const [newActionType, setNewActionType] = useState('Corrective');
  const [newActionRoot, setNewActionRoot] = useState('');
  const [newActionPlan, setNewActionPlan] = useState('');
  const [newActionAssigned, setNewActionAssigned] = useState('QA Engineer');
  const [newActionTargetDate, setNewActionTargetDate] = useState('2026-11-25');

  // Fetch all quality data
  const fetchData = async () => {
    setLoading(true);
    try {
      const [sumRes, inspRes, tplRes, ncRes, actRes, revRes, goalRes, fbRes] = await Promise.all([
        fetch(`${API_BASE}/api/quality/summary`).then(r => r.ok ? r.json() : null),
        fetch(`${API_BASE}/api/quality/inspections`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/templates`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/non-conformances`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/actions`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/reviews`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/goals`).then(r => r.ok ? r.json() : []),
        fetch(`${API_BASE}/api/quality/feedbacks`).then(r => r.ok ? r.json() : []),
      ]);

      if (sumRes) setSummary(sumRes);
      if (Array.isArray(inspRes)) setInspections(inspRes);
      if (Array.isArray(tplRes)) setTemplates(tplRes);
      if (Array.isArray(ncRes)) setNonConformances(ncRes);
      if (Array.isArray(actRes)) setActions(actRes);
      if (Array.isArray(revRes)) setReviews(revRes);
      if (Array.isArray(goalRes)) setGoals(goalRes);
      if (Array.isArray(fbRes)) setFeedbacks(fbRes);
    } catch {
      // Keep initial/fallback states
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filtered Inspections
  const filteredInspections = useMemo(() => {
    return inspections.filter(item => {
      const matchesSearch =
        item.inspection_no.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.item_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.batch_no.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.item_code.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [inspections, searchQuery, statusFilter]);

  // Submit New Inspection
  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        inspection_type: newInspType,
        item_code: newInspItem,
        item_name: newInspName,
        batch_no: newInspBatch,
        sample_size: Number(newInspSample),
        inspected_by: 'Quality Officer',
        status: newInspStatus,
        remarks: newInspRemarks,
        parameters_json: JSON.stringify([
          { name: 'Fabric / Yarn Spec', specification: 'Standard', min_value: 10, max_value: 20, reading: 15, status: 'Pass' },
          { name: 'Tensile Strength (N)', specification: 'Min 450 N', min_value: 450, max_value: 600, reading: 520, status: 'Pass' },
          { name: 'Moisture Regain %', specification: '7.0 - 8.5%', min_value: 7.0, max_value: 8.5, reading: 7.8, status: 'Pass' },
        ]),
      };

      const res = await fetch(`${API_BASE}/api/quality/inspections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Failed to create quality inspection');
      const created = await res.json();
      notify(`Inspection ${created.inspection_no} recorded successfully!`);
      setShowNewInspectionModal(false);
      fetchData();
    } catch (err: any) {
      notify(err.message || 'Error saving inspection');
    }
  };

  // Submit New Non-Conformance
  const handleCreateNC = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNCTitle.trim()) {
      notify('Please enter a Non-Conformance title');
      return;
    }
    try {
      const payload = {
        title: newNCTitle.trim(),
        defect_type: newNCDefect,
        severity: newNCSeverity,
        department: newNCDepartment,
        batch_no: newNCBatch,
        disposition: newNCDisposition,
        reported_by: 'QA Officer',
        status: 'Open',
        resolution_notes: 'Under review by Quality Technical Committee.',
      };

      const res = await fetch(`${API_BASE}/api/quality/non-conformances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Failed to raise Non Conformance');
      const created = await res.json();
      notify(`NCR ${created.nc_code} raised successfully!`);
      setShowNewNCModal(false);
      setNewNCTitle('');
      fetchData();
    } catch (err: any) {
      notify(err.message || 'Error creating NCR');
    }
  };

  // Submit New Quality Action (CAPA)
  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActionRoot.trim() || !newActionPlan.trim()) {
      notify('Please enter root cause and action plan');
      return;
    }
    try {
      const payload = {
        action_type: newActionType,
        nc_reference: 'NCR-2026-0501',
        root_cause: newActionRoot.trim(),
        action_plan: newActionPlan.trim(),
        assigned_to: newActionAssigned,
        target_date: newActionTargetDate,
        status: 'Planned',
      };

      const res = await fetch(`${API_BASE}/api/quality/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error('Failed to create quality action');
      const created = await res.json();
      notify(`CAPA ${created.action_no} planned successfully!`);
      setShowNewActionModal(false);
      setNewActionRoot('');
      setNewActionPlan('');
      fetchData();
    } catch (err: any) {
      notify(err.message || 'Error saving CAPA');
    }
  };

  // Parse parameters helper
  const parseParams = (jsonStr: string) => {
    try {
      return JSON.parse(jsonStr) || [];
    } catch {
      return [];
    }
  };

  return (
    <div className="qualityWorkspace">
      {/* Top Header */}
      <header className="pageHeader">
        <div className="headerTitle">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1>Quality Assurance & Control</h1>
            <span className="headerBadge">
              <Award size={14} /> {summary.certified_standard}
            </span>
          </div>
          <p>Comprehensive standard operating procedures, lot inspections, non-conformances, and CAPA workflows.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="button secondary" onClick={fetchData} title="Refresh data">
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>
          {activeTab === 'quality-inspection' && (
            <button className="button primary" onClick={() => setShowNewInspectionModal(true)}>
              <Plus size={16} /> New Inspection
            </button>
          )}
          {activeTab === 'non-conformance' && (
            <button className="button primary" onClick={() => setShowNewNCModal(true)}>
              <Plus size={16} /> Raise Non-Conformance
            </button>
          )}
          {activeTab === 'quality-action' && (
            <button className="button primary" onClick={() => setShowNewActionModal(true)}>
              <Plus size={16} /> Plan CAPA Action
            </button>
          )}
        </div>
      </header>

      {/* Ribbon Navigation Tabs */}
      <nav className="qualityNavTabs">
        {TABS.map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.key;
          return (
            <button
              key={t.key}
              className={isActive ? 'activeTab' : ''}
              onClick={() => onNavigate(`/quality/${t.key}`)}
            >
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </nav>

      {/* KPI Stats Strip */}
      <section className="qualityMetricGrid">
        <div className="qualityMetricCard">
          <div className="metricHeader">
            <span>First-Pass Yield</span>
            <CheckCircle2 size={18} color="#16a34a" />
          </div>
          <div className="metricValue">{summary.pass_rate_pct}%</div>
          <div className="metricFooter positive">
            <span>Target: &gt; 98.0% (Export Grade)</span>
          </div>
        </div>

        <div className="qualityMetricCard">
          <div className="metricHeader">
            <span>Total Inspected Lots</span>
            <ClipboardCheck size={18} color="#0284c7" />
          </div>
          <div className="metricValue">{summary.total_inspections}</div>
          <div className="metricFooter neutral">
            <span>{summary.accepted_count} Accepted · {summary.quarantined_count} Quarantined</span>
          </div>
        </div>

        <div className="qualityMetricCard">
          <div className="metricHeader">
            <span>Active Non-Conformances</span>
            <AlertTriangle size={18} color="#d97706" />
          </div>
          <div className="metricValue">{summary.open_ncs}</div>
          <div className="metricFooter warning">
            <span>Requires disposition & lab verification</span>
          </div>
        </div>

        <div className="qualityMetricCard">
          <div className="metricHeader">
            <span>Open CAPA Actions</span>
            <ShieldCheck size={18} color="#475569" />
          </div>
          <div className="metricValue">{summary.pending_actions}</div>
          <div className="metricFooter neutral">
            <span>Preventive & corrective measures on track</span>
          </div>
        </div>
      </section>

      {/* =========================================================================
          TAB 1: Dashboard
          ========================================================================= */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="qualityTableCard">
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle, #e2e8f0)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 650 }}>Recent Quality Inspections</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted, #64748b)' }}>Latest laboratory and factory floor testing results.</p>
              </div>
              <button className="button secondary" onClick={() => onNavigate('/quality/quality-inspection')}>
                View All <ArrowRight size={14} />
              </button>
            </div>
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>Inspection No</th>
                    <th>Type</th>
                    <th>Item & Batch</th>
                    <th>Sample</th>
                    <th>Inspector</th>
                    <th>Status</th>
                    <th>Decision Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {inspections.slice(0, 5).map(row => (
                    <tr key={row.id} className="clickableRow" onClick={() => setSelectedInspection(row)}>
                      <td style={{ fontWeight: 600, color: 'var(--brand-primary, #0284c7)' }}>{row.inspection_no}</td>
                      <td>{row.inspection_type}</td>
                      <td>
                        <b>{row.item_name}</b>
                        <br />
                        <small style={{ color: 'var(--muted, #64748b)' }}>Code: {row.item_code} · {row.batch_no}</small>
                      </td>
                      <td>{row.sample_size} units</td>
                      <td>{row.inspected_by}</td>
                      <td>
                        <span className={`qBadge ${row.status.toLowerCase()}`}>
                          {row.status}
                        </span>
                      </td>
                      <td style={{ maxWidth: '280px', color: 'var(--muted, #64748b)' }}>{row.remarks || '—'}</td>
                    </tr>
                  ))}
                  {inspections.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--muted, #64748b)' }}>
                        No inspections recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
            <div className="qualityTableCard" style={{ padding: '20px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 650 }}>Active Quality Goals (Q4 2026)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {goals.map(g => (
                  <div key={g.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <b>{g.title}</b>
                      <span>{g.actual_value} / {g.target_value}</span>
                    </div>
                    <div className="qProgressBarWrap">
                      <div
                        className={`qProgressBar ${g.status === 'Achieved' ? 'achieved' : g.status === 'At Risk' ? 'atrisk' : ''}`}
                        style={{ width: `${g.progress_pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="qualityTableCard" style={{ padding: '20px' }}>
              <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 650 }}>Non-Conformance Overview</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {nonConformances.map(nc => (
                  <div key={nc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle, #f1f5f9)', paddingBottom: '8px' }}>
                    <div>
                      <b style={{ fontSize: '13px' }}>{nc.nc_code}</b> · <span>{nc.title}</span>
                      <br />
                      <small style={{ color: 'var(--muted, #64748b)' }}>{nc.department} · {nc.defect_type}</small>
                    </div>
                    <span className={`qBadge ${nc.severity.toLowerCase()}`}>{nc.severity}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: Quality Inspection
          ========================================================================= */}
      {activeTab === 'quality-inspection' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityToolbar">
            <div className="qualitySearchBox">
              <Search size={16} color="#64748b" />
              <input
                placeholder="Search by lot, item, or inspection no..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="qualityToolbarActions">
              <label style={{ fontSize: '13px', color: 'var(--muted, #64748b)' }}>Filter Status:</label>
              <select
                className="qualityFilterSelect"
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Accepted">Accepted</option>
                <option value="Quarantined">Quarantined</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="qualityTableCard">
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>Inspection ID</th>
                    <th>Type</th>
                    <th>Item & Lot Reference</th>
                    <th>Sample Size</th>
                    <th>Inspected By</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInspections.map(row => (
                    <tr key={row.id}>
                      <td style={{ fontWeight: 600, color: 'var(--brand-primary, #0284c7)' }}>{row.inspection_no}</td>
                      <td>{row.inspection_type}</td>
                      <td>
                        <b>{row.item_name}</b>
                        <br />
                        <small style={{ color: 'var(--muted, #64748b)' }}>{row.item_code} · Batch: {row.batch_no}</small>
                      </td>
                      <td>{row.sample_size} Units</td>
                      <td>{row.inspected_by}</td>
                      <td>{row.inspection_date}</td>
                      <td>
                        <span className={`qBadge ${row.status.toLowerCase()}`}>
                          {row.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="button secondary"
                          style={{ padding: '6px 10px', fontSize: '12px' }}
                          onClick={() => setSelectedInspection(row)}
                        >
                          View Certificate
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredInspections.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '36px', color: 'var(--muted, #64748b)' }}>
                        No inspections match your search criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: Quality Inspection Template
          ========================================================================= */}
      {activeTab === 'quality-inspection-template' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityMetricGrid">
            {templates.map(tpl => {
              const params = parseParams(tpl.parameters_json);
              return (
                <div key={tpl.id} className="qualityTableCard" style={{ padding: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <span style={{ fontSize: '12px', fontWeight: 650, color: 'var(--brand-primary, #0284c7)' }}>
                        {tpl.template_code}
                      </span>
                      <h3 style={{ margin: '4px 0 8px 0', fontSize: '16px', fontWeight: 650 }}>{tpl.template_name}</h3>
                      <span className="qBadge minor">{tpl.item_category}</span>
                    </div>
                  </div>
                  <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle, #f1f5f9)', margin: '14px 0' }} />
                  <b style={{ fontSize: '13px' }}>Standard Testing Parameters:</b>
                  <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {params.map((p: any, idx: number) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--muted, #475569)' }}>
                        <span>• {p.parameter}</span>
                        <b>{p.min_val} – {p.max_val} {p.unit}</b>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 4: Non Conformance
          ========================================================================= */}
      {activeTab === 'non-conformance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityTableCard">
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>NCR No</th>
                    <th>Title & Defect Description</th>
                    <th>Department</th>
                    <th>Batch No</th>
                    <th>Severity</th>
                    <th>Disposition</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {nonConformances.map(nc => (
                    <tr key={nc.id}>
                      <td style={{ fontWeight: 600, color: '#dc2626' }}>{nc.nc_code}</td>
                      <td>
                        <b>{nc.title}</b>
                        <br />
                        <small style={{ color: 'var(--muted, #64748b)' }}>Defect Type: {nc.defect_type}</small>
                      </td>
                      <td>{nc.department}</td>
                      <td>{nc.batch_no}</td>
                      <td>
                        <span className={`qBadge ${nc.severity.toLowerCase()}`}>{nc.severity}</span>
                      </td>
                      <td><b>{nc.disposition}</b></td>
                      <td>
                        <span className={`qBadge ${nc.status.toLowerCase()}`}>{nc.status}</span>
                      </td>
                    </tr>
                  ))}
                  {nonConformances.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--muted, #64748b)' }}>
                        No Non-Conformances recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5: Quality Action (CAPA)
          ========================================================================= */}
      {activeTab === 'quality-action' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityTableCard">
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>Action No</th>
                    <th>Type</th>
                    <th>Root Cause Analysis</th>
                    <th>Action Plan</th>
                    <th>Assigned To</th>
                    <th>Target Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {actions.map(act => (
                    <tr key={act.id}>
                      <td style={{ fontWeight: 600, color: 'var(--brand-primary, #0284c7)' }}>{act.action_no}</td>
                      <td>
                        <span className="qBadge minor">{act.action_type}</span>
                      </td>
                      <td style={{ maxWidth: '250px' }}>
                        <small style={{ color: 'var(--muted, #64748b)' }}>Ref: {act.nc_reference || 'General'}</small>
                        <br />
                        {act.root_cause}
                      </td>
                      <td style={{ maxWidth: '280px' }}>{act.action_plan}</td>
                      <td><b>{act.assigned_to}</b></td>
                      <td>{act.target_date}</td>
                      <td>
                        <span className={`qBadge ${act.status.toLowerCase().replace(/\s+/g, '')}`}>
                          {act.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {actions.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--muted, #64748b)' }}>
                        No CAPA actions currently logged.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 6: Quality Review
          ========================================================================= */}
      {activeTab === 'quality-review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityTableCard">
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>Review No</th>
                    <th>Title</th>
                    <th>Review Date</th>
                    <th>Chairperson</th>
                    <th>Quality Score</th>
                    <th>Status</th>
                    <th>Management Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map(rev => (
                    <tr key={rev.id}>
                      <td style={{ fontWeight: 600, color: 'var(--brand-primary, #0284c7)' }}>{rev.review_no}</td>
                      <td><b>{rev.review_title}</b></td>
                      <td>{rev.review_date}</td>
                      <td>{rev.chairperson}</td>
                      <td>
                        <b style={{ color: '#16a34a', fontSize: '15px' }}>{rev.objective_score}%</b>
                      </td>
                      <td>
                        <span className="qBadge accepted">{rev.status}</span>
                      </td>
                      <td style={{ maxWidth: '350px', color: 'var(--muted, #64748b)' }}>{rev.summary}</td>
                    </tr>
                  ))}
                  {reviews.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--muted, #64748b)' }}>
                        No reviews logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 7: Quality Goal
          ========================================================================= */}
      {activeTab === 'quality-goal' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {goals.map(g => (
            <div key={g.id} className="qualityTableCard" style={{ padding: '22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', fontWeight: 650, color: 'var(--brand-primary, #0284c7)' }}>{g.goal_code}</span>
                <span className={`qBadge ${g.status === 'Achieved' ? 'accepted' : g.status === 'At Risk' ? 'rejected' : 'ontrack'}`}>
                  {g.status}
                </span>
              </div>
              <h3 style={{ margin: '8px 0', fontSize: '16px', fontWeight: 700 }}>{g.title}</h3>
              <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--muted, #64748b)' }}>
                Target Metric: <b>{g.metric_name}</b> · Period: {g.period}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', marginBottom: '6px' }}>
                <span>Actual: <b>{g.actual_value}</b></span>
                <span>Target: <b>{g.target_value}</b></span>
              </div>
              <div className="qProgressBarWrap">
                <div
                  className={`qProgressBar ${g.status === 'Achieved' ? 'achieved' : g.status === 'At Risk' ? 'atrisk' : ''}`}
                  style={{ width: `${g.progress_pct}%` }}
                />
              </div>
              <div style={{ marginTop: '8px', textAlign: 'right', fontSize: '12px', color: 'var(--muted, #64748b)' }}>
                {g.progress_pct}% Completed
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =========================================================================
          TAB 8: Quality Feedback
          ========================================================================= */}
      {activeTab === 'quality-feedback' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="qualityTableCard">
            <div className="qualityTableWrap">
              <table className="qualityTable">
                <thead>
                  <tr>
                    <th>Feedback ID</th>
                    <th>Customer Name</th>
                    <th>Type</th>
                    <th>Customer Rating</th>
                    <th>Comments / Experience</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {feedbacks.map(fb => (
                    <tr key={fb.id}>
                      <td style={{ fontWeight: 600, color: 'var(--brand-primary, #0284c7)' }}>{fb.feedback_no}</td>
                      <td><b>{fb.customer_name}</b></td>
                      <td>
                        <span className={`qBadge ${fb.feedback_type === 'Commendation' ? 'accepted' : 'minor'}`}>
                          {fb.feedback_type}
                        </span>
                      </td>
                      <td>
                        {'★'.repeat(fb.rating)}{'☆'.repeat(5 - fb.rating)}
                        <small style={{ marginLeft: '6px', color: 'var(--muted, #64748b)' }}>({fb.rating}/5)</small>
                      </td>
                      <td style={{ maxWidth: '380px' }}>{fb.comments}</td>
                      <td>
                        <span className="qBadge accepted">{fb.status}</span>
                      </td>
                    </tr>
                  ))}
                  {feedbacks.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: 'var(--muted, #64748b)' }}>
                        No feedback recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: Inspection Details & Certificate View
          ========================================================================= */}
      {selectedInspection && (
        <PrintableLetterheadModal
          title={`Inspection Certificate · ${selectedInspection.inspection_no}`}
          badgeText={selectedInspection.status}
          printButtonLabel="Print Certificate"
          documentTitle="Quality Inspection Certificate"
          documentSubtitle={`${selectedInspection.item_name} (${selectedInspection.item_code})`}
          referenceLabel="Certificate #"
          referenceValue={selectedInspection.inspection_no}
          dateValue={selectedInspection.inspection_date}
          onClose={() => setSelectedInspection(null)}
          notify={notify}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', background: '#f8fafc', padding: '12px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '16px', fontSize: '12px', lineHeight: 1.55 }}>
            <div>
              <div><strong>Inspection Type:</strong> {selectedInspection.inspection_type}</div>
              <div><strong>Batch / Lot Reference:</strong> {selectedInspection.batch_no}</div>
            </div>
            <div>
              <div><strong>Inspector:</strong> {selectedInspection.inspected_by}</div>
              <div><strong>Sample Size:</strong> {selectedInspection.sample_size} units</div>
            </div>
          </div>

          <div>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '12.5px', fontWeight: 700, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              Lab Parameter Readings &amp; Tolerances
            </h4>
            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '11.5px', border: '1px solid #cbd5e1', marginBottom: '16px' }}>
              <thead>
                <tr style={{ background: '#1b5fb2', color: '#ffffff', textAlign: 'left', fontSize: '10px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '8px 10px', width: '32%' }}>Test Parameter</th>
                  <th style={{ padding: '8px 10px', width: '32%' }}>Specification</th>
                  <th style={{ padding: '8px 10px', width: '20%' }}>Reading</th>
                  <th style={{ padding: '8px 10px', width: '16%', textAlign: 'center' }}>Result</th>
                </tr>
              </thead>
              <tbody>
                {parseParams(selectedInspection.parameters_json).map((p: any, idx: number) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 600 }}>{p.name}</td>
                    <td style={{ padding: '8px 10px' }}>{p.specification}</td>
                    <td style={{ padding: '8px 10px', fontWeight: 600 }}>{p.reading}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                      <span style={{ fontWeight: 700, color: p.status === 'Pass' ? '#15803d' : '#b91c1c' }}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {parseParams(selectedInspection.parameters_json).length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: '14px', textAlign: 'center', color: '#64748b' }}>
                      No specific line readings logged.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedInspection.remarks && (
            <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11.5px', marginBottom: '20px' }}>
              <strong>Inspector Remarks:</strong>
              <p style={{ margin: '4px 0 0 0', color: '#334155' }}>{selectedInspection.remarks}</p>
            </div>
          )}

          <div className="official-print-avoid-break" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', borderTop: '1px solid #cbd5e1', paddingTop: '14px', textAlign: 'center', fontSize: '11px', color: '#475569' }}>
            <div>
              <div style={{ fontWeight: 700, color: '#0f172a' }}>{selectedInspection.inspected_by}</div>
              <small>Quality Control Inspector</small>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: '#0f172a' }}>Head of Quality Assurance</div>
              <small>Certification Approval</small>
            </div>
          </div>
        </PrintableLetterheadModal>
      )}

      {/* =========================================================================
          MODAL 2: Create New Inspection
          ========================================================================= */}
      {showNewInspectionModal && (
        <div className="qModalShade" onClick={() => setShowNewInspectionModal(false)}>
          <div className="qModal" onClick={e => e.stopPropagation()}>
            <div className="qModalHeader">
              <h2>New Quality Inspection</h2>
              <button className="iconButton" onClick={() => setShowNewInspectionModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateInspection}>
              <div className="qModalBody">
                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Inspection Type</label>
                    <select value={newInspType} onChange={e => setNewInspType(e.target.value)}>
                      <option value="Incoming">Incoming Raw Material</option>
                      <option value="In-Process">In-Process Weaving / Dyeing</option>
                      <option value="Final Delivery">Final Export Delivery</option>
                    </select>
                  </div>
                  <div className="qFormField">
                    <label>Batch / Lot No</label>
                    <input value={newInspBatch} onChange={e => setNewInspBatch(e.target.value)} required />
                  </div>
                </div>

                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Item Code</label>
                    <input value={newInspItem} onChange={e => setNewInspItem(e.target.value)} required />
                  </div>
                  <div className="qFormField">
                    <label>Item Description</label>
                    <input value={newInspName} onChange={e => setNewInspName(e.target.value)} required />
                  </div>
                </div>

                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Sample Size (Units)</label>
                    <input
                      type="number"
                      min="1"
                      value={newInspSample}
                      onChange={e => setNewInspSample(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="qFormField">
                    <label>Inspection Decision</label>
                    <select value={newInspStatus} onChange={e => setNewInspStatus(e.target.value)}>
                      <option value="Accepted">Accepted (Pass)</option>
                      <option value="Quarantined">Quarantined (Pending Lab Test)</option>
                      <option value="Rejected">Rejected (Defective)</option>
                    </select>
                  </div>
                </div>

                <div className="qFormField">
                  <label>Remarks / Technical Notes</label>
                  <textarea
                    value={newInspRemarks}
                    onChange={e => setNewInspRemarks(e.target.value)}
                    placeholder="Enter observation notes and testing remarks..."
                  />
                </div>
              </div>
              <div className="qModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowNewInspectionModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Save Inspection Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: Raise Non Conformance
          ========================================================================= */}
      {showNewNCModal && (
        <div className="qModalShade" onClick={() => setShowNewNCModal(false)}>
          <div className="qModal" onClick={e => e.stopPropagation()}>
            <div className="qModalHeader">
              <h2>Raise Non-Conformance Report (NCR)</h2>
              <button className="iconButton" onClick={() => setShowNewNCModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateNC}>
              <div className="qModalBody">
                <div className="qFormField">
                  <label>Title / Non-Conformance Description</label>
                  <input
                    value={newNCTitle}
                    onChange={e => setNewNCTitle(e.target.value)}
                    placeholder="e.g. Warp break streak detected in Loom #8"
                    required
                  />
                </div>

                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Defect Type</label>
                    <select value={newNCDefect} onChange={e => setNewNCDefect(e.target.value)}>
                      <option value="Shade Variation">Shade Variation</option>
                      <option value="Mechanical Defect">Mechanical Defect</option>
                      <option value="Moisture Discrepancy">Moisture Discrepancy</option>
                      <option value="Yarn Contamination">Yarn Contamination</option>
                      <option value="Dimensional Shift">Dimensional Shift</option>
                    </select>
                  </div>
                  <div className="qFormField">
                    <label>Severity Level</label>
                    <select value={newNCSeverity} onChange={e => setNewNCSeverity(e.target.value)}>
                      <option value="Minor">Minor</option>
                      <option value="Major">Major</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>
                </div>

                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Department / Shed</label>
                    <input value={newNCDepartment} onChange={e => setNewNCDepartment(e.target.value)} required />
                  </div>
                  <div className="qFormField">
                    <label>Batch No</label>
                    <input value={newNCBatch} onChange={e => setNewNCBatch(e.target.value)} required />
                  </div>
                </div>

                <div className="qFormField">
                  <label>Recommended Disposition</label>
                  <select value={newNCDisposition} onChange={e => setNewNCDisposition(e.target.value)}>
                    <option value="Rework">Rework</option>
                    <option value="Scrap">Scrap</option>
                    <option value="Reject to Vendor">Reject to Vendor</option>
                    <option value="Concession">Accept with Concession</option>
                  </select>
                </div>
              </div>
              <div className="qModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowNewNCModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Raise Non-Conformance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: Plan Quality Action (CAPA)
          ========================================================================= */}
      {showNewActionModal && (
        <div className="qModalShade" onClick={() => setShowNewActionModal(false)}>
          <div className="qModal" onClick={e => e.stopPropagation()}>
            <div className="qModalHeader">
              <h2>Plan Quality Action (CAPA)</h2>
              <button className="iconButton" onClick={() => setShowNewActionModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateAction}>
              <div className="qModalBody">
                <div className="qFormRow">
                  <div className="qFormField">
                    <label>Action Classification</label>
                    <select value={newActionType} onChange={e => setNewActionType(e.target.value)}>
                      <option value="Corrective">Corrective Action (Fix Issue)</option>
                      <option value="Preventive">Preventive Action (Prevent Recurrence)</option>
                    </select>
                  </div>
                  <div className="qFormField">
                    <label>Assigned Lead</label>
                    <input value={newActionAssigned} onChange={e => setNewActionAssigned(e.target.value)} required />
                  </div>
                </div>

                <div className="qFormField">
                  <label>Root Cause Analysis (5-Whys Summary)</label>
                  <textarea
                    value={newActionRoot}
                    onChange={e => setNewActionRoot(e.target.value)}
                    placeholder="Describe the underlying cause of failure..."
                    required
                  />
                </div>

                <div className="qFormField">
                  <label>Corrective / Preventive Action Plan</label>
                  <textarea
                    value={newActionPlan}
                    onChange={e => setNewActionPlan(e.target.value)}
                    placeholder="Specific actionable measures, equipment settings, or procedural updates..."
                    required
                  />
                </div>

                <div className="qFormField">
                  <label>Target Verification Date</label>
                  <input
                    type="date"
                    value={newActionTargetDate}
                    onChange={e => setNewActionTargetDate(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="qModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowNewActionModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Save Action Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
