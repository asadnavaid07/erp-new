import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  UserPlus,
  Download,
  Printer,
  CheckCircle,
  Laptop,
  X,
  Users,
} from 'lucide-react';
import { Employee, EmployeeAppraisal, TrainingProgram, hrService } from '../hrService';
import { api } from '../../../services/api';
import { exportEmployeesToExcel, exportEmployeesToPdf } from '../exportUtils';
import {
  HrPageHeader,
  HrSubNav,
  HrFilterToolbar,
  HrPagination,
  HrEmptyState,
} from './HrUiPrimitives';

interface Props {
  employees: Employee[];
  currentRole: string;
  onRefresh: () => void;
  notify: (msg: string) => void;
  currentUserId?: string;
  appraisals?: EmployeeAppraisal[];
  trainings?: TrainingProgram[];
  initialSearch?: string;
  workspaceControls?: React.ReactNode;
}

export const EmployeeDirectoryTab: React.FC<Props> = ({
  employees,
  currentRole,
  onRefresh,
  notify,
  initialSearch = '',
  workspaceControls,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'orgChart' | 'deptHierarchy'>('table');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFnfModal, setShowFnfModal] = useState(false);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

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

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.department).filter(Boolean)))],
    [employees]
  );

  const statuses = useMemo(
    () => ['All', ...Array.from(new Set(employees.map((e) => e.status).filter(Boolean)))],
    [employees]
  );

  const filteredEmployees = useMemo(() => {
    const q = search.toLowerCase();
    return employees.filter((emp) => {
      const matchesSearch =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        emp.code.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q);
      const matchesDept = deptFilter === 'All' || emp.department === deptFilter;
      const matchesStatus = statusFilter === 'All' || emp.status === statusFilter;
      return matchesSearch && matchesDept && matchesStatus;
    });
  }, [employees, search, deptFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const pagedEmployees = useMemo(
    () => filteredEmployees.slice((page - 1) * pageSize, page * pageSize),
    [filteredEmployees, page, pageSize]
  );

  // Org Chart roots & levels
  const treeRoots = useMemo(() => {
    const allNames = new Set(employees.map((e) => e.name.trim().toLowerCase()));
    const roots = employees.filter((e) => {
      const rep = (e.reportsTo || '').trim().toLowerCase();
      const isExecutive = /ceo|chief executive/i.test(e.designation);
      const hasNoManager =
        !rep || rep === 'board of directors' || rep === 'none' || rep === 'none / independent' || !allNames.has(rep);
      return isExecutive || hasNoManager;
    });
    roots.sort((a, b) => (/ceo|chief executive/i.test(b.designation) ? 1 : 0) - (/ceo|chief executive/i.test(a.designation) ? 1 : 0));
    return roots.length > 0 ? roots : employees.slice(0, 1);
  }, [employees]);

  // Departmental summary
  const departmentGroups = useMemo(() => {
    const map = new Map<string, Employee[]>();
    employees.forEach((emp) => {
      const list = map.get(emp.department) || [];
      list.push(emp);
      map.set(emp.department, list);
    });
    return Array.from(map.entries()).map(([dept, emps]) => {
      const head =
        emps.find((e) => /head|director|chief|officer|manager|lead|ceo|cfo/i.test(e.designation)) || emps[0];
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
      avatar: newName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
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
        {
          id: 'ast-new',
          code: 'AST-ID-' + Math.floor(1000 + Math.random() * 9000),
          name: 'Biometric Access Card',
          category: 'Security',
          serialNo: 'CRD-NEW',
          issuedDate: new Date().toISOString().split('T')[0],
          condition: 'Active',
        },
      ],
      onboardingChecklist: [
        {
          id: 'ob-1',
          task: 'CNIC & Educational Degrees Verification',
          assignedTo: 'HR Compliance',
          completed: true,
          completedDate: new Date().toISOString().split('T')[0],
        },
        {
          id: 'ob-2',
          task: 'ERP Account & Company Email Creation',
          assignedTo: 'IT Systems',
          completed: true,
          completedDate: new Date().toISOString().split('T')[0],
        },
        {
          id: 'ob-3',
          task: 'Biometric Machine & Face ID Enrollment',
          assignedTo: 'Admin Security',
          completed: false,
        },
        {
          id: 'ob-4',
          task: 'Bank Salary Account Linking',
          assignedTo: 'Finance',
          completed: false,
        },
      ],
    };

    const nextEmployees = [...employees.filter((employee) => employee.id !== created.id), created];
    try {
      await api('/api/hr/employees', { method: 'POST', body: JSON.stringify(created) });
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
    <>
      <HrPageHeader
        eyebrow="Workforce Master"
        title="Employee Directory &amp; Structure"
        subtitle={`${employees.length} active profiles across ${Math.max(1, departments.length - 1)} departments.`}
        actions={
          <>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportEmployeesToExcel(filteredEmployees);
                notify('Directory exported to Excel spreadsheet.');
              }}
            >
              <Download size={14} /> Excel
            </button>
            <button
              type="button"
              className="hrBtnSecondary"
              onClick={() => {
                exportEmployeesToPdf(filteredEmployees);
                notify('PDF report opened.');
              }}
            >
              <Printer size={14} /> PDF
            </button>
            {isAdminOrHR && (
              <button type="button" className="hrBtnPrimary" onClick={() => setShowAddModal(true)}>
                <UserPlus size={14} /> Add Staff Member
              </button>
            )}
          </>
        }
        workspaceControls={workspaceControls}
      />

      <HrSubNav
        tabs={[
          { id: 'table', label: 'Staff Roster', count: filteredEmployees.length },
          { id: 'cards', label: 'Profile Cards' },
          { id: 'orgChart', label: 'Reporting Tree' },
          { id: 'deptHierarchy', label: 'Departments', count: departmentGroups.length },
        ]}
        activeTab={viewMode}
        onChange={(id) => setViewMode(id as typeof viewMode)}
      />

      {(viewMode === 'table' || viewMode === 'cards') && (
        <section className="hrPanel">
          <HrFilterToolbar
            left={
              <>
                <div className="hrSearchField">
                  <Search size={14} />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by employee name, code, or designation..."
                  />
                </div>
                <select
                  className="hrSelectCompact"
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d === 'All' ? 'All Departments' : d}
                    </option>
                  ))}
                </select>
                <select
                  className="hrSelectCompact"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {s === 'All' ? 'All Statuses' : s}
                    </option>
                  ))}
                </select>
              </>
            }
            right={
              <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>
                Showing {filteredEmployees.length} of {employees.length} records
              </span>
            }
          />

          {filteredEmployees.length === 0 ? (
            <HrEmptyState
              title="No matching employees"
              description="Adjust search keywords or clear the department/status filters."
            />
          ) : viewMode === 'table' ? (
            <>
              <div className="hrTableWrap">
                <table className="hrDataTable">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Reporting Head</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Profile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEmployees.map((emp) => (
                      <tr key={emp.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="hrAvatar">{emp.avatar}</span>
                            <div>
                              <strong>{emp.name}</strong>
                              <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{emp.code}</div>
                            </div>
                          </div>
                        </td>
                        <td className="nowrap">{emp.department}</td>
                        <td>{emp.designation}</td>
                        <td className="nowrap">{emp.reportsTo || '—'}</td>
                        <td className="nowrap">{emp.location}</td>
                        <td className="nowrap">
                          <span className={`hrBadge ${emp.status === 'Active' ? 'success' : 'neutral'}`}>
                            {emp.status}
                          </span>
                        </td>
                        <td className="nowrap">
                          <button
                            type="button"
                            className="hrBtnSecondary hrBtnSm"
                            onClick={() => setSelectedEmp(emp)}
                          >
                            View Dossier
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <HrPagination
                page={page}
                totalPages={totalPages}
                totalItems={filteredEmployees.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </>
          ) : (
            <div className="hrPanelBody">
              <div className="hrDirectoryGrid">
                {pagedEmployees.map((emp) => (
                  <div key={emp.id} className="empCard" onClick={() => setSelectedEmp(emp)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <span className="hrAvatar" style={{ width: 38, height: 38 }}>{emp.avatar}</span>
                        <div>
                          <strong style={{ fontSize: 13.5, display: 'block', color: 'var(--hr-ink-strong)' }}>{emp.name}</strong>
                          <span style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>{emp.code}</span>
                        </div>
                      </div>
                      <span className={`hrBadge ${emp.status === 'Active' ? 'success' : 'neutral'}`}>{emp.status}</span>
                    </div>
                    <div>
                      <strong style={{ fontSize: 12.5, display: 'block', color: 'var(--hr-ink)' }}>{emp.designation}</strong>
                      <span style={{ fontSize: 12, color: 'var(--hr-muted)' }}>{emp.department} · {emp.location}</span>
                    </div>
                    <div style={{ borderTop: '1px solid var(--hr-border-subtle)', paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--hr-muted)' }}>
                      <span>Reports to: {emp.reportsTo || '—'}</span>
                      <span style={{ color: 'var(--hr-primary)', fontWeight: 600 }}>Open Dossier →</span>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <HrPagination
                  page={page}
                  totalPages={totalPages}
                  totalItems={filteredEmployees.length}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(nextSize) => {
                    setPageSize(nextSize);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          )}
        </section>
      )}

      {viewMode === 'orgChart' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Enterprise Reporting Hierarchy</h3>
              <p>Live reporting lines from Executive Board down through Plant &amp; Corporate units.</p>
            </div>
          </div>
          <div className="hrPanelBody">
            <div className="hrOrgTree">
              {treeRoots.map((root) => {
                const tier1 = employees.filter(
                  (e) =>
                    e.id !== root.id &&
                    e.reportsTo &&
                    e.reportsTo.toLowerCase() === root.name.toLowerCase()
                );
                return (
                  <div key={root.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
                    <div className="hrOrgNode" style={{ cursor: 'pointer' }} onClick={() => setSelectedEmp(root)}>
                      <strong>{root.name}</strong>
                      <small>{root.designation}</small>
                      <div style={{ marginTop: 6 }}>
                        <span className="hrBadge info">{root.department}</span>
                      </div>
                    </div>

                    {tier1.length > 0 && (
                      <div className="hrOrgLevel">
                        {tier1.map((mgr) => {
                          const directReports = employees.filter(
                            (e) =>
                              e.id !== mgr.id &&
                              e.reportsTo &&
                              e.reportsTo.toLowerCase() === mgr.name.toLowerCase()
                          );
                          return (
                            <div key={mgr.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                              <div className="hrOrgNode" style={{ cursor: 'pointer' }} onClick={() => setSelectedEmp(mgr)}>
                                <strong>{mgr.name}</strong>
                                <small>{mgr.designation}</small>
                                <div style={{ marginTop: 6 }}>
                                  <span className="hrBadge neutral">{mgr.department} ({directReports.length} reports)</span>
                                </div>
                              </div>
                              {directReports.length > 0 && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%', paddingTop: 4 }}>
                                  {directReports.map((staff) => (
                                    <button
                                      key={staff.id}
                                      type="button"
                                      className="hrBtnSecondary hrBtnSm"
                                      style={{ justifyContent: 'space-between', width: '100%' }}
                                      onClick={() => setSelectedEmp(staff)}
                                    >
                                      <span>{staff.name}</span>
                                      <span style={{ color: 'var(--hr-muted)', fontSize: 11 }}>{staff.designation}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {viewMode === 'deptHierarchy' && (
        <section className="hrPanel">
          <div className="hrPanelHead">
            <div className="hrPanelTitleWrap">
              <h3>Departments &amp; Headcount Breakdown</h3>
              <p>Click any team member badge to open their full employment dossier.</p>
            </div>
            <Users size={15} color="var(--hr-muted)" />
          </div>
          <div className="hrTableWrap">
            <table className="hrDataTable">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Department Lead</th>
                  <th className="num">Headcount</th>
                  <th className="num">Monthly Base Payroll</th>
                  <th>Assigned Staff</th>
                </tr>
              </thead>
              <tbody>
                {departmentGroups.map((grp) => (
                  <tr key={grp.department}>
                    <td><strong>{grp.department}</strong></td>
                    <td className="nowrap">
                      {grp.head ? (
                        <div>
                          <strong>{grp.head.name}</strong>
                          <div style={{ fontSize: 11, color: 'var(--hr-muted)' }}>{grp.head.designation}</div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="nowrap num"><span className="hrBadge info">{grp.headcount}</span></td>
                    <td className="nowrap num">
                      {isAdminOrHR ? `PKR ${grp.totalSalary.toLocaleString()}` : 'Restricted'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {grp.employees.map((emp) => (
                          <button
                            key={emp.id}
                            type="button"
                            className="hrBtnGhost hrBtnSm"
                            style={{ border: '1px solid var(--hr-border)', padding: '2px 8px' }}
                            onClick={() => setSelectedEmp(emp)}
                          >
                            {emp.name}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* MODAL: EMPLOYEE PROFILE DOSSIER */}
      {selectedEmp && (
        <div className="hrModalOverlay" onClick={() => setSelectedEmp(null)}>
          <div className="hrModalContent" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="hrAvatar" style={{ width: 38, height: 38 }}>{selectedEmp.avatar}</span>
                <div>
                  <h3>{selectedEmp.name}</h3>
                  <small style={{ color: 'var(--hr-muted)' }}>{selectedEmp.code} · {selectedEmp.designation}</small>
                </div>
              </div>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setSelectedEmp(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="hrModalBody">
              <div className="hrKvGrid">
                <div className="hrKvItem">
                  <span>Department</span>
                  <strong>{selectedEmp.department}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Joining Date</span>
                  <strong>{selectedEmp.joiningDate}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Official Email</span>
                  <strong>{selectedEmp.email}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Phone Number</span>
                  <strong>{selectedEmp.phone}</strong>
                </div>
                <div className="hrKvItem">
                  <span>CNIC / National ID</span>
                  <strong>{selectedEmp.cnic}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Blood Group</span>
                  <strong>{selectedEmp.bloodGroup}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Emergency Contact</span>
                  <strong>{selectedEmp.emergencyContact.name} ({selectedEmp.emergencyContact.relation}) · {selectedEmp.emergencyContact.phone}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Base Salary (Gross)</span>
                  <strong style={{ color: 'var(--hr-primary)' }}>PKR {selectedEmp.baseSalary.toLocaleString()}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Bank &amp; IBAN</span>
                  <strong>{selectedEmp.bankName} · {selectedEmp.iban}</strong>
                </div>
                <div className="hrKvItem">
                  <span>Assigned Location</span>
                  <strong>{selectedEmp.location}</strong>
                </div>
              </div>

              <div>
                <h4 style={{ margin: '4px 0 8px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Laptop size={14} /> Custody Assets &amp; Devices ({selectedEmp.assets.length})
                </h4>
                {selectedEmp.assets.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--hr-muted)' }}>No physical devices issued.</p>
                ) : (
                  <div className="hrListGroup" style={{ border: '1px solid var(--hr-border-subtle)', borderRadius: 6 }}>
                    {selectedEmp.assets.map((ast) => (
                      <div key={ast.id} className="hrListRow" style={{ padding: '8px 12px' }}>
                        <div className="hrListRowMain">
                          <strong>{ast.name}</strong>
                          <span>{ast.code} · S/N: {ast.serialNo}</span>
                        </div>
                        <span className="hrBadge info">{ast.condition}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 style={{ margin: '4px 0 8px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle size={14} /> Digital Onboarding Tasks
                </h4>
                <div className="hrListGroup" style={{ border: '1px solid var(--hr-border-subtle)', borderRadius: 6 }}>
                  {selectedEmp.onboardingChecklist.map((t) => (
                    <div key={t.id} className="hrListRow" style={{ padding: '8px 12px' }}>
                      <div className="hrListRowMain">
                        <strong>{t.task}</strong>
                        <span>Assigned to {t.assignedTo}</span>
                      </div>
                      <span className={`hrBadge ${t.completed ? 'success' : 'neutral'}`}>
                        {t.completed ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {isAdminOrHR && (
                <div
                  style={{
                    background: 'var(--hr-warning-soft)',
                    border: '1px solid var(--hr-border)',
                    borderRadius: 6,
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong style={{ fontSize: 12.5, display: 'block', color: 'var(--hr-ink-strong)' }}>
                      Full &amp; Final Settlement Calculator
                    </strong>
                    <span style={{ fontSize: 11.5, color: 'var(--hr-muted)' }}>
                      Compute unpaid salary days, leave encashment, and statutory gratuity.
                    </span>
                  </div>
                  <button type="button" className="hrBtnSecondary hrBtnSm" onClick={() => setShowFnfModal(true)}>
                    Calculate Settlement
                  </button>
                </div>
              )}
            </div>

            <div className="hrModalFooter">
              <button type="button" className="hrBtnSecondary" onClick={() => setSelectedEmp(null)}>
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD EMPLOYEE */}
      {showAddModal && (
        <div className="hrModalOverlay" onClick={() => setShowAddModal(false)}>
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAddEmployee}>
              <div className="hrModalHeader">
                <h3>Add New Employee Master Record</h3>
                <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowAddModal(false)}>
                  <X size={16} />
                </button>
              </div>

              <div className="hrModalBody">
                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Employee Code</label>
                    <input type="text" value={newCode} onChange={(e) => setNewCode(e.target.value)} required />
                  </div>
                  <div className="hrFormGroup">
                    <label>Full Name *</label>
                    <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Zainab Asif" required />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Department *</label>
                    <input
                      type="text"
                      list="dept-options"
                      value={newDept}
                      onChange={(e) => setNewDept(e.target.value)}
                      placeholder="e.g. Manufacturing, Finance & Accounts"
                      required
                    />
                    <datalist id="dept-options">
                      {departments.filter((d) => d !== 'All').map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>
                  <div className="hrFormGroup">
                    <label>Designation *</label>
                    <input type="text" value={newDesignation} onChange={(e) => setNewDesignation(e.target.value)} placeholder="e.g. Quality Assurance Chemist" required />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Official Email</label>
                    <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="auto-generated if empty" />
                  </div>
                  <div className="hrFormGroup">
                    <label>Phone Number</label>
                    <input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
                  </div>
                </div>

                <div className="hrFormRow">
                  <div className="hrFormGroup">
                    <label>Monthly Base Salary (PKR)</label>
                    <input type="number" value={newSalary} onChange={(e) => setNewSalary(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Reporting Head (Manager)</label>
                    <select value={newReportsTo} onChange={(e) => setNewReportsTo(e.target.value)}>
                      {employees.map((emp) => (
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
                    <input type="text" value={newBank} onChange={(e) => setNewBank(e.target.value)} />
                  </div>
                  <div className="hrFormGroup">
                    <label>Account / IBAN</label>
                    <input type="text" value={newIban} onChange={(e) => setNewIban(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="hrModalFooter">
                <button type="button" className="hrBtnSecondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="hrBtnPrimary">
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
          <div className="hrModalContent" onClick={(e) => e.stopPropagation()}>
            <div className="hrModalHeader">
              <h3>Full &amp; Final (F&amp;F) Settlement Calculation</h3>
              <button type="button" className="hrBtnIcon" style={{ width: 28, height: 28 }} onClick={() => setShowFnfModal(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="hrModalBody">
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--hr-muted)' }}>
                Statutory calculation based on Pakistan Labor Laws for <strong>{selectedEmp.name}</strong> (Joined: {selectedEmp.joiningDate}).
              </p>

              <div className="hrPayslipBox">
                <div className="hrPayslipRow">
                  <span>Unpaid Days Salary (16 days)</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary / 30) * 16).toLocaleString()}</strong>
                </div>
                <div className="hrPayslipRow">
                  <span>Encashable Leave Balance (9 Days Annual)</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary / 30) * 9).toLocaleString()}</strong>
                </div>
                <div className="hrPayslipRow">
                  <span>Statutory Gratuity (3.5 Years Tenure)</span>
                  <strong>PKR {Math.round((selectedEmp.baseSalary * 0.6) * 3.5).toLocaleString()}</strong>
                </div>
                <div className="hrPayslipRow">
                  <span>Less: Notice Period / Asset Recovery</span>
                  <strong style={{ color: 'var(--hr-danger)' }}>- PKR 0</strong>
                </div>
                <div className="hrPayslipRow total">
                  <span>Net F&amp;F Payable</span>
                  <strong>PKR {Math.round(((selectedEmp.baseSalary / 30) * 25) + ((selectedEmp.baseSalary * 0.6) * 3.5)).toLocaleString()}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                <strong>Departmental Clearance Sign-offs:</strong>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" defaultChecked /> IT Assets Handover (Laptop &amp; Email Deactivation)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" defaultChecked /> Admin &amp; Security (Biometric Card &amp; Gate Clearance)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" defaultChecked /> Finance &amp; Accounts (Loans &amp; Advance Clearance)
                </label>
              </div>
            </div>

            <div className="hrModalFooter">
              <button type="button" className="hrBtnSecondary" onClick={() => setShowFnfModal(false)}>
                Cancel
              </button>
              <button type="button" className="hrBtnPrimary" disabled={forwardingFnf} onClick={() => void forwardFnfToFinance()}>
                {forwardingFnf ? 'Forwarding…' : 'Send to HR & Finance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
