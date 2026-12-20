import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Send,
  Save,
  Trash2,
  ArrowRight,
  Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../contexts/AppContext';
import { REQUEST_CATEGORIES, PRIORITY_LEVELS, APPROVED_VENDORS } from '../data/constants';
import api from '../services/api';
import { evaluatePoliciesForRequest } from '../services/aiAnalysisService';
import { formatCurrency, formatDateTime } from '../utilities/formatters';

const SAMPLE_PROMPTS = [
  'I need a laptop worth ₹60,000 for software development work.',
  'Requesting Figma Enterprise software access worth ₹8,500 for product design handoff.',
  'I need 5 days of annual privilege leave next week after completing sprint handover.',
  'Need urgent flight and hotel travel worth ₹24,500 for Bengaluru Cloud Summit.',
];

export default function CreateRequestPage() {
  const { policies, inboxKit, submitRequest, saveDraft, deleteDraft, drafts, currentUser } = useApp();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('ai');
  const [rawPrompt, setRawPrompt] = useState('');
  const [selectedInboxId, setSelectedInboxId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const [form, setForm] = useState({
    draftId: null,
    title: '',
    category: 'Purchase Request',
    description: '',
    amount: '',
    quantity: 1,
    quotesCount: 0,
    requiredDate: '2026-12-28',
    vendor: 'TechNova Systems',
    priority: 'Medium',
    businessJustification: '',
    supportingDoc: '',
  });

  const userDrafts = useMemo(
    () => drafts.filter((d) => d.savedBy === currentUser?.id),
    [drafts, currentUser?.id]
  );

  // Live policy preview for structured form
  const livePolicyPreview = useMemo(() => {
    return evaluatePoliciesForRequest(
      {
        category: form.category,
        amount: Number(form.amount || 0),
        vendor: form.vendor,
        priority: form.priority,
      },
      policies
    );
  }, [form.category, form.amount, form.vendor, form.priority, policies]);

  const handleAnalyze = async () => {
    if (!rawPrompt.trim()) {
      toast.error('Please describe what you need first.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.post('/ai/analyse-request', { prompt: rawPrompt });
      const result = res.data.data;
      setAiResult(result);
      setForm((prev) => ({
        ...prev,
        title: result.title,
        category: result.category,
        description: result.description,
        amount: result.amount || '',
        quantity: result.quantity || 1,
        quotesCount: result.quotesCount || 0,
        vendor: result.vendor || '',
        priority: result.priority,
        businessJustification: result.businessJustification,
      }));
      toast.success('Backend AI intent & policy analysis complete');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'AI analysis request failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return;
    if (!form.title.trim() || !form.description.trim() || !form.businessJustification.trim()) {
      toast.error('Please complete title, description, and business justification.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitRequest({
        ...form,
        rawPrompt,
        intent: aiResult?.intent,
        entities: aiResult?.entities,
      });
      if (created) {
        navigate(`/requests/${created.id}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFromAI = async () => {
    if (!aiResult || submitting) return;
    setSubmitting(true);
    try {
      const created = await submitRequest({
        ...form,
        rawPrompt,
        intent: aiResult.intent,
        entities: aiResult.entities,
      });
      if (created) {
        navigate(`/requests/${created.id}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    if (!form.title.trim() && !rawPrompt.trim()) {
      toast.error('Enter a title or description before saving a draft.');
      return;
    }
    saveDraft({
      ...form,
      title: form.title || rawPrompt.slice(0, 50),
      rawPrompt,
    });
  };

  const loadDraft = (draft) => {
    setForm({
      draftId: draft.id,
      title: draft.title || '',
      category: draft.category || 'Purchase Request',
      description: draft.description || '',
      amount: draft.amount || '',
      quantity: draft.quantity || 1,
      requiredDate: draft.requiredDate || '2026-12-28',
      vendor: draft.vendor || '',
      priority: draft.priority || 'Medium',
      businessJustification: draft.businessJustification || '',
      supportingDoc: draft.supportingDoc || '',
    });
    if (draft.rawPrompt) setRawPrompt(draft.rawPrompt);
    setActiveTab('structured');
    toast.success('Draft loaded into editor');
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Method Switcher */}
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
            Intelligent Intake & Policy Routing
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5">
            Create & Route Enterprise Request
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Use natural language AI extraction or fill out a structured workflow request directly.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#F0EFE7] border border-[#E9E5D9] self-start">
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'ai'
                ? 'bg-[#174D3B] text-white shadow-sm'
                : 'text-[#252B27] hover:bg-white/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Natural Language Request
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('structured')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'structured'
                ? 'bg-[#174D3B] text-white shadow-sm'
                : 'text-[#252B27] hover:bg-white/60'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Structured Request Form
          </button>
        </div>
      </div>

      {/* Saved Drafts Strip */}
      {userDrafts.length > 0 && (
        <div className="bg-[#F0EFE7] border border-[#E9E5D9] rounded-2xl p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#777E78] mb-2.5">
            Saved Drafts ({userDrafts.length})
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {userDrafts.map((d) => (
              <div
                key={d.id}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#E9E5D9] text-xs"
              >
                <button
                  onClick={() => loadDraft(d)}
                  className="font-semibold text-[#174D3B] hover:underline"
                >
                  {d.title || 'Untitled Draft'}
                </button>
                <span className="text-[10px] text-[#777E78]">{formatDateTime(d.savedAt)}</span>
                <button
                  onClick={() => deleteDraft(d.id)}
                  className="text-[#777E78] hover:text-[#8E2A23]"
                  title="Delete draft"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'ai' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Prompt Input */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#252B27] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#22966B]" />
                  Describe Your Request
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E9F4ED] text-[#174D3B]">
                  Simulated Demo AI
                </span>
              </div>

              {inboxKit && inboxKit.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F0EFE7] border border-[#E9E5D9] space-y-1.5">
                  <label htmlFor="mock-inbox-select" className="block text-[11px] font-bold text-[#174D3B]">
                    Import from Mock Inbox ({inboxKit.length} Meridian Emails)
                  </label>
                  <select
                    id="mock-inbox-select"
                    value={selectedInboxId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedInboxId(val);
                      const picked = inboxKit.find((m) => m.id === val);
                      if (picked) {
                        setRawPrompt(`Subject: ${picked.subject}\nFrom: ${picked.from}\n\n${picked.body}`);
                        setAiResult(null);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white border border-[#E9E5D9] text-[#252B27] focus:outline-none focus:border-[#22966B]"
                  >
                    <option value="">-- Select a mock company email (R001–R031) --</option>
                    {inboxKit.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.id} · {item.from.split('<')[0].trim()} — {item.subject}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <textarea
                rows={6}
                value={rawPrompt}
                onChange={(e) => setRawPrompt(e.target.value)}
                placeholder="Describe what you need. For example: I need a laptop worth ₹60,000 for software development work."
                className="w-full p-4 text-sm rounded-2xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white transition-all resize-none"
              />

              <div>
                <p className="text-[11px] font-semibold text-[#777E78] mb-2">Try an example prompt:</p>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setRawPrompt(sample)}
                      className="text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-[#F0EFE7] hover:bg-[#E9F4ED] text-[#252B27] hover:text-[#174D3B] transition-colors"
                    >
                      {sample.slice(0, 48)}...
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={analyzing}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  {analyzing ? 'Analysing Intent & Policies...' : 'Analyse with AI'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Draft
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex items-start gap-2 text-[11px] text-[#777E78]">
                <Info className="w-4 h-4 shrink-0 text-[#22966B] mt-0.5" />
                <span>
                  Simulated AI Analysis uses structured keyword extraction and live Meridian Components policy rules—no external LLM API is connected in this frontend demo. Financial approvals always require explicit human sign-off.
                </span>
              </div>
            </div>
          </div>

          {/* Right: Extracted Details & Policy Validation Panel */}
          <div className="lg:col-span-6">
            {!aiResult ? (
              <div className="h-full bg-white/80 border border-dashed border-[#A8C8B5] rounded-2xl p-8 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#E9F4ED] text-[#174D3B] flex items-center justify-center mb-3">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-[#252B27]">AI Extraction & Policy Validation Panel</h4>
                <p className="text-xs text-[#777E78] mt-1 max-w-sm">
                  Click <strong>Analyse with AI</strong> to extract category, budget, entities, required departments, and policy decisions with reasons.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-5">
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#F0EFE7]">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B]">
                      Extracted Request Intelligence
                    </span>
                    <h3 className="text-base font-bold text-[#252B27] mt-0.5">{aiResult.title}</h3>
                    <p className="text-xs text-[#777E78] mt-0.5">Intent: {aiResult.intent}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#E9F4ED] text-[#174D3B] text-xs font-bold shrink-0">
                    {aiResult.category}
                  </span>
                </div>

                {/* Entities & Key Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                    <span className="text-[10px] uppercase text-[#777E78] font-semibold">Amount</span>
                    <p className="font-bold text-[#174D3B] mt-0.5">{formatCurrency(aiResult.amount)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                    <span className="text-[10px] uppercase text-[#777E78] font-semibold">Quantity</span>
                    <p className="font-bold text-[#252B27] mt-0.5">{aiResult.quantity}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]">
                    <span className="text-[10px] uppercase text-[#777E78] font-semibold">Priority</span>
                    <p className="font-bold text-[#252B27] mt-0.5">{aiResult.priority}</p>
                  </div>
                </div>

                <div className="text-xs space-y-1.5">
                  <p>
                    <strong className="text-[#252B27]">Risk Assessment:</strong>{' '}
                    <span className="text-[#9A4815] font-semibold">{aiResult.riskLevel}</span>
                  </p>
                  <p>
                    <strong className="text-[#252B27]">Justification:</strong>{' '}
                    <span className="text-[#777E78]">{aiResult.businessJustification}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-[#777E78] mr-1">Entities:</span>
                    {aiResult.entities.map((ent) => (
                      <span key={ent} className="px-2 py-0.5 rounded-md bg-[#F0EFE7] text-[#252B27] text-[11px] font-medium">
                        {ent}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Approval Hierarchy */}
                <div>
                  <p className="text-xs font-bold text-[#252B27] mb-2">Generated Approval & Execution Chain</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {aiResult.requiredApprovals.map((dept, i) => (
                      <React.Fragment key={dept}>
                        <span className="px-2.5 py-1 rounded-lg bg-[#E9F4ED] text-[#174D3B] text-[11px] font-semibold">
                          {dept}
                        </span>
                        {i < aiResult.requiredApprovals.length - 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-[#777E78]" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Policy Validation Panel */}
                {aiResult.blockedReason && (
                  <div className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#E58B83] flex items-start gap-2.5 text-xs text-[#8E2A23]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Policy Blocker Detected</p>
                      <p className="mt-0.5">{aiResult.blockedReason}</p>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#252B27]">Policy Validation & Decision Explanation</p>
                  {aiResult.policyDecisions.map((pd) => {
                    const label = pd.label || pd.policyName || pd.policyId;
                    const status = pd.status || pd.result || 'Evaluated';
                    return (
                      <div
                        key={`${pd.policyId}-${label}`}
                        className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex items-start gap-2.5"
                      >
                        {String(status).includes('Flagged') || String(status).includes('Blocked') ? (
                          <AlertTriangle className="w-4 h-4 text-[#D96B43] shrink-0 mt-0.5" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-[#22966B] shrink-0 mt-0.5" />
                        )}
                        <div className="text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#252B27]">{label}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-[#E9E5D9] text-[#174D3B]">
                              {status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#777E78] mt-0.5">{pd.reason}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#F0EFE7]">
                  <button
                    type="button"
                    onClick={handleSubmitFromAI}
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submitting ? 'Submitting to Database...' : 'Submit & Launch Workflow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('structured')}
                    className="px-4 py-2.5 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold"
                  >
                    Edit in Structured Form
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Structured Request Form + Live Policy Sidebar */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSubmit} className="lg:col-span-8 bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Request Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Developer Laptop Upgrade (₹60,000)"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Request Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                >
                  {REQUEST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                >
                  {PRIORITY_LEVELS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Estimated Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Quantity</label>
                <input
                  type="number"
                  min="1"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Required By Date</label>
                <input
                  type="date"
                  value={form.requiredDate}
                  onChange={(e) => setForm({ ...form, requiredDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Quotes Attached (P-02)</label>
                <input
                  type="number"
                  min="0"
                  value={form.quotesCount}
                  onChange={(e) => setForm({ ...form, quotesCount: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Vendor (Optional)</label>
                <select
                  value={form.vendor}
                  onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
                >
                  <option value="">Not Applicable / Select Vendor</option>
                  {APPROVED_VENDORS.map((v) => (
                    <option key={v} value={v.replace(/ \((Blacklisted|Pending Onboarding)\)$/, '')}>
                      {v}
                    </option>
                  ))}
                  <option value="External Unlisted Vendor">External Unlisted Vendor</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Request Description *</label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Provide specifications, dates, or technical scope..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">Business Justification *</label>
                <textarea
                  rows={2}
                  required
                  value={form.businessJustification}
                  onChange={(e) => setForm({ ...form, businessJustification: e.target.value })}
                  placeholder="Explain business impact, ROI, or project deadline..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B] focus:bg-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#252B27] mb-1.5">
                  Supporting Document Placeholder (Quote / Receipt / Specification)
                </label>
                <label className="flex items-center justify-between px-4 py-3 rounded-xl border border-dashed border-[#A8C8B5] bg-[#F7F6F0] cursor-pointer hover:bg-[#E9F4ED]/50 transition-colors">
                  <div className="flex items-center gap-2.5 text-xs text-[#252B27]">
                    <Upload className="w-4 h-4 text-[#22966B]" />
                    <span>{form.supportingDoc || 'Click to attach simulated document (PDF, PNG, XLSX)'}</span>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setForm({ ...form, supportingDoc: f.name });
                    }}
                  />
                  <span className="text-[11px] font-semibold text-[#174D3B]">Browse</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#F0EFE7]">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F0EFE7] hover:bg-[#E9E5D9] text-[#252B27] text-xs font-semibold"
              >
                <Save className="w-4 h-4" />
                Save Draft
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174D3B] hover:bg-[#113A2C] text-white text-xs font-semibold shadow-sm disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting to Database...' : 'Submit Request & Generate Workflow'}
              </button>
            </div>
          </form>

          {/* Right: Live Policy Evaluation Preview */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#22966B]" />
                <h3 className="text-sm font-bold text-[#252B27]">Live Policy Preview</h3>
              </div>
              <p className="text-xs text-[#777E78]">
                Routing updates dynamically from active Meridian Components policies as you change category, amount, or vendor.
              </p>
              <div className="space-y-2">
                {livePolicyPreview.policyDecisions.map((pd) => (
                  <div key={pd.policyId + pd.label} className="p-3 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#252B27]">{pd.label}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E9F4ED] text-[#174D3B]">
                        {pd.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#777E78] mt-1">{pd.reason}</p>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-[#F0EFE7]">
                <p className="text-[11px] font-bold uppercase text-[#777E78] mb-2">Expected Departments</p>
                <div className="flex flex-wrap gap-1.5">
                  {livePolicyPreview.requiredDepartments.map((d) => (
                    <span key={d} className="px-2.5 py-1 rounded-lg bg-[#E9F4ED] text-[#174D3B] text-[11px] font-semibold">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
