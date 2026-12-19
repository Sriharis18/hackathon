import React, { useState } from 'react';
import { ShieldCheck, Plus, Edit2, Power, CheckCircle2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { canManagePolicies } from '../utilities/permissions';
import { formatCurrency } from '../utilities/formatters';
import { APPROVED_VENDORS, REQUEST_CATEGORIES } from '../data/constants';
import Modal from '../components/common/Modal';

const RULE_TYPES = [
  { value: 'approval_threshold', label: 'Approval Threshold' },
  { value: 'budget_limit', label: 'Finance Budget Limit' },
  { value: 'executive_threshold', label: 'Executive Authorisation' },
  { value: 'vendor_control', label: 'Authorised Vendor Control' },
  { value: 'technical_check', label: 'IT / Security Check' },
  { value: 'sla_escalation', label: 'SLA Escalation Deadline' },
];

export default function PoliciesPage() {
  const { policies, vendors, currentUser, createPolicy, updatePolicy, togglePolicyStatus } = useApp();
  const canEdit = canManagePolicies(currentUser?.role);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [form, setForm] = useState({
    name: '',
    ruleType: 'budget_limit',
    thresholdAmount: 10000,
    requiredDepartment: 'Finance',
    reminder1Hours: 4,
    reminder2Hours: 12,
    autoReassignHours: 24,
    escalationHours: 48,
    categoryScope: ['Purchase Request'],
    approvedVendors: APPROVED_VENDORS,
    description: '',
    explanation: '',
  });

  const openCreate = () => {
    setEditingPolicy(null);
    setForm({
      name: '',
      ruleType: 'budget_limit',
      thresholdAmount: 15000,
      requiredDepartment: 'Finance',
      reminder1Hours: 4,
      reminder2Hours: 12,
      autoReassignHours: 24,
      escalationHours: 48,
      categoryScope: ['Purchase Request', 'Expense Request'],
      approvedVendors: APPROVED_VENDORS,
      description: '',
      explanation: '',
    });
    setModalOpen(true);
  };

  const openEdit = (policy) => {
    setEditingPolicy(policy);
    setForm({
      name: policy.name,
      ruleType: policy.ruleType,
      thresholdAmount: policy.thresholdAmount,
      requiredDepartment: policy.requiredDepartment,
      escalationHours: policy.escalationHours,
      categoryScope: policy.categoryScope || ['All'],
      approvedVendors: policy.approvedVendors || [],
      description: policy.description,
      explanation: policy.explanation,
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      thresholdAmount: Number(form.thresholdAmount || 0),
      escalationHours: Number(form.escalationHours || 24),
    };
    if (editingPolicy) {
      updatePolicy(editingPolicy.id, payload);
    } else {
      createPolicy(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Data-Driven Governance Engine
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#174D3B]" />
            Policy Management Centre ({policies.filter((p) => p.active).length} Active)
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Every workflow route and AI validation decision is dynamically driven by these active policies.
          </p>
        </div>

        {canEdit && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create Policy
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {policies.map((pol) => (
          <div
            key={pol.id}
            className={`bg-white border rounded-2xl p-5 shadow-card flex flex-col justify-between gap-4 transition-all ${
              pol.active ? 'border-[#E9E5D9]' : 'border-[#E9E5D9] opacity-65'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#174D3B] bg-[#E9F4ED] px-2 py-0.5 rounded-md">
                      {pol.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        pol.active ? 'bg-[#22966B]/15 text-[#174D3B]' : 'bg-[#F0EFE7] text-[#777E78]'
                      }`}
                    >
                      {pol.active ? 'Active Rule' : 'Inactive'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#252B27] mt-1.5">{pol.name}</h3>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEdit(pol)}
                      className="p-2 rounded-xl bg-[#F7F6F0] hover:bg-[#E9F4ED] text-[#174D3B]"
                      title="Edit Policy"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => togglePolicyStatus(pol.id)}
                      className={`p-2 rounded-xl ${
                        pol.active
                          ? 'bg-[#E9F4ED] text-[#174D3B] hover:bg-[#E58B83]/25 hover:text-[#8E2A23]'
                          : 'bg-[#F0EFE7] text-[#777E78] hover:bg-[#E9F4ED] hover:text-[#174D3B]'
                      }`}
                      title={pol.active ? 'Deactivate Policy' : 'Activate Policy'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#252B27]">{pol.description}</p>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                  <span className="text-[10px] uppercase text-[#777E78] block">Threshold</span>
                  <span className="font-bold text-[#174D3B]">
                    {pol.thresholdAmount > 0 ? formatCurrency(pol.thresholdAmount) : 'All Requests'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                  <span className="text-[10px] uppercase text-[#777E78] block">Required Dept</span>
                  <span className="font-bold text-[#252B27]">{pol.requiredDepartment}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                  <span className="text-[10px] uppercase text-[#777E78] block">Escalation SLA</span>
                  <span className="font-bold text-[#252B27]">{pol.escalationHours}h</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F2F9F5] border border-[#A8C8B5]/50 text-[11px] text-[#174D3B] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#22966B] mt-0.5" />
                <span>
                  <strong>Decision Explanation:</strong> {pol.explanation}
                </span>
              </div>

              {pol.approvedVendors?.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {pol.approvedVendors.slice(0, 6).map((v) => (
                    <span key={v} className="px-2 py-0.5 rounded bg-[#F0EFE7] text-[10px] font-medium text-[#252B27]">
                      {v}
                    </span>
                  ))}
                  {pol.approvedVendors.length > 6 && (
                    <span className="px-2 py-0.5 rounded bg-[#F0EFE7] text-[10px] font-medium text-[#777E78]">
                      +{pol.approvedVendors.length - 6} more
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Vendor Registry Matrix (P-03) */}
      {vendors && vendors.length > 0 && (
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
              Policy P-03 · Vendor Compliance Registry
            </span>
            <h3 className="text-base font-bold text-[#252B27] font-display mt-0.5">
              Monitored Vendor Master ({vendors.length} Vendors)
            </h3>
            <p className="text-xs text-[#777E78]">
              Blacklisted or pending-onboarding vendors are blocked automatically; flagged software vendors trigger mandatory IT security review.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vendors.map((v) => {
              const statusBadge =
                v.approval_status === 'blacklisted'
                  ? 'bg-[#E58B83]/25 text-[#8E2A23]'
                  : v.approval_status === 'pending_onboarding'
                  ? 'bg-[#F5D98B]/50 text-[#7A5600]'
                  : 'bg-[#E9F4ED] text-[#174D3B]';
              return (
                <div key={v.id} className="p-3.5 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#174D3B]">{v.vendor_code || `V-${v.id}`}</span>
                      <span className="font-bold text-[#252B27] truncate">{v.vendor_name}</span>
                    </div>
                    <p className="text-[11px] text-[#777E78] mt-0.5">Category: {v.vendor_category}</p>
                    {v.notes && <p className="text-[11px] text-[#525953] mt-1">{v.notes}</p>}
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${statusBadge}`}>
                    {v.approval_status.replace('_', ' ')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPolicy ? `Edit Policy ${editingPolicy.id}` : 'Create Governance Policy'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#252B27] mb-1">Policy Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Capital Hardware Threshold (> ₹50,000)"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">Rule Type</label>
              <select
                value={form.ruleType}
                onChange={(e) => setForm({ ...form, ruleType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              >
                {RULE_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>{rt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">Required Department</label>
              <select
                value={form.requiredDepartment}
                onChange={(e) => setForm({ ...form, requiredDepartment: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              >
                <option value="Reporting Manager">Reporting Manager</option>
                <option value="HR">HR</option>
                <option value="IT">IT</option>
                <option value="Procurement">Procurement</option>
                <option value="Finance">Finance</option>
                <option value="Operations">Operations</option>
                <option value="Management">Management</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">Budget Threshold (₹)</label>
              <input
                type="number"
                min="0"
                value={form.thresholdAmount}
                onChange={(e) => setForm({ ...form, thresholdAmount: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">Escalation (Hours)</label>
              <input
                type="number"
                min="1"
                value={form.escalationHours}
                onChange={(e) => setForm({ ...form, escalationHours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">1st Reminder (h)</label>
              <input
                type="number"
                min="1"
                value={form.reminder1Hours}
                onChange={(e) => setForm({ ...form, reminder1Hours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">2nd Reminder (h)</label>
              <input
                type="number"
                min="1"
                value={form.reminder2Hours}
                onChange={(e) => setForm({ ...form, reminder2Hours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#252B27] mb-1">Auto-Reassign Backup (h)</label>
              <input
                type="number"
                min="1"
                value={form.autoReassignHours}
                onChange={(e) => setForm({ ...form, autoReassignHours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#252B27] mb-1">Category Scope</label>
            <div className="flex flex-wrap gap-1.5">
              {['All', ...REQUEST_CATEGORIES].map((cat) => {
                const selected = form.categoryScope.includes(cat);
                return (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => {
                      const next = selected
                        ? form.categoryScope.filter((c) => c !== cat)
                        : [...form.categoryScope, cat];
                      setForm({ ...form, categoryScope: next.length ? next : ['All'] });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      selected
                        ? 'bg-[#174D3B] text-white border-[#174D3B]'
                        : 'bg-white text-[#252B27] border-[#E9E5D9]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#252B27] mb-1">Policy Description *</label>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#252B27] mb-1">Decision Explanation Shown to Users *</label>
            <textarea
              rows={2}
              required
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              placeholder="e.g., Finance approval is required because the purchase exceeds departmental limits."
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E5D9]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-[#F0EFE7] font-semibold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#174D3B] text-white font-semibold">
              {editingPolicy ? 'Save Changes' : 'Create Policy'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
