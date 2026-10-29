# Screen inventory

Generated from the 14 `backend/erpnext/workspace_sidebar/*.json` definitions and source tree counts. This records linked screens as route candidates; inspect each referenced source file for conditional fields/actions before calling an item complete.

| Module | Screen / menu link | Existing route pattern | Parent | Key source evidence | Planned route | Status |
|---|---|---|---|---|---|---|
| Assets | Home | Workspace: Assets | Assets workspace | `backend/erpnext/workspace_sidebar/assets.json` | `/assets/home` | In progress |
| Assets | Dashboard | Dashboard: Asset | Assets workspace | `backend/erpnext/workspace_sidebar/assets.json` | `/assets/dashboard` | In progress |
| Assets | Asset | DocType: Asset | Assets workspace | `frontend/erpnext/**/doctype/asset/*` | `/assets/asset` | In progress |
| Assets | Depreciation Schedule | DocType: Asset Depreciation Schedule | Assets workspace | `frontend/erpnext/**/doctype/asset_depreciation_schedule/*` | `/assets/depreciation-schedule` | In progress |
| Assets | Asset Capitalization | DocType: Asset Capitalization | Assets workspace | `frontend/erpnext/**/doctype/asset_capitalization/*` | `/assets/asset-capitalization` | In progress |
| Assets | Asset Movement | DocType: Asset Movement | Assets workspace | `frontend/erpnext/**/doctype/asset_movement/*` | `/assets/asset-movement` | In progress |
| Assets | Asset Maintenance Team | DocType: Asset Maintenance Team | Assets workspace | `frontend/erpnext/**/doctype/asset_maintenance_team/*` | `/assets/asset-maintenance-team` | In progress |
| Assets | Asset Maintenance | DocType: Asset Maintenance | Assets workspace | `frontend/erpnext/**/doctype/asset_maintenance/*` | `/assets/asset-maintenance` | In progress |
| Assets | Asset Maintenance Log | DocType: Asset Maintenance Log | Assets workspace | `frontend/erpnext/**/doctype/asset_maintenance_log/*` | `/assets/asset-maintenance-log` | In progress |
| Assets | Asset Value Adjustment | DocType: Asset Value Adjustment | Assets workspace | `frontend/erpnext/**/doctype/asset_value_adjustment/*` | `/assets/asset-value-adjustment` | In progress |
| Assets | Asset Repair | DocType: Asset Repair | Assets workspace | `frontend/erpnext/**/doctype/asset_repair/*` | `/assets/asset-repair` | In progress |
| Assets | Fixed Asset Register | Report: Fixed Asset Register | Assets workspace | `frontend/erpnext/**/report/fixed_asset_register/*` | `/assets/fixed-asset-register` | In progress |
| Assets | Asset Depreciation Ledger | Report: Asset Depreciation Ledger | Assets workspace | `frontend/erpnext/**/report/asset_depreciation_ledger/*` | `/assets/asset-depreciation-ledger` | In progress |
| Assets | Asset Depreciations and Balances | Report: Asset Depreciations and Balances | Assets workspace | `frontend/erpnext/**/report/asset_depreciations_and_balances/*` | `/assets/asset-depreciations-and-balances` | In progress |
| Assets | Asset Maintenance | Report: Asset Maintenance | Assets workspace | `frontend/erpnext/**/report/asset_maintenance/*` | `/assets/asset-maintenance` | In progress |
| Assets | Asset Activity | Report: Asset Activity | Assets workspace | `frontend/erpnext/**/report/asset_activity/*` | `/assets/asset-activity` | In progress |
| Assets | Item | DocType: Item | Assets workspace | `frontend/erpnext/**/doctype/item/*` | `/assets/item` | In progress |
| Assets | Asset Category | DocType: Asset Category | Assets workspace | `frontend/erpnext/**/doctype/asset_category/*` | `/assets/asset-category` | In progress |
| Assets | Location | DocType: Location | Assets workspace | `frontend/erpnext/**/doctype/location/*` | `/assets/location` | In progress |
| Assets | Settings | DocType: Accounts Settings | Assets workspace | `frontend/erpnext/**/doctype/accounts_settings/*` | `/assets/settings` | In progress |
| Buying | Home | Workspace: Buying | Buying workspace | `backend/erpnext/workspace_sidebar/buying.json` | `/buying/home` | In progress |
| Buying | Dashboard | Dashboard: Buying | Buying workspace | `backend/erpnext/workspace_sidebar/buying.json` | `/buying/dashboard` | In progress |
| Buying | Material Request | DocType: Material Request | Buying workspace | `frontend/erpnext/**/doctype/material_request/*` | `/buying/material-request` | In progress |
| Buying | Request for Quotation | DocType: Request for Quotation | Buying workspace | `frontend/erpnext/**/doctype/request_for_quotation/*` | `/buying/request-for-quotation` | In progress |
| Buying | Supplier Quotation | DocType: Supplier Quotation | Buying workspace | `frontend/erpnext/**/doctype/supplier_quotation/*` | `/buying/supplier-quotation` | In progress |
| Buying | Purchase Order | DocType: Purchase Order | Buying workspace | `frontend/erpnext/**/doctype/purchase_order/*` | `/buying/purchase-order` | In progress |
| Buying | Purchase Invoice | DocType: Purchase Invoice | Buying workspace | `frontend/erpnext/**/doctype/purchase_invoice/*` | `/buying/purchase-invoice` | In progress |
| Buying | Supplier | DocType: Supplier | Buying workspace | `frontend/erpnext/**/doctype/supplier/*` | `/buying/supplier` | In progress |
| Buying | Supplier Group | DocType: Supplier Group | Buying workspace | `frontend/erpnext/**/doctype/supplier_group/*` | `/buying/supplier-group` | In progress |
| Buying | Item | DocType: Item | Buying workspace | `frontend/erpnext/**/doctype/item/*` | `/buying/item` | In progress |
| Buying | Price List | DocType: Price List | Buying workspace | `frontend/erpnext/**/doctype/price_list/*` | `/buying/price-list` | In progress |
| Buying | Address | DocType: Address | Buying workspace | `frontend/erpnext/**/doctype/address/*` | `/buying/address` | In progress |
| Buying | Contacts | DocType: Contact | Buying workspace | `frontend/erpnext/**/doctype/contact/*` | `/buying/contacts` | In progress |
| Buying | Supplier Scorecard | DocType: Supplier Scorecard | Buying workspace | `frontend/erpnext/**/doctype/supplier_scorecard/*` | `/buying/supplier-scorecard` | In progress |
| Buying | Supplier Scorecard Criteria | DocType: Supplier Scorecard Criteria | Buying workspace | `frontend/erpnext/**/doctype/supplier_scorecard_criteria/*` | `/buying/supplier-scorecard-criteria` | In progress |
| Buying | Supplier Scorecard Variable | DocType: Supplier Scorecard Variable | Buying workspace | `frontend/erpnext/**/doctype/supplier_scorecard_variable/*` | `/buying/supplier-scorecard-variable` | In progress |
| Buying | Supplier Scorecard Standing | DocType: Supplier Scorecard Standing | Buying workspace | `frontend/erpnext/**/doctype/supplier_scorecard_standing/*` | `/buying/supplier-scorecard-standing` | In progress |
| Buying | Purchase Analytics | Report: Purchase Analytics | Buying workspace | `frontend/erpnext/**/report/purchase_analytics/*` | `/buying/purchase-analytics` | In progress |
| Buying | Purchase Order Analysis | Report: Purchase Order Analysis | Buying workspace | `frontend/erpnext/**/report/purchase_order_analysis/*` | `/buying/purchase-order-analysis` | In progress |
| Buying | Requested Items to Order and Receive | Report: Requested Items to Order and Receive | Buying workspace | `frontend/erpnext/**/report/requested_items_to_order_and_receive/*` | `/buying/requested-items-to-order-and-receive` | In progress |
| Buying | Items To Be Requested | Report: Items To Be Requested | Buying workspace | `frontend/erpnext/**/report/items_to_be_requested/*` | `/buying/items-to-be-requested` | In progress |
| Buying | Item-wise Purchase History | Report: Item-wise Purchase History | Buying workspace | `frontend/erpnext/**/report/item-wise_purchase_history/*` | `/buying/item-wise-purchase-history` | In progress |
| Buying | Purchase Receipt Trends  | Report: Purchase Receipt Trends | Buying workspace | `frontend/erpnext/**/report/purchase_receipt_trends/*` | `/buying/purchase-receipt-trends` | In progress |
| Buying | Purchase Invoice Trends | Report: Purchase Invoice Trends | Buying workspace | `frontend/erpnext/**/report/purchase_invoice_trends/*` | `/buying/purchase-invoice-trends` | In progress |
| Buying | Purchase Order Trends | Report: Purchase Order Trends | Buying workspace | `frontend/erpnext/**/report/purchase_order_trends/*` | `/buying/purchase-order-trends` | In progress |
| Buying | Procurement Tracker | Report: Procurement Tracker | Buying workspace | `frontend/erpnext/**/report/procurement_tracker/*` | `/buying/procurement-tracker` | In progress |
| Buying | Item Wise Consumption | Report: Item Wise Consumption | Buying workspace | `frontend/erpnext/**/report/item_wise_consumption/*` | `/buying/item-wise-consumption` | In progress |
| Buying | Supplier Quotation Comparison | Report: Supplier Quotation Comparison | Buying workspace | `frontend/erpnext/**/report/supplier_quotation_comparison/*` | `/buying/supplier-quotation-comparison` | In progress |
| Buying | Supplier Addresses And Contacts | Report: Address And Contacts | Buying workspace | `frontend/erpnext/**/report/address_and_contacts/*` | `/buying/supplier-addresses-and-contacts` | In progress |
| Buying | Settings | DocType: Buying Settings | Buying workspace | `frontend/erpnext/**/doctype/buying_settings/*` | `/buying/settings` | In progress |
| CRM | Home | Dashboard: CRM | CRM workspace | `backend/erpnext/workspace_sidebar/crm.json` | `/crm/home` | In progress |
| CRM | Lead | DocType: Lead | CRM workspace | `frontend/erpnext/**/doctype/lead/*` | `/crm/lead` | In progress |
| CRM | Opportunity | DocType: Opportunity | CRM workspace | `frontend/erpnext/**/doctype/opportunity/*` | `/crm/opportunity` | In progress |
| CRM | Customer | DocType: Customer | CRM workspace | `frontend/erpnext/**/doctype/customer/*` | `/crm/customer` | In progress |
| CRM | Sales Analytics | Report: Sales Analytics | CRM workspace | `frontend/erpnext/**/report/sales_analytics/*` | `/crm/sales-analytics` | In progress |
| CRM | Lead Details | Report: Lead Details | CRM workspace | `frontend/erpnext/**/report/lead_details/*` | `/crm/lead-details` | In progress |
| CRM | Sales Pipeline Analytics | Report: Sales Pipeline Analytics | CRM workspace | `frontend/erpnext/**/report/sales_pipeline_analytics/*` | `/crm/sales-pipeline-analytics` | In progress |
| CRM | Opportunity Summary by Sales Stage | Report: Opportunity Summary by Sales Stage | CRM workspace | `frontend/erpnext/**/report/opportunity_summary_by_sales_stage/*` | `/crm/opportunity-summary-by-sales-stage` | In progress |
| CRM | Sales Funnel | Page: sales-funnel | CRM workspace | `backend/erpnext/workspace_sidebar/crm.json` | `/crm/sales-funnel` | In progress |
| CRM | Prospects Engaged But Not Converted | Report: Prospects Engaged But Not Converted | CRM workspace | `frontend/erpnext/**/report/prospects_engaged_but_not_converted/*` | `/crm/prospects-engaged-but-not-converted` | In progress |
| CRM | First Response Time for Opportunity | Report: First Response Time for Opportunity | CRM workspace | `frontend/erpnext/**/report/first_response_time_for_opportunity/*` | `/crm/first-response-time-for-opportunity` | In progress |
| CRM | Campaign Efficiency | Report: Campaign Efficiency | CRM workspace | `frontend/erpnext/**/report/campaign_efficiency/*` | `/crm/campaign-efficiency` | In progress |
| CRM | Lead Owner Efficiency | Report: Lead Owner Efficiency | CRM workspace | `frontend/erpnext/**/report/lead_owner_efficiency/*` | `/crm/lead-owner-efficiency` | In progress |
| CRM | Maintenance Schedule | DocType: Maintenance Schedule | CRM workspace | `frontend/erpnext/**/doctype/maintenance_schedule/*` | `/crm/maintenance-schedule` | In progress |
| CRM | Maintenance Visit | DocType: Maintenance Visit | CRM workspace | `frontend/erpnext/**/doctype/maintenance_visit/*` | `/crm/maintenance-visit` | In progress |
| CRM | Warranty Claim | DocType: Warranty Claim | CRM workspace | `frontend/erpnext/**/doctype/warranty_claim/*` | `/crm/warranty-claim` | In progress |
| CRM | Lead | DocType: Lead | CRM workspace | `frontend/erpnext/**/doctype/lead/*` | `/crm/lead` | In progress |
| CRM | Opportunity | DocType: Opportunity | CRM workspace | `frontend/erpnext/**/doctype/opportunity/*` | `/crm/opportunity` | In progress |
| CRM | Customer | DocType: Customer | CRM workspace | `frontend/erpnext/**/doctype/customer/*` | `/crm/customer` | In progress |
| CRM | Contract | DocType: Contract | CRM workspace | `frontend/erpnext/**/doctype/contract/*` | `/crm/contract` | In progress |
| CRM | Appointment | DocType: Appointment | CRM workspace | `frontend/erpnext/**/doctype/appointment/*` | `/crm/appointment` | In progress |
| CRM | Communication | DocType: Communication | CRM workspace | `frontend/erpnext/**/doctype/communication/*` | `/crm/communication` | In progress |
| CRM | Campaign | DocType: Campaign | CRM workspace | `frontend/erpnext/**/doctype/campaign/*` | `/crm/campaign` | In progress |
| CRM | Email Campaign | DocType: Email Campaign | CRM workspace | `frontend/erpnext/**/doctype/email_campaign/*` | `/crm/email-campaign` | In progress |
| CRM | SMS Center | DocType: SMS Center | CRM workspace | `frontend/erpnext/**/doctype/sms_center/*` | `/crm/sms-center` | In progress |
| CRM | SMS Log | DocType: SMS Log | CRM workspace | `frontend/erpnext/**/doctype/sms_log/*` | `/crm/sms-log` | In progress |
| CRM | Email Group | DocType: Email Group | CRM workspace | `frontend/erpnext/**/doctype/email_group/*` | `/crm/email-group` | In progress |
| CRM | Territory | DocType: Territory | CRM workspace | `frontend/erpnext/**/doctype/territory/*` | `/crm/territory` | In progress |
| CRM | Customer Group | DocType: Customer Group | CRM workspace | `frontend/erpnext/**/doctype/customer_group/*` | `/crm/customer-group` | In progress |
| CRM | Contact | DocType: Contact | CRM workspace | `frontend/erpnext/**/doctype/contact/*` | `/crm/contact` | In progress |
| CRM | Prospect | DocType: Prospect | CRM workspace | `frontend/erpnext/**/doctype/prospect/*` | `/crm/prospect` | In progress |
| CRM | Sales Person | DocType: Sales Person | CRM workspace | `frontend/erpnext/**/doctype/sales_person/*` | `/crm/sales-person` | In progress |
| CRM | Sales Stage | DocType: Sales Stage | CRM workspace | `frontend/erpnext/**/doctype/sales_stage/*` | `/crm/sales-stage` | In progress |
| CRM | Lead Source | DocType: UTM Source | CRM workspace | `frontend/erpnext/**/doctype/utm_source/*` | `/crm/lead-source` | In progress |
| CRM | CRM Settings | DocType: CRM Settings | CRM workspace | `frontend/erpnext/**/doctype/crm_settings/*` | `/crm/crm-settings` | In progress |
| CRM | SMS Settings | DocType: SMS Settings | CRM workspace | `frontend/erpnext/**/doctype/sms_settings/*` | `/crm/sms-settings` | In progress |
| ERPNext Settings | Global Defaults | DocType: Global Defaults | ERPNext Settings workspace | `frontend/erpnext/**/doctype/global_defaults/*` | `/erpnext_settings/global-defaults` | In progress |
| ERPNext Settings | System Settings | DocType: System Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/system_settings/*` | `/erpnext_settings/system-settings` | In progress |
| ERPNext Settings | Accounts Settings | DocType: Accounts Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/accounts_settings/*` | `/erpnext_settings/accounts-settings` | In progress |
| ERPNext Settings | POS Settings | DocType: POS Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/pos_settings/*` | `/erpnext_settings/pos-settings` | In progress |
| ERPNext Settings | Selling Settings | DocType: Selling Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/selling_settings/*` | `/erpnext_settings/selling-settings` | In progress |
| ERPNext Settings | Buying Settings | DocType: Buying Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/buying_settings/*` | `/erpnext_settings/buying-settings` | In progress |
| ERPNext Settings | Stock Settings | DocType: Stock Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/stock_settings/*` | `/erpnext_settings/stock-settings` | In progress |
| ERPNext Settings | Manufacturing Settings | DocType: Manufacturing Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/manufacturing_settings/*` | `/erpnext_settings/manufacturing-settings` | In progress |
| ERPNext Settings | Projects Settings | DocType: Projects Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/projects_settings/*` | `/erpnext_settings/projects-settings` | In progress |
| ERPNext Settings | CRM Settings | DocType: CRM Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/crm_settings/*` | `/erpnext_settings/crm-settings` | In progress |
| ERPNext Settings | Support Settings | DocType: Support Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/support_settings/*` | `/erpnext_settings/support-settings` | In progress |
| ERPNext Settings | Subscription Settings | DocType: Subscription Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/subscription_settings/*` | `/erpnext_settings/subscription-settings` | In progress |
| ERPNext Settings | Item Variant Settings | DocType: Item Variant Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/item_variant_settings/*` | `/erpnext_settings/item-variant-settings` | In progress |
| ERPNext Settings | Delivery Settings | DocType: Delivery Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/delivery_settings/*` | `/erpnext_settings/delivery-settings` | In progress |
| ERPNext Settings | Currency Exchange Settings | DocType: Currency Exchange Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/currency_exchange_settings/*` | `/erpnext_settings/currency-exchange-settings` | In progress |
| ERPNext Settings | Appointment Booking Settings | DocType: Appointment Booking Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/appointment_booking_settings/*` | `/erpnext_settings/appointment-booking-settings` | In progress |
| ERPNext Settings | Stock Reposting Settings | DocType: Stock Reposting Settings | ERPNext Settings workspace | `frontend/erpnext/**/doctype/stock_reposting_settings/*` | `/erpnext_settings/stock-reposting-settings` | In progress |
| Financial Reports | Balance Sheet | Report: Balance Sheet | Financial Reports workspace | `frontend/erpnext/**/report/balance_sheet/*` | `/financial_reports/balance-sheet` | In progress |
| Financial Reports | Profit and Loss | Report: Profit and Loss Statement | Financial Reports workspace | `frontend/erpnext/**/report/profit_and_loss_statement/*` | `/financial_reports/profit-and-loss` | In progress |
| Financial Reports | Cash Flow | Report: Cash Flow | Financial Reports workspace | `frontend/erpnext/**/report/cash_flow/*` | `/financial_reports/cash-flow` | In progress |
| Financial Reports | Trial Balance | Report: Trial Balance | Financial Reports workspace | `frontend/erpnext/**/report/trial_balance/*` | `/financial_reports/trial-balance` | In progress |
| Financial Reports | Consolidated Report | Report: Consolidated Financial Statement | Financial Reports workspace | `frontend/erpnext/**/report/consolidated_financial_statement/*` | `/financial_reports/consolidated-report` | In progress |
| Financial Reports | Custom Financial Statement | Report: Custom Financial Statement | Financial Reports workspace | `frontend/erpnext/**/report/custom_financial_statement/*` | `/financial_reports/custom-financial-statement` | In progress |
| Financial Reports | Financial Report Template | DocType: Financial Report Template | Financial Reports workspace | `frontend/erpnext/**/doctype/financial_report_template/*` | `/financial_reports/financial-report-template` | In progress |
| Financial Reports | General Ledger | Report: General Ledger | Financial Reports workspace | `frontend/erpnext/**/report/general_ledger/*` | `/financial_reports/general-ledger` | In progress |
| Financial Reports | Customer Ledger | Report: Customer Ledger Summary | Financial Reports workspace | `frontend/erpnext/**/report/customer_ledger_summary/*` | `/financial_reports/customer-ledger` | In progress |
| Financial Reports | Supplier Ledger | Report: Supplier Ledger Summary | Financial Reports workspace | `frontend/erpnext/**/report/supplier_ledger_summary/*` | `/financial_reports/supplier-ledger` | In progress |
| Financial Reports | Accounts Receivable | Report: Accounts Receivable | Financial Reports workspace | `frontend/erpnext/**/report/accounts_receivable/*` | `/financial_reports/accounts-receivable` | In progress |
| Financial Reports | Accounts Payable | Report: Accounts Payable | Financial Reports workspace | `frontend/erpnext/**/report/accounts_payable/*` | `/financial_reports/accounts-payable` | In progress |
| Financial Reports | AR Summary | Report: Accounts Receivable Summary | Financial Reports workspace | `frontend/erpnext/**/report/accounts_receivable_summary/*` | `/financial_reports/ar-summary` | In progress |
| Financial Reports | AP Summary | Report: Accounts Payable Summary | Financial Reports workspace | `frontend/erpnext/**/report/accounts_payable_summary/*` | `/financial_reports/ap-summary` | In progress |
| Financial Reports | Sales Register | Report: Sales Register | Financial Reports workspace | `frontend/erpnext/**/report/sales_register/*` | `/financial_reports/sales-register` | In progress |
| Financial Reports | Purchase Register | Report: Purchase Register | Financial Reports workspace | `frontend/erpnext/**/report/purchase_register/*` | `/financial_reports/purchase-register` | In progress |
| Financial Reports | Item-wise sales Register | Report: Item-wise Sales Register | Financial Reports workspace | `frontend/erpnext/**/report/item-wise_sales_register/*` | `/financial_reports/item-wise-sales-register` | In progress |
| Financial Reports | Item-wise Purchase Register | Report: Item-wise Purchase Register | Financial Reports workspace | `frontend/erpnext/**/report/item-wise_purchase_register/*` | `/financial_reports/item-wise-purchase-register` | In progress |
| Financial Reports | Gross Profit | Report: Gross Profit | Financial Reports workspace | `frontend/erpnext/**/report/gross_profit/*` | `/financial_reports/gross-profit` | In progress |
| Financial Reports | Profitability Analysis | Report: Profitability Analysis | Financial Reports workspace | `frontend/erpnext/**/report/profitability_analysis/*` | `/financial_reports/profitability-analysis` | In progress |
| Financial Reports | Sales Invoice Trends | Report: Sales Invoice Trends | Financial Reports workspace | `frontend/erpnext/**/report/sales_invoice_trends/*` | `/financial_reports/sales-invoice-trends` | In progress |
| Financial Reports | Purchase Invoice Trends | Report: Purchase Invoice Trends | Financial Reports workspace | `frontend/erpnext/**/report/purchase_invoice_trends/*` | `/financial_reports/purchase-invoice-trends` | In progress |
| Financial Reports | Trial Balance for Party | Report: Trial Balance for Party | Financial Reports workspace | `frontend/erpnext/**/report/trial_balance_for_party/*` | `/financial_reports/trial-balance-for-party` | In progress |
| Financial Reports | Payment Period Based On Invoice Date | Report: Payment Period Based On Invoice Date | Financial Reports workspace | `frontend/erpnext/**/report/payment_period_based_on_invoice_date/*` | `/financial_reports/payment-period-based-on-invoice-date` | In progress |
| Financial Reports | Sales Partners Commission | Report: Sales Partners Commission | Financial Reports workspace | `frontend/erpnext/**/report/sales_partners_commission/*` | `/financial_reports/sales-partners-commission` | In progress |
| Financial Reports | Customer Credit Balance | Report: Customer Credit Balance | Financial Reports workspace | `frontend/erpnext/**/report/customer_credit_balance/*` | `/financial_reports/customer-credit-balance` | In progress |
| Financial Reports | Sales Payment Summary | Report: Sales Payment Summary | Financial Reports workspace | `frontend/erpnext/**/report/sales_payment_summary/*` | `/financial_reports/sales-payment-summary` | In progress |
| Financial Reports | Address And Contacts | Report: Address And Contacts | Financial Reports workspace | `frontend/erpnext/**/report/address_and_contacts/*` | `/financial_reports/address-and-contacts` | In progress |
| Financial Reports | UAE VAT 201 | Report: UAE VAT 201 | Financial Reports workspace | `frontend/erpnext/**/report/uae_vat_201/*` | `/financial_reports/uae-vat-201` | In progress |
| Home | Item | DocType: Item | Home workspace | `frontend/erpnext/**/doctype/item/*` | `/home/item` | In progress |
| Home | Home | Workspace: Home | Home workspace | `backend/erpnext/workspace_sidebar/home.json` | `/home/home` | In progress |
| Home | Customer | DocType: Customer | Home workspace | `frontend/erpnext/**/doctype/customer/*` | `/home/customer` | In progress |
| Home | Supplier | DocType: Supplier | Home workspace | `frontend/erpnext/**/doctype/supplier/*` | `/home/supplier` | In progress |
| Home | Sales Invoice | DocType: Sales Invoice | Home workspace | `frontend/erpnext/**/doctype/sales_invoice/*` | `/home/sales-invoice` | In progress |
| Invoicing | Home | Workspace: Invoicing | Invoicing workspace | `backend/erpnext/workspace_sidebar/invoicing.json` | `/invoicing/home` | In progress |
| Invoicing | Dashboard | Dashboard: Accounts | Invoicing workspace | `backend/erpnext/workspace_sidebar/invoicing.json` | `/invoicing/dashboard` | In progress |
| Invoicing | Chart of Accounts | DocType: Account | Invoicing workspace | `frontend/erpnext/**/doctype/account/*` | `/invoicing/chart-of-accounts` | In progress |
| Invoicing | Customer | DocType: Customer | Invoicing workspace | `frontend/erpnext/**/doctype/customer/*` | `/invoicing/customer` | In progress |
| Invoicing | Sales Invoice | DocType: Sales Invoice | Invoicing workspace | `frontend/erpnext/**/doctype/sales_invoice/*` | `/invoicing/sales-invoice` | In progress |
| Invoicing | Credit Note | DocType: Sales Invoice | Invoicing workspace | `frontend/erpnext/**/doctype/sales_invoice/*` | `/invoicing/credit-note` | In progress |
| Invoicing | Accounts Receivable | Report: Accounts Receivable | Invoicing workspace | `frontend/erpnext/**/report/accounts_receivable/*` | `/invoicing/accounts-receivable` | In progress |
| Invoicing | Supplier | DocType: Supplier | Invoicing workspace | `frontend/erpnext/**/doctype/supplier/*` | `/invoicing/supplier` | In progress |
| Invoicing | Purchase Invoice | DocType: Purchase Invoice | Invoicing workspace | `frontend/erpnext/**/doctype/purchase_invoice/*` | `/invoicing/purchase-invoice` | In progress |
| Invoicing | Debit Note | DocType: Purchase Invoice | Invoicing workspace | `frontend/erpnext/**/doctype/purchase_invoice/*` | `/invoicing/debit-note` | In progress |
| Invoicing | Accounts Payable | Report: Accounts Payable | Invoicing workspace | `frontend/erpnext/**/report/accounts_payable/*` | `/invoicing/accounts-payable` | In progress |
| Invoicing | Payment Entry | DocType: Payment Entry | Invoicing workspace | `frontend/erpnext/**/doctype/payment_entry/*` | `/invoicing/payment-entry` | In progress |
| Invoicing | Journal Entry | DocType: Journal Entry | Invoicing workspace | `frontend/erpnext/**/doctype/journal_entry/*` | `/invoicing/journal-entry` | In progress |
| Invoicing | Payment Request | DocType: Payment Request | Invoicing workspace | `frontend/erpnext/**/doctype/payment_request/*` | `/invoicing/payment-request` | In progress |
| Invoicing | Payment Order | DocType: Payment Order | Invoicing workspace | `frontend/erpnext/**/doctype/payment_order/*` | `/invoicing/payment-order` | In progress |
| Invoicing | Payment Reconciliation | DocType: Payment Reconciliation | Invoicing workspace | `frontend/erpnext/**/doctype/payment_reconciliation/*` | `/invoicing/payment-reconciliation` | In progress |
| Invoicing | Unreconcile Payment | DocType: Unreconcile Payment | Invoicing workspace | `frontend/erpnext/**/doctype/unreconcile_payment/*` | `/invoicing/unreconcile-payment` | In progress |
| Invoicing | Process Payment Reconciliation | DocType: Process Payment Reconciliation | Invoicing workspace | `frontend/erpnext/**/doctype/process_payment_reconciliation/*` | `/invoicing/process-payment-reconciliation` | In progress |
| Invoicing | Repost Accounting Ledger | DocType: Repost Accounting Ledger | Invoicing workspace | `frontend/erpnext/**/doctype/repost_accounting_ledger/*` | `/invoicing/repost-accounting-ledger` | In progress |
| Invoicing | Repost Payment Ledger | DocType: Repost Payment Ledger | Invoicing workspace | `frontend/erpnext/**/doctype/repost_payment_ledger/*` | `/invoicing/repost-payment-ledger` | In progress |
| Invoicing | General Ledger | Report: General Ledger | Invoicing workspace | `frontend/erpnext/**/report/general_ledger/*` | `/invoicing/general-ledger` | In progress |
| Invoicing | Trial Balance | Report: Trial Balance | Invoicing workspace | `frontend/erpnext/**/report/trial_balance/*` | `/invoicing/trial-balance` | In progress |
| Invoicing | Financial Reports | Workspace: Financial Reports | Invoicing workspace | `backend/erpnext/workspace_sidebar/invoicing.json` | `/invoicing/financial-reports` | In progress |
| Invoicing | Settings | DocType: Accounts Settings | Invoicing workspace | `frontend/erpnext/**/doctype/accounts_settings/*` | `/invoicing/settings` | In progress |
| Manufacturing | Home | Workspace: Manufacturing | Manufacturing workspace | `backend/erpnext/workspace_sidebar/manufacturing.json` | `/manufacturing/home` | In progress |
| Manufacturing | Dashboard | Dashboard: Manufacturing | Manufacturing workspace | `backend/erpnext/workspace_sidebar/manufacturing.json` | `/manufacturing/dashboard` | In progress |
| Manufacturing | BOM | DocType: BOM | Manufacturing workspace | `frontend/erpnext/**/doctype/bom/*` | `/manufacturing/bom` | In progress |
| Manufacturing | Work Order | DocType: Work Order | Manufacturing workspace | `frontend/erpnext/**/doctype/work_order/*` | `/manufacturing/work-order` | In progress |
| Manufacturing | Job Card | DocType: Job Card | Manufacturing workspace | `frontend/erpnext/**/doctype/job_card/*` | `/manufacturing/job-card` | In progress |
| Manufacturing | Stock Entry | DocType: Stock Entry | Manufacturing workspace | `frontend/erpnext/**/doctype/stock_entry/*` | `/manufacturing/stock-entry` | In progress |
| Manufacturing | Shop Floor | Page: shop-floor | Manufacturing workspace | `backend/erpnext/workspace_sidebar/manufacturing.json` | `/manufacturing/shop-floor` | In progress |
| Manufacturing | Item Lead Time | DocType: Item Lead Time | Manufacturing workspace | `frontend/erpnext/**/doctype/item_lead_time/*` | `/manufacturing/item-lead-time` | In progress |
| Manufacturing | Production Plan | DocType: Production Plan | Manufacturing workspace | `frontend/erpnext/**/doctype/production_plan/*` | `/manufacturing/production-plan` | In progress |
| Manufacturing | Forecasting | Report: Exponential Smoothing Forecasting | Manufacturing workspace | `frontend/erpnext/**/report/exponential_smoothing_forecasting/*` | `/manufacturing/forecasting` | In progress |
| Manufacturing | Master Production Schedule | DocType: Master Production Schedule | Manufacturing workspace | `frontend/erpnext/**/doctype/master_production_schedule/*` | `/manufacturing/master-production-schedule` | In progress |
| Manufacturing | Sales Forecast | DocType: Sales Forecast | Manufacturing workspace | `frontend/erpnext/**/doctype/sales_forecast/*` | `/manufacturing/sales-forecast` | In progress |
| Manufacturing | Production Planning Report | Report: Production Planning Report | Manufacturing workspace | `frontend/erpnext/**/report/production_planning_report/*` | `/manufacturing/production-planning-report` | In progress |
| Manufacturing | BOM Creator | DocType: BOM Creator | Manufacturing workspace | `frontend/erpnext/**/doctype/bom_creator/*` | `/manufacturing/bom-creator` | In progress |
| Manufacturing | BOM Update Tool | DocType: BOM Update Tool | Manufacturing workspace | `frontend/erpnext/**/doctype/bom_update_tool/*` | `/manufacturing/bom-update-tool` | In progress |
| Manufacturing | BOM Comparison Tool | Page: bom-comparison-tool | Manufacturing workspace | `backend/erpnext/workspace_sidebar/manufacturing.json` | `/manufacturing/bom-comparison-tool` | In progress |
| Manufacturing | Downtime Entry | DocType: Downtime Entry | Manufacturing workspace | `frontend/erpnext/**/doctype/downtime_entry/*` | `/manufacturing/downtime-entry` | In progress |
| Manufacturing | Production Planning Report | Report: Production Planning Report | Manufacturing workspace | `frontend/erpnext/**/report/production_planning_report/*` | `/manufacturing/production-planning-report` | In progress |
| Manufacturing | Work Order Summary | Report: Work Order Summary | Manufacturing workspace | `frontend/erpnext/**/report/work_order_summary/*` | `/manufacturing/work-order-summary` | In progress |
| Manufacturing | Quality Inspection Summary | Report: Quality Inspection Summary | Manufacturing workspace | `frontend/erpnext/**/report/quality_inspection_summary/*` | `/manufacturing/quality-inspection-summary` | In progress |
| Manufacturing | Downtime Analysis | Report: Downtime Analysis | Manufacturing workspace | `frontend/erpnext/**/report/downtime_analysis/*` | `/manufacturing/downtime-analysis` | In progress |
| Manufacturing | Job Card Summary | Report: Job Card Summary | Manufacturing workspace | `frontend/erpnext/**/report/job_card_summary/*` | `/manufacturing/job-card-summary` | In progress |
| Manufacturing | BOM Search | Report: BOM Search | Manufacturing workspace | `frontend/erpnext/**/report/bom_search/*` | `/manufacturing/bom-search` | In progress |
| Manufacturing | Production Analytics | Report: Production Analytics | Manufacturing workspace | `frontend/erpnext/**/report/production_analytics/*` | `/manufacturing/production-analytics` | In progress |
| Manufacturing | BOM Operations Time | Report: BOM Operations Time | Manufacturing workspace | `frontend/erpnext/**/report/bom_operations_time/*` | `/manufacturing/bom-operations-time` | In progress |
| Manufacturing | Work Order Consumed Materials | Report: Work Order Consumed Materials | Manufacturing workspace | `frontend/erpnext/**/report/work_order_consumed_materials/*` | `/manufacturing/work-order-consumed-materials` | In progress |
| Manufacturing | Item | DocType: Item | Manufacturing workspace | `frontend/erpnext/**/doctype/item/*` | `/manufacturing/item` | In progress |
| Manufacturing | Warehouse | DocType: Warehouse | Manufacturing workspace | `frontend/erpnext/**/doctype/warehouse/*` | `/manufacturing/warehouse` | In progress |
| Manufacturing | Operation | DocType: Operation | Manufacturing workspace | `frontend/erpnext/**/doctype/operation/*` | `/manufacturing/operation` | In progress |
| Manufacturing | Workstation | DocType: Workstation | Manufacturing workspace | `frontend/erpnext/**/doctype/workstation/*` | `/manufacturing/workstation` | In progress |
| Manufacturing | Workstation Type | DocType: Workstation Type | Manufacturing workspace | `frontend/erpnext/**/doctype/workstation_type/*` | `/manufacturing/workstation-type` | In progress |
| Manufacturing | Plant Floor | DocType: Plant Floor | Manufacturing workspace | `frontend/erpnext/**/doctype/plant_floor/*` | `/manufacturing/plant-floor` | In progress |
| Manufacturing | Routing | DocType: Routing | Manufacturing workspace | `frontend/erpnext/**/doctype/routing/*` | `/manufacturing/routing` | In progress |
| Manufacturing | Settings | DocType: Manufacturing Settings | Manufacturing workspace | `frontend/erpnext/**/doctype/manufacturing_settings/*` | `/manufacturing/settings` | In progress |
| Payments | Dashboard | Dashboard: Payments | Payments workspace | `backend/erpnext/workspace_sidebar/payments.json` | `/payments/dashboard` | In progress |
| Payments | Payment Entry | DocType: Payment Entry | Payments workspace | `frontend/erpnext/**/doctype/payment_entry/*` | `/payments/payment-entry` | In progress |
| Payments | Journal Entry | DocType: Journal Entry | Payments workspace | `frontend/erpnext/**/doctype/journal_entry/*` | `/payments/journal-entry` | In progress |
| Payments | Payment Request | DocType: Payment Request | Payments workspace | `frontend/erpnext/**/doctype/payment_request/*` | `/payments/payment-request` | In progress |
| Payments | Payment Order | DocType: Payment Order | Payments workspace | `frontend/erpnext/**/doctype/payment_order/*` | `/payments/payment-order` | In progress |
| Payments | Payment Reconciliation | DocType: Payment Reconciliation | Payments workspace | `frontend/erpnext/**/doctype/payment_reconciliation/*` | `/payments/payment-reconciliation` | In progress |
| Payments | Unreconcile Payment | DocType: Unreconcile Payment | Payments workspace | `frontend/erpnext/**/doctype/unreconcile_payment/*` | `/payments/unreconcile-payment` | In progress |
| Payments | Process Payment Reconciliation | DocType: Process Payment Reconciliation | Payments workspace | `frontend/erpnext/**/doctype/process_payment_reconciliation/*` | `/payments/process-payment-reconciliation` | In progress |
| Payments | Repost Accounting Ledger | DocType: Repost Accounting Ledger | Payments workspace | `frontend/erpnext/**/doctype/repost_accounting_ledger/*` | `/payments/repost-accounting-ledger` | In progress |
| Payments | Repost Payment Ledger | DocType: Repost Payment Ledger | Payments workspace | `frontend/erpnext/**/doctype/repost_payment_ledger/*` | `/payments/repost-payment-ledger` | In progress |
| Payments | Accounts Receivable | Report: Accounts Receivable | Payments workspace | `frontend/erpnext/**/report/accounts_receivable/*` | `/payments/accounts-receivable` | In progress |
| Payments | Accounts Payable | Report: Accounts Payable | Payments workspace | `frontend/erpnext/**/report/accounts_payable/*` | `/payments/accounts-payable` | In progress |
| Payments | General Ledger | Report: General Ledger | Payments workspace | `frontend/erpnext/**/report/general_ledger/*` | `/payments/general-ledger` | In progress |
| Payments | Trial Balance | Report: Trial Balance | Payments workspace | `frontend/erpnext/**/report/trial_balance/*` | `/payments/trial-balance` | In progress |
| Payments | Financial Reports | Workspace: Financial Reports | Payments workspace | `backend/erpnext/workspace_sidebar/payments.json` | `/payments/financial-reports` | In progress |
| Projects | Home | Workspace: Projects | Projects workspace | `backend/erpnext/workspace_sidebar/projects.json` | `/projects/home` | In progress |
| Projects | Dashboard | Dashboard: Project | Projects workspace | `backend/erpnext/workspace_sidebar/projects.json` | `/projects/dashboard` | In progress |
| Projects | Project | DocType: Project | Projects workspace | `frontend/erpnext/**/doctype/project/*` | `/projects/project` | In progress |
| Projects | Task | DocType: Task | Projects workspace | `frontend/erpnext/**/doctype/task/*` | `/projects/task` | In progress |
| Projects | Timesheet | DocType: Timesheet | Projects workspace | `frontend/erpnext/**/doctype/timesheet/*` | `/projects/timesheet` | In progress |
| Projects | Activity Type | DocType: Activity Type | Projects workspace | `frontend/erpnext/**/doctype/activity_type/*` | `/projects/activity-type` | In progress |
| Projects | Activity Cost | DocType: Activity Cost | Projects workspace | `frontend/erpnext/**/doctype/activity_cost/*` | `/projects/activity-cost` | In progress |
| Projects | Project Template | DocType: Project Template | Projects workspace | `frontend/erpnext/**/doctype/project_template/*` | `/projects/project-template` | In progress |
| Projects | Project Type | DocType: Project Type | Projects workspace | `frontend/erpnext/**/doctype/project_type/*` | `/projects/project-type` | In progress |
| Projects | Project Update | DocType: Project Update | Projects workspace | `frontend/erpnext/**/doctype/project_update/*` | `/projects/project-update` | In progress |
| Projects | Project Summary | Report: Project Summary | Projects workspace | `frontend/erpnext/**/report/project_summary/*` | `/projects/project-summary` | In progress |
| Projects | Daily Timesheet Summary | Report: Daily Timesheet Summary | Projects workspace | `frontend/erpnext/**/report/daily_timesheet_summary/*` | `/projects/daily-timesheet-summary` | In progress |
| Projects | Timesheet Billing Summary | Report: Timesheet Billing Summary | Projects workspace | `frontend/erpnext/**/report/timesheet_billing_summary/*` | `/projects/timesheet-billing-summary` | In progress |
| Projects | Project wise Stock Tracking | Report: Project wise Stock Tracking | Projects workspace | `frontend/erpnext/**/report/project_wise_stock_tracking/*` | `/projects/project-wise-stock-tracking` | In progress |
| Projects | Delayed Tasks Summary | Report: Delayed Tasks Summary | Projects workspace | `frontend/erpnext/**/report/delayed_tasks_summary/*` | `/projects/delayed-tasks-summary` | In progress |
| Projects | Settings | DocType: Projects Settings | Projects workspace | `frontend/erpnext/**/doctype/projects_settings/*` | `/projects/settings` | In progress |
| Quality | Home | Workspace: Quality | Quality workspace | `backend/erpnext/workspace_sidebar/quality.json` | `/quality/home` | In progress |
| Quality | Quality Inspection | DocType: Quality Inspection | Quality workspace | `frontend/erpnext/**/doctype/quality_inspection/*` | `/quality/quality-inspection` | In progress |
| Quality | Quality Goal | DocType: Quality Goal | Quality workspace | `frontend/erpnext/**/doctype/quality_goal/*` | `/quality/quality-goal` | In progress |
| Quality | Quality Review | DocType: Quality Review | Quality workspace | `frontend/erpnext/**/doctype/quality_review/*` | `/quality/quality-review` | In progress |
| Quality | Quality Action | DocType: Quality Action | Quality workspace | `frontend/erpnext/**/doctype/quality_action/*` | `/quality/quality-action` | In progress |
| Quality | Non Conformance | DocType: Non Conformance | Quality workspace | `frontend/erpnext/**/doctype/non_conformance/*` | `/quality/non-conformance` | In progress |
| Quality | Quality Feedback | DocType: Quality Feedback | Quality workspace | `frontend/erpnext/**/doctype/quality_feedback/*` | `/quality/quality-feedback` | In progress |
| Quality | Quality Meeting | DocType: Quality Meeting | Quality workspace | `frontend/erpnext/**/doctype/quality_meeting/*` | `/quality/quality-meeting` | In progress |
| Quality | Quality Procedure | DocType: Quality Procedure | Quality workspace | `frontend/erpnext/**/doctype/quality_procedure/*` | `/quality/quality-procedure` | In progress |
| Quality | Feedback Template | DocType: Quality Feedback Template | Quality workspace | `frontend/erpnext/**/doctype/quality_feedback_template/*` | `/quality/feedback-template` | In progress |
| Quality | Quality Inspection Template | DocType: Quality Inspection Template | Quality workspace | `frontend/erpnext/**/doctype/quality_inspection_template/*` | `/quality/quality-inspection-template` | In progress |
| Selling | Home | Workspace: Selling | Selling workspace | `backend/erpnext/workspace_sidebar/selling.json` | `/selling/home` | In progress |
| Selling | Dashboard | Dashboard: Selling | Selling workspace | `backend/erpnext/workspace_sidebar/selling.json` | `/selling/dashboard` | In progress |
| Selling | Quotation | DocType: Quotation | Selling workspace | `frontend/erpnext/**/doctype/quotation/*` | `/selling/quotation` | In progress |
| Selling | Sales Order | DocType: Sales Order | Selling workspace | `frontend/erpnext/**/doctype/sales_order/*` | `/selling/sales-order` | In progress |
| Selling | Sales Invoice | DocType: Sales Invoice | Selling workspace | `frontend/erpnext/**/doctype/sales_invoice/*` | `/selling/sales-invoice` | In progress |
| Selling | POS | Page: point-of-sale | Selling workspace | `backend/erpnext/workspace_sidebar/selling.json` | `/selling/pos` | In progress |
| Selling | POS Profile | DocType: POS Profile | Selling workspace | `frontend/erpnext/**/doctype/pos_profile/*` | `/selling/pos-profile` | In progress |
| Selling | POS Invoice | DocType: POS Invoice | Selling workspace | `frontend/erpnext/**/doctype/pos_invoice/*` | `/selling/pos-invoice` | In progress |
| Selling | POS Opening Entry | DocType: POS Opening Entry | Selling workspace | `frontend/erpnext/**/doctype/pos_opening_entry/*` | `/selling/pos-opening-entry` | In progress |
| Selling | POS Closing Entry | DocType: POS Closing Entry | Selling workspace | `frontend/erpnext/**/doctype/pos_closing_entry/*` | `/selling/pos-closing-entry` | In progress |
| Selling | POS Invoice Merge Log | DocType: POS Invoice Merge Log | Selling workspace | `frontend/erpnext/**/doctype/pos_invoice_merge_log/*` | `/selling/pos-invoice-merge-log` | In progress |
| Selling | POS Settings | DocType: POS Settings | Selling workspace | `frontend/erpnext/**/doctype/pos_settings/*` | `/selling/pos-settings` | In progress |
| Selling | Loyalty Program | DocType: Loyalty Program | Selling workspace | `frontend/erpnext/**/doctype/loyalty_program/*` | `/selling/loyalty-program` | In progress |
| Selling | Loyalty Point Entry | DocType: Loyalty Point Entry | Selling workspace | `frontend/erpnext/**/doctype/loyalty_point_entry/*` | `/selling/loyalty-point-entry` | In progress |
| Selling | Item | DocType: Item | Selling workspace | `frontend/erpnext/**/doctype/item/*` | `/selling/item` | In progress |
| Selling | Item Group | DocType: Item Group | Selling workspace | `frontend/erpnext/**/doctype/item_group/*` | `/selling/item-group` | In progress |
| Selling | Price List | DocType: Price List | Selling workspace | `frontend/erpnext/**/doctype/price_list/*` | `/selling/price-list` | In progress |
| Selling | Item Price | DocType: Item Price | Selling workspace | `frontend/erpnext/**/doctype/item_price/*` | `/selling/item-price` | In progress |
| Selling | Pricing Rule | DocType: Pricing Rule | Selling workspace | `frontend/erpnext/**/doctype/pricing_rule/*` | `/selling/pricing-rule` | In progress |
| Selling | Promotional Scheme | DocType: Promotional Scheme | Selling workspace | `frontend/erpnext/**/doctype/promotional_scheme/*` | `/selling/promotional-scheme` | In progress |
| Selling | Coupon Code | DocType: Coupon Code | Selling workspace | `frontend/erpnext/**/doctype/coupon_code/*` | `/selling/coupon-code` | In progress |
| Selling | Blanket Order | DocType: Blanket Order | Selling workspace | `frontend/erpnext/**/doctype/blanket_order/*` | `/selling/blanket-order` | In progress |
| Selling | Customer | DocType: Customer | Selling workspace | `frontend/erpnext/**/doctype/customer/*` | `/selling/customer` | In progress |
| Selling | Customer Group | DocType: Customer Group | Selling workspace | `frontend/erpnext/**/doctype/customer_group/*` | `/selling/customer-group` | In progress |
| Selling | Address | DocType: Address | Selling workspace | `frontend/erpnext/**/doctype/address/*` | `/selling/address` | In progress |
| Selling | Contact | DocType: Contact | Selling workspace | `frontend/erpnext/**/doctype/contact/*` | `/selling/contact` | In progress |
| Selling | Territory | DocType: Territory | Selling workspace | `frontend/erpnext/**/doctype/territory/*` | `/selling/territory` | In progress |
| Selling | Campaign | DocType: Campaign | Selling workspace | `frontend/erpnext/**/doctype/campaign/*` | `/selling/campaign` | In progress |
| Selling | Sales Person | DocType: Sales Person | Selling workspace | `frontend/erpnext/**/doctype/sales_person/*` | `/selling/sales-person` | In progress |
| Selling | Sales Partner | DocType: Sales Partner | Selling workspace | `frontend/erpnext/**/doctype/sales_partner/*` | `/selling/sales-partner` | In progress |
| Selling | Monthly Distribution | DocType: Monthly Distribution | Selling workspace | `frontend/erpnext/**/doctype/monthly_distribution/*` | `/selling/monthly-distribution` | In progress |
| Selling | Terms Template | DocType: Terms and Conditions | Selling workspace | `frontend/erpnext/**/doctype/terms_and_conditions/*` | `/selling/terms-template` | In progress |
| Selling | Tax Template | DocType: Sales Taxes and Charges Template | Selling workspace | `frontend/erpnext/**/doctype/sales_taxes_and_charges_template/*` | `/selling/tax-template` | In progress |
| Selling | Product Bundle | DocType: Product Bundle | Selling workspace | `frontend/erpnext/**/doctype/product_bundle/*` | `/selling/product-bundle` | In progress |
| Selling | UTM Source | DocType: UTM Source | Selling workspace | `frontend/erpnext/**/doctype/utm_source/*` | `/selling/utm-source` | In progress |
| Selling | Shipping Rule | DocType: Shipping Rule | Selling workspace | `frontend/erpnext/**/doctype/shipping_rule/*` | `/selling/shipping-rule` | In progress |
| Selling | Sales Register | Report: Sales Register | Selling workspace | `frontend/erpnext/**/report/sales_register/*` | `/selling/sales-register` | In progress |
| Selling | Item-wise Sales Register | Report: Item-wise Sales Register | Selling workspace | `frontend/erpnext/**/report/item-wise_sales_register/*` | `/selling/item-wise-sales-register` | In progress |
| Selling | Sales Analytics | Report: Sales Analytics | Selling workspace | `frontend/erpnext/**/report/sales_analytics/*` | `/selling/sales-analytics` | In progress |
| Selling | Customer Addresses And Contacts | Report: Address And Contacts | Selling workspace | `frontend/erpnext/**/report/address_and_contacts/*` | `/selling/customer-addresses-and-contacts` | In progress |
| Selling | Inactive Customers | Report: Inactive Customers | Selling workspace | `frontend/erpnext/**/report/inactive_customers/*` | `/selling/inactive-customers` | In progress |
| Selling | Sales Invoice Trends | Report: Sales Invoice Trends | Selling workspace | `frontend/erpnext/**/report/sales_invoice_trends/*` | `/selling/sales-invoice-trends` | In progress |
| Selling | Customer Credit Balance | Report: Customer Credit Balance | Selling workspace | `frontend/erpnext/**/report/customer_credit_balance/*` | `/selling/customer-credit-balance` | In progress |
| Selling | Customers Without Any Sales Transactions | Report: Customers Without Any Sales Transactions | Selling workspace | `frontend/erpnext/**/report/customers_without_any_sales_transactions/*` | `/selling/customers-without-any-sales-transactions` | In progress |
| Selling | Sales Partners Commission | Report: Sales Partners Commission | Selling workspace | `frontend/erpnext/**/report/sales_partners_commission/*` | `/selling/sales-partners-commission` | In progress |
| Selling | Available Stock for Packing Items | Report: Available Stock for Packing Items | Selling workspace | `frontend/erpnext/**/report/available_stock_for_packing_items/*` | `/selling/available-stock-for-packing-items` | In progress |
| Selling | Territory Target Variance Based On Item Group | Report: Territory Target Variance Based On Item Group | Selling workspace | `frontend/erpnext/**/report/territory_target_variance_based_on_item_group/*` | `/selling/territory-target-variance-based-on-item-group` | In progress |
| Selling | Sales Person Target Variance Based On Item Group | Report: Sales Person Target Variance Based On Item Group | Selling workspace | `frontend/erpnext/**/report/sales_person_target_variance_based_on_item_group/*` | `/selling/sales-person-target-variance-based-on-item-group` | In progress |
| Selling | Sales Partner Target Variance Based On Item Group | Report: Sales Partner Target Variance based on Item Group | Selling workspace | `frontend/erpnext/**/report/sales_partner_target_variance_based_on_item_group/*` | `/selling/sales-partner-target-variance-based-on-item-group` | In progress |
| Selling | Pending SO Items For Purchase Request | Report: Pending SO Items For Purchase Request | Selling workspace | `frontend/erpnext/**/report/pending_so_items_for_purchase_request/*` | `/selling/pending-so-items-for-purchase-request` | In progress |
| Selling | Sales Funnel | Page: sales-funnel | Selling workspace | `backend/erpnext/workspace_sidebar/selling.json` | `/selling/sales-funnel` | In progress |
| Selling | Sales Order Analysis | Report: Sales Order Analysis | Selling workspace | `frontend/erpnext/**/report/sales_order_analysis/*` | `/selling/sales-order-analysis` | In progress |
| Selling | Customer Acquisition and Loyalty | Report: Customer Acquisition and Loyalty | Selling workspace | `frontend/erpnext/**/report/customer_acquisition_and_loyalty/*` | `/selling/customer-acquisition-and-loyalty` | In progress |
| Selling | Quotation Trends | Report: Quotation Trends | Selling workspace | `frontend/erpnext/**/report/quotation_trends/*` | `/selling/quotation-trends` | In progress |
| Selling | Sales Order Trends | Report: Sales Order Trends | Selling workspace | `frontend/erpnext/**/report/sales_order_trends/*` | `/selling/sales-order-trends` | In progress |
| Selling | Item-wise Sales History | Report: Item-wise Sales History | Selling workspace | `frontend/erpnext/**/report/item-wise_sales_history/*` | `/selling/item-wise-sales-history` | In progress |
| Selling | Sales Person-wise Transaction Summary | Report: Sales Person-wise Transaction Summary | Selling workspace | `frontend/erpnext/**/report/sales_person-wise_transaction_summary/*` | `/selling/sales-person-wise-transaction-summary` | In progress |
| Selling | Settings | DocType: Selling Settings | Selling workspace | `frontend/erpnext/**/doctype/selling_settings/*` | `/selling/settings` | In progress |
| Stock | Home | Workspace: Stock | Stock workspace | `backend/erpnext/workspace_sidebar/stock.json` | `/stock/home` | In progress |
| Stock | Dashboard | Dashboard: Stock | Stock workspace | `backend/erpnext/workspace_sidebar/stock.json` | `/stock/dashboard` | In progress |
| Stock | Stock Entry | DocType: Stock Entry | Stock workspace | `frontend/erpnext/**/doctype/stock_entry/*` | `/stock/stock-entry` | In progress |
| Stock | Purchase Receipt | DocType: Purchase Receipt | Stock workspace | `frontend/erpnext/**/doctype/purchase_receipt/*` | `/stock/purchase-receipt` | In progress |
| Stock | Delivery Note | DocType: Delivery Note | Stock workspace | `frontend/erpnext/**/doctype/delivery_note/*` | `/stock/delivery-note` | In progress |
| Stock | Material Request | DocType: Material Request | Stock workspace | `frontend/erpnext/**/doctype/material_request/*` | `/stock/material-request` | In progress |
| Stock | Pick List | DocType: Pick List | Stock workspace | `frontend/erpnext/**/doctype/pick_list/*` | `/stock/pick-list` | In progress |
| Stock | Stock Reconciliation | DocType: Stock Reconciliation | Stock workspace | `frontend/erpnext/**/doctype/stock_reconciliation/*` | `/stock/stock-reconciliation` | In progress |
| Stock | Landed Cost Voucher | DocType: Landed Cost Voucher | Stock workspace | `frontend/erpnext/**/doctype/landed_cost_voucher/*` | `/stock/landed-cost-voucher` | In progress |
| Stock | Repost Item Valuation | DocType: Repost Item Valuation | Stock workspace | `frontend/erpnext/**/doctype/repost_item_valuation/*` | `/stock/repost-item-valuation` | In progress |
| Stock | Packing Slip | DocType: Packing Slip | Stock workspace | `frontend/erpnext/**/doctype/packing_slip/*` | `/stock/packing-slip` | In progress |
| Stock | Quality Inspection | DocType: Quality Inspection | Stock workspace | `frontend/erpnext/**/doctype/quality_inspection/*` | `/stock/quality-inspection` | In progress |
| Stock | Item | DocType: Item | Stock workspace | `frontend/erpnext/**/doctype/item/*` | `/stock/item` | In progress |
| Stock | Item Group | DocType: Item Group | Stock workspace | `frontend/erpnext/**/doctype/item_group/*` | `/stock/item-group` | In progress |
| Stock | Item Attribute | DocType: Item Attribute | Stock workspace | `frontend/erpnext/**/doctype/item_attribute/*` | `/stock/item-attribute` | In progress |
| Stock | Brand | DocType: Brand | Stock workspace | `frontend/erpnext/**/doctype/brand/*` | `/stock/brand` | In progress |
| Stock | Warehouse | DocType: Warehouse | Stock workspace | `frontend/erpnext/**/doctype/warehouse/*` | `/stock/warehouse` | In progress |
| Stock | Unit of Measure (UOM) | DocType: UOM | Stock workspace | `frontend/erpnext/**/doctype/uom/*` | `/stock/unit-of-measure-uom` | In progress |
| Stock | UOM Conversion Factor | DocType: UOM Conversion Factor | Stock workspace | `frontend/erpnext/**/doctype/uom_conversion_factor/*` | `/stock/uom-conversion-factor` | In progress |
| Stock | Serial No | DocType: Serial No | Stock workspace | `frontend/erpnext/**/doctype/serial_no/*` | `/stock/serial-no` | In progress |
| Stock | Batch No | DocType: Batch | Stock workspace | `frontend/erpnext/**/doctype/batch/*` | `/stock/batch-no` | In progress |
| Stock | Serial and Batch Bundle | DocType: Serial and Batch Bundle | Stock workspace | `frontend/erpnext/**/doctype/serial_and_batch_bundle/*` | `/stock/serial-and-batch-bundle` | In progress |
| Stock | Inventory Dimension | DocType: Inventory Dimension | Stock workspace | `frontend/erpnext/**/doctype/inventory_dimension/*` | `/stock/inventory-dimension` | In progress |
| Stock | Shipping Rule | DocType: Shipping Rule | Stock workspace | `frontend/erpnext/**/doctype/shipping_rule/*` | `/stock/shipping-rule` | In progress |
| Stock | Item Alternative | DocType: Item Alternative | Stock workspace | `frontend/erpnext/**/doctype/item_alternative/*` | `/stock/item-alternative` | In progress |
| Stock | Quality Inspection Template | DocType: Quality Inspection Template | Stock workspace | `frontend/erpnext/**/doctype/quality_inspection_template/*` | `/stock/quality-inspection-template` | In progress |
| Stock | Delivery Trip | DocType: Delivery Trip | Stock workspace | `frontend/erpnext/**/doctype/delivery_trip/*` | `/stock/delivery-trip` | In progress |
| Stock | Stock Ledger | Report: Stock Ledger | Stock workspace | `frontend/erpnext/**/report/stock_ledger/*` | `/stock/stock-ledger` | In progress |
| Stock | Stock Balance | Report: Stock Balance | Stock workspace | `frontend/erpnext/**/report/stock_balance/*` | `/stock/stock-balance` | In progress |
| Stock | Quick Stock Balance | DocType: Quick Stock Balance | Stock workspace | `frontend/erpnext/**/doctype/quick_stock_balance/*` | `/stock/quick-stock-balance` | In progress |
| Stock | Stock Projected Qty | Report: Stock Projected Qty | Stock workspace | `frontend/erpnext/**/report/stock_projected_qty/*` | `/stock/stock-projected-qty` | In progress |
| Stock | Stock Analytics | Report: Stock Analytics | Stock workspace | `frontend/erpnext/**/report/stock_analytics/*` | `/stock/stock-analytics` | In progress |
| Stock | Stock Ageing | Report: Stock Ageing | Stock workspace | `frontend/erpnext/**/report/stock_ageing/*` | `/stock/stock-ageing` | In progress |
| Stock | Purchase Receipt Trends | Report: Purchase Receipt Trends | Stock workspace | `frontend/erpnext/**/report/purchase_receipt_trends/*` | `/stock/purchase-receipt-trends` | In progress |
| Stock | Delivery Note Trends | Report: Delivery Note Trends | Stock workspace | `frontend/erpnext/**/report/delivery_note_trends/*` | `/stock/delivery-note-trends` | In progress |
| Stock | Item Price Stock | Report: Item Price Stock | Stock workspace | `frontend/erpnext/**/report/item_price_stock/*` | `/stock/item-price-stock` | In progress |
| Stock | Warehouse Wise Stock Balance | Report: Warehouse Wise Stock Balance | Stock workspace | `frontend/erpnext/**/report/warehouse_wise_stock_balance/*` | `/stock/warehouse-wise-stock-balance` | In progress |
| Stock | Item Shortage Report | Report: Item Shortage Report | Stock workspace | `frontend/erpnext/**/report/item_shortage_report/*` | `/stock/item-shortage-report` | In progress |
| Stock | Serial No and Batch Traceability | Report: Serial No and Batch Traceability | Stock workspace | `frontend/erpnext/**/report/serial_no_and_batch_traceability/*` | `/stock/serial-no-and-batch-traceability` | In progress |
| Stock | Serial No Status | Report: Serial No Status | Stock workspace | `frontend/erpnext/**/report/serial_no_status/*` | `/stock/serial-no-status` | In progress |
| Stock | Serial No Ledger | Report: Serial No Ledger | Stock workspace | `frontend/erpnext/**/report/serial_no_ledger/*` | `/stock/serial-no-ledger` | In progress |
| Stock | Serial No Warranty Expiry | Report: Serial No Warranty Expiry | Stock workspace | `frontend/erpnext/**/report/serial_no_warranty_expiry/*` | `/stock/serial-no-warranty-expiry` | In progress |
| Stock | Batch-Wise Balance History | Report: Batch-Wise Balance History | Stock workspace | `frontend/erpnext/**/report/batch-wise_balance_history/*` | `/stock/batch-wise-balance-history` | In progress |
| Stock | Batch Item Expiry Status | Report: Batch Item Expiry Status | Stock workspace | `frontend/erpnext/**/report/batch_item_expiry_status/*` | `/stock/batch-item-expiry-status` | In progress |
| Stock | Requested Items To Be Transferred | Report: Requested Items To Be Transferred | Stock workspace | `frontend/erpnext/**/report/requested_items_to_be_transferred/*` | `/stock/requested-items-to-be-transferred` | In progress |
| Stock | Itemwise Recommended Reorder Level | Report: Itemwise Recommended Reorder Level | Stock workspace | `frontend/erpnext/**/report/itemwise_recommended_reorder_level/*` | `/stock/itemwise-recommended-reorder-level` | In progress |
| Stock | Item Variant Details | Report: Item Variant Details | Stock workspace | `frontend/erpnext/**/report/item_variant_details/*` | `/stock/item-variant-details` | In progress |
| Stock | Stock Settings | DocType: Stock Settings | Stock workspace | `frontend/erpnext/**/doctype/stock_settings/*` | `/stock/stock-settings` | In progress |
| Stock | Item Variant Settings | DocType: Item Variant Settings | Stock workspace | `frontend/erpnext/**/doctype/item_variant_settings/*` | `/stock/item-variant-settings` | In progress |
| Stock | Stock Reposting Settings | DocType: Stock Reposting Settings | Stock workspace | `frontend/erpnext/**/doctype/stock_reposting_settings/*` | `/stock/stock-reposting-settings` | In progress |
| Stock | Delivery Settings | DocType: Delivery Settings | Stock workspace | `frontend/erpnext/**/doctype/delivery_settings/*` | `/stock/delivery-settings` | In progress |
| Support | Home | Workspace: Support | Support workspace | `backend/erpnext/workspace_sidebar/support.json` | `/support/home` | In progress |
| Support | Issue | DocType: Issue | Support workspace | `frontend/erpnext/**/doctype/issue/*` | `/support/issue` | In progress |
| Support | Maintenance Schedule | DocType: Maintenance Schedule | Support workspace | `frontend/erpnext/**/doctype/maintenance_schedule/*` | `/support/maintenance-schedule` | In progress |
| Support | Maintenance Visit | DocType: Maintenance Visit | Support workspace | `frontend/erpnext/**/doctype/maintenance_visit/*` | `/support/maintenance-visit` | In progress |
| Support | Warranty Claim | DocType: Warranty Claim | Support workspace | `frontend/erpnext/**/doctype/warranty_claim/*` | `/support/warranty-claim` | In progress |
| Support | Issue Type | DocType: Issue Type | Support workspace | `frontend/erpnext/**/doctype/issue_type/*` | `/support/issue-type` | In progress |
| Support | Issue Priority | DocType: Issue Priority | Support workspace | `frontend/erpnext/**/doctype/issue_priority/*` | `/support/issue-priority` | In progress |
| Support | Service Level Agreement | DocType: Service Level Agreement | Support workspace | `frontend/erpnext/**/doctype/service_level_agreement/*` | `/support/service-level-agreement` | In progress |
| Support | First Response Time for Issues | Report: First Response Time for Issues | Support workspace | `frontend/erpnext/**/report/first_response_time_for_issues/*` | `/support/first-response-time-for-issues` | In progress |
| Support | Settings | DocType: Support Settings | Support workspace | `frontend/erpnext/**/doctype/support_settings/*` | `/support/settings` | In progress |

## Additional source-discovered flows

| Module | Screen | Source route / navigation | Components and interactions observed | Planned location | Status |
|---|---|---|---|---|---|
| Banking | Bank reconciliation | `/banking` (frontend React router index) | Reconciliation workspace, matching actions, transaction rules/settings | `src/features/banking` | Not started |
| Banking | Statement importer | `/banking/importer` | File import flow, mapping/review steps, validation | `src/features/banking` | Not started |
| Banking | Import log detail | `/banking/import-log/:name` | Import log detail/status | `src/features/banking` | Not started |
| Accounts | Reports | 178 report JS controllers under `frontend/erpnext/**/report` | Filters, grouping, tables, export, charts; each report source must be checked individually | `src/features/reports` | In progress |
| ERPNext | DocType forms and lists | 307 DocType directories under frontend source | Lists/forms/detail/actions vary by DocType and permission | `src/features/records` | In progress |
| ERPNext | Public portal, web forms, support, integrations | `frontend/erpnext/www`, modules `support`, `erpnext_integrations`, `regional` | Portal pages, public forms, support and integration settings | module-specific feature routes | In progress |

## Functional component scope per linked route

For each source route, inspect the named controller and corresponding DocType/report schema for actual columns, fields, filters, tabs, actions, role requirements, and validations. Sidebar metadata alone does not expose that detail. The current generic preview offers a searchable, filterable, sortable mock list with pagination, CSV export, draft creation, and overview/activity/insights tabs; domain-specific screens have not been certified.
