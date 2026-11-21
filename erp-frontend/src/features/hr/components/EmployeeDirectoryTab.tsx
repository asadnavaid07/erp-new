import React, { useState } from 'react';
import {
  Users,
  Search,
  Plus,
  Building,
  Mail,
  Phone,
  Shield,
  Layers,
  CheckCircle,
  Clock,
  Laptop,
  CreditCard,
  X,
  UserPlus,
  GitBranch,
  FileText,
  Download,
  Printer
} from 'lucide-react';
import { Employee, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportEmployeesToExcel, exportEmployeesToPdf } from '../exportUtils';

interface Props {
  employees: Employee[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
}

export const EmployeeDirectoryTab: React.FC<Props> = ({
  employees,
  currentRole,
  onRefresh,
  notify,
  currentUserId
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table' | 'orgChart'>('cards');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFnfModal, setShowFnfModal] = useState(false);

  // New Employee Form State
  const [newCode, setNewCode] = useState(`ARG-EMP-${String(employees.length + 101).padStart(4, '0')}`);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('+92 3');
  const [newDept, setNewDept] = useState('Manufacturing');
  const [newDesignation, setNewDesignation] = useState('');
  const [newSalary, setNewSalary] = useState('120000');
  const [newReportsTo, setNewReportsTo] = useState('Muhammad Usman');
  const [newBank, setNewBank] = useState('Meezan Bank Ltd');
  const [newIban, setNewIban] = useState('PK45MEZN000');
  const [forwardingFnf, setForwardingFnf] = useState(false);

  const isAdminOrHR = ['SUPERADMIN', 'ADMIN', 'HR_MANAGER', 'HR_OFFICER'].includes(currentRole);

  const departments = ['All', ...Array.from(new Set(employees.map(e => e.department)))];

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch =
      emp.name.toLowerCase().includes(search.toLowerCase()) ||
      emp.code.toLowerCase().includes(search.toLowerCase()) ||
      emp.designation.toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === 'All' || emp.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newDesignation.trim()) {
      notify('Please provide employee name and designation');
      return;
    }

    const created: Employee = {
      id: 'emp-' + Date.now(),
      code: newCode,
      name: newName.trim(),
      email: newEmail.trim() || `${newName.toLowerCase().replace(/\s+/g, '.')}@arg.com`,
      phone: newPhone,
      avatar: newName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase(),
      gender: 'Male',
      dob: '1994-06-15',
      cnic: '35202-0000000-1',
      department: newDept,
      designation: newDesignation.trim(),
      joiningDate: new Date().toISOString().split('T')[0],
      status: 'Active',
      employmentType: 'Full Time',
      reportsTo: newReportsTo,
      reportingHead: newReportsTo,
      location: 'Lahore HQ',
      baseSalary: parseFloat(newSalary) || 100000,
      bankName: newBank,
      iban: newIban,
      bloodGroup: 'B+',
      emergencyContact: { name: 'Family Contact', phone: '+92 300 0000000', relation: 'Relative' },
      assets: [
        { id: 'ast-new', code: 'AST-ID-' + Math.floor(1000 + Math.random() * 9000), name: 'Biometric Access Card', category: 'Security', serialNo: 'CRD-NEW', issuedDate: new Date().toISOString().split('T')[0], condition: 'Active' }
      ],
      onboardingChecklist: [
        { id: 'ob-1', task: 'CNIC & Educational Degrees Verification', assignedTo: 'HR Compliance', completed: true, completedDate: new Date().toISOString().split('T')[0] },
        { id: 'ob-2', task: 'ERP Account & Company Email Creation', assignedTo: 'IT Systems', completed: true, completedDate: new Date().toISOString().split('T')[0] },
        { id: 'ob-3', task: 'Biometric Machine & Face ID Enrollment', assignedTo: 'Admin Security', completed: false },
        { id: 'ob-4', task: 'Bank Salary Account Linking', assignedTo: 'Finance', completed: false }
      ]
    };

    const nextEmployees = [...employees.filter(employee => employee.id !== created.id), created];
    try {
      await api('/api/hr/portal-data/employees', { method: 'PUT', body: JSON.stringify({ payload: nextEmployees }) });
      hrService.saveEmployee(created);
      notify(`Employee ${created.name} (${created.code}) created successfully.`);
      setShowAddModal(false);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Employee could not be saved: ${error.message}` : 'Employee could not be saved');
    }
  };

  const forwardFnfToFinance = async () => {
    if (!selectedEmp) return;
    setForwardingFnf(true);
    try {
      await api('/api/hr/helpdesk/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Payroll & Tax',
          subject: `Full and final settlement review: ${selectedEmp.name}`,
          description: `Please review and process the full and final settlement for ${selectedEmp.name} (${selectedEmp.code}) in ${selectedEmp.department}. The settlement was forwarded from the HR staff directory.`,
          priority: 'High',
        }),
      });
      notify(`Full and final settlement for ${selectedEmp.name} was sent to HR and Finance.`);
      setShowFnfModal(false);
      await onRefresh();
    } catch (error) {
      notify(error instanceof Error ? `Settlement could not be forwarded: ${error.message}` : 'Settlement could not be forwarded');
    } finally {
      setForwardingFnf(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Search and Action Bar */}
      <div className="hrSectionCard" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '280px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '10px', color: '#64748b' }} />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name, employee code, or role..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px'
                }}
              />
            </div>
            <select
              value={deptFilter}
              onChange={e => setDeptFilter(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                background: '#fff'
              }}
            >
              {departments.map(d => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Departments' : d}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', background: '#f1f5f9', padding: '3px', borderRadius: '6px' }}>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'cards' ? 'active' : ''}`}
                style={{ padding: '6px 10px', fontSize: '12px' }}
                onClick={() => setViewMode('cards')}
              >
                Cards
              </button>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'table' ? 'active' : ''}`}
                style={{ padding: '6px 10px', fontSize: '12px' }}
                onClick={() => setViewMode('table')}
              >
                Table
              </button>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'orgChart' ? 'active' : ''}`}
                style={{ padding: '6px 10px', fontSize: '12px' }}
                onClick={() => setViewMode('orgChart')}
              >
                <GitBranch size={13} /> Team Tree
              </button>
            </div>

            {isAdminOrHR && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    exportEmployeesToExcel(filteredEmployees);
                    notify('Staff directory downloaded as Excel (.xlsx)');
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', fontSize: '12px' }}
                  title="Download Employee List as Excel (.xlsx)"
                >
                  <Download size={13} /> Download Excel
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => exportEmployeesToPdf(filteredEmployees)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', fontSize: '12px' }}
                  title="Download / Print Employee List (PDF)"
                >
                  <Printer size={13} /> Download PDF
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setShowAddModal(true)}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
                >
                  <UserPlus size={15} /> Add Staff Member
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* VIEW: ORG CHART TREE */}
      {viewMode === 'orgChart' && (
        <div className="hrSectionCard">
          <div className="hrSectionHead">
            <div>
              <h3>Company Team Tree (Who Reports to Whom)</h3>
              <p>Visual reporting lines from Group CEO down to department heads and team members.</p>
            </div>
          </div>
          <div className="hrOrgTree">
            {/* CEO Level */}
            <div className="hrOrgNode" style={{ borderTopColor: '#0f172a', background: '#f8fafc' }}>
              <span className="hrBadge info" style={{ marginBottom: '4px' }}>Executive Office</span>
              <strong>Mian Muhammad</strong>
              <small>Group Chief Executive Officer (CEO)</small>
            </div>

            <div style={{ width: '2px', height: '24px', background: '#cbd5e1' }} />

            {/* Department Heads Level */}
            <div className="hrOrgLevel">
              <div className="hrOrgNode">
                <span className="hrBadge neutral">Manufacturing</span>
                <strong>Muhammad Usman</strong>
                <small>Head of Production & Plant</small>
                <div style={{ marginTop: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '6px' }}>
                  <small style={{ color: '#123f91', fontWeight: 600 }}>Tariq Khan (Spinning Specialist)</small>
                </div>
              </div>

              <div className="hrOrgNode">
                <span className="hrBadge neutral">Finance & Accounts</span>
                <strong>Farhan Zaidi</strong>
                <small>Chief Financial Officer (CFO)</small>
                <div style={{ marginTop: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '6px' }}>
                  <small style={{ color: '#123f91', fontWeight: 600 }}>Bilal Ahmed (Procurement Director)</small>
                </div>
              </div>

              <div className="hrOrgNode">
                <span className="hrBadge neutral">Admin & Security</span>
                <strong>Syed Ali Shah</strong>
                <small>Senior Administration Officer</small>
                <div style={{ marginTop: '8px', borderTop: '1px solid #f1f5f9', paddingTop: '6px' }}>
                  <small style={{ color: '#123f91', fontWeight: 600 }}>Amina Sheikh (HR Ops)</small>
                  <br />
                  <small style={{ color: '#123f91', fontWeight: 600 }}>Hamid Raza (Store In-Charge)</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: CARDS */}
      {viewMode === 'cards' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
          {filteredEmployees.map(emp => (
            <div
              key={emp.id}
              className="hrSectionCard"
              style={{
                cursor: 'pointer',
                transition: 'transform 0.1s ease, box-shadow 0.1s ease',
                borderLeft: emp.id === currentUserId ? '4px solid #059669' : '1px solid #dbe5f0'
              }}
              onClick={() => setSelectedEmp(emp)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="hrAvatar" style={{ width: '42px', height: '42px', fontSize: '15px' }}>
                    {emp.avatar}
                  </span>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>{emp.name}</h4>
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>{emp.code}</span>
                  </div>
                </div>
                <span className="hrBadge success">{emp.status}</span>
              </div>

              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#334155' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Designation:</span>
                  <strong>{emp.designation}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Department:</span>
                  <span>{emp.department}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Reports To:</span>
                  <span>{emp.reportsTo}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Location:</span>
                  <span>{emp.location}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '8px 10px', borderRadius: '6px', fontSize: '11px' }}>
                <span style={{ color: '#64748b' }}>Assigned Items: <b>{emp.assets.length}</b></span>
                <span style={{ color: '#123f91', fontWeight: 600 }}>View Full Profile &rarr;</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW: TABLE */}
      {viewMode === 'table' && (
        <div className="hrSectionCard" style={{ padding: '0' }}>
          <div className="hrTableContainer">
            <table className="hrTable">
              <thead>
                <tr>
                  <th style={{ minWidth: '180px' }}>Employee</th>
                  <th style={{ minWidth: '130px' }}>Department</th>
                  <th style={{ minWidth: '160px' }}>Designation</th>
                  <th style={{ minWidth: '140px' }}>Reporting Head</th>
                  <th style={{ minWidth: '120px' }}>Location</th>
                  <th style={{ minWidth: '95px' }}>Status</th>
                  <th style={{ minWidth: '95px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map(emp => (
                  <tr key={emp.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="hrAvatar">{emp.avatar}</span>
                        <div>
                          <strong>{emp.name}</strong>
                          <br />
                          <small style={{ color: '#64748b' }}>{emp.code}</small>
                        </div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{emp.department}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{emp.designation}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{emp.reportsTo}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{emp.location}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="hrBadge success">{emp.status}</span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="button secondary"
                        style={{ padding: '4px 10px', fontSize: '11px', whiteSpace: 'nowrap' }}
                        onClick={() => setSelectedEmp(emp)}
                      >
                        Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: EMPLOYEE PROFILE DOSSIER */}
      {selectedEmp && (
        <div className="hrModalOverlay" onClick={() => setSelectedEmp(null)}>
          <div className="hrModalContent" style={{ maxWidth: '680px' }} onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span className="hrAvatar" style={{ width: '40px', height: '40px' }}>{selectedEmp.avatar}</span>
                <div>
                  <h3 style={{ margin: 0 }}>{selectedEmp.name}</h3>
                  <small style={{ color: '#64748b' }}>{selectedEmp.code} &bull; {selectedEmp.designation}</small>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedEmp(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div className="hrModalBody">
              {/* Personal & Employment Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', background: '#f8fafc', padding: '14px', borderRadius: '8px', fontSize: '12px' }}>
                <div>
                  <span style={{ color: '#64748b' }}>Department:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.department}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Joining Date:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.joiningDate}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Official Email:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.email}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Phone Number:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.phone}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>CNIC / National ID:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.cnic}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Blood Group:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.bloodGroup}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Emergency Contact:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.emergencyContact.name} ({selectedEmp.emergencyContact.relation}) &bull; {selectedEmp.emergencyContact.phone}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Base Salary (Gross):</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 700, color: '#123f91' }}>PKR {selectedEmp.baseSalary.toLocaleString()}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Bank & IBAN:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.bankName} - {selectedEmp.iban}</p>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Assigned Workstation:</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 600 }}>{selectedEmp.location}</p>
                </div>
              </div>

              {/* Custody Assets */}
              <div>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Laptop size={15} color="#123f91" /> Custody Assets & Devices ({selectedEmp.assets.length})
                </h4>
                {selectedEmp.assets.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>No physical devices issued.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {selectedEmp.assets.map(ast => (
                      <div key={ast.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', border: '1px solid #e2e8f0', padding: '8px 12px', borderRadius: '6px', fontSize: '12px' }}>
                        <div>
                          <strong>{ast.name}</strong>
                          <span style={{ marginLeft: '8px', color: '#64748b' }}>[{ast.code} &bull; S/N: {ast.serialNo}]</span>
                        </div>
                        <span className="hrBadge info">{ast.condition}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Onboarding Checklist Status */}
              <div>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={15} color="#059669" /> Digital Onboarding Tasks
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {selectedEmp.onboardingChecklist.map(t => (
                    <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', padding: '6px 8px', borderBottom: '1px solid #f1f5f9' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle size={14} color={t.completed ? '#059669' : '#cbd5e1'} />
                        {t.task}
                      </span>
                      <small style={{ color: '#64748b' }}>Assigned: {t.assignedTo}</small>
                    </div>
                  ))}
                </div>
              </div>

              {/* Full & Final Settlement Preview if Leaving */}
              {isAdminOrHR && (
                <div style={{ background: '#fef3c7', padding: '12px 14px', borderRadius: '8px', border: '1px solid #fde68a' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong style={{ fontSize: '13px', color: '#92400e' }}>Staff Final Settlement (If Leaving)</strong>
                      <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#78350f' }}>Calculate final dues (unpaid days, remaining leaves, and gratuity).</p>
                    </div>
                    <button
                      type="button"
                      className="button secondary"
                      style={{ padding: '5px 10px', fontSize: '11px', background: '#fff' }}
                      onClick={() => setShowFnfModal(true)}
                    >
                      Calculate Settlement
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="hrModalFooter">
              <button type="button" className="button secondary" onClick={() => setSelectedEmp(null)}>
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD EMPLOYEE */}
      {showAddModal && (
        <div className="hrModalOverlay" onClick={() => setShowAddModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <form onSubmit={handleAddEmployee}>
              <div className="hrModalHeader">
                <h3>Add New Employee Master Record</h3>
                <button type="button" onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Employee Code</label>
                    <input type="text" value={newCode} onChange={e => setNewCode(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>Full Name *</label>
                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Zainab Asif" required />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Department *</label>
                    <select value={newDept} onChange={e => setNewDept(e.target.value)}>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="Finance">Finance</option>
                      <option value="Admin">Admin</option>
                      <option value="Buying">Buying</option>
                      <option value="HR">HR</option>
                      <option value="Stock">Stock</option>
                      <option value="Sales">Sales</option>
                    </select>
                  </div>
                  <div className="hrFormGroup">
                    <label>Designation *</label>
                    <input type="text" value={newDesignation} onChange={e => setNewDesignation(e.target.value)} placeholder="e.g. Quality Assurance Chemist" required />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Official Email</label>
                    <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="auto-generated if empty" />
                  </div>
                  <div className="hrFormGroup">
                    <label>Phone Number</label>
                    <input type="text" value={newPhone} onChange={e => setNewPhone(e.target.value)} />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Monthly Base Salary (PKR)</label>
                    <input type="number" value={newSalary} onChange={e => setNewSalary(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Reporting Head (Manager)</label>
                    <select value={newReportsTo} onChange={e => setNewReportsTo(e.target.value)}>
                      <option value="Muhammad Usman">Muhammad Usman (Head of Production)</option>
                      <option value="Farhan Zaidi">Farhan Zaidi (CFO)</option>
                      <option value="Syed Ali Shah">Syed Ali Shah (Admin Officer)</option>
                      <option value="Mian Muhammad">Mian Muhammad (CEO)</option>
                    </select>
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Bank Name</label>
                    <input type="text" value={newBank} onChange={e => setNewBank(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Account / IBAN</label>
                    <input type="text" value={newIban} onChange={e => setNewIban(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="button secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  Save Employee Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FNF SETTLEMENT CALCULATOR */}
      {showFnfModal && selectedEmp && (
        <div className="hrModalOverlay" onClick={() => setShowFnfModal(false)}>
          <div className="hrModalContent" onClick={e => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Full & Final (F&F) Settlement Calculation</h3>
              <button type="button" onClick={() => setShowFnfModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <div className="hrModalBody">
              <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
                Automated statutory calculation based on Pakistan Labor Laws for <b>{selectedEmp.name}</b> (Joined: {selectedEmp.joiningDate}).
              </p>

              <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Unpaid Days Salary (Current Month - 16 days):</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary / 30) * 16).toLocaleString()}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Encashable Leave Balance (9 Days Annual):</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary / 30) * 9).toLocaleString()}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Statutory Gratuity (3.5 Years Tenure):</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary * 0.6) * 3.5).toLocaleString()}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                  <span>Less: Notice Period Shortfall / Asset Recovery:</span>
                  <strong>- PKR 0</strong>
                </div>
                <div style={{ borderTop: '2px solid #cbd5e1', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', fontSize: '15px', color: '#123f91', fontWeight: 800 }}>
                  <span>Net F&F Payable to Employee:</span>
                  <span>PKR {Math.round(((selectedEmp.baseSalary / 30) * 25) + ((selectedEmp.baseSalary * 0.6) * 3.5)).toLocaleString()}</span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                <strong>Departmental Clearance Sign-offs:</strong>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input type="checkbox" defaultChecked /> IT Assets Handover (Laptop & Email Deactivation)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input type="checkbox" defaultChecked /> Admin & Security (Biometric Card & Gate Clearance)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input type="checkbox" defaultChecked /> Finance & Accounts (Loans & Advance Clearance)
                </label>
              </div>
            </div>

            <div className="hrModalFooter">
              <button type="button" className="button secondary" onClick={() => setShowFnfModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                disabled={forwardingFnf}
                onClick={() => void forwardFnfToFinance()}
              >
                {forwardingFnf ? 'Forwarding…' : 'Send to HR & Finance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
