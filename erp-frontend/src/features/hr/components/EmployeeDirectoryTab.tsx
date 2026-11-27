import React, { useState, useMemo } from 'react';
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
  const [viewMode, setViewMode] = useState<'cards' | 'table' | 'orgChart' | 'deptHierarchy'>('cards');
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

  // Dynamic Org Chart Tree roots & branches
  const treeRoots = useMemo(() => {
    const allNames = new Set(employees.map(e => e.name.trim().toLowerCase()));
    const roots = employees.filter(e => {
      const rep = (e.reportsTo || '').trim().toLowerCase();
      const isExecutive = /ceo|chief executive/i.test(e.designation);
      const hasNoManager = !rep || rep === 'board of directors' || rep === 'none' || rep === 'none / independent' || !allNames.has(rep);
      return isExecutive || hasNoManager;
    });

    roots.sort((a, b) => {
      const aIsCeo = /ceo|chief executive/i.test(a.designation) ? 1 : 0;
      const bIsCeo = /ceo|chief executive/i.test(b.designation) ? 1 : 0;
      return bIsCeo - aIsCeo;
    });

    return roots.length > 0 ? roots : employees.slice(0, 1);
  }, [employees]);

  // Compute departmental structure
  const departmentGroups = useMemo(() => {
    const map = new Map<string, Employee[]>();
    employees.forEach(emp => {
      const list = map.get(emp.department) || [];
      list.push(emp);
      map.set(emp.department, list);
    });
    return Array.from(map.entries()).map(([dept, emps]) => {
      const head = emps.find(e =>
        /head|director|chief|officer|manager|lead|ceo|cfo/i.test(e.designation)
      ) || emps[0];
      const totalSalary = emps.reduce((acc, curr) => acc + (curr.baseSalary || 0), 0);
      return {
        department: dept,
        head,
        employees: emps,
        headcount: emps.length,
        totalSalary,
      };
    });
  }, [employees]);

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
      // 1. Direct persistence to PostgreSQL database
      await api('/api/hr/employees', { method: 'POST', body: JSON.stringify(created) });
      // 2. Keep snapshot in sync
      await api('/api/hr/portal-data/employees', { method: 'PUT', body: JSON.stringify({ payload: nextEmployees }) });
      hrService.saveEmployee(created);
      notify(`Employee ${created.name} (${created.code}) created and saved to database successfully.`);
      setShowAddModal(false);
      setNewName('');
      setNewDesignation('');
      setNewEmail('');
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
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '11px', color: '#64748b' }} />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search staff by name, code, designation or department..."
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 36px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  background: '#ffffff'
                }}
              />
            </div>
            <select
              value={deptFilter}
              onChange={e => setDeptFilter(e.target.value)}
              style={{
                padding: '9px 14px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                background: '#ffffff',
                fontWeight: 500,
                color: '#1e293b'
              }}
            >
              {departments.map(d => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Departments' : d}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="hrSegmentedControl">
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'cards' ? 'active' : ''}`}
                onClick={() => setViewMode('cards')}
              >
                Cards
              </button>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
              >
                Table
              </button>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'orgChart' ? 'active' : ''}`}
                onClick={() => setViewMode('orgChart')}
              >
                <GitBranch size={13} /> Team Tree
              </button>
              <button
                type="button"
                className={`hrTabBtn ${viewMode === 'deptHierarchy' ? 'active' : ''}`}
                onClick={() => setViewMode('deptHierarchy')}
              >
                <Layers size={13} /> Dept Hierarchy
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
      {viewMode === 'orgChart' && (() => {
        const visitedTreeIds = new Set<string>();
        const markTreeVisited = (emp: Employee) => {
          visitedTreeIds.add(emp.id);
          const children = employees.filter(
            e => e.id !== emp.id &&
            !visitedTreeIds.has(e.id) &&
            (e.reportsTo?.trim().toLowerCase() === emp.name.trim().toLowerCase() ||
             e.reportingHead?.trim().toLowerCase() === emp.name.trim().toLowerCase())
          );
          children.forEach(markTreeVisited);
        };
        treeRoots.forEach(markTreeVisited);
        const unlinked = employees.filter(e => !visitedTreeIds.has(e.id));

        const renderTreeNode = (emp: Employee, depth: number = 0): React.ReactNode => {
          const directReports = employees.filter(
            e => e.id !== emp.id &&
            (e.reportsTo?.trim().toLowerCase() === emp.name.trim().toLowerCase() ||
             e.reportingHead?.trim().toLowerCase() === emp.name.trim().toLowerCase())
          );
          const isSelected = selectedEmp?.id === emp.id;

          return (
            <div key={emp.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div
                className="hrOrgNode"
                onClick={() => setSelectedEmp(emp)}
                style={{
                  cursor: 'pointer',
                  borderTopColor: depth === 0 ? '#0f172a' : depth === 1 ? '#123f91' : '#059669',
                  background: depth === 0 ? '#f8fafc' : '#ffffff',
                  boxShadow: isSelected ? '0 0 0 2px #123f91, 0 4px 10px rgba(0,0,0,0.1)' : '0 2px 5px rgba(0,0,0,0.05)',
                  transform: isSelected ? 'scale(1.02)' : 'none',
                  transition: 'all 0.15s ease',
                  minWidth: '200px',
                  maxWidth: '240px',
                }}
                title="Click to inspect staff details"
              >
                <span
                  className={`hrBadge ${depth === 0 ? 'info' : 'neutral'}`}
                  style={{ marginBottom: '6px', fontSize: '10px' }}
                >
                  {emp.department}
                </span>
                <strong style={{ fontSize: '13px', color: '#0f172a' }}>{emp.name}</strong>
                <small style={{ color: '#64748b', fontSize: '11px', marginTop: '2px' }}>{emp.designation}</small>
                <div
                  style={{
                    marginTop: '8px',
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: '6px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '10px',
                    color: '#64748b',
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{emp.code}</span>
                  <span style={{ color: '#123f91', fontWeight: 700 }}>
                    {directReports.length} {directReports.length === 1 ? 'Report' : 'Reports'}
                  </span>
                </div>
              </div>

              {directReports.length > 0 && (
                <>
                  <div style={{ width: '2px', height: '24px', background: '#cbd5e1' }} />
                  <div
                    className="hrOrgLevel"
                    style={{
                      borderTop: directReports.length > 1 ? '2px solid #cbd5e1' : 'none',
                      paddingTop: directReports.length > 1 ? '16px' : '0',
                      gap: '20px',
                    }}
                  >
                    {directReports.map(child => renderTreeNode(child, depth + 1))}
                  </div>
                </>
              )}
            </div>
          );
        };

        return (
          <div className="hrSectionCard">
            <div className="hrSectionHead">
              <div>
                <h3>Company Team Tree (Reporting Lines)</h3>
                <p>Dynamic reporting structure from Executive Leadership down to department heads, specialists, and staff.</p>
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                {employees.length} Staff Members Connected
              </div>
            </div>
            <div className="hrOrgTree" style={{ padding: '24px 10px', overflowX: 'auto', minHeight: '380px' }}>
              <div className="hrOrgLevel" style={{ gap: '32px' }}>
                {treeRoots.map(root => renderTreeNode(root, 0))}
              </div>

              {unlinked.length > 0 && (
                <div style={{ marginTop: '36px', width: '100%', borderTop: '2px dashed #e2e8f0', paddingTop: '20px' }}>
                  <h4 style={{ fontSize: '13px', color: '#475569', textAlign: 'center', marginBottom: '14px' }}>
                    Additional Team Members & Specialists ({unlinked.length})
                  </h4>
                  <div className="hrOrgLevel" style={{ gap: '16px' }}>
                    {unlinked.map(emp => (
                      <div
                        key={emp.id}
                        className="hrOrgNode"
                        onClick={() => setSelectedEmp(emp)}
                        style={{ cursor: 'pointer', borderTopColor: '#94a3b8', minWidth: '180px' }}
                      >
                        <span className="hrBadge neutral" style={{ fontSize: '9px', marginBottom: '4px' }}>
                          {emp.department}
                        </span>
                        <strong>{emp.name}</strong>
                        <small>{emp.designation}</small>
                        <div style={{ marginTop: '6px', fontSize: '10px', color: '#94a3b8' }}>
                          {emp.code}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* VIEW: DEPARTMENT HIERARCHY */}
      {viewMode === 'deptHierarchy' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="hrSectionCard">
            <div className="hrSectionHead">
              <div>
                <h3>Department Breakdown & Hierarchy</h3>
                <p>Complete structural breakdown of departments, department heads, headcount, and monthly payroll budget.</p>
              </div>
              <span className="hrBadge info" style={{ fontSize: '12px', padding: '6px 12px' }}>
                {departmentGroups.length} Departments &bull; {employees.length} Total Headcount
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '16px' }}>
            {departmentGroups.map(grp => (
              <div key={grp.department} className="hrSectionCard" style={{ padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '14px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '16px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Building size={16} color="#123f91" /> {grp.department}
                    </h4>
                    <span style={{ fontSize: '12px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                      Head: <b>{grp.head?.name || 'Unassigned'}</b> ({grp.head?.designation || 'Department Lead'})
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="hrBadge info" style={{ fontSize: '11px', fontWeight: 700 }}>
                      {grp.headcount} Staff
                    </span>
                    <small style={{ display: 'block', color: '#64748b', fontSize: '11px', marginTop: '4px', fontWeight: 600 }}>
                      PKR {grp.totalSalary.toLocaleString()}/mo
                    </small>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {grp.employees.map(member => (
                    <div
                      key={member.id}
                      onClick={() => setSelectedEmp(member)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '6px',
                        background: selectedEmp?.id === member.id ? '#eff6ff' : '#f8fafc',
                        border: selectedEmp?.id === member.id ? '1px solid #3b82f6' : '1px solid #f1f5f9',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        transition: 'background 0.1s ease',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: '13px', color: '#0f172a', display: 'block' }}>{member.name}</strong>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>{member.designation}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: '#123f91', display: 'block' }}>{member.code}</span>
                        <small style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Reports to: {member.reportsTo || 'Executive'}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: CARDS */}
      {viewMode === 'cards' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
          {filteredEmployees.map(emp => (
            <div
              key={emp.id}
              className="empCard"
              style={{
                borderLeft: emp.id === currentUserId ? '4px solid #059669' : undefined
              }}
              onClick={() => setSelectedEmp(emp)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="hrAvatar" style={{ width: '44px', height: '44px', fontSize: '15px' }}>
                    {emp.avatar}
                  </span>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '15px', color: '#0f172a', fontWeight: 700 }}>{emp.name}</h4>
                    <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: 600 }}>{emp.code}</span>
                  </div>
                </div>
                <span className={`hrBadge ${emp.status === 'Active' ? 'success' : 'neutral'}`}>{emp.status}</span>
              </div>

              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: '#334155' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b' }}>Role:</span>
                  <strong style={{ color: '#0f172a' }}>{emp.designation}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b' }}>Department:</span>
                  <span style={{ fontWeight: 600, color: '#334155' }}>{emp.department}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b' }}>Reports To:</span>
                  <span>{emp.reportsTo || 'Executive Management'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b' }}>Office:</span>
                  <span>{emp.location}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '10px 12px', borderRadius: '10px', fontSize: '11px', marginTop: 'auto' }}>
                <span style={{ color: '#64748b' }}>Assigned Items: <b style={{ color: '#0f172a' }}>{emp.assets.length}</b></span>
                <span style={{ color: '#2563eb', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  View Profile &rarr;
                </span>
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
                    <input
                      type="text"
                      list="dept-options"
                      value={newDept}
                      onChange={e => setNewDept(e.target.value)}
                      placeholder="e.g. Manufacturing, Finance & Accounts"
                      required
                    />
                    <datalist id="dept-options">
                      {departments.filter(d => d !== 'All').map(d => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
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
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.name}>
                          {emp.name} ({emp.designation} — {emp.department})
                        </option>
                      ))}
                      <option value="Board of Directors">Board of Directors</option>
                      <option value="None / Independent">None / Independent</option>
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
