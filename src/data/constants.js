export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  COMPANY_ADMIN: 'company_admin',
  EMPLOYEE: 'employee',
  MANAGER: 'reporting_manager',
  HR: 'hr',
  IT: 'it',
  PROCUREMENT: 'procurement',
  FINANCE: 'finance',
  OPERATIONS: 'operations',
  MANAGEMENT: 'management',
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.COMPANY_ADMIN]: 'Company Admin',
  [ROLES.EMPLOYEE]: 'Employee',
  [ROLES.MANAGER]: 'Reporting Manager',
  [ROLES.HR]: 'HR Department',
  [ROLES.IT]: 'IT Department',
  [ROLES.PROCUREMENT]: 'Procurement Department',
  [ROLES.FINANCE]: 'Finance Department',
  [ROLES.OPERATIONS]: 'Operations Department',
  [ROLES.MANAGEMENT]: 'Management / Senior Approver',
};

export const ROLE_TO_DEPARTMENT = {
  [ROLES.HR]: 'HR',
  [ROLES.IT]: 'IT',
  [ROLES.PROCUREMENT]: 'Procurement',
  [ROLES.FINANCE]: 'Finance',
  [ROLES.OPERATIONS]: 'Operations',
  [ROLES.MANAGEMENT]: 'Management',
};

export const REQUEST_CATEGORIES = [
  'Purchase Request',
  'IT Support',
  'Software Access',
  'Leave Request',
  'Travel Request',
  'Expense Request',
  'Office Equipment',
  'HR Request',
  'General Request',
];

export const PRIORITY_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

export const APPROVED_VENDORS = [
  'TechNova Systems',
  'Sahyadri Office Supplies',
  'Karnataka Furniture Works',
  'CloudDesk Software',
  'Greenleaf Stationers',
  'QuickFix Electricals',
  'BlueRiver Logistics',
  'DataSafe Analytics',
  'Apex IT Traders (Blacklisted)',
  'Shree Ganesh Traders (Pending Onboarding)',
];

export const DEMO_ACCOUNTS = [
  { role: ROLES.SUPER_ADMIN, label: 'Super Admin (Ananya)', email: 'superadmin@flowpilot.demo', dept: 'Management' },
  { role: ROLES.COMPANY_ADMIN, label: 'Company Admin (Anita)', email: 'admin@flowpilot.demo', dept: 'Admin' },
  { role: ROLES.EMPLOYEE, label: 'Employee (Rohan)', email: 'employee@flowpilot.demo', dept: 'Engineering' },
  { role: ROLES.EMPLOYEE, label: 'Employee (Rahul Sharma)', email: 'rahul.sharma@nexora.tech', dept: 'Engineering' },
  { role: ROLES.MANAGER, label: 'Manager (Shweta)', email: 'manager@flowpilot.demo', dept: 'Engineering' },
  { role: ROLES.HR, label: 'HR (Farhan)', email: 'hr@flowpilot.demo', dept: 'HR' },
  { role: ROLES.IT, label: 'IT (Vikram)', email: 'it@flowpilot.demo', dept: 'IT' },
  { role: ROLES.PROCUREMENT, label: 'Procurement (Manjunath)', email: 'procurement@flowpilot.demo', dept: 'Procurement' },
  { role: ROLES.FINANCE, label: 'Finance (Lakshmi)', email: 'finance@flowpilot.demo', dept: 'Finance' },
  { role: ROLES.OPERATIONS, label: 'Operations (Suresh)', email: 'operations@flowpilot.demo', dept: 'Operations' },
  { role: ROLES.MANAGEMENT, label: 'Management (Arjun)', email: 'management@flowpilot.demo', dept: 'Management' },
];

export const DEMO_PASSWORD = 'Demo@123';

export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN];
export const APPROVER_ROLES = [
  ROLES.MANAGER,
  ROLES.HR,
  ROLES.IT,
  ROLES.PROCUREMENT,
  ROLES.FINANCE,
  ROLES.OPERATIONS,
  ROLES.MANAGEMENT,
  ROLES.SUPER_ADMIN,
  ROLES.COMPANY_ADMIN,
];
export const DEPARTMENT_ROLES = [
  ROLES.HR,
  ROLES.IT,
  ROLES.PROCUREMENT,
  ROLES.FINANCE,
  ROLES.OPERATIONS,
  ROLES.MANAGEMENT,
];

export const UI_PREFS_KEY = 'flowpilot_ui_prefs_v1';
