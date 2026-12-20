import { ROLES, ADMIN_ROLES, APPROVER_ROLES, DEPARTMENT_ROLES } from '../data/constants';

const REQUEST_SUBMITTER_ROLES = Object.values(ROLES).filter((r) => r !== ROLES.SUPER_ADMIN);

export const ROUTE_PERMISSIONS = {
  '/overview': Object.values(ROLES),
  '/my-requests': REQUEST_SUBMITTER_ROLES,
  '/create-request': REQUEST_SUBMITTER_ROLES,
  '/workflows': [
    ROLES.SUPER_ADMIN,
    ROLES.COMPANY_ADMIN,
    ROLES.MANAGER,
    ROLES.HR,
    ROLES.IT,
    ROLES.PROCUREMENT,
    ROLES.FINANCE,
    ROLES.OPERATIONS,
    ROLES.MANAGEMENT,
  ],
  '/approvals': APPROVER_ROLES,
  '/department-tasks': [...DEPARTMENT_ROLES, ROLES.MANAGER, ...ADMIN_ROLES],
  '/audit-logs': [
    ROLES.SUPER_ADMIN,
    ROLES.COMPANY_ADMIN,
    ROLES.FINANCE,
    ROLES.MANAGEMENT,
    ROLES.HR,
    ROLES.IT,
    ROLES.PROCUREMENT,
    ROLES.OPERATIONS,
  ],
  '/analytics': [
    ROLES.SUPER_ADMIN,
    ROLES.COMPANY_ADMIN,
    ROLES.MANAGEMENT,
    ROLES.FINANCE,
    ROLES.OPERATIONS,
    ROLES.MANAGER,
  ],
  '/policies': [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN, ROLES.MANAGEMENT, ROLES.FINANCE],
  '/employees': [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN, ROLES.HR],
  '/departments': [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN, ROLES.MANAGEMENT],
  '/notifications': Object.values(ROLES),
  '/settings': Object.values(ROLES),
};

export function hasRouteAccess(role, path) {
  if (!role) return false;
  if (path.startsWith('/requests/')) return true;
  const allowed = ROUTE_PERMISSIONS[path];
  if (!allowed) return true;
  return allowed.includes(role);
}

export function isAdminRole(role) {
  return ADMIN_ROLES.includes(role);
}

export function canManagePolicies(role) {
  return [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN].includes(role);
}

export function canManageDirectory(role) {
  return [ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN].includes(role);
}
