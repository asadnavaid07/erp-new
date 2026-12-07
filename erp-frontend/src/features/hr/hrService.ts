// ARG ERP — HR & Payroll Service
// Enterprise HRMS data model, state management, and persistence

export interface EmergencyContact {
  name: string;
  phone: string;
  relation: string;
}

export interface CustodyAsset {
  id: string;
  code: string;
  name: string;
  category: string;
  serialNo: string;
  issuedDate: string;
  condition: string;
}

export interface OnboardingTask {
  id: string;
  task: string;
  assignedTo: string;
  completed: boolean;
  completedDate?: string;
}

export interface ExitManagement {
  resignationDate: string;
  noticePeriodDays: number;
  lastWorkingDay: string;
  reason: string;
  clearanceStatus: {
    it: boolean;
    finance: boolean;
    admin: boolean;
    hr: boolean;
  };
  fnfSettlement?: {
    unpaidSalary: number;
    leaveEncashment: number;
    gratuity: number;
    noticeDeduction: number;
    netPayable: number;
    status: 'Pending Calculation' | 'Approved' | 'Disbursed';
  };
}

export interface Employee {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  gender: 'Male' | 'Female' | 'Other';
  dob: string;
  cnic: string;
  department: string;
  designation: string;
  joiningDate: string;
  status: 'Active' | 'Probation' | 'Notice Period' | 'Resigned';
  employmentType: 'Full Time' | 'Contract' | 'Intern';
  reportsTo: string;
  reportingHead: string;
  location: 'Lahore HQ' | 'Karachi Regional Office';
  baseSalary: number;
  bankName: string;
  iban: string;
  bloodGroup: string;
  emergencyContact: EmergencyContact;
  assets: CustodyAsset[];
  onboardingChecklist: OnboardingTask[];
  exitDetails?: ExitManagement;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  date: string;
  shift: string;
  checkIn: string;
  checkOut: string;
  workingHours: number;
  lateMinutes: number;
  overtimeHours: number;
  status: 'Present' | 'Late' | 'Half Day' | 'Absent' | 'On Leave' | 'Weekend' | 'Holiday';
  location: string;
  ipAddress: string;
}

export interface AttendanceRegularization {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  requestType: 'Missed Punch' | 'Work From Home' | 'On Duty';
  reason: string;
  requestedCheckIn: string;
  requestedCheckOut: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approver: string;
}

export interface LeaveRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: 'Annual Leave' | 'Casual Leave' | 'Sick Leave' | 'Maternity Leave' | 'Compensatory Off' | 'Unpaid Leave';
  startDate: string;
  endDate: string;
  totalDays: number;
  isHalfDay: boolean;
  reason: string;
  status: 'Pending Approval' | 'Approved' | 'Rejected' | 'Cancelled';
  appliedOn: string;
  approvedBy?: string;
  rejectionReason?: string;
}

export interface LeaveBalance {
  annual: { total: number; used: number; pending: number };
  casual: { total: number; used: number; pending: number };
  sick: { total: number; used: number; pending: number };
  maternity: { total: number; used: number; pending: number };
}

export interface SalarySlip {
  id: string;
  slipNo: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  department: string;
  month: string;
  year: number;
  joiningDate: string;
  bankName: string;
  accountNo: string;
  earnings: {
    basic: number;
    hra: number;
    conveyance: number;
    medical: number;
    bonus?: number;
    overtime?: number;
  };
  deductions: {
    incomeTax: number;
    providentFund: number;
    eobi: number;
    advanceLoan?: number;
    unpaidLeaveDeduction?: number;
  };
  payableDays?: number;
  presentDays?: number;
  unpaidLeaveDays?: number;
  overtimeHours?: number;
  lateMinutes?: number;
  runId?: number;
  grossPay: number;
  totalDeductions: number;
  netSalary: number;
  paymentMethod: string;
  status: 'Generated' | 'Paid' | 'Hold' | 'Pending Review' | 'Approved';
}

export interface EmployeeAdvance {
  id: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  purpose: string;
  requestDate: string;
  repaymentMonths: number;
  monthlyDeduction: number;
  status: 'Pending' | 'Approved' | 'Disbursed' | 'Rejected';
  repaidAmount: number;
}

export interface TaxSlab {
  id: string;
  fromAmount: number;
  toAmount: number | null;
  fixedTax: number;
  percentage: number;
  description: string;
}

export interface TaxDeclaration {
  id: string;
  employeeId: string;
  employeeName: string;
  fiscalYear: string;
  category: 'Voluntary PF' | 'Charity / Donation' | 'Educational Proof' | 'Life Insurance Premium';
  declaredAmount: number;
  proofDocument: string;
  status: 'Verified' | 'Pending' | 'Rejected';
  verifiedAmount: number;
  verificationNote?: string;
}

export interface CompanyLetter {
  id: string;
  letterRef: string;
  employeeId: string;
  employeeName: string;
  department: string;
  letterType: string;
  recipient: string;
  purpose: string;
  content?: string;
  signatoryName: string;
  signatoryTitle: string;
  status: string;
  issuedAt: string;
}

export interface CompanyPolicyRule {
  id: number;
  title: string;
  description: string;
}

export interface CompanyPolicyDoc {
  docNumber: string;
  docCode: string;
  title: string;
  company: string;
  issuedBy: string;
  applicableTo: string;
  effectiveDate: string;
  reviewDate: string;
  version: string;
  status: string;
  purpose: string;
  coreRules: CompanyPolicyRule[];
  additionalResponsibilities: {
    mentors: string;
    interns: string;
    hrManagement: string;
  };
  evaluation: string;
  zeroTolerance: {
    statement: string;
    prohibitions: string[];
    confidentialReporting: string;
  };
  disciplinaryMeasures: {
    statement: string;
    actions: string[];
    approvalNote: string;
  };
  programmeDuration: {
    mentorship: string;
    internship: string;
    commencement: string;
  };
  rightOfTermination: string;
  cctvSurveillance: string;
  contactInfo: {
    department: string;
    email: string;
    complaintPortal: string;
    headOffice: string;
  };
}

export interface BenefitPolicy {
  id: string;
  title: string;
  provider: string;
  policyNumber: string;
  coverageAmount: number;
  opdLimit: number;
  coveredDependents: string[];
  validTill: string;
}

export interface ExpenseClaim {
  id: string;
  claimNo: string;
  employeeId: string;
  employeeName: string;
  department: string;
  date: string;
  category: 'Client Meeting' | 'Travel & Lodging' | 'Fuel & Transport' | 'Office Supplies' | 'Meals';
  amount: number;
  description: string;
  hasReceipt: boolean;
  receiptName?: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Reimbursed' | 'Rejected';
  approver?: string;
}

export interface BusinessTravel {
  id: string;
  travelNo: string;
  employeeId: string;
  employeeName: string;
  department: string;
  destination: string;
  startDate: string;
  endDate: string;
  purpose: string;
  estimatedExpense: number;
  advanceRequested: number;
  status: 'Pending Approval' | 'Approved' | 'Completed' | 'Rejected';
}

export interface GoalItem {
  id: string;
  title: string;
  weightage: number;
  progress: number;
  selfRating: number;
  managerRating: number;
}

export interface EmployeeAppraisal {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  department: string;
  cycle: string;
  goals: GoalItem[];
  competencies: {
    technical: number;
    teamwork: number;
    leadership: number;
    problemSolving: number;
  };
  selfComments: string;
  managerComments: string;
  overallScore: number;
  recommendedIncrement: string;
  status: 'Goal Setting' | 'Self Evaluation' | 'Manager Review' | 'Completed';
}

export interface JobRequisition {
  id: string;
  reqNo: string;
  department: string;
  positionTitle: string;
  headcount: number;
  budgetMin: number;
  budgetMax: number;
  justification: string;
  urgency: 'Normal' | 'Urgent' | 'Critical';
  status: 'Pending HOD' | 'Approved by CEO' | 'Sourcing Active' | 'Closed';
}

export interface JobOpening {
  id: string;
  title: string;
  department: string;
  type: 'Full Time' | 'Contract' | 'Part Time';
  experience: string;
  location: string;
  status: 'Active' | 'Paused' | 'Closed';
  applicantsCount: number;
  description: string;
}

export interface CandidateApplicant {
  id: string;
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  experienceYears: number;
  expectedSalary: number;
  stage: 'Applied' | 'Screening' | 'Technical Interview' | 'Executive Interview' | 'Offer Issued' | 'Hired' | 'Rejected';
  rating: number;
  appliedDate: string;
  notes: string;
}

export interface SkillMatrixItem {
  id: string;
  department: string;
  skillName: string;
  category: 'Technical' | 'Operational' | 'Compliance' | 'Leadership' | 'Quality';
  requiredLevel: number;
  averageCurrentLevel: number;
  gap: number;
}

export interface TrainingProgram {
  id: string;
  title: string;
  trainer: string;
  department: string;
  startDate: string;
  endDate: string;
  venue: string;
  maxParticipants: number;
  enrolledCount: number;
  status: 'Upcoming' | 'In Progress' | 'Completed';
}

export interface HrHelpdeskTicket {
  id: string;
  ticketNo: string;
  employeeId: string;
  employeeName: string;
  department: string;
  category: 'Payroll & Tax' | 'Leaves & Attendance' | 'Workplace Conduct' | 'Company Letters' | 'Benefits & Insurance' | 'General Query';
  subject: string;
  description: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  createdAt: string;
  resolutionNote?: string;
}

// ================= INITIAL MOCK SEED =================

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'emp-001',
    code: 'ARG-EMP-0101',
    name: 'Tariq Khan',
    email: 'tariq.khan@arg.com',
    phone: '+92 300 4829102',
    avatar: 'TK',
    gender: 'Male',
    dob: '1992-05-14',
    cnic: '35202-8492019-3',
    department: 'Manufacturing',
    designation: 'Senior Spinning Specialist',
    joiningDate: '2021-03-15',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Muhammad Usman',
    reportingHead: 'Muhammad Usman',
    location: 'Lahore HQ',
    baseSalary: 145000,
    bankName: 'Meezan Bank Ltd',
    iban: 'PK45MEZN0001092837492019',
    bloodGroup: 'B+',
    emergencyContact: {
      name: 'Rashid Khan',
      phone: '+92 321 9840192',
      relation: 'Brother'
    },
    assets: [
      { id: 'ast-1', code: 'AST-IT-0089', name: 'Lenovo ThinkPad E14 Gen 4', category: 'IT Asset', serialNo: 'PF-491204', issuedDate: '2021-03-20', condition: 'Good' },
      { id: 'ast-2', code: 'AST-ID-1029', name: 'Biometric Access Keycard', category: 'Security', serialNo: 'CRD-8492', issuedDate: '2021-03-15', condition: 'Active' }
    ],
    onboardingChecklist: [
      { id: 'ob-1', task: 'CNIC & Educational Degrees Verification', assignedTo: 'HR Compliance', completed: true, completedDate: '2021-03-14' },
      { id: 'ob-2', task: 'ERP Account & Company Email Creation', assignedTo: 'IT Systems', completed: true, completedDate: '2021-03-15' },
      { id: 'ob-3', task: 'Biometric Machine & Face ID Enrollment', assignedTo: 'Admin Security', completed: true, completedDate: '2021-03-15' },
      { id: 'ob-4', task: 'Bank Salary Account Linking', assignedTo: 'Finance', completed: true, completedDate: '2021-03-16' },
      { id: 'ob-5', task: 'Health Insurance Family Enrollment', assignedTo: 'HR Benefits', completed: true, completedDate: '2021-03-18' }
    ]
  },
  {
    id: 'emp-002',
    code: 'ARG-EMP-0012',
    name: 'Muhammad Usman',
    email: 'muhammad.usman@arg.com',
    phone: '+92 301 8492011',
    avatar: 'MU',
    gender: 'Male',
    dob: '1984-11-20',
    cnic: '35201-1928491-1',
    department: 'Manufacturing',
    designation: 'Head of Production & Plant Operations',
    joiningDate: '2018-01-10',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Mian Muhammad',
    reportingHead: 'Mian Muhammad',
    location: 'Lahore HQ',
    baseSalary: 320000,
    bankName: 'Habib Bank Limited (HBL)',
    iban: 'PK36HABB0002938491029384',
    bloodGroup: 'O+',
    emergencyContact: {
      name: 'Farida Usman',
      phone: '+92 333 4920194',
      relation: 'Spouse'
    },
    assets: [
      { id: 'ast-3', code: 'AST-IT-0041', name: 'Dell Latitude 5420 i7', category: 'IT Asset', serialNo: 'DL-849201', issuedDate: '2020-04-12', condition: 'Good' },
      { id: 'ast-4', code: 'AST-VEH-012', name: 'Toyota Corolla Altis (Company Car)', category: 'Transport', serialNo: 'LEA-2022-819', issuedDate: '2022-01-05', condition: 'Excellent' }
    ],
    onboardingChecklist: [
      { id: 'ob-11', task: 'Executive Agreement Execution', assignedTo: 'HR Director', completed: true, completedDate: '2018-01-08' },
      { id: 'ob-12', task: 'Plant Authority Handover & Gate Pass', assignedTo: 'Admin', completed: true, completedDate: '2018-01-10' }
    ]
  },
  {
    id: 'emp-003',
    code: 'ARG-EMP-0008',
    name: 'Syed Ali Shah',
    email: 'ali.shah@arg.com',
    phone: '+92 332 5019284',
    avatar: 'AS',
    gender: 'Male',
    dob: '1986-07-25',
    cnic: '35202-3948192-5',
    department: 'Admin',
    designation: 'Senior Administration & Facility Officer',
    joiningDate: '2019-06-01',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Farhan Zaidi',
    reportingHead: 'Farhan Zaidi',
    location: 'Lahore HQ',
    baseSalary: 185000,
    bankName: 'Bank Alfalah',
    iban: 'PK12ALFH0003948192849102',
    bloodGroup: 'A+',
    emergencyContact: {
      name: 'Zahra Shah',
      phone: '+92 345 8492019',
      relation: 'Spouse'
    },
    assets: [
      { id: 'ast-5', code: 'AST-IT-0062', name: 'HP ProBook 450 G8', category: 'IT Asset', serialNo: 'HP-984019', issuedDate: '2019-06-05', condition: 'Good' }
    ],
    onboardingChecklist: [
      { id: 'ob-21', task: 'Facility Keys & Security Codes Protocol', assignedTo: 'Security Head', completed: true, completedDate: '2019-06-01' }
    ]
  },
  {
    id: 'emp-004',
    code: 'ARG-EMP-0005',
    name: 'Farhan Zaidi',
    email: 'farhan.zaidi@arg.com',
    phone: '+92 300 8491028',
    avatar: 'FZ',
    gender: 'Male',
    dob: '1981-03-12',
    cnic: '35201-9481029-7',
    department: 'Finance',
    designation: 'Chief Financial Officer (CFO)',
    joiningDate: '2017-02-01',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Mian Muhammad',
    reportingHead: 'Mian Muhammad',
    location: 'Lahore HQ',
    baseSalary: 450000,
    bankName: 'Standard Chartered Bank',
    iban: 'PK19SCBL0000948192019284',
    bloodGroup: 'AB+',
    emergencyContact: {
      name: 'Nida Zaidi',
      phone: '+92 322 4910294',
      relation: 'Spouse'
    },
    assets: [
      { id: 'ast-6', code: 'AST-IT-0021', name: 'Apple MacBook Pro M2 16"', category: 'IT Asset', serialNo: 'C02G9481MD6R', issuedDate: '2023-01-15', condition: 'Flawless' }
    ],
    onboardingChecklist: []
  },
  {
    id: 'emp-005',
    code: 'ARG-EMP-0018',
    name: 'Bilal Ahmed',
    email: 'bilal.ahmed@arg.com',
    phone: '+92 321 4910294',
    avatar: 'BA',
    gender: 'Male',
    dob: '1988-09-18',
    cnic: '35202-4910294-1',
    department: 'Buying',
    designation: 'Director Procurement & Global Sourcing',
    joiningDate: '2020-09-01',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Farhan Zaidi',
    reportingHead: 'Farhan Zaidi',
    location: 'Lahore HQ',
    baseSalary: 280000,
    bankName: 'Faysal Bank',
    iban: 'PK88FAYS0003948192019284',
    bloodGroup: 'B-',
    emergencyContact: {
      name: 'Ahmed Din',
      phone: '+92 300 4910294',
      relation: 'Father'
    },
    assets: [
      { id: 'ast-7', code: 'AST-IT-0077', name: 'Lenovo ThinkPad T14s', category: 'IT Asset', serialNo: 'PF-948102', issuedDate: '2020-09-05', condition: 'Good' }
    ],
    onboardingChecklist: []
  },
  {
    id: 'emp-006',
    code: 'ARG-EMP-0024',
    name: 'Amina Sheikh',
    email: 'amina.sheikh@arg.com',
    phone: '+92 333 9102948',
    avatar: 'AS',
    gender: 'Female',
    dob: '1995-02-10',
    cnic: '35201-4910293-8',
    department: 'HR',
    designation: 'Talent Acquisition & HR Operations Specialist',
    joiningDate: '2022-04-01',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Syed Ali Shah',
    reportingHead: 'Syed Ali Shah',
    location: 'Lahore HQ',
    baseSalary: 135000,
    bankName: 'Meezan Bank Ltd',
    iban: 'PK45MEZN0002948192019284',
    bloodGroup: 'O-',
    emergencyContact: {
      name: 'Sadia Sheikh',
      phone: '+92 301 9481029',
      relation: 'Mother'
    },
    assets: [
      { id: 'ast-8', code: 'AST-IT-0094', name: 'HP EliteBook 840 G8', category: 'IT Asset', serialNo: 'HP-491029', issuedDate: '2022-04-05', condition: 'Good' }
    ],
    onboardingChecklist: []
  },
  {
    id: 'emp-007',
    code: 'ARG-EMP-0030',
    name: 'Hamid Raza',
    email: 'hamid.raza@arg.com',
    phone: '+92 302 4910294',
    avatar: 'HR',
    gender: 'Male',
    dob: '1990-12-05',
    cnic: '35202-9481029-3',
    department: 'Stock',
    designation: 'Central Stores & Inventory In-Charge',
    joiningDate: '2021-08-15',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Syed Ali Shah',
    reportingHead: 'Syed Ali Shah',
    location: 'Lahore HQ',
    baseSalary: 120000,
    bankName: 'MCB Bank Ltd',
    iban: 'PK11MUCB0004910293849102',
    bloodGroup: 'A-',
    emergencyContact: {
      name: 'Qasim Raza',
      phone: '+92 321 4910294',
      relation: 'Brother'
    },
    assets: [
      { id: 'ast-9', code: 'AST-IT-0102', name: 'Zebra Barcode Scanner & Tab', category: 'Hardware', serialNo: 'ZB-491029', issuedDate: '2021-08-20', condition: 'Good' }
    ],
    onboardingChecklist: []
  },
  {
    id: 'emp-008',
    code: 'ARG-EMP-0001',
    name: 'Mian Muhammad',
    email: 'mian.muhammad@arg.com',
    phone: '+92 300 8400001',
    avatar: 'MM',
    gender: 'Male',
    dob: '1968-04-15',
    cnic: '35201-0000001-1',
    department: 'Executive',
    designation: 'Group Chief Executive Officer (CEO)',
    joiningDate: '2015-01-01',
    status: 'Active',
    employmentType: 'Full Time',
    reportsTo: 'Board of Directors',
    reportingHead: 'Board of Directors',
    location: 'Lahore HQ',
    baseSalary: 950000,
    bankName: 'Habib Bank Limited (HBL)',
    iban: 'PK36HABB0000000000000001',
    bloodGroup: 'A+',
    emergencyContact: {
      name: 'Salma Muhammad',
      phone: '+92 300 8400002',
      relation: 'Spouse'
    },
    assets: [],
    onboardingChecklist: []
  }
];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  {
    id: 'att-1',
    employeeId: 'emp-001',
    employeeCode: 'ARG-EMP-0101',
    employeeName: 'Tariq Khan',
    department: 'Manufacturing',
    date: '2026-11-17',
    shift: 'General Day (09:00 - 18:00)',
    checkIn: '08:58 AM',
    checkOut: '06:05 PM',
    workingHours: 9.1,
    lateMinutes: 0,
    overtimeHours: 0.1,
    status: 'Present',
    location: 'Lahore HQ Main Gate',
    ipAddress: '192.168.1.104'
  },
  {
    id: 'att-2',
    employeeId: 'emp-002',
    employeeCode: 'ARG-EMP-0012',
    employeeName: 'Muhammad Usman',
    department: 'Manufacturing',
    date: '2026-11-17',
    shift: 'General Day (09:00 - 18:00)',
    checkIn: '08:45 AM',
    checkOut: '06:30 PM',
    workingHours: 9.75,
    lateMinutes: 0,
    overtimeHours: 0.75,
    status: 'Present',
    location: 'Lahore Plant Turnstile',
    ipAddress: '192.168.1.102'
  },
  {
    id: 'att-3',
    employeeId: 'emp-003',
    employeeCode: 'ARG-EMP-0008',
    employeeName: 'Syed Ali Shah',
    department: 'Admin',
    date: '2026-11-17',
    shift: 'General Day (09:00 - 18:00)',
    checkIn: '09:12 AM',
    checkOut: '06:00 PM',
    workingHours: 8.8,
    lateMinutes: 12,
    overtimeHours: 0,
    status: 'Late',
    location: 'Lahore Admin Reception',
    ipAddress: '192.168.1.15'
  },
  {
    id: 'att-4',
    employeeId: 'emp-005',
    employeeCode: 'ARG-EMP-0018',
    employeeName: 'Bilal Ahmed',
    department: 'Buying',
    date: '2026-11-17',
    shift: 'General Day (09:00 - 18:00)',
    checkIn: '09:02 AM',
    checkOut: '07:15 PM',
    workingHours: 10.2,
    lateMinutes: 2,
    overtimeHours: 1.2,
    status: 'Present',
    location: 'Lahore HQ Main Gate',
    ipAddress: '192.168.1.55'
  },
  {
    id: 'att-5',
    employeeId: 'emp-006',
    employeeCode: 'ARG-EMP-0024',
    employeeName: 'Amina Sheikh',
    department: 'HR',
    date: '2026-11-17',
    shift: 'General Day (09:00 - 18:00)',
    checkIn: '08:55 AM',
    checkOut: '05:55 PM',
    workingHours: 9.0,
    lateMinutes: 0,
    overtimeHours: 0,
    status: 'Present',
    location: 'Lahore HQ Main Gate',
    ipAddress: '192.168.1.88'
  },
  {
    id: 'att-6',
    employeeId: 'emp-007',
    employeeCode: 'ARG-EMP-0030',
    employeeName: 'Hamid Raza',
    department: 'Stock',
    date: '2026-11-17',
    shift: 'Morning Shift (07:00 - 16:00)',
    checkIn: '06:55 AM',
    checkOut: '04:10 PM',
    workingHours: 9.25,
    lateMinutes: 0,
    overtimeHours: 0.25,
    status: 'Present',
    location: 'Central Warehouse Gate 2',
    ipAddress: '192.168.2.10'
  }
];

export const INITIAL_LEAVES: LeaveRecord[] = [
  {
    id: 'lv-101',
    employeeId: 'emp-001',
    employeeName: 'Tariq Khan',
    department: 'Manufacturing',
    leaveType: 'Annual Leave',
    startDate: '2026-11-24',
    endDate: '2026-11-26',
    totalDays: 3,
    isHalfDay: false,
    reason: 'Family wedding event in Multan',
    status: 'Pending Approval',
    appliedOn: '2026-11-16'
  },
  {
    id: 'lv-102',
    employeeId: 'emp-006',
    employeeName: 'Amina Sheikh',
    department: 'HR',
    leaveType: 'Casual Leave',
    startDate: '2026-11-20',
    endDate: '2026-11-20',
    totalDays: 1,
    isHalfDay: false,
    reason: 'Personal bank and biometric verification appointment',
    status: 'Approved',
    appliedOn: '2026-11-15',
    approvedBy: 'Syed Ali Shah'
  },
  {
    id: 'lv-103',
    employeeId: 'emp-007',
    employeeName: 'Hamid Raza',
    department: 'Stock',
    leaveType: 'Sick Leave',
    startDate: '2026-11-10',
    endDate: '2026-11-11',
    totalDays: 2,
    isHalfDay: false,
    reason: 'Seasonal viral fever (Prescription attached)',
    status: 'Approved',
    appliedOn: '2026-11-09',
    approvedBy: 'Syed Ali Shah'
  }
];

export const INITIAL_SALARY_SLIPS: SalarySlip[] = [
  {
    id: 'slp-1001',
    slipNo: 'SLIP-2026-10-0101',
    employeeId: 'emp-001',
    employeeCode: 'ARG-EMP-0101',
    employeeName: 'Tariq Khan',
    designation: 'Senior Spinning Specialist',
    department: 'Manufacturing',
    month: 'October',
    year: 2026,
    joiningDate: '2021-03-15',
    bankName: 'Meezan Bank Ltd',
    accountNo: '01092837492019',
    earnings: {
      basic: 87000,
      hra: 29000,
      conveyance: 14500,
      medical: 14500,
      overtime: 6500
    },
    deductions: {
      incomeTax: 4250,
      providentFund: 7247,
      eobi: 350
    },
    grossPay: 151500,
    totalDeductions: 11847,
    netSalary: 139653,
    paymentMethod: 'Bank Direct Deposit',
    status: 'Paid'
  },
  {
    id: 'slp-1002',
    slipNo: 'SLIP-2026-10-0012',
    employeeId: 'emp-002',
    employeeCode: 'ARG-EMP-0012',
    employeeName: 'Muhammad Usman',
    designation: 'Head of Production & Plant Operations',
    department: 'Manufacturing',
    month: 'October',
    year: 2026,
    joiningDate: '2018-01-10',
    bankName: 'HBL',
    accountNo: '00029384910293',
    earnings: {
      basic: 192000,
      hra: 64000,
      conveyance: 32000,
      medical: 32000
    },
    deductions: {
      incomeTax: 28500,
      providentFund: 15993,
      eobi: 350
    },
    grossPay: 320000,
    totalDeductions: 44843,
    netSalary: 275157,
    paymentMethod: 'Bank Direct Deposit',
    status: 'Paid'
  },
  {
    id: 'slp-1003',
    slipNo: 'SLIP-2026-10-0008',
    employeeId: 'emp-003',
    employeeCode: 'ARG-EMP-0008',
    employeeName: 'Syed Ali Shah',
    designation: 'Senior Administration & Facility Officer',
    department: 'Admin',
    month: 'October',
    year: 2026,
    joiningDate: '2019-06-01',
    bankName: 'Bank Alfalah',
    accountNo: '00039481928491',
    earnings: {
      basic: 111000,
      hra: 37000,
      conveyance: 18500,
      medical: 18500
    },
    deductions: {
      incomeTax: 9800,
      providentFund: 9246,
      eobi: 350
    },
    grossPay: 185000,
    totalDeductions: 19396,
    netSalary: 165604,
    paymentMethod: 'Bank Direct Deposit',
    status: 'Paid'
  }
];

export const INITIAL_EXPENSES: ExpenseClaim[] = [
  {
    id: 'exp-1',
    claimNo: 'EXP-2026-049',
    employeeId: 'emp-001',
    employeeName: 'Tariq Khan',
    department: 'Manufacturing',
    date: '2026-11-12',
    category: 'Fuel & Transport',
    amount: 6800,
    description: 'Fuel reimbursement for emergency machine spare dispatch from Sheikhupura',
    hasReceipt: true,
    receiptName: 'petrol-bill-sheikhupura.pdf',
    status: 'Submitted',
    approver: 'Muhammad Usman'
  },
  {
    id: 'exp-2',
    claimNo: 'EXP-2026-044',
    employeeId: 'emp-005',
    employeeName: 'Bilal Ahmed',
    department: 'Buying',
    date: '2026-11-08',
    category: 'Client Meeting',
    amount: 14200,
    description: 'Business lunch with Raw Cotton Suppliers Delegation at Pearl Continental Lahore',
    hasReceipt: true,
    receiptName: 'pc-hotel-receipt.pdf',
    status: 'Approved',
    approver: 'Farhan Zaidi'
  }
];

export const INITIAL_APPRAISALS: EmployeeAppraisal[] = [
  {
    id: 'apr-1',
    employeeId: 'emp-001',
    employeeName: 'Tariq Khan',
    designation: 'Senior Spinning Specialist',
    department: 'Manufacturing',
    cycle: 'Annual Review 2026',
    goals: [
      { id: 'g-1', title: 'Reduce yarn breakage rate below 1.2 per thousand spindle hours', weightage: 35, progress: 92, selfRating: 4.5, managerRating: 4.5 },
      { id: 'g-2', title: 'Mentor 4 junior spinning machine technicians on Toyota RX300 looms', weightage: 25, progress: 100, selfRating: 5.0, managerRating: 4.0 },
      { id: 'g-3', title: 'Ensure 100% adherence to ISO 9001 quality logs in shift roster', weightage: 40, progress: 88, selfRating: 4.0, managerRating: 4.0 }
    ],
    competencies: {
      technical: 4.8,
      teamwork: 4.5,
      leadership: 4.0,
      problemSolving: 4.4
    },
    selfComments: 'Maintained zero major downtime throughout Q2 & Q3, achieved target yield.',
    managerComments: 'Exceptional dedication. Highly reliable during peak shift cycles. Recommended for promotion to Assistant Shift Incharge.',
    overallScore: 4.4,
    recommendedIncrement: '14.5% Merit Increment',
    status: 'Manager Review'
  }
];

export const INITIAL_JOB_OPENINGS: JobOpening[] = [
  {
    id: 'job-1',
    title: 'Textile Chemical Processing Engineer',
    department: 'Manufacturing',
    type: 'Full Time',
    experience: '3–5 Years',
    location: 'Lahore Plant',
    status: 'Active',
    applicantsCount: 14,
    description: 'Lead chemical processing, dyeing lab formulation, and recipe optimizations for export grade cotton fabrics.'
  },
  {
    id: 'job-2',
    title: 'Senior Cost & Management Accountant',
    department: 'Finance',
    type: 'Full Time',
    experience: '4–6 Years (ACMA / CA Finalist)',
    location: 'Lahore HQ',
    status: 'Active',
    applicantsCount: 9,
    description: 'Handle batch costing, inventory valuation, standard costing variance analysis, and ERP ledger reconciliation.'
  },
  {
    id: 'job-3',
    title: 'Industrial Health & Safety Officer (HSE)',
    department: 'Admin',
    type: 'Full Time',
    experience: '2–4 Years (NEBOSH Certified)',
    location: 'Lahore HQ',
    status: 'Active',
    applicantsCount: 7,
    description: 'Oversee factory compliance, fire safety drills, hazard risk assessments, and ISO 45001 auditing.'
  }
];

export const INITIAL_CANDIDATES: CandidateApplicant[] = [
  {
    id: 'cand-1',
    name: 'Engr. Haris Mansoor',
    email: 'haris.mansoor@gmail.com',
    phone: '+92 312 9401928',
    jobTitle: 'Textile Chemical Processing Engineer',
    experienceYears: 4.5,
    expectedSalary: 160000,
    stage: 'Technical Interview',
    rating: 4.5,
    appliedDate: '2026-11-04',
    notes: 'Graduated from NTU Faisalabad. Solid background in reactive dye formulation at Nishat Mills.'
  },
  {
    id: 'cand-2',
    name: 'Waqas Munir, ACMA',
    email: 'waqas.acma@gmail.com',
    phone: '+92 300 4910283',
    jobTitle: 'Senior Cost & Management Accountant',
    experienceYears: 5.0,
    expectedSalary: 190000,
    stage: 'Executive Interview',
    rating: 4.8,
    appliedDate: '2026-10-28',
    notes: 'Cleared initial technical test with 92%. Interviewed by Farhan Zaidi.'
  },
  {
    id: 'cand-3',
    name: 'Suleman Dar',
    email: 'suleman.dar@outlook.com',
    phone: '+92 321 8491029',
    jobTitle: 'Textile Chemical Processing Engineer',
    experienceYears: 3.0,
    expectedSalary: 135000,
    stage: 'Screening',
    rating: 3.5,
    appliedDate: '2026-11-12',
    notes: 'Resume under preliminary evaluation by Amina Sheikh.'
  }
];

export const INITIAL_TRAININGS: TrainingProgram[] = [
  {
    id: 'trn-1',
    title: 'Industrial Fire Safety & Emergency Evacuation (ISO 45001)',
    trainer: 'Rescue 1122 Civil Defense Team',
    department: 'Plant Operations & Admin',
    startDate: '2026-11-28',
    endDate: '2026-11-28',
    venue: 'Plant Training Hall A',
    maxParticipants: 40,
    enrolledCount: 32,
    status: 'Upcoming'
  },
  {
    id: 'trn-2',
    title: 'Advanced ERP Procurement & 3-Way Match Clearance Workshop',
    trainer: 'Internal Systems Team (Bilal Ahmed / Farhan Zaidi)',
    department: 'Buying, Finance & Stores',
    startDate: '2026-12-05',
    endDate: '2026-12-06',
    venue: 'Executive Boardroom & Virtual',
    maxParticipants: 25,
    enrolledCount: 22,
    status: 'Upcoming'
  }
];

export const INITIAL_TICKETS: HrHelpdeskTicket[] = [
  {
    id: 'tkt-1',
    ticketNo: 'HD-2026-092',
    employeeId: 'emp-001',
    employeeName: 'Tariq Khan',
    department: 'Manufacturing',
    category: 'Company Letters',
    subject: 'Request for Official Salary Letter for Bank Car Financing',
    description: 'Please issue official stamped salary letter addressed to Meezan Bank for auto loan evaluation.',
    priority: 'Medium',
    status: 'In Progress',
    createdAt: '2026-11-15 11:30 AM',
    resolutionNote: 'Draft prepared. Waiting for HR stamp and signature.'
  },
  {
    id: 'tkt-2',
    ticketNo: 'HD-2026-088',
    employeeId: 'emp-007',
    employeeName: 'Hamid Raza',
    department: 'Stock',
    category: 'Benefits & Insurance',
    subject: 'Addition of Newborn Child to Jubilee Health Insurance TPA Card',
    description: 'Submitted birth certificate for newborn daughter Ayla Raza. Please update insurance roll.',
    priority: 'Normal' as any,
    status: 'Resolved',
    createdAt: '2026-11-08 02:15 PM',
    resolutionNote: 'Child added with endorsement #JUB-2026-4910. Card will dispatch in 5 days.'
  }
];

export const PAKISTAN_TAX_SLABS: TaxSlab[] = [
  { id: 'tx-1', fromAmount: 0, toAmount: 600000, fixedTax: 0, percentage: 0, description: 'Exempted from income tax' },
  { id: 'tx-2', fromAmount: 600000, toAmount: 1200000, fixedTax: 0, percentage: 5, description: '5% of amount exceeding PKR 600,000' },
  { id: 'tx-3', fromAmount: 1200000, toAmount: 2200000, fixedTax: 30000, percentage: 15, description: 'PKR 30,000 + 15% of amount exceeding PKR 1,200,000' },
  { id: 'tx-4', fromAmount: 2200000, toAmount: 3200000, fixedTax: 180000, percentage: 25, description: 'PKR 180,000 + 25% of amount exceeding PKR 2,200,000' },
  { id: 'tx-5', fromAmount: 3200000, toAmount: 4100000, fixedTax: 430000, percentage: 30, description: 'PKR 430,000 + 30% of amount exceeding PKR 3,200,000' },
  { id: 'tx-6', fromAmount: 4100000, toAmount: null, fixedTax: 700000, percentage: 35, description: 'PKR 700,000 + 35% of amount exceeding PKR 4,100,000' }
];

export const SKILL_MATRIX_DATA: SkillMatrixItem[] = [
  { id: 'sk-1', department: 'Manufacturing', skillName: 'Airjet & Rapier Loom Troubleshooting', category: 'Technical', requiredLevel: 4.5, averageCurrentLevel: 4.2, gap: 0.3 },
  { id: 'sk-2', department: 'Manufacturing', skillName: 'Yarn Count & Tensile Strength Testing', category: 'Quality', requiredLevel: 4.0, averageCurrentLevel: 3.8, gap: 0.2 },
  { id: 'sk-3', department: 'Finance', skillName: 'ERP General Ledger Reconciliation', category: 'Operational', requiredLevel: 5.0, averageCurrentLevel: 4.7, gap: 0.3 },
  { id: 'sk-4', department: 'Buying', skillName: 'Raw Cotton International Index Pricing', category: 'Operational', requiredLevel: 4.5, averageCurrentLevel: 4.4, gap: 0.1 },
  { id: 'sk-5', department: 'Plant-wide', skillName: 'Fire Emergency & First Aid Response', category: 'Compliance', requiredLevel: 4.0, averageCurrentLevel: 3.1, gap: 0.9 }
];

// Local storage key constants
const KEY_EMPLOYEES = 'arg_erp_hr_employees';
const KEY_ATTENDANCE = 'arg_erp_hr_attendance';
const KEY_LEAVES = 'arg_erp_hr_leaves';
const KEY_SLIPS = 'arg_erp_hr_salary_slips';
const KEY_EXPENSES = 'arg_erp_hr_expenses';
const KEY_APPRAISALS = 'arg_erp_hr_appraisals';
const KEY_JOBS = 'arg_erp_hr_job_openings';
const KEY_CANDIDATES = 'arg_erp_hr_candidates';
const KEY_TRAININGS = 'arg_erp_hr_trainings';
const KEY_TICKETS = 'arg_erp_hr_tickets';
const KEY_LETTERS = 'arg_erp_hr_letters';
const KEY_POLICY = 'arg_erp_hr_policy';
const KEY_SALARY_ADVANCES = 'arg_erp_hr_salary_advances';

export const INITIAL_COMPANY_POLICY: CompanyPolicyDoc = {
  docNumber: '002',
  docCode: 'HR Policy Doc. No.: 002',
  title: 'ARG INTERNS & MENTEES – OFFICE CONDUCT & PROFESSIONAL RESPONSIBILITY POLICY',
  company: 'Al-Rahim Group of Companies (ARG)',
  issuedBy: 'HR Department, Al-Rahim Group of Companies',
  applicableTo: "All interns, mentees, trainees, mentors, and relevant supervisors engaged in ARG's internship and mentorship programmes.",
  effectiveDate: '01 July 2026',
  reviewDate: '30 June 2027',
  version: '2.0',
  status: 'Active & Approved',
  purpose: 'ARG is committed to maintaining a disciplined, respectful, and productive working environment. This policy establishes the standards of conduct, behaviour, and accountability expected of all covered individuals within ARG office premises. Its purpose is to prevent misconduct and protect the productivity, professional relationships, workplace environment, and reputation of the Group.',
  coreRules: [
    {
      id: 1,
      title: 'Discipline and Conduct',
      description: 'Maintain professional behaviour at all times. Conduct that causes unnecessary disturbance, reduces team productivity, or damages working relationships is prohibited.'
    },
    {
      id: 2,
      title: 'Gossip and Internal Conflict',
      description: 'Spreading rumours, engaging in office politics, scheming, propaganda, forming negative discussion groups, provoking disagreements, or influencing others against colleagues, mentees, mentors, or supervisors is strictly prohibited.'
    },
    {
      id: 3,
      title: 'Respect and Hierarchy',
      description: 'Treat colleagues, mentors, supervisors, and management with courtesy and respect. Observe the organisational hierarchy and follow the established reporting structure.'
    },
    {
      id: 4,
      title: 'Duties and Instructions',
      description: 'Comply with authorised instructions, assigned duties, deadlines, and mentorship guidance. Complete responsibilities within the given timeframes and maintain accountability for assigned work.'
    },
    {
      id: 5,
      title: 'Attendance',
      description: 'Observe punctuality and approved leave procedures. Manage breaks responsibly and avoid unnecessary gatherings during working hours.'
    },
    {
      id: 6,
      title: 'Working Hours',
      description: 'Official working hours are from 10:00 AM to 07:00 PM. All covered individuals are expected to observe the prescribed working schedule.'
    },
    {
      id: 7,
      title: 'Dress Code',
      description: 'Wear neat, clean, and professional attire appropriate to a corporate office environment at all times.'
    },
    {
      id: 8,
      title: 'Use of Resources',
      description: 'Use smartphones, social media, computers, the internet, and company equipment responsibly and for authorised purposes only.'
    },
    {
      id: 9,
      title: 'Appearance and Workspace',
      description: 'Maintain a professional appearance, personal hygiene, and a clean, orderly workstation. Keep noise to an appropriate level in shared spaces.'
    },
    {
      id: 10,
      title: 'Confidentiality and Company Property',
      description: 'Do not disclose company information, client data, internal discussions, or intellectual property without authorisation. All company property, documents, equipment, and access credentials must be returned upon completion or termination of the engagement.'
    },
    {
      id: 11,
      title: 'Recording, Visitors, and Representation',
      description: 'Photography, video or audio recording, visitors, and any external representation of ARG require prior approval.'
    },
    {
      id: 12,
      title: 'Complaints and Concerns',
      description: 'Raise genuine concerns or disagreements only through official HR channels, not through informal groups or public forums.'
    },
    {
      id: 13,
      title: 'Anti-Harassment & Anti-Discrimination',
      description: 'Harassment, bullying, and discrimination are strictly prohibited. Concerns may be reported confidentially to HR through the designated HR Complaint Portal, as outlined in Section 4 of this policy.'
    }
  ],
  additionalResponsibilities: {
    mentors: 'Shall maintain professional boundaries, provide appropriate supervision and guidance, monitor conduct, report concerns to HR, and refrain from favouritism, intimidation, or misuse of authority.',
    interns: 'Shall focus on assigned work, follow authorised instructions, maintain professional relationships, and observe all office rules.',
    hrManagement: 'Retain the authority to investigate reported breaches, document incidents, issue disciplinary warnings, review the continuation of any internship or mentorship, and take appropriate disciplinary action in accordance with organisational procedures.'
  },
  evaluation: 'Interns will be evaluated based on their daily task completion, assigned responsibilities, overall performance, and achievement of predefined Key Performance Indicators (KPIs). Regular performance monitoring will be conducted by their respective mentors or supervisors to assess progress, productivity, professional conduct, and fulfilment of assigned responsibilities.',
  zeroTolerance: {
    statement: 'ARG maintains a strict zero-tolerance policy towards discrimination, bullying, harassment, or any form of inappropriate conduct. All interns, mentees, mentors, employees, and other covered individuals must maintain a respectful and professional working environment.',
    prohibitions: [
      'Unwelcome verbal, physical, or visual behaviour.',
      'Bullying, intimidation, or threatening behaviour.',
      'Discrimination based on personal characteristics or background.',
      'Any conduct that creates a hostile, offensive, or uncomfortable working environment.'
    ],
    confidentialReporting: 'Any individual experiencing or witnessing such behaviour must report the concern directly and confidentially to the HR Department through the designated HR Complaint Portal. All complaints will be handled discreetly and reviewed appropriately by the HR Department.'
  },
  disciplinaryMeasures: {
    statement: "Any individual who violates this policy, engages in misconduct, disregards organisational instructions, or compromises ARG's professional working environment shall be subject to disciplinary review and appropriate action.",
    actions: [
      'Formal warnings.',
      'Suspension.',
      'Termination of internship or mentorship engagement.',
      'Withholding of internship completion certification, where applicable.'
    ],
    approvalNote: 'Such actions shall be subject to management approval and applicable organisational procedures. Serious misconduct, including harassment, breach of confidentiality, or deliberate harm to company interests, shall be addressed with corresponding severity, always following due process.'
  },
  programmeDuration: {
    mentorship: 'Eight (08) weeks',
    internship: 'Three (03) months',
    commencement: "Both programme durations shall commence from the respective participant's official date of joining."
  },
  rightOfTermination: "ARG reserves the right to terminate or discontinue the engagement of any mentee or intern before the completion of the stated programme period if the individual fails to meet the Company's expectations or violates organisational policies. This includes, but is not limited to, disciplinary breaches, non-compliance with work requirements, or any conduct prejudicial to the interests of the Group.",
  cctvSurveillance: 'For safety, security, and asset protection purposes, office premises are under continuous CCTV surveillance. Covered individuals are required to cooperate with all office security protocols and procedures.',
  contactInfo: {
    department: 'HR Department, Al-Rahim Group of Companies',
    email: 'info@alrahimgroup.com',
    complaintPortal: 'Accessible via Employee Self-Service / HR Portal',
    headOffice: '2nd floor, Amir Trade Centre, Shahrah-e-Qaideen, Block 2 P.E.C.H.S, Karachi'
  }
};

function loadOrSeed<T>(key: string, seed: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
    localStorage.setItem(key, JSON.stringify(seed));
    return seed;
  } catch {
    return seed;
  }
}

function save<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save to localStorage', e);
  }
}

// ================= CRUD API =================

export const hrService = {
  getEmployees: (): Employee[] => loadOrSeed(KEY_EMPLOYEES, INITIAL_EMPLOYEES),
  saveEmployee: (emp: Employee): Employee[] => {
    const list = hrService.getEmployees();
    const idx = list.findIndex(e => e.id === emp.id);
    let updated: Employee[];
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = emp;
    } else {
      updated = [emp, ...list];
    }
    save(KEY_EMPLOYEES, updated);
    return updated;
  },

  getAttendance: (): AttendanceRecord[] => loadOrSeed(KEY_ATTENDANCE, INITIAL_ATTENDANCE),
  getUserProfileOverrides: (): Record<string, Partial<Employee> & { avatarUrl?: string }> => {
    try {
      const raw = localStorage.getItem('arg_hr_user_profiles_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },
  getUserProfileOverride: (key: string): (Partial<Employee> & { avatarUrl?: string }) => {
    const all = hrService.getUserProfileOverrides();
    return all[key] || all['default'] || {};
  },
  saveUserProfileOverride: (key: string, patch: Partial<Employee> & { avatarUrl?: string }): void => {
    try {
      const all = hrService.getUserProfileOverrides();
      all[key] = { ...(all[key] || {}), ...patch };
      all['default'] = { ...(all['default'] || {}), ...patch };
      localStorage.setItem('arg_hr_user_profiles_v1', JSON.stringify(all));
      window.dispatchEvent(new CustomEvent('arg-profile-updated', { detail: { key, profile: all[key] } }));
    } catch (e) {
      console.error('Failed to save user profile override', e);
    }
  },
  getPunchOverrides: (): Record<string, Partial<AttendanceRecord>> => {
    try {
      const raw = localStorage.getItem('arg_hr_punch_overrides_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },
  setPunchOverride: (employeeId: string, dateStr: string, patch: Partial<AttendanceRecord>): void => {
    try {
      const all = hrService.getPunchOverrides();
      const key = `${employeeId}_${dateStr}`;
      const merged = { ...(all[key] || {}), ...patch, employeeId, date: dateStr };
      all[key] = merged;
      all[`latest_${dateStr}`] = merged;
      localStorage.setItem('arg_hr_punch_overrides_v1', JSON.stringify(all));
      window.dispatchEvent(new CustomEvent('arg-attendance-updated', { detail: merged }));
    } catch (e) {
      console.error('Failed to save punch override', e);
    }
  },
  applyPunchOverrides: (records: AttendanceRecord[], employeeId: string, employeeName?: string, department?: string): AttendanceRecord[] => {
    const overrides = hrService.getPunchOverrides();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    const key = `${employeeId}_${today}`;
    const patch = overrides[key] || overrides[`latest_${today}`];
    if (!patch) return records;

    let matched = false;
    const updated = records.map(r => {
      const isSameUser =
        r.employeeId === employeeId ||
        r.employeeId === patch.employeeId ||
        (employeeName && r.employeeName.toLowerCase().includes(employeeName.toLowerCase())) ||
        (patch.employeeName && r.employeeName.toLowerCase() === patch.employeeName.toLowerCase());
      if (r.date === today && isSameUser) {
        matched = true;
        return {
          ...r,
          ...patch,
          employeeId: r.employeeId || employeeId
        };
      }
      return r;
    });

    if (!matched && patch.checkIn) {
      const newRec: AttendanceRecord = {
        id: patch.id || `att-${Date.now()}`,
        employeeId,
        employeeCode: patch.employeeCode || `ARG-EMP-${String(employeeId).padStart(4, '0')}`,
        employeeName: patch.employeeName || employeeName || 'Staff Member',
        department: patch.department || department || 'General',
        date: today,
        shift: patch.shift || '09:00 AM - 06:00 PM',
        checkIn: patch.checkIn,
        checkOut: patch.checkOut || '--:--',
        workingHours: patch.workingHours ?? 0,
        lateMinutes: patch.lateMinutes ?? 0,
        overtimeHours: 0,
        status: patch.status || 'Present',
        location: patch.location || 'Lahore HQ Web Portal',
        ipAddress: '192.168.1.104'
      };
      return [newRec, ...updated];
    }

    return updated;
  },
  punchIn: (employeeId: string, locationStr: string = 'Web Check-In'): AttendanceRecord => {
    const records = hrService.getAttendance();
    const emp = hrService.getEmployees().find(e => e.id === employeeId);
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const newRecord: AttendanceRecord = {
      id: 'att-' + Date.now(),
      employeeId,
      employeeCode: emp?.code || 'ARG-EMP-9999',
      employeeName: emp?.name || 'Staff User',
      department: emp?.department || 'Operations',
      date: today,
      shift: 'General Day (09:00 - 18:00)',
      checkIn: nowTime,
      checkOut: '--:--',
      workingHours: 0,
      lateMinutes: 0,
      overtimeHours: 0,
      status: 'Present',
      location: locationStr,
      ipAddress: '192.168.1.104'
    };

    const updated = [newRecord, ...records];
    save(KEY_ATTENDANCE, updated);
    return newRecord;
  },
  punchOut: (employeeId: string): void => {
    const records = hrService.getAttendance();
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const match = records.find(r => r.employeeId === employeeId && r.date === today);
    if (match) {
      match.checkOut = nowTime;
      match.workingHours = 8.5;
      save(KEY_ATTENDANCE, [...records]);
    }
  },

  getLeaves: (): LeaveRecord[] => loadOrSeed(KEY_LEAVES, INITIAL_LEAVES),
  applyLeave: (leave: Omit<LeaveRecord, 'id' | 'appliedOn' | 'status'>): LeaveRecord => {
    const leaves = hrService.getLeaves();
    const newLeave: LeaveRecord = {
      ...leave,
      id: 'lv-' + Date.now(),
      appliedOn: new Date().toISOString().split('T')[0],
      status: 'Pending Approval'
    };
    const updated = [newLeave, ...leaves];
    save(KEY_LEAVES, updated);
    return newLeave;
  },
  updateLeaveStatus: (leaveId: string, status: 'Approved' | 'Rejected', approverName: string, reason?: string): LeaveRecord[] => {
    const leaves = hrService.getLeaves();
    const match = leaves.find(l => l.id === leaveId);
    if (match) {
      match.status = status;
      match.approvedBy = approverName;
      if (reason) match.rejectionReason = reason;
      save(KEY_LEAVES, [...leaves]);
    }
    return leaves;
  },

  getSalarySlips: (): SalarySlip[] => loadOrSeed(KEY_SLIPS, INITIAL_SALARY_SLIPS),
  getLeaveBalance: (employeeId: string): LeaveBalance => {
    const leaves = hrService.getLeaves().filter(l => l.employeeId === employeeId && l.status === 'Approved');
    const total = { annual: 30, casual: 10, sick: 10, maternity: 0 };
    const used = { annual: 0, casual: 0, sick: 0, maternity: 0 };
    leaves.forEach(l => {
      const days = l.totalDays;
      switch (l.leaveType) {
        case 'Annual Leave':
          used.annual += days;
          break;
        case 'Casual Leave':
          used.casual += days;
          break;
        case 'Sick Leave':
          used.sick += days;
          break;
        case 'Maternity Leave':
          used.maternity += days;
          break;
        default:
          break;
      }
    });
    const pending = {
      annual: total.annual - used.annual,
      casual: total.casual - used.casual,
      sick: total.sick - used.sick,
      maternity: total.maternity - used.maternity,
    };
    return {
      annual: { total: total.annual, used: used.annual, pending: pending.annual },
      casual: { total: total.casual, used: used.casual, pending: pending.casual },
      sick: { total: total.sick, used: used.sick, pending: pending.sick },
      maternity: { total: total.maternity, used: used.maternity, pending: pending.maternity },
      total,
      used,
      pending
    } as any;
  },
  getNextSalaryPayDate: (employeeId: string): string => {
    const slips = hrService.getSalarySlips().filter(s => s.employeeId === employeeId);
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const today = new Date();
    const latestSlip = slips.reduce<SalarySlip | undefined>((latest, slip) => {
      const slipMonth = monthNames.indexOf(slip.month);
      const latestMonth = latest ? monthNames.indexOf(latest.month) : -1;
      return !latest || slip.year > latest.year || (slip.year === latest.year && slipMonth > latestMonth) ? slip : latest;
    }, undefined);
    const payrollMonth = latestSlip && (latestSlip.year > today.getFullYear() || (latestSlip.year === today.getFullYear() && monthNames.indexOf(latestSlip.month) > today.getMonth()))
      ? new Date(latestSlip.year, monthNames.indexOf(latestSlip.month), 1)
      : today;
    const nextPayDate = new Date(payrollMonth.getFullYear(), payrollMonth.getMonth() + 1, 1);
    return `1 ${monthNames[nextPayDate.getMonth()]} ${nextPayDate.getFullYear()}`;
  },
  generateMonthlyPayroll: (month: string, year: number): SalarySlip[] => {
    const existing = hrService.getSalarySlips();
    const employees = hrService.getEmployees().filter(e => e.status === 'Active');
    const newSlips: SalarySlip[] = employees.map(emp => {
      const basic = Math.round(emp.baseSalary * 0.6);
      const hra = Math.round(emp.baseSalary * 0.2);
      const conveyance = Math.round(emp.baseSalary * 0.1);
      const medical = Math.round(emp.baseSalary * 0.1);
      const gross = basic + hra + conveyance + medical;

      // Annualized tax estimation
      const annual = gross * 12;
      let annualTax = 0;
      if (annual > 3200000) annualTax = 430000 + (annual - 3200000) * 0.25;
      else if (annual > 2200000) annualTax = 180000 + (annual - 2200000) * 0.25;
      else if (annual > 1200000) annualTax = 30000 + (annual - 1200000) * 0.15;
      else if (annual > 600000) annualTax = (annual - 600000) * 0.05;

      const monthlyTax = Math.round(annualTax / 12);
      const pf = Math.round(basic * 0.0833);
      const eobi = 350;
      const totalDeductions = monthlyTax + pf + eobi;
      const net = gross - totalDeductions;

      return {
        id: `slp-${emp.id}-${month.toLowerCase()}-${year}`,
        slipNo: `SLIP-${year}-${month.toUpperCase().slice(0, 3)}-${emp.code.replace('ARG-EMP-', '')}`,
        employeeId: emp.id,
        employeeCode: emp.code,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        month,
        year,
        joiningDate: emp.joiningDate,
        bankName: emp.bankName,
        accountNo: emp.iban.slice(-10),
        earnings: { basic, hra, conveyance, medical },
        deductions: { incomeTax: monthlyTax, providentFund: pf, eobi },
        grossPay: gross,
        totalDeductions,
        netSalary: net,
        paymentMethod: 'Bank Direct Deposit',
        status: 'Generated'
      };
    });

    const combined = [...newSlips, ...existing.filter(s => !(s.month === month && s.year === year))];
    save(KEY_SLIPS, combined);
    return combined;
  },

  getExpenses: (): ExpenseClaim[] => loadOrSeed(KEY_EXPENSES, INITIAL_EXPENSES),
  submitExpense: (expense: Omit<ExpenseClaim, 'id' | 'claimNo' | 'status'>): ExpenseClaim => {
    const list = hrService.getExpenses();
    const newExp: ExpenseClaim = {
      ...expense,
      id: 'exp-' + Date.now(),
      claimNo: 'EXP-2026-' + String(list.length + 50).padStart(3, '0'),
      status: 'Submitted'
    };
    const updated = [newExp, ...list];
    save(KEY_EXPENSES, updated);
    return newExp;
  },
  updateExpenseStatus: (id: string, status: ExpenseClaim['status']): ExpenseClaim[] => {
    const list = hrService.getExpenses();
    const item = list.find(e => e.id === id);
    if (item) {
      item.status = status;
      save(KEY_EXPENSES, [...list]);
    }
    return list;
  },

  getAppraisals: (): EmployeeAppraisal[] => loadOrSeed(KEY_APPRAISALS, INITIAL_APPRAISALS),
  saveAppraisal: (appraisal: EmployeeAppraisal): EmployeeAppraisal[] => {
    const list = hrService.getAppraisals();
    const idx = list.findIndex(a => a.id === appraisal.id);
    let updated: EmployeeAppraisal[];
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = appraisal;
    } else {
      updated = [appraisal, ...list];
    }
    save(KEY_APPRAISALS, updated);
    return updated;
  },

  getJobOpenings: (): JobOpening[] => loadOrSeed(KEY_JOBS, INITIAL_JOB_OPENINGS),
  getCandidates: (): CandidateApplicant[] => loadOrSeed(KEY_CANDIDATES, INITIAL_CANDIDATES),
  advanceCandidateStage: (candidateId: string, nextStage: CandidateApplicant['stage']): CandidateApplicant[] => {
    const list = hrService.getCandidates();
    const cand = list.find(c => c.id === candidateId);
    if (cand) {
      cand.stage = nextStage;
      save(KEY_CANDIDATES, [...list]);
    }
    return list;
  },

  getTrainings: (): TrainingProgram[] => loadOrSeed(KEY_TRAININGS, INITIAL_TRAININGS),
  getTickets: (): HrHelpdeskTicket[] => loadOrSeed(KEY_TICKETS, INITIAL_TICKETS),
  submitTicket: (tkt: Omit<HrHelpdeskTicket, 'id' | 'ticketNo' | 'createdAt' | 'status'>): HrHelpdeskTicket => {
    const list = hrService.getTickets();
    const now = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const newTkt: HrHelpdeskTicket = {
      ...tkt,
      id: 'tkt-' + Date.now(),
      ticketNo: 'HD-2026-' + String(list.length + 101).padStart(3, '0'),
      createdAt: now,
      status: 'Open'
    };
    const updated = [newTkt, ...list];
    save(KEY_TICKETS, updated);
    return newTkt;
  },

  getLetters: (): CompanyLetter[] => loadOrSeed(KEY_LETTERS, []),
  saveLetter: (letter: CompanyLetter): CompanyLetter[] => {
    const list = hrService.getLetters();
    const updated = [letter, ...list.filter(l => l.id !== letter.id && l.letterRef !== letter.letterRef)];
    save(KEY_LETTERS, updated);
    return updated;
  },

  getCompanyPolicy: (): CompanyPolicyDoc => loadOrSeed(KEY_POLICY, INITIAL_COMPANY_POLICY),
  saveCompanyPolicy: (policy: CompanyPolicyDoc): CompanyPolicyDoc => {
    save(KEY_POLICY, policy);
    return policy;
  },

  getSalaryAdvances: (): any[] => loadOrSeed(KEY_SALARY_ADVANCES, []),
  saveSalaryAdvance: (adv: any): any[] => {
    const list = hrService.getSalaryAdvances();
    const newId = adv.id || (list.length > 0 ? Math.max(...list.map((a: any) => Number(a.id) || 0)) + 1 : 1);
    const newAdv = {
      id: newId,
      advance_no: adv.advance_no || `ADV-${String(newId).padStart(4, '0')}`,
      employee_id: adv.employee_id || 1,
      employee_name: adv.employee_name || 'Tariq Khan',
      department: adv.department || 'Manufacturing',
      amount: Number(adv.amount) || 50000,
      purpose: adv.purpose || 'Emergency Advance',
      repayment_months: Number(adv.repayment_months) || 5,
      monthly_deduction: Number(adv.monthly_deduction) || Math.round((Number(adv.amount) || 50000) / (Number(adv.repayment_months) || 5)),
      remaining_balance: Number(adv.remaining_balance) || (Number(adv.amount) || 50000),
      status: adv.status || 'Pending Approval',
      requested_at: adv.requested_at || new Date().toISOString(),
      approved_by: adv.approved_by || null,
    };
    const updated = [newAdv, ...list.filter((a: any) => a.id !== newAdv.id)];
    save(KEY_SALARY_ADVANCES, updated);
    return updated;
  },
  updateSalaryAdvanceStatus: (id: number, status: string, approvedBy?: string): any[] => {
    const list = hrService.getSalaryAdvances();
    const updated = list.map((a: any) => {
      if (Number(a.id) === Number(id)) {
        return {
          ...a,
          status,
          approved_by: approvedBy || (status === 'Approved' ? 'HR Officer' : a.approved_by)
        };
      }
      return a;
    });
    save(KEY_SALARY_ADVANCES, updated);
    return updated;
  }
};
