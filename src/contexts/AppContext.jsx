import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import api, { API_BASE_URL, getAuthToken, setAuthToken, SOCKET_BASE_URL } from '../services/api';
import { ROLES, ADMIN_ROLES, UI_PREFS_KEY, APPROVED_VENDORS } from '../data/constants';

const AppContext = createContext(null);

const TASK_STATUS_TO_UI = {
  completed: 'Completed',
  approved: 'Completed',
  pending: 'Waiting',
  waiting_approval: 'Pending Approval',
  in_progress: 'In Progress',
  delayed: 'Delayed',
  escalated: 'Escalated',
  rejected: 'Rejected',
  clarification_requested: 'Clarification Requested',
  cancelled: 'Cancelled',
};

function normalizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    employeeId: u.employee_id,
    name: u.full_name,
    email: u.email,
    role: u.role_name,
    department: u.department_name,
    departmentId: u.department_id,
    roleId: u.role_id,
    title: u.designation,
    managerId: u.reporting_manager_id,
    managerName: u.reporting_manager_name || null,
    backupDelegateId: u.backup_delegate_id || null,
    backupDelegateName: u.backup_delegate_name || null,
    isOutOfOffice: Boolean(u.is_out_of_office),
    active: u.account_status === 'active',
    location: u.location || 'Bengaluru HQ',
    joinedDate: u.created_at,
  };
}

function normalizeDepartment(d) {
  return {
    id: d.department_code || `DEPT-${d.id}`,
    dbId: d.id,
    name: d.department_name,
    fullName: d.department_description || d.department_name,
    headId: d.department_head_id,
    headName: d.head_name,
    headIsOoo: Boolean(d.head_is_ooo),
    backupHeadId: d.backup_head_id || null,
    backupHeadName: d.backup_head_name || null,
    slaHours: Number(d.sla_hours || 24),
    budgetLimit: Number(d.budget_limit || 200000),
    allocatedBudget: Number(d.allocated_budget || 0),
    spentBudget: Number(d.spent_budget || 0),
    remainingBudget: Number(d.remaining_budget || 0),
    description: d.department_description || '',
    memberCount: Number(d.member_count || 0),
  };
}

function normalizePolicy(p, approvedVendors = APPROVED_VENDORS) {
  const ruleMap = {
    always: 'approval_threshold',
    amount_above: Number(p.condition_value || 0) >= 50000 ? 'executive_threshold' : 'budget_limit',
    amount_below_or_equal: 'approval_threshold',
    category_match: 'technical_check',
    vendor_approved: 'vendor_control',
    sla_breach: 'sla_escalation',
  };
  return {
    id: p.policy_code || `POL-${p.id}`,
    dbId: p.id,
    name: p.policy_name,
    categoryScope: p.policy_category ? p.policy_category.split(',').map((s) => s.trim()) : ['All'],
    ruleType: ruleMap[p.condition_type] || 'budget_limit',
    conditionType: p.condition_type,
    thresholdAmount: Number(p.condition_value || 0) || 0,
    requiredDepartment: p.required_department_name || 'Reporting Manager',
    requiredDepartmentId: p.required_department_id,
    reminder1Hours: Number(p.reminder_1_hours || 4),
    reminder2Hours: Number(p.reminder_2_hours || 12),
    autoReassignHours: Number(p.auto_reassign_hours || 24),
    escalationHours: Number(p.escalation_hours || 48),
    approvedVendors: p.condition_type === 'vendor_approved' ? approvedVendors : [],
    active: Boolean(p.is_active),
    description: p.policy_description,
    explanation: p.explanation || p.policy_description,
  };
}

function normalizeRequest(r) {
  let aiAnalysis = r.ai_analysis_json;
  if (typeof aiAnalysis === 'string') {
    try {
      aiAnalysis = JSON.parse(aiAnalysis);
    } catch {
      aiAnalysis = null;
    }
  }
  return {
    id: r.request_number,
    dbId: r.id,
    title: r.request_title,
    category: r.request_category,
    description: r.request_description,
    rawPrompt: r.raw_prompt || '',
    amount: Number(r.requested_amount || 0),
    quantity: Number(r.quantity || 1),
    requiredDate: r.required_date ? String(r.required_date).slice(0, 10) : '',
    businessJustification: r.business_justification,
    supportingDoc: 'Stored in MySQL',
    vendor: r.vendor_name || '',
    requesterId: r.requester_id,
    requesterName: r.requester_name,
    requesterDepartment: r.requester_department,
    priority: r.priority,
    status: r.current_status,
    currentDepartment: r.current_department_name || 'Pending',
    currentDepartmentId: r.current_department_id,
    currentAssigneeId: r.current_assigned_user_id,
    currentAssigneeName: r.current_assigned_user_name || 'Unassigned',
    createdAt: r.submitted_at,
    updatedAt: r.updated_at || r.submitted_at,
    completedAt: r.completed_at,
    delayReason: r.delay_reason,
    rejectionReason: r.rejection_reason,
    aiAnalysis: aiAnalysis || {
      intent: `${r.request_category} Workflow`,
      entities: [r.request_category],
      riskLevel: 'Standard',
      extractedDepartment: r.current_department_name || 'Operations',
      policyDecisions: [],
    },
  };
}

function normalizeTask(t) {
  const isManagerStep = (t.task_title || '').toLowerCase().includes('reporting manager');
  return {
    id: `TSK-${t.id}`,
    dbId: t.id,
    requestId: t.request_number || `REQ-${t.request_id}`,
    requestDbId: t.request_id,
    stepOrder: t.task_order,
    title: t.task_title,
    department: isManagerStep ? 'Reporting Manager' : t.department_name,
    departmentId: t.department_id,
    assignedUserId: t.assigned_user_id,
    assignedUserName: t.assigned_user_name || (t.assignment_mode === 'department_queue' ? `${t.department_name} Queue` : 'Department Queue'),
    assignmentMode: t.assignment_mode || 'assigned',
    parallelGroup: t.parallel_group || null,
    claimedBy: t.claimed_by || null,
    claimedByName: t.claimed_by_name || null,
    claimedAt: t.claimed_at || null,
    completedBy: t.completed_by || null,
    completedByName: t.completed_by_name || null,
    reminderLevel: Number(t.reminder_level || 0),
    reassignedAt: t.reassigned_at || null,
    escalatedAt: t.escalated_at || null,
    description: t.task_description || '',
    taskType: t.approval_required ? 'approval' : 'department_task',
    status: TASK_STATUS_TO_UI[t.task_status] || 'Waiting',
    rawStatus: t.task_status,
    priority: t.priority || 'Medium',
    createdAt: t.created_at,
    dueAt: t.due_at,
    completedAt: t.completed_at,
    comments: t.task_comment || '',
    poNumber: t.po_number || null,
    policyId: t.policy_reference,
  };
}

function normalizeNotification(n) {
  return {
    id: n.id,
    type: n.notification_type,
    title: n.notification_title,
    message: n.notification_message,
    requestId: n.request_number || null,
    targetUserId: n.recipient_id,
    read: Boolean(n.is_read),
    createdAt: n.created_at,
  };
}

function normalizeAuditLog(l) {
  return {
    id: `AUD-${l.id}`,
    event: l.action_type,
    requestId: l.request_number || 'SYSTEM',
    userId: l.performed_by || 'SYSTEM',
    userName: l.actor_name || 'FlowPilot Engine',
    department: l.actor_department || 'Platform',
    timestamp: l.created_at,
    description: l.action_description,
    policyReference: l.policy_reference,
  };
}

function loadUiPrefs() {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { drafts: [], settings: null };
    return JSON.parse(raw);
  } catch {
    return { drafts: [], settings: null };
  }
}

const DEFAULT_SETTINGS = {
  company: {
    name: 'Meridian Components Pvt Ltd',
    domain: 'meridian.in',
    headquarters: 'Bengaluru, India',
    currency: 'INR (₹)',
    defaultSlaHours: 24,
    autoReminderHours: 4,
    autoEscalationHours: 24,
  },
  notifications: {
    emailDigest: true,
    slaReminders: true,
    escalationAlerts: true,
    browserToasts: true,
  },
  compactTables: false,
};

export function AppProvider({ children }) {
  const uiPrefs = loadUiPrefs();

  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);

  const [users, setUsers] = useState([]);
  const [rolesList, setRolesList] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [inboxKit, setInboxKit] = useState([]);
  const [analyticsData, setAnalyticsData] = useState({ bottlenecks: [], deptPerf: [], stats: null, historicalBottlenecks: null });

  const [drafts, setDrafts] = useState(uiPrefs.drafts || []);
  const [settings, setSettings] = useState(uiPrefs.settings || DEFAULT_SETTINGS);

  const socketRef = useRef(null);
  const refreshPromiseRef = useRef(null);
  const refreshQueuedRef = useRef(false);
  const lastUserRef = useRef(null);

  // Persist only non-sensitive UI preferences (drafts, theme/notif toggles)
  useEffect(() => {
    try {
      localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ drafts, settings }));
    } catch {
      // Ignore
    }
  }, [drafts, settings]);

  const refreshAllData = useCallback(async (activeUser) => {
    if (!activeUser) return;
    lastUserRef.current = activeUser;
    if (refreshPromiseRef.current) {
      refreshQueuedRef.current = true;
      return refreshPromiseRef.current;
    }

    const runRefresh = (async () => {
      setLoading(true);
      try {
        const reqEndpoint = activeUser.role === ROLES.EMPLOYEE ? '/requests/my-requests' : '/requests';

        // Batch 1: Core workspace data (keeps DB connection concurrency low for free cloud MySQL tiers)
        const coreResults = await Promise.allSettled([
          api.get('/users'),
          api.get('/users/roles'),
          api.get('/departments'),
          api.get('/policies'),
          api.get(reqEndpoint),
          api.get('/workflows'),
        ]);

        const [usersRes, rolesRes, deptsRes, policiesRes, reqsRes, workflowsRes] = coreResults;

        const coreFailed = coreResults.filter((r) => r.status === 'rejected');
        if (coreFailed.length === coreResults.length) {
          const firstErr = coreFailed[0]?.reason;
          toast.error(firstErr?.response?.data?.message || 'Unable to load workspace data from server.');
        }

        if (usersRes.status === 'fulfilled') {
          setUsers((usersRes.value.data?.data || []).map(normalizeUser));
        }
        if (rolesRes.status === 'fulfilled') {
          setRolesList(rolesRes.value.data?.data || []);
        }
        if (deptsRes.status === 'fulfilled') {
          setDepartments((deptsRes.value.data?.data || []).map(normalizeDepartment));
        }
        if (policiesRes.status === 'fulfilled') {
          const rawVendors = policiesRes.value.data?.data?.vendors || [];
          const approvedNames = rawVendors.filter((v) => v.approval_status === 'approved').map((v) => v.vendor_name);
          setVendors(rawVendors);
          setPolicies((policiesRes.value.data?.data?.policies || []).map((p) => normalizePolicy(p, approvedNames.length ? approvedNames : APPROVED_VENDORS)));
        }
        if (reqsRes.status === 'fulfilled') {
          setRequests((reqsRes.value.data?.data || []).map(normalizeRequest));
        } else {
          const reqErr = reqsRes.reason;
          if (coreFailed.length < coreResults.length) {
            toast.error(reqErr?.response?.data?.message || 'Failed to load requests from database.');
          }
        }
        if (workflowsRes.status === 'fulfilled') {
          setTasks((workflowsRes.value.data?.data?.tasks || []).map(normalizeTask));
        }

        // Batch 2: Notifications, audit logs & analytics telemetry
        const [notifsRes, auditRes, bottleneckRes, deptPerfRes, statsRes, histBottleneckRes, inboxKitRes] =
          await Promise.allSettled([
            api.get('/notifications'),
            api.get('/audit/logs'),
            api.get('/analytics/bottlenecks'),
            api.get('/analytics/department-performance'),
            api.get('/analytics/request-statistics'),
            api.get('/analytics/historical-bottlenecks'),
            api.get('/requests/inbox-kit'),
          ]);

        if (notifsRes.status === 'fulfilled') {
          setNotifications((notifsRes.value.data?.data || []).map(normalizeNotification));
        }
        if (auditRes.status === 'fulfilled') {
          setAuditLogs((auditRes.value.data?.data || []).map(normalizeAuditLog));
        }
        if (inboxKitRes.status === 'fulfilled') {
          setInboxKit(inboxKitRes.value.data?.data || []);
        }
        setAnalyticsData((prev) => ({
          bottlenecks: bottleneckRes.status === 'fulfilled' ? (bottleneckRes.value.data?.data || []) : prev.bottlenecks,
          deptPerf: deptPerfRes.status === 'fulfilled' ? (deptPerfRes.value.data?.data || []) : prev.deptPerf,
          stats: statsRes.status === 'fulfilled' ? (statsRes.value.data?.data || null) : prev.stats,
          historicalBottlenecks: histBottleneckRes.status === 'fulfilled' ? (histBottleneckRes.value.data?.data || null) : prev.historicalBottlenecks,
        }));
      } finally {
        setLoading(false);
        refreshPromiseRef.current = null;
        if (refreshQueuedRef.current && lastUserRef.current) {
          refreshQueuedRef.current = false;
          refreshAllData(lastUserRef.current);
        }
      }
    })();

    refreshPromiseRef.current = runRefresh;
    return runRefresh;
  }, []);

  // Restore authenticated session on mount
  useEffect(() => {
    const restoreSession = async () => {
      const token = getAuthToken();
      if (!token) {
        setAuthReady(true);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        const user = normalizeUser(res.data?.data?.user);
        setCurrentUser(user);
        await refreshAllData(user);
      } catch {
        setAuthToken(null);
        setCurrentUser(null);
      } finally {
        setAuthReady(true);
      }
    };
    restoreSession();
  }, [refreshAllData]);

  // Real-time Socket.IO connection
  useEffect(() => {
    if (!currentUser) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return undefined;
    }

    let active = true;
    let socket = null;
    let socketRefreshTimer = null;

    const scheduleSocketRefresh = () => {
      if (socketRefreshTimer) clearTimeout(socketRefreshTimer);
      socketRefreshTimer = setTimeout(() => {
        refreshAllData(currentUser);
      }, 350);
    };

    import('socket.io-client').then(({ io }) => {
      if (!active) return;
      socket = io(SOCKET_BASE_URL, { withCredentials: true });
      socketRef.current = socket;

      socket.on('workflow:updated', () => {
        scheduleSocketRefresh();
      });

      socket.on('notification:new', (payload) => {
        if (payload?.recipient_id === currentUser.id) {
          toast(payload.notification_title || 'New Workflow Notification');
        }
        scheduleSocketRefresh();
      });
    });

    return () => {
      active = false;
      if (socketRefreshTimer) clearTimeout(socketRefreshTimer);
      if (socket) socket.disconnect();
      socketRef.current = null;
    };
  }, [currentUser, refreshAllData]);

  const login = useCallback(async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token, user: rawUser } = res.data.data;
      setAuthToken(token);
      const user = normalizeUser(rawUser);
      setCurrentUser(user);
      await refreshAllData(user);
      toast.success(`Signed in as ${user.name} (${user.department})`);
      return { success: true, user };
    } catch (err) {
      const msg = err?.response?.data?.message || (err?.request
        ? `Backend server is not reachable (${API_BASE_URL}). If hosted on Render free tier, wait ~30s for wake-up and retry.`
        : 'Unable to sign in. Check credentials.');
      return { success: false, error: msg };
    }
  }, [refreshAllData]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setCurrentUser(null);
    setRequests([]);
    setTasks([]);
    setNotifications([]);
    setAuditLogs([]);
    toast.success('Signed out of FlowPilot AI');
  }, []);

  const submitRequest = useCallback(async (formData) => {
    if (!currentUser) return null;
    try {
      const res = await api.post('/requests', {
        title: formData.title,
        category: formData.category,
        description: formData.description,
        amount: Number(formData.amount || 0),
        quantity: Number(formData.quantity || 1),
        requiredDate: formData.requiredDate || null,
        vendor: formData.vendor || null,
        businessJustification: formData.businessJustification,
        priority: formData.priority || 'Medium',
        rawPrompt: formData.rawPrompt || null,
        supportingDoc: formData.supportingDoc || null,
        quotesCount: Number(formData.quotesCount || 0),
        intent: formData.intent,
        entities: formData.entities,
      });
      const created = normalizeRequest(res.data.data.request);
      const createdTasks = (res.data.data.tasks || []).map(normalizeTask);
      setRequests((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      if (createdTasks.length > 0) {
        setTasks((prev) => [...createdTasks, ...prev.filter((t) => t.requestId !== created.id)]);
      }
      if (formData.draftId) {
        setDrafts((prev) => prev.filter((d) => d.id !== formData.draftId));
      }
      await refreshAllData(currentUser);
      toast.success(`Request ${created.id} submitted to MySQL & workflow generated!`);
      return created;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit request');
      return null;
    }
  }, [currentUser, refreshAllData]);

  const saveDraft = useCallback((draftData) => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    const draftId = draftData.id || `DRF-${Date.now()}`;
    setDrafts((prev) => {
      const exists = prev.some((d) => d.id === draftId);
      const next = { ...draftData, id: draftId, savedBy: currentUser.id, savedAt: now };
      return exists ? prev.map((d) => (d.id === draftId ? next : d)) : [next, ...prev];
    });
    toast.success('Draft saved locally');
  }, [currentUser]);

  const deleteDraft = useCallback((draftId) => {
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
    toast.success('Draft removed');
  }, []);

  const canUserActOnTask = useCallback((task, request, user = currentUser) => {
    if (!user || !task || !request) return false;
    const actionableStatuses = ['Pending Approval', 'In Progress', 'Delayed', 'Escalated'];
    if (!actionableStatuses.includes(task.status)) return false;

    if (request.requesterId === user.id && task.taskType === 'approval' && !ADMIN_ROLES.includes(user.role)) {
      return false;
    }

    if (ADMIN_ROLES.includes(user.role)) return true;
    if (task.assignedUserId === user.id) return true;
    if (user.role === ROLES.MANAGER && task.department === 'Reporting Manager') return true;
    if (user.role !== ROLES.EMPLOYEE && task.department === user.department) return true;
    return false;
  }, [currentUser]);

  const canUserClaimTask = useCallback((task, user = currentUser) => {
    if (!user || !task) return false;
    if (task.taskType === 'approval') return false;
    if (task.assignmentMode !== 'department_queue' || task.claimedBy || task.assignedUserId) return false;
    if (!['In Progress', 'Delayed', 'Escalated'].includes(task.status)) return false;
    if (ADMIN_ROLES.includes(user.role)) return true;
    return user.role !== ROLES.EMPLOYEE && user.department === task.department;
  }, [currentUser]);

  const claimTask = useCallback(async (taskId) => {
    if (!currentUser) return false;
    const targetTask = tasks.find((t) => t.id === taskId || t.dbId === taskId);
    const dbTaskId = targetTask?.dbId || String(taskId).replace('TSK-', '');
    try {
      const res = await api.post(`/tasks/${dbTaskId}/claim`);
      await refreshAllData(currentUser);
      toast.success(`Task claimed by ${res.data?.data?.claimedBy || currentUser.name}`);
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to claim task');
      await refreshAllData(currentUser);
      return false;
    }
  }, [currentUser, tasks, refreshAllData]);

  const updateMyAvailability = useCallback(async (isOutOfOffice, backupDelegateId) => {
    if (!currentUser) return false;
    try {
      const res = await api.put('/users/me/availability', {
        is_out_of_office: Boolean(isOutOfOffice),
        backup_delegate_id: backupDelegateId ? Number(backupDelegateId) : null,
      });
      const updatedUser = normalizeUser(res.data?.data);
      setCurrentUser(updatedUser);
      await refreshAllData(updatedUser);
      toast.success(isOutOfOffice ? 'Out-of-Office enabled — tasks will route to backup delegate' : 'Marked as Available');
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update availability');
      return false;
    }
  }, [currentUser, refreshAllData]);

  const runSlaWatchdogNow = useCallback(async () => {
    if (!currentUser) return null;
    try {
      const res = await api.post('/analytics/run-watchdog');
      const result = res.data?.data;
      await refreshAllData(currentUser);
      toast.success(`SLA Watchdog ran: ${result?.reminders4h || 0} (4h), ${result?.reminders12h || 0} (12h), ${result?.reassigned24h || 0} reassigned (24h), ${result?.escalated48h || 0} escalated (48h)`);
      return result;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to run SLA watchdog');
      return null;
    }
  }, [currentUser, refreshAllData]);

  const approveOrCompleteTask = useCallback(async (taskId, comment = '', extraMeta = {}) => {
    if (!currentUser) return false;
    const targetTask = tasks.find((t) => t.id === taskId || t.dbId === taskId);
    const dbTaskId = targetTask?.dbId || String(taskId).replace('TSK-', '');
    try {
      const isApproval = targetTask?.taskType === 'approval';
      const res = isApproval
        ? await api.post(`/approvals/${dbTaskId}/approve`, { comment })
        : await api.put(`/tasks/${dbTaskId}/complete`, { comment, poNumber: extraMeta.poNumber || null });

      const data = res.data?.data;
      await refreshAllData(currentUser);
      if (data?.completed) {
        toast.success(`Final step completed — ${data.requestNumber} is now Completed!`);
      } else if (data?.nextDepartment) {
        toast.success(`Completed & routed to ${data.nextDepartment}`);
      } else {
        toast.success('Task completed');
      }
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
      return false;
    }
  }, [currentUser, tasks, refreshAllData]);

  const rejectTask = useCallback(async (taskId, reason) => {
    if (!currentUser) return false;
    if (!reason || !reason.trim()) {
      toast.error('A rejection reason is required.');
      return false;
    }
    const targetTask = tasks.find((t) => t.id === taskId || t.dbId === taskId);
    const dbTaskId = targetTask?.dbId || String(taskId).replace('TSK-', '');
    try {
      await api.post(`/approvals/${dbTaskId}/reject`, { reason: reason.trim() });
      await refreshAllData(currentUser);
      toast.error('Request rejected and workflow terminated');
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Rejection failed');
      return false;
    }
  }, [currentUser, tasks, refreshAllData]);

  const requestClarification = useCallback(async (taskId, comment) => {
    if (!currentUser) return false;
    if (!comment || !comment.trim()) {
      toast.error('Please enter what clarification is needed.');
      return false;
    }
    const targetTask = tasks.find((t) => t.id === taskId || t.dbId === taskId);
    const dbTaskId = targetTask?.dbId || String(taskId).replace('TSK-', '');
    try {
      await api.post(`/approvals/${dbTaskId}/request-clarification`, { question: comment.trim() });
      await refreshAllData(currentUser);
      toast.success('Clarification request sent to employee');
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to request clarification');
      return false;
    }
  }, [currentUser, tasks, refreshAllData]);

  const submitClarificationResponse = useCallback(async (requestId, responseText) => {
    if (!currentUser || !responseText?.trim()) return;
    try {
      await api.post(`/requests/${requestId}/clarify-response`, { response: responseText.trim() });
      await refreshAllData(currentUser);
      toast.success('Clarification submitted and workflow resumed');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit clarification');
    }
  }, [currentUser, refreshAllData]);

  const escalateRequest = useCallback(async (requestId, reason = 'Manual escalation triggered') => {
    if (!currentUser) return;
    try {
      await api.post(`/requests/${requestId}/escalate`, { reason });
      await refreshAllData(currentUser);
      toast.success('Escalated to Senior Management');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Escalation failed');
    }
  }, [currentUser, refreshAllData]);

  // Policies
  const createPolicy = useCallback(async (policyData) => {
    try {
      const dept = departments.find((d) => d.name === policyData.requiredDepartment);
      const condTypeMap = {
        approval_threshold: 'always',
        budget_limit: 'amount_above',
        executive_threshold: 'amount_above',
        vendor_control: 'vendor_approved',
        technical_check: 'category_match',
        sla_escalation: 'sla_breach',
      };
      await api.post('/policies', {
        policy_name: policyData.name,
        policy_category: (policyData.categoryScope || ['All']).join(', '),
        policy_description: policyData.description,
        explanation: policyData.explanation,
        condition_type: condTypeMap[policyData.ruleType] || 'amount_above',
        condition_value: String(policyData.thresholdAmount || 0),
        required_department_id: dept?.dbId || null,
        reminder_1_hours: Number(policyData.reminder1Hours || 4),
        reminder_2_hours: Number(policyData.reminder2Hours || 12),
        auto_reassign_hours: Number(policyData.autoReassignHours || 24),
        escalation_hours: Number(policyData.escalationHours || 48),
      });
      await refreshAllData(currentUser);
      toast.success('Policy created in MySQL');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create policy');
    }
  }, [departments, currentUser, refreshAllData]);

  const updatePolicy = useCallback(async (policyId, updates) => {
    try {
      const existing = policies.find((p) => p.id === policyId || p.dbId === policyId);
      const dept = departments.find((d) => d.name === updates.requiredDepartment);
      await api.put(`/policies/${existing?.dbId || policyId}`, {
        policy_name: updates.name,
        policy_category: (updates.categoryScope || ['All']).join(', '),
        policy_description: updates.description,
        explanation: updates.explanation,
        condition_value: String(updates.thresholdAmount ?? 0),
        required_department_id: dept?.dbId || existing?.requiredDepartmentId || null,
        reminder_1_hours: Number(updates.reminder1Hours || existing?.reminder1Hours || 4),
        reminder_2_hours: Number(updates.reminder2Hours || existing?.reminder2Hours || 12),
        auto_reassign_hours: Number(updates.autoReassignHours || existing?.autoReassignHours || 24),
        escalation_hours: Number(updates.escalationHours || existing?.escalationHours || 48),
      });
      await refreshAllData(currentUser);
      toast.success('Policy updated');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update policy');
    }
  }, [policies, departments, currentUser, refreshAllData]);

  const togglePolicyStatus = useCallback(async (policyId) => {
    try {
      const existing = policies.find((p) => p.id === policyId || p.dbId === policyId);
      await api.patch(`/policies/${existing?.dbId || policyId}/toggle`);
      await refreshAllData(currentUser);
      toast.success('Policy status updated');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to toggle policy');
    }
  }, [policies, currentUser, refreshAllData]);

  // Users & Departments
  const addEmployee = useCallback(async (empData) => {
    try {
      const dept = departments.find((d) => d.name === empData.department);
      const roleObj = rolesList.find((r) => r.role_name === empData.role);
      await api.post('/users', {
        full_name: empData.name,
        email: empData.email,
        department_id: dept?.dbId || 1,
        role_id: roleObj?.id || 3,
        reporting_manager_id: empData.managerId ? Number(empData.managerId) : null,
        designation: empData.title,
        location: empData.location || 'Bengaluru HQ',
      });
      await refreshAllData(currentUser);
      toast.success('Employee added to MySQL directory');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add employee');
    }
  }, [departments, rolesList, currentUser, refreshAllData]);

  const updateEmployee = useCallback(async (userId, updates) => {
    try {
      const dept = departments.find((d) => d.name === updates.department);
      const roleObj = rolesList.find((r) => r.role_name === updates.role);
      await api.put(`/users/${userId}`, {
        full_name: updates.name,
        email: updates.email,
        department_id: dept?.dbId,
        role_id: roleObj?.id,
        reporting_manager_id: updates.managerId ? Number(updates.managerId) : null,
        designation: updates.title,
        location: updates.location,
      });
      await refreshAllData(currentUser);
      toast.success('Employee updated');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update employee');
    }
  }, [departments, rolesList, currentUser, refreshAllData]);

  const toggleEmployeeActive = useCallback(async (userId) => {
    try {
      const target = users.find((u) => u.id === userId);
      const nextStatus = target?.active ? 'inactive' : 'active';
      await api.put(`/users/${userId}`, { account_status: nextStatus });
      await refreshAllData(currentUser);
      toast.success('User account status updated');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update user status');
    }
  }, [users, currentUser, refreshAllData]);

  const updateDepartment = useCallback(async (deptId, updates) => {
    try {
      const dept = departments.find((d) => d.id === deptId || d.dbId === deptId);
      await api.put(`/departments/${dept?.dbId || deptId}`, {
        department_head_id: updates.headId ? Number(updates.headId) : null,
        backup_head_id: updates.backupHeadId ? Number(updates.backupHeadId) : null,
        sla_hours: Number(updates.slaHours || 24),
        budget_limit: Number(updates.budgetLimit || 200000),
      });
      await refreshAllData(currentUser);
      toast.success('Department settings saved');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update department');
    }
  }, [departments, currentUser, refreshAllData]);

  // Notifications
  const markNotificationRead = useCallback(async (notifId) => {
    try {
      await api.put(`/notifications/${notifId}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    } catch {
      // Ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      toast.success('All notifications marked as read');
    } catch {
      // Ignore
    }
  }, []);

  const updateSettings = useCallback((section, updates) => {
    setSettings((prev) => ({
      ...prev,
      [section]: typeof updates === 'object' && !Array.isArray(updates)
        ? { ...prev[section], ...updates }
        : updates,
    }));
    toast.success('Preferences saved');
  }, []);

  const resetDemoData = useCallback(() => {
    refreshAllData(currentUser);
    toast.success('Synchronized fresh state from MySQL database');
  }, [currentUser, refreshAllData]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center text-sm font-semibold text-[#174D3B]">
        Connecting to FlowPilot AI workspace...
      </div>
    );
  }

  const value = {
    currentUser,
    loading,
    users,
    departments,
    policies,
    vendors,
    requests,
    tasks,
    notifications,
    auditLogs,
    inboxKit,
    analyticsData,
    drafts,
    settings,
    login,
    logout,
    refreshAllData,
    submitRequest,
    saveDraft,
    deleteDraft,
    canUserActOnTask,
    canUserClaimTask,
    claimTask,
    updateMyAvailability,
    runSlaWatchdogNow,
    approveOrCompleteTask,
    rejectTask,
    requestClarification,
    submitClarificationResponse,
    escalateRequest,
    createPolicy,
    updatePolicy,
    togglePolicyStatus,
    addEmployee,
    updateEmployee,
    toggleEmployeeActive,
    updateDepartment,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
