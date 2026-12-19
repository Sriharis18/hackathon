import React, { useState } from 'react';
import { Building2, Edit2, Users, Clock, Wallet } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { canManageDirectory } from '../utilities/permissions';
import { formatCurrency } from '../utilities/formatters';
import Modal from '../components/common/Modal';

export default function DepartmentsPage() {
  const { departments, users, tasks, currentUser, updateDepartment } = useApp();
  const canEdit = canManageDirectory(currentUser?.role);

  const [editingDept, setEditingDept] = useState(null);
  const [form, setForm] = useState({ headId: '', backupHeadId: '', slaHours: 24, budgetLimit: 200000 });

  const openEdit = (dept) => {
    setEditingDept(dept);
    setForm({
      headId: dept.headId || '',
      backupHeadId: dept.backupHeadId || '',
      slaHours: dept.slaHours || 24,
      budgetLimit: dept.budgetLimit || 200000,
    });
  };

  const handleSave = (e) => {
    e.preventDefault();
    updateDepartment(editingDept.id, {
      headId: form.headId,
      backupHeadId: form.backupHeadId,
      slaHours: Number(form.slaHours),
      budgetLimit: Number(form.budgetLimit),
    });
    setEditingDept(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
          Organisational Structure
        </span>
        <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[#174D3B]" />
          Department Management ({departments.length} Units)
        </h2>
        <p className="text-xs text-[#777E78] mt-0.5">
          Assign department heads, configure departmental SLA targets, and monitor live workload.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {departments.map((dept) => {
          const head = users.find((u) => u.id === dept.headId);
          const memberCount = users.filter((u) => u.department === dept.name && u.active).length;
          const activeTasks = tasks.filter(
            (t) => t.department === dept.name && ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'].includes(t.status)
          ).length;

          return (
            <div key={dept.id} className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-[#22966B]">{dept.id}</span>
                    <h3 className="text-lg font-bold text-[#252B27]">{dept.name}</h3>
                    <p className="text-xs font-medium text-[#777E78]">{dept.fullName}</p>
                  </div>
                  {canEdit && (
                    <button
                      onClick={() => openEdit(dept)}
                      className="p-2 rounded-xl bg-[#F7F6F0] hover:bg-[#E9F4ED] text-[#174D3B]"
                      title="Edit Department Head & SLA"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#777E78]">{dept.description}</p>

                <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs space-y-1">
                  <div>
                    <span className="text-[10px] uppercase text-[#777E78] font-semibold block">Department Head</span>
                    <span className="font-bold text-[#174D3B]">
                      {head ? `${head.name} (${head.title})` : 'Unassigned'}
                      {dept.headIsOoo && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#E89A55]/25 text-[#9A4815] text-[10px]">OOO</span>
                      )}
                    </span>
                  </div>
                  {dept.backupHeadName && (
                    <div className="text-[11px] text-[#777E78]">
                      Backup Delegate: <strong className="text-[#252B27]">{dept.backupHeadName}</strong>
                    </div>
                  )}
                </div>

                {dept.allocatedBudget > 0 && (
                  <div className="p-3 rounded-xl bg-white border border-[#E9E5D9] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold text-[#777E78]">Q4 Budget Remaining (P-04)</span>
                      <span
                        className={`font-bold ${
                          dept.remainingBudget <= 100000 ? 'text-[#9A4815]' : 'text-[#174D3B]'
                        }`}
                      >
                        {formatCurrency(dept.remainingBudget)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#F0EFE7] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          dept.remainingBudget <= 100000 ? 'bg-[#E89A55]' : 'bg-[#22966B]'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.round((dept.spentBudget / Math.max(1, dept.allocatedBudget)) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-[#777E78]">
                      <span>Spent: {formatCurrency(dept.spentBudget)}</span>
                      <span>Allocated: {formatCurrency(dept.allocatedBudget)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#F0EFE7] text-xs">
                <div className="flex items-center gap-1.5 text-[#252B27]">
                  <Users className="w-3.5 h-3.5 text-[#22966B]" />
                  <span><strong>{memberCount}</strong> staff</span>
                </div>
                <div className="flex items-center gap-1.5 text-[#252B27]">
                  <Clock className="w-3.5 h-3.5 text-[#E89A55]" />
                  <span>SLA <strong>{dept.slaHours}h</strong></span>
                </div>
                <div className="flex items-center gap-1.5 text-[#252B27]">
                  <Wallet className="w-3.5 h-3.5 text-[#174D3B]" />
                  <span className="truncate">{formatCurrency(dept.budgetLimit)}</span>
                </div>
              </div>

              <div className="text-[11px] font-semibold text-[#174D3B] bg-[#E9F4ED] px-3 py-1.5 rounded-lg flex items-center justify-between">
                <span>Active Queue Tasks</span>
                <span>{activeTasks}</span>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        isOpen={Boolean(editingDept)}
        onClose={() => setEditingDept(null)}
        title={editingDept ? `Configure ${editingDept.name} Department` : ''}
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Assign Department Head</label>
            <select
              value={form.headId}
              onChange={(e) => setForm({ ...form, headId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
            >
              {users.filter((u) => u.active).map((u) => (
                <option key={u.id} value={u.id}>{u.name} — {u.department}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Backup Delegate Head (24h Auto-Reassign / OOO)</label>
            <select
              value={form.backupHeadId}
              onChange={(e) => setForm({ ...form, backupHeadId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
            >
              <option value="">None</option>
              {users.filter((u) => u.active).map((u) => (
                <option key={u.id} value={u.id}>{u.name} — {u.department}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">SLA Target (Hours)</label>
              <input
                type="number"
                min="1"
                value={form.slaHours}
                onChange={(e) => setForm({ ...form, slaHours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Department Budget Cap (₹)</label>
              <input
                type="number"
                min="0"
                value={form.budgetLimit}
                onChange={(e) => setForm({ ...form, budgetLimit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingDept(null)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#174D3B] text-white font-semibold">
              Save Department
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
