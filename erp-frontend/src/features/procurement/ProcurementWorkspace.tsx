import React, { useEffect, useState, useMemo } from 'react';
import {
  FileText,
  Settings2,
  Users,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  FolderOpen,
  FileCheck2,
  Scale,
  ShoppingBag,
  History,
  Building2,
  CreditCard,
  Truck,
  Boxes,
  HelpCircle,
  AlertTriangle,
  UserCheck
} from 'lucide-react';
import {
  AuditEventItem,
  fetchAuditEvents,
  fetchProcurementSettings,
  fetchPurchaseCategories,
  fetchRequisitions,
  fetchRolesMatrix,
  fetchVendors,
  ProcurementSettings,
  PurchaseCategory,
  RequisitionItem,
  RoleMatrixItem,
  VendorDueDiligenceItem
} from './procurementService';
import { ProcurementSettingsTab } from './components/ProcurementSettingsTab';
import { ProcurementStatusBadge } from './components/ProcurementStatusBadge';
import { VendorManagementTab } from './components/VendorManagementTab';
import { RequisitionManagementTab } from './components/RequisitionManagementTab';
import { ApprovalEngineTab } from './components/ApprovalEngineTab';
import { ComparativeStatementTab } from './components/ComparativeStatementTab';
import { PurchaseOrderTab } from './components/PurchaseOrderTab';
import { GoodsReceiptTab } from './components/GoodsReceiptTab';
import { ThreeWayMatchTab } from './components/ThreeWayMatchTab';
import { InventoryAssetTab } from './components/InventoryAssetTab';
import { ComplianceReportTab } from './components/ComplianceReportTab';
import { SopGuideTab } from './components/SopGuideTab';
import type { AuthUser } from '../../services/AuthContext';
import { isSuperAdmin } from '../../services/rbac';
import './procurement.css';

export type ProcurementPersona =
  | 'EMPLOYEE'        // Staff / Demand Initiator: Tariq Khan
  | 'DEPT_HEAD'        // Head of Department: Muhammad Usman
  | 'ADMIN'            // Admin Department: Syed Ali Shah
  | 'PROCUREMENT'      // Sourcing & Purchasing: Bilal Ahmed
  | 'FINANCE'          // Finance & CFO: Farhan Zaidi
  | 'HIGHER_MGMT'      // Group CEO / Chairman: Mian Muhammad
  | 'STOCK'            // Store In-Charge: Hamid Raza
  | 'SUPERADMIN';      // Khizra (Full Access)

const APPROVAL_STAGE_ROUTES: Record<string, string> = {
  'stock-budget-review-stage-2': 'Stage 2',
  'admin-gatekeeping': 'Stage 2',
  'procurement-sourcing': 'Stage 3',
  'cfo-financial-review': 'Stage 4',
  'executive-board-approval': 'Stage 5',
  'finance-funds-lock': 'Stage 6',
  'final-audit-before-po-stage-7': 'Stage 7',
  'admin-completeness-audit': 'Stage 7',
  'ready-for-purchase-order': 'Stage 8',
  'completed-files': 'Stage 9'
};

const PERSONA_APPROVAL_STAGES: Record<ProcurementPersona, string[]> = {
  EMPLOYEE: [],
  DEPT_HEAD: [],
  ADMIN: ['Stage 2', 'Stage 7'],
  PROCUREMENT: ['Stage 3', 'Stage 8'],
  FINANCE: ['Stage 4', 'Stage 6'],
  HIGHER_MGMT: ['Stage 5'],
  STOCK: ['Stage 9'],
  SUPERADMIN: Object.values(APPROVAL_STAGE_ROUTES)
};

function resolveProcurementPersona(currentUser: AuthUser | null | undefined, roles: string[]): ProcurementPersona {
  const username = currentUser?.username?.toLowerCase() || '';
  if (username === 'khizra') return 'SUPERADMIN';
  if (username === 'employee') return 'EMPLOYEE';
  if (username === 'dept_head') return 'DEPT_HEAD';
  if (username === 'admin_officer') return 'ADMIN';
  if (username === 'procurement') return 'PROCUREMENT';
  if (username === 'cfo') return 'FINANCE';
  if (username === 'ceo') return 'HIGHER_MGMT';
  if (username === 'stock_keeper') return 'STOCK';

  if (roles.includes('CEO')) return 'HIGHER_MGMT';
  if (roles.includes('ADMIN')) return 'ADMIN';
  if (roles.includes('CFO') || roles.includes('FINANCE_HEAD')) return 'FINANCE';
  if (roles.includes('BUYING_HEAD') || roles.includes('BUYING_EMPLOYEE')) return 'PROCUREMENT';
  if (roles.includes('STOCK_HEAD') || roles.includes('STOCK_EMPLOYEE')) return 'STOCK';
  if (roles.some(role => role.endsWith('_HEAD'))) return 'DEPT_HEAD';
  return 'EMPLOYEE';
}

function approvalStageForPath(pathname: string): string | undefined {
  const slug = (pathname || '').split('/')[2]?.toLowerCase() || '';
  return APPROVAL_STAGE_ROUTES[slug];
}

interface Props {
  path: string;
  company: string;
  globalQuery: string;
  onNavigate: (to: string) => void;
  notify: (msg: string) => void;
  roles: string[];
  currentUser?: AuthUser | null;
}


export const pathToTab = (pathname: string): string => {
  const seg = (pathname || '').split('/')[2]?.toLowerCase() || '';
  if (!seg || seg === 'overview' || seg === 'dashboard' || seg === 'executive-dashboard') return 'requisitions';
  if (seg === 'purchase-requests' || seg === 'purchase-requisitions' || seg === 'requisitions') return 'requisitions';
  if (seg === 'approvals-sign-offs' || seg === 'approval-engine' || seg === 'approvals' || APPROVAL_STAGE_ROUTES[seg]) return 'approvals';
  if (seg === 'quotes-price-comparison' || seg === 'comparative-statements' || seg === 'comparative') return 'comparative';
  if (seg === 'purchase-orders-po' || seg === 'purchase-orders' || seg === 'orders') return 'orders';
  if (seg === 'goods-receiving-inspection' || seg === 'goods-receiving' || seg === 'goods-receipt' || seg === 'goods-receipts' || seg === 'receipts') return 'receipts';
  if (seg === 'invoice-payment-clearance' || seg === 'invoice-clearance' || seg === 'three-way-match' || seg === 'matching') return 'matching';
  if (seg === 'central-stores-inventory' || seg === 'stores-inventory' || seg === 'central-inventory' || seg === 'inventory') return 'inventory';
  if (seg === 'audit-trail-activity-log' || seg === 'audit-compliance' || seg === 'compliance' || seg === 'audit-log' || seg === 'audit') return 'compliance';
  if (seg === 'registered-suppliers' || seg === 'vendor-due-diligence' || seg === 'vendors' || seg === 'suppliers') return 'vendors';
  if (seg === 'policies-configuration' || seg === 'policies-settings' || seg === 'configuration' || seg === 'settings') return 'settings';
  if (seg === 'user-guide-role-accounts' || seg === 'user-guide' || seg === 'guide' || seg === 'sop') return 'guide';
  if (seg === 'phases' || seg === 'roadmap') return 'phases';
  return 'overview';
};

export const tabToSlug: Record<string, string> = {
  overview: 'executive-dashboard',
  requisitions: 'purchase-requests',
  approvals: 'approvals-sign-offs',
  comparative: 'quotes-price-comparison',
  orders: 'purchase-orders-po',
  receipts: 'goods-receiving-inspection',
  matching: 'invoice-payment-clearance',
  inventory: 'central-stores-inventory',
  compliance: 'audit-trail-activity-log',
  vendors: 'registered-suppliers',
  settings: 'policies-configuration',
  guide: 'user-guide-role-accounts',
  phases: 'phases'
};

export const ProcurementWorkspace: React.FC<Props> = ({
  path,
  company,
  globalQuery,
  onNavigate,
  notify,
  roles,
  currentUser
}) => {
  const [activeTab, setActiveTab] = useState<string>(() => pathToTab(path));

  const switchTab = (tabKey: string) => {
    setActiveTab(tabKey);
    const slug = tabToSlug[tabKey] || tabKey;
    if (onNavigate) {
      onNavigate('/procurement/' + slug);
    }
  };

  // Keep activeTab in sync with browser URL path changes
  useEffect(() => {
    const matched = pathToTab(path);
    setActiveTab(matched);
  }, [path]);
  const [persona, setPersona] = useState<ProcurementPersona>(() => resolveProcurementPersona(currentUser, roles));
  const [settings, setSettings] = useState<ProcurementSettings | null>(null);
  const [categories, setCategories] = useState<PurchaseCategory[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<RoleMatrixItem[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventItem[]>([]);
  const [vendors, setVendors] = useState<VendorDueDiligenceItem[]>([]);
  const [requisitions, setRequisitions] = useState<RequisitionItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize persona based on logged-in user
  useEffect(() => {
    const nextPersona = resolveProcurementPersona(currentUser, roles);
    setPersona(nextPersona);

    const seg = (path || '').split('/')[2];
    if (!seg || seg === 'overview' || seg === 'dashboard') {
      if (nextPersona === 'EMPLOYEE' || nextPersona === 'DEPT_HEAD') {
        setActiveTab('requisitions');
      } else if (nextPersona === 'ADMIN' || nextPersona === 'HIGHER_MGMT' || nextPersona === 'FINANCE') {
        setActiveTab('approvals');
      } else if (nextPersona === 'PROCUREMENT') {
        setActiveTab('comparative');
      } else if (nextPersona === 'STOCK') {
        setActiveTab('receipts');
      }
    }
  }, [currentUser, roles]);

  const loadData = async () => {
    setLoading(true);
    const [st, cats, rls, auds, vnds, reqs] = await Promise.all([
      fetchProcurementSettings(),
      fetchPurchaseCategories(),
      fetchRolesMatrix(),
      fetchAuditEvents(),
      fetchVendors(),
      fetchRequisitions()
    ]);
    setSettings(st);
    setCategories(cats);
    setRoleMatrix(rls);
    setAuditEvents(auds);
    setVendors(vnds);
    setRequisitions(reqs);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const verifiedVendorsCount = (vendors || []).filter(v => v?.verification_status === 'Verified').length;
  const pendingAdminCount = (requisitions || []).filter(r => (r?.current_stage || '').includes('Stage 2') && r?.approval_status === 'Pending Approval').length;
  const pendingHodCount = (requisitions || []).filter(r => (r?.current_stage || '').includes('Stage 1') && r?.approval_status === 'Pending Approval').length;
  const totalCommittedSpend = (requisitions || []).reduce((acc, r) => acc + (Number(r?.estimated_amount) || 0), 0);

  // Filter tabs dynamically based on Persona
  const currentTabs = useMemo(() => {
    switch (persona) {
      case 'EMPLOYEE':
        return [
          { key: 'requisitions', label: 'My Purchase Requests', icon: FileText }
        ];
      case 'DEPT_HEAD':
        return [
          { key: 'requisitions', label: 'Department Requests (To Approve)', icon: FileText }
        ];
      case 'ADMIN':
        return [
          { key: 'requisitions', label: 'Purchase Requests', icon: FileText },
          { key: 'approvals', label: 'Admin Review & Approvals', icon: Building2 },
          { key: 'comparative', label: 'Quotes & Price Comparison', icon: Scale },
          { key: 'orders', label: 'Purchase Orders (PO)', icon: ShoppingBag },
          { key: 'receipts', label: 'Goods Receiving & Inspection', icon: Truck },
          { key: 'matching', label: 'Invoice & Payment Clearance', icon: CreditCard },
          { key: 'inventory', label: 'Central Stores & Inventory', icon: Boxes },
          { key: 'compliance', label: 'Audit Trail & Activity Log', icon: ShieldCheck },
          { key: 'vendors', label: 'Registered Suppliers', icon: Users }
        ];
      case 'PROCUREMENT':
        return [
          { key: 'comparative', label: 'Quotes & Price Comparison', icon: Scale },
          { key: 'orders', label: 'Purchase Orders (PO)', icon: ShoppingBag },
          { key: 'vendors', label: 'Registered Suppliers', icon: Users },
          { key: 'inventory', label: 'Central Stores & Inventory', icon: Boxes },
          { key: 'compliance', label: 'Audit Trail & Activity Log', icon: ShieldCheck }
        ];
      case 'FINANCE':
        return [
          { key: 'approvals', label: 'Approvals & Sign-offs', icon: FileCheck2 },
          { key: 'matching', label: 'Invoice & Payment Clearance', icon: CreditCard },
          { key: 'compliance', label: 'Audit Trail & Activity Log', icon: ShieldCheck }
        ];
      case 'HIGHER_MGMT':
        return [
          { key: 'approvals', label: 'Executive Approvals Desk', icon: ShieldCheck },
          { key: 'compliance', label: 'Audit Trail & Activity Log', icon: ShieldCheck }
        ];
      case 'STOCK':
        return [
          { key: 'receipts', label: 'Goods Receiving & Inspection (GRN)', icon: Truck },
          { key: 'inventory', label: 'Central Stores & Inventory Register', icon: Boxes }
        ];
      case 'SUPERADMIN':
      default:
        return [
          { key: 'requisitions', label: 'Purchase Requests', icon: FileText },
          { key: 'approvals', label: 'Approvals & Sign-offs', icon: FileCheck2 },
          { key: 'comparative', label: 'Quotes & Price Comparison', icon: Scale },
          { key: 'orders', label: 'Purchase Orders (PO)', icon: ShoppingBag },
          { key: 'receipts', label: 'Goods Receiving & Inspection', icon: Truck },
          { key: 'matching', label: 'Invoice & Payment Clearance', icon: CreditCard },
          { key: 'inventory', label: 'Central Stores & Inventory', icon: Boxes },
          { key: 'compliance', label: 'Audit Trail & Activity Log', icon: ShieldCheck },
          { key: 'vendors', label: 'Registered Suppliers', icon: Users }
        ];
    }
  }, [persona]);

  // Role Access Guard: ensure non-superadmins are strictly locked to their allowed tabs
  useEffect(() => {
    const uname = currentUser?.username?.toLowerCase() || '';
    const isActualSuperAdmin = uname === 'khizra' || uname === 'admin_officer';
    const stageRoute = approvalStageForPath(path);
    const authorizedStageRoute = Boolean(stageRoute && PERSONA_APPROVAL_STAGES[persona].includes(stageRoute));
    if (!isActualSuperAdmin && persona !== 'SUPERADMIN') {
      const allowedKeys = currentTabs.map(t => t.key);
      const unauthorizedStageRoute = Boolean(stageRoute && !authorizedStageRoute);
      if (unauthorizedStageRoute || (!allowedKeys.includes(activeTab) && !authorizedStageRoute)) {
        const fallback = allowedKeys[0] || 'requisitions';
        const fallbackPath = '/procurement/' + (tabToSlug[fallback] || fallback);
        if (activeTab !== fallback) setActiveTab(fallback);
        if (activeTab !== fallback || unauthorizedStageRoute) {
          if (onNavigate) {
            onNavigate(fallbackPath);
          }
        }
      }
    }
  }, [persona, activeTab, currentTabs, onNavigate, roles, currentUser, path]);


  return (
    <div className="procWorkspace">
      {/* TAB CONTENTS */}

      {/* Tab: Requisitions (Form 1 & 2) */}
      {activeTab === 'requisitions' && (
        <RequisitionManagementTab
          requisitions={requisitions}
          categories={categories}
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
          persona={persona}
          currentUser={currentUser}
        />
      )}

      {/* Tab: Approval Engine (Stage 1-8 Actions) */}
      {activeTab === 'approvals' && (
        <ApprovalEngineTab
          requisitions={requisitions}
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
          persona={persona}
          currentUser={currentUser}
          initialStageFilter={approvalStageForPath(path)}
        />
      )}

      {/* Tab: Sourcing & Comparative Statement (Stage 3 Form 3) */}
      {activeTab === 'comparative' && (
        <ComparativeStatementTab
          requisitions={requisitions}
          vendors={vendors}
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Purchase Orders (Stage 8 Gate) */}
      {activeTab === 'orders' && (
        <PurchaseOrderTab
          requisitions={requisitions}
          vendors={vendors}
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Goods Receipt & Joint Inspection (Form 8) */}
      {activeTab === 'receipts' && (
        <GoodsReceiptTab
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Three-Way Match & Payments (Stage 9) */}
      {activeTab === 'matching' && (
        <ThreeWayMatchTab
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Inventory & Assets (Stage 9 Capitalisation) */}
      {activeTab === 'inventory' && (
        <InventoryAssetTab
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Compliance & Audit Trail (Phase 10) */}
      {activeTab === 'compliance' && (
        <ComplianceReportTab
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          notify={notify}
          onNavigateToTab={(tab) => switchTab(tab)}
        />
      )}

      {/* Tab: Vendors (Clause 6) */}
      {activeTab === 'vendors' && (
        <VendorManagementTab
          vendors={vendors}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {/* Tab: Roadmap */}
      {activeTab === 'phases' && (
        <div className="card" style={{ padding: '24px' }}>
          <div className="cardHead" style={{ marginBottom: '20px' }}>
            <div>
              <h2>Procurement Module — Development Phases</h2>
              <p>All phases completed — 100% end-to-end P2P workflow implemented.</p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              { phase: 'Phase 0', title: 'Database Design & Implementation', status: 'Completed', note: 'All 26 procurement tables + 97 ERP tables verified in PostgreSQL 16.' },
              { phase: 'Phase 1', title: 'Procurement Foundation & Configuration', status: 'Completed', note: 'Settings, Categories, Roles Matrix, SoD Validation & Workspace Shell established.' },
              { phase: 'Phase 2', title: 'Vendor Management & Due Diligence', status: 'Completed', note: 'Supplier KYC, Bank Account Verification (own legal name), CNIC/NTN verification.' },
              { phase: 'Phase 3', title: 'Purchase Requisition Management', status: 'Completed', note: 'Purchase Requisition Form 1, Specs, Budgets, and Admin Review Form 2.' },
              { phase: 'Phase 4', title: 'Configurable Approval Engine', status: 'Completed', note: '9-Stage Forward and Reverse Workflow, Higher Management Signatures, and SLA tracking.' },
              { phase: 'Phase 5', title: 'RFQ, Quotations & Comparative Statement', status: 'Completed', note: 'At least 3 written quotations, comparative statement Form 3, market price benchmark.' },
              { phase: 'Phase 6', title: 'Purchase Order Management', status: 'Completed', note: 'PO issuance, Clause 8.4 Stage 8 Approval Gate, standard BuyingRecord integration, and print formatting.' },
              { phase: 'Phase 7', title: 'Goods Receipt & Service Completion', status: 'Completed', note: 'Joint physical inspection Form 8, GRNs, Service Completion Certificates (SCC), partial/rejected goods tracking.' },
              { phase: 'Phase 8', title: 'Invoice Verification, Three-Way Match & Payments', status: 'Completed', note: 'Three-Way Match (PO ⟷ GRN/SCC ⟷ Invoice), price/qty tolerance, Clause 6.2 bank title check, payment release.' },
              { phase: 'Phase 9', title: 'Inventory & Asset Capitalisation', status: 'Completed', note: 'stock_ledger_entries posting for revenue items and public.assets capitalisation for Capex items.' },
              { phase: 'Phase 10', title: 'Compliance Audit Trail, Reports & QA', status: 'Completed', note: 'End-to-end 10-stage P2P audit trace dossier, simplified 4-step flow, printable SOP ARG-SOP-PRC-001 compliance certificates.' }
            ].map(p => (
              <div key={p.phase} className="procPhaseRow">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="procPhaseTag">{p.phase}</span>
                    <span className="procPhaseTitle">{p.title}</span>
                  </div>
                  <span className="procPhaseNote">{p.note}</span>
                </div>
                <ProcurementStatusBadge status={p.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab: SOP Guide & Demo Hub */}
      {activeTab === 'guide' && (
        <SopGuideTab
          onSwitchPersona={(p) => {
            setPersona(p as any);
            notify(`Switched preview view to ${p}`);
          }}
          notify={notify}
        />
      )}

      {/* Fallback View for Any Unrecognized Tab (Never blank) */}
      {!['overview', 'requisitions', 'approvals', 'comparative', 'orders', 'receipts', 'matching', 'inventory', 'compliance', 'vendors', 'settings', 'phases', 'guide'].includes(activeTab) && (
        <RequisitionManagementTab
          requisitions={requisitions}
          categories={categories}
          company={company || settings?.company || 'Al-Rahim Group of Companies'}
          onRefresh={loadData}
          notify={notify}
          persona={persona}
          currentUser={currentUser}
        />
      )}
    </div>
  );
};
