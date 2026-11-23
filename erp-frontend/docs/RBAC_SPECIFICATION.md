# ARG ERP — Strict Role-Based Access Control (RBAC) & Screen Visibility Specification

**Document No:** `ARG-DOC-RBAC-003`  
**Security Classification:** `STRICTLY CONFIDENTIAL`  
**Effective Date:** 23 November 2026  
**Version:** 2.0 (Strict Security Enforced)  
**PDF Document:** [ARG_ERP_Strict_RBAC_Role_Screen_Matrix.pdf](file:///c:/Users/pp/Downloads/KASAM%20SE%20FINAL%20ERP/ERP/erp-frontend/ARG_ERP_Strict_RBAC_Role_Screen_Matrix.pdf)

---

## 1. Executive Summary & Governance Principles

This document establishes the official enterprise-grade **Role-Based Access Control (RBAC)** architecture for the Al-Rahim Group of Companies (ARG) ERP ecosystem. It enforces the **Principle of Least Privilege (PoLP)** and strict **Segregation of Duties (SoD)** across all corporate workspaces, modules, tabs, and action endpoints.

### Core Governance Principles
1. **Departmental Screen Isolation:** An employee in Finance must only see screens relevant to Finance & Accounts, the HR portal (for their personal attendance, leave requests, and monthly salary slips), My Cash (petty cash claims), and Procurement (raising departmental purchase requests). They must **never** see the Main Workspace Dashboard (`/dashboard`), CRM, Selling, Manufacturing, Quality, Stock, Customer Support, or System Settings.
2. **Zero Unauthorized Leakage:** Any tab, link, or workspace that does not pertain to a user's approved role is completely omitted from the navigation sidebar and blocked at the router and API level. Direct URL manipulations redirect immediately to the user's permissible operational landing workspace with a security notification.
3. **Preservation of Existing Active Accounts:** Active working accounts—including `hr_officer`, `procurement`, `stock_keeper`, `cfo`, `ceo`, `admin_officer`, `dept_head`, `employee`, and `khizra`—are preserved with 100% backward compatibility.
4. **Standard Organization Roster:** Every operational department has **exactly one Department Head** (authorized for approval, review, and management) and **one Department Employee** (authorized for drafting, entry, and operational execution).

---

## 2. Master Account & Credential Directory

The table below lists all departmental logins configured across ARG ERP.

| Department / Tier | Designation | Username | Initial Password | System Roles | Primary Workspace |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Executive Governance** | Group Chief Executive Officer | `ceo` | `CEO@12345678` | `CEO`, `ADMIN` | All Workspaces / Executive Dashboard |
| **System Administration** | System Administrator | `admin_officer` | `Admin@123456` | `ADMIN`, `EMPLOYEE` | System Settings & User Management |
| **Enterprise Superadmin** | Root Super Administrator | `khizra` | `Khizra@123456` | `CEO`, `CFO`, `ADMIN`, `HR_OFFICER` | Full Root System Access |
| **Finance & Accounts** | Department Head (CFO) | `cfo` | `CFO@12345678` | `CFO`, `FINANCE_HEAD`, `EMPLOYEE` | Financial Reports / Executive Cash Mgmt |
| **Finance & Accounts** | Department Employee (Finance Officer) | `finance_emp` | `Finance@1234` | `FINANCE_EMPLOYEE`, `EMPLOYEE` | Financial Reports / Invoicing / Payments |
| **Human Resources** | Department Head (HR Officer / Manager) | `hr_officer` | `HROfficer@1234` | `HR_OFFICER`, `EMPLOYEE` | HR & Staff Portal (Full Workforce Mgmt) |
| **Human Resources** | Department Employee (HR Assistant) | `hr_emp` | `HREmp@1234` | `EMPLOYEE` | My Staff Portal (Self-Service) |
| **Procurement & Buying** | Department Head (Procurement Head) | `procurement` | `Procure@1234` | `BUYING_HEAD`, `BUYING_EMPLOYEE`, `EMPLOYEE` | Procurement & PO Engine |
| **Procurement & Buying** | Department Employee (Purchase Officer) | `buying_emp` | `Buying@1234` | `BUYING_EMPLOYEE`, `EMPLOYEE` | Purchase Demands & Sourcing RFQs |
| **Warehouse & Stock** | Department Head (Warehouse Manager) | `stock_head` | `StockHead@1234` | `STOCK_HEAD`, `STOCK_EMPLOYEE`, `EMPLOYEE` | Central Stores & Stock Ledgers |
| **Warehouse & Stock** | Department Employee (Store Keeper) | `stock_keeper` | `Stock@1234567` | `STOCK_EMPLOYEE`, `EMPLOYEE` | Goods Receiving (GRN) & Store Check |
| **Manufacturing & Plant** | Department Head (Production Head) | `dept_head` | `DeptHead@1234` | `MANUFACTURING_HEAD`, `EMPLOYEE` | Manufacturing / BOM / Work Orders |
| **Manufacturing & Plant** | Department Employee (Floor Supervisor) | `mfg_emp` | `MfgEmp@1234` | `MANUFACTURING_EMPLOYEE`, `EMPLOYEE` | Work Orders & Job Card Logging |
| **Quality Control (QA)** | Department Head (QA Lead) | `quality_head` | `Quality@1234` | `MANUFACTURING_HEAD`, `EMPLOYEE` | Quality Inspections & Audit Templates |
| **Quality Control (QA)** | Department Employee (QA Inspector) | `quality_emp` | `QAEmp@1234` | `EMPLOYEE` | Inspection Readings & QC Logs |
| **Sales & Commercial** | Department Head (Sales Head) | `sales_head` | `SalesHead@1234` | `SALES_HEAD`, `SALES_EMPLOYEE`, `EMPLOYEE` | CRM Pipeline, Sales Orders & Pricing |
| **Sales & Commercial** | Department Employee (Sales Executive) | `sales_emp` | `SalesEmp@1234` | `SALES_EMPLOYEE`, `EMPLOYEE` | Assigned Leads & Draft Quotations |
| **Customer Support** | Department Head (Support Head) | `support_head` | `SupportHead@1234` | `SUPPORT_HEAD`, `SUPPORT_EMPLOYEE`, `EMPLOYEE` | Customer Support Tickets & SLAs |
| **Customer Support** | Department Employee (Support Agent) | `support_emp` | `SupportEmp@1234` | `SUPPORT_EMPLOYEE`, `EMPLOYEE` | Assigned Ticket Inquiries & Knowledge Base |
| **General Staff** | Cross-Department Baseline Staff | `employee` | `Employee@1234` | `EMPLOYEE` | My Staff Portal & My Cash Wallet |

---

## 3. Screen-by-Screen Permission Matrix

### 3.1. Finance & Accounts

#### Role: `finance_emp` (Finance Employee)
- **Permitted Workspaces:**
  - `financial_reports` (Accounts): Chart of Accounts, Journal Entry, General Ledger, Trial Balance.
  - `invoicing` (Invoicing): Sales Invoice, Purchase Invoice, Credit Note, Debit Note.
  - `payments` (Payments): Payment Request, Payment Entry, Payment Order, Payment Reconciliation.
  - `assets` (Assets): Asset Register, Categories, Locations, Depreciation Schedule.
  - `hr` (HR Portal): Employee Self-Service (view personal leaves, apply time off, personal salary slips with biometric attendance breakdown, submit tax proofs to HR).
  - `my-cash` (`/my-cash`): Petty Cash Wallet, Submit Expenses with receipt bills, Request Settlement.
  - `procurement` (Procurement): Purchase Requests (raising requisitions for stationery/office supplies), Goods Receiving inspection.
- **Action Rights:** View, Create, Draft entries. Cannot approve journal entries, sign off payments, or delete accounts.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard` and `❌ /overview` (Main Workspace Dashboards)
  - `❌ banking` (Bank Accounts, Reconciliation, Statement Importer — restricted to CFO)
  - `❌ /cash-management` (Master Cash Ledger, Allocations, Safe Transfers — restricted to CFO)
  - `❌ crm` (Leads, Opportunities, Pipelines)
  - `❌ selling` (Quotations, Sales Orders)
  - `❌ buying` (Supplier negotiation, RFQ sourcing)
  - `❌ stock` (Warehouses, Stock Entries)
  - `❌ manufacturing` (BOM, Production Plans, Job Cards)
  - `❌ quality` (Inspections, Non-Conformance)
  - `❌ support` (Customer Support Desk)
  - `❌ erpnext_settings` and `❌ /admin/users` (Admin Settings)

#### Role: `cfo` (Chief Financial Officer / Finance Head)
- **Permitted Workspaces:**
  - `financial_reports`: Full Chart of Accounts, Journal Entry approval, General Ledger, Financial Statements.
  - `banking`: Bank Reconciliation, Statement Importer, Bank Account Master, Import Logs.
  - `invoicing`: All Invoices, Credit/Debit Notes, Invoice Clearance & Three-Way Match.
  - `payments`: Payment Approval, Bank Payment Orders, Reconciliation.
  - `assets`: Asset Master, Capitalization, Depreciation Schedules.
  - `cash-management` (`/cash-management`): Executive Treasury Dashboard, Safe Management, Department Cash Allocations, Reconciliations & Ledger Adjustments.
  - `procurement`: Executive Dashboard, Approvals & Sign-offs (Form 3 financial approval), Invoice & Payment Clearance, Audit Log.
  - `hr`: Monthly Payroll Review & Approval, Staff Directory, Company Policies.
  - `dashboard`: Executive Financial Health & Workspace Overview.
- **Action Rights:** Full control, Approve, Sign-off, Export Excel/PDF, Delete drafts.
- **Strictly Blocked & Hidden:**
  - `❌ crm` (Sales Leads / Call logs)
  - `❌ manufacturing` (Shop floor routing / Job cards)
  - `❌ quality` (QA test logs)
  - `❌ support` (Customer Helpdesk tickets)
  - `❌ /admin/users` (User passwords / system admin)

---

### 3.2. Human Resources & People Operations

#### Role: `hr_officer` (HR Officer / Manager)
- **Permitted Workspaces:**
  - `hr` (HR & Staff Portal - Full Management):
    - Workforce Dashboard & Real-Time Headcount KPIs
    - Staff Directory & Department Tree Hierarchy
    - Daily Attendance & Biometric Turnstile Rostering (Punch corrections, regularization approvals)
    - Leave Requests Management (Approve/Reject employee leave applications)
    - **Monthly Payroll & Compensation Engine:** Trigger batch calculations from biometric attendance punches and approved leaves, review FBR tax withholdings, approve runs, mark disbursements.
    - Taxation & Benefits (Verify employee tax-saving investment proofs)
    - Recruitment & ATS (Create job postings, manage candidate interviews and offers)
    - Company Policies (View and update ARG Code of Conduct Doc No. 002)
  - `my-cash` (`/my-cash`): Personal petty cash claims and reimbursements.
  - `other_tools`: VoiceScribe AI audio transcription for HR interviews and disciplinary meetings.
  - `procurement`: Purchase Requests for HR and office supplies.
- **Action Rights:** Full HR Governance, Calculate Payroll, Regularize Attendance, Approve Leaves, Export HR Reports.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard` (Main Executive Workspace Dashboard)
  - `❌ financial_reports` (Chart of Accounts, Journal Entries)
  - `❌ banking` (Bank accounts, Statement Importer)
  - `❌ invoicing` and `❌ payments`
  - `❌ /cash-management` (Master Treasury)
  - `❌ crm` (Commercial Leads)
  - `❌ manufacturing`, `❌ stock`, `❌ quality`, `❌ support`, `❌ erpnext_settings`

---

### 3.3. Procurement & Purchasing

#### Role: `procurement` (Procurement Head / Buyer)
- **Permitted Workspaces:**
  - `procurement` (Full Workspace): Executive Dashboard, Purchase Requests Register, Approvals & Sign-offs (Form 2 Sourcing), Quotes & Price Comparison (Comparative Statements), Purchase Orders (PO issuance), Registered Suppliers & Due Diligence, Central Stores, Audit Trail.
  - `buying`: Suppliers Master, Material Requests, Request for Quotation (RFQ), Supplier Quotations.
  - `stock`: Central Stores, Item Master, Purchase Receipts.
  - `hr`: My Staff Portal (Personal attendance, leaves, payslips, policies).
  - `my-cash`: Petty cash claims.
- **Action Rights:** Approve RFQs, Select winning vendors, Issue POs, Export Comparative Statements.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard` (Main Executive Dashboard)
  - `❌ financial_reports`, `❌ banking`, `❌ invoicing`, `❌ payments`, `❌ /cash-management`
  - `❌ crm`, `❌ selling`, `❌ manufacturing`, `❌ support`, `❌ erpnext_settings`

#### Role: `buying_emp` (Purchase Officer)
- **Permitted Workspaces:**
  - `buying`: Material Requests, Request for Quotation (RFQ), Supplier Quotations data entry.
  - `procurement`: Purchase Requests viewing, comparative statement price sourcing.
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Create, Draft, View. Cannot issue final POs or sign off vendor contracts.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard`, `❌ PO Sign-offs`, `❌ Finance & Accounts`, `❌ Banking`, `❌ Invoicing`, `❌ CRM`, `❌ Manufacturing`

---

### 3.4. Warehouse & Stock Management

#### Role: `stock_head` (Warehouse Manager)
- **Permitted Workspaces:**
  - `stock`: Item Master, Warehouse Locations, Stock Entry (Receipt, Issue, Transfer), Purchase Receipt, Delivery Note.
  - `procurement`: Goods Receiving & Inspection, Central Stores & Inventory, Purchase Requests.
  - `hr`: My Staff Portal & Policies.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Authorize stock transfers, Approve inventory adjustments, Conduct stock audits.

#### Role: `stock_keeper` (Store Keeper)
- **Permitted Workspaces:**
  - `procurement`: Goods Receiving & Inspection (GRN logging), Central Stores (physical inventory count), Purchase Requests.
  - `stock`: Stock Entry (Receipts & Issues), Purchase Receipts.
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Inspect delivered shipments, Record GRN, Log physical item counts.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard`, `❌ PO Generation & Pricing`, `❌ Finance, Banking, Accounts`, `❌ HR Payroll`, `❌ CRM, Sales`

---

### 3.5. Manufacturing & Production

#### Role: `dept_head` (Plant Manager / Production Head)
- **Permitted Workspaces:**
  - `manufacturing`: Bill of Materials (BOM), Production Plans, Work Orders, Job Cards.
  - `quality`: Quality Inspection Templates, Non-Conformance, Quality Actions.
  - `procurement`: Purchase Requests (Department Demands) & Department Head Form 1 Approvals.
  - `hr`: My Staff Portal & Team Attendance tracking.
  - `my-cash`: Department petty cash wallet.
- **Action Rights:** Approve BOMs, Release Work Orders, Sign departmental purchase demands.

#### Role: `mfg_emp` (Production Operator / Floor Lead)
- **Permitted Workspaces:**
  - `manufacturing`: Assigned Work Orders, Job Card time and quantity logging.
  - `hr`: My Staff Portal (biometric attendance, payslips, leaves).
  - `my-cash`: Routine allowance claims.
- **Action Rights:** Log job cards, record completed output.
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard`, `❌ BOM Costing & Approvals`, `❌ Financial Accounts`, `❌ Banking`, `❌ Invoicing`, `❌ Procurement POs`

---

### 3.6. Quality Assurance (QA)

#### Role: `quality_head` (QA Head)
- **Permitted Workspaces:**
  - `quality`: Quality Inspections, Inspection Templates, Non-Conformance Reports, Corrective Actions.
  - `manufacturing`: Work Orders viewing.
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Sign off quality certificates, Approve inspection templates.

#### Role: `quality_emp` (QA Inspector)
- **Permitted Workspaces:**
  - `quality`: Quality Inspections (logging test values against parameters).
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Log inspection readings, flag failed batches.

---

### 3.7. Sales & Commercial / CRM

#### Role: `sales_head` (Head of Sales & Commercial)
- **Permitted Workspaces:**
  - `crm`: Leads, Prospects, Opportunities, Contacts, Sales Pipeline.
  - `selling`: Customers, Quotations, Sales Orders, Delivery Notes.
  - `procurement`: Purchase Requests (Commercial needs).
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:** Approve discounts, Authorize Sales Orders, Export sales analytics.

#### Role: `sales_emp` (Sales Executive)
- **Permitted Workspaces:**
  - `crm`: Assigned Leads, Opportunities, Call activities.
  - `selling`: Draft Quotations within standard price lists.
  - `hr`: My Staff Portal.
  - `my-cash`: Travel expense claims.
- **Action Rights:** Create Leads, Draft Quotations. Cannot finalize sales orders without HOD sign-off.

---

### 3.8. Customer Support & Service

#### Role: `support_head` & `support_emp`
- **Permitted Workspaces:**
  - `support`: Issues, Issue Types, Issue Priority, Service Level Agreements (SLAs).
  - `hr`: My Staff Portal.
  - `my-cash`: Petty cash wallet.
- **Action Rights:**
  - `support_head`: Configure SLAs, assign tickets, close escalated grievances.
  - `support_emp`: Update ticket statuses, post customer replies.

---

### 3.9. General Baseline Staff

#### Role: `employee` (Standard Staff — Tariq Khan)
- **Permitted Workspaces:**
  - `hr`: My Staff Portal (View personal leave days, apply for time off, download personal salary slips with attendance breakdown, submit tax proofs directly to HR, view ARG Policies).
  - `my-cash` (`/my-cash`): Personal petty cash wallet, upload expense bills, request settlement.
  - `procurement`: Purchase Requests (submit departmental purchase requests).
- **Strictly Blocked & Hidden:**
  - `❌ /dashboard` and `❌ /overview`
  - `❌ All other 12 operational modules` (Accounts, Banking, Invoicing, Payments, CRM, Selling, Buying, Stock, Manufacturing, Quality, Support, Admin Settings).

---

### 3.10. Executive Leadership & Administration

#### Roles: `ceo` and `admin_officer`
- **Permitted Workspaces:**
  - `dashboard`: Main Executive Dashboard & Group Financial Overview.
  - **All 17 Modules & Workspaces:** Full access to Accounts, Banking, Invoicing, Payments, Assets, Procurement, HR, CRM, Selling, Buying, Stock, Manufacturing, Quality, Support, ARG Projects, Other Tools.
  - `admin_officer` has exclusive administrative authority over `erpnext_settings` and `/admin/users` (Employee Account Management & Role Assignment).
- **Action Rights:** Unrestricted enterprise governance.

---

## 4. Special Workspace Architectural Rules

### 4.1. The Main Workspace Dashboard (`/dashboard`)
- **Access Rule:** Accessible **only** to `CEO`, `ADMIN`, `CFO`, `FINANCE_HEAD`, and Department Heads (`_HEAD`).
- **Employee Redirection:** All employees (`finance_emp`, `buying_emp`, `stock_keeper`, `mfg_emp`, `sales_emp`, `support_emp`, `employee`) are completely blocked from `/dashboard` and `/overview`. Upon login, they are automatically routed to their permissible operational home:
  - Finance Officer $\rightarrow$ `/financial-reports` (Accounts)
  - HR Officer $\rightarrow$ `/hr` (Staff Portal)
  - Purchase Officer $\rightarrow$ `/procurement`
  - Store Keeper $\rightarrow$ `/procurement/goods-receipts`
  - Production Operator $\rightarrow$ `/manufacturing`
  - Sales Executive $\rightarrow$ `/crm`
  - General Staff $\rightarrow$ `/hr/my-staff-portal`

### 4.2. Executive Cash Management vs Employee My Cash
- **`/cash-management`:** Authorizes cash withdrawals from Meezan Bank, allocates money to department heads, conducts safe vault audits, and approves ledger reconciliations. Strictly gated to `CFO`, `FINANCE_HEAD`, `CEO`, and `ADMIN`.
- **`/my-cash`:** Personal employee wallet for field transportation, fuel, and meal bills. Open to all users holding the `EMPLOYEE` role.

---

## 5. Document Availability & Verification

- **Official PDF File Path:** `c:\Users\pp\Downloads\KASAM SE FINAL ERP\ERP\erp-frontend\ARG_ERP_Strict_RBAC_Role_Screen_Matrix.pdf`
- **Documentation Copy:** `c:\Users\pp\Downloads\KASAM SE FINAL ERP\ERP\erp-frontend\erp-frontend\docs\ARG_ERP_Strict_RBAC_Role_Screen_Matrix.pdf`
- **Specification Source:** `c:\Users\pp\Downloads\KASAM SE FINAL ERP\ERP\erp-frontend\erp-frontend\docs\RBAC_SPECIFICATION.md`
