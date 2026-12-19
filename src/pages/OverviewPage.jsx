import React from 'react';
import { useApp } from '../contexts/AppContext';
import { ROLES } from '../data/constants';
import AdminDashboard from './dashboards/AdminDashboard';
import EmployeeDashboard from './dashboards/EmployeeDashboard';
import DepartmentDashboard from './dashboards/DepartmentDashboard';

export default function OverviewPage() {
  const { currentUser } = useApp();

  if (!currentUser) return null;

  if ([ROLES.SUPER_ADMIN, ROLES.COMPANY_ADMIN].includes(currentUser.role)) {
    return <AdminDashboard />;
  }

  if (currentUser.role === ROLES.EMPLOYEE) {
    return <EmployeeDashboard />;
  }

  return <DepartmentDashboard />;
}
