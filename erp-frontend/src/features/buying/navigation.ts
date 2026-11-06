export const buyingNavigation = [
  ['Dashboard', 'dashboard'], ['Suppliers', 'supplier'], ['Material Requests', 'material-request'],
  ['Requests for Quotation', 'request-for-quotation'], ['Supplier Quotations', 'supplier-quotation'],
  ['Purchase Orders', 'purchase-order'], ['Purchase Receipts', 'purchase-receipt'],
  ['Purchase Invoices', 'purchase-invoice'], ['Purchase Returns', 'purchase-return'], ['Debit Notes', 'debit-note'],
  ['Supplier Scorecards', 'supplier-scorecard'], ['Masters', 'masters'], ['Reports', 'reports'], ['Buying Settings', 'settings'],
].map(([label, key]) => ({ label, key, path: '/buying/' + key }));

export function buyingSection(key: string) {
  return buyingNavigation.find(n => n.key === key)?.label || key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
