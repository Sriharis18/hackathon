import React, { useMemo, useState } from 'react';
import { Users, UserPlus, Edit2, Power, Search } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ROLES, ROLE_LABELS } from '../data/constants';
import { canManageDirectory } from '../utilities/permissions';
import { getInitials } from '../utilities/formatters';
import Modal from '../components/common/Modal';

export default function EmployeesPage() {
  const { users, departments, currentUser, addEmployee, updateEmployee, toggleEmployeeActive } = useApp();
  const canEdit = canManageDirectory(currentUser?.role);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: ROLES.EMPLOYEE,
    department: 'IT',
    title: '',
    managerId: 'USR-004',
    location: 'Bengaluru HQ',
  });

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (deptFilter !== 'All' && u.department !== deptFilter) return false;
      const q = search.trim().toLowerCase();
      if (q) {
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.title.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, search, deptFilter]);

  const managers = users.filter((u) =>
    [ROLES.MANAGER, ROLES.HR, ROLES.IT, ROLES.FINANCE, ROLES.PROCUREMENT, ROLES.OPERATIONS, ROLES.MANAGEMENT].includes(u.role)
  );

  const openAdd = () => {
    setEditingUser(null);
    setForm({
      name: '',
      email: '',
      role: ROLES.EMPLOYEE,
      department: 'IT',
      title: '',
      managerId: 'USR-004',
      location: 'Bengaluru HQ',
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setForm({
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      title: u.title,
      managerId: u.managerId || '',
      location: u.location || 'Bengaluru HQ',
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editingUser) {
      updateEmployee(editingUser.id, form);
    } else {
      addEmployee(form);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Meridian Components Directory
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#174D3B]" />
            Employees & Reporting Hierarchy ({users.length})
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Manage roles, department assignments, reporting managers, and account status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777E78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, title..."
              className="pl-8 pr-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.name}>{d.name}</option>
            ))}
          </select>
          {canEdit && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#E9E5D9] rounded-2xl shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F6F0] border-b border-[#E9E5D9] text-[11px] font-bold uppercase tracking-wider text-[#777E78]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Reporting Manager</th>
                <th className="py-3 px-4">Location</th>
                <th className="py-3 px-4">Status</th>
                {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EFE7] text-xs">
              {filteredUsers.map((u) => {
                const mgr = users.find((m) => m.id === u.managerId);
                return (
                  <tr key={u.id} className="hover:bg-[#F7F6F0]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#E9F4ED] text-[#174D3B] font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(u.name)}
                        </div>
                        <div>
                          <p className="font-bold text-[#252B27]">{u.name}</p>
                          <p className="text-[11px] text-[#777E78]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-[#F0EFE7] text-[#252B27] font-semibold">
                        {ROLE_LABELS[u.role]}
                      </span>
                      <p className="text-[11px] text-[#777E78] mt-0.5">{u.title}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#174D3B]">{u.department}</td>
                    <td className="py-3 px-4 text-[#252B27]">{mgr ? mgr.name : 'Executive / None'}</td>
                    <td className="py-3 px-4 text-[#777E78]">{u.location}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          u.active ? 'bg-[#E9F4ED] text-[#174D3B]' : 'bg-[#E58B83]/25 text-[#8E2A23]'
                        }`}
                      >
                        {u.active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="p-1.5 rounded-lg bg-[#F0EFE7] hover:bg-[#E9F4ED] text-[#174D3B]"
                          title="Edit Employee"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => toggleEmployeeActive(u.id)}
                          className="p-1.5 rounded-lg bg-[#F0EFE7] hover:bg-[#E89A55]/25 text-[#252B27]"
                          title={u.active ? 'Deactivate' : 'Activate'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit ${editingUser.name}` : 'Add New Employee'}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Work Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">System Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              >
                {Object.entries(ROLE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Department</label>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Job Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Reporting Manager</label>
              <select
                value={form.managerId}
                onChange={(e) => setForm({ ...form, managerId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              >
                <option value="">None (Executive)</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.department})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#174D3B] text-white font-semibold">
              {editingUser ? 'Save Employee' : 'Add Employee'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
