export const crmNavigation = [
  { label: 'Overview', path: '/crm/dashboard' },
  { label: 'Leads', path: '/crm/lead' },
  { label: 'Deals', path: '/crm/opportunity' },
  { label: 'Customers', path: '/crm/customer' },
  { label: 'Activities', path: '/crm/activity' },
  { label: 'Service', path: '/crm/service-request' },
  { label: 'Reports', path: '/crm/reports' },
  { label: 'More', path: '/crm/more' },
];

export const crmGroups = [
  { title: 'People & relationships', description: 'Contacts, prospects and customer agreements.', kinds: ['contact', 'prospect', 'contract'] },
  { title: 'Activities & communication', description: 'Appointments and recorded conversations.', kinds: ['appointment', 'communication'] },
  { title: 'Customer service', description: 'Scheduled maintenance, completed visits and warranty support.', kinds: ['maintenance-schedule', 'maintenance-visit', 'warranty-claim'] },
  { title: 'Marketing', description: 'Campaign records, audience lists and message drafts.', kinds: ['campaign', 'email-campaign', 'email-group', 'sms-center', 'sms-log'] },
  { title: 'CRM setup', description: 'Reusable options and CRM preferences.', kinds: ['territory', 'customer-group', 'sales-person', 'sales-stage', 'lead-source', 'crm-settings', 'sms-settings'] },
];

// Preserve every unique destination from the original CRM menu.
export const legacyReports: Record<string, string> = {
  'sales-analytics': 'Sales analytics',
  'lead-details': 'Lead details',
  'sales-pipeline-analytics': 'Sales pipeline analytics',
  'opportunity-summary-by-sales-stage': 'Opportunity summary by sales stage',
  'prospects-engaged-but-not-converted': 'Prospects engaged but not converted',
  'first-response-time-for-opportunity': 'First response time for opportunity',
  'campaign-efficiency': 'Campaign efficiency',
  'lead-owner-efficiency': 'Lead owner efficiency',
};
export function crmSection(kind: string) {
  if (['dashboard', 'home', 'overview'].includes(kind)) return 'Overview';
  if (kind === 'lead') return 'Leads';
  if (['opportunity', 'sales-funnel'].includes(kind)) return 'Deals';
  if (['customer', 'contact', 'contract', 'prospect'].includes(kind)) return 'Customers';
  if (['activity', 'appointment', 'communication'].includes(kind)) return 'Activities';
  if (['service-request', 'maintenance-schedule', 'maintenance-visit', 'warranty-claim'].includes(kind)) return 'Service';
  if (kind === 'reports' || legacyReports[kind]) return 'Reports';
  return 'More';
}
