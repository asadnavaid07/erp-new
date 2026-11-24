export type RoleName =
  | 'CEO'
  | 'ADMIN'
  | 'CFO'
  | 'EMPLOYEE'
  | 'HR_OFFICER'
  | 'FINANCE_HEAD'
  | 'FINANCE_EMPLOYEE'
  | 'SALES_HEAD'
  | 'SALES_EMPLOYEE'
  | 'BUYING_HEAD'
  | 'BUYING_EMPLOYEE'
  | 'STOCK_HEAD'
  | 'STOCK_EMPLOYEE'
  | 'MANUFACTURING_HEAD'
  | 'MANUFACTURING_EMPLOYEE'
  | 'SUPPORT_HEAD'
  | 'SUPPORT_EMPLOYEE';

export const MODULE_DEPARTMENT: Record<string, string> = {
  financial_reports: 'FINANCE',
  banking: 'FINANCE',
  invoicing: 'FINANCE',
  payments: 'FINANCE',
  assets: 'FINANCE',
  selling: 'SALES',
  crm: 'SALES',
  buying: 'BUYING',
  procurement: 'BUYING',
  stock: 'STOCK',
  manufacturing: 'MANUFACTURING',
  quality: 'MANUFACTURING',
  support: 'SUPPORT',
  erpnext_settings: 'ADMIN',
  arg_projects: 'PROJECTS',
  other_tools: 'TOOLS',
};

export function isSuperAdmin(roles: string[] = []): boolean {
  return roles.includes('CEO') || roles.includes('ADMIN');
}

/**
 * High-level executive dashboard (/dashboard, /overview) access.
 * Restricted strictly to CEO, Admin, CFO, Finance Head, and Department Heads.
 * Standard departmental employees are barred and redirected to their operational workspace.
 */
export function canAccessDashboard(roles: string[] = []): boolean {
  if (isSuperAdmin(roles)) return true;
  if (roles.includes('CFO') || roles.includes('FINANCE_HEAD')) return true;
  return roles.some(r => r.endsWith('_HEAD'));
}

/**
 * Returns the default authorized landing page when a user signs in or is redirected
 * from an unauthorized screen.
 */
export function getDefaultRouteForUser(roles: string[] = []): string {
  if (canAccessDashboard(roles)) return '/dashboard';
  if (roles.includes('FINANCE_EMPLOYEE')) return '/financial-reports';
  if (roles.includes('HR_OFFICER')) return '/hr';
  if (roles.includes('BUYING_EMPLOYEE')) return '/procurement';
  if (roles.includes('STOCK_EMPLOYEE')) return '/procurement';
  if (roles.includes('MANUFACTURING_EMPLOYEE')) return '/manufacturing';
  if (roles.includes('SALES_EMPLOYEE')) return '/crm';
  if (roles.includes('SUPPORT_EMPLOYEE')) return '/support';
  return '/hr/my-staff-portal';
}

export function canAccessMyCash(roles: string[] = []): boolean {
  // CFO, CEO, and ADMIN do not use personal employee My Cash wallets
  if (roles.includes('CEO') || roles.includes('ADMIN') || roles.includes('CFO') || roles.includes('FINANCE_HEAD')) {
    return false;
  }
  return roles.includes('EMPLOYEE') || roles.some(r => r.endsWith('_EMPLOYEE') || r.endsWith('_HEAD'));
}

export function isHeadOfDepartment(roles: string[] = [], department?: string): boolean {
  if (isSuperAdmin(roles)) return true;
  if (!department) {
    return roles.some(r => r.endsWith('_HEAD') || r === 'CFO');
  }
  const normalized = department.toUpperCase();
  if (normalized === 'FINANCE') {
    return roles.includes('FINANCE_HEAD') || roles.includes('CFO');
  }
  return roles.includes(`${normalized}_HEAD`);
}

/**
 * Evaluates whether a set of user roles has permission to view a workspace module.
 * Enforces strict departmental isolation and zero visual cross-contamination.
 */
export function canAccessModule(roles: string[] = [], moduleKey: string): boolean {
  if (isSuperAdmin(roles)) return true;

  // Settings is strictly for CEO / Admin
  if (moduleKey === 'erpnext_settings') return false;

  // Other tools (VoiceScribe) strictly for HR Officer and Admins
  if (moduleKey === 'other_tools') {
    return roles.includes('HR_OFFICER');
  }

  // ARG Projects for Department Heads and Admins
  if (moduleKey === 'arg_projects') {
    return roles.some(r => r.endsWith('_HEAD') || r === 'CFO');
  }

  // Procurement and HR portal are accessible to all authenticated ERP staff
  // (Internal sub-screens are filtered based on role)
  if (moduleKey === 'procurement' || moduleKey === 'hr') {
    return true;
  }

  const dept = MODULE_DEPARTMENT[moduleKey];
  if (!dept) return false;

  switch (dept) {
    case 'FINANCE':
      // Banking is sensitive; restricted to Finance Head, CFO, or Admin
      if (moduleKey === 'banking') {
        return roles.includes('FINANCE_HEAD') || roles.includes('CFO');
      }
      return roles.includes('FINANCE_HEAD') || roles.includes('FINANCE_EMPLOYEE') || roles.includes('CFO');

    case 'SALES':
      return roles.includes('SALES_HEAD') || roles.includes('SALES_EMPLOYEE');

    case 'BUYING':
      return roles.includes('BUYING_HEAD') || roles.includes('BUYING_EMPLOYEE');

    case 'STOCK':
      return roles.includes('STOCK_HEAD') || roles.includes('STOCK_EMPLOYEE') || roles.includes('BUYING_HEAD');

    case 'MANUFACTURING':
      return roles.includes('MANUFACTURING_HEAD') || roles.includes('MANUFACTURING_EMPLOYEE');

    case 'SUPPORT':
      return roles.includes('SUPPORT_HEAD') || roles.includes('SUPPORT_EMPLOYEE');

    default:
      return false;
  }
}

export function canPerformAction(
  roles: string[] = [],
  action: 'APPROVE' | 'EXPORT' | 'DELETE' | 'CREATE',
  moduleKey?: string
): boolean {
  if (isSuperAdmin(roles)) return true;

  const dept = moduleKey ? MODULE_DEPARTMENT[moduleKey] : undefined;

  switch (action) {
    case 'APPROVE':
    case 'DELETE':
      // Only Department Heads or Super Admin can approve/delete
      return isHeadOfDepartment(roles, dept);

    case 'EXPORT':
      // HODs and Admins can export reports; employees can only view
      return isHeadOfDepartment(roles, dept);

    case 'CREATE':
      // Both HOD and Employees can create drafts within their permitted department
      return moduleKey ? canAccessModule(roles, moduleKey) : true;

    default:
      return false;
  }
}

export function getRoleDisplayBadge(roles: string[] = []): { title: string; subtitle: string; isHead: boolean } {
  if (roles.includes('CEO')) return { title: 'CEO', subtitle: 'Chief Executive Officer', isHead: true };
  if (roles.includes('ADMIN')) return { title: 'System Admin', subtitle: 'Full System Access', isHead: true };
  if (roles.includes('HR_OFFICER')) return { title: 'HR Officer', subtitle: 'Human Resources & People Operations', isHead: true };
  if (roles.includes('CFO') || roles.includes('FINANCE_HEAD')) return { title: 'Finance Head', subtitle: 'Accounts & Finance', isHead: true };
  if (roles.includes('SALES_HEAD')) return { title: 'Sales Head', subtitle: 'Sales & Commercial', isHead: true };
  if (roles.includes('BUYING_HEAD')) return { title: 'Procurement Head', subtitle: 'Purchasing & Buying', isHead: true };
  if (roles.includes('STOCK_HEAD')) return { title: 'Warehouse Head', subtitle: 'Inventory & Stock', isHead: true };
  if (roles.includes('MANUFACTURING_HEAD')) return { title: 'Production Head', subtitle: 'Manufacturing & Plant', isHead: true };
  if (roles.includes('SUPPORT_HEAD')) return { title: 'Support Head', subtitle: 'Customer Support', isHead: true };

  if (roles.includes('FINANCE_EMPLOYEE')) return { title: 'Finance Officer', subtitle: 'Accounts Department', isHead: false };
  if (roles.includes('SALES_EMPLOYEE')) return { title: 'Sales Executive', subtitle: 'Sales Department', isHead: false };
  if (roles.includes('BUYING_EMPLOYEE')) return { title: 'Purchase Officer', subtitle: 'Procurement Department', isHead: false };
  if (roles.includes('STOCK_EMPLOYEE')) return { title: 'Store Keeper', subtitle: 'Warehouse Department', isHead: false };
  if (roles.includes('MANUFACTURING_EMPLOYEE')) return { title: 'Production Supervisor', subtitle: 'Manufacturing Floor', isHead: false };
  if (roles.includes('SUPPORT_EMPLOYEE')) return { title: 'Support Agent', subtitle: 'Customer Support', isHead: false };
  if (roles.includes('EMPLOYEE')) return { title: 'ERP Employee', subtitle: 'Standard Staff', isHead: false };

  return { title: 'ERP User', subtitle: roles.join(', ') || 'User', isHead: false };
}
