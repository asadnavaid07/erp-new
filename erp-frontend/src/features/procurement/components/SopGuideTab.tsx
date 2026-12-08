import React from 'react';
import {
  HelpCircle,
  FileText,
  UserCheck,
  Building2,
  Scale,
  ShoppingBag,
  CreditCard,
  Truck,
  Boxes,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Copy,
  Users,
  KeyRound
} from 'lucide-react';

interface Props {
  onSwitchPersona?: (persona: string) => void;
  notify: (msg: string) => void;
}

export const SopGuideTab: React.FC<Props> = ({ onSwitchPersona, notify }) => {
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    notify(`Copied ${label}: ${text}`);
  };

  const demoAccounts = [
    { username: 'ceo', password: 'CEO@12345678', role: 'Group CEO / Chairman', name: 'Mian Muhammad', dept: 'Executive Management', personaKey: 'HIGHER_MGMT' },
    { username: 'admin_officer', password: 'Admin@123456', role: 'System Administrator', name: 'Syed Ali Shah', dept: 'IT & Administration', personaKey: 'ADMIN' },
    { username: 'khizra', password: 'Khizra@123456', role: 'Superadmin / Full System Access', name: 'Khizra', dept: 'Enterprise Administration', personaKey: 'SUPERADMIN' },
    { username: 'cfo', password: 'CFO@12345678', role: 'Head of Finance (CFO)', name: 'Farhan Zaidi', dept: 'Finance & Accounts', personaKey: 'FINANCE' },
    { username: 'finance_emp', password: 'Finance@1234', role: 'Finance Officer (Employee)', name: 'Rashid Minhas', dept: 'Finance & Accounts', personaKey: 'FINANCE' },
    { username: 'hr_officer', password: 'HROfficer@1234', role: 'Head of HR (HR Officer)', name: 'Amina Sheikh', dept: 'Human Resources', personaKey: 'ADMIN' },
    { username: 'hr_emp', password: 'HREmp@1234', role: 'HR Assistant (Employee)', name: 'Zainab Bibi', dept: 'Human Resources', personaKey: 'EMPLOYEE' },
    { username: 'procurement', password: 'Procure@1234', role: 'Head of Procurement', name: 'Bilal Ahmed', dept: 'Sourcing & Purchasing', personaKey: 'PROCUREMENT' },
    { username: 'buying_emp', password: 'Buying@1234', role: 'Purchase Officer (Employee)', name: 'Kashif Mehmood', dept: 'Procurement & Buying', personaKey: 'PROCUREMENT' },
    { username: 'stock_head', password: 'StockHead@1234', role: 'Head of Warehouse (Stock Head)', name: 'Nasir Iqbal', dept: 'Warehouse & Logistics', personaKey: 'PROCUREMENT' },
    { username: 'stock_keeper', password: 'Stock@1234567', role: 'Store Keeper (Employee)', name: 'Hamid Raza', dept: 'Central Stores & Logistics', personaKey: 'EMPLOYEE' },
    { username: 'dept_head', password: 'DeptHead@1234', role: 'Head of Production (Plant Head)', name: 'Muhammad Usman', dept: 'Production & Manufacturing', personaKey: 'DEPT_HEAD' },
    { username: 'mfg_emp', password: 'MfgEmp@1234', role: 'Production Floor Lead (Employee)', name: 'Sajid Ali', dept: 'Production & Manufacturing', personaKey: 'EMPLOYEE' },
    { username: 'quality_head', password: 'Quality@1234', role: 'Head of Quality Assurance (QA Head)', name: 'Dr. Asad Qureshi', dept: 'Quality Control & QA', personaKey: 'DEPT_HEAD' },
    { username: 'quality_emp', password: 'QAEmp@1234', role: 'QA Inspector (Employee)', name: 'Imran Ashraf', dept: 'Quality Control & QA', personaKey: 'EMPLOYEE' },
    { username: 'sales_head', password: 'SalesHead@1234', role: 'Head of Sales & CRM', name: 'Salman Butt', dept: 'Sales & Commercial', personaKey: 'DEPT_HEAD' },
    { username: 'sales_emp', password: 'SalesEmp@1234', role: 'Sales Executive (Employee)', name: 'Fahad Mustafa', dept: 'Sales & Commercial', personaKey: 'EMPLOYEE' },
    { username: 'support_head', password: 'SupportHead@1234', role: 'Head of Customer Support', name: 'Naveed Akram', dept: 'Customer Support Desk', personaKey: 'DEPT_HEAD' },
    { username: 'support_emp', password: 'SupportEmp@1234', role: 'Support Agent (Employee)', name: 'Hira Mani', dept: 'Customer Support Desk', personaKey: 'EMPLOYEE' },
    { username: 'employee', password: 'Employee@1234', role: 'General Staff / Requisitioner', name: 'Tariq Khan', dept: 'Yarn Spinning Mill', personaKey: 'EMPLOYEE' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Friendly Header */}
      <div style={{
        background: 'linear-gradient(135deg, #123f91 0%, #0369a1 100%)',
        color: '#ffffff',
        padding: '28px 32px',
        borderRadius: '16px',
        boxShadow: '0 4px 14px rgba(2, 132, 199, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <span style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
            User Guide & Demo Hub
          </span>
          <span style={{ fontSize: '12px', opacity: 0.9 }}>ARG-SOP-PRC-001 Version 1.1</span>
        </div>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>
          How Procurement & Approvals Work at Al-Rahim Group of Companies
        </h2>
        <p style={{ margin: '8px 0 0 0', fontSize: '14px', opacity: 0.95, maxWidth: '850px', lineHeight: 1.5 }}>
          Yeh procurement system bilkul transparent aur automated hai. Kisi bhi cheez ki khareedari (purchasing) 4 simple marahal se guzarti hai taake company ka budget mehfooz rahay aur koi ghair-zaruri kharcha na ho.
        </p>
      </div>

      {/* 4 Simple Steps Graphic Walkthrough */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '24px',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
      }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
          Procurement Lifecycle: 4 Aasan Marahal (Simplified Flow)
        </h3>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '16px'
        }}>
          {/* Step 1 */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <span style={{ background: '#123f91', color: '#fff', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                1
              </span>
              <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>Demand & Admin Check</span>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, margin: 0 }}>
              <b>Employee</b> Form 1 par demand raise karta hai. <b>Dept Head</b> check karke approve karta hai. <b>Admin</b> central stores me check karta hai k kiya saman pehle se mojood hai ya naya khareedna hoga.
            </p>
            <div style={{ marginTop: '14px', fontSize: '11px', color: '#123f91', fontWeight: 600 }}>
              SOP Reference: Form 1 & Form 2 (Stage 1-2)
            </div>
          </div>

          {/* Step 2 */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <span style={{ background: '#123f91', color: '#fff', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                2
              </span>
              <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>3 Quotes & CS (Form 3)</span>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, margin: 0 }}>
              <b>Procurement Team</b> kam az kam <b>3 verified vendors</b> se written price quotes leti hai. Comparative Statement me lowest bidder choose hota hai aur market rate se compare hota hai.
            </p>
            <div style={{ marginTop: '14px', fontSize: '11px', color: '#123f91', fontWeight: 600 }}>
              SOP Reference: Clause 7.1 & Form 3 (Stage 3)
            </div>
          </div>

          {/* Step 3 */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <span style={{ background: '#123f91', color: '#fff', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                3
              </span>
              <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>CFO & CEO Sign-off</span>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, margin: 0 }}>
              <b>CFO</b> financial budget verify karta hai aur <b>Group CEO / Chairman</b> formal executive sign-off dete hain. Phir Finance funds reserve karta hai aur Procurement official <b>Purchase Order (PO)</b> issue karta hai.
            </p>
            <div style={{ marginTop: '14px', fontSize: '11px', color: '#123f91', fontWeight: 600 }}>
              SOP Reference: Stage 4, 5, 6, 7 & 8 Gate
            </div>
          </div>

          {/* Step 4 */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <span style={{ background: '#123f91', color: '#fff', width: '26px', height: '26px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                4
              </span>
              <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>GRN Receipt & Payment</span>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.5, margin: 0 }}>
              Supplier saman deliver karta hai to <b>Joint Physical Inspection (Form 8 GRN)</b> hoti hai. Finance PO vs GRN vs Bill ka <b>3-Way Match</b> karta hai aur direct verified bank account me payment release karta hai.
            </p>
            <div style={{ marginTop: '14px', fontSize: '11px', color: '#123f91', fontWeight: 600 }}>
              SOP Reference: Clause 11, 12, 13 & Form 8
            </div>
          </div>
        </div>
      </div>

      {/* Demo Accounts Credentials & Quick-Switcher Box */}
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '24px',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
              Demo Accounts & Role Simulation Hub
            </h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Aap in accounts se login karke har role ka alag view test kar sakte hain, ya right-side par <b>"Switch Persona"</b> click karein:
            </p>
          </div>
          <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700 }}>
            8 Pre-Seeded Accounts
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Role / Persona</th>
                <th style={{ padding: '10px 14px' }}>Name & Department</th>
                <th style={{ padding: '10px 14px' }}>Username</th>
                <th style={{ padding: '10px 14px' }}>Password</th>
                <th style={{ padding: '10px 14px' }}>What this User Sees</th>
                <th style={{ padding: '10px 14px', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {demoAccounts.map(acc => (
                <tr key={acc.username} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 700, color: '#123f91' }}>
                    {acc.role}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 600 }}>{acc.name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>{acc.dept}</div>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>{acc.username}</code>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>{acc.password}</code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(acc.password, `${acc.username} password`)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}
                        title="Copy password"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '12px 14px', color: '#475569', fontSize: '12px' }}>
                    {acc.personaKey === 'EMPLOYEE' && 'My Demands, Status Tracker, Confirm Delivery'}
                    {acc.personaKey === 'DEPT_HEAD' && 'Department Approval Desk, Approve Form 1, Reject'}
                    {acc.personaKey === 'ADMIN' && 'Form 2 Stock & Budget check, Form 7 Paperwork Audit'}
                    {acc.personaKey === 'PROCUREMENT' && 'Sourcing, Form 3 CS with 3 quotes, Issue PO (Stage 8)'}
                    {acc.personaKey === 'FINANCE' && 'Budget review (Stage 4), 3-Way Match, Payment Voucher'}
                    {acc.personaKey === 'HIGHER_MGMT' && 'Executive Approval Desk (Stage 5), One-Click Sign-off'}
                    {acc.personaKey === 'SUPERADMIN' && 'Full Access to all 11 tabs + Persona Switcher'}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    {onSwitchPersona && (
                      <button
                        type="button"
                        onClick={() => onSwitchPersona(acc.personaKey)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: '1px solid #123f91',
                          background: '#f0f9ff',
                          color: '#123f91',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Preview View
                      </button>
                    )}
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
