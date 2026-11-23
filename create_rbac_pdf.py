import os
import sys
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    KeepTogether,
    HRFlowable,
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))

        # Running header (on pages > 1)
        if self._pageNumber > 1:
            self.drawString(54, 11 * inch - 36, "AL-RAHIM GROUP OF COMPANIES (ARG) — ENTERPRISE RESOURCE PLANNING")
            self.drawRightString(8.5 * inch - 54, 11 * inch - 36, "STRICT RBAC & SCREEN VISIBILITY SPECIFICATION")
            self.setStrokeColor(colors.HexColor("#cbd5e1"))
            self.setLineWidth(0.5)
            self.line(54, 11 * inch - 40, 8.5 * inch - 54, 11 * inch - 40)

        # Running footer (all pages)
        self.setStrokeColor(colors.HexColor("#cbd5e1"))
        self.setLineWidth(0.5)
        self.line(54, 46, 8.5 * inch - 54, 46)

        self.drawString(54, 32, "STRICTLY CONFIDENTIAL — INTERNAL ERP GOVERNANCE DOCUMENT (DOC NO: ARG-RBAC-003)")
        page_text = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(8.5 * inch - 54, 32, page_text)
        self.restoreState()


def generate_rbac_pdf(output_path: str):
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
    )

    styles = getSampleStyleSheet()

    # Custom styles
    primary_color = colors.HexColor("#123f91")
    secondary_color = colors.HexColor("#0f172a")
    text_color = colors.HexColor("#1e293b")
    gold_color = colors.HexColor("#b45309")
    accent_bg = colors.HexColor("#f8fafc")

    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=20,
        leading=24,
        textColor=primary_color,
        alignment=TA_LEFT,
    )

    subtitle_style = ParagraphStyle(
        'DocSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=gold_color,
        alignment=TA_LEFT,
        spaceAfter=10,
    )

    meta_style = ParagraphStyle(
        'DocMeta',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#475569"),
    )

    h1_style = ParagraphStyle(
        'SectionH1',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=13,
        leading=17,
        textColor=primary_color,
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True,
    )

    h2_style = ParagraphStyle(
        'SectionH2',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10.5,
        leading=14,
        textColor=secondary_color,
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True,
    )

    body_style = ParagraphStyle(
        'BodyDark',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=text_color,
        alignment=TA_JUSTIFY,
        spaceAfter=6,
    )

    bullet_style = ParagraphStyle(
        'BulletDark',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=text_color,
        leftIndent=14,
        firstLineIndent=-10,
        spaceAfter=3,
    )

    table_header_style = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=colors.white,
        alignment=TA_LEFT,
    )

    table_cell_style = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7.5,
        leading=9.5,
        textColor=text_color,
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7.5,
        leading=9.5,
        textColor=secondary_color,
    )

    table_cell_green = ParagraphStyle(
        'TableCellGreen',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7,
        leading=9,
        textColor=colors.HexColor("#047857"),
    )

    table_cell_red = ParagraphStyle(
        'TableCellRed',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7,
        leading=9,
        textColor=colors.HexColor("#b91c1c"),
    )

    story = []

    # ---------------------------------------------------------
    # COVER / HEADER BANNER
    # ---------------------------------------------------------
    story.append(Paragraph("AL-RAHIM GROUP OF COMPANIES (ARG)", subtitle_style))
    story.append(Paragraph("ENTERPRISE ROLE-BASED ACCESS CONTROL (RBAC) & SCREEN VISIBILITY MATRIX", title_style))
    story.append(Spacer(1, 4))
    story.append(HRFlowable(width="100%", thickness=2, color=primary_color, spaceAfter=8))

    meta_table_data = [
        [
            Paragraph("<b>Document No:</b> ARG-DOC-RBAC-003", meta_style),
            Paragraph("<b>Effective Date:</b> 23 November 2026", meta_style),
            Paragraph("<b>Classification:</b> STRICTLY CONFIDENTIAL", meta_style),
        ],
        [
            Paragraph("<b>Version:</b> 2.0 (Strict Security Enforced)", meta_style),
            Paragraph("<b>Scope:</b> All ERP Modules, Tabs & Workspaces", meta_style),
            Paragraph("<b>Authority:</b> Group Board & IT Security", meta_style),
        ],
    ]
    meta_table = Table(meta_table_data, colWidths=[2.3 * inch, 2.5 * inch, 2.4 * inch])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#f1f5f9")),
        ('PADDING', (0, 0), (-1, -1), 5),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # ---------------------------------------------------------
    # SECTION 1: EXECUTIVE MANDATE & GOVERNANCE PRINCIPLES
    # ---------------------------------------------------------
    story.append(Paragraph("1. Executive Mandate & RBAC Governance Principles", h1_style))
    story.append(Paragraph(
        "This specification establishes the rigorous, enterprise-grade Role-Based Access Control (RBAC) "
        "policy for the Al-Rahim Group (ARG) ERP ecosystem. The objective is to enforce the <b>Principle of Least Privilege (PoLP)</b> "
        "and strict <b>Segregation of Duties (SoD)</b> so that employees only see screens, tabs, and action controls "
        "directly required for their designated departmental responsibilities.",
        body_style
    ))
    story.append(Paragraph(
        "<b>Core Architectural Rules:</b>",
        body_style
    ))
    story.append(Paragraph("&bull; <b>Departmental Isolation:</b> An employee in Finance must only access screens relevant to Finance & Accounts, the HR portal (for personal self-service/payroll slips), My Cash (petty cash claims), and Procurement (raising requisitions). They must be strictly prohibited and shielded from the Main Workspace Dashboard, CRM, Manufacturing, Quality, Stock, Selling, Customer Support, and System Settings.", bullet_style))
    story.append(Paragraph("&bull; <b>Zero Unauthorized Leakage:</b> Workspaces outside an employee's authorized domain are entirely omitted from the navigation sidebar and blocked at the route and API level. Direct URL manipulations redirect immediately to the user's permissible operational landing tab with an access denied security notification.", bullet_style))
    story.append(Paragraph("&bull; <b>Executive & Governance Visibility:</b> The CEO and System Administrator maintain comprehensive 360-degree visibility across all business units. The CFO has complete oversight across all financial, cash, accounts, banking, and procurement approval pipelines, while operational floor tabs (CRM leads, support tickets, manufacturing shop floor) are hidden.", bullet_style))
    story.append(Paragraph("&bull; <b>Preservation of Existing Logins:</b> Existing active production credentials (such as <code>hr_officer</code>, <code>procurement</code>, <code>stock_keeper</code>, <code>cfo</code>, <code>ceo</code>, <code>admin_officer</code>, <code>dept_head</code>, <code>employee</code>, <code>khizra</code>) are strictly preserved and remain 100% active and un-tampered.", bullet_style))
    story.append(Paragraph("&bull; <b>One Head & One Employee Standard:</b> Every department in the organization is structured with exactly one Department Head account (empowered with review, approval, and management controls) and one Department Employee account (equipped with transactional creation and execution controls).", bullet_style))

    story.append(Spacer(1, 8))

    # ---------------------------------------------------------
    # SECTION 2: MASTER ACCOUNT & CREDENTIAL DIRECTORY
    # ---------------------------------------------------------
    story.append(Paragraph("2. Master Organization Account & Credential Directory", h1_style))
    story.append(Paragraph(
        "The table below enumerates the complete user roster configured for ARG ERP, implementing the required "
        "One Department Head and One Department Employee hierarchy across all functional departments:",
        body_style
    ))

    account_table_headers = [
        Paragraph("<b>Department / Tier</b>", table_header_style),
        Paragraph("<b>Account Level</b>", table_header_style),
        Paragraph("<b>Username</b>", table_header_style),
        Paragraph("<b>Initial Password</b>", table_header_style),
        Paragraph("<b>System Roles</b>", table_header_style),
        Paragraph("<b>Primary Workspace</b>", table_header_style),
    ]

    account_rows = [
        # Executive
        [
            Paragraph("<b>Executive Leadership</b>", table_cell_bold),
            Paragraph("Group CEO", table_cell_style),
            Paragraph("<b>ceo</b>", table_cell_bold),
            Paragraph("<code>CEO@12345678</code>", table_cell_style),
            Paragraph("CEO, ADMIN", table_cell_style),
            Paragraph("All Workspaces / Executive", table_cell_style),
        ],
        [
            Paragraph("<b>System Administration</b>", table_cell_bold),
            Paragraph("System Admin", table_cell_style),
            Paragraph("<b>admin_officer</b>", table_cell_bold),
            Paragraph("<code>Admin@123456</code>", table_cell_style),
            Paragraph("ADMIN, EMPLOYEE", table_cell_style),
            Paragraph("All Workspaces / Settings", table_cell_style),
        ],
        [
            Paragraph("<b>Enterprise Superadmin</b>", table_cell_bold),
            Paragraph("Super Administrator", table_cell_style),
            Paragraph("<b>khizra</b>", table_cell_bold),
            Paragraph("<code>Khizra@123456</code>", table_cell_style),
            Paragraph("CEO, CFO, ADMIN, HR_OFFICER", table_cell_style),
            Paragraph("Full Root System Access", table_cell_style),
        ],
        # Finance
        [
            Paragraph("<b>Finance & Accounts</b>", table_cell_bold),
            Paragraph("Department Head (CFO)", table_cell_style),
            Paragraph("<b>cfo</b>", table_cell_bold),
            Paragraph("<code>CFO@12345678</code>", table_cell_style),
            Paragraph("CFO, FINANCE_HEAD, EMPLOYEE", table_cell_style),
            Paragraph("Financial Reports / Cash Mgmt", table_cell_style),
        ],
        [
            Paragraph("<b>Finance & Accounts</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>finance_emp</b>", table_cell_bold),
            Paragraph("<code>Finance@1234</code>", table_cell_style),
            Paragraph("FINANCE_EMPLOYEE, EMPLOYEE", table_cell_style),
            Paragraph("Financial Reports / Invoicing", table_cell_style),
        ],
        # HR
        [
            Paragraph("<b>Human Resources</b>", table_cell_bold),
            Paragraph("Department Head (HR Mgr)", table_cell_style),
            Paragraph("<b>hr_officer</b>", table_cell_bold),
            Paragraph("<code>HROfficer@1234</code>", table_cell_style),
            Paragraph("HR_OFFICER, EMPLOYEE", table_cell_style),
            Paragraph("HR & Staff Portal (Full)", table_cell_style),
        ],
        [
            Paragraph("<b>Human Resources</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>hr_emp</b>", table_cell_bold),
            Paragraph("<code>HREmp@1234</code>", table_cell_style),
            Paragraph("EMPLOYEE", table_cell_style),
            Paragraph("HR Staff Self-Service", table_cell_style),
        ],
        # Procurement
        [
            Paragraph("<b>Procurement / Buying</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>procurement</b>", table_cell_bold),
            Paragraph("<code>Procure@1234</code>", table_cell_style),
            Paragraph("BUYING_HEAD, BUYING_EMP, EMP", table_cell_style),
            Paragraph("Procurement & PO Engine", table_cell_style),
        ],
        [
            Paragraph("<b>Procurement / Buying</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>buying_emp</b>", table_cell_bold),
            Paragraph("<code>Buying@1234</code>", table_cell_style),
            Paragraph("BUYING_EMPLOYEE, EMPLOYEE", table_cell_style),
            Paragraph("Purchase Requests / RFQ", table_cell_style),
        ],
        # Stock / Warehouse
        [
            Paragraph("<b>Warehouse & Stock</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>stock_head</b>", table_cell_bold),
            Paragraph("<code>StockHead@1234</code>", table_cell_style),
            Paragraph("STOCK_HEAD, STOCK_EMP, EMP", table_cell_style),
            Paragraph("Central Stores & Inventory", table_cell_style),
        ],
        [
            Paragraph("<b>Warehouse & Stock</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>stock_keeper</b>", table_cell_bold),
            Paragraph("<code>Stock@1234567</code>", table_cell_style),
            Paragraph("STOCK_EMPLOYEE, EMPLOYEE", table_cell_style),
            Paragraph("Goods Receiving & Store Check", table_cell_style),
        ],
        # Manufacturing
        [
            Paragraph("<b>Manufacturing & Plant</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>dept_head</b>", table_cell_bold),
            Paragraph("<code>DeptHead@1234</code>", table_cell_style),
            Paragraph("MANUFACTURING_HEAD, EMPLOYEE", table_cell_style),
            Paragraph("Manufacturing / BOM / Work Orders", table_cell_style),
        ],
        [
            Paragraph("<b>Manufacturing & Plant</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>mfg_emp</b>", table_cell_bold),
            Paragraph("<code>MfgEmp@1234</code>", table_cell_style),
            Paragraph("MANUFACTURING_EMPLOYEE, EMP", table_cell_style),
            Paragraph("Work Orders & Job Cards", table_cell_style),
        ],
        # Quality
        [
            Paragraph("<b>Quality Assurance (QA)</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>quality_head</b>", table_cell_bold),
            Paragraph("<code>Quality@1234</code>", table_cell_style),
            Paragraph("MANUFACTURING_HEAD, EMPLOYEE", table_cell_style),
            Paragraph("Quality Inspections & Audits", table_cell_style),
        ],
        [
            Paragraph("<b>Quality Assurance (QA)</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>quality_emp</b>", table_cell_bold),
            Paragraph("<code>QAEmp@1234</code>", table_cell_style),
            Paragraph("EMPLOYEE", table_cell_style),
            Paragraph("Quality Logs & Test Entries", table_cell_style),
        ],
        # Sales & CRM
        [
            Paragraph("<b>Sales & Commercial</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>sales_head</b>", table_cell_bold),
            Paragraph("<code>SalesHead@1234</code>", table_cell_style),
            Paragraph("SALES_HEAD, SALES_EMP, EMP", table_cell_style),
            Paragraph("CRM Leads & Pipeline, Sales Orders", table_cell_style),
        ],
        [
            Paragraph("<b>Sales & Commercial</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>sales_emp</b>", table_cell_bold),
            Paragraph("<code>SalesEmp@1234</code>", table_cell_style),
            Paragraph("SALES_EMPLOYEE, EMPLOYEE", table_cell_style),
            Paragraph("Lead Tracking & Quotations", table_cell_style),
        ],
        # Customer Support
        [
            Paragraph("<b>Customer Support</b>", table_cell_bold),
            Paragraph("Department Head", table_cell_style),
            Paragraph("<b>support_head</b>", table_cell_bold),
            Paragraph("<code>SupportHead@1234</code>", table_cell_style),
            Paragraph("SUPPORT_HEAD, SUPPORT_EMP, EMP", table_cell_style),
            Paragraph("Support Tickets & SLA Matrix", table_cell_style),
        ],
        [
            Paragraph("<b>Customer Support</b>", table_cell_bold),
            Paragraph("Department Employee", table_cell_style),
            Paragraph("<b>support_emp</b>", table_cell_bold),
            Paragraph("<code>SupportEmp@1234</code>", table_cell_style),
            Paragraph("SUPPORT_EMPLOYEE, EMPLOYEE", table_cell_style),
            Paragraph("Customer Inquiries & Issues", table_cell_style),
        ],
        # Baseline Staff
        [
            Paragraph("<b>General Cross-Functional</b>", table_cell_bold),
            Paragraph("Standard Staff Member", table_cell_style),
            Paragraph("<b>employee</b>", table_cell_bold),
            Paragraph("<code>Employee@1234</code>", table_cell_style),
            Paragraph("EMPLOYEE", table_cell_style),
            Paragraph("My Staff Portal & My Cash", table_cell_style),
        ],
    ]

    account_table = Table([account_table_headers] + account_rows, colWidths=[1.3 * inch, 1.1 * inch, 0.9 * inch, 1.1 * inch, 1.5 * inch, 1.3 * inch])
    account_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), primary_color),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('PADDING', (0, 0), (-1, -1), 3.5),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
    ]))

    story.append(account_table)
    story.append(Spacer(1, 14))

    # ---------------------------------------------------------
    # SECTION 3: TAB & SCREEN PERMISSION MATRIX BY ROLE
    # ---------------------------------------------------------
    story.append(PageBreak())
    story.append(Paragraph("3. Tab & Screen Permission Matrix by Role", h1_style))
    story.append(Paragraph(
        "The following matrix details the exact screens accessible versus strictly blocked for each corporate role. "
        "Every cell indicates whether the user can view, draft, approve, or export records within that screen.",
        body_style
    ))

    matrix_headers = [
        Paragraph("<b>Role / Login</b>", table_header_style),
        Paragraph("<b>Workspace / Module</b>", table_header_style),
        Paragraph("<b>Authorized Tabs & Sub-Screens</b>", table_header_style),
        Paragraph("<b>Action Rights</b>", table_header_style),
        Paragraph("<b>Strictly Blocked / Hidden Screens</b>", table_header_style),
    ]

    matrix_rows = [
        # Finance Employee
        [
            Paragraph("<b>Finance Employee</b><br/><code>finance_emp</code>", table_cell_bold),
            Paragraph("Financial Reports,<br/>Invoicing, Payments,<br/>Assets, My Cash, HR, Procurement", table_cell_style),
            Paragraph("&bull; Chart of Accounts, Journal Entry, General Ledger, Trial Balance<br/>&bull; Sales/Purchase Invoices, Debit/Credit Notes<br/>&bull; Payment Entry, Payment Request<br/>&bull; Asset Register & Depreciation<br/>&bull; My Cash (wallet & expense bills)<br/>&bull; HR Portal (ESS, my payslips, leaves)<br/>&bull; Procurement (Purchase Requests)", table_cell_style),
            Paragraph("<b>View, Create, Draft</b><br/>(Cannot approve or delete)", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b> (/dashboard)<br/>&bull; <b>Banking</b> (Reconciliation & Importer)<br/>&bull; <b>Cash Management Exec</b> (/cash-mgmt)<br/>&bull; <b>CRM & Sales</b> (Leads, Quotations)<br/>&bull; <b>Stock & Warehouse</b><br/>&bull; <b>Manufacturing & Quality</b><br/>&bull; <b>Support & Admin Settings</b>", table_cell_red),
        ],
        # CFO
        [
            Paragraph("<b>CFO / Finance Head</b><br/><code>cfo</code>", table_cell_bold),
            Paragraph("Dashboard, Accounts,<br/>Banking, Invoicing,<br/>Payments, Assets,<br/>Cash Mgmt, Procurement,<br/>HR & Policies", table_cell_style),
            Paragraph("&bull; <b>Main Workspace Dashboard</b> (/dashboard)<br/>&bull; Full Financial Reports & General Ledger<br/>&bull; Full Banking, Accounts & Bank Reconciliation<br/>&bull; Invoicing & Three-Way Match Clearance<br/>&bull; Payment Approvals & Orders<br/>&bull; <b>Executive Cash Management</b> (allocations, accounts, adjustments, settlements)<br/>&bull; Procurement (Sign-offs, POs, Audit)<br/>&bull; HR (Monthly Payroll review & approval)", table_cell_style),
            Paragraph("<b>Full Control, Sign-off,<br/>Approve, Export</b>", table_cell_green),
            Paragraph("&bull; <b>CRM Operations</b> (Leads/Prospects)<br/>&bull; <b>Manufacturing Shop Floor</b> (Job cards)<br/>&bull; <b>Quality Non-Conformance Logs</b><br/>&bull; <b>Customer Support Desk</b><br/>&bull; <b>Admin User Password Tools</b>", table_cell_red),
        ],
        # HR Officer
        [
            Paragraph("<b>HR Officer / Manager</b><br/><code>hr_officer</code>", table_cell_bold),
            Paragraph("HR & Staff Portal,<br/>My Cash, Other Tools,<br/>Procurement Requests", table_cell_style),
            Paragraph("&bull; <b>HR Master Dashboard & Workforce KPIs</b><br/>&bull; Staff Directory & Team Hierarchy<br/>&bull; Daily Attendance, Rosters & Shifts<br/>&bull; Leave Requests & Balance Adjustments<br/>&bull; <b>Monthly Payroll Engine</b> (Calculate, run, view all slips, tax withholding)<br/>&bull; Taxation Proof Verification & Medical<br/>&bull; Job Openings & Hiring Pipeline (ATS)<br/>&bull; Company Policies (View & Edit)<br/>&bull; My Cash & VoiceScribe Transcription<br/>&bull; Procurement (Requisitions for HR)", table_cell_style),
            Paragraph("<b>Full HR Management,<br/>Approve, Calculate,<br/>Export Reports</b>", table_cell_green),
            Paragraph("&bull; <b>Main Workspace Dashboard</b><br/>&bull; <b>Financial Reports & Accounts</b><br/>&bull; <b>Banking & Invoicing</b><br/>&bull; <b>Executive Cash Ledger</b><br/>&bull; <b>CRM Leads & Opportunities</b><br/>&bull; <b>Stock & Inventory Ledgers</b><br/>&bull; <b>Manufacturing & QA</b><br/>&bull; <b>Admin System Settings</b>", table_cell_red),
        ],
        # Procurement Head
        [
            Paragraph("<b>Procurement Head</b><br/><code>procurement</code>", table_cell_bold),
            Paragraph("Procurement (Full),<br/>Buying, Central Stores,<br/>HR Portal, My Cash", table_cell_style),
            Paragraph("&bull; Executive Procurement Dashboard<br/>&bull; Purchase Requests & Demand Register<br/>&bull; Approvals & Departmental Sign-offs<br/>&bull; Comparative Statements & Quotations<br/>&bull; <b>Purchase Orders (PO) Generation</b><br/>&bull; Registered Suppliers & Due Diligence<br/>&bull; Central Stores & Stock Overview<br/>&bull; Audit Trail & Compliance Log<br/>&bull; Buying Workspace (Suppliers, RFQs)<br/>&bull; HR Self-Service & My Cash", table_cell_style),
            Paragraph("<b>Approve RFQs, Issue POs,<br/>Select Vendors, Export</b>", table_cell_green),
            Paragraph("&bull; <b>Main Workspace Dashboard</b><br/>&bull; <b>Accounts & Banking</b><br/>&bull; <b>Invoicing & Payments Ledger</b><br/>&bull; <b>Cash Management Exec</b><br/>&bull; <b>HR Payroll Calculation</b><br/>&bull; <b>Manufacturing & QA Shop Floor</b><br/>&bull; <b>CRM & Sales Orders</b>", table_cell_red),
        ],
        # Purchase Officer
        [
            Paragraph("<b>Purchase Officer</b><br/><code>buying_emp</code>", table_cell_bold),
            Paragraph("Buying, Procurement<br/>(Operational), HR, My Cash", table_cell_style),
            Paragraph("&bull; Material Requests & RFQ Drafting<br/>&bull; Supplier Quotations Data Entry<br/>&bull; Draft Comparative Statement sourcing<br/>&bull; Purchase Requisitions viewing<br/>&bull; HR Self-Service & My Cash Wallet", table_cell_style),
            Paragraph("<b>Draft, Create, View</b><br/>(No PO issuance/approval)", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>PO Authorization / Sign-offs</b><br/>&bull; <b>Invoice Three-Way Match</b><br/>&bull; <b>Finance, Banking, Accounts</b><br/>&bull; <b>CRM, Manufacturing, Support</b>", table_cell_red),
        ],
        # Store Keeper
        [
            Paragraph("<b>Store Keeper</b><br/><code>stock_keeper</code>", table_cell_bold),
            Paragraph("Stock, Procurement<br/>(Stores), HR, My Cash", table_cell_style),
            Paragraph("&bull; Goods Receiving & Inspection (GRN)<br/>&bull; Central Stores & Physical Inventory Count<br/>&bull; Stock Entries (Issue, Receive, Transfer)<br/>&bull; Delivery Notes verification<br/>&bull; HR Self-Service & My Cash Wallet", table_cell_style),
            Paragraph("<b>Log GRN, Inspect Items,<br/>Update Stock Levels</b>", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>PO Generation & Pricing</b><br/>&bull; <b>Comparative Quotes</b><br/>&bull; <b>Accounts, Banking, Invoicing</b><br/>&bull; <b>HR Payroll & Recruitment</b><br/>&bull; <b>CRM & Customer Support</b>", table_cell_red),
        ],
        # Manufacturing Head
        [
            Paragraph("<b>Production Head</b><br/><code>dept_head</code>", table_cell_bold),
            Paragraph("Manufacturing, Quality,<br/>Procurement Requisitions,<br/>HR Portal, My Cash", table_cell_style),
            Paragraph("&bull; Bill of Materials (BOM) & Routing<br/>&bull; Production Plans & Work Orders<br/>&bull; Job Card Scheduling & Machine Allocation<br/>&bull; Quality Inspection Templates & Standards<br/>&bull; Procurement Purchase Demands & Sign-offs<br/>&bull; HR Staff Portal (team attendance & leaves)<br/>&bull; My Cash petty cash", table_cell_style),
            Paragraph("<b>Approve BOM, Authorize<br/>Production, Sign Demands</b>", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>Accounts, Banking, Invoicing</b><br/>&bull; <b>Cash Management Exec</b><br/>&bull; <b>Procurement POs & Supplier Pricing</b><br/>&bull; <b>HR Company Payroll Engine</b><br/>&bull; <b>CRM Sales Pipelines</b>", table_cell_red),
        ],
        # Production Operator
        [
            Paragraph("<b>Production Operator</b><br/><code>mfg_emp</code>", table_cell_bold),
            Paragraph("Manufacturing (Floor),<br/>HR Portal, My Cash", table_cell_style),
            Paragraph("&bull; Assigned Work Orders viewing<br/>&bull; Job Card time and quantity logging<br/>&bull; Material Request drafting for raw materials<br/>&bull; HR Self-Service (punches, slips, leaves)<br/>&bull; My Cash (routine allowances)", table_cell_style),
            Paragraph("<b>Update Job Cards,<br/>Log Floor Output</b>", table_cell_green),
            Paragraph("&bull; <b>All Financial & Invoicing Tabs</b><br/>&bull; <b>BOM Approval & Costing</b><br/>&bull; <b>Procurement POs & Vendors</b><br/>&bull; <b>CRM, Sales, Support, Settings</b>", table_cell_red),
        ],
        # Sales Head
        [
            Paragraph("<b>Sales Head</b><br/><code>sales_head</code>", table_cell_bold),
            Paragraph("CRM, Selling,<br/>Procurement Requests,<br/>HR Portal, My Cash", table_cell_style),
            Paragraph("&bull; Lead Generation & Opportunity Pipeline<br/>&bull; Customer Master & Contact Directory<br/>&bull; Quotations, Pricing & Sales Orders<br/>&bull; Delivery Schedule Coordination<br/>&bull; Procurement Requests (Commercial needs)<br/>&bull; HR Self-Service & My Cash", table_cell_style),
            Paragraph("<b>Approve Discounts, Sign<br/>Sales Orders, Export CRM</b>", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>General Ledger & Banking</b><br/>&bull; <b>Manufacturing & Shop Floor</b><br/>&bull; <b>Supplier Sourcing & Purchasing</b><br/>&bull; <b>HR Company Payroll Engine</b>", table_cell_red),
        ],
        # Sales Executive
        [
            Paragraph("<b>Sales Executive</b><br/><code>sales_emp</code>", table_cell_bold),
            Paragraph("CRM (Assigned), Selling<br/>(Drafts), HR, My Cash", table_cell_style),
            Paragraph("&bull; Assigned Leads & Activity Call Logs<br/>&bull; Opportunity Progression tracking<br/>&bull; Draft Quotation entry (within price rules)<br/>&bull; HR Self-Service & My Cash", table_cell_style),
            Paragraph("<b>Create Leads, Draft Quotes,<br/>Log Activities</b>", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>Sales Order Final Approval</b><br/>&bull; <b>All Finance, Banking, Accounts</b><br/>&bull; <b>Production, Stock, Support</b>", table_cell_red),
        ],
        # Support Head & Agent
        [
            Paragraph("<b>Customer Support</b><br/><code>support_head</code> /<br/><code>support_emp</code>", table_cell_bold),
            Paragraph("Support, Knowledge Base,<br/>HR Portal, My Cash", table_cell_style),
            Paragraph("&bull; Customer Issues & Warranty Tickets<br/>&bull; Issue Priority & SLA Allocation<br/>&bull; Knowledge Base & Resolution Articles<br/>&bull; HR Self-Service & My Cash", table_cell_style),
            Paragraph("<b>Head: SLA Admin, Close<br/>Agent: Reply & Resolve</b>", table_cell_green),
            Paragraph("&bull; <b>Workspace Dashboard</b><br/>&bull; <b>Financial Accounts & Banking</b><br/>&bull; <b>Procurement & POs</b><br/>&bull; <b>Manufacturing, Quality, Admin</b>", table_cell_red),
        ],
        # General Employee
        [
            Paragraph("<b>General Employee</b><br/><code>employee</code>", table_cell_bold),
            Paragraph("HR Portal (Self-Service),<br/>My Cash, Procurement", table_cell_style),
            Paragraph("&bull; My Staff Portal (Leaves, Salary Slips, Letters)<br/>&bull; Daily Biometric Punching & Attendance<br/>&bull; Personal Tax Proofs & Benefits<br/>&bull; Company Conduct & Office Policies<br/>&bull; My Cash (Petty cash wallet & claims)<br/>&bull; Procurement (Purchase Requests for stationery)", table_cell_style),
            Paragraph("<b>Personal Self-Service,<br/>Submit Requests to HR</b>", table_cell_green),
            Paragraph("&bull; <b>Main Workspace Dashboard</b><br/>&bull; <b>All 12 Operational Workspaces</b><br/>&bull; <b>Company-wide Salary / Staff Records</b><br/>&bull; <b>Banking, Invoicing, Cash Ledgers</b><br/>&bull; <b>System Settings & Configurations</b>", table_cell_red),
        ],
        # CEO & System Admin
        [
            Paragraph("<b>CEO & Admin</b><br/><code>ceo</code> / <code>admin_officer</code>", table_cell_bold),
            Paragraph("All 17 Workspaces & Tabs<br/>(Full Enterprise Access)", table_cell_style),
            Paragraph("&bull; <b>Main Executive Dashboard & Financial Health</b><br/>&bull; All 17 Modules (Accounts, Invoicing, Banking, Procurement, HR, CRM, Stock, Mfg, Quality)<br/>&bull; Executive Approvals & Governance Sign-offs<br/>&bull; Complete Audit Trails & Security Logs<br/>&bull; User Accounts & Security Configuration (/admin/users)", table_cell_style),
            Paragraph("<b>Unrestricted Read, Write,<br/>Approve, Configure, Delete</b>", table_cell_green),
            Paragraph("<i>None — Unrestricted 360-degree enterprise governance.</i>", table_cell_style),
        ],
    ]

    matrix_table = Table([matrix_headers] + matrix_rows, colWidths=[1.2 * inch, 1.2 * inch, 2.0 * inch, 1.1 * inch, 1.7 * inch])
    matrix_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), primary_color),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('PADDING', (0, 0), (-1, -1), 3),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
    ]))

    story.append(matrix_table)
    story.append(Spacer(1, 14))

    # ---------------------------------------------------------
    # SECTION 4: DEEP DIVE INTO SPECIAL WORKSPACE RULES
    # ---------------------------------------------------------
    story.append(PageBreak())
    story.append(Paragraph("4. Special Module RBAC & Routing Rules", h1_style))
    story.append(Paragraph(
        "To ensure zero visual clutter and prevent inadvertent exposure of corporate figures, "
        "the following modules enforce specialized internal sub-screen rules:",
        body_style
    ))

    # 4.1 Workspace Dashboard
    story.append(Paragraph("4.1. Workspace Dashboard (/dashboard and /overview)", h2_style))
    story.append(Paragraph(
        "The high-level executive workspace dashboard surfaces consolidated revenue, gross profit, cash burn, "
        "and procurement metrics across all of ARG Textiles. "
        "<br/>&bull; <b>Allowed:</b> <code>CEO</code>, <code>ADMIN</code>, <code>CFO</code>, <code>FINANCE_HEAD</code>, and Department Heads (<code>_HEAD</code>). "
        "<br/>&bull; <b>Strictly Restricted from Departmental Employees:</b> Employees (e.g. <code>finance_emp</code>, <code>buying_emp</code>, <code>stock_keeper</code>, <code>mfg_emp</code>, <code>sales_emp</code>, <code>employee</code>) "
        "are barred from the executive dashboard. When an employee logs in, the ERP automatically routes them directly to their permissible operational home (for example, Finance Officer lands on <i>Financial Reports</i>, HR Officer lands on <i>HR Portal</i>, and general staff land on <i>My Staff Portal</i>).",
        body_style
    ))

    # 4.2 Cash Management vs My Cash
    story.append(Paragraph("4.2. Cash Management Module (/cash-management) vs My Cash (/my-cash)", h2_style))
    story.append(Paragraph(
        "Cash handling is strictly divided between executive treasury oversight and employee expense claims: "
        "<br/>&bull; <b>Executive Cash Management (<code>/cash-management</code>):</b> Authorizes bank cash withdrawals, allocation of company funds to department heads, safe transfers, ledger reconciliation, and adjustment write-offs. Strictly limited to <code>CFO</code>, <code>FINANCE_HEAD</code>, <code>CEO</code>, and <code>ADMIN</code>. "
        "<br/>&bull; <b>Employee My Cash (<code>/my-cash</code>):</b> Provides personal petty cash wallet tracking, receipt uploads for work-related fuel and meals, and settlement requests to accounts. Available to all staff possessing the <code>EMPLOYEE</code> role. CEO, CFO, and System Admin do not use employee cash wallets.",
        body_style
    ))

    # 4.3 Procurement
    story.append(Paragraph("4.3. Procurement Module Internal Screening", h2_style))
    story.append(Paragraph(
        "Within the Procurement workspace (<code>/procurement/*</code>), sub-screens are selectively rendered based on user responsibility: "
        "<br/>&bull; <b>Purchase Requests / Requisitions:</b> Visible to all employees and department heads to raise departmental demands. "
        "<br/>&bull; <b>Approvals & Sign-offs:</b> Multi-tiered workflow. Tier 1 (Dept Head check), Tier 2 (Admin store verification), Tier 3 (CFO budget sign-off), Tier 4 (CEO final release). "
        "<br/>&bull; <b>Comparative Statements & Quotations:</b> Accessible only to Procurement Head (<code>procurement</code>) and Purchase Officers (<code>buying_emp</code>). "
        "<br/>&bull; <b>Purchase Orders (PO):</b> Restricted to Procurement Head for vendor issuance, and CFO/CEO for review. "
        "<br/>&bull; <b>Goods Receiving & Inspection (GRN):</b> Managed by Store In-Charge (<code>stock_keeper</code>) and Warehouse Head (<code>stock_head</code>). "
        "<br/>&bull; <b>Invoice & Three-Way Match Clearance:</b> Reserved for CFO and Finance Officers to verify PO, GRN, and Vendor Invoice prior to payment release. "
        "<br/>&bull; <b>Central Stores & Inventory:</b> Warehouse team and Procurement buyers.",
        body_style
    ))

    # 4.4 HR Portal
    story.append(Paragraph("4.4. HR & Staff Portal Internal Tab Isolation", h2_style))
    story.append(Paragraph(
        "The HR Portal provides distinct visual views depending on administrative authority: "
        "<br/>&bull; <b>Employee View (<code>EMPLOYEE</code>):</b> Consolidates individual metrics. Shows personal attendance punch records, remaining leave balances, personal salary slips with biometric attendance breakdown, tax deduction statements, official company letter requests, and direct <i>'Submit to HR'</i> grievance tickets. Employees cannot view other colleagues' salary figures or edit roster logs. "
        "<br/>&bull; <b>HR Management View (<code>HR_OFFICER</code>, <code>HR_MANAGER</code>, <code>CEO</code>, <code>ADMIN</code>):</b> Displays workforce KPI counters, organizational hierarchy, staff master records, biometric turnstile regularizations, leave approval queues, <b>monthly payroll calculation engine</b> (batch generation from attendance and approved unpaid leaves), tax proof verification, recruitment job postings, and official policy editing.",
        body_style
    ))

    story.append(Spacer(1, 10))

    # ---------------------------------------------------------
    # SECTION 5: IMPLEMENTATION & SECURITY VERIFICATION
    # ---------------------------------------------------------
    story.append(Paragraph("5. Technical Implementation & Verification Plan", h1_style))
    story.append(Paragraph(
        "The RBAC rules defined in this specification are enforced through a layered, defense-in-depth architecture:",
        body_style
    ))
    story.append(Paragraph("1. <b>Database Role-Permission Layer:</b> Standardized roles seeded in PostgreSQL with immutable permissions. Demo accounts for each department head and employee are seeded with secure credentials while strictly protecting existing production users.", bullet_style))
    story.append(Paragraph("2. <b>FastAPI Backend Endpoint Security:</b> Every REST API route in <code>erp-backend/app/api/</code> enforces role-based dependency checks (e.g., <code>require_cfo</code>, <code>require_hr_reviewer</code>, <code>require_hod</code>, <code>require_employee</code>). Direct API requests lacking the required JWT Bearer claims return HTTP 403 Forbidden.", bullet_style))
    story.append(Paragraph("3. <b>Frontend Navigation & Route Guards:</b> <code>App.tsx</code> and <code>navigation.json</code> dynamically filter sidebar workspaces and topbar tools. Unauthorized routes trigger immediate redirection to the user's permitted landing workspace with a security toast alert.", bullet_style))
    story.append(Paragraph("4. <b>Action-Level UI Gates:</b> Within accessible screens, high-privilege action buttons (such as 'Run Monthly Payroll', 'Approve Batch', 'Delete Entry', 'Export Excel/PDF') are conditionally rendered exclusively for authorized HODs and administrators.", bullet_style))

    story.append(Spacer(1, 14))

    # Sign-off box
    sign_off_data = [
        [
            Paragraph("<b>Prepared By:</b><br/>ARG ERP Technical Architecture Team", meta_style),
            Paragraph("<b>Reviewed & Verified By:</b><br/>HR & Compliance Directorate", meta_style),
            Paragraph("<b>Approved By:</b><br/>Chief Financial Officer & Group CEO", meta_style),
        ],
        [
            Paragraph("<i>Status: Formal Release Candidate</i>", meta_style),
            Paragraph("<i>Classification: STRICTLY CONFIDENTIAL</i>", meta_style),
            Paragraph("<i>Doc Ref: ARG-RBAC-003-V2</i>", meta_style),
        ],
    ]
    sign_off_table = Table(sign_off_data, colWidths=[2.4 * inch, 2.4 * inch, 2.4 * inch])
    sign_off_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#123f91")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('PADDING', (0, 0), (-1, -1), 6),
    ]))
    story.append(sign_off_table)

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"[+] Generated PDF successfully at: {output_path}")


if __name__ == "__main__":
    out_pdf = os.path.abspath("ARG_ERP_Strict_RBAC_Role_Screen_Matrix.pdf")
    generate_rbac_pdf(out_pdf)
